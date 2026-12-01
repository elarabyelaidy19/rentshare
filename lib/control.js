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
const STAGES = ['مهتم', 'وافق المؤجر', 'تم الحجز', 'مغلقة'];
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
const userPhone = (id) => (V.byId('users', id) || {}).phone || null;

const listingRow = (l) => {
  const unit = V.byId('units', l.unit_id) || {};
  let view = {};
  try { view = V.listingView(l, null); } catch { view = {}; }
  return {
    id: l.id, owner_id: l.owner_id, owner_name: userName(l.owner_id), owner_email: userEmail(l.owner_id), owner_phone: userPhone(l.owner_id),
    owner_verified: !!(V.byId('users', l.owner_id) || {}).verified,
    status: l.status, display_status: view.status || l.status, kind: l.kind,
    title: unit.title || `إعلان ${l.id}`, city: unit.city || null, district: unit.district || null, gender: unit.gender || null,
    lat: unit.lat ?? null, lng: unit.lng ?? null, price: view.price ?? null, total_rent: unit.total_rent ?? null,
    rooms: view.rooms ? view.rooms.length : null, slots_left: view.slots_left ?? null, partners_needed: l.partners_needed,
    photos: view.photos ? view.photos.length : 0, cover: view.photos && view.photos[0] ? view.photos[0].url : null,
    about: unit.about || null, traits: l.traits || [], views: l.views || 0, inquiries: l.inquiries_count || 0,
    created_at: l.created_at, published_at: l.published_at, approved_at: l.approved_at || null,
    submitted_at: l.submitted_at || null, reject_reason: l.reject_reason || null,
    paid_until: l.paid_until || null, featured_until: l.featured_until || null, want_featured: !!l.want_featured, republish: require('./wesal').republishInfo(l), republished_to: l.republished_to || null, republished_from: l.republished_from || null, review_pending: !!l.review_pending, auto_approved: !!l.auto_approved, traits: l.traits || [], age_from: l.age_from || null, age_to: l.age_to || null, partner_note: l.partner_note || '',
    featured: !!(l.status === 'active' && l.featured_until && parseTs(l.featured_until) > Date.now()),
    min_months: l.min_months || null, video: !!unit.video, deleted_at: l.deleted_at || null,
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
    case 'pending_owner': {
      const p = b.payment_id && V.byId('payments', b.payment_id);
      return p && p.status === 'paid' ? [1, 'دفع العمولة ومستني رد المؤجر'] : [0, 'طلب الحجز ومستني رد المؤجر'];
    }
    case 'awaiting_payment': return [1, 'المؤجر وافق · مستني المستأجر يدفع العمولة'];
    case 'approved':
    case 'moved_in':
      if (b.status === 'moved_in' || (b.move_date && b.move_date < today)) return [3, 'تمت العملية واستلم السكن'];
      if (listingGone(b.listing_id)) return [3, 'تمت العملية'];
      return [2, 'المؤجر وافق · مستني ميعاد الانتقال'];
    case 'declined': return [3, 'المؤجر اعتذر عن الطلب'];
    case 'expired': return [3, b.expired_reason === 'unpaid' ? 'المستأجر ما دفع خلال المهلة' : 'انتهت مهلة المؤجر بدون رد'];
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
  require('./wesal').sweep();
  require('./wesal').ensure();
  const payments = new Map(db.payments.map((p) => [p.id, p]));
  const listingTitle = (id) => { const l = V.byId('listings', id); const u = l && V.byId('units', l.unit_id); return u ? u.title : `إعلان ${id}`; };
  const listingCity = (id) => { const l = V.byId('listings', id); const u = l && V.byId('units', l.unit_id); return u ? u.city : null; };

  const users = db.users.filter((u) => !u.deleted_at).map((u) => ({
    id: u.id, name: u.name, email: u.email, phone: u.phone || null, role: u.role,
    // one account can host and rent: classify by what they actually do, not only the current mode
    is_owner: u.role === 'owner' || db.listings.some((l) => l.owner_id === u.id && l.status !== 'deleted'),
    is_tenant: u.role === 'tenant' || db.bookings.some((b) => b.user_id === u.id) || db.requests.some((r) => r.user_id === u.id), gender: u.gender, verified: !!u.verified, email_verified: !!u.email_verified_at, age: u.age, job: u.job,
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
      email: b.user_id ? userEmail(b.user_id) : null, phone: b.user_id ? userPhone(b.user_id) : null, owner_phone: userPhone(b.owner_id), name: b.name, age: b.age, job: b.job, traits: b.traits || [],
      move_date: b.move_date, duration_months: b.duration_months, note: b.note, share: b.share, match_pct: b.match_pct,
      status: b.status, created_at: b.created_at, decided_at: b.decided_at, owner_deadline: b.owner_deadline,
      payment_status: p.status || null, expired_reason: b.expired_reason || null, pay_deadline: b.pay_deadline || null, amount: p.amount || 0, ...stageOf(bookingStage(b)), lead: noteOf(key),
    };
  });

  const requests = db.requests.map((r) => {
    const key = 'r:' + r.id;
    return { key, ...r, account: !!r.user_id, email: r.user_id ? userEmail(r.user_id) : null, phone: r.user_id ? userPhone(r.user_id) : null, ...stageOf(requestStage(r)), lead: noteOf(key), matches: require('./wesal').matchesForRequest(r) };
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
    listings: db.listings.filter((l) => l.status !== 'deleted').map(listingRow),
    reviews: db.reviews.slice().sort((a, b) => b.id - a.id).map((r) => ({ ...r, from_name: userName(r.from_id), to_name: userName(r.to_id) })),
    fees: V.META.fees,
    payment: require('./pay').status(),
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

  // the public IP this server uses to call out (Moyasar asks for it before showing the live secret key)
  on('GET', '/api/control/server-ip', async (ctx) => {
    requireControl(ctx);
    const seen = new Set();
    for (const url of ['https://api.ipify.org?format=json', 'https://api64.ipify.org?format=json', 'https://ifconfig.me/all.json']) {
      try {
        const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
        const d = await r.json();
        const ip = d.ip || d.ip_addr; if (ip) seen.add(String(ip));
      } catch { /* try the next one */ }
    }
    if (!seen.size) fail(502, 'تعذّر معرفة عنوان السيرفر الآن — جرّب بعد شوي');
    return { ips: [...seen], checked_at: now() };
  });

  // republish a room whose tenant left (same details, rooms back to available)
  on('POST', '/api/control/listings/:id/republish', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const W = require('./wesal');
    let r;
    try { r = W.republish(l, { role: 'admin' }, ctx.body.room_ids, reviewOn); } catch (e) { if (e.status) fail(e.status, e.message); throw e; }
    const n = V.byId('listings', r.id);
    notify(l.owner_id, 'listing', r.status === 'active' ? 'أعدنا نشر غرفتك ✓' : 'جهّزنا إعادة نشر غرفتك', r.status === 'active' ? 'رجع إعلانك يظهر للمستأجرين بنفس التفاصيل.' : 'الإعلان جاهز بنفس التفاصيل — انشره من لوحة المالك.', r.status === 'active' ? `/listing/${n.id}` : '/dashboard/listings', 'listings', n.id);
    save();
    return { ok: true, ...r, listing: listingRow(n) };
  });

  // ---------- prices (edited here, no deploy needed) ----------
  on('GET', '/api/control/pricing', (ctx) => { requireControl(ctx); const P = require('./pricing'); return { pricing: P.get(), live: P.apply() }; });
  on('POST', '/api/control/pricing', (ctx) => {
    requireControl(ctx);
    const P = require('./pricing');
    let live;
    try { live = P.update(ctx.body || {}); } catch (e) { fail(400, e.message); }
    return { ok: true, pricing: P.get(), live };
  });

  on('POST', '/api/control/listings/:id/approve', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const W = require('./wesal');
    if (l.review_pending) {
      // a paid listing that went live automatically: the review just confirms it
      l.review_pending = false; l.reviewed_at = now(); l.reject_reason = null;
      save();
      return { ok: true, listing: listingRow(l) };
    }
    l.approved_at = now();
    l.reject_reason = null;
    // the owner pays the listing fee after approval (unless it's already paid or covered by an old plan)
    if (!W.isPaid(l)) { const cov = W.subscriptionCovers(l.owner_id, l.kind === 'room' ? 1 : l.partners_needed); if (cov) l.paid_until = cov; }
    // free publishing (payments paused or a free launch): approval gives the listing its full period
    if (!W.isPaid(l) && V.META.fees.listing === 0) l.paid_until = new Date(Date.now() + V.META.fees.listing_days * 864e5).toISOString().slice(0, 19).replace('T', ' ');
    if (W.isPaid(l)) {
      l.status = 'active';
      if (!l.published_at) l.published_at = now();
      notify(l.owner_id, 'listing', 'تمت الموافقة على إعلانك', 'إعلانك منشور الآن وظاهر للمستأجرين.', `/listing/${l.id}`, 'listings', l.id);
      W.listingWentLive(l);
    } else {
      l.status = 'awaiting_payment';
      notify(l.owner_id, 'listing', 'تمت الموافقة على إعلانك — باقي الدفع', `ادفع ${V.META.fees.listing + (l.want_featured ? V.META.fees.featured : 0)} ر.س${l.want_featured ? ' (العرض + المميّز)' : ''} من لوحة المالك وينتشر إعلانك ${V.META.fees.listing_days} يوم.`, '/dashboard/listings', 'listings', l.id);
    }
    save();
    return { ok: true, listing: listingRow(l) };
  });

  on('POST', '/api/control/listings/:id/reject', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const reason = String(ctx.body.reason || '').trim().slice(0, 500);
    l.status = 'rejected';
    l.reject_reason = reason || null;
    // the owner paid for 30 days up front: a rejected listing gets its fee back
    const W = require('./wesal');
    const paid = W.lastPayment(l.id, 'listing');
    const refunded = !!(paid && paid.status === 'paid' && (!l.approved_at || l.review_pending));
    if (refunded) { W.refundPayment(paid); l.paid_until = null; l.featured_until = null; }
    l.review_pending = false; l.reviewed_at = now();
    notify(l.owner_id, 'listing', 'لم تتم الموافقة على إعلانك', (reason || 'راجع بيانات الإعلان وأعد إرساله من لوحة المالك.') + (refunded ? ` · تم استرجاع رسوم الإعلان (${paid.amount} ر.س).` : ''), '/dashboard/listings', 'listings', l.id);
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

  const ts = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const later = (from, days) => ts(Math.max(Date.now(), from ? parseTs(from) : 0) + days * 864e5);

  // feature a listing for free (or stop featuring it)
  on('POST', '/api/control/listings/:id/feature', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    const days = Math.max(0, Math.min(90, +ctx.body.days || 0));
    if (!days) l.featured_until = null;
    else { need(l.status === 'active', 'التمييز للإعلانات المنشورة فقط'); l.featured_until = later(l.featured_until, days); notify(l.owner_id, 'listing', 'إعلانك صار مميّزاً', `إعلانك يظهر أول النتائج لمدة ${days} يوم.`, `/listing/${l.id}`, 'listings', l.id); }
    save();
    return { ok: true, listing: listingRow(l) };
  });

  // add days to a listing's paid period (reactivates an expired listing)
  on('POST', '/api/control/listings/:id/extend', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    need(l.status !== 'deleted', 'هذا الإعلان محذوف');
    const days = Math.max(1, Math.min(365, +ctx.body.days || V.META.fees.listing_days));
    l.paid_until = later(l.paid_until, days);
    if (l.status === 'expired') { l.status = 'active'; require('./wesal').listingWentLive(l); }
    notify(l.owner_id, 'listing', 'تم تمديد إعلانك', `أضافت الإدارة ${days} يوم لمدة إعلانك.`, '/dashboard/listings', 'listings', l.id);
    save();
    return { ok: true, listing: listingRow(l) };
  });

  // cancel a booking that can no longer happen, with a full refund of the commission
  const cancelOpenBookings = (pred, why) => {
    for (const b of db.bookings) {
      if (!pred(b) || !['pending_payment', 'pending_owner'].includes(b.status)) continue;
      const wasPending = b.status === 'pending_owner';
      b.status = 'cancelled';
      const p = V.byId('payments', b.payment_id);
      require('./wesal').refundPayment(p);
      const room = b.room_id && V.byId('rooms', b.room_id);
      if (room && room.status === 'reserved') room.status = 'available';
      if (wasPending) notify(b.user_id, 'booking', 'تم إلغاء طلب الحجز', `${why} — تم استرجاع العمولة كاملة.`, `/booking/${b.ref}`, 'bookings', b.id);
    }
  };

  on('DELETE', '/api/control/listings/:id', (ctx) => {
    requireControl(ctx);
    const l = found(V.byId('listings', ctx.params.id));
    l.status = 'deleted';
    l.deleted_at = now();
    l.featured_until = null;
    cancelOpenBookings((b) => b.listing_id === l.id, 'الإعلان اتحذف');
    notify(l.owner_id, 'listing', 'تم حذف إعلانك', 'حذفت الإدارة إعلانك. تواصل معنا لو عندك استفسار.', '/dashboard/listings', 'listings', l.id);
    save();
    return { ok: true };
  });

  // delete a landlord (or any account): sign them out, block the login, remove their listings,
  // cancel open bookings with refunds, and free the email for a new sign-up
  on('DELETE', '/api/control/users/:id', (ctx) => {
    requireControl(ctx);
    const u = found(V.byId('users', ctx.params.id));
    need(!u.deleted_at, 'الحساب محذوف مسبقاً');
    need(u.role !== 'admin', 'لا يمكن حذف حساب مدير المنصة من هنا');
    u.deleted_at = now();
    u.disabled = true;
    u.email = `deleted+${u.id}@removed.invalid`;
    Object.keys(db.sessions).forEach((sid) => { if (db.sessions[sid] === u.id) delete db.sessions[sid]; });
    let removed = 0;
    for (const l of db.listings) if (l.owner_id === u.id && l.status !== 'deleted') { l.status = 'deleted'; l.deleted_at = now(); l.featured_until = null; removed++; }
    cancelOpenBookings((b) => b.owner_id === u.id || b.user_id === u.id, 'الحساب اتحذف');
    for (const a of db.alerts || []) if (a.user_id === u.id) a.active = false;
    save();
    return { ok: true, listings_removed: removed };
  });

  // recommend a listing to a housing request: in-site notification (if they have an account) + email
  on('POST', '/api/control/requests/:id/suggest', (ctx) => {
    requireControl(ctx);
    const W = require('./wesal');
    const r = found(V.byId('requests', ctx.params.id));
    const l = found(V.byId('listings', ctx.body.listing_id));
    need(l.status === 'active', 'الإعلان مو منشور');
    const view = V.listingView(l, null);
    r.sent = (r.sent || []).filter((id) => id !== l.id);
    W.tellRequester(r, l, view, 'suggested');
    r.suggested = r.suggested || [];
    r.suggested.push({ listing_id: l.id, at: now() });
    save();
    return { ok: true, notified: !!r.user_id, emailed: !!r.contact };
  });

  on('PATCH', '/api/control/reviews/:id', (ctx) => {
    requireControl(ctx);
    require('./wesal').ensure();
    const r = found(db.reviews.find((x) => x.id === +ctx.params.id));
    r.hidden = !!ctx.body.hidden;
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
