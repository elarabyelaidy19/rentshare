// Prices are set from the control panel (/control → الأسعار) and kept in the database,
// so changing them never needs a code change or a deploy.
//
// Every fee has a base price and an optional launch price with an end date:
//   while the launch is on (launch price set, lower than the base, and the end date not passed)
//   the launch price applies; afterwards the base price applies automatically.
// The live values are written into V.META.fees, which the whole app (server and pages) reads.
const { db, save, now } = require('./db');
const V = require('./views');

const DAY = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// launch defaults: listing 179 → free for two weeks · tenant commission 149 → 89 until changed
const defaults = () => ({
  listing: { base: 179, launch: 0, until: iso(Date.now() + 14 * DAY) },
  commission: { base: 149, launch: 89, until: null },
  featured: { base: 49, launch: null, until: null },
  listing_days: 30,
  featured_days: 7,
  approvalHours: 48,
  payHours: 24,
  label: 'عرض الإطلاق',
  // payments switched off until the gateway is live: listings are free and wait for approval, bookings are free
  payments_paused: false,
  updated_at: now(),
});

const get = () => {
  if (!db.settings) db.settings = {};
  if (!db.settings.pricing) { db.settings.pricing = defaults(); save(); }
  // launch, until the payment gateway is activated: everything free (listings wait for approval). Applied once —
  // switching payments back on from the control panel (الأسعار) sticks.
  if (!db.settings.pricing.pause_launch_applied) { db.settings.pricing.payments_paused = true; db.settings.pricing.pause_launch_applied = true; save(); }
  return db.settings.pricing;
};

// the end date is inclusive: "until 2026-12-13" means the whole of that day (Riyadh time, UTC+3)
const endOf = (d) => Date.parse(d + 'T23:59:59+03:00');
const launchOn = (f) => f && f.launch != null && f.launch !== '' && +f.launch < +f.base && (!f.until || endOf(f.until) >= Date.now());
const price = (f) => (launchOn(f) ? +f.launch : +f.base);

const apply = () => {
  const p = get();
  const F = V.META.fees;
  Object.assign(F, {
    listing: price(p.listing), listing_list: +p.listing.base, listing_until: launchOn(p.listing) ? p.listing.until : null,
    commission: price(p.commission), commission_list: +p.commission.base, commission_until: launchOn(p.commission) ? p.commission.until : null,
    featured: price(p.featured), featured_list: +p.featured.base, featured_until: launchOn(p.featured) ? p.featured.until : null,
    listing_days: +p.listing_days, featured_days: +p.featured_days, approvalHours: +p.approvalHours, payHours: +p.payHours,
  });
  V.META.promo = { active: launchOn(p.listing) || launchOn(p.commission) || launchOn(p.featured), label: p.label || 'عرض الإطلاق' };
  // payments paused: nothing is charged — listing and commission are free, the paid featured add-on is hidden
  F.payments_paused = !!p.payments_paused;
  F.featured_off = !!p.payments_paused;
  if (p.payments_paused) {
    Object.assign(F, { listing: 0, listing_until: null, commission: 0, commission_until: null });
    V.META.promo = { active: true, label: p.label || 'عرض الإطلاق' };
  }
  return F;
};

const num = (v, lo, hi, name) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${name}: رقم بين ${lo} و ${hi}`);
  return Math.round(n);
};
const date = (v) => {
  if (v == null || v === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new Error('التاريخ لازم يكون بالشكل YYYY-MM-DD');
  return String(v);
};
const fee = (b, name, cur) => {
  const x = b && typeof b === 'object' ? b : {};
  const base = num(x.base ?? cur.base, 0, 5000, `${name} — السعر الأساسي`);
  const launch = x.launch === '' || x.launch == null ? null : num(x.launch, 0, 5000, `${name} — سعر الإطلاق`);
  if (launch != null && launch >= base) throw new Error(`${name}: سعر الإطلاق لازم يكون أقل من السعر الأساسي`);
  return { base, launch, until: launch == null ? null : date(x.until) };
};

const update = (b) => {
  const cur = get();
  const next = {
    listing: fee(b.listing, 'رسوم الإعلان', cur.listing),
    commission: fee(b.commission, 'عمولة المستأجر', cur.commission),
    featured: fee(b.featured, 'الإعلان المميّز', cur.featured),
    listing_days: num(b.listing_days ?? cur.listing_days, 1, 365, 'مدة الإعلان'),
    featured_days: num(b.featured_days ?? cur.featured_days, 1, 90, 'مدة التمييز'),
    approvalHours: num(b.approvalHours ?? cur.approvalHours, 1, 168, 'مهلة رد المؤجر'),
    payHours: num(b.payHours ?? cur.payHours, 1, 168, 'مهلة دفع المستأجر'),
    label: String(b.label ?? cur.label ?? 'عرض الإطلاق').trim().slice(0, 40) || 'عرض الإطلاق',
    payments_paused: 'payments_paused' in b ? b.payments_paused === true || b.payments_paused === 'on' || b.payments_paused === 'true' : !!cur.payments_paused,
    updated_at: now(),
  };
  db.settings.pricing = next;
  save();
  return apply();
};

const paused = () => !!get().payments_paused;
module.exports = { get, apply, update, launchOn, paused };
