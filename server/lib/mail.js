// Email through Brevo's web API (DigitalOcean blocks the normal mail ports). Off until the owner adds a key in the admin panel.
import { cfg } from '../config.js';
import { S } from './settings.js';
import { log } from './util.js';
import { say } from './lang.js';

export const mailOn = () => !!(S().mail.key && S().mail.from);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- the look of a letter. Mail apps know old HTML only: tables, and the style on every element. Nothing is loaded from outside, because many
// of them hide pictures; so the face is drawn with borders. The <style> part is for the dark look, in the apps that know it.
const LOOK = { page: '#f1e9fb', card: '#ffffff', ink: '#2a0f3a', text: '#4d3a5c', mute: '#6a5578', line: '#e8ddf5', box: '#f1e9fb', code: '#2a0f3a', head: '#ff6a13' };
const DARK = { page: '#170a22', card: '#2a1340', ink: '#f7f0ff', text: '#dccfe8', mute: '#bba6cd', line: '#40255a', box: '#3b2054', code: '#ffffff' };
const LOGO = `<table role="presentation" dir="ltr" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td align="center" valign="middle" width="66" height="58" style="width:66px;height:58px;background:#2a0f3a;border-radius:50% 50% 50% 8%;font-size:0;line-height:0"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:#ff6a13;vertical-align:middle"></span><span style="display:inline-block;width:7px"></span><span style="display:inline-block;width:11px;height:6px;border:5px solid #ff6a13;border-bottom:0;border-radius:11px 11px 0 0;vertical-align:middle"></span></td></tr></table><div dir="ltr" style="margin-top:8px;font-family:ui-rounded,'SF Pro Rounded',-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;font-size:25px;line-height:1.2;font-weight:800;letter-spacing:-.5px;color:#2a0f3a">blinkchat</div>`;
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,Arial,sans-serif";
const css = Object.entries({ page: 'background', card: 'background', box: 'background', ink: 'color', text: 'color', mute: 'color', code: 'color', line: 'border-color' }).map(([k, p]) => `.b-${k}{${p}:${DARK[k]}!important}`).join('');
const table = (cls, style, rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${cls ? ` class="b-${cls}"` : ''} style="width:100%;border-collapse:separate;${style}">${rows}</table>`;
const p = (t, cls = 'text', style = '') => `<p class="b-${cls}" style="margin:0 0 14px;${FONT};font-size:16px;line-height:1.8;color:${LOOK[cls]};${style}">${t}</p>`;
/** A letter: title, the lines of text before and after the code, the code with how long it works, and a note under the line. All of it is plain text. */
export function letter({ title, peek, name, before = [], code, life, after = [], note = [], lang = 'ar' }) {
  const help = S().support.email, foot = `margin:0 0 4px;font-size:13px;line-height:1.7;text-align:center`, en = lang === 'en', side = en ? 'left' : 'right', T = (s) => say(s, lang);
  return `<!doctype html><html lang="${lang}" dir="${en ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><title>${esc(title)}</title><style>:root{color-scheme:light dark}@media (prefers-color-scheme:dark){${css}}</style></head><body class="b-page" style="margin:0;padding:0;background:${LOOK.page}">`
    + `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(peek || title)}</div>`
    + table('page', `background:${LOOK.page}`, `<tr><td align="center" style="padding:24px 12px 32px">${table('', 'max-width:480px;margin:0 auto', `<tr><td>${table('card', `background:${LOOK.card};border-radius:26px;overflow:hidden`,
      `<tr><td align="center" style="padding:26px 24px 22px;background:${LOOK.head};border-radius:26px 26px 0 0">${LOGO}</td></tr>`
      + `<tr><td align="${side}" dir="${en ? 'ltr' : 'rtl'}" style="padding:28px 26px 14px;text-align:${side}">`
      + `<h1 class="b-ink" style="margin:0 0 12px;${FONT};font-size:23px;line-height:1.5;font-weight:800;color:${LOOK.ink}">${esc(title)}</h1>`
      + (name ? p(T(`مرحبًا ${esc(name)}،`), 'text', 'margin-bottom:4px') : '') + before.map((t) => p(esc(t))).join('')
      + (code ? table('box', `margin:20px 0;background:${LOOK.box};border-radius:20px`, `<tr><td align="center" style="padding:20px 10px 16px;text-align:center"><div dir="ltr" class="b-code" style="${FONT};font-size:38px;line-height:1.25;font-weight:800;letter-spacing:9px;padding-left:9px;white-space:nowrap;font-variant-numeric:tabular-nums;color:${LOOK.code}">${esc(code)}</div>${life ? p(esc(life), 'mute', 'margin:6px 0 0;font-size:14px;text-align:center') : ''}</td></tr>`) : '')
      + after.map((t) => p(esc(t))).join('') + `</td></tr>`
      + (note.length ? `<tr><td style="padding:0 26px 24px">${table('', '', `<tr><td class="b-line" align="${side}" dir="${en ? 'ltr' : 'rtl'}" style="padding-top:18px;border-top:1px solid ${LOOK.line};text-align:${side}">${note.map((t, i) => p(esc(t), i ? 'mute' : 'ink', `margin:0 0 4px;font-size:14px;${i ? '' : 'font-weight:700'}`)).join('')}</td></tr>`)}</td></tr>` : ''))}</td></tr>`
      + `<tr><td align="center" style="padding:18px 16px 0;text-align:center">${p(T('رسالة تلقائية من بلينك شات، لا تحتاج إلى رد.'), 'mute', foot)}${help ? p(`${T('للمساعدة:')} <a class="b-mute" dir="ltr" href="mailto:${esc(help)}" style="color:${LOOK.mute}">${esc(help)}</a>`, 'mute', foot) : ''}</td></tr>`)}</td></tr>`)
    + `</body></html>`;
}
export async function sendMail(to, subject, parts) {
  const m = S().mail;
  if (!mailOn()) return { ok: false, message: 'البريد الإلكتروني غير مفعّل' };
  try {
    const r = await fetch(cfg.brevo, { method: 'POST', signal: AbortSignal.timeout(15e3), headers: { 'api-key': m.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { email: m.from, name: m.name || 'BLINKCHAT' }, to: [{ email: to }], subject, htmlContent: letter(parts) }) });
    if (r.ok) return { ok: true };
    const t = await r.text(); log('mail', r.status, t.slice(0, 200));
    return { ok: false, message: `رفض مزود البريد الطلب (${r.status})` };
  } catch (e) { log('mail failed', String(e?.message || e)); return { ok: false, message: 'تعذّر الوصول إلى مزود البريد' }; }
}
