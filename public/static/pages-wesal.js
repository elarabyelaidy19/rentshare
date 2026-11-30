/* ShareRent — features brought over from Wesal: pricing page, pay per listing / featured,
   reviews, recently viewed, "alert me to new rooms", WhatsApp sharing, photography "coming soon". */
(() => {
  'use strict';
  const { FeeTxt, FeeUntil, setUser, fmt, esc, icon, fmtDate, fmtDT, api, post, META, user, toast, errMsg, route, go, mount, loadingPage, requireLogin, Nav, bindNav, Footer, PayMethods, confirmPayment } = RS;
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
  const payFor = (listingId, kind = 'listing', opts = {}) => new Promise((resolve) => {
    kind = 'listing';
    const days = F().listing_days;
    const st = { pay: 'mada', busy: false, feat: !!opts.featured };
    const total = () => F().listing + (st.feat ? F().featured : 0);
    const box = document.createElement('div'); box.className = 'pay-ov'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const close = (v) => { box.remove(); document.removeEventListener('keydown', esc_); resolve(v); };
    const esc_ = (e) => { if (e.key === 'Escape' && !st.busy) close(null); };
    const paint = () => {
      box.innerHTML = `<form class="pay-card" novalidate>
        <div class="pay-top"><b>باقة عرض الإعلان</b><button type="button" class="icon-btn" data-x aria-label="إغلاق">${icon('x', 16)}</button></div>
        <p class="muted">يظهر إعلانك للمستأجرين لمدة ${fmt(days)} يوم${F().listing === 0 ? '' : ' من وقت الدفع'}.</p>
        ${F().listing === 0 && F().listing_list ? `<div class="launch-note">${icon('tag', 16)}<span><b>${esc(META.promo.label || 'عرض الإطلاق')}</b>: نشر الإعلان مجاني ${FeeUntil('listing')} بدل ${fmt(F().listing_list)} ريال</span></div>` : ''}
        <div class="sum-row"><span>باقة عرض الإعلان (${fmt(days)} يوم)</span>${FeeTxt('listing', 'ريال')}</div>
        ${F().featured_off ? '' : `<button type="button" class="addon ${st.feat ? 'on' : ''}" data-feat-toggle><span class="chk">${st.feat ? icon('check', 14) : ''}</span><span class="addon-t"><b>${icon('star', 13, 'fill')} أضف الإعلان المميّز</b><small>${FEAT_ITEMS().join(' · ')} — أول ${fmt(F().featured_days)} أيام</small></span><span class="addon-p">+${fmt(F().featured)} ر.س</span></button>`}
        ${total() ? PayMethods(st.pay) : ''}
        <div class="sum-total"><span>الإجمالي</span><b>${total() ? fmt(total()) + ' ريال' : 'مجاناً'}</b></div>
        <button type="submit" class="btn brand block" ${st.busy ? 'disabled' : ''}>${st.busy ? (total() ? 'جارٍ الدفع…' : 'جارٍ الإرسال…') : total() ? `ادفع ${fmt(total())} ريال` : F().payments_paused ? 'أرسل للمراجعة' : 'انشر مجاناً'}</button></form>`;
    };
    paint(); document.body.appendChild(box); document.addEventListener('keydown', esc_);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-x]')) { if (!st.busy) close(null); return; }
      if (e.target.closest('[data-feat-toggle]') && !st.busy) { st.feat = !st.feat; paint(); return; }
      const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paint(); }
    });
    box.addEventListener('submit', async (e) => {
      e.preventDefault(); if (st.busy) return; st.busy = true; paint();
      try {
        const p = await post(`/api/owner/listings/${listingId}/pay`, { kind, featured: st.feat, method: st.pay });
        if (p.covered) { toast('مشمول في اشتراكك الحالي', 'ok'); return close(p); }
        if (p.free) return close(p);
        const r = await confirmPayment(p.payment_id);
        close(r);
      } catch (err) { toast(errMsg(err), 'err'); st.busy = false; paint(); }
    });
  });
  const afterPayToast = (r, kind) => {
    if (!r) return;
    toast(r.listing_status === 'pending_review' ? 'إعلانك وصل للمراجعة — ينتشر أول ما نوافق عليه' : r.free ? 'تم — إعلانك منشور مجاناً بمناسبة الإطلاق' : r.with_featured ? `تم الدفع — إعلانك منشور ومميّز أول ${fmt(F().featured_days)} أيام` : 'تم الدفع — إعلانك منشور', 'ok');
  };

  // ---------- republish (same details) ----------
  const republishFlow = (id, cur) => {
    const st = { pick: (cur.rented || []).slice(), busy: false };
    const isApt = cur.kind === 'apartment';
    const box = document.createElement('div'); box.className = 'pay-ov'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const close = () => { box.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = (e) => { if (e.key === 'Escape' && !st.busy) close(); };
    const paint = () => {
      box.innerHTML = `<form class="pay-card" novalidate>
        <div class="pay-top"><b>أعد نشر ${isApt ? 'الغرف' : 'الغرفة'}</b><button type="button" class="icon-btn" data-x aria-label="إغلاق">${icon('x', 16)}</button></div>
        <p class="muted">نرجّع الإعلان للمنصة بنفس التفاصيل — الصور، السعر، مواصفات ${isApt ? 'الشركاء' : 'المستأجر'} والفواتير — و${isApt ? 'الغرف اللي تختارها ترجع' : 'الغرفة ترجع'} «متاحة». تقدر تعدّل التفاصيل بعدين من لوحة المالك.</p>
        ${isApt ? `<div class="fld"><label>الغرف اللي فضيت</label><div class="room-pick">${(cur.rooms || []).map((r) => `<button type="button" class="pm ${st.pick.includes(r.id) || r.status === 'available' ? 'on' : ''}" data-rp-room="${r.id}" ${r.status === 'available' ? 'disabled' : ''}><span><span class="radio"></span> <b>${esc(r.name)}</b></span><span>${r.status === 'available' ? 'متاحة' : r.status === 'rented' ? 'مؤجرة' : esc(r.status)} · ${fmt(r.share)} ر.س</span></button>`).join('')}</div></div>` : ''}
        <div class="sum-row"><span>رسوم النشر</span>${FeeTxt('listing', 'ريال')}</div>
        <p class="fine">لو باقي مدة مدفوعة على الإعلان القديم تنتقل للجديد تلقائياً.</p>
        <button type="submit" class="btn brand block" ${st.busy ? 'disabled' : ''}>${st.busy ? 'جارٍ التجهيز…' : 'أعد النشر'}</button></form>`;
    };
    paint(); document.body.appendChild(box); document.addEventListener('keydown', esc_);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-x]')) { if (!st.busy) close(); return; }
      const r = e.target.closest('[data-rp-room]'); if (r && !r.disabled) { const v = +r.dataset.rpRoom; st.pick = st.pick.includes(v) ? st.pick.filter((x) => x !== v) : [...st.pick, v]; paint(); }
    });
    box.addEventListener('submit', async (e) => {
      e.preventDefault(); if (st.busy) return;
      if (isApt && !st.pick.length && !(cur.rooms || []).some((r) => r.status === 'available')) return toast('اختر الغرف اللي فضيت', 'err');
      st.busy = true; paint();
      try {
        const r = await post(`/api/owner/listings/${id}/republish`, { room_ids: st.pick });
        close();
        if (r.status === 'active') { toast(r.carried ? 'رجع إعلانك يظهر — المدة المدفوعة انتقلت للإعلان الجديد' : 'رجع إعلانك يظهر للمستأجرين', 'ok'); return RS.render(); }
        const paid = await payFor(r.id, 'listing', { featured: !!cur.featured });
        if (paid) afterPayToast(paid, 'listing'); else toast('الإعلان جاهز — انشره من «الإعلانات» متى ما بغيت', 'info');
        RS.render();
      } catch (err) { toast(errMsg(err), 'err'); st.busy = false; paint(); }
    });
  };

  // ---------- owner edits the partner / tenant requirements of a listing ----------
  const editWho = (id, cur) => {
    const st = { traits: (cur.traits || []).slice(), busy: false };
    const box = document.createElement('div'); box.className = 'pay-ov'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const close = () => { box.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = (e) => { if (e.key === 'Escape' && !st.busy) close(); };
    box.innerHTML = `<form class="pay-card who-form" novalidate>
      <div class="pay-top"><b>${cur.kind === 'apartment' ? 'مواصفات الشركاء المطلوبين' : 'مواصفات المستأجر المطلوب'}</b><button type="button" class="icon-btn" data-x aria-label="إغلاق">${icon('x', 16)}</button></div>
      <p class="muted">تظهر في إعلانك، والمستأجر يشوف نسبة تطابقه معها قبل الحجز.</p>
      <div class="fld"><label>الصفات</label><div class="chips">${META.traits.map((t) => `<button type="button" class="chip ${st.traits.includes(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      <div class="two"><div class="fld"><label for="w-af">العمر من</label><input id="w-af" name="af" type="number" min="16" max="90" value="${esc(cur.age_from)}"></div><div class="fld"><label for="w-at">إلى</label><input id="w-at" name="at" type="number" min="16" max="90" value="${esc(cur.age_to)}"></div></div>
      <div class="fld"><label for="w-note">مواصفات أو شروط إضافية</label><textarea id="w-note" name="note" rows="3" maxlength="300" placeholder="بدون أرقام تواصل">${esc(cur.note)}</textarea></div>
      <button type="submit" class="btn brand block">احفظ</button></form>`;
    document.body.appendChild(box); document.addEventListener('keydown', esc_);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-x]')) { if (!st.busy) close(); return; }
      const c = e.target.closest('[data-t]'); if (c) { const t = c.dataset.t; st.traits = st.traits.includes(t) ? st.traits.filter((x) => x !== t) : [...st.traits, t]; c.classList.toggle('on'); }
    });
    box.addEventListener('submit', async (e) => {
      e.preventDefault(); if (st.busy) return; const f = e.target; const btn = f.querySelector('[type=submit]'); st.busy = true; btn.disabled = true;
      try {
        await post(`/api/owner/listings/${id}/details`, { traits: st.traits, age_from: +f.af.value || null, age_to: +f.at.value || null, partner_note: f.note.value }, 'PATCH');
        toast('تم حفظ المواصفات', 'ok'); close(); RS.render();
      } catch (err) { toast(errMsg(err), 'err'); st.busy = false; btn.disabled = false; }
    });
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
    // tenant pays the commission after the owner approved — then the chat opens
    const pb = t.closest('[data-pay-booking]');
    if (pb) {
      pb.disabled = true; const label = pb.textContent; pb.textContent = 'جارٍ الدفع…';
      try {
        const r = await confirmPayment(+pb.dataset.payBooking);
        if (r && r.status === 'redirect') return;
        if (r && r.booking_status === 'approved') { toast('تم الدفع — حجزك مؤكد والمحادثة مع المؤجر مفتوحة', 'ok'); return r.conversation_id ? go('/messages/' + r.conversation_id) : RS.render(); }
        if (r && r.status === 'refunded') toast('الطلب ما عاد متاح — رجعنا لك المبلغ كامل', 'info');
        RS.render();
      } catch (err) { toast(errMsg(err), 'err'); pb.disabled = false; pb.textContent = label; }
      return;
    }
    // republish a room whose tenant left — same details, back on the platform
    const rp = t.closest('[data-republish]');
    if (rp) { let cur = {}; try { cur = JSON.parse(rp.dataset.rep); } catch { } republishFlow(+rp.dataset.republish, cur); return; }
    const ew = t.closest('[data-edit-who]');
    if (ew) { let cur = {}; try { cur = JSON.parse(ew.dataset.who); } catch { } editWho(+ew.dataset.editWho, cur); return; }
    const pay = t.closest('[data-pay-listing]');
    if (pay) { const kind = 'listing'; const r = await payFor(+pay.dataset.payListing, kind, { featured: pay.dataset.featured === '1' }); afterPayToast(r, kind); if (r) { if (location.pathname.startsWith('/post')) go('/dashboard/listings'); else RS.render(); } return; }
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
  // what the listing package gives — every line is something the platform really does
  const PKG_ITEMS = () => [
    `عرض غرفتك أو شقتك على المنصة ${fmt(F().listing_days)} يوم`,
    'صور وفيديو وموقع على الخريطة',
    'تنبيه تلقائي للباحثين اللي طلبوا سكن بمواصفات إعلانك',
    'نرشّح إعلانك لطلبات السكن المناسبة عندنا',
    'تقرر أنت قبل أي دفع — والمستأجر يدفع العمولة بعد موافقتك',
    'تقييمات وشارة «مضيف مميّز» ترفع ثقة المستأجر',
    'نص جاهز لمشاركة إعلانك على واتساب',
  ];
  const FEAT_ITEMS = () => ['أول نتائج البحث في مدينته', 'إطار وعلامة «مميّز» ودبوس بارز على الخريطة', 'في واجهة الصفحة الرئيسية'];
  const FeatAddon = () => `<div class="pr-addon"><div class="pr-addon-h"><span>${icon('star', 13, 'fill')} إضافة اختيارية: إعلان مميّز</span><b>+${FeeTxt('featured', 'ريال')}</b></div><p>${FEAT_ITEMS().join(' · ')} — أول ${fmt(F().featured_days)} أيام. تختارها وأنت تضيف الشقة.</p></div>`;
  const Pricing = () => {
    const f = F(); const u = user();
    const li = (t) => `<li><span class="pr-ok">${icon('check', 13)}</span><span>${t}</span></li>`;
    const card = (cls, tag, tagCls, title, price, unit, items, btn) => `<div class="pr-card ${cls}"><span class="pr-tag ${tagCls}">${tag}</span><h3>${title}</h3><div class="pr-price"><b>${price}</b><span>${unit}</span></div><ul>${items.map(li).join('')}</ul>${btn}</div>`;
    return `<div class="pr-head"><h2>أسعار واضحة، مرة وحدة</h2><p>ما فيه أي نسبة من الإيجار. الإيجار كامل للمؤجر. الدفع بمدى أو Apple Pay أو STC Pay أو البطاقة الائتمانية.</p></div>
      <div class="pr-grid">
        ${card('', 'للمستأجر', 'ten', 'التصفّح وطلب الترشيح', '0', 'ريال', ['كل الغرف على الخريطة', 'طلب ترشيح سكن بمواصفاتك', 'حفظ الغرف اللي تعجبك'], `<a class="btn ghost block" href="/browse">تصفّح الغرف</a>`)}
        ${card('dark pr-pkg', 'للمؤجر', 'own', 'باقة عرض الإعلان', f.listing === 0 ? 'مجاناً' : fmt(f.listing), `${f.listing_list > f.listing ? `<s>${fmt(f.listing_list)}</s> ` : ''}ريال / ${f.listing_days} يوم${f.listing_until ? ` · ${f.listing === 0 ? 'مجاني' : 'بسعر الإطلاق'} ${FeeUntil('listing')}` : ''}`, PKG_ITEMS(), `${f.featured_off ? '' : FeatAddon()}<a class="btn brand block" href="${u ? '/post/owner' : '/register?role=owner&next=/post/owner'}">اعرض غرفتك</a><small class="pr-note">${f.listing === 0 ? 'انشر الحين مجاناً — وينتشر مباشرة' : 'تدفع وقت رفع الإعلان وينتشر مباشرة — ولو نزّلناه في المراجعة ترجع لك'}</small>`)}
        ${card('', 'للمستأجر', 'ten', 'عمولة الحجز', f.commission ? fmt(f.commission) : 'مجاناً', `${f.commission_list > f.commission ? `<s>${fmt(f.commission_list)}</s> ` : ''}ريال مرة وحدة${f.commission_list > f.commission ? ` · ${esc(META.promo.label || 'عرض الإطلاق')}${f.commission_until ? ' ' + FeeUntil('commission') : ''}` : ''}`, ['طلب الحجز مجاني — تدفع بعد ما يأكد المؤجر إن الغرفة متاحة', 'بعد الدفع تنفتح المحادثة مع المؤجر وتتبادلون أرقام التواصل', 'الإيجار تدفعه للمؤجر وقت الاستلام'], `<a class="btn ink block" href="/browse">ابدأ البحث</a>`)}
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
  // ---------- email verification: a 6-digit code ----------
  route('/verify', async (r) => {
    if (!requireLogin()) return;
    const u = user(); const next = r.q.get('next') || '/';
    const safeNext = /^\/(?!\/)/.test(next) ? next : '/';
    if (u.email_verified_at || !META.mail_enabled) return go(safeNext);
    const st = { wait: 0, busy: false, msg: '' };
    let timer = null;
    const paint = () => {
      mount(Nav('') + `<main class="wrap post slim" id="verify-page"><form class="form auth-card" id="verify-form" novalidate>
        <div class="ok-dot soft">${icon('mail', 28)}</div>
        <h1>أكّد بريدك الإلكتروني</h1>
        <p class="muted">أرسلنا كود من ٦ أرقام إلى <b dir="ltr">${esc(u.email)}</b>. تأكيد البريد يحمي حسابك، ومطلوب قبل ما ترسل طلب حجز أو تنشر إعلان.</p>
        <div class="fld"><label for="v-code">الكود</label><input id="v-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" class="otp" placeholder="••••••" required></div>
        <div id="v-msg">${st.msg}</div>
        <button class="btn brand block lg" type="submit" ${st.busy ? 'disabled' : ''}>${st.busy ? 'جارٍ التأكيد…' : 'تأكيد'}</button>
        <p class="muted" style="text-align:center">ما وصلك؟ شيّك على البريد غير المرغوب (Spam) أو <button type="button" class="link" id="v-resend" ${st.wait ? 'disabled' : ''}>${st.wait ? `أعد الإرسال بعد ${fmt(st.wait)} ث` : 'أعد إرسال الكود'}</button></p>
        <p style="text-align:center"><a class="link sm" href="${esc(safeNext)}">لاحقاً</a></p>
      </form></main>` + Footer()); bindNav();
      const f = document.getElementById('verify-form'), inp = document.getElementById('v-code');
      inp.focus();
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 6); if (inp.value.length === 6) f.requestSubmit(); });
      document.getElementById('v-resend').addEventListener('click', () => sendCode(true));
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); if (st.busy) return; const code = inp.value;
        if (code.length !== 6) { st.msg = `<div class="alert err">${icon('alert', 18)}<span>اكتب الكود كامل (٦ أرقام)</span></div>`; return paint(); }
        st.busy = true; paint();
        try {
          await post('/api/auth/email/verify', { code });
          const me = await api('/api/auth/me'); setUser(me.user);
          clearInterval(timer); toast('تم تأكيد بريدك ✓', 'ok'); go(safeNext);
        } catch (err) { st.busy = false; st.msg = `<div class="alert err">${icon('alert', 18)}<span>${esc(errMsg(err))}</span></div>`; paint(); }
      });
    };
    const tick = () => { clearInterval(timer); timer = setInterval(() => { if (location.pathname !== '/verify') return clearInterval(timer); st.wait = Math.max(0, st.wait - 1); const b = document.getElementById('v-resend'); if (b) { b.disabled = !!st.wait; b.textContent = st.wait ? `أعد الإرسال بعد ${fmt(st.wait)} ث` : 'أعد إرسال الكود'; } if (!st.wait) clearInterval(timer); }, 1000); };
    const sendCode = async (manual) => {
      try { await post('/api/auth/email/send-code', {}); st.wait = 60; if (manual) toast('أرسلنا كود جديد', 'ok'); }
      catch (err) { st.wait = (err.data && err.data.wait) || 0; if (manual || err.status !== 429) toast(errMsg(err), 'err'); }
      paint(); if (st.wait) tick();
    };
    paint(); sendCode(false);
  });

  route('/pay/return', async (r) => {
    const pid = r.q.get('pid'), tapId = r.q.get('tap_id') || r.q.get('id');
    const show = (title, body, actions, cls = '') => { mount(Nav('') + `<main class="wrap post" id="pay-return"><div class="success"><div class="ok-dot ${cls}">${icon(cls ? 'alert' : 'check', 30)}</div><h1>${title}</h1><p>${body}</p><div class="row">${actions}</div></div></main>` + Footer()); bindNav(); };
    let back = '/'; try { back = sessionStorage.getItem('rs_pay_back') || '/'; } catch { }
    if (!pid) return show('رابط غير صالح', 'ما لقينا عملية الدفع.', '<a class="btn" href="/">الرئيسية</a>', 'soon');
    loadingPage('جارٍ التأكد من الدفع…');
    let d = null;
    for (let i = 0; i < 4; i++) {
      try { d = await post(`/api/payments/${pid}/verify`, { ext_id: tapId }); } catch (e) { d = { error: errMsg(e) }; }
      if (d.status === 'paid' || d.error || !d.pending) break;
      await new Promise((res) => setTimeout(res, 1500));
    }
    if (d.error) return show('تعذّر التأكد من الدفع', `${esc(d.error)}. لو انخصم المبلغ بيتأكد تلقائياً خلال دقائق.`, `<a class="btn" href="/pay/return?pid=${esc(pid)}${tapId ? '&tap_id=' + esc(tapId) : ''}">حاول مرة ثانية</a><a class="btn ghost" href="/">الرئيسية</a>`, 'soon');
    if (d.status !== 'paid') return show('ما تم الدفع', 'العملية ما اكتملت ولا انخصم شي. تقدر ترجع وتحاول مرة ثانية.', `<a class="btn" href="${esc(back)}">رجوع</a><a class="btn ghost" href="/">الرئيسية</a>`, 'soon');
    try { sessionStorage.removeItem('rs_pay_back'); } catch { }
    if (d.kind === 'commission' && d.ref) { toast('تم الدفع — حجزك مؤكد والمحادثة مع المؤجر مفتوحة', 'ok'); return go(d.conversation_id ? '/messages/' + d.conversation_id : '/booking/' + encodeURIComponent(d.ref)); }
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

  Object.assign(RS, { Pricing, PKG_ITEMS, FEAT_ITEMS, Stars, TopHost, FeaturedTag, recent, fillRecent, payFor, afterPayToast, loadReviews, ReviewBox, MovedInBtn, waLink, daysLeft });
})();
