// `node server/check.js FILE`: is this file a sound BLINKCHAT database? Used before a backup is put back. It opens nothing else.
import { DatabaseSync } from 'node:sqlite';
try {
  const d = new DatabaseSync(process.argv[2], { readOnly: true });
  if (Object.values(d.prepare('PRAGMA quick_check').get())[0] !== 'ok') throw new Error('it is damaged');
  const n = d.prepare('SELECT COUNT(*) n FROM users').get().n; d.close(); console.log(`ok, ${n} accounts`);
} catch (e) { console.error(`not a usable BLINKCHAT database: ${e.message}`); process.exit(1); }
