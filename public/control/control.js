/* RentShare private control panel */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
  const ts = (s) => (s ? new Date(String(s).includes('T') ? s : String(s).replace(' ', 'T') + 'Z').getTime() : 0);
  const dstr = (s) => (s ? new Date(ts(s)).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const D = 864e5;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 60 ? `من ${fmt(m)} دقيقة` : m < 1440 ? `من ${fmt(Math.round(m / 60))} ساعة` : `من ${fmt(Math.round(m / 1440))} يوم`; };

  const S = { me: null, data: null, tab: 'ov', range: 30, lview: 'board', lf: { src: '', city: '', q: '', st: '' }, listF: { st: '', q: '' }, accF: { role: '', q: '' }, armed: null, drawer: null, rejecting: null, map: null };

  const api = async (path, opts = {}) => {
    const r = await fetch(path, { method: opts.method || 'GET', headers: opts.body ? { 'Content-Type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.message || 'حدث خطأ'); e.status = r.status; e.code = j.error; throw e; }
    return j;
  };
  let toastT;
  const toast = (m, err) => { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); };

  /* ---------- labels ---------- */
  const LST = { active: ['منشور', 'ok'], full: ['مكتمل', 'info'], pending_review: ['بانتظار موافقتك', 'wait'], rejected: ['مرفوض', 'bad'], paused: ['متوقف', ''], draft: ['مسودة', ''], archived: ['مؤرشف', ''] };
  const BST = { pending_payment: ['لم يكمل الدفع', ''], pending_owner: ['بانتظار المالك', 'wait'], approved: ['وافق المالك', 'ok'], declined: ['رفض المالك', 'bad'], expired: ['انتهت المهلة', 'bad'], cancelled: ['ملغي', 'bad'], moved_in: ['تم الاستلام', 'vio'] };
  const ROLE = { tenant: 'مستأجر', owner: 'مالك', admin: 'مسؤول الموقع' };
  const st = (map, s) => { const x = map[s] || [s, '']; return `<span class="st ${x[1]}">${esc(x[0])}</span>`; };
  const LEADC = { 'جديد': '#2563eb', 'تم التواصل': '#7c4dff', 'متابعة': '#db2777', 'تم التسكين': '#0e9f6e', 'مستبعد': '#94a3b8' };
  const CH = ['#2563eb', '#0e9f6e', '#7c4dff', '#db2777'];
  const SEQ = ['#e7f8f1', '#b5ead3', '#6fd3ab', '#22b07f', '#0b7a55'];

  /* ---------- derived data ---------- */
  const leads = () => {
    const d = S.data;
    const out = [];
    d.bookings.forEach((b) => out.push({
      key: b.key, kind: 'b', src: b.guest ? 'guest' : 'acc', srcLabel: b.guest ? 'حجز من الرابط (بدون حساب)' : 'حجز بحساب', name: b.name || '—', contact: b.email || '', city: b.city,
      listing_id: b.listing_id, listing: b.listing_title, at: ts(b.created_at), match: b.match_pct, status: b.status, lead: b.lead, raw: b,
      line: `${b.age ? fmt(b.age) + ' سنة · ' : ''}${esc(b.job || '')}${b.move_date ? ' · انتقال ' + esc(b.move_date) : ''}`,
    }));
    d.requests.forEach((r) => out.push({
      key: r.key, kind: 'r', src: 'req', srcLabel: r.account ? 'طلب سكن بحساب' : 'طلب سكن من الرابط', name: r.name || '—', contact: r.contact || r.email || '', city: r.city,
      listing_id: null, listing: 'يبحث عن سكن', at: ts(r.created_at), match: null, status: r.status, lead: r.lead, raw: r,
      line: `${r.budget_max ? 'ميزانية ' + fmt(r.budget_max) + ' ريال' : ''}${r.room_pref ? ' · ' + esc(r.room_pref) : ''}`,
    }));
    d.inquiries.forEach((i) => out.push({
      key: i.key, kind: 'i', src: 'inq', srcLabel: 'استفسار على إعلان', name: i.name || '—', contact: i.email || '', city: i.city,
      listing_id: i.listing_id, listing: i.listing_title, at: ts(i.created_at), match: null, status: null, lead: i.lead, raw: i,
      line: esc((i.message || '').slice(0, 80)),
    }));
    return out.sort((a, b) => b.at - a.at);
  };
  const SRC = { guest: 'حجز من الرابط', acc: 'حجز بحساب', req: 'طلب سكن', inq: 'استفسار' };
  const srcTag = (l) => `<span class="src ${l.src === 'guest' ? 'guest' : l.src === 'acc' ? 'acc' : l.src}">${esc(SRC[l.src])}</span>`;
  const mBadge = (m) => (m == null ? '' : `<span class="mt ${m >= 75 ? 'h' : m >= 50 ? 'm' : 'l'}">${fmt(m)}%</span>`);
  const pending = () => S.data.listings.filter((l) => l.status === 'pending_review').sort((a, b) => ts(a.submitted_at || a.created_at) - ts(b.submitted_at || b.created_at));

  /* ---------- small chart helpers (same style as the reference panel) ---------- */
  const bars = (rows, cls) => { const mx = Math.max(1, ...rows.map((r) => r[1])); return `<div class="hb">${rows.map((r) => `<span title="${esc(r[0])}">${esc(r[0])}</span><span class="tr"><i class="${cls || ''}" style="width:${(r[1] / mx * 100).toFixed(1)}%"></i></span><b>${fmt(r[1])}</b>`).join('')}</div>`; };
  const funnel = (steps) => { const top = Math.max(1, steps[0][1]); return `<div class="fun">${steps.map((s, i) => `<div class="frow"><span>${esc(s[0])}</span><div class="ftr"><i style="width:${(s[1] / top * 100).toFixed(1)}%;background:${CH[i % 4]}"></i></div><b>${fmt(s[1])}</b><span class="small">${fmt(Math.round(s[1] / top * 100))}%</span></div>`).join('')}</div>`; };
  const donut = (items, total, center) => {
    const R = 58, r = 40, C = 2 * Math.PI; let a = -Math.PI / 2; const nz = items.filter((d) => d.v > 0); const tot = Math.max(1, nz.reduce((s, d) => s + d.v, 0));
    const segs = nz.map((d) => {
      const f = d.v / tot, a0 = a, a1 = a + f * C - (nz.length > 1 ? 0.03 : 0.0001); a += f * C;
      const big = a1 - a0 > Math.PI ? 1 : 0, p = (rr, an) => [70 + rr * Math.cos(an), 70 + rr * Math.sin(an)];
      const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1), [x2, y2] = p(r, a1), [x3, y3] = p(r, a0);
      return `<path d="M${x0},${y0}A${R},${R} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${big} 0 ${x3},${y3}Z" fill="${d.c}"><title>${esc(d.k)}: ${d.v}</title></path>`;
    }).join('');
    return `<div class="donut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="${esc(center)}">${segs || '<circle cx="70" cy="70" r="49" fill="none" stroke="#e8edf3" stroke-width="18"/>'}<text x="70" y="68" text-anchor="middle" font-size="22" font-weight="700" fill="#06262d">${fmt(total)}</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="#7a8696">${esc(center)}</text></svg><ul class="lg">${items.map((d) => `<li><i style="background:${d.c}"></i><span>${esc(d.k)}</span><b>${fmt(d.v)}</b><span class="small">${fmt(Math.round(d.v / tot * 100))}%</span></li>`).join('')}</ul></div>`;
  };
  const heat = (times) => {
    const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], blocks = ['١٢ص–٦ص', '٦ص–١٢ظ', '١٢ظ–٦م', '٦م–١٢ص'], g = days.map(() => [0, 0, 0, 0]);
    times.forEach((t) => { if (!t) return; const d = new Date(t); g[d.getDay()][Math.floor(d.getHours() / 6)]++; });
    const mx = Math.max(1, ...g.flat());
    return `<div class="heat"><span></span>${blocks.map((b) => `<span class="hh">${b}</span>`).join('')}${days.map((dn, i) => `<span class="hd">${dn}</span>${g[i].map((v, k) => `<span class="hc" style="background:${v ? SEQ[Math.min(4, 1 + Math.floor(v / mx * 3.99))] : '#f3f6f9'};color:${v / mx > 0.6 ? '#fff' : '#06262d'}" title="${dn} ${blocks[k]}: ${v}">${v ? fmt(v) : ''}</span>`).join('')}`).join('')}</div>`;
  };
  const areaChart = (el, series, label) => {
    if (!el) return;
    const W = el.clientWidth || 600, H = 230, pl = 34, pr = 12, pt = 14, pb = 26, n = series.length;
    const mx = Math.max(4, ...series.map((d) => d.v)), nice = Math.ceil(mx / 4) * 4, x = (i) => pl + (n < 2 ? 0 : i * (W - pl - pr) / (n - 1)), y = (v) => pt + (H - pt - pb) * (1 - v / nice);
    const fx = (t) => new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
    const line = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
    const area = line + `L${x(n - 1).toFixed(1)},${y(0)}L${x(0)},${y(0)}Z`;
    const ticks = [0, nice / 4, nice / 2, nice * 3 / 4, nice].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf3"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#7a8696">${v}</text>`).join('');
    const every = Math.ceil(n / (W < 520 ? 4 : 7)), xl = series.map((d, i) => (i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7a8696">${esc(fx(d.t))}</text>` : '')).join('');
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".22"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>${ticks}<path d="${area}" fill="url(#ga)"/><path d="${line}" fill="none" stroke="#2563eb" stroke-width="2" stroke-linejoin="round"/><line class="xh" y1="${pt}" y2="${H - pb}" stroke="#15295a" stroke-dasharray="3 3" opacity="0"/><circle class="xd" r="4.5" fill="#2563eb" stroke="#fff" stroke-width="2" opacity="0"/>${xl}</svg><div class="ttip" hidden></div>`;
    const svg = el.querySelector('svg'), tt = el.querySelector('.ttip'), xh = el.querySelector('.xh'), xd = el.querySelector('.xd');
    const move = (e) => {
      const r = svg.getBoundingClientRect(), px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      let i = Math.round((px - pl) / ((W - pl - pr) / Math.max(1, n - 1))); i = Math.max(0, Math.min(n - 1, i));
      xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('opacity', '1'); xd.setAttribute('cx', x(i)); xd.setAttribute('cy', y(series[i].v)); xd.setAttribute('opacity', '1');
      tt.hidden = false; tt.textContent = `${fx(series[i].t)}: ${fmt(series[i].v)} ${label}`; tt.style.left = Math.min(W - 170, Math.max(0, x(i) - 70)) + 'px'; tt.style.top = '0px';
    };
    svg.addEventListener('mousemove', move); svg.addEventListener('touchmove', move, { passive: true });
    svg.addEventListener('mouseleave', () => { tt.hidden = true; xh.setAttribute('opacity', '0'); xd.setAttribute('opacity', '0'); });
  };
  const drawMap = (el, rows) => {
    if (!el || !window.L) return;
    if (S.map) { S.map.remove(); S.map = null; }
    const m = window.L.map(el, { scrollWheelZoom: false }).setView([24.2, 45.1], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(m);
    const pts = [];
    rows.filter((l) => l.lat != null).forEach((l) => {
      const c = l.status === 'pending_review' ? '#b7791f' : ['active', 'full'].includes(l.display_status) ? '#0e9f6e' : '#94a3b8';
      window.L.circleMarker([l.lat, l.lng], { radius: 8, color: '#fff', weight: 2, fillColor: c, fillOpacity: 0.9 }).addTo(m)
        .bindPopup(`<b>${esc(l.title)}</b><br>${esc(l.district || '')}، ${esc(l.city || '')}<br>${st(LST, l.display_status)} · ${fmt(l.price)} ريال<br><span class="small">${fmt(l.inquiries)} استفسار · ${fmt(l.views)} مشاهدة</span>`);
      pts.push([l.lat, l.lng]);
    });
    if (pts.length) m.fitBounds(pts, { padding: [30, 30], maxZoom: 12 });
    S.map = m;
  };

  /* ---------- overview ---------- */
  const renderOverview = () => {
    const d = S.data, now = Date.now(), RG = S.range, from = RG === 'all' ? 0 : now - RG * D, prevFrom = RG === 'all' ? 0 : now - 2 * RG * D;
    const all = leads(), cur = all.filter((l) => l.at >= from), prev = RG === 'all' ? [] : all.filter((l) => l.at >= prevFrom && l.at < from);
    const inR = (s) => ts(s) >= from, inP = (s) => RG !== 'all' && ts(s) >= prevFrom && ts(s) < from;
    const delta = (a, b) => (RG === 'all' ? '' : a === b ? '<em>زي الفترة اللي قبلها</em>' : `<em class="${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${fmt(Math.abs(a - b))} عن الفترة اللي قبلها</em>`);
    const rlabel = RG === 'all' ? 'من البداية' : `آخر ${fmt(RG)} يوم`;
    const live = d.listings.filter((l) => ['active', 'full'].includes(l.display_status));
    const pend = pending();
    const bk = d.bookings.filter((b) => inR(b.created_at));
    const paidB = bk.filter((b) => b.status !== 'pending_payment');
    const decided = paidB.filter((b) => ['approved', 'declined', 'moved_in'].includes(b.status));
    const okB = decided.filter((b) => b.status !== 'declined');
    const revenue = d.payments.filter((p) => p.status === 'paid' && inR(p.paid_at || p.created_at)).reduce((n, p) => n + p.amount, 0);
    const prevRevenue = d.payments.filter((p) => p.status === 'paid' && inP(p.paid_at || p.created_at)).reduce((n, p) => n + p.amount, 0);
    const newUsers = d.users.filter((u) => inR(u.created_at)), prevUsers = d.users.filter((u) => inP(u.created_at));
    const newListings = d.listings.filter((l) => inR(l.created_at)).length, prevListings = d.listings.filter((l) => inP(l.created_at)).length;
    const untouched = all.filter((l) => l.lead.status === 'جديد');
    const guests = cur.filter((l) => l.src === 'guest' || (l.kind === 'r' && !l.raw.account)).length;
    const kpi = [
      [fmt(cur.length), 'عميل جديد · ' + rlabel, delta(cur.length, prev.length)],
      [fmt(guests), 'جاو من الرابط بدون حساب', `<em>${fmt(cur.length - guests)} من حسابات مسجّلة</em>`],
      [fmt(newUsers.length), 'حساب جديد · ' + rlabel, delta(newUsers.length, prevUsers.length)],
      [fmt(pend.length), 'إعلان بانتظار موافقتك', pend.length ? '<em class="down">راجعهم من «الموافقات»</em>' : '<em>مفيش حاجة مستنية</em>'],
      [fmt(live.length), 'إعلان منشور الآن', `<em>${fmt(newListings)} إعلان جديد · ${rlabel}</em>`],
      [fmt(paidB.length), 'حجز مدفوع · ' + rlabel, `<em>${fmt(bk.length - paidB.length)} ما كملوش الدفع</em>`],
      [decided.length ? fmt(Math.round(okB.length / decided.length * 100)) + '%' : '—', 'نسبة موافقة الملاك', `<em>${fmt(okB.length)} من ${fmt(decided.length)} اتحسم أمرهم</em>`],
      [fmt(revenue) + ' ر.س', 'الإيراد · ' + rlabel, delta(revenue, prevRevenue)],
      [fmt(untouched.length), 'عميل لسه ما اتواصلتش معاه', ''],
    ];
    const al = [];
    if (pend.length) al.push(['hi', `${fmt(pend.length)} إعلان مستني موافقتك قبل ما يظهر للناس.`, '<button class="sm" data-tab="appr">راجعهم</button>']);
    const soon = d.bookings.filter((b) => b.status === 'pending_owner' && b.owner_deadline && ts(b.owner_deadline) - now < 12 * 3600e3);
    if (soon.length) al.push(['hi', `${fmt(soon.length)} حجز مهلة المالك فيه بتخلص خلال ١٢ ساعة.`, '<button class="ghost sm" data-tab="leads">افتح العملاء</button>']);
    const oldNew = untouched.filter((l) => l.at < now - 3 * D);
    if (oldNew.length) al.push(['', `${fmt(oldNew.length)} عميل بقالهم أكتر من ٣ أيام من غير متابعة.`, '<button class="ghost sm" data-tab="leads">تابعهم</button>']);
    const openReports = d.reports.filter((r) => ['open', 'reviewing'].includes(r.status));
    if (openReports.length) al.push(['', `${fmt(openReports.length)} بلاغ مفتوح من المستخدمين.`, '']);
    live.filter((l) => !l.inquiries && ts(l.published_at || l.created_at) < now - 7 * D).forEach((l) => al.push(['', `«${esc(l.title)}» منشور من أكتر من أسبوع ومفيش عليه استفسارات.`, `<button class="ghost sm" data-open-listing="${l.id}">تفاصيل</button>`]));
    const unv = new Set(live.filter((l) => !l.owner_verified).map((l) => l.owner_id));
    if (unv.size) al.push(['', `${fmt(unv.size)} مالك عندهم إعلانات منشورة ولسه مش موثّقين.`, '<button class="ghost sm" data-tab="acc">وثّقهم</button>']);
    if (!al.length) al.push(['ok', 'كله تمام، مفيش حاجة محتاجة تدخل منك دلوقتي.', '']);

    const ev = [];
    d.listings.forEach((l) => ev.push([ts(l.submitted_at || l.created_at), 'l', `${l.status === 'pending_review' ? 'طلب نشر' : 'إعلان'} «${esc(l.title)}» من ${esc(l.owner_name || '')}`]));
    d.users.forEach((u) => ev.push([ts(u.created_at), 'u', `حساب ${ROLE[u.role] || ''} جديد: ${esc(u.name)}`]));
    all.forEach((l) => ev.push([l.at, '', `${esc(l.name)} · ${esc(l.srcLabel)}${l.listing_id ? ` على «${esc(l.listing)}»` : ''}`]));
    d.reports.forEach((r) => ev.push([ts(r.created_at), 'r', `بلاغ من ${esc(r.reporter_name || '')}: ${esc(r.reason)}`]));
    ev.sort((a, b) => b[0] - a[0]);

    const bySrc = {}; cur.forEach((l) => { bySrc[SRC[l.src]] = (bySrc[SRC[l.src]] || 0) + 1; });
    const perL = {}; cur.forEach((l) => { if (l.listing_id) perL[l.listing_id] = (perL[l.listing_id] || 0) + 1; });
    const topL = d.listings.map((l) => [l.title, perL[l.id] || 0]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const byCity = {}; cur.forEach((l) => { const c = l.city || 'غير محدد'; byCity[c] = (byCity[c] || 0) + 1; });
    const lCity = {}; live.forEach((l) => { lCity[l.city || '—'] = (lCity[l.city || '—'] || 0) + 1; });
    const ownersTop = {}; cur.forEach((l) => { if (l.raw.owner_name) ownersTop[l.raw.owner_name] = (ownersTop[l.raw.owner_name] || 0) + 1; else if (l.listing_id) { const x = d.listings.find((y) => y.id === l.listing_id); if (x) ownersTop[x.owner_name] = (ownersTop[x.owner_name] || 0) + 1; } });
    const leadSt = d.lead_statuses.map((s) => ({ k: s, v: all.filter((l) => l.lead.status === s).length, c: LEADC[s] }));

    return `
    <div class="sh"><div><h2>${cur.length ? `${fmt(cur.length)} عميل · ${rlabel}` : 'متابعة المنصة'}</h2><p>المنصة فيها ${fmt(live.length)} إعلان منشور في ${fmt(new Set(live.map((l) => l.city)).size)} مدينة، و${fmt(d.users.length)} حساب، و${fmt(all.length)} عميل من البداية.</p></div>
      <div class="row"><div class="seg" role="group" aria-label="الفترة">${[[7, '٧ أيام'], [30, '٣٠ يوم'], [90, '٩٠ يوم'], ['all', 'الكل']].map((r) => `<button class="${String(RG) === String(r[0]) ? 'on' : ''}" data-range="${r[0]}">${r[1]}</button>`).join('')}</div><button class="ghost sm" data-act="refresh">تحديث البيانات</button></div></div>
    <div class="kpis">${kpi.map((k) => `<div class="kpi"><b>${k[0]}</b><span>${k[1]}</span>${k[2]}</div>`).join('')}</div>
    <div class="cgrid">
      <div class="panel wide"><h3>العملاء يوم بيوم</h3><p class="pp">حجوزات وطلبات سكن واستفسارات · ${rlabel} · حرّك الماوس على الرسم</p><div class="area" id="areaC"></div></div>
      <div class="panel"><h3>رحلة الحجز</h3><p class="pp">من بداية الحجز لاستلام السكن · ${rlabel}</p>${bk.length ? funnel([['بدأوا الحجز', bk.length], ['دفعوا العمولة', paidB.length], ['وافق المالك', okB.length], ['استلموا السكن', bk.filter((b) => b.status === 'moved_in').length]]) : '<p class="small">مفيش حجوزات في الفترة دي.</p>'}</div>
      <div class="panel"><h3>متابعة العملاء</h3><p class="pp">الحالة اللي إنت حاططها لكل عميل</p>${donut(leadSt, all.length, 'عميل')}</div>
      <div class="panel"><h3>مصدر العملاء</h3><p class="pp">${rlabel}</p>${Object.keys(bySrc).length ? bars(Object.entries(bySrc).sort((a, b) => b[1] - a[1]), 'v') : '<p class="small">لسه مفيش عملاء.</p>'}</div>
      <div class="panel"><h3>أوقات الطلبات</h3><p class="pp">أكتر الأيام والأوقات اللي الناس بتطلب فيها</p>${cur.length ? heat(cur.map((l) => l.at)) : '<p class="small">لسه مفيش بيانات.</p>'}</div>
      <div class="panel wide"><h3>الخريطة</h3><p class="pp">كل الإعلانات · أخضر منشور · برتقالي بانتظار موافقتك · رمادي متوقف</p><div class="cmap" id="ctlMap"></div></div>
      <div class="panel"><h3>يحتاج انتباهك</h3><p class="pp">${al[0][0] === 'ok' ? 'مفيش تنبيهات' : fmt(al.length) + ' تنبيه'}</p><div class="alerts">${al.map((a) => `<div class="alert ${a[0]}"><span>${a[1]}</span>${a[2]}</div>`).join('')}</div></div>
      <div class="panel"><h3>آخر النشاط</h3><p class="pp">آخر ١٥ حدث على المنصة</p><div class="feed">${ev.slice(0, 15).map((e) => `<div><i class="${e[1]}"></i><span>${e[2]}</span><span class="small">${e[0] ? ago(e[0]) : ''}</span></div>`).join('') || '<p class="small">مفيش نشاط لسه.</p>'}</div></div>
      <div class="panel"><h3>أكتر الإعلانات طلبًا</h3><p class="pp">عدد العملاء · ${rlabel}</p>${topL.length ? bars(topL, 'm') : '<p class="small">لسه مفيش طلبات.</p>'}</div>
      <div class="panel"><h3>أكتر الملاك جذبًا للعملاء</h3><p class="pp">${rlabel}</p>${Object.keys(ownersTop).length ? bars(Object.entries(ownersTop).sort((a, b) => b[1] - a[1]).slice(0, 8), 'v') : '<p class="small">لسه مفيش بيانات.</p>'}</div>
      <div class="panel"><h3>العملاء حسب المدينة</h3><p class="pp">${rlabel}</p>${Object.keys(byCity).length ? bars(Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 10), 'b') : '<p class="small">لسه مفيش عملاء.</p>'}</div>
      <div class="panel"><h3>الإعلانات المنشورة حسب المدينة</h3><p class="pp">الإعلانات الظاهرة الآن</p>${Object.keys(lCity).length ? bars(Object.entries(lCity).sort((a, b) => b[1] - a[1]).slice(0, 10)) : '<p class="small">مفيش إعلانات منشورة.</p>'}</div>
      <div class="panel wide"><h3>أداء كل إعلان</h3><p class="pp">${fmt(d.listings.length)} إعلان · العملاء ${rlabel}</p>
        <div class="scroll"><table><thead><tr><th>الإعلان</th><th>المالك</th><th>المدينة</th><th>السعر</th><th>مشاهدات</th><th>استفسارات</th><th>حجوزات</th><th>متوسط التطابق</th><th>الحالة</th></tr></thead><tbody>${d.listings.slice().sort((a, b) => ts(b.created_at) - ts(a.created_at)).map((l) => {
          const bs = d.bookings.filter((b) => b.listing_id === l.id && b.status !== 'pending_payment' && inR(b.created_at)); const ms = bs.map((b) => b.match_pct).filter((x) => x != null);
          return `<tr><td><a href="#" data-open-listing="${l.id}">${esc(l.title)}</a><div class="small">${esc(l.district || '')}</div></td><td>${esc(l.owner_name || '')}${l.owner_verified ? '<span class="vchk">✓</span>' : ''}</td><td>${esc(l.city || '')}</td><td>${fmt(l.price)}</td><td>${fmt(l.views)}</td><td>${fmt(l.inquiries)}</td><td><b>${fmt(bs.length)}</b></td><td>${ms.length ? mBadge(Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)) : '—'}</td><td>${st(LST, l.display_status)}</td></tr>`;
        }).join('')}</tbody></table></div></div>
    </div>`;
  };
  const afterOverview = () => {
    const all = leads(), now = Date.now(), RG = S.range;
    const nd = RG === 'all' ? Math.min(180, Math.max(14, Math.ceil((now - Math.min(now, ...all.map((l) => l.at || now))) / D) + 1)) : RG;
    const days = []; for (let i = nd - 1; i >= 0; i--) { const d0 = new Date(now - i * D); d0.setHours(0, 0, 0, 0); days.push({ t: d0.getTime(), v: 0 }); }
    all.forEach((l) => { for (let i = days.length - 1; i >= 0; i--) if (l.at >= days[i].t) { if (l.at < days[i].t + D) days[i].v++; break; } });
    areaChart($('#areaC'), days, 'عميل');
    drawMap($('#ctlMap'), S.data.listings);
  };

  /* ---------- approvals ---------- */
  const listingCard = (l, actions) => `
    <div class="acard"><div class="cov" style="${l.cover ? `background-image:url('${esc(l.cover)}')` : ''}">${l.cover ? '' : 'بدون صور'}</div>
      <div style="display:grid;gap:8px;min-width:0">
        <div class="row" style="justify-content:space-between"><h3>${esc(l.title)}</h3>${st(LST, l.status)}</div>
        <div class="meta"><span>📍 ${esc(l.district || '')}، ${esc(l.city || '')}</span><span>${l.kind === 'apartment' ? `شقة كاملة · مطلوب ${fmt(l.partners_needed)} شريك` : 'غرفة'}</span><span>💰 ${fmt(l.price)} ريال${l.kind === 'apartment' ? ' (يبدأ من)' : ''}</span><span>${l.gender === 'f' ? 'قسم البنات' : 'قسم الشباب'}</span><span>🖼 ${fmt(l.photos)} صورة</span></div>
        <div class="meta"><span>المالك: <b>${esc(l.owner_name || '')}</b>${l.owner_verified ? '<span class="vchk" title="موثّق">✓</span>' : ' (غير موثّق)'}</span><span dir="ltr">${esc(l.owner_email || '')}</span><span>اتبعت ${l.submitted_at ? ago(ts(l.submitted_at)) : dstr(l.created_at)}</span></div>
        ${l.traits.length ? `<div class="tags">${l.traits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        ${l.about ? `<p class="small" style="margin:0">${esc(l.about.slice(0, 300))}</p>` : ''}
        ${l.reject_reason ? `<p class="small" style="margin:0;color:var(--rose)">سبب الرفض: ${esc(l.reject_reason)}</p>` : ''}
        ${S.rejecting === l.id ? `<div style="display:grid;gap:8px"><textarea id="rejReason" placeholder="سبب الرفض (هيوصل للمالك في إشعار)"></textarea><div class="row"><button class="warn sm" data-act="rejectGo" data-id="${l.id}">تأكيد الرفض</button><button class="ghost sm" data-act="rejectCancel">إلغاء</button></div></div>` : `<div class="row">${actions}</div>`}
      </div></div>`;
  const renderApprovals = () => {
    const p = pending(), rej = S.data.listings.filter((l) => l.status === 'rejected');
    return `<div class="sh"><div><h2>طلبات النشر</h2><p>${S.data.review ? 'أي إعلان جديد من المالك بيستنى موافقتك هنا قبل ما يظهر للمستأجرين.' : 'المراجعة متوقفة (LISTING_REVIEW=false): الإعلانات بتتنشر على طول.'}</p></div></div>
      <div class="appr">${p.length ? p.map((l) => listingCard(l, `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة ونشر</button><button class="warn sm" data-act="reject" data-id="${l.id}">رفض</button><button class="ghost sm" data-open-listing="${l.id}">كل التفاصيل</button>${!l.owner_verified ? `<button class="ghost sm" data-act="verify" data-id="${l.owner_id}" data-v="1">توثيق المالك</button>` : ''}`)).join('') : '<div class="panel empty">مفيش طلبات نشر جديدة 🎉</div>'}</div>
      ${rej.length ? `<div class="sh" style="margin-top:28px"><div><h2 style="font-size:20px">مرفوضة مؤخرًا</h2><p>لو المالك عدّلها وبعتها تاني هترجع لفوق.</p></div></div><div class="appr">${rej.map((l) => listingCard(l, `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة ونشر</button>`)).join('')}</div>` : ''}`;
  };

  /* ---------- listings ---------- */
  const renderListings = () => {
    const f = S.listF, q = f.q.trim().toLowerCase();
    const rows = S.data.listings.filter((l) => (!f.st || l.display_status === f.st || l.status === f.st) && (!q || [l.title, l.city, l.district, l.owner_name, l.owner_email].join(' ').toLowerCase().includes(q))).sort((a, b) => ts(b.created_at) - ts(a.created_at));
    const counts = {}; S.data.listings.forEach((l) => { counts[l.display_status] = (counts[l.display_status] || 0) + 1; });
    return `<div class="sh"><div><h2>كل الإعلانات</h2><p>${fmt(S.data.listings.length)} إعلان. تقدر توقف أو تنشر أو تأرشف أي إعلان.</p></div></div>
      <div class="filters"><label>الحالة<select data-f="listF.st"><option value="">الكل</option>${Object.keys(LST).map((k) => `<option value="${k}" ${f.st === k ? 'selected' : ''}>${LST[k][0]} (${fmt(counts[k] || 0)})</option>`).join('')}</select></label><label>بحث<input data-f="listF.q" value="${esc(f.q)}" placeholder="عنوان، مدينة، مالك…"></label></div>
      <div class="panel scroll">${rows.length ? `<table><thead><tr><th>الإعلان</th><th>المالك</th><th>السعر</th><th>مشاهدات / استفسارات</th><th>تاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map((l) => `<tr><td><a href="#" data-open-listing="${l.id}"><b>${esc(l.title)}</b></a><div class="small">${esc(l.district || '')}، ${esc(l.city || '')} · ${l.kind === 'apartment' ? 'شقة كاملة' : 'غرفة'}</div></td><td>${esc(l.owner_name || '')}${l.owner_verified ? '<span class="vchk">✓</span>' : ''}<div class="small" dir="ltr">${esc(l.owner_email || '')}</div></td><td>${fmt(l.price)}</td><td>${fmt(l.views)} / ${fmt(l.inquiries)}</td><td class="small">${dstr(l.created_at)}</td><td>${st(LST, l.display_status)}</td><td><div class="row">${['pending_review', 'rejected'].includes(l.status) ? `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة</button>` : ''}${['active'].includes(l.status) ? `<a class="small" href="/listing/${l.id}" target="_blank" rel="noopener">عرض</a><button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="paused">إيقاف</button>` : ''}${['paused', 'archived'].includes(l.status) && l.approved_at ? `<button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="active">نشر</button>` : ''}${l.status !== 'archived' ? `<button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="archived">أرشفة</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش إعلانات بالفلتر ده.</div>'}</div>`;
  };

  /* ---------- leads (clients) ---------- */
  const leadRows = () => {
    const f = S.lf, q = f.q.trim().toLowerCase();
    return leads().filter((l) => (!f.src || l.src === f.src) && (!f.city || l.city === f.city) && (!f.st || l.lead.status === f.st) && (!q || [l.name, l.contact, l.listing, l.city, l.raw.ref, l.raw.notes, l.raw.message].join(' ').toLowerCase().includes(q)));
  };
  const leadCard = (l, i) => {
    const sts = S.data.lead_statuses;
    return `<div class="kcard" draggable="true" data-key="${esc(l.key)}"><div class="row" style="justify-content:space-between"><b>${esc(l.name)}</b>${mBadge(l.match)}</div>
      <div>${srcTag(l)} ${l.kind === 'b' ? st(BST, l.status) : ''}</div>
      <div class="small">${esc(l.listing)}${l.city ? ' · ' + esc(l.city) : ''}</div>
      ${l.line ? `<div class="small">${l.line}</div>` : ''}
      ${l.contact ? `<div class="small" dir="ltr" style="text-align:right">${esc(l.contact)}</div>` : ''}
      ${l.lead.note ? `<div class="small" style="color:var(--head)">📝 ${esc(l.lead.note.slice(0, 90))}</div>` : ''}
      <div class="row" style="justify-content:space-between"><span class="small">${ago(l.at)}</span><button class="ghost sm" data-open-lead="${esc(l.key)}">تفاصيل</button></div>
      <div class="row">${i > 0 ? `<button class="ghost sm" data-move="${esc(l.key)}" data-to="${sts[i - 1]}">→ ${sts[i - 1]}</button>` : ''}${i < sts.length - 1 ? `<button class="ghost sm" data-move="${esc(l.key)}" data-to="${sts[i + 1]}">${sts[i + 1]} ←</button>` : ''}</div></div>`;
  };
  const renderLeads = () => {
    const rows = leadRows(), all = leads(), sts = S.data.lead_statuses;
    const cities = [...new Set(all.map((l) => l.city).filter(Boolean))];
    const view = S.lview === 'board'
      ? `<div class="kb">${sts.map((s, i) => { const col = rows.filter((l) => l.lead.status === s); return `<div class="kcol" data-st="${esc(s)}"><div class="khead"><span class="st" style="background:${LEADC[s]}22;color:${LEADC[s]}">${esc(s)}</span><b>${fmt(col.length)}</b></div>${col.map((l) => leadCard(l, i)).join('') || '<div class="kempty">اسحب عميل هنا</div>'}</div>`; }).join('')}</div>`
      : `<div class="panel scroll">${rows.length ? `<table><thead><tr><th>العميل</th><th>المصدر</th><th>الإعلان / الطلب</th><th>التواصل</th><th>التاريخ</th><th>الحجز</th><th>متابعتك</th></tr></thead><tbody>${rows.map((l) => `<tr><td><a href="#" data-open-lead="${esc(l.key)}"><b>${esc(l.name)}</b></a> ${mBadge(l.match)}${l.line ? `<div class="small">${l.line}</div>` : ''}</td><td>${srcTag(l)}</td><td>${esc(l.listing)}<div class="small">${esc(l.city || '')}</div></td><td dir="ltr" style="text-align:right">${esc(l.contact || '—')}</td><td class="small">${dstr(new Date(l.at).toISOString())}</td><td>${l.kind === 'b' ? st(BST, l.status) : '—'}</td><td><select data-lead-st="${esc(l.key)}" aria-label="حالة المتابعة">${sts.map((s) => `<option ${s === l.lead.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش عملاء بالفلتر ده.</div>'}</div>`;
    return `<div class="sh"><div><h2>كل العملاء</h2><p>كل اللي قدّموا: حجوزات بحساب، حجوزات من الرابط بدون حساب، طلبات سكن، واستفسارات. ${fmt(all.length)} عميل.</p></div>
      <div class="row"><div class="seg">${[['board', 'لوحة'], ['table', 'جدول']].map((v) => `<button class="${S.lview === v[0] ? 'on' : ''}" data-lview="${v[0]}">${v[1]}</button>`).join('')}</div><button class="ghost sm" data-act="csv">تنزيل Excel (CSV)</button></div></div>
      <div class="filters">
        <label>المصدر<select data-f="lf.src"><option value="">الكل</option>${Object.entries(SRC).map(([k, v]) => `<option value="${k}" ${S.lf.src === k ? 'selected' : ''}>${v} (${fmt(all.filter((l) => l.src === k).length)})</option>`).join('')}</select></label>
        <label>المدينة<select data-f="lf.city"><option value="">كل المدن</option>${cities.map((c) => `<option ${S.lf.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label>المتابعة<select data-f="lf.st"><option value="">الكل</option>${sts.map((s) => `<option ${S.lf.st === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label>بحث<input data-f="lf.q" value="${esc(S.lf.q)}" placeholder="اسم، إيميل، رقم حجز…"></label>
      </div>${view}`;
  };

  /* ---------- accounts ---------- */
  const renderAccounts = () => {
    const f = S.accF, q = f.q.trim().toLowerCase();
    const rows = S.data.users.filter((u) => (!f.role || u.role === f.role) && (!q || [u.name, u.email, u.job].join(' ').toLowerCase().includes(q))).sort((a, b) => ts(b.created_at) - ts(a.created_at));
    const c = (r) => S.data.users.filter((u) => u.role === r).length;
    return `<div class="sh"><div><h2>الحسابات المسجّلة</h2><p>${fmt(S.data.users.length)} حساب: ${fmt(c('tenant'))} مستأجر، ${fmt(c('owner'))} مالك.</p></div></div>
      <div class="filters"><label>النوع<select data-f="accF.role"><option value="">الكل</option>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${f.role === k ? 'selected' : ''}>${v} (${fmt(c(k))})</option>`).join('')}</select></label><label>بحث<input data-f="accF.q" value="${esc(f.q)}" placeholder="اسم، إيميل…"></label></div>
      <div class="panel scroll">${rows.length ? `<table><thead><tr><th>الاسم</th><th>الإيميل</th><th>النوع</th><th>إعلانات / حجوزات</th><th>تاريخ التسجيل</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map((u) => `<tr><td><b>${esc(u.name)}</b>${u.verified ? '<span class="vchk" title="موثّق">✓</span>' : ''}<div class="small">${[u.age ? fmt(u.age) + ' سنة' : '', u.job, u.gender === 'f' ? 'أنثى' : 'ذكر'].filter(Boolean).map(esc).join(' · ')}</div></td><td dir="ltr" style="text-align:right">${esc(u.email)}</td><td>${esc(ROLE[u.role] || u.role)}</td><td>${fmt(u.listings)} / ${fmt(u.bookings)}</td><td class="small">${dstr(u.created_at)}</td><td>${u.disabled ? '<span class="st bad">موقوف</span>' : u.suspended_until && ts(u.suspended_until) > Date.now() ? '<span class="st wait">مراسلة معلّقة</span>' : '<span class="st ok">نشط</span>'}</td><td><div class="row"><button class="ghost sm" data-act="verify" data-id="${u.id}" data-v="${u.verified ? 0 : 1}">${u.verified ? 'إلغاء التوثيق' : 'توثيق'}</button>${u.role !== 'admin' ? `<button class="${u.disabled ? 'ghost' : 'warn'} sm${S.armed === 'u' + u.id ? ' armed' : ''}" data-act="disable" data-id="${u.id}" data-v="${u.disabled ? 0 : 1}">${u.disabled ? 'تفعيل الحساب' : S.armed === 'u' + u.id ? 'متأكد؟' : 'إيقاف الحساب'}</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش حسابات بالفلتر ده.</div>'}</div>`;
  };

  /* ---------- drawer ---------- */
  const kv = (rows) => `<dl class="kv">${rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '').map((r) => `<dt>${esc(r[0])}</dt><dd>${r[2] ? r[1] : esc(r[1])}</dd>`).join('')}</dl>`;
  const renderDrawer = () => {
    if (!S.drawer) return '';
    let body = '';
    if (S.drawer.type === 'lead') {
      const l = leads().find((x) => x.key === S.drawer.key); if (!l) return '';
      const r = l.raw;
      const rows = l.kind === 'b'
        ? [['رقم الحجز', r.ref], ['الإعلان', r.listing_title], ['المالك', r.owner_name], ['حالة الحجز', st(BST, r.status), 1], ['الدفع', r.payment_status ? `${r.payment_status === 'paid' ? 'مدفوع' : r.payment_status === 'refunded' ? 'مسترجع' : 'لم يُدفع'} · ${fmt(r.amount)} ريال` : 'لم يُدفع'], ['الإيميل', r.email || 'حجز بدون حساب'], ['العمر', r.age], ['الوظيفة', r.job], ['الصفات', (r.traits || []).join('، ')], ['تاريخ الانتقال', r.move_date], ['المدة', r.duration_months ? fmt(r.duration_months) + ' شهر' : null], ['نصيبه من الإيجار', r.share ? fmt(r.share) + ' ريال' : null], ['نسبة التطابق', r.match_pct != null ? fmt(r.match_pct) + '%' : null], ['ملاحظة', r.note], ['تاريخ الطلب', dstr(r.created_at)]]
        : l.kind === 'r'
          ? [['التواصل', r.contact], ['المدينة', r.city], ['الأحياء', Array.isArray(r.districts) ? r.districts.join('، ') : r.districts], ['الميزانية', r.budget_max ? fmt(r.budget_max) + ' ريال' : null], ['نوع الغرفة', r.room_pref], ['تاريخ الانتقال', r.move_date], ['المدة', r.duration_months ? fmt(r.duration_months) + ' شهر' : null], ['العمر', r.age], ['الوظيفة', r.job], ['الصفات', (r.traits || []).join('، ')], ['ملاحظات', r.notes], ['مشاهدات', fmt(r.views)], ['حالة الطلب', r.status === 'active' ? 'نشط' : 'مقفول'], ['بحساب؟', r.account ? `نعم · ${r.email || ''}` : 'لا، من الرابط'], ['تاريخ الطلب', dstr(r.created_at)]]
          : [['الإعلان', r.listing_title], ['الإيميل', r.email], ['الرسالة', r.message], ['التاريخ', dstr(r.created_at)]];
      body = `<div class="row" style="justify-content:space-between"><h2>${esc(l.name)}</h2><button class="ghost sm" data-act="closeDrawer">إغلاق</button></div><div>${srcTag(l)}</div>${kv(rows)}
        <label>حالة المتابعة<select data-lead-st="${esc(l.key)}">${S.data.lead_statuses.map((s) => `<option ${s === l.lead.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label>ملاحظاتك الخاصة (محدش بيشوفها غيرك)<textarea id="leadNote">${esc(l.lead.note || '')}</textarea></label><div class="row"><button data-act="saveNote" data-key="${esc(l.key)}">حفظ الملاحظة</button>${l.lead.at ? `<span class="small">آخر تحديث ${ago(ts(l.lead.at))}</span>` : ''}</div>`;
    } else {
      const l = S.data.listings.find((x) => x.id === S.drawer.id); if (!l) return '';
      const bs = S.data.bookings.filter((b) => b.listing_id === l.id);
      const iq = S.data.inquiries.filter((i) => i.listing_id === l.id);
      body = `<div class="row" style="justify-content:space-between"><h2>${esc(l.title)}</h2><button class="ghost sm" data-act="closeDrawer">إغلاق</button></div>
        ${l.cover ? `<div style="aspect-ratio:16/9;border-radius:14px;background:url('${esc(l.cover)}') center/cover"></div>` : ''}
        ${kv([['الحالة', st(LST, l.display_status), 1], ['المالك', `${esc(l.owner_name || '')}${l.owner_verified ? ' ✓' : ''} · <span dir="ltr">${esc(l.owner_email || '')}</span>`, 1], ['المكان', `${l.district || ''}، ${l.city || ''}`], ['النوع', l.kind === 'apartment' ? `شقة كاملة · ${fmt(l.partners_needed)} شريك` : 'غرفة'], ['السعر', fmt(l.price) + ' ريال'], ['إجمالي الإيجار', l.total_rent ? fmt(l.total_rent) + ' ريال' : null], ['الغرف', l.rooms], ['أماكن متاحة', l.slots_left], ['الصور', fmt(l.photos)], ['الصفات المطلوبة', l.traits.join('، ')], ['عن السكن', l.about], ['مشاهدات', fmt(l.views)], ['تاريخ الإنشاء', dstr(l.created_at)], ['تاريخ الموافقة', l.approved_at ? dstr(l.approved_at) : null], ['سبب الرفض', l.reject_reason]])}
        <div class="row">${['pending_review', 'rejected'].includes(l.status) ? `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة ونشر</button>` : ''}${l.status === 'pending_review' ? `<button class="warn sm" data-act="reject" data-id="${l.id}" data-from-drawer="1">رفض</button>` : ''}${l.status === 'active' ? `<a href="/listing/${l.id}" target="_blank" rel="noopener">فتح الإعلان</a>` : ''}</div>
        <h3 style="margin:8px 0 0">الحجوزات (${fmt(bs.length)})</h3>${bs.length ? bs.map((b) => `<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:6px 0"><a href="#" data-open-lead="${esc(b.key)}">${esc(b.name)}</a>${b.guest ? '<span class="src guest">بدون حساب</span>' : ''}${st(BST, b.status)}<span class="small">${dstr(b.created_at)}</span></div>`).join('') : '<p class="small">مفيش حجوزات.</p>'}
        <h3 style="margin:8px 0 0">الاستفسارات (${fmt(iq.length)})</h3>${iq.length ? iq.map((i) => `<div style="border-bottom:1px solid var(--line);padding:6px 0"><a href="#" data-open-lead="${esc(i.key)}">${esc(i.name || '')}</a> <span class="small">${dstr(i.created_at)}</span><div class="small">${esc(i.message)}</div></div>`).join('') : '<p class="small">مفيش استفسارات.</p>'}`;
    }
    return `<div class="ov" data-act="closeDrawerBg"><aside class="drawer" role="dialog" aria-modal="true">${body}</aside></div>`;
  };

  /* ---------- shell ---------- */
  const renderLogin = (msg) => {
    $('#app').innerHTML = `<div class="login"><form id="loginForm" novalidate><div class="logo" style="color:var(--head)"><span class="dot"></span>RentShare · لوحة التحكم</div><h1>دخول لوحة التحكم</h1><p class="small" style="margin:0">اللوحة دي ليك إنت بس. الدخول بالإيميل وكلمة المرور الخاصين بيها.</p>
      ${S.me && !S.me.enabled ? '<p class="msg">اللوحة لسه مش مفعّلة على الخادم. ضيف CONTROL_EMAIL و CONTROL_PASSWORD في إعدادات البيئة وأعد التشغيل.</p>' : ''}
      <label>الإيميل<input id="lEmail" type="email" dir="ltr" autocomplete="username" required></label><label>كلمة المرور<input id="lPass" type="password" dir="ltr" autocomplete="current-password" required></label><p class="msg" id="lMsg">${esc(msg || '')}</p><button type="submit" id="lBtn">دخول</button><a class="small" href="/">ارجع للمنصة</a></form></div>`;
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault(); const b = $('#lBtn'); b.disabled = true; b.textContent = 'جارِ الدخول…'; $('#lMsg').textContent = '';
      try { await api('/api/control/login', { method: 'POST', body: { email: $('#lEmail').value, password: $('#lPass').value } }); S.me = await api('/api/control/me'); await load(); }
      catch (err) { $('#lMsg').textContent = err.message; b.disabled = false; b.textContent = 'دخول'; }
    });
    $('#lEmail').focus();
  };

  const render = () => {
    if (!S.data) return;
    const pc = pending().length, newLeads = leads().filter((l) => l.lead.status === 'جديد').length;
    const tabs = [['ov', 'المتابعة'], ['appr', 'الموافقات', pc], ['leads', 'العملاء', newLeads], ['listings', 'الإعلانات'], ['acc', 'الحسابات']];
    const body = S.tab === 'appr' ? renderApprovals() : S.tab === 'leads' ? renderLeads() : S.tab === 'listings' ? renderListings() : S.tab === 'acc' ? renderAccounts() : renderOverview();
    const focusF = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
    $('#app').innerHTML = `<header class="ctlbar"><div class="in"><div class="row"><div class="logo"><span class="dot"></span>لوحة التحكم</div><span class="small">${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
      <nav class="tabs" role="tablist">${tabs.map((t) => `<button role="tab" class="${S.tab === t[0] ? 'on' : ''}" data-tab="${t[0]}">${t[1]}${t[2] ? `<span class="cnt">${fmt(t[2])}</span>` : ''}</button>`).join('')}</nav>
      <div class="row"><span class="small" dir="ltr">${esc(S.me.email || '')}</span><button class="ghost sm" data-act="logout">خروج</button></div></div></header>
      <main class="wrap">${body}<p class="foot">اللوحة دي خاصة بيك: الدخول بإيميل وكلمة مرور من إعدادات الخادم ومنفصل عن حسابات الموقع. آخر تحديث للبيانات ${new Date().toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}.</p></main>${renderDrawer()}`;
    if (focusF) { const el = $(`[data-f="${focusF}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
    if (S.tab === 'ov') requestAnimationFrame(afterOverview); else if (S.map) { S.map.remove(); S.map = null; }
    bindBoard();
  };

  const bindBoard = () => {
    $$('.kcard').forEach((c) => {
      c.addEventListener('dragstart', (e) => { c.classList.add('dragging'); e.dataTransfer.setData('text/plain', c.dataset.key); });
      c.addEventListener('dragend', () => c.classList.remove('dragging'));
    });
    $$('.kcol').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('over'); const k = e.dataTransfer.getData('text/plain'); if (k) setLead(k, { status: col.dataset.st }); });
    });
  };

  const load = async () => {
    try { S.data = await api('/api/control/data'); render(); }
    catch (err) { if (err.status === 401 || err.status === 503) { S.data = null; renderLogin(err.status === 503 ? err.message : ''); } else toast(err.message, 1); }
  };

  const setLead = async (key, patch) => {
    try {
      const r = await api('/api/control/leads/' + encodeURIComponent(key), { method: 'PATCH', body: patch });
      const all = [...S.data.bookings, ...S.data.requests, ...S.data.inquiries]; const x = all.find((y) => y.key === key); if (x) x.lead = r.lead;
      render(); toast(patch.note !== undefined ? 'اتحفظت الملاحظة' : `اتنقل لـ «${r.lead.status}»`);
    } catch (err) { toast(err.message, 1); }
  };
  const act = async (fn, ok) => { try { await fn(); await load(); if (ok) toast(ok); } catch (err) { toast(err.message, 1); if (err.status === 401) renderLogin(); } };

  const csv = () => {
    const rows = leadRows();
    const head = ['النوع', 'الاسم', 'التواصل', 'الإعلان/الطلب', 'المدينة', 'حالة الحجز', 'المتابعة', 'ملاحظاتك', 'التطابق', 'التاريخ'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [head.map(q).join(',')].concat(rows.map((l) => [l.srcLabel, l.name, l.contact, l.listing, l.city, l.kind === 'b' ? (BST[l.status] || [l.status])[0] : '', l.lead.status, l.lead.note, l.match ?? '', new Date(l.at).toISOString().slice(0, 16).replace('T', ' ')].map(q).join(',')));
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rentshare-clients-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-range],[data-lview],[data-act],[data-open-lead],[data-open-listing],[data-move]');
    if (!t) return;
    if (t.dataset.act === 'closeDrawerBg') { if (e.target === t) { S.drawer = null; render(); } return; }
    if (t.tagName === 'A' && !t.dataset.openLead && !t.dataset.openListing) return;
    e.preventDefault();
    if (t.dataset.tab) { S.tab = t.dataset.tab; S.drawer = null; S.rejecting = null; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.range) { S.range = t.dataset.range === 'all' ? 'all' : +t.dataset.range; render(); return; }
    if (t.dataset.lview) { S.lview = t.dataset.lview; render(); return; }
    if (t.dataset.openLead) { S.drawer = { type: 'lead', key: t.dataset.openLead }; render(); return; }
    if (t.dataset.openListing) { S.drawer = { type: 'listing', id: +t.dataset.openListing }; render(); return; }
    if (t.dataset.move) { setLead(t.dataset.move, { status: t.dataset.to }); return; }
    const id = t.dataset.id;
    switch (t.dataset.act) {
      case 'refresh': act(() => Promise.resolve(), 'اتحدثت البيانات'); break;
      case 'logout': api('/api/control/logout', { method: 'POST' }).finally(() => { S.data = null; renderLogin(); }); break;
      case 'approve': act(() => api(`/api/control/listings/${id}/approve`, { method: 'POST' }), 'تمت الموافقة والإعلان اتنشر'); break;
      case 'reject': S.rejecting = +id; if (t.dataset.fromDrawer) { S.drawer = null; S.tab = 'appr'; } render(); { const r = $('#rejReason'); if (r) r.focus(); } break;
      case 'rejectCancel': S.rejecting = null; render(); break;
      case 'rejectGo': { const reason = ($('#rejReason') || {}).value || ''; S.rejecting = null; act(() => api(`/api/control/listings/${id}/reject`, { method: 'POST', body: { reason } }), 'اترفض الإعلان ووصل إشعار للمالك'); break; }
      case 'lstatus': act(() => api(`/api/control/listings/${id}/status`, { method: 'POST', body: { status: t.dataset.s } }), 'اتحدثت حالة الإعلان'); break;
      case 'verify': act(() => api(`/api/control/users/${id}`, { method: 'PATCH', body: { verified: t.dataset.v === '1' } }), t.dataset.v === '1' ? 'اتوثّق الحساب' : 'اتلغى التوثيق'); break;
      case 'disable':
        if (t.dataset.v === '1' && S.armed !== 'u' + id) { S.armed = 'u' + id; render(); setTimeout(() => { if (S.armed === 'u' + id) { S.armed = null; render(); } }, 4000); break; }
        S.armed = null; act(() => api(`/api/control/users/${id}`, { method: 'PATCH', body: { disabled: t.dataset.v === '1' } }), t.dataset.v === '1' ? 'اتوقف الحساب' : 'اتفعّل الحساب'); break;
      case 'csv': csv(); break;
      case 'closeDrawer': S.drawer = null; render(); break;
      case 'saveNote': setLead(t.dataset.key, { note: ($('#leadNote') || {}).value || '' }); break;
      default:
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.leadSt) { setLead(t.dataset.leadSt, { status: t.value }); return; }
    if (t.tagName === 'SELECT' && t.dataset.f) { const [o, k] = t.dataset.f.split('.'); S[o][k] = t.value; render(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.tagName === 'INPUT' && t.dataset.f) { const [o, k] = t.dataset.f.split('.'); S[o][k] = t.value; render(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.drawer) { S.drawer = null; render(); } });
  setInterval(() => { if (S.data && !S.drawer && !S.rejecting && !(document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName))) load(); }, 60e3);

  (async () => {
    try { S.me = await api('/api/control/me'); } catch { S.me = { enabled: false }; }
    if (S.me.signed_in) await load(); else renderLogin();
  })();
})();
