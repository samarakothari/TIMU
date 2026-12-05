import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Database adapter. Uses node-postgres when DATABASE_URL is set (production),
 * otherwise an embedded Postgres (PGlite) so the app runs with zero setup.
 * Both speak the same SQL dialect, so every query is plain Postgres.
 */
let impl = null;

async function createPg() {
  const { default: pg } = await import('pg');
  // Return bigint counts as numbers.
  pg.types.setTypeParser(20, (v) => Number(v));
  pg.types.setTypeParser(1700, (v) => Number(v));
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: Number(process.env.PG_POOL_MAX || 10),
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  return {
    kind: 'pg',
    query: (text, params) => pool.query(text, params),
    exec: (text) => pool.query(text),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({ query: (t, p) => client.query(t, p) });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function createPglite() {
  const { PGlite, types } = await import('@electric-sql/pglite');
  const dir = config.pgliteDir === 'memory' ? undefined : config.pgliteDir;
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const parsers = {
    [types.INT8]: (v) => Number(v),
    [types.NUMERIC]: (v) => Number(v),
  };
  const db = new PGlite(dir, { parsers });
  await db.waitReady;
  // PGlite runs on a single connection, so transactions must be serialized.
  let chain = Promise.resolve();
  const serialize = (fn) => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  };
  const wrap = (q) => async (text, params) => {
    const res = await q(text, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  };
  return {
    kind: 'pglite',
    query: (text, params) => serialize(() => wrap(db.query.bind(db))(text, params)),
    exec: (text) => serialize(() => db.exec(text)),
    tx: (fn) => serialize(() => db.transaction((t) => fn({ query: wrap(t.query.bind(t)) }))),
    close: () => db.close(),
  };
}

export async function initDb() {
  if (impl) return impl;
  impl = config.databaseUrl ? await createPg() : await createPglite();
  await migrate();
  return impl;
}

async function migrate() {
  await impl.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const dir = path.join(here, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await impl.query('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await impl.exec(sql);
    await impl.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
  }
}

/** Run a query. Returns { rows, rowCount }. */
export const query = (text, params) => impl.query(text, params);
export const one = async (text, params) => (await impl.query(text, params)).rows[0] || null;
export const many = async (text, params) => (await impl.query(text, params)).rows;
export const tx = (fn) => impl.tx(fn);
export const closeDb = async () => { if (impl) { await impl.close(); impl = null; } };
export const dbKind = () => impl?.kind;
