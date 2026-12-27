import test from 'node:test';
import assert from 'node:assert/strict';
import { makeUser, anon, query } from './helpers.js';
import { loadExampleContentOnce } from '../src/lib/exampleContent.js';

const n = async (sql) => (await query(`SELECT count(*)::int AS n FROM ${sql}`)).rows[0].n;

test('example content loads once, retries after a failure and never touches real posts', async () => {
  const u = await makeUser({ birthDate: '2005-03-01' });
  const { body: { post: mine } } = await u.post('/api/posts', { body: 'How do I tell my friend I broke her umbrella?', categorySlug: 'advice-corner', type: 'advice', purpose: 'advice' });
  // An older example question that is about to be retired, with a real person's answer under it.
  const { rows: [old] } = await query(`INSERT INTO posts(author_id, type, purpose, title, body, category_slug, status, is_demo, is_anon, legacy_id) VALUES ($1,'advice','advice','Old one','Old example','advice-corner','published',true,true,'demo:advice-corner:999') RETURNING id`, [u.user.id]);
  assert.equal((await u.post(`/api/posts/${old.id}/comments`, { body: 'I would just own up and laugh.' })).status, 201);

  await assert.rejects(loadExampleContentOnce(async () => { throw new Error('database went away'); }));
  assert.deepEqual(await Promise.all([loadExampleContentOnce(), loadExampleContentOnce()]), [true, false], 'only one server loads it');
  const posts = await n(`posts WHERE legacy_id LIKE 'demo:%' AND status='published'`);
  assert.ok(posts > 900);
  assert.equal(await n(`advice_runs r JOIN posts p ON p.id=r.post_id WHERE r.source='editorial' AND p.status='published'`), 30);
  assert.equal(await n(`advice_answers`), 150);
  assert.equal(await loadExampleContentOnce(async () => assert.fail('must not run again')), false);

  assert.equal((await anon().get(`/api/posts/${mine.id}`)).status, 200);
  assert.equal((await anon().get(`/api/posts/${old.id}`)).status, 404);
  assert.equal(await n(`comments WHERE post_id='${old.id}' AND status='published'`), 1, 'the real answer is kept in the database');
  assert.ok((await anon().get('/api/feed?tab=latest&category=today-i-messed-up&limit=8')).body.items.every((p) => p.body.startsWith('TIMU by')));
});
