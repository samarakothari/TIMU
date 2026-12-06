import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';

test('signup enforces age range and validation', async () => {
  const young = await anon().post('/api/auth/signup').set('x-timu-client', '1').send({ email: 'kid@timu.test', password: 'password123', username: 'kiddo', displayName: 'Kid', birthDate: '2020-01-01', acceptTerms: true });
  assert.equal(young.status, 400);
  assert.match(young.body.error, /at least 13/);
  const noTerms = await anon().post('/api/auth/signup').set('x-timu-client', '1').send({ email: 'x@timu.test', password: 'password123', username: 'xxyyzz', displayName: 'X', birthDate: '2008-01-01' });
  assert.equal(noTerms.status, 400);
  const noHeader = await anon().post('/api/auth/signup').send({});
  assert.equal(noHeader.status, 403, 'CSRF header required');
});

test('minors get private, safe defaults; adults do not', async () => {
  const teen = await makeUser({ birthDate: '2010-05-05' });
  assert.equal(teen.user.isPrivate, true);
  assert.equal(teen.user.discoverable, false);
  assert.equal(teen.user.allowMentions, 'following');
  const adult = await makeUser({ birthDate: '2005-05-05' });
  assert.equal(adult.user.isPrivate, false);
  const me = await adult.get('/api/auth/me');
  assert.equal(me.body.user.username, adult.user.username);
  assert.equal(me.body.user.email, adult.creds.email);
});

test('login, logout and wrong password', async () => {
  const u = await makeUser();
  const bad = await anon().post('/api/auth/login').set('x-timu-client', '1').send({ identifier: u.creds.email, password: 'nope' });
  assert.equal(bad.status, 401);
  const ok = await anon().post('/api/auth/login').set('x-timu-client', '1').send({ identifier: u.creds.username, password: 'password123' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers['set-cookie'][0], /HttpOnly/);
  await u.post('/api/auth/logout', {});
  const me = await u.get('/api/auth/me');
  assert.equal(me.body.user, null);
});

test('posting, anonymity and feed', async () => {
  const a = await makeUser({ birthDate: '2005-01-01' });
  const b = await makeUser({ birthDate: '2005-01-01' });
  const pub = await a.post('/api/posts', { title: 'I aced my chemistry exam', body: 'Studied for weeks!', categorySlug: 'school-life', purpose: 'sharing', tags: ['exams'] });
  assert.equal(pub.status, 201, JSON.stringify(pub.body));
  assert.equal(pub.body.post.author.username, a.user.username);
  const an = await a.post('/api/posts', { body: 'I accidentally called my teacher mom today', categorySlug: 'memes', purpose: 'laugh', anon: true });
  assert.equal(an.status, 201);
  const post = an.body.post;
  assert.equal(post.author.anon, true);
  assert.ok(post.author.displayName);
  assert.equal(post.isMine, true);

  // Other users never see the author's identity.
  const seen = await b.get(`/api/posts/${post.id}`);
  assert.equal(seen.body.post.isMine, false);
  const raw = JSON.stringify(seen.body);
  assert.ok(!raw.includes(a.user.id), 'author id must not leak');
  assert.ok(!raw.includes(a.user.username), 'username must not leak');

  // Anonymous posts never appear on the author's profile.
  const prof = await b.get(`/api/users/${a.user.username}/posts`);
  assert.ok(prof.body.items.every((p) => !p.isAnon));
  assert.equal(prof.body.items.length, 1);

  const latest = await b.get('/api/feed?tab=latest');
  assert.ok(latest.body.items.some((p) => p.id === post.id));
  const cat = await b.get('/api/feed?tab=latest&category=memes');
  assert.ok(cat.body.items.every((p) => p.category.slug === 'memes'));
  for (const tab of ['foryou', 'trending', 'following']) {
    const r = await b.get(`/api/feed?tab=${tab}`);
    assert.equal(r.status, 200, tab);
  }
  const search = await b.get('/api/search?q=chemistry');
  assert.ok(search.body.posts.some((p) => p.id === pub.body.post.id));
  const tagSearch = await b.get('/api/search?q=%23exams&type=tags');
  assert.ok(tagSearch.body.tags.some((t) => t.tag === 'exams'));
});

test('comment threads keep anonymous OP consistent and notify', async () => {
  const op = await makeUser({ birthDate: '2005-01-01' });
  const other = await makeUser({ birthDate: '2005-01-01' });
  const { body: { post } } = await op.post('/api/posts', { body: 'Am I wrong for skipping the party?', categorySlug: 'friendship', purpose: 'am_i_wrong', anon: true });
  const c1 = await other.post(`/api/posts/${post.id}/comments`, { body: 'Not wrong at all, rest matters.' });
  assert.equal(c1.status, 201);
  const reply = await op.post(`/api/posts/${post.id}/comments`, { body: 'Thank you, that helps', parentId: c1.body.comment.id });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.comment.author.anon, true, 'OP stays anonymous in own thread');
  assert.equal(reply.body.comment.author.displayName, post.author.displayName, 'same pseudonym as post');

  const list = await other.get(`/api/posts/${post.id}/comments`);
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].replies.items.length, 1);
  assert.equal(list.body.items[0].replies.items[0].author.isOp, true);
  assert.ok(!JSON.stringify(list.body).includes(op.user.username));

  const notes = await other.get('/api/notifications');
  const n = notes.body.items.find((x) => x.type === 'reply');
  assert.ok(n, 'reply notification');
  assert.equal(n.actor.anon, true);
  assert.ok(!JSON.stringify(notes.body).includes(op.user.username));

  // Reactions + edit + delete
  const react = await op.post(`/api/comments/${c1.body.comment.id}/react`, { kind: 'helpful' });
  assert.equal(react.body.reactions.counts.helpful, 1);
  const edit = await other.patch(`/api/comments/${c1.body.comment.id}`, { body: 'Not wrong at all, rest matters a lot.' });
  assert.equal(edit.status, 200);
  assert.ok(edit.body.comment.editedAt);
  const forbiddenEdit = await op.patch(`/api/comments/${c1.body.comment.id}`, { body: 'hijack' });
  assert.equal(forbiddenEdit.status, 403);
  const p2 = await other.get(`/api/posts/${post.id}`);
  assert.equal(p2.body.post.commentsCount, 2);
});

test('reactions, bookmarks, polls, drafts, edit and delete', async () => {
  const a = await makeUser({ birthDate: '2005-01-01' });
  const b = await makeUser({ birthDate: '2005-01-01' });
  const poll = await a.post('/api/posts', { type: 'poll', title: 'Best exam snack?', categorySlug: 'school-life', purpose: 'discussion', poll: { options: ['Chips', 'Fruit', 'Coffee'], durationHours: 24 } });
  assert.equal(poll.status, 201, JSON.stringify(poll.body));
  const pid = poll.body.post.id;
  const before = await b.get(`/api/posts/${pid}`);
  assert.equal(before.body.post.poll.options[0].votes, null, 'results hidden before voting');
  const vote = await b.post(`/api/posts/${pid}/vote`, { optionId: before.body.post.poll.options[1].id });
  assert.equal(vote.body.poll.options[1].votes, 1);
  const again = await b.post(`/api/posts/${pid}/vote`, { optionId: before.body.post.poll.options[0].id });
  assert.equal(again.status, 400);

  const r1 = await b.post(`/api/posts/${pid}/react`, { kind: 'funny' });
  assert.equal(r1.body.reactions.counts.funny, 1);
  const r2 = await b.post(`/api/posts/${pid}/react`, { kind: 'cringe' });
  assert.equal(r2.body.reactions.counts.funny, 0);
  assert.equal(r2.body.reactions.counts.cringe, 1);
  assert.equal(r2.body.reactions.mine, 'cringe');
  assert.deepEqual(Object.keys(r2.body.reactions.counts).sort(), ['cringe', 'cry', 'fire', 'funny', 'shook']);
  const old = await b.post(`/api/posts/${pid}/react`, { kind: 'relatable' });
  assert.equal(old.status, 400, 'retired post reactions are rejected');
  const bm = await b.post(`/api/posts/${pid}/bookmark`, {});
  assert.equal(bm.body.bookmarked, true);
  const marks = await b.get('/api/me/bookmarks');
  assert.equal(marks.body.items[0].id, pid);

  const draft = await a.post('/api/posts', { body: 'half-written thought', draft: true });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  assert.equal(draft.body.post.status, 'draft');
  const drafts = await a.get('/api/me/drafts');
  assert.equal(drafts.body.items.length, 1);
  assert.equal((await b.get(`/api/posts/${draft.body.post.id}`)).status, 404);
  await a.patch(`/api/posts/${draft.body.post.id}`, { categorySlug: 'confessions' });
  const pubd = await a.post(`/api/posts/${draft.body.post.id}/publish`, {});
  assert.equal(pubd.status, 200, JSON.stringify(pubd.body));
  assert.equal(pubd.body.post.status, 'published');

  const ed = await a.patch(`/api/posts/${pid}`, { title: 'Best exam snack? (be honest)' });
  assert.ok(ed.body.post.editedAt);
  assert.equal((await b.patch(`/api/posts/${pid}`, { title: 'x' })).status, 403);
  assert.equal((await b.del(`/api/posts/${pid}`)).status, 403);
  assert.equal((await a.del(`/api/posts/${pid}`)).status, 200);
  assert.equal((await b.get(`/api/posts/${pid}`)).status, 404);

  const notes = await a.get('/api/notifications');
  assert.ok(notes.body.items.some((x) => x.type === 'reaction'));
});

test('safety filters block, hold and escalate', async () => {
  const u = await makeUser({ birthDate: '2005-01-01' });
  const blocked = await u.post('/api/posts', { body: 'add me on snap its cool', categorySlug: 'friendship' });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.body.code, 'moderation_blocked');
  const unmask = await u.post('/api/posts', { body: 'who is op?? i know who wrote this', categorySlug: 'hot-takes' });
  assert.equal(unmask.status, 400);
  const gossip = await u.post('/api/posts', { body: 'Riya Sharma from DPS school is so fake honestly', categorySlug: 'friendship' });
  assert.equal(gossip.status, 201);
  assert.equal(gossip.body.post.status, 'pending');
  assert.ok(gossip.body.moderation.held);
  const crisis = await u.post('/api/posts', { body: 'some days i just want to die and nobody notices', categorySlug: 'vent-space', purpose: 'venting', anon: true });
  assert.equal(crisis.status, 201);
  assert.equal(crisis.body.post.status, 'published');
  assert.ok(crisis.body.support.lines.length > 0, 'crisis resources returned');
  assert.equal(crisis.body.post.contentWarning, true);
  const rep = await query(`SELECT priority FROM reports WHERE target_id=$1`, [crisis.body.post.id]);
  assert.equal(rep.rows[0].priority, 4, 'escalated');
  const dup1 = await u.post('/api/posts', { body: 'duplicate text here for spam check', categorySlug: 'memes' });
  assert.equal(dup1.status, 201);
  const dup2 = await u.post('/api/posts', { body: 'duplicate text here for spam check', categorySlug: 'memes' });
  assert.equal(dup2.status, 400);
});

test('reports auto-hide content after multiple reporters; admin resolves; appeal', async () => {
  const author = await makeUser({ birthDate: '2005-01-01' });
  const { body: { post } } = await author.post('/api/posts', { body: 'a mildly rude hot take about pineapples', categorySlug: 'hot-takes' });
  const reporters = [await makeUser(), await makeUser(), await makeUser()];
  for (const r of reporters) {
    const res = await r.post('/api/reports', { targetType: 'post', targetId: post.id, reason: 'bullying' });
    assert.equal(res.status, 201);
  }
  const dupe = await reporters[0].post('/api/reports', { targetType: 'post', targetId: post.id, reason: 'spam' });
  assert.equal(dupe.status, 409);
  assert.equal((await reporters[0].get(`/api/posts/${post.id}`)).status, 404, 'hidden pending review');

  const admin = await makeUser({ email: 'admin@timu.test', birthDate: '2004-01-01' });
  assert.equal(admin.user.role, 'admin');
  assert.equal((await author.get('/api/admin/stats')).status, 403, 'non-staff blocked from admin');
  const stats = await admin.get('/api/admin/stats');
  assert.ok(stats.body.totals.users > 0);
  const queue = await admin.get('/api/admin/reports');
  const item = queue.body.items.find((x) => x.targetId === post.id);
  assert.equal(item.reports, 3);
  const res = await admin.post('/api/admin/reports/resolve', { targetType: 'post', targetId: post.id, decision: 'remove', reason: 'Bullying' });
  assert.equal(res.status, 200);
  const mine = await author.get(`/api/posts/${post.id}`);
  assert.equal(mine.body.post.status, 'removed');

  const standing = await author.get('/api/appeals/standing');
  const action = standing.body.actions.find((a) => a.action === 'remove');
  assert.ok(action.appealable);
  const ap = await author.post('/api/appeals', { actionId: action.id, message: 'It was a joke about fruit, not a person.' });
  assert.equal(ap.status, 201);
  const appeals = await admin.get('/api/admin/appeals');
  const appeal = appeals.body.items.find((x) => x.id === ap.body.appeal.id);
  await admin.post(`/api/admin/appeals/${appeal.id}`, { decision: 'overturned', response: 'Fair point, restored.' });
  const restored = await reporters[1].get(`/api/posts/${post.id}`);
  assert.equal(restored.status, 200);
  const inbox = await author.get('/api/inbox');
  assert.ok(inbox.body.system.some((m) => /appeal was successful/.test(m.title)));
  const reporterNotes = await reporters[0].get('/api/notifications');
  assert.ok(reporterNotes.body.items.some((n) => n.type === 'moderation'));

  // Suspension stops writing.
  await admin.post(`/api/admin/users/${author.user.id}/action`, { action: 'suspend', reason: 'Testing suspension', days: 1 });
  const w = await author.post('/api/posts', { body: 'can I post?', categorySlug: 'memes' });
  assert.equal(w.status, 403);
});

test('follows, private accounts and blocks', async () => {
  const teen = await makeUser({ birthDate: '2010-01-01' });
  const adult = await makeUser({ birthDate: '2005-01-01' });
  const prof = await adult.get(`/api/users/${teen.user.username}`);
  assert.equal(prof.body.profile.locked, true);
  const f = await adult.post(`/api/users/${teen.user.username}/follow`, {});
  assert.equal(f.body.relation.requested, true);
  const reqs = await teen.get('/api/me/follow-requests');
  assert.equal(reqs.body.items[0].username, adult.user.username);
  await teen.post(`/api/me/follow-requests/${adult.user.id}`, { accept: true });
  const prof2 = await adult.get(`/api/users/${teen.user.username}`);
  assert.equal(prof2.body.profile.locked, false);

  // Blocking hides content both ways and removes follows.
  const { body: { post } } = await teen.post('/api/posts', { body: 'my cat learned to open doors', categorySlug: 'confessions' });
  await teen.post(`/api/users/${adult.user.username}/block`, {});
  assert.equal((await adult.get(`/api/posts/${post.id}`)).status, 404);
  assert.equal((await adult.get(`/api/users/${teen.user.username}`)).status, 404);
  const c = await adult.post(`/api/posts/${post.id}/comments`, { body: 'hi' });
  assert.equal(c.status, 404);

  // Blocking an anonymous author never reveals them.
  const x = await makeUser({ birthDate: '2005-01-01' });
  const y = await makeUser({ birthDate: '2005-01-01' });
  const { body: { post: ap } } = await x.post('/api/posts', { body: 'anon thought about chores', categorySlug: 'vent-space', anon: true });
  await y.post(`/api/posts/${ap.id}/author-action`, { action: 'block' });
  const blocks = await y.get('/api/me/blocks');
  assert.equal(blocks.body.blocks[0].anon, true);
  assert.ok(!JSON.stringify(blocks.body).includes(x.user.id));
  assert.ok(!JSON.stringify(blocks.body).includes(x.user.username));
  assert.equal((await y.get(`/api/posts/${ap.id}`)).status, 404);
  assert.equal((await y.get(`/api/users/${x.user.username}`)).status, 200, 'public profile unaffected (no unmasking side-channel)');
  await y.del(`/api/me/blocks/anon/${blocks.body.blocks[0].handle}`);
  assert.equal((await y.get(`/api/posts/${ap.id}`)).status, 200);
});

test('communities: create, join, post, chat, moderate', async () => {
  const owner = await makeUser({ birthDate: '2005-01-01' });
  const member = await makeUser({ birthDate: '2005-01-01' });
  const c = await owner.post('/api/communities', { name: 'Lo-fi Beats', slug: 'lofi-beats', description: 'Chill study music and recommendations', topic: 'music', emoji: '🎵' });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  const list = await member.get('/api/communities');
  assert.ok(list.body.items.some((x) => x.slug === 'lofi-beats'));
  assert.ok(list.body.items.some((x) => x.slug === 'books'), 'official communities seeded');

  const noJoin = await member.post('/api/posts', { body: 'first!', communitySlug: 'lofi-beats' });
  assert.equal(noJoin.status, 403);
  await member.post('/api/communities/lofi-beats/join', {});
  const noCat = await member.post('/api/posts', { body: 'Nujabes appreciation thread', communitySlug: 'lofi-beats', purpose: 'discussion' });
  assert.equal(noCat.status, 400, 'community posts still need a category');
  const p = await member.post('/api/posts', { body: 'Nujabes appreciation thread', communitySlug: 'lofi-beats', categorySlug: 'hot-takes', purpose: 'discussion' });
  assert.equal(p.status, 201);
  const catFeed = await owner.get('/api/feed?tab=latest&category=hot-takes');
  assert.ok(!catFeed.body.items.some((x) => x.id === p.body.post.id), 'community posts stay in their community, out of category browsing');
  const feed = await owner.get('/api/feed?tab=latest&community=lofi-beats');
  assert.equal(feed.body.items[0].id, p.body.post.id);
  assert.equal(feed.body.items[0].canModerate, true);

  const msg = await member.post('/api/communities/lofi-beats/chat', { body: 'anyone studying tonight?' });
  assert.equal(msg.status, 201);
  const bad = await member.post('/api/communities/lofi-beats/chat', { body: 'dm me on insta' });
  assert.equal(bad.status, 400);
  const chat = await owner.get('/api/communities/lofi-beats/chat');
  assert.equal(chat.body.items.length, 1);
  const outsider = await makeUser();
  assert.equal((await outsider.get('/api/communities/lofi-beats/chat')).status, 403);
  const inbox = await owner.get('/api/inbox');
  assert.ok(inbox.body.chats.some((x) => x.slug === 'lofi-beats' && x.unread === 0));

  const rm = await owner.post('/api/communities/lofi-beats/remove', { type: 'post', id: p.body.post.id, reason: 'Off topic' });
  assert.equal(rm.status, 200);
  const memberInbox = await member.get('/api/inbox');
  assert.ok(memberInbox.body.system.some((m) => /removed/.test(m.title)));
  await owner.post(`/api/communities/lofi-beats/members/${member.user.id}/ban`, { banned: true, reason: 'spam' });
  assert.equal((await member.post('/api/communities/lofi-beats/chat', { body: 'hello?' })).status, 403);
  const log = await owner.get('/api/communities/lofi-beats/modlog');
  assert.ok(log.body.items.length >= 2);
});

test('explore, prompts, highlights, categories, settings, badges', async () => {
  const u = await makeUser({ birthDate: '2005-01-01' });
  const ex = await u.get('/api/explore');
  assert.equal(ex.status, 200);
  assert.ok(ex.body.prompt.text);
  assert.equal(ex.body.categories.length, 9, 'every category except Advice Corner');
  const prompt = await u.get('/api/prompts/today');
  const ans = await u.post('/api/posts', { body: 'My small win: I finally cleaned my desk.', categorySlug: 'confessions', promptId: prompt.body.prompt.id });
  assert.equal(ans.status, 201);
  assert.equal((await u.get('/api/prompts/today')).body.prompt.answered, true);
  assert.equal((await u.get('/api/highlights/weekly')).status, 200);
  const f = await u.post('/api/categories/memes/follow', { follow: true });
  assert.equal(f.body.following, true);
  const cats = await u.get('/api/categories');
  assert.ok(cats.body.categories.find((c) => c.slug === 'memes').following);
  const s = await u.patch('/api/me/settings', { mutedWords: ['spoilers'], notifPrefs: { reactions: false }, isPrivate: true });
  assert.equal(s.body.user.isPrivate, true);
  assert.equal(s.body.user.notifPrefs.reactions, false);
  const badges = await u.get('/api/me/badges');
  assert.ok(badges.body.badges.find((b) => b.key === 'welcome').earned);
  assert.ok(badges.body.badges.find((b) => b.key === 'first_post').earned);
  const prof = await u.patch('/api/me/profile', { bio: 'call me at 9876543210' });
  assert.equal(prof.status, 400, 'contact details blocked in bios');
  const ok = await u.patch('/api/me/profile', { bio: 'Books, badminton and bad puns', pronouns: 'she/her' });
  assert.equal(ok.body.user.bio, 'Books, badminton and bad puns');
});

test('support tickets: create, staff-only listing, reply lands in inbox', async () => {
  const u = await makeUser();
  const r1 = await u.post('/api/support').send({ topic: 'bug', message: 'The feed will not load on my phone at all' });
  assert.equal(r1.status, 201);
  const denied = await u.get('/api/admin/support');
  assert.equal(denied.status, 403);
  const admin = await makeUser({ birthDate: '2004-01-01' });
  await query(`UPDATE users SET role='moderator' WHERE id=$1`, [admin.user.id]);
  const list = await admin.get('/api/admin/support');
  assert.equal(list.status, 200);
  const t = list.body.items.find((x) => x.id === r1.body.id);
  assert.ok(t);
  const close = await admin.post(`/api/admin/support/${t.id}`).send({ status: 'closed', reply: 'Thanks, fixed now!' });
  assert.equal(close.status, 200);
  const inbox = await u.get('/api/inbox');
  assert.ok(JSON.stringify(inbox.body).includes('Thanks, fixed now!'));
});

test('appealing a "remove + warn" decision restores the content when overturned', async () => {
  const author = await makeUser();
  const reporter = await makeUser();
  const mod = await makeUser({ birthDate: '2004-01-01' });
  await query(`UPDATE users SET role='moderator' WHERE id=$1`, [mod.user.id]);
  const { body: { post } } = await author.post('/api/posts', { body: 'Everyone in that club has awful taste honestly', categorySlug: 'hot-takes', purpose: 'discussion' });
  assert.equal((await reporter.post('/api/reports', { targetType: 'post', targetId: post.id, reason: 'bullying' })).status, 201);
  assert.equal((await mod.post('/api/admin/reports/resolve', { targetType: 'post', targetId: post.id, decision: 'warn', reason: 'Insulting members' })).status, 200);
  const standing = await author.get('/api/appeals/standing');
  assert.equal(standing.body.strikes, 1);
  const warn = standing.body.actions.find((a) => a.action === 'warn');
  assert.ok(warn.appealable);
  assert.equal((await author.post('/api/appeals', { actionId: warn.id, message: 'It was a joke about music taste, not at anyone.' })).status, 201);
  const after = await author.get('/api/appeals/standing');
  assert.equal(after.body.actions.find((a) => a.action === 'remove').appealable, false, 'sibling action covered by the same appeal');
  const { body: { items } } = await mod.get('/api/admin/appeals');
  const ap = items.find((x) => x.action.action === 'warn' && x.user.id === author.user.id);
  assert.equal((await mod.post(`/api/admin/appeals/${ap.id}`, { decision: 'overturned', response: 'Fair enough.' })).status, 200);
  const p = await author.get(`/api/posts/${post.id}`);
  assert.equal(p.body.post.status, 'published');
  assert.equal((await author.get('/api/appeals/standing')).body.strikes, 0);
});

test('streaks: consecutive days, one weekly freeze, private and switchable', async () => {
  const u = await makeUser();
  const id = u.user.id;
  await query(`DELETE FROM activity_days WHERE user_id=$1`, [id]);
  // Active today and the 5 days before, skipping day -3 (covered by a freeze).
  for (const d of [0, 1, 2, 4, 5, 6]) await query(`INSERT INTO activity_days(user_id, day) VALUES ($1, current_date - $2::int)`, [id, d]);
  let s = (await u.get('/api/me/streak')).body;
  assert.equal(s.current, 6);
  assert.equal(s.today, true);
  assert.equal(s.week.filter((d) => d.frozen).length, 1);
  // Two missed days in a row break the streak.
  await query(`DELETE FROM activity_days WHERE user_id=$1 AND day = current_date - 4`, [id]);
  s = (await u.get('/api/me/streak')).body;
  assert.equal(s.current, 3);
  // Streaks never appear on public profiles.
  const other = await makeUser();
  assert.ok(!JSON.stringify((await other.get(`/api/users/${u.user.username}`)).body).includes('streak'));
  const off = await u.patch('/api/me/settings', { streakEnabled: false });
  assert.equal(off.body.user.streakEnabled, false);
});

test('Drama and Confessions categories exist', async () => {
  const u = await makeUser();
  const { body } = await u.get('/api/categories');
  const slugs = body.categories.map((c) => c.slug);
  assert.ok(slugs.includes('drama') && slugs.includes('confessions'));
  assert.equal(slugs[0], 'today-i-messed-up', 'TIMU comes first');
  assert.equal(slugs.length, 9);
  assert.ok(!slugs.includes('advice-corner'), 'Advice Corner is its own section, not a category');
});

test('Advice Corner: always anonymous, moderated, separate from feeds, answers attached', async () => {
  const a = await makeUser({ birthDate: '2006-01-01' });
  const b = await makeUser({ birthDate: '2006-02-01' });
  const q = await a.post('/api/posts', { body: 'How do I make friends in a new class without seeming desperate?', purpose: 'advice', type: 'advice', categorySlug: 'advice-corner', tags: ['friendships'], anon: false });
  assert.equal(q.status, 201);
  assert.equal(q.body.post.author.anon, true, 'questions are forced anonymous');
  assert.ok(!JSON.stringify(q.body.post).includes(a.user.username), 'no identity leaks');
  const ans = await b.post(`/api/posts/${q.body.post.id}/comments`, { body: 'Join a club, it is much easier to talk while doing something together.', anon: true });
  assert.equal(ans.status, 201);
  const list = await b.get('/api/advice?topic=friendships&sort=new');
  const mine = list.body.items.find((p) => p.id === q.body.post.id);
  assert.ok(mine && mine.answers.length === 1, 'answer attached');
  const latest = await b.get('/api/feed?tab=latest&limit=30');
  assert.ok(!latest.body.items.some((p) => p.id === q.body.post.id), 'advice stays out of general feeds');
  const blocked = await a.post('/api/posts', { body: 'my number is 98765 43210 call me', purpose: 'advice', categorySlug: 'advice-corner' });
  assert.equal(blocked.status, 400, 'still moderated');
  const move = await a.patch(`/api/posts/${q.body.post.id}`, { categorySlug: 'drama' });
  assert.equal(move.status, 400, 'cannot move out of Advice Corner');
});

test('category is mandatory, editable, and hashtags filter category feeds', async () => {
  const a = await makeUser({ birthDate: '2005-01-01' });
  const none = await a.post('/api/posts', { body: 'No category on this one', purpose: 'sharing' });
  assert.equal(none.status, 400);
  assert.equal(none.body.field, 'categorySlug');
  const bogus = await a.post('/api/posts', { body: 'Bogus category post', categorySlug: 'nope', purpose: 'sharing' });
  assert.equal(bogus.status, 400);
  const draft = await a.post('/api/posts', { body: 'Draft without a category', draft: true });
  assert.equal(draft.status, 201, 'drafts can skip the category');
  const pubDraft = await a.post(`/api/posts/${draft.body.post.id}/publish`, {});
  assert.equal(pubDraft.status, 400, 'but cannot be published without one');

  const tagText = `tag${Date.now().toString(36)}`;
  const p = await a.post('/api/posts', { body: `Spilled tea on my homework ${tagText}`, categorySlug: 'memes', purpose: 'laugh', tags: [tagText] });
  assert.equal(p.status, 201);
  assert.equal(p.body.post.category.slug, 'memes');
  assert.equal(p.body.post.category.name, 'Memes & Humour');

  const clear = await a.patch(`/api/posts/${p.body.post.id}`, { categorySlug: null });
  assert.equal(clear.status, 400, 'a published post cannot lose its category');
  const moved = await a.patch(`/api/posts/${p.body.post.id}`, { categorySlug: 'school-life' });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.post.category.slug, 'school-life');

  const filtered = await a.get(`/api/feed?tab=latest&category=school-life&tag=${tagText}`);
  assert.deepEqual(filtered.body.items.map((x) => x.id), [p.body.post.id]);
  const oldCat = await a.get(`/api/feed?tab=latest&category=memes&tag=${tagText}`);
  assert.equal(oldCat.body.items.length, 0);
  const search = await a.get(`/api/search?q=${tagText}&type=tags`);
  assert.ok(search.body.tags.some((t) => t.tag === tagText), 'hashtags are searchable');
});
