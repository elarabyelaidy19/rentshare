const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, save, insert, now, addHours, addDays, parseTs, hashPassword, checkPassword, STATE } = require('./db');
const V = require('./views');
const { scan, notify, recordAttempt, isSuspended, NOTICE } = require('./guard');
const control = require('./control');
const W = require('./wesal');
const VF = require('./verify');
const PAY = require('./pay');

const UPLOADS = path.join(STATE, 'uploads');

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const fail = (status, message, extra) => { throw new HttpError(status, message, extra); };
const need = (cond, message, status = 400) => { if (!cond) fail(status, message); };

const ERR = {
  auth: 'يجب تسجيل الدخول',
  forbidden: 'ليس لديك صلاحية لهذا الإجراء',
  notFound: 'غير موجود',
};

const requireUser = (ctx) => { if (!ctx.user) fail(401, ERR.auth, { error: 'auth' }); return ctx.user; };
// booking and publishing need a confirmed email (only once email delivery is set up)
const needVerified = (u) => { if (VF.required() && !VF.isVerified(u)) fail(403, 'أكّد بريدك الإلكتروني أولاً — أرسلنا لك كود من ٦ أرقام', { error: 'verify_email' }); };
// one account can rent AND host: `role` is only the mode the person is using right now (tenant ↔ owner),
// so owner pages accept a tenant-mode account too. Only the site admin role is separate.
const requireRole = (ctx, ...roles) => {
  const u = requireUser(ctx);
  const ok = roles.includes(u.role) || (roles.includes('owner') && u.role === 'tenant') || (roles.includes('tenant') && u.role === 'owner');
  if (!ok) fail(403, ERR.forbidden, { error: 'forbidden' });
  return u;
};
const found = (row) => { if (!row) fail(404, ERR.notFound, { error: 'not_found' }); return row; };

const newRef = () => 'RS-' + crypto.randomBytes(3).toString('hex').toUpperCase();

const expireStaleBookings = () => {
  W.sweep();
  for (const b of db.bookings) {
    if (b.status === 'pending_owner' && parseTs(b.owner_deadline) < Date.now()) {
      b.status = 'expired';
      releaseRoom(b);
      // old-flow bookings were paid up front; new ones have nothing to refund
      const p = b.payment_id && V.byId('payments', b.payment_id);
      if (p && p.status === 'paid') refund(b.payment_id);
      notify(b.user_id, 'booking', 'انتهت مهلة المؤجر', p && p.status === 'refunded' ? 'تم استرجاع العمولة كاملة.' : 'المؤجر ما رد على طلبك خلال المهلة. ما دفعت شي — جرّب غرفة ثانية.', `/booking/${b.ref}`);
      save();
    } else if (b.status === 'awaiting_payment' && parseTs(b.pay_deadline) < Date.now()) {
      // the owner approved but the tenant didn't pay in time: the room goes back on the market
      b.status = 'expired'; b.expired_reason = 'unpaid';
      releaseRoom(b);
      const p = b.payment_id && V.byId('payments', b.payment_id);
      if (p && p.status === 'pending') p.status = 'cancelled';
      notify(b.user_id, 'booking', 'انتهت مهلة الدفع', `ما تم دفع العمولة خلال ${V.META.fees.payHours || 24} ساعة، فرجعت الغرفة متاحة للباقين.`, `/booking/${b.ref}`, 'bookings', b.id);
      notify(b.owner_id, 'booking', `${b.name} ما دفع العمولة`, 'انتهت مهلة الدفع ورجعت الغرفة متاحة لطلبات ثانية.', '/dashboard/bookings', 'bookings', b.id);
      save();
    }
  }
};

const refund = (paymentId) => PAY.refund(V.byId('payments', paymentId));

const releaseRoom = (b) => {
  const room = b.room_id && V.byId('rooms', b.room_id);
  if (room && room.status === 'reserved') room.status = 'available';
};

const ownedListing = (u, id) => {
  const l = found(V.byId('listings', id));
  if (l.owner_id !== u.id && u.role !== 'admin') fail(403, ERR.forbidden);
  return l;
};
const ownedUnit = (u, id) => {
  const unit = found(V.byId('units', id));
  if (unit.owner_id !== u.id && u.role !== 'admin') fail(403, ERR.forbidden);
  return unit;
};

const findOrCreateConversation = (a, b, link) => {
  let c = db.conversations.find((x) => ((x.user_a === a && x.user_b === b) || (x.user_a === b && x.user_b === a)) &&
    (link.booking_id ? x.booking_id === link.booking_id : link.request_id ? x.request_id === link.request_id : x.listing_id === (link.listing_id || null)));
  if (!c) c = insert('conversations', { listing_id: link.listing_id || null, request_id: link.request_id || null, booking_id: link.booking_id || null, user_a: a, user_b: b, last_message_at: now(), created_at: now() });
  return c;
};

// a tenant and an owner can only talk once the tenant paid the commission on a booking the owner approved;
// from then on they may share phone numbers freely. Talking with the platform team is always allowed.
const chatState = (c) => {
  const bk = c.booking_id && V.byId('bookings', c.booking_id);
  const paid = !!(bk && ['approved', 'moved_in'].includes(bk.status));
  const team = [c.user_a, c.user_b].some((id) => (V.byId('users', id) || {}).role === 'admin');
  return { open: paid || team, contact: paid };
};
// any text the other side can read before payment (profile, unit, rules…) may not hide contact details
const noContact = (u, context, ...texts) => {
  for (const t of texts) {
    if (!t) continue;
    const r = scan(Array.isArray(t) ? t.join(' \n ') : String(t));
    if (r.blocked) { if (u) { recordAttempt(u, context, r); save(); } fail(400, NOTICE, { error: 'blocked' }); }
  }
};
const CLOSED = 'المحادثة مع المؤجر تنفتح بعد ما يوافق على طلب حجزك وتدفع العمولة. قبل كذا التواصل غير متاح.';

const postMessage = (c, sender, text, context = 'message') => {
  const cs = chatState(c);
  if (!cs.open && sender.role !== 'admin') fail(403, CLOSED, { error: 'chat_closed' });
  if (!cs.contact && isSuspended(sender)) fail(403, `المراسلة معلّقة حتى ${sender.suspended_until} بسبب تكرار محاولات تبادل أرقام الجوال.`, { error: 'suspended' });
  const r = cs.contact ? { blocked: false } : scan(text);
  const m = insert('messages', { conversation_id: c.id, sender_id: sender.id, body: r.blocked ? r.body : String(text).trim(), blocked: r.blocked ? 1 : 0, block_reason: r.blocked ? r.reason : null, read_at: null, created_at: now() });
  c.last_message_at = m.created_at;
  if (r.blocked) recordAttempt(sender, context, r);
  const other = c.user_a === sender.id ? c.user_b : c.user_a;
  notify(other, 'message', `رسالة جديدة من ${sender.name}`, m.body.slice(0, 120), `/messages/${c.id}`, 'conversations', c.id);
  save();
  return { message_id: m.id, body: m.body, blocked: !!r.blocked, notice: r.blocked ? NOTICE : null };
};

const parseMultipart = (buf, contentType) => {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return [];
  const boundary = Buffer.from('--' + (m[1] || m[2]));
  const parts = [];
  let start = buf.indexOf(boundary) + boundary.length + 2;
  while (start > boundary.length) {
    const end = buf.indexOf(boundary, start);
    if (end < 0) break;
    const part = buf.slice(start, end - 2);
    const sep = part.indexOf('\r\n\r\n');
    const head = part.slice(0, sep).toString();
    const name = /name="([^"]*)"/.exec(head);
    const filename = /filename="([^"]*)"/.exec(head);
    const type = /Content-Type:\s*([^\r\n]+)/i.exec(head);
    parts.push({ name: name && name[1], filename: filename && filename[1], type: type && type[1], data: part.slice(sep + 4) });
    start = end + boundary.length + 2;
  }
  return parts;
};

const routes = [];
const on = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler });

// ---------- meta & auth ----------
on('GET', '/api/meta', (ctx) => (require('./pricing').apply(), { ...V.META, payment_mode: PAY.mode(), payment_provider: PAY.provider(), review: control.reviewOn(), mail_enabled: VF.enabled(), verify_required: VF.required(), user: V.publicUser(ctx.user) }));

on('GET', '/api/auth/me', (ctx) => ({ user: V.publicUser(requireUser(ctx)) }));

on('POST', '/api/auth/login', (ctx) => {
  const { email, password } = ctx.body;
  const u = db.users.find((x) => x.email.toLowerCase() === String(email || '').trim().toLowerCase());
  if (!u || !checkPassword(String(password || ''), u.password)) fail(401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة', { error: 'invalid_credentials' });
  if (u.disabled) fail(403, 'تم إيقاف هذا الحساب. تواصل مع إدارة المنصة.', { error: 'disabled' });
  if (['tenant', 'owner'].includes(ctx.body.mode) && u.role !== 'admin') { u.role = ctx.body.mode; save(); }
  ctx.login(u);
  return { user: V.publicUser(u) };
});

// switch the same account between renting (tenant) and hosting (owner)
on('POST', '/api/auth/mode', (ctx) => {
  const u = requireUser(ctx);
  need(['tenant', 'owner'].includes(ctx.body.mode), 'وضع غير صالح');
  if (u.role !== 'admin') { u.role = ctx.body.mode; save(); }
  return { user: V.publicUser(u) };
});

on('POST', '/api/auth/register', (ctx) => {
  const b = ctx.body;
  const email = String(b.email || '').trim().toLowerCase();
  need(String(b.name || '').trim().length >= 2, 'اكتب اسمك');
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'البريد الإلكتروني غير صحيح');
  need(String(b.password || '').length >= 8, 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل');
  need(b.accept_terms, 'يجب الموافقة على الشروط');
  const phone = normPhone(b.phone);
  need(phone, phone === false ? 'رقم الجوال غير صحيح — مثال: 05xxxxxxxx' : 'اكتب رقم جوالك');
  const existing = db.users.find((x) => x.email === email);
  if (existing) {
    // the same email can rent and host: signing up again with the right password just opens that account in the chosen mode
    if (!existing.disabled && checkPassword(String(b.password), existing.password)) {
      if (existing.role !== 'admin') existing.role = b.role === 'owner' ? 'owner' : 'tenant';
      if (!existing.phone) existing.phone = phone;
      save(); ctx.login(existing);
      return { user: V.publicUser(existing), existing: true };
    }
    fail(409, 'عندك حساب بهذا الإيميل — ادخل بكلمة المرور بتاعتك، ومن نفس الحساب تقدر تأجّر وتستأجر.', { error: 'exists' });
  }
  noContact(null, 'register', b.name, b.job);
  const u = insert('users', {
    email, phone, name: String(b.name).trim(), role: b.role === 'owner' ? 'owner' : 'tenant', gender: b.gender === 'f' ? 'f' : 'm',
    verified: 0, age: b.age || null, job: b.job || null, traits: [], bio: null, workplace: null, suspended_until: null,
    accepted_terms_at: now(), created_at: now(), password: hashPassword(String(b.password)), suspend_reason: null, referral_code: null, referred_by: b.ref || null,
  });
  ctx.login(u);
  return { user: V.publicUser(u) };
});

on('POST', '/api/auth/logout', (ctx) => { ctx.logout(); return { ok: true }; });

// a private phone number: kept on the account for the platform team only (never shown to other users)
const normPhone = (v) => {
  let s = String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s\-().]/g, '');
  if (!s) return null;
  if (/^00/.test(s)) s = '+' + s.slice(2);
  if (/^05\d{8}$/.test(s)) s = '+966' + s.slice(1);
  else if (/^5\d{8}$/.test(s)) s = '+966' + s;
  else if (/^9665\d{8}$/.test(s)) s = '+' + s;
  if (!/^\+?\d{8,15}$/.test(s)) return false;
  return s.startsWith('+') ? s : '+' + s;
};
const updateMe = (ctx) => {
  const u = requireUser(ctx);
  const b = ctx.body;
  noContact(u, 'profile', b.name, b.job, b.bio, b.workplace && b.workplace.label);
  if (b.name !== undefined) { need(String(b.name).trim().length >= 2, 'اكتب اسمك'); u.name = String(b.name).trim(); }
  if (b.phone !== undefined) { const ph = normPhone(b.phone); need(ph !== false, 'رقم الجوال غير صحيح — مثال: 05xxxxxxxx'); u.phone = ph || null; }
  if (b.gender !== undefined) u.gender = b.gender === 'f' ? 'f' : 'm';
  if (b.age !== undefined) u.age = Number(b.age) || null;
  if (b.job !== undefined) u.job = b.job || null;
  if (b.bio !== undefined) u.bio = b.bio || null;
  if (Array.isArray(b.traits)) u.traits = b.traits.filter((t) => V.META.traits.includes(t));
  if (b.workplace !== undefined) u.workplace = b.workplace && b.workplace.lat != null ? { label: b.workplace.label || '', lat: +b.workplace.lat, lng: +b.workplace.lng } : null;
  save();
  return { user: V.publicUser(u) };
};
on('POST', '/api/auth/me', updateMe);
on('PATCH', '/api/auth/me', updateMe);

// ---------- listings ----------
on('GET', '/api/listings', (ctx) => {
  W.sweep();
  const q = ctx.query;
  const includeFull = q.get('include_full') === '1';
  const ids = (q.get('ids') || '').split(',').filter(Boolean).map(Number);
  let rows = db.listings.filter((l) => (includeFull && ids.length ? ['active', 'full', 'paused'].includes(l.status) : l.status === 'active'));
  if (ids.length) rows = rows.filter((l) => ids.includes(l.id));
  let out = rows.map((l) => V.listingView(l, ctx.user));
  if (!includeFull) out = out.filter((l) => !l.is_full);
  const g = q.get('g'); if (g) out = out.filter((l) => l.g === g);
  const kind = q.get('kind'); if (kind) out = out.filter((l) => l.kind === kind);
  const city = q.get('city'); if (city) out = out.filter((l) => l.city === city);
  const traits = (q.get('traits') || '').split(',').filter(Boolean);
  if (traits.length) out = out.filter((l) => traits.every((t) => l.traits.includes(t)));
  if (q.get('max')) out = out.filter((l) => l.price <= +q.get('max'));
  if (q.get('bedrooms')) out = out.filter((l) => l.bedrooms >= +q.get('bedrooms'));
  if (q.get('bathrooms')) out = out.filter((l) => l.bathrooms >= +q.get('bathrooms'));
  if (q.get('partners')) out = out.filter((l) => l.slots_left >= +q.get('partners'));
  if (q.get('verified') === '1') out = out.filter((l) => l.verified);
  const near = q.get('near');
  if (near) {
    const [lat, lng] = near.split(',').map(Number);
    const radius = +(q.get('radius') || 5);
    out = out.filter((l) => l.lat != null).map((l) => ({ ...l, dist_km: V.round1(V.haversine({ lat, lng }, l)) })).filter((l) => l.dist_km <= radius);
  }
  const sort = q.get('sort');
  const order = new Map(db.listings.map((l) => [l.id, parseTs(l.published_at || l.created_at)]));
  const tie = new Map(db.listings.map((l) => [l.id, l.sort_key ?? -l.id]));
  out.sort((a, b) => order.get(b.id) - order.get(a.id) || tie.get(a.id) - tie.get(b.id));
  if (sort === 'price') out.sort((a, b) => a.price - b.price);
  if (sort === 'match') out.sort((a, b) => (b.match_pct ?? -1) - (a.match_pct ?? -1));
  if (sort === 'work') out.sort((a, b) => (a.work_km ?? 1e9) - (b.work_km ?? 1e9));
  if (near) out.sort((a, b) => a.dist_km - b.dist_km);
  else if (q.get('featured') === '1') out = out.filter((l) => l.featured);
  else out = [...out.filter((l) => l.featured), ...out.filter((l) => !l.featured)];
  if (q.get('limit')) out = out.slice(0, +q.get('limit'));
  return { count: out.length, listings: out, geo_coverage: { with_location: out.filter((l) => l.lat != null).length, total: out.length } };
});

on('GET', '/api/listings/:id', (ctx) => {
  const l = found(V.byId('listings', ctx.params.id));
  const mine = ctx.user && (ctx.user.id === l.owner_id || ctx.user.role === 'admin');
  if (!['active', 'full'].includes(l.status) && !mine) fail(404, ERR.notFound);
  if (!mine) { l.views++; save(); }
  return V.listingView(l, ctx.user, { detail: true });
});

on('POST', '/api/listings/:id/inquiries', (ctx) => {
  const u = requireUser(ctx);
  // questions to the owner before a paid booking are not allowed any more
  if (u.role !== 'admin') fail(403, CLOSED, { error: 'chat_closed' });
  const l = found(V.byId('listings', ctx.params.id));
  const text = String(ctx.body.message || '').trim();
  need(text.length >= 3, 'اكتب رسالتك');
  need(u.id !== l.owner_id, 'هذا إعلانك');
  if (isSuspended(u)) fail(403, 'المراسلة معلّقة مؤقتاً بسبب تكرار محاولات تبادل أرقام الجوال.', { error: 'suspended' });
  const r = scan(text);
  if (r.blocked) { recordAttempt(u, 'inquiry', r); save(); fail(400, NOTICE, { error: 'blocked' }); }
  const c = findOrCreateConversation(u.id, l.owner_id, { listing_id: l.id });
  insert('inquiries', { listing_id: l.id, user_id: u.id, message: text, created_at: now(), conversation_id: c.id });
  l.inquiries_count = (l.inquiries_count || 0) + 1;
  postMessage(c, u, text, 'inquiry');
  notify(l.owner_id, 'inquiry', `استفسار جديد من ${u.name}`, text.slice(0, 120), `/messages/${c.id}`, 'conversations', c.id);
  save();
  return { ok: true, conversation_id: c.id };
});

// ---------- favorites ----------
on('GET', '/api/favorites', (ctx) => {
  const u = requireUser(ctx);
  return { ids: db.favorites.filter((f) => f.user_id === u.id).map((f) => f.listing_id) };
});
on('POST', '/api/favorites/:id', (ctx) => {
  const u = requireUser(ctx);
  const id = +ctx.params.id;
  found(V.byId('listings', id));
  const i = db.favorites.findIndex((f) => f.user_id === u.id && f.listing_id === id);
  if (i >= 0) db.favorites.splice(i, 1);
  else db.favorites.push({ id: Date.now(), user_id: u.id, listing_id: id, created_at: now() });
  save();
  return { saved: i < 0 };
});

// ---------- bookings & payments ----------
on('POST', '/api/bookings', (ctx) => {
  const b = ctx.body;
  // an account is needed: after the owner approves, the tenant is notified to pay and the chat opens there
  const me = requireUser(ctx);
  needVerified(me);
  const l = found(V.byId('listings', b.listingId));
  need(l.status === 'active', 'هذا الإعلان غير متاح للحجز حالياً');
  if (ctx.user && ctx.user.id === l.owner_id) fail(400, 'لا يمكنك حجز إعلانك');
  const view = V.listingView(l, null);
  need(!view.is_full, 'اكتمل هذا الإعلان');
  const roomId = l.kind === 'apartment' ? +b.roomId : l.room_id;
  const room = V.byId('rooms', roomId);
  need(room && room.unit_id === l.unit_id, 'اختر غرفة متاحة');
  if (room.status !== 'available') fail(409, 'هذه الغرفة لم تعد متاحة — اختر غرفة أخرى', { error: 'taken' });
  if (db.bookings.some((x) => x.user_id === me.id && x.room_id === room.id && ['pending_owner', 'awaiting_payment'].includes(x.status))) fail(409, 'عندك طلب قائم على هذه الغرفة — تابعه من «حجوزاتي»', { error: 'duplicate' });
  need(b.moveDate, 'اختر تاريخ الانتقال');
  if (l.min_months && b.duration) need(+b.duration >= l.min_months, `أقل مدة سكن في هذا الإعلان ${l.min_months} أشهر`);
  need(String(b.name || '').trim() && b.age && String(b.job || '').trim(), 'أكمل بياناتك');
  if (l.kind === 'apartment' || (V.byId('units', l.unit_id).house_rules || []).length) need(b.accept_rules !== false, 'وافق على قواعد الشقة أولاً');
  const traits = Array.isArray(b.traits) ? b.traits : [];
  const m = V.matchFor(l, { role: 'tenant', traits, age: +b.age });
  // nothing that reaches the owner before payment may carry contact details — the request is refused, not masked
  const note = String(b.note || '').trim().slice(0, 600);
  for (const [field, val] of [['booking_note', note], ['booking_name', String(b.name)], ['booking_job', String(b.job)]]) {
    const r = scan(val);
    if (r.blocked) { recordAttempt(me, field, r); save(); fail(400, NOTICE, { error: 'blocked', field }); }
  }
  const booking = insert('bookings', {
    ref: newRef(), listing_id: l.id, owner_id: l.owner_id, user_id: me.id, room_id: room.id,
    move_date: b.moveDate, duration_months: b.duration ? +b.duration : null, name: String(b.name).trim().slice(0, 60), age: +b.age, job: String(b.job).trim().slice(0, 60),
    traits, note: note || null, share: room.share, match_pct: m.match_pct, status: 'pending_owner', payment_id: null,
    owner_deadline: addHours(V.META.fees.approvalHours), pay_deadline: null, decided_at: null, created_at: now(),
  });
  notify(l.owner_id, 'booking', `طلب حجز جديد من ${booking.name}`, `تطابق ${booking.match_pct}٪ — أكّد إن الغرفة متاحة ووافق خلال ${V.META.fees.approvalHours} ساعة`, '/dashboard/bookings', 'bookings', booking.id);
  save();
  return { id: booking.id, ref: booking.ref, share: booking.share, status: booking.status, owner_deadline: booking.owner_deadline, match_pct: booking.match_pct, amount: V.META.fees.commission };
});

// what happens once a payment is really paid (sandbox confirm, Tap redirect or Tap webhook)
const applyPaid = (p) => {
  p.status = 'paid'; p.paid_at = now();
  const out = { ok: true, status: 'paid', amount: p.amount, kind: p.kind };
  if (p.kind === 'commission') {
    const b = V.byId('bookings', p.ref_id);
    const room = V.byId('rooms', b.room_id);
    const l = V.byId('listings', b.listing_id);
    // paid after the deadline and someone else took the room: give the money back
    const lateButFree = b.status === 'expired' && b.expired_reason === 'unpaid' && room && room.status === 'available';
    if (b.status !== 'awaiting_payment' && !lateButFree) {
      PAY.refund(p);
      notify(b.user_id, 'booking', 'تم استرجاع العمولة', `الطلب ${b.ref} ما عاد متاح للدفع، فرجعنا لك المبلغ كامل.`, `/booking/${b.ref}`, 'bookings', b.id);
      save();
      return { ok: true, status: 'refunded', amount: p.amount, kind: p.kind, ref: b.ref, booking_status: b.status };
    }
    b.status = 'approved'; b.paid_at = now(); b.expired_reason = null;
    if (room) room.status = 'rented';
    if (l && l.kind === 'apartment') l.partners_joined = Math.min(l.partners_needed, l.partners_joined + 1);
    // the chat between tenant and owner opens now — with contact details allowed
    const c = findOrCreateConversation(b.user_id, b.owner_id, { booking_id: b.id, listing_id: b.listing_id });
    insert('messages', { conversation_id: c.id, sender_id: b.owner_id, system: 1, body: `تم تأكيد الحجز ${b.ref} ✓ — المحادثة مفتوحة الآن وتقدرون تتبادلون أرقام التواصل وتتفقون على موعد الاستلام.`, blocked: 0, block_reason: null, read_at: null, created_at: now() });
    c.last_message_at = now();
    notify(b.user_id, 'booking', 'تم تأكيد حجزك 🎉', `المحادثة مع المؤجر مفتوحة الآن — تقدرون تتبادلون أرقام التواصل.`, `/messages/${c.id}`, 'conversations', c.id);
    notify(b.owner_id, 'booking', `${b.name} دفع العمولة — الحجز مؤكد`, 'المحادثة مع المستأجر مفتوحة الآن وتقدرون تتبادلون التواصل.', `/messages/${c.id}`, 'conversations', c.id);
    Object.assign(out, { ref: b.ref, share: b.share, booking_status: b.status, conversation_id: c.id });
  } else if (p.kind === 'subscription') {
    const s = V.byId('subscriptions', p.ref_id);
    db.subscriptions.filter((x) => x.owner_id === s.owner_id && x.id !== s.id && x.status === 'active').forEach((x) => { x.status = 'replaced'; });
    s.status = 'active';
  } else if (p.kind === 'photo') {
    const j = V.byId('photo_jobs', p.ref_id); j.status = 'scheduled';
  } else if (p.kind === 'listing' || p.kind === 'featured') {
    Object.assign(out, W.onPaymentConfirmed(p, control.reviewOn));
  }
  save();
  return out;
};

const paidSummary = (p) => {
  const out = { ok: true, status: p.status, amount: p.amount, kind: p.kind };
  if (p.kind === 'commission') { const b = V.byId('bookings', p.ref_id); if (b) Object.assign(out, { ref: b.ref, share: b.share, booking_status: b.status, conversation_id: (db.conversations.find((c) => c.booking_id === b.id) || {}).id || null }); }
  if (p.kind === 'listing' || p.kind === 'featured') { const l = V.byId('listings', p.ref_id); if (l) Object.assign(out, { listing_id: l.id, listing_status: l.status, paid_until: l.paid_until, featured_until: l.featured_until, with_featured: !!p.with_featured }); }
  return out;
};

const payable = (ctx) => {
  const p = found(V.byId('payments', ctx.params.id));
  if (p.user_id && (!ctx.user || ctx.user.id !== p.user_id)) fail(403, ERR.forbidden);
  return p;
};

// sandbox: marks the payment paid. With Tap: opens a charge and returns Tap's payment page to redirect to.
on('POST', '/api/payments/:id/confirm', async (ctx) => {
  const p = payable(ctx);
  if (p.status === 'paid') return paidSummary(p);
  need(p.status === 'pending', 'هذه العملية لم تعد متاحة للدفع');
  if (p.kind === 'commission') { expireStaleBookings(); const bk = V.byId('bookings', p.ref_id); need(bk && bk.status === 'awaiting_payment', bk && bk.status === 'expired' ? 'انتهت مهلة الدفع لهذا الطلب' : 'الدفع يتاح بعد موافقة المؤجر'); }
  if (+p.amount === 0) return applyPaid(p);
  if (!PAY.enabled()) {
    // no working gateway key on the live server: refuse instead of marking the payment as paid
    if (!PAY.sandboxAllowed()) { console.error('payment refused: no payment gateway configured —', PAY.status().issues.join(' | ')); fail(503, 'الدفع غير متاح الآن — جرّب بعد شوي', { error: 'payments_off' }); }
    return applyPaid(p);
  }
  const payer = ctx.user || (p.kind === 'commission' && V.byId('bookings', p.ref_id)) || null;
  try {
    const url = await PAY.startCharge(p, payer && { name: payer.name, email: payer.email }, ctx.origin);
    save();
    return { ok: true, status: 'redirect', redirect: url };
  } catch (e) {
    console.error('payment gateway: charge failed', PAY.provider(), p.id, e.message);
    // keep the gateway's reason for the control panel (customers only see a short message)
    if (!db.settings) db.settings = {};
    db.settings.last_pay_error = { at: now(), provider: PAY.provider(), mode: PAY.mode(), kind: p.kind, amount: p.amount, status: e.status || null, message: String(e.message || e).slice(0, 300) };
    save();
    // in test mode the gateway's reason is shown, so setup mistakes (like a wrong key) are visible right away
    fail(502, 'تعذّر فتح صفحة الدفع الآن — جرّب بعد شوي' + (PAY.mode() === 'test' ? ` (${String(e.message).slice(0, 120)})` : ''), { error: 'gateway' });
  }
});

// back from Tap's page (or polled by the return page): Tap decides whether it's paid
on('POST', '/api/payments/:id/verify', async (ctx) => {
  const p = payable(ctx);
  if (p.status === 'paid' || !PAY.enabled()) return paidSummary(p);
  let r;
  try { r = await PAY.checkCharge(p, ctx.body.tap_id || ctx.body.ext_id); } catch (e) { fail(502, 'تعذّر التحقق من الدفع الآن — جرّب بعد شوي', { error: 'gateway' }); }
  if (r.mismatch) { console.error('payment gateway: charge does not match payment', p.id, p.ext_id); save(); fail(409, 'العملية ما تطابق الطلب', { error: 'mismatch' }); }
  if (r.paid && p.status === 'pending') return applyPaid(p);
  save();
  return { ...paidSummary(p), status: r.paid ? p.status : 'unpaid', gateway_status: r.status, pending: !!r.pending };
});

// gateway server-to-server notices: never trusted on their own — the charge/invoice is fetched again
const gatewayNotice = (name) => async (ctx) => {
  const p = PAY.findByExternal(db.payments, name, ctx.body);
  if (!p || p.status !== 'pending' || PAY.provider() !== name) return { ok: true };
  try { const r = await PAY.checkCharge(p); if (r.paid) applyPaid(p); else save(); } catch (e) { console.error('payment gateway: notice check failed', name, p.id, e.message); }
  return { ok: true };
};
on('POST', '/api/payments/tap/webhook', gatewayNotice('tap'));
on('POST', '/api/payments/moyasar/webhook', gatewayNotice('moyasar'));

on('GET', '/api/bookings/:ref', (ctx) => {
  expireStaleBookings();
  const b = found(db.bookings.find((x) => x.ref === decodeURIComponent(ctx.params.ref)));
  if (b.user_id && (!ctx.user || (ctx.user.id !== b.user_id && ctx.user.id !== b.owner_id && ctx.user.role !== 'admin'))) fail(403, ERR.forbidden);
  return V.bookingView(b);
});

on('GET', '/api/my/bookings', (ctx) => {
  const u = requireUser(ctx);
  expireStaleBookings();
  return { bookings: db.bookings.filter((b) => b.user_id === u.id && b.status !== 'pending_payment').sort((a, b) => b.id - a.id).map(V.bookingView) };
});

// ---------- conversations & notifications ----------
on('GET', '/api/conversations', (ctx) => {
  const u = requireUser(ctx);
  const list = db.conversations.filter((c) => c.user_a === u.id || c.user_b === u.id).map((c) => V.conversationView(c, u))
    .sort((a, b) => parseTs(b.last_message_at) - parseTs(a.last_message_at));
  return { conversations: list, suspended_until: isSuspended(u) ? u.suspended_until : null };
});

on('GET', '/api/conversations/:id', (ctx) => {
  const u = requireUser(ctx);
  const c = found(V.byId('conversations', ctx.params.id));
  if (c.user_a !== u.id && c.user_b !== u.id && u.role !== 'admin') fail(403, ERR.forbidden);
  const view = V.conversationView(c, u);
  const messages = db.messages.filter((m) => m.conversation_id === c.id).map((m) => ({ ...m, sender_name: (V.byId('users', m.sender_id) || {}).name }));
  db.messages.forEach((m) => { if (m.conversation_id === c.id && m.sender_id !== u.id && !m.read_at) m.read_at = now(); });
  db.notifications.forEach((n) => { if (n.user_id === u.id && n.ref_table === 'conversations' && n.ref_id === c.id && !n.read_at) n.read_at = now(); });
  save();
  return { conversation: view, messages, closed_notice: view.open ? null : CLOSED, suspended_until: isSuspended(u) ? u.suspended_until : null };
});

on('POST', '/api/conversations', (ctx) => {
  const u = requireUser(ctx);
  const b = ctx.body;
  let other, link;
  if (b.booking_id) {
    const bk = found(V.byId('bookings', b.booking_id));
    need([bk.user_id, bk.owner_id].includes(u.id), ERR.forbidden, 403);
    need(bk.user_id, 'هذا الحجز تم كزائر — لا يمكن المراسلة');
    if (!['approved', 'moved_in'].includes(bk.status) && u.role !== 'admin') fail(403, CLOSED, { error: 'chat_closed' });
    other = u.id === bk.owner_id ? bk.user_id : bk.owner_id;
    link = { booking_id: bk.id, listing_id: bk.listing_id };
  } else if (b.listing_id) {
    if (u.role !== 'admin') fail(403, CLOSED, { error: 'chat_closed' });
    const l = found(V.byId('listings', b.listing_id));
    other = l.owner_id; link = { listing_id: l.id };
  } else if (b.request_id) {
    if (u.role !== 'admin') fail(403, 'طلبات السكن خاصة — فريق المنصة يتواصل مع صاحب الطلب.', { error: 'forbidden' });
    const r = found(V.byId('requests', b.request_id));
    need(r.user_id, 'صاحب الطلب ليس لديه حساب');
    other = r.user_id; link = { request_id: r.id };
  } else fail(400, 'طلب غير صالح');
  need(other !== u.id, 'لا يمكنك مراسلة نفسك');
  const c = findOrCreateConversation(u.id, other, link);
  if (!db.messages.some((m) => m.conversation_id === c.id) && b.message) postMessage(c, u, b.message);
  save();
  return { conversation_id: c.id };
});

on('POST', '/api/conversations/:id/messages', (ctx) => {
  const u = requireUser(ctx);
  const c = found(V.byId('conversations', ctx.params.id));
  if (c.user_a !== u.id && c.user_b !== u.id) fail(403, ERR.forbidden);
  const text = String(ctx.body.message || '').trim();
  need(text.length >= 1, 'اكتب رسالتك');
  return postMessage(c, u, text);
});

const counts = (u) => {
  const unread = db.notifications.filter((n) => n.user_id === u.id && !n.read_at).length;
  const convIds = new Set(db.conversations.filter((c) => c.user_a === u.id || c.user_b === u.id).map((c) => c.id));
  const unreadMessages = db.messages.filter((m) => convIds.has(m.conversation_id) && m.sender_id !== u.id && !m.read_at).length;
  return { unread, unread_messages: unreadMessages };
};

on('GET', '/api/notifications', (ctx) => {
  const u = requireUser(ctx);
  const list = db.notifications.filter((n) => n.user_id === u.id).sort((a, b) => (a.read_at ? 1 : 0) - (b.read_at ? 1 : 0) || parseTs(b.created_at) - parseTs(a.created_at) || b.id - a.id);
  return { notifications: list.slice(0, 100), ...counts(u) };
});
on('GET', '/api/notifications/count', (ctx) => counts(requireUser(ctx)));
on('POST', '/api/notifications/read', (ctx) => {
  const u = requireUser(ctx);
  const ids = Array.isArray(ctx.body.ids) ? ctx.body.ids.map(Number) : null;
  db.notifications.forEach((n) => { if (n.user_id === u.id && !n.read_at && (!ids || ids.includes(n.id))) n.read_at = now(); });
  save();
  return { ok: true, ...counts(u) };
});

// ---------- users ----------
on('GET', '/api/users/:id/profile', (ctx) => V.profileView(found(V.byId('users', ctx.params.id)), ctx.user));

on('GET', '/api/my/referral', (ctx) => {
  const u = requireUser(ctx);
  if (!u.referral_code) { u.referral_code = 'RS' + crypto.randomBytes(3).toString('hex').toUpperCase(); save(); }
  return { code: u.referral_code, link: `${ctx.origin}/register?ref=${u.referral_code}`, reward: 'إعلان مجاني عند تسجيل مالك جديد عبر رابطك (يُفعَّل مع بوابة الدفع)', referred: db.users.filter((x) => x.referred_by === u.referral_code).length };
});

// ---------- requests ----------
// housing requests are private: only the platform team (control panel / admin) sees them
on('GET', '/api/requests', (ctx) => {
  if (!ctx.user || ctx.user.role !== 'admin') return { count: 0, requests: [], private: true };
  const q = ctx.query;
  let rows = db.requests.filter((r) => r.status === 'active');
  if (q.get('g')) rows = rows.filter((r) => r.gender === q.get('g'));
  if (q.get('city')) rows = rows.filter((r) => r.city === q.get('city'));
  if (q.get('room_pref')) rows = rows.filter((r) => r.room_pref === q.get('room_pref') || r.room_pref === 'أي نوع');
  rows = rows.sort((a, b) => b.id - a.id);
  const count = rows.length;
  if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
  return { count, requests: rows.map((r) => V.requestView(r, null)) };
});

on('POST', '/api/requests', (ctx) => {
  const b = ctx.body;
  need(String(b.name || '').trim(), 'اكتب اسمك');
  need(+b.budget_max > 0, 'حدّد الميزانية');
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.contact || '').trim()), 'اكتب بريدك الإلكتروني للتواصل');
  const r = scan([b.notes, b.districts, b.job].join(' '), { allowEmail: true });
  if (r.blocked) { if (ctx.user) recordAttempt(ctx.user, 'request', r); save(); fail(400, NOTICE, { error: 'blocked' }); }
  const row = insert('requests', {
    user_id: ctx.user ? ctx.user.id : null, name: String(b.name).trim(), gender: b.gender === 'f' ? 'f' : 'm', age: b.age || null, job: b.job || null,
    city: b.city || V.META.cities[0], districts: b.districts || null, budget_max: +b.budget_max, move_date: b.move_date || null,
    duration_months: b.duration_months ? +b.duration_months : null, room_pref: b.room_pref || 'أي نوع', traits: Array.isArray(b.traits) ? b.traits : [],
    notes: b.notes || null, contact: String(b.contact).trim(), status: 'active', views: 0, created_at: now(), sent: [], suggested: [],
  });
  // rooms already live that fit are sent right away; new ones follow automatically for 60 days
  W.matchRequestNow(row);
  return { id: row.id, matched: row.sent.length };
});

on('GET', '/api/requests/:id', (ctx) => {
  const r = found(V.byId('requests', ctx.params.id));
  const mine = ctx.user && (ctx.user.id === r.user_id || ctx.user.role === 'admin');
  if (!mine) fail(404, ERR.notFound);
  return V.requestView(r, ctx.user);
});

on('POST', '/api/requests/:id/messages', (ctx) => {
  const r = found(V.byId('requests', ctx.params.id));
  if (!ctx.user || ctx.user.role !== 'admin') fail(404, ERR.notFound);
  const text = String(ctx.body.message || '').trim();
  need(text.length >= 3, 'اكتب رسالتك');
  const s = scan(text);
  if (s.blocked) { if (ctx.user) recordAttempt(ctx.user, 'request_message', s); save(); fail(400, NOTICE, { error: 'blocked' }); }
  if (ctx.user && r.user_id && r.user_id !== ctx.user.id) {
    const c = findOrCreateConversation(ctx.user.id, r.user_id, { request_id: r.id });
    postMessage(c, ctx.user, text, 'request_message');
    return { ok: true, conversation_id: c.id };
  }
  const fromName = ctx.user ? ctx.user.name : String(ctx.body.from_name || '').trim();
  const fromContact = ctx.user ? ctx.user.email : String(ctx.body.from_contact || '').trim();
  need(fromName && fromContact, 'اكتب اسمك وبريدك');
  insert('request_messages', { request_id: r.id, from_name: fromName, from_contact: fromContact, message: text, created_at: now() });
  insert('outbox', { to_email: r.contact, subject: `رسالة جديدة على طلبك من ${fromName}`, link: `/requests/${r.id}`, status: 'queued', error: null, created_at: now() });
  notify(r.user_id, 'request_message', `رسالة جديدة على طلبك من ${fromName}`, text.slice(0, 120), `/requests/${r.id}`);
  return { ok: true };
});

on('PATCH', '/api/requests/:id', (ctx) => {
  const u = requireUser(ctx);
  const r = found(V.byId('requests', ctx.params.id));
  if (r.user_id !== u.id && u.role !== 'admin') fail(403, ERR.forbidden);
  if (['active', 'closed'].includes(ctx.body.status)) r.status = ctx.body.status;
  save();
  return { ok: true };
});

on('GET', '/api/my/requests', (ctx) => {
  const u = requireUser(ctx);
  return { requests: db.requests.filter((r) => r.user_id === u.id).sort((a, b) => b.id - a.id).map((r) => ({ ...V.requestView(r, u), message_count: db.request_messages.filter((m) => m.request_id === r.id).length })) };
});

// ---------- reports ----------
on('POST', '/api/reports', (ctx) => {
  const u = requireUser(ctx);
  const b = ctx.body;
  need(['listing', 'user', 'request', 'conversation', 'booking', 'other'].includes(b.target_type), 'نوع البلاغ غير صالح');
  need(b.reason, 'اختر سبب البلاغ');
  const dup = db.reports.find((r) => r.reporter_id === u.id && r.target_type === b.target_type && r.target_id === +b.target_id && ['open', 'reviewing'].includes(r.status));
  if (dup) return { ok: true, duplicate: true, id: dup.id, message: 'سبق أن أبلغت عن هذا — بلاغك قيد المراجعة' };
  const rep = insert('reports', { reporter_id: u.id, target_type: b.target_type, target_id: +b.target_id || 0, reason: b.reason, details: b.details || null, status: 'open', admin_note: null, created_at: now(), resolved_at: null });
  notify(u.id, 'report_received', 'استلمنا بلاغك', 'سيراجعه فريق الثقة والأمان خلال ٢٤ ساعة ويصلك الرد هنا.', '/notifications');
  return { ok: true, id: rep.id };
});
on('GET', '/api/my/reports', (ctx) => {
  const u = requireUser(ctx);
  return { reports: db.reports.filter((r) => r.reporter_id === u.id).sort((a, b) => b.id - a.id).map(({ reporter_id, details, ...r }) => r) };
});

// ---------- owner ----------
const ownerDashboard = (u) => {
  expireStaleBookings();
  W.sweep();
  // the tenant sees "the landlord has seen your request" once the owner opens the dashboard
  db.bookings.forEach((b) => {
    if (b.owner_id === u.id && b.status === 'pending_owner' && !b.seen_at) {
      b.seen_at = now();
      notify(b.user_id, 'booking', 'المؤجر شاف طلبك', `الطلب ${b.ref} — بانتظار قراره خلال المهلة.`, `/booking/${b.ref}`, 'bookings', b.id);
      save();
    }
  });
  const units = db.units.filter((x) => x.owner_id === u.id).sort((a, b) => a.id - b.id)
    .map((x) => ({ ...x, rooms: V.unitRooms(x.id), photos: V.unitPhotos(x.id) }));
  const listings = db.listings.filter((l) => l.owner_id === u.id && l.status !== 'deleted').sort((a, b) => b.id - a.id)
    .map(({ inquiries_count, ...l }) => ({ ...l, inquiries: inquiries_count || 0, featured: W.isFeatured(l), paid: W.isPaid(l), republish: W.republishInfo(l) }));
  const bookings = db.bookings.filter((b) => b.owner_id === u.id && b.status !== 'pending_payment').sort((a, b) => b.id - a.id).map(V.bookingView);
  const listingIds = new Set(listings.map((l) => l.id));
  const inquiries = db.inquiries.filter((i) => listingIds.has(i.listing_id)).sort((a, b) => b.id - a.id)
    .map((i) => ({ id: i.id, listing_id: i.listing_id, message: i.message, created_at: i.created_at, from_name: (V.byId('users', i.user_id) || {}).name }));
  const photoJobs = db.photo_jobs.filter((j) => j.owner_id === u.id && j.status !== 'pending_payment').sort((a, b) => b.id - a.id);
  const allRooms = units.flatMap((x) => x.rooms);
  const sub = V.subscriptionView(u.id);
  const { history, ...subscription } = sub;
  const pending = bookings.filter((b) => b.status === 'pending_owner');
  const convs = db.conversations.filter((c) => c.user_b === u.id || c.user_a === u.id);
  const unanswered = convs.filter((c) => db.messages.some((m) => m.conversation_id === c.id && m.sender_id !== u.id && !m.read_at)).length;
  const activeRoomIds = new Set(db.listings.filter((l) => l.owner_id === u.id && l.status === 'active').flatMap((l) => (l.room_id ? [l.room_id] : V.unitRooms(l.unit_id).map((r) => r.id))));
  return {
    subscription,
    units,
    listings,
    bookings,
    inquiries,
    photo_jobs: photoJobs,
    stats: {
      views: listings.reduce((n, l) => n + l.views, 0),
      inquiries: listings.reduce((n, l) => n + l.inquiries, 0),
      pending: pending.length,
      approved: bookings.filter((b) => b.status === 'approved').length,
      rooms_available: allRooms.filter((r) => r.status === 'available').length,
      rooms_reserved: allRooms.filter((r) => r.status === 'reserved').length,
      rooms_rented: allRooms.filter((r) => r.status === 'rented').length,
    },
    tasks: {
      pending: pending.map((b) => ({ id: b.id, tenant: b.tenant_name, match: b.match_pct, deadline: new Date(parseTs(b.owner_deadline)).toISOString() })),
      unanswered,
      idle_rooms: allRooms.filter((r) => r.status === 'available' && !activeRoomIds.has(r.id)).length,
      stale_rooms: 0,
      sub_expiring: null, // monthly plans were replaced by pay-per-listing
      missing_rules: units.filter((x) => !(x.house_rules || []).length).length,
      missing_photos: units.filter((x) => !x.photos.length).length,
    },
  };
};

on('GET', '/api/owner/dashboard', (ctx) => ownerDashboard(requireRole(ctx, 'owner', 'admin')));
on('GET', '/api/owner/subscription', (ctx) => V.subscriptionView(requireRole(ctx, 'owner', 'admin').id));

on('POST', '/api/owner/subscribe', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const plan = V.PLANS[ctx.body.plan];
  need(plan, 'اختر باقة');
  const period = ctx.body.period === 'year' ? 'year' : 'month';
  const current = V.subscriptionView(u.id);
  const startMs = current.sub && current.status !== 'expired' && current.sub.plan_key === plan.key ? parseTs(current.sub.ends_at) : Date.now();
  const start = new Date(startMs).toISOString().slice(0, 19).replace('T', ' ');
  const end = new Date(startMs + (period === 'year' ? 365 : 30) * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const s = insert('subscriptions', { owner_id: u.id, plan_key: plan.key, period, status: 'pending_payment', starts_at: start, ends_at: end, auto_renew: 0, created_at: now() });
  const p = insert('payments', { kind: 'subscription', user_id: u.id, amount: period === 'year' ? plan.price_year : plan.price_month, method: ctx.body.method || 'mada', provider: 'sandbox', status: 'pending', ref_table: 'subscriptions', ref_id: s.id, created_at: now() });
  return { id: s.id, payment_id: p.id, amount: p.amount };
});

on('POST', '/api/owner/subscription/cancel', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  db.subscriptions.filter((s) => s.owner_id === u.id).forEach((s) => { s.auto_renew = 0; });
  save();
  return { ok: true };
});

on('POST', '/api/owner/units', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const b = ctx.body;
  need(String(b.title || '').trim(), 'اكتب عنوان الشقة');
  need(b.district, 'اكتب الحي');
  need(+b.total_rent > 0, 'اكتب الإيجار الإجمالي');
  const rooms = Array.isArray(b.rooms) ? b.rooms : [];
  need(rooms.length, 'أضف غرفة واحدة على الأقل');
  noContact(u, 'listing', b.title, rooms.map((rm) => rm && rm.name).filter(Boolean));
  const r = scan(b.about || '');
  if (r.blocked) { recordAttempt(u, 'listing', r); save(); fail(400, NOTICE, { error: 'blocked' }); }
  const geo = b.lat != null ? { lat: +b.lat, lng: +b.lng, geo_source: b.geo_source || 'manual' } : V.geocodeDistrict(b.city, b.district);
  const unit = insert('units', {
    owner_id: u.id, title: String(b.title).trim(), gender: b.gender === 'f' ? 'f' : 'm', city: b.city, district: b.district,
    ...geo, bedrooms: +b.bedrooms || rooms.length, bathrooms: +b.bathrooms || 1, total_rent: +b.total_rent, size_m2: b.size_m2 || null,
    amenities: Array.isArray(b.amenities) ? b.amenities : [], about: b.about || '', pro_photos: 0, created_at: now(), house_rules: [],
  });
  rooms.forEach((rm, i) => insert('rooms', { unit_id: unit.id, name: rm.name || `غرفة ${i + 1}`, room_type: rm.room_type || 'غرفة مفردة', size_m2: rm.size_m2 || null, share: +rm.share || 0, private_bath: rm.private_bath ? 1 : 0, status: 'available', sort: i }));
  return { unit: { ...unit, rooms: V.unitRooms(unit.id), photos: [] } };
});

on('PATCH', '/api/owner/units/:id', (ctx) => {
  const ou = requireRole(ctx, 'owner', 'admin');
  const unit = ownedUnit(ou, ctx.params.id);
  if (Array.isArray(ctx.body.house_rules)) noContact(ou, 'listing', ctx.body.house_rules.map(String));
  if (Array.isArray(ctx.body.house_rules)) unit.house_rules = ctx.body.house_rules.map(String).filter(Boolean).slice(0, 20);
  save();
  return { ok: true };
});

on('PUT', '/api/owner/units/:id/rooms', (ctx) => {
  const unit = ownedUnit(requireRole(ctx, 'owner', 'admin'), ctx.params.id);
  const rooms = Array.isArray(ctx.body.rooms) ? ctx.body.rooms : [];
  const sum = rooms.reduce((n, r) => n + (+r.share || 0), 0);
  need(sum === unit.total_rent, `المجموع يجب أن يساوي ${unit.total_rent}`);
  rooms.forEach((r) => { const rm = V.byId('rooms', r.id); if (rm && rm.unit_id === unit.id) rm.share = +r.share; });
  save();
  return { ok: true };
});

on('PATCH', '/api/owner/rooms/:id', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const room = found(V.byId('rooms', ctx.params.id));
  ownedUnit(u, room.unit_id);
  need(['available', 'reserved', 'rented'].includes(ctx.body.status), 'حالة غير صالحة');
  room.status = ctx.body.status;
  save();
  return { ok: true };
});

on('POST', '/api/owner/listings', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const b = ctx.body;
  if (b.publish) needVerified(u);
  const unit = ownedUnit(u, b.unit_id);
  const kind = b.kind === 'apartment' ? 'apartment' : 'room';
  const rooms = V.unitRooms(unit.id);
  let roomId = null, partners = 1, joined = 0;
  if (kind === 'room') {
    roomId = +b.room_id;
    need(rooms.some((r) => r.id === roomId), 'اختر الغرفة');
    need(!db.listings.some((l) => l.room_id === roomId && ['active', 'paused', 'draft', 'pending_review', 'rejected', 'awaiting_payment', 'expired'].includes(l.status)), 'هذه الغرفة لها إعلان قائم — جدّده أو عدّله من لوحة المالك');
  } else {
    partners = Math.max(1, +b.partners_needed || 1);
    if (b.owner_room_id) { const own = rooms.find((r) => r.id === +b.owner_room_id); if (own) { own.status = 'rented'; joined = 0; } }
  }
  const need_ = kind === 'room' ? 1 : partners;
  // what the owner wants in the partner / tenant (no contact details allowed in the free text)
  const partnerNote = String(b.partner_note || '').trim().slice(0, 300);
  if (partnerNote) { const r = scan(partnerNote); if (r.blocked) { recordAttempt(u, 'listing', r); save(); fail(400, NOTICE, { error: 'blocked' }); } }
  const ageFrom = Math.max(16, Math.min(90, +b.age_from || 0)) || null, ageTo = Math.max(16, Math.min(90, +b.age_to || 0)) || null;
  // pay-per-listing: an owner with a legacy plan that still has free slots publishes free until the plan ends.
  // Everyone else pays after the listing is reviewed and approved (or straight away when review is off).
  const covered = b.publish ? W.subscriptionCovers(u.id, need_) : null;
  // the owner pays when posting; the paid listing then goes live automatically and is reviewed afterwards
  const toReview = !!(b.publish && !covered && require('./pricing').paused() && u.role !== 'admin');
  const l = insert('listings', {
    owner_id: u.id, unit_id: unit.id, room_id: roomId, kind, partners_needed: partners, traits: Array.isArray(b.traits) ? b.traits.filter((t) => V.META.traits.includes(t)) : [],
    partner_note: partnerNote || null, age_from: ageFrom && ageTo ? Math.min(ageFrom, ageTo) : null, age_to: ageFrom && ageTo ? Math.max(ageFrom, ageTo) : null, available_from: b.available_from || null, status: toReview ? 'pending_review' : b.publish ? 'awaiting_payment' : 'draft', submitted_at: toReview ? now() : null,
    views: 0, published_at: null, created_at: now(), partners_joined: joined, inquiries_count: 0,
    approved_at: null, reject_reason: null, paid_until: covered || null, featured_until: null, want_featured: !!b.featured,
    min_months: Math.max(0, Math.min(24, +b.min_months || 0)) || null, bills: Array.isArray(b.bills) ? b.bills.filter((x) => W.BILLS.includes(x)) : [],
  });
  if (covered) W.activate(l, u, control.reviewOn);
  save();
  return { id: l.id, status: l.status, covered: !!covered, want_featured: l.want_featured, fee: V.META.fees.listing + (l.want_featured ? V.META.fees.featured : 0) };
});

on('PATCH', '/api/owner/listings/:id', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const l = ownedListing(u, ctx.params.id);
  const status = ctx.body.status;
  need(['active', 'paused', 'archived', 'draft'].includes(status), 'حالة غير صالحة');
  need(l.status !== 'deleted', 'هذا الإعلان محذوف');
  if (l.status === 'pending_review' && status === 'active' && !W.isPaid(l)) fail(402, `ادفع ${V.META.fees.listing} ر.س وينتشر إعلانك مباشرة`, { error: 'payment_required', fee: V.META.fees.listing });
  if (status === 'active' && l.status !== 'active') {
    if (l.status === 'rejected') fail(409, 'هذا الإعلان مرفوض من فريق المنصة — عدّل بياناته وأضفه كإعلان جديد', { error: 'rejected' });
    if (!W.isPaid(l)) fail(402, (V.META.fees.listing ? `مدة الإعلان غير مدفوعة — انشره بـ ${V.META.fees.listing} ر.س لمدة ${V.META.fees.listing_days} يوم` : 'اضغط «انشر مجاناً» من لوحة المالك لينتشر الإعلان'), { error: 'payment_required', fee: V.META.fees.listing });
    if (l.status === 'rejected') l.approved_at = null;
    const next = W.activate(l, u, control.reviewOn);
    save();
    return { ok: true, status: next };
  }
  l.status = status;
  save();
  return { ok: true, status };
});

on('POST', '/api/owner/bookings/:id/decide', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  expireStaleBookings();
  const b = found(V.byId('bookings', ctx.params.id));
  if (b.owner_id !== u.id && u.role !== 'admin') fail(403, ERR.forbidden);
  if (b.status !== 'pending_owner') fail(409, 'تم البت في هذا الطلب مسبقاً');
  const approve = ctx.body.decision === 'approve';
  const room = V.byId('rooms', b.room_id);
  const oldPaid = b.payment_id && (V.byId('payments', b.payment_id) || {}).status === 'paid';   // booked under the old pay-first flow
  b.decided_at = now();
  if (approve && oldPaid) {
    b.status = 'approved';
    if (room) room.status = 'rented';
    const l = V.byId('listings', b.listing_id);
    if (l.kind === 'apartment') l.partners_joined = Math.min(l.partners_needed, l.partners_joined + 1);
    findOrCreateConversation(b.user_id, b.owner_id, { booking_id: b.id, listing_id: b.listing_id });
    notify(b.user_id, 'booking', 'وافق المؤجر على طلبك 🎉', `الطلب ${b.ref} — المحادثة مع المؤجر مفتوحة الآن.`, `/booking/${b.ref}`, 'bookings', b.id);
  } else if (approve) {
    // approving = the owner confirms the room is really free; it is held for the tenant while they pay
    if (!room || room.status !== 'available') fail(409, 'الغرفة مو متاحة حالياً (محجوزة لمستأجر ثاني بانتظار الدفع أو مؤجرة) — حدّث حالة الغرفة أولاً', { error: 'room_unavailable' });
    room.status = 'reserved';
    const hours = V.META.fees.payHours || 24;
    const pay = insert('payments', { kind: 'commission', user_id: b.user_id, amount: V.META.fees.commission, method: 'mada', provider: 'sandbox', status: 'pending', ref_table: 'bookings', ref_id: b.id, created_at: now() });
    b.payment_id = pay.id; b.status = 'awaiting_payment'; b.pay_deadline = addHours(hours);
    // free commission (payments paused / free launch): the booking is confirmed straight away and the chat opens
    if (+pay.amount === 0) { pay.provider = 'free'; pay.method = 'free'; const r = applyPaid(pay); return { ok: true, status: r.booking_status || 'approved', conversation_id: r.conversation_id || null, free: true }; }
    notify(b.user_id, 'booking', 'وافق المؤجر — الغرفة متاحة ✓', `ادفع عمولة الحجز ${V.META.fees.commission} ر.س خلال ${hours} ساعة لتأكيد الحجز وفتح المحادثة مع المؤجر.`, `/booking/${b.ref}`, 'bookings', b.id);
  } else {
    b.status = 'declined';
    releaseRoom(b);
    if (oldPaid) refund(b.payment_id);
    notify(b.user_id, 'booking', 'المؤجر اعتذر عن طلبك', `الطلب ${b.ref}${oldPaid ? ' — تم استرجاع العمولة كاملة.' : ' — ما دفعت شي. شوف غرف ثانية تناسبك.'}`, `/booking/${b.ref}`, 'bookings', b.id);
  }
  save();
  return { ok: true, status: b.status, pay_deadline: b.pay_deadline || null };
});

on('POST', '/api/owner/photo-jobs', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  if (V.META.fees.photo_soon) fail(503, 'خدمة التصوير قريباً', { error: 'coming_soon' });
  const b = ctx.body;
  need(b.date, 'اختر التاريخ');
  need(b.slot, 'اختر الفترة');
  const unit = b.unit_id ? ownedUnit(u, b.unit_id) : null;
  const j = insert('photo_jobs', { owner_id: u.id, unit_id: unit ? unit.id : null, city: unit ? unit.city : b.city, district: unit ? unit.district : b.district || null, scheduled_date: b.date, slot: b.slot, notes: b.notes || null, status: 'pending_payment', created_at: now() });
  const p = insert('payments', { kind: 'photo', user_id: u.id, amount: V.META.fees.photo, method: b.method || 'mada', provider: 'sandbox', status: 'pending', ref_table: 'photo_jobs', ref_id: j.id, created_at: now() });
  return { id: j.id, payment_id: p.id, amount: p.amount };
});

on('POST', '/api/owner/units/:id/photos', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const unit = ownedUnit(u, ctx.params.id);
  const files = parseMultipart(ctx.raw, ctx.req.headers['content-type']).filter((p) => p.filename && /^image\//.test(p.type || ''));
  need(files.length, 'اختر ملفات صور');
  const existing = V.unitPhotos(unit.id).length;
  need(existing + files.length <= 15, 'الحد الأقصى ١٥ صورة');
  fs.mkdirSync(UPLOADS, { recursive: true });
  const photos = files.map((f, i) => {
    const ext = ({ 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' })[f.type] || '.jpg';
    const name = `${unit.id}-${Date.now()}-${i}${ext}`;
    fs.writeFileSync(path.join(UPLOADS, name), f.data);
    return insert('photos', { unit_id: unit.id, room_id: null, url: `/uploads/${name}`, is_cover: existing === 0 && i === 0 ? 1 : 0, created_at: now() });
  });
  return { photos: photos.map((p) => ({ ...p, is_cover: !!p.is_cover })) };
});

on('PATCH', '/api/owner/photos/:id', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const p = found(V.byId('photos', ctx.params.id));
  ownedUnit(u, p.unit_id);
  if (ctx.body.is_cover) db.photos.forEach((x) => { if (x.unit_id === p.unit_id) x.is_cover = x.id === p.id ? 1 : 0; });
  if ('room_id' in ctx.body) p.room_id = ctx.body.room_id ? +ctx.body.room_id : null;
  save();
  return { ok: true };
});

on('DELETE', '/api/owner/photos/:id', (ctx) => {
  const u = requireRole(ctx, 'owner', 'admin');
  const p = found(V.byId('photos', ctx.params.id));
  ownedUnit(u, p.unit_id);
  db.photos.splice(db.photos.indexOf(p), 1);
  const file = path.join(UPLOADS, path.basename(p.url));
  if (fs.existsSync(file)) fs.unlinkSync(file);
  const rest = db.photos.filter((x) => x.unit_id === p.unit_id);
  if (rest.length && !rest.some((x) => x.is_cover)) rest[0].is_cover = 1;
  save();
  return { ok: true };
});

// ---------- admin ----------
on('GET', '/api/admin/overview', (ctx) => {
  requireRole(ctx, 'admin');
  const paid = db.payments.filter((p) => p.status === 'paid');
  const owners = db.users.filter((u) => u.role === 'owner' || db.listings.some((l) => l.owner_id === u.id));
  return {
    stats: {
      users: db.users.length,
      owners: owners.length,
      listings: db.listings.length,
      active: db.listings.filter((l) => l.status === 'active' && !V.listingView(l, null).is_full).length,
      full: db.listings.filter((l) => l.status === 'active' && V.listingView(l, null).is_full).length,
      bookings: db.bookings.filter((b) => b.status !== 'pending_payment').length,
      pending: db.bookings.filter((b) => b.status === 'pending_owner').length,
      revenue: paid.reduce((n, p) => n + p.amount, 0),
      refunds: db.payments.filter((p) => p.status === 'refunded').reduce((n, p) => n + p.amount, 0),
      subsActive: owners.filter((o) => ['active', 'expiring'].includes(V.subscriptionView(o.id).status)).length,
    },
    payments: db.payments.filter((p) => p.status !== 'pending').sort((a, b) => b.id - a.id).slice(0, 30).map((p) => ({ ...p, user_name: (V.byId('users', p.user_id) || {}).name || null })),
    owners: owners.map((o) => {
      const s = V.subscriptionView(o.id);
      return { id: o.id, name: o.name, email: o.email, verified: o.verified, published: db.listings.filter((l) => l.owner_id === o.id && l.status === 'active').length, plan: ['active', 'expiring'].includes(s.status) ? s.plan.key : null };
    }),
    photo_jobs: db.photo_jobs.filter((j) => j.status !== 'pending_payment').sort((a, b) => b.id - a.id).map((j) => ({ ...j, owner_name: (V.byId('users', j.owner_id) || {}).name })),
    payment_mode: V.META.payment_mode,
  };
});

on('GET', '/api/admin/trust', (ctx) => {
  requireRole(ctx, 'admin');
  const reports = db.reports.slice().sort((a, b) => b.id - a.id).map((r) => { const u = V.byId('users', r.reporter_id) || {}; return { ...r, reporter_name: u.name || null, reporter_email: u.email || null }; });
  const suspended = db.users.filter(isSuspended).map((u) => ({ id: u.id, name: u.name, email: u.email, suspended_until: u.suspended_until, suspend_reason: u.suspend_reason }));
  const outbox = db.outbox.slice().sort((a, b) => b.id - a.id);
  return { reports, suspended, outbox, counts: { open_reports: db.reports.filter((r) => r.status === 'open').length, queued_mails: outbox.filter((m) => m.status === 'queued').length, failed_mails: outbox.filter((m) => m.status === 'failed').length }, mail_provider: 'none' };
});

on('GET', '/api/admin/blocked', (ctx) => {
  requireRole(ctx, 'admin');
  const attempts = db.blocked.slice().sort((a, b) => b.id - a.id).slice(0, 50).map((a) => { const u = V.byId('users', a.user_id) || {}; return { ...a, name: u.name, email: u.email, role: u.role }; });
  const tally = {};
  db.blocked.forEach((a) => { tally[a.user_id] = (tally[a.user_id] || 0) + 1; });
  const repeat = Object.entries(tally).filter(([, n]) => n >= 2).map(([id, n]) => { const u = V.byId('users', id) || {}; return { user_id: +id, name: u.name, email: u.email, n }; });
  return { attempts, repeat_offenders: repeat };
});

on('PATCH', '/api/admin/users/:id', (ctx) => {
  requireRole(ctx, 'admin');
  const u = found(V.byId('users', ctx.params.id));
  if ('verified' in ctx.body) u.verified = ctx.body.verified ? 1 : 0;
  save();
  return { ok: true };
});

on('PATCH', '/api/admin/users/:id/suspension', (ctx) => {
  requireRole(ctx, 'admin');
  const u = found(V.byId('users', ctx.params.id));
  if (ctx.body.lift) {
    u.suspended_until = null; u.suspend_reason = null;
    notify(u.id, 'suspension', 'تم رفع تعليق المراسلة', 'نذكّرك: كل التواصل يتم داخل المنصة فقط.', '/messages');
  }
  save();
  return { ok: true };
});

on('PATCH', '/api/admin/reports/:id', (ctx) => {
  requireRole(ctx, 'admin');
  const r = found(V.byId('reports', ctx.params.id));
  need(['open', 'reviewing', 'resolved', 'dismissed'].includes(ctx.body.status), 'حالة غير صالحة');
  r.status = ctx.body.status;
  if (ctx.body.admin_note) r.admin_note = ctx.body.admin_note;
  if (['resolved', 'dismissed'].includes(r.status)) {
    r.resolved_at = now();
    notify(r.reporter_id, 'report_update', r.status === 'resolved' ? 'تمت معالجة بلاغك' : 'تمت مراجعة بلاغك', r.admin_note || 'شكراً لمساعدتنا في إبقاء المنصة آمنة.', '/notifications');
  }
  save();
  return { ok: true };
});

on('PATCH', '/api/admin/photo-jobs/:id', (ctx) => {
  requireRole(ctx, 'admin');
  const j = found(V.byId('photo_jobs', ctx.params.id));
  need(['scheduled', 'done', 'cancelled'].includes(ctx.body.status), 'حالة غير صالحة');
  j.status = ctx.body.status;
  if (j.status === 'done' && j.unit_id) { const unit = V.byId('units', j.unit_id); if (unit) unit.pro_photos = 1; }
  if (j.status === 'cancelled') { const p = db.payments.find((x) => x.ref_table === 'photo_jobs' && x.ref_id === j.id); if (p) refund(p.id); }
  save();
  return { ok: true };
});

on('POST', '/api/admin/outbox/:id/retry', (ctx) => {
  requireRole(ctx, 'admin');
  const m = found(V.byId('outbox', ctx.params.id));
  m.status = 'queued'; m.error = null;
  save();
  return { ok: true };
});

// ---------- geo ----------
on('GET', '/api/geo/metro', () => V.METRO);

on('GET', '/api/geo/search', (ctx) => {
  const q = String(ctx.query.get('q') || '').trim();
  const city = ctx.query.get('city');
  if (q.length < 2) return { results: [] };
  const strip = (s) => s.replace(/^(حي|ال)\s*/g, '').replace(/[أإآ]/g, 'ا');
  const needle = strip(q);
  const seen = new Set();
  const results = [];
  db.units.filter((u) => u.lat != null && (!city || u.city === city)).forEach((u) => {
    if (strip(u.district).includes(needle) && !seen.has(u.district)) { seen.add(u.district); results.push({ name: `${u.district}, ${u.city}, السعودية`, ...V.approx(u), type: 'suburb' }); }
  });
  if (!city || city === 'الرياض') V.METRO.stations.forEach((s) => {
    if (strip(s.name_ar).includes(needle) || s.name_en.toLowerCase().includes(q.toLowerCase())) results.push({ name: `محطة ${s.name_ar}, الرياض, السعودية`, lat: s.lat, lng: s.lng, type: 'station' });
  });
  return { results: results.slice(0, 8) };
});

on('GET', '/api/geo/travel', (ctx) => {
  const [lat, lng] = String(ctx.query.get('from') || '').split(',').map(Number);
  const mode = ctx.query.get('mode') === 'transit' ? 'transit' : 'driving';
  const ids = String(ctx.query.get('ids') || '').split(',').filter(Boolean).map(Number).slice(0, 25);
  const travel = {};
  ids.forEach((id) => {
    const l = V.byId('listings', id);
    const unit = l && V.byId('units', l.unit_id);
    if (!unit || unit.lat == null || Number.isNaN(lat)) return;
    const km = V.round1(V.haversine({ lat, lng }, unit) * 1.5);
    travel[id] = { minutes: Math.max(3, Math.round(mode === 'transit' ? km * 2.2 + 8 : km * 1.1 + 2)), km };
  });
  return { travel, provider: 'estimate', mode };
});

control.register(on, { fail, need, found });
VF.register(on, { fail, need, requireUser });
W.register(on, { fail, need, found, requireUser, requireRole, ownedListing, ownedUnit, reviewOn: control.reviewOn, expireStaleBookings });

const handle = (ctx) => {
  for (const r of routes) {
    if (r.method !== ctx.method) continue;
    const m = ctx.path.match(r.re);
    if (m) { ctx.params = m.groups || {}; return r.handler(ctx); }
  }
  fail(404, ERR.notFound, { error: 'not_found' });
};

module.exports = { handle, HttpError };
