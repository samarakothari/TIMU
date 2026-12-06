-- Life Lately is retired as a category.
-- Seeded example posts in it go; genuine posts are kept and moved:
-- community posts to Memes & Humour, everything else to Today I Messed Up.
DELETE FROM posts WHERE category_slug = 'life-lately' AND is_demo AND community_id IS NULL;
UPDATE posts SET category_slug = 'memes'
  WHERE category_slug = 'life-lately' AND community_id IS NOT NULL AND EXISTS (SELECT 1 FROM categories WHERE slug = 'memes');
UPDATE posts SET category_slug = 'today-i-messed-up'
  WHERE category_slug = 'life-lately' AND EXISTS (SELECT 1 FROM categories WHERE slug = 'today-i-messed-up');
UPDATE prompts SET category_slug = 'confessions'
  WHERE category_slug = 'life-lately' AND EXISTS (SELECT 1 FROM categories WHERE slug = 'confessions');
DELETE FROM categories WHERE slug = 'life-lately';
