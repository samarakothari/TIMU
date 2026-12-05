process.env.NODE_ENV = 'test';
process.env.PGLITE_DIR = 'memory';
process.env.DISABLE_RATE_LIMITS = 'true';
process.env.ADMIN_EMAILS = 'admin@timu.test';
process.env.UPLOAD_DIR = '/tmp/timu-test-uploads';

const { initDb, query } = await import('../src/db/index.js');
const { seedBase } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');
const { default: request } = await import('supertest');

await initDb();
await seedBase();
export const app = createApp();
export { query };

let n = 0;
/** A logged-in test client. */
export async function makeUser(overrides = {}) {
  n += 1;
  const agent = request.agent(app);
  const body = {
    email: `user${n}_${Date.now()}@timu.test`,
    password: 'password123',
    username: `user${n}_${Math.floor(Math.random() * 1e4)}`.slice(0, 20),
    displayName: `User ${n}`,
    birthDate: '2008-03-01',
    acceptTerms: true,
    ...overrides,
  };
  const res = await agent.post('/api/auth/signup').set('x-timu-client', '1').send(body);
  if (res.status !== 201) throw new Error(`signup failed ${res.status} ${JSON.stringify(res.body)}`);
  // Make the account old enough to pass new-account checks.
  await query(`UPDATE users SET created_at = now() - interval '3 days' WHERE id=$1`, [res.body.user.id]);
  const wrap = (method) => (url, data) => {
    const r = agent[method](url).set('x-timu-client', '1');
    return data !== undefined ? r.send(data) : r;
  };
  return { agent, user: res.body.user, creds: body, get: wrap('get'), post: wrap('post'), patch: wrap('patch'), del: wrap('delete') };
}
export const anon = () => request(app);
