/**
 * SQL fragments that hide content a viewer must not see:
 *  - authors the viewer blocked (scope 'anon' blocks only hide anonymous content)
 *  - authors who blocked the viewer
 *  - authors the viewer muted
 *  - authors whose accounts are banned or deleted
 * `v` is the positional parameter holding the viewer id (may be NULL).
 */
export function hiddenAuthorFilter(alias, v) {
  return `
    NOT EXISTS (SELECT 1 FROM users hu WHERE hu.id = ${alias}.author_id AND hu.status IN ('banned','deleted'))
    AND (${v}::uuid IS NULL OR (
      NOT EXISTS (SELECT 1 FROM blocks b1 WHERE b1.blocker_id = ${v}::uuid AND b1.blocked_id = ${alias}.author_id AND (b1.scope = 'full' OR ${alias}.is_anon))
      AND NOT EXISTS (SELECT 1 FROM blocks b2 WHERE b2.blocker_id = ${alias}.author_id AND b2.blocked_id = ${v}::uuid AND b2.scope = 'full')
      AND NOT EXISTS (SELECT 1 FROM mutes m1 WHERE m1.muter_id = ${v}::uuid AND m1.muted_id = ${alias}.author_id AND (m1.scope = 'full' OR ${alias}.is_anon))
    ))`;
}

/** Posts that are publicly listable (published, live category/community). */
export function livePostFilter(alias) {
  return `${alias}.status = 'published'
    AND (${alias}.community_id IS NULL OR EXISTS (SELECT 1 FROM communities lc WHERE lc.id = ${alias}.community_id AND lc.status = 'active'))
    AND (${alias}.category_slug IS NULL OR EXISTS (SELECT 1 FROM categories lcat WHERE lcat.slug = ${alias}.category_slug AND lcat.is_active))`;
}
