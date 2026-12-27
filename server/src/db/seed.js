import { query } from './index.js';
import { CATEGORIES } from '../lib/content.js';

/** Idempotent base data: the categories. Runs on every boot. */
export async function seedBase() {
  for (const [i, c] of CATEGORIES.entries()) {
    await query(
      `INSERT INTO categories(slug, name, description, emoji, color, sort, sensitive, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (slug) DO NOTHING`,
      [c.slug, c.name, c.description, c.emoji, c.color, i, !!c.sensitive, c.filters],
    );
  }
}
