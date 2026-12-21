/* ==========================================================================
   Learn Gemini Notebook (bevelez.ai/start/) - window.GN_ANIMATIONS
   Unified 3-Pane Wayfinding Engine (.gna-nb3) + Lockstep Step-Sync Loop
   13 Bespoke 60fps Micro-UI Animations (Hero B2 preserved + 12 Step-Synced)
   100% Live Translatable DOM Text · Native Arabic RTL · Zero Hardcoded Copy
   ========================================================================== */
(function (global) {
  'use strict';

  var uidCounter = 0;
  var observer = null;
  var mountedStages = new Set();
  var stageMeta = new WeakMap();
  var visibilityBound = false;
  var DEFAULT_STEP_MS = 2600;

  var STEP_COUNTS = {
    'anim-0b-how-it-works': 3,
    'anim-1b-first-notebook': 5,
    'anim-1-workspace-map': 3,
    'anim-2-add-sources': 3,
    'anim-3-checkbox-spotlight': 3,
    'anim-4-citations': 3,
    'anim-5-save-note': 3,
    'anim-6-studio-formats': 4,
    'anim-6b-slide-revise': 3,
    'anim-6c-editable-slides': 4,
    'anim-7-mobile-capture': 3,
    'anim-8-mobile-live': 3,
    'anim-9-golden-share': 3,
    'anim-10-power-agent': 4,
    'anim-11-connectors-pro': 3
  };

  function nextUid() {
    uidCounter += 1;
    return 'gna' + uidCounter;
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function prefersReducedMotion() {
    try {
      return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function resolveLocale(localeObj) {
    if (localeObj && typeof localeObj === 'object') return localeObj;
    if (global.GN_LEARN_I18N && global.GN_LEARN_I18N.en) return global.GN_LEARN_I18N.en;
    return {};
  }

  function getAnimDict(localeObj) {
    var loc = resolveLocale(localeObj);
    return (loc && loc.animations) || {};
  }

  function getHeroDict(localeObj) {
    var loc = resolveLocale(localeObj);
    return (loc && loc.hero && loc.hero.diagram) || {};
  }

  function getPaneLabels(animDict) {
    var a1 = (animDict && animDict.anim1) || {};
    return {
      sources: a1.sources || 'Sources',
      chat: a1.chat || 'Chat',
      studio: a1.studio || 'Studio'
    };
  }

  function getChromeLabels(animDict) {
    var c = (animDict && animDict.chrome) || {};
    return {
      createBtn: c.createBtn || 'Create',
      shareBtn: c.shareBtn || 'Share',
      noteBtn: c.noteBtn || 'Note',
      createNoteBtn: c.createNoteBtn || 'Create note',
      selectAll: c.selectAll || 'Select all',
      askPlaceholder: c.askPlaceholder || 'Ask or create...',
      askLongPlaceholder: c.askLongPlaceholder || 'Ask a question or create...',
      searchWebPh: c.searchWebPh || 'Search the web for new sources',
      web: c.web || 'Web',
      fastResearch: c.fastResearch || 'Fast Research',
      thoughts: c.thoughts || 'Thoughts',
      sourcesCountWord: c.sourcesCountWord || 'sources',
      courseAudio: c.courseAudio || 'Course Audio',
      join: c.join || 'Join',
      interactive: c.interactive || 'Interactive',
      toSheets: c.toSheets || '→ Sheets',
      flashcards: c.flashcards || 'Flashcards',
      quiz: c.quiz || 'Quiz',
      slideOf: c.slideOf || 'Slide 3 / 6',
      slide3Bullets: c.slide3Bullets || 'Slide 3 → 3 bullets',
      audioOffline: c.audioOffline || 'Audio Offline',
      readOnly: c.readOnly || 'Read-only',
      shareTitle: c.shareTitle || 'Share notebook',
      anyoneLink: c.anyoneLink || 'Anyone with a link',
      restricted: c.restricted || 'Restricted',
      viewerAccess: c.viewerAccess || 'Viewer (Read & Chat)',
      allowCopies: c.allowCopies || 'Allow copies',
      copyLink: c.copyLink || 'Copy link',
      chatView: c.chatView || 'Chat view',
      runsCode: c.runsCode || 'runs code & builds chart',
      downloadFiles: c.downloadFiles || 'Download .xlsx / .pptx / .png',
      saveTo: c.saveTo || 'Save to',
      chapterLink: c.chapterLink || 'Chapter 4 links directly to Q3 roadmap',
      ebookCitations: c.ebookCitations || 'E-book + Drive Docs → [1] citations',
      nbTitle0b: c.nbTitle0b || 'My Study & Trip Hub',
      nbTitle1b: c.nbTitle1b || 'Biology 101',
      nbTitle1: c.nbTitle1 || 'Weekend Trip Plan',
      nbTitle2: c.nbTitle2 || 'Sleep & Energy',
      nbTitle3: c.nbTitle3 || 'Exam Prep',
      nbTitle4: c.nbTitle4 || 'Coffee & Tea Lab',
      nbTitle6: c.nbTitle6 || 'Coral Reefs',
      nbTitle10: c.nbTitle10 || 'Research Lab',
      nbTitle11: c.nbTitle11 || 'Design Library',
      stepAria: c.stepAria || 'Step',
      stepsAria: c.stepsAria || 'Animation steps'
    };
  }

  /* Official Gemini Notebook triple-arch SVG logo (verbatim path geometry, unique defs IDs) */
  function gnLogoSvg(uid, extraClass) {
    var cId = 'gn_c_' + uid;
    var gId = 'gn_g_' + uid;
    var cls = 'gna-gn-logo' + (extraClass ? ' ' + extraClass : '');
    return (
      '<svg class="' + cls + '" viewBox="0 0 183 132" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<g clip-path="url(#' + cId + ')">' +
          '<path d="M11.1833 96.9908L11.1406 91.3642C11.1406 46.9808 47.1214 11 91.5048 11C135.888 11 171.869 46.9808 171.869 91.3642V96.9908" stroke="#3186FF" stroke-width="20.7701" stroke-miterlimit="10"/>' +
          '<path d="M11.174 96.99L11.1406 92.5904C11.1406 57.8861 39.807 30.7158 73.979 30.7158C108.151 30.7158 135.854 58.4184 135.854 92.5904L135.847 96.99" stroke="#4FA0FF" stroke-width="20.7701" stroke-miterlimit="10"/>' +
          '<path d="M146.232 125.379C146.232 128.688 143.55 131.37 140.241 131.37L131.454 131.37C128.145 131.37 125.462 128.688 125.462 125.379L125.462 96.9883L146.232 96.9883L146.232 125.379Z" fill="#4FA0FF"/>' +
          '<path d="M182.229 125.379C182.229 128.688 179.546 131.37 176.237 131.37L167.45 131.37C164.141 131.37 161.458 128.688 161.458 125.379L161.458 96.9883L182.229 96.9883L182.229 125.379Z" fill="#3186FF"/>' +
          '<path d="M54.1701 40.3701C84.8 40.3702 109.699 64.9027 110.293 95.3906H110.313V125.379C110.313 128.688 107.63 131.37 104.321 131.37H95.5334C92.2247 131.37 89.5423 128.688 89.5421 125.379V96.5049C89.5352 76.9737 73.7013 61.1398 54.1701 61.1396C35.9048 61.1397 21.5304 75.3879 21.5304 92.3428V125.379C21.5781 128.688 18.8957 131.37 15.5871 131.37H6.79898C3.49033 131.37 0.807938 128.688 0.807768 125.379V91.4414C1.17257 77.2293 6.49593 64.6332 15.7404 55.4346C25.5006 45.7229 39.0511 40.3701 54.1701 40.3701Z" fill="url(#' + gId + ')"/>' +
        '</g>' +
        '<defs>' +
          '<radialGradient id="' + gId + '" cx="0" cy="0" r="1" gradientTransform="matrix(-66.3048 3.99424 -5.65071 -93.8 91.7156 105.008)" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0.566674" stop-color="#76BBFF"/>' +
            '<stop offset="1" stop-color="#A9A8FF"/>' +
          '</radialGradient>' +
          '<clipPath id="' + cId + '"><rect width="183" height="132" fill="white"/></clipPath>' +
        '</defs>' +
      '</svg>'
    );
  }

  /* Minimal clean inline SVG icons */
  var ICONS = {
    pause: '<svg class="gna-ico-pause" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>',
    play: '<svg class="gna-ico-play" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 2.8c0-.7.76-1.14 1.36-.78l7.6 4.52c.58.35.58 1.2 0 1.54l-7.6 4.52c-.6.36-1.36-.08-1.36-.78V2.8z"/></svg>',
    check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4l3.1 3.1 6.5-6.8"/></svg>',
    spark: '<svg viewBox="0 0 183 132" fill="none" aria-hidden="true"><path d="M11.18 97L11.14 91.36C11.14 46.98 47.12 11 91.5 11C135.89 11 171.87 46.98 171.87 91.36V122" stroke="currentColor" stroke-width="21" stroke-linecap="round"/><path d="M11.17 97L11.14 92.59C11.14 57.89 39.81 30.72 73.98 30.72C108.15 30.72 135.85 58.42 135.85 92.59V122" stroke="currentColor" stroke-width="21" stroke-linecap="round" opacity="0.82"/><path d="M11.17 122V94C11.17 70.5 30.4 51 54.2 51C77.9 51 99.8 70.5 99.8 94V122" stroke="currentColor" stroke-width="21" stroke-linecap="round" opacity="0.62"/></svg>',
    doc: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 2h5.2L12.8 5.4V13a1 1 0 0 1-1 1H4.2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path d="M9.2 2v3.6h3.6"/><path d="M5.6 8.6h4.8M5.6 11h3.2"/></svg>',
    video: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="12" height="9" rx="2"/><path d="M6.8 6.2l3.2 1.8-3.2 1.8V6.2z" fill="currentColor" stroke="none"/></svg>',
    globe: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="5.8"/><ellipse cx="8" cy="8" rx="2.7" ry="5.8"/><path d="M2.4 8h11.2"/></svg>',
    shield: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8l5 2v3.8c0 3.2-2.1 5.6-5 6.6-2.9-1-5-3.4-5-6.6V3.8l5-2z"/><path d="M5.8 8.1l1.5 1.5 3-3.2"/></svg>',
    pin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2.5h5l-.8 3.6 1.8 1.8v1.2H4.5V7.9l1.8-1.8-.8-3.6z"/><path d="M8 9.1v4.4"/></svg>',
    note: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5h10M3 7h7M3 10.5h5"/><path d="M10.4 12.6l2.8-2.8-1.3-1.3-2.8 2.8-.4 1.7 1.7-.4z"/></svg>',
    camera: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6a1.8 1.8 0 0 1 1.8-1.8h1.4l1-1.4h4.6l1 1.4h1.4A1.8 1.8 0 0 1 15.5 6v7.2A1.8 1.8 0 0 1 13.7 15H4.3a1.8 1.8 0 0 1-1.8-1.8V6z"/><circle cx="9" cy="9.6" r="2.6"/></svg>',
    mic: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.4" width="5" height="8.2" rx="2.5"/><path d="M4 8.6a5 5 0 0 0 10 0"/><path d="M9 13.6v2.2"/></svg>',
    notebook: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="2" width="9.6" height="12" rx="2"/><path d="M6 2v12"/></svg>',
    search: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.8 10.8L14 14"/></svg>',
    close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
    lock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.8"/><path d="M5.4 7.2V5.2a2.6 2.6 0 0 1 5.2 0v2"/></svg>',
    user: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.6"/><path d="M3.2 13.5a4.8 4.8 0 0 1 9.6 0"/></svg>',
    wave: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 6.5v3M6 4v8M9 2.5v11M12 5v6"/></svg>',
    slide: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="9" rx="1.8"/><path d="M5 7h4M5 9.4h2.5"/></svg>',
    chart: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.5 12.5V8.5M8 12.5V4M12.5 12.5V6.5"/></svg>',
    nodes: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="2"/><circle cx="3.2" cy="4.2" r="1.4"/><circle cx="12.8" cy="4.2" r="1.4"/><circle cx="12.8" cy="12" r="1.4"/><path d="M6.4 6.8L4.3 5.1M9.6 6.8l2.1-1.7M9.6 9.2l2.1 1.9"/></svg>',
    playMini: '<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3.5 2.4l6 3.6-6 3.6V2.4z"/></svg>',
    pauseThin: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4.5" y="3" width="2" height="10" rx="1"/><rect x="9.5" y="3" width="2" height="10" rx="1"/></svg>',
    extArrow: '<svg class="gna-flip-rtl" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11L11 5"/><path d="M6.2 5H11v4.8"/></svg>',
    gear: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.3"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1"/></svg>',
    share: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11.8" cy="3.6" r="1.7"/><circle cx="4.2" cy="8" r="1.7"/><circle cx="11.8" cy="12.4" r="1.7"/><path d="M5.7 7.1l4.6-2.6M5.7 8.9l4.6 2.6"/></svg>',
    plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>',
    pencil: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.8 2.6l2.6 2.6-7.6 7.6-3.2.6.6-3.2 7.6-7.6z"/></svg>',
    book: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 3.6A1.8 1.8 0 0 1 4.4 2H8v11.5H4.4a1.8 1.8 0 0 0-1.8 1.4V3.6z"/><path d="M13.4 3.6A1.8 1.8 0 0 0 11.6 2H8v11.5h3.6a1.8 1.8 0 0 1 1.8 1.4V3.6z"/></svg>',
    code: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4.8L2.5 8l3 3.2M10.5 4.8L13.5 8l-3 3.2M8.9 3.6L7.1 12.4"/></svg>',
    table: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.8" width="11.6" height="10.4" rx="1.8"/><path d="M2.2 6.4h11.6M2.2 9.8h11.6M6.5 6.4v6.8"/></svg>',
    arrow: '<svg class="gna-flip-rtl" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9.2 4.2L13 8l-3.8 3.8"/></svg>',
    arrowLeft: '<svg class="gna-flip-rtl" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8H3M6.8 4.2L3 8l3.8 3.8"/></svg>',
    download: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.6v7.6M5 7.4L8 10.4l3-3M3 13h10"/></svg>',
    chat: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4a1.8 1.8 0 0 1 1.8-1.8h6.4A1.8 1.8 0 0 1 13 4v5.2a1.8 1.8 0 0 1-1.8 1.8H6.4L3.5 13.5V11H4.8"/><path d="M3 4v7"/></svg>',
    layers: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.4l5.4 2.8L8 8 2.6 5.2 8 2.4z"/><path d="M2.6 8.2L8 11l5.4-2.8"/><path d="M2.6 11L8 13.8l5.4-2.8"/></svg>',
    sliders: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11"/><circle cx="5.5" cy="4.2" r="1.4" fill="currentColor" stroke="none"/><circle cx="10.5" cy="8" r="1.4" fill="currentColor" stroke="none"/><circle cx="6.8" cy="11.8" r="1.4" fill="currentColor" stroke="none"/></svg>',
    arrowUp: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.5V3.8M4.6 7L8 3.6 11.4 7"/></svg>',
    drive: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.7 2.8h4.6l4 6.9-2.3 3.5H4L1.7 9.7l4-6.9z"/><path d="M5.7 2.8l4 6.9M1.7 9.7h12.6"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.8" y="5.8" width="7.2" height="7.2" rx="1.5"/><path d="M10.2 5.8V4.2A1.4 1.4 0 0 0 8.8 2.8H4.2A1.4 1.4 0 0 0 2.8 4.2v4.6a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>',
    thumbUp: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.2V13H3.4a1 1 0 0 1-1-1V8.2a1 1 0 0 1 1-1h2.1zm0 0L8 3.1a1.2 1.2 0 0 1 2.1.7v2.6h2.3a1.2 1.2 0 0 1 1.1 1.5l-.8 3.8a1.4 1.4 0 0 1-1.4 1.3H5.5"/></svg>'
  };

  function toggleButtonHtml(animDict) {
    var pauseLabel = esc((animDict && animDict.pauseLabel) || 'Pause animation');
    var playLabel = esc((animDict && animDict.playLabel) || 'Play animation');
    return (
      '<button type="button" class="gna-toggle" aria-pressed="false"' +
        ' aria-label="' + pauseLabel + '"' +
        ' title="' + pauseLabel + '"' +
        ' data-pause-label="' + pauseLabel + '"' +
        ' data-play-label="' + playLabel + '">' +
        ICONS.pause +
        ICONS.play +
      '</button>'
    );
  }

  /* ========================================================================
     Lockstep Step Controller + IntersectionObserver Lifecycle Management
     ======================================================================== */
  function clearStageTimer(stageEl) {
    var meta = stageMeta.get(stageEl);
    if (meta && meta.timerId) {
      global.clearInterval(meta.timerId);
      meta.timerId = null;
    }
  }

  function syncToggleButton(stageEl, isPaused) {
    var toggleBtn = stageEl.querySelector('.gna-toggle');
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
    var nextLabel = isPaused
      ? (toggleBtn.getAttribute('data-play-label') || 'Play animation')
      : (toggleBtn.getAttribute('data-pause-label') || 'Pause animation');
    toggleBtn.setAttribute('aria-label', nextLabel);
    toggleBtn.setAttribute('title', nextLabel);
  }

  function updateStageDots(stageEl, step, total) {
    var dots = stageEl.querySelectorAll('.gna-step-dot');
    for (var i = 0; i < dots.length; i += 1) {
      var isOn = i === step;
      dots[i].classList.toggle('is-active', isOn);
      dots[i].setAttribute('aria-pressed', isOn ? 'true' : 'false');
    }
    var counter = stageEl.querySelector('.gna-step-counter');
    if (counter) {
      counter.textContent = (step + 1) + ' / ' + total;
    }
  }

  function dispatchStepChange(stageEl, source, requestedIndex) {
    var meta = stageMeta.get(stageEl);
    if (!meta) return;
    try {
      stageEl.dispatchEvent(new CustomEvent('gna:stepchange', {
        bubbles: true,
        detail: {
          animId: meta.animId,
          step: meta.step,
          totalSteps: meta.stepCount,
          paused: meta.userPaused,
          source: source || 'auto',
          requestedIndex: typeof requestedIndex === 'number' ? requestedIndex : meta.step
        }
      }));
    } catch (e) { /* Ignore */ }
  }

  function applyStep(stageEl, stepIdx, source, requestedIndex) {
    var meta = stageMeta.get(stageEl);
    if (!meta || meta.stepCount <= 0) return;
    var normalized = ((stepIdx % meta.stepCount) + meta.stepCount) % meta.stepCount;
    meta.step = normalized;
    stageEl.setAttribute('data-active-step', String(normalized));
    updateStageDots(stageEl, normalized, meta.stepCount);
    dispatchStepChange(stageEl, source, requestedIndex);
  }

  function syncStageTimer(stageEl) {
    var meta = stageMeta.get(stageEl);
    if (!meta) return;
    clearStageTimer(stageEl);
    if (
      meta.stepCount > 1 &&
      meta.intersecting &&
      !document.hidden &&
      !meta.userPaused &&
      !prefersReducedMotion()
    ) {
      meta.timerId = global.setInterval(function () {
        var cur = stageMeta.get(stageEl);
        if (!cur || cur.userPaused || !cur.intersecting || document.hidden) return;
        applyStep(stageEl, (cur.step + 1) % cur.stepCount, 'auto');
      }, meta.stepMs || DEFAULT_STEP_MS);
    }
  }

  function setPaused(stageEl, paused) {
    if (!stageEl) return;
    var meta = stageMeta.get(stageEl);
    var nextPaused = Boolean(paused);
    stageEl.classList.toggle('gna-user-paused', nextPaused);
    syncToggleButton(stageEl, nextPaused);
    if (meta) {
      meta.userPaused = nextPaused;
      syncStageTimer(stageEl);
      dispatchStepChange(stageEl, 'toggle', meta.step);
    }
    if (stageEl.classList.contains('gna-hero-v3')) {
      try {
        stageEl.dispatchEvent(new CustomEvent('gna:heropause', {
          bubbles: true,
          detail: { paused: nextPaused }
        }));
      } catch (e) { /* ignore */ }
    }
  }

  function setStep(stageEl, stepIndex, options) {
    if (!stageEl) return;
    var opts = options || {};
    var meta = stageMeta.get(stageEl);
    if (!meta || meta.stepCount <= 0) return;
    var clamped = Math.max(0, Math.min(Number(stepIndex) || 0, meta.stepCount - 1));
    if (opts.pause === true) {
      meta.userPaused = true;
      stageEl.classList.add('gna-user-paused');
      syncToggleButton(stageEl, true);
    } else if (opts.pause === false) {
      meta.userPaused = false;
      stageEl.classList.remove('gna-user-paused');
      syncToggleButton(stageEl, false);
    }
    applyStep(stageEl, clamped, opts.source || 'user', typeof opts.requestedIndex === 'number' ? opts.requestedIndex : clamped);
    syncStageTimer(stageEl);
  }

  function handleVisibilityChange() {
    var hidden = document.hidden;
    mountedStages.forEach(function (stageEl) {
      if (hidden) {
        stageEl.classList.add('gna-offscreen');
        clearStageTimer(stageEl);
      } else if (stageEl.dataset.gnaIntersecting !== 'false') {
        stageEl.classList.remove('gna-offscreen');
        syncStageTimer(stageEl);
      }
    });
  }

  function ensureObserver() {
    if (!visibilityBound && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = true;
    }
    if (observer || typeof IntersectionObserver === 'undefined') return observer;
    observer = new IntersectionObserver(
      function (entries) {
        for (var i = 0; i < entries.length; i += 1) {
          var entry = entries[i];
          var el = entry.target;
          var isVis = Boolean(entry.isIntersecting);
          el.dataset.gnaIntersecting = isVis ? 'true' : 'false';
          var meta = stageMeta.get(el);
          if (meta) meta.intersecting = isVis;
          if (isVis && !document.hidden) {
            el.classList.remove('gna-offscreen');
            syncStageTimer(el);
          } else {
            el.classList.add('gna-offscreen');
            clearStageTimer(el);
          }
        }
      },
      { threshold: 0.08, rootMargin: '60px 0px' }
    );
    return observer;
  }

  function unobserveContainer(containerEl) {
    if (!containerEl) return;
    var existing = containerEl.querySelectorAll('.gna-stage');
    for (var i = 0; i < existing.length; i += 1) {
      clearStageTimer(existing[i]);
      if (observer) observer.unobserve(existing[i]);
      mountedStages.delete(existing[i]);
    }
  }

  function hydrateStage(containerEl, html, extraInit) {
    if (!containerEl) return null;
    unobserveContainer(containerEl);
    containerEl.innerHTML = html;
    var stageEl = containerEl.querySelector('.gna-stage');
    if (!stageEl) return null;

    var animId = stageEl.getAttribute('data-anim') || '';
    var stepCount = parseInt(stageEl.getAttribute('data-steps') || '0', 10);
    var initialStep = parseInt(stageEl.getAttribute('data-active-step') || '0', 10);
    var stepMs = parseInt(stageEl.getAttribute('data-step-ms') || String(DEFAULT_STEP_MS), 10);

    var meta = {
      animId: animId,
      stepCount: isNaN(stepCount) ? 0 : stepCount,
      step: isNaN(initialStep) ? 0 : initialStep,
      stepMs: isNaN(stepMs) ? DEFAULT_STEP_MS : stepMs,
      timerId: null,
      userPaused: false,
      intersecting: false
    };
    stageMeta.set(stageEl, meta);

    var toggleBtn = stageEl.querySelector('.gna-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        setPaused(stageEl, !meta.userPaused);
      });
    }

    /* Interactive mini step dots & clickable jump targets inside the stage */
    if (meta.stepCount > 0) {
      stageEl.addEventListener('click', function (ev) {
        var dot = ev.target.closest('.gna-step-dot, [data-jump-step]');
        if (!dot || ev.target.closest('.gna-toggle, a')) return;
        var idx = parseInt(dot.getAttribute('data-step-dot') || dot.getAttribute('data-jump-step'), 10);
        if (!isNaN(idx)) {
          setStep(stageEl, idx, { pause: true, source: 'user', requestedIndex: idx });
        }
      });
      updateStageDots(stageEl, meta.step, meta.stepCount);
    }

    if (typeof extraInit === 'function') {
      extraInit(stageEl, meta);
    }

    mountedStages.add(stageEl);
    var obs = ensureObserver();
    if (obs) {
      obs.observe(stageEl);
    } else {
      meta.intersecting = true;
      syncStageTimer(stageEl);
    }

    /* Fire initial sync event on next microtask so parent listeners attached right after render receive it */
    if (meta.stepCount > 0) {
      Promise.resolve().then(function () {
        if (mountedStages.has(stageEl)) {
          dispatchStepChange(stageEl, 'init', meta.step);
        }
      });
    }

    return stageEl;
  }

  /* ========================================================================
     REUSABLE 3-PANE GEMINI NOTEBOOK WINDOW SHELL (.gna-nb3)
     Persistent Top Chrome (Logo, Title, Share, Settings) + 3 Named Panes
     (Sources | Chat | Studio) always visible for unmistakable wayfinding!
     ======================================================================== */
  function buildStepDotsHtml(stepCount, activeStep, animDict) {
    var ch = getChromeLabels(animDict);
    var html = '<div class="gna-step-dots" role="group" aria-label="' + esc(ch.stepsAria) + '">';
    for (var i = 0; i < stepCount; i += 1) {
      var on = i === activeStep;
      html +=
        '<button type="button" class="gna-step-dot' + (on ? ' is-active' : '') + '"' +
          ' data-step-dot="' + i + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
          ' aria-label="' + esc(ch.stepAria) + ' ' + (i + 1) + '">' +
        '</button>';
    }
    html += '</div>';
    return html;
  }

  function buildNb3Stage(cfg) {
    var uid = nextUid();
    var animDict = cfg.animDict || {};
    var panes = getPaneLabels(animDict);
    var ch = getChromeLabels(animDict);
    var stepCount = cfg.steps || 3;
    var shellCls = 'gna-nb3' + (cfg.shellClass ? ' ' + cfg.shellClass : '');
    var stageCls = 'gna-stage gna-stage--nb3 ' + (cfg.stageClass || '');
    var shareText = esc(cfg.shareLabel || ch.shareBtn);

    return (
      '<div class="' + stageCls + '" data-anim="' + esc(cfg.animId) + '"' +
        ' data-steps="' + stepCount + '" data-active-step="0" data-step-ms="' + DEFAULT_STEP_MS + '"' +
        ' role="region" aria-label="' + esc(cfg.ariaLabel || panes.sources + ' · ' + panes.chat + ' · ' + panes.studio) + '">' +

        /* Top Stage Meta Bar: Live Wayfinder Dots + Step Counter + Pause/Play (never covers Share/Gear!) */
        '<div class="gna-nb3-meta">' +
          '<div class="gna-nb3-meta__left">' +
            buildStepDotsHtml(stepCount, 0, animDict) +
            '<span class="gna-step-counter gna-ltr-num" aria-hidden="true">1 / ' + stepCount + '</span>' +
          '</div>' +
          '<div class="gna-nb3-meta__right">' +
            toggleButtonHtml(animDict) +
          '</div>' +
        '</div>' +

        /* Unified 3-Pane Gemini Notebook Window */
        '<div class="' + shellCls + '">' +
          (cfg.viewportSceneHtml ? '<div class="gna-nb3__vp">' : '') +
          /* Top Chrome Bar */
          '<div class="gna-nb3__bar">' +
            '<div class="gna-nb3__brand">' +
              gnLogoSvg(uid) +
              '<span class="gna-nb3__nbtitle">' + esc(cfg.nbTitle || 'Gemini Notebook') + '</span>' +
            '</div>' +
            '<div class="gna-nb3__actions">' +
              (cfg.topExtraHtml || '') +
              '<span class="gna-nb3__create" aria-hidden="true">' + ICONS.plus + '<span>' + esc(ch.createBtn) + '</span></span>' +
              '<span class="gna-nb3__share">' +
                ICONS.share +
                '<span>' + shareText + '</span>' +
                '<span class="gna-click-dot" aria-hidden="true"></span>' +
              '</span>' +
              '<span class="gna-nb3__gear" aria-hidden="true">' +
                ICONS.gear +
                '<span class="gna-click-dot" aria-hidden="true"></span>' +
              '</span>' +
              '<span class="gna-nb3__avatar" aria-hidden="true"></span>' +
            '</div>' +
          '</div>' +

          /* 3 Persistent Named Columns Side-by-Side */
          '<div class="gna-nb3__body">' +
            '<div class="gna-nb3__panes">' +
              /* Pane 1: Sources */
              '<div class="gna-nb3__pane gna-nb3__pane--sources" data-pane="sources"' + (cfg.paneClicks ? ' data-jump-step="0"' : '') + '>' +
                '<div class="gna-nb3__phead">' +
                  '<span class="gna-nb3__pico" aria-hidden="true">' + ICONS.layers + '</span>' +
                  '<span class="gna-nb3__pname">' + esc(panes.sources) + '</span>' +
                  (cfg.sourcesBadgeHtml || '') +
                '</div>' +
                '<div class="gna-nb3__pbody">' + (cfg.sourcesHtml || '') + '</div>' +
              '</div>' +

              /* Pane 2: Chat */
              '<div class="gna-nb3__pane gna-nb3__pane--chat" data-pane="chat"' + (cfg.paneClicks ? ' data-jump-step="1"' : '') + '>' +
                '<div class="gna-nb3__phead">' +
                  '<span class="gna-nb3__pico" aria-hidden="true">' + ICONS.chat + '</span>' +
                  '<span class="gna-nb3__pname">' + esc(panes.chat) + '</span>' +
                  (cfg.chatBadgeHtml || '') +
                '</div>' +
                '<div class="gna-nb3__pbody">' + (cfg.chatHtml || '') + '</div>' +
              '</div>' +

              /* Pane 3: Studio */
              '<div class="gna-nb3__pane gna-nb3__pane--studio" data-pane="studio"' + (cfg.paneClicks ? ' data-jump-step="2"' : '') + '>' +
                '<div class="gna-nb3__phead">' +
                  '<span class="gna-nb3__pico" aria-hidden="true">' + ICONS.spark + '</span>' +
                  '<span class="gna-nb3__pname">' + esc(panes.studio) + '</span>' +
                  (cfg.studioBadgeHtml || '') +
                '</div>' +
                '<div class="gna-nb3__pbody">' + (cfg.studioHtml || '') + '</div>' +
              '</div>' +
            '</div>' +

            /* Optional Overlay (e.g. Home screen Create New, Share Dialog, Cross-Pane Beams) */
            (cfg.overlayHtml || '') +
          '</div>' +

          /* Optional second full-window scene (e.g. a separate app) that crossfades over the Gemini Notebook window */
          (cfg.viewportSceneHtml ? cfg.viewportSceneHtml + '</div>' : '') +

          /* Optional Live Action Wayfinder Footer Strip inside Window */
          (cfg.calloutHtml || '') +
        '</div>' +
      '</div>'
    );
  }

  /* ========================================================================
     ANIM 0: LIVING B2 LIGHT-TO-DARK HERO DIAGRAM (anim-0-hero-converge)
     LOCKED & PRESERVED VERBATIM!
     ======================================================================== */
  var HERO_B2_SPECS = [
    { key: 'tabs',  srcIdx: 3, useTabsLabel: true, y: 66,  col: 'L' },
    { key: 'notes', srcIdx: 1, useTabsLabel: false, y: 128, col: 'R' },
    { key: 'pdf',   srcIdx: 0, useTabsLabel: false, y: 194, col: 'L' },
    { key: 'video', srcIdx: 2, useTabsLabel: false, y: 260, col: 'R' },
    { key: 'audio', srcIdx: 5, useTabsLabel: false, y: 322, col: 'C' }
  ];

  var HERO_B2_PATHS = [
    'M 136,66 L 176,66 C 280,66 340,188 446,194',
    'M 176,128 L 212,128 C 304,128 348,191 446,194',
    'M 94,194 L 446,194',
    'M 180,260 L 220,260 C 306,260 348,197 446,194',
    'M 156,322 L 199,322 C 296,322 342,200 446,194'
  ];

  var HERO_B2_CHEVRONS = [
    { x: 310.3, y: 127.8, deg: 37.2 },
    { x: 326.8, y: 159.9, deg: 24.9 },
    { x: 292.0, y: 194.0, deg: 0 },
    { x: 328.5, y: 228.1, deg: -25.7 },
    { x: 319.9, y: 260.3, deg: -40.5 }
  ];

  var HERO_MOB_PATHS = {
    L: 'M 88,0 C 88,28 146,28 160,56',
    C: 'M 160,0 L 160,56',
    R: 'M 232,0 C 232,28 174,28 160,56'
  };

  function getHeroSourceLabel(spec, d, sources) {
    if (spec.useTabsLabel && d.tabsLabel) return d.tabsLabel;
    return sources[spec.srcIdx] != null ? sources[spec.srcIdx] : '';
  }

  function buildHeroArtwork(spec, label, cardIdx, isMobile) {
    var safeLabel = esc(label);
    var colAttr = isMobile && spec.col ? ' data-col="' + spec.col + '"' : '';
    var delay = (cardIdx * 1.1).toFixed(2) + 's';
    var portHtml = isMobile ? '' : '<span class="gna-b2-port" aria-hidden="true"></span>';
    var inner = '';

    if (spec.key === 'tabs') {
      inner =
        '<div class="gna-b2-tabs__bar" aria-hidden="true">' +
          '<span class="gna-b2-tabs__tab gna-b2-tabs__tab--active">' +
            '<span class="gna-b2-tabs__fav"></span>' +
            '<span class="gna-b2-tabs__lbl">' + safeLabel + '</span>' +
          '</span>' +
          '<span class="gna-b2-tabs__tab gna-b2-tabs__tab--bg1"></span>' +
          '<span class="gna-b2-tabs__tab gna-b2-tabs__tab--bg2"></span>' +
          '<span class="gna-b2-tabs__tab gna-b2-tabs__tab--bg3"></span>' +
          '<span class="gna-b2-tabs__plus gna-ltr-num">+14</span>' +
        '</div>' +
        '<div class="gna-b2-tabs__chrome" aria-hidden="true">' +
          '<span class="gna-b2-tabs__dots">' +
            '<i class="gna-b2-dot--r"></i><i class="gna-b2-dot--y"></i><i class="gna-b2-dot--g"></i>' +
          '</span>' +
          '<span class="gna-b2-tabs__url"></span>' +
        '</div>' +
        '<div class="gna-b2-tabs__body" aria-hidden="true">' +
          '<span class="gna-b2-tabs__thumb"></span>' +
          '<span class="gna-b2-tabs__lines">' +
            '<i></i><i class="is-short"></i>' +
          '</span>' +
        '</div>';
    } else if (spec.key === 'notes') {
      inner =
        '<div class="gna-b2-notes__top" aria-hidden="true">' +
          '<svg class="gna-b2-notes__pen" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M8.5 1.8l1.7 1.7-5.6 5.6-2.2.5.5-2.2 5.6-5.6z"/>' +
          '</svg>' +
          '<span class="gna-b2-notes__lbl">' + safeLabel + '</span>' +
        '</div>' +
        '<div class="gna-b2-notes__body" aria-hidden="true">' +
          '<span class="gna-b2-notes__ln gna-b2-notes__ln--1"></span>' +
          '<span class="gna-b2-notes__hi"><span class="gna-b2-notes__ln gna-b2-notes__ln--2"></span></span>' +
          '<span class="gna-b2-notes__ln gna-b2-notes__ln--3"></span>' +
        '</div>' +
        '<span class="gna-b2-notes__curl" aria-hidden="true"></span>';
    } else if (spec.key === 'pdf') {
      inner =
        '<div class="gna-b2-pdf__sheet" aria-hidden="true">' +
          '<span class="gna-b2-pdf__ear"></span>' +
          '<span class="gna-b2-pdf__line gna-b2-pdf__line--top"></span>' +
          '<div class="gna-b2-pdf__ribbon gna-ltr-num">PDF</div>' +
          '<span class="gna-b2-pdf__line gna-b2-pdf__line--a"></span>' +
          '<span class="gna-b2-pdf__line gna-b2-pdf__line--b"></span>' +
          '<span class="gna-b2-pdf__caption">' + safeLabel + '</span>' +
        '</div>';
    } else if (spec.key === 'video') {
      inner =
        '<div class="gna-b2-video__screen" aria-hidden="true">' +
          '<span class="gna-b2-video__lbl">' + safeLabel + '</span>' +
          '<span class="gna-b2-video__play gna-ltr-num">' +
            '<svg viewBox="0 0 14 14" fill="currentColor"><path d="M4.2 2.8l7.2 4.2-7.2 4.2V2.8z"/></svg>' +
          '</span>' +
          '<div class="gna-b2-video__bar">' +
            '<span class="gna-b2-video__track"><span class="gna-b2-video__fill"></span><span class="gna-b2-video__knob"></span></span>' +
            '<span class="gna-b2-video__time gna-ltr-num">12:48</span>' +
          '</div>' +
        '</div>';
    } else {
      inner =
        '<span class="gna-b2-audio__mic" aria-hidden="true">' +
          '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
            '<rect x="5.6" y="2.2" width="4.8" height="7.4" rx="2.4" fill="currentColor" stroke="none"/>' +
            '<path d="M3.6 7.8a4.4 4.4 0 0 0 8.8 0"/>' +
            '<path d="M8 12.2v1.8"/>' +
          '</svg>' +
        '</span>' +
        '<span class="gna-b2-audio__wave" aria-hidden="true">' +
          '<i style="--h:34%"></i><i style="--h:66%"></i><i style="--h:94%"></i>' +
          '<i style="--h:52%"></i><i style="--h:82%"></i><i style="--h:100%"></i>' +
          '<i style="--h:62%"></i><i style="--h:40%"></i><i style="--h:74%"></i>' +
        '</span>' +
        '<span class="gna-b2-audio__meta" aria-hidden="true">' +
          '<span class="gna-b2-audio__lbl">' + safeLabel + '</span>' +
          '<span class="gna-b2-audio__time gna-ltr-num">04:12</span>' +
        '</span>';
    }

    return (
      '<button type="button" class="gna-b2-art gna-b2-art--' + spec.key + '"' +
        ' data-idx="' + cardIdx + '"' + colAttr +
        ' aria-label="' + safeLabel + '"' +
        ' style="--card-delay:' + delay + '">' +
        inner +
        portHtml +
      '</button>'
    );
  }

  function buildHeroCapsule(uid, hubLabel, isMobile) {
    return (
      '<div class="gna-hero__capsule' + (isMobile ? ' gna-hero__capsule--mob' : '') + '" aria-hidden="true">' +
        '<div class="gna-hero__capsule-halo"></div>' +
        '<div class="gna-hero__capsule-card">' +
          '<span class="gna-hero__capsule-intake"></span>' +
          '<span class="gna-hero__capsule-emblem">' + gnLogoSvg(uid) + '</span>' +
          '<div class="gna-hero__capsule-meta">' +
            '<span class="gna-hero__capsule-name">' + esc(hubLabel) + '</span>' +
            '<div class="gna-hero__capsule-bars">' +
              '<span class="gna-hero__cbar gna-hero__cbar--1"></span>' +
              '<span class="gna-hero__cbar gna-hero__cbar--2"></span>' +
            '</div>' +
          '</div>' +
          '<span class="gna-hero__capsule-outport"></span>' +
        '</div>' +
      '</div>'
    );
  }

  function formatHeroOutputLine(rawText) {
    var safe = esc(rawText);
    return safe.replace(/\[1\]/g, '<span class="gna-hero__inline-cite gna-ltr-num">[1]</span>');
  }

  function buildHeroOutputCard(d, showMobileKicker) {
    var lines = Array.isArray(d.outputLines) ? d.outputLines : [];
    var lineItems = '';
    for (var i = 0; i < 3; i += 1) {
      var text = lines[i] != null ? lines[i] : '';
      lineItems +=
        '<div class="gna-hero__out-line">' +
          '<span class="gna-hero__out-check">' + ICONS.check + '</span>' +
          '<span class="gna-hero__out-copy">' + formatHeroOutputLine(text) + '</span>' +
        '</div>';
    }
    var kickerHtml = showMobileKicker
      ? '<div class="gna-hero__out-kicker">' + esc(d.outputLabel) + '</div>'
      : '';
    return (
      '<div class="gna-hero__output">' +
        '<span class="gna-hero__output-port" aria-hidden="true"></span>' +
        '<div class="gna-hero__output-sheen" aria-hidden="true"></div>' +
        kickerHtml +
        '<div class="gna-hero__out-head">' +
          '<span class="gna-hero__out-badge" aria-hidden="true">' + ICONS.spark + '</span>' +
          '<div class="gna-hero__out-title">' + esc(d.outputTitle) + '</div>' +
        '</div>' +
        '<div class="gna-hero__out-preview" aria-hidden="true">' +
          '<div class="gna-hero__prev-row">' +
            '<span class="gna-hero__prev-bar gna-hero__prev-bar--lg"></span>' +
            '<span class="gna-hero__cite-chip gna-hero__cite-chip--1 gna-ltr-num">[1]</span>' +
          '</div>' +
          '<div class="gna-hero__prev-row">' +
            '<span class="gna-hero__prev-bar gna-hero__prev-bar--md"></span>' +
            '<span class="gna-hero__cite-chip gna-hero__cite-chip--2 gna-ltr-num">[2]</span>' +
            '<span class="gna-hero__prev-bar gna-hero__prev-bar--sm"></span>' +
          '</div>' +
        '</div>' +
        '<div class="gna-hero__out-lines">' + lineItems + '</div>' +
      '</div>'
    );
  }

  function getHeroScenes(localeObj) {
    var loc = resolveLocale(localeObj);
    var hero = (loc && loc.hero) || {};
    var ch = getChromeLabels(getAnimDict(localeObj));
    var s = Array.isArray(hero.scenes) ? hero.scenes : [];
    var s0 = s[0] || {};
    var s1 = s[1] || {};
    var s2 = s[2] || {};
    var s3 = s[3] || {};
    return [
      {
        leftKicker: s0.leftKicker || '20 OPEN TABS',
        rightKicker: s0.rightKicker || 'GEMINI NOTEBOOK · CHAT',
        paneTitle: s0.paneTitle || 'Research Tabs',
        paneMeta: s0.paneMeta || '20 sources',
        question: s0.question || 'What do all 20 tabs agree on?',
        answerLead: s0.answerLead || 'Across all 20 tabs, the main takeaway is clear: ',
        answerStrong: s0.answerStrong || 'mobile load time is the biggest lever for retention',
        answerTail: s0.answerTail || ', and every study backs launching before Q4',
        composerPlaceholder: s0.composerPlaceholder || ch.askLongPlaceholder || 'Ask a question or create something',
        tabs: Array.isArray(s0.tabs) && s0.tabs.length === 5 ? s0.tabs : [
          ['Research', 'Docs', 'Specs', 'Pricing'],
          ['Q3 Study', 'Notes', 'Benchmarks', 'FAQ'],
          ['Summary', 'Trends', 'Blog', 'Data'],
          ['Review', 'Forum', 'Wiki', 'Paper'],
          ['Checklist', 'Metrics', 'Guide', 'Index']
        ]
      },
      {
        leftKicker: s1.leftKicker || 'LONG PDF',
        rightKicker: s1.rightKicker || 'GEMINI NOTEBOOK · STUDIO AUDIO',
        docTitle: s1.docTitle || 'Annual_Field_Report.pdf',
        docPages: s1.docPages || '142 pages',
        docHeading1: s1.docHeading1 || '1. Executive Summary & Findings',
        docDivider: s1.docDivider || 'Page 48 of 142',
        docHeading2: s1.docHeading2 || '2. Regional Data & Citations',
        paneTitle: s1.paneTitle || 'Studio · Audio Overview',
        paneMeta: s1.paneMeta || 'English · Default',
        formats: Array.isArray(s1.formats) && s1.formats.length === 3 ? s1.formats : [
          { name: 'Deep Dive', desc: 'Lively two-host talk' },
          { name: 'Brief', desc: 'Quick summary of key ideas' },
          { name: 'Immersive', beta: 'BETA', desc: 'Multi-speaker with soundscapes' }
        ],
        audioTitle: s1.audioTitle || 'Annual Field Report · Audio Overview',
        audioSub: s1.audioSub || '5:12 · 1 source · Ready to listen',
        langBadge: s1.langBadge || '80+ languages',
        audioFoot: s1.audioFoot || 'Listen anywhere on web or mobile',
        interactiveBtn: s1.interactiveBtn || ch.interactive || 'Interactive mode'
      },
      {
        leftKicker: s2.leftKicker || 'ROUGH NOTES',
        rightKicker: s2.rightKicker || 'GEMINI NOTEBOOK · SLIDE DECK',
        noteMeta: s2.noteMeta || 'Notes · Rough draft',
        noteEdited: s2.noteEdited || 'Edited 2m ago',
        noteTitle: s2.noteTitle || 'Q3 launch brainstorm',
        noteLines: Array.isArray(s2.noteLines) && s2.noteLines.length >= 4 ? s2.noteLines : [
          '- start w/ mobile speed numbers',
          '- main theme: save users time',
          '- compare onboarding vs Q2',
          '- highlight 80+ language support',
          '- end with 3 concrete next steps'
        ],
        paneTitle: s2.paneTitle || 'Studio · Slide Deck',
        paneMeta: s2.paneMeta || 'Slide 1 of 12',
        toolbarTitle: s2.toolbarTitle || 'Q3 Launch Priorities',
        reviseBtn: s2.reviseBtn || 'Revise',
        exportBtn: s2.exportBtn || 'Export to Slides',
        slideKicker: s2.slideKicker || 'Q3 Product Roadmap',
        slideHeading: s2.slideHeading || 'Save Users Time on Every Step',
        slideCards: Array.isArray(s2.slideCards) && s2.slideCards.length === 3 ? s2.slideCards : [
          { title: 'Mobile Speed', desc: 'Cut onboarding friction first from Q2 data.' },
          { title: 'Global Audio', desc: 'Audio Overviews ready in 80+ languages.' },
          { title: 'Clear Next Steps', desc: 'Timeline aligned for Friday review.' }
        ]
      },
      {
        leftKicker: s3.leftKicker || 'SCATTERED FILES',
        rightKicker: s3.rightKicker || 'GEMINI NOTEBOOK · SHARED',
        paneTitle: s3.paneTitle || 'Team Launch Guide',
        sharedPill: s3.sharedPill || 'Shared',
        paneMeta: s3.paneMeta || '5 sources · Updated today',
        files: Array.isArray(s3.files) && s3.files.length === 5 ? s3.files : [
          { tag: 'PDF', name: 'Field_Report.pdf', meta: '142 pages' },
          { tag: 'DOC', name: 'Team_Meeting_Notes', meta: 'Google Docs' },
          { tag: 'WEB', name: 'Product_Specs_v4', meta: 'Web article' },
          { tag: 'VID', name: 'Walkthrough_Session', meta: 'YouTube · 18:40' },
          { tag: 'M4A', name: 'Quick_Voice_Memo', meta: 'Audio · 04:12' }
        ],
        summary: s3.summary || 'All five files come together in one shared notebook. Anyone with the link can ask questions with citations or listen.',
        shareTitle: s3.shareTitle || ch.anyoneLink || 'Anyone with a link',
        shareSub: s3.shareSub || 'Viewers can read, ask Chat, and listen safely'
      }
    ];
  }

  function setHeroScene(containerEl, sceneIdx, resolved) {
    if (!containerEl) return;
    var stageEl = containerEl.classList && containerEl.classList.contains('gna-hero-v3')
      ? containerEl
      : containerEl.querySelector('.gna-hero-v3');
    if (!stageEl) return;
    var idx = ((Number(sceneIdx) || 0) % 4 + 4) % 4;
    stageEl.setAttribute('data-hero-scene', String(idx));
    stageEl.classList.toggle('is-resolved', Boolean(resolved));

    var lk = stageEl.querySelector('.gna-hv3-kicker--left');
    var rk = stageEl.querySelector('.gna-hv3-kicker--right');
    if (lk && stageEl._hv3LeftKickers && stageEl._hv3LeftKickers[idx]) {
      lk.textContent = stageEl._hv3LeftKickers[idx];
    }
    if (rk && stageEl._hv3RightKickers && stageEl._hv3RightKickers[idx]) {
      rk.textContent = stageEl._hv3RightKickers[idx];
    }

    var lefts = stageEl.querySelectorAll('.gna-hv3-lscene');
    var rights = stageEl.querySelectorAll('.gna-hv3-rscene');
    for (var i = 0; i < lefts.length; i += 1) {
      var on = i === idx;
      lefts[i].classList.toggle('is-active', on);
      lefts[i].setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    for (var j = 0; j < rights.length; j += 1) {
      var ron = j === idx;
      rights[j].classList.toggle('is-active', ron);
      rights[j].setAttribute('aria-hidden', ron ? 'false' : 'true');
    }
  }

  function renderHero(containerEl, localeObj) {
    var uid = nextUid();
    var d = getHeroDict(localeObj);
    var animDict = getAnimDict(localeObj);
    var ch = getChromeLabels(animDict);
    var scenes = getHeroScenes(localeObj);
    var s0 = scenes[0], s1 = scenes[1], s2 = scenes[2], s3 = scenes[3];
    var a1 = animDict.anim1 || {};
    var a5 = animDict.anim5 || {};
    var sourcesWord = a1.sources || 'Sources';
    var saveNoteWord = a5.saveBtn || 'Save to note';

    /* Scene 0 Left: 5 slim minimalist browser windows x 4 tabs = 20 open tabs */
    var winHtml = '';
    for (var w = 0; w < s0.tabs.length; w += 1) {
      var row = s0.tabs[w];
      var tabsHtml = '';
      for (var tb = 0; tb < row.length; tb += 1) {
        tabsHtml += '<span class="gna-hv3-tab' + (tb === 0 ? ' is-front' : '') + '"><i class="gna-hv3-fav"></i><span>' + esc(row[tb]) + '</span></span>';
      }
      winHtml +=
        '<div class="gna-hv3-win gna-hv3-win--' + w + '">' +
          '<div class="gna-hv3-wtop">' +
            '<span class="gna-hv3-wdots"><i></i><i></i><i></i></span>' +
            '<div class="gna-hv3-wtabs">' + tabsHtml + '</div>' +
          '</div>' +
          '<div class="gna-hv3-wbody"><span class="gna-hv3-wurl"></span><span class="gna-hv3-wline"></span></div>' +
        '</div>';
    }

    /* Scene 1 Right: 3 Audio format cards */
    var fmtHtml = '';
    for (var f = 0; f < s1.formats.length; f += 1) {
      var fm = s1.formats[f];
      fmtHtml +=
        '<div class="gna-hv3-fmt' + (f === 2 ? ' is-selected' : '') + '">' +
          '<div class="gna-hv3-fmt-top"><span>' + esc(fm.name) + '</span>' +
            (fm.beta ? '<span class="gna-hv3-fmt-beta"><bdi dir="ltr">' + esc(fm.beta) + '</bdi></span>' : '') +
          '</div>' +
          '<div class="gna-hv3-fmt-desc">' + esc(fm.desc) + '</div>' +
        '</div>';
    }

    /* Scene 2 Left: Clean adult scratchpad lines */
    var noteLinesHtml = '';
    for (var n = 0; n < s2.noteLines.length; n += 1) {
      var ln = s2.noteLines[n];
      if (n === 1) {
        noteLinesHtml += '<div><span class="gna-hv3-nhi">' + esc(ln) + '</span></div>';
      } else if (n === s2.noteLines.length - 1) {
        noteLinesHtml += '<div>' + esc(ln) + '<span class="gna-hv3-ncursor" aria-hidden="true"></span></div>';
      } else {
        noteLinesHtml += '<div' + (n === 2 ? ' class="gna-hv3-ndim"' : '') + '>' + esc(ln) + '</div>';
      }
    }

    /* Scene 2 Right: 3 Slide Deck cards */
    var slideCardsHtml = '';
    for (var sc = 0; sc < s2.slideCards.length; sc += 1) {
      var card = s2.slideCards[sc];
      slideCardsHtml +=
        '<div class="gna-hv3-scard">' +
          '<div class="gna-hv3-scard-bar"></div>' +
          '<div class="gna-hv3-scard-t">' + esc(card.title) + '</div>' +
          '<div class="gna-hv3-scard-d">' + esc(card.desc) + '</div>' +
        '</div>';
    }

    /* Scene 3 Left + Right: 5 file cards (loose pile -> tidy aligned stack) + Sources list */
    var tagClasses = ['pdf', 'doc', 'web', 'vid', 'aud'];
    var pileHtml = '';
    var srcListHtml = '';
    for (var pf = 0; pf < s3.files.length; pf += 1) {
      var fl = s3.files[pf];
      var tc = tagClasses[pf] || 'pdf';
      pileHtml +=
        '<div class="gna-hv3-pile gna-hv3-pile--' + pf + '">' +
          '<div class="gna-hv3-pl">' +
            '<span class="gna-hv3-pico gna-hv3-pico--' + tc + '"><bdi dir="ltr">' + esc(fl.tag) + '</bdi></span>' +
            '<div class="gna-hv3-pinfo">' +
              '<div class="gna-hv3-pname"><bdi dir="ltr">' + esc(fl.name) + '</bdi></div>' +
              '<div class="gna-hv3-pmeta">' + esc(fl.meta) + '</div>' +
            '</div>' +
          '</div>' +
          '<span class="gna-hv3-pchk" aria-hidden="true">' + ICONS.check + '</span>' +
        '</div>';
      srcListHtml +=
        '<div class="gna-hv3-sitem">' +
          '<span class="gna-hv3-sitem-n"><bdi dir="ltr">' + esc(fl.name) + '</bdi></span>' +
          '<span class="gna-hv3-schk" aria-hidden="true">' + ICONS.check + '</span>' +
        '</div>';
    }

    var html =
      '<div class="gna-stage gna-hero gna-hero-v3 is-resolved" data-anim="anim-0-hero-converge" data-hero-scene="0" role="region" aria-label="' + esc(d.hubLabel) + '">' +
        toggleButtonHtml(animDict) +
        '<div class="gna-hv3-grid">' +

          /* LEFT ZONE: AIRY SUNLIT INPUTS */
          '<div class="gna-hv3-left">' +
            '<div class="gna-hv3-kicker gna-hv3-kicker--left">' + esc(s0.leftKicker) + '</div>' +

            /* Scene 0 Left: 20 Open Tabs */
            '<div class="gna-hv3-lscene is-active" data-idx="0" aria-hidden="false">' +
              '<div class="gna-hv3-wins">' + winHtml + '</div>' +
            '</div>' +

            /* Scene 1 Left: Tall Clean Scrolling PDF */
            '<div class="gna-hv3-lscene" data-idx="1" aria-hidden="true">' +
              '<div class="gna-hv3-pdf-stack">' +
                '<div class="gna-hv3-pdf-back gna-hv3-pdf-back--2" aria-hidden="true"></div>' +
                '<div class="gna-hv3-pdf-back gna-hv3-pdf-back--1" aria-hidden="true"></div>' +
                '<div class="gna-hv3-pdf-front">' +
                  '<div class="gna-hv3-pdf-bar">' +
                    '<div class="gna-hv3-pdf-name"><span class="gna-hv3-pdf-tag"><bdi dir="ltr">PDF</bdi></span><span><bdi dir="ltr">' + esc(s1.docTitle) + '</bdi></span></div>' +
                    '<span class="gna-hv3-pdf-pages">' + esc(s1.docPages) + '</span>' +
                  '</div>' +
                  '<div class="gna-hv3-pdf-vp">' +
                    '<div class="gna-hv3-pdf-scroll">' +
                      '<div class="gna-hv3-pdf-sec">' +
                        '<div class="gna-hv3-pdf-h">' + esc(s1.docHeading1) + '</div>' +
                        '<div class="gna-hv3-pdf-cols">' +
                          '<div class="gna-hv3-pdf-p"><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-m"></span><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-s"></span></div>' +
                          '<div class="gna-hv3-pdf-p"><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-s"></span><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-m"></span></div>' +
                        '</div>' +
                      '</div>' +
                      '<div class="gna-hv3-pdf-div">' + esc(s1.docDivider) + '</div>' +
                      '<div class="gna-hv3-pdf-sec">' +
                        '<div class="gna-hv3-pdf-h">' + esc(s1.docHeading2) + '</div>' +
                        '<div class="gna-hv3-pdf-cols">' +
                          '<div class="gna-hv3-pdf-p"><span class="gna-hv3-ln is-d"></span><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-m"></span><span class="gna-hv3-ln is-s"></span></div>' +
                          '<div class="gna-hv3-pdf-p"><span class="gna-hv3-ln is-d"></span><span class="gna-hv3-ln is-s"></span><span class="gna-hv3-ln"></span><span class="gna-hv3-ln is-m"></span></div>' +
                        '</div>' +
                      '</div>' +
                    '</div>' +
                    '<div class="gna-hv3-pdf-fade" aria-hidden="true"></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            /* Scene 2 Left: Minimalist Rough Scratchpad Note */
            '<div class="gna-hv3-lscene" data-idx="2" aria-hidden="true">' +
              '<div class="gna-hv3-note">' +
                '<div class="gna-hv3-nmeta"><span>' + esc(s2.noteMeta) + '</span><span>' + esc(s2.noteEdited) + '</span></div>' +
                '<div class="gna-hv3-ntitle">' + esc(s2.noteTitle) + '</div>' +
                '<div class="gna-hv3-nlines">' + noteLinesHtml + '</div>' +
              '</div>' +
            '</div>' +

            /* Scene 3 Left: Scattered File Pile -> Clean Aligned Stack */
            '<div class="gna-hv3-lscene" data-idx="3" aria-hidden="true">' +
              '<div class="gna-hv3-piles">' + pileHtml + '</div>' +
            '</div>' +
          '</div>' +

          /* SERENE CENTER NOTEBOOK SEAM BADGE (ZERO PULSING) */
          '<div class="gna-hv3-seam" aria-hidden="true">' +
            gnLogoSvg(uid + 'seam', 'gna-hv3-seam-svg') +
          '</div>' +

          /* RIGHT ZONE: AUTHENTIC DARK-MODE LUMINOUS GEMINI NOTEBOOK UI */
          '<div class="gna-hv3-right">' +
            '<div class="gna-hv3-kicker gna-hv3-kicker--right">' + esc(s0.rightKicker) + '</div>' +

            /* Scene 0 Right: Dark Luminous Chat */
            '<div class="gna-hv3-rscene is-active" data-idx="0" aria-hidden="false">' +
              '<div class="gna-hv3-pane">' +
                '<div class="gna-hv3-ptop">' +
                  '<div class="gna-hv3-ptop-l">' + gnLogoSvg(uid + 'p0', 'gna-hv3-mini-logo') + '<span>' + esc(s0.paneTitle) + '</span></div>' +
                  '<div class="gna-hv3-ptop-m">' + esc(s0.paneMeta) + '</div>' +
                '</div>' +
                '<div class="gna-hv3-chat">' +
                  '<div class="gna-hv3-urow"><div class="gna-hv3-ububble">' + esc(s0.question) + '</div></div>' +
                  '<div class="gna-hv3-ai">' +
                    '<div class="gna-hv3-thoughts"><span class="gna-hv3-tdot"></span><span>' + esc(ch.thoughts) + '</span></div>' +
                    '<div class="gna-hv3-aitext">' +
                      esc(s0.answerLead) + '<strong>' + esc(s0.answerStrong) + '</strong>' +
                      '<span class="gna-hv3-cite"><bdi dir="ltr">1</bdi></span>' +
                      esc(s0.answerTail) +
                      '<span class="gna-hv3-cite"><bdi dir="ltr">2</bdi></span>.' +
                    '</div>' +
                    '<div class="gna-hv3-acts">' +
                      '<span class="gna-hv3-act">' + ICONS.pin + '<span>' + esc(saveNoteWord) + '</span></span>' +
                      '<span class="gna-hv3-act-i" aria-hidden="true">' + ICONS.copy + '</span>' +
                      '<span class="gna-hv3-act-i" aria-hidden="true">' + ICONS.thumbUp + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="gna-hv3-comp-wrap">' +
                  '<div class="gna-hv3-comp">' +
                    '<div class="gna-hv3-comp-l">' + ICONS.sliders + '<span>' + esc(s0.composerPlaceholder) + '</span></div>' +
                    '<div class="gna-hv3-comp-r"><span>' + esc(s0.paneMeta) + '</span><span class="gna-hv3-send" aria-hidden="true">' + ICONS.arrowUp + '</span></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            /* Scene 1 Right: Dark Luminous Studio Audio Overview */
            '<div class="gna-hv3-rscene" data-idx="1" aria-hidden="true">' +
              '<div class="gna-hv3-pane">' +
                '<div class="gna-hv3-ptop">' +
                  '<div class="gna-hv3-ptop-l">' + gnLogoSvg(uid + 'p1', 'gna-hv3-mini-logo') + '<span>' + esc(s1.paneTitle) + '</span></div>' +
                  '<div class="gna-hv3-ptop-m">' + esc(s1.paneMeta) + '</div>' +
                '</div>' +
                '<div class="gna-hv3-studio">' +
                  '<div class="gna-hv3-fmts">' + fmtHtml + '</div>' +
                  '<div class="gna-hv3-acard">' +
                    '<div class="gna-hv3-ahead">' +
                      '<div class="gna-hv3-atw">' +
                        '<div class="gna-hv3-aico">' + ICONS.wave + '</div>' +
                        '<div>' +
                          '<div class="gna-hv3-atitle">' + esc(s1.audioTitle) + '</div>' +
                          '<div class="gna-hv3-asub">' + esc(s1.audioSub) + '</div>' +
                        '</div>' +
                      '</div>' +
                      '<span class="gna-hv3-alang">' + esc(s1.langBadge) + '</span>' +
                    '</div>' +
                    '<div class="gna-hv3-aplay">' +
                      '<div class="gna-hv3-abtn" aria-hidden="true">' + ICONS.pauseThin + '</div>' +
                      '<div class="gna-hv3-ascrub">' +
                        '<div class="gna-hv3-atrack"><div class="gna-hv3-afill"></div></div>' +
                        '<div class="gna-hv3-atimes"><bdi dir="ltr">01:24</bdi><bdi dir="ltr">05:12</bdi></div>' +
                      '</div>' +
                    '</div>' +
                    '<div class="gna-hv3-afoot">' +
                      '<span>' + esc(s1.audioFoot) + '</span>' +
                      '<span class="gna-hv3-aint">' + esc(s1.interactiveBtn) + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            /* Scene 2 Right: Dark Luminous Studio Slide Deck */
            '<div class="gna-hv3-rscene" data-idx="2" aria-hidden="true">' +
              '<div class="gna-hv3-pane">' +
                '<div class="gna-hv3-ptop">' +
                  '<div class="gna-hv3-ptop-l">' + gnLogoSvg(uid + 'p2', 'gna-hv3-mini-logo') + '<span>' + esc(s2.paneTitle) + '</span></div>' +
                  '<div class="gna-hv3-ptop-m">' + esc(s2.paneMeta) + '</div>' +
                '</div>' +
                '<div class="gna-hv3-sbody">' +
                  '<div class="gna-hv3-stool">' +
                    '<span>' + esc(s2.toolbarTitle) + '</span>' +
                    '<div class="gna-hv3-stbtns">' +
                      '<span class="gna-hv3-stpill">' + esc(s2.reviseBtn) + '</span>' +
                      '<span class="gna-hv3-stpill">' + esc(s2.exportBtn) + '</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="gna-hv3-scanvas">' +
                    '<div>' +
                      '<div class="gna-hv3-skick">' + esc(s2.slideKicker) + '</div>' +
                      '<div class="gna-hv3-shead">' + esc(s2.slideHeading) + '</div>' +
                    '</div>' +
                    '<div class="gna-hv3-sgrid">' + slideCardsHtml + '</div>' +
                  '</div>' +
                  '<div class="gna-hv3-sthumbs" aria-hidden="true">' +
                    '<div class="gna-hv3-sth is-cur"><span class="gna-hv3-sthn">01</span><span class="gna-hv3-sthln"></span></div>' +
                    '<div class="gna-hv3-sth"><span class="gna-hv3-sthn">02</span><span class="gna-hv3-sthln"></span></div>' +
                    '<div class="gna-hv3-sth"><span class="gna-hv3-sthn">03</span><span class="gna-hv3-sthln"></span></div>' +
                    '<div class="gna-hv3-sth"><span class="gna-hv3-sthn">04</span><span class="gna-hv3-sthln"></span></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            /* Scene 3 Right: Dark Luminous Shared Notebook */
            '<div class="gna-hv3-rscene" data-idx="3" aria-hidden="true">' +
              '<div class="gna-hv3-pane">' +
                '<div class="gna-hv3-ptop">' +
                  '<div class="gna-hv3-ptop-l">' +
                    gnLogoSvg(uid + 'p3', 'gna-hv3-mini-logo') +
                    '<span>' + esc(s3.paneTitle) + '</span>' +
                    '<span class="gna-hv3-shpill">' + esc(s3.sharedPill) + '</span>' +
                  '</div>' +
                  '<span class="gna-hv3-shbtn">' + esc(ch.shareBtn) + '</span>' +
                '</div>' +
                '<div class="gna-hv3-split">' +
                  '<div class="gna-hv3-scol">' +
                    '<div class="gna-hv3-shdr"><span>' + esc(sourcesWord) + '</span><span>' + esc(ch.selectAll) + '</span></div>' +
                    srcListHtml +
                  '</div>' +
                  '<div class="gna-hv3-ovcol">' +
                    '<div>' +
                      '<div class="gna-hv3-ovt">' + esc(s3.paneTitle) + '</div>' +
                      '<div class="gna-hv3-ovm">' + esc(s3.paneMeta) + '</div>' +
                      '<div class="gna-hv3-ovp">' + esc(s3.summary) + '</div>' +
                    '</div>' +
                    '<div class="gna-hv3-shstrip">' +
                      '<div>' +
                        '<div class="gna-hv3-shst-t">' + esc(s3.shareTitle) + '</div>' +
                        '<div class="gna-hv3-shst-s">' + esc(s3.shareSub) + '</div>' +
                      '</div>' +
                      '<span class="gna-hv3-cpypill">' + esc(ch.copyLink) + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

          '</div>' +
        '</div>' +
      '</div>';

    return hydrateStage(containerEl, html, function (stageEl) {
      stageEl._hv3LeftKickers = [s0.leftKicker, s1.leftKicker, s2.leftKicker, s3.leftKicker];
      stageEl._hv3RightKickers = [s0.rightKicker, s1.rightKicker, s2.rightKicker, s3.rightKicker];
    });
  }

  /* ========================================================================
     ANIM 0B (3 STEPS): LESSON 00 MERIT-FOCUSED VISUAL (anim-0b-how-it-works)
     0: Drop your own files into Sources · 1: Ask & tap [1] to check quotes
     2: Turn those same files into audio, slides, sites, comics & shared guides
     ======================================================================== */
  function buildAnim0b(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a0b = animDict.anim0b || {};
    var a1 = animDict.anim1 || {};
    var a4 = animDict.anim4 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);

    var files = Array.isArray(a0b.files) && a0b.files.length >= 3
      ? a0b.files
      : ['Syllabus.pdf', 'Trip_Notes.doc', 'Lecture_Video'];
    var question = a0b.q || 'What are the key dates and big ideas?';
    var answer = a0b.a || 'Your answer comes straight from your files';
    var quote = a0b.quote || a4.quoteText || 'Pulled straight from page 4 of your notes.';
    var badge = a0b.badge || 'Grounded in your files';

    var sourcesHtml =
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row gna-0b__src">' +
          '<span class="gna-nb3__ficon" style="--ftint:#76a0ff">' + ICONS.doc + '</span>' +
          '<span class="gna-nb3__fname">' + esc(files[0]) + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
        '<div class="gna-nb3__src-row gna-0b__src">' +
          '<span class="gna-nb3__ficon" style="--ftint:#3fdda0">' + ICONS.drive + '</span>' +
          '<span class="gna-nb3__fname">' + esc(files[1]) + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
        '<div class="gna-nb3__src-row gna-0b__src">' +
          '<span class="gna-nb3__ficon" style="--ftint:#f872b9">' + ICONS.video + '</span>' +
          '<span class="gna-nb3__fname">' + esc(files[2]) + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="gna-nb3__quote-box gna-0b__quote">' +
        '<div class="gna-nb3__quote-lbl gna-ltr-num">1 · ' + esc(files[0]) + '</div>' +
        '<div class="gna-nb3__quote-txt">' + esc(quote) + '</div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__q-bubble gna-0b__q">' + esc(question) + '</div>' +
      '<div class="gna-nb3__a-bubble gna-0b__a">' +
        '<span>' + esc(answer) + ' </span>' +
        '<span class="gna-nb3__cite gna-0b__cite">' +
          '<span class="gna-ltr-num">1</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</span>' +
      '</div>' +
      '<div class="gna-nb3__badge-line gna-0b__badge">' +
        ICONS.shield + '<span>' + esc(badge) + '</span>' +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-grid gna-0b__studio">' +
        '<div class="gna-nb3__stile gna-st--blue gna-0b__tile">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio Overview') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink gna-0b__tile">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--teal gna-0b__tile">' + ICONS.table + '<span>' + esc(a6.sites || 'Sites') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--gold gna-0b__tile">' + ICONS.book + '<span>' + esc(a6.comics || 'Comics') + '</span></div>' +
      '</div>' +
      '<div class="gna-nb3__ready-pill gna-0b__ready">' +
        ICONS.spark + '<span>' + esc(a0b.studioReady || 'Listen, present, or share') + '</span>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.layers + '<span>' + esc(a0b.c0 || (a1.sources || 'Sources') + ' · Your files in one place') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.chat + '<span>' + esc(a0b.c1 || (a1.chat || 'Chat') + ' · Answers with [1] quotes') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--ok">' + ICONS.spark + '<span>' + esc(a0b.c2 || (a1.studio || 'Studio') + ' · Audio, slides, sites & comics') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-0b-how-it-works',
      stageClass: 'gna-a0b',
      steps: 3,
      paneClicks: true,
      animDict: animDict,
      nbTitle: a0b.nbTitle || ch.nbTitle0b,
      ariaLabel: a0b.title || 'How Gemini Notebook works',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 1B (NEW · 5 STEPS): BUILD YOUR FIRST NOTEBOOK IN 90 SECONDS
     0: Home + Create new -> 1: Sources + Add Class_Notes.pdf -> 2: Chat Q&A [1]
     -> 3: Click [1] lights up quote in Sources -> 4: Studio ready (Audio/Slides)
     ======================================================================== */
  function buildAnim1b(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a1b = animDict.anim1b || {};
    var a4 = animDict.anim4 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);

    var createLbl = a1b.createBtn || '+ Create new';
    var addBtn = a1b.addBtn || '+ Add sources';
    var fileName = a1b.file || a1b.fileName || 'Class_Notes.pdf';
    var question = a1b.q || a4.q || 'What are the 3 key points?';
    var reply = a1b.reply || ((a4.a1 || 'Start with small steps') + ' ' + (a4.a2 || 'and check every fact'));
    var quote = a1b.quote || a4.quoteText || 'Pulled straight from page 4 of your notes.';
    var audioLbl = a1b.audio || a6.audio || 'Audio Overview';
    var slideLbl = a1b.slides || a6.slides || 'Slide Deck';

    var sourcesHtml =
      '<div class="gna-nb3__btn-row">' +
        '<div class="gna-nb3__btn-add gna-1b__add">' +
          ICONS.plus + '<span>' + esc(addBtn.replace(/^\+\s*/, '')) + '</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="gna-nb3__btn-add gna-nb3__btn-add--subtle" aria-hidden="true">' +
          ICONS.plus + '<span>' + esc(ch.noteBtn) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="gna-nb3__src-row gna-1b__file">' +
        '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '<span class="gna-nb3__fname">' + esc(fileName) + '</span>' +
      '</div>' +
      '<div class="gna-nb3__quote-box gna-1b__quote">' +
        '<div class="gna-nb3__quote-lbl gna-ltr-num">1 · ' + esc(fileName) + '</div>' +
        '<div class="gna-nb3__quote-txt">' + esc(quote) + '</div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__q-bubble gna-1b__q">' + esc(question) + '</div>' +
      '<div class="gna-nb3__a-bubble gna-1b__a">' +
        '<span>' + esc(reply) + ' </span>' +
        '<span class="gna-nb3__cite gna-1b__cite">' +
          '<span class="gna-ltr-num">1</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</span>' +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-grid gna-1b__studio">' +
        '<div class="gna-nb3__stile gna-st--blue gna-1b__stile-1">' + ICONS.wave + '<span>' + esc(audioLbl) + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink gna-1b__stile-2">' + ICONS.slide + '<span>' + esc(slideLbl) + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--green">' + ICONS.video + '<span>' + esc(a6.video || 'Video') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--purple">' + ICONS.nodes + '<span>' + esc(a6.mindmap || 'Mind Map') + '</span></div>' +
      '</div>' +
      '<div class="gna-nb3__ready-pill gna-1b__ready">' +
        ICONS.spark + '<span>' + esc(a1b.studioReady || 'Ready to create') + '</span>' +
      '</div>';

    var overlayHtml =
      '<div class="gna-1b__home" aria-hidden="true">' +
        '<div class="gna-1b__home-head">' +
          '<span class="gna-1b__home-url gna-ltr-num">notebook.google.com</span>' +
        '</div>' +
        '<div class="gna-1b__home-cards">' +
          '<div class="gna-1b__create-card">' +
            '<span class="gna-1b__create-ico">' + ICONS.plus + '</span>' +
            '<span>' + esc(createLbl.replace(/^\+\s*/, '')) + '</span>' +
            '<span class="gna-click-dot" aria-hidden="true"></span>' +
          '</div>' +
          '<div class="gna-1b__ghost-card"><i></i><i class="s"></i></div>' +
          '<div class="gna-1b__ghost-card"><i></i><i class="s"></i></div>' +
        '</div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.plus + '<span>' + esc(createLbl.replace(/^\+\s*/, '')) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1">' + ICONS.layers + '<span>' + esc(a1.sources || 'Sources') + ': ' + esc(fileName) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2">' + ICONS.chat + '<span>' + esc(a1.chat || 'Chat') + ' · [1]</span></span>' +
        '<span class="gna-callout-msg gna-callout--s3 gna-callout--gold">' + ICONS.arrowLeft + '<span>' + esc(a1.chat || 'Chat') + ' [1] → ' + esc(a1.sources || 'Sources') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s4 gna-callout--gold">' + ICONS.spark + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc(audioLbl) + ' · ' + esc(slideLbl) + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-1b-first-notebook',
      stageClass: 'gna-a1b',
      steps: 5,
      animDict: animDict,
      nbTitle: a1b.nbTitle || ch.nbTitle1b,
      ariaLabel: a1b.title || 'Build your first notebook in 90 seconds',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      overlayHtml: overlayHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 1 (3 STEPS): THREE PANES, ONE SIMPLE MAP (anim-1-workspace-map)
     Step 0: Left Sources glows · Step 1: Center Chat glows · Step 2: Right Studio glows
     ======================================================================== */
  function buildAnim1(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a2 = animDict.anim2 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);
    var files = Array.isArray(a2.items) ? a2.items : ['Study_Notes.pdf', 'Lecture_Video', 'Team_Doc'];

    var sourcesHtml =
      '<div class="gna-nb3__pane-note">' + esc(a1.s1 || 'Your shelf of trusted files') + '</div>' +
      '<div class="gna-nb3__select-row" aria-hidden="true"><span>' + esc(ch.selectAll) + '</span><span>3</span></div>' +
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">' + esc(files[0] || 'Study_Notes.pdf') + '</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">' + esc(files[1] || 'Lecture_Video') + '</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">' + esc(files[2] || 'Team_Doc') + '</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__pane-note">' + esc(a1.s2 || 'Ask questions & check [1] quotes') + '</div>' +
      '<div class="gna-nb3__q-bubble gna-nb3__q-bubble--wire"><i></i></div>' +
      '<div class="gna-nb3__a-bubble">' +
        '<span class="gna-nb3__wbar"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid"></span>' +
        '<span class="gna-nb3__cite gna-ltr-num">1</span>' +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__pane-note">' + esc(a1.s3 || 'Turn notes into audio, slides & visuals') + '</div>' +
      '<div class="gna-nb3__studio-grid">' +
        '<div class="gna-nb3__stile gna-st--blue">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio Overview') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--gold">' + ICONS.chart + '<span>' + esc(a6.info || 'Infographic') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--purple">' + ICONS.nodes + '<span>' + esc(a6.mindmap || 'Mind Map') + '</span></div>' +
      '</div>' +
      '<div class="gna-nb3__sart-list" aria-hidden="true">' +
        '<div class="gna-nb3__sart gna-st--blue">' + ICONS.wave + '<span>' + esc(ch.courseAudio) + ' · 5:11</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0"><b class="gna-ltr-num">1</b> ' + esc(a1.sources || 'Sources') + ' · ' + esc(a1.s1 || 'Add your files') + '</span>' +
        '<span class="gna-callout-msg gna-callout--s1"><b class="gna-ltr-num">2</b> ' + esc(a1.chat || 'Chat') + ' · ' + esc(a1.s2 || 'Ask questions') + '</span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold"><b class="gna-ltr-num">3</b> ' + esc(a1.studio || 'Studio') + ' · ' + esc(a1.s3 || 'Create outputs') + '</span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-1-workspace-map',
      stageClass: 'gna-a1',
      steps: 3,
      paneClicks: true,
      animDict: animDict,
      nbTitle: ch.nbTitle1,
      sourcesBadgeHtml: '<span class="gna-nb3__pnum gna-ltr-num">1</span>',
      chatBadgeHtml: '<span class="gna-nb3__pnum gna-ltr-num">2</span>',
      studioBadgeHtml: '<span class="gna-nb3__pnum gna-ltr-num">3</span>',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 2 (3 STEPS): ADD ALMOST ANYTHING YOU HAVE (anim-2-add-sources)
     0: Drop PDF + Drive Docs in Sources · 1: Paste YouTube + Web link
     2: 4 sources ready -> Chat + Studio wake up lit!
     ======================================================================== */
  function buildAnim2(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a2 = animDict.anim2 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);
    var items = Array.isArray(a2.items) ? a2.items : ['Study_Notes.pdf', 'Lecture_Video', 'Team_Doc', 'Web_Article'];

    var sourcesHtml =
      '<div class="gna-nb3__btn-row">' +
        '<div class="gna-nb3__btn-add gna-a2__add">' +
          ICONS.plus + '<span>' + esc(a2.header || 'Add sources') + '</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="gna-nb3__btn-add gna-nb3__btn-add--subtle" aria-hidden="true">' +
          ICONS.plus + '<span>' + esc(ch.createNoteBtn) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="gna-nb3__web-bar gna-a2__webbar">' +
        '<span class="gna-nb3__web-ph">' + esc(ch.searchWebPh) + '</span>' +
        '<div class="gna-nb3__web-pills">' +
          '<span class="gna-nb3__web-pill">' + ICONS.globe + '<span>' + esc(ch.web) + ' ▾</span></span>' +
          '<span class="gna-nb3__web-pill">' + ICONS.search + '<span>' + esc(ch.fastResearch) + ' ▾</span></span>' +
          '<span class="gna-nb3__web-go" aria-hidden="true">' + ICONS.arrow + '</span>' +
        '</div>' +
        '<span class="gna-click-dot" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row gna-a2__row gna-a2__row--g1">' +
          '<span class="gna-nb3__ficon" style="--ftint:#76a0ff">' + ICONS.doc + '</span>' +
          '<span class="gna-nb3__fname">' + esc(items[0] || 'Study_Notes.pdf') + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
        '<div class="gna-nb3__src-row gna-a2__row gna-a2__row--g1">' +
          '<span class="gna-nb3__ficon" style="--ftint:#3fdda0">' + ICONS.drive + '</span>' +
          '<span class="gna-nb3__fname">' + esc(items[2] || 'Drive_Doc') + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
        '<div class="gna-nb3__src-row gna-a2__row gna-a2__row--g2">' +
          '<span class="gna-nb3__ficon" style="--ftint:#f872b9">' + ICONS.video + '</span>' +
          '<span class="gna-nb3__fname">' + esc(items[1] || 'Lecture_Video') + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
        '<div class="gna-nb3__src-row gna-a2__row gna-a2__row--g2">' +
          '<span class="gna-nb3__ficon" style="--ftint:#4dd2e1">' + ICONS.globe + '</span>' +
          '<span class="gna-nb3__fname">' + esc(items[3] || 'Web_Article') + '</span>' +
          '<span class="gna-nb3__chk is-checked">' + ICONS.check + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="gna-nb3__ok-pill gna-a2__ready">' +
        '<span class="gna-nb3__ok-dot"></span><span>' + esc(a2.status || '4 sources ready') + '</span>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__ready-card gna-a2__chat-ready">' +
        '<div class="gna-nb3__mini-tag">' + ICONS.spark + '<span>' + esc(a2.status || '4 sources ready') + '</span></div>' +
        '<span class="gna-nb3__wbar"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid"></span>' +
        '<div class="gna-nb3__chip-row"><span class="gna-nb3__qchip"></span><span class="gna-nb3__qchip gna-nb3__qchip--sm"></span></div>' +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-stack gna-a2__studio-ready">' +
        '<div class="gna-nb3__stile gna-st--blue">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio Overview') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--green">' + ICONS.video + '<span>' + esc(a6.video || 'Video') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--purple">' + ICONS.nodes + '<span>' + esc(a6.mindmap || 'Mind Map') + '</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.doc + '<span>PDF + Google Drive → ' + esc(a1.sources || 'Sources') + ' (2/4)</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1">' + ICONS.video + '<span>YouTube + ' + esc(ch.web) + ' → ' + esc(a1.sources || 'Sources') + ' (4/4)</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--ok">' + ICONS.check + '<span>' + esc(a2.status || '4 sources ready') + ' → ' + esc(a1.chat || 'Chat') + ' &amp; ' + esc(a1.studio || 'Studio') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-2-add-sources',
      stageClass: 'gna-a2',
      shellClass: 'gna-nb3--sources-wide',
      steps: 3,
      animDict: animDict,
      nbTitle: ch.nbTitle2,
      ariaLabel: a2.header || 'Add sources',
      sourcesBadgeHtml: '<span class="gna-nb3__count gna-ltr-num"><i class="gna-a2__c0">2</i><i class="gna-a2__c1">4</i></span>',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 3 (3 STEPS): CHECKBOXES STEER YOUR ANSWERS (anim-3-checkbox-spotlight)
     0: All 5 checked (5 of 5) · 1: Uncheck 3 old files -> 2 of 5 stay lit
     2: Chat & Studio both display "Using 2 checked files only"
     ======================================================================== */
  function buildAnim3(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a3 = animDict.anim3 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);
    var chips = [
      a3.chip1 || 'Chapter 1.pdf',
      a3.chip2 || 'Class Notes',
      a3.chip3 || 'Old Draft',
      a3.chip4 || 'Lab Guide',
      a3.chip5 || 'Appendix'
    ];

    var rowsHtml = '';
    for (var i = 0; i < 5; i += 1) {
      var cls = i < 2 ? 'gna-a3__keep' : 'gna-a3__drop';
      var dot = i === 2 ? '<span class="gna-click-dot" aria-hidden="true"></span>' : '';
      rowsHtml +=
        '<div class="gna-nb3__src-row gna-a3__row ' + cls + '">' +
          '<span class="gna-nb3__chk gna-a3__chk">' + ICONS.check + dot + '</span>' +
          '<span class="gna-nb3__fname">' + esc(chips[i]) + '</span>' +
        '</div>';
    }

    var sourcesHtml =
      '<div class="gna-nb3__select-row" aria-hidden="true"><span>' + esc(ch.selectAll) + '</span><span class="gna-ltr-num"><i class="gna-a3__c5">5/5</i><i class="gna-a3__c2">2/5</i></span></div>' +
      '<div class="gna-nb3__src-list">' + rowsHtml + '</div>';

    var chatHtml =
      '<div class="gna-nb3__scope-pill gna-a3__scope-chat">' +
        ICONS.shield +
        '<span class="gna-a3__scope-all gna-ltr-num">5 / 5</span>' +
        '<span class="gna-a3__scope-two">' + esc(a3.active || '2 of 5 checked') + '</span>' +
      '</div>' +
      '<div class="gna-nb3__a-bubble gna-a3__ans">' +
        '<span class="gna-nb3__wbar"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--short"></span>' +
      '</div>' +
      '<div class="gna-nb3__badge-line gna-a3__badge">' +
        ICONS.check + '<span>' + esc(a3.badge || 'Answers use checked files only') + '</span>' +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph"><span class="gna-a3__scope-all">5 ' + esc(ch.sourcesCountWord) + '</span><span class="gna-a3__scope-two">2 ' + esc(ch.sourcesCountWord) + '</span></span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__scope-pill gna-a3__scope-studio">' +
        ICONS.spark +
        '<span class="gna-a3__scope-all gna-ltr-num">5</span>' +
        '<span class="gna-a3__scope-two">' + esc(a3.active || '2 of 5 checked') + '</span>' +
      '</div>' +
      '<div class="gna-nb3__studio-stack">' +
        '<div class="gna-nb3__stile gna-st--blue gna-a3__stile">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio Overview') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink gna-a3__stile">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--gold gna-a3__stile">' + ICONS.chart + '<span>' + esc(ch.flashcards) + '</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.layers + '<span>' + esc(a1.sources || 'Sources') + ':</span><span class="gna-callout-pill gna-ltr-num">5 / 5</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1">' + ICONS.check + '<span>' + esc(a1.sources || 'Sources') + ': ' + esc(a3.active || '2 of 5 checked') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--ok">' + ICONS.arrow + '<span>' + esc(a1.chat || 'Chat') + ' &amp; ' + esc(a1.studio || 'Studio') + ': ' + esc(a3.badge || 'Using 2 checked files only') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-3-checkbox-spotlight',
      stageClass: 'gna-a3',
      shellClass: 'gna-nb3--sources-wide',
      steps: 3,
      animDict: animDict,
      nbTitle: ch.nbTitle3,
      ariaLabel: a3.header || 'Focus your sources',
      sourcesBadgeHtml: '<span class="gna-nb3__count gna-ltr-num"><i class="gna-a3__c5">5/5</i><i class="gna-a3__c2">2/5</i></span>',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 4 (3 STEPS): TAP [1] TO VERIFY ANY FACT (anim-4-citations)
     0: Question + grounded reply with [1] in Center Chat
     1: Tap [1] in Chat -> golden beam bridges left to Sources
     2: Exact source passage opens & highlights warm gold inside Left Sources!
     ======================================================================== */
  function buildAnim4(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a4 = animDict.anim4 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);
    var citeVal = a4.cite != null ? a4.cite : '1';

    var sourcesHtml =
      '<div class="gna-nb3__src-viewer gna-a4__viewer">' +
        '<div class="gna-nb3__src-vhead">' + ICONS.doc + '<span>' + esc(a4.quoteHeader || 'Source quote') + '</span></div>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--dim"></span>' +
        '<div class="gna-nb3__quote-box gna-a4__quote">' +
          '<span class="gna-nb3__quote-tag gna-ltr-num">' + esc(citeVal) + '</span>' +
          '<span>' + esc(a4.quoteText || 'Pulled straight from page 4 of your notes.') + '</span>' +
        '</div>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid gna-nb3__wbar--dim"></span>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__q-bubble">' + esc(a4.q || 'What are the 3 big takeaways?') + '</div>' +
      '<div class="gna-nb3__thoughts" aria-hidden="true"><span class="gna-nb3__thoughts-dot"></span><span>' + esc(ch.thoughts) + ' ▾</span></div>' +
      '<div class="gna-nb3__a-bubble gna-a4__ans">' +
        '<span>' + esc(a4.a1 || 'Start with small steps') + ' </span>' +
        '<span>' + esc(a4.a2 || 'and check every fact') + ' </span>' +
        '<span class="gna-nb3__cite gna-a4__cite">' +
          '<span class="gna-ltr-num">' + esc(citeVal) + '</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</span>' +
      '</div>' +
      '<div class="gna-a4__beam" aria-hidden="true">' +
        ICONS.arrowLeft + '<span class="gna-ltr-num">' + esc(citeVal) + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-stack">' +
        '<div class="gna-nb3__stile gna-st--blue">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio Overview') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--gold">' + ICONS.note + '<span>' + esc((animDict.anim5 && animDict.anim5.noteTitle) || 'Pinned Note') + '</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.chat + '<span>' + esc(a1.chat || 'Chat') + ' · [' + esc(citeVal) + ']</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.arrowLeft + '<span>' + esc(a1.chat || 'Chat') + ' [' + esc(citeVal) + '] → ' + esc(a1.sources || 'Sources') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold">' + ICONS.doc + '<span>' + esc(a1.sources || 'Sources') + ': ' + esc(a4.quoteHeader || 'Source quote') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-4-citations',
      stageClass: 'gna-a4',
      steps: 3,
      animDict: animDict,
      nbTitle: ch.nbTitle4,
      ariaLabel: a4.quoteHeader || 'Source quote',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 5 (3 STEPS): SAVE GREAT ANSWERS TO STUDIO (anim-5-save-note)
     0: Great answer in Center Chat · 1: Tap Save to note -> cue crosses to Studio
     2: Saved Note card lands cleanly in Right Studio with Convert to source!
     ======================================================================== */
  function buildAnim5(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a5 = animDict.anim5 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);

    var sourcesHtml =
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Brew_Guide.pdf</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Tea_Temps.doc</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__a-bubble gna-a5__ans">' +
        '<div class="gna-a5__text">' + esc(a5.answer || 'Clear 3-step summary ready.') + ' <span class="gna-nb3__cite gna-ltr-num">1</span></div>' +
        '<div class="gna-nb3__wbar gna-nb3__wbar--mid"></div>' +
      '</div>' +
      '<div class="gna-a5__actions-row">' +
        '<div class="gna-a5__pin-btn">' +
          ICONS.pin + '<span>' + esc(a5.saveBtn || 'Save to note') + '</span>' +
          '<span class="gna-click-dot" aria-hidden="true"></span>' +
        '</div>' +
        '<span class="gna-a5__mini-ico" aria-hidden="true">' + ICONS.copy + '</span>' +
        '<span class="gna-a5__mini-ico" aria-hidden="true">' + ICONS.thumbUp + '</span>' +
      '</div>' +
      '<div class="gna-a5__beam" aria-hidden="true">' +
        '<span>' + esc(a5.saveBtn || 'Save to note') + '</span>' + ICONS.arrow +
      '</div>' +
      '<div class="gna-nb3__composer" aria-hidden="true">' +
        '<span class="gna-nb3__composer-sliders">' + ICONS.sliders + '</span>' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-mini-row">' +
        '<span class="gna-nb3__spip gna-st--blue">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio') + '</span></span>' +
        '<span class="gna-nb3__spip gna-st--pink">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slides') + '</span></span>' +
      '</div>' +
      '<div class="gna-a5__note-card">' +
        '<div class="gna-a5__note-head">' + ICONS.note + '<span>' + esc(a5.noteTitle || 'Pinned Note') + '</span></div>' +
        '<div class="gna-nb3__wbar"></div>' +
        '<div class="gna-a5__convert">' + ICONS.spark + '<span>' + esc(a5.convertBadge || 'Convert to source') + '</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.chat + '<span>' + esc(a1.chat || 'Chat') + ': ' + esc(a5.answer || 'Summary ready') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1">' + ICONS.arrow + '<span>' + esc(a5.saveBtn || 'Save to note') + ' → ' + esc(a1.studio || 'Studio') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold">' + ICONS.note + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc(a5.noteTitle || 'Pinned Note') + ' · ' + esc(a5.convertBadge || 'Convert to source') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-5-save-note',
      stageClass: 'gna-a5',
      steps: 3,
      animDict: animDict,
      nbTitle: ch.nbTitle4,
      ariaLabel: a5.saveBtn || 'Save to note',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 6 (4 STEPS): REAL 2×5 10-TILE STUDIO GRID (anim-6-studio-formats)
     Matches real 06_studio_grid.webp 1:1 (zero invented merged tiles!):
     0: Audio Overview (waveform + Join) · 1: Video Overview & Comics
     2: Sites & Reports · 3: Mind Map, Infographic, Quiz & Flashcards
     ======================================================================== */
  function buildAnim6(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a6 = animDict.anim6 || {};
    var ch = getChromeLabels(animDict);

    var waveBars = '';
    var heights = [12, 24, 16, 30, 20, 28, 14, 22, 12];
    for (var i = 0; i < heights.length; i += 1) {
      waveBars += '<span class="gna-a6__wbar" style="--h1:' + Math.max(6, heights[i] - 8) + 'px;--h2:' + heights[i] + 'px;--d:' + (i * 0.08).toFixed(2) + 's"></span>';
    }

    var sourcesHtml =
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Coral_Reefs.pdf</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Ocean_Lab.doc</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Field_Video</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Data_2026.csv</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__mini-tag">' + ICONS.check + '<span>4 → ' + esc(a1.studio || 'Studio') + '</span></div>' +
      '<div class="gna-nb3__a-bubble">' +
        '<span class="gna-nb3__wbar"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid"></span>' +
      '</div>';

    var realTiles = [
      { label: a6.audio || 'Audio Overview',   ico: ICONS.wave,   tone: 'gna-st--blue',   step: 0 },
      { label: a6.slides || 'Slide Deck',      ico: ICONS.slide,  tone: 'gna-st--pink',   step: 0 },
      { label: a6.video || 'Video Overview',   ico: ICONS.video,  tone: 'gna-st--green',  step: 1 },
      { label: a6.mindmap || 'Mind Map',       ico: ICONS.nodes,  tone: 'gna-st--purple', step: 3 },
      { label: a6.reports || 'Reports',        ico: ICONS.doc,    tone: 'gna-st--gold',   step: 2 },
      { label: a6.flashcards || ch.flashcards, ico: ICONS.layers, tone: 'gna-st--pink',   step: 3 },
      { label: a6.quiz || ch.quiz,             ico: ICONS.check,  tone: 'gna-st--teal',   step: 3 },
      { label: a6.info || 'Infographic',       ico: ICONS.chart,  tone: 'gna-st--purple', step: 3 },
      { label: a6.sites || 'Sites',            ico: ICONS.table,  tone: 'gna-st--teal',   step: 2 },
      { label: a6.comics || 'Comics',          ico: ICONS.book,   tone: 'gna-st--gold',   step: 1 }
    ];

    var tilesHtml = '';
    for (var ti = 0; ti < realTiles.length; ti += 1) {
      var t = realTiles[ti];
      tilesHtml +=
        '<span class="gna-a6__tile ' + t.tone + ' gna-a6__tile--s' + t.step + '" data-jump-step="' + t.step + '">' +
          t.ico + '<span>' + esc(t.label) + '</span>' +
        '</span>';
    }

    var studioHtml =
      '<div class="gna-a6__grid10">' + tilesHtml + '</div>' +
      '<div class="gna-a6__preview">' +
        /* Step 0: Audio Overview + Join */
        '<div class="gna-a6__panel gna-a6__panel--0">' +
          '<div class="gna-a6__phead"><span>' + esc(a6.audio || 'Audio Overview') + '</span><span class="gna-a6__join-pill">' + ICONS.mic + '<span>' + esc(ch.join) + '</span></span></div>' +
          '<div class="gna-a6__wave" aria-hidden="true">' + waveBars + '</div>' +
        '</div>' +
        /* Step 1: Video Overview & Comics */
        '<div class="gna-a6__panel gna-a6__panel--1">' +
          '<div class="gna-a6__phead"><span>' + esc((a6.video || 'Video Overview') + ' · ' + (a6.comics || 'Comics')) + '</span><span class="gna-a6__tag gna-ltr-num">16:9</span></div>' +
          '<div class="gna-a6__comic" aria-hidden="true">' +
            '<div class="gna-a6__frame gna-a6__frame--hero">' + ICONS.playMini + '</div>' +
            '<div class="gna-a6__frame"><i></i><i class="s"></i></div>' +
            '<div class="gna-a6__frame"><i></i><i class="s"></i></div>' +
          '</div>' +
        '</div>' +
        /* Step 2: Sites & Reports */
        '<div class="gna-a6__panel gna-a6__panel--2">' +
          '<div class="gna-a6__phead"><span>' + esc((a6.sites || 'Sites') + ' · ' + (a6.reports || 'Reports')) + '</span><span class="gna-a6__sheets-pill">' + esc(ch.interactive) + '</span></div>' +
          '<div class="gna-a6__table" aria-hidden="true">' +
            '<div class="gna-a6__tr gna-a6__tr--h"><i></i><i></i><i></i></div>' +
            '<div class="gna-a6__tr"><i></i><i></i><i></i></div>' +
            '<div class="gna-a6__tr"><i></i><i></i><i></i></div>' +
          '</div>' +
        '</div>' +
        /* Step 3: Mind Map, Infographic, Quiz & Flashcards */
        '<div class="gna-a6__panel gna-a6__panel--3">' +
          '<div class="gna-a6__phead"><span>' + esc((a6.info || 'Infographic') + ' · ' + (a6.mindmap || 'Mind Map')) + '</span><span class="gna-a6__sheets-pill">' + esc(ch.toSheets) + '</span></div>' +
          '<div class="gna-a6__visual-split" aria-hidden="true">' +
            '<div class="gna-a6__ring"></div>' +
            '<svg class="gna-a6__map" viewBox="0 0 140 52">' +
              '<path d="M 70,26 C 48,26 40,12 18,12 M 70,26 C 48,26 40,40 18,40 M 70,26 C 92,26 100,12 122,12 M 70,26 C 92,26 100,40 122,40" fill="none" stroke="rgba(118,187,255,0.55)" stroke-width="1.6"/>' +
              '<circle cx="70" cy="26" r="5" fill="#ECDF77"/>' +
              '<circle cx="18" cy="12" r="3.8" fill="#B39DFF"/>' +
              '<circle cx="18" cy="40" r="3.8" fill="#76BBFF"/>' +
              '<circle cx="122" cy="12" r="3.8" fill="#76BBFF"/>' +
              '<circle cx="122" cy="40" r="3.8" fill="#68D8A6"/>' +
            '</svg>' +
          '</div>' +
        '</div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0 gna-callout--gold">' + ICONS.wave + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc(a6.audio || 'Audio Overview') + ' + ' + esc(ch.join) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.video + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc((a6.video || 'Video Overview') + ' · ' + (a6.comics || 'Comics')) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold">' + ICONS.table + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc((a6.sites || 'Sites') + ' · ' + (a6.reports || 'Reports')) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s3 gna-callout--ok">' + ICONS.nodes + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc((a6.mindmap || 'Mind Map') + ', ' + (a6.info || 'Infographic') + ', ' + (a6.quiz || ch.quiz)) + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-6-studio-formats',
      stageClass: 'gna-a6',
      shellClass: 'gna-nb3--studio-wide',
      steps: 4,
      animDict: animDict,
      nbTitle: ch.nbTitle6,
      ariaLabel: a6.title || 'Studio outputs',
      sourcesBadgeHtml: '<span class="gna-nb3__count gna-ltr-num">4</span>',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 6B (NEW · 3 STEPS): BUILD & REVISE SLIDE DECKS IN ONE LINE
     0: Tap Slide Deck -> outline + slides render · 1: Tap pencil Revise -> 1-line note
     2: Slide 3 updates cleanly with 3 bullets + Export PDF / PPTX lights up!
     ======================================================================== */
  function buildAnim6b(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a6 = animDict.anim6 || {};
    var a6b = animDict.anim6b || {};
    var ch = getChromeLabels(animDict);

    var slideLbl = a6b.title || a6.slides || 'Slide Deck';
    var revisePrompt = a6b.prompt || 'Make slide 3 shorter with 3 bullets';
    var updatedLbl = a6b.updated || 'Updated';
    var exportLbl = a6b.exportBtn || 'Export PDF / PPTX';

    var sourcesHtml =
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Unit_Packet.pdf</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Key_Stats.doc</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__a-bubble">' +
        '<span class="gna-nb3__wbar"></span>' +
        '<span class="gna-nb3__wbar gna-nb3__wbar--mid"></span>' +
        '<span class="gna-nb3__cite gna-ltr-num">1</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-6b__top">' +
        '<span class="gna-6b__deck-btn">' + ICONS.slide + '<span>' + esc(slideLbl) + '</span><span class="gna-click-dot" aria-hidden="true"></span></span>' +
        '<span class="gna-6b__rev-btn">' + ICONS.pencil + '<span>' + esc(a6b.reviseBtn || 'Revise') + '</span><span class="gna-click-dot" aria-hidden="true"></span></span>' +
      '</div>' +
      '<div class="gna-6b__slide-card">' +
        '<div class="gna-6b__slide-head">' +
          '<span class="gna-ltr-num">' + esc(ch.slideOf) + '</span>' +
          '<span class="gna-6b__updated-tag">' + ICONS.spark + '<span>' + esc(updatedLbl) + '</span></span>' +
        '</div>' +
        '<div class="gna-6b__slide-dense" aria-hidden="true">' +
          '<i></i><i></i><i></i><i></i><i class="s"></i>' +
        '</div>' +
        '<ul class="gna-6b__slide-clean" aria-hidden="true">' +
          '<li><span></span></li><li><span></span></li><li><span class="s"></span></li>' +
        '</ul>' +
      '</div>' +
      '<div class="gna-6b__prompt-box">' +
        ICONS.pencil + '<span>"' + esc(revisePrompt) + '"</span>' +
      '</div>' +
      '<div class="gna-6b__export">' +
        ICONS.download + '<span>' + esc(exportLbl) + '</span>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.slide + '<span>' + esc(a1.studio || 'Studio') + ': ' + esc(slideLbl) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.pencil + '<span>' + esc(a6b.reviseBtn || 'Revise') + ': "' + esc(revisePrompt) + '"</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--ok">' + ICONS.download + '<span>' + esc(ch.slide3Bullets) + ' · ' + esc(exportLbl) + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-6b-slide-revise',
      stageClass: 'gna-a6b',
      shellClass: 'gna-nb3--studio-wide',
      steps: 3,
      animDict: animDict,
      nbTitle: ch.nbTitle6,
      ariaLabel: slideLbl,
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 7 (3 STEPS): MOBILE CAPTURE & 3-TAB MOBILE SHELL (anim-7-mobile-capture)
     0: Home 4-button capture dock (Camera / Mic / Quick Note / + New)
     1: Luminous blue vertical-pill Voice Recorder (1 hr -> searchable source)
     2: 3-Tab Mobile Notebook (Sources | Chat | Studio) + Downloaded Offline pill!
     ======================================================================== */
  function buildAnim7(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a7 = animDict.anim7 || {};
    var ch = getChromeLabels(animDict);
    var tabs = Array.isArray(a7.tabs) ? a7.tabs : ['All', 'My notebooks', 'Shared', 'Downloaded'];

    var tabsHtml = '';
    for (var t = 0; t < Math.min(4, tabs.length); t += 1) {
      tabsHtml += '<span class="gna-a7__tab' + (t === 0 ? ' gna-a7__tab--active' : '') + '">' + esc(tabs[t]) + '</span>';
    }

    var pillSpecs = [
      [10, 20, '1.35s', '0.10s'],
      [12, 24, '1.22s', '0.28s'],
      [12, 28, '1.40s', '0.45s'],
      [14, 38, '1.18s', '0.15s'],
      [20, 56, '1.12s', '0.32s'],
      [26, 78, '1.05s', '0.05s'],
      [34, 92, '1.15s', '0.22s'],
      [24, 68, '1.20s', '0.40s'],
      [16, 44, '1.32s', '0.18s'],
      [12, 32, '1.26s', '0.50s'],
      [20, 58, '1.14s', '0.26s'],
      [14, 36, '1.28s', '0.08s']
    ];
    var waveformHtml = '';
    for (var b = 0; b < pillSpecs.length; b += 1) {
      waveformHtml +=
        '<span class="gna-a7__pillbar" style="--vh1:' + pillSpecs[b][0] + 'px;--vh2:' + pillSpecs[b][1] + 'px;--vd:' + pillSpecs[b][2] + ';--vdelay:' + pillSpecs[b][3] + '"></span>';
    }

    var rowTints = ['rgba(236,223,119,0.22)', 'rgba(94,163,255,0.22)', 'rgba(179,157,255,0.22)'];
    var abstractRows = '';
    for (var r = 0; r < 3; r += 1) {
      abstractRows +=
        '<div class="gna-a7__row" aria-hidden="true">' +
          '<span class="gna-a7__row-sq" style="background:' + rowTints[r] + '"></span>' +
          '<div class="gna-a7__row-bars">' +
            '<span class="gna-a7__rbar" style="width:' + (86 - r * 9) + '%"></span>' +
            '<span class="gna-a7__rbar gna-a7__rbar--sub"></span>' +
          '</div>' +
          '<span class="gna-a7__row-play">' + ICONS.playMini + '</span>' +
        '</div>';
    }

    return (
      '<div class="gna-stage gna-a7" data-anim="anim-7-mobile-capture" data-steps="3" data-active-step="0" data-step-ms="' + DEFAULT_STEP_MS + '" role="region" aria-label="' + esc(a7.appName || 'Gemini Notebook') + '">' +
        '<div class="gna-nb3-meta">' +
          '<div class="gna-nb3-meta__left">' +
            buildStepDotsHtml(3, 0, animDict) +
            '<span class="gna-step-counter gna-ltr-num" aria-hidden="true">1 / 3</span>' +
          '</div>' +
          '<div class="gna-nb3-meta__right">' + toggleButtonHtml(animDict) + '</div>' +
        '</div>' +
        '<div class="gna-phone-wrap">' +
          '<div class="gna-phone">' +
            '<div class="gna-phone__island" aria-hidden="true"></div>' +
            '<div class="gna-a7__screens">' +
              /* Step 0: Mobile Home + 4-Button Capture Dock */
              '<div class="gna-a7__screen gna-a7__home">' +
                '<div class="gna-a7__topbar">' +
                  '<span class="gna-a7__brand">' + esc(a7.appName || 'Gemini Notebook') + '</span>' +
                  '<div class="gna-a7__top-icons" aria-hidden="true">' +
                    '<span class="gna-a7__search-ico">' + ICONS.search + '</span>' +
                    '<span class="gna-a7__avatar"></span>' +
                  '</div>' +
                '</div>' +
                '<div class="gna-a7__tabs">' + tabsHtml + '</div>' +
                '<div class="gna-a7__rows">' + abstractRows + '</div>' +
                '<div class="gna-a7__dock">' +
                  '<span class="gna-a7__dock-btn gna-a7__dock-btn--cam" aria-label="' + esc(a7.cam || 'Scan page') + '">' +
                    ICONS.camera + '<span class="gna-click-dot" aria-hidden="true"></span>' +
                  '</span>' +
                  '<span class="gna-a7__dock-btn gna-a7__dock-btn--mic" aria-label="' + esc(a7.mic || 'Record 1 hr') + '">' +
                    ICONS.mic +
                  '</span>' +
                  '<span class="gna-a7__dock-btn" aria-label="' + esc(a7.note || 'Quick note') + '">' + ICONS.note + '</span>' +
                  '<span class="gna-a7__new-pill">' + ICONS.notebook + '<span>' + esc(a7.newBtn || 'New') + '</span></span>' +
                '</div>' +
              '</div>' +

              /* Step 1: Luminous Blue Vertical Pill Voice Recorder */
              '<div class="gna-a7__screen gna-a7__recorder">' +
                '<span class="gna-a7__rec-close" aria-hidden="true">' + ICONS.close + '</span>' +
                '<div class="gna-a7__waveform" aria-hidden="true">' + waveformHtml + '</div>' +
                '<div class="gna-a7__timer-row">' +
                  '<span class="gna-a7__rec-dot" aria-hidden="true"></span>' +
                  '<span class="gna-ltr-num">' + esc(a7.recTime || '00:05.80') + '</span>' +
                '</div>' +
                '<div class="gna-a7__rec-controls">' +
                  '<span class="gna-a7__rec-btn" aria-hidden="true">' + ICONS.pauseThin + '</span>' +
                  '<span class="gna-a7__rec-btn gna-a7__rec-btn--done" aria-hidden="true">' + ICONS.check + '</span>' +
                '</div>' +
                '<div class="gna-a7__rec-hint">' + esc(a7.recHint || 'Voice turns straight into a source') + '</div>' +
              '</div>' +

              /* Step 2: Authentic 3-Tab Mobile Notebook Shell (Sources | Chat | Studio) + Offline Audio */
              '<div class="gna-a7__screen gna-a7__saved">' +
                '<div class="gna-mob-3tabs">' +
                  '<span class="gna-mob-3tab is-on">' + esc(a1.sources || 'Sources') + '</span>' +
                  '<span class="gna-mob-3tab">' + esc(a1.chat || 'Chat') + '</span>' +
                  '<span class="gna-mob-3tab">' + esc(a1.studio || 'Studio') + '</span>' +
                '</div>' +
                '<div class="gna-a7__saved-list">' +
                  '<div class="gna-a7__saved-item">' + ICONS.camera + '<span>' + esc(a7.cam || 'Scan page') + '</span>' + ICONS.check + '</div>' +
                  '<div class="gna-a7__saved-item is-new">' + ICONS.mic + '<span>Voice_Note.m4a</span>' + ICONS.check + '</div>' +
                  '<div class="gna-a7__saved-item">' + ICONS.note + '<span>' + esc(a7.note || 'Quick note') + '</span>' + ICONS.check + '</div>' +
                '</div>' +
                '<div class="gna-a7__offline-card">' +
                  ICONS.download +
                  '<span>' + esc(tabs[3] || 'Downloaded') + ' · ' + esc(ch.audioOffline) + '</span>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="gna-phone__homebar" aria-hidden="true"></div>' +
          '</div>' +

          /* Localized mobile capture legend synced with steps */
          '<div class="gna-a7__legend">' +
            '<button type="button" class="gna-a7__leg-item gna-a7__leg-item--0" data-jump-step="0">' + ICONS.camera + '<span>' + esc(a7.cam || 'Scan page') + '</span></button>' +
            '<button type="button" class="gna-a7__leg-item gna-a7__leg-item--1" data-jump-step="1">' + ICONS.mic + '<span>' + esc(a7.mic || 'Record 1 hr') + '</span></button>' +
            '<button type="button" class="gna-a7__leg-item gna-a7__leg-item--2" data-jump-step="2">' + ICONS.download + '<span>' + esc(tabs[3] || 'Downloaded') + '</span></button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /* ========================================================================
     ANIM 8 (3 STEPS): MOBILE LIVE CHAT - THE SHOWSTOPPER (anim-8-mobile-live)
     0: Authentic 3-Tab Mobile Notebook (Sources | Chat | Studio) -> tap blue Voice Sparkle!
     1: Live Chat streaming white transcript + breathing violet-indigo-blue aurora
     2: Hands-free interrupt / Join & Mic/Close controls highlighted!
     ======================================================================== */
  function renderTranscriptToken(token) {
    var parts = token.split('\uE000');
    if (parts.length === 1) return esc(token);
    var out = '';
    for (var i = 0; i < parts.length; i += 1) {
      if (i > 0) {
        out += '<bdi style="white-space:nowrap">Gemini Notebook</bdi>';
      }
      if (parts[i]) out += esc(parts[i]);
    }
    return out;
  }

  function buildLiveTranscriptHtml(lines) {
    var safeLines = Array.isArray(lines) ? lines : [];
    var tokenized = [];
    var totalTokens = 0;

    for (var i = 0; i < safeLines.length; i += 1) {
      var raw = String(safeLines[i] == null ? '' : safeLines[i]).trim();
      if (!raw) continue;
      var marked = raw.replace(/Gemini Notebook/g, '\uE000');
      var parts;
      if (/\s/.test(marked)) {
        parts = marked.split(/\s+/);
        tokenized.push({ joiner: ' ', parts: parts });
      } else {
        parts = [];
        var segs = marked.split(/(\uE000)/);
        for (var s = 0; s < segs.length; s += 1) {
          var seg = segs[s];
          if (!seg) continue;
          if (seg === '\uE000') {
            parts.push(seg);
          } else {
            var chunks = seg.match(/.{1,3}/g) || [seg];
            for (var c = 0; c < chunks.length; c += 1) parts.push(chunks[c]);
          }
        }
        tokenized.push({ joiner: '', parts: parts });
      }
      totalTokens += parts.length;
    }

    var step = Math.min(0.14, 2.2 / Math.max(totalTokens, 1));
    var cursor = 0;
    var out = '';

    for (var l = 0; l < tokenized.length; l += 1) {
      var entry = tokenized[l];
      var spans = [];
      for (var w = 0; w < entry.parts.length; w += 1) {
        var delay = (cursor * step).toFixed(2) + 's';
        spans.push('<span class="gna-a8__word" style="--wd:' + delay + '">' + renderTranscriptToken(entry.parts[w]) + '</span>');
        cursor += 1;
      }
      out += '<p class="gna-a8__line">' + spans.join(entry.joiner) + '</p>';
    }
    return out;
  }

  function buildAnim8(localeObj, isTalkPreview) {
    var loc = resolveLocale(localeObj);
    var animDict = getAnimDict(loc);
    var a1 = animDict.anim1 || {};
    var a = animDict.anim8 || {};
    var ch = getChromeLabels(animDict);
    var stageCls = 'gna-stage gna-a8' + (isTalkPreview ? ' gna-stage--talk-preview' : '');
    var phoneCls = 'gna-phone gna-phone--live' + (isTalkPreview ? ' gna-phone--compact' : '');
    var initialStep = isTalkPreview ? 1 : 0;

    return (
      '<div class="' + stageCls + '" data-anim="anim-8-mobile-live" data-steps="3" data-active-step="' + initialStep + '" data-step-ms="' + DEFAULT_STEP_MS + '" role="region" aria-label="' + esc(a.title || 'Mobile Live Chat') + '">' +
        (isTalkPreview ? '' : (
          '<div class="gna-nb3-meta">' +
            '<div class="gna-nb3-meta__left">' +
              buildStepDotsHtml(3, 0, animDict) +
              '<span class="gna-step-counter gna-ltr-num" aria-hidden="true">1 / 3</span>' +
            '</div>' +
            '<div class="gna-nb3-meta__right">' + toggleButtonHtml(animDict) + '</div>' +
          '</div>'
        )) +
        '<div class="gna-phone-wrap">' +
          '<div class="' + phoneCls + '">' +
            '<div class="gna-phone__island" aria-hidden="true"></div>' +
            '<div class="gna-a8__screens">' +
              /* Step 0: 3-Tab Mobile Notebook Entry -> tap blue voice-sparkle button */
              '<div class="gna-a8__entry">' +
                '<div class="gna-a8__entry-title">' + esc(a.title || 'Course Notebook') + '</div>' +
                '<div class="gna-mob-3tabs">' +
                  '<span class="gna-mob-3tab">' + esc(a1.sources || 'Sources') + '</span>' +
                  '<span class="gna-mob-3tab is-on">' + esc(a1.chat || 'Chat') + '</span>' +
                  '<span class="gna-mob-3tab">' + esc(a1.studio || 'Studio') + '</span>' +
                '</div>' +
                '<div class="gna-a8__entry-body" aria-hidden="true">' +
                  '<div class="gna-nb3__a-bubble"><span class="gna-nb3__wbar"></span><span class="gna-nb3__wbar gna-nb3__wbar--mid"></span></div>' +
                  '<div class="gna-a8__entry-sub">' + esc(a.basedOn || 'Based on 7 sources') + '</div>' +
                '</div>' +
                '<div class="gna-a8__ask-bar">' +
                  '<span class="gna-a8__ask-input">' + esc(ch.askPlaceholder) + '</span>' +
                  '<span class="gna-a8__voice-launch" aria-hidden="true">' +
                    ICONS.spark +
                    '<span class="gna-click-dot" aria-hidden="true"></span>' +
                  '</span>' +
                '</div>' +
              '</div>' +

              /* Step 1 & 2: Full Live Chat Aurora Screen */
              '<div class="gna-a8__screen">' +
                '<div class="gna-a8__aurora" aria-hidden="true">' +
                  '<div class="gna-a8__aurora-layer gna-a8__aurora-layer--indigo"></div>' +
                  '<div class="gna-a8__aurora-layer gna-a8__aurora-layer--blue"></div>' +
                  '<div class="gna-a8__aurora-layer gna-a8__aurora-layer--violet"></div>' +
                '</div>' +

                '<div class="gna-a8__top">' +
                  '<div class="gna-a8__title">' + esc(a.title || 'Course Notebook') + '</div>' +
                  '<div class="gna-a8__sub">' + esc(a.basedOn || 'Based on 7 sources') + '</div>' +
                '</div>' +

                '<div class="gna-a8__transcript">' +
                  buildLiveTranscriptHtml(a.lines) +
                '</div>' +

                '<div class="gna-a8__foot">' +
                  '<div class="gna-a8__prompt">' + esc(a.prompt || 'Talk in real time. Interrupt anytime.') + '</div>' +
                  '<div class="gna-a8__controls" aria-hidden="true">' +
                    '<span class="gna-a8__btn gna-a8__btn--mic">' +
                      '<span class="gna-a8__mic-ripple"></span>' +
                      '<span class="gna-a8__mic-ripple gna-a8__mic-ripple--2"></span>' +
                      ICONS.mic +
                    '</span>' +
                    '<span class="gna-a8__btn gna-a8__btn--close">' + ICONS.close + '</span>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="gna-phone__homebar" aria-hidden="true"></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /* ========================================================================
     ANIM 9 (3 STEPS): SHARE ONCE, PRIVATE ANSWERS FOR EVERYONE (anim-9-golden-share)
     0: Top-bar Share opens authentic Share Dialog Overlay Modal (matching 08_share_dialog)
     1: Modal closes -> one safe link fans out to Student / Teammate / Family cards
     2: Each person gets locked private chat while Left Sources stays locked safe!
     ======================================================================== */
  function buildAnim9(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a9 = animDict.anim9 || {};
    var ch = getChromeLabels(animDict);

    var sourcesHtml =
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Schedule.pdf</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Parking_Map</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">FAQ_Doc</span></div>' +
      '</div>' +
      '<div class="gna-a9__lock-badge">' + ICONS.lock + '<span>' + esc(ch.readOnly) + '</span></div>';

    var chatHtml =
      '<div class="gna-a9__visitors">' +
        '<div class="gna-a9__vcard" style="--utint:#76BBFF">' +
          '<span class="gna-a9__u">' + ICONS.user + '<span>' + esc(a9.u1 || 'Student') + '</span></span>' +
          '<span class="gna-a9__vlock">' + ICONS.lock + '</span>' +
        '</div>' +
        '<div class="gna-a9__vcard" style="--utint:#68D8A6">' +
          '<span class="gna-a9__u">' + ICONS.user + '<span>' + esc(a9.u2 || 'Teammate') + '</span></span>' +
          '<span class="gna-a9__vlock">' + ICONS.lock + '</span>' +
        '</div>' +
        '<div class="gna-a9__vcard" style="--utint:#B39DFF">' +
          '<span class="gna-a9__u">' + ICONS.user + '<span>' + esc(a9.u3 || 'Family') + '</span></span>' +
          '<span class="gna-a9__vlock">' + ICONS.lock + '</span>' +
        '</div>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-stack">' +
        '<div class="gna-nb3__stile gna-st--blue">' + ICONS.wave + '<span>' + esc((animDict.anim6 && animDict.anim6.audio) || 'Audio') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--gold">' + ICONS.chart + '<span>' + esc((animDict.anim6 && animDict.anim6.info) || 'Infographic') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--teal">' + ICONS.table + '<span>' + esc((animDict.anim6 && animDict.anim6.sites) || 'Sites') + '</span></div>' +
      '</div>';

    var overlayHtml =
      '<div class="gna-a9__modal-backdrop" aria-hidden="true">' +
        '<div class="gna-a9__modal">' +
          '<div class="gna-a9__modal-head">' +
            '<span class="gna-a9__modal-title">' + ICONS.share + '<span>' + esc(ch.shareTitle) + '</span></span>' +
            '<span class="gna-a9__modal-close">' + ICONS.close + '</span>' +
          '</div>' +
          '<div class="gna-a9__modal-row is-picked">' +
            '<span class="gna-a9__modal-ico">' + ICONS.globe + '</span>' +
            '<span class="gna-a9__modal-copy"><b>' + esc(ch.anyoneLink) + '</b><i>' + esc(ch.viewerAccess) + '</i></span>' +
            '<span class="gna-a9__modal-pill">' + esc(ch.restricted) + '</span>' +
          '</div>' +
          '<div class="gna-a9__modal-row">' +
            '<span class="gna-a9__modal-ico">' + ICONS.copy + '</span>' +
            '<span class="gna-a9__modal-copy"><b>' + esc(ch.allowCopies) + '</b></span>' +
            '<span class="gna-a10__switch"><i></i></span>' +
          '</div>' +
          '<div class="gna-a9__modal-foot">' +
            '<span class="gna-a9__modal-btn gna-a9__modal-btn--pri">' + ICONS.copy + '<span>' + esc(ch.copyLink) + '</span></span>' +
            '<span class="gna-a9__modal-btn">' + ICONS.chat + '<span>' + esc(ch.chatView) + '</span></span>' +
          '</div>' +
        '</div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.share + '<span>' + esc(ch.shareBtn) + ' → ' + esc(ch.anyoneLink) + ' / ' + esc(ch.chatView) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.user + '<span>1 → ' + esc(a9.u1 || 'Student') + ', ' + esc(a9.u2 || 'Teammate') + ', ' + esc(a9.u3 || 'Family') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold">' + ICONS.shield + '<span>' + esc(a9.badge || 'Private chats · Same trusted facts') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-9-golden-share',
      stageClass: 'gna-a9',
      steps: 3,
      animDict: animDict,
      nbTitle: a9.hub || 'Shared Notebook',
      ariaLabel: a9.hub || 'Shared Notebook',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      overlayHtml: overlayHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 10 (4 STEPS): AGENT CHAT, CONNECTED APPS, CODE & DOWNLOADS
     EXACT REAL-PRODUCT PLACEMENT (04_connected_apps_web_toggle.webp):
     0: Click bottom-left sliders on #1f1f1f Chat composer -> #171717 Web & Drive menu!
     1: Highlight inline Web / Fast-Deep Research bar inside Left Sources!
     2: Expandable Thoughts toggle + code bar chart inside Center Chat!
     3: Downloadable file chips (.xlsx, .pptx, .png) + Right Studio saved card!
     ======================================================================== */
  function buildAnim10(localeObj) {
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a10 = animDict.anim10 || {};
    var ch = getChromeLabels(animDict);

    var sourcesHtml =
      '<div class="gna-nb3__web-bar gna-a10__webbar">' +
        '<span class="gna-nb3__web-ph">' + esc(ch.searchWebPh) + '</span>' +
        '<div class="gna-nb3__web-pills">' +
          '<span class="gna-nb3__web-pill">' + ICONS.globe + '<span>' + esc(ch.web) + ' ▾</span></span>' +
          '<span class="gna-nb3__web-pill">' + ICONS.search + '<span>' + esc(a10.research || 'Deep Research') + ' ▾</span></span>' +
        '</div>' +
        '<span class="gna-click-dot" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="gna-nb3__src-list">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Q4_Budget.csv</span></div>' +
        '<div class="gna-nb3__src-row gna-a10__web-src"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Market_Report.web</span></div>' +
        '<div class="gna-nb3__src-row gna-a10__web-src"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Deep_Brief.pdf</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-a10__chat-stack">' +
        '<div class="gna-nb3__thoughts gna-a10__thoughts" aria-hidden="true">' +
          '<span class="gna-nb3__thoughts-dot"></span>' +
          '<span>' + esc(ch.thoughts) + ' ▾</span>' +
        '</div>' +
        '<div class="gna-a10__sandbox">' +
          '<div class="gna-a10__code-hdr">' + ICONS.code + '<span class="gna-ltr-num">' + esc(a10.codeBadge || 'python · Q4_Budget.csv') + '</span></div>' +
          '<div class="gna-a10__chart" aria-hidden="true">' +
            '<i style="--bh:38%"></i><i style="--bh:64%"></i><i style="--bh:52%"></i><i style="--bh:88%"></i><i style="--bh:74%"></i>' +
          '</div>' +
        '</div>' +
        '<div class="gna-a10__files">' +
          '<span class="gna-a10__file-chip gna-st--green gna-ltr-num">' + ICONS.download + '<span>.xlsx</span></span>' +
          '<span class="gna-a10__file-chip gna-st--pink gna-ltr-num">' + ICONS.download + '<span>.pptx</span></span>' +
          '<span class="gna-a10__file-chip gna-st--blue gna-ltr-num">' + ICONS.download + '<span>.png</span></span>' +
        '</div>' +
        /* Floating #171717 Connected Apps Menu directly ABOVE bottom-left Chat composer! */
        '<div class="gna-a10__apps-menu" aria-hidden="true">' +
          '<div class="gna-a10__app-row">' +
            '<span class="gna-a10__app-lbl" style="color:#76a0ff">' + ICONS.globe + '<span style="color:#e6e6e6">' + esc(ch.web) + '</span></span>' +
            '<span class="gna-a10__switch"><i></i></span>' +
          '</div>' +
          '<div class="gna-a10__app-row">' +
            '<span class="gna-a10__app-lbl" style="color:#3fdda0">' + ICONS.drive + '<span style="color:#e6e6e6">Google Drive</span></span>' +
            '<span class="gna-a10__switch"><i></i></span>' +
          '</div>' +
        '</div>' +
        /* Real #1f1f1f Bottom Chat Composer */
        '<div class="gna-nb3__composer">' +
          '<span class="gna-nb3__composer-sliders gna-a10__sliders">' +
            ICONS.sliders +
            '<span class="gna-click-dot" aria-hidden="true"></span>' +
          '</span>' +
          '<span class="gna-nb3__composer-ph">' + esc(ch.askLongPlaceholder) + '</span>' +
          '<span class="gna-nb3__composer-send" aria-hidden="true">' + ICONS.arrowUp + '</span>' +
        '</div>' +
      '</div>';

    var studioHtml =
      '<div class="gna-a10__saved-card">' +
        '<div class="gna-a10__saved-hdr">' + ICONS.chart + '<span>' + esc(a10.chartTitle || a10.savedTitle || 'Chart & Report') + '</span></div>' +
        '<div class="gna-a10__mini-bars" aria-hidden="true">' +
          '<i style="--bh:42%"></i><i style="--bh:72%"></i><i style="--bh:92%"></i><i style="--bh:66%"></i>' +
        '</div>' +
        '<div class="gna-nb3__ok-pill"><span class="gna-nb3__ok-dot"></span><span>' + esc(a10.exportPill || (ch.saveTo + ' ' + (a1.studio || 'Studio'))) + '</span></div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.sliders + '<span>' + esc(a1.chat || 'Chat') + ' → ' + esc(a10.webToggle || 'Web ON') + ' · ' + esc(a10.driveToggle || 'Drive ON') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1">' + ICONS.search + '<span>' + esc(a1.sources || 'Sources') + ': ' + esc(ch.web) + ' · ' + esc(a10.research || 'Deep Research') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2">' + ICONS.code + '<span>' + esc(a1.chat || 'Chat') + ': ' + esc(ch.thoughts) + ' · ' + esc(ch.runsCode) + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s3 gna-callout--gold">' + ICONS.download + '<span>' + esc(ch.downloadFiles) + ' · ' + esc(ch.saveTo) + ' ' + esc(a1.studio || 'Studio') + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-10-power-agent',
      stageClass: 'gna-a10',
      steps: 4,
      animDict: animDict,
      nbTitle: a10.nbTitle || ch.nbTitle10,
      ariaLabel: a10.title || 'Built-In Computer, Connected Apps, Code & Exports',
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      calloutHtml: calloutHtml
    });
  }

  /* ========================================================================
     ANIM 11 (3 STEPS · LOCKSTEP WITH #c-6-2): TWO SEPARATE APPS
     0: Gemini Notebook · Sources connectors (Drive, Play Books, Web & YouTube)
        + checked e-book & auto-synced Doc, grounded [1] [2] answer in Chat
     1: FULL-STAGE CROSSFADE to the standalone Gemini app (gemini.google.com):
        own rail, glow canvas, sparkle, composer with @GeminiNotebook,
        Chat | Task switcher under the composer + AI Mode in Search
     2: Back in Gemini Notebook · ⋮ More options → Analytics (7 days) and
        Settings → Remove watermarks (Pro · Ultra) popover, top-right
     ======================================================================== */
  function buildAnim11(localeObj) {
    var uid = nextUid();
    var animDict = getAnimDict(localeObj);
    var a1 = animDict.anim1 || {};
    var a6 = animDict.anim6 || {};
    var a11 = animDict.anim11 || {};
    var ch = getChromeLabels(animDict);

    var gAppLbl = a11.geminiApp || 'Gemini app';
    var settingsLbl = a11.settings || 'Settings';
    var moreLbl = a11.moreOptions || 'More options';
    var analyticsLbl = a11.analytics || 'Analytics';
    var visitorsLbl = a11.visitors7d || 'Visitors · last 7 days';
    var days7Lbl = a11.days7 || '7 days';
    var wmLbl = a11.watermarks || 'Remove watermarks';
    var onLbl = a11.toggleOn || 'On';

    var dotsSvg = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3.2" r="1.35"/><circle cx="8" cy="8" r="1.35"/><circle cx="8" cy="12.8" r="1.35"/></svg>';

    /* ---------------- Scene A · Gemini Notebook 3 panes ---------------- */
    var sourcesHtml =
      '<div class="gna-a11__connectors">' +
        '<div class="gna-a11__conn is-hi">' + ICONS.drive + '<span>' + esc(a11.drive || 'Google Drive') + '</span></div>' +
        '<div class="gna-a11__conn is-hi">' + ICONS.book + '<span>' + esc(a11.books || 'Play Books') + '</span><span class="gna-click-dot" aria-hidden="true"></span></div>' +
        '<div class="gna-a11__conn is-hi">' + ICONS.video + '<span>' + esc(a11.web || 'Web & YouTube') + '</span></div>' +
      '</div>' +
      '<div class="gna-nb3__src-list gna-a11__loaded">' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Design_Book.epub</span></div>' +
        '<div class="gna-nb3__src-row"><span class="gna-nb3__chk is-checked">' + ICONS.check + '</span><span class="gna-nb3__fname">Roadmap (' + esc(a11.synced || 'Auto-synced') + ')</span></div>' +
      '</div>';

    var chatHtml =
      '<div class="gna-nb3__a-bubble gna-a11__cite-ans">' +
        '<span>' + esc(ch.chapterLink) + ' </span>' +
        '<span class="gna-nb3__cite gna-ltr-num">1</span> ' +
        '<span class="gna-nb3__cite gna-ltr-num">2</span>' +
      '</div>' +
      '<div class="gna-nb3__composer gna-a11__composer">' +
        '<span class="gna-nb3__composer-ph">' + esc(ch.askPlaceholder) + '</span>' +
        '<span class="gna-nb3__composer-send" aria-hidden="true">' + ICONS.arrowUp + '</span>' +
      '</div>';

    var studioHtml =
      '<div class="gna-nb3__studio-stack">' +
        '<div class="gna-nb3__stile gna-st--blue">' + ICONS.wave + '<span>' + esc(a6.audio || 'Audio') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--pink">' + ICONS.slide + '<span>' + esc(a6.slides || 'Slide Deck') + '</span></div>' +
        '<div class="gna-nb3__stile gna-st--purple">' + ICONS.nodes + '<span>' + esc(a6.mindmap || 'Mind Map') + '</span></div>' +
      '</div>';

    /* ⋮ More options button lives in the Gemini Notebook top bar */
    var topExtraHtml = '<span class="gna-11__more" aria-hidden="true">' + dotsSvg + '</span>';

    /* Step 2 popover: ⋮ → Analytics (7 days) + Settings → Remove watermarks */
    var popHtml =
      '<div class="gna-11__pop" aria-hidden="true">' +
        '<div class="gna-11__pop-sec">' + dotsSvg + '<span>' + esc(moreLbl) + '</span></div>' +
        '<div class="gna-11__pop-row">' +
          '<div class="gna-11__pop-l">' +
            '<span class="gna-11__pop-t">' + ICONS.chart + '<span>' + esc(analyticsLbl) + '</span></span>' +
            '<span class="gna-11__pop-s">' + esc(visitorsLbl) + '</span>' +
          '</div>' +
          '<div class="gna-11__spark" dir="ltr">' +
            '<i style="--bh:34%"></i><i style="--bh:52%"></i><i style="--bh:44%"></i><i style="--bh:68%"></i><i style="--bh:58%"></i><i style="--bh:82%"></i><i style="--bh:100%"></i>' +
          '</div>' +
        '</div>' +
        '<div class="gna-11__pop-sec">' + ICONS.gear + '<span>' + esc(settingsLbl) + '</span></div>' +
        '<div class="gna-11__pop-row">' +
          '<div class="gna-11__pop-l">' +
            '<span class="gna-11__pop-t"><span>' + esc(wmLbl) + '</span></span>' +
            '<span class="gna-11__badge"><bdi dir="ltr">Pro · Ultra</bdi></span>' +
          '</div>' +
          '<div class="gna-11__tgl-wrap"><span class="gna-11__tgl-lbl">' + esc(onLbl) + '</span><span class="gna-11__tgl"><i></i></span></div>' +
        '</div>' +
      '</div>';

    /* ---------------- Scene B · Standalone Gemini app ---------------- */
    var gStarSvg =
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="gna11gv' + uid + '" x1="0.5" y1="0" x2="0.5" y2="1">' +
            '<stop offset="0" stop-color="#EA4335"/><stop offset="0.38" stop-color="#FBBC04"/><stop offset="0.72" stop-color="#34A853"/><stop offset="1" stop-color="#34A853"/>' +
          '</linearGradient>' +
          '<linearGradient id="gna11gh' + uid + '" x1="0" y1="0.5" x2="1" y2="0.5">' +
            '<stop offset="0.18" stop-color="#4285F4" stop-opacity="0"/><stop offset="0.62" stop-color="#4285F4" stop-opacity="0.92"/><stop offset="1" stop-color="#4285F4"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<path fill="url(#gna11gv' + uid + ')" d="M12 24A14.3 14.3 0 0 0 0 12 14.3 14.3 0 0 0 12 0a14.3 14.3 0 0 0 12 12 14.3 14.3 0 0 0-12 12"/>' +
        '<path fill="url(#gna11gh' + uid + ')" d="M12 24A14.3 14.3 0 0 0 0 12 14.3 14.3 0 0 0 12 0a14.3 14.3 0 0 0 12 12 14.3 14.3 0 0 0-12 12"/>' +
      '</svg>';

    var rs = ' viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    var railPanel = '<svg' + rs + '><rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M6.5 2.8v10.4"/></svg>';
    var railSpark = '<svg' + rs + '><path d="M8 2.2c.4 2.9 2.9 5.4 5.8 5.8-2.9.4-5.4 2.9-5.8 5.8-.4-2.9-2.9-5.4-5.8-5.8 2.9-.4 5.4-2.9 5.8-5.8z"/></svg>';
    var railPen = '<svg' + rs + '><path d="M3 13l1-3.2 6.6-6.6a1.6 1.6 0 0 1 2.2 2.2L6.2 12z"/></svg>';
    var railGrid = '<svg' + rs + '><circle cx="5" cy="5" r="1.7"/><circle cx="11" cy="5" r="1.7"/><circle cx="5" cy="11" r="1.7"/><circle cx="11" cy="11" r="1.7"/></svg>';
    var railClock = '<svg' + rs + '><circle cx="8" cy="8" r="5.6"/><path d="M8 5v3.2l2 1.3"/></svg>';
    var micSvg = '<svg' + rs + '><rect x="6" y="2" width="4" height="7.5" rx="2"/><path d="M3.8 7.8a4.2 4.2 0 0 0 8.4 0M8 12v2"/></svg>';
    var plusSvg = '<svg' + rs.replace('1.4', '1.6') + '><path d="M8 3v10M3 8h10"/></svg>';

    var gAppHtml =
      '<div class="gna-11__gapp">' +
        '<div class="gna-11__g-rail" aria-hidden="true">' +
          '<span class="gna-11__g-ico">' + railPanel + '</span>' +
          '<span class="gna-11__g-ico is-dot">' + railSpark + '</span>' +
          '<span class="gna-11__g-ico is-on">' + railPen + '</span>' +
          '<span class="gna-11__g-ico">' + ICONS.search + '</span>' +
          '<span class="gna-11__g-ico">' + railGrid + '</span>' +
          '<span class="gna-11__g-ico">' + railClock + '</span>' +
          '<span class="gna-11__g-rail-sp"></span>' +
          '<span class="gna-11__g-ico">' + ICONS.gear + '</span>' +
          '<span class="gna-11__g-me"></span>' +
        '</div>' +
        '<div class="gna-11__g-main">' +
          '<div class="gna-11__g-top">' +
            '<span class="gna-11__g-url">' + ICONS.lock + '<bdi dir="ltr">gemini.google.com</bdi></span>' +
            '<span class="gna-11__g-top-r" aria-hidden="true">' +
              '<span class="gna-11__g-pill">' + railPen + '</span>' +
              '<span class="gna-11__g-user"></span>' +
            '</span>' +
          '</div>' +
          '<div class="gna-11__g-center">' +
            '<span class="gna-11__g-star">' + gStarSvg + '</span>' +
            '<div class="gna-11__g-title">' + esc(gAppLbl) + '</div>' +
            '<div class="gna-11__g-composer">' +
              '<div class="gna-11__g-text">' +
                '<bdi dir="ltr" class="gna-11__g-at">@GeminiNotebook</bdi> ' +
                '<span class="gna-11__g-prompt">' + esc(a11.taskPrompt || 'check my research & draft next steps') + '<i class="gna-11__g-caret" aria-hidden="true"></i></span>' +
              '</div>' +
              '<div class="gna-11__g-tools" aria-hidden="true">' +
                '<span class="gna-11__g-plus">' + plusSvg + '</span>' +
                '<span class="gna-11__g-tools-r">' +
                  '<span class="gna-11__g-mic">' + micSvg + '</span>' +
                  '<span class="gna-11__g-send">' + ICONS.arrowUp + '</span>' +
                '</span>' +
              '</div>' +
            '</div>' +
            '<div class="gna-11__g-modes">' +
              '<span class="gna-11__g-mode">' + esc(a11.chatMode || 'Chat') + '</span>' +
              '<span class="gna-11__g-mode is-on">' + esc(a11.taskMode || 'Task') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="gna-11__g-foot">' +
            '<span class="gna-11__g-ai">' + ICONS.search + '<span>' + esc(a11.aiMode || 'AI Mode in Search') + '</span></span>' +
          '</div>' +
        '</div>' +
      '</div>';

    var calloutHtml =
      '<div class="gna-nb3__callout" aria-live="polite">' +
        '<span class="gna-callout-msg gna-callout--s0">' + ICONS.layers + '<span>' + esc(a1.sources || 'Sources') + ': ' + esc(a11.drive || 'Google Drive') + ' · ' + esc(a11.books || 'Play Books') + ' · ' + esc(a11.web || 'Web & YouTube') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s1 gna-callout--gold">' + ICONS.globe + '<span><bdi dir="ltr">gemini.google.com</bdi>: <bdi dir="ltr">@GeminiNotebook</bdi> · ' + esc(a11.taskReady || 'Task mode') + ' · ' + esc(a11.aiMode || 'AI Mode in Search') + '</span></span>' +
        '<span class="gna-callout-msg gna-callout--s2">' + ICONS.gear + '<span>' + esc(moreLbl) + ' → ' + esc(analyticsLbl) + ' (' + esc(days7Lbl) + ') · ' + esc(settingsLbl) + ' → ' + esc(wmLbl) + '</span></span>' +
      '</div>';

    return buildNb3Stage({
      animId: 'anim-11-connectors-pro',
      stageClass: 'gna-a11',
      shellClass: 'gna-nb3--sources-wide',
      steps: 3,
      animDict: animDict,
      nbTitle: a11.nbTitle || ch.nbTitle11,
      ariaLabel: a11.title || 'Connectors, Play Books & Gemini App',
      topExtraHtml: topExtraHtml,
      sourcesHtml: sourcesHtml,
      chatHtml: chatHtml,
      studioHtml: studioHtml,
      overlayHtml: popHtml,
      viewportSceneHtml: gAppHtml,
      calloutHtml: calloutHtml
    });
  }

  function buildAnim6c(localeObj) {
    var uid = nextUid();
    var animDict = getAnimDict(localeObj);
    var panes = getPaneLabels(animDict);
    var ch = getChromeLabels(animDict);
    var a6 = animDict.anim6 || {};
    var a6c = animDict.anim6c || {};

    var nbTitle = a6c.nbTitle || 'Forest Science';
    var srcFile = a6c.srcFile || 'Forests.pdf';
    var styleFile = a6c.styleFile || 'Gouache.md';
    var yourFileLbl = a6c.yourFile || 'Your file';
    var styleFileLbl = a6c.styleFileLbl || 'Style file';
    var onlyChecked = a6c.onlyChecked || 'Gemini Notebook only reads checked files.';
    var chatHead = a6c.chatHead || 'Gemini Notebook Chat';
    var sampleReq = a6c.sampleReq || 'Make a 3-slide editable PowerPoint (.pptx) presentation from my checked sources using the Editable Slides blueprint in my checked style file.';
    var madeSlides = a6c.madeSlides || 'Made 3 slides with speaker notes';
    var slide1Lbl = a6c.slide1 || 'Slide 1 · Cover';
    var slide2Lbl = a6c.slide2 || 'Slide 2 · Table';
    var deckName = a6c.deckFile || 'Forests.pptx';
    var gsTitle = a6c.gsTitle || 'Forests';
    var deckSub = a6c.deckSub || '3 slides · Notes';
    var renameLbl = a6c.rename || 'Rename';
    var exportGslides = a6c.exportGslides || 'Export to Google Slides';
    var downloadLbl = a6c.download || 'Download';
    var editedBadge = a6c.editedBadge || 'Edited: 31% → 33%';
    var editedBadgeHtml = esc(editedBadge).replace(/(\d+%?\s*→\s*\d+%?)/, '<bdi dir="ltr">$1</bdi>');
    var speakerNotesLbl = a6c.speakerNotes || 'Speaker notes';
    var noteText = a6c.noteText || 'Whole woodlands act like giant living sponges. Every leaf pulls carbon from the sky and cools the air underneath.';
    var gsMenus = Array.isArray(a6c.gsMenus) && a6c.gsMenus.length === 6
      ? a6c.gsMenus
      : ['File', 'Edit', 'View', 'Insert', 'Format', 'Slide'];
    var gsSlideshow = a6c.gsSlideshow || 'Slideshow';
    var gsImg = a6c.gsImg || 'Img';
    var gsMenusHtml = gsMenus.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('');
    var c0 = a6c.c0 || 'Step 1 · Check the boxes for your files and a style file in Sources (left)';
    var c1 = a6c.c1 || 'Step 2 · Gemini Notebook Chat makes a PowerPoint file and puts it in Studio (right)';
    var c2 = a6c.c2 || 'Step 3 · Click the three dots (⋮) in Studio and pick Export to Google Slides';
    var c3 = a6c.c3 || 'Step 4 · Click any title, number, table, or speaker note in Google Slides to change it';

    var s1Img = '../editable-slides/assets/thumbs/15_1990s_theatrical_gouache_s1.webp';
    var s2Img = '../editable-slides/assets/thumbs/15_1990s_theatrical_gouache_s2.webp';
    var s3Img = '../editable-slides/assets/thumbs/15_1990s_theatrical_gouache_s3.webp';
    var cursorSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><path d="M5 3L19 12.2L12.3 13.7L9.4 20L5 3Z" fill="#ffffff" stroke="#0d1117" stroke-width="1.6" stroke-linejoin="round"/></svg>';

    return (
      '<div class="gna-stage gna-stage--nb3 gna-a6c" data-anim="anim-6c-editable-slides"' +
        ' data-steps="4" data-active-step="0" data-step-ms="3400"' +
        ' role="region" aria-label="' + esc(a6c.aria || 'Editable Google Slides workflow') + '">' +

        '<div class="gna-nb3-meta">' +
          '<div class="gna-nb3-meta__left">' +
            buildStepDotsHtml(4, 0, animDict) +
            '<span class="gna-step-counter gna-ltr-num" aria-hidden="true">1 / 4</span>' +
          '</div>' +
          '<div class="gna-nb3-meta__right">' +
            toggleButtonHtml(animDict) +
          '</div>' +
        '</div>' +

        '<div class="gna-6c__viewport">' +
          /* Scene A: Luminous Dark 3-Pane Gemini Notebook (Steps 0, 1, 2) */
          '<div class="gna-6c__scene gna-6c__scene--nb">' +
            '<div class="gna-6c__bar">' +
              '<div class="gna-6c__brand">' + gnLogoSvg(uid) + '<span class="gna-6c__nbtitle">' + esc(nbTitle) + '</span></div>' +
              '<div class="gna-6c__bar-r"><span class="gna-6c__chip">' + esc(ch.shareBtn) + '</span><span class="gna-6c__avatar" aria-hidden="true"></span></div>' +
            '</div>' +

            '<div class="gna-6c__panes">' +
              '<div class="gna-6c__pane gna-6c__pane--src">' +
                '<div class="gna-6c__phead"><span>' + esc(panes.sources) + '</span><span class="gna-6c__psub gna-ltr-num">2 / 2</span></div>' +
                '<div class="gna-6c__pbody">' +
                  '<div class="gna-6c__src"><div class="gna-6c__src-t"><span class="gna-6c__chk">✓</span><span class="gna-6c__fname">' + esc(srcFile) + '</span></div><span class="gna-6c__tag">' + esc(yourFileLbl) + '</span></div>' +
                  '<div class="gna-6c__src gna-6c__src--style"><div class="gna-6c__src-t"><span class="gna-6c__chk">✓</span><span class="gna-6c__fname">' + esc(styleFile) + '</span></div><span class="gna-6c__tag">' + esc(styleFileLbl) + '</span></div>' +
                  '<div class="gna-6c__helper">' + esc(onlyChecked) + '</div>' +
                '</div>' +
              '</div>' +

              '<div class="gna-6c__pane gna-6c__pane--chat">' +
                '<div class="gna-6c__phead"><span>' + esc(chatHead) + '</span></div>' +
                '<div class="gna-6c__pbody">' +
                  '<div class="gna-6c__prompt">' + esc(sampleReq) + '</div>' +
                  '<div class="gna-6c__reply">' +
                    '<div class="gna-6c__thoughts"><i></i><span>' + esc(madeSlides) + '</span></div>' +
                    '<div class="gna-6c__art-grid">' +
                      '<div class="gna-6c__art-card"><img src="' + s1Img + '" alt="" loading="lazy" /><span>' + esc(slide1Lbl) + '</span></div>' +
                      '<div class="gna-6c__art-card"><img src="' + s2Img + '" alt="" loading="lazy" /><span>' + esc(slide2Lbl) + '</span></div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="gna-6c__done-pill"><span class="gna-6c__pptx">P</span><span>' + esc(deckName) + '</span></div>' +
                  '<div class="gna-6c__composer">' +
                    '<span class="gna-6c__cph">' + esc(ch.askPlaceholder) + '</span>' +
                    '<div class="gna-6c__cbar"><span class="gna-6c__csrc gna-ltr-num">2 ' + esc(ch.sourcesCountWord) + '</span><span class="gna-6c__send">↑</span></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="gna-6c__pane gna-6c__pane--studio">' +
                '<div class="gna-6c__phead"><span>' + esc(panes.studio) + '</span></div>' +
                '<div class="gna-6c__pbody">' +
                  '<div class="gna-6c__tiles">' +
                    '<span class="gna-6c__tile gna-6c__tile--audio"><i></i>' + esc(a6.audio || 'Audio') + '</span>' +
                    '<span class="gna-6c__tile gna-6c__tile--slides"><i></i>' + esc(a6.slides || 'Slide Deck') + '</span>' +
                  '</div>' +
                  '<div class="gna-6c__file-card">' +
                    '<div class="gna-6c__ftop">' +
                      '<div class="gna-6c__finfo"><span class="gna-6c__pptx">P</span><div class="gna-6c__fmeta"><span class="gna-6c__fn">' + esc(deckName) + '</span><span class="gna-6c__fs">' + esc(deckSub) + '</span></div></div>' +
                      '<span class="gna-6c__dots">⋮</span>' +
                    '</div>' +
                    '<div class="gna-6c__menu">' +
                      '<div class="gna-6c__mitem">' + esc(renameLbl) + '</div>' +
                      '<div class="gna-6c__mitem is-sel"><span class="gna-6c__gsico"></span><span>' + esc(exportGslides) + '</span></div>' +
                      '<div class="gna-6c__mitem">' + esc(downloadLbl) + '</div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          /* Scene B: Authentic Light Google Slides Editor (Step 3 — mirrors cleanly in RTL while slide art stays LTR) */
          '<div class="gna-6c__scene gna-6c__scene--gs">' +
            '<div class="gna-6c__gs-top">' +
              '<div class="gna-6c__gs-tl"><span class="gna-6c__gs-doc"></span><div><div class="gna-6c__gs-title">' + esc(gsTitle) + '</div><div class="gna-6c__gs-menus">' + gsMenusHtml + '</div></div></div>' +
              '<div class="gna-6c__gs-tr"><span class="gna-6c__gs-btn">' + esc(gsSlideshow) + '</span><span class="gna-6c__gs-btn is-share">' + esc(ch.shareBtn) + '</span></div>' +
            '</div>' +
            '<div class="gna-6c__gs-tb"><span>+</span><i></i><span>↶</span><span>↷</span><i></i><span class="is-on">T</span><span>' + esc(gsImg) + '</span><i></i><span>DM Sans</span><span>18</span><strong>B</strong></div>' +
            '<div class="gna-6c__gs-ws">' +
              '<div class="gna-6c__gs-strip">' +
                '<div class="gna-6c__gs-trw"><span>1</span><div class="gna-6c__gs-th is-on"><img src="' + s1Img + '" alt="" loading="lazy" /></div></div>' +
                '<div class="gna-6c__gs-trw"><span>2</span><div class="gna-6c__gs-th"><img src="' + s2Img + '" alt="" loading="lazy" /></div></div>' +
                '<div class="gna-6c__gs-trw"><span>3</span><div class="gna-6c__gs-th"><img src="' + s3Img + '" alt="" loading="lazy" /></div></div>' +
              '</div>' +
              '<div class="gna-6c__gs-main">' +
                '<div class="gna-6c__gs-canvas">' +
                  '<div class="gna-6c__gs-frame" dir="ltr">' +
                    '<img src="' + s1Img + '" alt="" loading="lazy" />' +
                    '<div class="gna-6c__gs-box-t"></div>' +
                    '<div class="gna-6c__gs-box-s">' +
                      '<span class="gna-6c__gs-pill" dir="auto">' + editedBadgeHtml + '</span>' +
                      '<span class="gna-6c__gs-val">33%<i></i></span>' +
                      '<span class="gna-6c__h tl"></span><span class="gna-6c__h tr"></span><span class="gna-6c__h bl"></span><span class="gna-6c__h br"></span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="gna-6c__gs-notes"><span class="gna-6c__gs-nlbl">' + esc(speakerNotesLbl) + '</span><span class="gna-6c__gs-ntxt">' + esc(noteText) + '</span></div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="gna-6c__cursor" aria-hidden="true">' + cursorSvg + '</div>' +
        '</div>' +

        '<div class="gna-nb3__callout" aria-live="polite">' +
          '<span class="gna-callout-msg gna-callout--s0 gna-callout--gold">' + esc(c0) + '</span>' +
          '<span class="gna-callout-msg gna-callout--s1">' + esc(c1) + '</span>' +
          '<span class="gna-callout-msg gna-callout--s2 gna-callout--gold">' + esc(c2) + '</span>' +
          '<span class="gna-callout-msg gna-callout--s3 gna-callout--ok">' + esc(c3) + '</span>' +
        '</div>' +
      '</div>'
    );
  }

  /* ========================================================================
     Public Registry API: window.GN_ANIMATIONS
     ======================================================================== */
  var RENDERERS = {
    'anim-0b-how-it-works': buildAnim0b,
    'anim-1b-first-notebook': buildAnim1b,
    'anim-1-workspace-map': buildAnim1,
    'anim-2-add-sources': buildAnim2,
    'anim-3-checkbox-spotlight': buildAnim3,
    'anim-4-citations': buildAnim4,
    'anim-5-save-note': buildAnim5,
    'anim-6-studio-formats': buildAnim6,
    'anim-6b-slide-revise': buildAnim6b,
    'anim-6c-editable-slides': buildAnim6c,
    'anim-7-mobile-capture': buildAnim7,
    'anim-8-mobile-live': function (loc) { return buildAnim8(loc, false); },
    'anim-9-golden-share': buildAnim9,
    'anim-10-power-agent': buildAnim10,
    'anim-11-connectors-pro': buildAnim11
  };

  function render(animId, containerEl, localeObj) {
    if (!containerEl) return null;
    if (animId === 'anim-0-hero-converge') {
      return renderHero(containerEl, localeObj);
    }
    var builder = RENDERERS[animId];
    if (!builder) return null;
    return hydrateStage(containerEl, builder(localeObj));
  }

  function renderTalkPreview(containerEl, localeObj) {
    if (!containerEl) return null;
    return hydrateStage(containerEl, buildAnim8(localeObj, true));
  }

  function getStepCount(animId) {
    return STEP_COUNTS[animId] || 0;
  }

  function destroyAll() {
    mountedStages.forEach(function (stageEl) {
      clearStageTimer(stageEl);
    });
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    mountedStages.clear();
    if (visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = false;
    }
  }

  global.GN_ANIMATIONS = {
    renderHero: renderHero,
    setHeroScene: setHeroScene,
    render: render,
    renderTalkPreview: renderTalkPreview,
    setStep: setStep,
    setPaused: setPaused,
    getStepCount: getStepCount,
    destroyAll: destroyAll
  };
})(window);
