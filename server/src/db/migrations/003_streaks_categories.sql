-- Streaks are private, optional, and can be turned off.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS best_streak int NOT NULL DEFAULT 0;

-- New category order (Drama and Confessions are inserted by seedBase on boot).
UPDATE categories SET sort = CASE slug
  WHEN 'relationships' THEN 0 WHEN 'drama' THEN 1 WHEN 'memes' THEN 2 WHEN 'hot-takes' THEN 3
  WHEN 'friendship' THEN 4 WHEN 'confessions' THEN 5 WHEN 'school-life' THEN 6 WHEN 'vent-space' THEN 7
  WHEN 'advice-corner' THEN 8 WHEN 'life-lately' THEN 9 ELSE sort END;
