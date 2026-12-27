import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';
import { ai, AiError } from '../src/lib/ai.js';
import { runAdvice, sweepAdvice } from '../src/lib/advice.js';
import { runDaily, tooSimilar } from '../src/lib/daily.js';
import { promoCount, COUNTER_START } from '../src/lib/counter.js';

const real = { ...ai };
after(() => Object.assign(ai, real));
const stub = (fn) => { ai.enabled = () => true; ai.generate = fn; };
const answer = (i, extra = {}) => ({ persona: `Voice ${i}`, emoji: '🎭', title: `Title ${i}`, opener: `Opener ${i}.`, advice: `Do sensible thing number ${i} today.`, closer: `Bye ${i}.`, ...extra });
const ask = async (u, body = 'I accidentally liked an old photo. What now?') =>
  (await u.post('/api/posts', { body, purpose: 'advice', type: 'advice', categorySlug: 'advice-corner', tags: ['social'] })).body.post;
const panel = async (u, id) => (await u.get(`/api/advice/${id}/panel`)).body.panel;
const settled = async (u, id) => { for (let i = 0; i < 100; i += 1) { const p = await panel(u, id); if (p.status !== 'pending') return p; await new Promise((r) => setTimeout(r, 20)); } throw new Error('never settled'); };

test('without a key the panel says it is unavailable and shows no made-up answers', async () => {
  const u = await makeUser();
  const q = await ask(u);
  const p = await panel(u, q.id);
  assert.equal(p.status, 'unavailable'); assert.deepEqual(p.answers, []);
  assert.equal((await u.post(`/api/advice/${q.id}/retry`, {})).status, 400);
});

test('a question gets at least five distinct answers, which can be reacted to and shared', async () => {
  let seen;
  stub(async (args) => { seen = args; return { tone: 'funny', answers: [1, 2, 3, 4, 5, 6].map((i) => answer(i)) }; });
  const u = await makeUser({ birthDate: '2005-01-01' });
  const q = await ask(u);
  const p = await settled(u, q.id);
  assert.equal(p.status, 'ready'); assert.ok(p.answers.length >= 5);
  assert.equal(new Set(p.answers.map((a) => a.advice)).size, p.answers.length);
  assert.match(seen.prompt, /liked an old photo/);
  assert.ok(!seen.prompt.includes(u.user.username) && !seen.prompt.includes(u.creds.email), 'nothing about the asker is sent');
  const feed = await anon().get('/api/advice');
  assert.ok(feed.body.items.find((x) => x.id === q.id).panel.answers.length >= 5);
  const r = await u.post(`/api/advice/answers/${p.answers[0].id}/react`, { kind: 'funny' });
  assert.equal(r.body.reactions.counts.funny, 1); assert.equal(r.body.reactions.mine, 'funny');
  const f = await makeUser({ birthDate: '2005-01-01' });
  assert.equal((await u.post('/api/chats/share', { answerId: p.answers[0].id, usernames: [f.user.username] })).status, 201);
  const id = (await f.get('/api/chats')).body.requests[0].id;
  const item = (await f.get(`/api/chats/${id}`)).body.items[0];
  assert.equal(item.answer.title, 'Title 1'); assert.match(item.answer.question.body, /old photo/);
  // The next question is told what was already used.
  await settled(u, (await ask(u, 'I sat on my friend’s cake. How do I recover?')).id);
  assert.match(seen.prompt, /Title 1/);
});

test('failures are reported honestly and can be retried; unsafe or too few answers never publish', async () => {
  const u = await makeUser(); const other = await makeUser();
  stub(async () => { throw new AiError('api_529'); });
  const q = await ask(u, 'My group project is just me. Help?');
  let p = await settled(u, q.id);
  assert.equal(p.status, 'failed'); assert.deepEqual(p.answers, []);
  stub(async () => ({ tone: 'funny', answers: [1, 2, 3, 4, 5].map((i) => answer(i, i === 2 ? { advice: 'Just add me on snap and we can talk.' } : {})) }));
  assert.equal((await other.post(`/api/advice/${q.id}/retry`, {})).status, 403);
  await u.post(`/api/advice/${q.id}/retry`, {});
  p = await settled(u, q.id);
  assert.equal(p.status, 'failed', 'four safe answers is not five');
  stub(async () => ({ tone: 'gentle', answers: [1, 2, 3, 4, 5].map((i) => answer(i)) }));
  await u.post(`/api/advice/${q.id}/retry`, {});
  p = await settled(u, q.id);
  assert.equal(p.status, 'ready'); assert.equal(p.tone, 'gentle');
});

test('someone in crisis gets real support, never jokes', async () => {
  let calls = 0;
  stub(async () => { calls += 1; return { tone: 'funny', answers: [1, 2, 3, 4, 5, 6].map((i) => answer(i)) }; });
  const u = await makeUser();
  const q = await ask(u, 'I want to die and I do not know who to tell');
  const res = await u.get(`/api/advice/${q.id}/panel`);
  assert.equal(res.body.panel.status, 'care'); assert.ok(res.body.support.lines.length); assert.equal(calls, 0);
  await runAdvice(q.id); assert.equal(calls, 0);
  // The model can also raise the flag itself.
  stub(async () => ({ tone: 'care', answers: [] }));
  assert.equal((await settled(u, (await ask(u, 'Someone at home keeps scaring me, what should I do?')).id)).status, 'care');
});

test('questions asked before the key was added are picked up later', async () => {
  Object.assign(ai, real);
  const u = await makeUser();
  const q = await ask(u, 'Why does my chair squeak only in exams?');
  assert.equal((await panel(u, q.id)).status, 'unavailable');
  stub(async () => ({ tone: 'funny', answers: [1, 2, 3, 4, 5].map((i) => answer(i)) }));
  await sweepAdvice();
  assert.equal((await panel(u, q.id)).status, 'ready');
});

test('daily TIMUs: once a day, ten drafts, nothing public until a person approves', async () => {
  const mod = await makeUser({ birthDate: '2004-01-01' });
  await query(`UPDATE users SET role='moderator' WHERE id=$1`, [mod.user.id]);
  await mod.post('/api/posts', { body: 'The lift doors closed on my tote bag and I rode down four floors holding one strap like a dog lead.', categorySlug: 'everyday-chaos' });
  let calls = 0;
  const nouns = ['kettle', 'umbrella', 'bus', 'goat', 'printer', 'sofa', 'balcony', 'trolley', 'jacket', 'whistle', 'sandwich', 'curtain', 'ladder', 'violin'];
  stub(async ({ prompt }) => {
    calls += 1;
    const cats = [...prompt.matchAll(/^\d+\. ([a-z-]+):/gm)].map((m) => m[1]);
    return { timus: cats.map((category, i) => ({ category, title: `The ${nouns[i]}`, tags: ['oops'], body: i === 0
      ? 'The lift doors closed on my tote bag and I rode down four floors holding one strap like a dog lead. Again.'
      : `${nouns[i]} ${nouns[(i + 3) % 14]} trouble number ${i}: my ${nouns[i]} met a ${nouns[(i + 5) % 14]} and neither ${nouns[(i + 7) % 14]} survived` })) };
  });
  const noon = new Date(); noon.setUTCHours(12);
  const out = await runDaily(noon);
  assert.equal(out.drafts, 10); assert.equal(out.published, 0);
  assert.equal(await runDaily(noon), null); assert.equal(calls, 1, 'only once per day');
  const { items } = (await mod.get('/api/admin/daily')).body;
  assert.equal(items.length, 10);
  assert.ok(!items.some((d) => d.body.includes('tote bag')), 'near-duplicates are dropped');
  assert.ok(new Set(items.map((d) => d.categorySlug)).size >= 8);
  assert.equal((await makeUser().then((u) => u.get('/api/admin/daily'))).status, 403);
  assert.equal((await anon().get('/api/feed?tab=latest')).body.items.filter((p) => p.editorial).length, 0);
  const pub = await mod.post(`/api/admin/daily/${items[0].id}`, { publish: true });
  const { post } = (await anon().get(`/api/posts/${pub.body.postId}`)).body;
  assert.equal(post.editorial, true); assert.equal(post.author.displayName, 'TIMU Originals');
  assert.equal((await mod.post(`/api/admin/daily/${items[0].id}`, { publish: true })).status, 404, 'cannot publish twice');
  await mod.post(`/api/admin/daily/${items[1].id}`, { publish: false });
  assert.equal((await mod.get('/api/admin/daily')).body.items.length, 8);
  assert.equal(tooSimilar('a b c d e f', 'a b c d e g'), true);
});

test('counter starts at 2,800, never goes down and says what it is', async () => {
  const t0 = new Date('2027-01-01T00:00:00Z').getTime();
  assert.equal(promoCount(t0, t0), COUNTER_START); assert.equal(COUNTER_START, 2800);
  let last = 0;
  for (let m = 0; m < 60 * 24 * 7; m += 3) { const n = promoCount(t0, t0 + m * 60e3); assert.ok(n >= last && n - Math.max(last, 2800) <= 1); last = n; }
  assert.ok(last > 3200);
  const { body } = await anon().get('/api/counter');
  assert.equal(body.kind, 'promo'); assert.ok(body.count >= 2800);
});

test('Communities is gone from the API, and its posts are still readable', async () => {
  for (const url of ['/api/communities', '/api/communities/books']) assert.equal((await anon().get(url)).status, 404);
  const u = await makeUser();
  const { body: { post } } = await u.post('/api/posts', { body: 'Old group post about my bookshelf', categorySlug: 'hot-takes' });
  const { rows: [c] } = await query(`INSERT INTO communities(slug, name) VALUES ('old-books','Old Books') RETURNING id`);
  await query(`UPDATE posts SET community_id=$2 WHERE id=$1`, [post.id, c.id]);
  assert.ok((await u.get('/api/feed?tab=latest&category=hot-takes')).body.items.some((p) => p.id === post.id));
  assert.ok(!('communities' in (await u.get('/api/explore')).body));
});
