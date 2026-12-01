/* ShareRent private control panel */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
  const ts = (s) => (s ? new Date(String(s).includes('T') ? s : String(s).replace(' ', 'T') + 'Z').getTime() : 0);
  const dstr = (s) => (s ? new Date(ts(s)).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const D = 864e5;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 60 ? `من ${fmt(m)} دقيقة` : m < 1440 ? `من ${fmt(Math.round(m / 60))} ساعة` : `من ${fmt(Math.round(m / 1440))} يوم`; };

  const S = { me: null, data: null, tab: 'ov', range: 30, lview: 'board', lf: { src: '', city: '', q: '', st: '' }, listF: { st: '', q: '' }, accF: { role: '', q: '' }, armed: null, drawer: null, rejecting: null };

  const api = async (path, opts = {}) => {
    const r = await fetch(path, { method: opts.method || 'GET', headers: opts.body ? { 'Content-Type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.message || 'حدث خطأ'); e.status = r.status; e.code = j.error; throw e; }
    return j;
  };
  let toastT;
  const toast = (m, err) => { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); };

  /* ---------- labels ---------- */
  const LST = { active: ['منشور', 'ok'], full: ['مكتمل', 'info'], pending_review: ['بانتظار موافقتك', 'wait'], awaiting_payment: ['بانتظار الدفع', 'wait'], expired: ['انتهت مدته', ''], rejected: ['مرفوض', 'bad'], paused: ['متوقف', ''], draft: ['مسودة', ''], archived: ['مؤرشف', ''] };
  const BST = { pending_payment: ['لم يكمل الدفع', ''], pending_owner: ['بانتظار رد المالك', 'wait'], awaiting_payment: ['وافق المالك · بانتظار الدفع', 'wait'], approved: ['مدفوع ومؤكد', 'ok'], declined: ['رفض المالك', 'bad'], expired: ['انتهت المهلة', 'bad'], cancelled: ['ملغي', 'bad'], moved_in: ['تم الاستلام', 'vio'] };
  const ROLE = { tenant: 'مستأجر', owner: 'مالك', admin: 'مسؤول الموقع' };
  const st = (map, s) => { const x = map[s] || [s, '']; return `<span class="st ${x[1]}">${esc(x[0])}</span>`; };
  // new flow: request → owner confirms the room → tenant pays → chat opens
  const isPaidB = (b) => ['approved', 'moved_in'].includes(b.status) || ['paid', 'refunded'].includes(b.payment_status);
  const ownerOk = (b) => ['awaiting_payment', 'approved', 'moved_in'].includes(b.status) || (b.status === 'expired' && b.expired_reason === 'unpaid');
  const STAGEC = { 'مهتم': '#0b766c', 'وافق المؤجر': '#8f5200', 'دفع العمولة': '#8f5200', 'تم الحجز': '#0e7c3a', 'مغلقة': '#929292' };
  const stageTag = (l) => `<span class="st" style="background:${STAGEC[l.stage]}22;color:${STAGEC[l.stage]}">${esc(l.stage)}</span>`;
  const CH = ['#0b766c', '#c2456b', '#8f5200', '#6a6a6a'];
  const SEQ = ['#ebf6f4', '#d4ece8', '#7cc4b9', '#0e8576', '#075c54'];

  /* ---------- derived data ---------- */
  const leads = () => {
    const d = S.data;
    const out = [];
    d.bookings.forEach((b) => out.push({
      key: b.key, kind: 'b', src: b.guest ? 'guest' : 'acc', srcLabel: b.guest ? 'حجز من الرابط (بدون حساب)' : 'حجز بحساب', name: b.name || '—', contact: b.email || '', city: b.city,
      listing_id: b.listing_id, listing: b.listing_title, at: ts(b.created_at), match: b.match_pct, status: b.status, lead: b.lead, stage: b.stage, step: b.step, reason: b.reason, raw: b,
      line: `${b.age ? fmt(b.age) + ' سنة · ' : ''}${esc(b.job || '')}${b.move_date ? ' · انتقال ' + esc(b.move_date) : ''}`,
    }));
    d.requests.forEach((r) => out.push({
      key: r.key, kind: 'r', src: 'req', srcLabel: r.account ? 'طلب سكن بحساب' : 'طلب سكن من الرابط', name: r.name || '—', contact: r.contact || r.email || '', city: r.city,
      listing_id: null, listing: 'يبحث عن سكن', at: ts(r.created_at), match: null, status: r.status, lead: r.lead, stage: r.stage, step: r.step, reason: r.reason, raw: r,
      line: `${r.budget_max ? 'ميزانية ' + fmt(r.budget_max) + ' ريال' : ''}${r.room_pref ? ' · ' + esc(r.room_pref) : ''}`,
    }));
    d.inquiries.forEach((i) => out.push({
      key: i.key, kind: 'i', src: 'inq', srcLabel: 'استفسار على إعلان', name: i.name || '—', contact: i.email || '', city: i.city,
      listing_id: i.listing_id, listing: i.listing_title, at: ts(i.created_at), match: null, status: null, lead: i.lead, stage: i.stage, step: i.step, reason: i.reason, raw: i,
      line: esc((i.message || '').slice(0, 80)),
    }));
    return out.sort((a, b) => b.at - a.at);
  };
  const SRC = { guest: 'حجز من الرابط', acc: 'حجز بحساب', req: 'طلب سكن', inq: 'استفسار' };
  const srcTag = (l) => `<span class="src ${l.src === 'guest' ? 'guest' : l.src === 'acc' ? 'acc' : l.src}">${esc(SRC[l.src])}</span>`;
  const mBadge = (m) => (m == null ? '' : `<span class="mt ${m >= 75 ? 'h' : m >= 50 ? 'm' : 'l'}">${fmt(m)}%</span>`);
  const pending = () => S.data.listings.filter((l) => l.status === 'pending_review' || l.review_pending).sort((a, b) => ts(a.submitted_at || a.created_at) - ts(b.submitted_at || b.created_at));

  /* ---------- small chart helpers (same style as the reference panel) ---------- */
  // every chart row can open its own report: key(row) → report key
  const rk = (k) => (k ? ` data-report="${esc(k)}" class="clk"` : '');
  const bars = (rows, cls, key) => { const mx = Math.max(1, ...rows.map((r) => r[1])); return `<div class="hb">${rows.map((r) => { const a = rk(key && key(r)); return `<span title="${esc(r[0])}"${a}>${esc(r[0])}</span><span${a ? a.replace('class="clk"', 'class="tr clk"') : ' class="tr"'}><i class="${cls || ''}" style="width:${(r[1] / mx * 100).toFixed(1)}%"></i></span><b${a}>${fmt(r[1])}</b>`; }).join('')}</div>`; };
  const funnel = (steps) => { const top = Math.max(1, steps[0][1]); return `<div class="fun">${steps.map((s, i) => `<div class="frow${s[2] ? ' clk' : ''}"${s[2] ? ` data-report="${esc(s[2])}"` : ''}><span>${esc(s[0])}</span><div class="ftr"><i style="width:${(s[1] / top * 100).toFixed(1)}%;background:${CH[i % 4]}"></i></div><b>${fmt(s[1])}</b><span class="small">${fmt(Math.round(s[1] / top * 100))}%</span></div>`).join('')}</div>`; };
  const donut = (items, total, center) => {
    const R = 58, r = 40, C = 2 * Math.PI; let a = -Math.PI / 2; const nz = items.filter((d) => d.v > 0); const tot = Math.max(1, nz.reduce((s, d) => s + d.v, 0));
    const segs = nz.map((d) => {
      const f = d.v / tot, a0 = a, a1 = a + f * C - (nz.length > 1 ? 0.03 : 0.0001); a += f * C;
      const big = a1 - a0 > Math.PI ? 1 : 0, p = (rr, an) => [70 + rr * Math.cos(an), 70 + rr * Math.sin(an)];
      const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1), [x2, y2] = p(r, a1), [x3, y3] = p(r, a0);
      return `<path d="M${x0},${y0}A${R},${R} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${big} 0 ${x3},${y3}Z" fill="${d.c}"><title>${esc(d.k)}: ${d.v}</title></path>`;
    }).join('');
    return `<div class="donut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="${esc(center)}">${segs || '<circle cx="70" cy="70" r="49" fill="none" stroke="#ebebeb" stroke-width="18"/>'}<text x="70" y="68" text-anchor="middle" font-size="22" font-weight="700" fill="#222">${fmt(total)}</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="#929292">${esc(center)}</text></svg><ul class="lg">${items.map((d) => `<li${d.key ? ` class="clk" data-report="${esc(d.key)}"` : ''}><i style="background:${d.c}"></i><span>${esc(d.k)}</span><b>${fmt(d.v)}</b><span class="small">${fmt(Math.round(d.v / tot * 100))}%</span></li>`).join('')}</ul></div>`;
  };
  const heat = (times) => {
    const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], blocks = ['١٢ص–٦ص', '٦ص–١٢ظ', '١٢ظ–٦م', '٦م–١٢ص'], g = days.map(() => [0, 0, 0, 0]);
    times.forEach((t) => { if (!t) return; const d = new Date(t); g[d.getDay()][Math.floor(d.getHours() / 6)]++; });
    const mx = Math.max(1, ...g.flat());
    return `<div class="heat"><span></span>${blocks.map((b) => `<span class="hh">${b}</span>`).join('')}${days.map((dn, i) => `<span class="hd">${dn}</span>${g[i].map((v, k) => `<span class="hc${v ? ' clk' : ''}"${v ? ` data-report="heat:${i}:${k}"` : ''} style=""background:${v ? SEQ[Math.min(4, 1 + Math.floor(v / mx * 3.99))] : '#f7f7f7'};color:${v / mx > 0.6 ? '#fff' : '#222'}" title="${dn} ${blocks[k]}: ${v}">${v ? fmt(v) : ''}</span>`).join('')}`).join('')}</div>`;
  };
  const areaChart = (el, series, label) => {
    if (!el) return;
    const W = el.clientWidth || 600, H = 230, pl = 34, pr = 12, pt = 14, pb = 26, n = series.length;
    const mx = Math.max(4, ...series.map((d) => d.v)), nice = Math.ceil(mx / 4) * 4, x = (i) => pl + (n < 2 ? 0 : i * (W - pl - pr) / (n - 1)), y = (v) => pt + (H - pt - pb) * (1 - v / nice);
    const fx = (t) => new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
    const line = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
    const area = line + `L${x(n - 1).toFixed(1)},${y(0)}L${x(0)},${y(0)}Z`;
    const ticks = [0, nice / 4, nice / 2, nice * 3 / 4, nice].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#ebebeb"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#929292">${v}</text>`).join('');
    const every = Math.ceil(n / (W < 520 ? 4 : 7)), xl = series.map((d, i) => (i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#929292">${esc(fx(d.t))}</text>` : '')).join('');
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0b766c" stop-opacity=".22"/><stop offset="1" stop-color="#0b766c" stop-opacity="0"/></linearGradient></defs>${ticks}<path d="${area}" fill="url(#ga)"/><path d="${line}" fill="none" stroke="#0b766c" stroke-width="2" stroke-linejoin="round"/><line class="xh" y1="${pt}" y2="${H - pb}" stroke="#075c54" stroke-dasharray="3 3" opacity="0"/><circle class="xd" r="4.5" fill="#0b766c" stroke="#fff" stroke-width="2" opacity="0"/>${xl}</svg><div class="ttip" hidden></div>`;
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

  /* ---------- overview ---------- */
  /* ---------- reports: every number / chart row opens the records behind it ---------- */
  const rangeOf = () => { const RG = S.range, now = Date.now(); const from = RG === 'all' ? 0 : now - RG * D; return { RG, from, inR: (x) => ts(x) >= from, label: RG === 'all' ? 'من البداية' : `آخر ${fmt(RG)} يوم` }; };
  const leadTable = (list) => ({ head: ['العميل', 'المصدر', 'الإعلان / الطلب', 'المدينة', 'المرحلة', 'التاريخ'], rows: list.map((l) => ({ open: `data-open-lead="${esc(l.key)}"`, cells: [`<b>${esc(l.name)}</b><div class="small">${esc(l.contact || '')}</div>`, srcTag(l), esc(l.listing || ''), esc(l.city || ''), stageTag(l), dstr(new Date(l.at).toISOString())], csv: [l.name, SRC[l.src], l.listing, l.city, l.stage, new Date(l.at).toISOString().slice(0, 10), l.contact] })), csvHead: ['العميل', 'المصدر', 'الإعلان/الطلب', 'المدينة', 'المرحلة', 'التاريخ', 'التواصل'] });
  const listingTable = (list) => ({ head: ['الإعلان', 'المالك', 'المدينة', 'السعر', 'مشاهدات / استفسارات', 'المدة', 'الحالة'], rows: list.map((l) => ({ open: `data-open-listing="${l.id}"`, cells: [`<b>${esc(l.title)}</b><div class="small">${esc(l.district || '')}</div>`, esc(l.owner_name || ''), esc(l.city || ''), fmt(l.price), `${fmt(l.views)} / ${fmt(l.inquiries)}`, period(l), st(LST, l.display_status)], csv: [l.title, l.owner_name, l.city, l.price, l.views, l.inquiries, (LST[l.display_status] || [l.display_status])[0]] })), csvHead: ['الإعلان', 'المالك', 'المدينة', 'السعر', 'مشاهدات', 'استفسارات', 'الحالة'] });
  const bookingTable = (list) => ({ head: ['المستأجر', 'رقم الحجز', 'الإعلان', 'العمولة', 'الحالة', 'التاريخ'], rows: list.map((b) => ({ open: `data-open-lead="${esc(b.key)}"`, cells: [`<b>${esc(b.name)}</b><div class="small">${esc(b.email || 'بدون حساب')}</div>`, esc(b.ref), esc(b.listing_title || ''), b.amount ? fmt(b.amount) + ' ر.س' : '—', st(BST, b.status), dstr(b.created_at)], csv: [b.name, b.ref, b.listing_title, b.amount, (BST[b.status] || [b.status])[0], b.created_at, b.email] })), csvHead: ['المستأجر', 'رقم الحجز', 'الإعلان', 'العمولة', 'الحالة', 'التاريخ', 'الإيميل'] });
  const report = (key) => {
    const d = S.data, R = rangeOf(), all = leads(), cur = all.filter((l) => l.at >= R.from);
    const bk = d.bookings.filter((b) => R.inR(b.created_at)), paid = bk.filter(isPaidB);
    const [kind, ...restParts] = key.split(':'); const rest = restParts.join(':');
    const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], BL = ['١٢ص–٦ص', '٦ص–١٢ظ', '١٢ظ–٦م', '٦م–١٢ص'];
    switch (kind) {
      case 'leads': return { title: 'العملاء الجدد', sub: R.label, ...leadTable(cur) };
      case 'guests': return { title: 'عملاء من الرابط بدون حساب', sub: R.label, ...leadTable(cur.filter((l) => l.src === 'guest' || (l.kind === 'r' && !l.raw.account))) };
      case 'stage': return { title: `العملاء في مرحلة «${rest}»`, sub: 'كل الفترات', ...leadTable(all.filter((l) => l.stage === rest)) };
      case 'src': return { title: `العملاء من «${SRC[rest] || rest}»`, sub: R.label, ...leadTable(cur.filter((l) => l.src === rest)) };
      case 'city': return { title: `العملاء في ${rest}`, sub: R.label, ...leadTable(cur.filter((l) => (l.city || 'غير محدد') === rest)) };
      case 'owner': { const ids = new Set(d.listings.filter((l) => l.owner_name === rest).map((l) => l.id)); return { title: `عملاء إعلانات ${rest}`, sub: R.label, ...leadTable(cur.filter((l) => (l.raw.owner_name === rest) || ids.has(l.listing_id))) }; }
      case 'heat': { const [di, bi] = rest.split(':').map(Number); return { title: `الطلبات يوم ${DAYS[di]} · ${BL[bi]}`, sub: R.label, ...leadTable(cur.filter((l) => { const t = new Date(l.at); return t.getDay() === di && Math.floor(t.getHours() / 6) === bi; })) }; }
      case 'listing': return null;
      case 'pending': return { title: 'إعلانات بانتظار مراجعتك', sub: 'المدفوعة منشورة تلقائي — اضغط على أي إعلان للاعتماد أو الرفض', ...listingTable(pending()) };
      case 'live': return { title: 'الإعلانات المنشورة الآن', sub: '', ...listingTable(d.listings.filter((l) => ['active', 'full'].includes(l.display_status))) };
      case 'lcity': return { title: `الإعلانات المنشورة في ${rest}`, sub: '', ...listingTable(d.listings.filter((l) => ['active', 'full'].includes(l.display_status) && (l.city || '—') === rest)) };
      case 'f': {
        const m = { started: ['طلبوا الحجز', bk], paid: ['حجوزات مدفوعة', paid], approved: ['وافق المالك', bk.filter(ownerOk)], moved: ['استلموا السكن', bk.filter((b) => b.status === 'moved_in')] }[rest];
        return { title: m[0], sub: R.label, ...bookingTable(m[1]) };
      }
      case 'decided': return { title: 'طلبات رد عليها المالك', sub: R.label, ...bookingTable(bk.filter((b) => ownerOk(b) || b.status === 'declined')) };
      case 'users': { const list = d.users.filter((u) => R.inR(u.created_at)).sort((a, b) => ts(b.created_at) - ts(a.created_at)); return { title: 'الحسابات الجديدة', sub: R.label, head: ['الاسم', 'الإيميل', 'النوع', 'إعلانات / حجوزات', 'تاريخ التسجيل'], rows: list.map((u) => ({ open: `data-find-user="${esc(u.email)}"`, cells: [`<b>${esc(u.name)}</b>`, `<span dir="ltr">${esc(u.email)}</span>`, esc(ROLE[u.role] || u.role), `${fmt(u.listings)} / ${fmt(u.bookings)}`, dstr(u.created_at)], csv: [u.name, u.email, ROLE[u.role] || u.role, u.listings, u.bookings, u.created_at] })), csvHead: ['الاسم', 'الإيميل', 'النوع', 'إعلانات', 'حجوزات', 'تاريخ التسجيل'] }; }
      case 'revenue': {
        const ps = d.payments.filter((p) => p.status === 'paid' && R.inR(p.paid_at || p.created_at)).sort((a, b) => b.id - a.id);
        const by = {}; ps.forEach((p) => { by[PKIND[p.kind] || p.kind] = (by[PKIND[p.kind] || p.kind] || 0) + p.amount; });
        return { title: 'الإيراد', sub: `${R.label} · الإجمالي ${fmt(ps.reduce((n, p) => n + p.amount, 0))} ريال`, summary: bars(Object.entries(by).sort((a, b) => b[1] - a[1]), 'm'), head: ['التاريخ', 'النوع', 'المستخدم', 'المبلغ'], rows: ps.map((p) => { const u = d.users.find((x) => x.id === p.user_id); return { cells: [dstr(p.paid_at || p.created_at), esc(PKIND[p.kind] || p.kind), u ? esc(u.name) : '<span class="small">زائر</span>', `<b>${fmt(p.amount)}</b>`], csv: [p.paid_at || p.created_at, PKIND[p.kind] || p.kind, u ? u.email : '', p.amount] }; }), csvHead: ['التاريخ', 'النوع', 'المستخدم', 'المبلغ'] };
      }
      default: return { title: 'تقرير', sub: '', head: [], rows: [] };
    }
  };
  const renderReport = (r) => `<div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2>${esc(r.title)}</h2><p class="small" style="margin:2px 0 0">${esc(r.sub || '')}${r.sub ? ' · ' : ''}${fmt(r.rows.length)} سجل</p></div><div class="row">${r.rows.length && r.csv !== false ? '<button class="ghost sm" data-act="reportCsv">تصدير CSV</button>' : ''}<button class="ghost sm" data-act="closeDrawer">إغلاق</button></div></div>
    ${r.summary || ''}
    ${r.rows.length ? `<div class="scroll"><table class="rep"><thead><tr>${r.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((x) => `<tr${x.open ? ` class="clk" ${x.open}` : ''}>${x.cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="empty">مفيش سجلات في التقرير ده.</div>'}`;

  const renderOverview = () => {
    const d = S.data, now = Date.now(), RG = S.range, from = RG === 'all' ? 0 : now - RG * D, prevFrom = RG === 'all' ? 0 : now - 2 * RG * D;
    const all = leads(), cur = all.filter((l) => l.at >= from), prev = RG === 'all' ? [] : all.filter((l) => l.at >= prevFrom && l.at < from);
    const inR = (s) => ts(s) >= from, inP = (s) => RG !== 'all' && ts(s) >= prevFrom && ts(s) < from;
    const delta = (a, b) => (RG === 'all' ? '' : a === b ? '<em>زي الفترة اللي قبلها</em>' : `<em class="${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${fmt(Math.abs(a - b))} عن الفترة اللي قبلها</em>`);
    const rlabel = RG === 'all' ? 'من البداية' : `آخر ${fmt(RG)} يوم`;
    const live = d.listings.filter((l) => ['active', 'full'].includes(l.display_status));
    const pend = pending();
    const bk = d.bookings.filter((b) => inR(b.created_at));
    const paidB = bk.filter(isPaidB);
    const decided = bk.filter((b) => ownerOk(b) || b.status === 'declined');
    const okB = decided.filter(ownerOk);
    const revenue = d.payments.filter((p) => p.status === 'paid' && inR(p.paid_at || p.created_at)).reduce((n, p) => n + p.amount, 0);
    const prevRevenue = d.payments.filter((p) => p.status === 'paid' && inP(p.paid_at || p.created_at)).reduce((n, p) => n + p.amount, 0);
    const newUsers = d.users.filter((u) => inR(u.created_at)), prevUsers = d.users.filter((u) => inP(u.created_at));
    const newListings = d.listings.filter((l) => inR(l.created_at)).length, prevListings = d.listings.filter((l) => inP(l.created_at)).length;
    const waiting = all.filter((l) => l.step === 1), stale = all.filter((l) => l.step === 0 && l.at < now - 3 * D);
    const guests = cur.filter((l) => l.src === 'guest' || (l.kind === 'r' && !l.raw.account)).length;
    const kpi = [
      [fmt(cur.length), 'عميل جديد · ' + rlabel, delta(cur.length, prev.length), 'leads'],
      [fmt(guests), 'جاو من الرابط بدون حساب', `<em>${fmt(cur.length - guests)} من حسابات مسجّلة</em>`, 'guests'],
      [fmt(newUsers.length), 'حساب جديد · ' + rlabel, delta(newUsers.length, prevUsers.length), 'users'],
      [fmt(pend.length), 'إعلان بانتظار مراجعتك', pend.length ? '<em class="down">اضغط للمراجعة</em>' : '<em>مفيش حاجة مستنية</em>', 'pending'],
      [fmt(live.length), 'إعلان منشور الآن', `<em>${fmt(newListings)} إعلان جديد · ${rlabel}</em>`, 'live'],
      [fmt(paidB.length), 'حجز مدفوع · ' + rlabel, `<em>${fmt(bk.length - paidB.length)} طلب لسه ما اندفعش</em>`, 'f:paid'],
      [decided.length ? fmt(Math.round(okB.length / decided.length * 100)) + '%' : '—', 'نسبة موافقة الملاك', `<em>${fmt(okB.length)} من ${fmt(decided.length)} اتحسم أمرهم</em>`, 'decided'],
      [fmt(revenue) + ' ر.س', 'الإيراد · ' + rlabel, delta(revenue, prevRevenue), 'revenue'],
      [fmt(waiting.length), 'وافق المؤجر ومستني دفع المستأجر', `<em>${fmt(all.filter((l) => l.step === 2).length)} تم حجزهم · ${fmt(all.filter((l) => l.step === 3).length)} مغلقة</em>`, 'stage:وافق المؤجر'],
    ];
    const al = [];
    if (pend.length) al.push(['hi', `${fmt(pend.length)} إعلان مستني موافقتك قبل ما يظهر للناس.`, '<button class="sm" data-tab="appr">راجعهم</button>']);
    const soon = d.bookings.filter((b) => b.status === 'pending_owner' && b.owner_deadline && ts(b.owner_deadline) - now < 12 * 3600e3);
    if (soon.length) al.push(['hi', `${fmt(soon.length)} حجز مهلة المالك فيه بتخلص خلال ١٢ ساعة.`, '<button class="ghost sm" data-tab="leads">افتح العملاء</button>']);
    if (stale.length) al.push(['', `${fmt(stale.length)} عميل مهتم من أكتر من ٣ أيام ولسه ما دفعش.`, '<button class="ghost sm" data-tab="leads">شوفهم</button>']);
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
    const topL = d.listings.map((l) => [l.title, perL[l.id] || 0, l.id]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const byCity = {}; cur.forEach((l) => { const c = l.city || 'غير محدد'; byCity[c] = (byCity[c] || 0) + 1; });
    const lCity = {}; live.forEach((l) => { lCity[l.city || '—'] = (lCity[l.city || '—'] || 0) + 1; });
    const ownersTop = {}; cur.forEach((l) => { if (l.raw.owner_name) ownersTop[l.raw.owner_name] = (ownersTop[l.raw.owner_name] || 0) + 1; else if (l.listing_id) { const x = d.listings.find((y) => y.id === l.listing_id); if (x) ownersTop[x.owner_name] = (ownersTop[x.owner_name] || 0) + 1; } });
    const leadSt = d.stages.map((s) => ({ k: s, v: all.filter((l) => l.stage === s).length, c: STAGEC[s], key: 'stage:' + s }));

    return `
    <div class="sh"><div><h2>${cur.length ? `${fmt(cur.length)} عميل · ${rlabel}` : 'متابعة المنصة'}</h2><p>المنصة فيها ${fmt(live.length)} إعلان منشور في ${fmt(new Set(live.map((l) => l.city)).size)} مدينة، و${fmt(d.users.length)} حساب، و${fmt(all.length)} عميل من البداية.</p></div>
      <div class="row"><div class="seg" role="group" aria-label="الفترة">${[[7, '٧ أيام'], [30, '٣٠ يوم'], [90, '٩٠ يوم'], ['all', 'الكل']].map((r) => `<button class="${String(RG) === String(r[0]) ? 'on' : ''}" data-range="${r[0]}">${r[1]}</button>`).join('')}</div><button class="ghost sm" data-act="refresh">تحديث البيانات</button></div></div>
    <div class="kpis">${kpi.map((k) => `<button type="button" class="kpi clk" data-report="${esc(k[3])}" title="اضغط لعرض التقرير"><b>${k[0]}</b><span>${k[1]}</span>${k[2]}</button>`).join('')}</div>
    <div class="cgrid">
      <div class="panel wide"><h3>العملاء يوم بيوم</h3><p class="pp">حجوزات وطلبات سكن واستفسارات · ${rlabel} · حرّك الماوس على الرسم</p><div class="area" id="areaC"></div></div>
      <div class="panel"><h3>رحلة الحجز</h3><p class="pp">من بداية الحجز لاستلام السكن · ${rlabel}</p>${bk.length ? funnel([['طلبوا الحجز', bk.length, 'f:started'], ['وافق المالك', okB.length, 'f:approved'], ['دفعوا العمولة', paidB.length, 'f:paid'], ['استلموا السكن', bk.filter((b) => b.status === 'moved_in').length, 'f:moved']]) : '<p class="small">مفيش حجوزات في الفترة دي.</p>'}</div>
      <div class="panel"><h3>مراحل العملاء</h3><p class="pp">بتتحدّث لوحدها حسب اللي العميل والمؤجر عملوه</p>${donut(leadSt, all.length, 'عميل')}</div>
      <div class="panel"><h3>مصدر العملاء</h3><p class="pp">${rlabel}</p>${Object.keys(bySrc).length ? bars(Object.entries(bySrc).sort((a, b) => b[1] - a[1]), 'v', (r) => 'src:' + Object.keys(SRC).find((k) => SRC[k] === r[0])) : '<p class="small">لسه مفيش عملاء.</p>'}</div>
      <div class="panel"><h3>أوقات الطلبات</h3><p class="pp">أكتر الأيام والأوقات اللي الناس بتطلب فيها</p>${cur.length ? heat(cur.map((l) => l.at)) : '<p class="small">لسه مفيش بيانات.</p>'}</div>
      <div class="panel"><h3>يحتاج انتباهك</h3><p class="pp">${al[0][0] === 'ok' ? 'مفيش تنبيهات' : fmt(al.length) + ' تنبيه'}</p><div class="alerts">${al.map((a) => `<div class="alert ${a[0]}"><span>${a[1]}</span>${a[2]}</div>`).join('')}</div></div>
      <div class="panel"><h3>آخر النشاط</h3><p class="pp">آخر ١٥ حدث على المنصة</p><div class="feed">${ev.slice(0, 15).map((e) => `<div><i class="${e[1]}"></i><span>${e[2]}</span><span class="small">${e[0] ? ago(e[0]) : ''}</span></div>`).join('') || '<p class="small">مفيش نشاط لسه.</p>'}</div></div>
      <div class="panel"><h3>أكتر الإعلانات طلبًا</h3><p class="pp">عدد العملاء · ${rlabel}</p>${topL.length ? bars(topL, 'm', (r) => 'listing:' + r[2]) : '<p class="small">لسه مفيش طلبات.</p>'}</div>
      <div class="panel"><h3>أكتر الملاك جذبًا للعملاء</h3><p class="pp">${rlabel}</p>${Object.keys(ownersTop).length ? bars(Object.entries(ownersTop).sort((a, b) => b[1] - a[1]).slice(0, 8), 'v', (r) => 'owner:' + r[0]) : '<p class="small">لسه مفيش بيانات.</p>'}</div>
      <div class="panel"><h3>العملاء حسب المدينة</h3><p class="pp">${rlabel}</p>${Object.keys(byCity).length ? bars(Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 10), 'b', (r) => 'city:' + r[0]) : '<p class="small">لسه مفيش عملاء.</p>'}</div>
      <div class="panel"><h3>الإعلانات المنشورة حسب المدينة</h3><p class="pp">الإعلانات الظاهرة الآن</p>${Object.keys(lCity).length ? bars(Object.entries(lCity).sort((a, b) => b[1] - a[1]).slice(0, 10), '', (r) => 'lcity:' + r[0]) : '<p class="small">مفيش إعلانات منشورة.</p>'}</div>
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
    return `<div class="sh"><div><h2>طلبات النشر</h2><p>${S.data.review ? 'المالك بيدفع وقت رفع الإعلان، والإعلان المدفوع بيتنشر تلقائي. راجعه هنا: «اعتماد» يثبّته، و«رفض» ينزّله ويرجّع للمالك الرسوم.' : 'المراجعة متوقفة (LISTING_REVIEW=false): الإعلانات المدفوعة بتتنشر من غير مراجعة.'}</p></div></div>
      <div class="appr">${p.length ? p.map((l) => listingCard(l, `${l.review_pending ? '<span class="st ok">منشور ومدفوع · مستني مراجعتك</span>' : ''}<button class="ok sm" data-act="approve" data-id="${l.id}">${l.review_pending ? 'اعتماد' : 'موافقة ونشر'}</button><button class="warn sm" data-act="reject" data-id="${l.id}">${l.review_pending ? 'رفض وإرجاع الرسوم' : 'رفض'}</button><button class="ghost sm" data-open-listing="${l.id}">كل التفاصيل</button>${!l.owner_verified ? `<button class="ghost sm" data-act="verify" data-id="${l.owner_id}" data-v="1">توثيق المالك</button>` : ''}`)).join('') : '<div class="panel empty">مفيش طلبات نشر جديدة 🎉</div>'}</div>
      ${rej.length ? `<div class="sh" style="margin-top:28px"><div><h2 style="font-size:20px">مرفوضة مؤخرًا</h2><p>لو المالك عدّلها وبعتها تاني هترجع لفوق.</p></div></div><div class="appr">${rej.map((l) => listingCard(l, `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة ونشر</button>`)).join('')}</div>` : ''}`;
  };

  /* ---------- listings ---------- */
  const left = (d) => (d ? Math.ceil((ts(d) - Date.now()) / 864e5) : null);
  const period = (l) => { const p = left(l.paid_until), f = left(l.featured_until); const parts = []; if (p != null) parts.push(p > 0 ? `باقي ${fmt(p)} يوم` : 'انتهت'); if (f != null && f > 0) parts.push(`مميّز ${fmt(f)} أيام`); return parts.join(' · ') || '—'; };
  const renderListings = () => {
    const f = S.listF, q = f.q.trim().toLowerCase();
    const rows = S.data.listings.filter((l) => (!f.st || l.display_status === f.st || l.status === f.st) && (!q || [l.title, l.city, l.district, l.owner_name, l.owner_email].join(' ').toLowerCase().includes(q))).sort((a, b) => ts(b.created_at) - ts(a.created_at));
    const counts = {}; S.data.listings.forEach((l) => { counts[l.display_status] = (counts[l.display_status] || 0) + 1; });
    return `<div class="sh"><div><h2>كل الإعلانات</h2><p>${fmt(S.data.listings.length)} إعلان. تقدر توقف أو تنشر أو تميّز أو تمدّد أو تحذف أي إعلان.</p></div><button class="ghost sm" data-act="csvListings">تصدير CSV</button></div>
      <div class="filters"><label>الحالة<select data-f="listF.st"><option value="">الكل</option>${Object.keys(LST).map((k) => `<option value="${k}" ${f.st === k ? 'selected' : ''}>${LST[k][0]} (${fmt(counts[k] || 0)})</option>`).join('')}</select></label><label>بحث<input data-f="listF.q" value="${esc(f.q)}" placeholder="عنوان، مدينة، مالك…"></label></div>
      <div class="panel scroll">${rows.length ? `<table><thead><tr><th>الإعلان</th><th>المالك</th><th>السعر</th><th>مشاهدات / استفسارات</th><th>تاريخ</th><th>المدة</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map((l) => `<tr><td><a href="#" data-open-listing="${l.id}"><b>${esc(l.title)}</b></a>${l.featured ? ' <span class="st feat">مميّز</span>' : ''}<div class="small">${esc(l.district || '')}، ${esc(l.city || '')} · ${l.kind === 'apartment' ? 'شقة كاملة' : 'غرفة'}${l.video ? ' · فيديو' : ''}</div></td><td>${esc(l.owner_name || '')}${l.owner_verified ? '<span class="vchk">✓</span>' : ''}<div class="small" dir="ltr">${esc(l.owner_email || '')}</div></td><td>${fmt(l.price)}</td><td>${fmt(l.views)} / ${fmt(l.inquiries)}</td><td class="small">${dstr(l.created_at)}</td><td class="small">${period(l)}</td><td>${st(LST, l.display_status)}</td><td><div class="row">${['pending_review', 'rejected'].includes(l.status) ? `<button class="ok sm" data-act="approve" data-id="${l.id}">موافقة</button>` : ''}${l.status === 'active' ? `<button class="ghost sm" data-act="feature" data-id="${l.id}" data-days="${l.featured ? 0 : 7}">${l.featured ? 'إلغاء التمييز' : 'تمييز ٧ أيام'}</button>` : ''}<button class="ghost sm" data-act="extend" data-id="${l.id}">تمديد ٣٠ يوم</button>${['active'].includes(l.status) ? `<a class="small" href="/listing/${l.id}" target="_blank" rel="noopener">عرض</a><button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="paused">إيقاف</button>` : ''}${['paused', 'archived'].includes(l.status) && l.approved_at ? `<button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="active">نشر</button>` : ''}${l.status !== 'archived' ? `<button class="ghost sm" data-act="lstatus" data-id="${l.id}" data-s="archived">أرشفة</button>` : ''}<button class="warn sm${S.armed === 'l' + l.id ? ' armed' : ''}" data-act="delListing" data-id="${l.id}">${S.armed === 'l' + l.id ? 'متأكد؟ حذف نهائي' : 'حذف'}</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش إعلانات بالفلتر ده.</div>'}</div>`;
  };

  /* ---------- leads (clients) ---------- */
  const leadRows = () => {
    const f = S.lf, q = f.q.trim().toLowerCase();
    return leads().filter((l) => (!f.src || l.src === f.src) && (!f.city || l.city === f.city) && (!f.st || l.stage === f.st) && (!q || [l.name, l.contact, l.listing, l.city, l.raw.ref, l.raw.notes, l.raw.message].join(' ').toLowerCase().includes(q)));
  };
  const leadCard = (l) => `<div class="kcard"><div class="row" style="justify-content:space-between"><b>${esc(l.name)}</b>${mBadge(l.match)}</div>
      <div>${srcTag(l)}</div>
      <div class="small" style="color:var(--head)">${esc(l.reason)}</div>
      <div class="small">${esc(l.listing)}${l.city ? ' · ' + esc(l.city) : ''}</div>
      ${l.line ? `<div class="small">${l.line}</div>` : ''}
      ${l.contact ? `<div class="small" dir="ltr" style="text-align:right">${esc(l.contact)}</div>` : ''}
      ${l.lead.note ? `<div class="small" style="color:var(--head)">📝 ${esc(l.lead.note.slice(0, 90))}</div>` : ''}
      <div class="row" style="justify-content:space-between"><span class="small">${ago(l.at)}</span><button class="ghost sm" data-open-lead="${esc(l.key)}">تفاصيل</button></div></div>`;
  const renderLeads = () => {
    const rows = leadRows(), all = leads(), sts = S.data.stages;
    const cities = [...new Set(all.map((l) => l.city).filter(Boolean))];
    const view = S.lview === 'board'
      ? `<div class="kb">${sts.map((s, i) => { const col = rows.filter((l) => l.stage === s); return `<div class="kcol"><div class="khead"><span class="st" style="background:${STAGEC[s]}22;color:${STAGEC[s]}">${esc(s)}</span><b>${fmt(col.length)}</b></div>${col.map(leadCard).join('') || '<div class="kempty">مفيش عملاء في المرحلة دي</div>'}</div>`; }).join('')}</div>`
      : `<div class="panel scroll">${rows.length ? `<table><thead><tr><th>العميل</th><th>المصدر</th><th>الإعلان / الطلب</th><th>التواصل</th><th>التاريخ</th><th>المرحلة</th></tr></thead><tbody>${rows.map((l) => `<tr><td><a href="#" data-open-lead="${esc(l.key)}"><b>${esc(l.name)}</b></a> ${mBadge(l.match)}${l.line ? `<div class="small">${l.line}</div>` : ''}</td><td>${srcTag(l)}</td><td>${esc(l.listing)}<div class="small">${esc(l.city || '')}</div></td><td dir="ltr" style="text-align:right">${esc(l.contact || '—')}</td><td class="small">${dstr(new Date(l.at).toISOString())}</td><td>${stageTag(l)}<div class="small">${esc(l.reason)}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش عملاء بالفلتر ده.</div>'}</div>`;
    return `<div class="sh"><div><h2>كل العملاء</h2><p>كل اللي قدّموا: حجوزات بحساب، حجوزات من الرابط بدون حساب، طلبات سكن، واستفسارات. ${fmt(all.length)} عميل. المرحلة بتتحدّث لوحدها: مهتم ← دفع العمولة ← تم الحجز ← مغلقة.</p></div>
      <div class="row"><div class="seg">${[['board', 'لوحة'], ['table', 'جدول']].map((v) => `<button class="${S.lview === v[0] ? 'on' : ''}" data-lview="${v[0]}">${v[1]}</button>`).join('')}</div><button class="ghost sm" data-act="csv">تنزيل Excel (CSV)</button></div></div>
      <div class="filters">
        <label>المصدر<select data-f="lf.src"><option value="">الكل</option>${Object.entries(SRC).map(([k, v]) => `<option value="${k}" ${S.lf.src === k ? 'selected' : ''}>${v} (${fmt(all.filter((l) => l.src === k).length)})</option>`).join('')}</select></label>
        <label>المدينة<select data-f="lf.city"><option value="">كل المدن</option>${cities.map((c) => `<option ${S.lf.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label>المرحلة<select data-f="lf.st"><option value="">الكل</option>${sts.map((s) => `<option ${S.lf.st === s ? 'selected' : ''}>${esc(s)} (${fmt(all.filter((l) => l.stage === s).length)})</option>`).join('')}</select></label>
        <label>بحث<input data-f="lf.q" value="${esc(S.lf.q)}" placeholder="اسم، إيميل، رقم حجز…"></label>
      </div>${view}`;
  };

  /* ---------- accounts ---------- */
  const renderAccounts = () => {
    const f = S.accF, q = f.q.trim().toLowerCase();
    // one account can host and rent: classify by what people actually do
    const kindOf = (u) => (u.role === 'admin' ? 'admin' : u.is_owner && u.is_tenant ? 'both' : u.is_owner ? 'owner' : 'tenant');
    const KIND = { owner: 'مؤجرين', tenant: 'مستأجرين', both: 'مؤجر ومستأجر', admin: 'الإدارة' };
    const match = (u) => !f.role || (f.role === 'owner' ? u.is_owner : f.role === 'tenant' ? u.is_tenant && u.role !== 'admin' : kindOf(u) === f.role);
    const rows = S.data.users.filter((u) => match(u) && (!q || [u.name, u.email, u.job, u.phone].join(' ').toLowerCase().includes(q))).sort((a, b) => ts(b.created_at) - ts(a.created_at));
    const cnt = (k) => S.data.users.filter((u) => (k === 'owner' ? u.is_owner : k === 'tenant' ? u.is_tenant && u.role !== 'admin' : kindOf(u) === k)).length;
    return `<div class="sh"><div><h2>الحسابات المسجّلة</h2><p>${fmt(S.data.users.length)} حساب: ${fmt(cnt('owner'))} مؤجر، ${fmt(cnt('tenant'))} مستأجر، منهم ${fmt(cnt('both'))} الاتنين. أرقام الجوال تظهر لك هنا بس، ومحدش من المستخدمين يشوفها.</p></div><button class="ghost sm" data-act="csvUsers">تصدير CSV</button></div>
      <div class="seg-f" role="tablist">${[['', 'الكل', S.data.users.length], ['owner', 'المؤجرين', cnt('owner')], ['tenant', 'المستأجرين', cnt('tenant')], ['both', 'مؤجر ومستأجر', cnt('both')]].map(([k, l, n]) => `<button class="${f.role === k ? 'on' : ''}" data-accrole="${k}">${l} <span>${fmt(n)}</span></button>`).join('')}</div>
      <div class="filters"><label>بحث<input data-f="accF.q" value="${esc(f.q)}" placeholder="اسم، إيميل، رقم جوال…"></label></div>
      <div class="panel scroll">${rows.length ? `<table><thead><tr><th>الاسم</th><th>الإيميل</th><th>الجوال</th><th>النوع</th><th>إعلانات / حجوزات</th><th>تاريخ التسجيل</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map((u) => `<tr><td><b>${esc(u.name)}</b>${u.verified ? '<span class="vchk" title="موثّق">✓</span>' : ''}${u.email_verified ? '<span class="st ok" title="أكّد بريده بالكود">بريد موثّق</span>' : ''}<div class="small">${[u.age ? fmt(u.age) + ' سنة' : '', u.job, u.gender === 'f' ? 'أنثى' : 'ذكر'].filter(Boolean).map(esc).join(' · ')}</div></td><td dir="ltr" style="text-align:right">${esc(u.email)}</td><td dir="ltr" style="text-align:right;white-space:nowrap">${u.phone ? `<a href="tel:${esc(u.phone)}">${esc(u.phone)}</a>` : '<span class="small">—</span>'}</td><td>${esc(KIND[kindOf(u)] === 'الإدارة' ? 'إدارة' : { owner: 'مؤجر', tenant: 'مستأجر', both: 'مؤجر ومستأجر' }[kindOf(u)])}</td><td>${fmt(u.listings)} / ${fmt(u.bookings)}</td><td class="small">${dstr(u.created_at)}</td><td>${u.disabled ? '<span class="st bad">موقوف</span>' : u.suspended_until && ts(u.suspended_until) > Date.now() ? '<span class="st wait">مراسلة معلّقة</span>' : '<span class="st ok">نشط</span>'}</td><td><div class="row"><button class="ghost sm" data-act="verify" data-id="${u.id}" data-v="${u.verified ? 0 : 1}">${u.verified ? 'إلغاء التوثيق' : 'توثيق'}</button>${u.role !== 'admin' ? `<button class="${u.disabled ? 'ghost' : 'warn'} sm${S.armed === 'u' + u.id ? ' armed' : ''}" data-act="disable" data-id="${u.id}" data-v="${u.disabled ? 0 : 1}">${u.disabled ? 'تفعيل الحساب' : S.armed === 'u' + u.id ? 'متأكد؟' : 'إيقاف الحساب'}</button><button class="warn sm${S.armed === 'd' + u.id ? ' armed' : ''}" data-act="delUser" data-id="${u.id}" title="يحذف الحساب وكل إعلاناته">${S.armed === 'd' + u.id ? `متأكد؟ ${u.listings ? 'هيتحذف معاه ' + fmt(u.listings) + ' إعلان' : 'حذف نهائي'}` : u.role === 'owner' ? 'حذف المؤجر' : 'حذف الحساب'}</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش حسابات بالفلتر ده.</div>'}</div>`;
  };

  /* ---------- drawer ---------- */
  const kv = (rows) => `<dl class="kv">${rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '').map((r) => `<dt>${esc(r[0])}</dt><dd>${r[2] ? r[1] : esc(r[1])}</dd>`).join('')}</dl>`;
  const renderDrawer = () => {
    if (!S.drawer) return '';
    let body = '';
    const back = S.drawer.back ? `<button class="ghost sm" data-act="drawerBack">→ رجوع للتقرير</button>` : '';
    if (S.drawer.type === 'report') { const r = report(S.drawer.key); body = r ? renderReport(r) : ''; }
    else if (S.drawer.type === 'lead') {
      const l = leads().find((x) => x.key === S.drawer.key); if (!l) return '';
      const r = l.raw;
      const rows = l.kind === 'b'
        ? [['رقم الحجز', r.ref], ['جوال المستأجر', `${r.phone ? `<a href="tel:${esc(r.phone)}" dir="ltr">${esc(r.phone)}</a>` : '—'}`, 1], ['الإعلان', r.listing_title], ['المالك', r.owner_name], ['جوال المالك', `${r.owner_phone ? `<a href="tel:${esc(r.owner_phone)}" dir="ltr">${esc(r.owner_phone)}</a>` : '—'}`, 1], ['حالة الحجز', st(BST, r.status), 1], ['الدفع', r.payment_status ? `${r.payment_status === 'paid' ? 'مدفوع' : r.payment_status === 'refunded' ? 'مسترجع' : 'لم يُدفع'} · ${fmt(r.amount)} ريال` : 'لم يُدفع'], ['الإيميل', r.email || 'حجز بدون حساب'], ['العمر', r.age], ['الوظيفة', r.job], ['الصفات', (r.traits || []).join('، ')], ['تاريخ الانتقال', r.move_date], ['المدة', r.duration_months ? fmt(r.duration_months) + ' شهر' : null], ['نصيبه من الإيجار', r.share ? fmt(r.share) + ' ريال' : null], ['نسبة التطابق', r.match_pct != null ? fmt(r.match_pct) + '%' : null], ['ملاحظة', r.note], ['تاريخ الطلب', dstr(r.created_at)]]
        : l.kind === 'r'
          ? [['التواصل', r.contact], ['الجوال', `${r.phone ? `<a href="tel:${esc(r.phone)}" dir="ltr">${esc(r.phone)}</a>` : '—'}`, 1], ['المدينة', r.city], ['الأحياء', Array.isArray(r.districts) ? r.districts.join('، ') : r.districts], ['الميزانية', r.budget_max ? fmt(r.budget_max) + ' ريال' : null], ['نوع الغرفة', r.room_pref], ['تاريخ الانتقال', r.move_date], ['المدة', r.duration_months ? fmt(r.duration_months) + ' شهر' : null], ['العمر', r.age], ['الوظيفة', r.job], ['الصفات', (r.traits || []).join('، ')], ['ملاحظات', r.notes], ['مشاهدات', fmt(r.views)], ['حالة الطلب', r.status === 'active' ? 'نشط' : 'مقفول'], ['بحساب؟', r.account ? `نعم · ${r.email || ''}` : 'لا، من الرابط'], ['تاريخ الطلب', dstr(r.created_at)]]
          : [['الإعلان', r.listing_title], ['الإيميل', r.email], ['الرسالة', r.message], ['التاريخ', dstr(r.created_at)]];
      body = `<div class="row" style="justify-content:space-between"><h2>${esc(l.name)}</h2><div class="row">${back}<button class="ghost sm" data-act="closeDrawer">إغلاق</button></div></div><div class="row">${srcTag(l)} ${stageTag(l)}</div><p class="small" style="margin:0;color:var(--head)">${esc(l.reason)}</p>${kv(rows)}
        ${l.kind === 'r' ? `<h3 style="margin:8px 0 0">رشّح له سكن</h3><p class="small" style="margin:0">الطلب ما يظهر للعامة. اللي تختاره يوصله إشعار${r.account ? ' في حسابه' : ''} وإيميل على ${esc(r.contact || '')}. والإعلانات الجديدة المطابقة توصله تلقائياً.</p>
          ${(r.matches || []).length ? `<div class="sugg">${r.matches.map((m) => `<div class="sugg-row"><div><a href="/listing/${m.id}" target="_blank" rel="noopener"><b>${esc(m.kind === 'apartment' ? 'شقة مع شركاء' : m.room)} · ${esc(m.area)}</b></a><div class="small">${fmt(m.price)} ريال${m.fits ? ' · <span class="st ok">يطابق طلبه</span>' : ' · خارج ميزانيته أو نوعه'}</div></div>${m.suggested ? '<span class="st info">اترشّح</span>' : m.sent ? '<span class="st vio">وصله تلقائياً</span>' : ''}<button class="${m.suggested ? 'ghost' : 'ok'} sm" data-act="suggest" data-id="${r.id}" data-listing="${m.id}">${m.suggested ? 'رشّح تاني' : 'رشّح'}</button></div>`).join('')}</div>` : '<p class="small">مفيش إعلانات منشورة في مدينته وقسمه دلوقتي.</p>'}` : ''}
        <label>ملاحظاتك الخاصة (محدش بيشوفها غيرك)<textarea id="leadNote">${esc(l.lead.note || '')}</textarea></label><div class="row"><button data-act="saveNote" data-key="${esc(l.key)}">حفظ الملاحظة</button>${l.lead.at ? `<span class="small">آخر تحديث ${ago(ts(l.lead.at))}</span>` : ''}</div>`;
    } else {
      const l = S.data.listings.find((x) => x.id === S.drawer.id); if (!l) return '';
      const bs = S.data.bookings.filter((b) => b.listing_id === l.id);
      const iq = S.data.inquiries.filter((i) => i.listing_id === l.id);
      body = `<div class="row" style="justify-content:space-between"><h2>${esc(l.title)}</h2><div class="row">${back}<button class="ghost sm" data-act="closeDrawer">إغلاق</button></div></div>
        ${l.cover ? `<div style="aspect-ratio:16/9;border-radius:14px;background:url('${esc(l.cover)}') center/cover"></div>` : ''}
         ${kv([['الحالة', st(LST, l.display_status), 1], ['جوال المالك', `${l.owner_phone ? `<a href="tel:${esc(l.owner_phone)}" dir="ltr">${esc(l.owner_phone)}</a>` : '—'}`, 1], ['المواصفات المطلوبة', [(l.traits || []).join('، '), l.age_from ? `العمر ${l.age_from}–${l.age_to}` : ''].filter(Boolean).join(' · ') || 'بدون'], ['ملاحظة المؤجر عن الشريك', l.partner_note || null], ['الباقة', l.want_featured ? `عرض الإعلان + مميّز (${fmt(S.data.fees ? S.data.fees.listing + S.data.fees.featured : 0)} ريال)` : 'عرض الإعلان فقط'], ['المالك', `${esc(l.owner_name || '')}${l.owner_verified ? ' ✓' : ''} · <span dir="ltr">${esc(l.owner_email || '')}</span>`, 1], ['المكان', `${l.district || ''}، ${l.city || ''}`], ['النوع', l.kind === 'apartment' ? `شقة كاملة · ${fmt(l.partners_needed)} شريك` : 'غرفة'], ['السعر', fmt(l.price) + ' ريال'], ['إجمالي الإيجار', l.total_rent ? fmt(l.total_rent) + ' ريال' : null], ['الغرف', l.rooms], ['أماكن متاحة', l.slots_left], ['الصور', fmt(l.photos)], ['الصفات المطلوبة', l.traits.join('، ')], ['عن السكن', l.about], ['مشاهدات', fmt(l.views)], ['تاريخ الإنشاء', dstr(l.created_at)], ['تاريخ الموافقة', l.approved_at ? dstr(l.approved_at) : null], ['المدة المدفوعة', period(l), 1], ['أقل مدة سكن', l.min_months ? fmt(l.min_months) + ' أشهر' : null], ['فيديو', l.video ? 'موجود' : null], ['سبب الرفض', l.reject_reason]])}
        <div class="row">${['pending_review', 'rejected'].includes(l.status) || l.review_pending ? `<button class="ok sm" data-act="approve" data-id="${l.id}">${l.review_pending ? 'اعتماد' : 'موافقة ونشر'}</button>` : ''}${l.status === 'pending_review' || l.review_pending ? `<button class="warn sm" data-act="reject" data-id="${l.id}" data-from-drawer="1">${l.review_pending ? 'رفض وإرجاع الرسوم' : 'رفض'}</button>` : ''}${l.status === 'active' ? `<a href="/listing/${l.id}" target="_blank" rel="noopener">فتح الإعلان</a>` : ''}${l.republish ? `<button class="ok sm" data-act="republish" data-id="${l.id}">إعادة نشر بنفس التفاصيل</button>` : ''}${l.republished_to ? `<a href="#" data-open-listing="${l.republished_to}">← اتعاد نشره كإعلان جديد</a>` : ''}</div>
        ${l.republish && l.kind === 'apartment' ? `<div class="small">الغرف المؤجرة حالياً: ${l.republish.rooms.filter((r) => r.status === 'rented').map((r) => esc(r.name)).join('، ') || '—'} — إعادة النشر بترجّعها متاحة.</div>` : ''}
        <h3 style="margin:8px 0 0">الحجوزات (${fmt(bs.length)})</h3>${bs.length ? bs.map((b) => `<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:6px 0"><a href="#" data-open-lead="${esc(b.key)}">${esc(b.name)}</a>${b.guest ? '<span class="src guest">بدون حساب</span>' : ''}${st(BST, b.status)}<span class="small">${dstr(b.created_at)}</span></div>`).join('') : '<p class="small">مفيش حجوزات.</p>'}
        <h3 style="margin:8px 0 0">الاستفسارات (${fmt(iq.length)})</h3>${iq.length ? iq.map((i) => `<div style="border-bottom:1px solid var(--line);padding:6px 0"><a href="#" data-open-lead="${esc(i.key)}">${esc(i.name || '')}</a> <span class="small">${dstr(i.created_at)}</span><div class="small">${esc(i.message)}</div></div>`).join('') : '<p class="small">مفيش استفسارات.</p>'}`;
    }
    return `<div class="ov" data-act="closeDrawerBg"><aside class="drawer${S.drawer.type === 'report' ? ' wide' : ''}" role="dialog" aria-modal="true">${body}</aside></div>`;
  };

  /* ---------- shell ---------- */
  const renderLogin = (msg) => {
    $('#app').innerHTML = `<div class="login"><form id="loginForm" novalidate><div class="logo" style="color:var(--head)"><span class="dot"></span>ShareRent · لوحة التحكم</div><h1>دخول لوحة التحكم</h1><p class="small" style="margin:0">اللوحة دي ليك إنت بس. الدخول بالإيميل وكلمة المرور الخاصين بيها.</p>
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
    const pc = pending().length, newLeads = leads().filter((l) => l.step === 1).length;
    const tabs = [['ov', 'المتابعة'], ['appr', 'الموافقات', pc], ['leads', 'العملاء', newLeads], ['listings', 'الإعلانات'], ['acc', 'الحسابات'], ['rev', 'التقييمات'], ['pay', 'المدفوعات'], ['price', 'الأسعار']];
    const pay = S.data.payment || {};
    const ipLine = pay.mode === 'live' && !pay.last_error ? '' : `<div class="ip-line">عنوان IP بتاع السيرفر (حطه في Moyasar ← مفاتيح الربط ← عناوين IP المسموحة): ${S.serverIp ? S.serverIp.map((x) => `<code dir="ltr">${esc(x)}</code>`).join(' ') : `<button class="ghost sm" data-act="serverIp">${S.ipBusy ? 'جارٍ…' : 'اعرض العنوان'}</button>`}</div>`;
    const le = pay.last_error;
    const errBanner = le ? `<div class="pay-banner bad">${ipLine}<b>آخر محاولة دفع فشلت (${esc(dstr(le.at))} · ${fmt(le.amount)} ريال)</b><span dir="auto">رد ${esc(le.provider === 'moyasar' ? 'Moyasar' : le.provider || 'البوابة')}: «${esc(le.message)}»${le.status ? ` (HTTP ${esc(le.status)})` : ''}</span><span>${/ip|forbidden|not allowed|unauthori|403|401/i.test(le.message + ' ' + le.status) ? 'غالباً عنوان IP بتاع السيرفر مش مضاف في Moyasar ← عناوين IP المسموحة (أو المفتاح غلط).' : /amount|minimum/i.test(le.message) ? 'المبلغ أقل من الحد الأدنى اللي البوابة بتقبله — جرّب مبلغ أكبر.' : ''}</span></div>` : '';
    const payBanner = pay.mode === 'live' ? errBanner : `<div class="pay-banner ${pay.mode === 'test' ? 'warn' : 'bad'}">${ipLine}<b>${pay.mode === 'test' ? 'الدفع في وضع الاختبار' : pay.mode === 'off' ? 'الدفع متوقف — بوابة الدفع مش مربوطة' : 'الدفع في الوضع التجريبي الداخلي'}</b><span>${pay.mode === 'test' ? 'المفتاح الحالي تجريبي (sk_test_) — ما يُخصم أي مبلغ حقيقي. حط المفتاح السري الحقيقي (sk_live_) في إعدادات السيرفر.' : (pay.issues || []).map(esc).join(' · ') || 'أضف MOYASAR_SECRET_KEY في إعدادات السيرفر.'}</span></div>`;
    const paused = !!(S.data.fees && S.data.fees.payments_paused);
    const pausedBanner = paused ? `<div class="pay-banner info"><b>الدفع موقوف مؤقتاً</b><span>النشر مجاني والإعلانات الجديدة بتستنى موافقتك في «الموافقات»، وعمولة الحجز مجانية (المحادثة تنفتح أول ما المؤجر يوافق). شغّل الدفع من «الأسعار» لما Moyasar يتفعّل.</span></div>` : '';
    const body = S.tab === 'appr' ? renderApprovals() : S.tab === 'leads' ? renderLeads() : S.tab === 'listings' ? renderListings() : S.tab === 'acc' ? renderAccounts() : S.tab === 'rev' ? renderReviews() : S.tab === 'pay' ? renderPayments() : S.tab === 'price' ? renderPricing() : renderOverview();
    const focusF = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
    const cur = tabs.find((t) => t[0] === S.tab) || tabs[0];
    $('#app').innerHTML = `<div class="shell ${S.menuOpen ? 'menu-open' : ''}">
      <aside class="side" aria-label="أقسام اللوحة">
        <div class="side-head"><div class="logo"><span class="dot"></span>لوحة التحكم</div><span class="small">${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
        <nav class="side-nav" role="tablist">${tabs.map((t) => `<button role="tab" aria-selected="${S.tab === t[0]}" class="${S.tab === t[0] ? 'on' : ''}" data-tab="${t[0]}"><span>${t[1]}</span>${t[2] ? `<span class="cnt">${fmt(t[2])}</span>` : ''}</button>`).join('')}</nav>
        <div class="side-foot"><span class="small" dir="ltr">${esc(S.me.email || '')}</span><button class="ghost sm" data-act="logout">خروج</button></div>
      </aside>
      <div class="side-bd" data-act="menuClose"></div>
      <div class="main-col">
      <header class="mbar"><button class="ghost sm menu-btn" data-act="menuToggle" aria-label="القائمة">☰</button><b>${esc(cur[1])}</b><span class="small"></span></header>
      <main class="wrap">${paused ? pausedBanner : ''}${body}<p class="foot">اللوحة دي خاصة بيك: الدخول بإيميل وكلمة مرور من إعدادات الخادم ومنفصل عن حسابات الموقع. آخر تحديث للبيانات ${new Date().toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}.</p></main></div></div>${renderDrawer()}`;
    if (focusF) { const el = $(`[data-f="${focusF}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
    if (S.tab === 'ov') requestAnimationFrame(afterOverview);
  };

  const load = async () => {
    try { S.data = await api('/api/control/data'); render(); }
    catch (err) { if (err.status === 401 || err.status === 503) { S.data = null; renderLogin(err.status === 503 ? err.message : ''); } else toast(err.message, 1); }
  };

  const setLead = async (key, patch) => {
    try {
      const r = await api('/api/control/leads/' + encodeURIComponent(key), { method: 'PATCH', body: patch });
      const all = [...S.data.bookings, ...S.data.requests, ...S.data.inquiries]; const x = all.find((y) => y.key === key); if (x) x.lead = r.lead;
      render(); toast('اتحفظت الملاحظة');
    } catch (err) { toast(err.message, 1); }
  };
  const act = async (fn, ok) => { try { await fn(); await load(); if (ok) toast(ok); } catch (err) { toast(err.message, 1); if (err.status === 401) renderLogin(); } };

  const csv = () => {
    const rows = leadRows();
    const head = ['النوع', 'الاسم', 'التواصل', 'الإعلان/الطلب', 'المدينة', 'حالة الحجز', 'المرحلة', 'التفاصيل', 'ملاحظاتك', 'التطابق', 'التاريخ'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [head.map(q).join(',')].concat(rows.map((l) => [l.srcLabel, l.name, l.contact, l.listing, l.city, l.kind === 'b' ? (BST[l.status] || [l.status])[0] : '', l.stage, l.reason, l.lead.note, l.match ?? '', new Date(l.at).toISOString().slice(0, 16).replace('T', ' ')].map(q).join(',')));
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sharerent-clients-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const download = (name, head, rows) => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [head.map(q).join(',')].concat(rows.map((r) => r.map(q).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sharerent-${name}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const csvListings = () => download('listings', ['رقم', 'الإعلان', 'المدينة', 'الحي', 'النوع', 'المالك', 'إيميل المالك', 'السعر', 'الحالة', 'مدفوع حتى', 'مميّز حتى', 'مشاهدات', 'استفسارات', 'تاريخ الإنشاء'],
    S.data.listings.map((l) => [l.id, l.title, l.city, l.district, l.kind === 'apartment' ? 'شقة كاملة' : 'غرفة', l.owner_name, l.owner_email, l.price, (LST[l.display_status] || [l.display_status])[0], l.paid_until || '', l.featured_until || '', l.views, l.inquiries, l.created_at]));
  const csvUsers = () => download('accounts', ['رقم', 'الاسم', 'الإيميل', 'الجوال', 'مؤجر', 'مستأجر', 'موثّق', 'موقوف', 'إعلانات', 'حجوزات', 'تاريخ التسجيل'],
    S.data.users.map((u) => [u.id, u.name, u.email, u.phone || '', u.is_owner ? 'نعم' : 'لا', u.is_tenant ? 'نعم' : 'لا', u.verified ? 'نعم' : 'لا', u.disabled ? 'نعم' : 'لا', u.listings, u.bookings, u.created_at]));
  const PKIND = { commission: 'عمولة حجز', listing: 'نشر إعلان', featured: 'تمييز إعلان', subscription: 'اشتراك (قديم)', photo: 'تصوير' };
  const PST = { paid: ['مدفوع', 'ok'], refunded: ['مسترجع', 'bad'], failed: ['فشل', 'bad'] };
  const csvPayments = () => download('payments', ['رقم', 'النوع', 'المبلغ', 'الحالة', 'المستخدم', 'التاريخ'],
    S.data.payments.map((p) => [p.id, PKIND[p.kind] || p.kind, p.amount, (PST[p.status] || [p.status])[0], (S.data.users.find((u) => u.id === p.user_id) || {}).email || '', p.paid_at || p.created_at]));

  const renderReviews = () => {
    const rv = S.data.reviews || [];
    return `<div class="sh"><div><h2>التقييمات</h2><p>${fmt(rv.length)} تقييم بين المستأجرين والمؤجرين بعد الاستلام. تقدر تخفي أي تقييم مسيء.</p></div></div>
      <div class="panel scroll">${rv.length ? `<table><thead><tr><th>من</th><th>إلى</th><th>التقييم</th><th>النص</th><th>التاريخ</th><th></th></tr></thead><tbody>${rv.map((r) => `<tr><td>${esc(r.from_name || '')}<div class="small">${r.role === 'tenant' ? 'مستأجر' : 'مؤجر'}</div></td><td>${esc(r.to_name || '')}</td><td><b>${fmt(r.rating)}</b> / ٥</td><td class="small">${esc(r.text || '—')}</td><td class="small">${dstr(r.created_at)}</td><td>${r.hidden ? `<span class="st bad">مخفي</span> <button class="ghost sm" data-act="hideReview" data-id="${r.id}" data-v="0">إظهار</button>` : `<button class="ghost sm" data-act="hideReview" data-id="${r.id}" data-v="1">إخفاء</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش تقييمات لسه.</div>'}</div>`;
  };
  /* ---------- prices: changed here, live on the site within a minute, no deploy ---------- */
  const loadPricing = async () => { try { S.pricing = await api('/api/control/pricing'); render(); } catch (err) { toast(err.message, 1); } };
  const renderPricing = () => {
    if (!S.pricing) return '<div class="panel empty">جارٍ التحميل…</div>';
    const p = S.pricing.pricing, live = S.pricing.live;
    const today = new Date().toISOString().slice(0, 10);
    const feeBox = (key, title, hint, liveNow, liveList, liveUntil) => {
      const f = p[key] || {}; const on = liveList > liveNow;
      return `<div class="panel price-box"><div class="pb-head"><h3>${title}</h3><span class="st ${on ? 'ok' : ''}">${on ? `الحالي: ${liveNow === 0 ? 'مجاني' : fmt(liveNow) + ' ريال'}${liveUntil ? ' لحد ' + new Date(liveUntil + 'T12:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}` : `الحالي: ${fmt(liveNow)} ريال`}</span></div><p class="pp">${hint}</p>
        <div class="pf"><label>السعر الأساسي (ريال)<input type="number" min="0" max="5000" name="${key}.base" value="${esc(f.base ?? '')}" required></label>
        <label>سعر الإطلاق (ريال) <small>اتركه فاضي لو مفيش عرض، واكتب 0 لو مجاني</small><input type="number" min="0" max="5000" name="${key}.launch" value="${esc(f.launch ?? '')}"></label>
        <label>العرض ينتهي يوم <small>اتركه فاضي لو العرض مستمر لحد ما تغيّره</small><input type="date" min="${today}" name="${key}.until" value="${esc(f.until || '')}"></label></div></div>`;
    };
    return `<div class="sh"><div><h2>الأسعار</h2><p>غيّر أي سعر هنا ويتطبّق على الموقع خلال دقيقة — بدون Deploy. سعر الإطلاق يشتغل لحد تاريخ نهايته، وبعدها يرجع السعر الأساسي تلقائي.</p></div></div>
      <form id="pricing-form" class="price-form">
        <label class="panel pause-box"><input type="checkbox" name="payments_paused" ${p.payments_paused ? 'checked' : ''}><span><b>إيقاف الدفع مؤقتاً</b><small>لحد ما بوابة الدفع تتفعّل رسمياً: نشر الإعلانات مجاني والإعلان الجديد يستنى موافقتك في «الموافقات»، وعمولة الحجز مجانية (المحادثة تنفتح أول ما المؤجر يوافق)، والإعلان المميّز يختفي. الأسعار اللي تحت بترجع تشتغل أول ما تشيل العلامة.</small></span></label>
        ${feeBox('listing', 'رسوم نشر الإعلان (المؤجر)', 'يدفعها المؤجر وقت رفع الإعلان. لو سعرها صفر، الإعلان ينتشر مجاناً من غير صفحة دفع.', live.listing, live.listing_list, live.listing_until)}
        ${feeBox('commission', 'عمولة الحجز (المستأجر)', 'يدفعها المستأجر بعد موافقة المؤجر، وبعدها تنفتح المحادثة.', live.commission, live.commission_list, live.commission_until)}
        ${feeBox('featured', 'إضافة الإعلان المميّز', 'إضافة اختيارية مع باقة الإعلان.', live.featured, live.featured_list, live.featured_until)}
        <div class="panel price-box"><h3>المدد والمهل</h3><div class="pf">
          <label>مدة الإعلان (يوم)<input type="number" min="1" max="365" name="listing_days" value="${esc(p.listing_days)}"></label>
          <label>مدة التمييز (يوم)<input type="number" min="1" max="90" name="featured_days" value="${esc(p.featured_days)}"></label>
          <label>مهلة رد المؤجر (ساعة)<input type="number" min="1" max="168" name="approvalHours" value="${esc(p.approvalHours)}"></label>
          <label>مهلة دفع المستأجر بعد الموافقة (ساعة)<input type="number" min="1" max="168" name="payHours" value="${esc(p.payHours)}"></label>
          <label>اسم العرض اللي يظهر للناس<input name="label" maxlength="40" value="${esc(p.label || 'عرض الإطلاق')}"></label></div></div>
        <div class="row"><button class="ok" type="submit">احفظ الأسعار</button><span class="small">آخر تعديل: ${esc(dstr(p.updated_at))}</span></div>
      </form>`;
  };
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'pricing-form') return;
    e.preventDefault();
    const fd = new FormData(e.target), body = { listing: {}, commission: {}, featured: {} };
    for (const [k, v] of fd.entries()) { const [a, b] = k.split('.'); if (b) body[a][b] = v; else body[a] = v; }
    body.payments_paused = !!e.target.querySelector('[name=payments_paused]').checked;
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try { S.pricing = await api('/api/control/pricing', { method: 'POST', body }); S.data.fees = S.pricing.live; await load(); toast('اتحفظت الأسعار — هتظهر على الموقع خلال دقيقة'); }
    catch (err) { toast(err.message, 1); btn.disabled = false; }
  });

  const renderPayments = () => {
    const ps = S.data.payments.slice().sort((a, b) => b.id - a.id);
    const sum = (k) => ps.filter((p) => p.status === 'paid' && (!k || p.kind === k)).reduce((n, p) => n + p.amount, 0);
    const f = S.data.fees || {};
    const pst = S.data.payment || {};
    const setup = `<div class="panel pay-setup"><h3>إعداد بوابة الدفع</h3><p class="pp">الحالة: <b>${pst.mode === 'live' ? 'شغّال (حقيقي)' : pst.mode === 'test' ? 'وضع اختبار' : pst.mode === 'off' ? 'متوقف' : 'تجريبي داخلي'}</b>${pst.provider ? ' · ' + (pst.provider === 'moyasar' ? 'Moyasar' : 'Tap') : ''}</p>
      <div class="ip-line">عنوان IP بتاع السيرفر (لـ Moyasar ← عناوين IP المسموحة): ${S.serverIp ? S.serverIp.map((x) => `<code dir="ltr">${esc(x)}</code>`).join(' ') : `<button class="ghost sm" data-act="serverIp">${S.ipBusy ? 'جارٍ…' : 'اعرض العنوان'}</button>`}</div>
      ${pst.last_error ? `<p class="small">آخر رفض من البوابة (${esc(dstr(pst.last_error.at))}): «${esc(pst.last_error.message)}»</p>` : ''}</div>`;
    return setup + `<div class="sh"><div><h2>المدفوعات</h2><p>الأسعار الحالية: نشر الإعلان ${fmt(f.listing)} ريال / ${fmt(f.listing_days)} يوم · التمييز ${fmt(f.featured)} ريال / ${fmt(f.featured_days)} أيام · عمولة الحجز ${fmt(f.commission)} ريال.</p></div><button class="ghost sm" data-act="csvPayments">تصدير CSV</button></div>
      <div class="kpis"><div class="kpi"><b>${fmt(sum())}</b><span>إجمالي المدفوع (ريال)</span></div><div class="kpi"><b>${fmt(sum('listing'))}</b><span>نشر إعلانات</span></div><div class="kpi"><b>${fmt(sum('featured'))}</b><span>تمييز</span></div><div class="kpi"><b>${fmt(sum('commission'))}</b><span>عمولات حجز</span></div><div class="kpi"><b>${fmt(ps.filter((p) => p.status === 'refunded').reduce((n, p) => n + p.amount, 0))}</b><span>مسترجع</span></div></div>
      <div class="panel scroll">${ps.length ? `<table><thead><tr><th>التاريخ</th><th>النوع</th><th>المستخدم</th><th>المبلغ</th><th>الحالة</th></tr></thead><tbody>${ps.slice(0, 300).map((p) => { const u = S.data.users.find((x) => x.id === p.user_id); return `<tr><td class="small">${dstr(p.paid_at || p.created_at)}</td><td>${esc(PKIND[p.kind] || p.kind)}</td><td>${u ? esc(u.name) + `<div class="small" dir="ltr">${esc(u.email)}</div>` : '<span class="small">زائر</span>'}</td><td><b>${fmt(p.amount)}</b></td><td>${st(PST, p.status)}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">مفيش مدفوعات لسه.</div>'}</div>`;
  };

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-range],[data-lview],[data-act],[data-open-lead],[data-open-listing],[data-report],[data-find-user],[data-accrole]');
    if (!t) return;
    if (t.dataset.act === 'closeDrawerBg') { if (e.target === t) { S.drawer = null; render(); } return; }
    if (t.tagName === 'A' && !t.dataset.openLead && !t.dataset.openListing) return;
    e.preventDefault();
    if (t.dataset.tab) { S.menuOpen = false; S.tab = t.dataset.tab; S.drawer = null; S.rejecting = null; render(); window.scrollTo(0, 0); if (S.tab === 'price') loadPricing(); return; }
    if (t.dataset.range) { S.range = t.dataset.range === 'all' ? 'all' : +t.dataset.range; render(); return; }
    if (t.dataset.lview) { S.lview = t.dataset.lview; render(); return; }
    const fromReport = S.drawer && S.drawer.type === 'report' ? S.drawer : null;
    if (t.dataset.report) { const k = t.dataset.report; if (k.startsWith('listing:')) S.drawer = { type: 'listing', id: +k.slice(8) }; else S.drawer = { type: 'report', key: k }; render(); return; }
    if (t.dataset.accrole !== undefined) { S.accF.role = t.dataset.accrole; render(); return; }
    if (t.dataset.findUser) { S.drawer = null; S.tab = 'acc'; S.accF = { role: '', q: t.dataset.findUser }; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.openLead) { S.drawer = { type: 'lead', key: t.dataset.openLead, back: fromReport }; render(); return; }
    if (t.dataset.openListing) { S.drawer = { type: 'listing', id: +t.dataset.openListing, back: fromReport }; render(); return; }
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
      case 'csvListings': csvListings(); break;
      case 'suggest': act(() => api(`/api/control/requests/${id}/suggest`, { method: 'POST', body: { listing_id: +t.dataset.listing } }), 'اتبعت الترشيح'); break;
      case 'csvUsers': csvUsers(); break;
      case 'csvPayments': csvPayments(); break;
      case 'feature': act(() => api(`/api/control/listings/${id}/feature`, { method: 'POST', body: { days: +t.dataset.days } }), +t.dataset.days ? 'الإعلان صار مميّز ٧ أيام' : 'اتلغى التمييز'); break;
      case 'extend': act(() => api(`/api/control/listings/${id}/extend`, { method: 'POST', body: { days: 30 } }), 'اتمدّد الإعلان ٣٠ يوم'); break;
      case 'delListing':
        if (S.armed !== 'l' + id) { S.armed = 'l' + id; render(); setTimeout(() => { if (S.armed === 'l' + id) { S.armed = null; render(); } }, 4000); break; }
        S.armed = null; S.drawer = null; act(() => api(`/api/control/listings/${id}`, { method: 'DELETE' }), 'اتحذف الإعلان'); break;
      case 'delUser':
        if (S.armed !== 'd' + id) { S.armed = 'd' + id; render(); setTimeout(() => { if (S.armed === 'd' + id) { S.armed = null; render(); } }, 5000); break; }
        S.armed = null; act(() => api(`/api/control/users/${id}`, { method: 'DELETE' }), 'اتحذف الحساب وإعلاناته'); break;
      case 'hideReview': act(() => api(`/api/control/reviews/${id}`, { method: 'PATCH', body: { hidden: t.dataset.v === '1' } }), t.dataset.v === '1' ? 'اتخفى التقييم' : 'التقييم رجع يظهر'); break;
      case 'republish': if (!confirm('ترجّع الغرفة متاحة وتعيد نشر الإعلان بنفس التفاصيل؟')) break; act(async () => { const r = await api(`/api/control/listings/${id}/republish`, { method: 'POST', body: {} }); S.drawer = { type: 'listing', id: r.id }; }, 'اتعاد نشر الإعلان'); break;
      case 'serverIp': S.ipBusy = true; render(); api('/api/control/server-ip').then((r) => { S.serverIp = r.ips; }).catch((err) => toast(err.message, 1)).finally(() => { S.ipBusy = false; render(); }); break;
      case 'closeDrawer': S.drawer = null; render(); break;
      case 'noop': break;
      case 'menuToggle': S.menuOpen = !S.menuOpen; render(); break;
      case 'menuClose': S.menuOpen = false; render(); break;
      case 'drawerBack': S.drawer = S.drawer && S.drawer.back; render(); break;
      case 'reportCsv': { const r = report(S.drawer.key); download('report', r.csvHead || r.head, r.rows.map((x) => x.csv || [])); break; }
      case 'saveNote': setLead(t.dataset.key, { note: ($('#leadNote') || {}).value || '' }); break;
      default:
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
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
