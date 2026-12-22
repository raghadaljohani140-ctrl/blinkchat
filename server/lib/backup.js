// A copy of the database that is checked before it counts. Photos and videos are not inside it (backup.sh on the server copies them too).
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { cfg } from '../config.js';
import { db } from '../db.js';
import { HOUR, now } from './util.js';

export const BDIR = path.join(cfg.dataDir, 'backups');
fs.mkdirSync(BDIR, { recursive: true, mode: 0o700 });
const NAME = /^blinkchat-\d{8}-\d{6}\.db\.gz$/;
export const listBackups = () => fs.readdirSync(BDIR).filter((f) => NAME.test(f)).sort().reverse().map((f) => { const s = fs.statSync(path.join(BDIR, f)); return { name: f, size: s.size, at: Math.round(s.mtimeMs) }; });
export const backupPath = (n) => { const p = NAME.test(n) && path.join(BDIR, n); return p && fs.existsSync(p) ? p : null; };
export async function makeBackup(keep = 7) {
  const stamp = new Date(now() + 3 * HOUR).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15), raw = path.join(BDIR, `.new-${stamp}`), out = path.join(BDIR, `blinkchat-${stamp}.db.gz`);
  fs.rmSync(raw, { force: true });
  try {
    db.exec(`VACUUM INTO '${raw.replace(/'/g, "''")}'`);
    const t = new DatabaseSync(raw, { readOnly: true }); const ok = t.prepare('PRAGMA quick_check').get(); t.close();
    if (Object.values(ok)[0] !== 'ok') throw new Error('the copy did not pass its check');
    await pipeline(fs.createReadStream(raw), zlib.createGzip({ level: 6 }), fs.createWriteStream(out, { mode: 0o600 }));
  } finally { fs.rmSync(raw, { force: true }); }
  for (const b of listBackups().slice(keep)) fs.rmSync(path.join(BDIR, b.name), { force: true });
  return listBackups()[0];
}
