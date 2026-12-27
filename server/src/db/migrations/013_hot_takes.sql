-- The hot take of the day replaces the TIMU of the day. One vote per person per day.
-- (daily_picks and daily_votes from 011 are no longer used; they are left in place so no votes are erased.)
CREATE TABLE IF NOT EXISTS hot_take_votes (
  day date NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote text NOT NULL CHECK (vote IN ('agree','disagree')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, user_id)
);
