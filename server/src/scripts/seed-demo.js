// Seeds clearly-labelled DEMO content for local testing and first deploys.
// Everything goes through the real API (validation, moderation, counters), and
// every demo account and post is flagged is_demo (not shown in the app) so it can be removed again.
//
//   npm run seed:demo            create demo users + content (idempotent)
//   npm run seed:demo -- --reset remove all demo accounts and their content
process.env.DISABLE_RATE_LIMITS = 'true';
const { initDb, closeDb, query, many } = await import('../db/index.js');
const { seedBase } = await import('../db/seed.js');
const { createApp } = await import('../app.js');
const crypto = await import('node:crypto');

await initDb();
await seedBase();

if (process.argv.includes('--reset')) {
  const ids = (await many(`SELECT id FROM users WHERE is_demo`)).map((u) => u.id);
  for (const id of ids) {
    await query(`DELETE FROM comments WHERE author_id=$1`, [id]);
    await query(`DELETE FROM chat_messages WHERE author_id=$1`, [id]);
    await query(`DELETE FROM posts WHERE author_id=$1`, [id]);
    await query(`DELETE FROM users WHERE id=$1`, [id]);
  }
  await query(`UPDATE communities SET member_count=demo_members + (SELECT count(*) FROM community_members m WHERE m.community_id=communities.id AND m.status='active'),
    post_count=(SELECT count(*) FROM posts p WHERE p.community_id=communities.id AND p.status='published')`);
  console.log(`Removed ${ids.length} demo accounts and their content.`);
  await closeDb();
  process.exit(0);
}

if ((await many(`SELECT 1 FROM users WHERE is_demo LIMIT 1`)).length) {
  console.log('Demo content already exists. Run with --reset first to recreate it.');
  await closeDb();
  process.exit(0);
}

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
const PASSWORD = process.env.DEMO_PASSWORD || crypto.randomBytes(9).toString('base64url');

function client() {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-timu-client': '1', cookie }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data?.error}`);
    return data;
  };
  return { post: (p, b = {}) => call('POST', p, b), get: (p) => call('GET', p), patch: (p, b) => call('PATCH', p, b) };
}

const PEOPLE = [
  ['demo_aanya', 'Aanya', '🌸', '#f472b6', '2009-04-12', 'Books, bad puns and too much chai.', ['relationships', 'school-life', 'life-lately'], ['books', 'study-groups']],
  ['demo_kabir', 'Kabir', '🎮', '#6366f1', '2008-09-03', 'Gaming, football, chronic overthinker.', ['memes', 'hot-takes', 'friendship'], ['gaming', 'sports']],
  ['demo_mira', 'Mira', '🎨', '#f97316', '2006-01-22', 'Art student. Will draw your cat.', ['life-lately', 'advice-corner', 'vent-space'], ['fashion-creativity', 'music']],
  ['demo_rohan', 'Rohan', '🚀', '#14b8a6', '2007-11-30', 'Building tiny apps nobody asked for.', ['advice-corner', 'hot-takes', 'school-life'], ['entrepreneurship', 'study-groups']],
  ['demo_zoe', 'Zoe', '🎧', '#ec4899', '2010-06-18', 'Playlists for every mood.', ['memes', 'friendship', 'relationships'], ['music', 'movies-series']],
  ['demo_arjun', 'Arjun', '📚', '#3b82f6', '2005-03-09', 'Final year. Surviving on coffee.', ['school-life', 'advice-corner', 'life-lately'], ['study-groups', 'books']],
];

// Public handles for the example accounts (keys stay demo_* inside this script).
const HANDLE = { demo_aanya: 'aanya_reads', demo_kabir: 'kabir_plays', demo_mira: 'mira_draws', demo_rohan: 'rohan_builds', demo_zoe: 'zoe_playlists', demo_arjun: 'arjun_studies' };
const users = {};
for (const [username, displayName, emoji, color, birthDate, bio, categories, communities] of PEOPLE) {
  const c = client();
  const { user } = await c.post('/auth/signup', { email: `${username}@demo.timu.invalid`, password: PASSWORD, username: HANDLE[username], displayName, birthDate, acceptTerms: true });
  await query(`UPDATE users SET is_demo=true, created_at = now() - interval '20 days' WHERE id=$1`, [user.id]);
  await c.post('/me/onboarding', { categories, communities, interests: [] });
  await c.patch('/me/profile', { bio, avatarEmoji: emoji, avatarColor: color });
  // Demo accounts are public so testers can see profiles (real minors still default to private).
  await c.patch('/me/settings', { isPrivate: false, discoverable: true });
  users[username] = { ...c, id: user.id };
}
const U = (n) => users[`demo_${n}`];

const POSTS = [
  ['aanya', { categorySlug: 'relationships', purpose: 'advice', type: 'advice', title: 'He replies in 3 minutes but only with “haha”', body: 'We talk every day but the convos are so dry. Is it a vibe thing or is he just not into it? How do you tell if someone is shy vs uninterested?', tags: ['mixed-signals', 'crush'] }],
  ['kabir', { categorySlug: 'memes', purpose: 'laugh', type: 'meme', title: 'Today I messed up', body: 'Told my teacher “love you, bye” on the way out of class. I wanted the floor to swallow me. She said “love you too” and now I have to switch schools.', tags: ['relatable', 'school-memes'] }],
  ['mira', { categorySlug: 'vent-space', purpose: 'venting', type: 'text', anon: true, title: 'Tired of being the “strong friend”', body: 'Everyone comes to me with their problems and I love helping, but when I had a bad week nobody noticed. Not looking for advice, just needed to say it somewhere.', tags: ['loneliness', 'overthinking'] }],
  ['rohan', { categorySlug: 'hot-takes', purpose: 'discussion', type: 'poll', title: 'Group projects should be optional', body: 'Hear me out: one person does 80% of the work every single time.', tags: ['unpopular-opinion', 'school-rules'], poll: { options: ['Agree, ban them', 'Keep them, but grade individually', 'Group projects build skills', 'I am the 80% person'], durationHours: 72 } }],
  ['zoe', { categorySlug: 'friendship', purpose: 'am_i_wrong', type: 'text', title: 'AIW for leaving the group chat?', body: 'The group chat had turned into everyone making fun of one person who wasn’t in it. I said it wasn’t cool, got called dramatic, and left. Now two of them are ignoring me.', tags: ['group-chat', 'drama'] }],
  ['arjun', { categorySlug: 'school-life', purpose: 'advice', type: 'advice', title: 'How do you actually start studying when you’re overwhelmed?', body: 'Exams in 5 weeks and I keep opening my notes, panicking at how much there is, and closing them. What actually works for you?', tags: ['exams', 'boards'] }],
  ['aanya', { categorySlug: 'life-lately', purpose: 'sharing', type: 'experience', title: 'Small win: I spoke up in class today', body: 'I’ve been too anxious to answer questions all year. Today I raised my hand and it was… fine? Nobody laughed. Feeling weirdly proud.', tags: ['wins'] }],
  ['kabir', { categorySlug: 'hot-takes', purpose: 'discussion', type: 'text', title: 'Pineapple on pizza is elite and I’m tired of pretending it isn’t', body: 'Sweet + salty is a whole flavour category. Fight me (respectfully).', tags: ['food', 'unpopular-opinion'] }],
  ['mira', { communitySlug: 'fashion-creativity', categorySlug: 'life-lately', purpose: 'sharing', type: 'text', title: 'Thrifted a jacket for ₹300 and painted the back', body: 'Took me three weekends. Painted a moon and some vines with fabric paint. Any tips for sealing it so it survives the wash?', tags: ['diy'] }],
  ['rohan', { communitySlug: 'entrepreneurship', categorySlug: 'advice-corner', purpose: 'advice', type: 'advice', title: 'First 10 customers for a tutoring side hustle?', body: 'I want to tutor juniors in maths. How did you find your first customers without being cringe about it?', tags: ['side-hustle'] }],
  ['zoe', { communitySlug: 'music', categorySlug: 'hot-takes', purpose: 'discussion', type: 'poll', title: 'Best album to study to?', body: 'Need new focus music.', tags: ['playlists'], poll: { options: ['Lo-fi beats', 'Film scores', 'Classical', 'Absolutely silence'], durationHours: 48 } }],
  ['arjun', { communitySlug: 'study-groups', categorySlug: 'school-life', purpose: 'discussion', type: 'text', title: 'Weekly check-in thread 📚', body: 'Drop what you’re studying this week and one goal. I’ll start: finish organic chem chapter 4 and actually sleep 7 hours.', tags: ['accountability'] }],
  ['zoe', { categorySlug: 'relationships', purpose: 'venting', type: 'text', anon: true, title: 'Situationships are emotional damage', body: 'We act like a couple but the second I ask what we are, it’s “why do we need labels”. I’m so tired.', tags: ['situationship'] }],
  ['kabir', { communitySlug: 'gaming', categorySlug: 'life-lately', purpose: 'sharing', type: 'text', title: 'Finally beat the final boss after 40 tries', body: 'My hands are shaking. 40 attempts. I almost gave up at 25. Never give up kids.', tags: ['gaming-wins'] }],
  ['arjun', { categorySlug: 'advice-corner', purpose: 'advice', type: 'advice', title: 'Is it normal to have no idea what I want to do after college?', body: 'Everyone around me seems to have a plan. I just know I don’t want to sit in an office all day. Did anyone else feel this way?', tags: ['life'] }],
  ['zoe', { categorySlug: 'drama', purpose: 'am_i_wrong', type: 'experience', title: 'The birthday plan plot twist 🍿', body: 'Planned a surprise party for my best friend for 3 weeks. Day of, she posts a story… at a different party. With the people who were supposed to be at mine. Turns out there was a mix-up with dates and now NOBODY knows whose fault it is.', tags: ['storytime', 'plot-twist'] }],
  ['kabir', { categorySlug: 'drama', purpose: 'laugh', type: 'text', anon: true, title: 'Family group chat is in shambles', body: 'My aunt accidentally sent a voice note complaining about the wedding food… to the family group. The caterer is in the family group. The caterer is my uncle.', tags: ['family-drama', 'group-chat'] }],
  ['mira', { categorySlug: 'confessions', purpose: 'sharing', type: 'text', anon: true, title: 'I still sleep with my childhood teddy', body: 'I’m 20. He has a name (Biscuit). He has been to two countries. I will not be taking questions.', tags: ['guilty-pleasure', 'secret'] }],
  ['arjun', { categorySlug: 'confessions', purpose: 'laugh', type: 'text', anon: true, title: 'I’ve been pronouncing “epitome” wrong in class all year', body: 'Said “epi-tome” in a presentation today. Teacher gently corrected me. Nobody had said anything for MONTHS.', tags: ['embarrassing', 'today-i-messed-up'] }],
  ['aanya', { communitySlug: 'books', categorySlug: 'life-lately', purpose: 'discussion', type: 'text', title: 'What book made you cry on public transport?', body: 'Asking for a friend (me, yesterday, on the metro).', tags: ['book-recs'] }],
];

const posts = [];
for (const [who, data] of POSTS) {
  const { post } = await U(who).post('/posts', data);
  await query(`UPDATE posts SET is_demo=true, created_at = now() - ($2::int * interval '37 minutes') WHERE id=$1`, [post.id, posts.length * 7 + 3]);
  posts.push({ ...post, who });
}

const COMMENTS = [
  [0, 'zoe', 'Some people are just bad texters but great in person! Have you tried talking IRL?'],
  [0, 'mira', 'Ask him something open-ended and see if he puts in effort. If he still says haha, that’s your answer 💜'],
  [1, 'arjun', 'The “love you too” is sending me 😭'],
  [1, 'aanya', 'Teachers remember nothing, you’re safe. Probably.'],
  [2, 'aanya', 'Sending a hug. You deserve the same care you give others.'],
  [2, 'zoe', 'Felt this so much. You’re allowed to need people too.'],
  [4, 'rohan', 'NTA. Standing up for someone who isn’t in the room takes guts.'],
  [5, 'aanya', 'Pick ONE small chapter and set a 25-minute timer. Starting is the hardest bit.'],
  [5, 'rohan', 'Make a list of topics and tick them off. Watching the list shrink helps a lot.'],
  [6, 'kabir', 'This is huge, proud of you!'],
  [8, 'zoe', 'Iron it inside-out once it dries, that sets most fabric paints. It looks amazing!'],
  [14, 'mira', 'I’m 20 and still figuring it out. Try things, notice what you enjoy. It’s okay not to know yet.'],
];
for (const [i, who, body] of COMMENTS) {
  const { comment } = await U(who).post(`/posts/${posts[i].id}/comments`, { body });
  if (i === 5 && who === 'aanya') await U('arjun').post(`/posts/${posts[i].id}/comments`, { body: 'Okay trying this right now, thank you!', parentId: comment.id });
  if (i === 5 && who === 'aanya') await U('arjun').post(`/comments/${comment.id}/react`, { kind: 'helpful' });
}

const KINDS = ['fire', 'funny', 'shook', 'cringe', 'cry'];
const names = Object.keys(users).map((k) => k.replace('demo_', ''));
for (const [i, p] of posts.entries()) {
  for (const [j, who] of names.entries()) {
    if (who === p.who || (i + j) % 3 === 0) continue;
    const kind = p.purpose === 'laugh' ? (j % 2 ? 'funny' : 'cringe') : p.purpose === 'venting' ? 'cry' : p.purpose === 'advice' ? (j % 2 ? 'fire' : 'shook') : KINDS[(i + j) % KINDS.length];
    await U(who).post(`/posts/${p.id}/react`, { kind });
  }
  if (p.poll) for (const [j, who] of names.entries()) if (who !== p.who) await U(who).post(`/posts/${p.id}/vote`, { optionId: p.poll.options[(i + j) % p.poll.options.length].id });
}

for (const [a, b] of [['aanya', 'zoe'], ['zoe', 'aanya'], ['kabir', 'rohan'], ['rohan', 'arjun'], ['arjun', 'aanya'], ['mira', 'zoe'], ['kabir', 'mira']]) {
  await U(a).post(`/users/demo_${b}/follow`);
}

await U('arjun').post('/communities/study-groups/chat', { body: 'Pomodoro session at 7pm anyone? 25 on, 5 off 📚' });
await U('aanya').post('/communities/study-groups/chat', { body: 'I’m in! Doing history notes.' });
await U('kabir').post('/communities/gaming/chat', { body: 'What’s everyone playing this weekend?' });

// A little streak history so the streak feature is visible in demos.
for (const [i, who] of names.entries()) {
  const days = [12, 5, 9, 2, 21, 7][i] || 3;
  for (let d = 1; d < days; d += 1) await query(`INSERT INTO activity_days(user_id, day) VALUES ($1, current_date - $2::int) ON CONFLICT DO NOTHING`, [U(who).id, d]);
}

server.close();
console.log(`Seeded ${PEOPLE.length} demo accounts, ${posts.length} posts and their comments, reactions, polls and chats.`);
console.log(`Demo logins: ${PEOPLE.map((p) => p[0]).join(', ')} — password: ${PASSWORD}`);
console.log('Demo accounts and posts are labelled “Demo” in the app. Remove them with: npm run seed:demo -- --reset');
await closeDb();
