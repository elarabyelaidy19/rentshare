// Account verification and real email delivery.
//
// Email goes out through Resend (https://resend.com) when these are set on the server:
//   RESEND_API_KEY  re_…                       (the key, from Resend → API Keys)
//   MAIL_FROM       "شير رنت <no-reply@sharerentsa.com>"  (an address on a domain verified in Resend)
//   SITE_URL        https://sharerentsa.com     (links inside emails)
// Without a key nothing is sent: emails wait in the outbox and email verification stays off.
//
// Verification: a 6-digit code is emailed; the user types it on /verify. Codes are stored hashed,
// expire after 15 minutes, allow 5 tries, and can be re-sent once a minute (at most 5 an hour).
const crypto = require('crypto');
const { db, save, insert, now, parseTs } = require('./db');

const ensure = () => { if (!db.codes) db.codes = []; if (!db.outbox) db.outbox = []; };
const key = () => (process.env.RESEND_API_KEY || '').trim();
const enabled = () => /^re_/.test(key());
const site = () => { const v = (process.env.SITE_URL || '').trim(); return (/^https?:\/\/[\w.-]+/.test(v) ? v : 'https://sharerentsa.com').replace(/\/$/, ''); };
const from = () => { const v = (process.env.MAIL_FROM || '').trim(); return /@[\w-]+\.[\w.]+/.test(v) ? v : 'ShareRent <no-reply@sharerentsa.com>'; };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const layout = (title, bodyHtml) => `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f6f5;font-family:Tahoma,Arial,sans-serif;color:#13201d">
<div style="max-width:520px;margin:0 auto;padding:28px 18px"><div style="background:#fff;border-radius:16px;padding:26px 24px;border:1px solid #e3e8e6">
<div style="font-weight:700;color:#0b766c;font-size:18px;margin-bottom:14px">شير رنت · ShareRent</div>
<h1 style="font-size:19px;margin:0 0 12px">${esc(title)}</h1>${bodyHtml}</div>
<p style="font-size:12px;color:#6a7471;text-align:center;margin-top:14px">وصلتك هذه الرسالة لأن عندك حساب في <a href="${site()}" style="color:#0b766c">sharerentsa.com</a></p></div></body></html>`;

const send = async (to, subject, html, text) => {
  const r = await fetch((process.env.MAIL_API_BASE || 'https://api.resend.com') + '/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: from(), to: [to], subject, html, text }),
  });
  let d = null; try { d = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new Error((d && (d.message || d.name)) || `HTTP ${r.status}`);
  return d;
};

// ---------- outbox: notifications queued all over the app are delivered here ----------
let busy = false;
const flushOutbox = async () => {
  ensure();
  if (!enabled() || busy) return;
  busy = true;
  try {
    const queued = db.outbox.filter((m) => m.status === 'queued' && (m.tries || 0) < 3 && m.to_email && /@/.test(m.to_email)).slice(0, 20);
    for (const m of queued) {
      const link = m.link ? site() + m.link : site();
      const html = layout(m.subject, `${m.body ? `<p style="line-height:1.9">${esc(m.body)}</p>` : ''}<p style="margin-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#0b766c;color:#fff;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:700">افتح شير رنت</a></p>`);
      try {
        const r = await send(m.to_email, m.subject, html, `${m.subject}\n${m.body || ''}\n${link}`);
        m.status = 'sent'; m.sent_at = now(); m.ext_id = r && r.id; m.error = null;
      } catch (e) {
        m.tries = (m.tries || 0) + 1; m.error = String(e.message || e).slice(0, 200);
        if (m.tries >= 3) m.status = 'failed';
      }
      save();
    }
  } finally { busy = false; }
};

// ---------- email codes ----------
const hash = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');
const sendEmailCode = async (u) => {
  ensure();
  const t = Date.now();
  const mine = db.codes.filter((c) => c.user_id === u.id && c.channel === 'email');
  const last = mine[mine.length - 1];
  if (last && t - parseTs(last.created_at) < 60e3) return { ok: false, wait: Math.ceil((60e3 - (t - parseTs(last.created_at))) / 1000) };
  if (mine.filter((c) => t - parseTs(c.created_at) < 3600e3).length >= 5) return { ok: false, wait: 3600, limit: true };
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  mine.forEach((c) => { if (!c.used_at) c.used_at = 'replaced'; });
  insert('codes', { user_id: u.id, channel: 'email', target: u.email, hash: hash(code), attempts: 0, expires_at: new Date(t + 15 * 60e3).toISOString(), created_at: now(), used_at: null });
  await send(u.email, `كود تأكيد بريدك: ${code}`,
    layout('أكّد بريدك الإلكتروني', `<p style="line-height:1.9">أهلاً ${esc(u.name || '')}، هذا كود تأكيد بريدك في شير رنت:</p>
<div style="font-size:32px;letter-spacing:8px;font-weight:700;background:#eef7f5;border-radius:12px;padding:14px;text-align:center;direction:ltr">${code}</div>
<p style="font-size:13px;color:#6a7471;line-height:1.8">الكود صالح ١٥ دقيقة. لا تعطيه لأي أحد — فريق شير رنت ما يطلبه منك أبداً.</p>`),
    `كود تأكيد بريدك في شير رنت: ${code} (صالح ١٥ دقيقة)`);
  return { ok: true };
};

const checkEmailCode = (u, code) => {
  ensure();
  const c = db.codes.filter((x) => x.user_id === u.id && x.channel === 'email' && !x.used_at).pop();
  if (!c || Date.parse(c.expires_at) < Date.now()) return { ok: false, error: 'expired' };
  if (c.attempts >= 5) return { ok: false, error: 'too_many' };
  c.attempts++;
  const good = crypto.timingSafeEqual(Buffer.from(hash(String(code || '').replace(/\D/g, ''))), Buffer.from(c.hash));
  if (!good) { save(); return { ok: false, error: 'wrong', left: 5 - c.attempts }; }
  c.used_at = now();
  u.email_verified_at = now();
  save();
  return { ok: true };
};

const isVerified = (u) => !!(u && (u.email_verified_at || u.role === 'admin'));
// verification is enforced only once email can actually be delivered
const required = () => enabled() && process.env.REQUIRE_EMAIL_VERIFICATION !== 'false';

const register = (on, { fail, need, requireUser }) => {
  on('POST', '/api/auth/email/send-code', async (ctx) => {
    const u = requireUser(ctx);
    if (u.email_verified_at) return { ok: true, verified: true };
    need(enabled(), 'تأكيد البريد غير مفعّل حالياً');
    let r;
    try { r = await sendEmailCode(u); } catch (e) {
      console.error('verify email failed', e.message);
      // show Resend's reason (e.g. domain not verified, invalid key) so setup problems are visible right away
      fail(502, `تعذّر إرسال الكود الآن — جرّب بعد شوي (${String(e.message).slice(0, 160)})`, { error: 'mail_failed' });
    }
    if (!r.ok) fail(429, r.limit ? 'طلبت أكواد كثيرة — جرّب بعد ساعة' : `انتظر ${r.wait} ثانية قبل إعادة الإرسال`, { error: 'wait', wait: r.wait });
    return { ok: true, sent_to: u.email };
  });
  on('POST', '/api/auth/email/verify', (ctx) => {
    const u = requireUser(ctx);
    if (u.email_verified_at) return { ok: true, verified: true };
    const r = checkEmailCode(u, ctx.body.code);
    if (!r.ok) fail(400, r.error === 'wrong' ? `الكود غير صحيح — باقي ${r.left} محاولات` : r.error === 'too_many' ? 'محاولات كثيرة — اطلب كود جديد' : 'انتهت صلاحية الكود — اطلب كود جديد', { error: r.error });
    return { ok: true, verified: true };
  });
};

module.exports = { enabled, required, isVerified, flushOutbox, register, send };
