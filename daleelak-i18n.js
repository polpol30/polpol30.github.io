/* Daleelak Bilingual Switcher (Arabic <-> English) */
(function () {
  'use strict';

  const STORAGE_KEY = 'daleelak.lang.v1';

  const AR_TO_EN = {
    'دليلك - Daleelak | المجتمع الأكاديمي الذكي': 'Daleelak - Smart Academic Hub',
    'دليلك': 'Daleelak',
    'منظومة الحرم الموحدة': 'Unified Campus Hub',
    'الفعاليات': 'Events',
    'الفرق': 'Teams',
    'المعيدون': 'TAs',
    'المكتبة': 'Library',
    'تسجيلاتي': 'My Registrations',
    'حسابي': 'My Account',
    'الإشعارات': 'Notifications',
    'انضم للمنصة': 'Join Platform',
    'منظومة الحرم الذكية · دليلك (Daleelak)': 'Smart Campus Hub · Daleelak',
    'دليلك الذكي داخل المعهد والجامعة': 'Your Smart Guide Across Campus',
    'منصة تفاعلية موحدة لمتابعة أماكن وحالات المعيدين لحظياً، استكشاف خريطة المعهد التفاعلية، تكوين فرق المشاريع، والوصول للمراجع والفعاليات في مكان واحد.': 'A unified interactive platform to track live TA availability & locations, explore the interactive campus map, build project teams, and access academic resources & events.',
    'احجز ورشة UI/UX المعتمدة': 'Explore Events',
    'اكتشف الفعاليات وسجّل اهتمامك': 'Explore Events & Register',
    'استكشف سوق المهارات': 'Explore Teams & Skills',
    'طالب ومبتكر مسجل': 'Registered Students',
    'مشروع وفريق مكتمل': 'Active Teams & Projects',
    'مرجع وملخص دراسي': 'Academic Resources',
    'ورشة وفعالية معتمدة': 'Approved Events',
    'اتعلم وشارك وسيب بصمتك': 'Learn, Share & Participate',
    'فعاليات دليلك': 'Daleelak Events',
    'كل جديد من ورش وأنشطة وفرص للطلبة — اختار اللي يناسبك.': 'Latest workshops, activities, and opportunities for students.',
    'تتبع مباشر · يتجدد كل 12 ساعة': 'Live Tracking · Auto-resets every 12h',
    'حالة وأماكن المعيدين': 'TA Status & Locations',
    'اعرف المعيد المتاح دلوقتي ومكانه في المدرج أو المعمل أو المكتب قبل ما تتحرك.': 'Check which Teaching Assistant is available right now and where to find them.',
    'تحديث القائمة': 'Refresh List',
    'الكل': 'All',
    'المتاحين حالياً': 'Available Now',
    'كل الأقسام': 'All Departments',
    'غير محدث اليوم': 'Not updated today',
    'متاح في مكتبي': 'Available in Office',
    'في محاضرة/سكشن': 'In Lecture / Section',
    'في معمل': 'In Lab',
    'في بريك': 'On Break',
    'غير موجود/غائب': 'Absent',
    'مشيت/انتهى يومي': 'Left for the Day',
    'حفظ وتحديث': 'Save & Update',
    'جاري الحفظ…': 'Saving…',
    'لوحة المعيد السريعة (One-Tap)': 'TA Quick Panel (One-Tap)',
    'القسم': 'Department',
    'الفرع': 'Branch',
    'المكان (المدرج / المعمل / المكتب)': 'Location (Hall / Lab / Office)',
    'المكان (المدرج / المعمل)': 'Location (Hall / Lab)',
    'ملاحظة سريعة (اختيارية)': 'Quick Note (Optional)',
    'ملاحظة': 'Note',
    'آخر تحديث': 'Last Updated',
    'لم يحدّث بعد': 'Not updated yet',
    'لم يحدد المكان': 'Location not set',
    'غير محدد': 'Not specified',
    'لا توجد نتائج مطابقة': 'No matching results',
    'لا يوجد معيدون مسجلون حالياً': 'No TAs registered yet',
    'جرّب تغيير الفلتر أو البحث باسم آخر.': 'Try changing the filter or searching another name.',
    'سيظهر المعيدون هنا فور إضافتهم من الإدارة أو المشرفين.': 'TAs will appear here once added by an admin or supervisor.',
    'دليلك - Daleelak · منصة التعاون الذكي والأرشيف الأكاديمي': 'Daleelak · Smart Academic Collaboration & Archive',
    'دليلك الذكي داخل المعهد — تتبع المعيدين، خريطة المعهد التفاعلية، والفرق والمراجع الأكاديمية': 'Your smart campus guide — live TA tracking, interactive institute map, teams & academic resources',
    'تنزيل نسخة احتياطية من بياناتي': 'Download Backup of My Data',
    'عن المصمم': 'About Designer',
    'لوحة الإدارة': 'Admin Panel',
    'لوحة المشرف': 'Supervisor Panel',
    'إشعاراتي': 'My Notifications',
    'فرق المشاريع': 'Project Teams',
    'المكتبة الأكاديمية': 'Academic Library',
    'سوق المهارات': 'Skills Hub',
    'قصص النجاح': 'Success Stories'
  };

  const PLACEHOLDER_MAP = {
    'ابحث باسم المعيد أو المكان…': 'Search by TA name or location…',
    'مثلاً: متاح حتى الساعة 2': 'e.g., Available until 2 PM'
  };

  const EN_TO_AR = Object.fromEntries(Object.entries(AR_TO_EN).map(([k, v]) => [v, k]));
  const PLACEHOLDER_EN_TO_AR = Object.fromEntries(Object.entries(PLACEHOLDER_MAP).map(([k, v]) => [v, k]));

  let currentLang = 'ar';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') currentLang = saved;
  } catch {}

  let translating = false;
  let rafPending = false;

  function translateTree(root, lang) {
    if (!root) return;
    const dict = lang === 'en' ? AR_TO_EN : EN_TO_AR;
    const phDict = lang === 'en' ? PLACEHOLDER_MAP : PLACEHOLDER_EN_TO_AR;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parentTag = node.parentElement?.tagName;
      if (parentTag === 'SCRIPT' || parentTag === 'STYLE') continue;
      const raw = node.nodeValue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      if (Object.prototype.hasOwnProperty.call(dict, trimmed)) {
        const leading = raw.match(/^\s*/)?.[0] || '';
        const trailing = raw.match(/\s*$/)?.[0] || '';
        const next = leading + dict[trimmed] + trailing;
        if (node.nodeValue !== next) node.nodeValue = next;
      }
    }

    root.querySelectorAll?.('input[placeholder], textarea[placeholder]').forEach(el => {
      const ph = el.getAttribute('placeholder') || '';
      if (Object.prototype.hasOwnProperty.call(phDict, ph)) {
        el.setAttribute('placeholder', phDict[ph]);
      }
    });
  }

  const observer = new MutationObserver(mutations => {
    if (currentLang !== 'en' || translating || rafPending) return;
    const hasAddedElements = mutations.some(m => m.addedNodes && m.addedNodes.length > 0);
    if (!hasAddedElements) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      if (currentLang === 'en' && !translating) {
        applyLanguage('en');
      }
    });
  });

  function applyLanguage(lang) {
    if (translating) return;
    translating = true;
    observer.disconnect();
    try {
      currentLang = lang === 'en' ? 'en' : 'ar';
      try { localStorage.setItem(STORAGE_KEY, currentLang); } catch {}

      document.documentElement.lang = currentLang;
      document.documentElement.dir = currentLang === 'en' ? 'ltr' : 'rtl';

      const titleText = document.title.trim();
      const titleDict = currentLang === 'en' ? AR_TO_EN : EN_TO_AR;
      if (Object.prototype.hasOwnProperty.call(titleDict, titleText)) {
        document.title = titleDict[titleText];
      }

      const btn = document.getElementById('daleelak-lang-toggle');
      if (btn) {
        const span = btn.querySelector('span');
        const nextLabel = currentLang === 'en' ? 'العربية' : 'English';
        if (span && span.textContent !== nextLabel) span.textContent = nextLabel;
      }

      translateTree(document.body, currentLang);
    } finally {
      translating = false;
      if (currentLang === 'en') {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  }

  const toggleBtn = document.getElementById('daleelak-lang-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      applyLanguage(currentLang === 'ar' ? 'en' : 'ar');
    });
  }

  applyLanguage(currentLang);
})();
