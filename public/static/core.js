/* ShareRent — frontend core: helpers, auth state, nav, routing, shared components */
window.RS = (() => {
  'use strict';
  const $app = document.getElementById('app');
  const LOC = () => (document.documentElement.lang === 'en' ? 'en-US' : 'ar-SA');
  const fmt = (n) => Number(n || 0).toLocaleString(LOC());
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const todayPlus = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
  const fmtDate = (iso) => { try { return new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return iso; } };
  const fmtDT = (iso) => { try { return new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z').toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };

  const ICONS = {
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
    bed: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>',
    bath: '<path d="M9 6 6.5 3.5a1.5 1.5 0 0 0-1-.5C4.683 3 4 3.683 4 4.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M10 5 8 7M2 12h20M7 19v2M17 19v2"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
    snowflake: '<path d="M2 12h20M12 2v20"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    walk: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4M4 13h4"/>',
    sofa: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2M20 18v2M12 4v9"/>',
    washer: '<path d="M3 6h3M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    train: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1M15 15l1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3M16 19l2 3"/>',
    message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    calendar: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    refund: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    hourglass: '<path d="M5 22h14M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    trend: '<path d="M22 17l-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
    clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3M13 20h9M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    card: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    banknote: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>',
    waves: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    anchor: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>',
    sailboat: '<path d="M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z"/><path d="M21 14 10 2 3 14h18Z"/><path d="M10 2v16"/>',
    'moon-star': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9"/><path d="M20 3v4M22 5h-4"/>',
    palm: '<path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4"/><path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3"/><path d="M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35"/><path d="M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14"/>',
  };
  const icon = (name, size = 20, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
  const AMENITY_ICONS = { 'مكيف': 'snowflake', 'حمام خاص': 'bath', 'مطبخ مشترك': 'utensils', 'غسالة': 'washer', 'إنترنت': 'wifi', 'موقف سيارة': 'car', 'مفروشة': 'sofa', 'قريبة من المترو': 'train' };
  const TAB_ART = {
    rooms: `<svg class="ti" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="ti-rw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF9"/><stop offset="1" stop-color="#E9E1D3"/></linearGradient><linearGradient id="ti-rr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2FB09D"/><stop offset="1" stop-color="#0B6A61"/></linearGradient></defs><ellipse cx="24" cy="43" rx="16" ry="2.6" fill="#000" opacity=".08"/><path d="M10.5 22 24 10.6 37.5 22v17.5a2.5 2.5 0 0 1-2.5 2.5H13a2.5 2.5 0 0 1-2.5-2.5Z" fill="url(#ti-rw)"/><path d="M6.5 23.5 24 8.5l17.5 15" fill="none" stroke="url(#ti-rr)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="13" y="25" width="5" height="5" rx="1.2" fill="#BFE3DA"/><rect x="30" y="25" width="5" height="5" rx="1.2" fill="#BFE3DA"/><path d="M19.5 42v-8.5a4.5 4.5 0 0 1 9 0V42Z" fill="#22312F"/><circle cx="26" cy="37.5" r="1" fill="#fff"/></svg>`,
    map: `<svg class="ti" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="ti-mp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F48E78"/><stop offset="1" stop-color="#D2513F"/></linearGradient></defs><ellipse cx="24" cy="43.5" rx="17" ry="2.4" fill="#000" opacity=".08"/><path d="M6 15.5 16.5 11l15 4.5L42 11v26.5L31.5 42l-15-4.5L6 42Z" fill="#F6F1E8"/><path d="M16.5 11v26.5l15 4.5V15.5Z" fill="#E7DECF"/><path d="M9 33c5-6 10 1 15-4.5S34 24 39 26.5" fill="none" stroke="#8FCDBE" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0.1 4.2"/><path d="M30 5.5a7.5 7.5 0 0 1 7.5 7.5c0 5.6-7.5 12-7.5 12s-7.5-6.4-7.5-12A7.5 7.5 0 0 1 30 5.5Z" fill="url(#ti-mp)"/><circle cx="30" cy="13" r="2.8" fill="#fff"/></svg>`,
    requests: `<svg class="ti" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="ti-qb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#ECE6DB"/></linearGradient></defs><ellipse cx="24" cy="43.5" rx="15" ry="2.4" fill="#000" opacity=".08"/><path d="M7 13a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H21l-8.5 7v-7.2A6 6 0 0 1 7 27Z" fill="url(#ti-qb)" stroke="#E2DACB" stroke-width="1"/><path d="M16.5 21 24 14.6l7.5 6.4V27a1.4 1.4 0 0 1-1.4 1.4H17.9a1.4 1.4 0 0 1-1.4-1.4Z" fill="#0B766C"/><rect x="22.4" y="22.5" width="3.2" height="5.9" rx="1.6" fill="#fff"/><circle cx="38.5" cy="8.5" r="4.5" fill="#F07A66" stroke="#fff" stroke-width="1.5"/></svg>`,
  };

  // ---------- API ----------
  class ApiError extends Error { constructor(status, data) { super(data?.message || 'خطأ'); this.status = status; this.data = data || {}; } }
  const api = async (path, opts = {}) => {
    const r = await fetch(path, { credentials: 'same-origin', ...opts });
    let data = null; try { data = await r.json(); } catch { }
    if (!r.ok) {
      // an action that needs a confirmed email sends the user to /verify and back here afterwards
      if (data && data.error === 'verify_email' && location.pathname !== '/verify') setTimeout(() => go('/verify?next=' + encodeURIComponent(location.pathname + location.search)), 600);
      throw new ApiError(r.status, data);
    }
    return data;
  };
  const post = (path, body, method = 'POST') => api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const META = { cities: [], traits: [], amenities: [], roomTypes: [], fees: { commission: 100, photo: 150, approvalHours: 48 }, durations: [], photoSlots: [], plans: [], payment_mode: 'sandbox', user: null };
  const user = () => META.user;
  const setUser = (u) => { META.user = u; };

  // ---------- toasts ----------
  let $toasts;
  const toast = (msg, type = '') => {
    if (!$toasts) { $toasts = document.createElement('div'); $toasts.className = 'toast-wrap'; document.body.appendChild($toasts); }
    const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; $toasts.appendChild(t);
    setTimeout(() => t.remove(), 3800);
  };
  const errMsg = (e) => e?.data?.message || e?.message || 'حدث خطأ غير متوقع';

  // ---------- routing ----------
  const routes = [];
  const route = (pattern, handler) => routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '/?$'), handler });
  const go = (url) => { history.pushState({}, '', url); render(); };
  const replace = (url) => history.replaceState({}, '', url);
  window.addEventListener('popstate', () => render());
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.target.closest('a[href] button')) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('http') || href.startsWith('mailto') || href === '#') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); go(href);
  });
  let renderSeq = 0;
  // page title: a default per section; pages with their own subject (a listing, a city) set a better one
  const DEFAULT_TITLE = 'شير رنت ShareRent — غرف وشقق مشتركة للإيجار في السعودية';
  const setTitle = (t) => { document.title = t ? `${t} | شير رنت ShareRent` : DEFAULT_TITLE; };
  async function render() {
    const seq = ++renderSeq;
    if (seq > 1) setTitle('');
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const q = new URLSearchParams(location.search);
    document.querySelectorAll('.menu').forEach((m) => m.remove());
    const bd = document.getElementById('sheet-bd'); if (bd) bd.remove();
    document.body.classList.remove('sheet-open', 'tb-hide');
    for (const r of routes) {
      const m = path.match(r.re);
      if (m) {
        try { await r.handler({ ...m.groups, q, hash: location.hash.slice(1), path }); }
        catch (err) { console.error(err); if (seq === renderSeq) errorPage(err); }
        return;
      }
    }
    notFound();
  }
  const mount = (html) => { $app.innerHTML = html; };
  const loadingPage = (label = 'جارٍ التحميل…') => mount(Nav('') + `<main class="wrap"><div class="loading"><div class="spinner"></div><span>${label}</span></div></main>`);
  const errorPage = (err) => mount(Nav('') + `<main class="wrap post"><div class="success"><h1>تعذّر تحميل الصفحة</h1><p>${esc(errMsg(err))}</p><div class="row"><a class="btn" href="${esc(location.pathname)}">إعادة المحاولة</a><a class="btn ghost" href="/">الرئيسية</a></div></div></main>` + Footer());
  const notFound = () => mount(Nav('') + `<main class="wrap post"><div class="success"><h1>الصفحة غير موجودة</h1><p>الرابط اللي فتحته غير متاح أو انتهت مدته.</p><div class="row"><a class="btn" href="/browse">تصفّح الغرف</a><a class="btn ghost" href="/">الرئيسية</a></div></div></main>` + Footer());
  const requireLogin = (next) => { if (user()) return true; go('/login?next=' + encodeURIComponent(next || location.pathname + location.search)); return false; };
  // one account rents and hosts: opening an owner page in tenant mode (or the other way) just switches the mode
  const switchMode = async (mode, to) => { try { const r = await post('/api/auth/mode', { mode }); setUser(r.user); toast(mode === 'owner' ? 'صرت في وضع المؤجر' : 'صرت في وضع المستأجر', 'ok'); } catch (err) { toast(errMsg(err), 'err'); } if (to) go(to); else render(); };
  const requireRole = (role, next) => { if (!requireLogin(next)) return false; const u = user(); if (u.role === role || u.role === 'admin') return true;
    if (['owner', 'tenant'].includes(role) && ['owner', 'tenant'].includes(u.role)) { loadingPage(); switchMode(role); return false; } mount(Nav('') + `<main class="wrap post"><div class="success"><h1>غير مسموح</h1><p>هذه الصفحة مخصّصة لحساب ${role === 'owner' ? 'المالك' : role === 'admin' ? 'مدير المنصة' : 'المستأجر'}.</p><a class="btn" href="/">الرئيسية</a></div></main>` + Footer()); return false; };

  // ---------- components ----------
  const MarkDoors = (s = 28, dark = false) => {
    const a = dark ? '#fff' : '#0E2A2B', b = dark ? '#5FD6BC' : '#0F8B7F', k = dark ? '#0E2A2B' : '#fff';
    return `<svg width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true"><path d="M3 37 V15 a8 8 0 0 1 16 0 V37 Z" fill="${a}"/><path d="M21 37 V15 a8 8 0 0 1 16 0 V37 Z" fill="${b}"/><circle cx="15" cy="26" r="1.8" fill="${k}"/><circle cx="25" cy="26" r="1.8" fill="${k}"/></svg>`;
  };
  const Logo = ({ size = 22, dark = false, ar = true } = {}) => `
    <span class="logo ${dark ? 'dark' : ''}" aria-label="ShareRent · شير رنت">${MarkDoors(size * 1.25, dark)}
      <span class="logo-text"><span class="wordmark" style="font-size:${size}px">share<span class="dot">·</span>rent</span>${ar ? `<span class="logo-ar" style="font-size:${Math.round(size * 0.44)}px">شير رنت</span>` : ''}</span></span>`;
  // Real photo if available, otherwise the design placeholder
  const boxStyle = (hgt, r) => (hgt != null || r != null) ? ` style="${hgt != null ? `height:${hgt}px;` : ''}${r != null ? `border-radius:${r}px` : ''}"` : '';
  const Img = (url, alt, hgt, r, tone, label) => url ? `<img class="img" src="${esc(url)}" alt="${esc(alt || '')}" loading="lazy"${boxStyle(hgt, r)}>` : Ph(label, hgt, r, tone);
  const PH_SCENES = [[/المطبخ/, 'kitchen'], [/الصالة/, 'living'], [/حمام/, 'bath'], [/شقة/, 'building'], [/غرفة/, 'bedroom']];
  const phScene = (label) => (label ? (PH_SCENES.find(([re]) => re.test(label)) || [, 'living'])[1] : 'bath');
  const Ph = (label, hgt = 200, r = 18, tone = 'mint') => `<div class="ph ph-art ph-${tone}"${boxStyle(hgt, r)}><img class="ph-img" src="/static/placeholders/${phScene(label)}-${tone === 'coral' ? 'coral' : 'mint'}.svg" alt="" aria-hidden="true" loading="lazy" decoding="async">${label ? `<span>${esc(label)}</span>` : ''}</div>`;
  // Base map: OpenStreetMap tiles (Arabic place names in KSA), limited to Saudi Arabia, Esri fallback
  const SA_BOUNDS = [[15.6, 34.4], [32.4, 55.8]];
  const baseMap = (map) => {
    map.setMaxBounds(L.latLngBounds(SA_BOUNDS).pad(0.15));
    map.setMinZoom(5);
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19, className: 'rs-tiles' }).addTo(map);
    let errors = 0;
    osm.on('tileerror', () => {
      if (++errors !== 4) return;
      map.removeLayer(osm);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles © Esri', maxZoom: 19, className: 'rs-tiles' }).addTo(map);
    });
    return osm;
  };
  const GenderBadge = (g) => `<span class="gbadge ${g === 'f' ? 'f' : 'm'}">${g === 'f' ? 'للبنات' : 'للشباب'}</span>`;
  const ProBadge = (big) => `<span class="probadge ${big ? 'big' : ''}">تصوير شير رنت</span>`;
  const Verified = () => `<span class="vbadge">مؤجر موثّق</span>`;
  const KindBadge = (l) => l.kind === 'apartment' ? `<span class="kbadge apt">شقة كاملة · ${fmt(l.bedrooms)} غرف</span>` : `<span class="kbadge">غرفة في شقة مشتركة</span>`;
  const Slots = (l) => {
    if (l.kind !== 'apartment') return l.is_full ? `<span class="full-tag">مكتمل</span>` : '';
    const total = l.partners_needed, left = l.slots_left;
    return `<span class="slots ${left === 0 ? 'full' : ''}"><span class="dots">${Array.from({ length: total }, (_, i) => `<i class="${i < total - left ? 'taken' : ''}"></i>`).join('')}</span>${left === 0 ? 'اكتمل الشركاء' : `${fmt(left)} من ${fmt(total)} أماكن متبقية`}</span>`;
  };
  const Status = (s) => { const L = { available: 'متاحة', reserved: 'محجوزة', rented: 'مؤجرة', active: 'منشور', full: 'مكتمل', paused: 'متوقف', draft: 'مسودة', archived: 'مؤرشف', pending_review: 'بانتظار موافقة الإدارة', rejected: 'مرفوض من الإدارة', pending_owner: 'بانتظار رد المؤجر', pending_payment: 'بانتظار الدفع', awaiting_payment: 'بانتظار الدفع', deleted: 'محذوف', approved: 'مؤكد ✓', declined: 'مرفوض', expired: 'منتهي', cancelled: 'ملغي', moved_in: 'تم الاستلام', paid: 'مدفوع', refunded: 'مسترجع', pending: 'معلّق', failed: 'فشل', scheduled: 'مجدول', done: 'منجز', expiring: 'قرب الانتهاء', none: 'بدون اشتراك' }; return `<span class="status ${s}">${L[s] || s}</span>`; };

  const TabBar = () => {
    const u = user(); const p = location.pathname;
    const items = !u ? [['/', 'search', 'استكشف'], ['/map', 'map', 'الخريطة'], ['/requests/new', 'message', 'اطلب سكن'], ['/login', 'user', 'دخول']]
      : u.role === 'tenant' ? [['/', 'search', 'استكشف'], ['/favorites', 'heart', 'المفضلة'], ['/my/bookings', 'key', 'حجوزاتي'], ['/messages', 'message', 'الوارد', 'msgs'], ['/profile', 'user', 'حسابي']]
      : u.role === 'owner' ? [['/', 'search', 'استكشف'], ['/dashboard', 'dashboard', 'لوحتي'], ['/post/owner', 'plus', 'أضف إعلان'], ['/messages', 'message', 'الوارد', 'msgs'], ['/profile', 'user', 'حسابي']]
      : [['/', 'search', 'استكشف'], ['/admin', 'shield', 'الإدارة'], ['/dashboard', 'dashboard', 'لوحتي'], ['/messages', 'message', 'الوارد', 'msgs'], ['/profile', 'user', 'حسابي']];
    const active = (href) => href === '/' ? (p === '/' || p.startsWith('/browse') || p.startsWith('/listing')) : href === '/messages' ? (p.startsWith('/messages') || p.startsWith('/notifications')) : p.startsWith(href);
    return `<nav class="tabbar" aria-label="تنقل سريع">${items.map(([href, ic, label, badge]) => `<a href="${href}" class="${active(href) ? 'on' : ''}"${active(href) ? ' aria-current="page"' : ''}>${icon(ic, 24)}<span>${label}</span>${badge ? `<span class="badge-n hide" data-badge="${badge}">0</span>` : ''}</a>`).join('')}</nav>`;
  };

  const Nav = (page) => {
    const u = user();
    const mode = page === 'home' ? 'home' : ['browse', 'map', 'requests'].includes(page) ? 'tabs' : 'pill';
    const LF = META.fees || {};
    const lbParts = [LF.listing_list > LF.listing ? `نشر الإعلان ${FeeTxt('listing')}${LF.listing_until ? ` حتى ${fmtDate(LF.listing_until)}` : ''}` : '', LF.commission_list > LF.commission ? `عمولة الحجز ${FeeTxt('commission')}` : ''].filter(Boolean);
    const promo = META.promo && META.promo.active && lbParts.length ? `<div class="launch-bar">${icon('tag', 14)}<span><b>${esc(META.promo.label)}</b> · ${lbParts[0]}</span>${lbParts[1] ? `<span class="lb-more">· ${lbParts[1]}</span>` : ''}</div>` : '';
    const tab = (href, on, label, art) => `<a href="${href}" class="nav-tab ${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${art}<span>${label}</span></a>`;
    const host = !u ? `<a class="host-link" href="/post/owner">اعرض غرفتك</a>`
      : u.role === 'tenant' ? `<a class="host-link" href="/dashboard" data-mode="owner">وضع المؤجر</a>`
      : u.role === 'owner' ? `<a class="host-link" href="/browse" data-mode="tenant">وضع المستأجر</a>`
      : page === 'dashboard' ? `<a class="host-link" href="/browse">التبديل إلى التصفّح</a>` : `<a class="host-link" href="/dashboard">لوحة المالك</a>`;
    return promo + `
    <header class="nav nav--${mode}" id="site-nav">
      <div class="wrap wide nav-in">
        <a class="brand" href="/" aria-label="شير رنت — الرئيسية">${Logo({ size: 21, ar: false })}</a>
        <div class="nav-center">
          <nav class="nav-tabs" aria-label="التنقل الرئيسي">
            ${tab('/browse', page === 'home' || page === 'browse', 'الغرف', TAB_ART.rooms)}
            ${tab('/map', page === 'map', 'الخريطة', TAB_ART.map)}
            ${tab('/requests/new', page === 'requests', 'اطلب سكن', TAB_ART.requests)}
          </nav>
          <a class="nav-pill" id="nav-pill" href="/browse" aria-label="ابدأ البحث عن سكن">
            <span class="np-mob">${icon('search', 18)}<span><b>ابحث عن سكن</b><small>أي مدينة · غرفة أو شقة</small></span></span>
            <span class="np-seg" data-np="city">أي مدينة</span><span class="np-seg" data-np="kind">غرفة أو شقة</span><span class="np-seg muted" data-np="g">أي ميزانية</span>
            <span class="np-go">${icon('search', 15)}</span>
          </a>
        </div>
        <div class="nav-end">
          ${host}
          ${u ? `<a class="nav-icon ${page === 'messages' ? 'on' : ''}" href="/messages" aria-label="الرسائل" title="الرسائل">${icon('message', 20)}<span class="badge-n hide" data-badge="msgs">0</span></a>
          <a class="nav-icon ${page === 'notifications' ? 'on' : ''}" href="/notifications" aria-label="الإشعارات" title="الإشعارات">${icon('bell', 20)}<span class="badge-n hide" data-badge="bell">0</span></a>` : ''}
          <button type="button" class="lang-top" data-lang-toggle data-no-tr aria-label="${document.documentElement.lang === 'en' ? 'العربية' : 'English'}" title="${document.documentElement.lang === 'en' ? 'العربية' : 'English'}">${icon('globe', 18)}<span>${document.documentElement.lang === 'en' ? 'ع' : 'EN'}</span></button>
          <button type="button" class="menu-btn" id="user-menu-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${u ? 'قائمة الحساب — ' + esc(u.name) : 'القائمة'}">${icon('menu', 16)}<span class="menu-av ${u ? 'in' : ''} ${u && u.gender === 'f' ? 'f' : ''}">${u ? esc(u.name[0]) : icon('user', 17)}</span><span class="menu-dot hide" data-badge="any"></span></button>
        </div>
      </div>
    </header>` + TabBar();
  };
  // ---- unread counters (bell + messages) ----
  let pollTimer = null;
  let lastCounts = { unread: 0, unread_messages: 0 };
  const applyCounts = (c) => {
    lastCounts = { unread: c.unread || 0, unread_messages: c.unread_messages || 0 };
    const vals = { bell: lastCounts.unread, msgs: lastCounts.unread_messages, any: lastCounts.unread + lastCounts.unread_messages };
    document.querySelectorAll('[data-badge]').forEach((el) => { const n = vals[el.dataset.badge] || 0; if (el.dataset.badge !== 'any') el.textContent = n > 99 ? fmt(99) + '+' : fmt(n); el.classList.toggle('hide', !(n > 0)); });
    const t = document.title.replace(/^\(\d+\+?\)\s*/, '');
    document.title = c.unread > 0 ? `(${c.unread > 99 ? '99+' : c.unread}) ${t}` : t;
  };
  const refreshCounts = async () => {
    if (!user()) return;
    try { applyCounts(await api('/api/notifications/count')); } catch (e) { if (e && e.status === 401) { setUser(null); } }
  };
  const startPolling = () => {
    if (pollTimer) clearInterval(pollTimer);
    if (!user()) return;
    refreshCounts();
    pollTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshCounts(); }, 25000);
  };
  const bindNav = () => {
    startPolling();
    if (RS.loadFavs && user()) RS.loadFavs().then((f) => document.querySelectorAll('[data-fav]').forEach((b) => b.classList.toggle('on', f.has(+b.dataset.fav))));
    if (RS.compare) { if (document.querySelector('.listing-card, #results-grid, #listing-detail, #map-page, .compare-page')) RS.compare.paintBar(); else document.getElementById('compare-bar')?.remove(); }
    const u0 = user(); if (u0 && u0.workplace && RS.fillTravel) { const ids = [...document.querySelectorAll('.listing-card [data-travel]')].map((e) => +e.dataset.travel); if (ids.length) RS.fillTravel(u0.workplace, ids.slice(0, 25)); }
    const btn = document.getElementById('user-menu-btn');
    if (!btn) return;
    const closeMenu = () => { document.querySelectorAll('.menu').forEach((m) => m.remove()); btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.querySelector('.menu')) { closeMenu(); return; }
      const u = user();
      const cnt = (n) => n > 0 ? `<span class="cnt">${n > 99 ? fmt(99) + '+' : fmt(n)}</span>` : '';
      const a = (href, label, strong, extra = '') => `<a href="${href}" role="menuitem"${strong ? ' class="strong"' : ''}><span>${label}</span>${extra}</a>`;
      const sep = '<div class="sep" role="separator"></div>';
      const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
      m.innerHTML = u ? [
        a('/messages', 'الرسائل', true, cnt(lastCounts.unread_messages)) + a('/notifications', 'الإشعارات', true, cnt(lastCounts.unread))
          + (u.role === 'tenant' ? a('/my/bookings', 'حجوزاتي', true) + a('/favorites', 'المفضلة', true) : a('/dashboard', 'لوحة المالك', true) + a('/post/owner', 'اعرض غرفة جديدة', true)),
        (u.role === 'admin' ? a('/admin', 'إدارة المنصة') : '') + (u.role === 'tenant' ? a('/my/requests', 'طلباتي') + a('/my/alerts', 'تنبيهات الغرف') : a('/plans', 'الأسعار') + a('/photography', 'خدمة التصوير', false, '<span class="soon-pill sm">قريباً</span>') + a('/favorites', 'المفضلة') + a('/my/alerts', 'تنبيهات الغرف')) + a('/profile', 'ملفي الشخصي'),
        a('/map', 'البحث على الخريطة') + (u.role === 'tenant' ? a('/requests/new', 'اطلب سكن') : '') + a('/trust', 'الثقة والأمان'),
        u.role === 'tenant' ? `<a href="/dashboard" data-mode="owner" role="menuitem"><span>التبديل لوضع المؤجر</span><small class="muted">اعرض غرفتك بنفس الحساب</small></a>` : u.role === 'owner' ? `<a href="/browse" data-mode="tenant" role="menuitem"><span>التبديل لوضع المستأجر</span><small class="muted">دوّر واحجز بنفس الحساب</small></a>` : '',
        `<a href="#" id="logout-link" role="menuitem"><span>تسجيل الخروج</span></a>`,
      ].filter(Boolean).join(sep) : [
        a('/login', 'تسجيل الدخول', true) + a('/register', 'إنشاء حساب'),
        a('/requests/new', 'اطلب سكن') + a('/post/owner', 'اعرض غرفتك') + a('/photography', 'خدمة التصوير', false, '<span class="soon-pill sm">قريباً</span>') + a('/plans', 'الأسعار'),
        a('/map', 'البحث على الخريطة') + a('/guides', 'الدليل') + a('/trust', 'الثقة والأمان'),
      ].join(sep);
      document.getElementById('site-nav').appendChild(m);
      btn.setAttribute('aria-expanded', 'true');
      const first = m.querySelector('a'); if (first && e.detail === 0) first.focus();
      const lo = m.querySelector('#logout-link');
      if (lo) lo.addEventListener('click', async (ev) => { ev.preventDefault(); await post('/api/auth/logout', {}); setUser(null); toast('تم تسجيل الخروج'); go('/'); });
      setTimeout(() => document.addEventListener('click', closeMenu, { once: true }), 0);
    });
  };
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !document.querySelector('.menu')) return;
    document.querySelectorAll('.menu').forEach((m) => m.remove());
    const b = document.getElementById('user-menu-btn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
  });
  document.addEventListener('pointermove', (e) => {
    const b = e.target.closest && e.target.closest('.btn.brand');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    b.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
  }, { passive: true });
  let lastY = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    document.body.classList.toggle('tb-hide', y > lastY && y > 120);
    lastY = y;
  }, { passive: true });
  const Footer = () => {
    const col = (title, links) => `<div class="foot-col"><h4>${title}</h4><ul>${links.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></div>`;
    return `
    <footer class="foot" id="site-footer">
      <div class="wrap wide">
        <div class="foot-grid">
          ${col('الدعم', [['/trust', 'الثقة والأمان'], ['/report', 'الدعم والإبلاغ'], ['/refunds', 'سياسة الاسترداد'], ['/guides', 'دليل السكن المشترك']])}
          ${col('للملاك', [['/post/owner', 'اعرض غرفتك'], ['/for-owners', 'لماذا شير رنت'], ['/plans', 'الأسعار'], ['/photography', 'خدمة التصوير (قريباً)']])}
          ${col('شير رنت', [['/browse', 'تصفّح الغرف'], ['/map', 'البحث على الخريطة'], ['/requests/new', 'اطلب سكن وخلّنا نرشّح لك']])}
        </div>
        <div class="foot-bottom">
          <div class="foot-legal"><span>© ٢٠٢٦ شير رنت</span><span aria-hidden="true">·</span><a href="/terms">الشروط</a><span aria-hidden="true">·</span><a href="/privacy">الخصوصية</a><span aria-hidden="true">·</span><span>بيانات الخرائط © OpenStreetMap</span></div>
          <div class="foot-loc"><span>ر.س SAR</span></div>
        </div>
      </div>
    </footer>`;
  };

  const ListingCard = (l) => {
    const u = user(); const saved = l.saved || (RS.favs && RS.favs.has(l.id)); const inCmp = RS.compare && RS.compare.get().includes(l.id);
    const isApt = l.kind === 'apartment';
    const pill = l.is_full ? `<span class="card-pill">${isApt ? 'اكتمل<span class="pl-x">الشركاء</span>' : 'مكتمل'}</span>`
      : l.verified ? `<span class="card-pill">${icon('shield', 14)}<span class="pl-x">مؤجر</span>موثّق</span>`
      : l.pro ? `<span class="card-pill">${icon('camera', 14)}تصوير<span class="pl-x">احترافي</span></span>` : '';
    const feat = l.featured && !l.is_full ? `<span class="feat-tag on-card">${icon('star', 12, 'fill')}مميّز</span>` : '';
    const rate = u && l.match_pct != null ? `<span class="card-rate match ${l.match_pct >= 80 ? 'hi' : l.match_pct >= 50 ? 'mid' : 'lo'}" title="نسبة التطابق مع ملفك">${fmt(l.match_pct)}٪ تطابق</span>`
      : l.days <= 3 && !l.is_full ? `<span class="card-rate">${icon('star', 12, 'fill')}جديد</span>` : '';
    const what = isApt ? `شقة كاملة · ${fmt(l.bedrooms)} غرف · ${fmt(l.bathrooms)} حمام` : `${esc(l.room)} في شقة مشتركة`;
    const detail = isApt ? Slots(l) : `${l.g === 'f' ? 'للبنات' : 'للشباب'} · ${fmt(l.size)} م² · ${fmt(l.people)} ساكنين${l.distance_km != null ? ` · ${fmt(l.distance_km)} كم` : ''}`;
    const saveLabel = saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة';
    return `
    <a class="listing-card ${l.is_full ? 'full' : ''} ${l.featured && !l.is_full ? 'is-feat' : ''}" href="/listing/${l.id}" id="listing-card-${l.id}">
      <div class="card-img">
        ${Img(l.cover, (isApt ? l.unit_title : l.room + ' · ' + l.area), null, null, l.g === 'f' ? 'coral' : 'mint', (isApt ? 'صورة الشقة · ' : 'صورة الغرفة · ') + (l.room_name || l.room))}
        ${pill}
        <button type="button" class="heart-btn ${saved ? 'on' : ''}" data-fav="${l.id}" aria-pressed="${!!saved}" title="${saveLabel}" aria-label="${saveLabel}">${icon('heart', 24)}</button>
        <button type="button" class="cmp-btn ${inCmp ? 'on' : ''}" data-cmp="${l.id}" aria-pressed="${!!inCmp}" title="أضف للمقارنة" aria-label="أضف للمقارنة">${icon('scale', 15)}</button>
        ${l.pro && l.verified ? `<span class="card-pro">${icon('camera', 13)}تصوير شير رنت</span>` : ''}
        ${feat}${l.video ? `<span class="card-video" title="فيه فيديو">${icon('camera', 13)}فيديو</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-l1"><h3 class="card-title">${esc(l.area)}، ${esc(l.city)}</h3>${rate}</div>
        <div class="card-sub">${what}</div>
        <div class="card-sub">${detail}</div>
        ${l.top_host || l.host_rating_count ? `<div class="card-host">${l.top_host ? `<span class="tophost sm">${icon('sparkles', 12)}مؤجر مميّز</span>` : ''}${l.host_rating_count ? `<span>${icon('star', 12, 'fill')} ${fmt(l.host_rating)} <span class="muted">(${fmt(l.host_rating_count)})</span></span>` : ''}</div>` : ''}
        ${l.work_km != null ? `<div class="work-dist">${icon('briefcase', 14)}${fmt(l.work_km)} كم من ${esc(u.workplace.label)} <span class="muted" data-travel="${l.id}"></span></div>` : ''}
        <div class="card-price">${l.price_from ? 'من ' : ''}<b>${fmt(l.price)} ر.س</b> <span>شهرياً${isApt ? ' للفرد' : ''}</span></div>
      </div>
    </a>`;
  };
  const Rail = (id, title, href, items, opts = {}) => `
    <section class="rail-sec ${opts.cls || ''}" id="${id}">
      <div class="rail-head">
        <h2>${href ? `<a href="${href}">${title}${icon('chevron-left', 18)}</a>` : title}</h2>
        ${opts.tag ? `<span class="rail-tag">${opts.tag}</span>` : ''}
        <div class="rail-nav"><button type="button" class="rail-btn" data-dir="prev" aria-label="السابق" disabled>${icon('chevron-right', 14)}</button><button type="button" class="rail-btn" data-dir="next" aria-label="التالي">${icon('chevron-left', 14)}</button></div>
      </div>
      <div class="rail">${items}</div>
    </section>`;
  const bindRails = (root = document) => root.querySelectorAll('.rail-sec').forEach((sec) => {
    const rail = sec.querySelector('.rail'), prev = sec.querySelector('[data-dir="prev"]'), next = sec.querySelector('[data-dir="next"]');
    if (!rail || !prev || !next) return;
    const rtl = getComputedStyle(rail).direction === 'rtl';
    const sync = () => { const max = rail.scrollWidth - rail.clientWidth - 2; const pos = Math.abs(rail.scrollLeft); prev.disabled = pos <= 2; next.disabled = pos >= max; sec.classList.toggle('no-nav', max <= 0); };
    const step = (dir) => rail.scrollBy({ left: (dir === 'next' ? 1 : -1) * (rtl ? -1 : 1) * rail.clientWidth * 0.9, behavior: 'smooth' });
    prev.addEventListener('click', () => step('prev')); next.addEventListener('click', () => step('next'));
    rail.addEventListener('scroll', sync, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(sync).observe(rail);
    sync();
  });

  // Shared form bits
  const PayMethods = (pay) => META.payment_mode === 'off' ? `<div class="alert warn">${icon('alert', 18)}<span>الدفع الإلكتروني غير متاح الآن — جرّب بعد شوي.</span></div>` : META.payment_mode !== 'sandbox' ? `
    <div class="pay-tap"><div class="pay-logos"><span>مدى</span><span>Visa</span><span>Mastercard</span><span>Apple Pay</span><span>STC Pay</span></div>
      <p class="fine">${icon('lock', 14)} بتنتقل لصفحة الدفع الآمنة من ${META.payment_provider === 'moyasar' ? 'ميسّر (Moyasar)' : 'Tap'}، وتختار طريقة الدفع هناك. بيانات بطاقتك ما تمر على شير رنت.</p>
      ${META.payment_mode === 'test' ? `<div class="alert warn">${icon('alert', 18)}<span>وضع الاختبار: استخدم بطاقات الاختبار من ${META.payment_provider === 'moyasar' ? 'Moyasar' : 'Tap'} — ما يُخصم أي مبلغ حقيقي.</span></div>` : ''}</div>` : `
    <div class="paym" id="pay-methods" role="radiogroup">
      ${[['mada', 'مدى'], ['apple', 'Apple Pay'], ['stc', 'STC Pay'], ['card', 'بطاقة ائتمانية']].map(([k, n]) => `<button type="button" role="radio" aria-checked="${pay === k}" class="pm ${pay === k ? 'on' : ''}" data-pay="${k}"><span class="radio"></span>${n}</button>`).join('')}
    </div>
    ${(pay === 'mada' || pay === 'card') ? `
      <div class="fld"><label for="f-cardno">رقم البطاقة</label><input id="f-cardno" dir="ltr" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000"></div>
      <div class="two"><div class="fld"><label for="f-exp">تاريخ الانتهاء</label><input id="f-exp" dir="ltr" autocomplete="cc-exp" placeholder="MM/YY"></div><div class="fld"><label for="f-cvv">CVV</label><input id="f-cvv" dir="ltr" inputmode="numeric" autocomplete="cc-csc" placeholder="•••"></div></div>` : ''}
    ${META.payment_mode === 'sandbox' ? `<div class="alert warn">${icon('alert', 18)}<span>وضع تجريبي: لا يتم خصم أي مبلغ فعلي. الدفع الحقيقي يُفعّل بعد ربط بوابة الدفع والتحقق من نتيجة العملية.</span></div>` : ''}`;
  // Price with launch discount: list price struck through
  const Price = (now, list, unit = 'ريال') => (META.promo && META.promo.active && list && list > now) ? `<span class="was">${fmt(list)}</span><b>${fmt(now)}</b> ${unit}` : `<b>${fmt(now)}</b> ${unit}`;
  // a fee from the live prices (set in the control panel): base price struck through during the launch, «مجاناً» when free
  const FeeTxt = (k, unit = 'ر.س') => { const F = META.fees || {}; const now = +F[k] || 0, list = +F[k + '_list'] || 0; const cur = now === 0 ? 'مجاناً' : `${fmt(now)} ${unit}`; return list > now ? `<s class="was">${fmt(list)}</s> <b>${cur}</b>` : `<b>${cur}</b>`; };
  const feePlain = (k) => { const v = +((META.fees || {})[k]) || 0; return v ? `${fmt(v)} ر.س` : 'مجاناً'; };
  const FeeUntil = (k) => { const d = (META.fees || {})[k + '_until']; return d ? `حتى ${fmtDate(d)}` : ''; };
  const PromoTag = (now, list) => (META.promo && META.promo.active && list && list > now) ? `<span class="promo-tag">خصم ${fmt(Math.round((1 - now / list) * 100))}٪ · ${esc(META.promo.label)}</span>` : '';
  const Prog = (steps, step) => `<ol class="prog" id="post-progress">${steps.map((s, i) => `<li class="${i <= step ? 'on' : ''}"><span>${fmt(i + 1)}</span>${s}</li>`).join('')}</ol>`;
  const chips = (list, sel, key) => `<div class="chips" data-chips="${key}">${list.map((t) => `<button type="button" class="chip ${sel.includes(t) ? 'on' : ''}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  const mkField = (st) => ({
    inp: (name, label, attrs = '') => `<div class="fld"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" value="${esc(st.fields[name] ?? '')}" ${attrs}></div>`,
    sel: (name, label, opts) => `<div class="fld"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${opts.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(st.fields[name]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`,
    ta: (name, label, ph, rows = 3) => `<div class="fld"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" rows="${rows}" placeholder="${esc(ph)}">${esc(st.fields[name] ?? '')}</textarea></div>`,
  });
  const captureFields = (st, formId = 'post-form') => { const f = document.getElementById(formId); if (!f) return; f.querySelectorAll('input[name],select[name],textarea[name]').forEach((el) => { st.fields[el.name] = el.type === 'checkbox' ? el.checked : el.value; }); };
  const requireFields = (names, formId = 'post-form') => {
    const f = document.getElementById(formId); let ok = true, first = null;
    names.forEach((n) => { const el = f.querySelector(`[name="${n}"]`); if (el && !String(el.value).trim()) { ok = false; el.classList.add('invalid'); first = first || el; setTimeout(() => el.classList.remove('invalid'), 2500); } });
    if (first) { first.focus(); toast('أكمل الحقول المطلوبة', 'err'); }
    return ok;
  };
  // ---------- photo uploader (owner) ----------
  // mount into container; uploads to /api/owner/units/:unitId/photos; rooms optional for tagging
  const Uploader = (containerId, unitId, photos, rooms = [], onChange) => {
    const el = document.getElementById(containerId); if (!el) return;
    let list = photos.slice();
    const paint = () => {
      el.innerHTML = `<div class="uploader">
        <label class="drop" id="${containerId}-drop">${icon('camera', 28)}<b>اسحب الصور هنا أو اضغط للاختيار</b> <span class="muted">(JPG · PNG · WebP · HEIC — حتى ٨ ميجابايت، ${fmt(15 - list.length)} متبقية · تُضغط وتُوسم بعلامة share·rent تلقائياً)</span><input type="file" multiple accept="image/*" hidden></label>
        <div class="thumbs" id="${containerId}-thumbs">${list.map((p) => `<div class="thumb" data-id="${p.id}"><img src="${esc(p.url)}" alt="">${p.is_cover ? '<span class="cover-tag">الغلاف</span>' : ''}${p.pro ? '<span class="pro-tag">تصوير شير رنت</span>' : ''}<div class="acts">${p.is_cover ? '' : `<button type="button" data-cover="${p.id}">غلاف</button>`}${rooms.length ? `<select class="sel-sm" data-room-of="${p.id}" style="flex:1;padding:4px;font-size:11px"><option value="">عام</option>${rooms.map((r) => `<option value="${r.id}" ${p.room_id === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>` : ''}<button type="button" class="del" data-del="${p.id}">حذف</button></div></div>`).join('')}</div>
        ${!list.length ? '<p class="fine">بدون صور يظهر إعلانك بصورة رمزية — الإعلانات المصوّرة تجذب حجوزات أكثر.</p>' : ''}</div>`;
      const drop = document.getElementById(containerId + '-drop'), input = drop.querySelector('input');
      input.addEventListener('change', () => upload(input.files));
      ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('active'); }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('active'); }));
      drop.addEventListener('drop', (e) => upload(e.dataTransfer.files));
      el.querySelectorAll('[data-cover]').forEach((b) => b.addEventListener('click', async () => { try { await post(`/api/owner/photos/${b.dataset.cover}`, { is_cover: true }, 'PATCH'); list = list.map((p) => ({ ...p, is_cover: p.id === +b.dataset.cover })); paint(); onChange && onChange(list); } catch (e) { toast(errMsg(e), 'err'); } }));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('حذف الصورة؟')) return; try { await api(`/api/owner/photos/${b.dataset.del}`, { method: 'DELETE' }); list = list.filter((p) => p.id !== +b.dataset.del); if (list.length && !list.some((p) => p.is_cover)) list[0].is_cover = true; paint(); onChange && onChange(list); } catch (e) { toast(errMsg(e), 'err'); } }));
      el.querySelectorAll('[data-room-of]').forEach((sel) => sel.addEventListener('change', async () => { try { await post(`/api/owner/photos/${sel.dataset.roomOf}`, { room_id: sel.value ? +sel.value : null }, 'PATCH'); toast('تم', 'ok'); } catch (e) { toast(errMsg(e), 'err'); } }));
    };
    // Client-side: downscale to ≤1600px, re-encode JPEG (faster uploads on mobile) and bake a «share·rent» watermark so photos can't be reused on other platforms unmarked.
    const prepareImage = (file) => new Promise((resolve) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return resolve(file);
      createImageBitmap(file).then((bmp) => {
        const MAX = 1600; const sc = Math.min(1, MAX / Math.max(bmp.width, bmp.height)); const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, w, h);
        const fs = Math.max(14, Math.round(w / 38)); ctx.font = `600 ${fs}px "Readex Pro", sans-serif`; ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
        const label = 'share·rent'; const pad = Math.round(fs * 0.8); const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(14,42,43,.45)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad - fs * 0.5, h - pad - fs * 1.35, tw + fs, fs * 1.6, fs * 0.5) : ctx.rect(pad - fs * 0.5, h - pad - fs * 1.35, tw + fs, fs * 1.6); ctx.fill();
        ctx.fillStyle = '#F6F5F1'; ctx.fillText(label, pad, h - pad);
        cv.toBlob((b) => resolve(b ? new File([b], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.86);
      }).catch(() => resolve(file));
    });
    const upload = async (files) => {
      const raw = Array.from(files || []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
      if (!raw.length) return toast('اختر ملفات صور', 'err');
      if (list.length + raw.length > 15) return toast('الحد الأقصى ١٥ صورة', 'err');
      const thumbs = document.getElementById(containerId + '-thumbs');
      raw.forEach(() => { const d = document.createElement('div'); d.className = 'thumb'; d.innerHTML = '<div class="prog">جارٍ التجهيز…</div>'; thumbs.appendChild(d); });
      const arr = await Promise.all(raw.map(prepareImage));
      thumbs.querySelectorAll('.prog').forEach((p) => { p.textContent = 'جارٍ الرفع…'; });
      const fd = new FormData(); arr.forEach((f) => fd.append('photos', f, f.name));
      try { const r = await api(`/api/owner/units/${unitId}/photos`, { method: 'POST', body: fd }); list = list.concat(r.photos.map((p) => ({ ...p, is_cover: !list.length && p === r.photos[0] ? true : !!p.is_cover }))); if (!list.some((p) => p.is_cover) && list.length) list[0].is_cover = true; toast(`تم رفع ${fmt(r.photos.length)} صورة`, 'ok'); onChange && onChange(list); }
      catch (e) { toast(errMsg(e), 'err'); }
      paint();
    };
    paint();
  };
  // ---------- lightbox ----------
  const Lightbox = (urls, start = 0) => {
    let i = start; const box = document.createElement('div'); box.className = 'lightbox';
    const paint = () => { box.innerHTML = `<span class="cnt">${fmt(i + 1)} / ${fmt(urls.length)}</span><img src="${esc(urls[i])}" alt="">${urls.length > 1 ? `<button class="nav-btn prev" aria-label="السابق">${icon('chevron-right', 22)}</button><button class="nav-btn next" aria-label="التالي">${icon('chevron-left', 22)}</button>` : ''}<button class="lb-close" aria-label="إغلاق">${icon('x', 18)}</button>`; };
    paint(); document.body.appendChild(box);
    const close = () => { box.remove(); document.removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') { i = (i - 1 + urls.length) % urls.length; paint(); } if (e.key === 'ArrowLeft') { i = (i + 1) % urls.length; paint(); } };
    document.addEventListener('keydown', key);
    box.addEventListener('click', (e) => { if (e.target.closest('.prev')) { i = (i - 1 + urls.length) % urls.length; paint(); } else if (e.target.closest('.next')) { i = (i + 1) % urls.length; paint(); } else close(); });
  };

  // Sandbox payment confirm helper (replaced by gateway redirect/webhook in production)
  // sandbox: confirms right away. With Tap: goes to Tap's payment page; /pay/return finishes the job.
  const confirmPayment = async (paymentId) => {
    const r = await post(`/api/payments/${paymentId}/confirm`, {});
    if (r && r.redirect) {
      try { sessionStorage.setItem('rs_pay_back', location.pathname + location.search); } catch { }
      location.href = r.redirect;
      await new Promise(() => { });
    }
    return r;
  };

  // boot
  const boot = async () => {
    try { Object.assign(META, await api('/api/meta')); } catch (e) { console.error(e); }
    render();
  };

  document.addEventListener('click', (e) => { const m = e.target.closest('[data-mode]'); if (!m || !user()) return; e.preventDefault(); switchMode(m.dataset.mode, m.getAttribute('href')); });
  return { feePlain, setTitle, switchMode, FeeTxt, FeeUntil, baseMap, $app, fmt, esc, icon, AMENITY_ICONS, Rail, bindRails, todayPlus, fmtDate, fmtDT, api, post, ApiError, META, user, setUser, toast, errMsg, route, go, replace, render, mount, loadingPage, errorPage, notFound, requireLogin, requireRole, Logo, Img, Ph, GenderBadge, ProBadge, Verified, KindBadge, Slots, Status, Nav, bindNav, Footer, ListingCard, PayMethods, Price, PromoTag, Prog, chips, mkField, captureFields, requireFields, confirmPayment, Uploader, Lightbox, refreshCounts, boot };
})();
