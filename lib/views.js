const fs = require('fs');
const path = require('path');
const { db, parseTs, DATA } = require('./db');

const META = JSON.parse(fs.readFileSync(path.join(DATA, 'meta.json'), 'utf8'));
const METRO = JSON.parse(fs.readFileSync(path.join(DATA, 'metro.json'), 'utf8'));
const PLANS = Object.fromEntries(META.plans.map((p) => [p.key, p]));

const byId = (table, id) => db[table].find((r) => r.id === +id);
const round1 = (n) => Math.round(n * 10) / 10;

const haversine = (a, b) => {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const publicUser = (u) => {
  if (!u) return null;
  const { password, referral_code, suspend_reason, ...rest } = u;
  return rest;
};

const ageBand = (age) => {
  if (!age) return null;
  const lo = Math.floor(age / 5) * 5;
  return `${lo}–${lo + 4}`;
};

const nearestMetro = (lat, lng, city) => {
  if (lat == null || city !== 'الرياض') return [];
  return METRO.stations
    .map((s) => ({ name: s.name_ar, name_en: s.name_en, lines: s.lines, distance_km: round1(haversine({ lat, lng }, s)) }))
    .sort((a, b) => a.distance_km - b.distance_km)
    .filter((s) => s.distance_km <= 3)
    .slice(0, 3);
};

// The exact pin of a flat is shown only to its owner and the admin. Everyone else gets a point
// 150–350 m away (fixed per flat, so it doesn't jump around) — enough for the area and metro distances.
const approx = (u) => {
  if (!u || u.lat == null) return { lat: null, lng: null };
  const h = Math.imul(u.id || 1, 2654435761) >>> 0;
  const ang = ((h % 3600) / 3600) * 2 * Math.PI;
  const dist = 150 + ((h >>> 12) % 200);
  const lat = u.lat + (dist * Math.cos(ang)) / 111320;
  const lng = u.lng + (dist * Math.sin(ang)) / (111320 * Math.cos((u.lat * Math.PI) / 180));
  return { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4 };
};

const unitRooms = (unitId) => db.rooms.filter((r) => r.unit_id === unitId);
const unitPhotos = (unitId) => db.photos.filter((p) => p.unit_id === unitId).sort((a, b) => (b.is_cover ? 1 : 0) - (a.is_cover ? 1 : 0) || a.id - b.id);

const matchFor = (l, u) => {
  if (!u || u.role !== 'tenant') return null;
  const traits = l.traits || [];
  const matched = traits.filter((t) => (u.traits || []).includes(t));
  let pct = traits.length ? Math.round((matched.length / traits.length) * 100) : 100;
  if (l.age_from && u.age && (u.age < l.age_from || u.age > l.age_to)) pct = Math.max(0, pct - 20);
  return { match_pct: pct, matched_traits: matched };
};

const listingView = (l, viewer, { detail = false } = {}) => {
  const unit = byId('units', l.unit_id);
  const owner = byId('users', l.owner_id);
  const rooms = unitRooms(unit.id);
  const room = l.room_id ? rooms.find((r) => r.id === l.room_id) : null;
  const isApt = l.kind === 'apartment';
  const shares = rooms.filter((r) => r.status === 'available').map((r) => r.share);
  const slotsLeft = isApt ? Math.max(0, l.partners_needed - l.partners_joined) : room && room.status === 'available' ? 1 : 0;
  const photos = unitPhotos(unit.id).map((p) => ({ id: p.id, url: p.url, room_id: p.room_id, is_cover: !!p.is_cover }));
  const out = {
    id: l.id,
    kind: l.kind,
    g: unit.gender,
    city: unit.city,
    area: unit.district,
    unit_title: unit.title,
    ...(viewer && (viewer.id === unit.owner_id || viewer.role === 'admin') ? { lat: unit.lat, lng: unit.lng } : approx(unit)),
    price: isApt ? (shares.length ? Math.min(...shares) : Math.min(...rooms.map((r) => r.share))) : room.share,
    price_from: isApt,
    total_rent: unit.total_rent,
    bedrooms: unit.bedrooms,
    bathrooms: unit.bathrooms,
    room: isApt ? 'شقة كاملة' : room.room_type,
    room_name: isApt ? null : room.name,
    size: isApt ? unit.size_m2 : room.size_m2,
    people: isApt ? 1 + l.partners_joined : rooms.length,
    partners_needed: l.partners_needed,
    partners_joined: l.partners_joined,
    slots_left: slotsLeft,
    traits: l.traits,
    partner_note: l.partner_note || '',
    am: unit.amenities,
    about: unit.about,
    pro: !!unit.pro_photos,
    verified: !!owner.verified,
    house_rules: unit.house_rules || [],
    owner_id: owner.id,
    host: owner.name,
    job: owner.job,
    age: owner.age,
    days: Math.max(0, Math.floor((Date.now() - parseTs(l.published_at || l.created_at)) / 864e5)),
    age_from: l.age_from,
    age_to: l.age_to,
    available_from: l.available_from,
    status: slotsLeft === 0 && l.status === 'active' ? 'full' : l.status,
    is_full: slotsLeft === 0,
    views: l.views,
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, room_type: r.room_type, size: r.size_m2, share: r.share, private_bath: !!r.private_bath, status: r.status })),
    photos,
    cover: photos.length ? photos[0].url : null,
    photo_count: photos.length,
    ...require('./wesal').listingExtra(l, unit),
  };
  if (viewer) {
    out.saved = db.favorites.some((f) => f.user_id === viewer.id && f.listing_id === l.id);
    const m = matchFor(l, viewer);
    if (m) Object.assign(out, m);
    if (viewer.workplace && unit.lat != null) out.work_km = round1(haversine(viewer.workplace, unit));
  }
  if (detail) {
    const extra = db.listingExtras[l.id];
    out.nearest_metro = extra ? extra.nearest_metro : nearestMetro(unit.lat, unit.lng, unit.city);
    const decided = db.bookings.filter((b) => b.owner_id === owner.id && ['approved', 'declined', 'moved_in'].includes(b.status));
    const answered = decided.filter((b) => b.decided_at && parseTs(b.decided_at) - parseTs(b.created_at) < 48 * 3600e3);
    const ws = require('./wesal').ownerStats(owner.id);
    out.owner_stats = { response_rate: ws.response_rate ?? (decided.length ? Math.round((answered.length / decided.length) * 100) : null), response_time: ws.response_time, rating: ws.rating, rating_count: ws.rating_count, top_host: ws.top_host, decided: decided.length, member_since: owner.created_at };
    out.occupants = isApt ? [{ job: owner.job, age_band: ageBand(owner.age) }] : [];
  }
  return out;
};

const subscriptionView = (ownerId) => {
  const subs = db.subscriptions.filter((s) => s.owner_id === ownerId).sort((a, b) => b.id - a.id);
  const sub = subs[0];
  const used = db.listings
    .filter((l) => l.owner_id === ownerId && ['active', 'pending_review'].includes(l.status))
    .reduce((n, l) => n + (l.kind === 'apartment' ? l.partners_needed : 1), 0);
  if (!sub) return { status: 'none', plan: null, sub: null, roomLimit: 0, daysLeft: null, used: 0, remaining: 0, history: [] };
  const plan = PLANS[sub.plan_key];
  const planOut = { key: plan.key, name: plan.name, room_limit: plan.room_limit, price_month: plan.price_month, price_year: plan.price_year };
  const msLeft = parseTs(sub.ends_at) - Date.now();
  const expired = msLeft <= 0 || sub.status === 'expired';
  const daysLeft = expired ? 0 : Math.ceil(msLeft / 864e5);
  const status = expired ? 'expired' : daysLeft <= 7 ? 'expiring' : 'active';
  const roomLimit = expired ? 0 : plan.room_limit;
  return {
    status,
    plan: planOut,
    sub: { ...sub, status: expired ? 'expired' : sub.status, plan_name: plan.name, room_limit: plan.room_limit, price_month: plan.price_month, price_year: plan.price_year },
    roomLimit,
    daysLeft,
    used,
    remaining: Math.max(0, roomLimit - used),
    history: subs.map((s) => ({ id: s.id, plan_key: s.plan_key, name: PLANS[s.plan_key].name, period: s.period, status: s.status, starts_at: s.starts_at, ends_at: s.ends_at, created_at: s.created_at })),
  };
};

const bookingView = (b) => {
  const l = byId('listings', b.listing_id);
  const unit = byId('units', l.unit_id);
  const room = b.room_id ? byId('rooms', b.room_id) : null;
  return {
    id: b.id,
    ref: b.ref,
    listing_id: b.listing_id,
    kind: l.kind,
    status: b.status,
    room_name: room ? room.name : null,
    district: unit.district,
    city: unit.city,
    move_date: b.move_date,
    duration_months: b.duration_months,
    share: b.share,
    match_pct: b.match_pct,
    owner_deadline: b.owner_deadline,
    pay_deadline: b.pay_deadline || null,
    payment_id: b.status === 'awaiting_payment' ? b.payment_id : null,
    paid: ['approved', 'moved_in'].includes(b.status),
    conversation_id: (db.conversations.find((c) => c.booking_id === b.id) || {}).id || null,
    tenant_name: b.name,
    tenant_email_verified: !!((byId('users', b.user_id) || {}).email_verified_at),
    tenant_age: b.age,
    tenant_job: b.job,
    tenant_traits: b.traits,
    note: b.note,
    created_at: b.created_at,
    user_id: b.user_id,
    owner_id: b.owner_id,
    seen_at: b.seen_at || null,
    moved_in_at: b.moved_in_at || null,
    tenant_reviewed: (db.reviews || []).some((r) => r.booking_id === b.id && r.role === 'tenant'),
    owner_reviewed: (db.reviews || []).some((r) => r.booking_id === b.id && r.role === 'owner'),
  };
};

const conversationView = (c, me) => {
  const otherId = c.user_a === me.id ? c.user_b : c.user_a;
  const other = byId('users', otherId);
  const l = c.listing_id ? byId('listings', c.listing_id) : null;
  const unit = l ? byId('units', l.unit_id) : null;
  const req = c.request_id ? byId('requests', c.request_id) : null;
  const booking = c.booking_id ? byId('bookings', c.booking_id) : null;
  const msgs = db.messages.filter((m) => m.conversation_id === c.id);
  // a conversation is open only after the tenant paid the commission on an approved booking, or with the platform team
  const open = !!(booking && ['approved', 'moved_in'].includes(booking.status)) || (other && other.role === 'admin') || me.role === 'admin';
  const last = msgs[msgs.length - 1];
  return {
    ...c,
    open,
    contact_allowed: !!(booking && ['approved', 'moved_in'].includes(booking.status)),
    other_name: other ? other.name : 'مستخدم',
    other_id: otherId,
    other_role: other ? other.role : null,
    other_gender: other ? other.gender : null,
    other_verified: other ? other.verified : 0,
    unit_title: unit ? unit.title : null,
    district: unit ? unit.district : null,
    city: unit ? unit.city : null,
    kind: l ? l.kind : null,
    req_city: req ? req.city : null,
    room_pref: req ? req.room_pref : null,
    last_body: last ? last.body : null,
    unread: msgs.filter((m) => m.sender_id !== me.id && !m.read_at).length,
    booking_ref: booking ? booking.ref : null,
    booking_status: booking ? booking.status : null,
    linked: booking && ['approved', 'moved_in'].includes(booking.status) ? 1 : 0,
    masked: !(booking && ['approved', 'moved_in'].includes(booking.status)),
  };
};

const requestView = (r, viewer) => {
  const { contact, ...pub } = r;
  const mine = viewer && (viewer.id === r.user_id || viewer.role === 'admin');
  const out = { ...pub, has_contact: !!contact };
  if (mine) {
    out.contact = contact;
    out.messages = db.request_messages.filter((m) => m.request_id === r.id);
  }
  return out;
};

const profileView = (u, viewer) => {
  const self = viewer && (viewer.id === u.id || viewer.role === 'admin');
  const paidTogether = viewer && db.bookings.some((b) => ['approved', 'moved_in'].includes(b.status) && ((b.user_id === u.id && b.owner_id === viewer.id) || (b.owner_id === u.id && b.user_id === viewer.id)));
  const isHost = u.role === 'owner' || db.listings.some((l) => l.owner_id === u.id);
  const masked = !isHost && !self && !paidTogether;
  const fields = [u.name, u.gender, u.age, u.job, u.bio, (u.traits || []).length ? 1 : null, u.workplace, u.verified ? 1 : null];
  const completeness = u.role === 'admin' ? 15 : Math.min(100, Math.round((fields.filter((f) => f != null && f !== '').length / 6) * 100));
  let stats;
  if (isHost) {
    const decided = db.bookings.filter((b) => b.owner_id === u.id && ['approved', 'declined', 'moved_in'].includes(b.status));
    stats = {
      listings: db.listings.filter((l) => l.owner_id === u.id && l.status === 'active').length,
      approved: decided.filter((b) => b.status !== 'declined').length,
      decided: decided.length,
      response_rate: decided.length ? 100 : null,
      commitment: 70 + Math.min(30, decided.length * 5),
    };
  } else {
    stats = {
      stays: db.bookings.filter((b) => b.user_id === u.id && b.status === 'moved_in').length,
      requests: db.requests.filter((r) => r.user_id === u.id).length,
    };
  }
  const ws = require('./wesal');
  Object.assign(stats, ws.ratingOf(u.id));
  if (isHost) { const os = ws.ownerStats(u.id); stats.top_host = os.top_host; stats.response_time = os.response_time; if (os.response_rate != null) stats.response_rate = os.response_rate; }
  return {
    id: u.id,
    name: masked ? u.name.split(' ')[0] : u.name,
    masked,
    role: isHost && u.role !== 'admin' ? 'owner' : u.role,
    gender: u.gender,
    verified: !!u.verified,
    age: u.age,
    job: u.job,
    traits: u.traits || [],
    bio: u.bio,
    member_since: u.created_at,
    stats,
    completeness,
  };
};

const CITY_CENTERS = {
  'الرياض': { lat: 24.7136, lng: 46.6753 },
  'جدة': { lat: 21.5433, lng: 39.1728 },
  'الدمام': { lat: 26.4207, lng: 50.0888 },
  'الخبر': { lat: 26.2794, lng: 50.2083 },
  'مكة': { lat: 21.3891, lng: 39.8579 },
  'المدينة': { lat: 24.5247, lng: 39.5692 },
};

const geocodeDistrict = (city, district) => {
  const strip = (s) => String(s || '').replace(/^حي\s*/, '').trim();
  const known = db.units.find((u) => u.city === city && u.lat != null && strip(u.district) === strip(district));
  if (known) return { ...approx(known), geo_source: 'district' };
  const station = city === 'الرياض' && METRO.stations.find((s) => s.name_ar.includes(strip(district)));
  if (station) return { lat: station.lat, lng: station.lng, geo_source: 'station' };
  const c = CITY_CENTERS[city];
  return c ? { ...c, geo_source: 'city' } : { lat: null, lng: null, geo_source: null };
};

module.exports = { approx, geocodeDistrict, META, METRO, PLANS, byId, haversine, round1, publicUser, listingView, subscriptionView, bookingView, conversationView, requestView, profileView, matchFor, unitRooms, unitPhotos };
