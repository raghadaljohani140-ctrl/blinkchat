import { run, val } from './db.js';
import { DAY, HOUR, MIN, dayOf, dayStart, log, now } from './lib/util.js';
import { S } from './lib/settings.js';
import { expire } from './lib/chat.js';
import { expireStories } from './routes/stories.js';
import { rollAds } from './lib/adserver.js';
import { closeStreaks } from './lib/people.js';
import { sweep } from './lib/media.js';
import { sweepSounds } from './lib/sounds.js';
import { sweepChecks } from './lib/guard.js';
import { listBackups, makeBackup } from './lib/backup.js';
import { refreshDemo } from './demo.js';
import { streaksTonight } from './lib/notify.js';
import * as store from './lib/store.js';
import { sweepTickets } from './lib/host.js';
import { earnTime } from './routes/earn.js';
import { prizeTime } from './routes/prize.js';
import { lammaTime } from './routes/lamma.js';

const jobs = [
  [MIN, 'expire messages and snaps', () => expire(S().keep)],
  [MIN, 'expire blinks', () => expireStories()],
  [MIN, 'questions to the team', () => sweepTickets()],
  [MIN / 2, 'gatherings that open', () => lammaTime()],
  [5 * MIN, 'ads', () => rollAds()],
  [10 * MIN, 'active users', () => { const d = dayOf(), n = val("SELECT COUNT(*) FROM users WHERE seen_at>=? AND state='active' AND demo=0", dayStart(d)); run('INSERT INTO counters(day,name,n) VALUES(?,?,?) ON CONFLICT(day,name) DO UPDATE SET n=MAX(n,excluded.n)', d, 'active', n); }],
  [HOUR, 'streaks', () => closeStreaks()],
  [10 * MIN, 'streaks that end tonight', () => streaksTonight()],
  [HOUR, 'stars', () => earnTime()],
  [10 * 60e3, 'prizes', () => prizeTime()],
  [HOUR, 'sounds nobody uses', () => sweepSounds()],
  [6 * HOUR, 'old checks', () => sweepChecks()],
  [HOUR, 'files nobody uses', () => sweep()],
  [Number(process.env.STORE_EVERY_MS || 5e3), 'files to the store', () => store.work()],
  [HOUR, 'samples', () => refreshDemo()],
  [HOUR, 'old rows', () => { const t = now(); run('DELETE FROM notes WHERE created_at<?', t - 90 * DAY); run('DELETE FROM codes WHERE expires_at<?', t - DAY); run('DELETE FROM saved WHERE used_at<?', t - 180 * DAY); run('DELETE FROM sound_days WHERE at<?', t - 8 * DAY); run('DELETE FROM earn_views WHERE at<?', t - 100 * DAY); run('DELETE FROM phones WHERE last_at<?', t - 730 * DAY); run('DELETE FROM ad_seen WHERE day<?', dayOf() - 40); run('DELETE FROM ten_views WHERE day<?', dayOf() - 40); run('DELETE FROM ten_held WHERE day<?', dayOf() - 400); run("DELETE FROM media_refs WHERE scope='report' AND ref IN (SELECT id FROM reports WHERE state<>'open' AND handled_at<?)", t - 30 * DAY); run('DELETE FROM sessions WHERE used_at<?', t - 90 * DAY); }],
  // one copy a day, the first time the clock passes three in the morning in Riyadh
  [10 * MIN, 'daily backup', async () => { const last = listBackups()[0]?.at || 0, h = new Date(now() + 3 * HOUR).getUTCHours(); if (now() - last > 25 * HOUR || (h === 3 && now() - last > 3 * HOUR)) await makeBackup(S().keep.backups); }],
];
export function startJobs() {
  store.begin();
  const first = Number(process.env.JOBS_START_MS || 3000);
  for (const [every, name, fn] of jobs) {
    const go = async () => { try { await fn(); } catch (e) { log('JOB', name, e?.stack || e); } };
    setTimeout(go, first + Math.random() * Math.min(first, 4000)).unref(); setInterval(go, every).unref();
  }
}
