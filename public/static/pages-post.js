/* ShareRent — "List your room": four short steps, the fewest questions possible.
   1) what & where (room or whole flat, section, city, district, pin on a map)
   2) details (a single room: its type and rent · a whole flat: rent, rooms, flatmates and, only here, each room's share)
   3) photos & video (uploaded right away, before submitting)
   4) publish (preferences are optional and folded away) */
(() => {
  'use strict';
  const { fmt, esc, icon, todayPlus, api, post, META, user, toast, errMsg, route, go, mount, loadingPage, requireLogin, Nav, bindNav, Footer, Status, Prog, chips, Uploader } = RS;

  const CITY_CENTERS = { 'الرياض': [24.7136, 46.6753], 'جدة': [21.5433, 39.1728], 'الدمام': [26.4207, 50.0888], 'الخبر': [26.2794, 50.2083], 'مكة': [21.3891, 39.8579], 'المدينة': [24.5247, 39.5692] };
  const STEPS = ['النوع والمكان', 'التفاصيل', 'الصور والفيديو', 'النشر'];

  // ---- video box (one per flat), shared with the owner dashboard look ----
  const VideoBox = (elId, unit, onChange) => {
    const el = document.getElementById(elId); if (!el) return;
    const max = META.max_video_mb || 25;
    const paint = () => {
      el.innerHTML = unit.video ? `<video src="${esc(unit.video.url)}" controls preload="metadata" playsinline class="vid-prev"></video><div class="actions"><button type="button" class="btn sm ghost" data-vdel>حذف الفيديو</button></div>`
        : `<label class="drop">${icon('camera', 24)}<b>ارفع فيديو جولة في الشقة</b><span class="muted">اختياري · MP4 أو MOV · حتى ${fmt(max)} ميجابايت</span><input type="file" accept="video/*" hidden></label>`;
      const inp = el.querySelector('input[type=file]');
      if (inp) inp.addEventListener('change', async () => {
        const f = inp.files[0]; if (!f) return;
        if (f.size > max * 1024 * 1024) return toast(`الحد الأقصى للفيديو ${fmt(max)} ميجابايت`, 'err');
        el.querySelector('b').textContent = 'جارٍ رفع الفيديو…';
        const fd = new FormData(); fd.append('video', f, f.name);
        try { const r = await api(`/api/owner/units/${unit.id}/video`, { method: 'POST', body: fd }); unit.video = r.video; toast('تم رفع الفيديو', 'ok'); onChange && onChange(); } catch (e) { toast(errMsg(e), 'err'); }
        paint();
      });
      const del = el.querySelector('[data-vdel]');
      if (del) del.addEventListener('click', async () => { if (!confirm('حذف الفيديو؟')) return; try { await api(`/api/owner/units/${unit.id}/video`, { method: 'DELETE' }); unit.video = null; paint(); } catch (e) { toast(errMsg(e), 'err'); } });
    };
    paint();
  };

  // ---- map picker: click or drag the pin ----
  let pickMap = null;
  const MapPicker = (st, onPick) => {
    const box = document.getElementById('pick-map');
    if (!box) return;
    if (!window.L) { box.innerHTML = `<p class="muted" style="padding:16px">تعذّر تحميل الخريطة — تقدر تكمّل بدون تحديد الموقع.</p>`; return; }
    const center = st.lat != null ? [st.lat, st.lng] : CITY_CENTERS[st.city] || CITY_CENTERS['الرياض'];
    pickMap = L.map(box, { scrollWheelZoom: false }).setView(center, st.lat != null ? 15 : 11);
    RS.baseMap(pickMap);
    const pinIcon = L.divIcon({ className: '', html: '<div class="pick-pin"></div>', iconSize: [30, 42], iconAnchor: [15, 42] });
    let marker = null;
    const place = (lat, lng, label) => {
      if (!marker) { marker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(pickMap); marker.on('dragend', () => { const p = marker.getLatLng(); onPick(p.lat, p.lng); }); }
      else marker.setLatLng([lat, lng]);
      onPick(lat, lng, label);
    };
    if (st.lat != null) place(st.lat, st.lng);
    pickMap.on('click', (e) => place(e.latlng.lat, e.latlng.lng));
    MapPicker.place = (lat, lng, label) => { pickMap.setView([lat, lng], 15); place(lat, lng, label); };
    MapPicker.recenter = (city) => { if (!marker && CITY_CENTERS[city]) pickMap.setView(CITY_CENTERS[city], 11); };
    setTimeout(() => pickMap.invalidateSize(), 50);
  };

  // ---- "got a written ad?" — read a pasted WhatsApp/Haraj ad locally and fill what we can ----
  const AR_D = '٠١٢٣٤٥٦٧٨٩';
  const WORD_N = { 'غرفتين': 2, 'ثلاث': 3, 'ثلاثة': 3, 'اربع': 4, 'أربع': 4, 'اربعة': 4, 'أربعة': 4, 'خمس': 5, 'خمسة': 5, 'ست': 6, 'ستة': 6 };
  const parseAd = (raw) => {
    const t = String(raw || '').replace(/[٠-٩]/g, (d) => AR_D.indexOf(d)).replace(/(\d),(\d{3})/g, '$1$2').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه');
    const has = (re) => re.test(t);
    const out = {};
    if (has(/شقه\s*(كامله)?\s*.{0,20}(شركاء|شريك|مشاركه)|ابحث عن (شركاء|شريك)|شركاء/)) out.kind = 'apartment'; else if (has(/غرفه|غرف للايجار|سرير/)) out.kind = 'room';
    if (has(/بنات|طالبات|موظفات|نساء|للبنات/)) out.g = 'f'; else if (has(/شباب|عزاب|رجال|موظفين|للشباب/)) out.g = 'm';
    const city = META.cities.find((c) => t.includes(c.replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')) || (c === 'مكة' && t.includes('مكه')));
    if (city) out.city = city;
    const dm = /حي\s+(ال[\u0621-\u064A]{2,}|[\u0621-\u064A]{3,})/.exec(String(raw || ''));
    if (dm) out.district = dm[1];
    const yearly = has(/سنوي|سنويا|بالسنه|في السنه/);
    let m = /(\d{3,6})\s*(?:ريال|ر\.?\s?س|sar|﷼)/i.exec(t) || /(?:ايجار|الايجار|السعر|سعر|المبلغ)[^\d]{0,20}(\d{3,6})/.exec(t);
    if (m) { let n = +m[1]; if (yearly && n > 6000) n = Math.round(n / 12); if (n >= 300 && n <= 30000) out.rent = n; }
    if (has(/ماستر/)) out.roomType = 'غرفة ماستر'; else if (has(/سرير|غرفه مشتركه/)) out.roomType = 'سرير في غرفة مشتركة'; else if (out.kind === 'room') out.roomType = 'غرفة مفردة';
    if (has(/حمام\s*خاص|دوره\s*مياه\s*خاصه|دورة مياه خاصة/)) out.privateBath = true;
    m = /(\d{1,2})\s*غرف/.exec(t); if (m && +m[1] >= 1 && +m[1] <= 12) out.rooms = +m[1];
    else { const w = Object.keys(WORD_N).find((k) => new RegExp('(^|\\s)' + k + '\\s+غرف').test(t) || (k === 'غرفتين' && t.includes(k))); if (w) out.rooms = WORD_N[w]; }
    const AM = [['مكيف', /مكيف|تكييف|مكيفات/], ['حمام خاص', /حمام\s*خاص/], ['مطبخ مشترك', /مطبخ/], ['غسالة', /غساله/], ['إنترنت', /انترنت|واي\s?فاي|wifi|فايبر/i], ['موقف سيارة', /موقف|مواقف/], ['مفروشة', /مفروش|مؤثث|موثث/], ['قريبة من المترو', /مترو/]];
    out.am = AM.filter(([, re]) => re.test(t)).map(([n]) => n);
    if (has(/شامل|يشمل|مع الفواتير|شامله/)) out.bills = [['الكهرباء', /كهرب/], ['الماء', /الماء|المويه|مياه/], ['الإنترنت', /انترنت|واي\s?فاي|wifi/i], ['الغاز', /غاز/]].filter(([, re]) => re.test(t)).map(([n]) => n);
    m = /(?:اقل\s*مده|لا يقل عن|حد ادنى)[^\d]{0,10}(\d{1,2})\s*(?:شهر|اشهر|شهور)/.exec(t); if (m) out.minMonths = +m[1]; else if (has(/عقد\s*سنوي|اقل\s*مده\s*سنه/)) out.minMonths = 12;
    // description without phone numbers, links or "message me on WhatsApp"
    const about = String(raw || '').replace(/(?:\+?\s?966|00966|0)?\s?5(?:[\s-]?[\d٠-٩]){8}|[\d٠-٩](?:[\s-]?[\d٠-٩]){6,}/g, '').replace(/https?:\/\/\S+/g, '').replace(/(?:للتواصل|تواصل|واتس\S*|whats\S*|اتصل|جوال)[^،.\n]*/gi, '').replace(/[\s،.]+$/, '').replace(/\n{3,}/g, '\n\n').trim();
    if (about.length >= 20) out.about = about.slice(0, 900);
    return out;
  };

  route('/post', () => go('/post/owner'));
  route('/post/:role', async (r) => {
    if (r.role === 'seeker') return go('/browse');
    if (!requireLogin()) return;
    const u = user();
    if (u.role === 'tenant') { loadingPage(); return RS.switchMode('owner', location.pathname + location.search); }
    loadingPage();
    let dash; try { dash = await api('/api/owner/dashboard'); } catch (e) { return RS.errorPage(e); }
    const sub = dash.subscription;
    const st = {
      step: 0, kind: 'room', unitId: null, pickExisting: false, g: u.gender || 'm', city: META.cities[0], district: '', lat: null, lng: null, geoLabel: '',
      roomType: 'غرفة مفردة', privateBath: false, roomRent: '', flatRooms: 3,
      bedrooms: 3, totalRent: '', partners: 3, ownerLives: false, customShares: false, rooms: [], am: ['مكيف'],
      more: false, title: '', bathrooms: '', size: '', about: '',
      roomId: null, prefs: false, traits: [], ageFrom: '', ageTo: '', partnerNote: '', availableFrom: '', minMonths: '', bills: [], feature: false,
      busy: false, result: null,
    };
    const unit = () => dash.units.find((x) => x.id === st.unitId);
    const coveredBySub = (need) => !!(sub.plan && ['active', 'expiring'].includes(sub.status) && sub.used + need <= sub.roomLimit);
    const need = () => (st.kind === 'room' ? 1 : st.partners);

    // whole flat: rooms and their shares (even split unless the owner asks for a custom one)
    const syncRooms = () => {
      const n = Math.max(1, Math.min(12, +st.bedrooms || 1));
      while (st.rooms.length < n) st.rooms.push({ name: `غرفة ${st.rooms.length + 1}`, room_type: st.rooms.length === 0 ? 'غرفة ماستر' : 'غرفة مفردة', share: 0, private_bath: st.rooms.length === 0 });
      st.rooms.length = n;
      if (!st.customShares) { const total = +st.totalRent || 0; const base = Math.floor(total / n); st.rooms.forEach((rm) => { rm.share = base; }); st.rooms[0].share += total - base * n; }
      st.partners = Math.max(1, Math.min(st.partners, n - (st.ownerLives ? 1 : 0)));
    };
    const sharesSum = () => st.rooms.reduce((s, rm) => s + (+rm.share || 0), 0);

    const Stepper = (key, min, max, label) => `<div class="stepper"><span>${label}</span><div class="stp"><button type="button" data-dec="${key}" ${st[key] <= min ? 'disabled' : ''} aria-label="أقل">−</button><b>${fmt(st[key])}</b><button type="button" data-inc="${key}" ${st[key] >= max ? 'disabled' : ''} aria-label="أكثر">+</button></div></div>`;
    const Choice = (attr, val, on, title, sub2, ic) => `<button type="button" class="kind-card ${on ? 'on' : ''}" ${attr}="${val}">${icon(ic, 26)}<b>${title}</b><small>${sub2}</small></button>`;
    const Toggle = (attr, on, label) => `<label class="tgl"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><span>${label}</span></label>`;

    const stepWhatWhere = () => `
      ${dash.units.length ? `<div class="existing-row">${icon('building', 18)}<span>عندك ${fmt(dash.units.length)} ${dash.units.length === 1 ? 'شقة مضافة' : 'شقق مضافة'} من قبل؟</span><button type="button" class="link" data-existing>انشر منها</button></div>` : ''}
      ${!st.unitId ? `<details class="more paste" ${st.pasteOpen ? 'open' : ''} data-paste><summary>${icon('sparkles', 16)} عندك إعلان مكتوب؟ <span class="muted">الصقه ونعبّي البيانات عنك</span></summary>
        <textarea id="paste-ad" rows="5" placeholder="الصق نص إعلانك من الواتساب أو حراج… مثال: غرفة ماستر للشباب في حي الملقا بالرياض، 1800 ريال شهرياً شامل الكهرباء والانترنت، مكيفة ومفروشة"></textarea>
        <button type="button" class="btn sm" data-parse>${icon('sparkles', 16)}عبّي البيانات</button></details>` : ''}
      <h2>وش تعرض؟</h2>
      <div class="kind-grid">${Choice('data-kind', 'room', st.kind === 'room', 'غرفة في شقة', 'غرفة وحدة، وباقي الشقة مسكون', 'bed')}${Choice('data-kind', 'apartment', st.kind === 'apartment', 'شقة كاملة مع شركاء', 'تدوّر شركاء يتقاسمون الشقة', 'building')}</div>
      <div class="fld"><label>القسم</label><div class="seg" data-seg="g"><button type="button" data-v="m" class="${st.g === 'm' ? 'on' : ''}">شباب</button><button type="button" data-v="f" class="${st.g === 'f' ? 'on' : ''}">بنات</button></div></div>
      <div class="two"><div class="fld"><label for="f-city">المدينة</label><select id="f-city" data-f="city">${META.cities.map((c) => `<option ${st.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="fld"><label for="f-district">الحي</label><input id="f-district" data-f="district" value="${esc(st.district)}" placeholder="مثال: الملقا" autocomplete="off"></div></div>
      <div class="fld"><label>مكان الشقة على الخريطة <span class="muted">(اضغط على الخريطة أو اسحب الدبوس)</span></label>
        <div class="geo-search"><input class="sel-sm" id="u-geo" style="width:100%" placeholder="ابحث عن الحي أو محطة المترو…" autocomplete="off"><div class="geo-results" id="u-geo-res" style="display:none"></div></div>
        <div id="pick-map" class="pick-map"></div>
        <div class="src" id="pick-label">${st.lat != null ? `${icon('pin', 14)} تم تحديد الموقع${st.geoLabel ? ' · ' + esc(st.geoLabel) : ''}` : 'الموقع اختياري، لكنه يُظهر إعلانك على الخريطة وقرب المترو. يظهر للزوار بشكل تقريبي فقط.'}</div></div>`;

    const stepDetails = () => st.kind === 'room' ? `
      <h2>تفاصيل الغرفة</h2>
      <div class="two"><div class="fld"><label for="f-rent">إيجار الغرفة الشهري (ريال)</label><input id="f-rent" data-f="roomRent" type="number" inputmode="numeric" min="300" value="${esc(st.roomRent)}" placeholder="1500"></div>
        <div class="fld"><label for="f-rtype">نوع الغرفة</label><select id="f-rtype" data-f="roomType">${META.roomTypes.map((t) => `<option ${st.roomType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
      ${Toggle('data-t="privateBath"', st.privateBath, 'فيها حمام خاص')}
      ${Stepper('flatRooms', 1, 12, 'كم غرفة في الشقة كلها؟')}
      <div class="fld"><label>المميزات</label>${chips(META.amenities, st.am, 'am')}</div>
      ${More()}`
      : (syncRooms(), `
      <h2>تفاصيل الشقة</h2>
      <div class="fld"><label for="f-total">الإيجار الشهري للشقة كاملة (ريال)</label><input id="f-total" data-f="totalRent" type="number" inputmode="numeric" min="300" value="${esc(st.totalRent)}" placeholder="5400"></div>
      ${Stepper('bedrooms', 1, 12, 'عدد غرف النوم')}
      ${Toggle('data-t="ownerLives"', st.ownerLives, 'أنا ساكن في الشقة وأدوّر شركاء معي')}
      ${Stepper('partners', 1, Math.max(1, st.bedrooms - (st.ownerLives ? 1 : 0)), 'كم شريك تحتاج؟')}
      <div class="fld"><label>حصة كل غرفة من الإيجار</label>
        ${!st.customShares ? `<div class="even-note">${icon('scale', 16)}<span>${+st.totalRent ? `كل غرفة تقريباً <b>${fmt(Math.floor(+st.totalRent / st.rooms.length))} ر.س</b> شهرياً (توزيع متساوي)` : 'نوزّع الإيجار على الغرف بالتساوي تلقائياً'}</span><button type="button" class="link" data-custom-shares>توزيع مختلف</button></div>`
        : `<div class="share-split" id="shares">${st.rooms.map((rm, i) => `<div class="share-row"><div class="sr-main"><input class="sel-sm" data-rn="${i}" value="${esc(rm.name)}" aria-label="اسم الغرفة"><select class="sel-sm" data-rt="${i}" aria-label="نوع الغرفة">${META.roomTypes.map((t) => `<option ${rm.room_type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><label class="tgl sm"><input type="checkbox" data-rb="${i}" ${rm.private_bath ? 'checked' : ''}><span>حمام خاص</span></label></div><input class="sel-sm" type="number" data-rs="${i}" value="${rm.share}" min="0" aria-label="الحصة"></div>`).join('')}
            <div class="share-total ${sharesSum() === +st.totalRent ? 'ok' : 'bad'}"><span>المجموع</span><b>${fmt(sharesSum())} / ${fmt(st.totalRent || 0)} ر.س ${sharesSum() === +st.totalRent ? '✓' : '— لازم يساوي إيجار الشقة'}</b></div>
            <button type="button" class="link" data-even>رجّع التوزيع المتساوي</button></div>`}</div>
      <div class="fld"><label>المميزات</label>${chips(META.amenities, st.am, 'am')}</div>
      ${More()}`);

    const More = () => `<details class="more" ${st.more ? 'open' : ''} data-more><summary>تفاصيل إضافية <span class="muted">(اختياري)</span></summary>
      <div class="two">${st.kind === 'apartment' ? `<div class="fld"><label for="f-bath">عدد الحمامات</label><input id="f-bath" data-f="bathrooms" type="number" min="1" max="8" value="${esc(st.bathrooms)}" placeholder="${fmt(Math.max(1, Math.round(st.bedrooms / 2)))}"></div>` : ''}<div class="fld"><label for="f-size">المساحة م²</label><input id="f-size" data-f="size" type="number" inputmode="numeric" value="${esc(st.size)}"></div></div>
      <div class="fld"><label for="f-title">عنوان الإعلان</label><input id="f-title" data-f="title" value="${esc(st.title)}" placeholder="${esc(autoTitle())}"></div>
      <div class="fld"><label for="f-about">عن السكن</label><textarea id="f-about" data-f="about" rows="3" placeholder="عرّف بالسكن والساكنين الحاليين… (بدون أرقام تواصل)">${esc(st.about)}</textarea></div></details>`;
    const autoTitle = () => st.kind === 'room' ? `${st.roomType} في ${st.district ? 'حي ' + st.district.replace(/^حي\s*/, '') : 'شقة مشتركة'}` : `شقة ${st.district ? st.district.replace(/^حي\s*/, '') : ''} — ${fmt(st.bedrooms)} غرف`.replace('شقة  —', 'شقة —');

    const stepMedia = () => { const un = unit(); return `
      <h2>الصور والفيديو</h2>
      <p class="muted">الإعلانات اللي فيها ٥ صور أو أكثر تجذب حجوزات أكثر بكثير. صوّر الغرفة والصالة والمطبخ والحمام بإضاءة النهار.</p>
      <div id="post-uploader"></div>
      <h3 class="sub-h">فيديو جولة <span class="muted">(اختياري)</span></h3><div id="post-video"></div>
      <div class="choice" style="margin-top:12px"><button type="button" class="addon soon" disabled aria-disabled="true"><span class="chk"></span><span class="addon-t"><b>تصوير احترافي من شير رنت</b><small>الخدمة متوقفة مؤقتاً.</small></span><span class="addon-p"><span class="soon-pill">قريباً</span></span></button></div>
      ${un && !(un.photos || []).length ? `<p class="fine">${icon('info', 14)} تقدر تكمّل بدون صور وترفعها بعدين من لوحة المالك.</p>` : ''}`; };

    const stepPublish = () => { const un = unit() || { rooms: [] }; const avail = un.rooms.filter((x) => x.status === 'available'); const covered = coveredBySub(need()); return `
      <h2>آخر خطوة</h2>
      ${st.pickExisting ? `<div class="kind-grid">${Choice('data-kind', 'room', st.kind === 'room', 'غرفة في الشقة', 'غرفة وحدة متاحة', 'bed')}${Choice('data-kind', 'apartment', st.kind === 'apartment', 'الشقة كاملة مع شركاء', 'شركاء يتقاسمون الشقة', 'building')}</div>` : ''}
      ${st.kind === 'room' && (st.pickExisting || avail.length > 1) ? `<div class="fld"><label>الغرفة المعروضة</label><div class="room-pick" data-rooms>${un.rooms.map((rm) => `<button type="button" class="pm ${st.roomId === rm.id ? 'on' : ''}" data-v="${rm.id}" ${rm.status !== 'available' ? 'disabled' : ''}><span><span class="radio"></span> <b>${esc(rm.name)}</b> <small>${esc(rm.room_type)}${rm.private_bath ? ' · حمام خاص' : ''}</small></span><span><b>${fmt(rm.share)} ر.س</b> ${rm.status !== 'available' ? Status(rm.status) : ''}</span></button>`).join('')}</div></div>` : ''}
      ${st.kind === 'apartment' && st.pickExisting ? Stepper('partners', 1, Math.max(1, avail.length), 'كم شريك تحتاج؟') : ''}
      <section class="who-box">
        <h3>${icon('user', 18)} ${st.kind === 'apartment' ? 'مواصفات الشركاء المطلوبين' : 'مواصفات المستأجر المطلوب'}</h3>
        <p class="fine">تظهر في إعلانك، وكل مستأجر يشوف نسبة تطابقه معها قبل ما يحجز — فتوصلك طلبات تناسبك أكثر.</p>
        <div class="fld"><label>الصفات</label>${chips(META.traits, st.traits, 'traits')}</div>
        <div class="two"><div class="fld"><label for="f-af">العمر من</label><input id="f-af" data-f="ageFrom" type="number" min="16" max="90" value="${esc(st.ageFrom)}" placeholder="مثلاً ٢٢"></div><div class="fld"><label for="f-at">إلى</label><input id="f-at" data-f="ageTo" type="number" min="16" max="90" value="${esc(st.ageTo)}" placeholder="مثلاً ٣٥"></div></div>
        <div class="fld"><label for="f-pnote">مواصفات أو شروط إضافية <span class="muted">(اختياري)</span></label><textarea id="f-pnote" data-f="partnerNote" rows="2" maxlength="300" placeholder="مثلاً: موظف بدوام ثابت، يحافظ على النظافة والهدوء بعد ١١ مساءً، بدون ضيوف مبيت… (بدون أرقام تواصل)">${esc(st.partnerNote)}</textarea></div>
      </section>
      <details class="more" ${st.prefs ? 'open' : ''} data-prefs><summary>تفاصيل السكن <span class="muted">(اختياري)</span></summary>
        <div class="two"><div class="fld"><label for="f-avail">متاحة من</label><input id="f-avail" data-f="availableFrom" type="date" min="${todayPlus(0)}" value="${esc(st.availableFrom)}"></div>
          <div class="fld"><label for="f-min">أقل مدة سكن</label><select id="f-min" data-f="minMonths"><option value="">بدون حد أدنى</option>${[3, 6, 12].map((m) => `<option value="${m}" ${String(st.minMonths) === String(m) ? 'selected' : ''}>${m === 12 ? 'سنة' : fmt(m) + ' أشهر'}</option>`).join('')}</select></div></div>
        <div class="fld"><label>الفواتير المشمولة في الإيجار</label>${chips(META.bills || [], st.bills, 'bills')}</div></details>
      ${META.fees.payments_paused && !covered ? `<div class="launch-note">${icon('tag', 16)}<span><b>النشر مجاني حالياً</b> — إعلانك يوصل لفريق المنصة للمراجعة، وينتشر أول ما نوافق عليه (عادةً خلال ساعات). يوصلك إشعار وإيميل.</span></div>` : covered ? `<div class="match-box"><div class="match-head"><span>رسوم الإعلان</span><b>مشمول في اشتراكك</b></div><p class="fine">اشتراكك الحالي يغطي هذا الإعلان.</p></div>` : `
      <div class="fld"><label>اختر الباقة</label>
      <div class="pkg-pick">
        <button type="button" class="pkg ${!st.feature ? 'on' : ''}" data-pkg="basic"><span class="radio"></span><span class="pkg-b"><b>باقة عرض الإعلان</b><span class="pkg-p">${META.fees.listing === 0 ? 'مجاناً' : fmt(META.fees.listing)} <small>${META.fees.listing_list > META.fees.listing ? `<s>${fmt(META.fees.listing_list)}</s> ` : ''}${META.fees.listing === 0 ? '' : 'ريال '}/ ${fmt(META.fees.listing_days)} يوم${META.fees.listing_until ? ' · ' + RS.FeeUntil('listing') : ''}</small></span>
          <ul>${RS.PKG_ITEMS().map((t) => `<li>${icon('check', 13)}<span>${t}</span></li>`).join('')}</ul></span></button>
        <button type="button" class="pkg feat ${st.feature ? 'on' : ''}" data-pkg="featured"><span class="radio"></span><span class="pkg-b"><span class="pkg-tag">${icon('star', 12, 'fill')} ظهور أكبر</span><b>عرض الإعلان + مميّز</b><span class="pkg-p">${fmt(META.fees.listing + META.fees.featured)} <small>ريال (${META.fees.listing === 0 ? 'العرض مجاني' : fmt(META.fees.listing) + ' للعرض'} + ${fmt(META.fees.featured)} للتمييز)</small></span>
          <ul><li>${icon('check', 13)}<span>كل مزايا باقة العرض</span></li>${RS.FEAT_ITEMS().map((t) => `<li>${icon('star', 13, 'fill')}<span>${t} — أول ${fmt(META.fees.featured_days)} أيام</span></li>`).join('')}</ul></span></button>
      </div></div>
      ${META.fees.listing === 0 && META.fees.listing_list ? `<div class="launch-note">${icon('tag', 16)}<span><b>${esc((META.promo && META.promo.label) || 'عرض الإطلاق')}</b>: نشر الإعلان مجاني ${RS.FeeUntil('listing')} بدل ${fmt(META.fees.listing_list)} ريال</span></div>` : ''}
      <p class="fine">${icon('lock', 14)} ${total() ? `تدفع ${fmt(total())} ر.س الحين` : 'تنشره الحين مجاناً'} وينتشر إعلانك مباشرة لمدة ${fmt(META.fees.listing_days)} يوم. فريق المنصة يراجعه بعد النشر، ولو فيه مشكلة ونزّلناه ترجع لك الرسوم كاملة.</p>`}`; };
    const total = () => META.fees.listing + (st.feature ? META.fees.featured : 0);

    const Success = () => { const s = st.result.status; return `<main class="wrap post"><div class="success wide"><div class="ok-dot">${icon('check', 30)}</div>
      <h1>${s === 'active' ? (st.result.with_featured ? 'تم نشر إعلانك مميّزاً!' : 'تم نشر إعلانك!') : s === 'pending_review' ? 'إعلانك وصل للمراجعة ✓' : s === 'awaiting_payment' ? 'باقي الدفع' : 'تم حفظ الإعلان كمسودة'}</h1>
      <p>${s === 'pending_review' ? 'فريق المنصة بيراجع الإعلان وينشره أول ما يوافق — عادةً خلال ساعات. يوصلك إشعار وإيميل، وتقدر تتابع حالته من «الإعلانات» في لوحة المالك.' : s === 'active' ? `إعلانك ظاهر الآن للمستأجرين${st.result.with_featured ? ` ومميّز أول ${fmt(META.fees.featured_days)} أيام` : ''}. فريق المنصة يراجعه خلال وقت قصير. لما يوصلك طلب حجز أكّد إن الغرفة متاحة ووافق — بعدها المستأجر يدفع العمولة وتنفتح المحادثة بينكم.` : s === 'awaiting_payment' ? (total() ? `باقي الدفع: ادفع ${fmt(total())} ر.س وينتشر إعلانك مباشرة.` : 'باقي خطوة: اضغط «انشر مجاناً» وينتشر إعلانك مباشرة.') : 'تقدر تنشره من لوحة المالك متى ما جهزت.'}</p>
      <div class="row">${s === 'awaiting_payment' ? `<button type="button" class="btn" data-pay-listing="${st.result.id}" data-featured="${st.feature ? 1 : 0}">${total() ? `ادفع ${fmt(total())} ريال وانشر` : 'انشر مجاناً'}</button>` : ''}<a class="btn ${s === 'awaiting_payment' ? 'ghost' : ''}" href="/dashboard/listings">لوحة المالك</a>${s === 'active' ? `<a class="btn ghost" href="/listing/${st.result.id}">عرض الإعلان</a>` : ''}</div></div></main>`; };

    const Summary = () => { const un = unit(); const rent = st.kind === 'room' ? +st.roomRent || (un && (un.rooms.find((x) => x.id === st.roomId) || {}).share) : +st.totalRent || (un && un.total_rent); return `<aside class="summary" id="post-summary"><span class="eyebrow">ملخص</span><h3>${st.kind === 'apartment' ? 'شقة كاملة مع شركاء' : 'غرفة في شقة'}</h3>
      <div class="sum-row"><span>القسم</span><b>${st.g === 'f' ? 'بنات' : 'شباب'}</b></div>
      <div class="sum-row"><span>المكان</span><b>${esc(un ? `${un.district}، ${un.city}` : st.district ? `${st.district}، ${st.city}` : st.city)}</b></div>
      ${rent ? `<div class="sum-row"><span>${st.kind === 'room' ? 'إيجار الغرفة' : 'إيجار الشقة'}</span><b>${fmt(rent)} ر.س</b></div>` : ''}
      ${st.kind === 'apartment' ? `<div class="sum-row"><span>الشركاء</span><b>${fmt(st.partners)}</b></div>` : ''}
      ${un ? `<div class="sum-row"><span>الصور</span><b>${fmt((un.photos || []).length)}${un.video ? ' + فيديو' : ''}</b></div>` : ''}
      ${st.step === 3 && !coveredBySub(need()) ? `<div class="sum-row"><span>الباقة</span><b>${st.feature ? 'العرض + مميّز' : 'عرض الإعلان'}</b></div>` : ''}
      <div class="sum-total"><span>تدفع الآن</span><b>${coveredBySub(need()) || !total() ? 'مجاناً' : fmt(total()) + ' ريال'}</b></div>${false ? `<p class="fine">بعد الموافقة: ${fmt(total())} ريال</p>` : ''}<p class="fine">بدون عمولة على الإيجار</p></aside>`; };

    const paint = () => {
      if (pickMap) { pickMap.remove(); pickMap = null; }
      if (st.step === 4) { mount(Nav('post') + Success() + Footer()); bindNav(); window.scrollTo(0, 0); return; }
      const saved = st.unitId && !st.pickExisting && st.step < 2 ? `<div class="alert info">${icon('check-circle', 18)}<span>تم حفظ الشقة. أي تعديل على بياناتها تسويه من لوحة المالك ← الوحدات والغرف.</span></div>` : '';
      const body = saved + [stepWhatWhere, stepDetails, stepMedia, stepPublish][st.step]();
      const nextLabel = st.step === 3 ? (st.busy ? 'جارٍ الإرسال…' : coveredBySub(need()) ? 'انشر الإعلان' : (META.fees.payments_paused ? 'أرسل الإعلان للمراجعة' : total() ? `ادفع ${fmt(total())} ريال وانشر` : 'انشر مجاناً')) : st.step === 1 && !st.unitId ? (st.busy ? 'جارٍ الحفظ…' : 'احفظ وكمّل للصور') : 'التالي';
      mount(Nav('post') + `
      <main class="wrap post" id="post-page">
        <div class="post-head"><div><span class="eyebrow">للملاك</span><h1>اعرض غرفتك أو شقتك</h1></div>${Prog(STEPS, st.step)}</div>
        <div class="post-grid">
          <form class="form" id="post-form" novalidate>${body}
            <div class="form-nav">${st.step > 0 && !(st.step === 2 && st.unitId && !st.pickExisting && false) ? '<button type="button" class="btn ghost" data-nav="prev">السابق</button>' : '<span></span>'}${st.step === 3 ? `<button type="button" class="btn ghost" id="save-draft" ${st.busy ? 'disabled' : ''}>حفظ كمسودة</button>` : ''}<button type="submit" class="btn" ${st.busy ? 'disabled' : ''}>${nextLabel}</button></div>
          </form>
          ${Summary()}
        </div></main>` + Footer());
      bindNav(); bind(); window.scrollTo(0, 0);
    };

    const readFields = () => document.querySelectorAll('#post-form [data-f]').forEach((el) => { st[el.dataset.f] = el.value; });

    const createUnit = async () => {
      const isRoom = st.kind === 'room';
      const district = st.district.trim();
      const rooms = isRoom
        ? Array.from({ length: Math.max(1, +st.flatRooms || 1) }, (_, i) => (i === 0 ? { name: 'الغرفة المعروضة', room_type: st.roomType, share: +st.roomRent, private_bath: st.privateBath } : { name: `غرفة ${i + 1}`, room_type: 'غرفة مفردة', share: 0, private_bath: false }))
        : st.rooms.map((rm) => ({ name: rm.name, room_type: rm.room_type, share: +rm.share, private_bath: !!rm.private_bath }));
      const created = await post('/api/owner/units', {
        title: st.title.trim() || autoTitle(), gender: st.g, city: st.city, district: /^حي/.test(district) ? district : `حي ${district}`,
        bedrooms: isRoom ? +st.flatRooms : +st.bedrooms, bathrooms: +st.bathrooms || (isRoom ? 1 : Math.max(1, Math.round(st.bedrooms / 2))),
        total_rent: isRoom ? +st.roomRent : +st.totalRent, size_m2: st.size ? +st.size : undefined, amenities: st.am, about: st.about,
        lat: st.lat ?? undefined, lng: st.lng ?? undefined, geo_source: st.lat != null ? 'pin' : undefined, rooms,
      });
      const un = created.unit;
      // in a single-room listing the other rooms are already lived in
      if (isRoom) for (const rm of un.rooms.slice(1)) { try { await post(`/api/owner/rooms/${rm.id}`, { status: 'rented' }, 'PATCH'); rm.status = 'rented'; } catch { } }
      dash.units.unshift(un); st.unitId = un.id; st.roomId = un.rooms[0].id;
    };

    const submit = async (publish) => {
      st.busy = true; paint();
      try {
        const un = unit();
        if (st.kind === 'room' && !st.roomId) { const a = un.rooms.find((x) => x.status === 'available'); st.roomId = a && a.id; }
        const l = await post('/api/owner/listings', { unit_id: un.id, kind: st.kind, room_id: st.kind === 'room' ? st.roomId : undefined, partners_needed: st.partners, owner_room_id: st.kind === 'apartment' && st.ownerLives && !st.pickExisting ? un.rooms[un.rooms.length - 1].id : undefined, traits: st.traits, age_from: st.ageFrom ? +st.ageFrom : undefined, age_to: st.ageTo ? +st.ageTo : undefined, partner_note: (st.partnerNote || '').trim() || undefined, available_from: st.availableFrom || undefined, min_months: st.minMonths ? +st.minMonths : undefined, bills: st.bills, featured: st.feature, publish });
        st.result = l;
        if (publish && l.status === 'awaiting_payment') { const paid = await RS.payFor(l.id, 'listing', { featured: st.feature }); if (paid) { st.result.status = paid.listing_status; st.result.with_featured = paid.with_featured; st.feature = !!paid.with_featured; } }
        st.step = 4;
      } catch (e) { toast(errMsg(e), 'err'); }
      st.busy = false; paint();
    };

    const bind = () => {
      const form = document.getElementById('post-form');
      if (st.step === 0) {
        MapPicker(st, (lat, lng, label) => { st.lat = lat; st.lng = lng; if (label) st.geoLabel = label; const el = document.getElementById('pick-label'); if (el) el.innerHTML = `${icon('pin', 14)} تم تحديد الموقع${st.geoLabel ? ' · ' + esc(st.geoLabel) : ''} <button type="button" class="link" data-clear-pin>إلغاء</button>`; });
        const g = document.getElementById('u-geo');
        if (g) { let tm; g.addEventListener('input', () => { clearTimeout(tm); const v = g.value.trim(), box = document.getElementById('u-geo-res'); if (v.length < 2) { box.style.display = 'none'; return; } tm = setTimeout(async () => { box.style.display = 'block'; box.innerHTML = '<button disabled>جارٍ البحث…</button>'; try { const d = await api(`/api/geo/search?q=${encodeURIComponent(v)}&city=${encodeURIComponent(st.city)}`); box.innerHTML = d.results.length ? d.results.map((x, i) => `<button type="button" data-i="${i}">${esc(x.name)}</button>`).join('') : '<button disabled>ما لقينا نتائج — حدّد المكان على الخريطة مباشرة</button>'; box.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const x = d.results[+b.dataset.i]; box.style.display = 'none'; g.value = ''; const lab = x.name.split(',').slice(0, 2).join('،'); if (!st.district && x.type === 'suburb') { st.district = x.name.split(',')[0].replace(/^حي\s*/, ''); const di = document.getElementById('f-district'); if (di) di.value = st.district; } if (MapPicker.place) MapPicker.place(x.lat, x.lng, lab); })); } catch { box.innerHTML = '<button disabled>البحث غير متاح — حدّد المكان على الخريطة</button>'; } }, 350); }); }
      }
      if (st.step === 2 && unit()) { const un = unit(); Uploader('post-uploader', un.id, un.photos || [], un.rooms || [], (list) => { un.photos = list; }); VideoBox('post-video', un); }
      const sd = document.getElementById('save-draft'); if (sd) sd.addEventListener('click', () => submit(false));
      form.addEventListener('click', (e) => {
        const t = e.target;
        if (t.closest('[data-parse]')) {
          const txt = (document.getElementById('paste-ad') || {}).value || '';
          if (txt.trim().length < 10) return toast('الصق نص الإعلان أول', 'err');
          readFields(); const r = parseAd(txt); const got = [];
          if (r.kind) { st.kind = r.kind; got.push(r.kind === 'apartment' ? 'شقة مع شركاء' : 'غرفة'); }
          if (r.g) { st.g = r.g; got.push(r.g === 'f' ? 'بنات' : 'شباب'); }
          if (r.city) { st.city = r.city; got.push(r.city); }
          if (r.district) { st.district = r.district; got.push('حي ' + r.district); }
          if (r.rent) { if (st.kind === 'apartment') st.totalRent = String(r.rent); else st.roomRent = String(r.rent); got.push(fmt(r.rent) + ' ر.س'); }
          if (r.roomType) st.roomType = r.roomType;
          if (r.privateBath) st.privateBath = true;
          if (r.rooms) { if (st.kind === 'apartment') { st.bedrooms = r.rooms; st.partners = r.rooms; } else st.flatRooms = r.rooms; got.push(fmt(r.rooms) + ' غرف'); }
          if (r.am && r.am.length) { st.am = [...new Set([...st.am, ...r.am])]; got.push(fmt(r.am.length) + ' مميزات'); }
          if (r.bills && r.bills.length) { st.bills = r.bills; st.prefs = true; got.push('الفواتير'); }
          if (r.minMonths) { st.minMonths = String(r.minMonths); st.prefs = true; }
          if (r.about) { st.about = r.about; st.more = true; got.push('الوصف'); }
          st.pasteOpen = false;
          toast(got.length ? `عبّينا: ${got.join('، ')} — راجعها قبل ما تكمّل` : 'ما قدرنا نقرأ تفاصيل من النص — عبّيها يدوي', got.length ? 'ok' : 'err');
          paint(); return;
        }
        if (t.closest('[data-existing]')) { st.pickExisting = true; st.unitId = dash.units[0].id; st.step = 3; const a = unit().rooms.find((x) => x.status === 'available'); st.roomId = a ? a.id : null; paint(); return; }
        if (t.closest('[data-clear-pin]')) { st.lat = null; st.lng = null; st.geoLabel = ''; paint(); return; }
        const kd = t.closest('[data-kind]'); if (kd) { readFields(); st.kind = kd.dataset.kind; if (st.kind === 'apartment') { st.partners = st.bedrooms; } paint(); return; }
        const sg = t.closest('[data-seg] button'); if (sg) { st.g = sg.dataset.v; readFields(); paint(); return; }
        const inc = t.closest('[data-inc]'), dec = t.closest('[data-dec]');
        if (inc || dec) { readFields(); const k = (inc || dec).dataset[inc ? 'inc' : 'dec']; const was = st[k]; st[k] = Math.max(1, Math.min(12, (+st[k] || 1) + (inc ? 1 : -1))); if (k === 'bedrooms' && st.partners === was - (st.ownerLives ? 1 : 0)) st.partners = st[k] - (st.ownerLives ? 1 : 0); paint(); return; }
        const chip = t.closest('[data-chips] .chip'); if (chip) { readFields(); const key = chip.closest('[data-chips]').dataset.chips, v = chip.dataset.v; st[key] = st[key].includes(v) ? st[key].filter((x) => x !== v) : [...st[key], v]; paint(); return; }
        if (t.closest('[data-custom-shares]')) { readFields(); st.customShares = true; paint(); return; }
        if (t.closest('[data-even]')) { readFields(); st.customShares = false; paint(); return; }
        const rm = t.closest('[data-rooms] .pm'); if (rm && !rm.disabled) { st.roomId = +rm.dataset.v; paint(); return; }
        const pk = t.closest('[data-pkg]'); if (pk) { st.feature = pk.dataset.pkg === 'featured'; readFields(); paint(); return; }
        if (t.closest('[data-nav="prev"]')) { readFields(); st.step = st.pickExisting && st.step === 3 ? 0 : st.step - 1; if (st.step === 0) st.pickExisting = false; paint(); }
      });
      form.addEventListener('toggle', (e) => { if (e.target.matches('[data-paste]')) st.pasteOpen = e.target.open; if (e.target.matches('[data-more]')) st.more = e.target.open; if (e.target.matches('[data-prefs]')) st.prefs = e.target.open; }, true);
      form.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.t) { st[t.dataset.t] = t.checked; readFields(); if (t.dataset.t === 'ownerLives') { st.partners = Math.max(1, st.bedrooms - (st.ownerLives ? 1 : 0)); } paint(); return; }
        if (t.dataset.f === 'city') { st.city = t.value; if (MapPicker.recenter) MapPicker.recenter(st.city); }
        if (t.dataset.rt !== undefined) st.rooms[+t.dataset.rt].room_type = t.value;
        if (t.dataset.rb !== undefined) st.rooms[+t.dataset.rb].private_bath = t.checked;
        if (t.dataset.f === 'totalRent' && st.kind === 'apartment' && !st.customShares) { readFields(); paint(); }
      });
      form.addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.rs !== undefined) { st.rooms[+t.dataset.rs].share = +t.value || 0; const tot = form.querySelector('.share-total'); const ok = sharesSum() === +st.totalRent; tot.className = 'share-total ' + (ok ? 'ok' : 'bad'); tot.querySelector('b').textContent = `${fmt(sharesSum())} / ${fmt(st.totalRent || 0)} ر.س ${ok ? '✓' : '— لازم يساوي إيجار الشقة'}`; }
        if (t.dataset.rn !== undefined) st.rooms[+t.dataset.rn].name = t.value;
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); readFields(); if (st.busy) return;
        const bad = (id, msg) => { const el = document.getElementById(id); if (el) { el.classList.add('invalid'); el.focus(); setTimeout(() => el.classList.remove('invalid'), 2500); } toast(msg, 'err'); };
        if (st.step === 0) { if (!st.district.trim()) return bad('f-district', 'اكتب اسم الحي'); st.step = 1; paint(); return; }
        if (st.step === 1) {
          if (st.unitId) { st.step = 2; paint(); return; }
          if (st.kind === 'room' && !(+st.roomRent >= 100)) return bad('f-rent', 'اكتب إيجار الغرفة');
          if (st.kind === 'apartment') { if (!(+st.totalRent >= 300)) return bad('f-total', 'اكتب إيجار الشقة'); syncRooms(); if (sharesSum() !== +st.totalRent) return toast('مجموع حصص الغرف لازم يساوي إيجار الشقة', 'err'); }
          st.busy = true; paint();
          try { await createUnit(); st.step = 2; } catch (err) { toast(errMsg(err), 'err'); }
          st.busy = false; paint(); return;
        }
        if (st.step === 2) { st.step = 3; paint(); return; }
        if (st.kind === 'room' && st.pickExisting && !st.roomId) return toast('اختر الغرفة المعروضة', 'err');
        submit(true);
      });
    };
    paint();
  });

  RS.VideoBox = VideoBox;
  RS.parseAd = parseAd;
})();
