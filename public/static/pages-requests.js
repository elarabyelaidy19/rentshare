/* ShareRent — public housing requests (free, no phone numbers) */
(() => {
  'use strict';
  const { fmt, esc, icon, todayPlus, fmtDate, fmtDT, api, post, META, user, toast, errMsg, route, go, replace, mount, loadingPage, notFound, requireLogin, GenderBadge, Status, Nav, bindNav, Footer, chips, mkField, captureFields, requireFields } = RS;

  const ROOM_PREFS = ['أي نوع', 'غرفة مفردة', 'غرفة ماستر', 'شقة كاملة مع شركاء'];
  const RequestCard = (x) => `
    <a class="req-card" href="/requests/${x.id}">
      <div class="who"><div class="av ${x.gender === 'f' ? 'f' : ''}">${esc(x.name[0])}</div><div><b>${esc(x.name)}${x.age ? `، ${fmt(x.age)}` : ''}</b><div class="muted">${esc(x.job || 'باحث عن سكن')}</div></div>${GenderBadge(x.gender)}</div>
      <div class="req-meta"><div><small>المدينة</small><b>${esc(x.city)}</b></div><div><small>الميزانية القصوى</small><b>${fmt(x.budget_max)} ر.س</b></div><div><small>النوع المطلوب</small><b>${esc(x.room_pref || 'أي نوع')}</b></div><div><small>الانتقال</small><b>${x.move_date ? fmtDate(x.move_date) : 'مرن'}</b></div></div>
      ${x.districts ? `<div class="muted">الأحياء: ${esc(x.districts)}</div>` : ''}
      ${x.traits.length ? `<div class="tags">${x.traits.slice(0, 4).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="muted" style="font-size:12px">نُشر ${fmtDT(x.created_at)} · ${fmt(x.views)} مشاهدة</div>
    </a>`;

  RS.RequestCard = RequestCard;

  // ---------- list ----------
  // requests are private now: the public list only exists for the site admin
  route('/requests', async (r) => {
    if (!RS.user() || RS.user().role !== 'admin') return go('/requests/new');
    const st = { g: r.q.get('g') === 'f' ? 'f' : 'm', city: r.q.get('city') || 'الكل', pref: r.q.get('pref') || '' };
    const params = () => { const p = new URLSearchParams(); p.set('g', st.g); if (st.city !== 'الكل') p.set('city', st.city); if (st.pref) p.set('room_pref', st.pref); return p; };
    window.scrollTo(0, 0);
    mount(Nav('requests') + `
    <main class="wrap browse" id="requests-page">
      <aside class="filters" aria-label="عوامل التصفية">
        <div class="alert info" style="display:block"><b>عندك غرفة؟</b> تصفّح طلبات الباحثين وراسلهم داخل المنصة — بدون أرقام جوال.</div>
        <div class="seg big" id="r-gender"><button data-g="m">قسم الشباب</button><button data-g="f">قسم البنات</button></div>
        <div class="fgroup"><h5>المدينة</h5><div class="chips" id="r-city"></div></div>
        <div class="fgroup"><h5>النوع المطلوب</h5><div class="chips" id="r-pref"><button class="chip" data-pref="">الكل</button>${ROOM_PREFS.map((p) => `<button class="chip" data-pref="${esc(p)}">${esc(p)}</button>`).join('')}</div></div>
        <a class="btn block" href="/requests/new">${icon('plus', 16)}أضف طلب سكنك مجاناً</a>
      </aside>
      <section aria-live="polite"><div class="sect-head"><div><span class="eyebrow">طلبات السكن · مجاني</span><h2 id="r-title">…</h2></div></div><div id="r-grid"><div class="grid2"><div class="skel" style="height:220px"></div><div class="skel" style="height:220px"></div></div></div></section>
    </main>` + Footer());
    bindNav();
    const $ = (id) => document.getElementById(id);
    const paint = () => { $('r-gender').querySelectorAll('button').forEach((b) => { b.className = b.dataset.g === st.g ? 'on' + (st.g === 'f' ? ' f' : '') : ''; }); $('r-city').innerHTML = ['الكل', ...META.cities].map((c) => `<button class="chip ${st.city === c ? 'on' : ''}" data-city="${esc(c)}">${esc(c)}</button>`).join(''); $('r-pref').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.pref === st.pref)); };
    let seq = 0;
    const load = async () => { const my = ++seq; try { const d = await api('/api/requests?' + params()); if (my !== seq) return; $('r-title').textContent = `${fmt(d.count)} طلب ${st.g === 'f' ? 'من بنات' : 'من شباب'}${st.city !== 'الكل' ? ' في ' + st.city : ''}`; $('r-grid').innerHTML = d.count ? `<div class="grid2">${d.requests.map(RequestCard).join('')}</div>` : `<div class="empty"><h3>لا توجد طلبات هنا بعد</h3><p>كن أول من يضيف طلبه — مجاناً وبدون رقم جوال.</p><a class="btn" href="/requests/new">أضف طلبك</a></div>`; } catch (e) { if (my === seq) $('r-grid').innerHTML = `<div class="alert err">${esc(errMsg(e))}</div>`; } };
    const update = () => { paint(); replace('/requests?' + params()); load(); };
    $('r-gender').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { st.g = b.dataset.g; update(); } });
    $('r-city').addEventListener('click', (e) => { const b = e.target.closest('[data-city]'); if (b) { st.city = b.dataset.city; update(); } });
    $('r-pref').addEventListener('click', (e) => { const b = e.target.closest('[data-pref]'); if (b) { st.pref = b.dataset.pref; update(); } });
    update();
  });

  // ---------- new (free) ----------
  route('/requests/new', () => {
    const u = user();
    const st = { g: u?.gender || 'm', traits: u?.traits?.slice() || [], busy: false, fields: { name: u?.name || '', age: u?.age || '', job: u?.job || '', city: META.cities[0], contact: u?.email || '', room_pref: 'أي نوع', budget_max: 1500 } };
    const F = mkField(st);
    const paint = () => {
      mount(Nav('requests') + `
      <main class="wrap post" id="request-new">
        <div class="post-head"><a class="back-link" href="/" style="margin:0">${icon('chevron-right', 16)}الرئيسية</a><div><span class="eyebrow">مجاني</span><h1>اطلب سكن</h1><p class="muted">قل لنا وش تدوّر عليه. طلبك يوصل لفريق شير رنت بس وما يظهر للعامة، ونرشّح لك الغرف المناسبة — ويوصلك تنبيه تلقائي على بريدك وفي حسابك أول ما ينزل سكن يطابق طلبك.</p></div></div>
        <div class="post-grid">
          <form class="form" id="post-form" novalidate>
            <div class="fld"><label>القسم</label><div class="seg" id="rq-gender"><button type="button" data-g="m" class="${st.g === 'm' ? 'on' : ''}">شاب</button><button type="button" data-g="f" class="${st.g === 'f' ? 'on' : ''}">بنت</button></div></div>
            <div class="two">${F.inp('name', 'الاسم الأول', 'placeholder="أحمد" required')}${F.inp('age', 'العمر', 'type="number" min="16" max="90" placeholder="27"')}</div>
            ${F.inp('job', 'المهنة', 'placeholder="مثال: محاسب، مهندس، طالب جامعي"')}
            <div class="two">${F.sel('city', 'المدينة', META.cities)}${F.inp('districts', 'الأحياء المفضلة', 'placeholder="الملقا، النرجس…"')}</div>
            <div class="two">${F.inp('budget_max', 'الميزانية القصوى للفرد (ريال/شهر)', 'type="number" min="300" inputmode="numeric" required')}${F.sel('room_pref', 'النوع المطلوب', ROOM_PREFS)}</div>
            <div class="two">${F.inp('move_date', 'تاريخ الانتقال (اختياري)', `type="date" min="${todayPlus(0)}"`)}${F.sel('duration_months', 'المدة (اختياري)', [['', 'غير محدّدة'], ['3', '٣ أشهر'], ['6', '٦ أشهر'], ['12', 'سنة']])}</div>
            <div class="fld"><label>صفاتك</label>${chips(META.traits, st.traits, 'traits')}</div>
            ${F.ta('notes', 'مواصفات إضافية', 'مثال: أبي شقة قريبة من المترو، دور أرضي، الساكنين موظفين وغير مدخنين…')}
            ${F.inp('contact', 'بريدك الإلكتروني للتواصل', 'type="email" dir="ltr" placeholder="name@example.com" required')}
            <div class="inline-note">${icon('lock', 18)}<span>بريدك وطلبك ما يظهرون لأي أحد غير فريق شير رنت. نرسل لك الترشيحات على بريدك وفي إشعارات حسابك.</span></div>
            <div class="form-nav"><button type="submit" class="btn" ${st.busy ? 'disabled' : ''}>${st.busy ? 'جارٍ الإرسال…' : 'أرسل طلبي'}</button></div>
          </form>
          <aside class="summary"><span class="eyebrow">ملخص</span><h3>طلب سكن</h3><div class="sum-row"><span>القسم</span><b>${st.g === 'f' ? 'البنات' : 'الشباب'}</b></div><div class="sum-row"><span>يظهر للعامة</span><b>لا</b></div><div class="sum-row"><span>الترشيحات</span><b>على بريدك</b></div><div class="sum-row"><span>رقم الجوال</span><b>غير مطلوب</b></div><div class="tags">${st.traits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div><div class="sum-total"><span>الرسوم</span><b>مجاناً</b></div><p class="fine">تدفع عمولة الحجز فقط عندما تحجز غرفة من الموقع</p></aside>
        </div></main>` + Footer());
      bindNav();
      const form = document.getElementById('post-form');
      document.getElementById('rq-gender').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { st.g = b.dataset.g; captureFields(st); paint(); } });
      form.addEventListener('click', (e) => { const chip = e.target.closest('[data-chips] .chip'); if (chip) { const v = chip.dataset.v; st.traits = st.traits.includes(v) ? st.traits.filter((x) => x !== v) : [...st.traits, v]; captureFields(st); paint(); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); captureFields(st);
        if (!requireFields(['name', 'budget_max', 'contact'])) return;
        st.busy = true; paint();
        try { const res = await post('/api/requests', { name: st.fields.name, gender: st.g, age: st.fields.age ? +st.fields.age : null, job: st.fields.job, city: st.fields.city, districts: st.fields.districts, budget_max: +st.fields.budget_max, move_date: st.fields.move_date || null, duration_months: st.fields.duration_months || null, room_pref: st.fields.room_pref, traits: st.traits, notes: st.fields.notes, contact: st.fields.contact }); const u2 = RS.user(); mount(Nav('requests') + `<main class="wrap post"><div class="success"><div class="ok-dot">${icon('check', 30)}</div><h1>وصلنا طلبك</h1><p>${res.matched ? `لقينا ${fmt(res.matched)} سكن يناسب طلبك الحين، وأرسلناه لبريدك${u2 ? ' وإشعاراتك' : ''}. ` : ''}فريق شير رنت بيرشّح لك الغرف المناسبة، ويوصلك تنبيه تلقائي أول ما ينزل سكن يطابق طلبك.</p><div class="row"><a class="btn" href="/browse?g=${st.g}&city=${encodeURIComponent(st.fields.city)}">تصفّح الغرف الحين</a>${u2 ? '<a class="btn ghost" href="/my/requests">طلباتي</a>' : `<a class="btn ghost" href="/register?next=/my/requests">أنشئ حساب لمتابعة طلبك</a>`}</div></div></main>` + Footer()); bindNav(); window.scrollTo(0, 0); return; }
        catch (err) { toast(errMsg(err), 'err'); st.busy = false; paint(); }
      });
      window.scrollTo(0, 0);
    };
    paint();
  });

  // ---------- detail + message ----------
  route('/requests/:id', async (r) => {
    loadingPage();
    let x; try { x = await api('/api/requests/' + r.id); } catch (e) { if (e.status === 404) return notFound(); throw e; }
    const u = user(); const mine = !!(u && x.contact !== undefined);
    mount(Nav('requests') + `
    <main class="wrap detail" id="request-detail">
      <a class="back-link" href="/requests?g=${x.gender}">${icon('chevron-right', 16)}رجوع للطلبات</a>
      ${r.q.get('new') ? `<div class="alert info" style="margin-bottom:18px">${icon('check-circle', 18)}<span>طلبك منشور الآن. ${u ? 'تابع الرسائل من هنا أو من «طلباتي».' : 'احفظ هذا الرابط لمتابعة الرسائل، أو <a class="link" href="/register?next=/my/requests">أنشئ حساباً</a> لإدارتها.'}</span></div>` : ''}
      <div class="detail-grid">
        <article>
          <div class="d-head">${GenderBadge(x.gender)}<span class="muted">نُشر ${fmtDT(x.created_at)} · ${fmt(x.views)} مشاهدة</span></div>
          <h1 class="d-title">${esc(x.name)}${x.age ? `، ${fmt(x.age)}` : ''} — يبحث عن ${esc(x.room_pref || 'سكن')} في ${esc(x.city)}</h1>
          <div class="facts"><div><small>الميزانية القصوى</small><b>${fmt(x.budget_max)} ر.س</b></div><div><small>الانتقال</small><b>${x.move_date ? fmtDate(x.move_date) : 'مرن'}</b></div><div><small>المدة</small><b>${x.duration_months ? fmt(x.duration_months) + ' أشهر' : 'غير محدّدة'}</b></div></div>
          ${x.job ? `<h4>المهنة</h4><p class="about">${esc(x.job)}</p>` : ''}
          ${x.districts ? `<h4>الأحياء المفضلة</h4><p class="about">${esc(x.districts)}</p>` : ''}
          ${x.traits.length ? `<h4>صفاته</h4><div class="tags lg">${x.traits.map((t) => `<span class="tag strong">${icon('check', 14)}${esc(t)}</span>`).join('')}</div>` : ''}
          ${x.notes ? `<h4>مواصفات إضافية</h4><p class="about">${esc(x.notes)}</p>` : ''}
          ${mine ? `<h4>الرسائل الواردة (${fmt((x.messages || []).length)})</h4>${(x.messages || []).length ? `<div style="display:grid;gap:10px">${x.messages.map((m) => `<div class="msg"><b>${esc(m.from_name)} <span class="muted" dir="ltr">· ${esc(m.from_contact || '')}</span></b><span>${esc(m.message)}</span><small>${fmtDT(m.created_at)}</small></div>`).join('')}</div>` : '<p class="muted">ما وصلتك رسائل بعد.</p>'}` : ''}
        </article>
        <aside class="book">
          ${mine ? `<div class="alert info">هذا طلبك. بريد التواصل المسجّل: <b dir="ltr">${esc(x.contact)}</b> (لا يظهر للعامة).</div><button class="btn ghost block" id="close-req">إغلاق الطلب (وجدت سكناً)</button>`
          : `<h3 style="font-size:18px;font-weight:600">عندك غرفة تناسبه؟</h3><p class="fine">راسله داخل المنصة. ${u ? 'يُرسل بريدك المسجّل ليرد عليك.' : 'اكتب اسمك وبريدك ليرد عليك.'} أرقام الجوال مرفوضة.</p>
            <form id="msg-form" class="fld" style="gap:10px">
              ${u ? '' : `<input name="from_name" placeholder="اسمك" required><input name="from_contact" type="email" dir="ltr" placeholder="بريدك الإلكتروني" required>`}
              <textarea name="message" rows="4" placeholder="مثال: عندي غرفة ماستر في الملقا بـ ١٨٠٠، متاحة من بداية الشهر…" required></textarea>
              <button class="btn block" type="submit">إرسال داخل المنصة</button>
            </form>
            <a class="btn ghost block sm" href="/post/owner">أو اعرض غرفتك ليحجزها</a>`}
          ${u && !mine && RS.ReportLink ? `<div style="margin-top:8px">${RS.ReportLink('request', x.id, 'إبلاغ عن هذا الطلب')}</div>` : ''}
          <ul class="fine-list"><li>الطلبات مجانية وتظهر للجميع</li><li>بدون أرقام جوال — تواصل عبر البريد/المنصة</li><li>الحجز من الموقع بعمولة ${fmt(META.fees.commission)} ر.س فقط</li></ul>
        </aside>
      </div>
    </main>` + Footer());
    bindNav();
    const mf = document.getElementById('msg-form');
    if (mf) mf.addEventListener('submit', async (e) => {
      e.preventDefault(); const btn = mf.querySelector('button[type=submit]'); btn.disabled = true;
      const old = mf.querySelector('.guard-note'); if (old) old.remove();
      const el = mf.elements;
      try {
        const res = await post(`/api/requests/${x.id}/messages`, { message: el.message.value, from_name: el.from_name?.value, from_contact: el.from_contact?.value });
        mf.reset();
        if (res && res.conversation_id) { toast('أُرسلت رسالتك — تابع المحادثة داخل المنصة', 'ok'); go('/messages/' + res.conversation_id); }
        else toast('أُرسلت رسالتك — يرد عليك صاحب الطلب على بريدك', 'ok');
      } catch (err) {
        if (err.status === 400 && err.data && err.data.error === 'blocked') mf.insertAdjacentHTML('beforeend', `<div class="guard-note" role="alert">${icon('ban', 18)}<span>${esc(err.data.message)}</span></div>`);
        else toast(errMsg(err), 'err');
      }
      btn.disabled = false;
    });
    const cl = document.getElementById('close-req');
    if (cl) cl.addEventListener('click', async () => { if (!confirm('إغلاق الطلب؟ لن يظهر للعامة بعد الآن.')) return; try { await post(`/api/requests/${x.id}`, { status: 'closed' }, 'PATCH'); toast('تم إغلاق الطلب', 'ok'); go('/my/requests'); } catch (err) { toast(errMsg(err), 'err'); } });
    window.scrollTo(0, 0);
  });

  route('/my/requests', async () => {
    if (!requireLogin()) return;
    loadingPage();
    const { requests } = await api('/api/my/requests');
    mount(Nav('requests') + `<main class="wrap post slim"><div class="sect-head"><div><span class="eyebrow">حسابي</span><h2>طلباتي</h2></div><a class="btn sm" href="/requests/new">${icon('plus', 16)}طلب جديد</a></div>${requests.length ? `<div class="stack">${requests.map((x) => `<div class="my-booking"><div class="panel-head"><b>${esc(x.room_pref || 'سكن')} في ${esc(x.city)} · حتى ${fmt(x.budget_max)} ر.س</b>${Status(x.status)}</div><div class="muted">${fmt(x.views)} مشاهدة · ${fmt(x.messages)} رسالة · ${fmtDT(x.created_at)}</div><a class="link" href="/requests/${x.id}">عرض الطلب والرسائل</a></div>`).join('')}</div>` : `<div class="empty"><h3>ما عندك طلبات</h3><a class="btn" href="/requests/new">أضف طلبك مجاناً</a></div>`}</main>` + Footer()); bindNav();
  });
})();
