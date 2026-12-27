import { Router } from 'express';
import { z } from 'zod';
import { one, query } from '../db/index.js';
import { ah, conflict } from '../lib/errors.js';
import { requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { takeDay, takeFor } from '../lib/hotTakes.js';

export const hotTake = Router();

async function view(day, viewer) {
  const { text, regulars } = takeFor(day);
  const n = await one(`SELECT count(*)::int AS people, (count(*) FILTER (WHERE vote='agree'))::int AS agree FROM hot_take_votes WHERE day=$1`, [day]);
  const mine = viewer ? (await one(`SELECT vote FROM hot_take_votes WHERE day=$1 AND user_id=$2`, [day, viewer.id]))?.vote || null : null;
  // `people` counts real accounts only. Who voted which way stays hidden until you have voted.
  return {
    day, text, mine, people: n.people,
    regulars: mine ? regulars : regulars.map(({ emoji, name }) => ({ emoji, name })),
    peopleAgree: mine ? n.agree : null,
  };
}

hotTake.get('/', ah(async (req, res) => res.json(await view(takeDay(), req.user))));

hotTake.post('/vote', requireActive, ah(async (req, res) => {
  hit('react', req.user.id);
  const { day, vote } = z.object({ day: z.string().max(10), vote: z.enum(['agree', 'disagree']) }).parse(req.body);
  if (day !== takeDay()) throw conflict('That take has gone cold. Refresh for today’s.');
  await query(`INSERT INTO hot_take_votes(day, user_id, vote) VALUES ($1,$2,$3) ON CONFLICT (day, user_id) DO UPDATE SET vote=EXCLUDED.vote`, [day, req.user.id, vote]);
  res.json(await view(day, req.user));
}));
