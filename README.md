# TIMU 2.0

**Your life. Your stories. Your people.**

TIMU is a moderated social platform for people aged 13–22. People share wins, chaos and "today I messed up" moments, ask for advice, vent safely and chat with friends. They can post as themselves or anonymously, and anonymous never means unmoderated.

```
client/   React app (Create React App, React 19, React Router 7, framer-motion)
server/   Node 22 + Express API, Postgres (or embedded PGlite), socket.io real-time
```

## What's inside

| Area | Highlights |
| --- | --- |
| Feeds | For You (follows, categories, tags and your reactions, blended with freshness), Following, Trending, Latest. Category and purpose filters, new-post pill. Home shows one post at a time in a swipe deck, and the feed is endless: when a tab runs out it continues with trending, then latest posts, keeping your filters |
| Spaces | Relationships, Drama, Memes & Humour, Hot Takes, Friendship, Confessions, School Life, Vent Space, Advice Corner, Life Lately. Each has its own feed, filters, trending tags and a follow button |
| Posting | Text, photo, poll, advice, meme and experience posts. Every post must have one category (picked from a large selector at the top of the composer, changeable when editing), optional searchable hashtags, a required purpose (venting, advice, am I wrong, sharing, laugh, discussion), tags, drafts, edit and delete, anonymous mode with a stable pseudonym per post |
| Conversation | Threaded comments up to 5 levels, replies, mentions, comment reactions, edit and delete, sorting, live updates |
| Reactions | Relatable, Helpful, Funny, Support, Interesting. No public popularity rankings |
| Chats | One-to-one text chats in real time: username search, message requests, unread counts, typing, and TIMUs or advice sent as cards. Members only; every message is safety-checked and reportable |
| Advice panel | Each Advice Corner question gets at least five answers in different voices, written by Claude and checked before showing. Failed or switched-off panels say so |
| Daily TIMUs | 10 AI drafts a day across categories, reviewed at `/admin/daily`, posted by the labelled TIMU Originals account |
| Hot take of the day | One funny opinion on Home, the same for everyone, changing at midnight in India. Four named characters always vote first; real people are counted separately. The list is in `server/src/lib/hotTakes.js` |
| Sharing | Turn a TIMU or an advice answer into a story picture, send it on WhatsApp, or invite friends with a personal link (`/join/username`) that counts how many joined |
| From TIMU | Messages from the TIMU team about reports, appeals and your account |
| Notifications | Real-time, grouped, per-type preferences |
| Explore & search | Daily prompts, weekly highlights, trending discussions, people (only discoverable accounts), tags, recent searches |
| Gamification | Kindness and participation badges, private milestones, and private daily streaks (one free missed day per week, badges at 7/30/100 days, can be turned off in Settings, no reminder nags). No leaderboards |
| Safety | See below |
| Admin | Stats, report queue, appeals, support tickets, users, daily TIMUs, categories, prompts, mod log. Staff only, and every action is logged |

## Safety model

- **Age-appropriate defaults.** Sign-up is limited to ages 13–22.
  - Under-18s start with a private account and are hidden from search.
  - Their follower counts are hidden, and only people they follow can mention them.
  - Adults need approval to follow a minor.
- **No unsolicited contact.**
  - There are no DMs and no disappearing messages.
  - Chats: strangers arrive as a request capped at 3 messages, adults can only chat with under-18s who follow them, people choose who can message them, blocks work both ways, and there are no photos or disappearing messages.
  - Contact details (phone numbers, emails, social handles, addresses) are blocked everywhere.
- **Automated screening** runs on every post, comment, chat message and profile.
  - It checks for slurs, harassment directed at someone, sexual content, threats, doxxing, school call-outs, attempts to unmask anonymous posters, and spam.
  - Content is allowed, flagged, held for review or blocked.
  - Self-harm signals show crisis resources and are escalated to the safety team.
- **Reporting.** You can report any post, comment, profile, advice answer or chat message.
  - Three separate reports hide content automatically until a moderator reviews it.
  - Urgent reasons email `SAFETY_ALERT_EMAIL`.
  - Reporters are told the outcome; the reported person never learns who reported them.
- **Blocking and muting.**
  - A full block prevents viewing and interaction in both directions.
  - Blocks and mutes made from an anonymous post hide only that person's anonymous content, so they can't be used to work out who an anonymous poster is.
  - Muted words are also supported.
- **Anonymity.**
  - Anonymous authors are never exposed by any public endpoint.
  - Staff can see who wrote anonymous content when they need to enforce the rules, and every lookup is logged.
- **Decisions and appeals.**
  - Removals, warnings, suspensions (read-only) and bans each send a message to the person's Inbox.
  - Decisions can be appealed within 30 days, and one appeal covers every action from the same report.
  - Overturning a decision restores the content and removes the strikes.
- **Privacy.**
  - Passwords are hashed with scrypt, and sessions are hashed tokens in httpOnly cookies.
  - Requests are protected against CSRF, and inputs are validated and rate-limited.
  - Uploaded images are re-encoded with EXIF metadata stripped.
  - Users can export their data and delete their account.

## Run it locally

Requires Node 22+.

```bash
cd server && npm install && npm run dev        # API on :4000 (embedded database in server/.data)
```

```bash
cd client && npm install && npm start          # app on :3000 (proxies /api, /uploads and /socket.io to :4000)
```

To get admin access locally, sign up with an email listed in `ADMIN_EMAILS` (`ADMIN_EMAILS=you@example.com npm run dev`), or promote an existing account:

```bash
cd server && npm run make-admin -- <email-or-username> [admin|moderator]
```

### Demo content (optional)

```bash
cd server && DEMO_PASSWORD=choose-one npm run seed:demo
```

This creates six demo accounts (`demo_aanya`, `demo_kabir`, …) and posts, comments, polls, reactions and chats. Everything goes through the real API and moderation, and every demo account and post is labelled **Demo** in the app. To remove it all:

```bash
cd server && npm run seed:demo -- --reset
```

### Importing stories from TIMU 1.0 (Firebase)

Accounts can't be migrated, because their passwords lived in Firebase Auth. Stories can be imported as anonymous posts from a "TIMU Archive" account. Each one is screened by moderation, and emails and usernames are never copied.

```bash
cd server && npm run import:firestore -- --file posts.json --dry-run   # array of { id, title, story, createdAt }
```

```bash
cd server && npm run import:firestore -- --project <firebase-project-id>   # set FIRESTORE_TOKEN if reads need auth
```

### Tests

```bash
cd server && npm test
```

The tests cover auth, age checks, privacy defaults, posts, anonymity, moderation, reports, appeals, blocking, chats, the advice panel and support. They run on an in-memory database.

## Deploy

**API.** `render.yaml` deploys the API from `server/Dockerfile` with a Postgres database and a persistent disk for uploads. You can host it anywhere that runs Node 22 or Docker. See `server/.env.example` for every setting. The important ones are:

- `APP_SECRET`: a long random value. Never change it after launch, because it derives the anonymous names.
- `DATABASE_URL`: your Postgres database. Without it, the embedded PGlite database in `PGLITE_DIR` is used, which needs a persistent disk.
- `CLIENT_ORIGIN` and `CLIENT_URL`: your site's address.
- `ADMIN_EMAILS`, `SAFETY_ALERT_EMAIL` and `SMTP_URL`.
- Serve the API from a subdomain (for example `api.timu.co.in`) and set `COOKIE_DOMAIN=.timu.co.in` so the session cookie is first-party.

**Example content.** In production the server adds new example posts and advice by itself about 15 seconds after a deploy, once per version of the files in `server/src/scripts/demo-content`. Set `LOAD_EXAMPLE_CONTENT=false` to stop that.

**Client.** Deploy `client/` to Vercel (`client/vercel.json` handles SPA routing) or any static host. Set `REACT_APP_API_URL=https://api.timu.co.in` at build time.
