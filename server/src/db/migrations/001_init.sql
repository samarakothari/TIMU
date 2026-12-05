-- TIMU 2.0 core schema
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  username text NOT NULL,
  display_name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  pronouns text NOT NULL DEFAULT '',
  avatar_url text,
  avatar_emoji text NOT NULL DEFAULT '✨',
  avatar_color text NOT NULL DEFAULT '#fb7185',
  birth_date date NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','deleted')),
  suspended_until timestamptz,
  is_private boolean NOT NULL DEFAULT false,
  discoverable boolean NOT NULL DEFAULT true,
  hide_counts boolean NOT NULL DEFAULT false,
  allow_mentions text NOT NULL DEFAULT 'everyone' CHECK (allow_mentions IN ('everyone','following','none')),
  sensitive_blur boolean NOT NULL DEFAULT true,
  notif_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  muted_words text[] NOT NULL DEFAULT '{}',
  interests text[] NOT NULL DEFAULT '{}',
  onboarded boolean NOT NULL DEFAULT false,
  strikes int NOT NULL DEFAULT 0,
  is_demo boolean NOT NULL DEFAULT false,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS users_username_uq ON users (lower(username));

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent text
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE IF NOT EXISTS activity_days (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS activity_days_day_idx ON activity_days(day);

CREATE TABLE IF NOT EXISTS categories (
  slug text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  emoji text NOT NULL DEFAULT '💬',
  color text NOT NULL DEFAULT '#fb7185',
  sort int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sensitive boolean NOT NULL DEFAULT false,
  filters text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS category_follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_slug text NOT NULL REFERENCES categories(slug) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_slug)
);

CREATE TABLE IF NOT EXISTS tag_follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tag)
);

CREATE TABLE IF NOT EXISTS communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  emoji text NOT NULL DEFAULT '🌱',
  color text NOT NULL DEFAULT '#6366f1',
  topic text NOT NULL DEFAULT 'general',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  is_official boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
  chat_enabled boolean NOT NULL DEFAULT true,
  member_count int NOT NULL DEFAULT 0,
  post_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS communities_slug_uq ON communities (lower(slug));

CREATE TABLE IF NOT EXISTS community_members (
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','moderator','owner')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','banned')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE INDEX IF NOT EXISTS community_members_user_idx ON community_members(user_id);

CREATE TABLE IF NOT EXISTS prompts (
  id serial PRIMARY KEY,
  day date NOT NULL UNIQUE,
  text text NOT NULL,
  category_slug text REFERENCES categories(slug) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url text NOT NULL,
  width int NOT NULL,
  height int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_anon boolean NOT NULL DEFAULT false,
  anon_name text,
  category_slug text REFERENCES categories(slug) ON DELETE SET NULL ON UPDATE CASCADE,
  community_id uuid REFERENCES communities(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'text' CHECK (type IN ('text','image','poll','advice','meme','experience')),
  purpose text NOT NULL DEFAULT 'sharing' CHECK (purpose IN ('venting','advice','am_i_wrong','sharing','laugh','discussion')),
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','pending','removed','deleted')),
  removed_reason text,
  content_warning boolean NOT NULL DEFAULT false,
  prompt_id int REFERENCES prompts(id) ON DELETE SET NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  poll_ends_at timestamptz,
  poll_notified boolean NOT NULL DEFAULT false,
  reaction_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  reactions_total int NOT NULL DEFAULT 0,
  comments_count int NOT NULL DEFAULT 0,
  bookmarks_count int NOT NULL DEFAULT 0,
  shares_count int NOT NULL DEFAULT 0,
  is_demo boolean NOT NULL DEFAULT false,
  legacy_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('english', coalesce(body,'')), 'B')
  ) STORED
);
CREATE INDEX IF NOT EXISTS posts_created_idx ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS posts_author_idx ON posts(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_category_idx ON posts(category_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_community_idx ON posts(community_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_search_idx ON posts USING gin(search);
CREATE INDEX IF NOT EXISTS posts_tags_idx ON posts USING gin(tags);
CREATE UNIQUE INDEX IF NOT EXISTS posts_legacy_uq ON posts(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  label text NOT NULL,
  position int NOT NULL,
  votes int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS poll_options_post_idx ON poll_options(post_id);

CREATE TABLE IF NOT EXISTS poll_votes (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_reactions (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS post_reactions_user_idx ON post_reactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  depth int NOT NULL DEFAULT 0,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_anon boolean NOT NULL DEFAULT false,
  anon_name text,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending','removed','deleted')),
  reaction_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  reactions_total int NOT NULL DEFAULT 0,
  replies_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);
CREATE INDEX IF NOT EXISTS comments_post_idx ON comments(post_id, parent_id, created_at);
CREATE INDEX IF NOT EXISTS comments_author_idx ON comments(author_id, created_at DESC);

CREATE TABLE IF NOT EXISTS comment_reactions (
  comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id)
);
CREATE INDEX IF NOT EXISTS follows_followee_idx ON follows(followee_id);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- 'anon' = blocked from an anonymous post: hides only their anonymous content and
  -- never reveals who they are (no profile side effects that could unmask them).
  scope text NOT NULL DEFAULT 'full' CHECK (scope IN ('full','anon')),
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked_idx ON blocks(blocked_id);

CREATE TABLE IF NOT EXISTS mutes (
  muter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope text NOT NULL DEFAULT 'full' CHECK (scope IN ('full','anon')),
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (muter_id, muted_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE CASCADE,
  actor_anon_name text,
  post_id uuid REFERENCES posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  community_id uuid REFERENCES communities(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS system_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  action_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS system_messages_user_idx ON system_messages(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed','deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_comm_idx ON chat_messages(community_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_reads (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, community_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('post','comment','user','community','chat_message')),
  target_id uuid NOT NULL,
  target_owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  community_id uuid REFERENCES communities(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'user' CHECK (source IN ('user','system')),
  priority int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS reports_unique_reporter ON reports(reporter_id, target_type, target_id) WHERE reporter_id IS NOT NULL AND status = 'open';
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status, priority DESC, created_at);
CREATE INDEX IF NOT EXISTS reports_target_idx ON reports(target_type, target_id);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_type text,
  target_id uuid,
  community_id uuid REFERENCES communities(id) ON DELETE SET NULL,
  action text NOT NULL,
  reason text NOT NULL DEFAULT '',
  report_id uuid REFERENCES reports(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  appealable boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mod_actions_created_idx ON moderation_actions(created_at DESC);
CREATE INDEX IF NOT EXISTS mod_actions_target_user_idx ON moderation_actions(target_user_id);

CREATE TABLE IF NOT EXISTS appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES moderation_actions(id) ON DELETE CASCADE,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','upheld','overturned')),
  reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
  response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS appeals_action_uq ON appeals(action_id);

CREATE TABLE IF NOT EXISTS user_badges (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge text NOT NULL,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge)
);

CREATE TABLE IF NOT EXISTS search_history (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, query)
);
