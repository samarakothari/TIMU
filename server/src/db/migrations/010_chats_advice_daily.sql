-- One-to-one chats between members. Text and TIMU cards only; every message is
-- checked by the same filters as posts, and nothing disappears on its own.
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Who started it. While status is 'request' or 'declined', that person is waiting on the other.
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','request','active','declined')),
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_a < user_b)
);
CREATE UNIQUE INDEX IF NOT EXISTS conversations_pair_uq ON conversations(user_a, user_b);
CREATE INDEX IF NOT EXISTS conversations_b_idx ON conversations(user_b);

CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  -- "Delete chat" only clears it for the person who did it.
  cleared_at timestamptz,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS conversation_members_user_idx ON conversation_members(user_id);

-- Funny answers to Advice Corner questions. source 'ai' = generated for that
-- question; 'editorial' = written in advance for the example questions.
CREATE TABLE IF NOT EXISTS advice_runs (
  post_id uuid PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','working','ready','failed','care')),
  tone text NOT NULL DEFAULT 'funny' CHECK (tone IN ('funny','gentle')),
  source text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai','editorial')),
  attempts int NOT NULL DEFAULT 0,
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS advice_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  position int NOT NULL,
  persona text NOT NULL,
  emoji text NOT NULL DEFAULT '🎭',
  title text NOT NULL,
  opener text NOT NULL,
  advice text NOT NULL,
  closer text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending','removed')),
  reaction_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  reactions_total int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, position)
);
CREATE TABLE IF NOT EXISTS advice_answer_reactions (
  answer_id uuid NOT NULL REFERENCES advice_answers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (answer_id, user_id)
);

CREATE TABLE IF NOT EXISTS dm_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','post','answer')),
  body text NOT NULL DEFAULT '',
  post_id uuid REFERENCES posts(id) ON DELETE SET NULL,
  answer_id uuid REFERENCES advice_answers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed','deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dm_messages_conv_idx ON dm_messages(conversation_id, created_at DESC);

-- Who may start a chat with you. 'everyone' still arrives as a request first.
ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_dms text NOT NULL DEFAULT 'everyone' CHECK (allow_dms IN ('everyone','following','none'));

ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('post','comment','user','community','chat_message','dm_message','advice_answer'));

-- Daily TIMUs: written by AI, reviewed by staff, published by one clearly
-- labelled TIMU account (never by made-up people).
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_editorial boolean NOT NULL DEFAULT false;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_editorial boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS daily_runs (
  day date PRIMARY KEY,
  status text NOT NULL DEFAULT 'working' CHECK (status IN ('working','done','failed')),
  attempts int NOT NULL DEFAULT 1,
  drafts int NOT NULL DEFAULT 0,
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS daily_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL,
  category_slug text REFERENCES categories(slug) ON DELETE SET NULL ON UPDATE CASCADE,
  title text NOT NULL DEFAULT '',
  body text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
  post_id uuid REFERENCES posts(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS daily_drafts_status_idx ON daily_drafts(status, created_at);

-- The promotional counter counts up from 2,800 starting the moment this ships.
CREATE TABLE IF NOT EXISTS app_meta (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app_meta(key) VALUES ('counter') ON CONFLICT DO NOTHING;

-- Friendlier names for two existing categories, and the new order (new ones are added by the seed step).
UPDATE categories SET name='Funny Moments', description='The bits that were only funny afterwards. And the bits that were funny immediately.' WHERE slug='memes' AND name='Memes & Humour';
UPDATE categories SET description='Opinions nobody asked for. Debate the take, not the person.' WHERE slug='hot-takes' AND description='Opinions, debates and community discussions.';
UPDATE categories SET sort = CASE slug
  WHEN 'today-i-messed-up' THEN 0 WHEN 'awkward-moments' THEN 1 WHEN 'friendship' THEN 2 WHEN 'relationships' THEN 3
  WHEN 'school-life' THEN 4 WHEN 'family' THEN 5 WHEN 'memes' THEN 6 WHEN 'everyday-chaos' THEN 7 WHEN 'social-life' THEN 8
  WHEN 'drama' THEN 9 WHEN 'confessions' THEN 10 WHEN 'hot-takes' THEN 11 WHEN 'vent-space' THEN 12 WHEN 'other' THEN 13
  WHEN 'advice-corner' THEN 14 ELSE sort END;
