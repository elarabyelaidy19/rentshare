const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA = path.join(__dirname, '..', 'data');
const CAP = path.join(DATA, 'cap');
const read = (f) => JSON.parse(fs.readFileSync(path.join(CAP, f), 'utf8'));
const hash = (pw) => {
  const salt = crypto.randomBytes(8).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
};

const PASSWORDS = { admin: 'Admin123!', owner: 'Owner123!', tenant: 'Tenant123!' };
const OWNER_FILES = ['abdullah', 'noura', 'faisal', 'reem', 'sultan', 'lama', 'owner', 'haya'];

const users = [read('admin__login.json').user, ...OWNER_FILES.map((f) => read(`${f}__login.json`).user), read('tenant__login.json').user]
  .map((u) => ({ ...u, password: hash(PASSWORDS[u.role]), suspend_reason: null, referral_code: null }))
  .sort((a, b) => a.id - b.id);

const subscriptions = [];
const units = [];
const rooms = [];
const listings = [];
for (const f of OWNER_FILES) {
  const d = read(`${f}__owner_dashboard.json`);
  const s = d.subscription.sub;
  if (s) subscriptions.push({ id: s.id, owner_id: s.owner_id, plan_key: s.plan_key, period: s.period, status: s.status, starts_at: s.starts_at, ends_at: s.ends_at, auto_renew: s.auto_renew, created_at: s.created_at });
  for (const u of d.units) {
    const { rooms: rs, photos, ...unit } = u;
    units.push(unit);
    rs.forEach((r) => rooms.push(r));
  }
  for (const l of d.listings) {
    const { inquiries, ...rest } = l;
    listings.push({ ...rest, inquiries_count: inquiries });
  }
}

const listingExtras = {};
for (const f of fs.readdirSync(path.join(DATA, 'listing'))) {
  const d = JSON.parse(fs.readFileSync(path.join(DATA, 'listing', f), 'utf8'));
  listingExtras[d.id] = { nearest_metro: d.nearest_metro || [], occupants: d.occupants || [] };
}

const capturedOrder = JSON.parse(fs.readFileSync(path.join(DATA, 'listings.json'), 'utf8')).listings.map((l) => l.id);
listings.forEach((l) => { l.sort_key = capturedOrder.indexOf(l.id); });

const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const ownerConv = read('owner__conversations.json').conversations;
const conversations = ownerConv.map((c) => pick(c, ['id', 'listing_id', 'request_id', 'booking_id', 'user_a', 'user_b', 'last_message_at', 'created_at']));
const messages = read('tenant__conversations_1.json').messages.map((m) => ({
  ...pick(m, ['id', 'conversation_id', 'sender_id', 'body', 'blocked', 'block_reason', 'created_at']),
  read_at: m.sender_id === 10 ? null : m.read_at,
}));

const notifications = [...read('owner__notifications.json').notifications, ...read('tenant__notifications.json').notifications].sort((a, b) => a.id - b.id);

const inquiries = read('owner__owner_dashboard.json').inquiries.map((i) => ({ id: i.id, listing_id: i.listing_id, user_id: 10, message: i.message, created_at: i.created_at, conversation_id: 1 }));

const reports = read('admin__admin_trust.json').reports.map((r) => pick(r, ['id', 'reporter_id', 'target_type', 'target_id', 'reason', 'details', 'status', 'admin_note', 'created_at', 'resolved_at']));

const blocked = read('admin__admin_blocked.json').attempts.map((a) => pick(a, ['id', 'user_id', 'context', 'reason', 'snippet', 'created_at']));

const req = read('admin__requests_1.json');
const requests = [{ ...pick(req, ['id', 'user_id', 'name', 'gender', 'age', 'job', 'city', 'districts', 'budget_max', 'move_date', 'duration_months', 'room_pref', 'traits', 'notes', 'contact', 'status', 'views', 'created_at']) }];

const seed = {
  users, subscriptions, units, rooms, listings, listingExtras,
  photos: [], favorites: [], bookings: [], payments: [], photo_jobs: [],
  conversations, messages, notifications, inquiries, reports, blocked,
  requests, request_messages: [], outbox: [], sessions: {},
};

fs.writeFileSync(path.join(DATA, 'seed.json'), JSON.stringify(seed, null, 1));
console.log(`seed.json written: ${users.length} users, ${units.length} units, ${rooms.length} rooms, ${listings.length} listings`);
