import { many } from '../db/index.js';
import { anonLook } from './anon.js';
import { REACTION_KINDS, POST_REACTION_KINDS } from './content.js';
import { isStaff, ageFrom } from './auth.js';
import { matchesMutedWords } from './moderation.js';

export function publicUser(u, extra = {}) {
  if (!u) return null;
  if (u.status === 'deleted') return { id: null, username: 'deleted', displayName: 'Deleted account', avatarEmoji: '👻', avatarColor: '#94a3b8', deleted: true };
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    avatarEmoji: u.avatar_emoji,
    avatarColor: u.avatar_color,
    isTeam: u.role === 'admin',
    isDemo: u.is_demo || undefined,
    ...extra,
  };
}

/** Private fields only ever returned to the account owner. */
export function selfUser(u) {
  return {
    ...publicUser(u),
    email: u.email,
    bio: u.bio,
    pronouns: u.pronouns,
    role: u.role,
    status: u.status,
    suspendedUntil: u.suspended_until,
    age: ageFrom(u.birth_date),
    isMinor: ageFrom(u.birth_date) < 18,
    isPrivate: u.is_private,
    discoverable: u.discoverable,
    hideCounts: u.hide_counts,
    allowMentions: u.allow_mentions,
    sensitiveBlur: u.sensitive_blur,
    notifPrefs: u.notif_prefs,
    mutedWords: u.muted_words,
    interests: u.interests,
    onboarded: u.onboarded,
    streakEnabled: u.streak_enabled !== false,
    createdAt: u.created_at,
  };
}

const anonAuthor = (name, isOp) => ({ anon: true, displayName: name || 'Anonymous', ...anonLook(name), isOp: !!isOp });

const pick = (counts, kinds = REACTION_KINDS) => {
  const out = {};
  for (const k of kinds) out[k] = Number(counts?.[k] || 0);
  return out;
};

/**
 * Turn raw post rows into API objects for a specific viewer, batch-loading
 * authors, categories, communities, the viewer's reactions/bookmarks/votes and polls.
 * Anonymous posts never include author ids.
 */
export async function hydratePosts(rows, viewer, opts = {}) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const vid = viewer?.id || null;
  const authorIds = [...new Set(rows.filter((r) => !r.is_anon).map((r) => r.author_id))];
  const catSlugs = [...new Set(rows.map((r) => r.category_slug).filter(Boolean))];
  const commIds = [...new Set(rows.map((r) => r.community_id).filter(Boolean))];
  const pollIds = rows.filter((r) => r.type === 'poll').map((r) => r.id);

  const [authors, cats, comms, myReacts, myMarks, options, myVotes, myMods] = await Promise.all([
    authorIds.length ? many('SELECT * FROM users WHERE id = ANY($1::uuid[])', [authorIds]) : [],
    catSlugs.length ? many('SELECT slug, name, emoji, color, sensitive FROM categories WHERE slug = ANY($1::text[])', [catSlugs]) : [],
    commIds.length ? many('SELECT id, slug, name, emoji, color FROM communities WHERE id = ANY($1::uuid[])', [commIds]) : [],
    vid ? many('SELECT post_id, kind FROM post_reactions WHERE user_id = $1 AND post_id = ANY($2::uuid[])', [vid, ids]) : [],
    vid ? many('SELECT post_id FROM bookmarks WHERE user_id = $1 AND post_id = ANY($2::uuid[])', [vid, ids]) : [],
    pollIds.length ? many('SELECT id, post_id, label, position, votes FROM poll_options WHERE post_id = ANY($1::uuid[]) ORDER BY position', [pollIds]) : [],
    vid && pollIds.length ? many('SELECT post_id, option_id FROM poll_votes WHERE user_id = $1 AND post_id = ANY($2::uuid[])', [vid, pollIds]) : [],
    vid && commIds.length ? many(`SELECT community_id FROM community_members WHERE user_id = $1 AND role IN ('moderator','owner') AND status='active' AND community_id = ANY($2::uuid[])`, [vid, commIds]) : [],
  ]);
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const catMap = new Map(cats.map((c) => [c.slug, c]));
  const commMap = new Map(comms.map((c) => [c.id, c]));
  const reactMap = new Map(myReacts.map((r) => [r.post_id, r.kind]));
  const markSet = new Set(myMarks.map((m) => m.post_id));
  const voteMap = new Map(myVotes.map((v) => [v.post_id, v.option_id]));
  const modSet = new Set(myMods.map((m) => m.community_id));
  const optMap = new Map();
  for (const o of options) {
    if (!optMap.has(o.post_id)) optMap.set(o.post_id, []);
    optMap.get(o.post_id).push(o);
  }
  const staff = isStaff(viewer);

  return rows.map((p) => {
    const isMine = vid && p.author_id === vid;
    let poll = null;
    if (p.type === 'poll') {
      const opts2 = optMap.get(p.id) || [];
      const total = opts2.reduce((s, o) => s + Number(o.votes), 0);
      const myVote = voteMap.get(p.id) || null;
      const closed = p.poll_ends_at ? new Date(p.poll_ends_at) <= new Date() : false;
      const reveal = !!myVote || closed || isMine;
      poll = {
        endsAt: p.poll_ends_at,
        closed,
        totalVotes: total,
        myVote,
        options: opts2.map((o) => ({ id: o.id, label: o.label, votes: reveal ? Number(o.votes) : null, pct: reveal && total ? Math.round((Number(o.votes) / total) * 100) : null })),
      };
    }
    const cat = p.category_slug ? catMap.get(p.category_slug) : null;
    const comm = p.community_id ? commMap.get(p.community_id) : null;
    const mutedHit = viewer?.muted_words?.length && !isMine && matchesMutedWords(`${p.title} ${p.body} ${(p.tags || []).join(' ')}`, viewer.muted_words);
    return {
      id: p.id,
      author: p.is_anon ? anonAuthor(p.anon_name, false) : publicUser(authorMap.get(p.author_id)),
      isAnon: p.is_anon,
      isMine: !!isMine,
      category: cat ? { slug: cat.slug, name: cat.name, emoji: cat.emoji, color: cat.color } : null,
      community: comm ? { id: comm.id, slug: comm.slug, name: comm.name, emoji: comm.emoji, color: comm.color } : null,
      type: p.type,
      purpose: p.purpose,
      title: p.title,
      body: opts.preview && p.body.length > 600 ? p.body.slice(0, 600) + '…' : p.body,
      truncated: !!(opts.preview && p.body.length > 600),
      tags: p.tags,
      images: p.images,
      poll,
      status: p.status,
      removedReason: isMine || staff ? p.removed_reason : undefined,
      contentWarning: p.content_warning || (cat?.sensitive && p.purpose === 'venting'),
      mutedWordHit: !!mutedHit,
      pinned: p.is_pinned,
      promptId: p.prompt_id,
      reactions: { counts: pick(p.reaction_counts, POST_REACTION_KINDS), total: p.reactions_total, mine: reactMap.get(p.id) || null },
      commentsCount: p.comments_count,
      sharesCount: p.shares_count,
      bookmarked: markSet.has(p.id),
      canModerate: staff || (p.community_id && modSet.has(p.community_id)) || false,
      isDemo: p.is_demo || undefined,
      createdAt: p.created_at,
      editedAt: p.edited_at,
    };
  });
}

export async function hydrateComments(rows, viewer, post) {
  if (!rows.length) return [];
  const vid = viewer?.id || null;
  const ids = rows.map((r) => r.id);
  const authorIds = [...new Set(rows.filter((r) => !r.is_anon).map((r) => r.author_id))];
  const [authors, mine] = await Promise.all([
    authorIds.length ? many('SELECT * FROM users WHERE id = ANY($1::uuid[])', [authorIds]) : [],
    vid ? many('SELECT comment_id, kind FROM comment_reactions WHERE user_id = $1 AND comment_id = ANY($2::uuid[])', [vid, ids]) : [],
  ]);
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const mineMap = new Map(mine.map((m) => [m.comment_id, m.kind]));
  return rows.map((c) => {
    const removed = c.status === 'removed' || c.status === 'deleted';
    const isOp = post && c.author_id === post.author_id;
    let author;
    if (removed) author = null;
    else if (c.is_anon) author = anonAuthor(c.anon_name, isOp && post.is_anon);
    else author = publicUser(authorMap.get(c.author_id), { isOp: isOp && !post.is_anon });
    return {
      id: c.id,
      postId: c.post_id,
      parentId: c.parent_id,
      depth: c.depth,
      author,
      isMine: !!vid && c.author_id === vid && !removed,
      body: removed ? null : c.body,
      status: c.status,
      reactions: { counts: pick(c.reaction_counts), total: c.reactions_total, mine: mineMap.get(c.id) || null },
      repliesCount: c.replies_count,
      createdAt: c.created_at,
      editedAt: c.edited_at,
      mutedWordHit: !removed && viewer?.muted_words?.length && c.author_id !== vid ? matchesMutedWords(c.body, viewer.muted_words) : false,
    };
  });
}
