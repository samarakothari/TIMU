import { initDb, closeDb, one } from '../db/index.js';
const [identifier, role = 'admin'] = process.argv.slice(2);
if (!identifier || !['admin', 'moderator', 'user'].includes(role)) {
  console.error('Usage: npm run make-admin -- <email-or-username> [admin|moderator|user]');
  process.exit(1);
}
await initDb();
const u = await one(`UPDATE users SET role=$2 WHERE lower(email)=lower($1) OR lower(username)=lower($1) RETURNING username, role`, [identifier, role]);
console.log(u ? `@${u.username} is now ${u.role}.` : 'No user found.');
await closeDb();
