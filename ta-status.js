/* UniHub TA Status & Location Tracker (Standalone Module) */
(function () {
  'use strict';

  const STALE_MS = 12 * 60 * 60 * 1000;

  const TA_STATUSES = [
    { key: 'available', label: 'متاح في مكتبي', icon: 'fa-solid fa-circle-check', cls: 'ta-badge-available' },
    { key: 'in_lecture', label: 'في محاضرة/سكشن', icon: 'fa-solid fa-chalkboard-user', cls: 'ta-badge-lecture' },
    { key: 'in_lab', label: 'في معمل', icon: 'fa-solid fa-flask', cls: 'ta-badge-lab' },
    { key: 'break', label: 'في بريك', icon: 'fa-solid fa-mug-hot', cls: 'ta-badge-break' },
    { key: 'absent', label: 'غير موجود/غائب', icon: 'fa-solid fa-user-slash', cls: 'ta-badge-absent' },
    { key: 'leaving', label: 'مشيت/انتهى يومي', icon: 'fa-solid fa-person-walking-arrow-right', cls: 'ta-badge-leaving' }
  ];

  const TA_BRANCHES = [
    'الفرع الرئيسي',
    'فرع التجمع',
    'فرع الشيخ زايد',
    'فرع مدينة نصر'
  ];

  const TA_LOCATIONS = [
    'مكتب المعيدين',
    'مدرج 1',
    'مدرج 2',
    'مدرج 3',
    'مدرج 4',
    'معمل 1',
    'معمل 2',
    'معمل 3',
    'معمل الحاسب',
    'قاعة السكاشن 1',
    'قاعة السكاشن 2'
  ];

  let taList = [];
  let taLoading = false;
  let taLoadedOnce = false;
  let taReadSeq = 0;
  let taFilterMode = 'all'; // 'all' | 'available'
  let taFilterDept = '';
  let taSearchQuery = '';
  let taIsTa = false;
  let taSelectedStatus = 'available';
  let taSavingOwn = false;
  let taAdminRows = [];
  let taAdminSeq = 0;
  let taAdminBusy = false;

  function statusMeta(key) {
    return TA_STATUSES.find(s => s.key === key) || TA_STATUSES[4];
  }

  function isStale(ta) {
    if (!ta || ta.is_stale === true) return true;
    if (!ta.last_updated) return true;
    const ts = Date.parse(ta.last_updated);
    if (!Number.isFinite(ts)) return true;
    return (Date.now() - ts) > STALE_MS;
  }

  function relativeTimeAr(iso) {
    if (!iso) return 'لم يحدّث بعد';
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return 'لم يحدّث بعد';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'منذ لحظات';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) {
      if (mins === 1) return 'منذ دقيقة';
      if (mins === 2) return 'منذ دقيقتين';
      if (mins <= 10) return `منذ ${mins} دقائق`;
      return `منذ ${mins} دقيقة`;
    }
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) {
      if (hrs === 1) return 'منذ ساعة';
      if (hrs === 2) return 'منذ ساعتين';
      if (hrs <= 10) return `منذ ${hrs} ساعات`;
      return `منذ ${hrs} ساعة`;
    }
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'منذ يوم';
    if (days === 2) return 'منذ يومين';
    return `منذ ${days} أيام`;
  }

  function badgeHtml(ta) {
    if (isStale(ta)) {
      return '<span class="ta-badge ta-badge-stale"><i class="fa-regular fa-clock" aria-hidden="true"></i> غير محدث اليوم</span>';
    }
    const meta = statusMeta(ta.status);
    return `<span class="ta-badge ${meta.cls}"><i class="${meta.icon}" aria-hidden="true"></i> ${esc(meta.label)}</span>`;
  }

  function injectStyles() {
    if ($('ta-status-styles')) return;
    const style = document.createElement('style');
    style.id = 'ta-status-styles';
    style.textContent = `
      .ta-tracker-band { max-width: 1200px; margin: 48px auto; padding: 0 22px; }
      .ta-tracker-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 22px; }
      .ta-tracker-head h2 { font-size: clamp(24px, 3.2vw, 34px); font-weight: 800; margin: 6px 0; }
      .ta-tracker-head p { color: var(--muted, #adb4cb); margin: 0; }
      .ta-kicker { display: inline-block; font-size: 12px; font-weight: 700; color: #a78bfa; background: #8b5cf61a; border: 1px solid #8b5cf633; padding: 4px 12px; border-radius: 999px; }

      .ta-self-card { border: 1px solid #8b5cf655; background: var(--surface, #191e30); border-radius: 20px; padding: 24px; margin-bottom: 28px; }
      .ta-self-card[hidden] { display: none !important; }
      .ta-self-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
      .ta-self-header h3 { font-size: 20px; font-weight: 800; margin: 0; }
      .ta-onetap-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 18px; }
      .ta-tap-btn { display: flex; align-items: center; justify-content: center; gap: 9px; padding: 14px 12px; border-radius: 14px; border: 1.5px solid var(--line, #30364b); background: rgba(255,255,255,0.03); color: inherit; font-weight: 700; font-size: 14px; cursor: pointer; transition: transform .15s, border-color .15s, background .15s; }
      .ta-tap-btn:hover { transform: translateY(-1px); border-color: #8b5cf6; }
      .ta-tap-btn[aria-pressed="true"] { border-color: #8b5cf6; background: #8b5cf626; box-shadow: 0 0 0 2px #8b5cf644; }
      .ta-self-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin-bottom: 16px; }
      .ta-self-fields label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 700; }
      .ta-self-fields select, .ta-self-fields input { padding: 11px 12px; border-radius: 12px; border: 1px solid var(--line, #30364b); background: var(--bg, #101422); color: inherit; font-size: 14px; }
      .ta-self-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }

      .ta-filters-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 20px; }
      .ta-filter-chip { padding: 9px 16px; border-radius: 999px; border: 1px solid var(--line, #30364b); background: transparent; color: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
      .ta-filter-chip[aria-pressed="true"] { background: #7c3aed; border-color: #7c3aed; color: #fff; }
      .ta-dept-select, .ta-search-input { padding: 9px 14px; border-radius: 12px; border: 1px solid var(--line, #30364b); background: var(--surface, #191e30); color: inherit; font-size: 13px; }
      .ta-search-input { min-width: 200px; flex: 1; max-width: 300px; }

      .ta-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)); gap: 14px; }
      .ta-card { text-align: right; width: 100%; border: 1px solid var(--line, #30364b); background: var(--surface, #191e30); border-radius: 18px; padding: 18px; cursor: pointer; transition: transform .15s, border-color .15s; display: flex; flex-direction: column; gap: 10px; color: inherit; }
      .ta-card:hover { transform: translateY(-2px); border-color: #8b5cf6; }
      .ta-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
      .ta-card-name { font-size: 17px; font-weight: 800; margin: 0; }
      .ta-card-meta { font-size: 13px; color: var(--muted, #adb4cb); display: flex; flex-wrap: wrap; gap: 8px; }
      .ta-card-loc { font-size: 13px; display: flex; align-items: center; gap: 6px; }
      .ta-card-time { font-size: 12px; color: var(--muted, #adb4cb); margin-top: auto; }

      .ta-badge { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 700; white-space: nowrap; }
      .ta-badge-available { background: #10b98124; color: #34d399; border: 1px solid #10b98144; }
      .ta-badge-lecture { background: #3b82f624; color: #60a5fa; border: 1px solid #3b82f644; }
      .ta-badge-lab { background: #06b6d424; color: #22d3ee; border: 1px solid #06b6d444; }
      .ta-badge-break { background: #f59e0b24; color: #fbbf24; border: 1px solid #f59e0b44; }
      .ta-badge-absent { background: #64748b28; color: #cbd5e1; border: 1px solid #64748b44; }
      .ta-badge-leaving { background: #f43f5e24; color: #fb7185; border: 1px solid #f43f5e44; }
      .ta-badge-stale { background: #64748b22; color: #94a3b8; border: 1px dashed #64748b55; }

      .ta-detail-box { display: flex; flex-direction: column; gap: 14px; }
      .ta-detail-row { display: flex; justify-content: space-between; gap: 12px; padding: 10px 14px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid var(--line, #30364b); }
      .ta-detail-row strong { color: var(--muted, #adb4cb); font-size: 13px; }

      .ta-admin-list { display: grid; gap: 12px; margin-top: 16px; }
      .ta-admin-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 16px; border-radius: 16px; border: 1px solid var(--line, #30364b); background: var(--surface, #191e30); }
      .ta-admin-row-info { display: flex; flex-direction: column; gap: 4px; }
      .ta-admin-row-actions { display: flex; flex-wrap: wrap; gap: 8px; }

      #account-ta-strip[hidden] { display: none !important; }
      .account-ta-strip { max-width: 1200px; margin: 16px auto; padding: 14px 22px; border: 1px solid #10b98155; border-radius: 16px; background: var(--surface, #191e30); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

      html[data-theme="light"] .ta-self-card,
      html[data-theme="light"] .ta-card,
      html[data-theme="light"] .ta-dept-select,
      html[data-theme="light"] .ta-search-input,
      html[data-theme="light"] .ta-admin-row,
      html[data-theme="light"] .account-ta-strip { background: #ffffff; border-color: #dbe2ef; color: #17243a; }
      html[data-theme="light"] .ta-self-fields select,
      html[data-theme="light"] .ta-self-fields input { background: #f8fafc; border-color: #cbd5e1; color: #0f172a; }
      html[data-theme="light"] .ta-detail-row { background: #f8fafc; border-color: #e2e8f0; }
      html[data-theme="light"] .ta-badge-available { color: #047857; }
      html[data-theme="light"] .ta-badge-lecture { color: #1d4ed8; }
      html[data-theme="light"] .ta-badge-lab { color: #0e7490; }
      html[data-theme="light"] .ta-badge-break { color: #b45309; }
      html[data-theme="light"] .ta-badge-absent { color: #475569; }
      html[data-theme="light"] .ta-badge-leaving { color: #be123c; }
      html[data-theme="light"] .ta-badge-stale { color: #64748b; }
    `;
    document.head.appendChild(style);
  }

  function ensureSectionMarkup() {
    if ($('ta-tracker')) return;
    const sec = document.createElement('section');
    sec.id = 'ta-tracker';
    sec.className = 'hub-plus ta-tracker-band';
    sec.setAttribute('aria-labelledby', 'ta-tracker-title');
    sec.innerHTML = `
      <div class="ta-tracker-head">
        <div>
          <span class="ta-kicker">تتبع مباشر · يتجدد كل 12 ساعة</span>
          <h2 id="ta-tracker-title">حالة وأماكن المعيدين</h2>
          <p>اعرف المعيد المتاح دلوقتي ومكانه في المدرج أو المعمل أو المكتب قبل ما تتحرك.</p>
        </div>
        <button class="secondary" data-action="ta-refresh"><i class="fa-solid fa-rotate"></i> تحديث القائمة</button>
      </div>

      <section id="ta-self-panel" class="ta-self-card" hidden aria-label="لوحة المعيد السريعة"></section>

      <div class="ta-filters-bar">
        <button class="ta-filter-chip" data-action="ta-filter-all" aria-pressed="true">الكل</button>
        <button class="ta-filter-chip" data-action="ta-filter-available" aria-pressed="false">المتاحين حالياً</button>
        <select id="ta-dept-filter" class="ta-dept-select" aria-label="تصفية حسب القسم">
          <option value="">كل الأقسام</option>
        </select>
        <input id="ta-search-input" class="ta-search-input" type="search" placeholder="ابحث باسم المعيد أو المكان…" aria-label="بحث في المعيدين">
      </div>

      <div id="ta-list-host">
        <p role="status">جاري تحميل قائمة المعيدين…</p>
      </div>
    `;

    const main = $('unihub-main');
    const target = $('managed-events-section');
    if (target && target.parentElement === main) {
      target.after(sec);
    } else if (main) {
      main.appendChild(sec);
    }

    if (!$('account-ta-strip')) {
      const strip = document.createElement('aside');
      strip.id = 'account-ta-strip';
      strip.className = 'account-ta-strip';
      strip.hidden = true;
      const adminStrip = $('account-admin-strip');
      if (adminStrip) adminStrip.after(strip);
    }
  }

  function renderTaStrip() {
    const strip = $('account-ta-strip');
    if (!strip) return;
    const show = !!(authUser && taIsTa && location.hash !== '#admin');
    strip.hidden = !show;
    if (!show) {
      strip.innerHTML = '';
      return;
    }
    strip.innerHTML = `
      <div><strong>حسابك: معيد / هيئة معاونة</strong> · يمكنك تحديث حالتك ومكانك بضغطة واحدة</div>
      <a class="primary" href="#ta-self-panel">تحديث حالتي الآن</a>
    `;
  }

  function renderSelfPanel() {
    const host = $('ta-self-panel');
    if (!host) return;
    const myRow = authUser ? taList.find(t => t.uid === authUser.id) : null;
    const visible = !!(authUser && (taIsTa || myRow));
    host.hidden = !visible;
    if (!visible) {
      host.innerHTML = '';
      return;
    }

    const currentStatus = myRow?.status || taSelectedStatus || 'available';
    taSelectedStatus = currentStatus;

    const currentBranch = myRow?.branch || TA_BRANCHES[0];
    const branchOptions = TA_BRANCHES.includes(currentBranch) ? TA_BRANCHES : [currentBranch, ...TA_BRANCHES];

    const currentLoc = myRow?.location || '';
    const isPresetLoc = !currentLoc || TA_LOCATIONS.includes(currentLoc);

    host.innerHTML = `
      <div class="ta-self-header">
        <div>
          <span class="ta-kicker">لوحة المعيد السريعة (One-Tap)</span>
          <h3>أهلاً ${esc(myRow?.name || me()?.name || 'بك')}</h3>
        </div>
        <div>${myRow ? badgeHtml(myRow) : ''}</div>
      </div>

      <div class="ta-onetap-grid" role="group" aria-label="اختر حالتك الحالية">
        ${TA_STATUSES.map(s => `
          <button type="button" class="ta-tap-btn" data-action="ta-pick-status" data-id="${s.key}" aria-pressed="${taSelectedStatus === s.key}">
            <i class="${s.icon}" aria-hidden="true"></i>
            <span>${esc(s.label)}</span>
          </button>
        `).join('')}
      </div>

      <form id="ta-self-form">
        <div class="ta-self-fields">
          <label>الفرع
            <select name="branch">
              ${branchOptions.map(b => `<option value="${esc(b)}" ${b === currentBranch ? 'selected' : ''}>${esc(b)}</option>`).join('')}
            </select>
          </label>
          <label>المكان (المدرج / المعمل / المكتب)
            <select name="locationSelect" id="ta-location-select">
              <option value="">اختر المكان…</option>
              ${TA_LOCATIONS.map(l => `<option value="${esc(l)}" ${l === currentLoc ? 'selected' : ''}>${esc(l)}</option>`).join('')}
              <option value="__custom__" ${!isPresetLoc ? 'selected' : ''}>أخرى (تحديد يدوي)</option>
            </select>
          </label>
          <label id="ta-custom-location-wrap" ${isPresetLoc ? 'hidden' : ''}>اسم المكان المخصص
            <input name="customLocation" maxlength="160" value="${!isPresetLoc ? esc(currentLoc) : ''}" placeholder="مثال: مكتب 204 أو مدرج أ">
          </label>
          <label>ملاحظة سريعة (اختيارية)
            <input name="note" maxlength="280" value="${esc(myRow?.note || '')}" placeholder="مثلاً: متاح حتى الساعة 2">
          </label>
        </div>
        <div class="ta-self-actions">
          <button type="submit" class="primary" ${taSavingOwn ? 'disabled' : ''}>
            <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
            ${taSavingOwn ? 'جاري الحفظ…' : 'حفظ وتحديث'}
          </button>
          <span class="muted">${myRow?.last_updated ? 'آخر تحديث: ' + esc(relativeTimeAr(myRow.last_updated)) : 'لم يتم التحديث اليوم'}</span>
        </div>
      </form>
    `;

    const locSelect = $('ta-location-select');
    const customWrap = $('ta-custom-location-wrap');
    if (locSelect && customWrap) {
      locSelect.addEventListener('change', () => {
        customWrap.hidden = locSelect.value !== '__custom__';
      });
    }

    const form = $('ta-self-form');
    if (form) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (taSavingOwn || !authClient || !authUser) return;
        const fd = new FormData(form);
        const branch = String(fd.get('branch') || '').trim();
        const selLoc = String(fd.get('locationSelect') || '');
        const location = selLoc === '__custom__' ? String(fd.get('customLocation') || '').trim() : selLoc;
        const note = String(fd.get('note') || '').trim();

        taSavingOwn = true;
        renderSelfPanel();
        try {
          const { error } = await authClient.rpc('unihub_ta_update_own', {
            new_status: taSelectedStatus,
            new_location: location,
            new_branch: branch,
            new_note: note
          });
          if (error) throw error;
          toast('تم تحديث حالتك ومكانك بنجاح.');
          await loadTaList(true);
        } catch {
          toast('تعذر حفظ التحديث. تأكد من الاتصال وحاول مرة تانية.');
        } finally {
          taSavingOwn = false;
          renderSelfPanel();
        }
      });
    }
  }

  function renderDeptFilterOptions() {
    const sel = $('ta-dept-filter');
    if (!sel) return;
    const prev = taFilterDept;
    const depts = [...new Set(taList.map(t => (t.department || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
    sel.innerHTML = '<option value="">كل الأقسام</option>' + depts.map(d => `<option value="${esc(d)}" ${d === prev ? 'selected' : ''}>${esc(d)}</option>`).join('');
  }

  function renderTaList() {
    const host = $('ta-list-host');
    if (!host) return;

    document.querySelector('[data-action="ta-filter-all"]')?.setAttribute('aria-pressed', String(taFilterMode === 'all'));
    document.querySelector('[data-action="ta-filter-available"]')?.setAttribute('aria-pressed', String(taFilterMode === 'available'));

    if (taLoading && !taLoadedOnce) {
      host.innerHTML = '<p role="status">جاري تحميل قائمة المعيدين…</p>';
      return;
    }

    const q = normal(taSearchQuery);
    const filtered = taList.filter(ta => {
      const stale = isStale(ta);
      if (taFilterMode === 'available' && (stale || ta.status !== 'available')) return false;
      if (taFilterDept && (ta.department || '').trim() !== taFilterDept) return false;
      if (q) {
        const hay = `${ta.name} ${ta.department} ${ta.branch} ${stale ? '' : ta.location}`;
        if (!includes(hay, q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      host.innerHTML = empty(
        taList.length ? 'لا توجد نتائج مطابقة' : 'لا يوجد معيدون مسجلون حالياً',
        taList.length ? 'جرّب تغيير الفلتر أو البحث باسم آخر.' : 'سيظهر المعيدون هنا فور إضافتهم من الإدارة أو المشرفين.'
      );
      return;
    }

    host.innerHTML = `<div class="ta-grid">${filtered.map(ta => {
      const stale = isStale(ta);
      return `
        <button type="button" class="ta-card" data-action="ta-open-detail" data-id="${esc(ta.uid)}">
          <div class="ta-card-top">
            <h3 class="ta-card-name">${esc(ta.name)}</h3>
            ${badgeHtml(ta)}
          </div>
          <div class="ta-card-meta">
            ${ta.department ? `<span><i class="fa-solid fa-building-columns" aria-hidden="true"></i> ${esc(ta.department)}</span>` : ''}
            ${ta.branch ? `<span><i class="fa-solid fa-code-branch" aria-hidden="true"></i> ${esc(ta.branch)}</span>` : ''}
          </div>
          <div class="ta-card-loc">
            <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
            <span>${stale ? 'غير محدث اليوم' : esc(ta.location || 'لم يحدد المكان')}</span>
          </div>
          <div class="ta-card-time">
            <i class="fa-regular fa-clock" aria-hidden="true"></i>
            ${ta.last_updated ? esc(relativeTimeAr(ta.last_updated)) : 'لم يحدّث بعد'}
          </div>
        </button>
      `;
    }).join('')}</div>`;
  }

  function openTaDetail(uid) {
    const ta = taList.find(t => t.uid === uid);
    if (!ta) return;
    const stale = isStale(ta);
    const body = `
      <div class="ta-detail-box">
        <div>${badgeHtml(ta)}</div>
        <div class="ta-detail-row"><strong>القسم</strong><span>${esc(ta.department || 'غير محدد')}</span></div>
        <div class="ta-detail-row"><strong>الفرع</strong><span>${esc(ta.branch || 'غير محدد')}</span></div>
        <div class="ta-detail-row"><strong>المكان (المدرج / المعمل)</strong><span>${stale ? 'غير محدث اليوم' : esc(ta.location || 'غير محدد')}</span></div>
        ${!stale && ta.note ? `<div class="ta-detail-row"><strong>ملاحظة</strong><span>${esc(ta.note)}</span></div>` : ''}
        <div class="ta-detail-row"><strong>آخر تحديث</strong><span>${ta.last_updated ? `${esc(relativeTimeAr(ta.last_updated))} (${esc(siteDate(ta.last_updated))})` : 'لم يحدّث بعد'}</span></div>
      </div>
    `;
    openDialog(ta.name, body);
  }

  async function loadTaList(force = false) {
    if (!authClient) return;
    if (taLoading && !force) return;
    const seq = ++taReadSeq;
    taLoading = true;
    try {
      const { data, error } = await authClient.rpc('unihub_ta_list');
      if (error) throw error;
      if (seq !== taReadSeq) return;
      taList = Array.isArray(data) ? data : [];
      taLoadedOnce = true;
      renderDeptFilterOptions();
      renderSelfPanel();
      renderTaList();
    } catch {
      if (seq === taReadSeq && !taLoadedOnce) {
        const host = $('ta-list-host');
        if (host) host.innerHTML = '<p class="error">تعذر تحميل بيانات المعيدين. تأكد من الاتصال وحاول تاني.</p>';
      }
    } finally {
      if (seq === taReadSeq) taLoading = false;
    }
  }

  /* ---- Admin & Supervisor TA Management ---- */
  function canManageTas() {
    return !!(authUser && (adminAllowed || isSiteEditor()));
  }

  function taAdminHost() {
    return isSiteEditor() ? $('staff-panel') : $('site-admin-panel');
  }

  function taAdminError(error) {
    const map = {
      forbidden: 'صلاحيتك لا تسمح بإدارة المعيدين.',
      account_not_found: 'البريد الإلكتروني غير مسجل في UniHub. يجب أن ينشئ المعيد حساباً أولاً.',
      email_not_confirmed: 'صاحب الحساب لازم يؤكد بريده الإلكتروني أولاً.',
      invalid_input: 'راجع الاسم والبيانات المدخلة وحاول مرة تانية.'
    };
    return map[error?.message] || 'تعذر تنفيذ العملية. راجع الاتصال وحاول تاني.';
  }

  async function loadTaAdminPanel() {
    if (!canManageTas() || location.hash !== '#admin') return;
    const host = taAdminHost();
    if (!host) return;
    const seq = ++taAdminSeq;
    const user = authUser.id;
    host.innerHTML = '<p role="status">جاري تحميل قائمة المعيدين…</p>';
    try {
      const { data, error } = await authClient.rpc('unihub_ta_admin_list');
      if (error) throw error;
      if (seq !== taAdminSeq || authUser?.id !== user || !host.isConnected) return;
      taAdminRows = Array.isArray(data) ? data : [];
      renderTaAdminPanel();
    } catch (error) {
      if (seq === taAdminSeq && authUser?.id === user && host.isConnected) {
        host.innerHTML = `<p class="error">${esc(taAdminError(error))}</p>` + button('ta-admin-refresh', 'حاول تاني', '', 'secondary');
      }
    }
  }

  function renderTaAdminPanel() {
    const host = taAdminHost();
    if (!host || !canManageTas()) return;
    host.innerHTML = `
      <div class="site-panel-heading">
        <div>
          <span class="site-kicker">إدارة الهيئة المعاونة</span>
          <h2>إدارة المعيدين وحالاتهم</h2>
          <p>تعيين حسابات المعيدين، تعديل بياناتهم، أو تحديث حالتهم ومكانهم عند الضرورة.</p>
        </div>
        <button class="primary" data-action="ta-admin-add"><i class="fa-solid fa-plus"></i> إضافة / تعيين معيد</button>
      </div>
      <div class="ta-admin-list">
        ${taAdminRows.length ? taAdminRows.map(ta => `
          <article class="ta-admin-row">
            <div class="ta-admin-row-info">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <strong>${esc(ta.name)}</strong>
                ${badgeHtml(ta)}
              </div>
              <small dir="ltr">${esc(ta.email || '')}</small>
              <small>${esc(ta.department || 'بدون قسم')} · ${esc(ta.branch || 'بدون فرع')} · ${esc(ta.location || 'لم يحدد المكان')}</small>
            </div>
            <div class="ta-admin-row-actions">
              <button class="secondary" data-action="ta-admin-edit" data-id="${esc(ta.uid)}">تعديل البيانات / الحالة</button>
              <button class="danger" data-action="ta-admin-remove" data-id="${esc(ta.uid)}">إزالة الصلاحية</button>
            </div>
          </article>
        `).join('') : '<div class="empty"><strong>لا يوجد معيدون بعد</strong>اضغط "إضافة / تعيين معيد" للبدء.</div>'}
      </div>
    `;
  }

  function openTaAdminDialog(uid = '') {
    if (!canManageTas() || taAdminBusy) return;
    const existing = uid ? taAdminRows.find(r => r.uid === uid) : null;
    const branchOpts = existing?.branch && !TA_BRANCHES.includes(existing.branch) ? [existing.branch, ...TA_BRANCHES] : TA_BRANCHES;
    openDialog(existing ? `تعديل بيانات المعيد: ${existing.name}` : 'إضافة / تعيين حساب معيد', `
      <form>
        <label>البريد الإلكتروني المسجل في UniHub
          <input name="email" type="email" required dir="ltr" value="${esc(existing?.email || '')}" ${existing ? 'readonly' : ''} placeholder="ta@example.com">
        </label>
        <label>الاسم
          <input name="name" required maxlength="120" value="${esc(existing?.name || '')}" placeholder="مثال: م. أحمد محمد">
        </label>
        <div class="form-row">
          <label>القسم
            <input name="department" maxlength="120" value="${esc(existing?.department || '')}" placeholder="مثال: نظم المعلومات">
          </label>
          <label>الفرع
            <select name="branch">
              ${branchOpts.map(b => `<option value="${esc(b)}" ${b === (existing?.branch || TA_BRANCHES[0]) ? 'selected' : ''}>${esc(b)}</option>`).join('')}
            </select>
          </label>
        </div>
        <hr style="border-color:var(--line,#30364b);margin:14px 0">
        <p class="form-note">تعديل الحالة والمكان (اختياري — مفيد عند تحديث الحالة نيابة عن المعيد):</p>
        <label>الحالة
          <select name="status">
            <option value="">— الإبقاء على الحالة الحالية —</option>
            ${TA_STATUSES.map(s => `<option value="${s.key}" ${existing?.status === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
        </label>
        <div class="form-row">
          <label>المكان
            <input name="location" maxlength="160" value="${esc(existing?.location || '')}" placeholder="مثال: مدرج 2">
          </label>
          <label>ملاحظة
            <input name="note" maxlength="280" value="${esc(existing?.note || '')}" placeholder="اختياري">
          </label>
        </div>
        ${formEnd(existing ? 'حفظ التعديلات' : 'تعيين كمعيد')}
      </form>
    `, async (values, form) => {
      if (taAdminBusy) return;
      taAdminBusy = true;
      try {
        const statusVal = String(values.get('status') || '').trim();
        const locVal = String(values.get('location') || '').trim();
        const noteVal = String(values.get('note') || '').trim();
        const { error } = await authClient.rpc('unihub_ta_admin_upsert', {
          target_email: String(values.get('email') || '').trim(),
          ta_name: String(values.get('name') || '').trim(),
          ta_department: String(values.get('department') || '').trim(),
          ta_branch: String(values.get('branch') || '').trim(),
          ta_status: statusVal || null,
          ta_location: statusVal ? locVal : null,
          ta_note: statusVal ? noteVal : null
        });
        if (error) throw error;
        closeDialog();
        toast(existing ? 'تم تحديث بيانات المعيد.' : 'تم تعيين المعيد بنجاح.');
        await Promise.all([loadTaAdminPanel(), loadTaList(true)]);
      } catch (err) {
        if (form.isConnected) form.querySelector('.error').textContent = taAdminError(err);
      } finally {
        taAdminBusy = false;
      }
    });
  }

  function removeTaAdmin(uid) {
    const existing = taAdminRows.find(r => r.uid === uid);
    if (!existing || !canManageTas() || taAdminBusy) return;
    confirmDialog('إزالة صلاحية المعيد', `سيتم إزالة "${existing.name}" من قائمة المعيدين وإرجاع حسابه كطالب.`, async () => {
      taAdminBusy = true;
      try {
        const { error } = await authClient.rpc('unihub_ta_admin_remove', { target_uid: uid });
        if (error) throw error;
        closeDialog();
        toast('تمت إزالة صلاحية المعيد.');
        await Promise.all([loadTaAdminPanel(), loadTaList(true)]);
      } catch (err) {
        throw Object.assign(Error(taAdminError(err)), { sharedMessage: true });
      } finally {
        taAdminBusy = false;
      }
    });
  }

  /* ---- Hook into UniHub Navigation, Roles & Admin Panels ---- */
  injectStyles();
  ensureSectionMarkup();

  // Add "المعيدون" to primary navigation
  if (typeof appNavMarkup === 'function') {
    const baseNavMarkup = appNavMarkup;
    window.appNavMarkup = function () {
      return baseNavMarkup().replace(
        '<a href="#teams">الفرق</a>',
        '<a href="#teams">الفرق</a><a href="#ta-tracker">المعيدون</a>'
      );
    };
    for (const nav of [document.querySelector('header nav'), $('mobile-menu')]) {
      if (nav) nav.innerHTML = window.appNavMarkup();
    }
  }

  // Hook refreshAdminRole to detect 'ta' role cleanly without granting admin/editor access
  if (typeof refreshAdminRole === 'function') {
    const baseRefreshRole = refreshAdminRole;
    window.refreshAdminRole = async function () {
      await baseRefreshRole();
      if (!authUser || !authClient) {
        taIsTa = false;
        renderTaStrip();
        renderSelfPanel();
        return;
      }
      try {
        const { data } = await authClient.rpc('unihub_site_role');
        taIsTa = data?.role === 'ta';
      } catch {
        taIsTa = false;
      }
      renderTaStrip();
      renderSelfPanel();
    };
  }

  if (typeof resetAdmin === 'function') {
    const baseReset = resetAdmin;
    window.resetAdmin = function () {
      taIsTa = false;
      taAdminRows = [];
      taAdminSeq++;
      renderTaStrip();
      renderSelfPanel();
      baseReset();
    };
  }

  if (typeof accountDialog === 'function') {
    const baseAccount = accountDialog;
    window.accountDialog = function () {
      baseAccount();
      if (authUser && authReady && taIsTa) {
        const menu = $('modal-body')?.querySelector('.auth-menu');
        if (menu) {
          menu.insertAdjacentHTML('afterbegin', '<p class="form-note">حساب معيد — تحديث سريع للحالة والمكان</p><a class="primary" href="#ta-self-panel" data-action="ta-jump-self">لوحة المعيد السريعة</a>');
        }
      }
    };
  }

  // Hook Admin tabs (Owner)
  if (typeof renderSiteAdmin === 'function') {
    const baseRenderAdmin = renderSiteAdmin;
    window.renderSiteAdmin = function () {
      baseRenderAdmin();
      if (!adminAllowed || !siteAdminData || location.hash !== '#admin') return;
      const nav = document.querySelector('.site-admin-tabs');
      if (nav && !nav.querySelector('[data-action="ta-admin-tab"]')) {
        const btn = document.createElement('button');
        btn.dataset.action = 'ta-admin-tab';
        btn.textContent = 'المعيدون';
        btn.setAttribute('aria-pressed', String(siteAdminTab === 'tas'));
        nav.append(btn);
      }
      if (siteAdminTab === 'tas') loadTaAdminPanel();
    };
  }

  // Hook Staff tabs (Supervisor / Editor)
  if (typeof renderStaffShell === 'function') {
    const baseStaffShell = renderStaffShell;
    window.renderStaffShell = function (force = false) {
      baseStaffShell(force);
      if (!authUser || !isSiteEditor() || location.hash !== '#admin') return;
      const nav = document.querySelector('[data-staff-shell] .site-admin-tabs');
      if (nav && !nav.querySelector('[data-action="ta-staff-tab"]')) {
        const btn = document.createElement('button');
        btn.dataset.action = 'ta-staff-tab';
        btn.textContent = 'المعيدون';
        btn.setAttribute('aria-pressed', String(staffTab === 'tas'));
        nav.append(btn);
      }
    };
  }

  if (typeof loadStaffPanel === 'function') {
    const baseLoadStaff = loadStaffPanel;
    window.loadStaffPanel = async function () {
      if (isSiteEditor() && location.hash === '#admin' && staffTab === 'tas') {
        return loadTaAdminPanel();
      }
      return baseLoadStaff();
    };
  }

  // Filter event listeners
  $('ta-dept-filter')?.addEventListener('change', e => {
    taFilterDept = e.target.value;
    renderTaList();
  });
  $('ta-search-input')?.addEventListener('input', e => {
    taSearchQuery = e.target.value;
    renderTaList();
  });

  // Actions registration
  Object.assign(actions, {
    'ta-refresh': () => loadTaList(true),
    'ta-filter-all': () => { taFilterMode = 'all'; renderTaList(); },
    'ta-filter-available': () => { taFilterMode = 'available'; renderTaList(); },
    'ta-open-detail': id => openTaDetail(id),
    'ta-pick-status': statusKey => {
      taSelectedStatus = statusKey;
      document.querySelectorAll('.ta-tap-btn').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.id === statusKey));
      });
    },
    'ta-jump-self': () => { closeDialog(); },
    'ta-admin-tab': () => {
      if (!adminAllowed) return;
      siteAdminTab = 'tas';
      renderSiteAdmin();
    },
    'ta-staff-tab': () => {
      if (!isSiteEditor()) return;
      staffTab = 'tas';
      renderStaffShell(true);
    },
    'ta-admin-refresh': () => loadTaAdminPanel(),
    'ta-admin-add': () => openTaAdminDialog(''),
    'ta-admin-edit': id => openTaAdminDialog(id),
    'ta-admin-remove': id => removeTaAdmin(id)
  });

  // Initial load & periodic refresh (updates relative times & auto-resets >12h)
  loadTaList(true);
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      loadTaList(true);
    }
  }, 60000);
})();
