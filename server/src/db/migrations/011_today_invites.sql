-- The promotional counter is gone.
DROP TABLE IF EXISTS app_meta;

-- TIMU of the day: one story, the same for everybody, with one honest vote each.
CREATE TABLE IF NOT EXISTS daily_picks (
  day date PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS daily_votes (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote text NOT NULL CHECK (vote IN ('been','never')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- Who invited whom. Only ever shown to the inviter, as a number.
ALTER TABLE users ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS users_invited_by_idx ON users(invited_by) WHERE invited_by IS NOT NULL;
