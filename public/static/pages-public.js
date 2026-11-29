/* ShareRent — public pages: home, browse, detail, booking, photography, safety, auth, my bookings */
(() => {
  'use strict';
  const { fmt, esc, icon, AMENITY_ICONS, Rail, bindRails, todayPlus, fmtDate, fmtDT, api, post, META, user, setUser, toast, errMsg, route, go, replace, mount, loadingPage, notFound, requireLogin, Ph, Img, Lightbox, GenderBadge, ProBadge, Verified, Slots, Status, Nav, bindNav, Footer, ListingCard, PayMethods, Price, PromoTag, Prog, chips, mkField, captureFields, requireFields, confirmPayment } = RS;
  const $id = (id) => document.getElementById(id);
  const PH = '/static/placeholders/';

  // ---------- shared blocks ----------
  const Compare = (id) => `
    <div class="compare" id="${id}" style="--pos:50%;--cut:50%">
      <div class="cmp-before"></div><div class="cmp-after"></div><div class="cmp-handle"></div>
      <span class="cmp-lbl a">تصوير شير رنت</span><span class="cmp-lbl b">صورة الجوال</span>
      <input type="range" min="5" max="95" value="50" aria-label="قارن بين صورة الجوال والصورة الاحترافية">
    </div>`;
  const bindCompare = (id) => { const el = document.getElementById(id); if (!el) return; const r = el.querySelector('input'); const set = () => { const v = +r.value; el.style.setProperty('--pos', v + '%'); el.style.setProperty('--cut', (100 - v) + '%'); }; r.addEventListener('input', set); set(); };

  const PricingCards = () => {
    const p = (k) => META.plans.find((x) => x.key === k) || {};
    return `
    <div class="pricing three" id="pricing-cards">
      <div class="pc mint">
        <span class="eyebrow">للباحث عن سكن · عرض الطلب</span>
        <div class="pc-price"><b>مجاني</b></div>
        <ul><li>اعرض طلبك ويظهر للملاك مباشرة</li><li>بدون رقم جوال — التواصل داخل المنصة</li><li>عمولة الحجز عند الحجز فقط: ${Price(META.fees.commission, META.fees.commission_list, 'ر.س')} ${PromoTag(META.fees.commission, META.fees.commission_list)}</li><li>تُرجع كاملة لو رفض المؤجر خلال ٤٨ ساعة</li></ul>
        <a class="btn block" href="/requests/new">اعرض طلبك مجاناً</a>
      </div>
      <div class="pc dark">
        <span class="eyebrow">للمالك · نشر إعلان</span>
        <div class="pc-price"><b>${fmt(META.fees.listing)}</b> ر.س <small class="unit">/ ${fmt(META.fees.listing_days)} يوم</small></div>
        <ul><li>بدون اشتراك شهري — تدفع على الإعلان اللي تنشره</li><li>صور حتى ١٥ صورة + فيديو للشقة</li><li>تدفعها بعد ما توافق الإدارة على الإعلان</li><li>إعلان مميّز يظهر أول النتائج: ${fmt(META.fees.featured)} ر.س / ${fmt(META.fees.featured_days)} أيام</li></ul>
        <a class="btn brand block" href="/plans">تفاصيل الأسعار</a>
      </div>
      <div class="pc">
        <span class="eyebrow">للمالك · تصوير احترافي</span>
        <div class="pc-price"><b>قريباً</b></div>
        <ul><li>خدمة تصوير الشقق والغرف متوقفة مؤقتاً</li><li>لين ذلك ارفع صورك وفيديو الشقة بنفسك</li><li>الإعلانات المصوّرة تجذب حجوزات أكثر</li></ul>
        <a class="btn ghost block" href="/photography">اعرف أكثر</a>
      </div>
    </div>
    <p class="no-comm">لا نأخذ أي نسبة من الإيجار — دخلنا من عمولة الحجز ورسوم نشر الإعلانات فقط. ${META.promo && META.promo.active ? 'الأسعار المخفّضة سارية بمناسبة إطلاق المنصة ولفترة محدودة.' : ''}</p>`;
  };
  const SafetyBlock = () => `
    <div class="safety" id="safety-block">
      <div>
        <div class="cover-mark">${icon('shield', 34)}حجز <span>آمن</span></div>
        <h2>تواصل آمن، وبياناتك ما تطلع من الموقع</h2>
        <p>كل الخطوات — من الحجز إلى موافقة المؤجر — تصير داخل شير رنت. ما يظهر رقم جوال لأي طرف، وما تدفع إلا العمولة، والإيجار يبقى بينك وبين المؤجر وقت الاستلام.</p>
        <a class="link" href="/trust">اعرف أكثر عن الثقة والأمان</a>
      </div>
      <ul class="shield">
        <li><span class="ico">${icon('user-check', 22)}</span><div><b>مؤجرون موثّقون</b><span>نتحقق من هوية المؤجر قبل ظهور شارة «مؤجر موثّق».</span></div></li>
        <li><span class="ico">${icon('lock', 22)}</span><div><b>بدون أرقام جوال</b><span>الرسائل والإشعارات داخل المنصة فقط. لا يُشارك أي رقم مع الطرف الآخر.</span></div></li>
        <li><span class="ico">${icon('refund', 22)}</span><div><b>استرجاع كامل</b><span>لو ما وافق المؤجر خلال ٤٨ ساعة، ترجع العمولة كاملة تلقائياً.</span></div></li>
        <li><span class="ico">${icon('key', 22)}</span><div><b>الإيجار عند الاستلام</b><span>ما ندفع الإيجار نيابةً عنك ولا نأخذ منه شي — تدفعه للمؤجر مباشرة.</span></div></li>
      </ul>
    </div>`;

  // ---------- HOME ----------
  const homeState = { g: 'm', kind: 'all', city: '', max: 0 };
  const BUDGETS = [1200, 1500, 2000, 2500];
  const KINDS = [['all', 'غرفة أو شقة'], ['room', 'غرفة في شقة مشتركة'], ['apartment', 'شقة كاملة + شركاء']];
  let homeIO = null;
  const bsSeg = (name, label, opts, val, dflt) => {
    const cur = opts.find(([v]) => String(v) === String(val)) || opts[0];
    return `<label class="bs-seg"><small>${label}</small><span class="bs-val ${String(cur[0]) !== String(dflt) ? 'set' : ''}" data-val="${name}">${esc(cur[1])}</span><select name="${name}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  };
  const HomeSearch = (s) => `
    <form class="bigsearch" id="hero-search" role="search" aria-label="ابحث عن سكن">
      ${bsSeg('city', 'الموقع', [['', 'أي مدينة'], ...META.cities.map((c) => [c, c])], s.city, '')}
      ${bsSeg('kind', 'نوع السكن', KINDS, s.kind, 'all')}
      ${bsSeg('g', 'القسم', [['m', 'سكن شباب'], ['f', 'سكن بنات']], s.g, '-')}
      ${bsSeg('max', 'ميزانية الفرد', [[0, 'أي ميزانية'], ...BUDGETS.map((b) => [b, `حتى ${fmt(b)} ر.س`])], s.max, 0)}
      <button class="bs-go" type="submit" aria-label="ابحث">${icon('search', 18)}<span>ابحث</span></button>
    </form>`;
  const Inspire = (all) => {
    const seen = new Set();
    const areas = all.filter((l) => { const k = l.area + '|' + l.city; if (l.lat == null || seen.has(k)) return false; seen.add(k); return true; });
    const basic = META.plans[0] || {};
    return {
      cities: ['المدن', META.cities.map((c) => { const n = all.filter((l) => l.city === c).length; return [`/browse?city=${encodeURIComponent(c)}`, c, n ? `${fmt(n)} إعلان متاح` : 'إعلانات جديدة قريباً']; })],
      areas: ['الأحياء', areas.map((l) => [`/map?near=${l.lat},${l.lng}&radius=3&g=${l.g}`, l.area, l.city])],
      owners: ['للملاك', [['/post/owner', 'اعرض غرفتك', 'أضف شقتك وغرفها'], ['/plans', 'الأسعار', `الإعلان ${fmt(META.fees.listing)} ر.س لمدة ${fmt(META.fees.listing_days)} يوم`], ['/photography', 'التصوير الاحترافي', 'قريباً'], ['/for-owners', 'لماذا شير رنت', 'بدون نسبة من الإيجار'], ['/dashboard', 'لوحة المالك', 'الحجوزات والرسائل']]],
      guides: ['الدليل', (RS.GUIDES || []).map((g) => [`/guides/${g.slug}`, g.t, `${g.who} · ${fmt(g.min)} دقائق`])],
    };
  };
  const inspireGrid = (items) => items.map(([h, b, s]) => `<a href="${esc(h)}"><b>${esc(b)}</b><span>${esc(s)}</span></a>`).join('');

  route('/', async (r) => {
    loadingPage();
    const { listings: all } = await api('/api/listings?limit=48');
    const s = homeState;
    const featured = all.filter((l) => l.featured);
    const latest = all.filter((l) => !l.featured).slice(0, 12);
    const cityRails = META.cities.map((c) => [c, all.filter((l) => l.city === c)]).filter(([, a]) => a.length >= 3);
    const girls = all.filter((l) => l.g === 'f');
    const cards = (a) => a.map(ListingCard).join('');
    const reqSkel = Array.from({ length: 4 }, () => '<div class="skel req-skel"></div>').join('');
    const insp = Inspire(all);
    const basic = META.plans[0] || {};
    mount(Nav('home') + `
    <main id="home-page">
      <section class="home-hero" id="hero-section">
        <div class="wrap wide">
          <h1>شريك سكن <span class="hl">يشبهك</span>، وغرفة تناسب ميزانيتك</h1>
          ${HomeSearch(s)}
          <p class="hero-sub"><a class="link" href="/map">${icon('map', 16)}أو ابحث على الخريطة قرب عملك أو محطة المترو</a></p>
        </div>
      </section>

      <div class="wrap wide" id="home-rails">
        ${featured.length ? Rail('featured-rooms', 'إعلانات مميّزة', '/browse', cards(featured), { tag: 'مميّز' }) : ''}
        <div id="recent-viewed"></div>
        ${latest.length ? Rail('latest-rooms', 'أحدث الإعلانات', '/browse', cards(latest), { tag: 'تُضاف يومياً' }) : `<div class="empty"><h3>لا توجد إعلانات حالياً</h3><p>كن أول من يعرض غرفته على شير رنت.</p><a class="btn" href="/post/owner">اعرض غرفتك</a></div>`}
        ${cityRails.map(([c, a], i) => Rail('city-rail-' + i, `سكن مشترك في ${esc(c)}`, `/browse?city=${encodeURIComponent(c)}`, cards(a))).join('')}
        ${girls.length >= 3 ? Rail('girls-rail', 'سكن البنات', '/browse?g=f', cards(girls), { tag: 'قسم مستقل' }) : ''}
      </div>

      <section class="wrap sect split-cta" id="cta-section">
        <a class="sc owner" href="/post/owner">
          <div class="sc-art" aria-hidden="true"><img src="${PH}building-mint.svg" alt="" loading="lazy" decoding="async"></div>
          <span class="eyebrow">عندك شقة أو غرفة فاضية؟</span>
          <h2>اعرض غرفك وحدّد مين يناسبك</h2>
          <p>أضف شقتك وغرفها، وزّع الإيجار على الغرف كما تشاء، وانشر غرفة واحدة أو الشقة كاملة بحثاً عن شركاء. توافق على الحجوزات من لوحتك — بدون ما تشارك رقمك.</p>
          <div class="sc-foot"><span class="free-pill">الإعلان ${fmt(META.fees.listing)} ر.س لمدة ${fmt(META.fees.listing_days)} يوم</span><span class="arrow">${icon('arrow-left', 20)}</span></div>
        </a>
        <a class="sc seeker" href="/requests/new">
          <div class="sc-art" aria-hidden="true"><img src="${PH}bedroom-coral.svg" alt="" loading="lazy" decoding="async"></div>
          <span class="eyebrow">تدوّر على سكن؟</span>
          <h2>قل لنا وش تدوّر عليه، ونرشّح لك</h2>
          <p>اكتب الحي والميزانية ونوع السكن. طلبك يوصل لفريق شير رنت بس — ما يظهر للعامة — ونرشّح لك الغرف المناسبة، ويوصلك تنبيه أول ما ينزل سكن يطابق طلبك. أو احجز غرفة من الموقع بعمولة ${fmt(META.fees.commission)} ر.س فقط، ترجع كاملة لو المؤجر ما وافق.</p>
          <div class="sc-foot"><span class="free-pill">عرض الطلب مجاني · ٠ ريال</span><span class="arrow">${icon('arrow-left', 20)}</span></div>
        </a>
      </section>

      <section class="wrap sect how" id="how">
        <div class="how-head"><span class="eyebrow">كيف تعمل</span><h2>ثلاث خطوات، وتحجز غرفتك</h2></div>
        <ol class="steps">
          <li><b>١</b><h4>اختر الغرفة أو الشقة</h4><p>تصفّح أو ابحث على الخريطة بالقرب من عملك أو محطة المترو، واختر تاريخ الانتقال ومدة السكن.</p></li>
          <li><b>٢</b><h4>شوف نسبة تطابقك</h4><p>اكتب بياناتك وصفاتك، ونعرض لك كم تطابق من مواصفات المؤجر — مثل غير مدخن أو مهندس.</p></li>
          <li><b>٣</b><h4>ادفع العمولة واستلم رقم طلبك</h4><p>${fmt(META.fees.commission)} ر.س فقط. المؤجر عنده ٤٨ ساعة للموافقة، ولو رفض ترجع لك كاملة. الإيجار تدفعه له وقت الاستلام.</p></li>
        </ol>
      </section>

      <section class="wrap sect" id="photo">
        <div class="promo">
          <div class="promo-copy">
            <span class="eyebrow">${icon('camera', 16)}خدمة التصوير الاحترافي · <span class="soon-pill">قريباً</span></span>
            <h2>الفرق بين صورة الجوال والصورة الاحترافية</h2>
            <p>اسحب المقبض وشوف الفرق. خدمة تصوير الشقق من شير رنت بترجع قريب — لين ذلك ارفع صورك وفيديو الشقة بنفسك من لوحة المالك.</p>
            <ul class="promo-list"><li>${icon('clock', 15)}زيارة خلال ٤٨ ساعة</li><li>${icon('camera', 15)}١٠–١٥ صورة معدّلة</li><li>${icon('check', 15)}تُضاف لإعلانك مباشرة</li></ul>
            <div class="promo-actions"><a class="btn ghost" href="/photography">الخدمة قريباً</a></div>
          </div>
          <div class="promo-art">${Compare('home-compare')}</div>
        </div>
      </section>

      <section class="wrap sect pr-sec" id="pricing">${RS.Pricing()}</section>
      <section class="wrap sect" id="safety">${SafetyBlock()}</section>

      <section class="wrap wide sect inspire" id="inspire">
        <h2>أفكار لسكنك القادم</h2>
        <div class="inspire-tabs" role="tablist" aria-label="أفكار">${Object.entries(insp).map(([k, [t]], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${i === 0}">${t}</button>`).join('')}</div>
        <div class="inspire-grid" id="inspire-grid" role="tabpanel">${inspireGrid(insp.cities[1])}</div>
      </section>
    </main>` + Footer());
    bindNav(); bindCompare('home-compare'); bindRails(); RS.fillRecent('recent-viewed');
    const form = $id('hero-search');
    form.addEventListener('change', (e) => {
      const sel = e.target.closest('select'); if (!sel) return;
      s[sel.name] = sel.name === 'max' ? +sel.value : sel.value;
      const v = form.querySelector(`[data-val="${sel.name}"]`);
      if (v) { v.textContent = sel.options[sel.selectedIndex].text; v.classList.toggle('set', sel.name === 'g' || !['', 'all', '0'].includes(sel.value)); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = new URLSearchParams(); p.set('g', s.g); if (s.city) p.set('city', s.city); if (s.kind !== 'all') p.set('kind', s.kind); if (s.max) p.set('max', s.max);
      go('/browse?' + p);
    });
    const tabs = document.querySelector('.inspire-tabs');
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; tabs.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', x === b)); $id('inspire-grid').innerHTML = inspireGrid(insp[b.dataset.tab][1]); });
    api('/api/requests?limit=8').then((d) => {
      const el = $id('home-requests'); if (!el) return;
      const add = `<a class="req-card req-add" href="/requests/new">${icon('plus', 26)}<b>اعرض طلبك مجاناً</b><span>اكتب مواصفات السكن والحي والميزانية — الملاك يراسلونك داخل المنصة.</span></a>`;
      el.innerHTML = Rail('latest-requests', 'أحدث طلبات السكن', '/requests', d.requests.map(RS.RequestCard).join('') + add, { cls: 'req', tag: 'مجاني · بدون رقم جوال' });
      bindRails(el);
    }).catch(() => { const el = $id('home-requests'); if (el) el.innerHTML = ''; });
    const nav = $id('site-nav');
    if (homeIO) homeIO.disconnect();
    if (nav && 'IntersectionObserver' in window) { homeIO = new IntersectionObserver(([en]) => nav.classList.toggle('compact', !en.isIntersecting), { rootMargin: `-${nav.offsetHeight}px 0px 0px 0px` }); homeIO.observe(form); }
    const pill = $id('nav-pill');
    if (pill) pill.addEventListener('click', (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => { const f = form.querySelector('select'); if (f) f.focus({ preventScroll: true }); }, 450); });
    if (r.hash) { const el = $id(r.hash); if (el) requestAnimationFrame(() => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 80) - 8, behavior: 'smooth' })); } else window.scrollTo(0, 0);
  });

  // ---------- BROWSE ----------
  const CITY_ICONS = { 'الرياض': 'building', 'جدة': 'waves', 'الدمام': 'anchor', 'الخبر': 'sailboat', 'مكة': 'moon-star', 'المدينة': 'palm' };
  let browseIO = null;
  route('/browse', async (r) => {
    const q = r.q;
    const st = { g: q.get('g') === 'f' ? 'f' : 'm', kind: ['room', 'apartment'].includes(q.get('kind')) ? q.get('kind') : 'all', city: q.get('city') || 'الكل', traits: (q.get('traits') || '').split(',').filter(Boolean), max: Math.min(3000, Math.max(800, +(q.get('max') || 3000) || 3000)), bedrooms: +(q.get('bedrooms') || 0), bathrooms: +(q.get('bathrooms') || 0), partners: +(q.get('partners') || 0), verified: q.get('verified') === '1', sort: q.get('sort') || '' };
    window.scrollTo(0, 0);
    const activeCount = () => (st.kind !== 'all') + (st.city !== 'الكل') + (st.max !== 3000) + !!st.bedrooms + !!st.bathrooms + !!st.partners + st.verified + st.traits.length;
    const params = () => { const p = new URLSearchParams(); p.set('g', st.g); if (st.sort) p.set('sort', st.sort); if (st.kind !== 'all') p.set('kind', st.kind); if (st.city !== 'الكل') p.set('city', st.city); if (st.traits.length) p.set('traits', st.traits.join(',')); if (st.max !== 3000) p.set('max', st.max); if (st.bedrooms) p.set('bedrooms', st.bedrooms); if (st.bathrooms) p.set('bathrooms', st.bathrooms); if (st.partners) p.set('partners', st.partners); if (st.verified) p.set('verified', '1'); return p; };
    const steps = (k, vals) => vals.map(([v, t]) => `<button type="button" class="chip" data-${k}="${v}">${t}</button>`).join('');
    const gSeg = (id, cls) => `<div class="seg ${cls}" id="${id}" role="group" aria-label="القسم"><button type="button" data-g="m">${cls === 'big' ? 'قسم الشباب' : 'شباب'}</button><button type="button" data-g="f">${cls === 'big' ? 'قسم البنات' : 'بنات'}</button></div>`;
    const skel = Array.from({ length: 8 }, () => '<div class="skel-card"><div class="skel"></div><div class="skel" style="height:14px;width:70%"></div><div class="skel" style="height:14px;width:45%"></div></div>').join('');
    mount(Nav('browse') + `
    <div class="cat-wrap" id="cat-wrap">
      <div class="wrap wide cat-bar">
        ${gSeg('f-gender', 'cat-g')}
        <div class="cat-scroll" id="cat-scroll" role="group" aria-label="تصنيفات سريعة">
          ${[['all', 'كل الإعلانات', 'grid'], ['room', 'غرف في شقق', 'bed'], ['apartment', 'شقق + شركاء', 'building']].map(([k, t, ic]) => `<button type="button" class="cat" data-kind="${k}">${icon(ic, 24)}<span>${t}</span></button>`).join('')}
          <span class="cat-sep" aria-hidden="true"></span>
          ${META.cities.map((c) => `<button type="button" class="cat" data-city="${esc(c)}">${icon(CITY_ICONS[c] || 'pin', 24)}<span>${esc(c)}</span></button>`).join('')}
          <span class="cat-sep" aria-hidden="true"></span>
          <button type="button" class="cat" data-cat="verified">${icon('shield', 24)}<span>مؤجر موثّق</span></button>
        </div>
        <button type="button" class="btn-filters" id="open-filters" aria-haspopup="dialog" aria-controls="browse-filters">${icon('sliders', 16)}<span>الفلاتر</span><span class="cnt" id="f-count"></span></button>
      </div>
    </div>
    <main class="wrap wide results" id="browse-page">
      <div class="results-head"><h1 id="results-title" aria-live="polite">…</h1><div class="row-actions"><button type="button" class="btn sm ghost" id="alert-me">${icon('bell', 15)}نبّهني بالغرف الجديدة</button><button type="button" class="link sm hide" id="f-clear">مسح الفلاتر</button><select class="sel-sm" id="f-sort" aria-label="الترتيب"><option value="">الأحدث</option><option value="price">الأقل سعراً</option>${user() ? '<option value="match">الأعلى تطابقاً</option>' : ''}${user() && user().workplace ? '<option value="work">الأقرب لعملي</option>' : ''}</select></div></div>
      <div id="results-grid"><div class="grid-cards">${skel}</div></div>
    </main>
    <a class="map-fab" id="to-map" href="/map">اعرض الخريطة ${icon('map', 18)}</a>
    <div class="filters modal" id="browse-filters" role="dialog" aria-modal="true" aria-labelledby="filters-title">
      <div class="modal-head"><button type="button" class="icon-btn" id="close-filters" aria-label="إغلاق">${icon('x', 16)}</button><b id="filters-title">الفلاتر</b></div>
      <div class="modal-body">
        <section class="f-sec"><h3>القسم</h3><p class="muted">السكن عندنا مقسوم: قسم للشباب وقسم للبنات.</p>${gSeg('f-gender-m', 'big')}</section>
        <section class="f-sec"><h3>نوع السكن</h3><p class="muted">غرفة في شقة مشتركة، أو شقة كاملة تدوّر لها شركاء.</p><div class="seg big" id="f-kind" role="group" aria-label="نوع السكن"><button type="button" data-kind="all">الكل</button><button type="button" data-kind="room">غرفة في شقة</button><button type="button" data-kind="apartment">شقة + شركاء</button></div></section>
        <section class="f-sec"><h3>المدينة</h3><div class="chips" id="f-city"></div></section>
        <section class="f-sec"><h3>الحد الأعلى لحصّة الفرد</h3><p class="muted">الإيجار الشهري اللي تدفعه أنت: <b class="accent" id="f-max-label"></b></p><input type="range" id="f-max" min="800" max="3000" step="100" aria-label="الحد الأعلى للإيجار"><div class="range-ends"><span>${fmt(800)} ر.س</span><span>${fmt(3000)}+ ر.س</span></div></section>
        <section class="f-sec"><h3>الغرف والحمامات</h3>
          <div class="stepper-row"><span>غرف الشقة</span><div class="chips" id="f-bed">${steps('bed', [[0, 'أي'], [2, '٢+'], [3, '٣+'], [4, '٤+']])}</div></div>
          <div class="stepper-row"><span>الحمامات</span><div class="chips" id="f-bath">${steps('bath', [[0, 'أي'], [1, '١+'], [2, '٢+'], [3, '٣+']])}</div></div>
          <div class="stepper-row" id="f-partners-wrap"><span>أماكن متبقية للشركاء</span><div class="chips" id="f-partners">${steps('partners', [[0, 'أي'], [1, '١+'], [2, '٢+'], [3, '٣+']])}</div></div>
        </section>
        <section class="f-sec"><label class="switch-row" for="f-verified"><span><b>مؤجر موثّق فقط</b><span class="muted">مؤجرون تحققنا من هويتهم قبل ظهور الشارة</span></span><input type="checkbox" class="switch" id="f-verified" role="switch"></label></section>
        <section class="f-sec"><h3>مواصفات الشريك</h3><p class="muted">اختر صفاتك — نعرض الإعلانات اللي تطلب هذه الصفات.</p><div class="chips" id="f-traits"></div></section>
      </div>
      <div class="modal-foot"><button type="button" class="link" id="f-clear-all">مسح الكل</button><button type="button" class="btn" id="apply-filters">اعرض النتائج</button></div>
    </div>` + Footer());
    bindNav();
    const $ = $id;
    const press = (root, sel, test) => root.querySelectorAll(sel).forEach((b) => { const v = !!test(b); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
    const kindText = () => (st.kind === 'room' ? 'غرفة في شقة' : st.kind === 'apartment' ? 'شقة + شركاء' : 'غرفة أو شقة');
    const paintPill = () => {
      const pill = $('nav-pill'); if (!pill) return;
      const budget = st.max < 3000 ? `حتى ${fmt(st.max)} ر.س` : '';
      const b = pill.querySelector('.np-mob b'), sm = pill.querySelector('.np-mob small');
      if (b) b.textContent = st.city === 'الكل' ? 'أي مدينة' : st.city;
      if (sm) sm.textContent = [kindText(), st.g === 'f' ? 'بنات' : 'شباب', budget].filter(Boolean).join(' · ');
      const segs = pill.querySelectorAll('.np-seg');
      if (segs.length === 3) { segs[0].textContent = st.city === 'الكل' ? 'أي مدينة' : st.city; segs[1].textContent = kindText(); segs[2].textContent = budget || 'أي ميزانية'; }
      pill.setAttribute('aria-label', 'عدّل البحث والفلاتر');
    };
    const paint = () => {
      [$('f-gender'), $('f-gender-m')].forEach((seg) => seg.querySelectorAll('button').forEach((b) => { const v = b.dataset.g === st.g; b.className = v ? 'on' + (st.g === 'f' ? ' f' : '') : ''; b.setAttribute('aria-pressed', v); }));
      press($('f-kind'), 'button', (b) => b.dataset.kind === st.kind);
      press($('cat-scroll'), '[data-kind]', (b) => b.dataset.kind === st.kind);
      press($('cat-scroll'), '[data-city]', (b) => b.dataset.city === st.city);
      press($('cat-scroll'), '[data-cat="verified"]', () => st.verified);
      $('f-city').innerHTML = ['الكل', ...META.cities].map((c) => `<button type="button" class="chip ${st.city === c ? 'on' : ''}" data-city="${esc(c)}" aria-pressed="${st.city === c}">${esc(c)}</button>`).join('');
      $('f-traits').innerHTML = META.traits.map((t) => `<button type="button" class="chip ${st.traits.includes(t) ? 'on' : ''}" data-trait="${esc(t)}" aria-pressed="${st.traits.includes(t)}">${esc(t)}</button>`).join('');
      $('f-max').value = st.max; $('f-max-label').textContent = st.max >= 3000 ? 'أي سعر' : `حتى ${fmt(st.max)} ر.س`;
      press($('f-bed'), '[data-bed]', (b) => +b.dataset.bed === st.bedrooms);
      press($('f-bath'), '[data-bath]', (b) => +b.dataset.bath === st.bathrooms);
      press($('f-partners'), '[data-partners]', (b) => +b.dataset.partners === st.partners);
      $('f-verified').checked = st.verified;
      $('f-partners-wrap').classList.toggle('hide', st.kind === 'room');
      $('to-map').href = '/map?' + params().toString();
      const n = activeCount(); $('f-count').textContent = n ? fmt(n) : ''; $('f-clear').classList.toggle('hide', !n); $('f-sort').value = st.sort;
      paintPill();
    };
    const modal = $('browse-filters'); let opener = null;
    const focusables = () => [...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),select,[href]')].filter((x) => x.offsetParent !== null);
    const onKey = (e) => {
      if (!document.body.contains(modal)) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Escape') { e.preventDefault(); sheet(false); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    const sheet = (open) => {
      if (open === modal.classList.contains('open')) return;
      document.body.classList.toggle('sheet-open', open); modal.classList.toggle('open', open);
      let bd = $('sheet-bd');
      if (open) {
        opener = document.activeElement;
        if (!bd) { bd = document.createElement('div'); bd.id = 'sheet-bd'; bd.className = 'sheet-bd'; bd.addEventListener('click', () => sheet(false)); document.body.appendChild(bd); }
        document.addEventListener('keydown', onKey);
        setTimeout(() => $('close-filters').focus(), 60);
      } else {
        if (bd) bd.remove();
        document.removeEventListener('keydown', onKey);
        if (opener && document.body.contains(opener)) opener.focus();
      }
    };
    let seq = 0;
    const load = async () => {
      const my = ++seq;
      try {
        const { count, listings } = await api('/api/listings?' + params());
        if (my !== seq) return;
        const kindLabel = st.kind === 'apartment' ? 'شقة' : st.kind === 'room' ? 'غرفة' : 'إعلان';
        $('results-title').textContent = `${fmt(count)} ${kindLabel} ${st.g === 'f' ? 'للبنات' : 'للشباب'}${st.city !== 'الكل' ? ' في ' + st.city : ''}`;
        $('apply-filters').textContent = count ? `اعرض النتائج · ${fmt(count)}` : 'ما فيه نتائج — عدّل الفلاتر';
        $('results-grid').innerHTML = count ? `<div class="grid-cards">${listings.map(ListingCard).join('')}</div>` : `<div class="empty"><h3>ما فيه نتائج مطابقة حالياً</h3><p>جرّب توسّع الفلاتر أو غيّر المدينة — تُضاف إعلانات جديدة يومياً.</p><div class="row">${st.max < 3000 ? `<button type="button" class="btn sm ghost" id="e-max">رفع الحد إلى ${fmt(Math.min(3000, st.max + 500))} ر.س</button>` : ''}${st.city !== 'الكل' ? '<button type="button" class="btn sm ghost" id="e-city">كل المدن</button>' : ''}<a class="btn sm" href="/browse?g=${st.g}">عرض كل الإعلانات</a></div></div>`;
        const em = $('e-max'); if (em) em.addEventListener('click', () => { st.max = Math.min(3000, st.max + 500); update(); }); const ec = $('e-city'); if (ec) ec.addEventListener('click', () => { st.city = 'الكل'; update(); });
        const uu = user(); if (uu && uu.workplace && RS.fillTravel) RS.fillTravel(uu.workplace, listings.filter((l) => l.work_km != null).map((l) => l.id).slice(0, 25));
      } catch (e) { if (my === seq) $('results-grid').innerHTML = `<div class="alert err">${icon('alert', 18)}<span>${esc(errMsg(e))}</span><a class="btn sm" href="${esc(location.pathname + location.search)}">إعادة المحاولة</a></div>`; }
    };
    const update = () => { paint(); replace('/browse?' + params()); load(); };
    const clearAll = () => { Object.assign(st, { kind: 'all', city: 'الكل', traits: [], max: 3000, bedrooms: 0, bathrooms: 0, partners: 0, verified: false }); update(); };
    $('open-filters').addEventListener('click', () => sheet(true));
    const pill = $('nav-pill'); if (pill) pill.addEventListener('click', (e) => { e.preventDefault(); sheet(true); });
    $('close-filters').addEventListener('click', () => sheet(false));
    $('apply-filters').addEventListener('click', () => sheet(false));
    $('f-clear').addEventListener('click', clearAll); $('f-clear-all').addEventListener('click', clearAll);
    $('f-sort').addEventListener('change', (e) => { st.sort = e.target.value; update(); });
    const setG = (e) => { const b = e.target.closest('button[data-g]'); if (b && b.dataset.g !== st.g) { st.g = b.dataset.g; update(); } };
    $('f-gender').addEventListener('click', setG); $('f-gender-m').addEventListener('click', setG);
    $('cat-scroll').addEventListener('click', (e) => { const b = e.target.closest('.cat'); if (!b) return; if (b.dataset.kind) st.kind = b.dataset.kind; else if (b.dataset.city) st.city = st.city === b.dataset.city ? 'الكل' : b.dataset.city; else if (b.dataset.cat === 'verified') st.verified = !st.verified; update(); });
    $('f-kind').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { st.kind = b.dataset.kind; update(); } });
    $('f-city').addEventListener('click', (e) => { const b = e.target.closest('[data-city]'); if (b) { st.city = b.dataset.city; update(); } });
    $('f-traits').addEventListener('click', (e) => { const b = e.target.closest('[data-trait]'); if (!b) return; const t = b.dataset.trait; st.traits = st.traits.includes(t) ? st.traits.filter((x) => x !== t) : [...st.traits, t]; update(); });
    $('f-max').addEventListener('input', () => { st.max = +$('f-max').value; $('f-max-label').textContent = st.max >= 3000 ? 'أي سعر' : `حتى ${fmt(st.max)} ر.س`; });
    $('f-max').addEventListener('change', () => { st.max = +$('f-max').value; update(); });
    $('f-bed').addEventListener('click', (e) => { const b = e.target.closest('[data-bed]'); if (b) { st.bedrooms = +b.dataset.bed; update(); } });
    $('f-bath').addEventListener('click', (e) => { const b = e.target.closest('[data-bath]'); if (b) { st.bathrooms = +b.dataset.bath; update(); } });
    $('f-partners').addEventListener('click', (e) => { const b = e.target.closest('[data-partners]'); if (b) { st.partners = +b.dataset.partners; update(); } });
    $('f-verified').addEventListener('change', (e) => { st.verified = e.target.checked; update(); });
    const cw = $('cat-wrap'), nav = $('site-nav');
    if (browseIO) browseIO.disconnect();
    if (cw && nav && 'IntersectionObserver' in window) { browseIO = new IntersectionObserver(([en]) => cw.classList.toggle('stuck', en.intersectionRatio < 1), { threshold: [1], rootMargin: `-${nav.offsetHeight + 1}px 0px 0px 0px` }); browseIO.observe(cw); }
    update();
  });

  // ---------- DETAIL ----------
  const LINE_COLORS = { '1': '#00AEE6', '2': '#EF3434', '3': '#ED872D', '4': '#FFD009', '5': '#008000', '6': '#7F00FF' };
  const LINE_NAMES = { '1': 'الأزرق', '2': 'الأحمر', '3': 'البرتقالي', '4': 'الأصفر', '5': 'الأخضر', '6': 'البنفسجي' };
  const ago = (d) => (d === 0 ? 'نُشر اليوم' : d === 1 ? 'نُشر أمس' : `نُشر قبل ${fmt(d)} أيام`);
  route('/listing/:id', async (r) => {
    loadingPage();
    let l; try { l = await api('/api/listings/' + r.id); } catch (e) { if (e.status === 404) return notFound(); throw e; }
    window.scrollTo(0, 0);
    RS.recent.add(l.id);
    const u = user();
    const isApt = l.kind === 'apartment';
    const tone = l.g === 'f' ? 'coral' : 'mint';
    const photos = l.photos || [];
    const title = isApt ? l.unit_title : `${l.room} في ${l.area}`;
    const saved = l.saved || (RS.favs && RS.favs.has(l.id));
    const inCmp = RS.compare && RS.compare.get().includes(l.id);
    const availRooms = isApt ? (l.rooms || []).filter((x) => x.status === 'available') : [];
    const durs = (META.durations || []).filter((d) => !l.min_months || d.months >= l.min_months);
    const defDur = durs.some((d) => d.key === '6') ? '6' : (durs[0] || {}).key || '';
    const stats = l.owner_stats || {};
    const since = stats.member_since ? new Date(String(stats.member_since).replace(' ', 'T') + 'Z') : null;
    const sinceTxt = since && !isNaN(since) ? since.toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'ar-SA', { month: 'long', year: 'numeric' }) : '';

    const PH_TILES = [isApt ? 'الصورة الرئيسية للشقة' : 'الصورة الرئيسية للغرفة', 'الصالة', 'المطبخ', 'الحمام', isApt ? 'غرفة النوم' : 'واجهة الشقة'];
    const tile = (i) => photos[i] ? `<button type="button" class="g-tile" data-i="${i}" aria-label="عرض الصورة ${fmt(i + 1)}">${Img(photos[i].url, i ? '' : title, null, null)}</button>` : `<div class="g-tile">${Ph(PH_TILES[i], null, null, tone)}</div>`;
    const gallery = `<div class="gallery" id="gallery">${[0, 1, 2, 3, 4].map(tile).join('')}${l.pro ? ProBadge(true) : ''}${photos.length ? `<button type="button" class="g-all" id="g-all">${icon('grid', 16)}عرض كل الصور${photos.length > 1 ? ` (${fmt(photos.length)})` : ''}</button>` : ''}</div>`;

    const facts = isApt ? [`${fmt(l.bedrooms)} غرف`, `${fmt(l.bathrooms)} حمام`, l.slots_left === 0 ? 'اكتمل الشركاء' : `${fmt(l.slots_left)} من ${fmt(l.partners_needed)} أماكن متبقية`, `إيجار الشقة ${fmt(l.total_rent)} ر.س`]
      : [`${fmt(l.size)} م²`, `${fmt(l.people)} ساكنين`, esc(l.room), l.g === 'f' ? 'للبنات' : 'للشباب'];
    if (l.min_months) facts.push(`أقل مدة ${fmt(l.min_months)} أشهر`);
    const mcls = l.match_pct >= 80 ? 'hi' : l.match_pct >= 50 ? 'mid' : 'lo';
    const match = u && l.match_pct != null ? `<div class="pdp-match ${mcls}" id="match-box"><div class="mm"><b>${fmt(l.match_pct)}٪</b><small>تطابق</small></div><div class="mtxt"><b>تطابقك مع شروط المؤجر</b><div class="mbar"><i style="width:${l.match_pct}%"></i></div><span class="muted">${l.traits.length ? `${fmt((l.matched_traits || []).length)} من ${fmt(l.traits.length)} صفات متطابقة${l.age_from && u.age && (u.age < l.age_from || u.age > l.age_to) ? ' · عمرك خارج النطاق المطلوب' : ''}` : 'المؤجر لم يضع شروطاً — تطابق كامل'} · <a class="link sm" href="/profile">حدّث صفاتك</a></span></div></div>`
      : !u ? `<div class="pdp-login">${icon('lock', 22)}<span><a class="link" href="/login?next=/listing/${l.id}">سجّل الدخول</a> لترى نسبة تطابقك مع شروط المؤجر والمسافة إلى عملك.</span></div>` : '';
    const overview = `<section class="pdp-sec pdp-overview">
      <h2>${isApt ? `شقة كاملة تبحث عن شركاء · ${esc(l.area)}` : `${esc(l.room)} في شقة مشتركة · ${esc(l.area)}`}</h2>
      <ul class="pdp-facts">${facts.map((f) => `<li>${f}</li>`).join('')}</ul>
      <div class="pdp-badges">${GenderBadge(l.g)}${l.verified ? Verified() : ''}${l.featured ? RS.FeaturedTag() : ''}${l.top_host ? RS.TopHost() : ''}<span class="pdp-meta">${ago(l.days)} · ${fmt(l.views)} مشاهدة</span></div>
      ${match}
    </section>`;
    const hostLine = [esc(l.job || 'مؤجر'), stats.rating_count ? `${icon('star', 13, 'fill')} ${fmt(stats.rating)} (${fmt(stats.rating_count)} تقييم)` : '', stats.response_time ? `يرد ${stats.response_time}` : stats.response_rate != null ? `يرد في الوقت ${fmt(stats.response_rate)}٪` : ''].filter(Boolean).join(' · ');
    const hostSec = `<section class="pdp-sec"><a class="host-row" href="/profile/${l.owner_id}"><div class="av ${l.g}">${esc(l.host[0])}</div><div><b>المؤجر: ${esc(l.host)}${l.age ? `، ${fmt(l.age)}` : ''}</b><span class="muted">${hostLine}</span></div>${l.verified ? Verified() : ''}</a></section>`;
    const hl = [];
    if (l.top_host) hl.push(['sparkles', 'مؤجر مميّز', `تقييمه ${fmt(stats.rating)} من ٥ من ${fmt(stats.rating_count)} مستأجرين، ويرد على الطلبات في وقتها.`]);
    if (l.verified) hl.push(['shield', 'مؤجر موثّق', 'تحققنا من هوية المؤجر قبل ظهور الشارة على إعلانه.']);
    if (l.work_km != null) hl.push(['briefcase', `${fmt(l.work_km)} كم من عملك`, `المسافة المباشرة إلى ${esc(u.workplace.label)} <span data-travel="${l.id}"></span>`]);
    if (l.nearest_metro && l.nearest_metro.length) hl.push(['train', 'قريب من المترو', `أقرب محطة «${esc(l.nearest_metro[0].name)}» على بعد ${fmt(l.nearest_metro[0].distance_km)} كم.`]);
    hl.push(['refund', 'استرجاع كامل للعمولة', `لو ما وافق المؤجر خلال ${fmt(META.fees.approvalHours)} ساعة، ترجع لك العمولة كاملة.`]);
    hl.push(['lock', 'تواصل بدون أرقام جوال', 'الأسئلة والحجز والاتفاق على الاستلام كلها داخل المنصة.']);
    const highlights = `<section class="pdp-sec"><ul class="highlights">${hl.slice(0, 3).map(([ic, b, s]) => `<li>${icon(ic, 26)}<div><b>${b}</b><span>${s}</span></div></li>`).join('')}</ul></section>`;
    const about = `<section class="pdp-sec"><h3>عن السكن</h3><p class="about">${esc(l.about || '—')}</p></section>`;
    const videoSec = l.video ? `<section class="pdp-sec"><h3>فيديو الشقة</h3><video class="pdp-video" src="${esc(l.video)}" controls preload="metadata" playsinline></video></section>` : '';
    const share1 = isApt && availRooms[0] ? availRooms[0].share : l.price;
    const costSec = `<section class="pdp-sec" id="movein-cost"><h3>تكلفة الانتقال كاملة</h3><div class="cost-box">
      <div><span>إيجار أول شهر (تدفعه للمؤجر وقت الاستلام)</span><b>${fmt(share1)} ر.س</b></div>
      <div><span>عمولة الحجز (ترجع لو المؤجر ما وافق)</span><b>${fmt(META.fees.commission)} ر.س</b></div>
      <div class="tot"><span>المجموع عند الانتقال</span><b>${fmt(share1 + META.fees.commission)} ر.س</b></div></div>
      <ul class="cost-notes"><li>${icon('receipt', 16)}<span>${(l.bills || []).length ? `الفواتير المشمولة في الإيجار: <b>${l.bills.map(esc).join('، ')}</b>` : 'الفواتير غير مشمولة — تتقسّم بين الساكنين'}</span></li><li>${icon('calendar', 16)}<span>${l.min_months ? `أقل مدة سكن: <b>${fmt(l.min_months)} أشهر</b>` : 'بدون حد أدنى لمدة السكن'}</span></li></ul></section>`;
    const reviewsSec = `<section class="pdp-sec" id="host-reviews"><h3>تقييمات المؤجر</h3><div id="rv-box"><div class="skel" style="height:60px"></div></div></section>`;
    const roomsSec = isApt && l.rooms && l.rooms.length ? `<section class="pdp-sec"><h3>الغرف وحصّة كل فرد</h3><div class="room-cards">${l.rooms.map((rm) => `<div class="room-card ${rm.status !== 'available' ? 'off' : ''}">${icon('bed', 30)}<b>${esc(rm.name)}</b><small>${esc(rm.room_type)}${rm.size ? ` · ${fmt(rm.size)} م²` : ''}${rm.private_bath ? ' · حمام خاص' : ''}</small><div class="rc-price"><span>${fmt(rm.share)} ر.س</span>${Status(rm.status)}</div></div>`).join('')}</div><p class="fine">مجموع الحصص = ${fmt(l.total_rent)} ر.س (الإيجار الإجمالي). التوزيع حسب الغرفة وقد يكون غير متساوٍ.</p></section>` : '';
    const myTraits = (u && u.traits) || [];
    const traitsSec = `<section class="pdp-sec"><h3>المواصفات المطلوبة في الشريك</h3>${l.traits.length || l.age_from ? `<div class="trait-list">${l.traits.map((t) => `<span class="trait ${myTraits.includes(t) ? 'hit' : ''}">${icon('check', 15)}${esc(t)}</span>`).join('')}${l.age_from ? `<span class="trait">${icon('user', 15)}العمر ${fmt(l.age_from)}–${fmt(l.age_to)}</span>` : ''}</div>` : '<p class="muted">لم يحدّد المؤجر مواصفات — الكل مرحّب به.</p>'}</section>`;
    const occSec = l.occupants && l.occupants.length ? `<section class="pdp-sec"><h3>من يسكن حالياً</h3><div class="occupants">${l.occupants.map((o) => `<span class="occupant"><span class="av">${icon('user', 15)}</span>${esc(o.job || 'ساكن')}${o.age_band ? ` · ${esc(o.age_band)} سنة` : ''}</span>`).join('')}</div><p class="fine">معلومات مجمّعة بدون أسماء لحماية الخصوصية.</p></section>` : '';
    const amSec = l.am && l.am.length ? `<section class="pdp-sec"><h3>ما يقدّمه السكن</h3><ul class="amenities">${l.am.map((a) => `<li>${icon(AMENITY_ICONS[a] || 'check', 24)}<span>${esc(a)}</span></li>`).join('')}</ul></section>` : '';
    const metro = l.nearest_metro && l.nearest_metro.length ? `<h4 class="sub-h">أقرب محطات مترو الرياض</h4><ul class="metro-list">${l.nearest_metro.map((m) => `<li>${m.lines.map((ln) => `<span class="line-dot" style="background:${LINE_COLORS[ln] || '#999'}" title="المسار ${LINE_NAMES[ln] || ln}"></span>`).join('')}<span>${esc(m.name)}</span><span class="muted">${fmt(m.distance_km)} كم (مسافة مباشرة)</span></li>`).join('')}</ul><p class="src">المصدر: OpenStreetMap · المسافة الجوية وليست مسار المشي</p>` : (l.city === 'الرياض' ? `<p class="src">موقع الإعلان غير محدّد على الخريطة، لذلك لا نعرض قرب المترو.</p>` : '');
    const locSec = l.lat != null || metro ? `<section class="pdp-sec"><h3>الموقع</h3>${l.lat != null ? `<div id="detail-map"></div><p class="src">الموقع التقريبي — ${esc(l.area)}، ${esc(l.city)} · <a class="link sm" href="/map?near=${l.lat},${l.lng}&radius=3&g=${l.g}">إعلانات قريبة على الخريطة</a></p>` : ''}${metro}</section>` : '';
    const hostCard = `<section class="pdp-sec" id="host-sec"><h3>تعرّف على المؤجر ${l.top_host ? RS.TopHost() : ''}</h3>
      <div class="host-card">
        <a class="host-row" href="/profile/${l.owner_id}"><div class="av ${l.g}">${esc(l.host[0])}</div><div><b>${esc(l.host)}${l.age ? `، ${fmt(l.age)}` : ''}</b><span class="muted">${esc(l.job || 'مؤجر')}</span></div></a>
        <div class="host-stats">${l.verified ? `<span>${icon('shield', 16)}مؤجر موثّق</span>` : ''}${stats.rating_count ? `<span>${icon('star', 16)}${fmt(stats.rating)} من ٥ · ${fmt(stats.rating_count)} تقييم</span>` : ''}${stats.response_time ? `<span>${icon('clock', 16)}يرد ${stats.response_time}</span>` : ''}${sinceTxt ? `<span>${icon('calendar', 16)}عضو منذ ${sinceTxt}</span>` : ''}${stats.response_rate != null ? `<span>${icon('message', 16)}يرد في الوقت ${fmt(stats.response_rate)}٪</span>` : ''}</div>
        <button type="button" class="btn ghost" id="ask-btn" aria-expanded="false" aria-controls="ask-box">${icon('message', 18)}اسأل المؤجر داخل الموقع</button>
        <div id="ask-box" class="ask-box hide"><textarea id="ask-msg" rows="3" placeholder="سؤالك للمؤجر… (بدون أرقام تواصل)" aria-label="سؤالك للمؤجر"></textarea><button type="button" class="btn sm" id="ask-send">${icon('send', 16)}إرسال</button></div>
        <p class="fine">${icon('lock', 14)} لا تشارك رقم جوالك ولا تدفع خارج المنصة — كل التواصل داخل شير رنت.</p>
      </div></section>`;
    const rules = l.house_rules && l.house_rules.length ? l.house_rules : null;
    const know = `<section class="pdp-sec"><h3>أمور تهمك قبل الحجز</h3><div class="know-grid">
      <div><h4>قواعد الشقة</h4><ul>${rules ? rules.slice(0, 6).map((x) => `<li>${icon('check', 18)}<span>${esc(x)}</span></li>`).join('') : `<li>${icon('info', 18)}<span>لم يضع المؤجر قواعد خاصة — تتفقون عليها داخل الموقع.</span></li>`}</ul>${rules ? '<p class="fine">توافق على هذه القواعد عند الحجز.</p>' : ''}</div>
      <div><h4>الأمان والخصوصية</h4><ul><li>${icon('lock', 18)}<span>بدون أرقام جوال — التواصل داخل المنصة</span></li><li>${icon('user-check', 18)}<span>بياناتك تظهر للمؤجر بعد الدفع فقط</span></li><li>${icon('flag', 18)}<span>أبلغنا عن أي طلب دفع خارج المنصة</span></li></ul></div>
      <div><h4>سياسة الاسترداد</h4><ul><li>${icon('refund', 18)}<span>العمولة ترجع كاملة لو رفض المؤجر أو انتهت مهلة ${fmt(META.fees.approvalHours)} ساعة</span></li><li>${icon('banknote', 18)}<span>الإيجار تدفعه للمؤجر وقت الاستلام — ما نأخذ منه شي</span></li></ul><a class="link sm" href="/refunds">اقرأ السياسة كاملة</a></div>
    </div></section>`;

    const promoOn = META.promo && META.promo.active && META.fees.commission_list > META.fees.commission;
    const lines = (share, durKey) => {
      const d = durs.find((x) => x.key === durKey);
      return `<div><span class="u">حصّتك الشهرية</span><span>${fmt(share)} ر.س</span></div>
        ${d ? `<div><span class="u">إيجار ${esc(d.label)} (للمؤجر)</span><span>${fmt(share * d.months)} ر.س</span></div>` : ''}
        <div><span class="u">عمولة الحجز</span><span>${promoOn ? `<s>${fmt(META.fees.commission_list)}</s> ` : ''}${fmt(META.fees.commission)} ر.س</span></div>
        ${promoOn ? `<div><span>${esc(META.promo.label)}</span><span class="save">− ${fmt(META.fees.commission_list - META.fees.commission)} ر.س</span></div>` : ''}
        <div class="tot"><span>تدفع الآن</span><span>${fmt(META.fees.commission)} ر.س</span></div>`;
    };
    const share0 = isApt && availRooms[0] ? availRooms[0].share : l.price;
    const bookCard = l.is_full ? `<div class="book" id="listing-book"><div class="book-price"><b>${l.price_from ? 'من ' : ''}${fmt(l.price)} ر.س</b><span>شهرياً${isApt ? ' للفرد' : ''}</span></div>${isApt ? Slots(l) : ''}<div class="alert info">${icon('info', 18)}<span>اكتمل عدد الشركاء في هذا الإعلان. تصفّح إعلانات أخرى متاحة.</span></div><a class="btn ghost block" href="/browse?g=${l.g}">إعلانات مشابهة</a></div>`
      : `<div class="book" id="listing-book">
        <div class="book-price"><b id="book-price">${fmt(share0)} ر.س</b><span>شهرياً${isApt ? ' للفرد' : ''}</span></div>
        ${isApt ? Slots(l) : ''}
        <form class="book-form" id="book-form" novalidate>
          <div class="book-box">
            ${isApt ? `<label class="bb-cell full"><small>الغرفة</small><select name="room">${availRooms.map((rm) => `<option value="${rm.id}">${esc(rm.name)} · ${fmt(rm.share)} ر.س</option>`).join('')}</select></label>` : ''}
            <label class="bb-cell"><small>تاريخ الانتقال</small><input type="date" name="move" min="${todayPlus(0)}" value="${todayPlus(14)}" required></label>
            <label class="bb-cell split"><small>مدة السكن</small><select name="dur">${durs.map((d) => `<option value="${esc(d.key)}"${d.key === defDur ? ' selected' : ''}>${esc(d.label)}</option>`).join('')}<option value="">ما حدّدت</option></select></label>
          </div>
          <button class="btn brand block lg" type="submit">${isApt ? 'انضم كشريك' : 'احجز الغرفة'}</button>
        </form>
        <p class="book-note">ما يُدفع الإيجار الآن — تدفع عمولة الحجز فقط</p>
        <div class="book-lines" id="book-lines">${lines(share0, defDur)}</div>
      </div>`;
    const aside = `<aside class="book-aside" aria-label="الحجز">${bookCard}
      <ul class="book-assure"><li>${icon('check-circle', 18)}المؤجر يرد خلال ${fmt(META.fees.approvalHours)} ساعة</li><li>${icon('refund', 18)}لو رفض، ترجع العمولة كاملة</li><li>${icon('lock', 18)}كل التواصل داخل الموقع</li></ul>
      ${u ? `<div class="book-after">${RS.ReportLink('listing', l.id, 'الإبلاغ عن هذا الإعلان')}</div>` : ''}</aside>`;
    const sticky = l.is_full ? '' : `<div class="sticky-cta" id="sticky-cta"><div><b id="sticky-price">${l.price_from ? 'من ' : ''}${fmt(l.price)} ر.س</b><small>شهرياً${isApt ? ' للفرد' : ''} · عمولة ${fmt(META.fees.commission)} ر.س</small></div><a class="btn brand" id="sticky-book" href="/book/${l.id}">${isApt ? 'انضم كشريك' : 'احجز'}</a></div>`;

    mount(Nav('detail') + `
    <main class="wrap pdp" id="listing-detail">
      <a class="back-link" href="/browse?g=${l.g}${isApt ? '&kind=apartment' : ''}">${icon('chevron-right', 16)}رجوع للنتائج</a>
      <div class="pdp-head"><h1 class="d-title">${esc(title)}، ${esc(l.city)}</h1>
        <div class="d-acts">
          <button type="button" class="txt-btn" id="share-btn" aria-label="مشاركة الرابط">${icon('share', 16)}<span>مشاركة</span></button>
          <a class="txt-btn wa" href="${RS.waLink(`${title}، ${l.city} · ${fmt(l.price)} ر.س شهرياً\n${location.origin}/listing/${l.id}`)}" target="_blank" rel="noopener" aria-label="مشاركة على واتساب">${icon('message', 16)}<span>واتساب</span></a>
          <button type="button" class="txt-btn fav ${saved ? 'on' : ''}" data-fav="${l.id}" aria-pressed="${!!saved}" aria-label="حفظ في المفضلة" title="${saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}">${icon('heart', 16)}<span>حفظ</span></button>
          <button type="button" class="txt-btn cmp ${inCmp ? 'on' : ''}" data-cmp="${l.id}" aria-pressed="${!!inCmp}" aria-label="أضف للمقارنة" title="أضف للمقارنة">${icon('scale', 16)}<span>قارن</span></button>
        </div>
      </div>
      ${gallery}
      <div class="detail-grid">
        <article class="pdp-main">${overview}${hostSec}${highlights}${about}${videoSec}${roomsSec}${costSec}${traitsSec}${occSec}${amSec}${locSec}${hostCard}${reviewsSec}${know}</article>
        ${aside}
      </div>
      <div id="recent-viewed" class="pdp-recent"></div>
    </main>${sticky}` + Footer());
    bindNav();
    RS.loadReviews('rv-box', l.owner_id);
    RS.fillRecent('recent-viewed', l.id);
    $id('share-btn').addEventListener('click', async () => { const url = location.origin + '/listing/' + l.id; try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); toast('نُسخ الرابط', 'ok'); } } catch (_) { } });
    if (photos.length) { const urls = photos.map((p) => p.url); $id('gallery').addEventListener('click', (e) => { const t = e.target.closest('[data-i]'); if (t) Lightbox(urls, +t.dataset.i); else if (e.target.closest('#g-all')) Lightbox(urls, 0); }); }
    if (l.work_km != null && RS.fillTravel) RS.fillTravel(u.workplace, [l.id]);
    const bf = $id('book-form');
    if (bf) {
      const sync = () => {
        const rid = bf.elements.room ? +bf.elements.room.value : 0;
        const rm = rid ? availRooms.find((x) => x.id === rid) : null;
        const sh = rm ? rm.share : l.price;
        $id('book-lines').innerHTML = lines(sh, bf.elements.dur.value);
        $id('book-price').textContent = `${fmt(sh)} ر.س`;
        const p = new URLSearchParams(); if (bf.elements.move.value) p.set('move', bf.elements.move.value); p.set('dur', bf.elements.dur.value); if (rid) p.set('room', rid);
        bf.dataset.href = `/book/${l.id}?${p}`;
        const sb = $id('sticky-book'); if (sb) sb.href = bf.dataset.href;
        bf.querySelectorAll('.bb-cell.invalid').forEach((c) => c.classList.remove('invalid'));
      };
      bf.addEventListener('change', sync); bf.addEventListener('input', sync);
      bf.addEventListener('submit', (e) => { e.preventDefault(); const mv = bf.elements.move; if (!mv.value || mv.value < todayPlus(0)) { mv.closest('.bb-cell').classList.add('invalid'); toast('اختر تاريخ انتقال صحيح', 'err'); mv.focus(); return; } go(bf.dataset.href); });
      sync();
    }
    const askBtn = $id('ask-btn'), askBox = $id('ask-box');
    askBtn.addEventListener('click', () => { if (!requireLogin()) return; const open = askBox.classList.toggle('hide') === false; askBtn.setAttribute('aria-expanded', open); if (open) $id('ask-msg').focus(); });
    $id('ask-send').addEventListener('click', async () => {
      const msg = $id('ask-msg').value.trim();
      if (msg.length < 3) return toast('اكتب رسالتك', 'err');
      const old = askBox.querySelector('.guard-note'); if (old) old.remove();
      try {
        const res = await post(`/api/listings/${l.id}/inquiries`, { message: msg });
        toast('وصلت رسالتك للمؤجر — يرد عليك داخل الموقع', 'ok'); askBox.classList.add('hide'); askBtn.setAttribute('aria-expanded', 'false');
        if (res && res.conversation_id) go('/messages/' + res.conversation_id);
      } catch (e) {
        if (e.status === 400 && e.data && e.data.error === 'blocked') { askBox.insertAdjacentHTML('beforeend', `<div class="guard-note" role="alert">${icon('ban', 18)}<span>${esc(e.data.message)}</span></div>`); }
        else toast(errMsg(e), 'err');
      }
    });
    if (l.lat != null && window.L) {
      const map = L.map('detail-map', { scrollWheelZoom: false, attributionControl: true }).setView([l.lat, l.lng], 14);
      RS.baseMap(map);
      L.circle([l.lat, l.lng], { radius: 400, color: '#0B766C', fillColor: '#0E8576', fillOpacity: .16, weight: 2 }).addTo(map);
      L.marker([l.lat, l.lng], { icon: L.divIcon({ className: '', html: `<div class="home-pin ${isApt ? 'apt' : ''}"><span>${isApt ? 'شقة' : 'غرفة'}</span></div>`, iconSize: [0, 0], iconAnchor: [0, 0] }), keyboard: false }).addTo(map);
      if ((l.nearest_metro || []).length) api('/api/geo/metro').then(({ stations }) => {
        const pts = [[l.lat, l.lng]];
        l.nearest_metro.forEach((m) => {
          const st = stations.find((s) => s.name_ar === m.name);
          if (!st) return;
          pts.push([st.lat, st.lng]);
          L.marker([st.lat, st.lng], { icon: L.divIcon({ className: '', html: `<div class="metro-marker" style="background:${LINE_COLORS[m.lines[0]] || '#999'}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] }) })
            .bindTooltip(`محطة ${esc(m.name)} · ${fmt(m.distance_km)} كم`, { direction: 'top', offset: [0, -8] }).addTo(map);
        });
        if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
      }).catch(() => {});
    }
  });

  // ---------- BOOKING FLOW (tenant) ----------
  route('/book/:id', async (r) => {
    loadingPage();
    let l; try { l = await api('/api/listings/' + r.id); } catch (e) { if (e.status === 404) return notFound(); throw e; }
    if (l.is_full) { toast('اكتمل هذا الإعلان', 'err'); return go('/listing/' + l.id); }
    const u = user();
    const isApt = l.kind === 'apartment';
    const availRooms = isApt ? (l.rooms || []).filter((x) => x.status === 'available') : [];
    const qMove = r.q.get('move'), qDur = r.q.get('dur'), qRoom = +r.q.get('room');
    const moveDate = qMove && /^\d{4}-\d{2}-\d{2}$/.test(qMove) && qMove >= todayPlus(0) ? qMove : todayPlus(14);
    const duration = qDur !== null && (qDur === '' || META.durations.some((d) => d.key === qDur)) ? qDur : '6';
    const roomId = isApt ? (availRooms.some((x) => x.id === qRoom) ? qRoom : (availRooms[0] || {}).id) : null;
    const st = { step: 0, duration, roomId, traits: u?.traits?.slice() || [], pay: 'mada', paying: false, acceptRules: false, fields: { moveDate, name: u?.name || '', age: u?.age || '', job: u?.job || '' }, result: null };
    const F = mkField(st);
    const steps = ['التاريخ والمدة', 'بياناتك والتطابق', 'عمولة الحجز'];
    const room = () => isApt ? (l.rooms || []).find((x) => x.id === st.roomId) : null;
    const share = () => isApt ? (room() ? room().share : l.price) : l.price;
    const matched = () => l.traits.filter((t) => st.traits.includes(t));
    const pct = () => (l.traits.length ? Math.round((matched().length / l.traits.length) * 100) : 100);
    const durLabel = () => (META.durations.find((d) => d.key === st.duration) || {}).label || '—';
    const body = () => {
      if (st.step === 0) return `
        <h2>${isApt ? 'اختر غرفتك ومتى تنتقل' : 'متى تبي تنتقل؟'}</h2>
        <p class="muted">${isApt ? 'في الشقة الكاملة لكل غرفة حصّة مختلفة من الإيجار. اختر غرفتك، ثم تاريخ الانتقال.' : 'اختر تاريخ الانتقال ومدة السكن المتوقعة. المدة اختيارية وتساعد المؤجر يقرّر أسرع.'}</p>
        ${isApt ? `<div class="fld"><label>الغرفة</label><div class="room-pick" data-rooms>${(l.rooms || []).map((rm) => `<button type="button" class="pm ${st.roomId === rm.id ? 'on' : ''}" data-v="${rm.id}" ${rm.status !== 'available' ? 'disabled' : ''}><span><span class="radio"></span> <b>${esc(rm.name)}</b> <small>${esc(rm.room_type)}${rm.private_bath ? ' · حمام خاص' : ''}</small></span><span><b>${fmt(rm.share)} ر.س</b> ${rm.status !== 'available' ? Status(rm.status) : ''}</span></button>`).join('')}</div></div>` : ''}
        ${F.inp('moveDate', 'تاريخ الانتقال', `type="date" min="${todayPlus(0)}" required`)}
        <div class="fld"><label>مدة السكن <span class="muted">(اختياري)</span></label>
          <div class="dur" data-dur>${META.durations.map((d) => `<button type="button" class="pm ${st.duration === d.key ? 'on' : ''}" data-v="${d.key}"><b>${esc(d.label)}</b><small>${fmt(share() * d.months)} ر.س إجمالي الإيجار</small></button>`).join('')}<button type="button" class="pm ${st.duration === '' ? 'on' : ''}" data-v=""><b>ما حدّدت</b><small>أقرّر لاحقاً مع المؤجر</small></button></div>
        </div>
        <div class="inline-note">${icon('lock', 18)}<span>المؤجر ما يشوف بياناتك إلا بعد الدفع — وكل التواصل داخل الموقع.</span></div>`;
      if (st.step === 1) return `
        <h2>عرّفنا بنفسك</h2>
        <p class="muted">بياناتك تُعرض للمؤجر فقط بعد الدفع، عشان يقرّر الموافقة خلال ٤٨ ساعة.${!u ? ' <a class="link" href="/login?next=' + encodeURIComponent(location.pathname + location.search) + '">سجّل الدخول</a> لحفظ حجوزاتك ومتابعتها.' : ''}</p>
        ${u && st.fields.name && st.fields.age && st.fields.job && !st.editMe ? `<div class="me-card"><div class="av">${esc(String(st.fields.name)[0])}</div><div><b>${esc(st.fields.name)}، ${fmt(st.fields.age)}</b><span class="muted">${esc(st.fields.job)}</span></div><button type="button" class="link" data-edit-me>تعديل</button><input type="hidden" name="name" value="${esc(st.fields.name)}"><input type="hidden" name="age" value="${esc(st.fields.age)}"><input type="hidden" name="job" value="${esc(st.fields.job)}"></div>`
          : `<div class="two">${F.inp('name', 'الاسم الأول', 'placeholder="أحمد" required')}${F.inp('age', 'العمر', 'placeholder="27" inputmode="numeric" required')}</div>
        ${F.inp('job', 'المهنة', 'placeholder="مثال: محاسب، مهندس، طالب جامعي" required')}`}
        <div class="fld"><label>صفاتك</label>${chips(META.traits, st.traits, 'traits')}</div>
        <div class="match-box" id="match-box">
          <div class="match-head"><span>تطابقك مع مواصفات المؤجر</span><b class="${pct() < 50 ? 'low' : ''}">${fmt(pct())}٪</b></div>
          <div class="meter"><i class="${pct() < 50 ? 'low' : ''}" style="width:${pct()}%"></i></div>
          <div class="match-list">${l.traits.map((t) => `<span class="tag ${st.traits.includes(t) ? 'ok' : 'no'}">${icon(st.traits.includes(t) ? 'check' : 'x', 13)}${esc(t)}</span>`).join('')}</div>
          <p class="fine">${pct() === 100 ? 'ممتاز — تطابق كامل، فرصتك عالية بالموافقة.' : pct() >= 50 ? 'تطابق جيد. تقدر تكتب رسالة قصيرة للمؤجر توضّح فيها الباقي.' : 'تطابق منخفض — المؤجر قد يرفض. تقدر تكمّل، والعمولة ترجع لك كاملة لو رفض.'}</p>
        </div>
        ${F.ta('note', 'رسالة للمؤجر (اختياري)', 'عرّف بنفسك بسطرين…')}
        ${u ? `<p class="fine">${icon('sparkles', 14)} عُبّئت بياناتك من ملفك الشخصي — عدّلها هنا إن لزم، وتُحفظ صفاتك الجديدة في ملفك تلقائياً.</p>` : ''}`;
      return `<h2>عمولة الحجز ${PromoTag(META.fees.commission, META.fees.commission_list)}</h2>
        ${l.house_rules && l.house_rules.length ? `<div class="rules-accept" id="rules-accept"><h4>قواعد الشقة التي يضعها المؤجر</h4><ul class="rules-list">${l.house_rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><label class="consent"><input type="checkbox" id="accept-rules" ${st.acceptRules ? 'checked' : ''}> <span>أوافق على قواعد الشقة أعلاه وعلى <a href="/terms" target="_blank">شروط الحجز</a></span></label></div>` : ''}<p class="muted">تدفع الآن ${Price(META.fees.commission, META.fees.commission_list, 'ر.س')} فقط. حصّتك من الإيجار (${fmt(share())} ر.س/شهر) تدفعها للمؤجر وقت الاستلام.</p>${PayMethods(st.pay)}<div class="inline-note">${icon('refund', 18)}<span>لو ما وافق المؤجر خلال ٤٨ ساعة، تُرجع العمولة كاملة تلقائياً لنفس وسيلة الدفع.</span></div>`;
    };
    const Success = (res) => `
      <main class="wrap post"><div class="success wide" id="booking-success">
        <div class="ok-dot">${icon('check', 30)}</div><h1>تم استلام طلب حجزك!</h1>
        <p>رقم طلبك — احتفظ فيه لمتابعة الحالة داخل الموقع:</p><div class="ref">${esc(res.ref)}</div>
        <ol class="timeline">
          <li class="done"><span class="tdot">${icon('check', 14)}</span><div><b>دفعت عمولة الحجز ${fmt(res.amount)} ر.س</b><span>${esc(isApt ? (room() || {}).name || '' : l.room)} · ${esc(l.area)}، ${esc(l.city)} · الانتقال ${fmtDate(st.fields.moveDate)}${st.duration ? ' · ' + durLabel() : ''}</span></div></li>
          <li class="now"><span class="tdot">٢</span><div><b>بانتظار موافقة المؤجر (${fmt(META.fees.approvalHours)} ساعة)</b><span>${esc(l.host)} يشوف بياناتك ونسبة تطابقك ${fmt(res.match ? res.match.pct : pct())}٪ ويقرّر ${res.owner_deadline ? 'قبل ' + fmtDT(res.owner_deadline) : 'خلال ' + fmt(META.fees.approvalHours) + ' ساعة'}. لو رفض، ترجع لك العمولة كاملة.</span></div></li>
          <li><span class="tdot">٣</span><div><b>تأكيد الحجز والاستلام</b><span>بعد الموافقة تتفقون على موعد الاستلام داخل الموقع، وتدفع حصّتك ${fmt(res.share)} ر.س للمؤجر مباشرة.</span></div></li>
        </ol>
        <div class="row"><a class="btn" href="/booking/${esc(res.ref)}">متابعة الطلب</a>${u ? `<a class="btn ghost" href="/my/bookings">حجوزاتي</a>` : `<a class="btn ghost" href="/register?next=/my/bookings">أنشئ حساباً لحفظ الطلب</a>`}</div>
      </div></main>`;
    const paint = () => {
      if (st.step === 3) { mount(Nav('book') + Success(st.result) + Footer()); bindNav(); window.scrollTo(0, 0); return; }
      mount(Nav('book') + `
      <main class="wrap post" id="book-page">
        <div class="post-head"><a class="back-link" href="/listing/${l.id}">${icon('chevron-right', 16)}رجوع للإعلان</a><h1>${isApt ? 'الانضمام كشريك في ' + esc(l.unit_title) : 'حجز ' + esc(l.room) + ' في ' + esc(l.area)}</h1>${Prog(steps, st.step)}</div>
        <div class="post-grid">
          <form class="form" id="post-form" novalidate>${body()}
            <div class="form-nav">${st.step > 0 ? '<button type="button" class="btn ghost" data-nav="prev">السابق</button>' : ''}${st.step < 2 ? '<button type="submit" class="btn">التالي</button>' : `<button type="submit" class="btn brand" id="pay-btn" ${st.paying ? 'disabled' : ''}>${st.paying ? 'جارٍ الدفع…' : `ادفع ${fmt(META.fees.commission)} ريال واحجز`}</button>`}</div>
          </form>
          <aside class="summary" id="book-summary">
            <div class="sum-listing">${Img(l.cover, '', null, null, l.g === 'f' ? 'coral' : 'mint', isApt ? 'شقة' : 'غرفة')}<div><b>${isApt ? esc(l.unit_title) : `${esc(l.room)} · ${esc(l.area)}`}</b><span>${esc(l.area)}، ${esc(l.city)}${isApt ? ` · ${fmt(l.bedrooms)} غرف / ${fmt(l.bathrooms)} حمام` : ''}</span><span>${esc(l.host)}${l.verified ? ' · مؤجر موثّق' : ''}</span></div></div>
            <h3>تفاصيل الحجز</h3>
            ${isApt ? `<div class="sum-row"><span>الغرفة</span><b>${esc((room() || {}).name || '—')}</b></div>` : ''}
            <div class="sum-row"><span>حصّتك الشهرية</span><b>${fmt(share())} ر.س</b></div>
            <div class="sum-row"><span>تاريخ الانتقال</span><b>${st.fields.moveDate ? fmtDate(st.fields.moveDate) : '—'}</b></div>
            <div class="sum-row"><span>المدة</span><b>${st.duration ? durLabel() : 'غير محدّدة'}</b></div>
            ${st.step >= 1 ? `<div class="sum-row"><span>نسبة التطابق</span><b>${fmt(pct())}٪</b></div>` : ''}
            ${META.promo && META.promo.active ? `<div class="sum-row"><span>عمولة الحجز (السعر الأصلي)</span><b><s>${fmt(META.fees.commission_list)} ر.س</s></b></div><div class="sum-row"><span>${esc(META.promo.label)}</span><b style="color:var(--mint)">− ${fmt(META.fees.commission_list - META.fees.commission)} ر.س</b></div>` : ''}
            <div class="sum-total"><span>تدفع الآن (عمولة)</span><b>${fmt(META.fees.commission)} ريال</b></div>
            <p class="fine">الإيجار يُدفع للمؤجر وقت الاستلام · استرجاع كامل لو رفض المؤجر</p>
          </aside>
        </div></main>` + Footer());
      bindNav(); bind(); window.scrollTo(0, 0);
    };
    const submit = async () => {
      const ar = document.getElementById('accept-rules'); st.acceptRules = ar ? ar.checked : true;
      st.paying = true; paint();
      try {
        if (l.house_rules && l.house_rules.length && !st.acceptRules) { toast('وافق على قواعد الشقة أولاً', 'err'); st.paying = false; paint(); return; }
        const created = await post('/api/bookings', { listingId: l.id, roomId: st.roomId, moveDate: st.fields.moveDate, duration: st.duration || null, name: st.fields.name, age: Number(st.fields.age), job: st.fields.job, traits: st.traits, note: st.fields.note, pay: st.pay, accept_rules: st.acceptRules });
        // keep profile in sync (traits/age/job) so next booking is one click
        if (u) post('/api/auth/me', { traits: st.traits, age: Number(st.fields.age) || undefined, job: st.fields.job }, 'PATCH').then((r) => r && r.user && setUser(r.user)).catch(() => {});
        const [conf] = await Promise.all([confirmPayment(created.payment_id), new Promise((x) => setTimeout(x, 900))]);
        st.result = { ...created, ...conf }; st.step = 3;
      } catch (e) { toast(errMsg(e), 'err'); if (e.status === 409) { st.step = 0; } }
      st.paying = false; paint();
    };
    const bind = () => {
      const form = document.getElementById('post-form');
      form.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-rooms] .pm'); if (rm && !rm.disabled) { st.roomId = +rm.dataset.v; captureFields(st); paint(); return; }
        const d = e.target.closest('[data-dur] .pm'); if (d) { st.duration = d.dataset.v; captureFields(st); paint(); return; }
        if (e.target.closest('[data-edit-me]')) { captureFields(st); st.editMe = true; paint(); return; }
        const chip = e.target.closest('[data-chips] .chip'); if (chip) { const v = chip.dataset.v; st.traits = st.traits.includes(v) ? st.traits.filter((x) => x !== v) : [...st.traits, v]; captureFields(st); paint(); return; }
        const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paint(); return; }
        if (e.target.closest('[data-nav="prev"]')) { captureFields(st); st.step--; paint(); }
      });
      form.addEventListener('change', (e) => { captureFields(st); if (e.target.id === 'accept-rules') st.acceptRules = e.target.checked; if (e.target.name === 'moveDate') paint(); });
      form.addEventListener('submit', (e) => {
        e.preventDefault(); captureFields(st);
        if (st.step === 0 && (!requireFields(['moveDate']) || (isApt && !st.roomId))) { if (isApt && !st.roomId) toast('اختر غرفة متاحة', 'err'); return; }
        if (st.step === 1 && !requireFields(['name', 'age', 'job'])) return;
        if (st.step < 2) { st.step++; paint(); } else if (!st.paying) submit();
      });
    };
    paint();
  });

  // ---------- booking status by ref ----------
  const BookingCard = (b) => {
    const steps = [['pending_owner', 'بانتظار موافقة المؤجر'], ['approved', 'تمت الموافقة — اتفقوا على الاستلام'], ['moved_in', 'تم الاستلام']];
    const bad = ['declined', 'expired', 'cancelled'].includes(b.status);
    return `<div class="my-booking">
      <div class="panel-head"><div><div class="ref">${esc(b.ref)}</div></div>${Status(b.status)}</div>
      <div><b>${esc(b.room_name || (b.kind === 'apartment' ? 'شقة كاملة' : 'غرفة'))} · ${esc(b.district)}، ${esc(b.city)}</b><div class="muted">الانتقال ${fmtDate(b.move_date)}${b.duration_months ? ` · ${fmt(b.duration_months)} أشهر` : ''} · حصّتك ${fmt(b.share)} ر.س/شهر · تطابق ${fmt(b.match_pct)}٪</div></div>
      ${bad ? `<div class="alert ${b.status === 'declined' || b.status === 'expired' ? 'info' : 'warn'}">${icon('info', 18)}<span>${b.status === 'declined' ? 'رفض المؤجر الطلب — تم استرجاع العمولة كاملة.' : b.status === 'expired' ? 'انتهت مهلة المؤجر (٤٨ ساعة) بدون رد — تم استرجاع العمولة كاملة.' : 'تم إلغاء الطلب.'}</span></div>`
      : `<ol class="timeline">${steps.map(([k, t], i) => { const idx = steps.findIndex((s) => s[0] === b.status); return `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><span class="tdot">${i < idx ? icon('check', 14) : fmt(i + 1)}</span><div><b>${t}</b>${k === 'pending_owner' && b.status === 'pending_owner' ? `<span>المهلة تنتهي ${fmtDT(b.owner_deadline)} · لو رفض ترجع العمولة كاملة</span>` : ''}</div></li>`; }).join('')}</ol>`}
      ${b.status === 'pending_owner' && b.seen_at ? `<div class="seen-note">${icon('eye', 16)}<span>المؤجر شاف طلبك ${fmtDT(b.seen_at)}</span></div>` : ''}
      ${RS.ReviewBox(b, 'tenant')}
      <div class="row-actions"><a class="link" href="/listing/${b.listing_id}">عرض الإعلان</a>${RS.MovedInBtn(b)}${!bad && b.id ? `<button type="button" class="btn sm ghost" data-msg-booking="${b.id}">${icon('message', 16)}راسل المؤجر</button>` : ''}</div>
    </div>`;
  };
  const bindMsgButtons = () => document.querySelectorAll('[data-msg-booking]').forEach((b) => b.addEventListener('click', () => { if (!requireLogin()) return; b.disabled = true; RS.openConversation({ booking_id: +b.dataset.msgBooking }).finally(() => { b.disabled = false; }); }));
  route('/booking/:ref', async (r) => {
    loadingPage();
    let b; try { b = await api('/api/bookings/' + encodeURIComponent(r.ref)); } catch (e) { if (e.status === 404) return notFound(); if (e.status === 403) { return requireLogin(); } throw e; }
    mount(Nav('') + `<main class="wrap post slim">${BookingCard(b)}<div class="after-actions"><a class="btn ghost" href="/browse">تصفّح الغرف</a></div></main>` + Footer()); bindNav(); bindMsgButtons();
  });
  route('/my/bookings', async () => {
    if (!requireLogin()) return;
    loadingPage();
    const { bookings } = await api('/api/my/bookings');
    mount(Nav('') + `<main class="wrap post slim"><div class="sect-head"><div><span class="eyebrow">حسابي</span><h2>حجوزاتي</h2></div><a class="btn ghost sm" href="/browse">احجز غرفة جديدة</a></div>${bookings.length ? `<div class="stack">${bookings.map(BookingCard).join('')}</div>` : `<div class="empty"><h3>ما عندك حجوزات بعد</h3><p>تصفّح الغرف المتاحة واحجز من الموقع مباشرة.</p><a class="btn" href="/browse">تصفّح الغرف</a></div>`}</main>` + Footer()); bindNav(); bindMsgButtons();
  });

  // ---------- PHOTOGRAPHY ----------
  route('/photography', () => {
    window.scrollTo(0, 0);
    mount(Nav('photography') + `
    <main id="photography-page">
      <div class="wrap">
        <header class="page-head"><span class="eyebrow">خدمة التصوير الاحترافي · <s>${fmt(META.fees.photo_list)}</s> ${fmt(META.fees.photo)} ر.س مع النشر على المنصة ${PromoTag(META.fees.photo, META.fees.photo_list)}</span><h1>غرفتك تستاهل صور تبيّن جمالها</h1><p class="lead">الإعلانات المصوّرة باحتراف تجذب حجوزات أكثر وأسرع. مصوّر من شير رنت يزورك، يصوّر الغرفة والشقة، ونرفع الصور على إعلانك بشارة «تصوير شير رنت».</p></header>
        <div class="promo"><div class="promo-art">${Compare('photo-compare')}</div><div class="promo-copy"><span class="eyebrow">قارن بنفسك</span><h2>صورة الجوال مقابل الصورة الاحترافية</h2><p>اسحب المقبض يمين ويسار. إضاءة صحيحة، زوايا واسعة، وتعديل ألوان — الفرق واضح من أول نظرة، والمستأجر يقرّر أسرع.</p><a class="btn" href="/photography/book">احجز جلسة تصوير</a></div></div>
      </div>
      <section class="wrap sect"><div class="sect-head"><h2>كيف تشتغل الخدمة</h2></div>
        <div class="feature-grid">
          <div class="feat"><span class="ico">${icon('calendar', 22)}</span><h3>١ · احجز الموعد</h3><p>اختر اليوم والفترة المناسبة لك — مع إعلانك الجديد أو لإعلان موجود.</p></div>
          <div class="feat"><span class="ico">${icon('camera', 22)}</span><h3>٢ · زيارة المصوّر</h3><p>خلال ٤٨ ساعة، جلسة تصوير للغرفة والصالة والمطبخ والمرافق المشتركة. التنسيق داخل الموقع.</p></div>
          <div class="feat"><span class="ico">${icon('sparkles', 22)}</span><h3>٣ · صورك على إعلانك</h3><p>١٠–١٥ صورة معدّلة تُرفع مباشرة على إعلانك مع شارة «تصوير شير رنت».</p></div>
        </div></section>
      <section class="wrap sect"><div class="pricing two-up">
        <div class="pc"><span class="eyebrow">السعر ${PromoTag(META.fees.photo, META.fees.photo_list)}</span><div class="pc-price">${Price(META.fees.photo, META.fees.photo_list)} <small class="unit">للجلسة الواحدة</small></div><ul><li>تصوير احترافي مع النشر على المنصة</li><li>١٠–١٥ صورة معدّلة بجودة عالية</li><li>زيارة خلال ٤٨ ساعة في مدينتك</li><li>شارة «تصوير شير رنت» على الإعلان</li></ul><a class="btn brand block" href="/photography/book">احجز جلسة تصوير</a></div>
        <div class="pc mint"><span class="eyebrow">ليش تهم الصور؟</span><div class="pc-price"><b>٣×</b> <small class="unit">تواصل أكثر</small></div><ul><li>الإعلانات المصوّرة تظهر أعلى في النتائج</li><li>المستأجر يثق أكثر ويحجز أسرع</li><li>تقلّل الأسئلة والزيارات غير الجادة</li><li>صورك ملكك وتقدر تستخدمها بأي مكان</li></ul><a class="btn ghost block" href="/post/owner?photo=1">اعرض غرفتك مع التصوير</a></div>
      </div></section>
    </main>` + Footer());
    bindNav(); bindCompare('photo-compare');
  });

  route('/photography/book', async () => {
    if (!requireLogin()) return;
    const u = user();
    if (u.role !== 'owner' && u.role !== 'admin') { mount(Nav('photography') + `<main class="wrap post"><div class="success"><h1>خدمة للملاك</h1><p>حجز جلسة التصوير متاح لحسابات الملاك. حسابك الحالي مستأجر.</p><a class="btn" href="/photography">رجوع</a></div></main>` + Footer()); bindNav(); return; }
    let units = []; try { units = (await api('/api/owner/dashboard')).units; } catch { }
    const st = { step: 0, slot: '', pay: 'mada', paying: false, fields: { date: todayPlus(2), city: META.cities[0], unit_id: units[0]?.id || '' } };
    const F = mkField(st);
    const body = () => st.step === 0 ? `
        <h2>احجز جلسة تصوير</h2><p class="muted">السعر ${fmt(META.fees.photo)} ر.س شامل النشر على المنصة. بعد إنجاز الجلسة تظهر شارة «تصوير شير رنت» على إعلانات الشقة.</p>
        ${units.length ? F.sel('unit_id', 'الشقة', units.map((x) => [x.id, `${x.title} — ${x.district}، ${x.city}`])) : `<div class="alert info">${icon('info', 18)}<span>ما عندك شقق مضافة بعد — تقدر تحجز الجلسة الآن وتربطها لاحقاً من لوحتك.</span></div>`}
        <div class="two">${F.sel('city', 'المدينة', META.cities)}${F.inp('district', 'الحي', 'placeholder="مثال: حي الملقا" required')}</div>
        <div class="two">${F.inp('date', 'موعد الزيارة', `type="date" min="${todayPlus(1)}" required`)}<div class="fld"><label>الفترة</label><div class="slots" data-slots>${META.photoSlots.map((s) => `<button type="button" class="chip ${st.slot === s ? 'on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div></div>
        ${F.ta('notes', 'ملاحظات للمصوّر (اختياري)', 'مثال: الغرفة في الدور الثاني، فيه موقف…')}
        <div class="inline-note">${icon('camera', 18)}<span>يتواصل معك المصوّر داخل الموقع لتأكيد الموعد — بدون أرقام جوال.</span></div>` : `<h2>الدفع</h2>${PayMethods(st.pay)}`;
    const paint = () => {
      if (st.step === 2) { mount(Nav('photography') + `<main class="wrap post"><div class="success"><div class="ok-dot">${icon('check', 30)}</div><h1>تم حجز جلسة التصوير!</h1><p>موعدك يوم ${fmtDate(st.fields.date)} (${esc(st.slot)}) في ${esc(st.fields.district)}، ${esc(st.fields.city)}. يتواصل معك المصوّر داخل الموقع للتأكيد.</p><div class="row"><a class="btn" href="/dashboard">لوحة المالك</a><a class="btn ghost" href="/">الرئيسية</a></div></div></main>` + Footer()); bindNav(); return; }
      mount(Nav('photography') + `<main class="wrap post" id="photobook-page"><div class="post-head"><a class="back-link" href="/photography">${icon('chevron-right', 16)}رجوع لخدمة التصوير</a>${Prog(['الموعد والموقع', 'الدفع'], st.step)}</div>
        <div class="post-grid"><form class="form" id="post-form" novalidate>${body()}<div class="form-nav">${st.step > 0 ? '<button type="button" class="btn ghost" data-nav="prev">السابق</button>' : ''}${st.step === 0 ? '<button type="submit" class="btn">التالي</button>' : `<button type="submit" class="btn brand" ${st.paying ? 'disabled' : ''}>${st.paying ? 'جارٍ الدفع…' : `ادفع ${fmt(META.fees.photo)} ريال واحجز`}</button>`}</div></form>
        <aside class="summary"><span class="eyebrow">ملخص</span><h3>جلسة تصوير احترافي</h3><div class="sum-row"><span>الموعد</span><b>${st.fields.date ? fmtDate(st.fields.date) : '—'}</b></div><div class="sum-row"><span>الفترة</span><b>${st.slot || '—'}</b></div><div class="sum-row"><span>١٠–١٥ صورة معدّلة</span><b>مشمول</b></div><div class="sum-row"><span>النشر على المنصة</span><b>مشمول</b></div>${META.promo && META.promo.active ? `<div class="sum-row"><span>السعر الأصلي</span><b><s>${fmt(META.fees.photo_list)} ر.س</s></b></div><div class="sum-row"><span>${esc(META.promo.label)}</span><b style="color:var(--mint)">− ${fmt(META.fees.photo_list - META.fees.photo)} ر.س</b></div>` : ''}<div class="sum-total"><span>الإجمالي</span><b>${fmt(META.fees.photo)} ريال</b></div></aside></div></main>` + Footer());
      bindNav();
      const form = document.getElementById('post-form');
      form.addEventListener('click', (e) => { const s = e.target.closest('[data-slots] .chip'); if (s) { st.slot = s.dataset.v; captureFields(st); paint(); return; } const pm = e.target.closest('[data-pay]'); if (pm) { st.pay = pm.dataset.pay; paint(); return; } if (e.target.closest('[data-nav="prev"]')) { captureFields(st); st.step--; paint(); } });
      form.addEventListener('change', () => captureFields(st));
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); captureFields(st);
        if (st.step === 0) { if (!requireFields(['district', 'date'])) return; if (!st.slot) return toast('اختر الفترة المناسبة', 'err'); st.step = 1; paint(); return; }
        if (st.paying) return; st.paying = true; paint();
        try { const j = await post('/api/owner/photo-jobs', { unit_id: st.fields.unit_id ? Number(st.fields.unit_id) : undefined, city: st.fields.city, district: st.fields.district, date: st.fields.date, slot: st.slot, notes: st.fields.notes, method: st.pay }); await confirmPayment(j.payment_id); st.step = 2; } catch (err) { toast(errMsg(err), 'err'); }
        st.paying = false; paint();
      });
      window.scrollTo(0, 0);
    };
    paint();
  });

  route('/safety', () => { window.scrollTo(0, 0); mount(Nav('safety') + `<main class="wrap sect">${SafetyBlock()}</main>` + Footer()); bindNav(); });

  // ---------- AUTH ----------
  route('/login', (r) => {
    if (user()) return go(r.q.get('next') || '/');
    mount(Nav('') + `<main class="wrap"><form class="auth" id="login-form" novalidate>
      <div class="auth-head"><h1>تسجيل الدخول</h1></div>
      <h2>أهلاً بك في شير رنت</h2>
      <div class="fld-group">
        <div class="fld"><label for="l-email">البريد الإلكتروني</label><input id="l-email" name="email" type="email" dir="ltr" autocomplete="email" required></div>
        <div class="fld"><label for="l-pass">كلمة المرور</label><input id="l-pass" name="password" type="password" dir="ltr" autocomplete="current-password" required></div>
      </div>
      <div id="login-err"></div>
      <button class="btn brand block lg" type="submit">دخول</button>
      <p class="muted" style="text-align:center">ما عندك حساب؟ <a href="/register${r.q.get('next') ? '?next=' + encodeURIComponent(r.q.get('next')) : ''}">أنشئ حساباً</a></p>
      <div class="or-sep">أو جرّب حساباً تجريبياً</div>
      <div class="alert info">حسابات تجريبية: مالك <b dir="ltr">khalid@demo.sa / Owner123!</b> · مستأجر <b dir="ltr">ahmed@demo.sa / Tenant123!</b> · مدير <b dir="ltr">admin@rentshare.sa / Admin123!</b></div>
    </form></main>` + Footer()); bindNav();
    const f = document.getElementById('login-form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'جارٍ الدخول…';
      try { const { user: u } = await post('/api/auth/login', { email: f.email.value, password: f.password.value }); setUser(u); toast(`أهلاً ${u.name}`, 'ok'); go(r.q.get('next') || (u.role === 'owner' ? '/dashboard' : u.role === 'admin' ? '/admin' : '/')); }
      catch (err) { document.getElementById('login-err').innerHTML = `<div class="alert err">${icon('alert', 18)}<span>${esc(errMsg(err))}</span></div>`; btn.disabled = false; btn.textContent = 'دخول'; }
    });
  });
  route('/register', (r) => {
    if (user()) return go(r.q.get('next') || '/');
    const st = { role: r.q.get('role') === 'owner' ? 'owner' : 'tenant', gender: 'm' };
    const paint = () => {
      mount(Nav('') + `<main class="wrap"><form class="auth" id="reg-form" novalidate>
        <div class="auth-head"><h1>إنشاء حساب</h1></div>
        <h2>أهلاً بك في شير رنت</h2>
        <div class="role-pick" id="role-pick"><button type="button" class="pm ${st.role === 'tenant' ? 'on' : ''}" data-role="tenant"><b>مستأجر</b><small>أبحث عن غرفة أو شركاء</small></button><button type="button" class="pm ${st.role === 'owner' ? 'on' : ''}" data-role="owner"><b>مالك</b><small>عندي شقة أو غرف للتأجير</small></button></div>
        <div class="fld"><label>القسم</label><div class="seg big" id="reg-gender"><button type="button" data-g="m" class="${st.gender === 'm' ? 'on' : ''}">${st.role === 'owner' ? 'سكن شباب' : 'شاب'}</button><button type="button" data-g="f" class="${st.gender === 'f' ? 'on' : ''}">${st.role === 'owner' ? 'سكن بنات' : 'بنت'}</button></div></div>
        <div class="fld-group">
          <div class="fld"><label for="r-name">الاسم الأول</label><input id="r-name" name="name" autocomplete="given-name" required></div>
          <div class="fld"><label for="r-email">البريد الإلكتروني</label><input id="r-email" name="email" type="email" dir="ltr" autocomplete="email" required></div>
          <div class="fld"><label for="r-pass">كلمة المرور (٨ أحرف على الأقل)</label><input id="r-pass" name="password" type="password" dir="ltr" autocomplete="new-password" minlength="8" required></div>
        </div>
        ${st.role === 'tenant' ? `<div class="two"><div class="fld"><label for="r-age">العمر</label><input id="r-age" name="age" inputmode="numeric"></div><div class="fld"><label for="r-job">المهنة</label><input id="r-job" name="job"></div></div>` : ''}
        <label class="consent"><input type="checkbox" name="accept_terms" id="r-terms" required> <span>أوافق على <a href="/terms" target="_blank">الشروط والأحكام</a> و<a href="/privacy" target="_blank">سياسة الخصوصية</a>، وأن كل التواصل يتم داخل المنصة بدون تبادل أرقام الجوال.</span></label>
        <div id="reg-err"></div>
        <button class="btn brand block lg" type="submit">إنشاء الحساب</button>
        <p class="muted" style="text-align:center">عندك حساب؟ <a href="/login">سجّل الدخول</a></p>
      </form></main>` + Footer()); bindNav();
      const f = document.getElementById('reg-form');
      document.getElementById('role-pick').addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (b) { st.role = b.dataset.role; paint(); } });
      document.getElementById('reg-gender').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { st.gender = b.dataset.g; f.querySelectorAll('#reg-gender button').forEach((x) => x.classList.toggle('on', x === b)); } });
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!requireFields(['name', 'email', 'password'], 'reg-form')) return;
        if (!f.elements.accept_terms.checked) { document.getElementById('reg-err').innerHTML = `<div class="alert err">${icon('alert', 18)}<span>يجب الموافقة على الشروط وسياسة الخصوصية</span></div>`; return; }
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'جارٍ الإنشاء…';
        try { const { user: u } = await post('/api/auth/register', { name: f.elements.name.value, email: f.elements.email.value, password: f.elements.password.value, role: st.role, gender: st.gender, age: f.elements.age ? Number(f.elements.age.value) || undefined : undefined, job: f.elements.job ? f.elements.job.value : undefined, accept_terms: true, ref: r.q.get('ref') || undefined }); setUser(u); toast('تم إنشاء حسابك', 'ok'); go(r.q.get('next') || (u.role === 'owner' ? '/plans?welcome=1' : '/')); }
        catch (err) { document.getElementById('reg-err').innerHTML = `<div class="alert err">${icon('alert', 18)}<span>${esc(errMsg(err))}</span></div>`; btn.disabled = false; btn.textContent = 'إنشاء الحساب'; }
      });
    };
    paint();
  });
})();
