-- Every published post now has one primary category.
UPDATE categories SET name = 'Memes & Humour' WHERE slug = 'memes' AND name = 'Memes';
-- Older community posts were allowed to skip the category; give them a neutral home
-- so they appear in a category feed. Authors can change it when editing.
UPDATE posts SET category_slug = 'life-lately'
  WHERE category_slug IS NULL AND status NOT IN ('draft', 'deleted')
    AND EXISTS (SELECT 1 FROM categories WHERE slug = 'life-lately');
