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
  { slug: 'awkward-moments', name: 'Awkward Moments', emoji: '😬', color: '#06b6d4', description: 'Waved at a stranger. Said “you too” to the waiter. Embarrassing things live here now.', filters: ['strangers', 'embarrassing', 'small-talk', 'public', 'wrong-person'] },
  { slug: 'friendship', name: 'Friendship', emoji: '🤝', color: '#f59e0b', description: 'Friendship issues, group dynamics and social experiences.', filters: ['group-chat', 'drama', 'best-friend', 'new-friends', 'falling-out'] },
  { slug: 'relationships', name: 'Relationships', emoji: '💘', color: '#f43f5e', description: 'Crushes, dating dilemmas, mixed signals and advice.', filters: ['crush', 'dating', 'breakup', 'mixed-signals', 'situationship'] },
  { slug: 'school-life', name: 'School Life', emoji: '📚', color: '#3b82f6', description: 'Exams, school experiences, teachers and academic pressure.', filters: ['exams', 'teachers', 'homework', 'boards', 'college-apps'] },
  { slug: 'family', name: 'Family', emoji: '🏠', color: '#10b981', description: 'Parents, siblings, cousins, relatives with questions, and the family group chat.', filters: ['parents', 'siblings', 'relatives', 'pets', 'group-chat'] },
  { slug: 'memes', name: 'Funny Moments', emoji: '😂', color: '#eab308', description: 'The bits that were only funny afterwards. And the bits that were funny immediately.', filters: ['relatable', 'school-memes', 'wholesome', 'chaos', 'pets'] },
  { slug: 'everyday-chaos', name: 'Everyday Chaos', emoji: '🌪️', color: '#f97316', description: 'Cooking, laundry, buses, technology and other things that should have been simple.', filters: ['cooking', 'tech', 'travel', 'shopping', 'mornings'] },
  { slug: 'social-life', name: 'Social Life', emoji: '🎉', color: '#8b5cf6', description: 'Parties, plans, weddings, group photos and recovering from all of them.', filters: ['parties', 'plans', 'weddings', 'group-photos', 'introvert'] },
  { slug: 'drama', name: 'Drama', emoji: '🍿', color: '#ec4899', description: 'Your own messy storytimes and plot twists. No real names, no call-outs, no screenshots.', filters: ['storytime', 'plot-twist', 'group-chat', 'family-drama', 'ex-drama'] },
  { slug: 'confessions', name: 'Confessions', emoji: '🤫', color: '#a855f7', description: 'Things you’ve never said out loud. Best posted anonymously.', filters: ['secret', 'guilty-pleasure', 'embarrassing', 'today-i-messed-up', 'unsent'] },
  { slug: 'hot-takes', name: 'Hot Takes', emoji: '🔥', color: '#f97316', description: 'Opinions nobody asked for. Debate the take, not the person.', filters: ['unpopular-opinion', 'debate', 'pop-culture', 'school-rules', 'food'] },
  { slug: 'vent-space', name: 'Vent Space', emoji: '🌧️', color: '#8b5cf6', description: 'Frustrations, overthinking and difficult days. Be gentle here.', filters: ['overthinking', 'family', 'stress', 'bad-day', 'loneliness'], sensitive: true },
  { slug: 'other', name: 'Everything Else', emoji: '🦆', color: '#64748b', description: 'It doesn’t fit anywhere. Neither do we. Post it.', filters: ['random', 'dreams', 'mystery', 'thoughts', 'animals'] },
  { slug: 'advice-corner', name: 'Advice Corner', emoji: '🧭', color: '#14b8a6', description: 'Ask anonymously. Get five answers with very different personalities.', filters: ['life', 'school', 'social', 'money', 'health'] },
];

export const DAILY_PROMPTS = [
  ['What is one small win from this week that nobody noticed?', 'confessions'],
  ['Unpopular opinion about school uniforms — go.', 'hot-takes'],
  ['What is the best advice an older sibling or cousin ever gave you?', 'advice-corner'],
  ['Describe your group chat using only three words.', 'friendship'],
  ['What song has been living in your head rent-free?', 'memes'],
  ['The most chaotic thing that happened in class this week?', 'school-life'],
  ['What helps you on days when everything feels like too much?', 'vent-space'],
  ['Green flag that is massively underrated?', 'relationships'],
  ['Send the meme that describes your exam prep.', 'memes'],
  ['What is a skill you want to learn before the year ends?', 'hot-takes'],
  ['Hot take: homework should be ___', 'hot-takes'],
  ['How do you make new friends when you feel shy?', 'friendship'],
  ['What is the funniest way you have ever messed up?', 'memes'],
  ['One thing you wish teachers understood about students?', 'school-life'],
];

export const NOTIF_DEFAULTS = {
  follows: true, reactions: true, comments: true, replies: true, mentions: true,
  polls: true, messages: true, badges: true, prompts: true,
};

export const BADGES = {
  welcome: { name: 'Hello TIMU', emoji: '👋', description: 'Joined TIMU and set up a profile.' },
  first_post: { name: 'First Story', emoji: '✍️', description: 'Shared a first post.' },
  first_comment: { name: 'Conversation Starter', emoji: '💬', description: 'Left a first comment.' },
  helpful_10: { name: 'Helpful Human', emoji: '💡', description: 'Comments marked helpful 10 times.' },
  helpful_50: { name: 'Community Guide', emoji: '🧭', description: 'Comments marked helpful 50 times — recognised helpful contributor.' },
  supporter: { name: 'Hype Squad', emoji: '🔥', description: 'Gave 25 posts a 🔥 reaction.' },
  explorer: { name: 'Explorer', emoji: '🧭', description: 'Followed 3 categories.' },
  community_builder: { name: 'Community Builder', emoji: '🏗️', description: 'Built something in TIMU’s early days.', retired: true },
  prompt_pal: { name: 'Prompt Pal', emoji: '🌤️', description: 'Answered 5 daily prompts.' },
  pollster: { name: 'Pollster', emoji: '📊', description: 'Created a poll.' },
  first_invite: { name: 'Plus One', emoji: '🎟️', description: 'Brought a friend to TIMU.' },
  invite_5: { name: 'Party Starter', emoji: '🪩', description: 'Brought five friends to TIMU.' },
  guardian: { name: 'Guardian', emoji: '🛡️', description: 'Reports that helped keep TIMU safe.' },
  streak_7: { name: 'On a Roll', emoji: '🔥', description: 'Kept a 7-day streak.' },
  streak_30: { name: 'Main Character', emoji: '🌟', description: 'Kept a 30-day streak.' },
  streak_100: { name: 'Legend', emoji: '👑', description: 'Kept a 100-day streak.' },
};
