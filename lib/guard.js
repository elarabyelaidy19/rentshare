const { db, insert, now, addHours, parseTs } = require('./db');

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const normalizeDigits = (s) => s.replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d));

const PHONE = /(?:\+?\s?966|00966|0)?\s?5(?:[\s-]?\d){8}|\d(?:[\s-]?\d){6,}/g;
const ASKS = /(واتس(?:اب)?|whats\s?app|سناب|snap(?:chat)?|تلي?[قج]رام|telegram|انستا|insta(?:gram)?|رقمي|رقمك|جوالي|جوالك|اتصل\s?(?:بي|علي))/gi;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;

const NOTICE = 'تبادل أرقام الجوال أو وسائل التواصل الخارجية غير مسموح. كل التواصل داخل المنصة لحمايتك.';

const scan = (text, { allowEmail = false } = {}) => {
  const src = normalizeDigits(String(text || ''));
  const reasons = [];
  let body = src;
  if (PHONE.test(src)) { reasons.push('phone_number'); body = body.replace(PHONE, '[محجوب] '); }
  PHONE.lastIndex = 0;
  if (ASKS.test(src)) { reasons.push('asks_for_number'); body = body.replace(ASKS, '[محجوب]'); }
  ASKS.lastIndex = 0;
  if (!allowEmail && EMAIL.test(src)) { reasons.push('email'); body = body.replace(EMAIL, '[محجوب]'); }
  EMAIL.lastIndex = 0;
  return { blocked: reasons.length > 0, reason: reasons.join(','), body: body.trim() };
};

const notify = (userId, type, title, body, link, ref_table = null, ref_id = null) => {
  if (!userId) return;
  insert('notifications', { user_id: userId, type, title, body, link, ref_table, ref_id, read_at: null, created_at: now() });
};

const recordAttempt = (user, context, result) => {
  if (!user) return;
  insert('blocked', { user_id: user.id, context, reason: result.reason, snippet: result.body.slice(0, 160), created_at: now() });
  notify(user.id, 'blocked_attempt', 'تم حجب رسالتك', NOTICE, '/messages');
  const weekAgo = Date.now() - 7 * 864e5;
  const recent = db.blocked.filter((b) => b.user_id === user.id && parseTs(b.created_at) > weekAgo).length;
  if (recent >= 3 && !isSuspended(user)) {
    user.suspended_until = addHours(48);
    user.suspend_reason = 'تكرار محاولات تبادل أرقام الجوال';
    notify(user.id, 'suspension', 'تم تعليق المراسلة لمدة ٤٨ ساعة', 'تكرار محاولات تبادل أرقام الجوال (٣ محاولات خلال ٧ أيام). يمكنك متابعة حجوزاتك، لكن إرسال الرسائل متوقف مؤقتاً.', '/trust');
  }
};

const isSuspended = (user) => !!(user && user.suspended_until && parseTs(user.suspended_until) > Date.now());

module.exports = { scan, notify, recordAttempt, isSuspended, NOTICE };
