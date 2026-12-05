-- Fictional demo engagement, kept separate from genuine activity.
-- Real reactions/members are always counted from their own tables; these
-- columns only ever hold demo numbers and are added on top.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS demo_reaction_counts jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE communities ADD COLUMN IF NOT EXISTS demo_members int NOT NULL DEFAULT 0;
