import { query, one } from './index.js';
import { CATEGORIES, OFFICIAL_COMMUNITIES, DEFAULT_COMMUNITY_RULES } from '../lib/content.js';

/** Idempotent base data: categories and official communities. Runs on every boot. */
export async function seedBase() {
  for (const [i, c] of CATEGORIES.entries()) {
    await query(
      `INSERT INTO categories(slug, name, description, emoji, color, sort, sensitive, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (slug) DO NOTHING`,
      [c.slug, c.name, c.description, c.emoji, c.color, i, !!c.sensitive, c.filters],
    );
  }
  for (const c of OFFICIAL_COMMUNITIES) {
    const exists = await one(`SELECT 1 FROM communities WHERE lower(slug)=$1`, [c.slug]);
    if (exists) continue;
    await query(
      `INSERT INTO communities(slug, name, description, emoji, color, topic, rules, is_official) VALUES ($1,$2,$3,$4,$5,$6,$7,true)`,
      [c.slug, c.name, c.description, c.emoji, c.color, c.topic, JSON.stringify(DEFAULT_COMMUNITY_RULES)],
    );
  }
}
