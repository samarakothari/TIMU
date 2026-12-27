import test from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';

const adult = { birthDate: '2005-03-01' };
const timu = async (u, body, extra = {}) => (await u.post('/api/posts', { body, categorySlug: 'today-i-messed-up', ...extra })).body.post;
const popular = (id, n) => query(`UPDATE posts SET reactions_total=$2 WHERE id=$1`, [id, n]);

test('TIMU of the day: one story for everybody, honest votes, never a private one', async () => {
  const minor = await makeUser({ birthDate: `${new Date().getFullYear() - 15}-01-01` }); // under-18s start private
  const a = await makeUser(adult);
  const b = await makeUser(adult);
  const secret = await timu(minor, 'TIMU by telling my private diary to a parrot who repeats everything.');
  await popular(secret.id, 500);
  assert.equal((await anon().get('/api/today')).body.post, null, 'a private account is never featured');
  const quiet = await timu(a, 'TIMU by waving at a stranger for a full minute across the road.');
  assert.equal((await anon().get('/api/today')).body.post, null, 'needs a few reactions first');
  await popular(quiet.id, 5);

  const seen = (await b.get('/api/today')).body;
  assert.equal(seen.post.id, quiet.id);
  assert.deepEqual(seen.votes, { mine: null, been: null, total: null });
  const other = await timu(a, 'TIMU by replying all to the whole school with a single thumbs up.');
  await popular(other.id, 900);
  assert.equal((await anon().get('/api/today')).body.post.id, quiet.id, 'the pick stays put all day');

  assert.equal((await anon().post('/api/today/vote').set('x-timu-client', '1').send({ postId: quiet.id, vote: 'been' })).status, 401);
  await b.post('/api/today/vote', { postId: quiet.id, vote: 'been' });
  await b.post('/api/today/vote', { postId: quiet.id, vote: 'never' }); // changing your mind is still one vote
  assert.deepEqual((await a.post('/api/today/vote', { postId: quiet.id, vote: 'been' })).body.votes, { mine: 'been', been: 1, total: 2 });
  assert.equal((await a.post('/api/today/vote', { postId: other.id, vote: 'been' })).status, 409);

  await b.post(`/api/users/${a.user.username}/block`, {});
  assert.equal((await b.get('/api/today')).body.post, null, 'blocked people stay hidden');
  await a.del(`/api/posts/${quiet.id}`);
  assert.equal((await anon().get('/api/today')).body.post.id, other.id, 'a deleted pick is replaced');
});

test('invites are counted for the inviter only, and a bad code never blocks sign-up', async () => {
  const host = await makeUser(adult);
  assert.equal((await host.get('/api/me/invites')).body.joined, 0);
  const guest = await makeUser({ ...adult, invitedBy: host.user.username.toUpperCase() });
  assert.ok(!JSON.stringify(guest.user).includes(host.user.id));
  assert.deepEqual((await host.get('/api/me/invites')).body, { joined: 1 });
  await makeUser({ ...adult, invitedBy: 'nobody_here_at_all' });
  await makeUser({ ...adult, invitedBy: { odd: true } });
  assert.equal((await host.get('/api/me/invites')).body.joined, 1);
  let badges = [];
  for (let i = 0; i < 50 && !badges.some((b) => b.key === 'first_invite' && b.awardedAt); i += 1) {
    badges = (await host.get(`/api/users/${host.user.username}`)).body.profile.badges;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.ok(badges.some((b) => b.key === 'first_invite'));
});

test('Surprise me shuffles without repeating or skipping', async () => {
  const u = await makeUser(adult);
  for (let i = 0; i < 6; i += 1) await query(`INSERT INTO posts(author_id, type, purpose, body, category_slug, status) VALUES ($1,'text','laugh',$2,'today-i-messed-up','published')`, [u.user.id, `Shuffle story number ${i}`]);
  const read = async (seed) => {
    const ids = [];
    for (let cursor = 0; cursor != null;) {
      const { body } = await anon().get(`/api/feed?tab=shuffle&seed=${seed}&category=today-i-messed-up&limit=3&cursor=${cursor}`);
      ids.push(...body.items.map((p) => p.id));
      cursor = body.nextCursor;
    }
    return ids;
  };
  const one = await read('abc');
  assert.equal(new Set(one).size, one.length);
  assert.deepEqual(await read('abc'), one);
  const two = await read('xyz');
  assert.notDeepEqual(two, one);
  assert.deepEqual([...two].sort(), [...one].sort());
});
