import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';

const ADULT = { birthDate: '2005-01-01' };
const TEEN = { birthDate: '2011-01-01' };
const follow = (a, b) => query(`INSERT INTO follows(follower_id, followee_id, status) VALUES ($1,$2,'active') ON CONFLICT DO NOTHING`, [a.user.id, b.user.id]);
/** Two people who already follow each other. */
async function friends(oa = ADULT, ob = ADULT) {
  const [a, b] = [await makeUser(oa), await makeUser(ob)];
  await follow(a, b); await follow(b, a);
  return [a, b];
}
const open = async (a, b) => (await a.post(`/api/chats/with/${b.user.username}`, {})).body.chat;

test('usernames are unique and the directory finds people by exact or partial username', async () => {
  const tag = Date.now().toString(36).slice(-5);
  const me = await makeUser(ADULT);
  const one = await makeUser({ ...ADULT, username: `zed_${tag}` });
  const two = await makeUser({ ...ADULT, username: `zed_${tag}_2`, displayName: 'Other Zed' });
  await query(`UPDATE users SET discoverable=true WHERE id = ANY($1::uuid[])`, [[one.user.id, two.user.id]]);
  await assert.rejects(makeUser({ ...ADULT, username: `ZED_${tag}` }), /signup failed 4/, 'same username in capitals is taken');
  const part = await me.get(`/api/chats/people?q=zed_${tag.slice(0, 3)}`);
  assert.deepEqual(part.body.people.map((p) => p.username).sort(), [one.user.username, two.user.username].sort());
  assert.ok(part.body.people.every((p) => p.avatarEmoji && p.displayName));
  assert.ok(!JSON.stringify(part.body).includes('@timu.test'), 'no emails');
  const exact = await me.get(`/api/chats/people?q=@zed_${tag}`);
  assert.equal(exact.body.people[0].username, one.user.username, 'exact match first');
  // A teen who isn't discoverable needs an exact username.
  const teen = await makeUser({ ...TEEN, username: `yot_${tag}` });
  assert.equal((await me.get(`/api/chats/people?q=yot_${tag.slice(0, 3)}`)).body.people.length, 0);
  assert.equal((await me.get(`/api/chats/people?q=yot_${tag}`)).body.people[0].username, teen.user.username);
  // Blocks hide people both ways.
  await one.post(`/api/users/${me.user.username}/block`, {});
  assert.ok(!(await me.get(`/api/chats/people?q=zed_${tag}`)).body.people.some((p) => p.username === one.user.username));
  assert.equal((await anon().get('/api/chats/people?q=zed')).status, 401);
});

test('friends can chat: send, receive, unread, history, search, delete', async () => {
  const [a, b] = await friends();
  const chat = await open(a, b);
  assert.equal(chat.other.username, b.user.username);
  assert.equal((await b.get('/api/chats')).body.chats.length, 0, 'an empty chat is invisible to the other person');
  const m = await a.post(`/api/chats/${chat.id}/messages`, { body: 'I just waved at a mannequin' });
  assert.equal(m.status, 201);
  assert.equal(m.body.chat.state, 'active');
  assert.equal((await b.get('/api/chats/unread')).body.unread, 1);
  assert.equal((await a.get('/api/chats/unread')).body.unread, 0);
  const list = (await b.get('/api/chats')).body;
  assert.equal(list.chats[0].last.preview, 'I just waved at a mannequin');
  assert.equal(list.chats[0].unread, 1);
  const thread = (await b.get(`/api/chats/${chat.id}`)).body;
  assert.equal(thread.items[0].mine, false);
  assert.ok(thread.items[0].createdAt);
  await b.post(`/api/chats/${chat.id}/read`, {});
  assert.equal((await b.get('/api/chats/unread')).body.unread, 0);
  await b.post(`/api/chats/${chat.id}/messages`, { body: 'did it wave back' });
  assert.equal((await open(b, a)).id, chat.id, 'one conversation per pair');
  assert.equal((await a.get('/api/chats?q=mannequin')).body.chats.length, 1);
  assert.equal((await a.get('/api/chats?q=zzzz')).body.chats.length, 0);
  // Deleting a message leaves a marker; clearing a chat only affects you.
  await a.del(`/api/chats/${chat.id}/messages/${m.body.message.id}`);
  const after = (await b.get(`/api/chats/${chat.id}`)).body.items[0];
  assert.equal(after.status, 'deleted'); assert.equal(after.body, '');
  assert.equal((await b.post('/api/reports', { targetType: 'dm_message', targetId: m.body.message.id, reason: 'bullying' })).status, 201, 'still reportable');
  await a.del(`/api/chats/${chat.id}`);
  assert.equal((await a.get('/api/chats')).body.chats.length, 0);
  assert.equal((await b.get('/api/chats')).body.chats.length, 1);
});

test('outsiders can never read, write, report or clear someone else’s chat', async () => {
  const [a, b] = await friends();
  const x = await makeUser(ADULT);
  const chat = await open(a, b);
  const m = await a.post(`/api/chats/${chat.id}/messages`, { body: 'top secret biscuit location' });
  for (const res of [
    await x.get(`/api/chats/${chat.id}`), await x.post(`/api/chats/${chat.id}/messages`, { body: 'hi' }), await x.post(`/api/chats/${chat.id}/read`, {}),
    await x.post(`/api/chats/${chat.id}/request`, { accept: true }), await x.del(`/api/chats/${chat.id}`), await x.del(`/api/chats/${chat.id}/messages/${m.body.message.id}`),
    await b.del(`/api/chats/${chat.id}/messages/${m.body.message.id}`),
    await x.post('/api/reports', { targetType: 'dm_message', targetId: m.body.message.id, reason: 'bullying' }),
  ]) assert.equal(res.status, 404);
  assert.equal((await anon().get(`/api/chats/${chat.id}`)).status, 401);
  assert.ok(!JSON.stringify((await x.get('/api/search?q=biscuit')).body).includes('biscuit location'));
});

test('strangers arrive as capped requests; replying or accepting opens the chat', async () => {
  const [a, b] = [await makeUser(ADULT), await makeUser(ADULT)];
  const chat = await open(a, b);
  for (const n of [1, 2, 3]) assert.equal((await a.post(`/api/chats/${chat.id}/messages`, { body: `hello ${n}` })).status, 201);
  const fourth = await a.post(`/api/chats/${chat.id}/messages`, { body: 'hello??' });
  assert.equal(fourth.status, 403); assert.equal(fourth.body.code, 'request_pending');
  const inbox = (await b.get('/api/chats')).body;
  assert.equal(inbox.chats.length, 0); assert.equal(inbox.requests.length, 1);
  await b.post(`/api/chats/${chat.id}/request`, { accept: false });
  assert.equal((await b.get('/api/chats')).body.requests.length, 0);
  assert.equal((await a.get('/api/chats')).body.chats[0].state, 'request_out', 'a decline is not announced');
  await b.post(`/api/chats/${chat.id}/messages`, { body: 'changed my mind' });
  assert.equal((await a.post(`/api/chats/${chat.id}/messages`, { body: 'phew' })).body.chat.state, 'active');
});

test('adults can’t start chats with under-18s who don’t follow them; settings and blocks are respected', async () => {
  const adult = await makeUser(ADULT); const teen = await makeUser(TEEN);
  assert.equal((await adult.post(`/api/chats/with/${teen.user.username}`, {})).status, 403);
  assert.equal((await teen.post(`/api/chats/with/${adult.user.username}`, {})).status, 403);
  await follow(teen, adult);
  assert.equal((await adult.post(`/api/chats/with/${teen.user.username}`, {})).status, 200);
  const closed = await makeUser(ADULT);
  assert.equal((await closed.patch('/api/me/settings', { allowDms: 'none' })).body.user.allowDms, 'none');
  assert.equal((await adult.post(`/api/chats/with/${closed.user.username}`, {})).status, 403);
  const [a, b] = await friends();
  const chat = await open(a, b);
  await a.post(`/api/chats/${chat.id}/messages`, { body: 'hey' });
  await b.post(`/api/users/${a.user.username}/block`, {});
  assert.equal((await a.post(`/api/chats/${chat.id}/messages`, { body: 'hey again' })).status, 403);
  assert.equal((await b.get('/api/chats')).body.chats.length, 0);
});

test('chat messages are moderated and support is offered', async () => {
  const [a, b] = await friends();
  const chat = await open(a, b);
  assert.equal((await a.post(`/api/chats/${chat.id}/messages`, { body: 'add me on snap' })).status, 400);
  assert.equal((await a.post(`/api/chats/${chat.id}/messages`, { body: 'i will kill you' })).status, 400);
  const low = await a.post(`/api/chats/${chat.id}/messages`, { body: 'i want to die honestly' });
  assert.equal(low.status, 201); assert.ok(low.body.support.lines.length);
  const joke = await a.post(`/api/chats/${chat.id}/messages`, { body: 'you are such an idiot lol' });
  const { rows } = await query(`SELECT 1 FROM reports WHERE target_id=$1`, [joke.body.message.id]);
  assert.equal(rows.length, 0, 'friends joking around isn’t sent to moderators');
});

test('a TIMU can be shared to several friends as a card, without unmasking its author', async () => {
  const [a, b] = await friends();
  const c = await makeUser(ADULT); await follow(c, a);
  const author = await makeUser(ADULT);
  const { body: { post } } = await author.post('/api/posts', { title: 'The mannequin', body: 'Today I messed up by apologising to a mannequin', categorySlug: 'awkward-moments', anon: true });
  const res = await a.post('/api/chats/share', { postId: post.id, usernames: [b.user.username, c.user.username, 'nobody_here_x'], note: 'this is you' });
  assert.equal(res.status, 201); assert.equal(res.body.sent, 2);
  assert.equal(res.body.results.find((x) => !x.ok).username, 'nobody_here_x');
  const id = (await b.get('/api/chats')).body.chats[0].id;
  const item = (await b.get(`/api/chats/${id}`)).body.items[0];
  assert.equal(item.kind, 'post'); assert.equal(item.body, 'this is you');
  assert.match(item.post.body, /mannequin/); assert.equal(item.post.category.slug, 'awkward-moments');
  assert.equal(item.post.author.displayName, post.author.displayName);
  assert.ok(!JSON.stringify(item).includes(author.user.username)); assert.ok(!JSON.stringify(item).includes(author.user.id));
  assert.equal((await b.get(`/api/posts/${item.post.id}`)).status, 200, 'opens the original');
  await author.del(`/api/posts/${post.id}`);
  assert.equal((await b.get(`/api/chats/${id}`)).body.items[0].post, null, 'a deleted TIMU disappears from the card');
  assert.equal((await a.post('/api/chats/share', { postId: post.id, usernames: [b.user.username] })).status, 404);
});
