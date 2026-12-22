(() => {
  'use strict';

  const DATA = window.EDITABLE_SLIDES_DATA || { styles: [], liveProofIds: [], archetypes: [], layouts: [], notebookUrl: 'https://notebook.google.com/' };
  const STYLES = Array.isArray(DATA.styles) ? DATA.styles : [];
  const ARCHETYPES = Array.isArray(DATA.archetypes) ? DATA.archetypes : [];
  const LAYOUTS = Array.isArray(DATA.layouts) && DATA.layouts.length ? DATA.layouts : ARCHETYPES;

  const STORAGE_LANG_KEY = 'editable_slides_lang';
  const START_STORAGE_LANG_KEY = 'gn_learn_lang';

  const SUPPORTED_LOCALES = [
    { code: 'en', bcp47: 'en', shortCode: 'EN', btnCode: 'EN', nativeName: 'English', dir: 'ltr', fontUrl: '' },
    { code: 'ja', bcp47: 'ja', shortCode: 'JA', btnCode: 'JA', nativeName: '日本語', dir: 'ltr', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&display=swap' },
    { code: 'zh', bcp47: 'zh-Hans', shortCode: 'ZH', btnCode: '中文', nativeName: '简体中文', dir: 'ltr', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap' },
    { code: 'zh-tw', bcp47: 'zh-Hant', shortCode: 'ZH-TW', btnCode: '繁中', nativeName: '繁體中文', dir: 'ltr', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&display=swap' },
    { code: 'tr', bcp47: 'tr', shortCode: 'TR', btnCode: 'TR', nativeName: 'Türkçe', dir: 'ltr', fontUrl: '' },
    { code: 'es', bcp47: 'es', shortCode: 'ES', btnCode: 'ES', nativeName: 'Español', dir: 'ltr', fontUrl: '' },
    { code: 'pt', bcp47: 'pt', shortCode: 'PT', btnCode: 'PT', nativeName: 'Português', dir: 'ltr', fontUrl: '' },
    { code: 'ko', bcp47: 'ko', shortCode: 'KO', btnCode: 'KO', nativeName: '한국어', dir: 'ltr', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&display=swap' },
    { code: 'fr', bcp47: 'fr', shortCode: 'FR', btnCode: 'FR', nativeName: 'Français', dir: 'ltr', fontUrl: '' },
    { code: 'it', bcp47: 'it', shortCode: 'IT', btnCode: 'IT', nativeName: 'Italiano', dir: 'ltr', fontUrl: '' },
    { code: 'vi', bcp47: 'vi', shortCode: 'VI', btnCode: 'VI', nativeName: 'Tiếng Việt', dir: 'ltr', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;600;700&display=swap' },
    { code: 'ar', bcp47: 'ar', shortCode: 'AR', btnCode: 'AR', nativeName: 'العربية', dir: 'rtl', fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700&display=swap' }
  ];

  const LOCALE_BY_CODE = Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l.code, l]));

  const state = {
    lang: 'en',
    locale: null,
    globalProofFilter: 'en',
    filter: 'all',
    archetypeFilter: 'all',
    search: '',
    sort: 'number',
    theme: localStorage.getItem('editable_slides_theme') || 'dark',
    heroStyleNum: null,
    heroLayoutKey: null,
    heroLayoutLocked: false,
    heroLayoutClickCount: 0,
    heroXrayOn: true,
    modalStyleNum: null,
    modalLayoutKey: null,
    modalLayoutClickCount: 0,
    deckMode: 'standard', // 'standard' | 'live'
    slideIndex: 0,
    xrayOn: false,
    selectedBoxIdx: null
  };

  let wfAnimApi = null;
  let smAnimApi = null;
  let userScrolledSinceLangSwitch = false;

  // DOM refs
  const els = {
    langSwitcher: document.getElementById('langSwitcher'),
    langBtn: document.getElementById('langBtn'),
    langBtnCode: document.getElementById('langBtnCode'),
    langMenu: document.getElementById('langMenu'),
    footerLangBadge: document.getElementById('footerLangBadge'),
    navGlobalProofs: document.getElementById('navGlobalProofs'),
    navGlobalProofsCount: document.getElementById('navGlobalProofsCount'),
    globalProofsSection: document.getElementById('global-proofs'),
    globalProofsStatus: document.getElementById('globalProofsStatus'),
    globalProofsPills: document.getElementById('globalProofsPills'),
    globalProofsGrid: document.getElementById('globalProofsGrid'),
    heroArchetypeRail: document.getElementById('heroArchetypeRail'),
    heroMixStatus: document.getElementById('heroMixStatus'),
    heroStageDot: document.getElementById('heroStageDot'),
    heroStageName: document.getElementById('heroStageName'),
    heroStageArch: document.getElementById('heroStageArch'),
    heroPreviewBadge: document.getElementById('heroPreviewBadge'),
    heroStageTopic: document.getElementById('heroStageTopic'),
    heroStageCanvas: document.getElementById('heroStageCanvas'),
    heroStageImg: document.getElementById('heroStageImg'),
    heroLivePreview: document.getElementById('heroLivePreview'),
    heroXrayLayer: document.getElementById('heroXrayLayer'),
    heroXrayBtn: document.getElementById('heroXrayBtn'),
    heroCopyComboBtn: document.getElementById('heroCopyComboBtn'),
    heroCopyComboLbl: document.getElementById('heroCopyComboLbl'),
    heroCopyReqBtn: document.getElementById('heroCopyReqBtn'),
    heroStageStrip: document.getElementById('heroStageStrip'),
    heroStageHint: document.getElementById('heroStageHint'),
    mixProofSection: document.getElementById('mix-proof'),
    mixProofGrid: document.getElementById('mixProofGrid'),
    liveProofGrid: document.getElementById('liveProofGrid'),
    styleGrid: document.getElementById('styleGrid'),
    emptyState: document.getElementById('emptyState'),
    galleryCountText: document.getElementById('galleryCountText'),
    galleryStatusTip: document.getElementById('galleryStatusTip'),
    filterPills: document.getElementById('filterPills'),
    archFilterRow: document.getElementById('archFilterRow'),
    searchInput: document.getElementById('searchInput'),
    searchClearBtn: document.getElementById('searchClearBtn'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    statTotalStyles: document.getElementById('statTotalStyles'),
    statTotalLayouts: document.getElementById('statTotalLayouts'),
    statPptxCount: document.getElementById('statPptxCount'),
    navLiveCount: document.getElementById('navLiveCount'),
    toast: document.getElementById('toast'),
    nextStepBar: document.getElementById('nextStepBar'),
    nextStepMsg: document.getElementById('nextStepMsg'),
    nextStepCloseBtn: document.getElementById('nextStepCloseBtn'),
    nextStepShowHowBtn: document.getElementById('nextStepShowHowBtn'),
    howToSheet: document.getElementById('howToSheet'),
    howSheetTitle: document.getElementById('howSheetTitle'),
    howSheetCloseBtn: document.getElementById('howSheetCloseBtn'),
    howSheetRecopyBtn: document.getElementById('howSheetRecopyBtn'),
    howSheetCopyReqBtn: document.getElementById('howSheetCopyReqBtn'),
    howSheetInspectBtn: document.getElementById('howSheetInspectBtn'),
    copyAgentPromptBtn: document.getElementById('copyAgentPromptBtn'),

    // Modal
    modal: document.getElementById('receiptModal'),
    modalStyleNum: document.getElementById('modalStyleNum'),
    modalStyleName: document.getElementById('modalStyleName'),
    modalArchBadge: document.getElementById('modalArchBadge'),
    modalTopicBadge: document.getElementById('modalTopicBadge'),
    modalNativeBadge: document.getElementById('modalNativeBadge'),
    modalStyleMedium: document.getElementById('modalStyleMedium'),
    modalLiveBadge: document.getElementById('modalLiveBadge'),
    modalPrevStyleBtn: document.getElementById('modalPrevStyleBtn'),
    modalNextStyleBtn: document.getElementById('modalNextStyleBtn'),
    modalCloseBtn: document.getElementById('modalCloseBtn'),
    modalSlideTabs: document.getElementById('modalSlideTabs'),
    modalSlideDots: document.getElementById('modalSlideDots'),
    modalDeckModeSwitch: document.getElementById('modalDeckModeSwitch'),
    xrayToggleBtn: document.getElementById('xrayToggleBtn'),
    slideStage: document.getElementById('slideStage'),
    modalSlideImg: document.getElementById('modalSlideImg'),
    modalLivePreview: document.getElementById('modalLivePreview'),
    modalPreviewPill: document.getElementById('modalPreviewPill'),
    modalPreviewNote: document.getElementById('modalPreviewNote'),
    modalSampleTopicNote: document.getElementById('modalSampleTopicNote'),
    modalLayoutPicker: document.getElementById('modalLayoutPicker'),
    modalLayoutRail: document.getElementById('modalLayoutRail'),
    modalLayoutStatus: document.getElementById('modalLayoutStatus'),
    modalLayoutResetBtn: document.getElementById('modalLayoutResetBtn'),
    modalSecretMenuLink: document.getElementById('modalSecretMenuLink'),
    modalFormatsChips: document.getElementById('modalFormatsChips'),
    xrayLayer: document.getElementById('xrayLayer'),
    xrayInspector: document.getElementById('xrayInspector'),
    slidePrevBtn: document.getElementById('slidePrevBtn'),
    slideNextBtn: document.getElementById('slideNextBtn'),
    notesPanelHeading: document.getElementById('notesPanelHeading'),
    modalSpeakerNotes: document.getElementById('modalSpeakerNotes'),
    mobileCopyStyleBtn: document.getElementById('mobileCopyStyleBtn'),
    mobileCopyPromptBtn: document.getElementById('mobileCopyPromptBtn'),
    mobileDownloadStyleBtn: document.getElementById('mobileDownloadStyleBtn'),
    mobileLiveSlidesBtn: document.getElementById('mobileLiveSlidesBtn'),
    modalCopyStyleBtn: document.getElementById('modalCopyStyleBtn'),
    modalDownloadStyleBtn: document.getElementById('modalDownloadStyleBtn'),
    modalCopyPromptBtn: document.getElementById('modalCopyPromptBtn'),
    modalDownloadPptxBtn: document.getElementById('modalDownloadPptxBtn'),
    modalLiveSlidesBtn: document.getElementById('modalLiveSlidesBtn'),
    modalCopyTipNote: document.getElementById('modalCopyTipNote'),
    wfCopyReqBtn: document.getElementById('wfCopyReqBtn'),
    modalReceiptList: document.getElementById('modalReceiptList'),
    modalPaletteRow: document.getElementById('modalPaletteRow'),
    modalFontsGrid: document.getElementById('modalFontsGrid'),
    modalPromptText: document.getElementById('modalPromptText'),
    modalPromptBoxCopyBtn: document.getElementById('modalPromptBoxCopyBtn'),
    modalGuideHeading: document.getElementById('modalGuideHeading'),
    mgStage: document.getElementById('mgStage'),
    mgCounter: document.getElementById('mgCounter'),
    mgPauseBtn: document.getElementById('mgPauseBtn'),
    mgStyleFile: document.getElementById('mgStyleFile'),
    mgDoneTxt: document.getElementById('mgDoneTxt'),
    mgDeckFile: document.getElementById('mgDeckFile'),
    mgStudioFile: document.getElementById('mgStudioFile'),
    mgGsTitle: document.getElementById('mgGsTitle'),
    mgSlideImg: document.getElementById('mgSlideImg')
  };

  /* ==========================================================================
     12-LANGUAGE I18N ENGINE + SCROLL ANCHOR PRESERVATION + GLOBAL PROOFS
     ========================================================================== */
  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function mergeWithFallback(target, fallback) {
    if (target === undefined || target === null) return fallback;
    if (Array.isArray(fallback)) {
      return Array.isArray(target) && target.length ? target : fallback;
    }
    if (typeof fallback === 'object' && fallback !== null) {
      if (typeof target !== 'object' || Array.isArray(target)) return fallback;
      const out = {};
      for (const k of Object.keys(fallback)) {
        out[k] = mergeWithFallback(target[k], fallback[k]);
      }
      for (const tk of Object.keys(target)) {
        if (!(tk in out)) out[tk] = target[tk];
      }
      return out;
    }
    return target;
  }

  function getBaseEnglish() {
    return (window.EDITABLE_SLIDES_I18N && window.EDITABLE_SLIDES_I18N.en) || {};
  }

  function getNestedVal(obj, path) {
    if (!obj || !path) return undefined;
    const parts = String(path).split('.');
    let cur = obj;
    for (const p of parts) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[p];
    }
    return cur;
  }

  function formatTemplate(str, vars) {
    if (!vars) return String(str ?? '');
    return String(str ?? '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
      vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''
    );
  }

  function t(path, vars) {
    const val = getNestedVal(state.locale, path);
    const resolved = val !== undefined && val !== null ? val : getNestedVal(getBaseEnglish(), path);
    if (resolved === undefined || resolved === null) return '';
    return typeof resolved === 'string' ? formatTemplate(resolved, vars) : resolved;
  }

  function tLayout(layoutOrKey) {
    const key = typeof layoutOrKey === 'string' ? layoutOrKey : layoutOrKey?.key;
    const base = typeof layoutOrKey === 'object' && layoutOrKey ? layoutOrKey : getLayoutByKey(key);
    const dict = key ? getNestedVal(state.locale, `layouts.${key}`) : null;
    return {
      label: (dict && dict.label) || (base && (base.label || base.shortLabel)) || '',
      tagline: (dict && dict.tagline) || (base && base.tagline) || ''
    };
  }

  function tTopic(topicEn) {
    if (!topicEn) return '';
    const map = state.locale && state.locale.topics;
    return (map && map[topicEn]) || topicEn;
  }

  function tFamily(familyKey, fallback = '') {
    return t(`gallery.filters.${familyKey}`) || fallback;
  }

  function getUniversalRequest() {
    return t('universalRequest') || DATA.universalRequest || 'Make a 5-slide editable PowerPoint (.pptx) presentation from my checked sources using the Editable Slides blueprint in my checked style file.';
  }

  function getModalRequest(style) {
    const base = getUniversalRequest();
    if (state.deckMode === 'live' && style && style.liveDeck) {
      const cnt = (style.liveDeck.receipt && style.liveDeck.receipt.slides) || style.liveDeck.slideCount || (style.liveDeck.slides && style.liveDeck.slides.length) || 5;
      if (cnt >= 5) {
        return base.replace(/3(?=\s*[-\u2011]?\s*(?:slide|枚|页|頁|diapositiva|شرائح|diapositive|슬라이드|slayt|trang))/i, String(cnt));
      }
    }
    return base;
  }

  function tSlideLabel(rawLabel, idx) {
    const raw = String(rawLabel || '').trim();
    const low = raw.toLowerCase();
    const n = idx + 1;
    let role = '';
    if (low.includes('cover')) role = t('modal.slideLabels.cover');
    else if (low.includes('table')) role = t('modal.slideLabels.table');
    else if (low.includes('takeaway')) role = t('modal.slideLabels.takeaways');
    else if (low.includes('pillar')) role = t('modal.slideLabels.pillars');
    else if (low.includes('number')) role = t('modal.slideLabels.numbers');
    else if (low.includes('habit')) role = t('modal.slideLabels.habits');
    if (role) return `${n}. ${role}`;
    return raw ? raw.replace(/^Slide\s+(\d+):\s*/i, '$1. ') : t('modal.slideLabels.slidePrefix', { n });
  }

  function normalizeLangCode(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw.trim().toLowerCase().replace(/_/g, '-');
    if (clean === 'zh-tw' || clean === 'zh-hant' || clean === 'zh-hk' || clean === 'zh-mo' || clean.startsWith('zh-hant-')) {
      return 'zh-tw';
    }
    if (LOCALE_BY_CODE[clean]) return clean;
    const primary = clean.split('-')[0];
    if (LOCALE_BY_CODE[primary]) return primary;
    return null;
  }

  function resolveInitialLocale() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const fromUrl = normalizeLangCode(params.get('lang'));
      if (fromUrl) {
        safeStorageSet(STORAGE_LANG_KEY, fromUrl);
        return fromUrl;
      }
    } catch (_) {}
    const stored = normalizeLangCode(safeStorageGet(STORAGE_LANG_KEY) || safeStorageGet(START_STORAGE_LANG_KEY));
    if (stored) return stored;
    const navLangs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    for (const nl of navLangs) {
      const m = normalizeLangCode(nl);
      if (m) return m;
    }
    return 'en';
  }

  function ensureLocaleFont(code) {
    const meta = LOCALE_BY_CODE[code];
    if (!meta || !meta.fontUrl) return;
    const id = `font-locale-${code}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = meta.fontUrl;
    document.head.appendChild(link);
  }

  const LANG_COMBOS_MANIFEST_SRC = {
    ja: './combos_manifest_ja.js'
  };
  const langCombosPromises = new Map();

  function loadLocaleScript(code) {
    return new Promise((resolve) => {
      window.EDITABLE_SLIDES_I18N = window.EDITABLE_SLIDES_I18N || {};
      if (window.EDITABLE_SLIDES_I18N[code]) {
        resolve({ code, loaded: true });
        return;
      }
      const script = document.createElement('script');
      script.src = `./i18n/${code}.js`;
      script.async = true;
      script.onload = () => {
        resolve({ code, loaded: Boolean(window.EDITABLE_SLIDES_I18N && window.EDITABLE_SLIDES_I18N[code]) });
      };
      script.onerror = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        resolve({ code, loaded: false });
      };
      document.head.appendChild(script);
    });
  }

  function ensureLangCombosLoaded(lang) {
    const code = normalizeLangCode(lang) || lang;
    const src = code && LANG_COMBOS_MANIFEST_SRC[code];
    if (!src) return Promise.resolve(false);
    if (window.EDITABLE_SLIDES_COMBOS_BY_LANG && window.EDITABLE_SLIDES_COMBOS_BY_LANG[code]) {
      return Promise.resolve(true);
    }
    if (langCombosPromises.has(code)) {
      return langCombosPromises.get(code);
    }
    const gpStore = getGlobalProofsStore();
    const ver = encodeURIComponent(String((gpStore && gpStore.generatedAt) || '1'));
    const promise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = `${src}?v=${ver}`;
      script.async = true;
      script.onload = () => {
        const ok = Boolean(window.EDITABLE_SLIDES_COMBOS_BY_LANG && window.EDITABLE_SLIDES_COMBOS_BY_LANG[code]);
        if (!ok) langCombosPromises.delete(code);
        resolve(ok);
      };
      script.onerror = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        langCombosPromises.delete(code);
        resolve(false);
      };
      document.head.appendChild(script);
    });
    langCombosPromises.set(code, promise);
    return promise;
  }

  function syncUrlLanguage(code, explicitSwitch) {
    try {
      const url = new URL(window.location.href);
      if (code === 'en' && !explicitSwitch && !url.searchParams.has('lang')) return;
      url.searchParams.set('lang', code);
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (_) {}
  }

  function captureScrollAnchor() {
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollY < 40) return { topOfPage: true, scrollY: 0 };
    const candidates = document.querySelectorAll(
      '#styleGrid .style-card[data-style-num], #globalProofsGrid .global-proof-card[data-gp-id], #liveProofGrid .live-card[data-style-num], #controlsBar, #make-your-own, #how-it-works, #live-proof, #mix-proof, #gallery, #global-proofs, #hero, #footer'
    );
    const headerBottom = 64;
    const targetY = 96;
    let best = null;
    let bestScore = Infinity;
    for (const node of candidates) {
      if (node.hidden) continue;
      const rect = node.getBoundingClientRect();
      if (rect.height < 20) continue;
      let selector = '';
      if (node.id) selector = `#${node.id}`;
      else if (node.classList.contains('style-card') && node.dataset.styleNum) selector = `#styleGrid .style-card[data-style-num="${node.dataset.styleNum}"]`;
      else if (node.classList.contains('global-proof-card') && node.dataset.gpId) selector = `#globalProofsGrid .global-proof-card[data-gp-id="${node.dataset.gpId}"]`;
      else if (node.classList.contains('live-card') && node.dataset.styleNum) selector = `#liveProofGrid .live-card[data-style-num="${node.dataset.styleNum}"]`;
      if (!selector) continue;
      // Strongly prefer elements whose top edge is actually visible in the upper viewport band
      const topVisible = rect.top >= headerBottom - 12 && rect.top <= 360;
      const straddles = rect.top < headerBottom - 12 && rect.bottom >= targetY + 80;
      const dist = Math.abs(rect.top - targetY);
      const score = dist - (topVisible ? 600 : 0) - (straddles ? 260 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { selector, top: rect.top, scrollY };
      }
    }
    return best || { selector: null, top: 0, scrollY };
  }

  function restoreScrollAnchor(anchor) {
    if (!anchor) return;
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    if (anchor.topOfPage) {
      window.scrollTo(0, 0);
    } else if (anchor.selector) {
      const node = document.querySelector(anchor.selector);
      if (node && !node.hidden) {
        const delta = node.getBoundingClientRect().top - anchor.top;
        if (Math.abs(delta) > 0.5) {
          window.scrollBy(0, delta);
        }
      } else {
        window.scrollTo(0, anchor.scrollY || 0);
      }
    } else {
      window.scrollTo(0, anchor.scrollY || 0);
    }
    html.style.scrollBehavior = prevBehavior;
  }

  function renderLanguageMenu() {
    if (!els.langMenu) return;
    const currentMeta = LOCALE_BY_CODE[state.lang] || SUPPORTED_LOCALES[0];
    if (els.langBtnCode) els.langBtnCode.textContent = currentMeta.btnCode || currentMeta.shortCode;
    if (els.footerLangBadge) els.footerLangBadge.textContent = `${currentMeta.shortCode} · ${currentMeta.nativeName}`;

    els.langMenu.innerHTML = SUPPORTED_LOCALES.map((item) => {
      const active = item.code === state.lang;
      const dirAttr = item.dir === 'rtl' ? ' dir="rtl"' : '';
      return `
        <button class="lang-option${active ? ' is-active' : ''}" type="button" role="menuitemradio" aria-checked="${active ? 'true' : 'false'}" data-lang="${escapeHtml(item.code)}" dir="ltr">
          <span class="lang-option__name"${dirAttr}>${escapeHtml(item.nativeName)}</span>
          <span class="lang-option__meta">
            <span class="lang-option__code mono">${escapeHtml(item.shortCode)}</span>
            <svg class="ico lang-option__check" aria-hidden="true"><use href="#i-check" /></svg>
          </span>
        </button>
      `;
    }).join('');
  }

  function closeLangMenu(restoreFocus = false) {
    if (!els.langMenu || !els.langBtn) return;
    els.langMenu.hidden = true;
    els.langBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      try { els.langBtn.focus({ preventScroll: true }); } catch (_) { els.langBtn.focus(); }
    }
  }

  function toggleLangMenu() {
    if (!els.langMenu || !els.langBtn) return;
    const opening = els.langMenu.hidden;
    els.langMenu.hidden = !opening;
    els.langBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) {
      const activeOpt = els.langMenu.querySelector('.lang-option.is-active') || els.langMenu.querySelector('.lang-option');
      if (activeOpt) {
        try { activeOpt.focus({ preventScroll: true }); } catch (_) { activeOpt.focus(); }
      }
    }
  }

  function applyStaticI18n() {
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      const val = t(key);
      if (typeof val === 'string' && val) {
        node.textContent = val;
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const val = t(node.getAttribute('data-i18n-placeholder'));
      if (typeof val === 'string' && val) node.setAttribute('placeholder', val);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      const val = t(node.getAttribute('data-i18n-aria'));
      if (typeof val === 'string' && val) node.setAttribute('aria-label', val);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      const val = t(node.getAttribute('data-i18n-title'));
      if (typeof val === 'string' && val) node.setAttribute('title', val);
    });
    if (els.modalFormatsChips) {
      const chips = t('modal.sideFormatsChips');
      if (Array.isArray(chips) && chips.length) {
        els.modalFormatsChips.innerHTML = chips.map((c) => `<span>${escapeHtml(c)}</span>`).join('');
      }
    }
  }

  function getGlobalProofsStore() {
    return window.EDITABLE_SLIDES_I18N_PROOFS || { proofs: [], byLangStyle: {} };
  }

  function derivePptxUrl(slidesUrl, explicitPptx) {
    if (explicitPptx) return explicitPptx;
    const m = slidesUrl && String(slidesUrl).match(/\/d\/([a-zA-Z0-9_-]+)/);
    return m ? `https://docs.google.com/presentation/d/${m[1]}/export/pptx` : '';
  }

  function normalizeProofEntry(raw, fallbackLang = '', fallbackNum = '') {
    if (!raw || typeof raw !== 'object') return null;
    const lang = normalizeLangCode(raw.lang || fallbackLang) || raw.lang || fallbackLang || '';
    const styleNum = String(raw.styleNum || raw.style_num || fallbackNum || '').padStart(2, '0');
    const styleObj = styleNum ? getStyleByNum(styleNum) : null;
    const layoutKey = raw.layoutKey || raw.layout_key || (styleObj && styleObj.archetype) || '';
    const layoutObj = getLayoutByKey(layoutKey) || getLayoutBySlug(raw.layoutSlug || raw.layout_slug);
    const slidesUrl = raw.slidesUrl || raw.slides_url || raw.googleSlidesUrl || raw.google_slides_url || '';
    const rawSlides = Array.isArray(raw.slides) ? raw.slides : [];
    let slides = rawSlides;
    if (!slides.length && (raw.s1_webp || raw.s1Webp || raw.coverImg || raw.cover_img)) {
      const s1 = raw.s1_webp || raw.s1Webp || raw.coverImg || raw.cover_img;
      const s2 = raw.s2_webp || raw.s2Webp || '';
      const s3 = raw.s3_webp || raw.s3Webp || '';
      const rawBoxes = Array.isArray(raw.boxes) ? raw.boxes : [];
      const rawNotes = Array.isArray(raw.notes) ? raw.notes : [];
      slides = [s1, s2, s3]
        .map((img, i) => (img ? { index: i + 1, img, boxes: rawBoxes[i] || [], notes: rawNotes[i] || '' } : null))
        .filter(Boolean);
    }
    const coverImg = raw.coverImg || raw.cover_img || raw.s1_webp || raw.s1Webp || (slides[0] && slides[0].img) || '';
    const locMeta = LOCALE_BY_CODE[lang];
    return {
      id: raw.id || `gp_${lang}_${styleNum}_${layoutObj?.slug || 'default'}`,
      lang,
      langLabel: raw.langLabel || raw.lang_label || (locMeta && locMeta.nativeName) || lang.toUpperCase(),
      styleNum,
      styleName: raw.styleName || raw.style_name || (styleObj && styleObj.name) || `#${styleNum}`,
      layoutKey: (layoutObj && layoutObj.key) || layoutKey,
      layoutLabel: raw.layoutLabel || raw.layout_label || (layoutObj && layoutObj.label) || '',
      topicNative: raw.topicNative || raw.topic_native || raw.topic || '',
      topicEn: raw.topicEn || raw.topic_en || '',
      coverImg,
      slidesUrl,
      pptxUrl: derivePptxUrl(slidesUrl, raw.pptxUrl || raw.pptx_url),
      slides,
      counts: raw.counts || raw.receipt || null
    };
  }

  function getNativeStyleDeck(style, lang = state.lang) {
    if (!style || !lang || lang === 'en') return null;
    const store = getGlobalProofsStore();
    const langMap = store.byLangStyle && (store.byLangStyle[lang] || store.byLangStyle[lang.toLowerCase()]);
    if (langMap) {
      const direct = langMap[style.num] || langMap[String(Number(style.num))];
      if (direct) {
        const norm = normalizeProofEntry(direct, lang, style.num);
        if (norm && (norm.slides.length || norm.coverImg)) return norm;
      }
    }
    const proofs = Array.isArray(store.proofs) ? store.proofs : [];
    for (const p of proofs) {
      const norm = normalizeProofEntry(p);
      if (norm && norm.lang === lang && norm.styleNum === style.num && (!norm.layoutKey || norm.layoutKey === style.archetype)) {
        if (norm.slides.length || norm.coverImg) return norm;
      }
    }
    return null;
  }

  function buildEnglishSpotlightProofs() {
    const picks = ['32', '01', '07'];
    const out = [];
    for (const num of picks) {
      const style = STYLES.find((s) => s.num === num);
      if (!style) continue;
      const layoutKey = style.archetype || '';
      const combo = getRealCombo(style, layoutKey, 'en');
      const slides = (combo && Array.isArray(combo.slides) && combo.slides.length) ? combo.slides : (style.slides || []);
      const coverImg = (slides[0] && slides[0].img) || style.thumb || '';
      const slidesUrl = (combo && combo.slidesUrl) || style.googleSlidesUrl || '';
      const topicEn = (combo && combo.topic) || style.topic || '';
      if (!coverImg && !slidesUrl) continue;
      out.push({
        id: `en_${num}`,
        lang: 'en',
        langLabel: 'English',
        styleNum: num,
        styleName: style.name,
        layoutKey,
        layoutLabel: style.archetypeLabel || '',
        topicNative: topicEn,
        topicEn,
        coverImg,
        slidesUrl,
        pptxUrl: derivePptxUrl(slidesUrl, style.pptxUrl || ''),
        slides,
        counts: (combo && combo.counts) || style.counts || null
      });
    }
    return out;
  }

  function renderGlobalProofsSection() {
    if (!els.globalProofsSection || !els.globalProofsGrid) return;
    const store = getGlobalProofsStore();
    const rawProofs = Array.isArray(store.proofs) ? store.proofs : [];
    const globalProofs = rawProofs.map((p) => normalizeProofEntry(p)).filter((p) => p && (p.coverImg || p.slidesUrl));
    const englishProofs = buildEnglishSpotlightProofs();
    const proofs = [...englishProofs, ...globalProofs];

    if (!globalProofs.length) {
      els.globalProofsSection.hidden = true;
      if (els.navGlobalProofs) els.navGlobalProofs.hidden = true;
      return;
    }

    els.globalProofsSection.hidden = false;
    if (els.navGlobalProofs) els.navGlobalProofs.hidden = false;

    // Count languages in proofs (preserving SUPPORTED_LOCALES order, English first!)
    const langCounts = new Map();
    const langLabels = new Map();
    for (const p of proofs) {
      langCounts.set(p.lang, (langCounts.get(p.lang) || 0) + 1);
      if (!langLabels.has(p.lang)) langLabels.set(p.lang, p.langLabel);
    }
    const orderedLangs = [
      ...SUPPORTED_LOCALES.map((l) => l.code).filter((c) => langCounts.has(c)),
      ...[...langCounts.keys()].filter((c) => !LOCALE_BY_CODE[c])
    ];

    if (els.navGlobalProofsCount) els.navGlobalProofsCount.textContent = String(orderedLangs.length);

    if (state.globalProofFilter !== 'all' && !langCounts.has(state.globalProofFilter)) {
      state.globalProofFilter = langCounts.has(state.lang) ? state.lang : (langCounts.has('en') ? 'en' : 'all');
    }

    if (els.globalProofsPills) {
      const pills = [];
      for (const lc of orderedLangs) {
        const isAct = state.globalProofFilter === lc ? ' is-active' : '';
        const lbl = langLabels.get(lc) || lc.toUpperCase();
        pills.push(
          `<button class="gp-pill${isAct}" type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" data-gp-filter="${escapeHtml(lc)}">${escapeHtml(lbl)} <span class="gp-pill__count mono">${langCounts.get(lc)}</span></button>`
        );
      }
      const allActive = state.globalProofFilter === 'all' ? ' is-active' : '';
      pills.push(
        `<button class="gp-pill${allActive}" type="button" role="tab" aria-selected="${allActive ? 'true' : 'false'}" data-gp-filter="all">${escapeHtml(t('globalProofs.allLangs'))} <span class="gp-pill__count mono">${proofs.length}</span></button>`
      );
      els.globalProofsPills.innerHTML = pills.join('');
      const actGpPill = els.globalProofsPills.querySelector('.gp-pill.is-active');
      if (actGpPill) {
        centerChildHorizontally(els.globalProofsPills, actGpPill);
      }
    }

    // Filter + automatically prioritize active site language proofs when viewing All Languages
    let visible = state.globalProofFilter === 'all'
      ? [...proofs]
      : proofs.filter((p) => p.lang === state.globalProofFilter);

    const hasActiveLangMatch = visible.some((p) => p.lang === state.lang);
    if (hasActiveLangMatch && state.globalProofFilter === 'all') {
      visible.sort((a, b) => {
        const aMatch = a.lang === state.lang ? 0 : 1;
        const bMatch = b.lang === state.lang ? 0 : 1;
        return aMatch - bMatch;
      });
    }

    if (els.globalProofsStatus) {
      if (state.globalProofFilter === 'all' && state.lang !== 'en' && hasActiveLangMatch) {
        const meta = LOCALE_BY_CODE[state.lang];
        els.globalProofsStatus.textContent = t('globalProofs.showingFirst', { lang: (meta && meta.nativeName) || state.lang });
        els.globalProofsStatus.hidden = false;
      } else {
        els.globalProofsStatus.hidden = true;
      }
    }

    els.globalProofsGrid.innerHTML = visible.map((p) => {
      const isMatch = p.lang === state.lang;
      const layoutInfo = tLayout(p.layoutKey);
      const layoutTxt = layoutInfo.label || p.layoutLabel;
      const titleDir = p.lang === 'ar' ? ' dir="rtl"' : '';
      const matchBadge = isMatch
        ? `<span class="global-proof-card__match-chip">${escapeHtml(t('globalProofs.yourLangBadge'))}</span>`
        : '';
      const openSlidesBtn = p.slidesUrl
        ? `<a class="card-btn card-btn--live" href="${escapeHtml(p.slidesUrl)}" target="_blank" rel="noopener noreferrer">
             <svg class="ico" aria-hidden="true"><use href="#i-slides" /></svg>
             <span>${escapeHtml(t('globalProofs.openSlides'))}</span>
             <svg class="ico ico--arrow" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
           </a>`
        : '';
      const copyStyleBtn = p.styleNum
        ? `<button class="card-btn" type="button" data-copy-combo-style="${escapeHtml(p.styleNum)}" data-copy-combo-layout="${escapeHtml(p.layoutKey)}">
             <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
             <span>${escapeHtml(t('globalProofs.copyStyle'))}</span>
           </button>`
        : '';
      const mediaAction = p.styleNum
        ? `data-open-style="${escapeHtml(p.styleNum)}" data-open-layout="${escapeHtml(p.layoutKey)}" role="button" tabindex="0"`
        : '';
      return `
        <article class="global-proof-card${isMatch ? ' is-active-lang' : ''}" data-gp-id="${escapeHtml(p.id)}" data-gp-lang="${escapeHtml(p.lang)}">
          <div class="global-proof-card__media" ${mediaAction}>
            <img src="${escapeHtml(p.coverImg)}" alt="${escapeHtml(p.topicNative || p.styleName)} (${escapeHtml(p.langLabel)})" loading="lazy" />
            <span class="global-proof-card__lang-chip">${escapeHtml(p.langLabel)}</span>
            ${matchBadge}
          </div>
          <div class="global-proof-card__body">
            <div class="global-proof-card__top">
              <span class="mini-badge mini-badge--arch">${escapeHtml(layoutTxt)}</span>
              <span class="live-card__num mono">#${escapeHtml(p.styleNum)}</span>
            </div>
            <h3 class="global-proof-card__title"${titleDir}>${escapeHtml(p.topicNative || p.styleName)}</h3>
            <p class="global-proof-card__meta">${escapeHtml(p.styleName)}${layoutTxt ? ` · ${escapeHtml(layoutTxt)}` : ''}</p>
            <div class="global-proof-card__actions">
              ${openSlidesBtn}
              ${copyStyleBtn}
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderAllForLocale() {
    renderLanguageMenu();
    applyStaticI18n();
    updateCounts();
    renderArchetypeFilters();
    renderHeroStage();
    renderGlobalProofsSection();
    renderMixProofStrip();
    renderLiveProofStrip();
    renderStyleGrid();
    if (wfAnimApi) wfAnimApi.applyLocale();
    if (smAnimApi) smAnimApi.applyLocale();
    if (state.modalStyleNum && els.modal && !els.modal.hidden) {
      renderModal();
    }
  }

  function setLanguage(code, options = {}) {
    const targetCode = normalizeLangCode(code) || 'en';
    const savedAnchor = options.explicit ? captureScrollAnchor() : null;
    userScrolledSinceLangSwitch = false;

    return Promise.all([
      loadLocaleScript(targetCode),
      ensureLangCombosLoaded(targetCode)
    ]).then(([result]) => {
      const effectiveCode = result.loaded ? targetCode : 'en';
      const effectiveMeta = LOCALE_BY_CODE[effectiveCode] || SUPPORTED_LOCALES[0];
      const baseEn = getBaseEnglish();
      const rawDict = (window.EDITABLE_SLIDES_I18N && window.EDITABLE_SLIDES_I18N[effectiveCode]) || baseEn;
      const merged = effectiveCode === 'en' ? baseEn : mergeWithFallback(rawDict, baseEn);

      state.lang = effectiveCode;
      state.locale = merged;
      state.globalProofFilter = effectiveCode;

      safeStorageSet(STORAGE_LANG_KEY, effectiveCode);
      if (options.updateUrl !== false) {
        syncUrlLanguage(effectiveCode, Boolean(options.explicit));
      }

      const dir = (merged.meta && merged.meta.dir) || effectiveMeta.dir || 'ltr';
      document.documentElement.setAttribute('lang', effectiveMeta.bcp47 || effectiveCode);
      document.documentElement.setAttribute('dir', dir);
      ensureLocaleFont(effectiveCode);

      if (merged.meta && merged.meta.pageTitle) document.title = merged.meta.pageTitle;
      const descMeta = document.querySelector('meta[name="description"]');
      if (descMeta && merged.meta && merged.meta.pageDescription) {
        descMeta.setAttribute('content', merged.meta.pageDescription);
      }

      renderAllForLocale();

      if (savedAnchor) {
        restoreScrollAnchor(savedAnchor);
        window.requestAnimationFrame(() => {
          if (!userScrolledSinceLangSwitch) restoreScrollAnchor(savedAnchor);
          window.requestAnimationFrame(() => {
            if (!userScrolledSinceLangSwitch) restoreScrollAnchor(savedAnchor);
          });
        });
        setTimeout(() => {
          if (!userScrolledSinceLangSwitch) restoreScrollAnchor(savedAnchor);
        }, 180);
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(() => {
            if (!userScrolledSinceLangSwitch) restoreScrollAnchor(savedAnchor);
          });
        }
      }

      try {
        window.dispatchEvent(new CustomEvent('es:langchange', { detail: { code: effectiveCode, dir } }));
      } catch (_) {}
    });
  }

  let mgStep = 0;
  let mgPaused = false;
  let mgTimer = null;

  let toastTimer = null;
  let nextBarTimer = null;
  let lastCopiedStyleNum = null;
  let lastCopiedLayoutKey = null;
  const styleTextCache = new Map();

  function hideNextStepBar() {
    clearTimeout(nextBarTimer);
    if (els.nextStepBar) els.nextStepBar.hidden = true;
  }

  function closeHowSheet() {
    if (els.howToSheet) els.howToSheet.hidden = true;
  }

  function openHowSheet() {
    if (!els.howToSheet) return;
    hideNextStepBar();
    const style = lastCopiedStyleNum ? getStyleByNum(lastCopiedStyleNum) : null;
    if (els.howSheetTitle) {
      els.howSheetTitle.textContent = style
        ? t('howSheet.titleWithStyle', { num: style.num, name: style.name })
        : t('howSheet.titleDefault');
    }
    if (els.howSheetCopyReqBtn) {
      resetCopyBtn(els.howSheetCopyReqBtn);
      const sp = els.howSheetCopyReqBtn.querySelector('span');
      if (sp) {
        const lbl = t('toasts.barCopySentence') || 'Copy the sentence';
        els.howSheetCopyReqBtn.dataset.origLabel = lbl;
        sp.textContent = lbl;
      }
    }
    if (els.howSheetRecopyBtn) {
      els.howSheetRecopyBtn.hidden = !style;
      els.howSheetRecopyBtn.textContent = t('howSheet.recopyStyle') || 'Copy style again';
    }
    if (els.howSheetInspectBtn) {
      els.howSheetInspectBtn.hidden = !style || !els.modal?.hidden;
    }
    els.howToSheet.hidden = false;
  }

  function showNextStepBar(msg, styleObj = null, layoutKey = null, duration = 9000) {
    if (styleObj) {
      lastCopiedStyleNum = styleObj.num;
      lastCopiedLayoutKey = layoutKey || styleObj.archetype || null;
    }
    // Never pop the bottom pill on top of an already-open style modal (steps 1-2-3 are right there)
    if (els.modal && !els.modal.hidden) {
      hideNextStepBar();
      return;
    }
    if (!els.nextStepBar || !els.nextStepMsg) {
      showToast(msg, 3600);
      return;
    }
    hideToast();
    const shortMsg = styleObj
      ? (t('toasts.copiedShortStyle', { num: styleObj.num }) || '✓ Style copied!')
      : (t('toasts.copiedShortPill') || '✓ Style copied!');
    els.nextStepMsg.textContent = shortMsg;
    els.nextStepBar.hidden = false;
    clearTimeout(nextBarTimer);
    nextBarTimer = setTimeout(() => {
      hideNextStepBar();
    }, duration);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    if (els.toast) els.toast.hidden = true;
  }

  function showToast(msg, duration = 2600) {
    if (!els.toast) return;
    hideNextStepBar();
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  function resetCopyBtn(b) {
    if (!b) return;
    b.classList.remove('is-copied');
    const sp = b.querySelector('span');
    if (sp && b.dataset.origLabel) sp.textContent = b.dataset.origLabel;
  }

  function fetchStyleText(style) {
    if (!style || !style.styleFileUrl) return Promise.resolve('');
    const key = style.num;
    if (styleTextCache.has(key)) return Promise.resolve(styleTextCache.get(key));
    return fetch(style.styleFileUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        styleTextCache.set(key, txt);
        return txt;
      });
  }

  function markCopiedButton(btn, persist = false) {
    if (!btn) return;
    const labelEl = btn.querySelector('span');
    if (labelEl && !btn.dataset.origLabel) {
      btn.dataset.origLabel = labelEl.textContent;
    }
    btn.classList.add('is-copied');
    if (labelEl) labelEl.textContent = persist ? (t('toasts.copiedPersist') || '✓ Copied') : (t('toasts.copiedShort') || 'Copied!');
    if (!persist) {
      setTimeout(() => {
        btn.classList.remove('is-copied');
        if (labelEl && btn.dataset.origLabel) {
          const i18nKey = labelEl.getAttribute('data-i18n');
          labelEl.textContent = i18nKey ? t(i18nKey) : btn.dataset.origLabel;
        }
      }, 1700);
    }
  }

  function getLayoutByKey(key) {
    if (!key) return null;
    return LAYOUTS.find((l) => l.key === key || l.code === key || l.slug === key) || null;
  }

  function getLayoutBySlug(slug) {
    if (!slug) return null;
    const s = String(slug).toLowerCase().trim();
    return LAYOUTS.find((l) => (l.slug && l.slug.toLowerCase() === s) || l.key.toLowerCase() === s || (l.code && l.code.toLowerCase() === s)) || null;
  }

  function isCustomLayout(style, layoutKey) {
    return Boolean(style && layoutKey && layoutKey !== style.archetype);
  }

  function getRealCombo(style, layoutKey, lang = state.lang) {
    if (!style || !layoutKey || !isCustomLayout(style, layoutKey)) return null;
    const key = `${style.num}__${layoutKey}`;
    if (lang && lang !== 'en') {
      const langBundle = window.EDITABLE_SLIDES_COMBOS_BY_LANG && window.EDITABLE_SLIDES_COMBOS_BY_LANG[lang];
      const langHit = langBundle && langBundle.combos && langBundle.combos[key];
      if (langHit && Array.isArray(langHit.slides) && langHit.slides.length >= 3) {
        return langHit;
      }
    }
    const map = window.EDITABLE_SLIDES_COMBOS && window.EDITABLE_SLIDES_COMBOS.combos;
    if (!map) return null;
    const hit = map[key];
    return hit && Array.isArray(hit.slides) && hit.slides.length >= 3 ? hit : null;
  }

  function getComboFileName(style, layoutKey) {
    if (!style) return 'style.md';
    const baseName = style.styleFileName || `${style.num}_${style.slug}.md`;
    if (!isCustomLayout(style, layoutKey)) return baseName;
    const layout = getLayoutByKey(layoutKey);
    if (!layout || !layout.slug) return baseName;
    const suffix = layout.slug.replace(/-/g, '_');
    return baseName.replace(/\.md$/i, `_${suffix}.md`);
  }

  function swapStyleFileLayout(mdText, layout) {
    if (!mdText || !layout || !layout.s1Line) return mdText;
    let out = mdText.replace(
      /(## 5\. Editable Slides Blueprint[^\n]*?Layout:\s*)([^\)\n]+)(\))/,
      `$1${layout.label}$3`
    );
    if (layout.artHint) {
      out = out.replace(
        /(\)\.\s*)([^\n]+?)(\s*Keep every image slot unique)/,
        (_, p1, _old, p3) => `${p1}${layout.artHint}${p3}`
      );
    }
    const block = [layout.s1Line, layout.s2Line, layout.s3Line].join('\n');
    out = out.replace(
      /   - \*\*Slide 1 \([\s\S]*?(?=\n   - \*\*Mandatory Google Slides Export)/,
      () => block
    );
    return out;
  }

  async function getFinalStyleText(style, layoutKey) {
    const raw = await fetchStyleText(style);
    if (!raw || !isCustomLayout(style, layoutKey)) return raw;
    const layout = getLayoutByKey(layoutKey);
    return layout ? swapStyleFileLayout(raw, layout) : raw;
  }

  function getLayoutSvg(layoutKey, colors = null) {
    const bg = (colors && colors.bg) || '#1a2030';
    const art = (colors && colors.art) || (colors && colors.accent) || '#3b82f6';
    const ink = (colors && colors.ink) || '#f4f7fb';
    const line = (colors && colors.frame) || 'rgba(255,255,255,0.45)';
    let inner = '';
    switch (layoutKey) {
      case 'L01_PANORAMIC_HORIZON':
        inner = `
          <rect width="48" height="27" fill="${art}" opacity="0.58"/>
          <rect width="26" height="27" fill="${bg}" opacity="0.62"/>
          <rect x="3" y="4" width="16" height="3" rx="0.8" fill="${ink}"/>
          <rect x="3" y="8.5" width="12" height="1.6" rx="0.6" fill="${ink}" opacity="0.72"/>
          <line x1="3" y1="20" x2="45" y2="20" stroke="${line}" stroke-width="0.9"/>
          <rect x="3" y="22" width="8" height="2.4" rx="0.6" fill="${art}"/>
          <rect x="16" y="22" width="8" height="2.4" rx="0.6" fill="${ink}" opacity="0.8"/>
          <rect x="29" y="22" width="8" height="2.4" rx="0.6" fill="${ink}" opacity="0.8"/>`;
        break;
      case 'L02_CENTER_PROSCENIUM':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <path d="M5,23 V10 A19,8 0 0 1 43,10 V23 Z" fill="${art}" opacity="0.62" stroke="${line}" stroke-width="1"/>
          <rect x="10" y="13.5" width="28" height="8" rx="1" fill="${bg}" stroke="${line}" stroke-width="1"/>
          <rect x="15" y="16" width="18" height="2.2" rx="0.6" fill="${ink}"/>
          <rect x="17" y="23" width="14" height="2" rx="0.5" fill="${art}"/>`;
        break;
      case 'L03_TOP_FRIEZE_3COL':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <rect width="48" height="12.5" fill="${art}" opacity="0.78"/>
          <line x1="0" y1="13" x2="48" y2="13" stroke="${line}" stroke-width="1.2"/>
          <rect x="3" y="16" width="15" height="3" rx="0.7" fill="${ink}"/>
          <rect x="3" y="20.5" width="12" height="1.6" rx="0.5" fill="${ink}" opacity="0.65"/>
          <line x1="22" y1="15" x2="22" y2="24.5" stroke="${line}" stroke-width="0.9"/>
          <rect x="25" y="17" width="5" height="5" rx="0.6" fill="${art}"/>
          <rect x="32.5" y="17" width="5" height="5" rx="0.6" fill="${ink}" opacity="0.72"/>
          <rect x="40" y="17" width="5" height="5" rx="0.6" fill="${ink}" opacity="0.72"/>`;
        break;
      case 'L04_TECHNICAL_DRAFTING':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <rect x="2" y="2" width="44" height="23" fill="none" stroke="${line}" stroke-width="0.8" stroke-dasharray="2 1.5"/>
          <rect x="4.5" y="4.5" width="15" height="2.6" rx="0.6" fill="${ink}"/>
          <rect x="4.5" y="10" width="14" height="1.5" rx="0.5" fill="${art}"/>
          <rect x="4.5" y="14" width="14" height="1.5" rx="0.5" fill="${ink}" opacity="0.7"/>
          <rect x="4.5" y="18" width="14" height="1.5" rx="0.5" fill="${ink}" opacity="0.7"/>
          <rect x="23" y="4.5" width="20.5" height="18" rx="0.8" fill="${art}" opacity="0.66" stroke="${line}" stroke-width="1"/>`;
        break;
      case 'L05_DIAGONAL_ZINE_SLASH':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <polygon points="27,0 48,0 48,27 18,27" fill="${art}" opacity="0.86"/>
          <line x1="27" y1="0" x2="18" y2="27" stroke="${ink}" stroke-width="1.4"/>
          <rect x="3" y="5" width="15" height="3.2" rx="0.7" fill="${ink}"/>
          <rect x="3" y="10.5" width="12" height="1.6" rx="0.5" fill="${ink}" opacity="0.7"/>
          <rect x="3" y="19" width="11" height="2.2" rx="0.5" fill="${art}"/>`;
        break;
      case 'L06_SWISS_MODULAR_GRID':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <rect x="2" y="2" width="44" height="23" fill="none" stroke="${line}" stroke-width="1.3"/>
          <line x1="21" y1="2" x2="21" y2="25" stroke="${line}" stroke-width="1.2"/>
          <line x1="2" y1="10" x2="21" y2="10" stroke="${line}" stroke-width="1.1"/>
          <line x1="2" y1="19" x2="21" y2="19" stroke="${line}" stroke-width="1.1"/>
          <rect x="4" y="4" width="6" height="4.2" rx="0.5" fill="${art}"/>
          <rect x="4" y="12.5" width="14" height="3" rx="0.5" fill="${ink}"/>
          <rect x="23.5" y="4.2" width="20" height="18.6" fill="${art}" opacity="0.72" stroke="${line}" stroke-width="0.9"/>`;
        break;
      case 'L07_WASHI_SCROLL_BLEED':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <path d="M23,0 H48 V27 H19 Q24,18 22,11 T23,0 Z" fill="${art}" opacity="0.64"/>
          <rect x="3" y="3.5" width="17" height="8" rx="0.8" fill="${bg}" stroke="${ink}" stroke-width="1"/>
          <rect x="5" y="6" width="12" height="2.4" rx="0.5" fill="${ink}"/>
          <rect x="3.5" y="15" width="14" height="1.6" rx="0.5" fill="${ink}" opacity="0.7"/>
          <rect x="3.5" y="20" width="13" height="2" rx="0.5" fill="${art}"/>`;
        break;
      case 'L08_RETRO_HUD_BEZEL':
        inner = `
          <rect width="48" height="27" fill="${art}" opacity="0.62"/>
          <rect x="1.5" y="1.5" width="45" height="24" rx="2" fill="none" stroke="${line}" stroke-width="1"/>
          <rect x="4" y="13.5" width="40" height="10" rx="1" fill="${bg}" stroke="${line}" stroke-width="1.2"/>
          <rect x="6.5" y="16" width="17" height="2.6" rx="0.5" fill="${ink}"/>
          <rect x="6.5" y="20" width="13" height="1.4" rx="0.4" fill="${ink}" opacity="0.65"/>
          <line x1="29" y1="15.5" x2="29" y2="21.5" stroke="${line}" stroke-width="0.9"/>
          <rect x="31.5" y="16" width="10" height="1.6" rx="0.4" fill="${art}"/>
          <rect x="31.5" y="19.5" width="10" height="1.6" rx="0.4" fill="${ink}" opacity="0.7"/>`;
        break;
      case 'L09_OBSIDIAN_MONOLITH':
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <rect x="27" y="3" width="18" height="21" fill="${art}" opacity="0.68"/>
          <line x1="3" y1="3.2" x2="45" y2="3.2" stroke="${line}" stroke-width="1"/>
          <line x1="3" y1="23.8" x2="45" y2="23.8" stroke="${line}" stroke-width="0.9"/>
          <rect x="3.5" y="6.5" width="16" height="3" rx="0.6" fill="${ink}"/>
          <rect x="3.5" y="11.5" width="13" height="1.6" rx="0.5" fill="${ink}" opacity="0.68"/>
          <rect x="3.5" y="18.5" width="15" height="2" rx="0.5" fill="${art}"/>`;
        break;
      case 'L10_MAGAZINE_COVER_SPREAD':
      default:
        inner = `
          <rect width="48" height="27" fill="${bg}"/>
          <line x1="3" y1="4.5" x2="45" y2="4.5" stroke="${line}" stroke-width="0.9"/>
          <rect x="3" y="6" width="22" height="2.8" rx="0.5" fill="${ink}"/>
          <rect x="29" y="6.3" width="16" height="2" rx="0.5" fill="${ink}" opacity="0.6"/>
          <rect x="3" y="10.8" width="42" height="10.4" fill="${art}" opacity="0.74" stroke="${line}" stroke-width="0.9"/>
          <rect x="3" y="23" width="11" height="1.8" rx="0.4" fill="${art}"/>
          <rect x="18.5" y="23" width="11" height="1.8" rx="0.4" fill="${ink}" opacity="0.75"/>
          <rect x="34" y="23" width="11" height="1.8" rx="0.4" fill="${ink}" opacity="0.75"/>`;
        break;
    }
    return `<svg class="layout-mini-svg" viewBox="0 0 48 27" aria-hidden="true">${inner}</svg>`;
  }

  function renderLiveLayoutHtml(style, layout, slideIdx = 0) {
    if (!style || !layout || !style.preview) return '';
    const p = style.preview;
    const f = style.fonts || {};
    const plate = escapeHtml(p.plate);
    const s1 = p.s1 || {};
    const s2 = p.s2 || {};
    const s3 = p.s3 || {};
    const stats = Array.isArray(s1.stats) ? s1.stats : [];
    const headers = Array.isArray(s2.headers) ? s2.headers : ['Item', 'How It Works'];
    const rows = Array.isArray(s2.rows) ? s2.rows : [];
    const habits = Array.isArray(s3.habits) ? s3.habits : [];
    const folio = `${String(slideIdx + 1).padStart(2, '0')} / 03 · ${escapeHtml((style.name || '').toUpperCase())}`;

    const vars = [
      `--lp-bg:${escapeHtml(p.bg || style.bgHex || '#111622')}`,
      `--lp-secbg:${escapeHtml(p.secBg || p.bg || '#192234')}`,
      `--lp-ink:${escapeHtml(p.ink || '#ffffff')}`,
      `--lp-muted:${escapeHtml(p.muted || 'rgba(255,255,255,0.82)')}`,
      `--lp-acc:${escapeHtml(p.accent || style.accentHex || '#f4c542')}`,
      `--lp-frame:${escapeHtml(p.frame || p.accent || '#f4c542')}`,
      `--lp-pbg:${escapeHtml(p.pBg || p.bg || '#111622')}`,
      `--lp-pink:${escapeHtml(p.pInk || p.ink || '#ffffff')}`,
      `--lp-pmuted:${escapeHtml(p.pMuted || p.muted || '#d8e3f2')}`,
      `--lp-title-font:'${escapeHtml(f.title || 'Fraunces')}'`,
      `--lp-body-font:'${escapeHtml(f.body || 'Plus Jakarta Sans')}'`,
      `--lp-num-font:'${escapeHtml(f.num || 'Space Grotesk')}'`,
      `--lp-eyebrow-font:'${escapeHtml(p.eyebrowFont || f.body || 'DM Sans')}'`
    ].join(';');

    const tblHtml = (plaque = false) => `
      <table class="lp-tbl${plaque ? ' lp-tbl--plaque' : ''}">
        <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`;

    const k = layout.key;
    let body = '';

    // -------- SLIDE 1: COVER (ALL 10 LAYOUTS!) --------
    if (slideIdx === 0) {
      if (k === 'L01_PANORAMIC_HORIZON') {
        body = `<div class="lp-root lp-l01-s1" style="${vars}">
          <div class="lp-bg-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-scrim"></div>
          <div class="lp-copy">
            <div class="lp-accent-dash"></div>
            <div class="lp-eyebrow">${escapeHtml(s1.eyebrow)}</div>
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
          </div>
          <div class="lp-stats">
            ${stats.map(([v, l], i) => `<div><div class="lp-stat-val${i === 0 ? ' lp-stat-val--acc' : ''}">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
            <div class="lp-folio" style="text-align:right">${folio}</div>
          </div>
        </div>`;
      } else if (k === 'L02_CENTER_PROSCENIUM') {
        body = `<div class="lp-root lp-l02-s1" style="${vars}">
          <div class="lp-bg-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-top-badge">01 / 03 · ${escapeHtml(s1.eyebrow)}</div>
          <div class="lp-plaque">
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-plaque-rule"></div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
          </div>
          <div class="lp-stat-strip">
            ${stats.map(([v, l]) => `<div><div class="lp-stat-val">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
          </div>
        </div>`;
      } else if (k === 'L03_TOP_FRIEZE_3COL') {
        body = `<div class="lp-root lp-l03-s1" style="${vars}">
          <div class="lp-banner"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-lower">
            <div class="lp-left">
              <div class="lp-eyebrow">${escapeHtml(s1.eyebrow)}</div>
              <div class="lp-title">${escapeHtml(s1.title)}</div>
              <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            </div>
            <div class="lp-cols">
              ${stats.map(([v, l], i) => `<div class="lp-col"><div class="lp-stat-val${i === 0 ? ' lp-stat-val--acc' : ''}">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
            </div>
          </div>
        </div>`;
      } else if (k === 'L04_TECHNICAL_DRAFTING') {
        body = `<div class="lp-root lp-l04-gridbg lp-l04-s1" style="${vars}">
          <div class="lp-left">
            <div class="lp-spec-pill">SPEC SHEET 01 // ${escapeHtml(s1.eyebrow)}</div>
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            <div class="lp-spec-rows">
              ${stats.map(([v, l], i) => `<div class="lp-spec-row"><span class="lp-spec-num">0${i + 1}</span><span class="lp-spec-val">${escapeHtml(v)}</span><span class="lp-spec-lbl">${escapeHtml(l)}</span></div>`).join('')}
            </div>
          </div>
          <div class="lp-cutaway"><img class="lp-plate" src="${plate}" alt="" /></div>
        </div>`;
      } else if (k === 'L05_DIAGONAL_ZINE_SLASH') {
        body = `<div class="lp-root lp-l05-s1" style="${vars}">
          <div class="lp-diag-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <svg class="lp-diag-edge" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <line x1="55" y1="0" x2="38" y2="100" stroke="${escapeHtml(p.frame || p.accent || '#fff')}" stroke-width="0.9" />
            <line x1="55.8" y1="0" x2="38.8" y2="100" stroke="${escapeHtml(p.ink || '#fff')}" stroke-width="0.35" opacity="0.65" />
          </svg>
          <div class="lp-left">
            <div class="lp-eyebrow-box">${escapeHtml(s1.eyebrow)}</div>
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-lead-bar"><div class="lp-lead" style="color:var(--lp-ink)">${escapeHtml(s1.lead)}</div></div>
            <div class="lp-stats">
              ${stats.map(([v, l]) => `<div><div class="lp-stat-val">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
            </div>
            <div class="lp-folio">${folio}</div>
          </div>
        </div>`;
      } else if (k === 'L06_SWISS_MODULAR_GRID') {
        body = `<div class="lp-root lp-l06-s1" style="${vars}">
          <div class="lp-l06-frame">
            <div class="lp-left">
              <div class="lp-top-cell">
                <div class="lp-l06-bignum">${escapeHtml(style.num)}</div>
                <div>
                  <div class="lp-eyebrow-box" style="background:var(--lp-pbg);color:var(--lp-pink);padding:0.35cqw 0.8cqw;font-size:0.95cqw;font-weight:700;text-transform:uppercase">${escapeHtml(s1.eyebrow)}</div>
                  <div class="lp-folio" style="margin-top:0.5cqw">01 / 03</div>
                </div>
              </div>
              <div class="lp-mid-cell">
                <div class="lp-title">${escapeHtml(s1.title)}</div>
                <div class="lp-lead">${escapeHtml(s1.lead)}</div>
              </div>
              <div class="lp-bot-cells">
                ${stats.map(([v, l]) => `<div class="lp-l06-stat-cell"><div class="lp-stat-val">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
              </div>
            </div>
            <div class="lp-right-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          </div>
        </div>`;
      } else if (k === 'L07_WASHI_SCROLL_BLEED') {
        body = `<div class="lp-root lp-l07-s1" style="${vars}">
          <div class="lp-feather-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-left">
            <div class="lp-cartouche">
              <div class="lp-eyebrow" style="color:var(--lp-pmuted)">${escapeHtml(s1.eyebrow)}</div>
              <div class="lp-title">${escapeHtml(s1.title)}</div>
            </div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            <div class="lp-stats">
              ${stats.map(([v, l], i) => `<div><div class="lp-stat-val${i === 0 ? ' lp-stat-val--acc' : ''}">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
            </div>
            <div class="lp-folio" style="margin-top:auto">${folio}</div>
          </div>
        </div>`;
      } else if (k === 'L08_RETRO_HUD_BEZEL') {
        body = `<div class="lp-root lp-l08-s1" style="${vars}">
          <div class="lp-bg-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-l08-bezel"></div>
          <div class="lp-folio-pill">${folio}</div>
          <div class="lp-console">
            <div>
              <div class="lp-eyebrow" style="color:var(--lp-pmuted)">&gt; ${escapeHtml(s1.eyebrow)}</div>
              <div class="lp-title">${escapeHtml(s1.title)}</div>
              <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            </div>
            <div class="lp-hud-stats">
              ${stats.map(([v, l]) => `<div class="lp-hud-stat-row"><span class="lp-stat-val" style="font-size:1.95cqw;color:var(--lp-pmuted)">${escapeHtml(v)}</span><span class="lp-stat-lbl" style="margin:0;color:var(--lp-pink)">${escapeHtml(l)}</span></div>`).join('')}
            </div>
          </div>
        </div>`;
      } else if (k === 'L09_OBSIDIAN_MONOLITH') {
        body = `<div class="lp-root lp-l09-s1" style="${vars}">
          <div class="lp-right-art"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-top-rule"></div>
          <div class="lp-copy">
            <div style="width:14cqw;height:0.35cqw;background:var(--lp-acc)"></div>
            <div class="lp-eyebrow">${escapeHtml(s1.eyebrow)}</div>
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            <div class="lp-stats">
              ${stats.map(([v, l], i) => `<div><div class="lp-stat-val${i === 0 ? ' lp-stat-val--acc' : ''}" style="font-size:2.35cqw">${escapeHtml(v)}</div><div class="lp-stat-lbl">${escapeHtml(l)}</div></div>`).join('')}
            </div>
          </div>
          <div class="lp-bot-rule"></div>
          <div class="lp-bot-folio lp-folio">${folio}</div>
        </div>`;
      } else {
        // L10_MAGAZINE_COVER_SPREAD
        body = `<div class="lp-root lp-l10-s1" style="${vars}">
          <div class="lp-l10-masthead">
            <span class="lp-eyebrow">${escapeHtml(s1.eyebrow)}</span>
            <span class="lp-folio">NO. ${escapeHtml(style.num)} · ${escapeHtml((style.name || '').toUpperCase())}</span>
          </div>
          <div class="lp-l10-split-head">
            <div class="lp-title">${escapeHtml(s1.title)}</div>
            <div class="lp-lead">${escapeHtml(s1.lead)}</div>
          </div>
          <div class="lp-l10-window"><img class="lp-plate" src="${plate}" alt="" /></div>
          <div class="lp-l10-foot-stats">
            ${stats.map(([v, l], i) => `<div class="lp-l10-inline-stat"><span class="lp-stat-val${i === 0 ? ' lp-stat-val--acc' : ''}">${escapeHtml(v)}</span><span class="lp-stat-lbl" style="margin:0">${escapeHtml(l)}</span></div>`).join('')}
          </div>
        </div>`;
      }
    }
    // -------- SLIDE 2: EDITABLE TABLE (ALL 10 LAYOUTS!) --------
    else if (slideIdx === 1) {
      const s2Title = (s2.title || 'Key Comparison').replace(/\n/g, ' ');
      const p2 = `<img class="lp-plate lp-plate--s2" src="${plate}" alt="" />`;
      if (k === 'L01_PANORAMIC_HORIZON') {
        body = `<div class="lp-root lp-l01-s2" style="${vars}">
          <div class="lp-bg-art">${p2}</div>
          <div class="lp-scrim"></div>
          <div class="lp-body">
            <div class="lp-eyebrow">${escapeHtml(s2.eyebrow)}</div>
            <div class="lp-title" style="font-size:3.1cqw">${escapeHtml(s2Title)}</div>
            ${tblHtml(false)}
          </div>
        </div>`;
      } else if (k === 'L02_CENTER_PROSCENIUM') {
        body = `<div class="lp-root lp-l02-s2" style="${vars}">
          <div class="lp-arch-plate">${p2}</div>
          <div class="lp-right">
            <div class="lp-eyebrow">${escapeHtml(s2.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.9cqw">${escapeHtml(s2.title)}</div>
            ${tblHtml(false)}
          </div>
        </div>`;
      } else if (k === 'L03_TOP_FRIEZE_3COL') {
        body = `<div class="lp-root lp-l03-s2" style="${vars}">
          <div class="lp-top-frieze">${p2}</div>
          <div class="lp-split">
            <div style="display:flex;flex-direction:column;gap:0.9cqw">
              <div class="lp-eyebrow">${escapeHtml(s2.eyebrow)}</div>
              <div class="lp-title" style="font-size:2.6cqw">${escapeHtml(s2.title)}</div>
              <div class="lp-lead" style="font-size:1.2cqw">${escapeHtml(s1.lead)}</div>
            </div>
            <div>${tblHtml(false)}</div>
          </div>
        </div>`;
      } else if (k === 'L04_TECHNICAL_DRAFTING') {
        body = `<div class="lp-root lp-l04-gridbg lp-l04-s2" style="${vars}">
          <div>
            <div class="lp-spec-pill">SPEC SHEET 02 // ${escapeHtml(s2.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.9cqw;margin-top:0.6cqw">${escapeHtml(s2Title)}</div>
          </div>
          <div class="lp-split">
            <div class="lp-art-box">${p2}</div>
            <div class="lp-sched-box">${tblHtml(true)}</div>
          </div>
        </div>`;
      } else if (k === 'L05_DIAGONAL_ZINE_SLASH') {
        body = `<div class="lp-root lp-l05-s2" style="${vars}">
          <div class="lp-bot-slash">${p2}</div>
          <div class="lp-top-wrap">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="lp-spec-pill" style="border:none">${escapeHtml(s2.eyebrow)}</span>
              <span class="lp-folio">${folio}</span>
            </div>
            <div class="lp-title" style="font-size:3cqw">${escapeHtml(s2Title)}</div>
            ${tblHtml(false)}
          </div>
        </div>`;
      } else if (k === 'L06_SWISS_MODULAR_GRID') {
        body = `<div class="lp-root lp-l06-s2" style="${vars}">
          <div class="lp-l06-frame">
            <div class="lp-head-band">
              <div class="lp-l06-bignum" style="font-size:5.2cqw">02</div>
              <div>
                <div class="lp-eyebrow">${escapeHtml(s2.eyebrow)}</div>
                <div class="lp-title" style="font-size:2.85cqw">${escapeHtml(s2Title)}</div>
              </div>
            </div>
            <div class="lp-body-split">
              <div class="lp-tbl-cell">${tblHtml(false)}</div>
              <div class="lp-art-cell">${p2}</div>
            </div>
          </div>
        </div>`;
      } else if (k === 'L07_WASHI_SCROLL_BLEED') {
        body = `<div class="lp-root lp-l07-s2" style="${vars}">
          <div class="lp-corner-bleed">${p2}</div>
          <div class="lp-spec-pill" style="position:relative;z-index:2">${escapeHtml(s2.eyebrow)}</div>
          <div class="lp-title" style="font-size:2.9cqw;text-align:center;position:relative;z-index:2">${escapeHtml(s2Title)}</div>
          <div class="lp-scroll-tbl">${tblHtml(false)}</div>
        </div>`;
      } else if (k === 'L08_RETRO_HUD_BEZEL') {
        body = `<div class="lp-root lp-l08-s2" style="${vars}">
          <div class="lp-monitor">${p2}</div>
          <div class="lp-console-s2">
            <div>
              <div class="lp-eyebrow" style="color:var(--lp-pmuted)">&gt; ${escapeHtml(s2.eyebrow)}</div>
              <div class="lp-title" style="font-size:2.4cqw;color:var(--lp-pink);margin-top:0.5cqw">${escapeHtml(s2.title)}</div>
            </div>
            <div>${tblHtml(true)}</div>
          </div>
        </div>`;
      } else if (k === 'L09_OBSIDIAN_MONOLITH') {
        body = `<div class="lp-root lp-l09-s2" style="${vars}">
          <div class="lp-dim-art">${p2}</div>
          <div class="lp-monolith">
            <div class="lp-eyebrow" style="text-align:center">${escapeHtml(s2.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.8cqw;text-align:center">${escapeHtml(s2Title)}</div>
            ${tblHtml(false)}
          </div>
        </div>`;
      } else {
        body = `<div class="lp-root lp-l10-s2" style="${vars}">
          <div class="lp-l10-masthead"><span class="lp-eyebrow">PAGE 02 · ${escapeHtml(s2.eyebrow)}</span><span class="lp-folio">${folio}</span></div>
          <div class="lp-bridge">${p2}</div>
          <div class="lp-spread">
            <div style="display:flex;flex-direction:column;gap:0.9cqw">
              <div class="lp-title" style="font-size:2.85cqw">${escapeHtml(s2.title)}</div>
              <div style="width:9cqw;height:0.28cqw;background:var(--lp-acc)"></div>
              <div class="lp-lead">${escapeHtml(s1.lead)}</div>
            </div>
            <div>${tblHtml(false)}</div>
          </div>
        </div>`;
      }
    }
    // -------- SLIDE 3: TAKEAWAYS (ALL 10 LAYOUTS!) --------
    else {
      const s3Title = (s3.title || 'Three Key Takeaways').replace(/\n/g, ' ');
      const p3 = `<img class="lp-plate lp-plate--s3" src="${plate}" alt="" />`;
      if (k === 'L01_PANORAMIC_HORIZON') {
        body = `<div class="lp-root lp-l01-s3" style="${vars}">
          <div class="lp-bg-art">${p3}</div>
          <div class="lp-scrim"></div>
          <div class="lp-head">
            <div><div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div><div class="lp-title" style="font-size:3.1cqw">${escapeHtml(s3Title)}</div></div>
            <div class="lp-folio">${folio}</div>
          </div>
          <div class="lp-cards">
            ${habits.map(([n, h, pTxt]) => `<div class="lp-vista-card"><div class="lp-vista-card__num">${escapeHtml(n)}</div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p">${escapeHtml(pTxt)}</div></div>`).join('')}
          </div>
        </div>`;
      } else if (k === 'L02_CENTER_PROSCENIUM') {
        body = `<div class="lp-root lp-l03-s3" style="${vars}">
          <div style="text-align:center">
            <div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.85cqw">${escapeHtml(s3Title)}</div>
          </div>
          <div class="lp-triptych">
            ${habits.map(([n, h, pTxt], i) => `<div class="lp-triptych__item"><div class="lp-triptych__img lp-triptych__img--arch lp-triptych__img--${i + 1}"><img class="lp-plate" src="${plate}" alt="" /></div><div class="lp-vista-card__num" style="text-align:center">${escapeHtml(n)}</div><div class="lp-vista-card__h" style="text-align:center">${escapeHtml(h)}</div><div class="lp-vista-card__p" style="text-align:center">${escapeHtml(pTxt)}</div></div>`).join('')}
          </div>
        </div>`;
      } else if (k === 'L03_TOP_FRIEZE_3COL') {
        body = `<div class="lp-root lp-l03-s3-banner" style="${vars}">
          <div class="lp-s3-topband">${p3}</div>
          <div class="lp-s3-lower">
            <div style="display:flex;justify-content:space-between;align-items:baseline">
              <div><div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div><div class="lp-title" style="font-size:2.8cqw">${escapeHtml(s3Title)}</div></div>
              <div class="lp-folio">${folio}</div>
            </div>
            <div class="lp-s3-3cols">
              ${habits.map(([n, h, pTxt]) => `<div class="lp-s3-colbox"><div class="lp-vista-card__num">${escapeHtml(n)}</div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p">${escapeHtml(pTxt)}</div></div>`).join('')}
            </div>
          </div>
        </div>`;
      } else if (k === 'L04_TECHNICAL_DRAFTING') {
        const h0 = habits[0] || ['01', '', ''];
        const h1 = habits[1] || ['02', '', ''];
        const h2 = habits[2] || ['03', '', ''];
        body = `<div class="lp-root lp-l04-gridbg lp-l04-s3" style="${vars}">
          <div><div class="lp-spec-pill">SPEC SHEET 03 // ${escapeHtml(s3.eyebrow)}</div><div class="lp-title" style="font-size:2.8cqw;margin-top:0.5cqw">${escapeHtml(s3Title)}</div></div>
          <div class="lp-tri">
            <div style="display:flex;flex-direction:column;gap:2cqw">
              <div><div class="lp-vista-card__num">${escapeHtml(h0[0])}</div><div class="lp-vista-card__h">${escapeHtml(h0[1])}</div><div class="lp-vista-card__p">${escapeHtml(h0[2])}</div></div>
              <div><div class="lp-vista-card__num">${escapeHtml(h1[0])}</div><div class="lp-vista-card__h">${escapeHtml(h1[1])}</div><div class="lp-vista-card__p">${escapeHtml(h1[2])}</div></div>
            </div>
            <div class="lp-center-art">${p3}</div>
            <div><div class="lp-vista-card__num">${escapeHtml(h2[0])}</div><div class="lp-vista-card__h">${escapeHtml(h2[1])}</div><div class="lp-vista-card__p">${escapeHtml(h2[2])}</div></div>
          </div>
        </div>`;
      } else if (k === 'L05_DIAGONAL_ZINE_SLASH') {
        body = `<div class="lp-root lp-l05-s3" style="${vars}">
          <div class="lp-corner-art">${p3}</div>
          <div style="position:relative;z-index:2">
            <div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.9cqw">${escapeHtml(s3Title)}</div>
          </div>
          <div class="lp-strips">
            ${habits.map(([n, h, pTxt]) => `<div class="lp-zine-strip"><span class="lp-vista-card__num" style="font-size:2.1cqw">${escapeHtml(n)}</span><div><div class="lp-vista-card__h" style="color:var(--lp-pink)">${escapeHtml(h)}</div><div class="lp-vista-card__p" style="color:var(--lp-pmuted)">${escapeHtml(pTxt)}</div></div></div>`).join('')}
          </div>
        </div>`;
      } else if (k === 'L06_SWISS_MODULAR_GRID') {
        body = `<div class="lp-root lp-l06-s3" style="${vars}">
          <div class="lp-l06-frame">
            <div class="lp-s3-head"><div class="lp-title" style="font-size:2.7cqw">${escapeHtml(s3Title)}</div><div class="lp-folio">${folio}</div></div>
            <div class="lp-s3-cols">
              ${habits.map(([n, h, pTxt]) => `<div class="lp-s3-col"><div class="lp-l06-bignum" style="font-size:4.2cqw">${escapeHtml(n)}</div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p">${escapeHtml(pTxt)}</div></div>`).join('')}
            </div>
            <div class="lp-s3-band">${p3}</div>
          </div>
        </div>`;
      } else if (k === 'L07_WASHI_SCROLL_BLEED') {
        body = `<div class="lp-root lp-l07-s3" style="${vars}">
          <div style="text-align:center;position:relative;z-index:2"><div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div><div class="lp-title" style="font-size:2.85cqw">${escapeHtml(s3Title)}</div></div>
          <div class="lp-seals">
            ${habits.map(([n, h, pTxt]) => `<div><div class="lp-seal-num">${escapeHtml(n)}</div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p" style="margin-top:0.4cqw">${escapeHtml(pTxt)}</div></div>`).join('')}
          </div>
          <div class="lp-bot-feather">${p3}</div>
        </div>`;
      } else if (k === 'L08_RETRO_HUD_BEZEL') {
        body = `<div class="lp-root lp-l08-s3" style="${vars}">
          <div class="lp-box">
            <div class="lp-eyebrow" style="color:var(--lp-pmuted)">&gt; ${escapeHtml(s3.eyebrow)}</div>
            <div class="lp-title" style="font-size:2.35cqw;color:var(--lp-pink)">${escapeHtml(s3.title)}</div>
            <div style="flex:1;overflow:hidden;border:1.5px solid var(--lp-frame)">${p3}</div>
          </div>
          <div class="lp-box" style="justify-content:center;gap:1.5cqw">
            ${habits.map(([n, h, pTxt]) => `<div style="border-bottom:1px solid color-mix(in srgb,var(--lp-pmuted) 35%,transparent);padding-bottom:1cqw"><div class="lp-vista-card__num" style="color:var(--lp-pmuted)">${escapeHtml(n)} · ${escapeHtml(h)}</div><div class="lp-vista-card__p" style="color:var(--lp-pink);opacity:0.86;margin-top:0.35cqw">${escapeHtml(pTxt)}</div></div>`).join('')}
          </div>
        </div>`;
      } else if (k === 'L09_OBSIDIAN_MONOLITH') {
        body = `<div class="lp-root lp-l09-s3" style="${vars}">
          <div style="display:flex;flex-direction:column;gap:1.4cqw">
            <div><div class="lp-eyebrow">${escapeHtml(s3.eyebrow)}</div><div class="lp-title" style="font-size:2.8cqw">${escapeHtml(s3Title)}</div></div>
            <div class="lp-l09-pillars">
              ${habits.map(([n, h, pTxt]) => `<div class="lp-pillar"><div class="lp-vista-card__num">${escapeHtml(n)}</div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p">${escapeHtml(pTxt)}</div></div>`).join('')}
            </div>
          </div>
          <div style="border:1.5px solid var(--lp-frame);overflow:hidden">${p3}</div>
        </div>`;
      } else {
        body = `<div class="lp-root lp-l10-s3" style="${vars}">
          <div class="lp-l10-masthead"><span class="lp-eyebrow">PAGE 03 · ${escapeHtml(s3.eyebrow)}</span><span class="lp-folio">${folio}</span></div>
          <div class="lp-toc-grid">
            <div style="display:flex;flex-direction:column;gap:1.2cqw;justify-content:center">
              <div class="lp-title" style="font-size:2.7cqw">${escapeHtml(s3Title)}</div>
              <div class="lp-toc-list">
                ${habits.map(([n, h, pTxt]) => `<div class="lp-toc-item"><span class="lp-vista-card__num" style="font-size:2cqw">${escapeHtml(n)}</span><div><div class="lp-vista-card__h">${escapeHtml(h)}</div><div class="lp-vista-card__p">${escapeHtml(pTxt)}</div></div></div>`).join('')}
              </div>
            </div>
            <div style="border:1.4px solid var(--lp-frame);overflow:hidden">${p3}</div>
          </div>
        </div>`;
      }
    }
    return body;
  }

  async function copyStyleFileText(style, btn, persist = false, layoutKey = null) {
    if (!style || !style.styleFileUrl) return;
    const custom = isCustomLayout(style, layoutKey);
    const layout = custom ? getLayoutByKey(layoutKey) : null;
    const layoutDisplay = layout ? tLayout(layout).label : '';
    const baseToast = custom && layout
      ? t('toasts.copiedCombo', { style: style.name, layout: layoutDisplay })
      : t('toasts.copiedStyle');
    const intlHint = state.lang !== 'en' ? t('toasts.copiedStyleIntlHint') : '';
    const toastMsg = intlHint ? `${baseToast} ${intlHint}` : baseToast;
    const cached = styleTextCache.get(style.num);
    if (cached) {
      const finalTxt = custom && layout ? swapStyleFileLayout(cached, layout) : cached;
      await copyText(finalTxt, btn, toastMsg, persist, { style, layoutKey });
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function') {
        const blobPromise = getFinalStyleText(style, layoutKey).then((txt) => new Blob([txt], { type: 'text/plain' }));
        await navigator.clipboard.write([new window.ClipboardItem({ 'text/plain': blobPromise })]);
        showNextStepBar(toastMsg, style, layoutKey);
        markCopiedButton(btn, persist);
        return;
      }
    } catch (_) {
      // Fallback below
    }
    try {
      const txt = await getFinalStyleText(style, layoutKey);
      if (txt) {
        await copyText(txt, btn, toastMsg, persist, { style, layoutKey });
      }
    } catch (_) {
      showToast(t('toasts.copyStyleFailed'), 3200);
    }
  }

  async function downloadComboStyleFile(style, layoutKey) {
    if (!style || !style.styleFileUrl) return;
    const fname = getComboFileName(style, layoutKey);
    try {
      const txt = await getFinalStyleText(style, layoutKey);
      const blob = new Blob([txt], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      showToast(t('toasts.savedCustomMd', { file: fname }), 3800);
    } catch (_) {
      showToast(t('toasts.buildMdFailed'), 3200);
    }
  }

  async function copyText(text, btn, doneLabel, persist = false, useNextBar = false) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    if (useNextBar) {
      const meta = typeof useNextBar === 'object' ? useNextBar : {};
      showNextStepBar(doneLabel || t('toasts.copiedStyle'), meta.style || null, meta.layoutKey || null);
    } else {
      showToast(doneLabel || t('toasts.copiedClipboard'), 3800);
    }
    markCopiedButton(btn, persist);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getStyleByNum(num) {
    return STYLES.find((s) => s.num === String(num).padStart(2, '0')) || null;
  }

  function getHeroPool() {
    const priority = ['32', '15', '24', '01', '07', '09', '04', '16', '20', '08'];
    const ordered = [];
    const seen = new Set();
    for (const n of priority) {
      const st = getStyleByNum(n);
      if (st && !seen.has(st.num)) {
        ordered.push(st);
        seen.add(st.num);
      }
    }
    for (const st of STYLES) {
      if (!seen.has(st.num)) {
        ordered.push(st);
        seen.add(st.num);
      }
    }
    return ordered;
  }

  const SEARCH_SYNONYMS = {
    business: ['06', '08', '16', '22', '25', '34', '35'],
    corporate: ['06', '08', '16', '22', '25', '34', '35'],
    company: ['06', '08', '16', '22', '25', '34', '35'],
    brand: ['06', '08', '16', '22', '25', '34', '35'],
    template: ['06', '08', '16', '22', '25', '34', '35'],
    logo: ['06', '08', '16', '22', '25', '34', '35'],
    work: ['06', '08', '16', '22', '25', '34', '35'],
    office: ['06', '08', '16', '22', '25', '34', '35'],
    workspace: ['06', '08', '16', '22', '25', '34', '35'],
    marketing: ['03', '08', '15', '18', '22', '24', '34'],
    report: ['06', '08', '11', '16', '22', '25', '31'],
    data: ['02', '06', '20', '22', '25', '31', '34'],
    chart: ['06', '20', '22', '25', '31', '34'],
    finance: ['08', '13', '14', '22', '25', '34', '35'],
    minimal: ['03', '14', '22', '25', '35', '37', '38'],
    clean: ['02', '03', '16', '22', '25', '27', '38'],
    deck: ['08', '15', '22', '25', '34'],
    strategy: ['06', '08', '22', '25', '34'],
    executive: ['08', '14', '22', '34', '35', '36'],
    science: ['01', '02', '06', '09', '11', '15', '20', '31', '32', '34'],
    school: ['04', '05', '15', '16', '17', '21', '26', '28', '38', '39'],
    lesson: ['04', '11', '15', '16', '21', '26', '31', '38', '39'],
    teacher: ['04', '15', '16', '17', '21', '25', '28', '31', '38', '39'],
    classroom: ['04', '15', '16', '17', '21', '28', '38', '39'],
    education: ['02', '06', '11', '15', '16', '21', '31', '38'],
    kids: ['04', '10', '15', '17', '21', '23', '26', '28', '32', '38', '39'],
    child: ['04', '17', '21', '23', '28', '38', '39'],
    cute: ['04', '10', '17', '21', '23', '26', '27', '28', '38', '39'],
    fun: ['05', '10', '15', '17', '21', '23', '26', '28', '32', '38'],
    colorful: ['03', '07', '15', '17', '19', '21', '24', '28', '32', '38', '39'],
    bright: ['03', '15', '17', '21', '24', '28', '32', '38'],
    crayon: ['17', '21', '23', '38', '39'],
    pencil: ['16', '21', '38', '39'],
    elementary: ['04', '15', '17', '21', '23', '28', '38', '39'],
    math: ['02', '06', '20', '22', '25', '28', '31', '34'],
    fraction: ['02', '06', '21', '25', '28', '31'],
    reading: ['04', '11', '15', '16', '21', '35', '38', '39'],
    book: ['04', '11', '15', '16', '21', '35', '38', '39'],
    story: ['04', '10', '15', '16', '21', '27', '38', '39'],
    history: ['01', '07', '11', '13', '19', '35', '37'],
    'civil war': ['01', '07', '11', '13', '19', '35', '37'],
    ww2: ['01', '11', '12', '19', '22', '35', '37'],
    'world war': ['01', '11', '12', '19', '22', '35', '37'],
    timeline: ['01', '02', '06', '11', '19', '22', '31'],
    rome: ['01', '07', '11', '13', '14', '35'],
    biography: ['01', '11', '13', '15', '16', '19', '35'],
    'social studies': ['01', '07', '11', '13', '15', '19', '35'],
    nature: ['01', '04', '15', '19', '21', '32', '38', '39'],
    animals: ['04', '15', '17', '21', '23', '32', '38'],
    space: ['09', '20', '24', '33', '39'],
    game: ['05', '10', '20', '26', '28', '32', '33']
  };

  const BRAND_SEARCH_RE = /\b(company|brand|template|logo|work|office|workspace|corporate)\b/i;

  function queryMatchesText(hay, q) {
    if (!q) return true;
    // Use start-of-word matching for pure ASCII Latin queries so "rome" never matches "monochrome"
    if (/^[a-z0-9\s-]+$/.test(q) && q.length >= 2) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}`).test(hay);
    }
    return hay.includes(q);
  }

  function getFilteredStyles() {
    const q = state.search.trim().toLowerCase();
    const list = STYLES.filter((s) => {
      if (state.filter === 'live') {
        if (!s.liveDeck) return false;
      } else if (state.filter !== 'all') {
        if (s.family !== state.filter) return false;
      }
      if (state.archetypeFilter !== 'all' && s.archetype !== state.archetypeFilter) {
        return false;
      }
      if (!q) return true;
      for (const [kw, nums] of Object.entries(SEARCH_SYNONYMS)) {
        const kwMatch = q === kw || (q.length >= 3 && (queryMatchesText(q, kw) || (kw.startsWith(q) && q.length >= 4)));
        if (kwMatch && nums.includes(s.num)) {
          return true;
        }
      }
      const nativeDeck = getNativeStyleDeck(s);
      const layoutLoc = tLayout(s.archetype);
      const hay = [
        s.num,
        s.name,
        s.medium,
        s.familyLabel,
        tFamily(s.family, s.familyLabel),
        s.archetypeCode,
        s.archetypeLabel,
        s.archetypeShort,
        layoutLoc.label,
        layoutLoc.tagline,
        s.topic,
        tTopic(s.topic),
        nativeDeck?.topicNative,
        s.themeMode,
        s.fonts?.title,
        s.fonts?.body,
        s.fonts?.num,
        ...(s.keywords || [])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return queryMatchesText(hay, q);
    });

    if (state.sort === 'hue') {
      return [...list].sort((a, b) => (a.hueOrder ?? a.id) - (b.hueOrder ?? b.id));
    }
    return [...list].sort((a, b) => a.id - b.id);
  }

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'light' ? '#f4f1ea' : '#08080a');
    }
    try {
      localStorage.setItem('editable_slides_theme', state.theme);
    } catch (_) {}
  }

  function updateCounts() {
    const counts = { all: STYLES.length, print: 0, painterly: 0, blueprint: 0, isometric: 0, live: 0 };
    for (const s of STYLES) {
      if (counts[s.family] !== undefined) counts[s.family] += 1;
      if (s.liveDeck) counts.live += 1;
    }
    document.querySelectorAll('[data-count-for]').forEach((el) => {
      const key = el.getAttribute('data-count-for');
      if (counts[key] !== undefined) el.textContent = String(counts[key]);
    });
    if (els.statTotalStyles) els.statTotalStyles.textContent = String(STYLES.length);
    if (els.statTotalLayouts) els.statTotalLayouts.textContent = String(ARCHETYPES.length || 10);
    if (els.statPptxCount) {
      const combosMap = (window.EDITABLE_SLIDES_COMBOS && window.EDITABLE_SLIDES_COMBOS.combos) || {};
      const enComboCount = Object.keys(combosMap).length;
      const enTotal = Math.max(STYLES.length, STYLES.length + enComboCount);
      const gpStore = getGlobalProofsStore();
      let globalTotal = 0;
      if (gpStore && gpStore.byLangStyle && typeof gpStore.byLangStyle === 'object') {
        for (const langObj of Object.values(gpStore.byLangStyle)) {
          if (langObj && typeof langObj === 'object') globalTotal += Object.keys(langObj).length;
        }
      }
      let extraComboTotal = 0;
      const seenExtraLangs = new Set();
      const byLangCombos = window.EDITABLE_SLIDES_COMBOS_BY_LANG;
      if (byLangCombos && typeof byLangCombos === 'object') {
        for (const [langCode, langBundle] of Object.entries(byLangCombos)) {
          if (langBundle && langBundle.combos && typeof langBundle.combos === 'object') {
            extraComboTotal += Object.keys(langBundle.combos).length;
            seenExtraLangs.add(langCode);
          }
        }
      }
      if (gpStore && gpStore.extraComboCounts && typeof gpStore.extraComboCounts === 'object') {
        for (const [langCode, cnt] of Object.entries(gpStore.extraComboCounts)) {
          if (!seenExtraLangs.has(langCode) && Number.isFinite(Number(cnt))) {
            extraComboTotal += Number(cnt);
          }
        }
      }
      els.statPptxCount.textContent = String(enTotal + globalTotal + extraComboTotal);
    }
    if (els.navLiveCount) els.navLiveCount.textContent = String(counts.live);
  }

  function renderArchetypeFilters() {
    if (!els.archFilterRow) return;
    if (!LAYOUTS.length) {
      els.archFilterRow.hidden = true;
      return;
    }
    els.archFilterRow.hidden = false;
    const allActive = state.archetypeFilter === 'all' ? ' is-active' : '';
    const pills = [
      `<button class="arch-pill arch-pill--all${allActive}" type="button" data-arch-filter="all">${escapeHtml(t('gallery.allLayouts', { count: LAYOUTS.length }))}</button>`
    ];
    for (const l of LAYOUTS) {
      const active = state.archetypeFilter === l.key ? ' is-active' : '';
      const svg = getLayoutSvg(l.key, { bg: '#161b26', art: l.color || '#3186FF', ink: '#f2f5fb', frame: 'rgba(255,255,255,0.45)' });
      const loc = tLayout(l);
      pills.push(
        `<button class="arch-pill${active}" type="button" data-arch-filter="${escapeHtml(l.key)}" title="${escapeHtml(loc.tagline || loc.label)}">` +
        svg +
        `<span>${escapeHtml(loc.label)}</span>` +
        `</button>`
      );
    }
    els.archFilterRow.innerHTML = pills.join('');
  }

  function renderMixProofStrip() {
    if (!els.mixProofSection || !els.mixProofGrid) return;
    const decks = Array.isArray(DATA.mixProofDecks) ? DATA.mixProofDecks : [];
    if (!decks.length) {
      els.mixProofSection.hidden = true;
      return;
    }
    els.mixProofSection.hidden = false;
    const locItems = t('mixProof.items') || [];
    els.mixProofGrid.innerHTML = decks.map((d, idx) => {
      const locItem = (Array.isArray(locItems) && locItems[idx]) || {};
      const layoutTxt = tLayout(d.layoutKey).label || d.layoutLabel;
      const slidesBtn = d.googleSlidesUrl
        ? `<a class="card-btn card-btn--live" href="${escapeHtml(d.googleSlidesUrl)}" target="_blank" rel="noopener noreferrer">
             <span>${escapeHtml(t('mixProof.googleSlides'))}</span>
             <svg class="ico ico--arrow" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
           </a>`
        : '';
      return `
        <article class="mix-proof-card">
          <div class="mix-proof-card__media" data-open-style="${escapeHtml(d.styleNum)}" data-open-layout="${escapeHtml(d.layoutKey)}" role="button" tabindex="0">
            <img src="${escapeHtml(d.coverImg)}" alt="${escapeHtml(d.styleName)} (${escapeHtml(layoutTxt)})" loading="lazy" />
          </div>
          <div class="mix-proof-card__body">
            <div class="mix-proof-card__top">
              <span class="live-pill"><span class="live-dot live-dot--sm" aria-hidden="true"></span>${escapeHtml(layoutTxt)}</span>
              <span class="live-card__num mono">#${escapeHtml(d.styleNum)}</span>
            </div>
            <h3 class="mix-proof-card__title">${escapeHtml(locItem.title || d.title)}</h3>
            <p class="mix-proof-card__desc">${escapeHtml(locItem.desc || d.desc)}</p>
            <div class="mix-proof-card__actions">
              <button class="card-btn card-btn--primary" type="button" data-open-style="${escapeHtml(d.styleNum)}" data-open-layout="${escapeHtml(d.layoutKey)}">
                <span>${escapeHtml(t('mixProof.tryMix'))}</span>
              </button>
              <button class="card-btn" type="button" data-copy-combo-style="${escapeHtml(d.styleNum)}" data-copy-combo-layout="${escapeHtml(d.layoutKey)}">
                <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
                <span>${escapeHtml(t('mixProof.copyStyle'))}</span>
              </button>
              ${slidesBtn}
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function renderLiveProofStrip() {
    if (!els.liveProofGrid) return;
    const order = Array.isArray(DATA.liveProofIds) && DATA.liveProofIds.length
      ? DATA.liveProofIds
      : STYLES.filter((s) => s.liveDeck).map((s) => s.num);

    const liveStyles = order
      .map((num) => getStyleByNum(num))
      .filter((s) => s && s.liveDeck);

    if (!liveStyles.length) {
      els.liveProofGrid.innerHTML = '';
      return;
    }

    els.liveProofGrid.innerHTML = liveStyles
      .map((s) => {
        const live = s.liveDeck;
        const coverImg = (live.slides && live.slides[0] && live.slides[0].img) || (s.slides[0] && s.slides[0].img) || '';
        const r = live.receipt || {};
        const slideCnt = r.slides || live.slideCount || 5;
        const summaryTxt = t('liveProof.summary', {
          slides: slideCnt,
          textBoxes: r.textBoxes || 30,
          tables: r.tables || 1,
          notes: r.notes || slideCnt
        });
        const pillTxt = slideCnt < 5 ? t('liveProof.pill3') : t('liveProof.pill');
        const displayTitle = s.name || live.title;
        const slidesBtn = live.googleSlidesUrl
          ? `<a class="card-btn card-btn--live" href="${escapeHtml(live.googleSlidesUrl)}" target="_blank" rel="noopener noreferrer">
               <span>${escapeHtml(t('liveProof.slidesBtn'))}</span>
               <svg class="ico ico--arrow" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
             </a>`
          : '';
        return `
          <article class="live-card" data-style-num="${escapeHtml(s.num)}">
            <div class="live-card__media" data-open-live="${escapeHtml(s.num)}" role="button" tabindex="0" aria-label="${escapeHtml(displayTitle)}">
              <img class="live-card__img" src="${escapeHtml(coverImg)}" alt="${escapeHtml(displayTitle)}" loading="lazy" />
            </div>
            <div class="live-card__body">
              <div class="live-card__top">
                <span class="live-pill">
                  <span class="live-dot live-dot--sm" aria-hidden="true"></span>
                  ${escapeHtml(pillTxt)}
                </span>
                <span class="live-card__num mono">#${escapeHtml(s.num)}</span>
              </div>
              <h3 class="live-card__title" data-open-live="${escapeHtml(s.num)}">${escapeHtml(displayTitle)}</h3>
              <p class="live-card__meta">${escapeHtml(summaryTxt)}</p>
              <div class="live-card__actions">
                <button class="card-btn card-btn--primary" type="button" data-open-live="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-layers" /></svg>
                  <span>${escapeHtml(t('liveProof.inspectBtn'))}</span>
                </button>
                ${slidesBtn}
                <button class="card-btn" type="button" data-copy-style-file="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
                  <span>${escapeHtml(t('liveProof.copyStyleBtn'))}</span>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderStyleGrid() {
    if (!els.styleGrid) return;
    const list = getFilteredStyles();
    if (els.galleryCountText) {
      els.galleryCountText.textContent = t('gallery.showingCount', { shown: list.length, total: STYLES.length });
    }
    if (els.galleryStatusTip) {
      const activeLayout = state.archetypeFilter !== 'all' ? getLayoutByKey(state.archetypeFilter) : null;
      els.galleryStatusTip.textContent = activeLayout
        ? t('gallery.tipFiltered', { layout: tLayout(activeLayout).label })
        : t('gallery.tipDefault');
    }

    const brandNudgeEl = document.getElementById('brandSearchNudge');
    if (brandNudgeEl) {
      if (state.search && BRAND_SEARCH_RE.test(state.search.trim())) {
        const nudgeText = t('gallery.brandNudge') || "Want your company's own colors?";
        const nudgeLink = t('gallery.brandNudgeLink') || 'Make a style with Style Maker ↓';
        brandNudgeEl.innerHTML = `<span>${escapeHtml(nudgeText)}</span> <a href="#make-your-own">${escapeHtml(nudgeLink)}</a>`;
        brandNudgeEl.hidden = false;
      } else {
        brandNudgeEl.hidden = true;
      }
    }

    if (!list.length) {
      els.styleGrid.innerHTML = '';
      if (els.emptyState) els.emptyState.hidden = false;
      return;
    }
    if (els.emptyState) els.emptyState.hidden = true;

    els.styleGrid.innerHTML = list
      .map((s) => {
        const nativeDeck = getNativeStyleDeck(s);
        const effSlides = nativeDeck && nativeDeck.slides && nativeDeck.slides.length ? nativeDeck.slides : (s.slides || []);
        const s1 = (effSlides[0] && effSlides[0].img) || (s.slides && s.slides[0] && s.slides[0].img) || '';
        const s2 = (effSlides[1] && effSlides[1].img) || (s.slides && s.slides[1] && s.slides[1].img) || s1;
        const s3 = (effSlides[2] && effSlides[2].img) || (s.slides && s.slides[2] && s.slides[2].img) || s1;
        const fontLabel = `${s.fonts?.title || 'Space Grotesk'} · ${s.fonts?.body || 'Inter'}`;
        const slideCount = effSlides.length || 3;
        const receiptLabel = t('gallery.card.receipt', { count: slideCount });
        const paletteHtml = (s.palette || [])
          .slice(0, 5)
          .map(
            (hex) =>
              `<button class="palette-dot" type="button" style="background:${escapeHtml(hex)}" title="${escapeHtml(t('gallery.card.copyColor', { hex }))}" aria-label="${escapeHtml(t('gallery.card.copyColor', { hex }))}" data-copy-hex="${escapeHtml(hex)}"></button>`
          )
          .join('');
        const liveTag = s.liveDeck
          ? `<span class="style-card__live-tag"><span class="live-dot live-dot--sm" aria-hidden="true"></span>${escapeHtml(t('gallery.card.liveTag'))}</span>`
          : '';
        const layoutDisplay = tLayout(s.archetype).label || s.archetypeShort || s.archetypeLabel;
        const archTag = layoutDisplay
          ? `<span class="mini-badge mini-badge--arch"><i class="mini-badge__dot" style="background:${escapeHtml(s.archetypeColor || '#3186FF')}"></i>${escapeHtml(t('gallery.card.shownIn', { layout: layoutDisplay }))}</span>`
          : '';
        const topicTxt = (nativeDeck && nativeDeck.topicNative) || tTopic(s.topic);
        const topicTag = topicTxt
          ? `<span class="mini-badge mini-badge--topic">${escapeHtml(topicTxt)}</span>`
          : '';
        const nativeTag = nativeDeck
          ? `<span class="mini-badge mini-badge--native">${escapeHtml(t('modal.nativeDeckBadge'))}</span>`
          : '';
        const copyStyleBtn = s.styleFileUrl
          ? `<button class="card-btn" type="button" data-copy-style-file="${escapeHtml(s.num)}" aria-label="${escapeHtml(t('gallery.card.copyStyle'))} ${escapeHtml(s.name)}">
               <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
               <span>${escapeHtml(t('gallery.card.copyStyle'))}</span>
             </button>`
          : '';
        const cardSlidesUrl = (nativeDeck && nativeDeck.slidesUrl) || s.googleSlidesUrl;
        const slidesLink = cardSlidesUrl
          ? `<a class="card-btn card-btn--live" href="${escapeHtml(cardSlidesUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(s.name)} Google Slides">
               <span>${escapeHtml(t('gallery.card.slides'))}</span>
               <svg class="ico ico--arrow" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
             </a>`
          : (s.pptxUrl
              ? `<a class="card-btn" href="${escapeHtml(s.pptxUrl)}" download="${escapeHtml(s.pptxName || '')}" aria-label="${escapeHtml(s.name)} .pptx">
                   <svg class="ico" aria-hidden="true"><use href="#i-download" /></svg>
                   <span>.pptx</span>
                 </a>`
              : '');

        return `
          <article class="style-card" data-style-num="${escapeHtml(s.num)}">
            <div class="style-card__media">
              <div class="style-card__cover" data-open-style="${escapeHtml(s.num)}" data-open-slide="0" role="button" tabindex="0" aria-label="${escapeHtml(s.name)} ${escapeHtml(t('gallery.card.cover'))}">
                <img class="style-card__img" src="${escapeHtml(s1)}" alt="${escapeHtml(s.name)}" loading="lazy" />
                <span class="slide-chip">${escapeHtml(t('gallery.card.cover'))}</span>
                <span class="style-card__hover-hint">${escapeHtml(t('gallery.card.hoverHint'))}</span>
              </div>
              <div class="style-card__subs">
                <div class="style-card__sub-tile" data-open-style="${escapeHtml(s.num)}" data-open-slide="1" role="button" tabindex="0" aria-label="${escapeHtml(s.name)} ${escapeHtml(t('gallery.card.table'))}">
                  <img class="style-card__img" src="${escapeHtml(s2)}" alt="${escapeHtml(s.name)}" loading="lazy" />
                  <span class="slide-chip">${escapeHtml(t('gallery.card.table'))}</span>
                </div>
                <div class="style-card__sub-tile" data-open-style="${escapeHtml(s.num)}" data-open-slide="2" role="button" tabindex="0" aria-label="${escapeHtml(s.name)} ${escapeHtml(t('gallery.card.takeaways'))}">
                  <img class="style-card__img" src="${escapeHtml(s3)}" alt="${escapeHtml(s.name)}" loading="lazy" />
                  <span class="slide-chip">${escapeHtml(t('gallery.card.takeaways'))}</span>
                </div>
              </div>
            </div>
            <div class="style-card__body">
              <div class="style-card__head-row">
                <div class="style-card__id-group">
                  <span class="style-card__num mono">#${escapeHtml(s.num)}</span>
                  ${liveTag}
                </div>
              </div>

              ${archTag || topicTag || nativeTag ? `<div class="style-card__tags">${archTag}${topicTag}${nativeTag}</div>` : ''}

              <h3 class="style-card__title" data-open-style="${escapeHtml(s.num)}">${escapeHtml(s.name)}</h3>

              <div class="style-card__badges">
                <div class="receipt-badge">
                  <svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>
                  <span>${escapeHtml(receiptLabel)}</span>
                </div>
              </div>

              <div class="style-card__footer">
                <button class="card-btn card-btn--primary card-btn--grow" type="button" data-open-style="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-layers" /></svg>
                  <span>${escapeHtml(t('gallery.card.inspect'))}</span>
                </button>
                ${copyStyleBtn}
                ${slidesLink}
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function getActiveDeck(style) {
    if (!style) return null;
    if (state.deckMode === 'live' && style.liveDeck && style.liveDeck.slides && style.liveDeck.slides.length) {
      return {
        isLiveView: true,
        isNativeDeck: false,
        slides: style.liveDeck.slides,
        receipt: style.liveDeck.receipt || style.receipt,
        pptxUrl: style.liveDeck.pptxUrl || style.pptxUrl,
        pptxName: style.liveDeck.pptxName || style.pptxName,
        googleSlidesUrl: style.liveDeck.googleSlidesUrl || null
      };
    }
    const nativeDeck = getNativeStyleDeck(style);
    if (nativeDeck && nativeDeck.slides && nativeDeck.slides.length) {
      const mergedSlides = (style.slides || []).map((orig, i) => {
        const ns = nativeDeck.slides[i];
        return ns
          ? {
              ...orig,
              img: ns.img || orig.img,
              boxes: Array.isArray(ns.boxes) && ns.boxes.length ? ns.boxes : orig.boxes,
              notes: ns.notes || orig.notes
            }
          : orig;
      });
      return {
        isLiveView: false,
        isNativeDeck: true,
        nativeTopic: nativeDeck.topicNative || '',
        slides: mergedSlides.length ? mergedSlides : nativeDeck.slides,
        receipt: nativeDeck.counts || style.receipt || {},
        pptxUrl: nativeDeck.pptxUrl || style.pptxUrl,
        pptxName: `${style.num}_${style.slug}_${state.lang}_editable.pptx`,
        googleSlidesUrl: nativeDeck.slidesUrl || style.googleSlidesUrl
      };
    }
    return {
      isLiveView: false,
      isNativeDeck: false,
      slides: style.slides || [],
      receipt: style.receipt || {},
      pptxUrl: style.pptxUrl,
      pptxName: style.pptxName,
      googleSlidesUrl: style.googleSlidesUrl || (style.liveDeck ? style.liveDeck.googleSlidesUrl : null)
    };
  }

  function getShortBoxTag(box) {
    const kind = box.kind || 'text';
    if (kind === 'table') return t('modal.boxTags.table');
    if (kind === 'art') return box.w >= 0.90 && box.h >= 0.85 ? t('modal.boxTags.artFull') : t('modal.boxTags.artLayer');
    if (kind === 'rule') return t('modal.boxTags.rule');
    if (state.lang === 'en') {
      if (box.shortLabel) return box.shortLabel;
      const lbl = (box.label || '').trim();
      if (lbl && lbl.length <= 16) return lbl;
    }
    return t('modal.boxTags.text');
  }

  function getBoxDescription(box, style) {
    if (!box) return '';
    const kind = box.kind || 'text';
    const detail = box.detail || box.label || '';
    if (kind === 'table') return t('modal.boxDesc.table');
    if (kind === 'art') return t('modal.boxDesc.art');
    if (kind === 'rule') return t('modal.boxDesc.rule');
    const snippet = detail && detail.toLowerCase() !== 'text box' ? ` "${detail.slice(0, 44)}${detail.length > 44 ? '...' : ''}"` : '';
    const fontHint = style?.fonts?.title ? ` (${style.fonts.title} / ${style.fonts.body})` : '';
    return t('modal.boxDesc.text', { snippet, fontHint });
  }

  function renderBoxMarkup(boxes, selectedIdx, compactHero = false) {
    // Filter out full-slide background texture boxes on hero preview so movable text/art pop clearly
    const filtered = (boxes || []).filter((b) => {
      if (!b || b.w <= 0 || b.h <= 0) return false;
      if (b.kind === 'rule' && boxes.length > 10) return false;
      if (compactHero && b.kind === 'art' && b.w >= 0.96 && b.h >= 0.96) return false;
      return true;
    });
    return {
      visibleBoxes: filtered,
      html: filtered
        .map((box, idx) => {
          const left = (box.x * 100).toFixed(3);
          const top = (box.y * 100).toFixed(3);
          const width = (box.w * 100).toFixed(3);
          const height = (box.h * 100).toFixed(3);
          const kind = box.kind || 'text';
          const topTight = box.y < 0.07 ? 'true' : 'false';
          const isTiny = (kind === 'text' && (box.h < 0.088 || box.w < 0.22)) || (kind === 'art' && (box.w < 0.14 || box.h < 0.16)) ? 'true' : 'false';
          const selectedClass = selectedIdx === idx ? ' is-selected' : '';
          const tagText = getShortBoxTag(box);
          return `
            <div class="xray-box${selectedClass}"
                 data-box-idx="${idx}"
                 data-kind="${escapeHtml(kind)}"
                 data-top-tight="${topTight}"
                 data-tiny="${isTiny}"
                 style="left:${left}%;top:${top}%;width:${width}%;height:${height}%;"
                 role="button"
                 tabindex="0"
                 aria-label="${escapeHtml(tagText)}">
              <span class="xray-tag">${escapeHtml(tagText)}</span>
              <span class="xray-handle xray-handle--tl"></span>
              <span class="xray-handle xray-handle--tc"></span>
              <span class="xray-handle xray-handle--tr"></span>
              <span class="xray-handle xray-handle--ml"></span>
              <span class="xray-handle xray-handle--mr"></span>
              <span class="xray-handle xray-handle--bl"></span>
              <span class="xray-handle xray-handle--bc"></span>
              <span class="xray-handle xray-handle--br"></span>
            </div>
          `;
        })
        .join('')
    };
  }

  function centerChildHorizontally(container, child) {
    if (!container || !child) return;
    const cRect = container.getBoundingClientRect();
    const elRect = child.getBoundingClientRect();
    if (!cRect.width || !elRect.width) return;
    const delta = (elRect.left + elRect.width / 2) - (cRect.left + cRect.width / 2);
    container.scrollLeft += delta;
  }

  function renderHeroStage() {
    if (!els.heroStageImg || !els.heroStageStrip) return;
    const featured = getHeroPool();
    if (!featured.length) return;

    if (!state.heroStyleNum || !featured.some((s) => s.num === state.heroStyleNum)) {
      const nativeFirst = state.lang !== 'en' ? featured.find((s) => Boolean(getNativeStyleDeck(s))) : null;
      state.heroStyleNum = (nativeFirst || featured[0]).num;
      state.heroLayoutKey = (nativeFirst || featured[0]).archetype || (LAYOUTS[0] && LAYOUTS[0].key);
    } else if (state.lang !== 'en' && !state.heroUserPicked) {
      const curSt = getStyleByNum(state.heroStyleNum);
      if (curSt && !getNativeStyleDeck(curSt)) {
        const nativeFirst = featured.find((s) => Boolean(getNativeStyleDeck(s)));
        if (nativeFirst) {
          state.heroStyleNum = nativeFirst.num;
          state.heroLayoutKey = nativeFirst.archetype || state.heroLayoutKey;
        }
      }
    }

    const activeStyle = getStyleByNum(state.heroStyleNum) || featured[0];
    if (!state.heroLayoutKey) {
      state.heroLayoutKey = activeStyle.archetype || (LAYOUTS[0] && LAYOUTS[0].key);
    }
    const activeLayout = getLayoutByKey(state.heroLayoutKey) || getLayoutByKey(activeStyle.archetype) || LAYOUTS[0];
    const custom = isCustomLayout(activeStyle, activeLayout?.key);
    const realCombo = getRealCombo(activeStyle, activeLayout?.key);
    const nativeDeck = !custom ? getNativeStyleDeck(activeStyle) : null;
    const activeSlide = realCombo
      ? realCombo.slides[0]
      : (nativeDeck && nativeDeck.slides && nativeDeck.slides[0]) || ((activeStyle.slides && activeStyle.slides[0]) || {});
    const activeLayoutLoc = tLayout(activeLayout);

    // Render 10-Layout Mini-Drawing Rail (Switching layout KEEPS the active art style!)
    if (els.heroArchetypeRail) {
      const p = activeStyle.preview || {};
      const svgColors = {
        bg: p.bg || activeStyle.bgHex || '#161b26',
        art: p.accent || activeStyle.accentHex || '#3186FF',
        ink: p.ink || '#f5f7fb',
        frame: p.frame || 'rgba(255,255,255,0.45)'
      };
      const ff7GloveSvg = `
        <span class="ff7-hand ff7-hand--layout" aria-hidden="true">
          <svg viewBox="0 0 36 28" width="26" height="20" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="ff7GloveShade" x1="6" y1="4" x2="14" y2="25" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#ffffff" />
                <stop offset="72%" stop-color="#f2f6ff" />
                <stop offset="100%" stop-color="#cbd9f6" />
              </linearGradient>
            </defs>
            <path d="M2.5 9.5 C2.5 8.1 3.6 7.2 5 7.2 L8.2 7.2 L8.2 21.8 L5 21.8 C3.6 21.8 2.5 20.8 2.5 19.4 Z" fill="#e6eeff" stroke="#101522" stroke-width="1.8" stroke-linejoin="round" />
            <line x1="5.4" y1="10.2" x2="5.4" y2="18.8" stroke="#8aa3d6" stroke-width="1.2" stroke-linecap="round" />
            <path d="M8.2 8.2 L12.2 5.2 C13.5 4.2 15.2 3.2 16.9 3.6 C18.2 3.9 18.6 5.2 17.8 6.4 L16.2 8.0 L31.2 8.0 C33.0 8.0 34.3 9.2 34.3 10.7 C34.3 12.2 33.0 13.4 31.2 13.4 L21.4 13.4 C22.5 13.8 23.2 14.7 23.1 15.8 C23.0 16.9 22.1 17.7 20.8 17.8 C21.8 18.3 22.3 19.2 22.1 20.2 C21.9 21.2 20.9 21.9 19.6 22.0 C20.3 22.5 20.6 23.3 20.2 24.1 C19.8 25.0 18.6 25.4 17.0 25.4 L11.4 25.4 C9.6 25.4 8.2 24.0 8.2 22.2 Z" fill="url(#ff7GloveShade)" stroke="#101522" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" />
            <path d="M16.2 13.4 L21.0 13.4 M16.4 17.7 L20.5 17.7 M15.8 21.8 L19.2 21.8" stroke="#6f89be" stroke-width="1.25" stroke-linecap="round" />
          </svg>
        </span>
      `;
      const showLayoutGlove = !state.heroLayoutLocked && !state.heroLayoutGloveDismissed;
      const activeIdx = LAYOUTS.findIndex((l) => activeLayout && l.key === activeLayout.key);
      const gloveTargetIdx = activeIdx >= 0 && activeIdx + 1 < LAYOUTS.length ? activeIdx + 1 : (activeIdx === 0 ? 1 : 0);
      els.heroArchetypeRail.innerHTML = LAYOUTS
        .map((l, idx) => {
          const active = activeLayout && l.key === activeLayout.key ? ' is-active' : '';
          const isHome = l.key === activeStyle.archetype;
          const svg = getLayoutSvg(l.key, svgColors);
          const loc = tLayout(l);
          const gloveHtml = showLayoutGlove && idx === gloveTargetIdx ? ff7GloveSvg : '';
          return `
            <button class="hero-rail-pill${active}${gloveHtml ? ' has-ff7-hand' : ''}" type="button" role="tab" aria-selected="${active ? 'true' : 'false'}" data-hero-layout="${escapeHtml(l.key)}" title="${escapeHtml(loc.label)}: ${escapeHtml(loc.tagline)}">
              ${gloveHtml}
              ${svg}
              <span>${escapeHtml(loc.label)}</span>
              ${isHome ? `<span class="hero-rail-pill__sample" title="${escapeHtml(t('hero.builtInSample'))}"></span>` : ''}
            </button>
          `;
        })
        .join('');
      const actHeroPill = els.heroArchetypeRail.querySelector('.hero-rail-pill.is-active');
      if (actHeroPill) {
        centerChildHorizontally(els.heroArchetypeRail, actHeroPill);
      }
    }

    if (els.heroStageDot) {
      els.heroStageDot.style.background = activeLayout?.color || activeStyle.archetypeColor || '#22c58b';
    }
    if (els.heroStageName) {
      els.heroStageName.textContent = `#${activeStyle.num} ${activeStyle.name}`;
    }
    if (els.heroStageArch) {
      els.heroStageArch.textContent = activeLayoutLoc.label || (activeStyle.archetypeLabel || '');
      els.heroStageArch.hidden = !els.heroStageArch.textContent;
    }
    if (els.heroPreviewBadge) {
      els.heroPreviewBadge.hidden = !custom || Boolean(realCombo);
    }
    if (els.heroStageTopic) {
      const heroTopic = (realCombo && ((realCombo.isNativeCombo && realCombo.topicNative) || tTopic(realCombo.topic))) || (nativeDeck && nativeDeck.topicNative) || tTopic(activeStyle.topic);
      if (heroTopic) {
        els.heroStageTopic.textContent = t('hero.sampleTopicPrefix', { topic: heroTopic });
        els.heroStageTopic.title = t('hero.sampleTopicTooltip');
        els.heroStageTopic.hidden = false;
      } else {
        els.heroStageTopic.hidden = true;
      }
    }
    if (els.heroCopyComboLbl) {
      els.heroCopyComboLbl.textContent = custom && activeLayout
        ? t('hero.copyCombo', { num: activeStyle.num, layout: activeLayoutLoc.label })
        : t('hero.copyStyle', { num: activeStyle.num });
    }
    if (els.heroStageHint) {
      els.heroStageHint.textContent = (realCombo || nativeDeck) && activeLayout
        ? t('hero.hintRealCombo', { layout: activeLayoutLoc.label })
        : custom && activeLayout
          ? t('hero.hintPreview')
          : t('hero.hintDefault');
    }

    if (custom && !realCombo && els.heroLivePreview && activeStyle.preview) {
      els.heroStageImg.hidden = true;
      els.heroLivePreview.innerHTML = renderLiveLayoutHtml(activeStyle, activeLayout, 0);
      els.heroLivePreview.hidden = false;
    } else {
      if (els.heroLivePreview) {
        els.heroLivePreview.hidden = true;
        els.heroLivePreview.innerHTML = '';
      }
      els.heroStageImg.hidden = false;
      els.heroStageImg.src = activeSlide.img || '';
      els.heroStageImg.alt = `${activeStyle.name} (${activeLayoutLoc.label}) Google Slides`;
    }

    const boxesForHero = custom && !realCombo && activeLayout?.sampleBoxes?.[0]
      ? activeLayout.sampleBoxes[0]
      : (activeSlide.boxes || []);

    if (els.heroXrayBtn) {
      els.heroXrayBtn.setAttribute('aria-checked', state.heroXrayOn ? 'true' : 'false');
    }
    if (els.heroXrayLayer) {
      els.heroXrayLayer.hidden = !state.heroXrayOn;
      els.heroXrayLayer.innerHTML = state.heroXrayOn ? renderBoxMarkup(boxesForHero, null, true).html : '';
    }

    els.heroStageStrip.innerHTML = featured
      .map((s) => {
        const sNative = getNativeStyleDeck(s);
        const sl = (sNative && sNative.slides && sNative.slides[0]) || (s.slides && s.slides[0]) || {};
        const active = s.num === activeStyle.num ? ' is-active' : '';
        const tag = `#${s.num}`;
        return `
          <button class="hero-thumb-btn${active}" type="button" data-hero-style="${escapeHtml(s.num)}" title="#${escapeHtml(s.num)} ${escapeHtml(s.name)}" aria-label="${escapeHtml(s.name)}">
            <img src="${escapeHtml(sl.img || '')}" alt="${escapeHtml(s.name)}" loading="lazy" />
            <span class="hero-thumb-btn__tag">${escapeHtml(tag)}</span>
          </button>
        `;
      })
      .join('');
  }

  function stepHeroStyle(delta) {
    const featured = getHeroPool();
    if (!featured.length) return;
    const idx = featured.findIndex((s) => s.num === state.heroStyleNum);
    const nextIdx = idx === -1 ? 0 : (idx + delta + featured.length) % featured.length;
    state.heroStyleNum = featured[nextIdx].num;
    renderHeroStage();
  }

  function renderXrayOverlay(slide, style) {
    if (!els.xrayLayer) return;
    const boxes = (slide && Array.isArray(slide.boxes) ? slide.boxes : []).filter((b) => b && b.w > 0 && b.h > 0);
    els.xrayToggleBtn.setAttribute('aria-checked', state.xrayOn ? 'true' : 'false');
    els.xrayLayer.hidden = !state.xrayOn;
    const xrayBarEl = document.getElementById('xrayBar');
    if (xrayBarEl) xrayBarEl.hidden = !state.xrayOn;

    if (!state.xrayOn) {
      els.xrayLayer.innerHTML = '';
      if (els.xrayInspector) {
        els.xrayInspector.textContent = t('modal.inspectorDefault', { count: boxes.length });
      }
      return;
    }

    const { visibleBoxes, html } = renderBoxMarkup(boxes, state.selectedBoxIdx, false);
    els.xrayLayer.innerHTML = html;

    if (els.xrayInspector) {
      const activeBox = state.selectedBoxIdx !== null ? visibleBoxes[state.selectedBoxIdx] : null;
      els.xrayInspector.textContent = activeBox
        ? getBoxDescription(activeBox, style)
        : t('modal.inspectorActive', { count: visibleBoxes.length });
    }
  }

  function renderModal() {
    const style = getStyleByNum(state.modalStyleNum);
    if (!style || !els.modal) return;

    const deck = getActiveDeck(style);
    const slides = deck.slides || [];
    if (state.slideIndex >= slides.length) state.slideIndex = 0;
    if (state.slideIndex < 0) state.slideIndex = Math.max(0, slides.length - 1);
    const slide = slides[state.slideIndex] || slides[0] || {};

    const activeLayout = getLayoutByKey(state.modalLayoutKey) || getLayoutByKey(style.archetype) || LAYOUTS[0];
    const activeLayoutLoc = tLayout(activeLayout);
    const custom = state.deckMode === 'standard' && isCustomLayout(style, activeLayout?.key);
    const realCombo = state.deckMode === 'standard' ? getRealCombo(style, activeLayout?.key) : null;
    const realSlide = realCombo ? (realCombo.slides[state.slideIndex] || realCombo.slides[0]) : null;
    const effectiveSlide = realSlide ? { ...slide, img: realSlide.img, boxes: realSlide.boxes || slide.boxes, notes: realSlide.notes || slide.notes } : slide;
    const isShowingNativeCombo = Boolean(custom && realCombo && realCombo.isNativeCombo);
    const isShowingNativeDeck = Boolean((!custom && deck.isNativeDeck) || isShowingNativeCombo);

    // Header
    els.modalStyleNum.textContent = `#${style.num}`;
    els.modalStyleName.textContent = style.name;
    els.modalStyleMedium.textContent = `${style.medium} · ${tFamily(style.family, style.familyLabel)}`;
    els.modalLiveBadge.hidden = !style.liveDeck;

    if (els.modalArchBadge) {
      const badgeLabel = activeLayoutLoc.label || style.archetypeShort || style.archetypeLabel;
      if (badgeLabel) {
        els.modalArchBadge.textContent = custom ? t('modal.customMixBadge', { layout: badgeLabel }) : badgeLabel;
        els.modalArchBadge.hidden = false;
      } else {
        els.modalArchBadge.hidden = true;
      }
    }
    const effectiveTopic = (realCombo && ((realCombo.isNativeCombo && realCombo.topicNative) || tTopic(realCombo.topic))) || (isShowingNativeDeck && deck.nativeTopic) || tTopic(style.topic);
    if (els.modalTopicBadge) {
      if (effectiveTopic) {
        els.modalTopicBadge.textContent = t('hero.sampleTopicPrefix', { topic: effectiveTopic });
        els.modalTopicBadge.title = t('hero.sampleTopicTooltip');
        els.modalTopicBadge.hidden = false;
      } else {
        els.modalTopicBadge.hidden = true;
      }
    }
    if (els.modalNativeBadge) {
      els.modalNativeBadge.textContent = t('modal.nativeDeckBadge');
      els.modalNativeBadge.hidden = !isShowingNativeDeck;
    }

    // Deck mode toggle (honestly label 3-slide live walkthroughs like #16 instead of "5-Slide Deck")
    const hasLiveSlides = Boolean(style.liveDeck && style.liveDeck.slides && style.liveDeck.slides.length);
    if (els.modalDeckModeSwitch) {
      els.modalDeckModeSwitch.hidden = !hasLiveSlides;
      const liveCnt = (style.liveDeck && (style.liveDeck.receipt?.slides || style.liveDeck.slideCount || style.liveDeck.slides?.length)) || 5;
      els.modalDeckModeSwitch.querySelectorAll('.deck-mode-btn').forEach((btn) => {
        const mode = btn.getAttribute('data-deck-mode');
        btn.classList.toggle('is-active', mode === state.deckMode);
        if (mode === 'live') {
          btn.textContent = liveCnt < 5 ? (t('modal.deckLive3') || 'Walkthrough') : (t('modal.deckLive') || '5-Slide Deck');
        }
      });
    }

    // Slide tabs
    if (els.modalSlideTabs) {
      els.modalSlideTabs.innerHTML = slides
        .map(
          (sl, i) => `
            <button class="slide-tab${i === state.slideIndex ? ' is-active' : ''}" type="button" role="tab" aria-selected="${i === state.slideIndex ? 'true' : 'false'}" data-slide-idx="${i}">
              ${escapeHtml(tSlideLabel(sl.label, i))}
            </button>
          `
        )
        .join('');
    }

    // Carousel dots
    if (els.modalSlideDots) {
      els.modalSlideDots.innerHTML = slides
        .map(
          (_, i) => `
            <button class="slide-dot${i === state.slideIndex ? ' is-active' : ''}" type="button" data-slide-idx="${i}" aria-label="${escapeHtml(t('modal.slideLabels.slidePrefix', { n: i + 1 }))}"></button>
          `
        )
        .join('');
    }

    // Slide image OR Live 390-Combo Layout Preview (real exported Gemini Notebook slide takes priority whenever ready!)
    const showLivePreview = Boolean(custom && !realCombo && els.modalLivePreview && style.preview && state.slideIndex < 3);
    if (showLivePreview) {
      if (els.modalSlideImg) els.modalSlideImg.hidden = true;
      els.modalLivePreview.innerHTML = renderLiveLayoutHtml(style, activeLayout, state.slideIndex);
      els.modalLivePreview.hidden = false;
      if (els.modalPreviewPill) {
        els.modalPreviewPill.textContent = t('modal.previewPill', { layout: activeLayoutLoc.label });
        els.modalPreviewPill.hidden = false;
      }
      if (els.modalPreviewNote) els.modalPreviewNote.hidden = false;
      if (els.modalSampleTopicNote) {
        if (state.lang !== 'en') {
          els.modalSampleTopicNote.textContent = t('modal.otherLayoutLangNote');
          els.modalSampleTopicNote.hidden = false;
        } else {
          els.modalSampleTopicNote.hidden = true;
        }
      }
    } else {
      if (els.modalLivePreview) {
        els.modalLivePreview.hidden = true;
        els.modalLivePreview.innerHTML = '';
      }
      if (els.modalPreviewPill) els.modalPreviewPill.hidden = true;
      if (els.modalPreviewNote) els.modalPreviewNote.hidden = true;
      if (els.modalSampleTopicNote) {
        if (!isShowingNativeDeck && state.lang !== 'en') {
          els.modalSampleTopicNote.innerHTML = `<strong>${escapeHtml(t('modal.sampleTopicStrong'))}</strong> ${escapeHtml(t('modal.otherLayoutLangNote'))}`;
          els.modalSampleTopicNote.hidden = false;
        } else if (effectiveTopic) {
          els.modalSampleTopicNote.innerHTML = `<strong>${escapeHtml(t('modal.sampleTopicStrong'))}</strong> ${escapeHtml(t('modal.sampleTopicBefore'))}<strong>${escapeHtml(effectiveTopic)}</strong>${escapeHtml(t('modal.sampleTopicAfter'))}`;
          els.modalSampleTopicNote.hidden = false;
        } else {
          els.modalSampleTopicNote.hidden = true;
        }
      }
      if (els.modalSlideImg) {
        els.modalSlideImg.hidden = false;
        els.modalSlideImg.src = effectiveSlide.img || '';
        els.modalSlideImg.alt = `${style.name} (${activeLayoutLoc.label}) ${tSlideLabel(effectiveSlide.label, state.slideIndex)}`;
      }
    }

    // Visual 10-Layout Picker inside Modal (hidden only during 5-Slide Live Deck view)
    if (els.modalLayoutPicker && els.modalLayoutRail) {
      const hidePicker = state.deckMode === 'live';
      els.modalLayoutPicker.hidden = hidePicker;
      if (!hidePicker) {
        const p = style.preview || {};
        const svgColors = {
          bg: p.bg || style.bgHex || '#161b26',
          art: p.accent || style.accentHex || '#3186FF',
          ink: p.ink || '#f5f7fb',
          frame: p.frame || 'rgba(255,255,255,0.45)'
        };
        els.modalLayoutRail.innerHTML = LAYOUTS.map((l) => {
          const isAct = activeLayout && l.key === activeLayout.key;
          const isHome = l.key === style.archetype;
          const loc = tLayout(l);
          return `
            <button class="layout-chip${isAct ? ' is-active' : ''}" type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" data-modal-layout="${escapeHtml(l.key)}" title="${escapeHtml(loc.label)}: ${escapeHtml(loc.tagline)}">
              ${isHome ? `<span class="layout-chip__sample">${escapeHtml(t('modal.sampleChipTag'))}</span>` : ''}
              ${getLayoutSvg(l.key, svgColors)}
              <span class="layout-chip__name">${escapeHtml(loc.label)}</span>
            </button>
          `;
        }).join('');
        const actModalChip = els.modalLayoutRail.querySelector('.layout-chip.is-active');
        if (actModalChip) {
          centerChildHorizontally(els.modalLayoutRail, actModalChip);
        }
        if (els.modalLayoutStatus) {
          els.modalLayoutStatus.textContent = custom && activeLayout
            ? t('modal.customMixStatus', { style: style.name, layout: activeLayoutLoc.label })
            : t('modal.sampleLayoutStatus', { layout: activeLayoutLoc.label });
          els.modalLayoutStatus.classList.toggle('is-custom', custom);
        }
        if (els.modalLayoutResetBtn) {
          els.modalLayoutResetBtn.hidden = !custom;
        }
      }
    }

    // X-Ray overlay (real Google Slides boxes whenever exported, canonical box map only for CSS previews!)
    const xraySlide = showLivePreview && activeLayout?.sampleBoxes?.[state.slideIndex]
      ? { ...effectiveSlide, boxes: activeLayout.sampleBoxes[state.slideIndex] }
      : effectiveSlide;
    renderXrayOverlay(xraySlide, style);

    // Speaker notes
    if (els.notesPanelHeading) {
      els.notesPanelHeading.textContent = t('modal.notesHeading', { label: tSlideLabel(effectiveSlide.label, state.slideIndex) });
    }
    if (els.modalSpeakerNotes) {
      els.modalSpeakerNotes.textContent = effectiveSlide.notes || t('modal.notesFallback');
    }

    // Download Style File (desktop & mobile) + live Combo Filename & Button Labels!
    const comboFileName = getComboFileName(style, activeLayout?.key);
    const styleDlTargets = [els.modalDownloadStyleBtn, els.mobileDownloadStyleBtn].filter(Boolean);
    for (const sBtn of styleDlTargets) {
      if (style.styleFileUrl) {
        sBtn.href = style.styleFileUrl;
        sBtn.setAttribute('download', comboFileName);
        sBtn.hidden = false;
      } else {
        sBtn.hidden = true;
      }
    }
    if (els.modalSecretMenuLink) {
      els.modalSecretMenuLink.href = `../gemini-notebook-secret-menu/#s${style.num}`;
    }

    // Download sample .pptx (for real live mixes & native decks, link directly to Google Slides native PPTX export!)
    if (els.modalDownloadPptxBtn) {
      const realPresMatch = realCombo && realCombo.slidesUrl && realCombo.slidesUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (realPresMatch) {
        const langSuffix = realCombo.isNativeCombo ? `_${state.lang}` : '';
        els.modalDownloadPptxBtn.href = `https://docs.google.com/presentation/d/${realPresMatch[1]}/export/pptx`;
        els.modalDownloadPptxBtn.setAttribute('download', `${style.num}_${style.slug}_${(activeLayout?.slug || 'mix').replace(/-/g, '_')}${langSuffix}_editable.pptx`);
        els.modalDownloadPptxBtn.hidden = false;
      } else if (deck.pptxUrl) {
        els.modalDownloadPptxBtn.href = deck.pptxUrl;
        els.modalDownloadPptxBtn.setAttribute('download', deck.pptxName || `${style.num}_${style.slug}_editable.pptx`);
        els.modalDownloadPptxBtn.hidden = false;
      } else {
        els.modalDownloadPptxBtn.hidden = true;
      }
    }

    const effectiveSlidesUrl = (realCombo && realCombo.slidesUrl) || deck.googleSlidesUrl;
    const liveSlidesTargets = [els.modalLiveSlidesBtn, els.mobileLiveSlidesBtn].filter(Boolean);
    for (const lBtn of liveSlidesTargets) {
      if (effectiveSlidesUrl) {
        lBtn.href = effectiveSlidesUrl;
        lBtn.hidden = false;
      } else {
        lBtn.hidden = true;
      }
    }
    if (els.modalCopyTipNote) {
      els.modalCopyTipNote.hidden = !effectiveSlidesUrl;
    }

    // Reset modal button copied states & sync Copy Style label to selected layout!
    [els.modalCopyStyleBtn, els.mobileCopyStyleBtn, els.modalCopyPromptBtn, els.mobileCopyPromptBtn].forEach((b) => {
      if (!b) return;
      b.classList.remove('is-copied');
      const sp = b.querySelector('span');
      if (sp) {
        if (b === els.modalCopyStyleBtn) {
          const lbl = custom && activeLayout ? t('modal.sideCopyCombo', { layout: activeLayoutLoc.label }) : t('modal.sideCopyStyle');
          b.dataset.origLabel = lbl;
          sp.textContent = lbl;
        } else if (b === els.mobileCopyStyleBtn) {
          const lbl = custom && activeLayout ? t('modal.mobileCopyCombo', { layout: activeLayoutLoc.label }) : t('modal.mobileCopyStyle');
          b.dataset.origLabel = lbl;
          sp.textContent = lbl;
        } else {
          const i18nKey = sp.getAttribute('data-i18n');
          const lbl = i18nKey ? t(i18nKey) : (b.dataset.origLabel || sp.textContent);
          b.dataset.origLabel = lbl;
          sp.textContent = lbl;
        }
      }
    });

    // Receipt checklist (uses real exported counts for live combos & native decks!)
    const r = (realCombo && realCombo.counts) || deck.receipt || {};
    const totalSlides = r.slides || slides.length || 3;
    const notesCount = r.notes ?? totalSlides;
    if (els.modalReceiptList) {
      els.modalReceiptList.innerHTML = `
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>${escapeHtml(t('modal.checkTextBoxes'))}</span>
          <span class="receipt-item__val mono">${escapeHtml(t('modal.checkTextBoxesVal', { n: r.textBoxes ?? 12 }))}</span>
        </li>
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>${escapeHtml(t('modal.checkTable'))}</span>
          <span class="receipt-item__val mono">${escapeHtml(t('modal.checkTableVal', { n: r.tables ?? 1 }))}</span>
        </li>
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>${escapeHtml(t('modal.checkNotes'))}</span>
          <span class="receipt-item__val mono">${escapeHtml(t('modal.checkNotesVal', { n: notesCount, total: totalSlides }))}</span>
        </li>
      `;
    }

    // Palette chips
    if (els.modalPaletteRow) {
      els.modalPaletteRow.innerHTML = (style.palette || [])
        .slice(0, 5)
        .map(
          (hex) => `
            <button class="palette-chip" type="button" data-copy-hex="${escapeHtml(hex)}" title="${escapeHtml(t('gallery.card.copyColor', { hex }))}">
              <span class="palette-chip__swatch" style="background:${escapeHtml(hex)}"></span>
              <span class="palette-chip__hex">${escapeHtml(hex.toUpperCase())}</span>
            </button>
          `
        )
        .join('');
    }

    // Fonts
    if (els.modalFontsGrid) {
      const f = style.fonts || {};
      els.modalFontsGrid.innerHTML = `
        <div class="font-chip">
          <span class="font-chip__role">${escapeHtml(t('modal.fontTitles'))}</span>
          <span class="font-chip__name" title="${escapeHtml(f.title || '')}">${escapeHtml(f.title || 'Space Grotesk')}</span>
        </div>
        <div class="font-chip">
          <span class="font-chip__role">${escapeHtml(t('modal.fontBody'))}</span>
          <span class="font-chip__name" title="${escapeHtml(f.body || '')}">${escapeHtml(f.body || 'Inter')}</span>
        </div>
        <div class="font-chip">
          <span class="font-chip__role">${escapeHtml(t('modal.fontNumbers'))}</span>
          <span class="font-chip__name" title="${escapeHtml(f.num || '')}">${escapeHtml(f.num || 'DM Sans')}</span>
        </div>
      `;
    }

    // Ready-to-paste localized one-sentence prompt (matches active 3-slide vs 5-slide deck mode!)
    if (els.modalPromptText) {
      els.modalPromptText.textContent = getModalRequest(style);
    }

    // Personalize visual 4-step modal quick guide to THIS exact style & active language!
    syncModalQuickGuideContent(style, realCombo ? realCombo.slides : slides);
    renderModalGuideStep();
  }

  function syncModalQuickGuideContent(style, slides) {
    if (!els.mgStage || !style) return;
    const activeLayout = getLayoutByKey(state.modalLayoutKey) || getLayoutByKey(style.archetype);
    const fn = getComboFileName(style, activeLayout?.key);
    const notesBase = (t('modal.guide.notesFile') || 'Your_Notes.pdf').replace(/\.[^.]+$/, '');
    const shortDeck = state.lang === 'en'
      ? `${(style.topic || style.name || 'My_Slides').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}.pptx`
      : `${notesBase}.pptx`;
    const coverImg = (slides && slides[0] && slides[0].img) || (style.slides && style.slides[0] && style.slides[0].img) || '';
    if (els.modalGuideHeading) els.modalGuideHeading.textContent = t('modal.guide.heading');
    if (els.mgStyleFile) els.mgStyleFile.textContent = fn;
    if (els.mgDoneTxt) {
      const readyTpl = t('modal.guide.readyInStudio', { file: '__FILE__' });
      const parts = readyTpl.split('__FILE__');
      els.mgDoneTxt.innerHTML = `${escapeHtml(parts[0] || '')}<strong id="mgDeckFile">${escapeHtml(shortDeck)}</strong>${escapeHtml(parts[1] || '')}`;
    } else if (els.mgDeckFile) {
      els.mgDeckFile.textContent = shortDeck;
    }
    if (els.mgStudioFile) els.mgStudioFile.textContent = shortDeck;
    if (els.mgGsTitle) els.mgGsTitle.textContent = `${style.name} · Google Slides`;
    if (els.mgSlideImg) {
      els.mgSlideImg.src = coverImg;
      els.mgSlideImg.alt = `${style.name} Google Slides`;
    }
  }

  function renderModalGuideStep() {
    if (!els.mgStage) return;
    els.mgStage.dataset.mgStep = String(mgStep);
    if (els.mgCounter) els.mgCounter.textContent = `${mgStep + 1} / 4`;
    if (els.mgPauseBtn) {
      els.mgPauseBtn.innerHTML = mgPaused
        ? `&#9654; ${escapeHtml(t('howItWorks.anim.play') || 'Play')}`
        : `&#10074;&#10074; ${escapeHtml(t('howItWorks.anim.pause') || 'Pause')}`;
    }
    els.mgStage.querySelectorAll('[data-mg-go]').forEach((b) => {
      const active = Number(b.getAttribute('data-mg-go')) === mgStep;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function startModalGuideLoop(resetTo = null) {
    clearTimeout(mgTimer);
    if (!els.mgStage) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof resetTo === 'number') {
      mgStep = ((resetTo % 4) + 4) % 4;
    } else if (reduced) {
      mgStep = 0;
    }
    renderModalGuideStep();
    if (mgPaused || reduced || !els.modal || els.modal.hidden) return;
    const durations = [3200, 3200, 3000, 3800];
    mgTimer = setTimeout(() => {
      mgStep = (mgStep + 1) % 4;
      startModalGuideLoop();
    }, durations[mgStep] || 3200);
  }

  function stopModalGuideLoop() {
    clearTimeout(mgTimer);
  }

  function syncModalUrl(style) {
    if (!style) return;
    try {
      const url = new URL(window.location.href);
      const activeLayout = getLayoutByKey(state.modalLayoutKey);
      const custom = isCustomLayout(style, activeLayout?.key);
      if (custom && activeLayout?.slug) {
        url.searchParams.set('style', style.num);
        url.searchParams.set('layout', activeLayout.slug);
        url.hash = '';
      } else {
        url.searchParams.delete('style');
        url.searchParams.delete('layout');
        url.hash = `#style-${style.num}`;
      }
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (_) {}
  }

  function openModal(num, options = {}) {
    const style = getStyleByNum(num);
    if (!style || !els.modal) return;

    state.modalStyleNum = style.num;
    state.modalLayoutClickCount = 0;
    els.modalLayoutPicker?.classList.remove('is-trace-stopped', 'is-interacted');
    state.deckMode = options.preferLive && style.liveDeck && style.liveDeck.slides?.length ? 'live' : 'standard';
    state.slideIndex = Number(options.slideIndex) || 0;
    const requestedLayout = options.layoutKey ? getLayoutByKey(options.layoutKey) : null;
    state.modalLayoutKey = requestedLayout ? requestedLayout.key : (style.archetype || (LAYOUTS[0] && LAYOUTS[0].key));
    if (typeof options.xrayOn === 'boolean') {
      state.xrayOn = options.xrayOn;
    }
    state.selectedBoxIdx = null;
    // Warm the style text cache so 1-tap Copy Style inside modal is 0ms instant on iOS Safari!
    fetchStyleText(style).catch(() => {});

    renderModal();
    els.modal.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => {
      const actChip = els.modalLayoutRail?.querySelector('.layout-chip.is-active');
      if (actChip) {
        centerChildHorizontally(els.modalLayoutRail, actChip);
      }
    });
    els.modalCloseBtn?.focus({ preventScroll: true });
    mgPaused = false;
    startModalGuideLoop(0);
    syncModalUrl(style);
  }

  function closeModal() {
    if (!els.modal || els.modal.hidden) return;
    stopModalGuideLoop();
    els.modal.hidden = true;
    document.body.classList.remove('modal-open');
    state.modalStyleNum = null;
    state.modalLayoutKey = null;
    state.modalLayoutClickCount = 0;
    els.modalLayoutPicker?.classList.remove('is-trace-stopped', 'is-interacted');
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('style')) { url.searchParams.delete('style'); changed = true; }
      if (url.searchParams.has('layout')) { url.searchParams.delete('layout'); changed = true; }
      if (url.hash && url.hash.startsWith('#style-')) { url.hash = ''; changed = true; }
      if (changed) history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (_) {}
  }

  function stepModalStyle(delta) {
    if (!state.modalStyleNum) return;
    const list = getFilteredStyles();
    const pool = list.length ? list : STYLES;
    const idx = pool.findIndex((s) => s.num === state.modalStyleNum);
    const nextIdx = idx === -1 ? 0 : (idx + delta + pool.length) % pool.length;
    const next = pool[nextIdx];
    openModal(next.num, { preferLive: state.deckMode === 'live' && Boolean(next.liveDeck), xrayOn: state.xrayOn });
  }

  function stepSlide(delta) {
    const style = getStyleByNum(state.modalStyleNum);
    if (!style) return;
    const deck = getActiveDeck(style);
    const len = deck.slides.length || 1;
    state.slideIndex = (state.slideIndex + delta + len) % len;
    state.selectedBoxIdx = null;
    renderModal();
  }

  function attachHorizontalSwipe(el, onLeft, onRight) {
    if (!el) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    el.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    el.addEventListener('touchend', (e) => {
      if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (dx < 0) onLeft();
        else onRight();
      }
    }, { passive: true });
  }

  // Event wiring
  function bindEvents() {
    // Track manual user scroll so async font-ready scroll restoration never fights the user
    window.addEventListener('wheel', () => { userScrolledSinceLangSwitch = true; }, { passive: true });
    window.addEventListener('touchmove', () => { userScrolledSinceLangSwitch = true; }, { passive: true });

    // 12-Language Switcher Pill
    els.langBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLangMenu();
    });

    els.langMenu?.addEventListener('click', (e) => {
      const opt = e.target.closest('.lang-option');
      if (!opt) return;
      const code = opt.getAttribute('data-lang');
      closeLangMenu(false);
      if (code && code !== state.lang) {
        setLanguage(code, { explicit: true });
      }
    });

    els.langMenu?.addEventListener('keydown', (e) => {
      const opts = Array.from(els.langMenu.querySelectorAll('.lang-option'));
      const curIdx = opts.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLangMenu(true);
      } else if (e.key === 'ArrowDown' && opts.length) {
        e.preventDefault();
        opts[(curIdx + 1 + opts.length) % opts.length].focus();
      } else if (e.key === 'ArrowUp' && opts.length) {
        e.preventDefault();
        opts[(curIdx - 1 + opts.length) % opts.length].focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (els.langMenu && !els.langMenu.hidden && els.langSwitcher && !els.langSwitcher.contains(e.target)) {
        closeLangMenu(false);
      }
    });

    // Global Proofs language filter pills
    els.globalProofsPills?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-gp-filter]');
      if (!pill) return;
      state.globalProofFilter = pill.getAttribute('data-gp-filter') || 'all';
      renderGlobalProofsSection();
    });

    // Hero live stage controls
    els.heroXrayBtn?.addEventListener('click', () => {
      state.heroXrayOn = !state.heroXrayOn;
      renderHeroStage();
    });

    els.heroStageCanvas?.addEventListener('click', () => {
      if (state.heroStyleNum) {
        openModal(state.heroStyleNum, {
          preferLive: false,
          xrayOn: state.heroXrayOn,
          layoutKey: state.heroLayoutKey
        });
      }
    });

    els.heroCopyComboBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      resetCopyBtn(els.heroCopyReqBtn);
      const style = getStyleByNum(state.heroStyleNum);
      if (style) copyStyleFileText(style, els.heroCopyComboBtn, true, state.heroLayoutKey);
    });

    els.heroCopyReqBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      resetCopyBtn(els.heroCopyComboBtn);
      copyText(getUniversalRequest(), els.heroCopyReqBtn, t('toasts.copiedRequest'), true);
    });

    els.nextStepCloseBtn?.addEventListener('click', () => hideNextStepBar());
    els.nextStepShowHowBtn?.addEventListener('click', () => openHowSheet());
    els.howSheetCloseBtn?.addEventListener('click', () => closeHowSheet());
    els.howToSheet?.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-how-sheet]')) closeHowSheet();
    });
    els.howSheetRecopyBtn?.addEventListener('click', async () => {
      const style = lastCopiedStyleNum ? getStyleByNum(lastCopiedStyleNum) : null;
      if (!style) return;
      const txt = await getFinalStyleText(style, lastCopiedLayoutKey);
      if (txt) {
        try { await navigator.clipboard.writeText(txt); } catch (_) {}
        els.howSheetRecopyBtn.textContent = t('toasts.copiedPersist') || '✓ Copied';
        setTimeout(() => {
          if (els.howSheetRecopyBtn) els.howSheetRecopyBtn.textContent = t('howSheet.recopyStyle') || 'Copy style again';
        }, 2200);
      }
    });
    els.howSheetCopyReqBtn?.addEventListener('click', async () => {
      const style = lastCopiedStyleNum ? getStyleByNum(lastCopiedStyleNum) : null;
      const reqText = style ? getModalRequest(style) : getUniversalRequest();
      try {
        await navigator.clipboard.writeText(reqText);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = reqText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      markCopiedButton(els.howSheetCopyReqBtn, true);
    });
    els.howSheetInspectBtn?.addEventListener('click', () => {
      const num = lastCopiedStyleNum;
      const lKey = lastCopiedLayoutKey;
      closeHowSheet();
      if (num) openModal(num, { preferLive: false, layoutKey: lKey });
    });
    els.copyAgentPromptBtn?.addEventListener('click', () => {
      const prompt = 'Read https://raw.githubusercontent.com/bevelez/gemini-notebook-editable-slides/main/llms.txt and https://raw.githubusercontent.com/bevelez/gemini-notebook-editable-slides/main/AGENTS.md, then pick the best editable slide style and layout for my topic and give me the ready-to-use .md style file and steps (or load it via the official Gemini Notebook API/MCP server if configured).';
      copyText(prompt, els.copyAgentPromptBtn, t('footer.agentCopied') || 'Agent prompt copied!');
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.howToSheet && !els.howToSheet.hidden) {
        closeHowSheet();
      }
    });

    document.querySelectorAll('[data-rail-target]').forEach((arrowBtn) => {
      arrowBtn.addEventListener('click', () => {
        const targetId = arrowBtn.getAttribute('data-rail-target');
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;
        if (targetId === 'heroArchetypeRail') {
          state.heroLayoutGloveDismissed = true;
          document.getElementById('heroLayoutRailWrap')?.classList.add('is-interacted');
          const hand = targetEl.querySelector('.ff7-hand');
          if (hand) hand.classList.add('is-dismissed');
        }
        const dir = Number(arrowBtn.getAttribute('data-rail-dir')) || 1;
        targetEl.scrollBy({ left: dir * 280, behavior: 'smooth' });
      });
    });

    // Stop the gentle horizontal scroll-peek as soon as the user touches or scrolls either layout rail
    const markHeroLayoutInteracted = () => {
      document.getElementById('heroLayoutRailWrap')?.classList.add('is-interacted');
      if (!state.heroLayoutGloveDismissed) {
        state.heroLayoutGloveDismissed = true;
        const hand = els.heroArchetypeRail?.querySelector('.ff7-hand');
        if (hand) hand.classList.add('is-dismissed');
      }
    };
    els.heroArchetypeRail?.addEventListener('pointerdown', markHeroLayoutInteracted, { passive: true });
    els.heroArchetypeRail?.addEventListener('touchstart', markHeroLayoutInteracted, { passive: true });
    els.heroArchetypeRail?.addEventListener('wheel', markHeroLayoutInteracted, { passive: true });

    const markModalLayoutInteracted = () => {
      els.modalLayoutPicker?.classList.add('is-interacted');
    };
    els.modalLayoutRail?.addEventListener('pointerdown', markModalLayoutInteracted, { passive: true });
    els.modalLayoutRail?.addEventListener('touchstart', markModalLayoutInteracted, { passive: true });
    els.modalLayoutRail?.addEventListener('wheel', markModalLayoutInteracted, { passive: true });

    els.heroStageStrip?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hero-style]');
      if (!btn) return;
      state.heroUserPicked = true;
      state.heroStyleNum = btn.getAttribute('data-hero-style');
      const st = getStyleByNum(state.heroStyleNum);
      if (!state.heroLayoutLocked && st) {
        state.heroLayoutKey = st.archetype;
      }
      renderHeroStage();
    });

    els.heroArchetypeRail?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hero-layout]');
      if (!btn) return;
      hideToast();
      state.heroLayoutKey = btn.getAttribute('data-hero-layout');
      state.heroLayoutLocked = true;
      state.heroLayoutGloveDismissed = true;
      state.heroLayoutClickCount += 1;
      const heroWrap = document.getElementById('heroLayoutRailWrap');
      heroWrap?.classList.add('is-interacted');
      if (state.heroLayoutClickCount >= 3) {
        heroWrap?.classList.add('is-trace-stopped');
      }
      renderHeroStage();
    });

    els.modalLayoutRail?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-modal-layout]');
      if (!btn) return;
      const style = getStyleByNum(state.modalStyleNum);
      if (!style) return;
      hideToast();
      state.modalLayoutClickCount += 1;
      els.modalLayoutPicker?.classList.add('is-interacted');
      if (state.modalLayoutClickCount >= 2) {
        els.modalLayoutPicker?.classList.add('is-trace-stopped');
      }
      state.modalLayoutKey = btn.getAttribute('data-modal-layout');
      state.selectedBoxIdx = null;
      renderModal();
      syncModalUrl(style);
    });

    els.modalLayoutResetBtn?.addEventListener('click', () => {
      const style = getStyleByNum(state.modalStyleNum);
      if (!style) return;
      hideToast();
      state.modalLayoutKey = style.archetype;
      state.selectedBoxIdx = null;
      renderModal();
      syncModalUrl(style);
    });

    attachHorizontalSwipe(els.heroStageCanvas, () => stepHeroStyle(1), () => stepHeroStyle(-1));
    attachHorizontalSwipe(els.slideStage, () => stepSlide(1), () => stepSlide(-1));

    // Theme toggle
    els.themeToggleBtn?.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // Family filter pills
    els.filterPills?.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      state.filter = btn.getAttribute('data-filter') || 'all';
      els.filterPills.querySelectorAll('.filter-pill').forEach((p) => {
        const active = p === btn;
        p.classList.toggle('is-active', active);
        p.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderStyleGrid();
    });

    // 10-Layout Archetype filter pills
    els.archFilterRow?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-arch-filter]');
      if (!btn) return;
      state.archetypeFilter = btn.getAttribute('data-arch-filter') || 'all';
      renderArchetypeFilters();
      renderStyleGrid();
    });

    // Search
    els.searchInput?.addEventListener('input', (e) => {
      state.search = e.target.value;
      if (els.searchClearBtn) els.searchClearBtn.hidden = !state.search;
      renderStyleGrid();
    });

    els.searchClearBtn?.addEventListener('click', () => {
      state.search = '';
      if (els.searchInput) els.searchInput.value = '';
      els.searchClearBtn.hidden = true;
      renderStyleGrid();
      els.searchInput?.focus();
    });

    els.resetFiltersBtn?.addEventListener('click', () => {
      state.filter = 'all';
      state.archetypeFilter = 'all';
      state.search = '';
      if (els.searchInput) els.searchInput.value = '';
      if (els.searchClearBtn) els.searchClearBtn.hidden = true;
      els.filterPills?.querySelectorAll('.filter-pill').forEach((p) => {
        const active = p.getAttribute('data-filter') === 'all';
        p.classList.toggle('is-active', active);
        p.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderArchetypeFilters();
      renderStyleGrid();
    });

    // Sort buttons
    document.querySelectorAll('.sort-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.sort = btn.getAttribute('data-sort') || 'number';
        document.querySelectorAll('.sort-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderStyleGrid();
      });
    });

    // Global delegated clicks for cards & modal
    document.addEventListener('click', (e) => {
      const hexBtn = e.target.closest('[data-copy-hex]');
      if (hexBtn) {
        e.stopPropagation();
        const hex = hexBtn.getAttribute('data-copy-hex');
        copyText(hex, null, t('toasts.copiedColor', { hex }));
        return;
      }

      const copyStyleFileBtn = e.target.closest('[data-copy-style-file]');
      if (copyStyleFileBtn) {
        e.stopPropagation();
        const style = getStyleByNum(copyStyleFileBtn.getAttribute('data-copy-style-file'));
        if (style) copyStyleFileText(style, copyStyleFileBtn, false);
        return;
      }

      const copyStyleBtn = e.target.closest('[data-copy-style]');
      if (copyStyleBtn) {
        e.stopPropagation();
        const style = getStyleByNum(copyStyleBtn.getAttribute('data-copy-style'));
        if (style) copyText(getUniversalRequest(), copyStyleBtn, t('toasts.copiedPromptCard'));
        return;
      }

      const openLiveTrigger = e.target.closest('[data-open-live]');
      if (openLiveTrigger) {
        openModal(openLiveTrigger.getAttribute('data-open-live'), { preferLive: true });
        return;
      }

      const copyComboBtn = e.target.closest('[data-copy-combo-style]');
      if (copyComboBtn) {
        e.stopPropagation();
        const style = getStyleByNum(copyComboBtn.getAttribute('data-copy-combo-style'));
        const lKey = copyComboBtn.getAttribute('data-copy-combo-layout');
        if (style) copyStyleFileText(style, copyComboBtn, false, lKey);
        return;
      }

      const openStyleTrigger = e.target.closest('[data-open-style]');
      if (openStyleTrigger) {
        const slideIdx = Number(openStyleTrigger.getAttribute('data-open-slide') || 0);
        const lKey = openStyleTrigger.getAttribute('data-open-layout') || null;
        openModal(openStyleTrigger.getAttribute('data-open-style'), { preferLive: false, slideIndex: slideIdx, layoutKey: lKey });
        return;
      }

      if (e.target.closest('[data-close-modal="true"]')) {
        closeModal();
        return;
      }

      const slideTab = e.target.closest('[data-slide-idx]');
      if (slideTab) {
        state.slideIndex = Number(slideTab.getAttribute('data-slide-idx')) || 0;
        state.selectedBoxIdx = null;
        renderModal();
        return;
      }

      const deckModeBtn = e.target.closest('[data-deck-mode]');
      if (deckModeBtn) {
        state.deckMode = deckModeBtn.getAttribute('data-deck-mode') || 'standard';
        state.slideIndex = 0;
        state.selectedBoxIdx = null;
        renderModal();
        return;
      }

      const xrayBox = e.target.closest('.xray-box');
      if (xrayBox) {
        const idx = Number(xrayBox.getAttribute('data-box-idx'));
        state.selectedBoxIdx = idx;
        const style = getStyleByNum(state.modalStyleNum);
        const deck = getActiveDeck(style);
        const slide = getActiveXraySlide(style, deck);
        renderXrayOverlay(slide, style);
      }
    });

    function getActiveXraySlide(style, deck) {
      const slide = deck?.slides?.[state.slideIndex];
      if (!slide) return slide;
      const activeLayout = getLayoutByKey(state.modalLayoutKey);
      const custom = state.deckMode === 'standard' && isCustomLayout(style, activeLayout?.key);
      const realCombo = state.deckMode === 'standard' ? getRealCombo(style, activeLayout?.key) : null;
      if (realCombo) {
        const rs = realCombo.slides[state.slideIndex] || realCombo.slides[0];
        if (rs) {
          return { ...slide, img: rs.img || slide.img, boxes: rs.boxes || slide.boxes, notes: rs.notes || slide.notes };
        }
      }
      if (custom && activeLayout?.sampleBoxes?.[state.slideIndex]) {
        return { ...slide, boxes: activeLayout.sampleBoxes[state.slideIndex] };
      }
      return slide;
    }

    // Hover inspector on X-Ray boxes
    els.xrayLayer?.addEventListener('mouseover', (e) => {
      const xrayBox = e.target.closest('.xray-box');
      if (!xrayBox) return;
      const idx = Number(xrayBox.getAttribute('data-box-idx'));
      const style = getStyleByNum(state.modalStyleNum);
      const deck = getActiveDeck(style);
      const slide = getActiveXraySlide(style, deck);
      const boxes = (slide?.boxes || []).filter((b) => b && b.w > 0 && b.h > 0 && (b.kind !== 'rule' || slide.boxes.length <= 12));
      if (els.xrayInspector && boxes[idx]) {
        els.xrayInspector.textContent = getBoxDescription(boxes[idx], style);
      }
    });

    // Keyboard support for clickable media cards
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const target = e.target;
        if (target && target.matches('[data-open-style], [data-open-live]')) {
          e.preventDefault();
          target.click();
        }
      }
    });

    // Modal controls
    els.modalCloseBtn?.addEventListener('click', closeModal);
    els.modalPrevStyleBtn?.addEventListener('click', () => stepModalStyle(-1));
    els.modalNextStyleBtn?.addEventListener('click', () => stepModalStyle(1));
    els.slidePrevBtn?.addEventListener('click', () => stepSlide(-1));
    els.slideNextBtn?.addEventListener('click', () => stepSlide(1));

    els.xrayToggleBtn?.addEventListener('click', () => {
      state.xrayOn = !state.xrayOn;
      state.selectedBoxIdx = null;
      const style = getStyleByNum(state.modalStyleNum);
      const deck = getActiveDeck(style);
      const slide = getActiveXraySlide(style, deck);
      renderXrayOverlay(slide, style);
    });

    const copyModalPrompt = (btn, persist = false) => {
      const style = getStyleByNum(state.modalStyleNum);
      if (style) {
        // Clear sibling Style Copy state so phone users never see both buttons stuck on "Copied"!
        resetCopyBtn(els.modalCopyStyleBtn);
        resetCopyBtn(els.mobileCopyStyleBtn);
        copyText(getModalRequest(style), btn, t('toasts.copiedRequest'), persist);
        startModalGuideLoop(1);
      }
    };

    const copyModalStyleFile = (btn) => {
      const style = getStyleByNum(state.modalStyleNum);
      if (style) {
        // Clear sibling Prompt Copy state so phone users never see both buttons stuck on "Copied"!
        resetCopyBtn(els.modalCopyPromptBtn);
        resetCopyBtn(els.mobileCopyPromptBtn);
        copyStyleFileText(style, btn, true, state.modalLayoutKey);
        startModalGuideLoop(0);
      }
    };

    els.mgStage?.querySelectorAll('[data-mg-go]').forEach((b) => {
      b.addEventListener('click', () => {
        startModalGuideLoop(Number(b.getAttribute('data-mg-go')) || 0);
      });
    });

    els.mgPauseBtn?.addEventListener('click', () => {
      mgPaused = !mgPaused;
      if (mgPaused) {
        stopModalGuideLoop();
        renderModalGuideStep();
      } else {
        startModalGuideLoop();
      }
    });

    els.modalCopyStyleBtn?.addEventListener('click', () => copyModalStyleFile(els.modalCopyStyleBtn));
    els.mobileCopyStyleBtn?.addEventListener('click', () => copyModalStyleFile(els.mobileCopyStyleBtn));
    els.modalCopyPromptBtn?.addEventListener('click', () => copyModalPrompt(els.modalCopyPromptBtn, true));
    els.mobileCopyPromptBtn?.addEventListener('click', () => copyModalPrompt(els.mobileCopyPromptBtn, true));
    els.modalPromptBoxCopyBtn?.addEventListener('click', () => copyModalPrompt(els.modalPromptBoxCopyBtn, false));

    [els.modalDownloadStyleBtn, els.mobileDownloadStyleBtn].forEach((dl) => {
      dl?.addEventListener('click', (e) => {
        const style = getStyleByNum(state.modalStyleNum);
        if (style && isCustomLayout(style, state.modalLayoutKey)) {
          e.preventDefault();
          downloadComboStyleFile(style, state.modalLayoutKey);
          return;
        }
        showToast(t('toasts.savedMd'), 3800);
      });
    });

    if (els.wfCopyReqBtn) {
      const doCopyWfReq = (ev) => {
        ev.stopPropagation();
        copyText(getUniversalRequest(), els.wfCopyReqBtn, t('toasts.copiedRequestSame'));
      };
      els.wfCopyReqBtn.addEventListener('click', doCopyWfReq);
      els.wfCopyReqBtn.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          doCopyWfReq(ev);
        }
      });
    }

    // Global modal & language menu shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.langMenu && !els.langMenu.hidden) {
        closeLangMenu(true);
        return;
      }
      if (!els.modal || els.modal.hidden) return;
      if (e.key === 'Escape') {
        closeModal();
      } else if (e.key === 'ArrowLeft') {
        stepSlide(-1);
      } else if (e.key === 'ArrowRight') {
        stepSlide(1);
      } else if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        els.xrayToggleBtn?.click();
      }
    });
  }

  function handleInitialHash() {
    // Support shareable ?style=32&layout=split-angle links as well as #style-32
    try {
      const params = new URLSearchParams(window.location.search || '');
      const qStyle = params.get('style');
      const qLayout = params.get('layout');
      if (qStyle && /^\d{1,2}$/.test(qStyle)) {
        const num = qStyle.padStart(2, '0');
        const layout = qLayout ? getLayoutBySlug(qLayout) : null;
        openModal(num, { preferLive: false, layoutKey: layout ? layout.key : null });
        return;
      }
    } catch (_) {}

    const hash = window.location.hash || '';
    const m = hash.match(/^#style-(\d{1,2})(?:-(live))?(?:-(xray))?$/i);
    if (!m) return;
    const num = m[1].padStart(2, '0');
    openModal(num, {
      preferLive: Boolean(m[2]),
      xrayOn: Boolean(m[3])
    });
  }

  function initWorkflowMiniAnim() {
    const slot = document.getElementById('esWorkflowAnimSlot');
    if (!slot) return null;

    const WF_GEOM = [
      {
        s1: './assets/thumbs/15_1990s_theatrical_gouache_s1.webp',
        s2: './assets/thumbs/15_1990s_theatrical_gouache_s2.webp',
        s3: './assets/thumbs/15_1990s_theatrical_gouache_s3.webp',
        titleBox: { x: 4.2, y: 13.4, w: 48.2, h: 26.7 },
        statBox: { x: 3.8, y: 77.6, w: 22.8, h: 11.4 },
        editBefore: '31%',
        editAfter: '33%',
        editBg: '#1b4634',
        editInk: '#f7c659'
      },
      {
        s1: './assets/thumbs/01_ukiyoe_edo_woodblock_s1.webp',
        s2: './assets/thumbs/01_ukiyoe_edo_woodblock_s2.webp',
        s3: './assets/thumbs/01_ukiyoe_edo_woodblock_s3.webp',
        titleBox: { x: 5.8, y: 13.7, w: 38.0, h: 19.6 },
        statBox: { x: 3.5, y: 60.1, w: 11.2, h: 16.8 },
        editBefore: '7',
        editAfter: '8',
        editBg: '#efe6d2',
        editInk: '#8c2b1e'
      },
      {
        s1: './assets/thumbs/07_stained_glass_mosaic_s1.webp',
        s2: './assets/thumbs/07_stained_glass_mosaic_s2.webp',
        s3: './assets/thumbs/07_stained_glass_mosaic_s3.webp',
        titleBox: { x: 3.9, y: 56.1, w: 41.4, h: 22.5 },
        statBox: { x: 46.8, y: 57.2, w: 17.6, h: 21.6 },
        editBefore: '2,000',
        editAfter: '2,100',
        editBg: '#281433',
        editInk: '#f5c84c'
      }
    ];

    const DURATIONS = [3200, 3600, 3200, 5600];
    const CURSOR_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M5 3L19 12.2L12.3 13.7L9.4 20L5 3Z" fill="#ffffff" stroke="#0d1117" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const SLIDERS_SVG = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="2" y1="5" x2="14" y2="5"/><circle cx="6" cy="5" r="1.5" fill="currentColor"/><line x1="2" y1="11" x2="14" y2="11"/><circle cx="11" cy="11" r="1.5" fill="currentColor"/></svg>';

    let step = 0;
    let phase = 'b';
    let styleIdx = 0;
    let paused = false;
    let stepTimer = null;
    let phaseTimer = null;

    function getWfStyles() {
      const locStyles = t('howItWorks.anim.styles');
      const arr = Array.isArray(locStyles) ? locStyles : [];
      return WF_GEOM.map((g, i) => ({ ...g, ...(arr[i] || {}) }));
    }

    const st0 = getWfStyles()[0];
    const pillsHtml = getWfStyles().map((s, i) =>
      `<button type="button" class="wf-style-pill${i === 0 ? ' is-active' : ''}" data-wf-style="${i}">${escapeHtml(s.pill || '')}</button>`
    ).join('');

    slot.innerHTML = `
      <div class="wf-stage" data-step="0" data-phase="b">
        <div class="wf-meta">
          <div class="wf-meta__left">
            <div class="wf-dots">
              ${[0, 1, 2, 3].map((i) => `<button type="button" class="wf-dot${i === 0 ? ' is-active' : ''}" data-wf-dot="${i}" aria-label="Step ${i + 1}"></button>`).join('')}
            </div>
            <span class="wf-counter mono" data-wf="counter">1 / 4</span>
          </div>
          <div class="wf-meta__right">
            <div class="wf-style-bar">${pillsHtml}</div>
            <button type="button" class="wf-pause-btn" data-wf="restartBtn" aria-label="Restart animation">&#8634; Restart</button>
            <button type="button" class="wf-pause-btn" data-wf="pauseBtn">&#10074;&#10074; Pause</button>
          </div>
        </div>

        <div class="wf-callout" aria-live="polite">
          <span class="wf-callout__dot"></span>
          <span data-wf="callout"></span>
        </div>

        <div class="wf-viewport">
          <div class="wf-scene wf-scene--nb">
            <div class="wf-nb-bar">
              <div class="wf-nb-bar__left">
                <svg class="gn-logo wf-gn-ico" viewBox="0 0 183 132" aria-hidden="true"><use href="#gn-logo" /></svg>
                <span class="wf-nb-bar__title" data-wf="nbTitle">${escapeHtml(st0.nbTitle || '')}</span>
              </div>
              <div class="wf-nb-bar__right">
                <span class="wf-nb-chip" data-wf="nbShare">Share</span>
                <span class="wf-nb-avatar"></span>
              </div>
            </div>

            <div class="wf-nb-panes">
              <div class="wf-nb-pane wf-nb-pane--sources">
                <div class="wf-nb-pane__head"><span data-wf="srcHead">Sources</span><span class="wf-nb-pane__sub mono" data-wf="srcCount">2 / 2</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-wf="srcNotes">${escapeHtml(st0.srcNotes || '')}</span></div>
                    <span class="wf-src-tag" data-wf="yourFileTag">Your file</span>
                  </div>
                  <div class="wf-src-row wf-src-row--style">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-wf="srcStyle">${escapeHtml(st0.srcStyle || '')}</span></div>
                    <span class="wf-src-tag" data-wf="styleFileTag">Style file</span>
                  </div>
                  <div class="wf-src-helper" data-wf="srcHelper">Gemini Notebook only reads checked files.</div>
                </div>
              </div>

              <div class="wf-nb-pane wf-nb-pane--chat">
                <div class="wf-nb-pane__head"><span data-wf="chatHead">Gemini Notebook Chat</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-chat-prompt" data-wf="chatPrompt">${escapeHtml(getUniversalRequest())}</div>
                  <div class="wf-chat-working"><span class="wf-chat-working__dot"></span><span data-wf="chatWorking">Building 5 slides with speaker notes...</span></div>
                  <div class="wf-chat-reply">
                    <div class="wf-chat-thoughts"><span class="wf-chat-thoughts__dot"></span><span data-wf="chatMade">Made 5 slides with speaker notes</span></div>
                    <div class="wf-chat-art">
                      <div class="wf-chat-art-card"><img data-wf="imgS1" src="${escapeHtml(st0.s1)}" alt="Slide 1" /><span data-wf="artS1">Slide 1 · Cover</span></div>
                      <div class="wf-chat-art-card"><img data-wf="imgS2" src="${escapeHtml(st0.s2)}" alt="Slide 2" /><span data-wf="artS2">Slide 2 · Table</span></div>
                    </div>
                  </div>
                  <div class="wf-chat-done"><span class="wf-pptx-badge">P</span><span data-wf="doneFile">${escapeHtml(st0.fileName || '')}</span></div>
                  <div class="wf-composer">
                    <span class="wf-composer__input" data-wf="askPlaceholder">Ask Gemini Notebook Chat...</span>
                    <div class="wf-composer__bar">
                      <span class="wf-composer__left"><span class="wf-sliders">${SLIDERS_SVG}</span><span data-wf="composerSrc">2 sources</span></span>
                      <span class="wf-send-btn">&#8593;</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="wf-nb-pane wf-nb-pane--studio">
                <div class="wf-nb-pane__head"><span data-wf="studioHead">Studio</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-studio-tiles">
                    <span class="wf-studio-tile wf-studio-tile--audio"><i></i><span data-wf="tileAudio">Audio</span></span>
                    <span class="wf-studio-tile wf-studio-tile--slides"><i></i><span data-wf="tileSlides">Slide Deck</span></span>
                  </div>
                  <div class="wf-studio-card">
                    <div class="wf-studio-card__top">
                      <div class="wf-studio-card__info">
                        <span class="wf-pptx-badge">P</span>
                        <div style="min-width:0">
                          <div class="wf-studio-name" data-wf="studioFile">${escapeHtml(st0.fileName || '')}</div>
                          <div class="wf-studio-sub" data-wf="studioSub">3 slides · Notes</div>
                        </div>
                      </div>
                      <span class="wf-studio-dots">&#8942;</span>
                    </div>
                    <div class="wf-studio-menu">
                      <div class="wf-studio-menu-item" data-wf="menuRename">Rename</div>
                      <div class="wf-studio-menu-item is-selected"><span class="wf-gs-mini"></span><span data-wf="menuExport">Export to Google Slides</span></div>
                      <div class="wf-studio-menu-item" data-wf="menuDownload">Download</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="wf-scene wf-scene--gslides">
            <div class="wf-gs-shell">
              <div class="wf-gs-topbar">
                <div class="wf-gs-topbar__left">
                  <span class="wf-gs-doc-ico"></span>
                  <div>
                    <div class="wf-gs-title" data-wf="gsTitle">${escapeHtml(st0.gsTitle || '')}</div>
                    <div class="wf-gs-menus" data-wf="gsMenus"><span>File</span><span>Edit</span><span>View</span><span>Insert</span><span>Format</span><span>Slide</span></div>
                  </div>
                </div>
                <div class="wf-gs-topbar__right">
                  <span class="wf-gs-pill" data-wf="gsSlideshow">Slideshow</span>
                  <span class="wf-gs-pill wf-gs-pill--share" data-wf="gsShare">Share</span>
                </div>
              </div>
              <div class="wf-gs-toolbar">
                <span>+</span><span class="wf-gs-sep"></span>
                <span>&#8630;</span><span>&#8631;</span><span class="wf-gs-sep"></span>
                <span class="wf-gs-tb-on">T</span><span data-wf="gsImg">Img</span><span class="wf-gs-sep"></span>
                <span>DM Sans</span><span>18</span><span><strong>B</strong></span>
              </div>
              <div class="wf-gs-workspace">
                <div class="wf-gs-filmstrip">
                  <div class="wf-gs-thumb-row"><span class="mono">1</span><div class="wf-gs-thumb is-active"><img data-wf="t1" src="${escapeHtml(st0.s1)}" alt="Slide 1" /></div></div>
                  <div class="wf-gs-thumb-row"><span class="mono">2</span><div class="wf-gs-thumb"><img data-wf="t2" src="${escapeHtml(st0.s2)}" alt="Slide 2" /></div></div>
                  <div class="wf-gs-thumb-row"><span class="mono">3</span><div class="wf-gs-thumb"><img data-wf="t3" src="${escapeHtml(st0.s3)}" alt="Slide 3" /></div></div>
                </div>
                <div class="wf-gs-main">
                  <div class="wf-gs-canvas">
                    <div class="wf-gs-frame">
                      <img data-wf="mainSlide" src="${escapeHtml(st0.s1)}" alt="Google Slides" />
                      <div class="wf-gs-box" data-wf="titleBox"></div>
                      <div class="wf-gs-box wf-gs-box--edit" data-wf="statBox">
                        <span class="wf-gs-edit-pill" data-wf="editPill">Edited: 31% &#8594; 33%</span>
                        <span class="wf-gs-live-val" data-wf="liveVal">33%<span class="wf-gs-caret"></span></span>
                        <span class="wf-h wf-h-tl"></span><span class="wf-h wf-h-tr"></span>
                        <span class="wf-h wf-h-bl"></span><span class="wf-h wf-h-br"></span>
                      </div>
                    </div>
                  </div>
                  <div class="wf-gs-notes">
                    <span class="wf-gs-notes__lbl" data-wf="gsNotesLbl">Speaker notes</span>
                    <span class="wf-gs-notes__txt" data-wf="gsNote">${escapeHtml(st0.note || '')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="wf-cursor">${CURSOR_SVG}</div>
        </div>
      </div>
    `;

    const root = slot.querySelector('.wf-stage');
    const q = (k) => root.querySelector(`[data-wf="${k}"]`);
    const stepBtns = Array.from(document.querySelectorAll('[data-wf-go]'));

    function applyLocale() {
      const styles = getWfStyles();
      root.querySelectorAll('[data-wf-style]').forEach((b, i) => {
        if (styles[i] && styles[i].pill) b.textContent = styles[i].pill;
      });
      q('nbShare').textContent = t('howItWorks.anim.share');
      q('srcHead').textContent = t('howItWorks.anim.sources');
      q('yourFileTag').textContent = t('howItWorks.anim.yourFile');
      q('styleFileTag').textContent = t('howItWorks.anim.styleFile');
      q('srcHelper').textContent = t('howItWorks.anim.sourcesHelper');
      q('chatHead').textContent = t('howItWorks.anim.chat');
      q('chatPrompt').textContent = getUniversalRequest();
      q('chatWorking').textContent = t('howItWorks.anim.working');
      q('chatMade').textContent = t('howItWorks.anim.made');
      q('artS1').textContent = t('howItWorks.anim.slide1Cover');
      q('artS2').textContent = t('howItWorks.anim.slide2Table');
      q('askPlaceholder').textContent = t('howItWorks.anim.askPlaceholder');
      q('studioHead').textContent = t('howItWorks.anim.studio');
      q('tileAudio').textContent = t('howItWorks.anim.tileAudio');
      q('tileSlides').textContent = t('howItWorks.anim.tileSlides');
      q('studioSub').textContent = t('howItWorks.anim.studioSub');
      q('menuRename').textContent = t('howItWorks.anim.menuRename');
      q('menuExport').textContent = t('howItWorks.anim.menuExport');
      q('menuDownload').textContent = t('howItWorks.anim.menuDownload');
      const menus = t('howItWorks.anim.gsMenus');
      if (Array.isArray(menus) && menus.length) {
        q('gsMenus').innerHTML = menus.map((m) => `<span>${escapeHtml(m)}</span>`).join('');
      }
      q('gsSlideshow').textContent = t('howItWorks.anim.gsSlideshow');
      q('gsShare').textContent = t('howItWorks.anim.gsShare');
      q('gsImg').textContent = t('howItWorks.anim.gsImg');
      q('gsNotesLbl').textContent = t('howItWorks.anim.gsSpeakerNotes');
      applyStyle();
    }

    function applyStyle() {
      const styles = getWfStyles();
      const st = styles[styleIdx] || styles[0];
      q('nbTitle').textContent = st.nbTitle || '';
      q('srcNotes').textContent = st.srcNotes || '';
      q('srcStyle').textContent = st.srcStyle || '';
      q('doneFile').textContent = st.fileName || '';
      q('studioFile').textContent = st.fileName || '';
      q('gsTitle').textContent = st.gsTitle || '';
      q('gsNote').textContent = st.note || '';
      q('imgS1').src = st.s1;
      q('imgS2').src = st.s2;
      q('t1').src = st.s1;
      q('t2').src = st.s2;
      q('t3').src = st.s3;
      q('mainSlide').src = st.s1;
      const tb = q('titleBox');
      tb.style.left = `${st.titleBox.x}%`;
      tb.style.top = `${st.titleBox.y}%`;
      tb.style.width = `${st.titleBox.w}%`;
      tb.style.height = `${st.titleBox.h}%`;
      const sb = q('statBox');
      sb.style.left = `${st.statBox.x}%`;
      sb.style.top = `${st.statBox.y}%`;
      sb.style.width = `${st.statBox.w}%`;
      sb.style.height = `${st.statBox.h}%`;
      const lv = q('liveVal');
      lv.style.background = st.editBg;
      lv.style.color = st.editInk;
      lv.innerHTML = `${escapeHtml(st.editAfter)}<span class="wf-gs-caret"></span>`;
      root.querySelectorAll('[data-wf-style]').forEach((b, i) => b.classList.toggle('is-active', i === styleIdx));
      sync();
    }

    function sync() {
      const styles = getWfStyles();
      const st = styles[styleIdx] || styles[0];
      const callouts = t('howItWorks.anim.callouts') || [];
      const oneSrc = step === 0 && phase === 'a';
      q('srcCount').textContent = oneSrc ? '1 / 2' : '2 / 2';
      q('composerSrc').textContent = oneSrc ? t('howItWorks.anim.oneSource') : t('howItWorks.anim.twoSources');
      q('counter').textContent = t('howItWorks.anim.stepOf', { n: step + 1, total: 4 }) || `Step ${step + 1} of 4`;
      q('callout').textContent = (Array.isArray(callouts) && callouts[step]) || '';
      q('editPill').textContent = (step === 3 && phase === 'b')
        ? t('howItWorks.anim.gsEdited', { before: st.editBefore, after: st.editAfter })
        : t('howItWorks.anim.gsClickEdit');
      q('pauseBtn').innerHTML = paused
        ? `&#9654; ${escapeHtml(t('howItWorks.anim.play') || 'Play')}`
        : `&#10074;&#10074; ${escapeHtml(t('howItWorks.anim.pause') || 'Pause')}`;
      const wfRb = q('restartBtn');
      if (wfRb) wfRb.innerHTML = `&#8634; ${escapeHtml(t('howItWorks.anim.restart') || 'Restart')}`;
      root.dataset.step = String(step);
      root.dataset.phase = phase;
      root.querySelectorAll('[data-wf-dot]').forEach((d, i) => d.classList.toggle('is-active', i === step));
      stepBtns.forEach((b) => {
        const active = Number(b.dataset.wfGo) === step;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    function tick() {
      clearTimeout(stepTimer);
      clearTimeout(phaseTimer);
      if (paused) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const dur = DURATIONS[step];
      phaseTimer = setTimeout(() => {
        phase = 'b';
        sync();
      }, Math.round(dur * 0.42));
      stepTimer = setTimeout(() => {
        step = (step + 1) % 4;
        phase = 'a';
        sync();
        tick();
      }, dur);
    }

    function goTo(newStep, newPhase = 'b') {
      step = ((newStep % 4) + 4) % 4;
      phase = newPhase;
      sync();
      tick();
    }

    stepBtns.forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.wfGo), 'b')));
    root.querySelectorAll('[data-wf-dot]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.wfDot), 'b')));
    root.querySelectorAll('[data-wf-style]').forEach((b) => b.addEventListener('click', () => {
      styleIdx = Number(b.dataset.wfStyle);
      applyStyle();
    }));
    q('pauseBtn').addEventListener('click', () => {
      paused = !paused;
      sync();
      tick();
    });
    q('restartBtn')?.addEventListener('click', () => {
      paused = false;
      goTo(0, 'a');
    });

    applyLocale();
    tick();
    return { applyLocale };
  }

  function initStyleMakerMiniAnim() {
    const slot = document.getElementById('smWorkflowAnimSlot');
    if (!slot) return null;

    const DURATIONS = [3000, 3800, 4200];
    const wpa = getStyleByNum('19') || STYLES[0] || { slides: [] };
    const smS1 = (wpa.slides && wpa.slides[0] && wpa.slides[0].img) || './assets/thumbs/15_1990s_theatrical_gouache_s1.webp';
    const smS2 = (wpa.slides && wpa.slides[1] && wpa.slides[1].img) || './assets/thumbs/15_1990s_theatrical_gouache_s2.webp';
    const smS3 = (wpa.slides && wpa.slides[2] && wpa.slides[2].img) || './assets/thumbs/15_1990s_theatrical_gouache_s3.webp';
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let step = reduced ? 2 : 0;
    let paused = false;
    let timer = null;

    slot.innerHTML = `
      <div class="sm-stage" data-sm-step="${step}">
        <div class="wf-meta">
          <div class="wf-meta__left">
            <div class="wf-dots">
              ${[0, 1, 2].map((i) => `<button type="button" class="wf-dot${i === step ? ' is-active' : ''}" data-sm-dot="${i}" aria-label="Step ${i + 1}"></button>`).join('')}
            </div>
            <span class="wf-counter mono" data-sm="counter">${step + 1} / 3</span>
          </div>
          <div class="wf-meta__right">
            <button type="button" class="wf-pause-btn" data-sm="restartBtn" aria-label="Restart animation">&#8634; Restart</button>
            <button type="button" class="wf-pause-btn" data-sm="pauseBtn">&#10074;&#10074; Pause</button>
          </div>
        </div>

        <div class="wf-callout" aria-live="polite">
          <span class="wf-callout__dot sm-callout__dot"></span>
          <span data-sm="callout"></span>
        </div>

        <div class="sm-viewport">
          <div class="wf-nb-bar">
            <div class="wf-nb-bar__left">
              <svg class="gn-logo wf-gn-ico" viewBox="0 0 183 132" aria-hidden="true"><use href="#gn-logo" /></svg>
              <span class="wf-nb-bar__title" data-sm="nbTitle">Style Maker</span>
            </div>
            <div class="wf-nb-bar__right">
              <span class="wf-nb-chip" data-sm="nbChip">Public Notebook</span>
              <span class="wf-nb-avatar"></span>
            </div>
          </div>

          <div class="sm-panes">
            <div class="wf-nb-pane sm-pane-sources">
              <div class="wf-nb-pane__head"><span data-sm="srcHead">Sources</span><span class="wf-nb-pane__sub mono" data-sm="srcCount">2 / 2</span></div>
              <div class="wf-nb-pane__body">
                <div class="sm-src-group sm-src-group--maker">
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-sm="guideFile">Style_Maker_Guide</span></div>
                    <span class="wf-src-tag" data-sm="guideTag">Ready to use</span>
                  </div>
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-sm="specFile">Editable_Slides_Spec</span></div>
                    <span class="wf-src-tag" data-sm="specTag">Built in</span>
                  </div>
                  <div class="wf-src-helper" data-sm="helper">Nothing to install or configure.</div>
                </div>

                <div class="sm-src-group sm-src-group--yours">
                  <div class="sm-add-pill" data-sm="addPill">+ Add sources &rarr; Copied text</div>
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-sm="tripFile">Trip_Notes.pdf</span></div>
                    <span class="wf-src-tag" data-sm="yourFileTag">Your file</span>
                  </div>
                  <div class="wf-src-row wf-src-row--style sm-new-style-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-sm="customStyleFile">Park_Poster.md</span></div>
                    <span class="wf-src-tag" data-sm="customStyleTag">Your custom style</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="wf-nb-pane sm-pane-chat">
              <div class="wf-nb-pane__head"><span data-sm="chatHead">Gemini Notebook Chat</span></div>
              <div class="wf-nb-pane__body sm-chat-body">
                <div class="sm-prompt-bubble" data-sm="promptBubble">1970s national park poster in warm ochre, pine green, and sunlit sky blue</div>

                <div class="sm-reply-card">
                  <div class="sm-reply-top">
                    <span class="sm-reply-badge" data-sm="replyBadge">Style file ready</span>
                    <span class="sm-copy-chip" data-sm="copyChip">Copy reply</span>
                  </div>
                  <div class="sm-reply-name mono" data-sm="replyFileName">Park_Poster.md</div>
                  <div class="sm-swatches" aria-hidden="true">
                    <span style="background:#D95A2B"></span>
                    <span style="background:#F2B63D"></span>
                    <span style="background:#1E6B52"></span>
                    <span style="background:#5899C4"></span>
                    <span style="background:#FAF3E3"></span>
                  </div>
                  <div class="sm-reply-meta" data-sm="replyMeta">Works in Google Slides &amp; Studio Slide Deck</div>
                </div>

                <div class="sm-ready-strip">
                  <div class="sm-ready-head" data-sm="readyHead">Ready to build slides in your custom look</div>
                  <div class="sm-ready-thumbs">
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS1)}" alt="Cover" loading="lazy" /><span data-sm="thumbCover">Cover</span></div>
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS2)}" alt="Table" loading="lazy" /><span data-sm="thumbTable">Table</span></div>
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS3)}" alt="Notes" loading="lazy" /><span data-sm="thumbNotes">Notes</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const root = slot.querySelector('.sm-stage');
    const q = (k) => root.querySelector(`[data-sm="${k}"]`);
    const stepBtns = Array.from(document.querySelectorAll('[data-sm-go]'));

    function applyLocale() {
      q('srcHead').textContent = t('styleMaker.anim.sources');
      q('guideFile').textContent = t('styleMaker.anim.guideFile');
      q('guideTag').textContent = t('styleMaker.anim.guideTag');
      q('specFile').textContent = t('styleMaker.anim.specFile');
      q('specTag').textContent = t('styleMaker.anim.specTag');
      q('helper').textContent = t('styleMaker.anim.helper');
      q('addPill').textContent = t('styleMaker.anim.addPill');
      q('tripFile').textContent = t('styleMaker.anim.tripFile');
      q('yourFileTag').textContent = t('styleMaker.anim.yourFileTag');
      q('customStyleFile').textContent = t('styleMaker.anim.customStyleFile');
      q('customStyleTag').textContent = t('styleMaker.anim.customStyleTag');
      q('chatHead').textContent = t('styleMaker.anim.chat');
      q('promptBubble').textContent = t('styleMaker.anim.promptBubble');
      q('replyBadge').textContent = t('styleMaker.anim.replyBadge');
      q('replyFileName').textContent = t('styleMaker.anim.customStyleFile');
      q('replyMeta').textContent = t('styleMaker.anim.replyMeta');
      q('readyHead').textContent = t('styleMaker.anim.readyHead');
      q('thumbCover').textContent = t('styleMaker.anim.thumbCover');
      q('thumbTable').textContent = t('styleMaker.anim.thumbTable');
      q('thumbNotes').textContent = t('styleMaker.anim.thumbNotes');
      sync();
    }

    function sync() {
      const callouts = t('styleMaker.anim.callouts') || [];
      root.dataset.smStep = String(step);
      q('counter').textContent = t('howItWorks.anim.stepOf', { n: step + 1, total: 3 }) || `Step ${step + 1} of 3`;
      q('callout').textContent = (Array.isArray(callouts) && callouts[step]) || '';
      q('nbTitle').textContent = step === 2 ? t('styleMaker.anim.nbTitleYours') : t('styleMaker.anim.nbTitleMaker');
      q('nbChip').textContent = step === 2 ? t('styleMaker.anim.nbChipInserted') : t('styleMaker.anim.nbChipPublic');
      q('srcCount').textContent = '2 / 2';
      q('copyChip').textContent = step === 2 ? t('styleMaker.anim.copiedReply') : t('styleMaker.anim.copyReply');
      q('pauseBtn').innerHTML = paused
        ? `&#9654; ${escapeHtml(t('howItWorks.anim.play') || 'Play')}`
        : `&#10074;&#10074; ${escapeHtml(t('howItWorks.anim.pause') || 'Pause')}`;
      const smRb = q('restartBtn');
      if (smRb) smRb.innerHTML = `&#8634; ${escapeHtml(t('howItWorks.anim.restart') || 'Restart')}`;
      root.querySelectorAll('[data-sm-dot]').forEach((d, i) => d.classList.toggle('is-active', i === step));
      stepBtns.forEach((b) => {
        const active = Number(b.dataset.smGo) === step;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    function tick() {
      clearTimeout(timer);
      if (paused || reduced) return;
      timer = setTimeout(() => {
        step = (step + 1) % 3;
        sync();
        tick();
      }, DURATIONS[step]);
    }

    function goTo(idx) {
      step = ((idx % 3) + 3) % 3;
      sync();
      tick();
    }

    stepBtns.forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.smGo))));
    root.querySelectorAll('[data-sm-dot]').forEach((d) => d.addEventListener('click', () => goTo(Number(d.dataset.smDot))));
    q('pauseBtn').addEventListener('click', () => {
      paused = !paused;
      sync();
      tick();
    });
    q('restartBtn')?.addEventListener('click', () => {
      paused = false;
      goTo(0);
    });

    applyLocale();
    tick();
    return { applyLocale };
  }

  function init() {
    state.locale = getBaseEnglish();
    applyTheme(state.theme);
    updateCounts();
    wfAnimApi = initWorkflowMiniAnim();
    smAnimApi = initStyleMakerMiniAnim();
    bindEvents();

    const initialLang = resolveInitialLocale();
    setLanguage(initialLang, { updateUrl: false }).then(() => {
      handleInitialHash();
    });
    window.addEventListener('hashchange', handleInitialHash);
  }

  init();
})();
