-- "Today I Messed Up" becomes its own category, shown first.
INSERT INTO categories(slug, name, description, emoji, color, sort, filters)
VALUES ('today-i-messed-up', 'Today I Messed Up', 'What TIMU is all about. Start with “Today I messed up by…” and tell us everything.', '🤦', '#e11d48', -1,
        ARRAY['school','family','texting','crush','food','public'])
ON CONFLICT (slug) DO UPDATE SET sort = -1;

-- Post reactions switch to the original TIMU five: 🔥 fire, 😂 funny, 🤯 shook, 😬 cringe, 😭 cry.
-- Every existing reaction is carried over, never dropped.
ALTER TABLE post_reactions DROP CONSTRAINT IF EXISTS post_reactions_kind_check;
UPDATE post_reactions SET kind = CASE kind
  WHEN 'relatable' THEN 'cringe' WHEN 'support' THEN 'cry' WHEN 'helpful' THEN 'fire' WHEN 'interesting' THEN 'shook' ELSE kind END
WHERE kind IN ('relatable','support','helpful','interesting');

UPDATE posts SET demo_reaction_counts = (
  SELECT COALESCE(jsonb_object_agg(k, n), '{}'::jsonb) FROM (
    SELECT CASE key WHEN 'relatable' THEN 'cringe' WHEN 'support' THEN 'cry' WHEN 'helpful' THEN 'fire' WHEN 'interesting' THEN 'shook' ELSE key END AS k,
           sum(value::int)::int AS n
    FROM jsonb_each_text(demo_reaction_counts) GROUP BY 1) s)
WHERE demo_reaction_counts <> '{}'::jsonb;

UPDATE posts p SET reaction_counts = COALESCE((SELECT jsonb_object_agg(k, n) FROM (
    SELECT k, sum(n)::int n FROM (
      SELECT kind k, count(*)::int n FROM post_reactions r WHERE r.post_id = p.id GROUP BY kind
      UNION ALL SELECT key, value::int FROM jsonb_each_text(p.demo_reaction_counts)
    ) u GROUP BY k) s), '{}'::jsonb)
WHERE p.reactions_total > 0 OR p.reaction_counts <> '{}'::jsonb;
