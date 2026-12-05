-- Advice Corner: fictional demo answers (comments) carry their own demo
-- reaction counts, kept apart from genuine reactions exactly like posts do.
ALTER TABLE comments ADD COLUMN IF NOT EXISTS demo_reaction_counts jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS demo_key text;
CREATE UNIQUE INDEX IF NOT EXISTS comments_demo_key_idx ON comments(demo_key) WHERE demo_key IS NOT NULL;
