import test from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';
import { HOT_TAKES, takeDay, takeFor } from '../src/lib/hotTakes.js';
import { analyzeText } from '../src/lib/moderation.js';

const adult = { birthDate: '2005-03-01' };

test('hot take of the day: same for everybody, one real vote each, characters counted apart', async () => {
  assert.ok(HOT_TAKES.length >= 31);
  for (const t of HOT_TAKES) {
    assert.equal(t.regulars.length, 4, t.text);
    assert.equal(analyzeText([t.text, ...t.regulars.map((r) => r.says)].join('\n'), { kind: 'post' }).action, 'allow', t.text);
  }
  assert.equal(takeDay(Date.UTC(2027, 0, 1, 18, 29)), '2027-01-01');
  assert.equal(takeDay(Date.UTC(2027, 0, 1, 18, 30)), '2027-01-02', 'changes at midnight in India');
  assert.notEqual(takeFor('2027-01-01').text, takeFor('2027-01-02').text);

  const a = await makeUser(adult);
  const b = await makeUser(adult);
  const seen = (await a.get('/api/hot-take')).body;
  assert.equal(seen.people, 0, 'no invented people');
  assert.equal(seen.regulars.length, 4);
  assert.ok(!JSON.stringify(seen.regulars).includes('agree') && seen.peopleAgree === null, 'results wait for your vote');
  assert.equal((await anon().post('/api/hot-take/vote').set('x-timu-client', '1').send({ day: seen.day, vote: 'agree' })).status, 401);
  await a.post('/api/hot-take/vote', { day: seen.day, vote: 'agree' });
  await a.post('/api/hot-take/vote', { day: seen.day, vote: 'disagree' }); // changing your mind is still one vote
  const after = (await b.post('/api/hot-take/vote', { day: seen.day, vote: 'agree' })).body;
  assert.deepEqual([after.mine, after.people, after.peopleAgree], ['agree', 2, 1]);
  assert.ok(after.regulars.every((r) => r.says && r.vote));
  assert.equal((await a.post('/api/hot-take/vote', { day: '2020-01-01', vote: 'agree' })).status, 409);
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
