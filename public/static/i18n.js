/* ShareRent — English version. Arabic stays the source; in English mode the rendered page is
   translated in place (text, placeholders, labels, dialogs) and the layout switches to LTR.
   Switch with the footer button or ?lang=en / ?lang=ar. Content written by users stays as written. */
(() => {
  'use strict';
  const KEY = 'rs_lang';
  const q = new URLSearchParams(location.search).get('lang');
  let lang = 'ar';
  try { if (q === 'en' || q === 'ar') localStorage.setItem(KEY, q); lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch { lang = q === 'en' ? 'en' : 'ar'; }
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'en' ? 'ltr' : 'rtl';

  const toggle = () => { try { localStorage.setItem(KEY, lang === 'en' ? 'ar' : 'en'); } catch { } const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.toString(); };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-lang-toggle]')) { e.preventDefault(); toggle(); } });
  window.RS_LANG = lang;
  if (lang !== 'en') return;

  const D = {
    // navigation & chrome
    'الغرف': 'Rooms', 'الخريطة': 'Map', 'طلبات السكن': 'Housing requests', 'ابحث عن سكن': 'Find housing', 'أي مدينة': 'Any city', 'غرفة أو شقة': 'Room or apartment', 'أي ميزانية': 'Any budget', 'سكن مشترك': 'Shared housing',
    'اعرض غرفتك': 'List your room', 'استكشف': 'Explore', 'الطلبات': 'Requests', 'دخول': 'Log in', 'المفضلة': 'Saved', 'حجوزاتي': 'My bookings', 'الوارد': 'Inbox', 'حسابي': 'Account', 'لوحتي': 'Dashboard',
    'الرسائل': 'Messages', 'الإشعارات': 'Notifications', 'لوحة المالك': 'Owner dashboard', 'اعرض غرفة جديدة': 'List a new room', 'إدارة المنصة': 'Admin', 'طلباتي': 'My requests', 'تنبيهات الغرف': 'Room alerts',
    'الأسعار': 'Pricing', 'خدمة التصوير': 'Photography', 'ملفي الشخصي': 'My profile', 'البحث على الخريطة': 'Search on map', 'الثقة والأمان': 'Trust & safety', 'تسجيل الخروج': 'Log out', 'تسجيل الدخول': 'Log in',
    'إنشاء حساب': 'Sign up', 'اعرض طلبك مجاناً': 'Post your request free', 'الدليل': 'Guide', 'التبديل إلى التصفّح': 'Switch to browsing', 'القائمة': 'Menu', 'تنقل سريع': 'Quick navigation', 'التنقل الرئيسي': 'Main navigation',
    'ابدأ البحث عن سكن': 'Start searching', 'شير رنت — الرئيسية': 'ShareRent — Home', 'شير رنت': 'ShareRent', 'الرئيسية': 'Home', 'السابق': 'Previous', 'التالي': 'Next', 'إغلاق': 'Close', 'قريباً': 'Coming soon',
    'الدعم': 'Support', 'الدعم والإبلاغ': 'Support & reporting', 'سياسة الاسترداد': 'Refund policy', 'دليل السكن المشترك': 'Shared housing guide', 'للملاك': 'For owners', 'لماذا شير رنت': 'Why ShareRent',
    'خدمة التصوير (قريباً)': 'Photography (coming soon)', 'تصفّح الغرف': 'Browse rooms', 'الشروط': 'Terms', 'الخصوصية': 'Privacy', 'بيانات الخرائط © OpenStreetMap': 'Map data © OpenStreetMap', 'ر.س SAR': 'SAR',
    // cities & types
    'الرياض': 'Riyadh', 'جدة': 'Jeddah', 'الدمام': 'Dammam', 'الخبر': 'Khobar', 'مكة': 'Makkah', 'المدينة': 'Madinah', 'الكل': 'All',
    'غرفة مفردة': 'Single room', 'غرفة ماستر': 'Master room', 'سرير في غرفة مشتركة': 'Bed in a shared room', 'شقة كاملة': 'Whole apartment', 'غرفة': 'Room', 'شقة': 'Apartment',
    'غرفة في شقة مشتركة': 'Room in a shared flat', 'شقة كاملة + شركاء': 'Apartment + flatmates', 'شقق + شركاء': 'Apartments + flatmates', 'غرف في شقق': 'Rooms in flats', 'شقة + شركاء': 'Apartment + flatmates', 'غرفة في شقة': 'Room in a flat',
    'شقة كاملة مع شركاء': 'Whole apartment with flatmates', 'كل الإعلانات': 'All listings',
    'للشباب': 'Men only', 'للبنات': 'Women only', 'شباب': 'Men', 'بنات': 'Women', 'سكن شباب': 'Men’s housing', 'سكن بنات': 'Women’s housing', 'قسم الشباب': 'Men’s section', 'قسم البنات': 'Women’s section', 'سكن البنات': 'Women’s housing', 'قسم مستقل': 'Separate section', 'الشباب': 'Men', 'شاب': 'Man', 'بنت': 'Woman',
    // amenities & traits & rules
    'مكيف': 'Air conditioning', 'حمام خاص': 'Private bathroom', 'مطبخ مشترك': 'Shared kitchen', 'غسالة': 'Washing machine', 'إنترنت': 'Internet', 'موقف سيارة': 'Parking', 'مفروشة': 'Furnished', 'قريبة من المترو': 'Near the metro',
    'غير مدخن': 'Non-smoker', 'مهندس': 'Engineer', 'محاسب': 'Accountant', 'طالب جامعي': 'University student', 'موظف': 'Employee', 'طبيب/ة': 'Doctor', 'هادئ': 'Quiet', 'يعمل عن بُعد': 'Works remotely', 'معلم/ة': 'Teacher', 'يحب الطبخ': 'Likes cooking',
    'ممنوع التدخين داخل الشقة': 'No smoking inside', 'هدوء بعد ١١ مساءً': 'Quiet after 11 pm', 'بدون ضيوف مبيت': 'No overnight guests', 'تنظيف المطبخ بالتناوب': 'Kitchen cleaning by turns', 'الفواتير تُقسَّم بالتساوي': 'Bills split equally', 'ممنوع الحيوانات الأليفة': 'No pets', 'إشعار شهر قبل المغادرة': 'One month notice before leaving',
    'الكهرباء': 'Electricity', 'الماء': 'Water', 'الإنترنت': 'Internet', 'الغاز': 'Gas',
    // home
    'شريك سكن': 'A flatmate', 'يشبهك': 'like you', '، وغرفة تناسب ميزانيتك': ', and a room that fits your budget', 'الموقع': 'Location', 'نوع السكن': 'Housing type', 'القسم': 'Section', 'ميزانية الفرد': 'Budget per person', 'ابحث': 'Search',
    'أو ابحث على الخريطة قرب عملك أو محطة المترو': 'or search the map near your work or a metro station', 'أحدث الإعلانات': 'Latest listings', 'تُضاف يومياً': 'Added daily', 'إعلانات مميّزة': 'Featured listings', 'مميّز': 'Featured', 'شاهدتها مؤخراً': 'Recently viewed', 'على هذا الجهاز': 'On this device',
    'أحدث طلبات السكن': 'Latest housing requests', 'مجاني · بدون رقم جوال': 'Free · no phone number', 'باحث عن سكن': 'Looking for housing', 'الميزانية القصوى': 'Max budget', 'النوع المطلوب': 'Wanted', 'أي نوع': 'Any type', 'الانتقال': 'Move-in', 'مرن': 'Flexible',
    'عندك شقة أو غرفة فاضية؟': 'Have an empty room or flat?', 'اعرض غرفك وحدّد مين يناسبك': 'List your rooms and choose who fits', 'تدوّر على سكن؟': 'Looking for housing?', 'اعرض طلبك مجاناً، والملاك يراسلونك': 'Post your request free and owners message you', 'عرض الطلب مجاني · ٠ ريال': 'Posting a request is free · SAR 0',
    'كيف تعمل': 'How it works', 'ثلاث خطوات، وتحجز غرفتك': 'Three steps to book your room', 'اختر الغرفة أو الشقة': 'Pick a room or apartment', 'شوف نسبة تطابقك': 'See your match', 'ادفع العمولة واستلم رقم طلبك': 'Pay the fee and get your booking number',
    'خدمة التصوير الاحترافي ·': 'Professional photography ·', 'خدمة التصوير الاحترافي': 'Professional photography', 'الفرق بين صورة الجوال والصورة الاحترافية': 'Phone photo vs. professional photo', 'الخدمة قريباً': 'Coming soon', 'صورة الجوال': 'Phone photo',
    'ثلاثة خيارات، بدون مفاجآت': 'Three options, no surprises', 'للباحث عن سكن · عرض الطلب': 'For seekers · posting a request', 'مجاني': 'Free', 'اعرض طلبك ويظهر للملاك مباشرة': 'Your request is shown to owners right away', 'بدون رقم جوال — التواصل داخل المنصة': 'No phone number — talk inside the platform',
    'عمولة الحجز عند الحجز فقط:': 'Booking fee only when you book:', 'تُرجع كاملة لو رفض المؤجر خلال ٤٨ ساعة': 'Fully refunded if the owner declines within 48 hours', 'للمالك · نشر إعلان': 'For owners · listing', 'بدون اشتراك شهري — تدفع على الإعلان اللي تنشره': 'No monthly plan — pay per listing',
    'صور حتى ١٥ صورة + فيديو للشقة': 'Up to 15 photos + a video of the flat', 'ترجع الرسوم كاملة لو الإدارة ما وافقت على الإعلان': 'Full refund if the listing is not approved', 'تفاصيل الأسعار': 'Pricing details', 'للمالك · تصوير احترافي': 'For owners · photography',
    'خدمة تصوير الشقق والغرف متوقفة مؤقتاً': 'Photography is paused for now', 'لين ذلك ارفع صورك وفيديو الشقة بنفسك': 'Meanwhile, upload your own photos and video', 'الإعلانات المصوّرة تجذب حجوزات أكثر': 'Listings with photos get more bookings', 'اعرف أكثر': 'Learn more',
    'تواصل آمن، وبياناتك ما تطلع من الموقع': 'Safe messaging — your details stay on the site', 'اعرف أكثر عن الثقة والأمان': 'More about trust & safety', 'مؤجرون موثّقون': 'Verified owners', 'بدون أرقام جوال': 'No phone numbers', 'استرجاع كامل': 'Full refund', 'الإيجار عند الاستلام': 'Rent paid at move-in',
    'أفكار لسكنك القادم': 'Ideas for your next home', 'المدن': 'Cities', 'الأحياء': 'Districts', 'أفكار': 'Ideas', 'إعلانات جديدة قريباً': 'New listings soon',
    // cards & listing
    'مؤجر': 'Owner', 'موثّق': 'verified', 'مؤجر موثّق': 'Verified owner', 'مؤجر مميّز': 'Top owner', 'تصوير شير رنت': 'ShareRent photos', 'من': 'from', 'شهرياً': 'monthly', 'شهرياً للفرد': 'per person / month', 'جديد': 'New', 'مكتمل': 'Full', 'فيديو': 'Video',
    'حفظ في المفضلة': 'Save', 'إزالة من المفضلة': 'Remove from saved', 'أضف للمقارنة': 'Add to compare', 'نسبة التطابق مع ملفك': 'Match with your profile', 'رجوع للنتائج': 'Back to results', 'مشاركة': 'Share', 'واتساب': 'WhatsApp', 'حفظ': 'Save', 'قارن': 'Compare',
    'مشاركة الرابط': 'Share link', 'مشاركة على واتساب': 'Share on WhatsApp', 'الصورة الرئيسية للغرفة': 'Main photo of the room', 'الصورة الرئيسية للشقة': 'Main photo of the flat', 'الصالة': 'Living room', 'المطبخ': 'Kitchen', 'الحمام': 'Bathroom', 'واجهة الشقة': 'Building', 'غرفة النوم': 'Bedroom', 'عرض كل الصور': 'Show all photos',
    'سجّل الدخول': 'Log in', 'لترى نسبة تطابقك مع شروط المؤجر والمسافة إلى عملك.': 'to see your match with the owner’s preferences and the distance to your work.', 'قريب من المترو': 'Near the metro', 'استرجاع كامل للعمولة': 'Full fee refund', 'لو ما وافق المؤجر خلال ٤٨ ساعة، ترجع لك العمولة كاملة.': 'If the owner doesn’t accept within 48 hours, your fee is fully refunded.',
    'تحققنا من هوية المؤجر قبل ظهور الشارة على إعلانه.': 'We verified the owner’s identity before showing this badge.', 'تواصل بدون أرقام جوال': 'Talk without phone numbers', 'الأسئلة والحجز والاتفاق على الاستلام كلها داخل المنصة.': 'Questions, booking and move-in are all arranged on the platform.',
    'عن السكن': 'About the place', 'فيديو الشقة': 'Video of the flat', 'تكلفة الانتقال كاملة': 'Full move-in cost', 'إيجار أول شهر (تدفعه للمؤجر وقت الاستلام)': 'First month’s rent (paid to the owner at move-in)', 'عمولة الحجز (ترجع لو المؤجر ما وافق)': 'Booking fee (refunded if the owner declines)', 'المجموع عند الانتقال': 'Total at move-in',
    'الفواتير غير مشمولة — تتقسّم بين الساكنين': 'Bills not included — split between residents', 'بدون حد أدنى لمدة السكن': 'No minimum stay', 'الفواتير المشمولة في الإيجار:': 'Bills included in rent:', 'أقل مدة سكن:': 'Minimum stay:',
    'الغرف وحصّة كل فرد': 'Rooms and each person’s share', 'المواصفات المطلوبة في الشريك': 'Preferred flatmate', 'لم يحدّد المؤجر مواصفات — الكل مرحّب به.': 'No preferences set — everyone is welcome.', 'من يسكن حالياً': 'Who lives here now', 'معلومات مجمّعة بدون أسماء لحماية الخصوصية.': 'Aggregated info without names, for privacy.', 'ما يقدّمه السكن': 'What the place offers',
    'إعلانات قريبة على الخريطة': 'Nearby listings on the map', 'أقرب محطات مترو الرياض': 'Nearest Riyadh metro stations', 'المصدر: OpenStreetMap · المسافة الجوية وليست مسار المشي': 'Source: OpenStreetMap · straight-line distance, not walking route', 'تعرّف على المؤجر': 'Meet the owner', 'اسأل المؤجر داخل الموقع': 'Ask the owner on the site', 'إرسال': 'Send',
    'تقييمات المؤجر': 'Owner reviews', 'لا توجد تقييمات بعد. التقييمات تظهر بعد استلام السكن.': 'No reviews yet. Reviews appear after move-in.', 'أمور تهمك قبل الحجز': 'Good to know before booking', 'قواعد الشقة': 'House rules', 'لم يضع المؤجر قواعد خاصة — تتفقون عليها داخل الموقع.': 'No special rules — agree on them on the site.', 'الأمان والخصوصية': 'Safety & privacy',
    'بياناتك تظهر للمؤجر بعد الدفع فقط': 'The owner sees your details only after payment', 'أبلغنا عن أي طلب دفع خارج المنصة': 'Report any request to pay outside the platform', 'العمولة ترجع كاملة لو رفض المؤجر أو انتهت مهلة ٤٨ ساعة': 'Fee fully refunded if the owner declines or 48 hours pass', 'الإيجار تدفعه للمؤجر وقت الاستلام — ما نأخذ منه شي': 'You pay rent to the owner at move-in — we take nothing from it', 'اقرأ السياسة كاملة': 'Read the full policy',
    'تاريخ الانتقال': 'Move-in date', 'مدة السكن': 'Length of stay', 'ما حدّدت': 'Not decided', 'سنة': '1 year', 'احجز الغرفة': 'Book the room', 'انضم كشريك': 'Join as a flatmate', 'ما يُدفع الإيجار الآن — تدفع عمولة الحجز فقط': 'No rent now — you only pay the booking fee', 'حصّتك الشهرية': 'Your monthly share', 'عمولة الحجز': 'Booking fee', 'تدفع الآن': 'Pay now',
    'المؤجر يرد خلال ٤٨ ساعة': 'The owner replies within 48 hours', 'لو رفض، ترجع العمولة كاملة': 'If declined, the fee is fully refunded', 'كل التواصل داخل الموقع': 'All messaging on the site', 'احجز': 'Book', 'الحجز': 'Booking', 'الإبلاغ عن هذا الإعلان': 'Report this listing', 'سؤالك للمؤجر': 'Your question to the owner', 'سؤالك للمؤجر… (بدون أرقام تواصل)': 'Your question… (no contact numbers)',
    'اكتمل الشركاء': 'Flatmates complete', 'إعلانات مشابهة': 'Similar listings', 'المسار الأزرق': 'Blue line', 'المسار الأصفر': 'Yellow line', 'المسار البنفسجي': 'Purple line', 'المسار الأحمر': 'Red line', 'المسار الأخضر': 'Green line', 'المسار البرتقالي': 'Orange line',
    'تطابق': 'match', 'تطابقك مع شروط المؤجر': 'Your match with the owner’s preferences', 'حدّث صفاتك': 'Update your traits',
    // browse & map
    'الفلاتر': 'Filters', 'نبّهني بالغرف الجديدة': 'Alert me to new rooms', 'مسح الفلاتر': 'Clear filters', 'الأحدث': 'Newest', 'الأقل سعراً': 'Lowest price', 'الأعلى تطابقاً': 'Best match', 'الأقرب لعملي': 'Closest to work', 'اعرض الخريطة': 'Show map', 'الترتيب': 'Sort',
    'السكن عندنا مقسوم: قسم للشباب وقسم للبنات.': 'Housing is split: a men’s section and a women’s section.', 'غرفة في شقة مشتركة، أو شقة كاملة تدوّر لها شركاء.': 'A room in a shared flat, or a whole flat looking for flatmates.', 'الحد الأعلى لحصّة الفرد': 'Max share per person', 'الإيجار الشهري اللي تدفعه أنت:': 'The monthly rent you pay:', 'أي سعر': 'Any price',
    'الغرف والحمامات': 'Rooms & bathrooms', 'غرف الشقة': 'Flat bedrooms', 'أي': 'Any', 'الحمامات': 'Bathrooms', 'أماكن متبقية للشركاء': 'Spots left for flatmates', 'مؤجر موثّق فقط': 'Verified owners only', 'مؤجرون تحققنا من هويتهم قبل ظهور الشارة': 'Owners whose identity we verified', 'مواصفات الشريك': 'Flatmate traits',
    'اختر صفاتك — نعرض الإعلانات اللي تطلب هذه الصفات.': 'Pick your traits — we show listings that want them.', 'مسح الكل': 'Clear all', 'عدّل البحث والفلاتر': 'Edit search & filters', 'تصنيفات سريعة': 'Quick categories', 'الحد الأعلى للإيجار': 'Max rent',
    'البحث بالقرب من': 'Search near', '— أو اختر محطة مترو الرياض —': '— or pick a Riyadh metro station —', 'نطاق البحث': 'Search radius', 'نوع البحث': 'Search type', 'عدد غرف الشقة': 'Flat bedrooms', 'أي عدد': 'Any number', 'إظهار محطات المترو': 'Show metro stations', 'خريطة الإعلانات': 'Listings map',
    'موقع عملك، جامعتك، أو أي مكان…': 'Your work, university, or any place…', 'نطاق البحث بالكيلومتر': 'Search radius in km', 'عندك غرفة؟': 'Have a room?', 'أضف طلب سكنك مجاناً': 'Add your housing request free', 'طلبات السكن · مجاني': 'Housing requests · free', 'عوامل التصفية': 'Filters', 'رجوع للطلبات': 'Back to requests',
    // requests
    'اعرض طلب سكنك': 'Post your housing request', 'الاسم الأول': 'First name', 'العمر': 'Age', 'المهنة': 'Job', 'الأحياء المفضلة': 'Preferred districts', 'الميزانية القصوى للفرد (ريال/شهر)': 'Max budget per person (SAR/month)', 'تاريخ الانتقال (اختياري)': 'Move-in date (optional)', 'المدة (اختياري)': 'Duration (optional)', 'غير محدّدة': 'Not set',
    'صفاتك': 'Your traits', 'مواصفات إضافية': 'More details', 'بريدك الإلكتروني للتواصل': 'Your email for contact', 'انشر طلبي مجاناً': 'Post my request free', 'ملخص': 'Summary', 'طلب سكن': 'Housing request', 'الظهور للعامة': 'Visibility', 'فوري': 'Instant', 'رقم الجوال': 'Phone number', 'غير مطلوب': 'Not needed', 'الرسوم': 'Fees', 'مجاناً': 'Free',
    'تدفع عمولة الحجز فقط عندما تحجز غرفة من الموقع': 'You only pay the booking fee when you book a room on the site',
    // pricing
    'ادفع بس على الإعلان اللي تنشره': 'Only pay for the listings you post', 'نشر إعلان': 'Post a listing', 'للملاك': 'For owners', 'إعلان غرفة أو شقة كاملة مع شركاء': 'A room or a whole flat with flatmates', 'مراجعة من فريق المنصة قبل النشر': 'Reviewed by our team before going live', 'ترجع الرسوم كاملة': 'Full refund', 'لو ما توافق على الإعلان': 'if the listing is not approved',
    'طلبات الحجز في لوحتك مع نسبة التوافق': 'Booking requests in your dashboard with match score', 'إعلان مميّز': 'Featured listing', 'يظهر أول نتائج البحث': 'Shown first in search results', 'يظهر في «إعلانات مميّزة» بالصفحة الرئيسية': 'Shown in “Featured listings” on the home page', 'شارة «مميّز» على الإعلان': '“Featured” badge on the listing', 'تقدر تجدّده أي وقت': 'Renew any time',
    'ميّز إعلانك': 'Feature your listing', 'للمستأجر': 'For tenants', 'عمولة حجز': 'booking fee', 'تدفعها مرة وحدة عند طلب الحجز': 'Paid once when you request a booking', 'المؤجر عنده ٤٨ ساعة يوافق': 'The owner has 48 hours to accept', 'ترجع كاملة تلقائياً': 'Refunded automatically', 'لو رفض أو ما رد': 'if declined or no reply',
    'الإيجار تدفعه للمؤجر وقت الاستلام': 'Rent is paid to the owner at move-in', 'تصوير احترافي': 'Professional photography', 'خدمة تصوير الشقق متوقفة مؤقتاً، وبنرجعها قريب.': 'Photography is paused for now and will be back soon.', 'ريال': 'SAR',
    // auth
    'أهلاً بك في شير رنت': 'Welcome to ShareRent', 'البريد الإلكتروني': 'Email', 'كلمة المرور': 'Password', 'ما عندك حساب؟': 'No account?', 'أنشئ حساباً': 'Create one', 'أو جرّب حساباً تجريبياً': 'or try a demo account', 'مستأجر': 'Tenant', 'مالك': 'Owner',
    'أبحث عن غرفة أو شركاء': 'I’m looking for a room or flatmates', 'عندي شقة أو غرف للتأجير': 'I have a flat or rooms to rent', 'كلمة المرور (٨ أحرف على الأقل)': 'Password (at least 8 characters)', 'أوافق على': 'I agree to the', 'الشروط والأحكام': 'Terms', 'و': 'and', 'سياسة الخصوصية': 'Privacy policy', 'إنشاء الحساب': 'Create account', 'عندك حساب؟': 'Have an account?',
    // booking
    'رجوع للإعلان': 'Back to listing', 'التاريخ والمدة': 'Date & duration', 'بياناتك والتطابق': 'Your details & match', 'متى تبي تنتقل؟': 'When do you want to move in?', '(اختياري)': '(optional)', 'أقرّر لاحقاً مع المؤجر': 'Decide later with the owner', 'تفاصيل الحجز': 'Booking details', 'المدة': 'Duration', 'تدفع الآن (عمولة)': 'Pay now (fee)',
    'بانتظار موافقة المؤجر': 'Waiting for the owner', 'تمت الموافقة — اتفقوا على الاستلام': 'Accepted — arrange the move-in', 'تم الاستلام': 'Moved in', 'عرض الإعلان': 'View listing', 'راسل المؤجر': 'Message the owner', 'تأكيد الاستلام': 'Confirm move-in', 'قيّم المؤجر والسكن': 'Review the owner and the place', 'قيّم المستأجر': 'Review the tenant', 'إرسال التقييم': 'Send review',
    'شكراً — وصل تقييمك.': 'Thanks — your review was sent.', 'احجز غرفة جديدة': 'Book a new room', 'ما عندك حجوزات بعد': 'No bookings yet', 'تصفّح الغرف المتاحة واحجز من الموقع مباشرة.': 'Browse available rooms and book on the site.',
    // statuses
    'متاحة': 'Available', 'محجوزة': 'Reserved', 'مؤجرة': 'Rented', 'منشور': 'Live', 'متوقف': 'Paused', 'مسودة': 'Draft', 'مؤرشف': 'Archived', 'بانتظار موافقة الإدارة': 'Awaiting approval', 'مرفوض من الإدارة': 'Rejected', 'بانتظار المالك': 'Waiting for owner', 'بانتظار الدفع': 'Awaiting payment',
    'مقبول': 'Accepted', 'مرفوض': 'Declined', 'منتهي': 'Expired', 'ملغي': 'Cancelled', 'مدفوع': 'Paid', 'مسترجع': 'Refunded', 'معلّق': 'Pending', 'فشل': 'Failed', 'محذوف': 'Deleted',
    // account & misc
    'المقارنة': 'Compare', 'تصفّح المزيد': 'Browse more', 'ما حفظت غرفاً بعد': 'No saved rooms yet', 'حساب المستأجر': 'Tenant account', 'كيف يراني الآخرون': 'How others see me', 'الاسم': 'Name', 'البريد (لا يظهر للآخرين)': 'Email (not shown to others)', 'بحث': 'Search', 'إزالة': 'Remove', 'حفظ التغييرات': 'Save changes',
    'رابط الإحالة': 'Referral link', 'نسخ': 'Copy', 'الخصوصية والحساب': 'Privacy & account', 'نموذج الدعم': 'support form', 'تنبيهات الغرف الجديدة': 'New room alerts', 'تنبيه جديد من البحث': 'New alert from search', 'ما عندك تنبيهات': 'No alerts', 'ابحث الآن': 'Search now', 'اعرض النتائج': 'Show results', 'حذف': 'Delete',
    'طلب جديد': 'New request', 'ما عندك طلبات': 'No requests', 'أضف طلبك مجاناً': 'Add your request free', 'التقييمات': 'Reviews', 'إبلاغ عن هذا المستخدم': 'Report this user', 'إعلانات منشورة': 'Live listings', 'نسبة الرد في الوقت': 'On-time reply rate', 'درجة الالتزام': 'Commitment score',
    // owner dashboard
    'إعلان جديد': 'New listing', 'نظرة عامة': 'Overview', 'الوحدات والغرف': 'Flats & rooms', 'الإعلانات': 'Listings', 'طلبات الحجز': 'Booking requests', 'الاشتراك': 'Plan', 'مهامك اليوم': 'Today’s tasks', 'افتح الرسائل': 'Open messages', 'المشاهدات': 'Views', 'الاستفسارات': 'Inquiries', 'طلبات بانتظارك': 'Waiting for you', 'حجوزات مقبولة': 'Accepted bookings',
    'إعلاناتك': 'Your listings', 'حالة الغرف': 'Room status', 'إدارة': 'Manage', 'آخر الاستفسارات': 'Latest inquiries', 'كل الرسائل والردود': 'All messages', 'أقسام اللوحة': 'Dashboard sections', 'إضافة شقة': 'Add a flat', 'مجموع الحصص': 'Total of shares', 'حفظ توزيع الحصص': 'Save shares',
    'اسحب الصور هنا أو اضغط للاختيار': 'Drag photos here or click to choose', 'ارفع فيديو جولة في الشقة': 'Upload a video tour of the flat', 'حذف الفيديو': 'Delete video', 'إضافة': 'Add', 'حفظ القواعد': 'Save rules', 'قاعدة مخصصة…': 'Custom rule…', 'الإعلان': 'Listing', 'النوع': 'Type', 'الحالة': 'Status', 'الشركاء': 'Flatmates',
    'مشاهدات': 'Views', 'استفسارات': 'Inquiries', 'إجراء': 'Action', 'عرض': 'View', 'إعلان واتساب': 'WhatsApp ad', 'إيقاف': 'Pause', 'أرشفة': 'Archive', 'نشر': 'Publish', 'مدّد التمييز': 'Extend featuring', 'سحب الطلب': 'Withdraw', 'إعادة الإرسال': 'Resubmit', 'جدّد': 'Renew', 'ادفع وانشر': 'Pay & publish',
    'ما وصلتك طلبات حجز بعد': 'No booking requests yet', 'قبول الشريك': 'Accept flatmate', 'رفض': 'Decline', 'راسل المستأجر': 'Message the tenant',
    'اعرض غرفتك أو شقتك': 'List your room or flat', 'الشقة والغرف': 'Flat & rooms', 'النشر': 'Publish', 'اختر الشقة': 'Choose the flat', 'إضافة شقة جديدة': 'Add a new flat', 'إعلان غرفة': 'Room listing', 'الشقة': 'Flat', 'الإيجار الإجمالي': 'Total rent', 'رسوم الإعلان': 'Listing fee', 'ماذا تنشر؟': 'What are you listing?',
    'أقل مدة سكن': 'Minimum stay', 'بدون حد أدنى': 'No minimum', 'الفواتير المشمولة في الإيجار': 'Bills included in rent', 'الصور والفيديو': 'Photos & video', 'أرفع صوري بنفسي': 'I’ll upload my own photos', 'ميّز الإعلان': 'Feature the listing', 'حفظ كمسودة': 'Save as draft', 'انشر الإعلان': 'Publish listing', 'المواصفات المطلوبة في الشريك ': 'Preferred flatmate',
    'انشر إعلانك': 'Publish your listing', 'الإجمالي': 'Total', 'جارٍ الدفع…': 'Paying…', 'مدى': 'mada', 'بطاقة ائتمانية': 'Credit card', 'رقم البطاقة': 'Card number', 'تاريخ الانتهاء': 'Expiry date',
    'جارٍ التحميل…': 'Loading…', 'أسعار واضحة، مرة وحدة': 'Clear prices, paid once', 'ما فيه أي نسبة من الإيجار. الإيجار كامل للمؤجر. الدفع بمدى أو Apple Pay أو STC Pay أو البطاقة الائتمانية.': 'No cut of the rent — the owner keeps it all. Pay with mada, Apple Pay, STC Pay or a credit card.',
    'التصفّح وطلب الترشيح': 'Browsing & housing requests', 'كل الغرف على الخريطة': 'Every room on the map', 'طلب ترشيح سكن بمواصفاتك': 'Request housing that matches you', 'حفظ الغرف اللي تعجبك': 'Save rooms you like', 'عرض الإعلان': 'Listing', 'صور وفيديو وموقع على الخريطة': 'Photos, video and a map location', 'طلبات حجز ومحادثات داخل المنصة': 'Booking requests and chat on the platform',
    'تُدفع بعد مراجعة الإعلان والموافقة عليه': 'Paid after the listing is reviewed and approved', 'يظهر أول النتائج في مدينته': 'Shown first in its city', 'إطار وعلامة «مميّز» ودبوس بارز على الخريطة': 'Frame, “Featured” badge and a standout map pin', 'يظهر في واجهة الصفحة الرئيسية': 'Shown on the home page', 'ميّز إعلانك من حسابي': 'Feature from my account',
    'باقة عرض الإعلان': 'Listing package', 'عرض الإعلان + مميّز': 'Listing + Featured', 'اختر الباقة': 'Choose a package', 'ظهور أكبر': 'More visibility', 'كل مزايا باقة العرض': 'Everything in the listing package', 'أضف الإعلان المميّز': 'Add Featured listing', 'الباقة': 'Package', 'العرض + مميّز': 'Listing + Featured', 'في واجهة الصفحة الرئيسية': 'On the home page', 'أول نتائج البحث في مدينته': 'Top of search results in its city', 'صور وفيديو وموقع على الخريطة': 'Photos, video and a map location', 'تنبيه تلقائي للباحثين اللي طلبوا سكن بمواصفات إعلانك': 'Automatic alerts to seekers who asked for a place like yours', 'نرشّح إعلانك لطلبات السكن المناسبة عندنا': 'We recommend your listing to matching housing requests', 'طلبات حجز جادّة — المستأجر يدفع العمولة قبل ما يوصلك الطلب': 'Serious booking requests — the tenant pays the fee before the request reaches you', 'تقييمات وشارة «مضيف مميّز» ترفع ثقة المستأجر': 'Reviews and a Top host badge build tenant trust', 'نص جاهز لمشاركة إعلانك على واتساب': 'Ready-made text to share your listing on WhatsApp', 'تم نشر إعلانك مميّزاً!': 'Your listing is live and featured!',
    'مواصفات الشركاء المطلوبين': 'Wanted partners', 'مواصفات المستأجر المطلوب': 'Wanted tenant', 'مواصفات الشركاء': 'Partner requirements', 'مواصفات المستأجر': 'Tenant requirements', 'الصفات': 'Traits', 'مواصفات أو شروط إضافية': 'Extra requirements', 'ملاحظة المؤجر': "Owner's note", 'تفاصيل السكن': 'Housing details', 'تم حفظ المواصفات': 'Requirements saved', 'احفظ': 'Save', 'تظهر في إعلانك، وكل مستأجر يشوف نسبة تطابقه معها قبل ما يحجز — فتوصلك طلبات تناسبك أكثر.': 'Shown on your listing; every tenant sees how well they match before booking, so you get better-fitting requests.', 'تظهر في إعلانك، والمستأجر يشوف نسبة تطابقه معها قبل الحجز.': 'Shown on your listing; tenants see their match before booking.',
    'وضع المؤجر': 'Host mode', 'وضع المستأجر': 'Renter mode', 'التبديل لوضع المؤجر': 'Switch to host mode', 'التبديل لوضع المستأجر': 'Switch to renter mode', 'اعرض غرفتك بنفس الحساب': 'List your room with the same account', 'دوّر واحجز بنفس الحساب': 'Search and book with the same account', 'صرت في وضع المؤجر': 'You are now in host mode', 'صرت في وضع المستأجر': 'You are now in renter mode',
    'ريال مرة وحدة': 'SAR, once', 'تأكيد طلب الحجز على الغرفة': 'Confirms your booking request', 'الإيجار تدفعه للمؤجر وقت الاستلام': 'Rent is paid to the owner at move-in', 'ابدأ البحث': 'Start searching', 'أرسل الإعلان للمراجعة': 'Send for review', 'مراجعة الإعلان قبل النشر': 'Reviewed before it goes live', 'عندك غرفة أو شقة فاضية؟': 'Have an empty room or flat?', 'اعرضها في دقيقتين': 'List it in two minutes', 'حدّد مكانها على الخريطة، ارفع صورها، واختر مين يناسبك. بدون ما تشارك رقمك.': 'Pin it on the map, add photos, and choose who fits. No need to share your number.', 'ما لقيت اللي يناسبك؟': 'Didn’t find what you need?', 'قل لنا وش تدوّر عليه': 'Tell us what you’re looking for', 'نرشّح لك الغرف المناسبة، ويوصلك تنبيه أول ما ينزل سكن يطابق طلبك.': 'We recommend matching rooms and alert you as soon as one is listed.',
    'اختر الغرفة': 'Pick a room', 'ابحث بالحي أو على الخريطة قرب عملك أو المترو.': 'Search by district or on the map near work or the metro.', 'شوف تطابقك': 'See your match', 'نعرض لك كم تطابق مواصفات المؤجر قبل ما تحجز.': 'See how well you match the owner’s preferences before booking.', 'نتحقق من الهوية قبل الشارة': 'ID checked before the badge', 'كل التواصل داخل المنصة': 'All messaging on the platform', 'لو المؤجر ما وافق': 'if the owner doesn’t accept',
    'قواعد الشقة، الأمان وسياسة الاسترداد': 'House rules, safety & refunds', 'اطلب سكن': 'Request housing', 'اطلب سكن وخلّنا نرشّح لك': 'Request housing — we’ll recommend', 'أضف إعلان': 'Add listing', 'بإنشاء الحساب توافق على': 'By creating an account you agree to the', 'النوع والمكان': 'Type & place', 'التفاصيل': 'Details', 'وش تعرض؟': 'What are you listing?', 'غرفة في شقة': 'Room in a flat', 'غرفة وحدة، وباقي الشقة مسكون': 'One room; the rest is occupied', 'تدوّر شركاء يتقاسمون الشقة': 'Looking for flatmates to share it', 'تفاصيل الغرفة': 'Room details', 'تفاصيل الشقة': 'Flat details', 'إيجار الغرفة الشهري (ريال)': 'Monthly room rent (SAR)', 'نوع الغرفة': 'Room type', 'فيها حمام خاص': 'Has a private bathroom', 'كم غرفة في الشقة كلها؟': 'How many rooms in the whole flat?', 'عدد غرف النوم': 'Bedrooms', 'كم شريك تحتاج؟': 'How many flatmates?', 'توزيع مختلف': 'Custom split', 'تفاصيل إضافية': 'More details', 'احفظ وكمّل للصور': 'Save & add photos', 'آخر خطوة': 'Last step', 'أرسل طلبي': 'Send my request', 'وصلنا طلبك': 'We got your request', 'للمستأجر': 'For tenants', 'للمؤجر': 'For owners', 'لا تشارك رقم جوالك ولا تدفع خارج المنصة — كل التواصل داخل شير رنت.': 'Don’t share your number or pay outside the platform — all messaging stays on ShareRent.', 'الوضع الحالي تجريبي — لا يُخصم أي مبلغ فعلي حتى ربط بوابة الدفع.': 'Test mode — no real charge until the payment gateway is connected.',
    'شهرياً · عمولة': 'monthly · fee', 'التقويم': 'Calendar', 'الصفحة غير موجودة': 'Page not found', 'إعادة المحاولة': 'Try again',
  };
  const P = [
    [/^(\d[\d,.]*) ر\.س$/, (m) => `SAR ${m[1]}`], [/^(\d[\d,.]*) ريال$/, (m) => `SAR ${m[1]}`], [/^حتى (\d[\d,.]*\+?) ر\.س$/, (m) => `up to SAR ${m[1]}`], [/^(\d[\d,.]*\+?) ر\.س$/, (m) => `SAR ${m[1]}`],
    [/^(\d+) م²$/, (m) => `${m[1]} m²`], [/^(\d+) ساكنين$/, (m) => `${m[1]} residents`], [/^(\d+) غرف$/, (m) => `${m[1]} bedrooms`], [/^(\d+) حمام$/, (m) => `${m[1]} bath`], [/^(\d+) أشهر$/, (m) => `${m[1]} months`],
    [/^(\d+) من (\d+) أماكن متبقية$/, (m) => `${m[1]} of ${m[2]} spots left`], [/^نُشر قبل (\d+) (?:أيام|يوم)$/, (m) => `Listed ${m[1]} days ago`], [/^نُشر اليوم$/, () => 'Listed today'], [/^(\d+) مشاهدة$/, (m) => `${m[1]} views`],
    [/^(\d+) إعلان للشباب$/, (m) => `${m[1]} listings for men`], [/^(\d+) إعلان للبنات$/, (m) => `${m[1]} listings for women`], [/^(\d+) إعلان متاح$/, (m) => `${m[1]} listings available`], [/^اعرض النتائج · (\d+)$/, (m) => `Show results · ${m[1]}`],
    [/^(\d+)٪ تطابق$/, (m) => `${m[1]}% match`], [/^(\d+)٪$/, (m) => `${m[1]}%`], [/^باقي (\d+) يوم$/, (m) => `${m[1]} days left`], [/^(\d[\d,.]*) كم$/, (m) => `${m[1]} km`],
    [/^(.+) في شقة مشتركة$/, (m) => `${tr(m[1])} in a shared flat`], [/^سكن مشترك في (.+)$/, (m) => `Shared housing in ${tr(m[1])}`], [/^المؤجر: (.+)$/, (m) => `Owner: ${m[1]}`], [/^عضو منذ (.+)$/, (m) => `Member since ${m[1]}`],
    [/^العمر (\d+)[–-](\d+)$/, (m) => `Age ${m[1]}–${m[2]}`], [/^حتى ([\d,]+) ر\.س$/, (m) => `up to SAR ${m[1]}`], [/^أقل مدة (\d+) أشهر$/, (m) => `Min. stay ${m[1]} months`], [/^(\d+) تقييم$/, (m) => `${m[1]} reviews`], [/^يرد (.+)$/, (m) => `Replies ${({ 'خلال ساعة': 'within an hour', 'خلال ساعات': 'within hours', 'خلال يوم': 'within a day', 'خلال يومين': 'within 2 days' })[m[1]] || m[1]}`],
    [/^أهلاً (.+)$/, (m) => `Welcome, ${m[1]}`], [/^ميّز · (\d+) ر\.س$/, (m) => `Feature · SAR ${m[1]}`], [/^ادفع (\d+) ريال(?: وانشر)?$/, (m) => `Pay SAR ${m[1]}${m[0].includes('وانشر') ? ' & publish' : ''}`], [/^(ادفع وانشر|جدّد) · (\d+) ر\.س$/, (m) => `${tr(m[1])} · SAR ${m[2]}`],
    [/^إيجار (.+) \(للمؤجر\)$/, (m) => `${tr(m[1])} rent (to the owner)`], [/^\(?(\d[\d.,]*) كم \(مسافة مباشرة\)\)?$/, (m) => `${m[1]} km (straight line)`], [/^© (\d+) شير رنت$/, (m) => `© ${m[1]} ShareRent`],
    [/^أقرب محطة «(.+)» على بعد (\d[\d.,]*) كم\.$/, (m) => `Nearest station “${m[1]}”, ${m[2]} km away.`], [/^الموقع التقريبي — (.+)$/, (m) => `Approximate location — ${tr(m[1].replace(/ ·$/, ''))} ·`],
    [/^بدون اشتراك شهري\. .+/, () => `No monthly plan. Each listing has a fixed fee for ${window.RS ? RS.META.fees.listing_days : 30} days, and you can feature it to show first. We take no cut of the rent.`],
    [/^ريال \/ (\d+) (?:يوم|أيام)$/, (m) => `SAR / ${m[1]} days`], [/^استرجاع كامل تلقائي لو المؤجر ما وافق خلال (\d+) ساعة$/, (m) => `Automatic full refund if the owner doesn’t accept within ${m[1]} hours`],
    [/^\/ (\d+) (?:يوم|أيام)$/, (m) => `/ ${m[1]} days`], [/^(\d+) (?:يوم|أيام)$/, (m) => `${m[1]} days`], [/^(.+)، (.+)$/, (m) => `${tr(m[1])}, ${tr(m[2])}`],
  ];
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const norm = (s) => s.replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٬/g, ',').replace(/٫/g, '.');
  const N = new Map(Object.entries(D).map(([k, v]) => [norm(k), v]));
  function tr(raw) {
    const t = norm(raw.trim());
    if (!t) return raw;
    if (N.has(t)) return N.get(t);
    if (t.includes(' · ')) { const parts = t.split(' · '); const out = parts.map(tr); if (out.some((x, i) => x !== parts[i])) return out.join(' · '); }
    for (const [re, fn] of P) { const m = re.exec(t); if (m) return fn(m); }
    return /[؀-ۿ]/.test(raw) ? t : raw;
  }
  const AR_RE = /[؀-ۿ٠-٩]/;
  const skip = (el) => el && el.closest && el.closest('[data-no-tr],script,style,textarea,.about,.bio,.rv p,.snippet,.msg-body,.bubble');
  const doText = (n) => {
    const v = n.nodeValue; if (!v || !AR_RE.test(v) || skip(n.parentElement)) return;
    const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    const out = tr(v); if (out !== v.trim()) n.nodeValue = lead + out + trail;
  };
  const ATTRS = ['placeholder', 'aria-label', 'title'];
  const doEl = (el) => { if (skip(el)) return; for (const a of ATTRS) { const v = el.getAttribute(a); if (v && AR_RE.test(v)) el.setAttribute(a, tr(v)); } };
  const walk = (root) => {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root);
    root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(doEl);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) doText(n);
  };
  const start = () => {
    document.body.classList.add('lang-en');
    walk(document.body);
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') doText(m.target); else m.addedNodes.forEach(walk); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
    const ttl = document.querySelector('title');
    const fixTitle = () => { if (AR_RE.test(document.title)) document.title = document.title.split(' — ').map((x) => tr(x)).join(' — '); };
    fixTitle(); if (ttl) new MutationObserver(fixTitle).observe(ttl, { childList: true });
  };
  const wrap = (fn) => (msg, ...rest) => fn.call(window, typeof msg === 'string' ? tr(msg) : msg, ...rest);
  window.confirm = wrap(window.confirm); window.alert = wrap(window.alert); window.prompt = wrap(window.prompt);
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.RS_T = tr;
})();
