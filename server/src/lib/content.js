export const REACTIONS = {
  relatable: { label: 'Relatable', emoji: '🫶' },
  helpful: { label: 'Helpful', emoji: '💡' },
  funny: { label: 'Funny', emoji: '😂' },
  support: { label: 'Support', emoji: '🤗' },
  interesting: { label: 'Interesting', emoji: '👀' },
};
export const REACTION_KINDS = Object.keys(REACTIONS);

// Post reactions: the five from the original TIMU app.
export const POST_REACTIONS = {
  fire: { label: 'Fire', emoji: '🔥' },
  funny: { label: 'LOL', emoji: '😂' },
  shook: { label: 'Shook', emoji: '🤯' },
  cringe: { label: 'Cringe', emoji: '😬' },
  cry: { label: 'Crying', emoji: '😭' },
};
export const POST_REACTION_KINDS = Object.keys(POST_REACTIONS);
// How the earlier post reactions carry over (see migration 006).
export const LEGACY_POST_REACTION = { relatable: 'cringe', funny: 'funny', support: 'cry', helpful: 'fire', interesting: 'shook' };
export const TIMU_CATEGORY = 'today-i-messed-up';
// Advice Corner is its own section, not a regular category: hidden from category
// lists and general feeds, always anonymous, still fully moderated.
export const ADVICE_CATEGORY = 'advice-corner';
export const ADVICE_TOPICS = {
  friendships: { label: 'Friendships', emoji: '🤝' },
  'school-pressure': { label: 'School pressure', emoji: '📚' },
  confidence: { label: 'Confidence', emoji: '💪' },
  studies: { label: 'Studies', emoji: '✏️' },
  social: { label: 'Social situations', emoji: '🗣️' },
  everyday: { label: 'Everyday problems', emoji: '🌤️' },
};

export const PURPOSES = {
  venting: { label: 'Just venting', emoji: '🌧️' },
  advice: { label: 'Need advice', emoji: '🧭' },
  am_i_wrong: { label: 'Am I wrong?', emoji: '⚖️' },
  sharing: { label: 'Just sharing', emoji: '✨' },
  laugh: { label: 'Make me laugh', emoji: '😂' },
  discussion: { label: 'Start a discussion', emoji: '💬' },
};
export const PURPOSE_KEYS = Object.keys(PURPOSES);

export const POST_TYPES = {
  text: 'Text', image: 'Photo', poll: 'Poll', advice: 'Advice request', meme: 'Meme', experience: 'Experience',
};
export const POST_TYPE_KEYS = Object.keys(POST_TYPES);

export const CATEGORIES = [
  { slug: 'today-i-messed-up', name: 'Today I Messed Up', emoji: '🤦', color: '#e11d48', description: 'What TIMU is all about. Start with “Today I messed up by…” and tell us everything.', filters: ['school', 'family', 'texting', 'crush', 'food', 'public'] },
  { slug: 'relationships', name: 'Relationships', emoji: '💘', color: '#f43f5e', description: 'Crushes, dating dilemmas, mixed signals and advice.', filters: ['crush', 'dating', 'breakup', 'mixed-signals', 'situationship'] },
  { slug: 'drama', name: 'Drama', emoji: '🍿', color: '#ec4899', description: 'Your own messy storytimes and plot twists. No real names, no call-outs, no screenshots.', filters: ['storytime', 'plot-twist', 'group-chat', 'family-drama', 'ex-drama'] },
  { slug: 'memes', name: 'Memes & Humour', emoji: '😂', color: '#eab308', description: 'Relatable humour, funny moments and memes.', filters: ['relatable', 'school-memes', 'wholesome', 'chaos', 'pets'] },
  { slug: 'hot-takes', name: 'Hot Takes', emoji: '🔥', color: '#f97316', description: 'Opinions, debates and community discussions.', filters: ['unpopular-opinion', 'debate', 'pop-culture', 'school-rules', 'food'] },
  { slug: 'friendship', name: 'Friendship', emoji: '🤝', color: '#f59e0b', description: 'Friendship issues, group dynamics and social experiences.', filters: ['group-chat', 'drama', 'best-friend', 'new-friends', 'falling-out'] },
  { slug: 'confessions', name: 'Confessions', emoji: '🤫', color: '#a855f7', description: 'Things you’ve never said out loud. Best posted anonymously.', filters: ['secret', 'guilty-pleasure', 'embarrassing', 'today-i-messed-up', 'unsent'] },
  { slug: 'school-life', name: 'School Life', emoji: '📚', color: '#3b82f6', description: 'Exams, school experiences, teachers and academic pressure.', filters: ['exams', 'teachers', 'homework', 'boards', 'college-apps'] },
  { slug: 'vent-space', name: 'Vent Space', emoji: '🌧️', color: '#8b5cf6', description: 'Frustrations, overthinking and difficult days. Be gentle here.', filters: ['overthinking', 'family', 'stress', 'bad-day', 'loneliness'], sensitive: true },
  { slug: 'advice-corner', name: 'Advice Corner', emoji: '🧭', color: '#14b8a6', description: 'Questions and advice from the community.', filters: ['life', 'school', 'social', 'money', 'health'] },
  { slug: 'life-lately', name: 'Life Lately', emoji: '🌻', color: '#22c55e', description: 'Achievements, hobbies, experiences and everyday updates.', filters: ['wins', 'hobbies', 'glow-up', 'travel', 'today-i-messed-up'] },
];

export const OFFICIAL_COMMUNITIES = [
  { slug: 'books', name: 'Books & Reading', emoji: '📖', color: '#a855f7', topic: 'books', description: 'Current reads, reviews, annotations and book-club chats.' },
  { slug: 'music', name: 'Music', emoji: '🎧', color: '#ec4899', topic: 'music', description: 'On repeat, new drops, concert stories and playlists.' },
  { slug: 'movies-series', name: 'Movies & Series', emoji: '🎬', color: '#ef4444', topic: 'movies', description: 'Watchlists, theories and spoiler-tagged reviews.' },
  { slug: 'sports', name: 'Sports', emoji: '⚽', color: '#22c55e', topic: 'sports', description: 'Match talk, training wins and fan banter.' },
  { slug: 'study-groups', name: 'Study Groups', emoji: '🧠', color: '#3b82f6', topic: 'study', description: 'Study tips, accountability check-ins and exam prep together.' },
  { slug: 'fashion-creativity', name: 'Fashion & Creativity', emoji: '🎨', color: '#f97316', topic: 'creativity', description: 'Fits, art, DIY and anything you made.' },
  { slug: 'gaming', name: 'Gaming', emoji: '🎮', color: '#6366f1', topic: 'gaming', description: 'What you are playing, clips and co-op recruiting (no contact swaps!).' },
  { slug: 'entrepreneurship', name: 'Entrepreneurship', emoji: '🚀', color: '#14b8a6', topic: 'business', description: 'Side hustles, startup ideas and learning to build things.' },
];

export const DEFAULT_COMMUNITY_RULES = [
  { title: 'Be kind', body: 'Disagree with ideas, not people. No bullying, harassment or pile-ons.' },
  { title: 'Keep it private', body: 'No contact details, social handles, addresses or screenshots of private chats.' },
  { title: 'No unmasking', body: 'Never try to identify anonymous posters.' },
  { title: 'Stay on topic', body: 'Post things that fit this community.' },
];

export const DAILY_PROMPTS = [
  ['What is one small win from this week that nobody noticed?', 'life-lately'],
  ['Unpopular opinion about school uniforms — go.', 'hot-takes'],
  ['What is the best advice an older sibling or cousin ever gave you?', 'advice-corner'],
  ['Describe your group chat using only three words.', 'friendship'],
  ['What song has been living in your head rent-free?', 'life-lately'],
  ['The most chaotic thing that happened in class this week?', 'school-life'],
  ['What helps you on days when everything feels like too much?', 'vent-space'],
  ['Green flag that is massively underrated?', 'relationships'],
  ['Send the meme that describes your exam prep.', 'memes'],
  ['What is a skill you want to learn before the year ends?', 'life-lately'],
  ['Hot take: homework should be ___', 'hot-takes'],
  ['How do you make new friends when you feel shy?', 'friendship'],
  ['What is the funniest way you have ever messed up?', 'memes'],
  ['One thing you wish teachers understood about students?', 'school-life'],
];

export const NOTIF_DEFAULTS = {
  follows: true, reactions: true, comments: true, replies: true, mentions: true,
  polls: true, community: true, messages: true, badges: true, prompts: true,
};

export const BADGES = {
  welcome: { name: 'Hello TIMU', emoji: '👋', description: 'Joined the community and set up a profile.' },
  first_post: { name: 'First Story', emoji: '✍️', description: 'Shared a first post.' },
  first_comment: { name: 'Conversation Starter', emoji: '💬', description: 'Left a first comment.' },
  helpful_10: { name: 'Helpful Human', emoji: '💡', description: 'Comments marked helpful 10 times.' },
  helpful_50: { name: 'Community Guide', emoji: '🧭', description: 'Comments marked helpful 50 times — recognised helpful contributor.' },
  supporter: { name: 'Hype Squad', emoji: '🔥', description: 'Gave 25 posts a 🔥 reaction.' },
  explorer: { name: 'Explorer', emoji: '🧭', description: 'Joined 3 communities.' },
  community_builder: { name: 'Community Builder', emoji: '🏗️', description: 'Created a community.' },
  prompt_pal: { name: 'Prompt Pal', emoji: '🌤️', description: 'Answered 5 daily prompts.' },
  pollster: { name: 'Pollster', emoji: '📊', description: 'Created a poll.' },
  guardian: { name: 'Guardian', emoji: '🛡️', description: 'Reports that helped keep TIMU safe.' },
  streak_7: { name: 'On a Roll', emoji: '🔥', description: 'Kept a 7-day streak.' },
  streak_30: { name: 'Main Character', emoji: '🌟', description: 'Kept a 30-day streak.' },
  streak_100: { name: 'Legend', emoji: '👑', description: 'Kept a 100-day streak.' },
};
