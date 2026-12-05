// Post reactions: the five from the original TIMU app.
export const REACTIONS = [
  { key: 'fire', label: 'Fire', emoji: '🔥' },
  { key: 'funny', label: 'LOL', emoji: '😂' },
  { key: 'shook', label: 'Shook', emoji: '🤯' },
  { key: 'cringe', label: 'Cringe', emoji: '😬' },
  { key: 'cry', label: 'Crying', emoji: '😭' },
];
export const REACTION_MAP = Object.fromEntries(REACTIONS.map((r) => [r.key, r]));
// Comment reactions keep their supportive set ("Helpful" powers badges and highlights).
export const COMMENT_REACTIONS = [
  { key: 'relatable', label: 'Relatable', emoji: '🫶' },
  { key: 'helpful', label: 'Helpful', emoji: '💡' },
  { key: 'funny', label: 'Funny', emoji: '😂' },
  { key: 'support', label: 'Support', emoji: '🤗' },
  { key: 'interesting', label: 'Interesting', emoji: '👀' },
];
export const TIMU_CATEGORY = 'today-i-messed-up';

export const PURPOSES = [
  { key: 'venting', label: 'Just venting', emoji: '🌧️', hint: 'No advice needed, just let it out.' },
  { key: 'advice', label: 'Need advice', emoji: '🧭', hint: 'Ask the community what they’d do.' },
  { key: 'am_i_wrong', label: 'Am I wrong?', emoji: '⚖️', hint: 'Get an honest outside take.' },
  { key: 'sharing', label: 'Just sharing', emoji: '✨', hint: 'A moment, a win, a thought.' },
  { key: 'laugh', label: 'Make me laugh', emoji: '😂', hint: 'Memes, fails and chaos welcome.' },
  { key: 'discussion', label: 'Start a discussion', emoji: '💬', hint: 'Open the floor for opinions.' },
];
export const PURPOSE_MAP = Object.fromEntries(PURPOSES.map((p) => [p.key, p]));

export const POST_TYPES = [
  { key: 'text', label: 'Text', emoji: '✍️', hint: 'Say what’s on your mind' },
  { key: 'image', label: 'Photo', emoji: '📸', hint: 'Share a moment' },
  { key: 'poll', label: 'Poll', emoji: '📊', hint: 'Let people vote' },
  { key: 'advice', label: 'Ask for advice', emoji: '🧭', hint: 'Get help from the community' },
  { key: 'meme', label: 'Meme', emoji: '😂', hint: 'Make people laugh' },
  { key: 'experience', label: 'Experience', emoji: '🌱', hint: 'Tell a story' },
];
export const TYPE_MAP = Object.fromEntries(POST_TYPES.map((t) => [t.key, t]));

export const REPORT_REASONS = {
  bullying: 'Bullying or harassment',
  hate: 'Hate speech or discrimination',
  self_harm: 'Self-harm or suicide concern',
  sexual: 'Sexual content',
  violence: 'Violence or threats',
  doxxing: 'Sharing private info / doxxing',
  deanonymizing: 'Trying to identify an anonymous poster',
  gossip: 'Targeted gossip about a real person',
  private_convo: 'Sharing private conversations without consent',
  spam: 'Spam or scam',
  impersonation: 'Impersonation',
  underage: 'User may be under 13',
  misinformation: 'Harmful misinformation',
  other: 'Something else',
};

export const NOTIF_PREFS = [
  ['follows', 'New followers & follow requests'],
  ['reactions', 'Reactions to your posts and comments'],
  ['comments', 'Comments on your posts'],
  ['replies', 'Replies to your comments'],
  ['mentions', 'Mentions'],
  ['polls', 'Poll results'],
  ['community', 'Community activity'],
  ['messages', 'Mentions in community chats'],
  ['badges', 'Badges & milestones'],
];

export const CRISIS = {
  title: 'You don’t have to go through this alone',
  body: 'If you are in danger or thinking about ending your life, please reach out right now. Talking to someone can help.',
  lines: [
    { region: 'India', name: 'Tele-MANAS (24/7, free)', contact: '14416 or 1-800-891-4416' },
    { region: 'India', name: 'iCall (Mon–Sat)', contact: '9152987821' },
    { region: 'US', name: '988 Suicide & Crisis Lifeline', contact: 'Call or text 988' },
    { region: 'UK & Ireland', name: 'Samaritans', contact: '116 123' },
    { region: 'Anywhere', name: 'Find a helpline', contact: 'findahelpline.com' },
  ],
};
