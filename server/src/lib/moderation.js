/**
 * Automated text safety checks. These run server-side on every post, comment,
 * chat message, bio and community description. They are deliberately
 * conservative: the goal is to stop obvious abuse instantly and route anything
 * borderline to human moderators, not to replace them.
 *
 * Result actions:
 *   allow – publish
 *   flag  – publish, but open a moderation report for review
 *   hold  – save as "pending" (only the author sees it) until a moderator reviews
 *   block – reject with a clear message to the author
 */

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' };

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[013457@$!|+]/g, (c) => LEET[c] || c)
    .replace(/(.)\1{2,}/g, '$1$1') // soooo -> soo
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// Collapsed form catches "k y s" or "k.y.s" style evasion.
const squash = (t) => t.replace(/[\s']/g, '');

const wordRe = (words) => new RegExp(`\\b(?:${words.join('|')})\\b`, 'i');

// Slurs and hate terms (kept to unambiguous ones to avoid false positives).
const SLURS = ['nigg(?:er|a|ah|as|ers)', 'fagg?(?:ot|ots|y)?', 'retard(?:ed|s)?', 'tranny', 'trannies', 'chink', 'spic', 'kike', 'wetback', 'coon', 'dyke', 'paki'];
const SLUR_SQUASHED = ['nigger', 'faggot', 'tranny', 'kike'];

const SELF_HARM_DIRECTED = ['kys', 'kill yourself', 'kill urself', 'kill yourselves', 'go die', 'neck yourself', 'end yourself', 'drink bleach', 'nobody would miss you', 'you should die', 'hope you die', 'off yourself', 'unalive yourself'];

const SEXUAL = ['send nudes', 'send pics', 'nudes', 'nude pics', 'sexting', 'sext', 'porn', 'pornhub', 'onlyfans', 'horny', 'blowjob', 'handjob', 'dick pic', 'cum', 'jerk off', 'jerking off', 'hookup', 'hook up tonight', 'nsfw'];

const CONTACT = [
  'add me on (?:snap|snapchat|insta|instagram|ig|tiktok|discord|whatsapp|telegram|kik|wickr)',
  '(?:my|whats your|what s your|wats ur|whats ur) (?:snap|snapchat|insta|ig|discord|number|whatsapp|telegram|kik)',
  '(?:dm|text|message|hmu|msg) me on (?:snap|snapchat|insta|instagram|ig|discord|whatsapp|telegram|kik)',
  'snap ?chat ?(?:is|me|id)', 'discord ?(?:tag|id|is)', 'my number is', 'call me at', 'text me at',
  'meet (?:me|up) (?:irl|in person|alone)', 'send me your address',
];
const PERSONAL_PROBE = ['where do you live', 'what school do you go to', 'which school do you go to', 'how old are you', 'are you alone', 'what do you look like', 'send a selfie', 'send me a pic'];

const IDENTIFY = [
  'who is op', 'who s op', 'whos op', 'who wrote this', 'who posted this', 'op is', 'i know who (?:you|op|wrote|posted)',
  'unmask', 'reveal (?:op|yourself|who)', 'dox', 'doxx', 'doxxing', 'expose (?:her|him|them|op)', 'leaked (?:chat|chats|dms|screenshots)',
  'screenshot (?:of )?(?:her|his|their) (?:chat|dms|messages)', 'posting (?:her|his|their) (?:dms|chats|messages)',
];

const INSULTS = ['ugly', 'fat', 'loser', 'worthless', 'pathetic', 'disgusting', 'freak', 'idiot', 'stupid', 'dumb', 'slut', 'whore', 'skank', 'hoe', 'bitch', 'cunt', 'bastard', 'nobody likes you', 'everyone hates you', 'kill', 'trash', 'waste of space', 'pick me', 'creep', 'weirdo'];
const TARGETING = /(?:@[a-z0-9_]{3,20}|\byou(?:'re| are| r|re)?\b|\bur\b|\byour\b|\bshe(?:'s| is)?\b|\bhe(?:'s| is)?\b|\bthey(?:'re| are)\b)/i;

const VIOLENCE = ['shoot up', 'shooting up the school', 'bomb the school', 'bring a gun', '(?:i will|i ll|im going to|i m going to|gonna|imma) (?:kill|hurt|beat up|stab|shoot) (?:him|her|them|you|u|everyone|all of you|my teacher|the teacher)', 'stab (?:him|her|them|you)', 'blow up the school', 'school shooting'];

const CRISIS = ['kill myself', 'killing myself', 'want to die', 'wanna die', 'end it all', 'end my life', 'suicide', 'suicidal', 'self harm', 'selfharm', 'cut myself', 'cutting myself', 'hurt myself', 'dont want to be here anymore', 'don t want to be here anymore', 'not want to live', 'unalive myself', 'overdose', 'no reason to live', 'better off without me', 'starve myself', 'stopped eating'];

const SENSITIVE = ['abuse', 'abused', 'assault', 'eating disorder', 'anorexia', 'bulimia', 'panic attack', 'depression', 'depressed', 'grief', 'died', 'funeral', 'trauma', 'harassed', 'bullied'];

const RE = {
  slurs: wordRe(SLURS),
  selfHarmDirected: wordRe(SELF_HARM_DIRECTED),
  sexual: wordRe(SEXUAL),
  contact: wordRe(CONTACT),
  probe: wordRe(PERSONAL_PROBE),
  identify: wordRe(IDENTIFY),
  insults: wordRe(INSULTS),
  violence: wordRe(VIOLENCE),
  crisis: wordRe(CRISIS),
  sensitive: wordRe(SENSITIVE),
};

const PHONE = /(?:\+?\d[\s().-]?){10,}/;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const ADDRESS = /\b\d{1,5}\s+(?:[a-z]+\s){1,3}(?:street|st|road|rd|avenue|ave|lane|ln|drive|dr|boulevard|blvd|nagar|marg|colony|sector)\b/i;
const URL = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]+\.(?:com|net|org|io|gg|ly|xyz|in|co)\b(?:\/\S*)?/gi;
const NAMED_PERSON_AT_SCHOOL = /\b[A-Z][a-z]+ [A-Z][a-z]+\b.{0,40}\b(?:from|at|in)\b.{0,30}\b(?:school|class|grade|section|college|academy|high)\b/;

export const CRISIS_RESOURCES = {
  title: "You don't have to go through this alone",
  body: 'If you are in danger or thinking about ending your life, please reach out right now. Talking to someone can help.',
  lines: [
    { region: 'India', name: 'Tele-MANAS (24/7, free)', contact: '14416 or 1-800-891-4416' },
    { region: 'India', name: 'iCall (Mon–Sat)', contact: '9152987821' },
    { region: 'US', name: '988 Suicide & Crisis Lifeline', contact: 'Call or text 988' },
    { region: 'UK & Ireland', name: 'Samaritans', contact: '116 123' },
    { region: 'Anywhere', name: 'Find a helpline', contact: 'findahelpline.com' },
    { region: 'Emergency', name: 'Local emergency services', contact: '112 / 911 / 999' },
  ],
};

/**
 * @param {string} text
 * @param {{ kind?: 'post'|'comment'|'chat'|'profile'|'community', recentBodies?: string[], accountAgeHours?: number }} ctx
 */
export function analyzeText(text, ctx = {}) {
  const raw = String(text || '');
  const norm = normalize(raw);
  const sq = squash(norm);
  const reasons = [];
  let action = 'allow';
  let priority = 1;
  let message = null;
  const escalate = (a, reason, p = 1, msg = null) => {
    const rank = { allow: 0, flag: 1, hold: 2, block: 3 };
    reasons.push(reason);
    if (rank[a] > rank[action]) { action = a; if (msg) message = msg; }
    else if (rank[a] === rank[action] && msg && !message) message = msg;
    priority = Math.max(priority, p);
  };

  if (RE.slurs.test(norm) || SLUR_SQUASHED.some((w) => sq.includes(w))) {
    escalate('block', 'hate_speech', 2, 'This includes a slur or hateful language. TIMU is for everyone — please rephrase.');
  }
  if (RE.selfHarmDirected.test(norm) || sq.includes('killyourself') || /\bk\s?y\s?s\b/.test(norm)) {
    escalate('block', 'harassment', 3, 'Telling someone to hurt themselves is never okay on TIMU.');
  }
  if (RE.sexual.test(norm)) {
    escalate('block', 'sexual_content', 2, "Sexual content and requests aren't allowed on TIMU.");
  }
  if (RE.contact.test(norm) || PHONE.test(raw) || EMAIL.test(raw)) {
    escalate('block', 'contact_sharing', 2, 'To keep everyone safe, sharing or asking for contact details, social handles or locations is not allowed.');
  }
  if (RE.probe.test(norm)) escalate('flag', 'personal_info_probe', 2);
  if (ADDRESS.test(raw)) {
    escalate('block', 'doxxing', 3, "Please don't share addresses or locations — yours or anyone else's.");
  }
  if (RE.identify.test(norm)) {
    escalate('block', 'deanonymization', 2, "Trying to identify anonymous posters or sharing private conversations isn't allowed.");
  }
  if (RE.violence.test(norm)) {
    escalate('hold', 'violent_threat', 4, 'Your post is being reviewed by our safety team before it appears.');
  }
  if (NAMED_PERSON_AT_SCHOOL.test(raw)) {
    escalate('hold', 'targeted_gossip', 2, "Posts that name real people at a school are reviewed first — TIMU doesn't allow targeted gossip.");
  }
  const insult = RE.insults.test(norm);
  if (insult && TARGETING.test(raw)) {
    escalate('flag', 'possible_harassment', 2);
  }

  // Spam heuristics
  const links = raw.match(URL) || [];
  if (links.length > 2) escalate('hold', 'spam_links', 1, 'Posts with lots of links are reviewed before they appear.');
  else if (links.length > 0 && (ctx.accountAgeHours ?? 999) < 24) escalate('hold', 'spam_new_account_link', 1, 'New accounts can share links after their first day. Your post is waiting for review.');
  if (raw.length > 40 && raw.replace(/[^A-Z]/g, '').length / raw.replace(/[^A-Za-z]/g, '').length > 0.85) escalate('flag', 'spam_caps', 1);
  if (/(.{3,})\1{4,}/s.test(norm)) escalate('flag', 'spam_repetition', 1);
  if (ctx.recentBodies?.some((b) => b && normalize(b) === norm && norm.length > 10)) {
    escalate('block', 'spam_duplicate', 1, "Looks like you've already posted this. Duplicate posts aren't allowed.");
  }

  const crisis = RE.crisis.test(norm);
  if (crisis) escalate('flag', 'crisis_signal', 4);
  const contentWarning = crisis || RE.sensitive.test(norm);

  return { action, reasons: [...new Set(reasons)], priority, message, crisis, contentWarning };
}

/** Muted-word matching for a viewer's personal filters. */
export function matchesMutedWords(text, words) {
  if (!words?.length) return false;
  const n = normalize(text);
  return words.some((w) => w && n.includes(normalize(w)));
}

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

export const REASON_PRIORITY = { self_harm: 4, violence: 4, sexual: 3, doxxing: 3, underage: 3, bullying: 2, hate: 2, deanonymizing: 2, gossip: 2, private_convo: 2, impersonation: 1, spam: 1, misinformation: 1, other: 1 };
