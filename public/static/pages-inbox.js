/* ShareRent — notifications inbox + in-platform messaging (phone numbers are blocked server-side) */
(() => {
  'use strict';
  const { fmt, esc, icon, fmtDT, api, post, user, toast, errMsg, route, go, mount, loadingPage, requireLogin, GenderBadge, Verified, Status, Nav, bindNav, Footer, refreshCounts } = RS;

  const ICONS = { inquiry: 'message', message: 'mail', request_message: 'send', booking_new: 'calendar', booking_paid: 'card', booking_approved: 'check-circle', booking_declined: 'x-circle', booking_expired: 'clock', blocked_attempt: 'ban', subscription_expiring: 'alert', system: 'bell' };
  const TYPE_LABEL = { inquiry: 'استفسار', message: 'رسالة', request_message: 'رد على طلبك', booking_new: 'حجز جديد', booking_paid: 'تم الدفع', booking_approved: 'قبول الحجز', booking_declined: 'رفض الحجز', booking_expired: 'انتهاء الحجز', blocked_attempt: 'رسالة محجوبة', subscription_expiring: 'الاشتراك', system: 'المنصة' };

  const GUARD_HINT = `<div class="guard-hint">${icon('lock', 18)}<span>كل التواصل داخل المنصة. أي رقم جوال أو وسيلة تواصل خارجية (أرقاماً أو كلمات، عربي أو إنجليزي) تُحجب تلقائياً لحماية الطرفين.</span></div>`;

  // ---------- /notifications ----------
  route('/notifications', async () => {
    if (!requireLogin()) return;
    loadingPage();
    let d; try { d = await api('/api/notifications'); } catch (e) { return mount(Nav('notifications') + `<main class="wrap post"><div class="alert err">${esc(errMsg(e))}</div></main>` + Footer()), bindNav(); }
    const u = user();
    const item = (n) => `
      <a class="notif ${n.read_at ? '' : 'unread'} ${n.type === 'blocked_attempt' ? 'blocked' : ''}" href="${esc(n.link || '#')}" data-id="${n.id}" id="notif-${n.id}">
        <span class="notif-ic" aria-hidden="true">${icon(ICONS[n.type] || ICONS.system, 20)}</span>
        <span class="notif-body"><b>${esc(n.title)}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}<small>${esc(TYPE_LABEL[n.type] || '')} · ${fmtDT(n.created_at)}</small></span>
        ${n.read_at ? '' : '<span class="dot" aria-label="غير مقروء"></span>'}
      </a>`;
    mount(Nav('notifications') + `
    <main class="wrap post slim inbox-page" id="notifications-page">
      <div class="sect-head"><div><span class="eyebrow">${u.role === 'owner' ? 'حساب المالك' : u.role === 'admin' ? 'الإدارة' : 'حساب المستأجر'}</span><h2>الإشعارات ${d.unread ? `<span class="count-pill">${fmt(d.unread)} جديد</span>` : ''}</h2></div>
        <div class="row-actions"><a class="btn ghost sm" href="/messages">الرسائل${d.unread_messages ? ` (${fmt(d.unread_messages)})` : ''}</a>${d.unread ? `<button class="btn sm" id="read-all">تعليم الكل كمقروء</button>` : ''}</div></div>
      ${GUARD_HINT}
      <section class="notif-list" id="notif-list" aria-live="polite">
        ${d.notifications.length ? d.notifications.map(item).join('') : `<div class="empty"><h3>لا توجد إشعارات بعد</h3><p>ستصلك هنا الاستفسارات والحجوزات وكل ما يخصّ حسابك.</p><a class="btn" href="/browse">تصفّح الغرف</a></div>`}
      </section>
    </main>` + Footer());
    bindNav();
    const ra = document.getElementById('read-all');
    if (ra) ra.addEventListener('click', async () => { ra.disabled = true; try { await post('/api/notifications/read', {}); document.querySelectorAll('.notif.unread').forEach((n) => { n.classList.remove('unread'); n.querySelector('.dot')?.remove(); }); document.querySelector('.count-pill')?.remove(); ra.remove(); refreshCounts(); } catch (e) { toast(errMsg(e), 'err'); ra.disabled = false; } });
    document.getElementById('notif-list').addEventListener('click', (e) => {
      const a = e.target.closest('.notif'); if (!a) return;
      if (a.classList.contains('unread')) { post('/api/notifications/read', { ids: [+a.dataset.id] }).then(refreshCounts).catch(() => {}); a.classList.remove('unread'); }
      if (!a.getAttribute('href') || a.getAttribute('href') === '#') e.preventDefault();
    });
    window.scrollTo(0, 0);
  });

  // ---------- /messages ----------
  const convTitle = (c) => c.unit_title ? `${esc(c.unit_title)}` : c.req_city ? `طلب سكن · ${esc(c.room_pref || 'سكن')} في ${esc(c.req_city)}` : c.booking_ref ? `حجز ${esc(c.booking_ref)}` : 'محادثة';
  const convSub = (c) => [c.district && c.city ? `${esc(c.district)}، ${esc(c.city)}` : '', c.kind ? (c.kind === 'room' ? 'غرفة في شقة مشتركة' : 'شقة كاملة مع شركاء') : '', c.booking_status ? Status(c.booking_status) : ''].filter(Boolean).join(' · ');

  route('/messages', async () => {
    if (!requireLogin()) return;
    loadingPage();
    let d; try { d = await api('/api/conversations'); } catch (e) { return mount(Nav('messages') + `<main class="wrap post"><div class="alert err">${esc(errMsg(e))}</div></main>` + Footer()), bindNav(); }
    const u = user();
    mount(Nav('messages') + `
    <main class="wrap post slim inbox-page" id="messages-page">
      <div class="sect-head"><div><span class="eyebrow">${u.role === 'owner' ? 'حساب المالك' : u.role === 'admin' ? 'الإدارة' : 'حساب المستأجر'}</span><h2>الرسائل</h2></div><a class="btn ghost sm" href="/notifications">الإشعارات</a></div>
      ${GUARD_HINT}
      <section class="conv-list" id="conv-list">
        ${d.conversations.length ? d.conversations.map((c) => `
          <a class="conv ${c.unread ? 'unread' : ''}" href="/messages/${c.id}" id="conv-${c.id}">
            <div class="av ${c.other_gender === 'f' ? 'f' : ''}">${esc((c.other_name || '؟')[0])}</div>
            <div class="conv-body">
              <div class="conv-top"><b>${esc(c.other_name || 'مستخدم')} ${c.other_verified ? Verified() : ''} <span class="muted">· ${c.other_role === 'owner' ? 'مؤجر' : c.other_role === 'admin' ? 'الإدارة' : 'مستأجر'}</span></b><small class="muted">${fmtDT(c.last_message_at)}</small></div>
              <div class="conv-title">${convTitle(c)}</div>
              <div class="conv-sub muted">${convSub(c)}</div>
              <div class="conv-last">${esc(c.last_body || '')}</div>
            </div>
            ${c.unread ? `<span class="badge-n">${fmt(c.unread)}</span>` : ''}
          </a>`).join('') : `<div class="empty"><h3>لا توجد محادثات بعد</h3><p>${u.role === 'owner' ? 'عندما يستفسر مستأجر عن غرفتك أو يحجزها ستجد المحادثة هنا.' : 'اسأل المؤجر من صفحة أي غرفة وستجد المحادثة هنا.'}</p><a class="btn" href="${u.role === 'owner' ? '/dashboard' : '/browse'}">${u.role === 'owner' ? 'لوحة المالك' : 'تصفّح الغرف'}</a></div>`}
      </section>
    </main>` + Footer());
    bindNav();
    window.scrollTo(0, 0);
  });

  // ---------- /messages/:id ----------
  route('/messages/:id', async (r) => {
    if (!requireLogin()) return;
    loadingPage();
    let d; try { d = await api('/api/conversations/' + r.id); } catch (e) { if (e.status === 404) return RS.notFound(); return mount(Nav('messages') + `<main class="wrap post"><div class="alert err">${esc(errMsg(e))}</div></main>` + Footer()), bindNav(); }
    const u = user(); const c = d.conversation;
    const bubble = (m) => `
      <div class="bubble ${m.sender_id === u.id ? 'me' : 'them'} ${m.blocked ? 'blocked' : ''}" id="m-${m.id}">
        ${m.sender_id !== u.id ? `<small class="who">${esc(m.sender_name || c.other_name || '')}</small>` : ''}
        <div class="txt">${esc(m.body)}</div>
        ${m.blocked ? `<small class="blk">${icon('ban', 12)} حُجب جزء من هذه الرسالة (محاولة تبادل رقم جوال أو وسيلة تواصل خارجية)</small>` : ''}
        <small class="t">${fmtDT(m.created_at)}</small>
      </div>`;
    const ctxLink = c.listing_id ? `<a class="link" href="/listing/${c.listing_id}">عرض الغرفة</a>` : c.request_id ? `<a class="link" href="/requests/${c.request_id}">عرض الطلب</a>` : c.booking_ref && u.role === 'tenant' ? `<a class="link" href="/booking/${esc(c.booking_ref)}">تفاصيل الحجز</a>` : c.booking_ref ? `<a class="link" href="/dashboard/bookings">الحجوزات</a>` : '';
    mount(Nav('messages') + `
    <main class="wrap post slim inbox-page thread-page" id="thread-page">
      <a class="back-link" href="/messages">${icon('chevron-right', 16)}كل الرسائل</a>
      <header class="thread-head">
        <div class="av ${c.other_gender === 'f' ? 'f' : ''}">${esc((c.other_name || '؟')[0])}</div>
        <div><b>${esc(c.other_name || 'مستخدم')} ${c.other_verified ? Verified() : ''}</b> <span class="muted">· ${c.other_role === 'owner' ? 'مؤجر' : c.other_role === 'admin' ? 'الإدارة' : 'مستأجر'}</span><div class="muted">${convTitle(c)}${convSub(c) ? ' · ' + convSub(c) : ''}</div></div>
        ${ctxLink}
      </header>
      ${c.masked ? `<p class="fine">${icon('lock', 14)} يظهر الاسم الأول فقط للطرفين حتى يكتمل حجز مدفوع بينكما.</p>` : ''}
      ${c.contact_allowed ? `<div class="alert ok">${icon('check-circle', 18)}<span>الحجز مؤكد ومدفوع — المحادثة مفتوحة وتقدرون تتبادلون أرقام التواصل وتتفقون على الاستلام.</span></div>` : GUARD_HINT}
      <section class="thread" id="thread" aria-live="polite">${d.messages.map(bubble).join('')}</section>
      ${!c.open ? `<div class="chat-lock">${icon('lock', 18)}<div><b>المحادثة مقفلة لين يتأكد الحجز</b><span>${esc(d.closed_notice || '')}</span></div></div>` : d.suspended_until && !c.contact_allowed ? `<div class="guard-note" role="alert">${icon('ban', 18)}<span>المراسلة معلّقة حتى ${fmtDT(d.suspended_until)} بسبب تكرار محاولات تبادل أرقام الجوال. يمكنك القراءة ومتابعة الحجوزات. <a class="link" href="/trust">التفاصيل</a></span></div>` : `
      <div class="quick-replies" id="quick-replies">${(!c.contact_allowed ? [] : u.role === 'owner' ? ['أهلاً وسهلاً! الحجز مؤكد ✓', 'متى يناسبك الاستلام؟', 'هذا رقمي للتنسيق: ', 'الموقع بالتفصيل: ', 'الإيجار يُدفع وقت الاستلام'] : ['أهلاً! متى يناسبك الاستلام؟', 'هذا رقمي للتنسيق: ', 'أرسل لي الموقع بالتفصيل', 'هل الإيجار يشمل الفواتير؟', 'ما قواعد الضيوف والهدوء؟']).map((q) => `<button type="button" class="chip" data-qr="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <form class="composer" id="composer">
        <textarea id="composer-txt" rows="2" maxlength="2000" placeholder="${c.contact_allowed ? 'اكتب رسالتك…' : 'اكتب رسالتك… (بدون أرقام جوال أو وسائل تواصل خارجية)'}" required></textarea>
        <button class="btn" type="submit" id="composer-send">${icon('send', 18)}إرسال</button>
      </form>`}
      <div id="composer-note"></div>
      <div class="row-actions" style="margin-top:10px">${RS.ReportLink ? RS.ReportLink('conversation', c.id, 'إبلاغ عن هذه المحادثة') : ''}<a class="link" href="/profile/${c.other_id}">ملف ${esc(c.other_name || '')}</a></div>
    </main>` + Footer());
    bindNav();
    refreshCounts();
    const th = document.getElementById('thread'); th.scrollTop = th.scrollHeight;
    const form = document.getElementById('composer'), ta = document.getElementById('composer-txt'), note = document.getElementById('composer-note'), btn = document.getElementById('composer-send');
    const qr = document.getElementById('quick-replies'); if (qr) qr.addEventListener('click', (e) => { const b = e.target.closest('[data-qr]'); if (!b) return; ta.value = b.dataset.qr; ta.focus(); });
    if (!form) { window.scrollTo(0, 0); return; }
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const txt = ta.value.trim(); if (txt.length < 1) return;
      btn.disabled = true; note.innerHTML = '';
      try {
        const res = await post(`/api/conversations/${c.id}/messages`, { message: txt });
        th.insertAdjacentHTML('beforeend', bubble({ id: res.message_id, sender_id: u.id, body: res.body, blocked: res.blocked ? 1 : 0, created_at: new Date().toISOString() }));
        if (res.blocked) note.innerHTML = `<div class="guard-note" role="alert">${icon('ban', 18)}<span>${esc(res.notice)}</span></div>`;
        ta.value = ''; th.scrollTop = th.scrollHeight;
      } catch (err) { if ((err.status === 400 && err.data?.error === 'blocked') || err.data?.error === 'suspended' || err.data?.error === 'chat_closed') note.innerHTML = `<div class="guard-note" role="alert">${icon('ban', 18)}<span>${esc(err.data.message)}</span></div>`; else toast(errMsg(err), 'err'); }
      btn.disabled = false; ta.focus();
    });
    // light polling for new messages while the thread is open
    let last = d.messages.length ? d.messages[d.messages.length - 1].id : 0; let alive = true;
    const tick = async () => {
      if (!alive || location.pathname !== '/messages/' + r.id) { alive = false; return; }
      if (document.visibilityState === 'visible') try { const nd = await api('/api/conversations/' + r.id); const fresh = nd.messages.filter((m) => m.id > last && !document.getElementById('m-' + m.id)); if (fresh.length) { fresh.forEach((m) => th.insertAdjacentHTML('beforeend', bubble(m))); last = nd.messages[nd.messages.length - 1].id; th.scrollTop = th.scrollHeight; refreshCounts(); } } catch (_) { }
      if (alive) setTimeout(tick, 12000);
    };
    setTimeout(tick, 12000);
    window.scrollTo(0, 0);
  });

  // helper used by other pages: open (or create) a conversation
  RS.openConversation = async (payload) => {
    try { const res = await post('/api/conversations', { ...payload, message: payload.message || 'مرحباً، أتواصل معك بخصوص الحجز.' }); go('/messages/' + res.conversation_id); }
    catch (e) { if (e.status === 400 && e.data?.error === 'blocked') toast(e.data.message, 'err'); else toast(errMsg(e), 'err'); }
  };
})();
