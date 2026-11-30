// Features brought over from Wesal: pay-per-listing (30 days), featured listings (7 days),
// mutual reviews after move-in, top-landlord badge, "alert me to new rooms", listing video,
// minimum stay / bills, and "the landlord has seen your request".
const fs = require('fs');
const path = require('path');
const { db, save, insert, now, parseTs, STATE } = require('./db');
const V = require('./views');
const { scan, notify, recordAttempt, NOTICE } = require('./guard');

const UPLOADS = path.join(STATE, 'uploads');
const DAY = 864e5;
const ALERT_DAYS = 30;
const MAX_VIDEO_MB = 25;
const BILLS = ['الكهرباء', 'الماء', 'الإنترنت', 'الغاز'];

const fees = () => V.META.fees;
const ts = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const msOf = (s) => (s ? parseTs(s) : 0);

const ensure = () => {
  for (const t of ['reviews', 'alerts']) if (!Array.isArray(db[t])) db[t] = [];
};

// one-time: listings that existed before pay-per-listing keep running for 30 more days
const migrate = () => {
  ensure();
  let changed = false;
  const grace = ts(Date.now() + 30 * DAY);
  for (const l of db.listings) {
    if (l.paid_until === undefined) {
      l.paid_until = ['active', 'paused', 'pending_review', 'full'].includes(l.status) ? grace : null;
      changed = true;
    }
  }
  if (changed) save();
};

const isPaid = (l) => msOf(l.paid_until) > Date.now();
const isFeatured = (l) => l.status === 'active' && msOf(l.featured_until) > Date.now();

// listings whose 30 days ran out stop showing
const sweep = () => {
  const t = Date.now();
  let changed = false;
  for (const l of db.listings) {
    if (l.status === 'active' && l.paid_until && msOf(l.paid_until) <= t) {
      l.status = 'expired';
      changed = true;
      notify(l.owner_id, 'listing', 'انتهت مدة إعلانك', `مرّت ${fees().listing_days} يوم على نشر الإعلان. جدّده من لوحة المالك ليرجع يظهر للمستأجرين.`, '/dashboard/listings', 'listings', l.id);
    }
  }
  for (const a of db.alerts || []) if (a.active && msOf(a.expires_at) <= t) { a.active = false; changed = true; }
  // reminders: a booking request the owner hasn't answered with 12 hours left, and a listing with 3 days left
  for (const b of db.bookings) {
    if (b.status !== 'pending_owner' || b.reminded_at || !b.owner_deadline) continue;
    const left = msOf(b.owner_deadline) - t;
    if (left > 0 && left <= 12 * 3600e3) {
      b.reminded_at = now(); changed = true;
      notify(b.owner_id, 'booking', `باقي أقل من ١٢ ساعة على طلب ${b.name}`, 'أكّد إن الغرفة متاحة ووافق، أو اعتذر — لو ما رديت قبل نهاية المهلة يلغى الطلب.', '/dashboard/bookings', 'bookings', b.id);
    }
  }
  // the tenant was approved but hasn't paid yet: remind once with 6 hours left
  for (const b of db.bookings) {
    if (b.status !== 'awaiting_payment' || b.pay_reminded_at || !b.pay_deadline) continue;
    const left = msOf(b.pay_deadline) - t;
    if (left > 0 && left <= 6 * 3600e3) {
      b.pay_reminded_at = now(); changed = true;
      notify(b.user_id, 'booking', 'باقي أقل من ٦ ساعات لتأكيد حجزك', `ادفع العمولة ${fees().commission} ر.س قبل نهاية المهلة، وإلا ترجع الغرفة متاحة للباقين.`, `/booking/${b.ref}`, 'bookings', b.id);
    }
  }
  for (const l of db.listings) {
    if (l.status !== 'active' || !l.paid_until || l.expiry_reminded_for === l.paid_until) continue;
    const left = msOf(l.paid_until) - t;
    if (left > 0 && left <= 3 * DAY) {
      l.expiry_reminded_for = l.paid_until; changed = true;
      notify(l.owner_id, 'listing', 'إعلانك ينتهي خلال ٣ أيام', `جدّده من لوحة المالك (${fees().listing ? fees().listing + ' ر.س' : 'مجاناً'} لمدة ${fees().listing_days} يوم) عشان يبقى ظاهر.`, '/dashboard/listings', 'listings', l.id);
    }
  }
  if (changed) save();
};

// legacy subscriptions: an owner who still has an active plan with free room slots publishes without paying
const subscriptionCovers = (ownerId, extra) => {
  const s = V.subscriptionView(ownerId);
  if (!s.sub || !['active', 'expiring'].includes(s.status)) return null;
  return s.used + extra <= s.roomLimit ? s.sub.ends_at : null;
};

const refundPayment = (p) => require('./pay').refund(p);
const lastPayment = (listingId, kind) => db.payments.filter((p) => p.ref_table === 'listings' && p.ref_id === listingId && p.kind === kind && p.status === 'paid').sort((a, b) => b.id - a.id)[0];

// ---------- owner stats: rating, response rate/time, top landlord ----------
const ratingOf = (userId) => {
  const rs = (db.reviews || []).filter((r) => r.to_id === userId && !r.hidden);
  if (!rs.length) return { rating: null, rating_count: 0 };
  return { rating: Math.round((rs.reduce((n, r) => n + r.rating, 0) / rs.length) * 10) / 10, rating_count: rs.length };
};

let statsCache = { at: 0, map: new Map() };
const ownerStats = (ownerId) => {
  if (Date.now() - statsCache.at > 15e3) statsCache = { at: Date.now(), map: new Map() };
  if (statsCache.map.has(ownerId)) return statsCache.map.get(ownerId);
  const decided = db.bookings.filter((b) => b.owner_id === ownerId && b.decided_at && b.owner_deadline);
  const hours = decided.map((b) => (parseTs(b.decided_at) - (parseTs(b.owner_deadline) - fees().approvalHours * 3600e3)) / 3600e3).filter((h) => h >= 0).sort((a, b) => a - b);
  const inTime = hours.filter((h) => h <= fees().approvalHours).length;
  const response_rate = hours.length ? Math.round((inTime / hours.length) * 100) : null;
  const median = hours.length ? hours[Math.floor(hours.length / 2)] : null;
  const response_time = median == null ? null : median < 1 ? 'خلال ساعة' : median < 6 ? 'خلال ساعات' : median < 24 ? 'خلال يوم' : 'خلال يومين';
  const r = ratingOf(ownerId);
  const top_host = r.rating_count >= 3 && r.rating >= 4.5 && (response_rate == null || response_rate >= 90);
  const out = { ...r, response_rate, response_time, top_host };
  statsCache.map.set(ownerId, out);
  return out;
};

// extra fields added to every listing view
const listingExtra = (l, unit) => {
  const s = ownerStats(l.owner_id);
  return {
    featured: isFeatured(l),
    featured_until: l.featured_until || null,
    paid_until: l.paid_until || null,
    min_months: l.min_months || null,
    bills: Array.isArray(l.bills) ? l.bills : [],
    video: unit && unit.video ? unit.video.url : null,
    host_rating: s.rating,
    host_rating_count: s.rating_count,
    host_response_time: s.response_time,
    top_host: s.top_host,
  };
};

// ---------- alerts ----------
const matches = (a, view) => (!a.city || a.city === view.city) && (!a.g || a.g === view.g) && (!a.kind || a.kind === view.kind) && (!a.max || view.price <= a.max);

const listingWentLive = (l) => {
  ensure();
  let view;
  try { view = V.listingView(l, null); } catch { return; }
  if (view.is_full) return;
  const t = Date.now();
  for (const a of db.alerts) {
    if (!a.active || msOf(a.expires_at) <= t || a.user_id === l.owner_id) continue;
    a.sent = a.sent || [];
    if (a.sent.includes(l.id) || !matches(a, view)) continue;
    a.sent.push(l.id);
    const where = `${view.area}، ${view.city}`;
    notify(a.user_id, 'alert', 'غرفة جديدة تناسب طلبك', `${view.kind === 'apartment' ? 'شقة' : view.room} في ${where} · ${view.price} ر.س شهرياً`, `/listing/${l.id}`, 'listings', l.id);
    const u = V.byId('users', a.user_id);
    if (u && u.email) insert('outbox', { to_email: u.email, subject: `غرفة جديدة تناسب طلبك في ${where}`, link: `/listing/${l.id}`, status: 'queued', error: null, created_at: now() });
  }
  for (const r of db.requests) if (r.user_id !== l.owner_id && requestFits(r, view)) tellRequester(r, l, view, 'match');
  save();
};

// ---------- housing requests (private; matched automatically, recommended from the control panel) ----------
const REQUEST_DAYS = 60;
const requestFits = (r, view) => {
  if (r.status !== 'active' || view.is_full) return false;
  if (r.created_at && Date.now() - parseTs(r.created_at) > REQUEST_DAYS * DAY) return false;
  if (r.gender && r.gender !== view.g) return false;
  if (r.city && r.city !== view.city) return false;
  if (r.budget_max && view.price > r.budget_max) return false;
  const pref = r.room_pref || 'أي نوع';
  if (pref === 'شقة كاملة مع شركاء') return view.kind === 'apartment';
  if (pref === 'غرفة مفردة' || pref === 'غرفة ماستر') return view.kind === 'apartment' || view.room === pref;
  return true;
};
const tellRequester = (r, l, view, why) => {
  r.sent = r.sent || [];
  if (r.sent.includes(l.id)) return false;
  r.sent.push(l.id);
  const what = `${view.kind === 'apartment' ? 'شقة مع شركاء' : view.room} في ${view.area}، ${view.city} · ${view.price} ر.س شهرياً`;
  if (r.user_id) notify(r.user_id, 'alert', why === 'suggested' ? 'رشّحنا لك سكن يناسب طلبك' : 'نزل سكن يناسب طلبك', what, `/listing/${l.id}`, 'listings', l.id);
  if (r.contact) insert('outbox', { to_email: r.contact, subject: `${why === 'suggested' ? 'رشّحنا لك' : 'سكن جديد يناسب طلبك'}: ${what}`, link: `/listing/${l.id}`, status: 'queued', error: null, created_at: now() });
  return true;
};
const matchRequestNow = (r) => {
  for (const l of db.listings) {
    if (l.status !== 'active' || l.owner_id === r.user_id) continue;
    let view; try { view = V.listingView(l, null); } catch { continue; }
    if (requestFits(r, view)) tellRequester(r, l, view, 'match');
  }
  save();
};
const matchesForRequest = (r) => db.listings.filter((l) => l.status === 'active').map((l) => { try { return { l, view: V.listingView(l, null) }; } catch { return null; } })
  .filter((x) => x && !x.view.is_full && (!r.gender || r.gender === x.view.g) && (!r.city || r.city === x.view.city))
  .sort((a, b) => (requestFits(r, b.view) - requestFits(r, a.view)) || a.view.price - b.view.price).slice(0, 12)
  .map(({ l, view }) => ({ id: l.id, title: view.unit_title, area: view.area, city: view.city, kind: view.kind, room: view.room, price: view.price, fits: requestFits(r, view), sent: (r.sent || []).includes(l.id), suggested: (r.suggested || []).some((s) => s.listing_id === l.id) }));

// make a listing visible (or send it to review) after its 30 days are paid for
// a paid listing goes live straight away (approved automatically); the platform team reviews it afterwards
// and can still take it down — with the fee refunded — if something is wrong.
const activate = (l, viewer, reviewOn) => {
  l.status = 'active';
  if (!l.published_at) l.published_at = now();
  if (!l.approved_at) {
    l.approved_at = now(); l.auto_approved = true; l.reject_reason = null;
    if (reviewOn() && (!viewer || viewer.role !== 'admin')) { l.review_pending = true; l.submitted_at = now(); }
  }
  listingWentLive(l);
  return l.status;
};

const onPaymentConfirmed = (p, reviewOn) => {
  const l = V.byId('listings', p.ref_id);
  if (!l) return {};
  if (p.kind === 'listing') {
    const from = Math.max(Date.now(), msOf(l.paid_until));
    l.paid_until = ts(from + fees().listing_days * DAY);
    const owner = V.byId('users', l.owner_id);
    const status = activate(l, owner, reviewOn);
    // the optional featured add-on is paid together with the listing package
    if (p.with_featured) {
      const f0 = Math.max(Date.now(), msOf(l.featured_until));
      l.featured_until = ts(f0 + fees().featured_days * DAY);
    }
    return { listing_id: l.id, listing_status: status, paid_until: l.paid_until, featured_until: p.with_featured ? l.featured_until : null };
  }
  if (p.kind === 'featured') {
    const from = Math.max(Date.now(), msOf(l.featured_until));
    l.featured_until = ts(from + fees().featured_days * DAY);
    return { listing_id: l.id, featured_until: l.featured_until };
  }
  return {};
};

// ---------- republish: put a room (or an apartment's rooms) back on the platform with the same details ----------
// Used when the tenant who booked and paid has left, or the listing ran out. A new listing is created from the
// old one (same unit, room, photos, partner requirements, bills…), the chosen rooms become available again,
// and any paid time still left on the old listing moves to the new one.
const listingRooms = (l) => (l.kind === 'room' ? [V.byId('rooms', l.room_id)].filter(Boolean) : db.rooms.filter((r) => r.unit_id === l.unit_id));
const republishInfo = (l) => {
  if (!l || l.republished_to || ['deleted', 'draft', 'pending_review', 'awaiting_payment', 'rejected'].includes(l.status)) return null;
  const rooms = listingRooms(l);
  const rented = rooms.filter((r) => r.status === 'rented');
  const ended = ['expired', 'archived', 'paused'].includes(l.status);
  if (!rented.length && !ended) return null;
  if (l.kind === 'room' && !rented.length && rooms[0] && rooms[0].status !== 'available') return null;
  return { rooms: rooms.map((r) => ({ id: r.id, name: r.name, status: r.status, share: r.share })), rented: rented.map((r) => r.id) };
};
const republish = (l, actor, roomIds, reviewOn) => {
  const info = republishInfo(l);
  if (!info) { const e = new Error('هذا الإعلان ما يحتاج إعادة نشر حالياً'); e.status = 409; throw e; }
  const unitRooms = listingRooms(l);
  const pick = l.kind === 'room' ? unitRooms.map((r) => r.id) : (Array.isArray(roomIds) ? roomIds.map(Number) : info.rented).filter((id) => unitRooms.some((r) => r.id === id));
  // nobody may be mid-booking on these rooms
  if (db.bookings.some((b) => pick.includes(b.room_id) && ['pending_owner', 'awaiting_payment'].includes(b.status))) { const e = new Error('فيه طلب حجز قائم على هذه الغرفة — قرّر فيه أولاً'); e.status = 409; throw e; }
  if (l.kind === 'room' && db.listings.some((x) => x.id !== l.id && x.room_id === l.room_id && ['active', 'paused', 'awaiting_payment', 'pending_review'].includes(x.status))) { const e = new Error('الغرفة لها إعلان ثاني قائم'); e.status = 409; throw e; }
  pick.forEach((id) => { const r = V.byId('rooms', id); if (r && r.status === 'rented') r.status = 'available'; });
  const available = unitRooms.filter((r) => r.status === 'available').length;
  if (l.kind === 'apartment' && !available) { const e = new Error('اختر الغرف اللي فضيت'); e.status = 400; throw e; }
  const carry = isPaid(l) ? l.paid_until : null;
  const carryFeat = msOf(l.featured_until) > Date.now() ? l.featured_until : null;
  const n = insert('listings', {
    owner_id: l.owner_id, unit_id: l.unit_id, room_id: l.room_id, kind: l.kind,
    partners_needed: l.kind === 'apartment' ? available : l.partners_needed, partners_joined: 0,
    traits: (l.traits || []).slice(), partner_note: l.partner_note || null, age_from: l.age_from || null, age_to: l.age_to || null,
    available_from: null, min_months: l.min_months || null, bills: (l.bills || []).slice(), want_featured: !!l.want_featured,
    status: 'awaiting_payment', submitted_at: null, views: 0, published_at: null, created_at: now(), inquiries_count: 0,
    // same details as a listing that was already approved: no second review
    approved_at: l.approved_at || null, reject_reason: null, paid_until: carry, featured_until: carryFeat, republished_from: l.id,
  });
  l.republished_to = n.id; l.featured_until = null;
  if (carry) l.paid_until = now();
  if (l.status !== 'archived') l.status = 'archived';
  if (carry) activate(n, actor, reviewOn);
  save();
  return { id: n.id, status: n.status, carried: !!carry, want_featured: n.want_featured, rooms_freed: pick.length };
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
    const filename = /filename="([^"]*)"/.exec(head);
    const type = /Content-Type:\s*([^\r\n]+)/i.exec(head);
    parts.push({ filename: filename && filename[1], type: type && type[1], data: part.slice(sep + 4) });
    start = end + boundary.length + 2;
  }
  return parts;
};

const register = (on, h) => {
  const { fail, need, found, requireUser, requireRole, ownedListing, ownedUnit, reviewOn, expireStaleBookings } = h;

  // pay for the listing package (30 days); the featured add-on is optional and paid in the same payment
  on('POST', '/api/owner/listings/:id/pay', (ctx) => {
    const u = requireRole(ctx, 'owner', 'admin');
    const VF = require('./verify'); if (VF.required() && !VF.isVerified(u)) fail(403, 'أكّد بريدك الإلكتروني أولاً — أرسلنا لك كود من ٦ أرقام', { error: 'verify_email' });
    const l = ownedListing(u, ctx.params.id);
    need(!['deleted', 'archived'].includes(l.status), 'هذا الإعلان محذوف');
    need(ctx.body.kind !== 'featured', 'الإعلان المميّز صار إضافة اختيارية ضمن باقة عرض الإعلان — تختارها وقت الدفع أو التجديد');
    const kind = 'listing';
    const P = require('./pricing');
    const withFeatured = P.paused() ? false : 'featured' in ctx.body ? !!ctx.body.featured : !!l.want_featured;
    l.want_featured = withFeatured;
    {
      need(l.status !== 'pending_review', 'الإعلان قيد المراجعة');
      const covered = !isPaid(l) && subscriptionCovers(l.owner_id, l.kind === 'room' ? 1 : l.partners_needed);
      if (covered) {
        l.paid_until = covered;
        const status = activate(l, u, reviewOn);
        save();
        return { covered: true, listing_status: status, paid_until: l.paid_until };
      }
    }
    const amount = fees().listing + (withFeatured ? fees().featured : 0);
    // free during the launch (and no featured add-on): the listing goes live straight away, no gateway
    // payments paused: a new listing goes to the platform team for approval; an already-approved one goes live
    if (amount === 0 && P.paused() && !l.approved_at) {
      l.status = 'pending_review'; l.submitted_at = now(); l.reject_reason = null;
      save();
      return { free: true, amount: 0, kind, with_featured: false, ok: true, status: 'review', listing_id: l.id, listing_status: l.status };
    }
    if (amount === 0) {
      const p = insert('payments', { kind, with_featured: false, user_id: u.id, amount: 0, method: 'free', provider: 'free', status: 'paid', paid_at: now(), ref_table: 'listings', ref_id: l.id, created_at: now(), note: 'launch' });
      const r = onPaymentConfirmed(p, reviewOn);
      save();
      return { free: true, payment_id: p.id, amount: 0, kind, with_featured: false, ok: true, status: 'paid', ...r };
    }
    const p = insert('payments', { kind, with_featured: withFeatured, user_id: u.id, amount, method: ctx.body.method || 'mada', provider: 'sandbox', status: 'pending', ref_table: 'listings', ref_id: l.id, created_at: now() });
    return { payment_id: p.id, amount, kind, with_featured: withFeatured };
  });

  on('POST', '/api/owner/listings/:id/republish', (ctx) => {
    const u = requireRole(ctx, 'owner', 'admin');
    const l = ownedListing(u, ctx.params.id);
    try { return republish(l, u, ctx.body.room_ids, reviewOn); } catch (e) { if (e.status) fail(e.status, e.message); throw e; }
  });

  on('PATCH', '/api/owner/listings/:id/details', (ctx) => {
    const u = requireRole(ctx, 'owner', 'admin');
    const l = ownedListing(u, ctx.params.id);
    const b = ctx.body;
    if ('min_months' in b) l.min_months = Math.max(0, Math.min(24, +b.min_months || 0)) || null;
    if (Array.isArray(b.bills)) l.bills = b.bills.filter((x) => BILLS.includes(x));
    // partner / tenant requirements can be changed any time
    if (Array.isArray(b.traits)) l.traits = b.traits.filter((t) => V.META.traits.includes(t));
    if ('age_from' in b || 'age_to' in b) {
      const a = Math.max(16, Math.min(90, +b.age_from || 0)) || null, z = Math.max(16, Math.min(90, +b.age_to || 0)) || null;
      l.age_from = a && z ? Math.min(a, z) : null; l.age_to = a && z ? Math.max(a, z) : null;
    }
    if ('partner_note' in b) {
      const note = String(b.partner_note || '').trim().slice(0, 300);
      if (note) { const r = scan(note); if (r.blocked) { recordAttempt(u, 'listing', r); save(); fail(400, NOTICE, { error: 'blocked' }); } }
      l.partner_note = note || null;
    }
    save();
    return { ok: true, min_months: l.min_months, bills: l.bills || [], traits: l.traits, age_from: l.age_from, age_to: l.age_to, partner_note: l.partner_note || '' };
  });

  // ---------- video (one per apartment) ----------
  on('POST', '/api/owner/units/:id/video', (ctx) => {
    const u = requireRole(ctx, 'owner', 'admin');
    const unit = ownedUnit(u, ctx.params.id);
    const file = parseMultipart(ctx.raw, ctx.req.headers['content-type']).find((p) => p.filename && /^video\//.test(p.type || ''));
    need(file, 'اختر ملف فيديو');
    need(file.data.length <= MAX_VIDEO_MB * 1024 * 1024, `الحد الأقصى للفيديو ${MAX_VIDEO_MB} ميجابايت`);
    const ext = ({ 'video/webm': '.webm', 'video/quicktime': '.mov' })[file.type] || '.mp4';
    fs.mkdirSync(UPLOADS, { recursive: true });
    if (unit.video) { const old = path.join(UPLOADS, path.basename(unit.video.url)); if (fs.existsSync(old)) fs.unlinkSync(old); }
    const name = `v${unit.id}-${Date.now()}${ext}`;
    fs.writeFileSync(path.join(UPLOADS, name), file.data);
    unit.video = { url: `/uploads/${name}`, created_at: now() };
    save();
    return { video: unit.video };
  });

  on('DELETE', '/api/owner/units/:id/video', (ctx) => {
    const unit = ownedUnit(requireRole(ctx, 'owner', 'admin'), ctx.params.id);
    if (unit.video) { const f = path.join(UPLOADS, path.basename(unit.video.url)); if (fs.existsSync(f)) fs.unlinkSync(f); }
    unit.video = null;
    save();
    return { ok: true };
  });

  // ---------- move-in + mutual reviews ----------
  const bookingFor = (ctx) => {
    const u = requireUser(ctx);
    const b = found(V.byId('bookings', ctx.params.id));
    if (b.user_id !== u.id && b.owner_id !== u.id) fail(403, 'ليس لديك صلاحية لهذا الإجراء');
    return { u, b };
  };

  on('POST', '/api/bookings/:id/moved-in', (ctx) => {
    expireStaleBookings();
    const { u, b } = bookingFor(ctx);
    need(b.status === 'approved', 'تأكيد الاستلام متاح بعد موافقة المؤجر فقط');
    b.status = 'moved_in';
    b.moved_in_at = now();
    const other = u.id === b.user_id ? b.owner_id : b.user_id;
    notify(other, 'booking', 'تم تأكيد الاستلام', `الطلب ${b.ref} — قيّم تجربتك الآن، التقييم يساعد الآخرين.`, u.id === b.user_id ? '/dashboard/bookings' : `/booking/${b.ref}`, 'bookings', b.id);
    save();
    return { ok: true, status: b.status };
  });

  on('POST', '/api/bookings/:id/review', (ctx) => {
    ensure();
    const { u, b } = bookingFor(ctx);
    need(b.status === 'moved_in', 'التقييم متاح بعد تأكيد الاستلام');
    need(b.user_id, 'هذا الحجز تم كزائر');
    const rating = Math.round(+ctx.body.rating);
    need(rating >= 1 && rating <= 5, 'اختر تقييماً من ١ إلى ٥');
    if (db.reviews.some((r) => r.booking_id === b.id && r.from_id === u.id)) fail(409, 'سبق أن قيّمت هذا الحجز');
    let text = String(ctx.body.text || '').trim().slice(0, 600);
    if (text) { const s = scan(text); if (s.blocked) { recordAttempt(u, 'review', s); text = s.body; } }
    const role = u.id === b.user_id ? 'tenant' : 'owner';
    const to = role === 'tenant' ? b.owner_id : b.user_id;
    const r = insert('reviews', { booking_id: b.id, listing_id: b.listing_id, from_id: u.id, to_id: to, role, rating, text: text || null, hidden: false, created_at: now() });
    notify(to, 'review', 'وصلك تقييم جديد', `${u.name} قيّمك ${rating} من ٥`, `/profile/${to}`, 'reviews', r.id);
    save();
    return { ok: true, id: r.id };
  });

  on('GET', '/api/users/:id/reviews', (ctx) => {
    ensure();
    const id = +ctx.params.id;
    const list = db.reviews.filter((r) => r.to_id === id && !r.hidden).sort((a, b) => b.id - a.id).slice(0, 50)
      .map((r) => ({ id: r.id, rating: r.rating, text: r.text, role: r.role, created_at: r.created_at, from_name: ((V.byId('users', r.from_id) || {}).name || 'مستخدم').split(' ')[0] }));
    return { ...ratingOf(id), reviews: list };
  });

  // ---------- alerts ----------
  on('POST', '/api/alerts', (ctx) => {
    ensure();
    const u = requireUser(ctx);
    const b = ctx.body;
    const a = {
      city: V.META.cities.includes(b.city) ? b.city : null, g: ['m', 'f'].includes(b.g) ? b.g : null,
      kind: ['room', 'apartment'].includes(b.kind) ? b.kind : null, max: +b.max > 0 ? +b.max : null,
    };
    const mine = db.alerts.filter((x) => x.user_id === u.id && x.active);
    need(mine.length < 5, 'الحد الأقصى ٥ تنبيهات نشطة — احذف تنبيهاً قديماً أولاً');
    const dup = mine.find((x) => x.city === a.city && x.g === a.g && x.kind === a.kind && x.max === a.max);
    if (dup) { dup.expires_at = ts(Date.now() + ALERT_DAYS * DAY); save(); return { ok: true, id: dup.id, renewed: true }; }
    const row = insert('alerts', { user_id: u.id, ...a, active: true, sent: [], created_at: now(), expires_at: ts(Date.now() + ALERT_DAYS * DAY) });
    return { ok: true, id: row.id };
  });

  on('GET', '/api/my/alerts', (ctx) => {
    ensure();
    const u = requireUser(ctx);
    return { alerts: db.alerts.filter((a) => a.user_id === u.id && a.active).sort((a, b) => b.id - a.id).map(({ sent, ...a }) => ({ ...a, sent_count: (sent || []).length })) };
  });

  on('DELETE', '/api/alerts/:id', (ctx) => {
    ensure();
    const u = requireUser(ctx);
    const a = found(db.alerts.find((x) => x.id === +ctx.params.id && x.user_id === u.id));
    a.active = false;
    save();
    return { ok: true };
  });
};

module.exports = { republish, republishInfo, requestFits, tellRequester, matchRequestNow, matchesForRequest, register, migrate, sweep, ensure, isPaid, isFeatured, listingExtra, ownerStats, ratingOf, listingWentLive, onPaymentConfirmed, refundPayment, lastPayment, subscriptionCovers, activate, BILLS };
