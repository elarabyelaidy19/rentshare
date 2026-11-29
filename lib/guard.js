const { db, insert, now, addHours, parseTs } = require('./db');

// ---------- contact-detail detection ----------
// Before a booking is paid nobody may pass a phone number, handle or link — even disguised:
// 0 5 5 · 05.55-12/34 · ٠٥٥١٢٣ · ۰۵۵ · ０５５ · 5️⃣ · "صفر خمسة خمسة" · "zero five five" · 0x5x5 · O55l2345 …
const DIGIT_MAP = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 };
const normalizeDigits = (s) => s
  .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xFF10))                 // full-width
  .replace(/[⁰¹²³⁴-⁹]/g, (d) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d)))  // superscripts
  .replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080))                 // subscripts
  .replace(/[①-⑨]/g, (d) => String(d.charCodeAt(0) - 0x245F))                 // circled ①–⑨
  .replace(/[️⃣​-‏‪-‮⁦-⁩ـ]/g, '')          // keycaps, invisible marks, tatweel
  .replace(/[٠-٩۰-۹]/g, (d) => String(DIGIT_MAP[d]));

// number words (Arabic, Gulf/Egyptian spellings, English) → digits, with an optional و / ال prefix
const WORDS = [
  [0, 'صفر|زيرو|zero|oh'], [1, 'واحد|وحده|وحدة|one'], [2, 'اثنين|اثنان|إثنين|اتنين|ثنين|two'], [3, 'ثلاثه|ثلاثة|ثلاث|تلاته|تلاتة|تلات|three'],
  [4, 'اربعه|اربعة|أربعة|أربعه|اربع|أربع|four'], [5, 'خمسه|خمسة|خمس|five'], [6, 'سته|ستة|ست|six'], [7, 'سبعه|سبعة|سبع|seven'],
  [8, 'ثمانيه|ثمانية|ثماني|ثمان|تمانيه|تمانية|تمنيه|ثمنية|eight'], [9, 'تسعه|تسعة|تسع|nine'],
];
const WORD_RE = new RegExp(`(^|[^\\p{L}])(?:و|ال)?(${WORDS.map((w) => w[1]).join('|')})(?=$|[^\\p{L}])`, 'giu');
const wordToDigit = (w) => { const lw = w.toLowerCase(); const hit = WORDS.find(([, alt]) => alt.split('|').includes(lw)); return hit ? String(hit[0]) : w; };
const wordsToDigits = (s) => s.replace(WORD_RE, (m, pre, w) => `${pre}${wordToDigit(w)}`);
// letters that look like digits, only when they sit between digits (O55l2 → 05512)
const lookalikes = (s) => { let prev; do { prev = s; s = s.replace(/(\d[\s.\-_]*)[oOоО](?=[\s.\-_]*\d)/g, '$10').replace(/(\d[\s.\-_]*)[lIі|](?=[\s.\-_]*\d)/g, '$11'); } while (s !== prev); return s.replace(/[oOоО](?=[\s.\-_]*\d[\s.\-_]*\d)/g, '0'); };

// walk the text and join digits split by up to 3 non-digit characters that are not a real word
const digitRuns = (s) => {
  const runs = []; let cur = '', gap = '';
  const flush = () => { if (cur) runs.push(cur); cur = ''; gap = ''; };
  for (const ch of s) {
    if (/\d/.test(ch)) { cur += ch; gap = ''; continue; }
    if (!cur) continue;
    gap += ch;
    const letters = (gap.match(/\p{L}/gu) || []).length;
    if (gap.length > 3 || letters > 1) flush();
  }
  flush();
  return runs;
};
const looksLikePhone = (run) => run.length >= 9 || /^0?5\d{6,}$/.test(run) || /^(00|\+)?966/.test(run) && run.length >= 7;

const ASKS = /(واتس(?:اب)?|وتساب|وتس|whats\s?app|wh?ats|wa\.me|سناب|snap(?:chat)?|تلي?[قج]رام|telegram|t\.me|انستا|انستقرام|insta(?:gram)?|تويتر|twitter|تيك\s?توك|tiktok|فيسبوك|facebook|رقمي|رقمك|رقم\s?(?:جوالي|الجوال|جوال|التواصل|تلفوني|هاتفي)|جوالي|جوالك|موبايلي|تلفوني|هاتفي|اتصل\s?(?:بي|علي)|كلمني|دق\s?علي|راسلني\s?(?:على|ع)|تواصل\s?(?:معي|علي)\s?(?:على|ع|برا)|ايميلي|إيميلي|gmail|hotmail|outlook|yahoo|icloud|https?:|www\.|\.com\b)/giu;
const EMAIL = /[\w.+-]+\s?(?:@|\(at\)|\[at\]|\sat\s|آت)\s?[\w-]+\s?(?:\.|\sdot\s|دوت)\s?[\w.]+/giu;
const HANDLE = /(^|\s)@[\w.]{3,}/g;

const NOTICE = 'تبادل أرقام الجوال أو وسائل التواصل الخارجية غير مسموح قبل تأكيد الحجز ودفع العمولة — حتى لو مكتوبة بفواصل أو نقاط أو حروف. بعد الدفع تنفتح المحادثة مع المؤجر وتقدرون تتبادلون التواصل.';

const scan = (text, { allowEmail = false } = {}) => {
  const raw = String(text || '');
  const norm = lookalikes(wordsToDigits(normalizeDigits(raw)));
  const reasons = [];
  let body = raw;
  if (digitRuns(norm).some(looksLikePhone)) { reasons.push('phone_number'); body = '[محجوب: رقم تواصل]'; }
  if (ASKS.test(norm)) reasons.push('asks_for_number');
  ASKS.lastIndex = 0;
  if (!allowEmail && (EMAIL.test(norm) || HANDLE.test(norm))) reasons.push('email_or_handle');
  EMAIL.lastIndex = 0; HANDLE.lastIndex = 0;
  if (reasons.length && !reasons.includes('phone_number')) body = '[محجوب: وسيلة تواصل خارجية]';
  return { blocked: reasons.length > 0, reason: reasons.join(','), body: body.trim() };
};

// booking and listing notices also go out by email (sent once RESEND_API_KEY is set — see lib/verify.js)
const EMAIL_TYPES = new Set(['booking', 'listing']);
const notify = (userId, type, title, body, link, ref_table = null, ref_id = null) => {
  if (!userId) return;
  insert('notifications', { user_id: userId, type, title, body, link, ref_table, ref_id, read_at: null, created_at: now() });
  const u = EMAIL_TYPES.has(type) && db.users.find((x) => x.id === userId);
  if (u && u.email && !/@(demo\.sa|removed\.invalid)$/i.test(u.email)) insert('outbox', { to_email: u.email, subject: title, body, link, status: 'queued', error: null, created_at: now() });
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
