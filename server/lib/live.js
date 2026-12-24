// Live updates to open apps (server-sent events). One user can have several devices open.
import { run, tx } from '../db.js';
import { now } from './util.js';

const open = new Map(); // user id -> Set of {res, session}
let onChange = () => {};
export const onPresence = (fn) => { onChange = fn; };

export function attach(user, session, req, res) {
  let set = open.get(user);
  if (!set) open.set(user, (set = new Set()));
  while (set.size >= 6) { const old = set.values().next().value; set.delete(old); old.res.end(); }
  const c = { res, session };
  const was = set.size;
  set.add(c);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  run('UPDATE users SET seen_at=? WHERE id=?', now(), user);
  if (!was) onChange(user, true);
  const done = () => {
    if (!set.delete(c)) return;
    if (!set.size) { open.delete(user); run('UPDATE users SET seen_at=? WHERE id=?', now(), user); onChange(user, false); }
  };
  req.on('close', done); res.on('error', done);
}
export const online = (id) => open.has(id);
export const onlineCount = () => open.size;
export function emit(users, type, data) {
  const line = `data: ${JSON.stringify({ t: type, ...data })}\n\n`;
  for (const u of Array.isArray(users) ? users : [users]) for (const c of open.get(u) || []) c.res.write(line);
}
export const emitAll = (type, data) => emit([...open.keys()], type, data);
export function dropSession(session) { for (const set of open.values()) for (const c of set) if (c.session === session) c.res.end(); }
export function dropUser(user) { for (const c of open.get(user) || []) c.res.end(); }
export function closeAll() { for (const set of open.values()) for (const c of set) c.res.end(); }
setInterval(() => {
  for (const set of open.values()) for (const c of set) c.res.write(': \n\n');
  const t = now(); if (open.size) tx(() => { for (const u of open.keys()) run('UPDATE users SET seen_at=? WHERE id=?', t, u); }); // in one go: with thousands of people here, one by one would keep everybody waiting
}, 25e3).unref();
