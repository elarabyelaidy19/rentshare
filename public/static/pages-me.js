/* ShareRent — favorites, compare, profile (workplace, bio, referral) */
(() => {
  'use strict';
  const { fmt, esc, icon, fmtDate, api, post, META, user, setUser, toast, errMsg, route, go, mount, loadingPage, requireLogin, GenderBadge, Verified, Nav, bindNav, Footer, ListingCard, chips } = RS;
  const top = () => window.scrollTo(0, 0);

  // ---------- favorites state (shared) ----------
  let favs = new Set(); let loaded = false;
  RS.favs = favs;
  RS.loadFavs = async () => { if (!user()) { favs.clear(); return favs; } if (loaded) return favs; try { const { ids } = await api('/api/favorites'); favs.clear(); ids.forEach((i) => favs.add(i)); loaded = true; } catch (_) { } return favs; };
  RS.toggleFav = async (id, btn) => {
    if (!requireLogin()) return;
    try { const { saved } = await post(`/api/favorites/${id}`, {}); if (saved) favs.add(id); else favs.delete(id); document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => { b.classList.toggle('on', saved); b.setAttribute('aria-pressed', saved); b.title = saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'; b.classList.remove('pop'); if (saved) { void b.offsetWidth; b.classList.add('pop'); } }); toast(saved ? 'حُفظت في المفضلة' : 'أُزيلت من المفضلة'); }
    catch (e) { toast(errMsg(e), 'err'); }
  };
  // delegate clicks on heart buttons anywhere
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-fav]'); if (!b) return; e.preventDefault(); e.stopPropagation(); RS.toggleFav(+b.dataset.fav, b); });
  // compare selection (max 3) in sessionStorage
  const cmpKey = 'rs_compare';
  RS.compare = { get: () => { try { return JSON.parse(sessionStorage.getItem(cmpKey) || '[]'); } catch { return []; } }, set: (a) => sessionStorage.setItem(cmpKey, JSON.stringify(a.slice(0, 3))),
    toggle: (id) => { const a = RS.compare.get(); const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else { if (a.length >= 3) return toast('يمكن مقارنة ٣ غرف كحد أقصى', 'err'); a.push(id); } RS.compare.set(a); RS.compare.paintBar(); document.querySelectorAll(`[data-cmp="${id}"]`).forEach((b) => b.classList.toggle('on', i < 0)); },
    paintBar: () => { const a = RS.compare.get(); let bar = document.getElementById('compare-bar'); if (!a.length) { if (bar) bar.remove(); return; } if (!bar) { bar = document.createElement('div'); bar.id = 'compare-bar'; bar.className = 'compare-bar'; document.body.appendChild(bar); } bar.innerHTML = `<span>${icon('scale', 18)}${fmt(a.length)} / ٣ للمقارنة</span><a class="btn sm mint" href="/compare">قارن الآن</a><button class="btn sm ghost" id="cmp-clear">مسح</button>`; bar.querySelector('#cmp-clear').addEventListener('click', () => { RS.compare.set([]); RS.compare.paintBar(); document.querySelectorAll('[data-cmp]').forEach((b) => b.classList.remove('on')); }); } };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-cmp]'); if (!b) return; e.preventDefault(); e.stopPropagation(); RS.compare.toggle(+b.dataset.cmp); });

  // ---------- /favorites ----------
  route('/favorites', async () => {
    if (!requireLogin()) return;
    loadingPage();
    loaded = false; await RS.loadFavs();
    let list = [];
    if (favs.size) { try { const d = await api('/api/listings?include_full=1&ids=' + [...favs].join(',')); list = d.listings; } catch (_) { } }
    mount(Nav('favorites') + `<main class="wrap post" style="max-width:1100px"><div class="sect-head"><div><span class="eyebrow">حسابي</span><h2>المفضلة ${favs.size ? `<span class="count-pill">${fmt(favs.size)}</span>` : ''}</h2></div><div class="row-actions"><a class="btn ghost sm" href="/compare">المقارنة</a><a class="btn sm" href="/browse">تصفّح المزيد</a></div></div>
      ${list.length ? `<div class="grid3">${list.map(ListingCard).join('')}</div>` : `<div class="empty"><h3>ما حفظت غرفاً بعد</h3><p>اضغط على القلب في أي غرفة لتعود إليها لاحقاً وتقارنها.</p><a class="btn" href="/browse">تصفّح الغرف</a></div>`}</main>` + Footer()); bindNav(); RS.compare.paintBar(); top();
  });

  // ---------- /compare ----------
  route('/compare', async () => {
    loadingPage();
    const ids = RS.compare.get();
    let list = [];
    if (ids.length) { try { const d = await api('/api/listings?include_full=1&ids=' + ids.join(',')); list = ids.map((i) => d.listings.find((l) => l.id === i)).filter(Boolean); } catch (_) { } }
    const u = user();
    const row = (label, fn, cls = '') => `<tr class="${cls}"><th>${label}</th>${list.map((l) => `<td>${fn(l)}</td>`).join('')}</tr>`;
    const best = (vals, lowIsBest = true) => { const nums = vals.map((v) => (v == null ? null : +v)); const ok = nums.filter((n) => n != null); if (ok.length < 2) return () => ''; const b = lowIsBest ? Math.min(...ok) : Math.max(...ok); return (i) => (nums[i] === b ? ' best' : ''); };
    const bp = best(list.map((l) => l.price)), bw = best(list.map((l) => l.work_km)), bm = best(list.map((l) => l.match_pct), false), bs = best(list.map((l) => l.size), false);
    mount(Nav('favorites') + `<main class="wrap post compare-page" style="max-width:1100px"><div class="sect-head"><div><span class="eyebrow">قارن قبل ما تقرر</span><h2>مقارنة الغرف</h2></div><a class="btn ghost sm" href="/favorites">المفضلة</a></div>
      ${list.length ? `<div class="tbl-wrap"><table class="tbl cmp"><thead><tr><th></th>${list.map((l) => `<th><a href="/listing/${l.id}" class="cmp-head">${RS.Img(l.cover, '', null, null, l.g === 'f' ? 'coral' : 'mint', l.kind === 'apartment' ? 'شقة' : 'غرفة')}<b>${esc(l.kind === 'apartment' ? l.unit_title : l.room + ' · ' + l.area)}</b><small class="muted">${esc(l.city)}</small></a><button class="btn sm ghost" data-cmp="${l.id}">إزالة</button></th>`).join('')}</tr></thead><tbody>
        ${row('الحصة الشهرية', (l) => `<b>${l.price_from ? 'من ' : ''}${fmt(l.price)} ر.س</b>`)}${list.map((l, i) => bp(i)).join('') ? '' : ''}
        ${row('النوع', (l) => l.kind === 'apartment' ? `شقة كاملة · ${fmt(l.partners_needed)} شركاء` : esc(l.room))}
        ${row('الحي', (l) => `${esc(l.area)}، ${esc(l.city)}`)}
        ${row('المساحة', (l) => l.size ? `${fmt(l.size)} م²` : '—')}
        ${row('الغرف / الحمامات', (l) => `${fmt(l.bedrooms)} / ${fmt(l.bathrooms)}`)}
        ${row('الساكنون', (l) => fmt(l.people))}
        ${u ? row('نسبة التطابق معك', (l) => l.match_pct != null ? `<b class="accent">${fmt(l.match_pct)}٪</b>` : '—') : ''}
        ${u && u.workplace ? row(`المسافة إلى ${esc(u.workplace.label)}`, (l) => l.work_km != null ? `${fmt(l.work_km)} كم <span class="muted" data-travel="${l.id}"></span>` : '<span class="muted">الموقع غير محدد</span>') : ''}
        ${row('مؤجر موثّق', (l) => l.verified ? `${icon('check', 18)} نعم` : '—')}
        ${row('تصوير احترافي', (l) => l.pro ? `${icon('check', 18)} نعم` : '—')}
        ${row('المرافق', (l) => l.am.length ? l.am.map((a) => `<span class="tag">${esc(a)}</span>`).join(' ') : '—')}
        ${row('الصفات المطلوبة', (l) => l.traits.length ? l.traits.map((t) => `<span class="tag ${u && u.traits.includes(t) ? 'hit' : ''}">${esc(t)}</span>`).join(' ') : 'بدون شروط')}
        ${row('الحالة', (l) => RS.Status(l.status))}
        ${row('', (l) => `<a class="btn sm block" href="${l.is_full ? '/listing/' + l.id : '/book/' + l.id}">${l.is_full ? 'عرض' : 'احجز'}</a>`)}
      </tbody></table></div>${!u ? '<p class="fine">سجّل الدخول لترى نسبة التطابق والمسافة إلى عملك في المقارنة.</p>' : !u.workplace ? '<p class="fine">حدّد مكان عملك في <a class="link" href="/profile">ملفك الشخصي</a> لتظهر المسافة ووقت الوصول لكل غرفة.</p>' : ''}`
      : `<div class="empty"><h3>اختر حتى ٣ غرف للمقارنة</h3><p>اضغط زر المقارنة على أي بطاقة ثم عد هنا.</p><a class="btn" href="/browse">تصفّح الغرف</a></div>`}</main>` + Footer()); bindNav(); top();
    // highlight best values
    const tb = document.querySelector('.cmp tbody'); if (tb) { const rows = tb.rows; const mark = (ri, fn) => { if (!rows[ri]) return; [...rows[ri].cells].slice(1).forEach((c, i) => { if (fn(i)) c.classList.add('best'); }); }; mark(0, bp); if (u) { const mi = [...rows].findIndex((r) => r.cells[0].textContent.includes('التطابق')); if (mi >= 0) mark(mi, bm); const wi = [...rows].findIndex((r) => r.cells[0].textContent.includes('المسافة')); if (wi >= 0) mark(wi, bw); } }
    if (u && u.workplace && list.some((l) => l.work_km != null)) RS.fillTravel(u.workplace, list.filter((l) => l.work_km != null).map((l) => l.id));
  });

  // Travel time (OSRM, real) for a set of listing ids → fills [data-travel] spans; silent on failure
  RS.fillTravel = async (from, ids) => { if (!ids.length) return; try { const d = await api(`/api/geo/travel?from=${from.lat},${from.lng}&ids=${ids.join(',')}&mode=driving`); Object.entries(d.travel || {}).forEach(([id, t]) => { document.querySelectorAll(`[data-travel="${id}"]`).forEach((el) => { el.textContent = t ? `· ${fmt(t.minutes)} د بالسيارة` : ''; }); }); } catch (_) { } };

  // ---------- /profile (me) ----------
  route('/profile', async () => {
    if (!requireLogin()) return;
    loadingPage();
    const { user: u } = await api('/api/auth/me'); setUser(u);
    let ref = null; try { ref = await api('/api/my/referral'); } catch (_) { }
    const st = { traits: u.traits.slice(), wp: u.workplace };
    mount(Nav('profile') + `<main class="wrap post slim">
      <div class="sect-head"><div><span class="eyebrow">${u.role === 'owner' ? 'حساب المالك' : u.role === 'admin' ? 'الإدارة' : 'حساب المستأجر'}</span><h2>ملفي الشخصي</h2></div><a class="btn ghost sm" href="/profile/${u.id}">كيف يراني الآخرون</a></div>
      ${u.suspended_until ? `<div class="alert err">${icon('ban', 18)}<span>المراسلة معلّقة حتى ${RS.fmtDT(u.suspended_until)} بسبب تكرار محاولات تبادل أرقام الجوال. <a class="link" href="/trust">لماذا؟</a></span></div>` : ''}
      <form class="panel fld" id="prof-form" style="gap:14px">
        <div class="two"><div class="fld"><label>الاسم</label><input name="name" value="${esc(u.name)}" required minlength="2"></div><div class="fld"><label>البريد (لا يظهر للآخرين)</label><input value="${esc(u.email)}" dir="ltr" disabled>${u.email_verified_at ? `<small class="ok-txt">${icon('check-circle', 13)} بريد موثّق</small>` : META.mail_enabled ? `<small><a class="link" href="/verify?next=/profile/edit">أكّد بريدك الآن</a></small>` : ''}</div></div>
        <div class="fld"><label for="p-phone">رقم الجوال <span class="muted">(خاص — ما يظهر لأي مستخدم، فقط لفريق المنصة)</span></label><input id="p-phone" name="phone" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" placeholder="05xxxxxxxx" value="${esc(u.phone || '')}"></div>
        <div class="three"><div class="fld"><label>القسم</label><select name="gender"><option value="m" ${u.gender === 'm' ? 'selected' : ''}>${u.role === 'owner' ? 'سكن شباب' : 'شاب'}</option><option value="f" ${u.gender === 'f' ? 'selected' : ''}>${u.role === 'owner' ? 'سكن بنات' : 'بنت'}</option></select></div><div class="fld"><label>العمر</label><input name="age" inputmode="numeric" value="${u.age ?? ''}"></div><div class="fld"><label>المهنة</label><input name="job" value="${esc(u.job || '')}"></div></div>
        <div class="fld"><label>نبذة قصيرة (تظهر للطرف الآخر — بدون أرقام تواصل)</label><textarea name="bio" rows="3" maxlength="400" placeholder="مثال: مهندس، هادئ، أعمل عن بُعد غالباً، أحب المطبخ المرتب.">${esc(u.bio || '')}</textarea></div>
        <div class="fld"><label>صفاتي (ترفع نسبة التطابق وتُعبّأ تلقائياً في الحجز)</label>${chips(META.traits, st.traits, 'traits')}</div>
        <fieldset class="fld wp-box"><legend>مكان عملي / دراستي <span class="muted">— لعرض المسافة ووقت الوصول على كل غرفة</span></legend>
          <div class="wp-row"><input id="wp-q" placeholder="ابحث: مثال «جامعة الملك سعود» أو «KAFD»" value=""><button type="button" class="btn sm ghost" id="wp-search">بحث</button></div>
          <div id="wp-results" class="wp-results"></div>
          <div id="wp-current" class="wp-current">${st.wp ? `${icon('pin', 16)} <b>${esc(st.wp.label)}</b> <button type="button" class="link" id="wp-clear">إزالة</button>` : '<span class="muted">لم يُحدَّد بعد</span>'}</div>
        </fieldset>
        <div class="row"><button class="btn" type="submit">حفظ التغييرات</button></div>
      </form>
      ${ref ? `<section class="panel" id="referral"><h3>${icon('gift', 20)}رابط الإحالة</h3><p class="muted">${esc(ref.reward)}</p><div class="wp-row"><input value="${esc(ref.link)}" dir="ltr" readonly id="ref-link"><button type="button" class="btn sm" id="ref-copy">نسخ</button></div></section>` : ''}
      <section class="panel"><h3>الخصوصية والحساب</h3><p class="muted">بياناتك محمية وفق <a class="link" href="/privacy">سياسة الخصوصية</a>. لحذف الحساب أو طلب نسخة من بياناتك استخدم <a class="link" href="/report?type=user&id=${u.id}">نموذج الدعم</a> واختر «أخرى».</p></section>
    </main>` + Footer()); bindNav(); top();
    const f = document.getElementById('prof-form');
    f.querySelector('[data-chips="traits"]').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; b.classList.toggle('on'); const v = b.dataset.v; const i = st.traits.indexOf(v); if (i >= 0) st.traits.splice(i, 1); else st.traits.push(v); });
    const searchWp = async () => { const q = document.getElementById('wp-q').value.trim(); if (q.length < 2) return; const box = document.getElementById('wp-results'); box.innerHTML = '<span class="muted">جارٍ البحث…</span>'; try { const d = await api(`/api/geo/search?q=${encodeURIComponent(q)}`); box.innerHTML = d.results?.length ? d.results.slice(0, 5).map((r, i) => `<button type="button" class="wp-opt" data-i="${i}">${icon('pin', 16)} ${esc(r.display_name || r.name)}</button>`).join('') : '<span class="muted">لا توجد نتائج — جرّب اسماً أوضح</span>'; box.querySelectorAll('.wp-opt').forEach((b) => b.addEventListener('click', () => { const r = d.results[+b.dataset.i]; st.wp = { label: (r.name || r.display_name || q).split('،')[0].split(',')[0].slice(0, 80), lat: +r.lat, lng: +r.lng }; document.getElementById('wp-current').innerHTML = `${icon('pin', 16)} <b>${esc(st.wp.label)}</b> <button type="button" class="link" id="wp-clear">إزالة</button>`; box.innerHTML = ''; bindClear(); })); } catch (e) { box.innerHTML = `<span class="muted">${esc(errMsg(e))}</span>`; } };
    const bindClear = () => { const c = document.getElementById('wp-clear'); if (c) c.addEventListener('click', () => { st.wp = null; document.getElementById('wp-current').innerHTML = '<span class="muted">لم يُحدَّد بعد</span>'; }); };
    bindClear();
    document.getElementById('wp-search').addEventListener('click', searchWp);
    document.getElementById('wp-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchWp(); } });
    f.addEventListener('submit', async (e) => { e.preventDefault(); const el = f.elements; const btn = f.querySelector('button[type=submit]'); btn.disabled = true; try { const { user: nu } = await post('/api/auth/me', { phone: el.phone.value, name: el.name.value, gender: el.gender.value, age: Number(el.age.value) || undefined, job: el.job.value, bio: el.bio.value, traits: st.traits, workplace: st.wp === null ? null : st.wp || undefined }, 'PATCH'); setUser(nu); toast('تم حفظ ملفك', 'ok'); } catch (err) { toast(err.data?.error === 'blocked' ? err.data.message : errMsg(err), 'err'); } btn.disabled = false; });
    const rc = document.getElementById('ref-copy'); if (rc) rc.addEventListener('click', async () => { try { await navigator.clipboard.writeText(document.getElementById('ref-link').value); toast('نُسخ الرابط', 'ok'); } catch { document.getElementById('ref-link').select(); } });
  });

  // ---------- /profile/:id (public, identity-masked) ----------
  route('/profile/:id', async (r) => {
    loadingPage();
    let p; try { p = await api(`/api/users/${r.id}/profile`); } catch (e) { if (e.status === 404) return RS.notFound(); throw e; }
    const me = user();
    mount(Nav('') + `<main class="wrap post slim">
      <section class="panel pub-profile">
        <div class="who"><div class="av big ${p.gender === 'f' ? 'f' : ''}">${esc(p.name[0])}</div><div><h2 style="margin:0">${esc(p.name)} ${p.verified ? Verified() : ''}${p.stats.top_host ? ' ' + RS.TopHost() : ''}</h2><div class="muted">${p.role === 'owner' ? 'مؤجر' : 'مستأجر'}${p.age ? ` · ${fmt(p.age)} سنة` : ''}${p.job ? ` · ${esc(p.job)}` : ''} · عضو منذ ${fmtDate(p.member_since)}</div></div>${GenderBadge(p.gender)}</div>
        ${p.masked ? `<div class="alert info">${icon('lock', 18)}<span>يظهر الاسم الأول فقط حتى يكتمل حجز مدفوع بينكما — <a class="link" href="/trust">لماذا؟</a></span></div>` : ''}
        ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
        ${p.traits.length ? `<div class="tags">${p.traits.map((t) => `<span class="tag ${me && me.traits.includes(t) ? 'hit' : ''}">${esc(t)}</span>`).join('')}</div>` : ''}
        ${p.role === 'owner' ? `<div class="kpis" style="margin-top:14px"><div class="kpi"><small>إعلانات منشورة</small><b>${fmt(p.stats.listings || 0)}</b></div><div class="kpi"><small>نسبة الرد في الوقت</small><b>${p.stats.response_rate == null ? '—' : fmt(p.stats.response_rate) + '٪'}</b></div><div class="kpi"><small>درجة الالتزام</small><b class="${p.stats.commitment >= 80 ? 'accent' : ''}">${fmt(p.stats.commitment)} / ١٠٠</b></div><div class="kpi"><small>حجوزات مقبولة</small><b>${fmt(p.stats.approved || 0)}</b></div></div><p class="fine">درجة الالتزام تُحسب من سجل حقيقي: الرد خلال المهلة، القبول العادل، وعدم المخالفات. تظهر «—» عندما لا يوجد سجل بعد.</p>`
          : `<div class="kpis" style="margin-top:14px"><div class="kpi"><small>اكتمال الملف</small><b>${fmt(p.completeness)}٪</b></div><div class="kpi"><small>إقامات مكتملة</small><b>${fmt(p.stats.stays || 0)}</b></div></div>`}
        <div class="row-actions" style="margin-top:14px">${me && me.id !== p.id ? RS.ReportLink('user', p.id, 'إبلاغ عن هذا المستخدم') : ''}${me && me.id === p.id ? '<a class="btn sm ghost" href="/profile">تعديل ملفي</a>' : ''}</div>
      </section>
      <section class="panel"><h3>التقييمات</h3><div id="rv-box"><div class="skel" style="height:60px"></div></div></section></main>` + Footer()); bindNav(); top(); RS.loadReviews('rv-box', p.id);
  });
})();
