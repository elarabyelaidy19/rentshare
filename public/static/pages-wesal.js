/* RentShare — features brought over from Wesal: pricing page, pay per listing / featured,
   reviews, recently viewed, "alert me to new rooms", WhatsApp sharing, photography "coming soon". */
(() => {
  'use strict';
  const { fmt, esc, icon, fmtDate, fmtDT, api, post, META, user, toast, errMsg, route, go, mount, loadingPage, requireLogin, Nav, bindNav, Footer, PayMethods, confirmPayment } = RS;
  const F = () => META.fees || {};

  // ---------- small shared bits ----------
  const Stars = (n, size = 14) => `<span class="stars" aria-label="${fmt(n)} من ٥">${[1, 2, 3, 4, 5].map((i) => `<span class="${i <= Math.round(n) ? 'on' : ''}">${icon('star', size, i <= Math.round(n) ? 'fill' : '')}</span>`).join('')}</span>`;
  const TopHost = () => `<span class="tophost">${icon('sparkles', 14)}مؤجر مميّز</span>`;
  const FeaturedTag = () => `<span class="feat-tag">${icon('star', 12, 'fill')}مميّز</span>`;
  const daysLeft = (s) => (s ? Math.max(0, Math.ceil((Date.parse(String(s).replace(' ', 'T') + 'Z') - Date.now()) / 864e5)) : 0);
  const waLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

  // ---------- recently viewed (kept on this device) ----------
  const RKEY = 'rs_recent';
  const recent = {
    get: () => { try { return JSON.parse(localStorage.getItem(RKEY) || '[]').filter(Number.isFinite); } catch { return []; } },
    add: (id) => { try { const a = recent.get().filter((x) => x !== id); a.unshift(id); localStorage.setItem(RKEY, JSON.stringify(a.slice(0, 12))); } catch { } },
  };
  const fillRecent = async (elId, skipId) => {
    const el = document.getElementById(elId); if (!el) return;
    const ids = recent.get().filter((x) => x !== skipId);
    if (ids.length < 2) { el.remove(); return; }
    try {
      const { listings } = await api(`/api/listings?ids=${ids.join(',')}&include_full=1`);
      const order = new Map(ids.map((id, i) => [id, i]));
      const list = listings.sort((a, b) => order.get(a.id) - order.get(b.id));
      if (list.length < 2) { el.remove(); return; }
      el.innerHTML = RS.Rail(elId + '-rail', 'شاهدتها مؤخراً', '', list.map(RS.ListingCard).join(''), { tag: 'على هذا الجهاز' });
      RS.bindRails(el);
    } catch { el.remove(); }
  };

  // ---------- pay for a listing (30 days) or for featuring it (7 days) ----------
  const payFor = (listingId, kind = 'listing') => new Promise((resolve) => {
    const amount = kind === 'featured' ? F().featured : F().listing;
    const days = kind === 'featured' ? F().featured_days : F().listing_days;
    const st = { pay: 'mada', busy: false };
    const box = document.createElement('div'); box.className = 'pay-ov'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const close = (v) => { box.remove(); document.removeEventListener('keydown', esc_); resolve(v); };
    const esc_ = (e) => { if (e.key === 'Escape' && !st.busy) close(null); };
    const paint = () => {
      box.innerHTML = `<form class="pay-card" novalidate>
        <div class="pay-top"><b>${kind === 'featured' ? 'ميّز إعلانك' : 'انشر إعلانك'}</b><button type="button" class="icon-btn" data-x aria-label="إغلاق">${icon('x', 16)}</button></div>
        <p class="muted">${kind === 'featured' ? `يظهر إعلانك أول نتائج البحث وفي الصفحة الرئيسية لمدة ${fmt(days)} أيام.` : `يظهر إعلانك للمستأجرين لمدة ${fmt(days)} يوم من وقت الدفع.`}</p>
        ${PayMethods(st.pay)}
        <div class="sum-total"><span>الإجمالي</span><b>${fmt(amount)} ريال</b></div>
        <button type="submit" class="btn brand block" ${st.busy ? 'disabled' : ''}>${st.busy ? 'جارٍ الدفع…' : `ادفع ${fmt(amount)} ريال`}</button></form>`;
    };
    paint(); document.body.appendChild(box); document.addEventListener('keydown', esc_);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-x]')) { if (!st.busy) close(null); return; }
      const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paint(); }
    });
    box.addEventListener('submit', async (e) => {
      e.preventDefault(); if (st.busy) return; st.busy = true; paint();
      try {
        const p = await post(`/api/owner/listings/${listingId}/pay`, { kind, method: st.pay });
        if (p.covered) { toast('مشمول في اشتراكك الحالي', 'ok'); return close(p); }
        const r = await confirmPayment(p.payment_id);
        close(r);
      } catch (err) { toast(errMsg(err), 'err'); st.busy = false; paint(); }
    });
  });
  const afterPayToast = (r, kind) => {
    if (!r) return;
    if (kind === 'featured') toast(`صار إعلانك مميّزاً لمدة ${fmt(F().featured_days)} أيام`, 'ok');
    else toast(r.listing_status === 'pending_review' ? 'تم الدفع — إعلانك عند الإدارة للمراجعة' : 'تم الدفع — إعلانك منشور', 'ok');
  };

  // ---------- reviews ----------
  const loadReviews = async (elId, userId) => {
    const el = document.getElementById(elId); if (!el) return;
    try {
      const d = await api(`/api/users/${userId}/reviews`);
      if (!d.rating_count) { el.innerHTML = `<p class="muted">لا توجد تقييمات بعد. التقييمات تظهر بعد استلام السكن.</p>`; return; }
      el.innerHTML = `<div class="rv-head"><b class="rv-avg">${fmt(d.rating)}</b>${Stars(d.rating, 16)}<span class="muted">${fmt(d.rating_count)} تقييم</span></div>
        <div class="rv-list">${d.reviews.slice(0, 6).map((r) => `<div class="rv"><div class="rv-top"><b>${esc(r.from_name)}</b><span class="muted">${r.role === 'tenant' ? 'مستأجر' : 'مؤجر'} · ${fmtDate(r.created_at.slice(0, 10))}</span></div>${Stars(r.rating, 13)}${r.text ? `<p>${esc(r.text)}</p>` : ''}</div>`).join('')}</div>`;
    } catch { el.innerHTML = ''; }
  };
  const ReviewBox = (b, as) => {
    const done = as === 'tenant' ? b.tenant_reviewed : b.owner_reviewed;
    if (b.status !== 'moved_in') return '';
    if (done) return `<div class="alert info">${icon('check-circle', 18)}<span>شكراً — وصل تقييمك.</span></div>`;
    return `<form class="rv-form" data-review="${b.id}"><b>${as === 'tenant' ? 'قيّم المؤجر والسكن' : 'قيّم المستأجر'}</b>
      <div class="rv-pick" role="radiogroup" aria-label="التقييم">${[1, 2, 3, 4, 5].map((i) => `<button type="button" role="radio" aria-checked="false" data-rate="${i}" aria-label="${fmt(i)} من ٥">${icon('star', 22)}</button>`).join('')}</div>
      <textarea name="text" rows="2" maxlength="600" placeholder="اكتب تجربتك باختصار (اختياري، بدون أرقام تواصل)"></textarea>
      <button type="submit" class="btn sm">إرسال التقييم</button></form>`;
  };
  const MovedInBtn = (b) => (b.status === 'approved' && b.id ? `<button type="button" class="btn sm" data-moved-in="${b.id}">${icon('key', 16)}تأكيد الاستلام</button>` : '');

  // ---------- delegated clicks (work on any page) ----------
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const rate = t.closest('[data-rate]');
    if (rate) { const f = rate.closest('[data-review]'); f.dataset.rating = rate.dataset.rate; f.querySelectorAll('[data-rate]').forEach((b) => { const on = +b.dataset.rate <= +rate.dataset.rate; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.rate === +rate.dataset.rate)); }); return; }
    const mv = t.closest('[data-moved-in]');
    if (mv) { if (!confirm('تأكيد استلام السكن؟ بعدها تقدر تقيّم الطرف الآخر.')) return; mv.disabled = true; try { await post(`/api/bookings/${mv.dataset.movedIn}/moved-in`, {}); toast('تم تأكيد الاستلام — قيّم تجربتك', 'ok'); RS.render(); } catch (err) { toast(errMsg(err), 'err'); mv.disabled = false; } return; }
    const pay = t.closest('[data-pay-listing]');
    if (pay) { const kind = pay.dataset.kind || 'listing'; const r = await payFor(+pay.dataset.payListing, kind); afterPayToast(r, kind); if (r) { if (location.pathname.startsWith('/post')) go('/dashboard/listings'); else RS.render(); } return; }
    const ad = t.closest('[data-wa-ad]');
    if (ad) { try { await navigator.clipboard.writeText(ad.dataset.waAd); toast('نُسخ إعلان الواتساب — الصقه في أي محادثة أو مجموعة', 'ok'); } catch { window.open(waLink(ad.dataset.waAd), '_blank', 'noopener'); } return; }
    const al = t.closest('#alert-me');
    if (al) {
      if (!requireLogin()) return;
      const q = new URLSearchParams(location.search);
      const body = { g: q.get('g') || 'm', city: q.get('city') || '', kind: q.get('kind') || '', max: q.get('max') || '' };
      al.disabled = true;
      try { const r = await post('/api/alerts', body); toast(r.renewed ? 'جدّدنا تنبيهك ٣٠ يوم' : 'تمام — بننبهك أول ما تنزل غرفة تناسب هذا البحث (لمدة ٣٠ يوم)', 'ok'); } catch (err) { toast(errMsg(err), 'err'); }
      al.disabled = false; return;
    }
    const del = t.closest('[data-del-alert]');
    if (del) { try { await api(`/api/alerts/${del.dataset.delAlert}`, { method: 'DELETE' }); toast('تم حذف التنبيه', 'ok'); RS.render(); } catch (err) { toast(errMsg(err), 'err'); } }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-review]'); if (!f) return;
    e.preventDefault();
    if (!f.dataset.rating) return toast('اختر عدد النجوم', 'err');
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try { await post(`/api/bookings/${f.dataset.review}/review`, { rating: +f.dataset.rating, text: f.elements.text.value }); toast('شكراً — وصل تقييمك', 'ok'); RS.render(); } catch (err) { toast(errMsg(err), 'err'); btn.disabled = false; }
  });

  // ---------- pricing ----------
  const Pricing = () => {
    const f = F(); const u = user();
    const li = (t) => `<li><span class="pr-ok">${icon('check', 13)}</span><span>${t}</span></li>`;
    const card = (cls, tag, tagCls, title, price, unit, items, btn) => `<div class="pr-card ${cls}"><span class="pr-tag ${tagCls}">${tag}</span><h3>${title}</h3><div class="pr-price"><b>${price}</b><span>${unit}</span></div><ul>${items.map(li).join('')}</ul>${btn}</div>`;
    return `<div class="pr-head"><h2>أسعار واضحة، مرة وحدة</h2><p>ما فيه أي نسبة من الإيجار. الإيجار كامل للمؤجر. الدفع بمدى أو Apple Pay أو STC Pay أو البطاقة الائتمانية.</p></div>
      <div class="pr-grid">
        ${card('', 'للمستأجر', 'ten', 'التصفّح وطلب الترشيح', '0', 'ريال', ['كل الغرف على الخريطة', 'طلب ترشيح سكن بمواصفاتك', 'حفظ الغرف اللي تعجبك'], `<a class="btn ghost block" href="/browse">تصفّح الغرف</a>`)}
        ${card('dark', 'للمؤجر', 'own', 'عرض الإعلان', String(f.listing), `ريال / ${f.listing_days} يوم`, ['مراجعة الإعلان قبل النشر', 'صور وفيديو وموقع على الخريطة', 'طلبات حجز ومحادثات داخل المنصة', 'تُدفع بعد مراجعة الإعلان والموافقة عليه'], `<a class="btn brand block" href="${u ? '/post/owner' : '/register?role=owner&next=/post/owner'}">اعرض غرفتك</a>`)}
        ${card('', `${icon('star', 12, 'fill')} للمؤجر`, 'feat', 'إعلان مميّز', String(f.featured), `ريال / ${f.featured_days} أيام`, ['يظهر أول النتائج في مدينته', 'إطار وعلامة «مميّز» ودبوس بارز على الخريطة', 'يظهر في واجهة الصفحة الرئيسية'], `<a class="btn ghost block" href="${u ? '/dashboard/listings' : '/login?next=/dashboard/listings'}">ميّز إعلانك من حسابي</a>`)}
        ${card('', 'للمستأجر', 'ten', 'عمولة الحجز', String(f.commission), 'ريال مرة وحدة', ['تأكيد طلب الحجز على الغرفة', `استرجاع كامل تلقائي لو المؤجر ما وافق خلال ${fmt(f.approvalHours)} ساعة`, 'الإيجار تدفعه للمؤجر وقت الاستلام'], `<a class="btn ink block" href="/browse">ابدأ البحث</a>`)}
      </div>`;
  };
  route('/plans', async () => {
    const u = user();
    let sub = null; if (u && (u.role === 'owner' || u.role === 'admin')) { try { sub = await api('/api/owner/subscription'); } catch { } }
    const legacy = sub && sub.plan && ['active', 'expiring'].includes(sub.status);
    mount(Nav('plans') + `
    <main class="wrap" id="pricing-page" style="padding-bottom:88px">
      ${legacy ? `<div class="alert info" style="margin:24px 0 0">${icon('info', 18)}<span>عندك اشتراك «${esc(sub.plan.name)}» ساري حتى ${fmtDate(sub.sub.ends_at.slice(0, 10))}. إعلاناتك داخل حد الباقة تنشر بدون رسوم لين ينتهي الاشتراك.</span></div>` : ''}
      <section class="pr-sec">${Pricing()}</section>
      <div class="pc soon-card"><span class="eyebrow">تصوير احترافي</span><b>قريباً</b><p class="muted">خدمة تصوير الشقق متوقفة مؤقتاً، وبنرجعها قريب.</p></div>
      <p class="no-comm">${META.payment_mode === 'sandbox' ? 'الوضع الحالي تجريبي — لا يُخصم أي مبلغ فعلي حتى ربط بوابة الدفع.' : ''}</p>
    </main>` + Footer());
    bindNav();
  });

  // ---------- back from Tap's payment page ----------
  route('/pay/return', async (r) => {
    const pid = r.q.get('pid'), tapId = r.q.get('tap_id');
    const show = (title, body, actions, cls = '') => { mount(Nav('') + `<main class="wrap post" id="pay-return"><div class="success"><div class="ok-dot ${cls}">${icon(cls ? 'alert' : 'check', 30)}</div><h1>${title}</h1><p>${body}</p><div class="row">${actions}</div></div></main>` + Footer()); bindNav(); };
    let back = '/'; try { back = sessionStorage.getItem('rs_pay_back') || '/'; } catch { }
    if (!pid) return show('رابط غير صالح', 'ما لقينا عملية الدفع.', '<a class="btn" href="/">الرئيسية</a>', 'soon');
    loadingPage('جارٍ التأكد من الدفع…');
    let d = null;
    for (let i = 0; i < 4; i++) {
      try { d = await post(`/api/payments/${pid}/verify`, { tap_id: tapId }); } catch (e) { d = { error: errMsg(e) }; }
      if (d.status === 'paid' || d.error || !['INITIATED', 'IN_PROGRESS'].includes(d.tap_status)) break;
      await new Promise((res) => setTimeout(res, 1500));
    }
    if (d.error) return show('تعذّر التأكد من الدفع', `${esc(d.error)}. لو انخصم المبلغ بيتأكد تلقائياً خلال دقائق.`, `<a class="btn" href="/pay/return?pid=${esc(pid)}${tapId ? '&tap_id=' + esc(tapId) : ''}">حاول مرة ثانية</a><a class="btn ghost" href="/">الرئيسية</a>`, 'soon');
    if (d.status !== 'paid') return show('ما تم الدفع', 'العملية ما اكتملت ولا انخصم شي. تقدر ترجع وتحاول مرة ثانية.', `<a class="btn" href="${esc(back)}">رجوع</a><a class="btn ghost" href="/">الرئيسية</a>`, 'soon');
    try { sessionStorage.removeItem('rs_pay_back'); } catch { }
    if (d.kind === 'commission' && d.ref) { toast('تم الدفع — طلبك وصل للمؤجر', 'ok'); return go('/booking/' + encodeURIComponent(d.ref)); }
    if (d.kind === 'listing' || d.kind === 'featured') { afterPayToast(d, d.kind); return go('/dashboard/listings'); }
    toast('تم الدفع', 'ok'); go(back.startsWith('/pay') ? '/' : back);
  });

  // ---------- photography: coming soon ----------
  const Soon = () => {
    window.scrollTo(0, 0);
    mount(Nav('photography') + `<main class="wrap post" id="photography-page"><div class="success"><div class="ok-dot soon">${icon('camera', 28)}</div><span class="soon-pill">قريباً</span><h1>خدمة التصوير الاحترافي</h1><p>نجهّز خدمة تصوير الشقق والغرف، وبتكون متاحة قريب. لين ذلك تقدر ترفع صورك وفيديو للشقة بنفسك من لوحة المالك.</p><div class="row"><a class="btn" href="/dashboard/units">ارفع صورك</a><a class="btn ghost" href="/">الرئيسية</a></div></div></main>` + Footer());
    bindNav();
  };
  route('/photography', Soon);
  route('/photography/book', Soon);

  // ---------- my alerts ----------
  route('/my/alerts', async () => {
    if (!requireLogin()) return;
    loadingPage();
    const { alerts } = await api('/api/my/alerts');
    const label = (a) => [a.g === 'f' ? 'بنات' : a.g === 'm' ? 'شباب' : null, a.kind === 'apartment' ? 'شقة كاملة' : a.kind === 'room' ? 'غرفة' : null, a.city, a.max ? `حتى ${fmt(a.max)} ر.س` : null].filter(Boolean).join(' · ') || 'كل الإعلانات';
    mount(Nav('') + `<main class="wrap post slim" id="alerts-page"><div class="sect-head"><div><span class="eyebrow">حسابي</span><h2>تنبيهات الغرف الجديدة</h2></div><a class="btn ghost sm" href="/browse">${icon('plus', 16)}تنبيه جديد من البحث</a></div>
      <p class="muted">أول ما تنزل غرفة تناسب تنبيهك يوصلك إشعار في الموقع ورسالة على إيميلك. كل تنبيه يشتغل ${fmt(30)} يوم.</p>
      ${alerts.length ? `<div class="stack">${alerts.map((a) => `<div class="panel alert-row"><div><b>${esc(label(a))}</b><div class="muted">ينتهي ${fmtDate(a.expires_at.slice(0, 10))} · وصلك ${fmt(a.sent_count)} إعلان</div></div><div class="actions"><a class="btn sm ghost" href="/browse?${new URLSearchParams(Object.entries({ g: a.g || '', city: a.city || '', kind: a.kind || '', max: a.max || '' }).filter(([, v]) => v))}">اعرض النتائج</a><button class="btn sm ghost" data-del-alert="${a.id}">حذف</button></div></div>`).join('')}</div>`
      : `<div class="empty"><h3>ما عندك تنبيهات</h3><p>ابحث عن غرفة، واضغط «نبّهني بالغرف الجديدة» في صفحة النتائج.</p><a class="btn" href="/browse">ابحث الآن</a></div>`}</main>` + Footer());
    bindNav();
  });

  Object.assign(RS, { Pricing, Stars, TopHost, FeaturedTag, recent, fillRecent, payFor, afterPayToast, loadReviews, ReviewBox, MovedInBtn, waLink, daysLeft });
})();
