-- Example accounts no longer say "demo" anywhere people can see it.
-- (users.is_demo / posts.is_demo stay, so example content can still be found
-- and removed with `seed-content.js --reset` and `seed-demo.js --reset`.)
UPDATE users SET display_name = regexp_replace(display_name, '\s*\(demo\)\s*$', '') WHERE is_demo AND display_name LIKE '%(demo)';
UPDATE users SET display_name = 'Member', bio = '' WHERE is_demo AND username LIKE 'demo\_x\_%';
UPDATE users u SET username = m.new FROM (VALUES
  ('demo_aanya', 'aanya_reads'), ('demo_kabir', 'kabir_plays'), ('demo_mira', 'mira_draws'),
  ('demo_rohan', 'rohan_builds'), ('demo_zoe', 'zoe_playlists'), ('demo_arjun', 'arjun_studies')
) AS m(old, new)
WHERE u.is_demo AND u.username = m.old AND NOT EXISTS (SELECT 1 FROM users x WHERE x.username = m.new);
