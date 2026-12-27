import { Router } from 'express';
import { z } from 'zod';
import { one, many, query, tx } from '../db/index.js';
import { ah, bad, forbidden, notFound, HttpError } from '../lib/errors.js';
import { requireAuth, requireActive, isMinor } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, uuid } from '../lib/validate.js';
import { analyzeText, CRISIS_RESOURCES } from '../lib/moderation.js';
import { systemReport } from '../lib/safety.js';
import { publicUser, hydratePosts } from '../lib/serialize.js';
import { getVisiblePost } from '../lib/postsvc.js';
import { hiddenAuthorFilter, livePostFilter } from '../lib/visibility.js';
import { emitUser } from '../lib/realtime.js';
import { serializeAnswer } from '../lib/advice.js';

/**
 * One-to-one chats. Every route checks that the caller is one of the two members.
 *
 * Unsolicited contact is limited:
 *  - a message from someone you don't follow arrives as a request, capped at a few messages until you accept;
 *  - adults and under-18s can only chat when the under-18 follows the adult;
 *  - people choose who may start a chat with them, and blocks work both ways.
 */
const r = Router();
r.use(requireAuth);

export const REQUEST_LIMIT = 3;
const CLOSED = 'This person isn’t taking new chats right now.';

const otherId = (c, me) => (c.user_a === me ? c.user_b : c.user_a);
const follows = async (a, b) => !!(await one(`SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=$2 AND status='active'`, [a, b]));
const blockBetween = (a, b) => one(
  `SELECT bool_or(blocker_id=$1) AS mine, bool_or(blocker_id=$2) AS theirs FROM blocks WHERE scope='full' AND ((blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1))`, [a, b]);

/** Why `me` can't start a chat with `them` (null = they can). */
async function startProblem(me, them) {
  if (them.is_demo || them.is_editorial || them.status !== 'active') return CLOSED;
  const theyFollow = await follows(them.id, me.id);
  if (isMinor(me) !== isMinor(them)) {
    if (isMinor(me)) { if (!(await follows(me.id, them.id))) return 'Follow this person first, then you can chat with them.'; }
    else if (!theyFollow) return CLOSED;
  }
  if (them.allow_dms === 'none' || (them.allow_dms === 'following' && !theyFollow)) return CLOSED;
  return null;
}

async function loadPerson(username, me) {
  const u = await one(`SELECT * FROM users WHERE lower(username)=lower($1) AND status IN ('active','suspended')`, [String(username).replace(/^@/, '')]);
  if (!u) throw notFound('Nobody here has that username.');
  if (u.id === me.id) throw bad('Talking to yourself is a different app.');
  const b = await blockBetween(me.id, u.id);
  if (b?.theirs) throw notFound('Nobody here has that username.');
  if (b?.mine) throw forbidden('You’ve blocked this person. Unblock them to chat.');
  return u;
}

async function openConversation(me, them) {
  const [a, b] = [me.id, them.id].sort();
  let c = await one(`SELECT * FROM conversations WHERE user_a=$1 AND user_b=$2`, [a, b]);
  if (c && c.status !== 'new') return c;
  const problem = await startProblem(me, them);
  if (problem) throw forbidden(problem);
  if (!c) {
    hit('chatStart', me.id);
    await query(`INSERT INTO conversations(user_a, user_b) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [a, b]);
    c = await one(`SELECT * FROM conversations WHERE user_a=$1 AND user_b=$2`, [a, b]);
    await query(`INSERT INTO conversation_members(conversation_id, user_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING`, [c.id, a, b]);
  }
  return c;
}

async function loadConversation(id, me) {
  const c = uuid.safeParse(id).success ? await one(`SELECT * FROM conversations WHERE id=$1 AND $2 IN (user_a, user_b)`, [id, me.id]) : null;
  if (!c) throw notFound('This chat doesn’t exist, or it isn’t yours.');
  return c;
}

/** What this chat looks like from `me`'s side. A declined request still just looks unanswered to its sender. */
const stateFor = (c, me) => {
  if (c.status === 'active' || c.status === 'new') return c.status;
  if (c.requested_by === me) return 'request_out';
  return c.status === 'declined' ? 'declined' : 'request_in';
};

/** Turn message rows into API objects, embedding live TIMU / advice cards the viewer is allowed to see. */
async function hydrateMessages(rows, viewer) {
  const live = rows.filter((m) => m.status === 'published');
  const ids = (k) => [...new Set(live.map((m) => m[k]).filter(Boolean))];
  const answers = ids('answer_id').length ? await many(`SELECT * FROM advice_answers WHERE id = ANY($1::uuid[]) AND status='published'`, [ids('answer_id')]) : [];
  const postIds = [...new Set([...ids('post_id'), ...answers.map((a) => a.post_id)])];
  const posts = postIds.length
    ? await hydratePosts(await many(`SELECT p.* FROM posts p WHERE p.id = ANY($2::uuid[]) AND ${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')}`, [viewer.id, postIds]), viewer, { preview: true })
    : [];
  const pm = new Map(posts.map((p) => [p.id, p]));
  const am = new Map(answers.map((a) => [a.id, a]));
  const card = (p) => p && {
    id: p.id, title: p.title, body: p.body, type: p.type, category: p.category, contentWarning: p.contentWarning,
    author: { anon: !!p.author?.anon, username: p.author?.username, displayName: p.author?.displayName }, reactions: p.reactions, editorial: p.editorial,
  };
  return rows.map((m) => {
    const gone = m.status !== 'published';
    const a = am.get(m.answer_id);
    const q = a && pm.get(a.post_id);
    return {
      id: m.id, conversationId: m.conversation_id, kind: m.kind, status: m.status, mine: m.sender_id === viewer.id, createdAt: m.created_at,
      body: gone ? '' : m.body,
      post: gone || m.kind !== 'post' ? null : card(pm.get(m.post_id)) || null,
      answer: gone || m.kind !== 'answer' || !q ? null : { ...serializeAnswer(a), question: card(q) },
    };
  });
}

const previewOf = (m) => {
  if (!m) return '';
  if (m.status === 'deleted') return 'Message deleted';
  if (m.status === 'removed') return 'Removed by moderators';
  if (m.body) return m.body.slice(0, 120);
  return m.kind === 'post' ? 'Sent a TIMU' : m.kind === 'answer' ? 'Sent some advice' : '';
};

const LIST_SQL = `
  SELECT c.*, m.last_read_at, m.cleared_at, row_to_json(l) AS last, row_to_json(u) AS other,
    (SELECT count(*)::int FROM dm_messages x WHERE x.conversation_id=c.id AND x.sender_id<>$1 AND x.status='published' AND x.created_at > m.last_read_at) AS unread,
    EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND b.blocker_id=$1 AND b.blocked_id=u.id) AS i_blocked,
    EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND b.blocker_id=u.id AND b.blocked_id=$1) AS they_blocked
  FROM conversation_members m
  JOIN conversations c ON c.id=m.conversation_id
  JOIN (SELECT id, username, display_name, avatar_url, avatar_emoji, avatar_color, role, status, is_editorial FROM users) u
    ON u.id = CASE WHEN c.user_a=$1 THEN c.user_b ELSE c.user_a END
  LEFT JOIN LATERAL (SELECT sender_id, kind, body, status, created_at FROM dm_messages d WHERE d.conversation_id=c.id
      AND (m.cleared_at IS NULL OR d.created_at > m.cleared_at) ORDER BY d.created_at DESC LIMIT 1) l ON true
  WHERE m.user_id=$1`;

function shapeConversation(row, me) {
  const state = stateFor(row, me);
  const closed = row.i_blocked || row.they_blocked || row.other.status !== 'active';
  return {
    id: row.id, state, unread: row.unread,
    other: publicUser(row.other),
    last: row.last ? { preview: previewOf(row.last), mine: row.last.sender_id === me, at: row.last.created_at } : null,
    blocked: row.i_blocked, canSend: !closed,
  };
}
const shapeOne = async (id, me) => {
  const row = await one(`${LIST_SQL} AND c.id=$2`, [me, id]);
  return row && shapeConversation(row, me);
};

// ---------- Conversation list & search ----------
r.get('/', ah(async (req, res) => {
  const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(req.query);
  const params = [req.user.id];
  let extra = '';
  if (q) {
    params.push(`%${q.replace(/^@/, '').replace(/[%_\\]/g, '\\$&')}%`);
    extra = ` AND (u.username ILIKE $2 OR u.display_name ILIKE $2 OR EXISTS (SELECT 1 FROM dm_messages s WHERE s.conversation_id=c.id AND s.status='published'
      AND s.body ILIKE $2 AND (m.cleared_at IS NULL OR s.created_at > m.cleared_at)))`;
  }
  const rows = await many(`${LIST_SQL}${extra} AND l.created_at IS NOT NULL ORDER BY l.created_at DESC LIMIT 200`, params);
  const all = rows.filter((x) => !x.i_blocked).map((x) => shapeConversation(x, req.user.id)).filter((x) => x.state !== 'declined');
  res.json({ chats: all.filter((x) => x.state !== 'request_in'), requests: all.filter((x) => x.state === 'request_in') });
}));

/** Unread chats (not messages), including requests waiting for an answer. */
async function unreadChats(userId) {
  const row = await one(
    `SELECT count(*)::int AS n FROM conversation_members m JOIN conversations c ON c.id=m.conversation_id
     WHERE m.user_id=$1 AND (c.status='active' OR (c.status='request' AND c.requested_by IS DISTINCT FROM $1))
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND b.blocker_id=$1 AND b.blocked_id IN (c.user_a, c.user_b))
       AND EXISTS (SELECT 1 FROM dm_messages x WHERE x.conversation_id=c.id AND x.sender_id<>$1 AND x.status='published' AND x.created_at > m.last_read_at)`, [userId]);
  return row.n;
}
r.get('/unread', ah(async (req, res) => res.json({ unread: await unreadChats(req.user.id) })));

// ---------- People directory ----------
// Partial matches cover people who chose to be findable plus people you already know;
// anyone can be found by typing their exact username.
r.get('/people', ah(async (req, res) => {
  hit('search', req.user.id);
  const { q } = z.object({ q: z.string().trim().max(40).default('') }).parse(req.query);
  const term = q.replace(/^@/, '').toLowerCase();
  const like = `%${term.replace(/[%_\\]/g, '\\$&')}%`;
  const known = `(EXISTS (SELECT 1 FROM follows f WHERE f.status='active' AND ((f.follower_id=$1 AND f.followee_id=u.id) OR (f.follower_id=u.id AND f.followee_id=$1)))
      OR EXISTS (SELECT 1 FROM conversations c WHERE c.last_message_at IS NOT NULL AND c.status='active' AND ((c.user_a=$1 AND c.user_b=u.id) OR (c.user_b=$1 AND c.user_a=u.id))))`;
  const rows = await many(
    `SELECT u.*, ${known} AS known FROM users u WHERE u.id<>$1 AND u.status='active' AND NOT u.is_demo AND NOT u.is_editorial
       AND (lower(u.username)=$2 OR ((u.discoverable OR ${known}) AND (u.username ILIKE $3 OR u.display_name ILIKE $3)))
       AND ($2 <> '' OR ${known})
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND ((b.blocker_id=$1 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$1)))
     ORDER BY (lower(u.username)=$2) DESC, ${known} DESC, (u.username ILIKE ltrim($3,'%')) DESC, u.username LIMIT 20`, [req.user.id, term, like]);
  res.json({ people: rows.map((u) => publicUser(u, { known: u.known })) });
}));

// ---------- Sending ----------
/** Safety-check text. Returns the moderation result, or throws with a message for the sender. */
async function screen(user, body) {
  const mod = analyzeText(body, { kind: 'chat', accountAgeHours: (Date.now() - new Date(user.created_at)) / 36e5 });
  if (mod.action === 'hold' || mod.action === 'block') {
    if (mod.priority >= 3) await systemReport({ targetType: 'user', targetId: user.id, ownerId: user.id, reasons: mod.reasons, priority: mod.priority, excerpt: `Blocked chat message: ${body}` });
    const msg = mod.action === 'block' ? mod.message : mod.reasons.some((x) => x.startsWith('spam')) ? 'That message has too many links to send right now.' : 'That message can’t be sent. Try saying it without threats or real people’s details.';
    throw bad(msg, { code: 'moderation_blocked', reasons: mod.reasons });
  }
  return mod;
}

/** Send one message into a conversation, applying request limits. Pushes it to both people live. */
async function send(user, conv, { kind = 'text', body = '', postId = null, answerId = null }, mod) {
  const them = await one(`SELECT * FROM users WHERE id=$1`, [otherId(conv, user.id)]);
  const b = await blockBetween(user.id, them.id);
  if (b?.mine) throw forbidden('You’ve blocked this person. Unblock them to chat.');
  if (b?.theirs || them.status !== 'active') throw forbidden('This chat is closed.');
  const mineNow = stateFor(conv, user.id);
  if (mineNow === 'new' || mineNow === 'declined') {
    const problem = await startProblem(user, them);
    if (problem) throw forbidden(problem);
  }
  const followed = await follows(them.id, user.id);
  const row = await tx(async (t) => {
    const c = (await t.query(`SELECT * FROM conversations WHERE id=$1 FOR UPDATE`, [conv.id])).rows[0];
    let status = c.status;
    let by = c.requested_by;
    if (status === 'new') { status = followed ? 'active' : 'request'; by = user.id; }
    else if (status !== 'active' && by !== user.id) status = 'active'; // replying to a request accepts it
    else if (status !== 'active') {
      if (followed && status === 'request') status = 'active';
      else {
        const n = (await t.query(`SELECT count(*)::int AS n FROM dm_messages WHERE conversation_id=$1 AND sender_id=$2`, [c.id, user.id])).rows[0].n;
        if (n >= REQUEST_LIMIT) throw new HttpError(403, 'They haven’t accepted your request yet. Give it a minute (or a week).', { code: 'request_pending' });
      }
    }
    const m = (await t.query(`INSERT INTO dm_messages(conversation_id, sender_id, kind, body, post_id, answer_id, created_at) VALUES ($1,$2,$3,$4,$5,$6,clock_timestamp()) RETURNING *`,
      [c.id, user.id, kind, body, postId, answerId])).rows[0];
    await t.query(`UPDATE conversations SET status=$2, requested_by=$3, last_message_at=$4 WHERE id=$1`, [c.id, status, by, m.created_at]);
    await t.query(`UPDATE conversation_members SET last_read_at=$3 WHERE conversation_id=$1 AND user_id=$2`, [c.id, user.id, m.created_at]);
    return { ...m, convStatus: status };
  });
  // Friends teasing each other isn't a report; strangers, probing questions and crisis signals are.
  const reasons = (mod?.reasons || []).filter((x) => row.convStatus !== 'active' || !['possible_harassment', 'spam_caps', 'spam_repetition'].includes(x));
  if (reasons.length) await systemReport({ targetType: 'dm_message', targetId: row.id, ownerId: user.id, reasons, priority: mod.priority, excerpt: body });

  const [mine] = await hydrateMessages([row], user);
  const chat = await shapeOne(conv.id, user.id);
  emitUser(user.id, 'dm:message', { message: mine, chat });
  if (row.convStatus !== 'declined') {
    const [theirs] = await hydrateMessages([row], them);
    const notifyThem = { messages: true, ...(them.notif_prefs || {}) }.messages !== false;
    emitUser(them.id, 'dm:message', { message: theirs, chat: await shapeOne(conv.id, them.id), toast: notifyThem });
    emitUser(them.id, 'dm:unread', await unreadChats(them.id));
  }
  return { message: mine, chat };
}

// Open (or find) the chat with someone.
r.post('/with/:username', requireActive, ah(async (req, res) => {
  const them = await loadPerson(req.params.username, req.user);
  const c = await openConversation(req.user, them);
  res.json({ chat: await shapeOne(c.id, req.user.id) });
}));

// Send a TIMU or a piece of advice to one or more friends.
r.post('/share', requireActive, ah(async (req, res) => {
  const d = z.object({
    postId: uuid.optional(), answerId: uuid.optional(),
    usernames: z.array(z.string().max(30)).min(1, 'Pick someone to send it to.').max(10, 'Up to 10 people at a time.'),
    note: text(0, 500, 'Message').default(''),
  }).refine((x) => !!x.postId !== !!x.answerId, 'Choose one thing to share.').parse(req.body);
  let postId = d.postId;
  if (d.answerId) {
    const a = await one(`SELECT post_id FROM advice_answers WHERE id=$1 AND status='published'`, [d.answerId]);
    if (!a) throw notFound('That advice isn’t available any more.');
    postId = a.post_id;
  }
  const p = await getVisiblePost(postId, req.user);
  if (p.status !== 'published') throw bad('Only published TIMUs can be sent.');
  const mod = d.note ? await screen(req.user, d.note) : null;
  const results = [];
  for (const name of [...new Set(d.usernames.map((x) => x.replace(/^@/, '').toLowerCase()))]) {
    try {
      hit('chat', req.user.id);
      const them = await loadPerson(name, req.user);
      const c = await openConversation(req.user, them);
      const { chat } = await send(req.user, c, { kind: d.answerId ? 'answer' : 'post', body: d.note, postId: d.answerId ? null : p.id, answerId: d.answerId || null }, mod);
      results.push({ username: them.username, ok: true, chatId: chat.id });
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      results.push({ username: name, ok: false, error: e.message });
    }
  }
  const sent = results.filter((x) => x.ok).length;
  if (!sent) throw bad(results[0].error, { results });
  await query(`UPDATE posts SET shares_count = shares_count + $2 WHERE id=$1`, [p.id, sent]);
  res.status(201).json({ results, sent, support: mod?.crisis ? CRISIS_RESOURCES : null });
}));

// ---------- One conversation ----------
r.get('/:id', ah(async (req, res) => {
  const c = await loadConversation(req.params.id, req.user);
  const { before } = z.object({ before: uuid.optional() }).parse(req.query);
  const rows = await many(
    `SELECT d.* FROM dm_messages d JOIN conversation_members m ON m.conversation_id=d.conversation_id AND m.user_id=$2
     WHERE d.conversation_id=$1 AND (m.cleared_at IS NULL OR d.created_at > m.cleared_at)
       AND ($3::uuid IS NULL OR d.created_at < (SELECT created_at FROM dm_messages WHERE id=$3 AND conversation_id=$1))
     ORDER BY d.created_at DESC LIMIT 41`, [c.id, req.user.id, before || null]);
  res.json({ chat: await shapeOne(c.id, req.user.id), items: await hydrateMessages(rows.slice(0, 40).reverse(), req.user), hasMore: rows.length > 40 });
}));

r.post('/:id/messages', requireActive, ah(async (req, res) => {
  const { body } = z.object({ body: text(1, 1000, 'Message') }).parse(req.body);
  const c = await loadConversation(req.params.id, req.user);
  hit('chat', req.user.id);
  const mod = await screen(req.user, body);
  const out = await send(req.user, c, { body }, mod);
  res.status(201).json({ ...out, support: mod.crisis ? CRISIS_RESOURCES : null });
}));

r.post('/:id/read', ah(async (req, res) => {
  const c = await loadConversation(req.params.id, req.user);
  await query(`UPDATE conversation_members SET last_read_at=clock_timestamp() WHERE conversation_id=$1 AND user_id=$2`, [c.id, req.user.id]);
  const unread = await unreadChats(req.user.id);
  emitUser(req.user.id, 'dm:unread', unread);
  res.json({ unread });
}));

r.post('/:id/request', requireActive, ah(async (req, res) => {
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  const c = await loadConversation(req.params.id, req.user);
  if (stateFor(c, req.user.id) !== 'request_in') throw bad('There’s no request to answer here.');
  await query(`UPDATE conversations SET status=$2 WHERE id=$1 AND status='request'`, [c.id, accept ? 'active' : 'declined']);
  if (accept) emitUser(otherId(c, req.user.id), 'dm:chat', await shapeOne(c.id, otherId(c, req.user.id)));
  emitUser(req.user.id, 'dm:unread', await unreadChats(req.user.id));
  res.json({ chat: await shapeOne(c.id, req.user.id) });
}));

// Clears the chat for you only; the other person keeps their copy.
r.delete('/:id', ah(async (req, res) => {
  const c = await loadConversation(req.params.id, req.user);
  await query(`UPDATE conversation_members SET cleared_at=clock_timestamp(), last_read_at=clock_timestamp() WHERE conversation_id=$1 AND user_id=$2`, [c.id, req.user.id]);
  emitUser(req.user.id, 'dm:unread', await unreadChats(req.user.id));
  res.json({ ok: true });
}));

// Take back your own message. It leaves a "deleted" marker and stays reportable.
r.delete('/:id/messages/:messageId', ah(async (req, res) => {
  const c = await loadConversation(req.params.id, req.user);
  const m = await one(`UPDATE dm_messages SET status='deleted' WHERE id=$1 AND conversation_id=$2 AND sender_id=$3 AND status='published' RETURNING id`, [uuid.parse(req.params.messageId), c.id, req.user.id]);
  if (!m) throw notFound();
  for (const u of [c.user_a, c.user_b]) emitUser(u, 'dm:removed', { id: m.id, conversationId: c.id, status: 'deleted' });
  res.json({ ok: true });
}));

export default r;
