// Private control panel ("/control"): a separate login for the platform owner only.
// Credentials come from the environment (CONTROL_EMAIL + CONTROL_PASSWORD) and are
// independent of the site's user accounts, so no site account — not even the site
// admin — can open it.
const crypto = require('crypto');
const { db, save, now, parseTs } = require('./db');
const V = require('./views');
const { notify } = require('./guard');

const SESSION_HOURS = 12;
// Client stages are computed from what actually happened, never set by hand:
// interested (inquiry / started booking / open request) → paid the commission (waiting for owner)
// → booked (owner approved) → closed (deal done, owner declined, deadline passed, listing removed, request closed).
const STAGES = ['مهتم', 'دفع العمولة', 'تم الحجز', 'مغلقة'];
const ABANDON_DAYS = 3;

const reviewOn = () => process.env.LISTING_REVIEW !== 'false';
const enabled = () => !!(process.env.CONTROL_EMAIL && process.env.CONTROL_PASSWORD);

const safeEqual = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

// brute-force guard: 5 failed attempts per IP per 15 minutes
const attempts = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const tooMany = (ip) => {
  const a = attempts.get(ip);
  if (!a) return false;
  if (Date.now() - a.first > 15 * 60e3) { attempts.delete(ip); return false; }
  return a.n >= 5;
};
const recordFail = (ip) => {
  const a = attempts.get(ip);
  if (!a || Date.now() - a.first > 15 * 60e3) attempts.set(ip, { n: 1, first: Date.now() });
  else a.n++;
};

const ensureTables = () => {
  if (!db.control_sessions) db.control_sessions = {};
  if (!db.control_leads) db.control_leads = {};
};

// Called once at boot: listings that were already live before review existed count as approved.
const migrate = () => {
  ensureTables();
  let changed = false;
  for (const l of db.listings) {
    if (l.approved_at === undefined) { l.approved_at = l.published_at || null; changed = true; }
  }
  const t = Date.now();
  for (const [k, s] of Object.entries(db.control_sessions)) if (s.exp < t) { delete db.control_sessions[k]; changed = true; }
  if (changed) save();
};

const sessionValid = (token) => {
  ensureTables();
  const s = token && db.control_sessions[token];
  return !!(s && s.exp > Date.now() && enabled());
};

const userName = (id) => (V.byId('users', id) || {}).name || null;
const userEmail = (id) => (V.byId('users', id) || {}).email || null;

const listingRow = (l) => {
  const unit = V.byId('units', l.unit_id) || {};
  let view = {};
  try { view = V.listingView(l, null); } catch { view = {}; }
  return {
    id: l.id, owner_id: l.owner_id, owner_name: userName(l.owner_id), owner_email: userEmail(l.owner_id),
    owner_verified: !!(V.byId('users', l.owner_id) || {}).verified,
    status: l.status, display_status: view.status || l.status, kind: l.kind,
    title: unit.title || `إعلان ${l.id}`, city: unit.city || null, district: unit.district || null, gender: unit.gender || null,
    lat: unit.lat ?? null, lng: unit.lng ?? null, price: view.price ?? null, total_rent: unit.total_rent ?? null,
    rooms: view.rooms ? view.rooms.length : null, slots_left: view.slots_left ?? null, partners_needed: l.partners_needed,
    photos: view.photos ? view.photos.length : 0, cover: view.photos && view.photos[0] ? view.photos[0].url : null,
    about: unit.about || null, traits: l.traits || [], views: l.views || 0, inquiries: l.inquiries_count || 0,
    created_at: l.created_at, published_at: l.published_at, approved_at: l.approved_at || null,
    submitted_at: l.submitted_at || null, reject_reason: l.reject_reason || null,
  };
};

const noteOf = (key) => { const x = db.control_leads[key] || {}; return { note: x.note || '', at: x.at || null }; };

const listingGone = (id) => {
  const l = V.byId('listings', id);
  if (!l) return 'المؤجر حذف الإعلان';
  if (l.status === 'archived') return 'المؤجر حذف الإعلان';
  return null;
};
const ageDays = (s) => (Date.now() - parseTs(s)) / 864e5;

const bookingStage = (b) => {
  const today = new Date().toISOString().slice(0, 10);
  switch (b.status) {
    case 'pending_payment':
      if (listingGone(b.listing_id)) return [3, listingGone(b.listing_id)];
      return ageDays(b.created_at) > ABANDON_DAYS ? [3, 'ما كملش الدفع'] : [0, 'بدأ الحجز ولسه ما دفعش'];
    case 'pending_owner': return [1, 'دفع العمولة ومستني رد المؤجر'];
    case 'approved':
    case 'moved_in':
      if (b.status === 'moved_in' || (b.move_date && b.move_date < today)) return [3, 'تمت العملية واستلم السكن'];
      if (listingGone(b.listing_id)) return [3, 'تمت العملية'];
      return [2, 'المؤجر وافق · مستني ميعاد الانتقال'];
    case 'declined': return [3, 'المؤجر رفض الطلب (العمولة اترجعت)'];
    case 'expired': return [3, 'انتهت مهلة المؤجر (العمولة اترجعت)'];
    case 'cancelled': return [3, 'الحجز اتلغى'];
    default: return [0, b.status];
  }
};
const inquiryStage = (i) => {
  // if the same person later booked this listing, follow the booking
  const b = db.bookings.filter((x) => x.user_id && x.user_id === i.user_id && x.listing_id === i.listing_id).sort((a, c) => c.id - a.id)[0];
  if (b) { const [n, why] = bookingStage(b); return [n, why + ` (حجز ${b.ref})`]; }
  const gone = listingGone(i.listing_id);
  if (gone) return [3, gone];
  const l = V.byId('listings', i.listing_id);
  try { if (l && V.listingView(l, null).is_full) return [3, 'الإعلان اكتمل']; } catch { /* ignore */ }
  return [0, 'استفسر عن الإعلان'];
};
const requestStage = (r) => (r.status === 'active' ? [0, 'بيدوّر على سكن'] : [3, 'قفل طلب السكن']);
const stageOf = ([n, why]) => ({ stage: STAGES[n], step: n, reason: why });

const buildData = () => {
  ensureTables();
  const payments = new Map(db.payments.map((p) => [p.id, p]));
  const listingTitle = (id) => { const l = V.byId('listings', id); const u = l && V.byId('units', l.unit_id); return u ? u.title : `إعلان ${id}`; };
  const listingCity = (id) => { const l = V.byId('listings', id); const u = l && V.byId('units', l.unit_id); return u ? u.city : null; };

  const users = db.users.map((u) => ({
    id: u.id, name: u.name, email: u.email, role: u.role, gender: u.gender, verified: !!u.verified, age: u.age, job: u.job,
    created_at: u.created_at, disabled: !!u.disabled, suspended_until: u.suspended_until, referred_by: u.referred_by || null,
    listings: db.listings.filter((l) => l.owner_id === u.id).length,
    bookings: db.bookings.filter((b) => b.user_id === u.id && b.status !== 'pending_payment').length,
  }));

  const bookings = db.bookings.map((b) => {
    const p = payments.get(b.payment_id) || {};
    const key = 'b:' + b.id;
    return {
      key, id: b.id, ref: b.ref, listing_id: b.listing_id, listing_title: listingTitle(b.listing_id), city: listingCity(b.listing_id),
      owner_id: b.owner_id, owner_name: userName(b.owner_id), user_id: b.user_id, guest: !b.user_id,
      email: b.user_id ? userEmail(b.user_id) : null, name: b.name, age: b.age, job: b.job, traits: b.traits || [],
      move_date: b.move_date, duration_months: b.duration_months, note: b.note, share: b.share, match_pct: b.match_pct,
      status: b.status, created_at: b.created_at, decided_at: b.decided_at, owner_deadline: b.owner_deadline,
      payment_status: p.status || null, amount: p.amount || 0, ...stageOf(bookingStage(b)), lead: noteOf(key),
    };
  });

  const requests = db.requests.map((r) => {
    const key = 'r:' + r.id;
    return { key, ...r, account: !!r.user_id, email: r.user_id ? userEmail(r.user_id) : null, ...stageOf(requestStage(r)), lead: noteOf(key) };
  });

  const inquiries = db.inquiries.map((i) => {
    const key = 'i:' + i.id;
    return {
      key, id: i.id, listing_id: i.listing_id, listing_title: listingTitle(i.listing_id), city: listingCity(i.listing_id),
      user_id: i.user_id, name: userName(i.user_id), email: userEmail(i.user_id), message: i.message, created_at: i.created_at, ...stageOf(inquiryStage(i)), lead: noteOf(key),
    };
  });

  const reports = db.reports.map((r) => ({ ...r, reporter_name: userName(r.reporter_id) }));

  return {
    review: reviewOn(),
    stages: STAGES,
    users,
    listings: db.listings.map(listingRow),
    bookings,
    requests,
    inquiries,
    reports,
    payments: db.payments.filter((p) => p.status !== 'pending').map((p) => ({ id: p.id, kind: p.kind, amount: p.amount, status: p.status, user_id: p.user_id, created_at: p.created_at, paid_at: p.paid_at || null })),
    subscriptions: db.subscriptions.map((s) => ({ id: s.id, owner_id: s.owner_id, plan_key: s.plan_key, status: s.status, ends_at: s.ends_at })),
    server_time: now(),
  };
};

const register = (on, { fail, need, found }) => {
  const requireControl = (ctx) => {
    if (!enabled()) fail(503, 'لوحة التحكم غير مفعّلة. أضف CONTROL_EMAIL و CONTROL_PASSWORD في إعدادات الخادم.', { error: 'control_disabled' });
    if (!sessionValid(ctx.controlToken)) fail(401, 'سجّل الدخول للوحة التحكم', { error: 'control_auth' });
  };

  on('GET', '/api/control/me', (ctx) => {
    if (!enabled()) return { enabled: false, signed_in: false };
    return { enabled: true, signed_in: sessionValid(ctx.controlToken), email: sessionValid(ctx.controlToken) ? process.env.CONTROL_EMAIL : null };
  });

  on('POST', '/api/control/login', (ctx) => {
    if (!enabled()) fail(503, 'لوحة التحكم غير مفعّلة. أضف CONTROL_EMAIL و CONTROL_PASSWORD في إعدادات الخادم.', { error: 'control_disabled' });
    const ip = ipOf(ctx.req);
    if (tooMany(ip)) fail(429, 'محاولات كثيرة. جرّب بعد ١٥ دقيقة.', { error: 'rate_limited' });
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const okEmail = safeEqual(email, String(process.env.CONTROL_EMAIL).trim().toLowerCase());
    const okPass = safeEqual(String(ctx.body.password || ''), process.env.CONTROL_PASSWORD);
    if (!okEmail || !okPass) { recordFail(ip); fail(401, 'الإيميل أو كلمة المرور غلط.', { error: 'invalid_credentials' }); }
    attempts.delete(ip);
    ensureTables();
    const token = crypto.randomBytes(32).toString('hex');
    db.control_sessions[token] = { exp: Date.now() + SESSION_HOURS * 3600e3, created_at: now() };
    save();
    ctx.controlLogin(token, SESSION_HOURS * 3600);
    return { ok: true, email: process.env.CONTROL_EMAIL };
  });

  on('POST', '/api/control/logout', (ctx) => {
    ensureTables();
    if (ctx.controlToken) { delete db.control_sessions[ctx.controlToken]; save(); }
    ctx.controlLogout();
    return { ok: true };
  });

  on('GET', '/api/control/data', (ctx) => { requireControl(ctx); return buildData(); });

  on('POST', '/api/control/listings/:id/approve', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    l.status = 'active';
    l.approved_at = now();
    if (!l.published_at) l.published_at = now();
    l.reject_reason = null;
    notify(l.owner_id, 'listing', 'تمت الموافقة على إعلانك', 'إعلانك منشور الآن وظاهر للمستأجرين.', `/listing/${l.id}`, 'listings', l.id);
    save();
    return { ok: true, listing: listingRow(l) };
  });

  on('POST', '/api/control/listings/:id/reject', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const reason = String(ctx.body.reason || '').trim().slice(0, 500);
    l.status = 'rejected';
    l.reject_reason = reason || null;
    notify(l.owner_id, 'listing', 'لم تتم الموافقة على إعلانك', reason || 'راجع بيانات الإعلان وأعد إرساله من لوحة المالك.', '/dashboard', 'listings', l.id);
    save();
    return { ok: true, listing: listingRow(l) };
  });

  on('POST', '/api/control/listings/:id/status', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const status = ctx.body.status;
    need(['active', 'paused', 'archived'].includes(status), 'حالة غير صالحة');
    if (status === 'active') { l.approved_at = l.approved_at || now(); if (!l.published_at) l.published_at = now(); }
    l.status = status;
    if (status === 'paused') notify(l.owner_id, 'listing', 'تم إيقاف إعلانك مؤقتاً', 'أوقفت الإدارة إعلانك. تواصل معنا للتفاصيل.', '/dashboard', 'listings', l.id);
    save();
    return { ok: true, listing: listingRow(l) };
  });

  on('PATCH', '/api/control/users/:id', (ctx) => {
    requireControl(ctx);
    const u = found(V.byId('users', ctx.params.id));
    if ('verified' in ctx.body) u.verified = ctx.body.verified ? 1 : 0;
    if ('disabled' in ctx.body) {
      u.disabled = !!ctx.body.disabled;
      if (u.disabled) Object.keys(db.sessions).forEach((sid) => { if (db.sessions[sid] === u.id) delete db.sessions[sid]; });
    }
    save();
    return { ok: true };
  });

  on('PATCH', '/api/control/leads/:key', (ctx) => {
    requireControl(ctx);
    ensureTables();
    const key = decodeURIComponent(ctx.params.key);
    need(/^[bri]:\d+$/.test(key), 'طلب غير صالح');
    const table = { b: 'bookings', r: 'requests', i: 'inquiries' }[key[0]];
    found(V.byId(table, key.slice(2)));
    const next = { note: String(ctx.body.note ?? '').slice(0, 2000), at: now() };
    db.control_leads[key] = next;
    save();
    return { ok: true, lead: next };
  });
};

module.exports = { register, migrate, reviewOn, sessionValid, parseTs };
