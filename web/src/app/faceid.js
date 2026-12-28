// Signing in by the face or the finger, in the app from version 14 on (ios/App/Lock.swift). iOS keeps a long random word for each account and gives it out only to the face it knows; our server has the hash of it (server/lib/auth.js).
import { api } from '../shared/api.js';
import { keep, native } from '../shared/util.js';

const phone = (native?.v || 0) >= 14 && native.face ? native : null;
/** → { ok, kind: 'face' | 'touch', why, list: [{ id, name }], lock }, or nothing where there is none */
export const faceCan = async () => { const r = phone && (await phone.face('can')); return r?.kind ? r : null; };
export const hasFace = (r, id) => !!r?.list?.some((x) => x.id === String(id));
export const faceDrop = async (id) => { await phone?.face('drop', { user: String(id) }); const k = keep.get('facekey', {}); delete k[id]; keep.set('facekey', k); };
/** turns it on for whoever is signed in: first the password, then the face. → an error's name, or nothing */
export async function faceOn(me, pass) {
  const r = await phone.face('make', { user: String(me.id), name: me.username }); if (!r?.key) return r?.err || 'none';
  try { const { id } = await api('/api/me/face', { pass, key: r.key }); keep.set('facekey', { ...keep.get('facekey', {}), [me.id]: id }); return ''; } catch (e) { await faceDrop(me.id); throw e; }
}
export async function faceOff(me) { const id = keep.get('facekey', {})[me.id]; if (id) await api('/api/me/face/' + id, undefined, 'DELETE').catch(() => {}); await faceDrop(me.id); }
/** signs in. → what the server says, or the error's name: cancel, gone, failed */
export async function faceEnter(id) { const r = await phone.face('get', { user: String(id) }); if (!r?.key) { if (r?.err === 'gone') await faceDrop(id); return { err: r?.err || 'failed' }; } try { return await api('/api/auth/face', { key: r.key }); } catch (e) { if (e.code === 'gone') { await faceDrop(id); return { err: 'gone' }; } throw e; } }
export const setLock = (on) => phone.face('lock', { on });
