import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, notFound } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { hydratePosts, hydrateComments, publicUser } from '../lib/serialize.js';
import { hiddenAuthorFilter, livePostFilter } from '../lib/visibility.js';
import { PURPOSE_KEYS, POST_TYPE_KEYS, DAILY_PROMPTS, CATEGORIES, TIMU_CATEGORY, ADVICE_CATEGORY, ADVICE_TOPICS } from '../lib/content.js';
import { tag as tagSchema } from '../lib/validate.js';

const r = Router();

// Engagement-over-time "hot" score used by Trending.
const HOT = `((p.reactions_total + p.comments_count * 2 + p.bookmarks_count * 1.5 + p.shares_count * 2 + 1)
  / power(GREATEST(extract(epoch FROM now() - p.created_at) / 3600.0, 0) + 2, 1.4))`;

const feedQuery = z.object({
  tab: z.enum(['foryou', 'following', 'trending', 'latest']).default('foryou'),
  category: z.string().max(40).optional(),
  community: z.string().max(40).optional(),
  tag: z.string().max(40).optional(),
  purpose: z.enum(PURPOSE_KEYS).optional(),
  type: z.enum(POST_TYPE_KEYS).optional(),
  q: z.string().max(100).optional(),
  window: z.enum(['day', 'week', 'month', 'all']).optional(),
  cursor: z.coerce.number().int().min(0).max(5000).default(0),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

/**
 * Build and run a feed query. All tabs share the same safety filters; they only
 * differ in which posts are eligible and how they are ordered.
 */
export async function runFeed(viewer, opts) {
  const vid = viewer?.id || null;
  const params = [vid];
  const P = (v) => { params.push(v); return `$${params.length}`; };
  const where = [livePostFilter('p'), hiddenAuthorFilter('p', '$1')];
  let order = 'p.created_at DESC';
  let select = 'p.*';

  if (opts.category) where.push(`p.category_slug = ${P(opts.category)}`);
  // Advice Corner lives in its own section, so it stays out of every other feed.
  else where.push(`p.category_slug IS DISTINCT FROM '${ADVICE_CATEGORY}'`);
  if (opts.communityId) where.push(`p.community_id = ${P(opts.communityId)}`);
  // Category decks show category posts only; community posts stay in their community.
  else if (opts.category) where.push('p.community_id IS NULL');
  else if (!opts.category && !opts.tag) {
    // Community posts surface in main feeds only for members, or when trending.
    where.push(`(p.community_id IS NULL OR ${vid ? `EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id=p.community_id AND cm.user_id=$1 AND cm.status='active')` : 'false'}${['trending', 'top'].includes(opts.tab) ? ' OR true' : ''})`);
  }
  if (opts.tag) where.push(`${P(opts.tag)} = ANY(p.tags)`);
  if (opts.purpose) where.push(`p.purpose = ${P(opts.purpose)}`);
  if (opts.type) where.push(opts.type === 'image' ? `(p.type = 'image' OR jsonb_array_length(p.images) > 0)` : `p.type = ${P(opts.type)}`);
  if (opts.q) where.push(`(p.search @@ websearch_to_tsquery('english', ${P(opts.q)}) OR p.title ILIKE ${P('%' + opts.q.replace(/[%_]/g, '') + '%')})`);
  if (opts.excludeIds?.length) where.push(`NOT (p.id = ANY(${P(opts.excludeIds)}::uuid[]))`);

  const windows = { day: '1 day', week: '7 days', month: '30 days' };
  if (opts.tab === 'top') {
    // Hall of Chaos: the most-reacted stories of all time.
    where.push('p.reactions_total > 0');
    order = 'p.reactions_total DESC, p.comments_count DESC, p.created_at DESC';
  } else if (opts.tab === 'trending') {
    const w = opts.window && opts.window !== 'all' ? windows[opts.window] : '7 days';
    if (opts.window !== 'all') where.push(`p.created_at > now() - interval '${w}'`);
    order = `${HOT} DESC, p.created_at DESC`;
  } else if (opts.tab === 'following') {
    if (!vid) return { items: [], nextCursor: null };
    // People you follow (public posts only — anonymous posts are never linked to a person),
    // plus categories, tags and communities you follow.
    where.push(`(
      (NOT p.is_anon AND p.author_id IN (SELECT followee_id FROM follows WHERE follower_id=$1 AND status='active'))
      OR p.category_slug IN (SELECT category_slug FROM category_follows WHERE user_id=$1)
      OR p.tags && COALESCE((SELECT array_agg(tag) FROM tag_follows WHERE user_id=$1), '{}')
      OR p.community_id IN (SELECT community_id FROM community_members WHERE user_id=$1 AND status='active')
      OR p.author_id = $1
    )`);
  } else if (opts.tab === 'foryou') {
    where.push(`p.created_at > now() - interval '60 days'`);
    // Personal affinity: followed people/categories/tags/communities, plus categories you
    // engage with (reactions, comments, bookmarks), blended with freshness and quality.
    const affinity = vid ? `(
      CASE WHEN NOT p.is_anon AND p.author_id IN (SELECT followee_id FROM follows WHERE follower_id=$1 AND status='active') THEN 3 ELSE 0 END
      + CASE WHEN p.category_slug IN (SELECT category_slug FROM category_follows WHERE user_id=$1) THEN 2.5 ELSE 0 END
      + CASE WHEN p.community_id IN (SELECT community_id FROM community_members WHERE user_id=$1 AND status='active') THEN 2.5 ELSE 0 END
      + CASE WHEN p.tags && COALESCE((SELECT array_agg(tag) FROM tag_follows WHERE user_id=$1), '{}') THEN 2 ELSE 0 END
      + LEAST(COALESCE((SELECT ia.w FROM interest_affinity ia WHERE ia.category_slug = p.category_slug), 0), 3)
      + CASE WHEN EXISTS (SELECT 1 FROM post_reactions pr WHERE pr.post_id=p.id AND pr.user_id=$1) THEN -2 ELSE 0 END
      + CASE WHEN p.author_id = $1 THEN -1 ELSE 0 END
    )` : '0';
    select = `p.*, ((1 + ${affinity}) * (ln(p.reactions_total + p.comments_count * 2 + 2) + 1)
      / power(GREATEST(extract(epoch FROM now() - p.created_at) / 3600.0, 0) + 3, 0.8)) AS rank_score`;
    order = 'rank_score DESC, p.created_at DESC';
  }
  if (opts.communityId) order = `p.is_pinned DESC, ${order}`;

  const cte = opts.tab === 'foryou' && vid ? `WITH interest_affinity AS (
      SELECT p2.category_slug, sum(w) / 3.0 AS w FROM (
        SELECT post_id, 1.0 AS w FROM post_reactions WHERE user_id=$1 AND created_at > now() - interval '30 days'
        UNION ALL SELECT post_id, 2.0 FROM comments WHERE author_id=$1 AND created_at > now() - interval '30 days'
        UNION ALL SELECT post_id, 2.0 FROM bookmarks WHERE user_id=$1 AND created_at > now() - interval '30 days'
      ) e JOIN posts p2 ON p2.id = e.post_id GROUP BY p2.category_slug) ` : opts.tab === 'foryou' ? `WITH interest_affinity AS (SELECT NULL::text AS category_slug, 0 AS w) ` : '';

  const limit = opts.limit || 12;
  const cursor = opts.cursor || 0;
  const rows = await many(
    `${cte}SELECT ${select} FROM posts p WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${P(limit + 1)} OFFSET ${P(cursor)}`,
    params,
  );
  const hasMore = rows.length > limit;
  const items = await hydratePosts(rows.slice(0, limit), viewer, { preview: !opts.full });
  return { items, nextCursor: hasMore ? cursor + limit : null };
}

r.get('/feed', ah(async (req, res) => {
  const q = feedQuery.parse(req.query);
  let communityId = null;
  if (q.community) {
    const c = await one(`SELECT id FROM communities WHERE lower(slug)=lower($1) AND status='active'`, [q.community]);
    if (!c) throw notFound('Community not found.');
    communityId = c.id;
  }
  const tagVal = q.tag ? tagSchema.parse(q.tag) : undefined;
  res.json(await runFeed(req.user, { ...q, tag: tagVal, communityId }));
}));

// ---------- Leaderboard (Hall of Chaos) ----------
// The original TIMU leaderboard: the 10 "Today I messed up" stories with the most reactions.
r.get('/leaderboard', ah(async (req, res) => {
  const { items } = await runFeed(req.user, { tab: 'top', category: TIMU_CATEGORY, limit: 10, cursor: 0, full: true });
  res.json({ items });
}));

// ---------- Advice Corner ----------
// Anonymous questions, one at a time in the app, each with its most helpful answers.
r.get('/advice', ah(async (req, res) => {
  const q = z.object({
    topic: z.enum(Object.keys(ADVICE_TOPICS)).optional(),
    sort: z.enum(['helpful', 'new']).default('helpful'),
    cursor: z.coerce.number().int().min(0).max(5000).default(0),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  }).parse(req.query);
  const feed = await runFeed(req.user, { tab: q.sort === 'new' ? 'latest' : 'trending', window: 'all', category: ADVICE_CATEGORY, tag: q.topic, cursor: q.cursor, limit: q.limit, full: true });
  const vid = req.user?.id || null;
  for (const post of feed.items) {
    const raw = await one(`SELECT id, author_id, is_anon FROM posts WHERE id=$1`, [post.id]);
    const rows = await many(
      `SELECT c.* FROM comments c WHERE c.post_id=$1 AND c.parent_id IS NULL AND c.status='published' AND ${hiddenAuthorFilter('c', '$2')}
       ORDER BY (COALESCE((c.reaction_counts->>'helpful')::int, 0) * 2 + c.reactions_total) DESC, c.created_at ASC LIMIT 3`,
      [post.id, vid],
    );
    post.answers = await hydrateComments(rows, req.user, raw);
  }
  res.json({ ...feed, topics: Object.entries(ADVICE_TOPICS).map(([key, t]) => ({ key, ...t })) });
}));

// ---------- Categories ----------
r.get('/categories', ah(async (req, res) => {
  const rows = await many(
    `SELECT c.*,
       (SELECT count(*)::int FROM category_follows f WHERE f.category_slug=c.slug) AS followers,
       (SELECT count(*)::int FROM posts p WHERE p.category_slug=c.slug AND p.status='published' AND p.created_at > now() - interval '7 days') AS posts_week,
       ${req.user ? `EXISTS (SELECT 1 FROM category_follows f WHERE f.category_slug=c.slug AND f.user_id=$1)` : 'false'} AS following
     FROM categories c WHERE c.is_active AND c.slug <> '${ADVICE_CATEGORY}' ORDER BY c.sort, c.name`,
    req.user ? [req.user.id] : [],
  );
  res.json({ categories: rows.map(serializeCategory) });
}));

export const serializeCategory = (c) => ({
  slug: c.slug, name: c.name, description: c.description, emoji: c.emoji, color: c.color, sensitive: c.sensitive,
  filters: c.filters, postsThisWeek: c.posts_week, following: c.following, isActive: c.is_active,
});

r.get('/categories/:slug', ah(async (req, res) => {
  const c = await one(
    `SELECT c.*, (SELECT count(*)::int FROM category_follows f WHERE f.category_slug=c.slug) AS followers,
       (SELECT count(*)::int FROM posts p WHERE p.category_slug=c.slug AND p.status='published' AND p.created_at > now() - interval '7 days') AS posts_week,
       ${req.user ? `EXISTS (SELECT 1 FROM category_follows f WHERE f.category_slug=c.slug AND f.user_id=$2)` : 'false'} AS following
     FROM categories c WHERE c.slug=$1 AND c.is_active AND c.slug <> '${ADVICE_CATEGORY}'`,
    req.user ? [req.params.slug, req.user.id] : [req.params.slug],
  );
  if (!c) throw notFound('Category not found.');
  const topTags = await many(
    `SELECT t AS tag, count(*)::int AS n FROM posts p, unnest(p.tags) t WHERE p.category_slug=$1 AND p.status='published' AND p.created_at > now() - interval '30 days' GROUP BY t ORDER BY n DESC LIMIT 8`,
    [c.slug],
  );
  res.json({ category: serializeCategory(c), topTags });
}));

r.post('/categories/:slug/follow', requireAuth, ah(async (req, res) => {
  const { follow } = z.object({ follow: z.boolean() }).parse(req.body);
  const c = await one(`SELECT slug FROM categories WHERE slug=$1 AND is_active`, [req.params.slug]);
  if (!c) throw notFound();
  if (follow) await query(`INSERT INTO category_follows(user_id, category_slug) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [req.user.id, c.slug]);
  else await query(`DELETE FROM category_follows WHERE user_id=$1 AND category_slug=$2`, [req.user.id, c.slug]);
  res.json({ following: follow });
}));

// ---------- Tags ----------
r.get('/tags/:tag', ah(async (req, res) => {
  const t = tagSchema.parse(req.params.tag);
  const stats = await one(`SELECT count(*)::int AS posts FROM posts WHERE $1 = ANY(tags) AND status='published'`, [t]);
  const following = req.user ? !!(await one(`SELECT 1 FROM tag_follows WHERE user_id=$1 AND tag=$2`, [req.user.id, t])) : false;
  res.json({ tag: t, posts: stats.posts, following });
}));

r.post('/tags/:tag/follow', requireAuth, ah(async (req, res) => {
  const t = tagSchema.parse(req.params.tag);
  const { follow } = z.object({ follow: z.boolean() }).parse(req.body);
  if (follow) await query(`INSERT INTO tag_follows(user_id, tag) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [req.user.id, t]);
  else await query(`DELETE FROM tag_follows WHERE user_id=$1 AND tag=$2`, [req.user.id, t]);
  res.json({ following: follow });
}));

// ---------- Daily prompt ----------
export async function todaysPrompt() {
  let p = await one(`SELECT * FROM prompts WHERE day = current_date`);
  if (!p) {
    // Rotate through the built-in prompt list when no prompt has been scheduled by an admin.
    const n = await one(`SELECT (current_date - date '2024-01-01')::int AS d`);
    const [textValue, cat] = DAILY_PROMPTS[n.d % DAILY_PROMPTS.length];
    p = await one(`INSERT INTO prompts(day, text, category_slug) VALUES (current_date, $1, $2) ON CONFLICT (day) DO UPDATE SET day=EXCLUDED.day RETURNING *`, [textValue, cat]);
  }
  const answers = await one(`SELECT count(*)::int c FROM posts WHERE prompt_id=$1 AND status='published'`, [p.id]);
  return { id: p.id, text: p.text, day: p.day, categorySlug: p.category_slug, answers: answers.c };
}

r.get('/prompts/today', ah(async (req, res) => {
  const prompt = await todaysPrompt();
  const answered = req.user ? !!(await one(`SELECT 1 FROM posts WHERE prompt_id=$1 AND author_id=$2 AND status='published'`, [prompt.id, req.user.id])) : false;
  res.json({ prompt: { ...prompt, answered } });
}));

r.get('/prompts/:id/answers', ah(async (req, res) => {
  const id = z.coerce.number().int().parse(req.params.id);
  const rows = await many(`SELECT p.* FROM posts p WHERE p.prompt_id=$2 AND ${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')} ORDER BY p.reactions_total DESC, p.created_at DESC LIMIT 30`, [req.user?.id || null, id]);
  res.json({ items: await hydratePosts(rows, req.user, { preview: true }) });
}));

// ---------- Weekly highlights (curated, not ranked by person) ----------
export async function weeklyHighlights(viewer) {
  const vid = viewer?.id || null;
  const base = `${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')} AND p.created_at > now() - interval '7 days'`;
  const [helpful, laughs, discussions] = await Promise.all([
    many(`SELECT p.* FROM posts p WHERE ${base} AND p.purpose IN ('advice','am_i_wrong') ORDER BY p.comments_count DESC, p.reactions_total DESC LIMIT 4`, [vid]),
    many(`SELECT p.* FROM posts p WHERE ${base} AND (p.category_slug='memes' OR p.purpose='laugh') ORDER BY COALESCE((p.reaction_counts->>'funny')::int,0) DESC, p.reactions_total DESC LIMIT 4`, [vid]),
    many(`SELECT p.* FROM posts p WHERE ${base} AND p.purpose='discussion' ORDER BY p.comments_count DESC LIMIT 4`, [vid]),
  ]);
  const helpfulComments = await many(
    `SELECT c.id, c.body, c.post_id, p.title, COALESCE((c.reaction_counts->>'helpful')::int,0) AS helpful
     FROM comments c JOIN posts p ON p.id=c.post_id
     WHERE c.status='published' AND ${livePostFilter('p')} AND ${hiddenAuthorFilter('c', '$1')} AND c.created_at > now() - interval '7 days'
       AND COALESCE((c.reaction_counts->>'helpful')::int,0) > 0
     ORDER BY helpful DESC LIMIT 4`, [vid]);
  const communities = await many(
    `SELECT c.slug, c.name, c.emoji, c.color, count(p.id)::int AS posts FROM communities c JOIN posts p ON p.community_id=c.id
     WHERE c.status='active' AND p.status='published' AND p.created_at > now() - interval '7 days' GROUP BY c.id ORDER BY posts DESC LIMIT 4`);
  return {
    helpful: await hydratePosts(helpful, viewer, { preview: true }),
    laughs: await hydratePosts(laughs, viewer, { preview: true }),
    discussions: await hydratePosts(discussions, viewer, { preview: true }),
    helpfulComments: helpfulComments.map((c) => ({ id: c.id, body: c.body.slice(0, 220), postId: c.post_id, postTitle: c.title })),
    activeCommunities: communities,
  };
}

r.get('/highlights/weekly', ah(async (req, res) => res.json(await weeklyHighlights(req.user))));

// ---------- Explore ----------
r.get('/explore', ah(async (req, res) => {
  const v = req.user;
  const vid = v?.id || null;
  const [trending, memes, advice, prompt, categories, communities, topics] = await Promise.all([
    runFeed(v, { tab: 'trending', limit: 6, window: 'week' }),
    runFeed(v, { tab: 'trending', category: 'memes', limit: 6, window: 'month' }),
    runFeed(v, { tab: 'latest', purpose: 'advice', limit: 6 }),
    todaysPrompt(),
    many(`SELECT c.*, (SELECT count(*)::int FROM posts p WHERE p.category_slug=c.slug AND p.status='published' AND p.created_at > now() - interval '7 days') AS posts_week,
            ${vid ? `EXISTS (SELECT 1 FROM category_follows f WHERE f.category_slug=c.slug AND f.user_id=$1)` : 'false'} AS following
          FROM categories c WHERE c.is_active AND c.slug <> '${ADVICE_CATEGORY}' ORDER BY (c.slug = '${TIMU_CATEGORY}') DESC, c.sort, c.name`, vid ? [vid] : []),
    many(`SELECT c.* FROM communities c WHERE c.status='active'
          ${vid ? `AND NOT EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=c.id AND m.user_id=$1)` : ''}
          ORDER BY c.member_count DESC, c.post_count DESC LIMIT 8`, vid ? [vid] : []),
    many(`SELECT t AS tag, count(*)::int AS n FROM posts p, unnest(p.tags) t WHERE p.status='published' AND p.created_at > now() - interval '14 days' GROUP BY t ORDER BY n DESC LIMIT 12`),
  ]);
  // New creators: recently joined people who posted publicly and opted into discovery.
  const creators = await many(
    `SELECT u.* FROM users u WHERE u.status='active' AND u.discoverable AND NOT u.is_private AND u.created_at > now() - interval '30 days'
       AND EXISTS (SELECT 1 FROM posts p WHERE p.author_id=u.id AND NOT p.is_anon AND p.status='published')
       ${vid ? `AND u.id <> $1 AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=u.id)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$1))` : ''}
     ORDER BY u.created_at DESC LIMIT 8`, vid ? [vid] : []);
  res.json({
    trending: trending.items,
    memes: memes.items,
    advice: advice.items,
    prompt,
    categories: categories.map(serializeCategory),
    communities: communities.map(serializeCommunityLite),
    topics,
    creators: creators.map((u) => publicUser(u, { bio: u.bio })),
  });
}));

export const serializeCommunityLite = (c) => ({
  id: c.id, slug: c.slug, name: c.name, description: c.description, emoji: c.emoji, color: c.color, topic: c.topic,
  memberCount: c.member_count, postCount: c.post_count, isOfficial: c.is_official,
});

// ---------- Search ----------
const searchQuery = z.object({
  q: z.string().trim().min(1).max(100),
  type: z.enum(['all', 'posts', 'people', 'communities', 'categories', 'tags', 'discussions']).default('all'),
  category: z.string().max(40).optional(),
  sort: z.enum(['relevant', 'latest', 'top']).default('relevant'),
  cursor: z.coerce.number().int().min(0).default(0),
});

r.get('/search', ah(async (req, res) => {
  hit('search', req.user?.id || req.ip);
  const q = searchQuery.parse(req.query);
  const vid = req.user?.id || null;
  const term = q.q.replace(/^[#@]/, '');
  const like = `%${term.replace(/[%_\\]/g, '')}%`;
  const out = {};
  const want = (t) => q.type === 'all' || q.type === t;

  if (want('posts') || want('discussions')) {
    const params = [vid, q.q, like];
    let extra = '';
    if (q.category) { params.push(q.category); extra += ` AND p.category_slug = $${params.length}`; }
    if (q.type === 'discussions') extra += ` AND (p.purpose IN ('discussion','am_i_wrong','advice') OR p.comments_count > 0)`;
    const order = q.sort === 'latest' ? 'p.created_at DESC' : q.sort === 'top' ? 'p.reactions_total DESC, p.comments_count DESC' :
      `ts_rank(p.search, websearch_to_tsquery('english', $2)) DESC, p.created_at DESC`;
    const limit = q.type === 'all' ? 6 : 15;
    params.push(limit + 1, q.cursor);
    const rows = await many(
      `SELECT p.* FROM posts p WHERE ${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')}
         AND (p.search @@ websearch_to_tsquery('english', $2) OR p.title ILIKE $3 OR p.body ILIKE $3 OR $3 ILIKE ANY(SELECT '%' || t || '%' FROM unnest(p.tags) t))${extra}
         AND p.category_slug IS DISTINCT FROM '${ADVICE_CATEGORY}'
       ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    out.posts = await hydratePosts(rows.slice(0, limit), req.user, { preview: true });
    out.postsNextCursor = rows.length > limit ? q.cursor + limit : null;
  }
  if (want('people')) {
    // Only people who opted into discovery appear, plus exact username matches.
    const rows = await many(
      `SELECT u.* FROM users u WHERE u.status IN ('active','suspended')
         AND (u.discoverable OR lower(u.username) = lower($1))
         AND (u.username ILIKE $2 OR u.display_name ILIKE $2)
         ${vid ? `AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND ((b.blocker_id=$3 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$3)))` : ''}
       ORDER BY (lower(u.username) = lower($1)) DESC, u.username LIMIT 12`,
      vid ? [term, like, vid] : [term, like],
    );
    out.people = rows.map((u) => publicUser(u, { bio: u.is_private ? '' : u.bio }));
  }
  if (want('communities')) {
    const rows = await many(`SELECT * FROM communities WHERE status='active' AND (name ILIKE $1 OR description ILIKE $1 OR slug ILIKE $1 OR topic ILIKE $1) ORDER BY member_count DESC LIMIT 12`, [like]);
    out.communities = rows.map(serializeCommunityLite);
  }
  if (want('categories')) {
    const rows = await many(`SELECT * FROM categories WHERE is_active AND slug <> '${ADVICE_CATEGORY}' AND (name ILIKE $1 OR description ILIKE $1 OR $2 = ANY(filters)) ORDER BY sort`, [like, term.toLowerCase()]);
    out.categories = rows.map(serializeCategory);
  }
  if (want('tags')) {
    out.tags = await many(`SELECT t AS tag, count(*)::int AS n FROM posts p, unnest(p.tags) t WHERE p.status='published' AND t ILIKE $1 GROUP BY t ORDER BY n DESC LIMIT 12`, [like]);
  }
  if (vid && q.cursor === 0) {
    await query(`INSERT INTO search_history(user_id, query) VALUES ($1,$2) ON CONFLICT (user_id, query) DO UPDATE SET created_at=now()`, [vid, q.q.slice(0, 100)]);
    await query(`DELETE FROM search_history WHERE user_id=$1 AND query NOT IN (SELECT query FROM search_history WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10)`, [vid]);
  }
  res.json(out);
}));

r.get('/search/suggest', ah(async (req, res) => {
  const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(req.query);
  const vid = req.user?.id || null;
  if (!q) {
    const recent = vid ? await many(`SELECT query FROM search_history WHERE user_id=$1 ORDER BY created_at DESC LIMIT 8`, [vid]) : [];
    const trendingTags = await many(`SELECT t AS tag FROM posts p, unnest(p.tags) t WHERE p.status='published' AND p.created_at > now() - interval '7 days' GROUP BY t ORDER BY count(*) DESC LIMIT 6`);
    return res.json({ recent: recent.map((x) => x.query), trending: trendingTags.map((t) => t.tag), suggestions: [] });
  }
  const like = `${q.replace(/^[#@]/, '').replace(/[%_\\]/g, '')}%`;
  const [people, comms, tags, cats] = await Promise.all([
    many(`SELECT username, display_name, avatar_emoji, avatar_color, avatar_url FROM users WHERE status='active' AND discoverable AND (username ILIKE $1 OR display_name ILIKE $1) LIMIT 4`, [like]),
    many(`SELECT slug, name, emoji FROM communities WHERE status='active' AND (name ILIKE $1 OR slug ILIKE $1) ORDER BY member_count DESC LIMIT 4`, [like]),
    many(`SELECT DISTINCT t AS tag FROM posts p, unnest(p.tags) t WHERE p.status='published' AND t ILIKE $1 LIMIT 4`, [like]),
    many(`SELECT slug, name, emoji FROM categories WHERE is_active AND slug <> '${ADVICE_CATEGORY}' AND name ILIKE $1 LIMIT 3`, [like]),
  ]);
  res.json({
    suggestions: [
      ...cats.map((c) => ({ kind: 'category', label: c.name, emoji: c.emoji, to: `/c/${c.slug}` })),
      ...comms.map((c) => ({ kind: 'community', label: c.name, emoji: c.emoji, to: `/communities/${c.slug}` })),
      ...tags.map((t) => ({ kind: 'tag', label: `#${t.tag}`, to: `/tags/${t.tag}` })),
      ...people.map((u) => ({ kind: 'person', label: u.display_name, sub: `@${u.username}`, emoji: u.avatar_emoji, color: u.avatar_color, avatarUrl: u.avatar_url, to: `/u/${u.username}` })),
    ],
  });
}));

r.delete('/search/recent', requireAuth, ah(async (req, res) => {
  await query(`DELETE FROM search_history WHERE user_id=$1`, [req.user.id]);
  res.json({ ok: true });
}));

export default r;
export { CATEGORIES };
