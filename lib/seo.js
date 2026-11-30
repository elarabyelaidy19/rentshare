// Search engines: every page the site serves gets its own title, description, canonical link, social preview
// and structured data from the server, plus real text and links for listing and city pages (so the page has
// content before JavaScript runs). Also serves /robots.txt and /sitemap.xml.
const { db, parseTs } = require('./db');
const V = require('./views');

const site = () => { const v = (process.env.SITE_URL || '').trim(); return (/^https?:\/\/[\w.-]+/.test(v) ? v : 'https://sharerentsa.com').replace(/\/$/, ''); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const BRAND = 'شير رنت ShareRent';
const DEFAULT_DESC = 'شير رنت: غرف وشقق مشتركة للإيجار في الرياض وجدة والدمام والخبر ومكة والمدينة. ابحث بالحي والسعر وقرب المترو، وشوف نسبة تطابقك مع الشركاء، واحجز بأمان بدون عمولة على الإيجار.';

// pages that belong to someone's account — never indexed
const PRIVATE = /^\/(dashboard|messages|notifications|my|booking|book|verify|login|register|post|pay|profile\/edit|admin|control|favorites)(\/|$)/;

const liveListings = () => db.listings.filter((l) => l.status === 'active');
const viewOf = (l) => { try { return V.listingView(l, null, { detail: true }); } catch { return null; } };
const absImg = (u) => (!u ? `${site()}/icons/icon-512.png` : /^https?:/.test(u) ? u : site() + u);
const listingTitle = (v) => `${v.kind === 'apartment' ? (() => { const n = v.slots_left || v.partners_needed || 1; return `شقة مشتركة تبحث عن ${n === 1 ? 'شريك' : n === 2 ? 'شريكين' : n + ' شركاء'}`; })() : `${v.room} للإيجار`} في ${v.area}، ${v.city} — ${fmt(v.price)} ريال شهرياً`;
const listingDesc = (v) => [`${v.kind === 'apartment' ? 'شقة كاملة مع شركاء' : v.room} في ${v.area}، ${v.city}`, `${v.g === 'f' ? 'سكن بنات' : 'سكن شباب'}`, `${fmt(v.price)} ريال شهرياً`, (v.am || []).slice(0, 4).join('، '), v.about ? String(v.about).slice(0, 110) : ''].filter(Boolean).join(' · ');

const cityCounts = () => { const c = {}; for (const l of liveListings()) { const u = V.byId('units', l.unit_id); if (u) c[u.city] = (c[u.city] || 0) + 1; } return c; };

const cardsHtml = (list) => `<ul class="ssr-list">${list.map((v) => `<li><a href="/listing/${v.id}">${esc(listingTitle(v))}</a></li>`).join('')}</ul>`;

const STATIC = {
  '/plans': ['الأسعار — نشر الإعلان وعمولة الحجز', 'أسعار شير رنت الواضحة: نشر إعلان الغرفة أو الشقة، الإعلان المميّز، وعمولة الحجز للمستأجر بعد موافقة المؤجر. بدون أي نسبة من الإيجار.'],
  '/map': ['البحث عن غرف وشقق مشتركة على الخريطة', 'دوّر على غرفة أو شقة مشتركة على الخريطة قرب عملك أو جامعتك أو محطة المترو في الرياض وجدة والدمام.'],
  '/for-owners': ['أجّر غرفك بدون مكاتب — للملاك', 'اعرض غرفتك أو شقتك على شير رنت، واستقبل طلبات حجز من مستأجرين بنسبة تطابق، وقرّر قبل أي دفع. بدون عمولة على الإيجار.'],
  '/trust': ['الثقة والأمان', 'كيف يحميك شير رنت: الدفع داخل المنصة بعد موافقة المؤجر، منع تبادل الأرقام قبل تأكيد الحجز، التقييمات والتوثيق.'],
  '/guides': ['دليل السكن المشترك في السعودية', 'نصائح للسكن المشترك: اختيار الشريك، تقسيم الإيجار والفواتير، قواعد السكن، وحقوق المستأجر والمؤجر.'],
  '/terms': ['الشروط والأحكام', 'شروط استخدام منصة شير رنت للمستأجرين والملاك.'],
  '/privacy': ['سياسة الخصوصية', 'كيف يجمع شير رنت بياناتك ويحميها ويستخدمها.'],
  '/refunds': ['سياسة الاسترداد', 'متى تُسترد عمولة الحجز ورسوم الإعلانات في شير رنت.'],
  '/requests/new': ['اطلب سكن وخلّنا نرشّح لك', 'اكتب مواصفات السكن اللي تدوّر عليه، وفريق شير رنت يرشّح لك الغرف المناسبة وينبّهك أول ما تنزل.'],
  '/photography': ['تصوير احترافي للشقق — قريباً', 'خدمة تصوير الشقق والغرف من شير رنت — قريباً.'],
};

// what the server puts in <head> (and a little real content) for a page
const pageMeta = (pathname, q) => {
  let p = decodeURIComponent(pathname).replace(/\/+$/, '') || '/';
  const base = site();
  const out = { title: `${BRAND} — غرف وشقق مشتركة للإيجار في السعودية`, desc: DEFAULT_DESC, canonical: base + (p === '/' ? '/' : p), image: `${base}/icons/icon-512.png`, type: 'website', noindex: false, jsonld: [], body: '' };
  if (PRIVATE.test(p)) { out.noindex = true; out.title = BRAND; return out; }

  if (p === '/') {
    const counts = cityCounts();
    out.jsonld.push({ '@context': 'https://schema.org', '@type': 'Organization', name: 'ShareRent · شير رنت', url: base, logo: `${base}/icons/icon-512.png` });
    out.jsonld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'شير رنت', url: base, inLanguage: 'ar', potentialAction: { '@type': 'SearchAction', target: `${base}/browse?q={search_term_string}`, 'query-input': 'required name=search_term_string' } });
    const latest = liveListings().slice(-12).reverse().map(viewOf).filter(Boolean);
    out.body = `<h1>غرف وشقق مشتركة للإيجار في السعودية</h1><p>${esc(DEFAULT_DESC)}</p>
      <h2>ابحث حسب المدينة</h2><ul class="ssr-list">${V.META.cities.map((c) => `<li><a href="/browse?city=${encodeURIComponent(c)}">غرف للإيجار في ${esc(c)}${counts[c] ? ` (${counts[c]})` : ''}</a></li>`).join('')}</ul>
      ${latest.length ? `<h2>أحدث الإعلانات</h2>${cardsHtml(latest)}` : ''}`;
    return out;
  }

  if (p === '/browse') {
    const city = q.get('city');
    const known = city && V.META.cities.includes(city) ? city : null;
    const list = liveListings().map(viewOf).filter((v) => v && (!known || v.city === known)).slice(0, 40);
    out.title = known ? `غرف وشقق مشتركة للإيجار في ${known} — ${BRAND}` : `تصفّح الغرف والشقق المشتركة للإيجار — ${BRAND}`;
    out.desc = known ? `${list.length ? `${list.length} إعلان` : 'إعلانات'} غرف وشقق مشتركة للإيجار في ${known}: شباب وبنات، بالحي والسعر وقرب المترو. احجز بأمان على شير رنت.` : 'تصفّح غرف وشقق مشتركة للإيجار في مدن السعودية: ابحث بالحي والسعر وعدد الشركاء وقرب المترو.';
    out.canonical = base + '/browse' + (known ? `?city=${encodeURIComponent(known)}` : '');
    if (q.toString() && !(known && [...q.keys()].length === 1)) out.noindex = true; // filtered combinations: follow, don't index
    out.body = `<h1>${esc(known ? `غرف وشقق مشتركة للإيجار في ${known}` : 'الغرف والشقق المشتركة للإيجار')}</h1>${list.length ? cardsHtml(list) : '<p>لا توجد إعلانات حالياً.</p>'}`;
    out.jsonld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'شير رنت', item: base + '/' }, { '@type': 'ListItem', position: 2, name: known ? `غرف للإيجار في ${known}` : 'تصفّح الغرف', item: out.canonical }] });
    return out;
  }

  const lm = p.match(/^\/listing\/(\d+)$/);
  if (lm) {
    const l = V.byId('listings', +lm[1]);
    if (!l || !['active', 'full'].includes(l.status)) { out.noindex = true; out.title = `الإعلان غير متاح — ${BRAND}`; return out; }
    const v = viewOf(l); if (!v) return out;
    out.title = `${listingTitle(v)} | ${BRAND}`;
    out.desc = listingDesc(v).slice(0, 300);
    out.image = absImg(v.cover);
    out.type = 'article';
    out.body = `<nav class="ssr-crumbs"><a href="/">شير رنت</a> › <a href="/browse?city=${encodeURIComponent(v.city)}">غرف للإيجار في ${esc(v.city)}</a></nav>
      <h1>${esc(listingTitle(v))}</h1>
      <p>${esc(v.kind === 'apartment' ? 'شقة كاملة مع شركاء' : v.room)} · ${esc(v.area)}، ${esc(v.city)} · ${v.g === 'f' ? 'سكن بنات' : 'سكن شباب'} · ${fmt(v.price)} ريال شهرياً${v.bedrooms ? ` · ${fmt(v.bedrooms)} غرف` : ''}${v.bathrooms ? ` · ${fmt(v.bathrooms)} حمام` : ''}</p>
      ${v.about ? `<p>${esc(String(v.about).slice(0, 600))}</p>` : ''}
      ${(v.am || []).length ? `<h2>المرافق</h2><ul class="ssr-list">${v.am.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
      ${(v.traits || []).length ? `<h2>المواصفات المطلوبة</h2><p>${esc(v.traits.join('، '))}</p>` : ''}`;
    out.jsonld.push({
      '@context': 'https://schema.org', '@type': 'Offer', url: out.canonical, name: listingTitle(v), description: out.desc,
      price: v.price, priceCurrency: 'SAR', availability: v.is_full ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      itemOffered: { '@type': v.kind === 'apartment' ? 'Apartment' : 'Room', name: `${v.room} في ${v.area}`, image: out.image, numberOfRooms: v.bedrooms || undefined, address: { '@type': 'PostalAddress', addressLocality: v.city, addressRegion: v.area, addressCountry: 'SA' } },
    });
    out.jsonld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'شير رنت', item: base + '/' }, { '@type': 'ListItem', position: 2, name: `غرف للإيجار في ${v.city}`, item: `${base}/browse?city=${encodeURIComponent(v.city)}` }, { '@type': 'ListItem', position: 3, name: listingTitle(v), item: out.canonical }] });
    return out;
  }

  if (STATIC[p]) { out.title = `${STATIC[p][0]} — ${BRAND}`; out.desc = STATIC[p][1]; out.body = `<h1>${esc(STATIC[p][0])}</h1><p>${esc(STATIC[p][1])}</p>`; return out; }
  if (/^\/guides\/[\w-]+$/.test(p)) { out.title = `دليل السكن المشترك — ${BRAND}`; return out; }
  if (/^\/profile\/\d+$/.test(p) || /^\/requests(\/|$)/.test(p)) { out.noindex = true; return out; }
  if (p === '/report' || p === '/notifications') { out.noindex = true; return out; }
  // unknown paths: the app shows "not found"
  out.noindex = true;
  return out;
};

// fill the page template with a page's meta
const render = (html, pathname, q) => {
  let m;
  try { m = pageMeta(pathname, q); } catch (e) { console.error('seo failed', e.message); return html; }
  const head = [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.desc)}">`,
    m.noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large">',
    `<link rel="canonical" href="${esc(m.canonical)}">`,
    `<link rel="alternate" hreflang="ar" href="${esc(m.canonical)}"><link rel="alternate" hreflang="en" href="${esc(m.canonical + (m.canonical.includes('?') ? '&' : '?') + 'lang=en')}"><link rel="alternate" hreflang="x-default" href="${esc(m.canonical)}">`,
    `<meta property="og:type" content="${m.type}"><meta property="og:site_name" content="ShareRent · شير رنت"><meta property="og:locale" content="ar_SA">`,
    `<meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(m.desc)}"><meta property="og:url" content="${esc(m.canonical)}"><meta property="og:image" content="${esc(m.image)}">`,
    `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(m.title)}"><meta name="twitter:description" content="${esc(m.desc)}"><meta name="twitter:image" content="${esc(m.image)}">`,
    ...m.jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
  ].join('\n');
  let out = html
    .replace(/<title>[\s\S]*?<\/title>\n?/, '')
    .replace(/<meta name="description"[^>]*>\n?/, '')
    .replace(/<meta property="og:type"[^\n]*\n/, '')
    .replace('</head>', head + '\n</head>');
  if (m.body) out = out.replace('<div id="app"><div class="boot"><div class="spinner"></div></div></div>', `<div id="app"><div class="ssr">${m.body}</div></div>`);
  return out;
};

const robots = () => `User-agent: *
Allow: /
Disallow: /api/
Disallow: /control
Disallow: /dashboard
Disallow: /messages
Disallow: /notifications
Disallow: /my/
Disallow: /booking/
Disallow: /book/
Disallow: /verify
Disallow: /pay/
Disallow: /post/
Disallow: /admin

Sitemap: ${site()}/sitemap.xml
`;

const sitemap = () => {
  const base = site();
  const day = (s) => { try { return new Date(parseTs(s)).toISOString().slice(0, 10); } catch { return null; } };
  const urls = [['/', 'daily', '1.0'], ['/browse', 'daily', '0.9'], ['/map', 'weekly', '0.6'], ['/plans', 'monthly', '0.6'], ['/for-owners', 'monthly', '0.7'], ['/requests/new', 'monthly', '0.5'], ['/trust', 'monthly', '0.4'], ['/guides', 'monthly', '0.5'], ['/terms', 'yearly', '0.2'], ['/privacy', 'yearly', '0.2'], ['/refunds', 'yearly', '0.2']]
    .map(([u, f, pr]) => ({ loc: base + u, changefreq: f, priority: pr }));
  const counts = cityCounts();
  for (const c of V.META.cities) if (counts[c]) urls.push({ loc: `${base}/browse?city=${encodeURIComponent(c)}`, changefreq: 'daily', priority: '0.8' });
  for (const l of liveListings()) urls.push({ loc: `${base}/listing/${l.id}`, lastmod: day(l.published_at || l.created_at), changefreq: 'weekly', priority: '0.7' });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('\n')}\n</urlset>\n`;
};

module.exports = { render, robots, sitemap, pageMeta };
