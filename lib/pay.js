// Payment gateways. The one used is picked from the server settings:
//   MOYASAR_SECRET_KEY  → Moyasar (https://moyasar.com) hosted invoice page
//   TAP_SECRET_KEY      → Tap (https://tap.company) hosted charge page
// sk_test_… keys run the gateway's test mode (test cards, no real money), sk_live_… take real payments.
// With neither key the site keeps its built-in sandbox (payments confirmed without any gateway).
//
// Flow for both: create a charge/invoice → send the payer to the gateway's page (cards, mada,
// Apple Pay, STC Pay) → back on /pay/return the server fetches the charge/invoice from the gateway,
// and only a paid one for this payment and amount marks the payment as paid. The webhook does the
// same check, so a payer who closes the tab before coming back is still recorded.
const { now, save } = require('./db');

const KIND = { commission: 'عمولة حجز', listing: 'رسوم نشر إعلان', featured: 'تمييز إعلان', subscription: 'اشتراك', photo: 'جلسة تصوير' };
const isKey = (k) => /^sk_(test|live)_/.test(k || '');
// keys pasted with quotes, spaces or a "Bearer " prefix still work
const cleanKey = (v) => String(v || '').trim().replace(/^Bearer\s+/i, '').replace(/^['"]+|['"]+$/g, '').trim();

const call = async (base, auth, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { Authorization: auth, 'Content-Type': 'application/json', accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch { /* empty */ }
  if (!r.ok) {
    const msg = (d && ((d.errors && d.errors[0] && (d.errors[0].description || d.errors[0].code)) || d.message || (d.errors && JSON.stringify(d.errors)))) || `HTTP ${r.status}`;
    const e = new Error(String(msg)); e.status = r.status; e.body = d; throw e;
  }
  return d;
};

// ---------- Moyasar (amounts in halalas) ----------
const moyasar = {
  key: () => cleanKey(process.env.MOYASAR_SECRET_KEY),
  api: (m, p, b) => call(process.env.MOYASAR_API_BASE || 'https://api.moyasar.com/v1', 'Basic ' + Buffer.from(moyasar.key() + ':').toString('base64'), m, p, b),
  async start(p, payer, origin) {
    const inv = await moyasar.api('POST', '/invoices', {
      amount: Math.round(p.amount * 100),
      currency: 'SAR',
      description: `ShareRent · ${KIND[p.kind] || p.kind} · RS-P${p.id}`,
      callback_url: `${origin}/api/payments/moyasar/webhook`,
      success_url: `${origin}/pay/return?pid=${p.id}`,
      back_url: `${origin}/pay/return?pid=${p.id}`,
      metadata: { payment_id: String(p.id), kind: p.kind },
    });
    if (!inv.url) throw new Error('Moyasar did not return a payment page');
    return { id: inv.id, status: inv.status, url: inv.url };
  },
  async check(p, extId) {
    const id = p.ext_id || extId;
    if (!id || !/^[\w-]{8,}$/.test(id)) return { paid: false, status: 'UNKNOWN' };
    const inv = await moyasar.api('GET', `/invoices/${encodeURIComponent(id)}`);
    const meta = inv.metadata || {};
    const matches = String(meta.payment_id) === String(p.id) && +inv.amount === Math.round(p.amount * 100) && String(inv.currency).toUpperCase() === 'SAR';
    const paidTx = (inv.payments || []).find((x) => x.status === 'paid');
    if (paidTx) p.ext_payment_id = paidTx.id;
    return { id: inv.id, paid: inv.status === 'paid' && matches, status: String(inv.status || '').toUpperCase(), pending: inv.status === 'initiated', mismatch: inv.status === 'paid' && !matches };
  },
  async refund(p) {
    if (!p.ext_payment_id) { try { await moyasar.check(p); } catch { /* handled below */ } }
    if (!p.ext_payment_id) throw new Error('no Moyasar payment id to refund');
    const r = await moyasar.api('POST', `/payments/${encodeURIComponent(p.ext_payment_id)}/refund`, { amount: Math.round(p.amount * 100) });
    return { id: r.id, status: r.status };
  },
};

// ---------- Tap (amounts in SAR) ----------
const tap = {
  key: () => cleanKey(process.env.TAP_SECRET_KEY),
  api: (m, p, b) => call(process.env.TAP_API_BASE || 'https://api.tap.company/v2', `Bearer ${tap.key()}`, m, p, b),
  async start(p, payer, origin) {
    const ref = `RS-P${p.id}`;
    const name = String((payer && payer.name) || 'عميل').trim().split(/\s+/);
    const host = (() => { try { return new URL(origin).hostname; } catch { return 'example.com'; } })();
    const c = await tap.api('POST', '/charges', {
      amount: p.amount, currency: 'SAR', threeDSecure: true, save_card: false,
      description: `ShareRent · ${KIND[p.kind] || p.kind}`, statement_descriptor: 'ShareRent',
      metadata: { payment_id: String(p.id), kind: p.kind }, reference: { transaction: ref, order: ref }, receipt: { email: false, sms: false },
      customer: { first_name: name[0], last_name: name.slice(1).join(' ') || undefined, email: (payer && payer.email) || `payments@${host}` },
      source: { id: 'src_all' }, post: { url: `${origin}/api/payments/tap/webhook` }, redirect: { url: `${origin}/pay/return?pid=${p.id}` },
    });
    const url = c.transaction && c.transaction.url;
    if (!url) throw new Error('Tap did not return a payment page');
    return { id: c.id, status: c.status, url };
  },
  async check(p, extId) {
    const id = extId && /^chg_\w+$/.test(extId) ? extId : p.ext_id;
    if (!id || !/^chg_\w+$/.test(id)) return { paid: false, status: 'UNKNOWN' };
    const c = await tap.api('GET', `/charges/${encodeURIComponent(id)}`);
    const meta = c.metadata || {};
    const matches = String(meta.payment_id) === String(p.id) && +c.amount === +p.amount && String(c.currency).toUpperCase() === 'SAR';
    return { id: c.id, paid: c.status === 'CAPTURED' && matches, status: c.status, pending: ['INITIATED', 'IN_PROGRESS'].includes(c.status), mismatch: c.status === 'CAPTURED' && !matches };
  },
  async refund(p) {
    const r = await tap.api('POST', '/refunds', { charge_id: p.ext_id, amount: p.amount, currency: 'SAR', reason: 'requested_by_customer', reference: { merchant: `RS-R${p.id}` }, metadata: { payment_id: String(p.id) } });
    return { id: r.id, status: r.status };
  },
};

const GATEWAYS = { moyasar, tap };
const provider = () => (isKey(moyasar.key()) ? 'moyasar' : isKey(tap.key()) ? 'tap' : null);
const enabled = () => !!provider();
// The built-in sandbox (payments confirmed without any gateway) is for local testing only.
// On the live server it is OFF unless PAYMENTS_SANDBOX=true, so a missing or wrong key can never let anyone "pay" for free.
const sandboxAllowed = () => process.env.PAYMENTS_SANDBOX === 'true' || process.env.NODE_ENV !== 'production';
const mode = () => { const g = provider(); return !g ? (sandboxAllowed() ? 'sandbox' : 'off') : GATEWAYS[g].key().startsWith('sk_live_') ? 'live' : 'test'; };
// what's wrong with the payment setup, in words the site owner can act on (never shows the key itself)
const issues = () => {
  const out = [];
  for (const [env, name] of [['MOYASAR_SECRET_KEY', 'Moyasar'], ['TAP_SECRET_KEY', 'Tap']]) {
    const v = cleanKey(process.env[env]);
    if (!v) continue;
    if (/^pk_/.test(v)) out.push(`${env}: هذا المفتاح العام (Publishable Key يبدأ بـ ${v.slice(0, 8)}…). المطلوب المفتاح السري (Secret Key) اللي يبدأ بـ sk_live_ من ${name} ← Settings ← API Keys.`);
    else if (!isKey(v)) out.push(`${env}: القيمة مش مفتاح ${name} صالح (لازم تبدأ بـ sk_live_ أو sk_test_ — اللي متحط يبدأ بـ «${v.slice(0, 6)}…»).`);
  }
  if (!provider() && !out.length) out.push('ما فيه مفتاح بوابة دفع. أضف MOYASAR_SECRET_KEY (يبدأ بـ sk_live_) في إعدادات السيرفر.');
  return out;
};
const status = () => {
  const { db } = require('./db');
  const last = db.settings && db.settings.last_pay_error;
  const recent = last && Date.now() - Date.parse(last.at.replace(' ', 'T') + 'Z') < 3 * 864e5 ? last : null;
  return { provider: provider(), mode: mode(), issues: provider() ? [] : issues(), last_error: recent };
};
const gw = (p) => GATEWAYS[p.provider] || GATEWAYS[provider()];

// start a gateway payment for a pending payment; returns the URL of the gateway's page
const startCharge = async (p, payer, origin) => {
  const name = provider();
  const r = await GATEWAYS[name].start(p, payer, origin);
  p.provider = name;
  p.ext_id = r.id;
  p.ext_status = r.status;
  return r.url;
};

// ask the gateway for the real status; paid only when it is paid for this payment and amount
const checkCharge = async (p, extId) => {
  const g = gw(p);
  if (!g) return { paid: false, status: 'UNKNOWN' };
  const r = await g.check(p, extId);
  if (r.id) p.ext_id = r.id;
  p.ext_status = r.status;
  return r;
};

// the payment that a gateway notice refers to
const findByExternal = (payments, name, body) => {
  const ids = [body && body.id, body && body.invoice_id, body && body.data && body.data.id, body && body.data && body.data.invoice_id].filter(Boolean).map(String);
  return payments.find((x) => x.provider === name && ids.includes(String(x.ext_id)));
};

// mark refunded locally and send the refund to the gateway (errors are kept on the payment)
const refund = (p) => {
  if (!p || p.status !== 'paid') return;
  p.status = 'refunded';
  p.refunded_at = now();
  const g = p.provider && GATEWAYS[p.provider];
  if (!g || !isKey(g.key())) return;
  g.refund(p)
    .then((r) => { p.ext_refund_id = r.id; p.ext_refund_status = r.status; save(); })
    .catch((e) => { p.refund_error = String(e.message || e).slice(0, 300); console.error('refund failed', p.provider, p.id, p.refund_error); save(); });
};

module.exports = { enabled, mode, provider, status, sandboxAllowed, startCharge, checkCharge, findByExternal, refund };
