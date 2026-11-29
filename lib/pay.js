// Payments through Tap (https://developers.tap.company). Active when TAP_SECRET_KEY is set:
// sk_test_… runs Tap's test mode (test cards, no real money), sk_live_… takes real payments.
// Without a key the site keeps its built-in sandbox (payments confirmed without any gateway).
// Flow: create a charge → send the payer to Tap's hosted page (cards, mada, Apple Pay, STC Pay)
// → Tap redirects back with tap_id → the server fetches the charge from Tap and only a
// CAPTURED charge for the right amount marks the payment as paid. The webhook does the same
// check, so a payer who closes the tab before the redirect is still recorded.
const { now, save } = require('./db');

const API = process.env.TAP_API_BASE || 'https://api.tap.company/v2'; // override only for local tests
const key = () => process.env.TAP_SECRET_KEY || '';
const enabled = () => /^sk_(test|live)_/.test(key());
const mode = () => (!enabled() ? 'sandbox' : key().startsWith('sk_live_') ? 'live' : 'test');

const tap = async (method, path, body) => {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let d = null; try { d = await r.json(); } catch { /* empty */ }
  if (!r.ok) {
    const msg = (d && d.errors && d.errors[0] && (d.errors[0].description || d.errors[0].code)) || `Tap ${r.status}`;
    const e = new Error(msg); e.tap = d; e.status = r.status; throw e;
  }
  return d;
};

const KIND = { commission: 'عمولة حجز', listing: 'رسوم نشر إعلان', featured: 'تمييز إعلان', subscription: 'اشتراك', photo: 'جلسة تصوير' };

// start a charge for a pending payment; returns the URL of Tap's payment page
const startCharge = async (p, payer, origin) => {
  const ref = `RS-P${p.id}`;
  const name = String((payer && payer.name) || 'عميل').trim().split(/\s+/);
  const host = (() => { try { return new URL(origin).hostname; } catch { return 'example.com'; } })();
  const c = await tap('POST', '/charges', {
    amount: p.amount,
    currency: 'SAR',
    threeDSecure: true,
    save_card: false,
    description: `RentShare · ${KIND[p.kind] || p.kind}`,
    statement_descriptor: 'RentShare',
    metadata: { payment_id: String(p.id), kind: p.kind },
    reference: { transaction: ref, order: ref },
    receipt: { email: false, sms: false },
    customer: { first_name: name[0], last_name: name.slice(1).join(' ') || undefined, email: (payer && payer.email) || `payments@${host}` },
    source: { id: 'src_all' },
    post: { url: `${origin}/api/payments/tap/webhook` },
    redirect: { url: `${origin}/pay/return?pid=${p.id}` },
  });
  p.provider = 'tap';
  p.tap_id = c.id;
  p.tap_status = c.status;
  const url = c.transaction && c.transaction.url;
  if (!url) throw new Error('Tap did not return a payment page');
  return url;
};

// ask Tap for the charge's real status; true only for a captured charge matching this payment
const checkCharge = async (p, tapId) => {
  const id = tapId || p.tap_id;
  if (!id || !/^chg_[\w]+$/.test(id)) return { paid: false, status: 'UNKNOWN' };
  const c = await tap('GET', `/charges/${encodeURIComponent(id)}`);
  const meta = c.metadata || {};
  const matches = String(meta.payment_id) === String(p.id) && +c.amount === +p.amount && String(c.currency).toUpperCase() === 'SAR';
  p.tap_id = c.id;
  p.tap_status = c.status;
  return { paid: c.status === 'CAPTURED' && matches, status: c.status, mismatch: c.status === 'CAPTURED' && !matches };
};

// mark refunded locally and, for a Tap payment, send the refund to Tap (errors are kept on the payment)
const refund = (p, reason = 'requested_by_customer') => {
  if (!p || p.status !== 'paid') return;
  p.status = 'refunded';
  p.refunded_at = now();
  if (p.provider === 'tap' && p.tap_id && enabled()) {
    tap('POST', '/refunds', { charge_id: p.tap_id, amount: p.amount, currency: 'SAR', reason, reference: { merchant: `RS-R${p.id}` }, metadata: { payment_id: String(p.id) } })
      .then((r) => { p.tap_refund_id = r.id; p.tap_refund_status = r.status; save(); })
      .catch((e) => { p.refund_error = String(e.message || e).slice(0, 300); console.error('Tap refund failed', p.id, p.refund_error); save(); });
  }
};

module.exports = { enabled, mode, startCharge, checkCharge, refund };
