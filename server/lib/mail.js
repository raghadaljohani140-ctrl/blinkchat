// Email through Brevo's web API (DigitalOcean blocks the normal mail ports). Off until the owner adds a key in the admin panel.
import { cfg } from '../config.js';
import { S } from './settings.js';
import { log } from './util.js';

export const mailOn = () => !!(S().mail.key && S().mail.from);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function sendMail(to, subject, lines) {
  const m = S().mail;
  if (!mailOn()) return { ok: false, message: 'الإيميل غير مفعّل' };
  try {
    const r = await fetch(cfg.brevo, { method: 'POST', signal: AbortSignal.timeout(15e3), headers: { 'api-key': m.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { email: m.from, name: m.name || 'BLINKCHAT' }, to: [{ email: to }], subject,
        htmlContent: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.9;color:#2a0f3a;max-width:480px;margin:auto"><div style="font-size:22px;font-weight:bold;color:#2a0f3a;direction:ltr;text-align:right">blink<span style="color:#ff6a13">chat</span></div>${lines.map((l) => (typeof l === 'object' ? `<div style="font-size:30px;font-weight:bold;letter-spacing:6px;direction:ltr;text-align:right;color:#2a0f3a">${esc(l.big)}</div>` : `<p>${esc(l)}</p>`)).join('')}</div>` }) });
    if (r.ok) return { ok: true };
    const t = await r.text(); log('mail', r.status, t.slice(0, 200));
    return { ok: false, message: `مزود الإيميل رفض الطلب (${r.status})` };
  } catch (e) { log('mail failed', String(e?.message || e)); return { ok: false, message: 'ما قدرنا نوصل لمزود الإيميل' }; }
}
