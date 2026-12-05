import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';
import { recountReactions } from '../src/lib/postsvc.js';

test('demo reaction counts add to, and never overwrite, genuine reactions', async () => {
  const a = await makeUser({ birthDate: '2005-01-01' });
  const b = await makeUser({ birthDate: '2005-01-01' });
  const { body: { post } } = await a.post('/api/posts', { body: 'Demo engagement check', categorySlug: 'school-life', purpose: 'sharing' });
  await b.post(`/api/posts/${post.id}/react`, { kind: 'funny' });
  await query(`UPDATE posts SET demo_reaction_counts='{"funny":10,"fire":5}'::jsonb WHERE id=$1`, [post.id]);
  await recountReactions('posts', 'post_id', 'post_reactions', post.id);
  const r = await b.get(`/api/posts/${post.id}`);
  assert.equal(r.body.post.reactions.counts.funny, 11);
  assert.equal(r.body.post.reactions.counts.fire, 5);
  assert.equal(r.body.post.reactions.total, 16);
  assert.equal(r.body.post.reactions.mine, 'funny');
  // A real user un-reacting only removes their own reaction.
  await b.post(`/api/posts/${post.id}/react`, { kind: null });
  const r2 = await b.get(`/api/posts/${post.id}`);
  assert.equal(r2.body.post.reactions.counts.funny, 10);
  assert.equal(r2.body.post.reactions.total, 15);
  const { rows: [{ n }] } = await query('SELECT count(*)::int n FROM post_reactions WHERE post_id=$1', [post.id]);
  assert.equal(n, 0);
});

test('leaderboard is TIMUs only, ranked by total reactions, and hides private data', async () => {
  const a = await makeUser({ birthDate: '2005-01-01' });
  const { body: { post: low } } = await a.post('/api/posts', { body: 'Leaderboard low', categorySlug: 'today-i-messed-up', purpose: 'laugh' });
  const { body: { post: high } } = await a.post('/api/posts', { body: 'Today I messed up by testing the leaderboard', categorySlug: 'today-i-messed-up', purpose: 'laugh', anon: true });
  await query(`UPDATE posts SET demo_reaction_counts='{"relatable":90000}'::jsonb WHERE id=$1`, [high.id]);
  await query(`UPDATE posts SET demo_reaction_counts='{"relatable":80000}'::jsonb WHERE id=$1`, [low.id]);
  await recountReactions('posts', 'post_id', 'post_reactions', high.id); await recountReactions('posts', 'post_id', 'post_reactions', low.id);
  const { body: { post: other } } = await a.post('/api/posts', { body: 'Not a TIMU', categorySlug: 'friendship', purpose: 'sharing' });
  await query(`UPDATE posts SET demo_reaction_counts='{"fire":99000}'::jsonb WHERE id=$1`, [other.id]);
  await recountReactions('posts', 'post_id', 'post_reactions', other.id);
  const res = await anon().get('/api/leaderboard');
  assert.ok(res.body.items.every((p) => p.category.slug === 'today-i-messed-up'), 'only TIMUs');
  assert.equal(res.status, 200);
  assert.ok(res.body.items.length <= 10);
  assert.equal(res.body.items[0].id, high.id);
  assert.equal(res.body.items[1].id, low.id);
  const totals = res.body.items.map((p) => p.reactions.total);
  assert.deepEqual(totals, [...totals].sort((x, y) => y - x));
  const s = JSON.stringify(res.body);
  assert.ok(!s.includes(a.creds.email), 'no emails');
  assert.ok(!s.includes(a.user.username) || res.body.items[0].author.anon, 'anonymous author not revealed');
  assert.equal(res.body.items[0].author.username, undefined);
});

test('community member counts include demo members on recount', async () => {
  const u = await makeUser({ birthDate: '2005-01-01' });
  const before = await anon().get('/api/communities/books');
  await query(`UPDATE communities SET demo_members=500 WHERE slug='books'`);
  await u.post('/api/communities/books/join', {});
  const after = await anon().get('/api/communities/books');
  assert.equal(after.body.community.memberCount, before.body.community.memberCount + 501);
  await query(`UPDATE communities SET demo_members=0 WHERE slug='books'`);
});
