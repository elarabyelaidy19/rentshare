/* RentShare — owner pages: plans/subscribe, post (unit+rooms+listing), dashboard, admin */
(() => {
  'use strict';
  const { fmt, esc, icon, todayPlus, fmtDate, fmtDT, api, post, META, user, toast, errMsg, route, go, replace, mount, loadingPage, requireLogin, requireRole, Nav, bindNav, Footer, Status, Verified, PayMethods, Price, PromoTag, Prog, chips, mkField, captureFields, requireFields, confirmPayment, Uploader } = RS;

  // ---------- PLANS ----------
  const SubBadge = (s) => `<span class="sub-badge ${s.status}">${s.status === 'active' ? `نشط · ${fmt(s.daysLeft)} يوم متبقٍ` : s.status === 'expiring' ? `قرب الانتهاء · ${fmt(s.daysLeft)} يوم` : s.status === 'expired' ? 'منتهي' : 'بدون اشتراك'}</span>`;
  const Usage = (s) => { const pct = s.roomLimit ? Math.min(100, Math.round((s.used / s.roomLimit) * 100)) : 0; return `<div class="usage"><div class="sum-row" style="color:inherit"><span>الغرف المنشورة</span><b>${fmt(s.used)} / ${fmt(s.roomLimit)}</b></div><div class="meter"><i class="${pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''}" style="width:${pct}%"></i></div></div>`; };

  route('/plans', async (r) => {
    const u = user();
    let sub = null; if (u && (u.role === 'owner' || u.role === 'admin')) { try { sub = await api('/api/owner/subscription'); } catch { } }
    const st = { period: 'month', pay: 'mada', paying: false, choose: null };
    const paint = () => {
      const plans = META.plans;
      const price = (p) => st.period === 'year' ? p.price_year : p.price_month;
      const listPrice = (p) => st.period === 'year' ? p.price_year_list : p.price_month_list;
      mount(Nav('plans') + `
      <main class="wrap" style="padding-bottom:88px">
        <header class="page-head"><span class="eyebrow">باقات الملاك</span><h1>انشر غرفك، وبدّل الإعلان متى ما أجّرت</h1><p class="lead">كل باقة تحدّد عدد الغرف المنشورة في الوقت نفسه. لما تُؤجَّر غرفة، أوقف إعلانها وانشر غرفة أخرى مكانها — بدون أي عمولة على الإيجار.</p></header>
        ${r.q.get('welcome') ? `<div class="alert info" style="margin-bottom:20px">${icon('sparkles', 18)}<span>أهلاً بك! اختر باقة لتبدأ نشر غرفك. تقدر تضيف شقتك وغرفها الآن من <a class="link" href="/post/owner">صفحة الإضافة</a> وتنشر لاحقاً.</span></div>` : ''}
        ${sub ? `<div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px"><div><div style="margin-bottom:6px">${SubBadge(sub)}</div><b style="font-size:18px;font-weight:600">${sub.plan ? esc(sub.plan.name) : 'لا يوجد اشتراك نشط'}</b>${sub.sub && sub.sub.ends_at ? `<div class="muted">${sub.status === 'expired' ? 'انتهى في' : 'ينتهي في'} ${fmtDate(sub.sub.ends_at.slice(0, 10))} · ${sub.sub.period === 'year' ? 'سنوي' : 'شهري'}</div>` : ''}</div><div style="min-width:240px">${sub.roomLimit ? Usage(sub) : ''}</div><a class="btn ghost sm" href="/dashboard">لوحة المالك</a></div>` : ''}
        <div style="display:flex;justify-content:center;margin:8px 0 24px"><div class="plan-switch"><button class="${st.period === 'month' ? 'on' : ''}" data-p="month">شهري</button><button class="${st.period === 'year' ? 'on' : ''}" data-p="year">سنوي <span class="save">وفّر شهرين</span></button></div></div>
        <div class="pricing three">${plans.map((p, i) => `
          <div class="pc ${i === 1 ? 'featured' : ''} ${sub && sub.plan && sub.plan.key === p.key && sub.status !== 'expired' ? '' : ''}">
            <span class="eyebrow">${esc(p.name)}${sub && sub.plan && sub.plan.key === p.key && sub.status !== 'expired' ? '<span class="cur">باقتك الحالية</span>' : i === 1 ? '<span class="pc-tag">الأكثر طلباً</span>' : ''}</span>
            <div class="pc-price">${Price(price(p), listPrice(p))} <small class="unit">/ ${st.period === 'year' ? 'سنة' : 'شهر'}</small></div>
            <div style="margin:-4px 0 6px">${PromoTag(price(p), listPrice(p))}</div>
            ${st.period === 'year' ? `<div class="muted" style="margin-top:-6px">= ${fmt(Math.round(p.price_year / 12))} ر.س شهرياً · بدل ${fmt(p.price_month * 12)}</div>` : ''}
            <ul><li><b>${fmt(p.room_limit)} غرف</b> منشورة في الوقت نفسه</li><li>استبدال الإعلان عند تأجير غرفة</li><li>لوحة إدارة الوحدات والغرف والحجوزات</li><li>متابعة المشاهدات والاستفسارات</li><li>${p.key === 'business' ? 'أولوية في الدعم وجلسات التصوير' : p.key === 'pro' ? 'شارة مالك موثّق عند التحقق' : 'مناسبة لشقة واحدة'}</li></ul>
            <button class="btn block ${i === 1 ? '' : 'ghost'}" data-choose="${p.key}" ${sub && sub.plan && sub.plan.key === p.key && sub.status === 'active' && (sub.sub.period === st.period) ? 'disabled' : ''}>${!u ? 'سجّل كمالك واشترك' : sub && sub.plan && sub.plan.key === p.key && sub.status !== 'expired' ? (sub.sub.period === st.period ? 'باقتك الحالية' : 'تحويل للاشتراك ' + (st.period === 'year' ? 'السنوي' : 'الشهري')) : sub && sub.plan && sub.status !== 'expired' && sub.plan.room_limit < p.room_limit ? 'ترقية' : sub && sub.status === 'expired' ? 'تجديد' : 'اشترك'}</button>
          </div>`).join('')}</div>
        <table class="compare-table"><thead><tr><th>المقارنة</th>${plans.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
          <tr><td>الغرف المنشورة في الوقت نفسه</td>${plans.map((p) => `<td><b>${fmt(p.room_limit)}</b></td>`).join('')}</tr>
          <tr><td>السعر الشهري الأصلي</td>${plans.map((p) => `<td><s class="muted">${fmt(p.price_month_list)} ر.س</s></td>`).join('')}</tr>
          <tr><td>السعر الشهري بعد خصم الإطلاق</td>${plans.map((p) => `<td><b>${fmt(p.price_month)} ر.س</b></td>`).join('')}</tr>
          <tr><td>السعر السنوي (١٠ أشهر) بعد الخصم</td>${plans.map((p) => `<td><s class="muted">${fmt(p.price_year_list)}</s> <b>${fmt(p.price_year)} ر.س</b></td>`).join('')}</tr>
          <tr><td>إعلان غرفة أو شقة كاملة مع شركاء</td>${plans.map(() => `<td>${icon('check', 18)}</td>`).join('')}</tr>
          <tr><td>توزيع الإيجار على الغرف (غير متساوٍ)</td>${plans.map(() => `<td>${icon('check', 18)}</td>`).join('')}</tr>
          <tr><td>الموافقة على الحجوزات خلال ٤٨ ساعة</td>${plans.map(() => `<td>${icon('check', 18)}</td>`).join('')}</tr>
          <tr><td>الظهور على الخريطة وقرب المترو</td>${plans.map(() => `<td>${icon('check', 18)}</td>`).join('')}</tr>
          <tr><td>عمولة على الإيجار</td>${plans.map(() => `<td>لا يوجد</td>`).join('')}</tr>
        </tbody></table>
        <p class="no-comm">الاشتراك يُفعّل بعد تأكيد الدفع فقط. ${META.payment_mode === 'sandbox' ? 'الوضع الحالي تجريبي — لا يُخصم أي مبلغ فعلي حتى ربط بوابة الدفع.' : ''}</p>
        <div id="pay-modal"></div>
      </main>` + Footer());
      bindNav();
      document.querySelectorAll('.plan-switch [data-p]').forEach((b) => b.addEventListener('click', () => { st.period = b.dataset.p; paint(); }));
      document.querySelectorAll('[data-choose]').forEach((b) => b.addEventListener('click', () => {
        if (!u) return go('/register?role=owner&next=/plans');
        if (u.role !== 'owner' && u.role !== 'admin') return toast('الباقات لحسابات الملاك — حسابك الحالي مستأجر', 'err');
        st.choose = b.dataset.choose; paintPay();
      }));
    };
    const paintPay = () => {
      const p = META.plans.find((x) => x.key === st.choose); const amount = st.period === 'year' ? p.price_year : p.price_month;
      document.getElementById('pay-modal').innerHTML = `<div class="post-grid" style="margin-top:28px" id="sub-pay"><form class="form" id="post-form" novalidate><h2>الاشتراك في ${esc(p.name)}</h2><p class="muted">${st.period === 'year' ? 'اشتراك سنوي بسعر ١٠ أشهر' : 'اشتراك شهري — يتجدّد يدوياً'}. يبدأ فور تأكيد الدفع.</p>${PayMethods(st.pay)}<div class="form-nav"><button type="button" class="btn ghost" id="sub-cancel">إلغاء</button><button type="submit" class="btn" ${st.paying ? 'disabled' : ''}>${st.paying ? 'جارٍ الدفع…' : `ادفع ${fmt(amount)} ريال واشترك`}</button></div></form>
        <aside class="summary"><span class="eyebrow">ملخص</span><h3>${esc(p.name)}</h3><div class="sum-row"><span>الغرف المنشورة</span><b>${fmt(p.room_limit)}</b></div><div class="sum-row"><span>المدة</span><b>${st.period === 'year' ? 'سنة (١٢ شهر)' : 'شهر (٣٠ يوم)'}</b></div>${META.promo && META.promo.active ? `<div class="sum-row"><span>السعر الأصلي</span><b><s>${fmt(st.period === 'year' ? p.price_year_list : p.price_month_list)} ر.س</s></b></div><div class="sum-row"><span>${esc(META.promo.label)}</span><b style="color:var(--mint)">− ${fmt((st.period === 'year' ? p.price_year_list : p.price_month_list) - amount)} ر.س</b></div>` : ''}<div class="sum-total"><span>الإجمالي</span><b>${fmt(amount)} ريال</b></div><p class="fine">بدون عمولة على الإيجار · يمكنك الترقية في أي وقت</p></aside></div>`;
      document.getElementById('sub-pay').scrollIntoView({ behavior: 'smooth' });
      const form = document.getElementById('post-form');
      document.getElementById('sub-cancel').addEventListener('click', () => { st.choose = null; document.getElementById('pay-modal').innerHTML = ''; });
      form.addEventListener('click', (e) => { const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paintPay(); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); if (st.paying) return; st.paying = true; paintPay();
        try { const s = await post('/api/owner/subscribe', { plan: st.choose, period: st.period, method: st.pay }); await confirmPayment(s.payment_id); toast('تم تفعيل اشتراكك', 'ok'); go('/dashboard'); }
        catch (err) { toast(errMsg(err), 'err'); st.paying = false; paintPay(); }
      });
    };
    paint();
  });

  // ---------- OWNER POST FLOW: unit → rooms & shares → listing (publish with plan check) ----------
  route('/post', () => go('/post/owner'));
  route('/post/:role', async (r) => {
    if (r.role === 'seeker') return go('/browse');
    if (!requireLogin()) return;
    const u = user();
    if (u.role === 'tenant') { mount(Nav('post') + `<main class="wrap post"><div class="success"><h1>حساب مالك مطلوب</h1><p>نشر الغرف متاح لحسابات الملاك فقط. حسابك الحالي مستأجر — تقدر تنشئ حساب مالك ببريد آخر.</p><div class="row"><a class="btn" href="/register?role=owner">حساب مالك جديد</a><a class="btn ghost" href="/browse">تصفّح الغرف</a></div></div></main>` + Footer()); bindNav(); return; }
    loadingPage();
    let dash; try { dash = await api('/api/owner/dashboard'); } catch (e) { return RS.errorPage(e); }
    const sub = dash.subscription;
    const st = { step: 0, mode: dash.units.length ? 'existing' : 'new', unitId: dash.units[0]?.id || null, g: u.gender || 'm', am: ['مكيف'], traits: ['غير مدخن'], kind: 'room', roomId: null, partners: 1, ownerRoomId: null, photo: false, photoSlot: '', pay: 'mada', busy: false, bills: [], feature: false,
      fields: { city: META.cities[0], bedrooms: 3, bathrooms: 2, total_rent: 5400, photoDate: todayPlus(2) }, rooms: [], result: null };
    const F = mkField(st);
    const steps = ['الشقة والغرف', 'الإعلان', 'النشر'];
    const coveredBySub = (need) => !!(sub.plan && ['active', 'expiring'].includes(sub.status) && sub.used + need <= sub.roomLimit);
    const unit = () => dash.units.find((x) => x.id === st.unitId);
    const ensureRooms = () => { const n = Math.max(1, Math.min(12, +st.fields.bedrooms || 1)); while (st.rooms.length < n) st.rooms.push({ name: `غرفة ${st.rooms.length + 1}`, room_type: st.rooms.length === 0 ? 'غرفة ماستر' : 'غرفة مفردة', share: 0, private_bath: st.rooms.length === 0 }); st.rooms.length = n; };
    const evenSplit = () => { ensureRooms(); const total = +st.fields.total_rent || 0, n = st.rooms.length; const base = Math.floor(total / n); st.rooms.forEach((rm, i) => (rm.share = base)); st.rooms[0].share += total - base * n; };
    const sharesSum = () => st.rooms.reduce((s, rm) => s + (+rm.share || 0), 0);
    if (st.mode === 'new') evenSplit();

    const body = () => {
      if (st.step === 0) {
        if (st.mode === 'existing') return `
          <h2>اختر الشقة</h2><p class="muted">تقدر تنشر غرفة من شقة موجودة أو تضيف شقة جديدة.</p>
          <div class="room-pick" data-units>${dash.units.map((x) => `<button type="button" class="pm ${st.unitId === x.id ? 'on' : ''}" data-v="${x.id}"><span><span class="radio"></span> <b>${esc(x.title)}</b> <small>${esc(x.district)}، ${esc(x.city)} · ${fmt(x.bedrooms)} غرف / ${fmt(x.bathrooms)} حمام</small></span><span><b>${fmt(x.total_rent)} ر.س</b> <small>إجمالي</small></span></button>`).join('')}</div>
          <button type="button" class="btn ghost" id="new-unit">${icon('plus', 16)}إضافة شقة جديدة</button>`;
        return `
          <h2>تفاصيل الشقة</h2><p class="muted">أدخل الإيجار الإجمالي، ثم وزّعه على الغرف — التوزيع غير المتساوي مسموح (الماستر أغلى مثلاً).</p>
          ${dash.units.length ? '<button type="button" class="btn ghost sm" id="pick-existing">اختيار شقة موجودة بدلاً من ذلك</button>' : ''}
          <div class="fld"><label>القسم</label><div class="seg" data-seg="g"><button type="button" data-v="m" class="${st.g === 'm' ? 'on' : ''}">شباب</button><button type="button" data-v="f" class="${st.g === 'f' ? 'on' : ''}">بنات</button></div></div>
          ${F.inp('title', 'عنوان الشقة', 'placeholder="مثال: شقة الملقا — ٣ غرف" required')}
          <div class="two">${F.sel('city', 'المدينة', META.cities)}${F.inp('district', 'الحي', 'placeholder="مثال: حي الملقا" required')}</div>
          <div class="two">${F.inp('bedrooms', 'عدد الغرف', 'type="number" min="1" max="12" required')}${F.inp('bathrooms', 'عدد الحمامات', 'type="number" min="1" max="8" required')}</div>
          <div class="two">${F.inp('total_rent', 'الإيجار الإجمالي الشهري (ريال)', 'type="number" min="300" inputmode="numeric" required')}${F.inp('size_m2', 'المساحة م² (اختياري)', 'type="number" inputmode="numeric"')}</div>
          <div class="fld"><label>تحديد الموقع على الخريطة <span class="muted">(اختياري — يُظهر إعلانك في البحث بالخريطة وقرب المترو)</span></label>
            <div class="geo-search"><input class="sel-sm" id="u-geo" style="width:100%" placeholder="ابحث عن الحي أو الشارع…" autocomplete="off"><div class="geo-results" id="u-geo-res" style="display:none"></div></div>
            <div id="u-geo-pick" class="src">${st.fields.lat ? `${icon('pin', 14)} ${esc(st.fields.geo_label || '')} (${(+st.fields.lat).toFixed(4)}, ${(+st.fields.lng).toFixed(4)})` : 'لم يُحدَّد موقع — لن يظهر الإعلان على الخريطة'}</div></div>
          <div class="fld"><label>حصص الغرف من الإيجار</label>
            <div class="share-split" id="shares">${st.rooms.map((rm, i) => `<div class="share-row"><div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center"><input class="sel-sm" data-rn="${i}" value="${esc(rm.name)}" placeholder="اسم الغرفة"><select class="sel-sm" data-rt="${i}">${META.roomTypes.map((t) => `<option ${rm.room_type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><label class="chip" style="display:flex;gap:6px;align-items:center;font-size:12px"><input type="checkbox" data-rb="${i}" ${rm.private_bath ? 'checked' : ''}> حمام خاص</label></div><input class="sel-sm" type="number" data-rs="${i}" value="${rm.share}" min="0"></div>`).join('')}
            <div class="share-total ${sharesSum() === +st.fields.total_rent ? 'ok' : 'bad'}"><span>المجموع</span><b>${fmt(sharesSum())} / ${fmt(st.fields.total_rent)} ر.س ${sharesSum() === +st.fields.total_rent ? '✓' : '— يجب أن يساوي الإيجار الإجمالي'}</b></div>
            <button type="button" class="btn ghost sm" id="even-split">توزيع متساوٍ</button></div></div>
          <div class="fld"><label>المميزات</label>${chips(META.amenities, st.am, 'am')}</div>
          ${F.ta('about', 'عن السكن', 'عرّف بالسكن والساكنين الحاليين…')}`;
      }
      if (st.step === 1) {
        const un = unit(); const rooms = un ? un.rooms : st.rooms.map((rm, i) => ({ ...rm, id: -(i + 1), status: 'available' }));
        const avail = rooms.filter((x) => x.status === 'available');
        return `
          <h2>ماذا تنشر؟</h2>
          <div class="choice" data-kind><button type="button" class="addon ${st.kind === 'room' ? 'on' : ''}" data-v="room"><span class="chk">${st.kind === 'room' ? icon('check', 14) : ''}</span><span class="addon-t"><b>غرفة واحدة في شقة مشتركة</b><small>تحسب غرفة واحدة من باقتك. مناسب لما يكون باقي الشقة مسكون.</small></span></button><button type="button" class="addon ${st.kind === 'apartment' ? 'on' : ''}" data-v="apartment"><span class="chk">${st.kind === 'apartment' ? icon('check', 14) : ''}</span><span class="addon-t"><b>شقة كاملة — أبحث عن شركاء</b><small>تحدّد عدد الشركاء المطلوبين؛ كل شريك يحجز غرفة بحصّتها. تحسب بعدد الشركاء من باقتك.</small></span></button></div>
          ${st.kind === 'room' ? `<div class="fld"><label>الغرفة المعروضة</label><div class="room-pick" data-rooms>${rooms.map((rm) => `<button type="button" class="pm ${st.roomId === rm.id ? 'on' : ''}" data-v="${rm.id}" ${rm.status !== 'available' ? 'disabled' : ''}><span><span class="radio"></span> <b>${esc(rm.name)}</b> <small>${esc(rm.room_type)}${rm.private_bath ? ' · حمام خاص' : ''}</small></span><span><b>${fmt(rm.share)} ر.س</b> ${rm.status !== 'available' ? Status(rm.status) : ''}</span></button>`).join('')}</div>${!avail.length ? '<div class="alert warn">كل الغرف محجوزة أو مؤجرة — غيّر حالة غرفة من لوحة المالك أولاً.</div>' : ''}</div>`
          : `<div class="two"><div class="fld"><label>عدد الشركاء المطلوبين</label><select name="partners" id="partners-sel">${avail.map((_, i) => `<option value="${i + 1}" ${st.partners === i + 1 ? 'selected' : ''}>${fmt(i + 1)}</option>`).join('')}</select></div><div class="fld"><label>هل ستسكن معهم؟</label><select id="owner-room"><option value="">لا — الشقة كلها للشركاء</option>${avail.map((rm) => `<option value="${rm.id}" ${st.ownerRoomId === rm.id ? 'selected' : ''}>نعم، في ${esc(rm.name)}</option>`).join('')}</select></div></div>
             <div class="inline-note">${icon('bulb', 18)}<span>الأماكن المتبقية تظهر للباحثين وتتحدّث تلقائياً. عند اكتمال الشركاء يتحوّل الإعلان إلى «مكتمل» ويختفي من نتائج المتاح.</span></div>`}
          <div class="fld"><label>المواصفات المطلوبة في الشريك</label>${chips(META.traits, st.traits, 'traits')}</div>
          <div class="two">${F.inp('age_from', 'العمر من', 'type="number" min="16" max="90" placeholder="22"')}${F.inp('age_to', 'إلى', 'type="number" min="16" max="90" placeholder="35"')}</div>
          ${F.inp('available_from', 'متاحة من تاريخ', `type="date" min="${todayPlus(0)}"`)}
          <div class="two">${F.sel('min_months', 'أقل مدة سكن', [['', 'بدون حد أدنى'], ['3', '٣ أشهر'], ['6', '٦ أشهر'], ['12', 'سنة']])}<div class="fld"><label>الفواتير المشمولة في الإيجار</label>${chips(META.bills || [], st.bills, 'bills')}</div></div>
          <div class="fld"><label>الصور والفيديو</label><div class="choice"><button type="button" class="addon on" disabled><span class="chk">${icon('check', 14)}</span><span class="addon-t"><b>أرفع صوري بنفسي</b><small>حتى ١٥ صورة، وفيديو للشقة من لوحة المالك.</small></span><span class="addon-p">مجاناً</span></button><button type="button" class="addon soon" disabled aria-disabled="true"><span class="chk"></span><span class="addon-t"><b>تصوير احترافي من رينت شير</b><small>الخدمة متوقفة مؤقتاً.</small></span><span class="addon-p"><span class="soon-pill">قريباً</span></span></button></div>
          ${un ? `<div id="post-uploader" style="margin-top:8px"></div>` : `<div class="inline-note" style="margin-top:8px">${icon('camera', 18)}<span>بعد حفظ الشقة في الخطوة الأخيرة تقدر ترفع صورها مباشرة من شاشة النجاح أو من لوحة المالك.</span></div>`}</div>
          <div class="inline-note">${icon('lock', 18)}<span>ما نطلب رقم جوالك ولا نعرضه — طلبات الحجز توصلك في لوحة المالك وتوافق عليها بضغطة.</span></div>`;
      }
      // step 2: publish
      const need = st.kind === 'room' ? 1 : st.partners;
      const covered = coveredBySub(need);
      return `
        <h2>النشر</h2>
        <div class="match-box">
          <div class="match-head"><span>رسوم الإعلان</span><b>${covered ? 'مشمول في اشتراكك' : `${fmt(META.fees.listing)} ر.س`}</b></div>
          <p class="fine">${covered ? `عندك اشتراك «${esc(sub.plan.name)}» ساري — الإعلان ينشر بدون رسوم لين ينتهي الاشتراك.` : META.review ? `ما تدفع شي الحين. فريق المنصة يراجع إعلانك، وبعد الموافقة تدفع ${fmt(META.fees.listing)} ر.س وينتشر ${fmt(META.fees.listing_days)} يوم.` : `يظهر إعلانك ${fmt(META.fees.listing_days)} يوم بعد الدفع.`}</p>
        </div>
        <div class="choice"><button type="button" class="addon ${st.feature ? 'on' : ''}" data-feature><span class="chk">${st.feature ? icon('check', 14) : ''}</span><span class="addon-t"><b>ميّز الإعلان</b><small>يظهر أول النتائج وفي الصفحة الرئيسية ${fmt(META.fees.featured_days)} أيام. ${META.review ? 'تقدر تميّزه من لوحتك بعد ما يتنشر.' : ''}</small></span><span class="addon-p">${fmt(META.fees.featured)} ر.س</span></button></div>`;
    };
    const Success = () => `<main class="wrap post"><div class="success wide"><div class="ok-dot">${icon('check', 30)}</div><h1>${st.result.status === 'active' ? 'تم نشر إعلانك!' : st.result.status === 'pending_review' ? 'إعلانك وصل للمراجعة' : st.result.status === 'awaiting_payment' ? 'إعلانك محفوظ — باقي الدفع' : 'تم حفظ الإعلان كمسودة'}</h1><p>${st.result.status === 'pending_review' ? `فريق المنصة بيراجع الإعلان. أول ما يتوافق عليه يوصلك إشعار، تدفع ${fmt(META.fees.listing)} ر.س من لوحة المالك، وينتشر ${fmt(META.fees.listing_days)} يوم.` : st.result.status === 'active' ? `إعلانك ظاهر الآن في ${st.g === 'f' ? 'قسم البنات' : 'قسم الشباب'} لمدة ${fmt(META.fees.listing_days)} يوم. أول ما يحجز مستأجر يوصلك طلبه في لوحة المالك مع نسبة التطابق وعندك ٤٨ ساعة توافق أو ترفض.` : st.result.status === 'awaiting_payment' ? `ادفع رسوم الإعلان (${fmt(META.fees.listing)} ر.س) من لوحة المالك ← الإعلانات عشان ينتشر.` : 'انشره من لوحة المالك متى ما جهزت.'}</p>${!st.photo ? `<div style="text-align:right;margin-bottom:24px"><h3 class="sub-h" style="margin-top:0">أضف صور الشقة الآن</h3><div id="success-uploader"></div></div>` : ''}<div class="row">${st.result.status === 'awaiting_payment' ? `<button type="button" class="btn" data-pay-listing="${st.result.id}">ادفع ${fmt(META.fees.listing)} ريال وانشر</button>` : ''}<a class="btn ${st.result.status === 'awaiting_payment' ? 'ghost' : ''}" href="/dashboard/listings">لوحة المالك</a>${st.result.id && st.result.status === 'active' ? `<a class="btn ghost" href="/listing/${st.result.id}">عرض الإعلان</a>` : ''}</div></div></main>`;

    const paint = () => {
      if (st.step === 3) { mount(Nav('post') + Success() + Footer()); bindNav(); const u2 = unit(); if (document.getElementById('success-uploader') && u2) Uploader('success-uploader', u2.id, u2.photos || [], u2.rooms || []); window.scrollTo(0, 0); return; }
      const need = st.kind === 'room' ? 1 : st.partners; const covered = coveredBySub(need); const feeNow = META.review ? 0 : (covered ? 0 : META.fees.listing) + (st.feature ? META.fees.featured : 0);
      mount(Nav('post') + `
      <main class="wrap post" id="post-page">
        <div class="post-head"><div><span class="eyebrow">للملاك</span><h1>اعرض غرفتك أو شقتك</h1></div>${Prog(steps, st.step)}</div>
        <div class="post-grid">
          <form class="form" id="post-form" novalidate>${body()}
            <div class="form-nav">${st.step > 0 ? '<button type="button" class="btn ghost" data-nav="prev">السابق</button>' : ''}${st.step < 2 ? '<button type="submit" class="btn">التالي</button>' : `<button type="button" class="btn ghost" id="save-draft" ${st.busy ? 'disabled' : ''}>حفظ كمسودة</button><button type="submit" class="btn" ${st.busy ? 'disabled' : ''}>${st.busy ? 'جارٍ الإرسال…' : covered ? 'انشر الإعلان' : META.review ? 'أرسل الإعلان للمراجعة' : `ادفع ${fmt(META.fees.listing)} ريال وانشر`}</button>`}</div>
          </form>
          <aside class="summary" id="post-summary"><span class="eyebrow">ملخص</span><h3>${st.kind === 'apartment' ? 'إعلان شقة كاملة + شركاء' : 'إعلان غرفة'}</h3>
            <div class="sum-row"><span>القسم</span><b>${(unit() ? unit().gender : st.g) === 'f' ? 'البنات' : 'الشباب'}</b></div>
            <div class="sum-row"><span>الشقة</span><b>${esc(unit() ? unit().title : st.fields.title || '—')}</b></div>
            <div class="sum-row"><span>الإيجار الإجمالي</span><b>${fmt(unit() ? unit().total_rent : st.fields.total_rent)} ر.س</b></div>
            ${st.kind === 'apartment' ? `<div class="sum-row"><span>الشركاء المطلوبون</span><b>${fmt(st.partners)}</b></div>` : ''}
            <div class="sum-row"><span>رسوم الإعلان (${fmt(META.fees.listing_days)} يوم)</span><b>${covered ? 'مشمول في اشتراكك' : fmt(META.fees.listing) + ' ر.س' + (META.review ? ' بعد الموافقة' : '')}</b></div>
            ${st.feature ? `<div class="sum-row"><span>تمييز (${fmt(META.fees.featured_days)} أيام)</span><b>${META.review ? 'بعد النشر' : fmt(META.fees.featured) + ' ر.س'}</b></div>` : ''}
            <div class="tags">${st.traits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
            <div class="sum-total"><span>تدفع الآن</span><b>${fmt(feeNow)} ريال</b></div><p class="fine">بدون عمولة على الإيجار${META.review ? ' · تدفع بعد موافقة الإدارة' : ''}</p></aside>
        </div></main>` + Footer());
      bindNav(); bind(); window.scrollTo(0, 0);
    };

    const submit = async (publish) => {
      st.busy = true; paint();
      try {
        let unitId = st.unitId;
        if (st.mode === 'new') {
          const created = await post('/api/owner/units', { title: st.fields.title, gender: st.g, city: st.fields.city, district: st.fields.district, bedrooms: +st.fields.bedrooms, bathrooms: +st.fields.bathrooms, total_rent: +st.fields.total_rent, size_m2: st.fields.size_m2 ? +st.fields.size_m2 : undefined, amenities: st.am, about: st.fields.about, lat: st.fields.lat ? +st.fields.lat : undefined, lng: st.fields.lng ? +st.fields.lng : undefined, geo_source: st.fields.lat ? 'nominatim' : undefined, rooms: st.rooms.map((rm) => ({ name: rm.name, room_type: rm.room_type, share: +rm.share, private_bath: !!rm.private_bath })) });
          unitId = created.unit.id; dash.units.unshift(created.unit); st.mode = 'existing'; st.unitId = unitId;
          if (st.kind === 'room' && st.roomId < 0) st.roomId = created.unit.rooms[-st.roomId - 1]?.id;
          if (st.ownerRoomId && st.ownerRoomId < 0) st.ownerRoomId = created.unit.rooms[-st.ownerRoomId - 1]?.id;
        }
        const l = await post('/api/owner/listings', { unit_id: unitId, kind: st.kind, room_id: st.roomId, partners_needed: st.partners, owner_room_id: st.ownerRoomId || undefined, traits: st.traits, age_from: st.fields.age_from ? +st.fields.age_from : undefined, age_to: st.fields.age_to ? +st.fields.age_to : undefined, available_from: st.fields.available_from || undefined, min_months: st.fields.min_months ? +st.fields.min_months : undefined, bills: st.bills, publish });
        st.result = l;
        if (publish && l.status === 'awaiting_payment') {
          const paid = await RS.payFor(l.id, 'listing');
          if (paid) st.result.status = paid.listing_status;
        }
        if (publish && st.feature && st.result.status === 'active') { const f = await RS.payFor(l.id, 'featured'); RS.afterPayToast(f, 'featured'); }
        st.step = 3;
      } catch (e) {
        toast(errMsg(e), 'err');

      }
      st.busy = false; paint();
    };

    const bind = () => {
      const form = document.getElementById('post-form');
      const up = document.getElementById('post-uploader'); if (up && unit()) Uploader('post-uploader', unit().id, unit().photos || [], unit().rooms || [], (list) => { unit().photos = list; });
      const ne = document.getElementById('new-unit'); if (ne) ne.addEventListener('click', () => { st.mode = 'new'; st.unitId = null; st.roomId = null; evenSplit(); paint(); });
      const pe = document.getElementById('pick-existing'); if (pe) pe.addEventListener('click', () => { captureFields(st); st.mode = 'existing'; st.unitId = dash.units[0].id; paint(); });
      const ev = document.getElementById('even-split'); if (ev) ev.addEventListener('click', () => { captureFields(st); evenSplit(); paint(); });
      const sd = document.getElementById('save-draft'); if (sd) sd.addEventListener('click', () => submit(false));
      const ps = document.getElementById('partners-sel'); if (ps) ps.addEventListener('change', (e) => { st.partners = +e.target.value; paint(); });
      const orr = document.getElementById('owner-room'); if (orr) orr.addEventListener('change', (e) => { st.ownerRoomId = e.target.value ? +e.target.value : null; });
      form.addEventListener('click', (e) => {
        const un = e.target.closest('[data-units] .pm'); if (un) { st.unitId = +un.dataset.v; st.roomId = null; paint(); return; }
        const segB = e.target.closest('[data-seg] button'); if (segB) { st.g = segB.dataset.v; captureFields(st); paint(); return; }
        const chip = e.target.closest('[data-chips] .chip'); if (chip) { const key = chip.closest('[data-chips]').dataset.chips, v = chip.dataset.v; st[key] = st[key].includes(v) ? st[key].filter((x) => x !== v) : [...st[key], v]; captureFields(st); paint(); return; }
        const kd = e.target.closest('[data-kind] .addon'); if (kd) { st.kind = kd.dataset.v; captureFields(st); paint(); return; }
        const rm = e.target.closest('[data-rooms] .pm'); if (rm && !rm.disabled) { st.roomId = +rm.dataset.v; captureFields(st); paint(); return; }
        const ft = e.target.closest('[data-feature]'); if (ft) { st.feature = !st.feature; paint(); return; }
        const slot = e.target.closest('[data-slots] .chip'); if (slot) { st.photoSlot = slot.dataset.v; captureFields(st); paint(); return; }
        const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paint(); return; }
        if (e.target.closest('[data-nav="prev"]')) { captureFields(st); st.step--; paint(); }
      });
      form.addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.rs !== undefined) { st.rooms[+t.dataset.rs].share = +t.value || 0; const tot = form.querySelector('.share-total'); const ok = sharesSum() === +st.fields.total_rent; tot.className = 'share-total ' + (ok ? 'ok' : 'bad'); tot.querySelector('b').textContent = `${fmt(sharesSum())} / ${fmt(st.fields.total_rent)} ر.س ${ok ? '✓' : '— يجب أن يساوي الإيجار الإجمالي'}`; }
        if (t.dataset.rn !== undefined) st.rooms[+t.dataset.rn].name = t.value;
      });
      form.addEventListener('change', (e) => {
        const t = e.target; captureFields(st);
        if (t.dataset.rt !== undefined) st.rooms[+t.dataset.rt].room_type = t.value;
        if (t.dataset.rb !== undefined) st.rooms[+t.dataset.rb].private_bath = t.checked;
        if (t.name === 'bedrooms' || t.name === 'total_rent') { evenSplit(); paint(); }
      });
      // geocode for unit location
      const g = document.getElementById('u-geo');
      if (g) { let tm; g.addEventListener('input', () => { clearTimeout(tm); const v = g.value.trim(), box = document.getElementById('u-geo-res'); if (v.length < 3) { box.style.display = 'none'; return; } tm = setTimeout(async () => { box.style.display = 'block'; box.innerHTML = '<button disabled>جارٍ البحث…</button>'; try { const d = await api(`/api/geo/search?q=${encodeURIComponent(v)}&city=${encodeURIComponent(form.city.value)}`); box.innerHTML = d.results.length ? d.results.map((x, i) => `<button type="button" data-i="${i}">${esc(x.name)}</button>`).join('') : '<button disabled>لا توجد نتائج</button>'; box.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const x = d.results[+b.dataset.i]; captureFields(st); st.fields.lat = x.lat; st.fields.lng = x.lng; st.fields.geo_label = x.name.split(',').slice(0, 2).join('،'); box.style.display = 'none'; paint(); })); } catch { box.innerHTML = '<button disabled>خدمة البحث غير متاحة</button>'; } }, 450); }); }
      form.addEventListener('submit', (e) => {
        e.preventDefault(); captureFields(st);
        if (st.step === 0) {
          if (st.mode === 'new') { if (!requireFields(['title', 'district', 'bedrooms', 'bathrooms', 'total_rent'])) return; if (sharesSum() !== +st.fields.total_rent) return toast('مجموع حصص الغرف يجب أن يساوي الإيجار الإجمالي', 'err'); }
          else if (!st.unitId) return toast('اختر شقة', 'err');
          st.step = 1; paint(); return;
        }
        if (st.step === 1) {
          if (st.kind === 'room' && !st.roomId) return toast('اختر الغرفة المعروضة', 'err');

          st.step = 2; paint(); return;
        }
        if (!st.busy) submit(true);
      });
    };
    paint();
  });

  // ---------- OWNER DASHBOARD ----------
  route('/dashboard', (r) => go('/dashboard/overview'));
  route('/dashboard/:tab', async (r) => {
    if (!requireRole('owner')) return;
    loadingPage();
    let d; try { d = await api('/api/owner/dashboard'); } catch (e) { return RS.errorPage(e); }
    const tab = ['overview', 'units', 'listings', 'bookings', 'subscription'].includes(r.tab) ? r.tab : 'overview';
    const live = d.listings.filter((l) => ['active', 'full'].includes(l.status));
    const legacy = !!(d.subscription.plan && ['active', 'expiring'].includes(d.subscription.status));
    const unpaid = d.listings.filter((l) => ['awaiting_payment', 'expired'].includes(l.status));
    const waAd = (l) => { const u = unitOf(l.unit_id) || {}; const rm = roomOf(l.room_id) || {}; return `${l.kind === 'apartment' ? `شقة كاملة تبحث عن ${l.partners_needed} شركاء` : `${rm.room_type || 'غرفة'} للإيجار`} — ${u.district || ''}، ${u.city || ''}\n${u.gender === 'f' ? 'للبنات' : 'للشباب'} · ${l.kind === 'apartment' ? `من ${Math.min(...(u.rooms || []).map((x) => x.share))}` : rm.share} ر.س شهرياً${l.min_months ? ` · أقل مدة ${l.min_months} أشهر` : ''}\nالتفاصيل والحجز: ${location.origin}/listing/${l.id}`; };
    const period = (l) => l.paid_until && ['active', 'full', 'paused', 'pending_review'].includes(l.status) ? `<div class="muted">باقي ${fmt(RS.daysLeft(l.paid_until))} يوم${l.featured ? ` · ${icon('star', 12, 'fill')} مميّز ${fmt(RS.daysLeft(l.featured_until))} أيام` : ''}</div>` : '';
    const sub = d.subscription;
    const pendingN = d.bookings.filter((b) => b.status === 'pending_owner').length;
    const listingOf = (id) => d.listings.find((l) => l.id === id);
    const unitOf = (id) => d.units.find((u) => u.id === id);
    const roomOf = (id) => { for (const u of d.units) { const rm = u.rooms.find((x) => x.id === id); if (rm) return rm; } return null; };
    const kindLabel = (l) => l.kind === 'apartment' ? `شقة كاملة · ${fmt(l.partners_needed)} شركاء` : `غرفة · ${esc((roomOf(l.room_id) || {}).name || '')}`;

    const tabs = {
      overview: () => `
        ${(() => { const t = d.tasks || {}; const items = [];
          (t.pending || []).forEach((b) => { const left = Math.max(0, Date.parse(b.deadline) - Date.now()); const h = Math.floor(left / 36e5), m = Math.floor((left % 36e5) / 6e4); items.push(`<li class="task hot"><span class="t-ic">${icon('hourglass')}</span><div><b>طلب حجز من ${esc(b.tenant)} · تطابق ${fmt(b.match)}٪</b><small data-deadline="${esc(b.deadline)}">باقي ${fmt(h)} س ${fmt(m)} د على المهلة</small></div><a class="btn sm" href="/dashboard/bookings">قرّر الآن</a></li>`); });
          if (t.unanswered) items.push(`<li class="task"><span class="t-ic">${icon('mail')}</span><div><b>${fmt(t.unanswered)} محادثة بانتظار ردك</b><small>سرعة الرد ترفع درجة التزامك الظاهرة للمستأجرين</small></div><a class="btn sm ghost" href="/messages">افتح الرسائل</a></li>`);
          if (t.idle_rooms) items.push(`<li class="task"><span class="t-ic">${icon('door')}</span><div><b>${fmt(t.idle_rooms)} غرفة متاحة غير منشورة</b><small>انشرها لتبدأ باستقبال الطلبات</small></div><a class="btn sm ghost" href="/post/owner">انشر</a></li>`);
          if (t.stale_rooms) items.push(`<li class="task"><span class="t-ic">${icon('trend')}</span><div><b>${fmt(t.stale_rooms)} غرفة منشورة منذ أكثر من ٣ أسابيع بلا حجز</b><small>جرّب تحسين الصور أو مراجعة الحصة</small></div><a class="btn sm ghost" href="/dashboard/listings">راجع</a></li>`);
          if (t.sub_expiring) items.push(`<li class="task hot"><span class="t-ic">${icon('alert')}</span><div><b>${t.sub_expiring === 'expired' ? 'انتهى اشتراكك' : 'اشتراكك قرب الانتهاء'}</b><small>جدّده لتبقى إعلاناتك ظاهرة</small></div><a class="btn sm" href="/plans">تجديد</a></li>`);
          if (t.missing_photos) items.push(`<li class="task"><span class="t-ic">${icon('camera')}</span><div><b>${fmt(t.missing_photos)} شقة بدون صور</b><small>الإعلانات المصوّرة تجذب حجوزات أكثر</small></div><a class="btn sm ghost" href="/dashboard/units">أضف صوراً</a></li>`);
          if (t.missing_rules) items.push(`<li class="task"><span class="t-ic">${icon('clipboard')}</span><div><b>${fmt(t.missing_rules)} شقة بدون قواعد سكن</b><small>قواعد واضحة يوافق عليها المستأجر قبل الدفع تمنع الخلافات</small></div><a class="btn sm ghost" href="/dashboard/units">أضف القواعد</a></li>`);
          return `<div class="panel tasks" id="owner-tasks"><div class="panel-head"><h3>مهامك اليوم</h3><span class="muted">${items.length ? fmt(items.length) + ' مهمة' : 'كل شيء منجز ✓'}</span></div>${items.length ? `<ul class="task-list">${items.join('')}</ul>` : '<p class="muted">لا توجد مهام عاجلة. تابع الرسائل والمشاهدات أدناه.</p>'}</div>`; })()}
        <div class="kpis"><div class="kpi"><small>المشاهدات</small><b>${fmt(d.stats.views)}</b></div><div class="kpi"><small>الاستفسارات</small><b>${fmt(d.stats.inquiries)}</b></div><div class="kpi"><small>طلبات بانتظارك</small><b style="color:${pendingN ? 'var(--coralT)' : 'inherit'}">${fmt(pendingN)}</b></div><div class="kpi"><small>حجوزات مقبولة</small><b>${fmt(d.stats.approved)}</b></div></div>
        <div class="panel"><div class="panel-head"><h3>إعلاناتك</h3><span class="muted">${fmt(live.length)} منشور</span></div>
          <p class="muted">كل إعلان ${fmt(META.fees.listing)} ر.س لمدة ${fmt(META.fees.listing_days)} يوم، والتمييز ${fmt(META.fees.featured)} ر.س لمدة ${fmt(META.fees.featured_days)} أيام.${legacy ? ` اشتراكك «${esc(sub.plan.name)}» يغطي ${fmt(sub.roomLimit)} غرف بدون رسوم لين ${fmtDate(sub.sub.ends_at.slice(0, 10))}.` : ''}</p>
          ${unpaid.length ? `<div class="alert warn">${icon('alert', 18)}<span>${fmt(unpaid.length)} إعلان ${unpaid.some((l) => l.status === 'expired') ? 'انتهت مدته أو ' : ''}بانتظار الدفع — <a class="link" href="/dashboard/listings">ادفع وانشر</a></span></div>` : ''}
          <div class="actions"><a class="btn sm" href="/post/owner">${icon('plus', 16)}إعلان جديد</a><a class="btn ghost sm" href="/plans">الأسعار</a></div></div>
        <div class="panel"><div class="panel-head"><h3>حالة الغرف</h3><span class="muted">${fmt(d.stats.rooms_available)} متاحة · ${fmt(d.stats.rooms_reserved)} محجوزة · ${fmt(d.stats.rooms_rented)} مؤجرة</span></div>${d.units.length ? d.units.map((u) => `<div class="unit-card"><div class="unit-head"><div><h4>${esc(u.title)}</h4><div class="muted">${esc(u.district)}، ${esc(u.city)} · ${fmt(u.bedrooms)} غرف / ${fmt(u.bathrooms)} حمام · إجمالي ${fmt(u.total_rent)} ر.س</div></div><a class="link" href="/dashboard/units">إدارة</a></div>${u.rooms.map((rm) => `<div class="room-row"><div><b>${esc(rm.name)}</b> <span class="muted">${esc(rm.room_type)} · ${fmt(rm.share)} ر.س</span></div>${Status(rm.status)}<select class="sel-sm" data-room="${rm.id}"><option value="available" ${rm.status === 'available' ? 'selected' : ''}>متاحة</option><option value="reserved" ${rm.status === 'reserved' ? 'selected' : ''}>محجوزة</option><option value="rented" ${rm.status === 'rented' ? 'selected' : ''}>مؤجرة</option></select></div>`).join('')}</div>`).join('') : '<div class="empty"><h3>ما أضفت شقة بعد</h3><a class="btn" href="/post/owner">أضف شقتك الأولى</a></div>'}</div>
        ${d.inquiries.length ? `<div class="panel"><h3>آخر الاستفسارات</h3>${d.inquiries.slice(0, 5).map((i) => `<div class="room-row" style="grid-template-columns:1fr auto"><div><b style="font-size:14px">${esc(i.from_name || 'مستأجر')}</b> <span class="muted">عن ${esc((listingOf(i.listing_id) ? kindLabel(listingOf(i.listing_id)) : 'إعلان'))}</span><div>${esc(i.message)}</div></div><span class="muted">${fmtDT(i.created_at)}</span></div>`).join('')}<a class="link" href="/messages">كل الرسائل والردود</a></div>` : ''}`,
      units: () => `
        <div class="panel"><div class="panel-head"><h3>الوحدات والغرف</h3><a class="btn sm" href="/post/owner">${icon('plus', 16)}إضافة شقة</a></div>
        ${d.units.length ? d.units.map((u) => `<div class="unit-card" data-unit="${u.id}"><div class="unit-head"><div><h4>${esc(u.title)}</h4><div class="muted">${esc(u.district)}، ${esc(u.city)} · ${u.gender === 'f' ? 'بنات' : 'شباب'} · ${fmt(u.bedrooms)} غرف / ${fmt(u.bathrooms)} حمام${u.lat ? ' · على الخريطة' : ' · بدون موقع'}${u.pro_photos ? ' · تصوير رينت شير' : ''}</div></div><div class="price"><b>${fmt(u.total_rent)}</b><small>ر.س إجمالي</small></div></div>
          <div class="share-split">${u.rooms.map((rm) => `<div class="room-row" style="grid-template-columns:1fr auto auto auto"><div><b>${esc(rm.name)}</b> <span class="muted">${esc(rm.room_type)}${rm.private_bath ? ' · حمام خاص' : ''}</span></div><input class="sel-sm" type="number" style="width:100px" data-share="${rm.id}" value="${rm.share}"> ${Status(rm.status)}<select class="sel-sm" data-room="${rm.id}"><option value="available" ${rm.status === 'available' ? 'selected' : ''}>متاحة</option><option value="reserved" ${rm.status === 'reserved' ? 'selected' : ''}>محجوزة</option><option value="rented" ${rm.status === 'rented' ? 'selected' : ''}>مؤجرة</option></select></div>`).join('')}
          <div class="share-total ok" id="tot-${u.id}"><span>مجموع الحصص</span><b>${fmt(u.rooms.reduce((s, x) => s + x.share, 0))} / ${fmt(u.total_rent)} ر.س</b></div><div class="actions"><button class="btn sm ghost" data-save-shares="${u.id}">حفظ توزيع الحصص</button></div></div>
          <div><h5 style="font-size:14px;font-weight:600;margin-bottom:8px">الصور (${fmt(u.photos.length)})</h5><div id="up-${u.id}"></div></div>
          <div class="video-edit"><h5 style="font-size:14px;font-weight:600;margin-bottom:8px">فيديو الشقة <span class="muted" style="font-weight:400">(واحد · حتى ${fmt(META.max_video_mb || 25)} ميجابايت)</span></h5>${u.video ? `<video src="${esc(u.video.url)}" controls preload="metadata" playsinline class="vid-prev"></video><div class="actions"><button type="button" class="btn sm ghost" data-del-video="${u.id}">حذف الفيديو</button></div>` : `<label class="drop">${icon('camera', 24)}<b>ارفع فيديو جولة في الشقة</b><span class="muted">MP4 · MOV · WebM</span><input type="file" accept="video/*" hidden data-video="${u.id}"></label>`}</div>
          <div class="rules-edit" data-rules-unit="${u.id}"><h5 style="font-size:14px;font-weight:600;margin-bottom:8px">قواعد الشقة <span class="muted" style="font-weight:400">(يوافق عليها المستأجر قبل الدفع)</span></h5>
            <div class="chips">${['ممنوع التدخين داخل الشقة', 'هدوء بعد ١١ مساءً', 'بدون ضيوف مبيت', 'تنظيف المطبخ بالتناوب', 'الفواتير تُقسَّم بالتساوي', 'ممنوع الحيوانات الأليفة', 'إشعار شهر قبل المغادرة'].map((r) => `<button type="button" class="chip ${(u.house_rules || []).includes(r) ? 'on' : ''}" data-rule="${esc(r)}">${esc(r)}</button>`).join('')}</div>
            <div class="wp-row" style="margin-top:8px"><input class="sel-sm" placeholder="قاعدة مخصصة…" data-rule-custom="${u.id}" maxlength="80"><button type="button" class="btn sm ghost" data-rule-add="${u.id}">إضافة</button></div>
            <div class="tags" data-rules-list="${u.id}" style="margin-top:8px">${(u.house_rules || []).map((r) => `<span class="tag">${esc(r)} <button type="button" class="x" data-rule-del="${esc(r)}" aria-label="حذف">${icon('x', 12)}</button></span>`).join('')}</div>
            <button type="button" class="btn sm" data-save-rules="${u.id}" style="margin-top:8px">حفظ القواعد</button></div></div>`).join('') : '<div class="empty"><h3>ما أضفت شقة بعد</h3><a class="btn" href="/post/owner">أضف شقتك الأولى</a></div>'}</div>`,
      listings: () => `
        <div class="panel"><div class="panel-head"><h3>الإعلانات</h3><div class="actions"><a class="btn sm" href="/post/owner">${icon('plus', 16)}إعلان جديد</a></div></div>
        ${d.listings.length ? `<table class="tbl"><thead><tr><th>الإعلان</th><th>النوع</th><th>الحالة</th><th>الشركاء</th><th>مشاهدات</th><th>استفسارات</th><th>إجراء</th></tr></thead><tbody>${d.listings.map((l) => { const u = unitOf(l.unit_id) || {}; return `<tr><td><b>${esc(u.title || '')}</b><div class="muted">${esc(u.district || '')}، ${esc(u.city || '')}</div></td><td>${kindLabel(l)}</td><td>${Status(l.status)}${period(l)}${l.status === 'rejected' && l.reject_reason ? `<div class="muted">${esc(l.reject_reason)}</div>` : ''}</td><td>${l.kind === 'apartment' ? `${fmt(l.partners_joined)} / ${fmt(l.partners_needed)}` : '—'}</td><td>${fmt(l.views)}</td><td>${fmt(l.inquiries)}</td><td><div class="actions">${['active', 'full'].includes(l.status) ? `<a class="btn sm ghost" href="/listing/${l.id}">عرض</a>${l.status === 'active' ? `<button class="btn sm ${l.featured ? 'ghost' : ''}" data-pay-listing="${l.id}" data-kind="featured">${icon('star', 14)}${l.featured ? 'مدّد التمييز' : `ميّز · ${fmt(META.fees.featured)} ر.س`}</button>` : ''}<button class="btn sm ghost" data-wa-ad="${esc(waAd(l))}">${icon('message', 14)}إعلان واتساب</button><button class="btn sm ghost" data-ls="${l.id}" data-st="paused">إيقاف</button>` : l.status === 'pending_review' ? `<button class="btn sm ghost" data-ls="${l.id}" data-st="draft">سحب الطلب</button>` : !l.paid || l.status === 'expired' ? `<button class="btn sm" data-pay-listing="${l.id}">${l.status === 'expired' ? 'جدّد' : 'ادفع وانشر'} · ${fmt(META.fees.listing)} ر.س</button>` : `<button class="btn sm" data-ls="${l.id}" data-st="active">${l.status === 'rejected' ? 'إعادة الإرسال' : 'نشر'}</button>`}${l.status !== 'archived' ? `<button class="btn sm ghost" data-ls="${l.id}" data-st="archived">أرشفة</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table><p class="fine">${icon('bulb', 14)} لما تُؤجَّر غرفة: غيّر حالتها إلى «مؤجرة» ويصير الإعلان مكتملاً تلقائياً. الإيقاف ما يوقف عدّاد الـ${fmt(META.fees.listing_days)} يوم.</p>` : '<div class="empty"><h3>ما عندك إعلانات</h3><a class="btn" href="/post/owner">أنشئ إعلانك الأول</a></div>'}</div>`,
      bookings: () => `
        <div class="panel"><div class="panel-head"><h3>طلبات الحجز</h3><span class="muted">${fmt(pendingN)} بانتظار قرارك</span></div>
        ${d.bookings.length ? `<div style="display:grid;gap:12px">${d.bookings.map((b) => `<div class="booking-card ${b.status === 'pending_owner' ? 'pending' : ''}"><div class="panel-head"><div class="who"><div class="av">${esc(b.tenant_name[0])}</div><div><b>${esc(b.tenant_name)}، ${fmt(b.tenant_age)}</b><div class="muted">${esc(b.tenant_job || '')} · تطابق <b class="accent">${fmt(b.match_pct)}٪</b></div></div></div>${Status(b.status)}</div>
          <div class="muted">${esc(b.room_name || '')} · ${esc(b.district)} · الانتقال ${fmtDate(b.move_date)}${b.duration_months ? ` · ${fmt(b.duration_months)} أشهر` : ''} · الحصّة ${fmt(b.share)} ر.س/شهر · الطلب ${esc(b.ref)}</div>
          ${b.tenant_traits.length ? `<div class="tags">${b.tenant_traits.map((t) => `<span class="tag strong">${icon('check', 14)}${esc(t)}</span>`).join('')}</div>` : ''}${b.note ? `<div class="inline-note">${icon('message', 18)}<span>${esc(b.note)}</span></div>` : ''}
          ${b.status === 'pending_owner' ? `<div class="deadline">${icon('hourglass', 16)}<span>قرارك قبل ${fmtDT(b.owner_deadline)} — وإلا يُلغى الطلب وتُرجع العمولة للمستأجر</span></div><div class="actions"><button class="btn sm" data-decide="${b.id}" data-v="approve">${icon('check', 16)}قبول الشريك</button><button class="btn sm ghost" data-decide="${b.id}" data-v="decline">رفض</button><button class="btn sm ghost" data-msg-booking="${b.id}">${icon('message', 16)}راسل المستأجر</button></div>` : b.status === 'approved' ? `<div class="alert info">تم القبول — اتفق مع المستأجر على موعد الاستلام داخل الموقع؛ يدفع لك حصّته مباشرة.</div><div class="actions">${RS.MovedInBtn(b)}<button class="btn sm ghost" data-msg-booking="${b.id}">${icon('message', 16)}راسل المستأجر</button></div>` : ''}${RS.ReviewBox(b, 'owner')}</div>`).join('')}</div>` : '<div class="empty"><h3>ما وصلتك طلبات حجز بعد</h3><p>تأكد أن إعلاناتك منشورة ومحدّدة الموقع لتظهر على الخريطة.</p></div>'}</div>`,
      subscription: () => `
        <div class="panel"><div class="panel-head"><h3>الاشتراك</h3>${SubBadge(sub)}</div>
          ${sub.plan ? `<div class="sum-row" style="color:inherit"><span>الباقة</span><b>${esc(sub.plan.name)} · ${sub.sub.period === 'year' ? 'سنوي' : 'شهري'}</b></div><div class="sum-row" style="color:inherit"><span>${sub.status === 'expired' ? 'انتهى في' : 'ينتهي في'}</span><b>${fmtDate(sub.sub.ends_at.slice(0, 10))}</b></div>${sub.roomLimit ? Usage(sub) : ''}` : '<div class="alert warn">لا يوجد اشتراك. اختر باقة لبدء النشر.</div>'}
          <div class="actions"><a class="btn sm" href="/plans">${sub.status === 'expired' || sub.status === 'none' ? 'اختر باقة' : 'ترقية / تجديد'}</a>${sub.status === 'active' || sub.status === 'expiring' ? '<button class="btn sm ghost" id="cancel-renew">إيقاف التجديد</button>' : ''}</div>
          <p class="fine">الدفع الفعلي يتم عبر بوابة الدفع بعد ربطها والتحقق من نتيجة العملية${META.payment_mode === 'sandbox' ? ' — الوضع الحالي تجريبي' : ''}.</p></div>
        ${d.photo_jobs.length ? `<div class="panel"><h3>جلسات التصوير</h3><table class="tbl"><thead><tr><th>الموعد</th><th>الفترة</th><th>الشقة</th><th>الحالة</th></tr></thead><tbody>${d.photo_jobs.map((j) => `<tr><td>${fmtDate(j.scheduled_date)}</td><td>${esc(j.slot)}</td><td>${esc((unitOf(j.unit_id) || {}).title || j.district || '—')}</td><td>${Status(j.status)}</td></tr>`).join('')}</tbody></table></div>` : ''}`,
    };
    mount(Nav('dashboard') + `
    <main class="wrap dash" id="owner-dashboard">
      <div class="sect-head dash-head"><div><span class="eyebrow">لوحة المالك</span><h2>أهلاً ${esc(user().name)}${user().verified ? ' ' + Verified() : ''}</h2></div><a class="btn sm" href="/post/owner">${icon('plus', 16)}إعلان جديد</a></div>
      <nav class="dash-nav" aria-label="أقسام اللوحة">
        <a href="/dashboard/overview" class="${tab === 'overview' ? 'on" aria-current="page' : ''}">نظرة عامة</a>
        <a href="/dashboard/units" class="${tab === 'units' ? 'on" aria-current="page' : ''}">الوحدات والغرف <span class="cnt">${fmt(d.units.length)}</span></a>
        <a href="/dashboard/listings" class="${tab === 'listings' ? 'on" aria-current="page' : ''}">الإعلانات <span class="cnt">${fmt(d.listings.filter((l) => ['active', 'full'].includes(l.status)).length)}</span></a>
        <a href="/dashboard/bookings" class="${tab === 'bookings' ? 'on" aria-current="page' : ''}">طلبات الحجز ${pendingN ? `<span class="cnt hot">${fmt(pendingN)}</span>` : ''}</a>
        ${sub.plan || tab === 'subscription' ? `<a href="/dashboard/subscription" class="${tab === 'subscription' ? 'on" aria-current="page' : ''}">الاشتراك</a>` : ''}
      </nav>
      <section>${tabs[tab]()}</section>
    </main>` + Footer());
    bindNav();
    const reload = () => RS.render();
    if (tab === 'units') d.units.forEach((u) => Uploader('up-' + u.id, u.id, u.photos, u.rooms));
    document.querySelectorAll('[data-video]').forEach((inp) => inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      if (f.size > (META.max_video_mb || 25) * 1024 * 1024) return toast(`الحد الأقصى للفيديو ${fmt(META.max_video_mb || 25)} ميجابايت`, 'err');
      const lab = inp.closest('.drop'); lab.querySelector('b').textContent = 'جارٍ رفع الفيديو…';
      const fd = new FormData(); fd.append('video', f, f.name);
      try { await api(`/api/owner/units/${inp.dataset.video}/video`, { method: 'POST', body: fd }); toast('تم رفع الفيديو', 'ok'); reload(); } catch (err) { toast(errMsg(err), 'err'); lab.querySelector('b').textContent = 'ارفع فيديو جولة في الشقة'; }
    }));
    document.querySelectorAll('[data-del-video]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('حذف الفيديو؟')) return; try { await api(`/api/owner/units/${b.dataset.delVideo}/video`, { method: 'DELETE' }); toast('تم حذف الفيديو', 'ok'); reload(); } catch (err) { toast(errMsg(err), 'err'); } }));
    document.querySelectorAll('[data-room]').forEach((s) => s.addEventListener('change', async (e) => { try { await post(`/api/owner/rooms/${s.dataset.room}`, { status: e.target.value }, 'PATCH'); toast('تم تحديث حالة الغرفة', 'ok'); reload(); } catch (err) { toast(errMsg(err), 'err'); } }));
    document.querySelectorAll('[data-ls]').forEach((b) => b.addEventListener('click', async () => { try { const r = await post(`/api/owner/listings/${b.dataset.ls}`, { status: b.dataset.st }, 'PATCH'); toast(r.status === 'pending_review' ? 'اتبعت للإدارة للمراجعة — هيتنشر أول ما يتوافق عليه' : b.dataset.st === 'active' ? 'تم النشر' : b.dataset.st === 'paused' ? 'تم إيقاف الإعلان' : b.dataset.st === 'draft' ? 'تم سحب الطلب' : 'تمت الأرشفة', 'ok'); reload(); } catch (err) { if (err.status === 402) { const p = await RS.payFor(+b.dataset.ls, 'listing'); RS.afterPayToast(p, 'listing'); if (p) reload(); } else toast(errMsg(err), 'err'); } }));
    document.querySelectorAll('[data-decide]').forEach((b) => b.addEventListener('click', async () => { if (b.dataset.v === 'decline' && !confirm('رفض الطلب؟ ستُرجع العمولة للمستأجر كاملة.')) return; b.disabled = true; try { await post(`/api/owner/bookings/${b.dataset.decide}/decide`, { decision: b.dataset.v }); toast(b.dataset.v === 'approve' ? 'تم قبول الشريك وتحديث الغرفة إلى مؤجرة' : 'تم الرفض واسترجاع العمولة', 'ok'); reload(); } catch (err) { toast(errMsg(err), 'err'); b.disabled = false; } }));
    document.querySelectorAll('[data-msg-booking]').forEach((b) => b.addEventListener('click', () => { b.disabled = true; RS.openConversation({ booking_id: +b.dataset.msgBooking }).finally(() => { b.disabled = false; }); }));
    // house rules editor
    const rulesState = {}; d.units.forEach((u) => { rulesState[u.id] = (u.house_rules || []).slice(); });
    const paintRules = (uid) => { const box = document.querySelector(`[data-rules-list="${uid}"]`); if (!box) return; box.innerHTML = rulesState[uid].map((r) => `<span class="tag">${esc(r)} <button type="button" class="x" data-rule-del="${esc(r)}" aria-label="حذف">${icon('x', 12)}</button></span>`).join(''); document.querySelectorAll(`[data-rules-unit="${uid}"] [data-rule]`).forEach((b) => b.classList.toggle('on', rulesState[uid].includes(b.dataset.rule))); };
    document.querySelectorAll('[data-rules-unit]').forEach((box) => { const uid = +box.dataset.rulesUnit; box.addEventListener('click', (e) => { const t = e.target.closest('[data-rule],[data-rule-del],[data-rule-add]'); if (!t) return; if (t.dataset.rule) { const r = t.dataset.rule; const i = rulesState[uid].indexOf(r); if (i >= 0) rulesState[uid].splice(i, 1); else if (rulesState[uid].length < 12) rulesState[uid].push(r); } else if (t.dataset.ruleDel) { rulesState[uid] = rulesState[uid].filter((x) => x !== t.dataset.ruleDel); } else if (t.dataset.ruleAdd) { const inp = box.querySelector(`[data-rule-custom="${uid}"]`); const v = inp.value.trim(); if (v.length >= 3 && !rulesState[uid].includes(v) && rulesState[uid].length < 12) { rulesState[uid].push(v); inp.value = ''; } } paintRules(uid); }); });
    document.querySelectorAll('[data-save-rules]').forEach((b) => b.addEventListener('click', async () => { const uid = +b.dataset.saveRules; b.disabled = true; try { await post(`/api/owner/units/${uid}`, { house_rules: rulesState[uid] }, 'PATCH'); toast('تم حفظ قواعد الشقة', 'ok'); } catch (err) { toast(errMsg(err), 'err'); } b.disabled = false; }));
    document.querySelectorAll('[data-save-shares]').forEach((b) => b.addEventListener('click', async () => { const uid = +b.dataset.saveShares; const u = unitOf(uid); const rooms = u.rooms.map((rm) => ({ id: rm.id, share: +document.querySelector(`[data-share="${rm.id}"]`).value || 0 })); const sum = rooms.reduce((s, x) => s + x.share, 0); if (sum !== u.total_rent) return toast(`المجموع ${fmt(sum)} يجب أن يساوي ${fmt(u.total_rent)}`, 'err'); try { await post(`/api/owner/units/${uid}/rooms`, { rooms }, 'PUT'); toast('تم حفظ التوزيع', 'ok'); reload(); } catch (err) { toast(errMsg(err), 'err'); } }));
    document.querySelectorAll('[data-share]').forEach((i) => i.addEventListener('input', () => { const card = i.closest('[data-unit]'); const uid = +card.dataset.unit; const u = unitOf(uid); const sum = u.rooms.reduce((s, rm) => s + (+card.querySelector(`[data-share="${rm.id}"]`).value || 0), 0); const tot = document.getElementById('tot-' + uid); tot.className = 'share-total ' + (sum === u.total_rent ? 'ok' : 'bad'); tot.querySelector('b').textContent = `${fmt(sum)} / ${fmt(u.total_rent)} ر.س`; }));
    const cr = document.getElementById('cancel-renew'); if (cr) cr.addEventListener('click', async () => { await post('/api/owner/subscription/cancel', {}); toast('تم إيقاف التجديد — يبقى اشتراكك حتى نهاية المدة'); });
  });

  // ---------- ADMIN ----------
  route('/admin', async () => {
    if (!requireRole('admin')) return;
    loadingPage();
    const [d, blk, tr] = await Promise.all([api('/api/admin/overview'), api('/api/admin/blocked').catch(() => ({ attempts: [], repeat_offenders: [] })), api('/api/admin/trust').catch(() => ({ reports: [], suspended: [], outbox: [], counts: {}, mail_provider: 'none' }))]);
    const RSN = { off_platform: 'تواصل/دفع خارج المنصة', fraud: 'احتيال', harassment: 'إساءة', wrong_info: 'معلومات خاطئة', payment: 'دفع/استرداد', other: 'أخرى' };
    const trustPanel = `<div class="panel" id="trust-panel"><div class="panel-head"><h3>${icon('shield', 20)}الثقة والأمان</h3><span class="muted">${fmt(tr.counts.open_reports || 0)} بلاغ مفتوح · البريد: ${tr.mail_provider === 'none' ? '<b style="color:var(--coralT)">غير مفعّل</b> (الرسائل تُحفظ في الصندوق)' : esc(tr.mail_provider)}</span></div>
      <h4>البلاغات والنزاعات</h4>${tr.reports.length ? `<table class="tbl"><thead><tr><th>الوقت</th><th>المبلّغ</th><th>الهدف</th><th>السبب</th><th>التفاصيل</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>${tr.reports.map((r) => `<tr><td>${fmtDT(r.created_at)}</td><td>${esc(r.reporter_name || 'النظام')}</td><td><a class="link" href="${r.target_type === 'listing' ? '/listing/' + r.target_id : r.target_type === 'user' ? '/profile/' + r.target_id : r.target_type === 'request' ? '/requests/' + r.target_id : r.target_type === 'conversation' ? '/messages/' + r.target_id : '#'}">${esc(r.target_type)} #${fmt(r.target_id)}</a></td><td>${esc(RSN[r.reason] || r.reason)}</td><td class="snippet">${esc(r.details || '—')}${r.admin_note ? `<div class="muted">↳ ${esc(r.admin_note)}</div>` : ''}</td><td>${Status(r.status === 'open' ? 'pending' : r.status === 'reviewing' ? 'scheduled' : r.status === 'resolved' ? 'done' : 'cancelled')}</td><td><div class="actions">${['open', 'reviewing'].includes(r.status) ? `<button class="btn sm ghost" data-rep="${r.id}" data-v="reviewing">قيد المراجعة</button><button class="btn sm" data-rep="${r.id}" data-v="resolved">تمت المعالجة</button><button class="btn sm ghost" data-rep="${r.id}" data-v="dismissed">رفض</button>` : '—'}</div></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد بلاغات.</p>'}
      <h4 style="margin-top:16px">تعليقات المراسلة النشطة</h4>${tr.suspended.length ? `<table class="tbl"><thead><tr><th>المستخدم</th><th>حتى</th><th>السبب</th><th></th></tr></thead><tbody>${tr.suspended.map((u) => `<tr><td><b>${esc(u.name)}</b> <span class="muted" dir="ltr">${esc(u.email)}</span></td><td>${fmtDT(u.suspended_until)}</td><td>${esc(u.suspend_reason || '')}</td><td><button class="btn sm ghost" data-lift="${u.id}">رفع التعليق</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد تعليقات نشطة.</p>'}
      <h4 style="margin-top:16px">صندوق البريد الصادر <span class="muted" style="font-weight:400">(${fmt(tr.counts.queued_mails || 0)} في الانتظار · ${fmt(tr.counts.failed_mails || 0)} فشل)</span></h4>${tr.outbox.length ? `<table class="tbl"><thead><tr><th>الوقت</th><th>إلى</th><th>الموضوع</th><th>الحالة</th><th></th></tr></thead><tbody>${tr.outbox.slice(0, 15).map((m) => `<tr><td>${fmtDT(m.created_at)}</td><td dir="ltr" style="text-align:right">${esc(m.to_email)}</td><td>${esc(m.subject)}</td><td>${Status(m.status === 'queued' ? 'pending' : m.status === 'sent' ? 'paid' : 'failed')}${m.error ? `<div class="muted" style="font-size:11px">${esc(m.error.slice(0, 80))}</div>` : ''}</td><td>${m.status !== 'sent' ? `<button class="btn sm ghost" data-retry="${m.id}">إعادة</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد رسائل بعد.</p>'}
      <p class="fine">لتفعيل الإرسال الفعلي: أضف السر <code dir="ltr">RESEND_API_KEY</code> (و<code dir="ltr">MAIL_FROM</code> اختيارياً) في إعدادات النشر. حتى ذلك الحين تُحفظ الرسائل هنا ولا يفقد أي إشعار — الإشعارات داخل المنصة تعمل دائماً.</p></div>`;
    const s = d.stats;
    const CTX = { inquiry: 'استفسار', booking_note: 'ملاحظة حجز', request: 'طلب سكن', request_message: 'رسالة على طلب', message: 'رسالة' };
    const blockedPanel = `<div class="panel" id="blocked-panel"><h3>${icon('ban', 20)}محاولات تبادل أرقام الجوال المحجوبة <span class="muted" style="font-weight:400;font-size:13px">(${fmt(blk.attempts.length)} آخر محاولة)</span></h3>
      ${blk.repeat_offenders.length ? `<div class="alert warn" style="display:block"><b>مستخدمون متكرّرون:</b> ${blk.repeat_offenders.map((o) => `${esc(o.name || o.email || ('#' + o.user_id))} (${fmt(o.n)})`).join('، ')}</div>` : ''}
      ${blk.attempts.length ? `<table class="tbl"><thead><tr><th>الوقت</th><th>المستخدم</th><th>السياق</th><th>السبب</th><th>النص بعد الحجب</th></tr></thead><tbody>${blk.attempts.map((a) => `<tr><td>${fmtDT(a.created_at)}</td><td><b>${esc(a.name || '—')}</b><div class="muted" dir="ltr" style="text-align:right">${esc(a.email || '')}</div></td><td>${esc(CTX[a.context] || a.context)}</td><td><span class="muted" dir="ltr" style="text-align:right">${esc(a.reason)}</span></td><td class="snippet">${esc(a.snippet || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد محاولات محجوبة حتى الآن.</p>'}</div>`;
    mount(Nav('admin') + `
    <main class="wrap dash" id="admin-panel">
      <div class="sect-head"><div><span class="eyebrow">إدارة المنصة</span><h2>نظرة عامة</h2></div><span class="sub-badge ${d.payment_mode === 'sandbox' ? 'expiring' : 'active'}">الدفع: ${d.payment_mode === 'sandbox' ? 'تجريبي' : d.payment_mode}</span></div>
      <div class="kpis"><div class="kpi"><small>المستخدمون</small><b>${fmt(s.users)}</b></div><div class="kpi"><small>الملاك</small><b>${fmt(s.owners)}</b></div><div class="kpi"><small>إعلانات نشطة / مكتملة</small><b>${fmt(s.active)} / ${fmt(s.full)}</b></div><div class="kpi"><small>اشتراكات نشطة</small><b>${fmt(s.subsActive)}</b></div><div class="kpi"><small>الحجوزات</small><b>${fmt(s.bookings)}</b></div><div class="kpi"><small>بانتظار الملاك</small><b>${fmt(s.pending)}</b></div><div class="kpi"><small>الإيرادات (مدفوع)</small><b>${fmt(s.revenue)} ر.س</b></div><div class="kpi"><small>مسترجع</small><b>${fmt(s.refunds)} ر.س</b></div></div>
      <div class="panel"><h3>الملاك</h3><table class="tbl"><thead><tr><th>المالك</th><th>البريد</th><th>الباقة</th><th>منشور</th><th>موثّق</th></tr></thead><tbody>${d.owners.map((o) => `<tr><td><b>${esc(o.name)}</b></td><td dir="ltr" style="text-align:right">${esc(o.email)}</td><td>${o.plan ? Status('active') + ' ' + esc(o.plan) : Status('none')}</td><td>${fmt(o.published)}</td><td><button class="btn sm ${o.verified ? 'ghost' : ''}" data-verify="${o.id}" data-v="${o.verified ? 0 : 1}">${o.verified ? 'إلغاء التوثيق' : 'توثيق'}</button></td></tr>`).join('')}</tbody></table></div>
      <div class="panel"><h3>جلسات التصوير</h3>${d.photo_jobs.length ? `<table class="tbl"><thead><tr><th>الموعد</th><th>الفترة</th><th>المالك</th><th>المدينة</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>${d.photo_jobs.map((j) => `<tr><td>${fmtDate(j.scheduled_date)}</td><td>${esc(j.slot)}</td><td>${esc(j.owner_name || '—')}</td><td>${esc(j.city)} · ${esc(j.district || '')}</td><td>${Status(j.status)}</td><td><div class="actions">${j.status === 'scheduled' ? `<button class="btn sm" data-pj="${j.id}" data-v="done">تم التصوير</button><button class="btn sm ghost" data-pj="${j.id}" data-v="cancelled">إلغاء</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد جلسات مجدولة.</p>'}</div>
      <div class="panel"><h3>آخر المدفوعات</h3><table class="tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>المستخدم</th><th>المبلغ</th><th>الوسيلة</th><th>الحالة</th></tr></thead><tbody>${d.payments.map((p) => `<tr><td>${fmtDT(p.created_at)}</td><td>${{ commission: 'عمولة حجز', photo: 'تصوير', subscription: 'اشتراك' }[p.kind] || p.kind}</td><td>${esc(p.user_name || 'زائر')}</td><td><b>${fmt(p.amount)} ر.س</b></td><td>${esc(p.method || '')} · ${esc(p.provider)}</td><td>${Status(p.status)}</td></tr>`).join('')}</tbody></table></div>
      ${trustPanel}
      ${blockedPanel}
    </main>` + Footer());
    bindNav();
    document.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', async () => { let note; if (b.dataset.v !== 'reviewing') { note = prompt('ملاحظة للمبلّغ (اختياري):') || undefined; } try { await post(`/api/admin/reports/${b.dataset.rep}`, { status: b.dataset.v, admin_note: note }, 'PATCH'); toast('تم التحديث', 'ok'); RS.render(); } catch (e) { toast(errMsg(e), 'err'); } }));
    document.querySelectorAll('[data-lift]').forEach((b) => b.addEventListener('click', async () => { try { await post(`/api/admin/users/${b.dataset.lift}/suspension`, { lift: true }, 'PATCH'); toast('تم رفع التعليق', 'ok'); RS.render(); } catch (e) { toast(errMsg(e), 'err'); } }));
    document.querySelectorAll('[data-retry]').forEach((b) => b.addEventListener('click', async () => { try { await post(`/api/admin/outbox/${b.dataset.retry}/retry`, {}); toast('أُعيدت المحاولة', 'ok'); RS.render(); } catch (e) { toast(errMsg(e), 'err'); } }));
    document.querySelectorAll('[data-verify]').forEach((b) => b.addEventListener('click', async () => { try { await post(`/api/admin/users/${b.dataset.verify}`, { verified: b.dataset.v === '1' }, 'PATCH'); toast('تم التحديث', 'ok'); RS.render(); } catch (e) { toast(errMsg(e), 'err'); } }));
    document.querySelectorAll('[data-pj]').forEach((b) => b.addEventListener('click', async () => { try { await post(`/api/admin/photo-jobs/${b.dataset.pj}`, { status: b.dataset.v }, 'PATCH'); toast('تم التحديث', 'ok'); RS.render(); } catch (e) { toast(errMsg(e), 'err'); } }));
  });
})();
