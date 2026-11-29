/* ShareRent — interactive map search (Leaflet + OSM data; nothing invented) */
(() => {
  'use strict';
  const { fmt, esc, icon, api, META, toast, errMsg, route, go, replace, mount, Nav, bindNav, Footer, Ph, Img, Status } = RS;
  const LINE = { '1': ['الأزرق', '#00AEE6'], '2': ['الأحمر', '#EF3434'], '3': ['البرتقالي', '#ED872D'], '4': ['الأصفر', '#FFD009'], '5': ['الأخضر', '#008000'], '6': ['البنفسجي', '#7F00FF'] };
  const CITY_CENTER = { 'الرياض': [24.7136, 46.6753], 'جدة': [21.5433, 39.1728], 'الدمام': [26.4207, 50.0888], 'الخبر': [26.2172, 50.1971], 'مكة': [21.3891, 39.8579], 'المدينة': [24.5247, 39.5692] }; // city centres from OSM/Nominatim (approximate)

  route('/map', async (r) => {
    const q = r.q;
    const st = {
      g: q.get('g') === 'f' ? 'f' : 'm', kind: ['room', 'apartment'].includes(q.get('kind')) ? q.get('kind') : 'all', city: q.get('city') && META.cities.includes(q.get('city')) ? q.get('city') : 'الرياض',
      max: +(q.get('max') || 3000), bedrooms: +(q.get('bedrooms') || 0), radius: +(q.get('radius') || 5),
      near: q.get('near') ? { lat: +q.get('near').split(',')[0], lng: +q.get('near').split(',')[1], label: q.get('label') || 'الموقع المحدّد', kind: q.get('nkind') || 'point' } : null,
      mode: q.get('mode') === 'foot' ? 'foot' : 'driving', showMetro: true,
      listings: [], travel: {}, stations: [], selected: null, loading: true, travelState: 'idle',
    };
    const params = () => { const p = new URLSearchParams(); p.set('g', st.g); p.set('city', st.city); if (st.kind !== 'all') p.set('kind', st.kind); if (st.max !== 3000) p.set('max', st.max); if (st.bedrooms) p.set('bedrooms', st.bedrooms); if (st.near) { p.set('near', `${st.near.lat},${st.near.lng}`); p.set('radius', st.radius); p.set('label', st.near.label); p.set('nkind', st.near.kind); p.set('mode', st.mode); } return p; };

    mount(Nav('map') + `
    <div class="map-toggle"><button class="btn sm ghost" id="tg-list">القائمة</button><button class="btn sm" id="tg-map">الخريطة</button></div>
    <main class="map-page" id="map-page">
      <aside class="map-side" id="map-side">
        <div class="seg big" id="m-gender"><button data-g="m">قسم الشباب</button><button data-g="f">قسم البنات</button></div>
        <div class="fgroup"><h5>المدينة</h5><select class="sel-sm" id="m-city" style="width:100%">${META.cities.map((c) => `<option ${c === st.city ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="fgroup"><h5>البحث بالقرب من</h5>
          <div class="geo-search"><input class="sel-sm" id="m-geo" style="width:100%" placeholder="موقع عملك، جامعتك، أو أي مكان…" autocomplete="off"><div class="geo-results" id="m-geo-res" style="display:none"></div></div>
          <div id="m-metro-wrap" style="margin-top:8px"><select class="sel-sm" id="m-metro" style="width:100%"><option value="">— أو اختر محطة مترو الرياض —</option></select></div>
          <div id="m-near" style="margin-top:8px"></div>
        </div>
        <div class="fgroup" id="m-radius-wrap"><h5>نطاق البحث <b class="accent" id="m-radius-label"></b></h5><input type="range" id="m-radius" min="1" max="20" step="1" aria-label="نطاق البحث بالكيلومتر"></div>
        <div class="fgroup"><h5>نوع البحث</h5><div class="chips" id="m-kind"><button class="chip" data-kind="all">الكل</button><button class="chip" data-kind="room">غرفة</button><button class="chip" data-kind="apartment">شقة + شركاء</button></div></div>
        <div class="fgroup"><h5>الحد الأعلى لحصّة الفرد <b class="accent" id="m-max-label"></b></h5><input type="range" id="m-max" min="800" max="3000" step="100"></div>
        <div class="fgroup"><h5>عدد غرف الشقة</h5><select class="sel-sm" id="m-bed" style="width:100%"><option value="0">أي عدد</option><option value="2">٢+</option><option value="3">٣+</option><option value="4">٤+</option></select></div>
        <div class="fgroup"><label class="chip" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="m-show-metro" checked> إظهار محطات المترو</label></div>
        <div class="sect-head" style="margin:4px 0 0"><h5 id="m-title" style="font-size:15px;font-weight:600">…</h5></div>
        <div class="map-results" id="m-results"><div class="skel" style="height:80px"></div><div class="skel" style="height:80px"></div></div>
        <p class="src">الخريطة والمحطات © OpenStreetMap · أوقات التنقّل من OSRM وتُعرض فقط عند توفرها</p>
      </aside>
      <div id="map" role="region" aria-label="خريطة الإعلانات"></div>
    </main>`);
    bindNav();
    const $ = (id) => document.getElementById(id);

    // ----- map init -----
    if (!window.L) { $('map').innerHTML = '<div class="loading">تعذّر تحميل مكتبة الخريطة — تحقق من الاتصال.</div>'; return; }
    const map = L.map('map', { zoomControl: true }).setView(CITY_CENTER[st.city] || CITY_CENTER['الرياض'], 11);
    RS.baseMap(map);
    // nearby listings group into a circle with their count (featured ones always stay visible on their own)
    const markers = (L.markerClusterGroup ? L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true, iconCreateFunction: (c) => L.divIcon({ className: '', html: `<div class="cluster-marker">${fmt(c.getChildCount())}</div>`, iconSize: [42, 42], iconAnchor: [21, 21] }) }) : L.layerGroup()).addTo(map);
    const featLayer = L.layerGroup().addTo(map), metroLayer = L.layerGroup().addTo(map);
    let originMarker = null, radiusCircle = null;
    const priceIcon = (l, on) => L.divIcon({ className: '', html: `<div class="price-marker ${l.kind === 'apartment' ? 'apt' : ''} ${on ? 'on' : ''} ${l.featured ? 'feat' : ''}">${l.featured ? '★ ' : ''}${l.price_from ? 'من ' : ''}${fmt(l.price)}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] });

    // ----- metro stations -----
    try {
      const d = await api('/api/geo/metro'); st.stations = d.stations;
      $('m-metro').innerHTML += st.stations.map((s) => `<option value="${s.id}">${esc(s.name_ar)}${s.lines.length ? ' · ' + s.lines.map((x) => (LINE[x] || [x])[0]).join('/') : ''}</option>`).join('');
    } catch { $('m-metro-wrap').innerHTML = '<p class="src">تعذّر تحميل محطات المترو</p>'; }
    const drawMetro = () => {
      metroLayer.clearLayers();
      if (!st.showMetro || st.city !== 'الرياض') return;
      st.stations.forEach((s) => {
        const col = (LINE[s.lines[0]] || ['', '#777'])[1];
        L.marker([s.lat, s.lng], { icon: L.divIcon({ className: '', html: `<div class="metro-marker" style="background:${col}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] }), zIndexOffset: -100 })
          .bindPopup(`<b>مترو ${esc(s.name_ar)}</b><br><span class="muted">${s.lines.map((x) => `المسار ${(LINE[x] || [x])[0]}`).join(' · ') || ''}</span><br><button class="btn sm" style="margin-top:8px" onclick="RS.mapNearMetro(${s.id})">ابحث بالقرب منها</button>`)
          .addTo(metroLayer);
      });
    };
    RS.mapNearMetro = (id) => { const s = st.stations.find((x) => x.id === id); if (!s) return; setNear({ lat: s.lat, lng: s.lng, label: `مترو ${s.name_ar}`, kind: 'metro' }); map.closePopup(); };

    // ----- near / origin -----
    const setNear = (n) => { st.near = n; $('m-metro').value = ''; $('m-geo').value = ''; update(); };
    const drawOrigin = () => {
      if (originMarker) { map.removeLayer(originMarker); originMarker = null; }
      if (radiusCircle) { map.removeLayer(radiusCircle); radiusCircle = null; }
      $('m-near').innerHTML = st.near ? `<span class="near-chip">${icon('pin', 15)}${esc(st.near.label)} · ${fmt(st.radius)} كم<button id="m-near-x" aria-label="إزالة">×</button></span><div style="margin-top:8px" class="seg"><button data-mode="driving" class="${st.mode === 'driving' ? 'on' : ''}">${icon('car', 16)}سيارة</button><button data-mode="foot" class="${st.mode === 'foot' ? 'on' : ''}">${icon('walk', 16)}مشي</button></div>` : '';
      $('m-radius-wrap').style.display = st.near ? '' : 'none';
      if (!st.near) return;
      originMarker = L.marker([st.near.lat, st.near.lng], { icon: L.divIcon({ className: '', html: '<div class="origin-marker"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000 }).bindTooltip(st.near.label, { permanent: false, direction: 'top' }).addTo(map);
      radiusCircle = L.circle([st.near.lat, st.near.lng], { radius: st.radius * 1000, color: '#0b766c', weight: 1.5, fillOpacity: .06, dashArray: '6 6' }).addTo(map);
      $('m-near-x').addEventListener('click', () => { st.near = null; update(); });
      $('m-near').querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { st.mode = b.dataset.mode; st.travel = {}; loadTravel(); }));
    };

    // ----- geocode search (Nominatim via our proxy) -----
    let geoTimer;
    $('m-geo').addEventListener('input', () => {
      clearTimeout(geoTimer); const v = $('m-geo').value.trim(); const box = $('m-geo-res');
      if (v.length < 3) { box.style.display = 'none'; return; }
      geoTimer = setTimeout(async () => {
        box.style.display = 'block'; box.innerHTML = '<button disabled>جارٍ البحث…</button>';
        try {
          const d = await api(`/api/geo/search?q=${encodeURIComponent(v)}&city=${encodeURIComponent(st.city)}`);
          box.innerHTML = d.results.length ? d.results.map((x, i) => `<button data-i="${i}">${esc(x.name)}</button>`).join('') : '<button disabled>لا توجد نتائج لهذا الاسم — جرّب اسماً أدق</button>';
          box.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const x = d.results[+b.dataset.i]; box.style.display = 'none'; setNear({ lat: x.lat, lng: x.lng, label: x.name.split(',')[0], kind: 'work' }); }));
        } catch { box.innerHTML = '<button disabled>خدمة البحث الجغرافي غير متاحة حالياً</button>'; }
      }, 450);
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.geo-search')) $('m-geo-res').style.display = 'none'; });
    $('m-metro').addEventListener('change', (e) => { const s = st.stations.find((x) => x.id === +e.target.value); if (s) setNear({ lat: s.lat, lng: s.lng, label: `مترو ${s.name_ar}`, kind: 'metro' }); });

    // ----- results -----
    const paintFilters = () => {
      $('m-gender').querySelectorAll('button').forEach((b) => { b.className = b.dataset.g === st.g ? 'on' + (st.g === 'f' ? ' f' : '') : ''; });
      $('m-kind').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.kind === st.kind));
      $('m-max').value = st.max; $('m-max-label').textContent = fmt(st.max) + ' ر.س'; $('m-bed').value = st.bedrooms; $('m-radius').value = st.radius; $('m-radius-label').textContent = fmt(st.radius) + ' كم';
      $('m-metro-wrap').style.display = st.city === 'الرياض' ? '' : 'none';
    };
    const card = (l) => { const t = st.travel[l.id]; return `
      <a class="map-card ${st.selected === l.id ? 'on' : ''}" data-id="${l.id}" href="/listing/${l.id}">
        ${Img(l.cover, '', null, null, l.g === 'f' ? 'coral' : 'mint', l.kind === 'apartment' ? 'شقة' : 'غرفة')}
        <div><h4>${l.kind === 'apartment' ? esc(l.unit_title) : `${esc(l.room)} · ${esc(l.area)}`}</h4><div class="muted">${l.kind === 'apartment' ? `${fmt(l.bedrooms)} غرف · ${fmt(l.slots_left)} أماكن متبقية` : `${esc(l.area)} · ${fmt(l.size)} م²`}${l.distance_km != null ? ` · ${fmt(l.distance_km)} كم` : ''}</div>${t === undefined ? '' : t === null ? `<div class="src">وقت التنقّل غير متاح</div>` : `<div class="travel">${icon(st.mode === 'foot' ? 'walk' : 'car', 14)} ${fmt(t.minutes)} دقيقة · ${fmt(t.km)} كم</div>`}${st.travelState === 'loading' && t === undefined && st.near ? '<div class="src">جارٍ حساب وقت التنقّل…</div>' : ''}</div>
        <div class="price"><b>${l.price_from ? 'من ' : ''}${fmt(l.price)}</b><small>ر.س</small></div>
      </a>`; };
    const paintResults = () => {
      const withGeo = st.listings.filter((l) => l.lat != null), noGeo = st.listings.length - withGeo.length;
      $('m-title').textContent = st.loading ? 'جارٍ التحميل…' : `${fmt(st.listings.length)} إعلان ${st.g === 'f' ? 'للبنات' : 'للشباب'} في ${st.city}${st.near ? ` قرب ${st.near.label}` : ''}`;
      $('m-results').innerHTML = st.loading ? '<div class="skel" style="height:80px"></div><div class="skel" style="height:80px"></div>' : (st.listings.length ? st.listings.map(card).join('') + (noGeo ? `<p class="src">${fmt(noGeo)} إعلان بدون موقع محدّد لا يظهر على الخريطة</p>` : '') : `<div class="empty" style="padding:28px"><h3 style="font-size:17px">لا توجد إعلانات هنا</h3><p>وسّع النطاق أو غيّر الفلاتر.</p></div>`);
      $('m-results').querySelectorAll('.map-card').forEach((c) => { c.addEventListener('mouseenter', () => highlight(+c.dataset.id)); });
      markers.clearLayers(); featLayer.clearLayers();
      withGeo.forEach((l) => {
        const m = L.marker([l.lat, l.lng], { icon: priceIcon(l, st.selected === l.id), riseOnHover: true, zIndexOffset: l.featured ? 500 : 0 }).addTo(l.featured ? featLayer : markers);
        const t = st.travel[l.id];
        m.bindPopup(`<div class="mpop">${l.cover ? `<img src="${esc(l.cover)}" alt="">` : ''}<b class="mpop-price">${l.price_from ? 'من ' : ''}${fmt(l.price)} ر.س</b> <span class="muted">/ شهر${l.kind === 'apartment' ? ' للفرد' : ''}</span><br><b>${l.kind === 'apartment' ? esc(l.unit_title) : esc(l.room)}</b><br><span class="muted">${esc(l.area)}${l.kind === 'apartment' ? ` · ${fmt(l.bedrooms)} غرف · ${fmt(l.slots_left)} أماكن` : ''}</span>${t ? `<br><span class="travel">${icon(st.mode === 'foot' ? 'walk' : 'car', 14)} ${fmt(t.minutes)} دقيقة</span>` : ''}${l.verified ? '<br><span class="vbadge" style="margin-top:6px">مؤجر موثّق</span>' : ''}<a class="btn sm" href="/listing/${l.id}">عرض الإعلان</a></div>`);
        m.on('click', () => { st.selected = l.id; paintResults(); const el = $('m-results').querySelector(`[data-id="${l.id}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); m.openPopup(); });
        m._rsId = l.id;
      });
      drawOrigin(); drawMetro();
      if (!st.loading && withGeo.length && !st._fitted) { const b = L.latLngBounds(withGeo.map((l) => [l.lat, l.lng])); if (st.near) b.extend([st.near.lat, st.near.lng]); map.fitBounds(b.pad(0.2), { maxZoom: 14 }); st._fitted = true; }
      else if (!st.loading && !withGeo.length && st.near) map.setView([st.near.lat, st.near.lng], 13);
    };
    const highlight = (id) => { st.selected = id; [markers, featLayer].forEach((g) => g.eachLayer((m) => { const l = st.listings.find((x) => x.id === m._rsId); if (l) m.setIcon(priceIcon(l, l.id === id)); })); $('m-results').querySelectorAll('.map-card').forEach((c) => c.classList.toggle('on', +c.dataset.id === id)); };

    let seq = 0;
    const load = async () => {
      const my = ++seq; st.loading = true; st.travel = {}; paintResults();
      try {
        const p = params(); p.set('include_full', ''); if (!st.near) p.delete('radius');
        const d = await api('/api/listings?' + p);
        if (my !== seq) return;
        st.listings = d.listings; st.loading = false; paintResults(); loadTravel();
      } catch (e) { if (my === seq) { st.loading = false; $('m-results').innerHTML = `<div class="alert err">${esc(errMsg(e))}</div>`; } }
    };
    const loadTravel = async () => {
      if (!st.near) { st.travelState = 'idle'; return; }
      const ids = st.listings.filter((l) => l.lat != null).map((l) => l.id);
      if (!ids.length) return;
      st.travelState = 'loading'; paintResults();
      try { const d = await api(`/api/geo/travel?from=${st.near.lat},${st.near.lng}&ids=${ids.join(',')}&mode=${st.mode}`); st.travel = d.travel || {}; st.travelState = 'done'; }
      catch { st.travelState = 'error'; ids.forEach((id) => (st.travel[id] = null)); }
      paintResults();
    };
    const update = () => { paintFilters(); replace('/map?' + params()); st._fitted = false; load(); };

    $('m-gender').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { st.g = b.dataset.g; update(); } });
    $('m-city').addEventListener('change', (e) => { st.city = e.target.value; st.near = null; map.setView(CITY_CENTER[st.city] || CITY_CENTER['الرياض'], 11); update(); });
    $('m-kind').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { st.kind = b.dataset.kind; update(); } });
    $('m-max').addEventListener('input', () => { st.max = +$('m-max').value; $('m-max-label').textContent = fmt(st.max) + ' ر.س'; });
    $('m-max').addEventListener('change', () => { st.max = +$('m-max').value; update(); });
    $('m-bed').addEventListener('change', (e) => { st.bedrooms = +e.target.value; update(); });
    $('m-radius').addEventListener('input', () => { st.radius = +$('m-radius').value; $('m-radius-label').textContent = fmt(st.radius) + ' كم'; if (radiusCircle) radiusCircle.setRadius(st.radius * 1000); });
    $('m-radius').addEventListener('change', () => { st.radius = +$('m-radius').value; update(); });
    $('m-show-metro').addEventListener('change', (e) => { st.showMetro = e.target.checked; drawMetro(); });
    $('tg-list').addEventListener('click', () => { $('map-side').scrollIntoView({ behavior: 'smooth' }); });
    $('tg-map').addEventListener('click', () => { $('map').scrollIntoView({ behavior: 'smooth' }); });
    update();
    setTimeout(() => map.invalidateSize(), 50);
  });
})();
