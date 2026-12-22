/* ==========================================================================
   bevelez.ai/start · Google Luminous Course Application Engine
   10-Language Sticky i18n + Arabic RTL, Multilingual Fuzzy Search, Native
   Immersive Audio Players, Video Cinema Playlist Dock, Audience Switcher,
   Playbooks, Mobile Live Chat Modal, and Animation Lifecycle Orchestration.
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_LANG_KEY = 'gn_learn_lang';

  var SUPPORTED_LOCALES = [
    { code: 'en', bcp47: 'en', shortCode: 'EN', nativeName: 'English', dir: 'ltr', fontUrl: '' },
    { code: 'es', bcp47: 'es', shortCode: 'ES', nativeName: 'Español', dir: 'ltr', fontUrl: '' },
    { code: 'pt', bcp47: 'pt', shortCode: 'PT', nativeName: 'Português', dir: 'ltr', fontUrl: '' },
    {
      code: 'ja',
      bcp47: 'ja',
      shortCode: 'JA',
      nativeName: '日本語',
      dir: 'ltr',
      fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500&display=swap'
    },
    { code: 'fr', bcp47: 'fr', shortCode: 'FR', nativeName: 'Français', dir: 'ltr', fontUrl: '' },
    {
      code: 'vi',
      bcp47: 'vi',
      shortCode: 'VI',
      nativeName: 'Tiếng Việt',
      dir: 'ltr',
      fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500&display=swap'
    },
    {
      code: 'zh',
      bcp47: 'zh-Hans',
      shortCode: 'ZH',
      nativeName: '中文',
      dir: 'ltr',
      fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@300;400;500&display=swap'
    },
    {
      code: 'ar',
      bcp47: 'ar',
      shortCode: 'AR',
      nativeName: 'العربية',
      dir: 'rtl',
      fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@300;400;500&display=swap'
    },
    { code: 'it', bcp47: 'it', shortCode: 'IT', nativeName: 'Italiano', dir: 'ltr', fontUrl: '' },
    {
      code: 'ko',
      bcp47: 'ko',
      shortCode: 'KO',
      nativeName: '한국어',
      dir: 'ltr',
      fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500&display=swap'
    }
  ];

  var LOCALE_BY_CODE = {};
  for (var li = 0; li < SUPPORTED_LOCALES.length; li++) {
    LOCALE_BY_CODE[SUPPORTED_LOCALES[li].code] = SUPPORTED_LOCALES[li];
  }

  /* Clean module-level canonical keywords (used ONLY on module summary cards,
     never sprayed onto unrelated FAQs; FAQs get 1-to-1 English fallback). */
  var MODULE_CANONICAL_SYNONYMS = {
    'mod-0': 'why gemini notebook notebooklm overview plans plus pro ultra limits quota usage 5 hour weekly 80 languages compare',
    'mod-1': 'create new first notebook sources pdf youtube captions google docs slides sheets pptx csv epub md txt mp3 m4a wav upload checkbox discover fast research deep research featured notebooks gemini chats scanned handwritten ocr gmail drive sync clear chat history rename delete',
    'mod-2': 'citations quotes verify check accuracy gemini notebook chat save to note convert to source configure chat learning guide custom prompt',
    'mod-3': 'studio audio overview immersive audio podcast video overview cinematic explainer short sites interactive apps comics illustrated slide deck editable slides google slides revise reports interactive reports study guide briefing doc infographic mind map flashcards quiz join output language 80 languages',
    'mod-4': 'mobile app ios android iphone live chat voice recorder mic lecture meeting notes camera scan offline download join 80 languages',
    'mod-5': 'share viewer editor chat only public link allow copies copy link chat view direct link revoke stop sharing collaborate permissions team classroom teacher school work account google workspace admin privacy private training playbooks examples',
    'mod-6': 'advanced tools tips agent built in computer code python excel powerpoint pdf web search google drive toggle fast research deep research connected apps play books expert intelligence textbooks gemini app task mode @gemininotebook ai mode search generate later customize notebook analytics remove watermarks canvas api mcp'
  };

  /* Exact #c-... concept anchors for each FAQ so "Go to lesson" lands right on the card */
  var FAQ_CONCEPT_ANCHOR = {
    'qa-01': 'c-0-2',
    'qa-02': 'c-0-3',
    'qa-03': 'c-0-1',
    'qa-04': 'c-1-0',
    'qa-05': 'c-1-2',
    'qa-06': 'c-0-3',
    'qa-07': 'c-1-2',
    'qa-08': 'c-1-2',
    'qa-09': 'c-1-2',
    'qa-10': 'c-1-2',
    'qa-11': 'c-1-3',
    'qa-12': 'c-2-1',
    'qa-13': 'c-2-1',
    'qa-14': 'c-2-2',
    'qa-15': 'c-2-3',
    'qa-16': 'c-3-1',
    'qa-17': 'c-0-3',
    'qa-18': 'c-3-2b',
    'qa-19': 'c-3-3',
    'qa-20': 'c-4-1',
    'qa-21': 'c-4-1',
    'qa-22': 'c-4-2',
    'qa-23': 'c-4-2',
    'qa-24': 'c-4-1',
    'qa-25': 'c-5-1',
    'qa-26': 'c-5-1',
    'qa-27': 'c-0-3',
    'qa-28': 'c-1-2',
    'qa-29': 'c-1-2',
    'qa-30': 'c-6-1',
    'qa-31': 'c-1-3',
    'qa-32': 'c-5-1',
    'qa-33': 'c-3-3',
    'qa-34': 'c-3-3',
    'qa-35': 'c-6-1',
    'qa-36': 'c-6-2',
    'qa-37': 'c-6-2',
    'qa-38': 'c-5-1',
    'qa-39': 'c-3-2b',
    'qa-40': 'c-6-2',
    'qa-41': 'c-3-3',
    'qa-42': 'c-2-1',
    'qa-43': 'c-3-2b',
    'qa-44': 'c-6-2'
  };

  /* Targeted everyday keywords per concept card & playbook (indexed cleanly per card) */
  var CONCEPT_EXTRA_TAGS = {
    'c-0-3': 'compare plans pricing plus pro ultra limits quota 5 hour google workspace work account school',
    'c-1-0': 'where do i start getting started beginner first notebook quick start',
    'c-1-2': 'upload file size 200 mb 500000 words mp3 m4a wav pdf word docx excel csv google docs slides sheets drive sync youtube website url link copy paste',
    'c-1-3': 'checkbox uncheck check box filter select sources organize rename delete',
    'c-2-1': 'citations quotes verify check accuracy wrong answer hallucinate',
    'c-2-2': 'save to note reuse notes pin convert to source',
    'c-2-3': 'gemini notebook chat configure chat custom prompt learning guide tutor reply style web toggle',
    'c-3-1': 'studio audio overview podcast immersive deep dive brief video overview',
    'c-3-2': 'slide deck revise outline reorder presentation slideshow',
    'c-3-2b': 'editable google slides edit slides style file style maker brand colors company template powerpoint pptx speaker notes 39 styles',
    'c-3-3': 'all 10 studio tools flashcards quiz mind map infographic sites comics reports study guide briefing doc faq timeline data table video cinematic short',
    'c-4-1': 'mobile app iphone android phone camera scan record mic lecture meeting notes offline download',
    'c-4-2': 'mobile live chat talk out loud voice interrupt interactive audio',
    'c-5-1': 'share viewer editor team collaborate permissions classroom privacy private trained on my data google workspace work account enterprise admin',
    'c-6-1': 'gemini notebook chat built in computer run code python charts excel xlsx powerpoint pptx export download',
    'c-6-2': 'task mode @gemininotebook gemini app ai mode play books textbooks connected apps analytics watermarks canvas api mcp'
  };

  var PLAYBOOK_EXTRA_TAGS = {
    'pb-students': 'student students exam test study homework quiz flashcards syllabus class',
    'pb-learners': 'trip travel holiday vacation family itinerary packing personal',
    'pb-teachers': 'teacher teachers classroom lesson plan rubric syllabus class grading',
    'pb-workers': 'work team onboarding meeting notes compare action items company manager executive project'
  };

  /* Application State */
  var state = {
    lang: 'en',
    locale: null,
    activeMode: 'read',
    activeAudienceIdx: 0,
    activeCapTabIdx: 0,
    activeStudioToolIdx: 0,
    activeVideoIdx: 0,
    videoTourActive: false,
    videoTourTimer: null,
    videoTourRaf: null,
    videoTourStart: 0,
    visitedModules: { 'mod-0': true },
    activeModuleId: 'mod-0',
    activeSubId: null,
    modalOpen: false,
    askModalOpen: false,
    askLastFocusEl: null,
    spotModalOpen: false,
    spotKey: null,
    spotTabIdx: 0,
    spotLastFocusEl: null,
    lastFocusedEl: null,
    returnStack: [],
    searchIndex: [],
    sectionObserver: null,
    moduleObserver: null,
    toastTimer: null,
    audioPlayers: {},
    activeAudioId: null,
    activeAudioSlot: null,
    activeAudioCues: null,
    activeAudioLastCue: -1,
    activeAudioTitle: '',
    activeAudioDuration: '',
    activeAudioOnEnded: null,
    activeAudioRateIdx: 0,
    playbackRates: [1, 1.25, 1.5],
    heroFlipIdx: 0,
    heroFlipPairs: [],
    heroFlipTimer: null,
    heroFlipExitTimer: null,
    heroFlipResolveTimer: null,
    heroPaused: false,
    logoToyCleanup: null
  };

  /* Shared Single HTML5 Audio Controller (preload="none" enforced) */
  var sharedAudio = new Audio();
  sharedAudio.preload = 'none';

  /* Safe DOM Helpers + Automatic Arabic RTL <bdi> Isolation */
  function $(id) {
    return document.getElementById(id);
  }

  var RTL_LTR_TOKEN_RE = /(https?:\/\/[^\s)]+|@?Gemini\s+Notebook|NotebookLM|Google\s+Play\s+Books|Play\s+Books|Google\s+Workspace|Google\s+Drive|Google\s+Docs|Google\s+Slides|Google\s+Sheets|Google\s+Search|Google\s+AI(?:\s+(?:Plus|Pro|Ultra))?|YouTube|bevelez\.ai|notebook\.google\.com|@bevelez|PowerPoint|Excel|Word|BETA|PPTX|PDF|CSV|MP3|iPhone|Android|Web\s*\+\s*Mobile|\[\d+\]|\b\d+:\d{2}\b|\b\d+(?:\.\d+)?(?:\+|x|[-–]\d+(?:\.\d+)?x?|\s*(?:MB|GB))?)/g;

  function isRtlDoc() {
    return document.documentElement.getAttribute('dir') === 'rtl';
  }

  function appendBidiText(parent, str) {
    var text = String(str == null ? '' : str);
    if (!text) return parent;
    if (!isRtlDoc()) {
      parent.appendChild(document.createTextNode(text));
      return parent;
    }
    RTL_LTR_TOKEN_RE.lastIndex = 0;
    var lastIdx = 0;
    var m;
    while ((m = RTL_LTR_TOKEN_RE.exec(text)) !== null) {
      if (m.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
      }
      var bdi = document.createElement('bdi');
      bdi.setAttribute('dir', 'ltr');
      bdi.textContent = m[0];
      parent.appendChild(bdi);
      lastIdx = RTL_LTR_TOKEN_RE.lastIndex;
    }
    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
    return parent;
  }

  function setBidiText(node, text) {
    if (!node) return;
    node.textContent = '';
    appendBidiText(node, text);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) {
      if (isRtlDoc()) appendBidiText(node, text);
      else node.textContent = String(text);
    }
    return node;
  }

  /* Safe Inline Markdown Link Parser: [Label](https://...) -> DOM <a> + text nodes (ZERO innerHTML!) */
  var RICH_LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

  function stripRichLinks(text) {
    return String(text == null ? '' : text).replace(RICH_LINK_RE, '$1');
  }

  function appendRichText(parent, text) {
    if (!parent || text === undefined || text === null) return parent;
    var str = String(text);
    RICH_LINK_RE.lastIndex = 0;
    var lastIndex = 0;
    var match;
    while ((match = RICH_LINK_RE.exec(str)) !== null) {
      if (match.index > lastIndex) {
        appendBidiText(parent, str.slice(lastIndex, match.index));
      }
      var label = match[1];
      var href = match[2];
      var link = document.createElement('a');
      link.className = 'inline-link';
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      appendBidiText(link, label);
      link.addEventListener('click', function (ev) {
        ev.stopPropagation();
      });
      parent.appendChild(link);
      lastIndex = RICH_LINK_RE.lastIndex;
    }
    if (lastIndex < str.length) {
      appendBidiText(parent, str.slice(lastIndex));
    }
    return parent;
  }

  function elRich(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    appendRichText(node, text);
    return node;
  }

  function svgIcon(symbolId, extraClass) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', extraClass ? 'ico ' + extraClass : 'ico');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#' + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {
      /* Ignore storage quota or private mode restrictions */
    }
  }

  function mediaRegistry() {
    return window.GN_START_MEDIA || {
      defaultUrl: 'https://notebook.google.com/',
      helpCenterUrl: 'https://support.google.com/notebooklm',
      appLinks: {
        download: 'https://notebook.google.com/',
        ios: 'https://apps.apple.com/app/gemini-notebook/id6737527615',
        android: 'https://play.google.com/store/apps/details?id=com.google.android.apps.labs.language.tailwind'
      },
      getNotebookUrl: function () { return 'https://notebook.google.com/'; },
      getAudioUrl: function () { return ''; },
      isAudioNative: function () { return true; },
      getVideoEntry: function (id, item) {
        return {
          src: (item && item.src) || '',
          posterAnim: (item && item.posterAnim) || 'anim-1-workspace-map',
          ready: false
        };
      }
    };
  }

  /* Toast Notification */
  function showToast(message) {
    var toast = $('toast');
    if (!toast || !message) return;
    toast.textContent = message;
    toast.classList.add('is-on');
    if (state.toastTimer) window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-on');
    }, 2400);
  }

  /* Clipboard Helper with file:// Fallback */
  function copyText(text, btnEl) {
    var locale = state.locale;
    var copiedLabel = (locale && locale.playbooks && locale.playbooks.copiedBtn) || 'Copied!';
    var copyLabel = (locale && locale.playbooks && locale.playbooks.copyBtn) || 'Copy prompt';

    function onCopied() {
      showToast(copiedLabel);
      if (btnEl) {
        var labelSpan = btnEl.querySelector('.copy-btn__label');
        btnEl.classList.add('is-copied');
        if (labelSpan) labelSpan.textContent = copiedLabel;
        window.setTimeout(function () {
          btnEl.classList.remove('is-copied');
          if (labelSpan) labelSpan.textContent = copyLabel;
        }, 1800);
      }
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onCopied, function () {
        fallbackCopy(text, onCopied);
      });
    } else {
      fallbackCopy(text, onCopied);
    }
  }

  function fallbackCopy(text, cb) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (cb) cb();
    } catch (e) {
      /* Ignore copy failures */
    }
  }

  /* Deep Fallback Merge (ensures no partial locale ever renders undefined) */
  function mergeWithFallback(target, fallback) {
    if (target === undefined || target === null) return fallback;
    if (Array.isArray(fallback)) {
      return Array.isArray(target) && target.length ? target : fallback;
    }
    if (typeof fallback === 'object' && fallback !== null) {
      if (typeof target !== 'object' || Array.isArray(target)) return fallback;
      var out = {};
      var keys = Object.keys(fallback);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        out[k] = mergeWithFallback(target[k], fallback[k]);
      }
      var targetKeys = Object.keys(target);
      for (var j = 0; j < targetKeys.length; j++) {
        var tk = targetKeys[j];
        if (!(tk in out)) out[tk] = target[tk];
      }
      return out;
    }
    return target;
  }

  /* Minimal emergency fallback if i18n/en.js is somehow missing */
  function getMinimalFallbackLocale() {
    return {
      meta: {
        code: 'en',
        name: 'English',
        nativeName: 'English',
        dir: 'ltr',
        pageTitle: 'Learn Gemini Notebook · Step-by-Step Guide',
        pageDescription: 'Learn everything Gemini Notebook can do at your own pace. This guide is in 10 languages, while Gemini Notebook works in 80+.'
      },
      nav: {
        homeLabel: 'bevelez.ai',
        courseBadge: 'Start Here',
        links: { why: 'Why Notebook', modules: 'Course', videos: 'Videos', mobile: 'Mobile', playbooks: 'Examples' },
        searchBtn: 'Search',
        searchShortcut: '/',
        openNotebookCta: 'Open Gemini Notebook'
      },
      hero: {
        eyebrow: 'Learn Gemini Notebook · 10 Site Languages · 80+ in the App',
        titleLine1: 'From 20 open tabs',
        titleLine2: 'to clear answers.',
        flipPairs: [
          { from: 'From 20 open tabs', to: 'to clear answers.' },
          { from: 'From long PDFs', to: 'to audio you can listen to.' },
          { from: 'From rough notes', to: 'to finished slides.' },
          { from: 'From scattered files', to: 'to a guide anyone can use.' }
        ],
        subtitle: 'Learn everything Gemini Notebook can do at your own pace. This guide is in 10 languages, and Gemini Notebook works in 80+.',
        primaryCta: 'Start the course',
        secondaryCta: 'Open Gemini Notebook',
        metaPill: '7 short lessons · Go at your own pace · Web\u00A0+\u00A0Mobile',
        diagram: {
          sourcesLabel: 'Your scattered files',
          tabsLabel: 'Tabs',
          sources: ['PDFs', 'Notes', 'Videos', 'Web links', 'Slides', 'Voice memos', 'Docs'],
          hubLabel: 'Gemini Notebook',
          outputLabel: 'One clear answer',
          outputTitle: 'Your answer, with sources',
          outputLines: ['Backed by your files', 'Tap [1] to check quotes', 'Listen, watch, or share']
        }
      },
      modes: { heading: 'Learn this course your way', subheading: '', items: [] },
      search: {
        placeholder: 'Ask anything about Gemini Notebook...',
        clearLabel: 'Clear',
        emptyHint: 'Try a quick question above or search any topic.',
        noResults: 'No exact lesson match yet. Ask our live Course Notebook directly!',
        askNotebookCta: 'Ask the Live Course Notebook',
        jumpCta: 'Go to lesson',
        quickChips: [],
        faqs: []
      },
      audio: {
        masterEyebrow: 'Full Course Audio',
        sectionEyebrow: 'Listen to this lesson',
        masterTitle: 'Full Course Overview',
        masterDesc: 'Listen to the whole Gemini Notebook guide from start to finish.',
        play: 'Play',
        pause: 'Pause',
        transcriptShow: 'Show key points',
        transcriptHide: 'Hide key points',
        englishAudioPill: 'English audio',
        keyPointsLabel: 'Key points',
        speedLabel: 'Speed',
        nativeBadge: 'Native Gemini Notebook Immersive Audio',
        comingNote: 'Made natively in Gemini Notebook'
      },
      videos: {
        eyebrow: 'In-Site Video Playlist',
        title: 'Watch the whole course in quick clips',
        subtitle: 'Short visual walkthroughs you can watch right here in order.',
        playAll: 'Play from start',
        nowPlaying: 'Now playing',
        durationPrefix: 'Clip',
        items: []
      },
      talkModal: {
        eyebrow: 'Mobile App · Live Chat',
        title: 'Just talk to this course',
        subtitle: 'Open our public Course Notebook in the Gemini Notebook app and ask questions out loud in any of 80+ languages.',
        steps: [],
        starterHint: 'Not sure what to say first? Just say "Where should I start?" and our built-in Live Tutor will offer 4 quick paths.',
        primaryCta: 'Open Master Course Notebook',
        secondaryCta: 'Get Gemini Notebook App',
        iosCta: 'Get iPhone App (App Store)',
        androidCta: 'Get Android App (Play Store)',
        iosStoreLabel: 'iPhone App Store',
        androidStoreLabel: 'Android Play Store',
        closeLabel: 'Close'
      },
      showInNotebook: {
        btnLabel: 'Show in Notebook',
        btnLabelGemini: 'Show in Gemini app',
        modalTitle: 'Where to find this in Gemini Notebook',
        modalTitleGemini: 'Where to find this in the Gemini app',
        closeLabel: 'Close',
        openAppCta: 'Open Gemini Notebook',
        openGeminiCta: 'Open Gemini app',
        zoomIn: 'Zoom to highlight',
        zoomOut: 'Reset zoom'
      },
      audiences: { eyebrow: '', title: '', subtitle: '', items: [] },
      modules: [],
      playbooks: { eyebrow: '', title: '', subtitle: '', copyBtn: 'Copy prompt', copiedBtn: 'Copied!', openBtn: 'Try in Gemini Notebook', items: [] },
      animations: { pauseLabel: 'Pause animation', playLabel: 'Play animation' },
      footer: {
        logoHint: 'Try swiping or tapping the logo',
        title: 'Ready to understand anything?',
        subtitle: 'Open Gemini Notebook, drop in one file you care about today, and try your first question.',
        primaryCta: 'Open Gemini Notebook',
        masterNotebookCta: 'Open Master Course Notebook',
        credit: 'Created by Brandon Velez (@bevelez) · Course site in 10 languages · Gemini Notebook works in 80+',
        helpLink: 'Official Help Center',
        backHome: 'Back to bevelez.ai'
      }
    };
  }

  function getBaseEnglish() {
    var dict = window.GN_LEARN_I18N && window.GN_LEARN_I18N.en;
    return mergeWithFallback(dict, getMinimalFallbackLocale());
  }

  /* --------------------------------------------------------------------------
     1. Sticky 10-Language Resolution, Dynamic Script Loader & Font Injector
     -------------------------------------------------------------------------- */
  function normalizeLangCode(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var clean = raw.trim().toLowerCase().replace(/_/g, '-');
    if (LOCALE_BY_CODE[clean]) return clean;
    var primary = clean.split('-')[0];
    if (LOCALE_BY_CODE[primary]) return primary;
    return null;
  }

  function resolveInitialLocale() {
    /* 1. URL query ?lang=xx */
    try {
      var params = new URLSearchParams(window.location.search);
      var fromUrl = normalizeLangCode(params.get('lang'));
      if (fromUrl) {
        safeStorageSet(STORAGE_LANG_KEY, fromUrl);
        return fromUrl;
      }
    } catch (e) { /* Ignore */ }

    /* 2. Stored preference */
    var stored = normalizeLangCode(safeStorageGet(STORAGE_LANG_KEY));
    if (stored) return stored;

    /* 3. Browser languages */
    var navLangs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    for (var i = 0; i < navLangs.length; i++) {
      var match = normalizeLangCode(navLangs[i]);
      if (match) return match;
    }

    /* 4. Default */
    return 'en';
  }

  function ensureLocaleFont(code) {
    var meta = LOCALE_BY_CODE[code];
    if (!meta || !meta.fontUrl) return;
    var linkId = 'font-locale-' + code;
    if ($(linkId)) return;
    var link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = meta.fontUrl;
    document.head.appendChild(link);
  }

  function loadLocaleScript(code) {
    return new Promise(function (resolve) {
      window.GN_LEARN_I18N = window.GN_LEARN_I18N || {};
      if (window.GN_LEARN_I18N[code]) {
        resolve({ code: code, loaded: true });
        return;
      }
      var script = document.createElement('script');
      script.src = './i18n/' + code + '.js?v=20261221c';
      script.async = true;
      script.onload = function () {
        if (window.GN_LEARN_I18N && window.GN_LEARN_I18N[code]) {
          resolve({ code: code, loaded: true });
        } else {
          resolve({ code: code, loaded: false });
        }
      };
      script.onerror = function () {
        if (script.parentNode) script.parentNode.removeChild(script);
        resolve({ code: code, loaded: false });
      };
      document.head.appendChild(script);
    });
  }

  function syncUrlLanguage(code, explicitSwitch) {
    try {
      var url = new URL(window.location.href);
      if (code === 'en' && !explicitSwitch && !url.searchParams.has('lang')) {
        return;
      }
      url.searchParams.set('lang', code);
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {
      /* Gracefully ignore SecurityError under file:// */
    }
  }

  function captureScrollAnchor() {
    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollY < 40) return { topOfPage: true, scrollY: 0 };
    var candidates = document.querySelectorAll('.concept-block[id], #playbooks, #capabilities, #videos, #close, .module-block[id], #search, #hero');
    var targetY = 96;
    var best = null;
    var bestScore = Infinity;
    for (var i = 0; i < candidates.length; i++) {
      var node = candidates[i];
      if (!node.id) continue;
      var rect = node.getBoundingClientRect();
      if (rect.height < 20) continue;
      /* Prefer elements whose top is near the header or that straddle the reading line */
      var straddles = rect.top <= targetY + 40 && rect.bottom >= targetY + 40;
      var dist = Math.abs(rect.top - targetY);
      var isSpecific = node.classList.contains('concept-block') || node.id === 'playbooks' || node.id === 'capabilities';
      var score = dist - (straddles ? 400 : 0) - (isSpecific ? 180 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { id: node.id, top: rect.top, scrollY: scrollY };
      }
    }
    return best || { id: null, top: 0, scrollY: scrollY };
  }

  function restoreScrollAnchor(anchor) {
    if (!anchor) return;
    var html = document.documentElement;
    var prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    if (anchor.topOfPage) {
      window.scrollTo(0, 0);
    } else if (anchor.id) {
      var node = document.getElementById(anchor.id);
      if (node) {
        var delta = node.getBoundingClientRect().top - anchor.top;
        if (Math.abs(delta) > 1) {
          window.scrollBy(0, delta);
        }
      } else {
        window.scrollTo(0, anchor.scrollY || 0);
      }
    } else {
      window.scrollTo(0, anchor.scrollY || 0);
    }
    html.style.scrollBehavior = prevBehavior;
    updateCourseTocScrollSpy();
  }

  function setLanguage(code, options) {
    var opts = options || {};
    var targetCode = normalizeLangCode(code) || 'en';
    var targetMeta = LOCALE_BY_CODE[targetCode];
    var savedAnchor = opts.explicit ? captureScrollAnchor() : null;
    var openPlans = opts.explicit && Boolean(document.querySelector('#c-0-3 .plans-disclosure[open]'));
    var openPlaybookIdxs = [];
    if (opts.explicit) {
      var pbs = document.querySelectorAll('#playbooks details.playbook-item');
      for (var pi = 0; pi < pbs.length; pi++) {
        if (pbs[pi].open) openPlaybookIdxs.push(pi);
      }
    }

    return loadLocaleScript(targetCode).then(function (result) {
      var effectiveCode = result.loaded ? targetCode : 'en';
      var effectiveMeta = LOCALE_BY_CODE[effectiveCode];

      if (!result.loaded && targetCode !== 'en' && opts.explicit) {
        showToast(targetMeta.nativeName + ' · English fallback active');
      }

      var baseEn = getBaseEnglish();
      var rawDict = (window.GN_LEARN_I18N && window.GN_LEARN_I18N[effectiveCode]) || baseEn;
      var merged = effectiveCode === 'en' ? baseEn : mergeWithFallback(rawDict, baseEn);
      var hasRawFlipPairs = Boolean(
        rawDict && rawDict.hero && Array.isArray(rawDict.hero.flipPairs) && rawDict.hero.flipPairs.length
      );
      if (effectiveCode !== 'en' && !hasRawFlipPairs && merged.hero) {
        merged.hero.flipPairs = null;
      }
      if (effectiveCode !== 'en' && !(rawDict && rawDict.whatsNew)) {
        merged.whatsNew = null;
      }

      state.lang = effectiveCode;
      state.locale = merged;
      state.returnStack = [];

      /* Persist & sync URL */
      safeStorageSet(STORAGE_LANG_KEY, effectiveCode);
      if (opts.updateUrl !== false) {
        syncUrlLanguage(effectiveCode, Boolean(opts.explicit));
      }

      /* HTML lang, dir, title, description, on-demand font */
      var dir = (merged.meta && merged.meta.dir) || effectiveMeta.dir || 'ltr';
      document.documentElement.setAttribute('lang', effectiveMeta.bcp47 || effectiveCode);
      document.documentElement.setAttribute('dir', dir);
      ensureLocaleFont(effectiveCode);

      var pageTitle = (merged.meta && (merged.meta.pageTitle || merged.meta.title)) || baseEn.meta.pageTitle;
      var pageDesc = (merged.meta && (merged.meta.pageDescription || merged.meta.description)) || baseEn.meta.pageDescription;
      document.title = pageTitle;
      var descMeta = document.querySelector('meta[name="description"]');
      if (descMeta) descMeta.setAttribute('content', pageDesc);

      /* Stop any active playback cleanly when switching languages */
      stopSharedAudio();
      stopVideoTour();

      /* Tear down existing animation observers cleanly before full DOM re-render */
      if (window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.destroyAll === 'function') {
        try {
          window.GN_ANIMATIONS.destroyAll();
        } catch (e) { /* Guard animation teardown */ }
      }

      renderAll();

      if (savedAnchor) {
        if (openPlans) {
          var newPlans = document.querySelector('#c-0-3 .plans-disclosure');
          if (newPlans) newPlans.open = true;
        }
        if (openPlaybookIdxs.length) {
          var newPbs = document.querySelectorAll('#playbooks details.playbook-item');
          for (var pj = 0; pj < openPlaybookIdxs.length; pj++) {
            if (newPbs[openPlaybookIdxs[pj]]) newPbs[openPlaybookIdxs[pj]].open = true;
          }
        }
        restoreScrollAnchor(savedAnchor);
        window.requestAnimationFrame(function () {
          restoreScrollAnchor(savedAnchor);
        });
      }

      try {
        window.dispatchEvent(new CustomEvent('gn:langchange', {
          detail: { code: effectiveCode, dir: dir }
        }));
      } catch (e) { /* Ignore */ }
    });
  }

  /* --------------------------------------------------------------------------
     2. Language Selector Menu UI
     -------------------------------------------------------------------------- */
  function renderLanguageMenu() {
    var menu = $('langMenu');
    var btnCode = $('langBtnCode');
    var footerBadge = $('footerLangBadge');
    if (!menu) return;

    var currentMeta = LOCALE_BY_CODE[state.lang] || SUPPORTED_LOCALES[0];
    if (btnCode) btnCode.textContent = currentMeta.shortCode;
    if (footerBadge) footerBadge.textContent = currentMeta.shortCode + ' · ' + currentMeta.nativeName;

    menu.innerHTML = '';
    for (var i = 0; i < SUPPORTED_LOCALES.length; i++) {
      var item = SUPPORTED_LOCALES[i];
      var opt = el('button', 'lang-option' + (item.code === state.lang ? ' is-active' : ''));
      opt.type = 'button';
      opt.setAttribute('role', 'menuitemradio');
      opt.setAttribute('aria-checked', item.code === state.lang ? 'true' : 'false');
      opt.setAttribute('data-lang', item.code);
      opt.setAttribute('dir', 'ltr');

      var nameSpan = el('span', 'lang-option__name', item.nativeName);
      if (item.dir === 'rtl') nameSpan.setAttribute('dir', 'rtl');
      var metaSpan = el('span', 'lang-option__meta');
      metaSpan.appendChild(el('span', 'lang-option__code mono', item.shortCode));
      metaSpan.appendChild(svgIcon('i-check', 'lang-option__check'));

      opt.appendChild(nameSpan);
      opt.appendChild(metaSpan);
      menu.appendChild(opt);
    }
  }

  function closeLangMenu(restoreFocus) {
    var menu = $('langMenu');
    var btn = $('langBtn');
    if (!menu || !btn) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); }
    }
  }

  function toggleLangMenu() {
    var menu = $('langMenu');
    var btn = $('langBtn');
    if (!menu || !btn) return;
    var opening = menu.hidden;
    menu.hidden = !opening;
    btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) {
      var activeOpt = menu.querySelector('.lang-option.is-active') || menu.querySelector('.lang-option');
      if (activeOpt) {
        try { activeOpt.focus({ preventScroll: true }); } catch (e) { activeOpt.focus(); }
      }
    }
  }

  /* --------------------------------------------------------------------------
     3. Animation Safe Render Wrapper
     -------------------------------------------------------------------------- */
  function safeRenderHeroAnimation(slot, locale) {
    if (!slot) return;
    slot.innerHTML = '';
    if (window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.renderHero === 'function') {
      try {
        window.GN_ANIMATIONS.renderHero(slot, locale);
        return;
      } catch (e) { /* Fall through to calm static card */ }
    }
    var diag = (locale.hero && locale.hero.diagram) || {};
    var box = el('div', 'tryit-card');
    box.appendChild(el('p', 'eyebrow', diag.sourcesLabel || 'Your messy pile'));
    box.appendChild(el('p', 'tryit-card__text', (diag.sources || []).join(' · ') + ' → ' + (diag.outputTitle || 'Golden Source Ready')));
    slot.appendChild(box);
  }

  function safeRenderConceptAnimation(animId, slot, locale) {
    if (!slot || !animId) return;
    slot.innerHTML = '';
    if (animId === 'anim-0-hero-converge') {
      safeRenderHeroAnimation(slot, locale);
      return;
    }
    if (window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.render === 'function') {
      try {
        window.GN_ANIMATIONS.render(animId, slot, locale);
        return;
      } catch (e) { /* Ignore */ }
    }
  }

  function safeRenderTalkPreview(slot, locale) {
    if (!slot) return;
    slot.innerHTML = '';
    if (window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.renderTalkPreview === 'function') {
      try {
        window.GN_ANIMATIONS.renderTalkPreview(slot, locale);
        return;
      } catch (e) { /* Fallback to render */ }
    }
    safeRenderConceptAnimation('anim-8-mobile-live', slot, locale);
  }

  /* --------------------------------------------------------------------------
     4. Static Shell, Hero & Closer Rendering
     -------------------------------------------------------------------------- */
  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function syncHeroStageVisual(idx, resolved) {
    var heroSlot = $('hero-converge-slot');
    if (heroSlot && window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.setHeroScene === 'function') {
      window.GN_ANIMATIONS.setHeroScene(heroSlot, idx, resolved);
    }
  }

  function stopHeroFlipper() {
    if (state.heroFlipTimer) {
      window.clearInterval(state.heroFlipTimer);
      state.heroFlipTimer = null;
    }
    if (state.heroFlipExitTimer) {
      window.clearTimeout(state.heroFlipExitTimer);
      state.heroFlipExitTimer = null;
    }
    if (state.heroFlipResolveTimer) {
      window.clearTimeout(state.heroFlipResolveTimer);
      state.heroFlipResolveTimer = null;
    }
  }

  function startHeroFlipTimer() {
    if (state.heroFlipTimer) {
      window.clearInterval(state.heroFlipTimer);
      state.heroFlipTimer = null;
    }
    if (state.heroFlipPairs.length <= 1 || state.heroPaused || prefersReducedMotion() || document.hidden) {
      return;
    }
    state.heroFlipTimer = window.setInterval(function () {
      if (document.hidden || state.heroPaused || state.heroFlipPairs.length <= 1) return;
      setHeroFlipIndex((state.heroFlipIdx + 1) % state.heroFlipPairs.length, { restartTimer: false });
    }, 4600);
  }

  function setHeroFlipIndex(targetIdx, options) {
    var opts = options || {};
    var stage = $('heroFlipStage');
    var dotsWrap = $('heroFlipDots');
    var total = state.heroFlipPairs.length;
    if (!stage || total <= 1) return;

    var nextIdx = ((targetIdx % total) + total) % total;
    var pairEls = stage.querySelectorAll('.hero-flip__pair');
    var nextEl = pairEls[nextIdx];
    if (!nextEl) return;

    if (nextIdx === state.heroFlipIdx && !opts.force) {
      if (typeof opts.resolved === 'boolean') {
        nextEl.classList.toggle('is-to-shown', opts.resolved);
        syncHeroStageVisual(nextIdx, opts.resolved);
      }
      if (opts.restartTimer) startHeroFlipTimer();
      return;
    }

    var prevIdx = state.heroFlipIdx;
    var prevEl = pairEls[prevIdx];

    if (state.heroFlipExitTimer) {
      window.clearTimeout(state.heroFlipExitTimer);
      state.heroFlipExitTimer = null;
    }
    if (state.heroFlipResolveTimer) {
      window.clearTimeout(state.heroFlipResolveTimer);
      state.heroFlipResolveTimer = null;
    }

    /* Reset any stale exiting nodes before starting new transition */
    for (var i = 0; i < pairEls.length; i++) {
      if (i !== prevIdx && i !== nextIdx) {
        pairEls[i].classList.remove('is-active', 'is-exiting', 'is-instant', 'is-to-shown');
        pairEls[i].setAttribute('aria-hidden', 'true');
      }
    }

    var immediateResolve = opts.instantResolve === true || opts.resolved === true || prefersReducedMotion();
    var explicitUnresolved = opts.resolved === false;

    /* Ensure incoming pair starts cleanly on the bottom bench */
    nextEl.classList.remove('is-exiting', 'is-active', 'is-to-shown');
    nextEl.classList.add('is-instant');
    void nextEl.offsetWidth;
    nextEl.classList.remove('is-instant');

    if (prevEl && prevEl !== nextEl) {
      prevEl.classList.remove('is-active', 'is-instant', 'is-to-shown');
      prevEl.classList.add('is-exiting');
      prevEl.setAttribute('aria-hidden', 'true');
    }

    nextEl.classList.add('is-active');
    nextEl.setAttribute('aria-hidden', 'false');
    state.heroFlipIdx = nextIdx;

    if (dotsWrap) {
      var dotBtns = dotsWrap.querySelectorAll('.hero-flip__dot');
      for (var d = 0; d < dotBtns.length; d++) {
        var isCur = d === nextIdx;
        dotBtns[d].classList.toggle('is-active', isCur);
        dotBtns[d].setAttribute('aria-selected', isCur ? 'true' : 'false');
      }
    }

    if (immediateResolve) {
      nextEl.classList.add('is-to-shown');
      syncHeroStageVisual(nextIdx, true);
    } else if (explicitUnresolved) {
      nextEl.classList.remove('is-to-shown');
      syncHeroStageVisual(nextIdx, false);
    } else {
      /* Natural reading pace: sit with "From ..." + sunlit input, then reveal "to ..." + Luminous output */
      syncHeroStageVisual(nextIdx, false);
      state.heroFlipResolveTimer = window.setTimeout(function () {
        nextEl.classList.add('is-to-shown');
        syncHeroStageVisual(nextIdx, true);
        state.heroFlipResolveTimer = null;
      }, 1050);
    }

    if (prevEl && prevEl !== nextEl) {
      state.heroFlipExitTimer = window.setTimeout(function () {
        prevEl.classList.add('is-instant');
        prevEl.classList.remove('is-exiting');
        void prevEl.offsetWidth;
        prevEl.classList.remove('is-instant');
      }, 450);
    }

    if (opts.restartTimer) {
      startHeroFlipTimer();
    }
  }

  function renderHeroFlipper(hero) {
    stopHeroFlipper();
    state.heroPaused = false;
    var stage = $('heroFlipStage');
    var dotsWrap = $('heroFlipDots');
    if (!stage) return;

    var rawPairs = hero && Array.isArray(hero.flipPairs) ? hero.flipPairs : null;
    var pairs = [];
    if (rawPairs && rawPairs.length) {
      for (var i = 0; i < rawPairs.length; i++) {
        var item = rawPairs[i];
        if (item && (item.from || item.to)) {
          pairs.push({ from: item.from || '', to: item.to || '' });
        }
      }
    }
    if (!pairs.length) {
      pairs.push({
        from: (hero && hero.titleLine1) || '',
        to: (hero && hero.titleLine2) || ''
      });
    }

    state.heroFlipPairs = pairs;
    state.heroFlipIdx = 0;
    stage.innerHTML = '';

    for (var p = 0; p < pairs.length; p++) {
      var isFirst = p === 0;
      var pairEl = el('span', 'hero-flip__pair' + (isFirst ? ' is-active is-to-shown is-instant' : ''));
      pairEl.setAttribute('data-pair-idx', String(p));
      pairEl.setAttribute('aria-hidden', isFirst ? 'false' : 'true');

      var fromSpan = el('span', 'hero-flip-from');
      setBidiText(fromSpan, pairs[p].from);
      var toSpan = el('span', 'hero-flip-to');
      setBidiText(toSpan, pairs[p].to);
      if (isFirst) {
        fromSpan.id = 'heroTitle1';
        toSpan.id = 'heroTitle2';
      }
      pairEl.appendChild(fromSpan);
      pairEl.appendChild(toSpan);
      stage.appendChild(pairEl);
    }

    /* Release initial instant flag on next frame so transitions are ready */
    var firstPair = stage.querySelector('.hero-flip__pair[data-pair-idx="0"]');
    if (firstPair) {
      window.requestAnimationFrame(function () {
        firstPair.classList.remove('is-instant');
      });
    }
    syncHeroStageVisual(0, true);

    if (dotsWrap) {
      dotsWrap.innerHTML = '';
      if (pairs.length > 1) {
        dotsWrap.hidden = false;
        for (var k = 0; k < pairs.length; k++) {
          var dot = el('button', 'hero-flip__dot' + (k === 0 ? ' is-active' : ''));
          dot.type = 'button';
          dot.setAttribute('role', 'tab');
          dot.setAttribute('aria-selected', k === 0 ? 'true' : 'false');
          dot.setAttribute('data-pair-idx', String(k));
          dot.setAttribute('aria-label', (pairs[k].from + ' ' + pairs[k].to).trim());
          dotsWrap.appendChild(dot);
        }
      } else {
        dotsWrap.hidden = true;
      }
    }

    window.__GN_SET_HERO_STATE__ = function (idx, resolved) {
      setHeroFlipIndex(idx, { force: true, resolved: Boolean(resolved), restartTimer: false });
    };

    startHeroFlipTimer();
  }

  function renderChromeAndHero() {
    var loc = state.locale;
    var media = mediaRegistry();
    var homeUrl = media.defaultUrl || 'https://notebook.google.com/';
    var masterUrl = media.getNotebookUrl('NB_MASTER');

    /* Navbar */
    var openCtaLabel = (loc.nav && loc.nav.openNotebookCta) || 'Open Gemini Notebook';
    if ($('navHomeLabel')) $('navHomeLabel').textContent = (loc.nav && loc.nav.homeLabel) || 'bevelez.ai';
    if ($('navSearchLabel')) $('navSearchLabel').textContent = (loc.nav && loc.nav.searchBtn) || 'Search';
    if ($('navSearchKbd')) $('navSearchKbd').textContent = (loc.nav && loc.nav.searchShortcut) || '/';
    if ($('navCtaText')) setBidiText($('navCtaText'), openCtaLabel);
    if ($('navNotebookCta')) $('navNotebookCta').href = homeUrl;
    if ($('mobCtaText')) setBidiText($('mobCtaText'), openCtaLabel);
    if ($('mobOpenNotebookCta')) $('mobOpenNotebookCta').href = homeUrl;

    var navLinks = (loc.nav && loc.nav.links) || {};
    var navAnchors = document.querySelectorAll('[data-nav-key]');
    for (var i = 0; i < navAnchors.length; i++) {
      var key = navAnchors[i].getAttribute('data-nav-key');
      if (navLinks[key]) {
        var innerLbl = navAnchors[i].querySelector('#courseMenuLabel');
        if (innerLbl) setBidiText(innerLbl, navLinks[key]);
        else setBidiText(navAnchors[i], navLinks[key]);
      }
    }

    /* Hero */
    var hero = loc.hero || {};
    if ($('heroEyebrow')) setBidiText($('heroEyebrow'), hero.eyebrow || '');
    safeRenderHeroAnimation($('hero-converge-slot'), loc);
    renderHeroFlipper(hero);
    if ($('heroSubtitle')) setBidiText($('heroSubtitle'), hero.subtitle || '');
    if ($('heroPrimaryText')) setBidiText($('heroPrimaryText'), hero.primaryCta || 'Start the course');
    if ($('heroSecondaryText')) setBidiText($('heroSecondaryText'), hero.secondaryCta || 'Open Gemini Notebook');
    if ($('heroSecondaryCta')) $('heroSecondaryCta').href = homeUrl;
    if ($('heroMetaPill')) {
      var metaStr = String(hero.metaPill || '').replace(/Web\s*\+\s*Mobile/g, 'Web\u00A0+\u00A0Mobile');
      setBidiText($('heroMetaPill'), metaStr);
    }

    /* Footer & Closer */
    var footer = loc.footer || {};
    if ($('footerTitle')) setBidiText($('footerTitle'), footer.title || '');
    if ($('footerSubtitle')) setBidiText($('footerSubtitle'), footer.subtitle || '');
    if ($('footerPrimaryText')) setBidiText($('footerPrimaryText'), footer.primaryCta || '');
    if ($('footerPrimaryCta')) $('footerPrimaryCta').href = homeUrl;
    if ($('footerMasterText')) setBidiText($('footerMasterText'), footer.masterNotebookCta || '');
    if ($('footerMasterCta')) $('footerMasterCta').href = masterUrl;
    if ($('footerHelpText')) setBidiText($('footerHelpText'), footer.helpLink || '');
    if ($('footerHelpLink')) $('footerHelpLink').href = media.helpCenterUrl || 'https://support.google.com/gemininotebook';
    if ($('footerBackText')) setBidiText($('footerBackText'), footer.backHome || '');
    if ($('footerCredit')) setBidiText($('footerCredit'), footer.credit || '');

    /* Interactive 3D Spring Gemini Notebook Logo Easter Egg at #closer */
    mountCloserLogoToy(footer.logoHint || 'Try swiping or tapping the logo');
  }

  /* --------------------------------------------------------------------------
     5. "Learn This Course Your Way" 4-Mode Strip
     -------------------------------------------------------------------------- */
  function renderModesStrip() {
    var loc = state.locale;
    var media = mediaRegistry();
    var modes = loc.modes || {};
    if ($('modesHeading')) $('modesHeading').textContent = modes.heading || '';
    if ($('modesSubheading')) $('modesSubheading').textContent = modes.subheading || '';

    var grid = $('modesGrid');
    if (!grid) return;
    grid.innerHTML = '';

    var iconMap = {
      read: 'i-book',
      listen: 'i-wave',
      watch: 'i-play-frame',
      talk: 'i-mic'
    };

    var items = Array.isArray(modes.items) ? modes.items : [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var tile = el('button', 'mode-tile' + (state.activeMode === item.id ? ' is-active' : ''));
      tile.type = 'button';
      tile.setAttribute('data-mode', item.id);
      tile.setAttribute('aria-pressed', state.activeMode === item.id ? 'true' : 'false');

      var top = el('div', 'mode-tile__top');
      var icoWrap = el('span', 'mode-tile__icon');
      icoWrap.appendChild(svgIcon(iconMap[item.id] || 'i-gn-mini'));
      top.appendChild(icoWrap);
      top.appendChild(el('span', 'mode-tile__badge mono', item.badge || ''));

      tile.appendChild(top);
      tile.appendChild(el('h3', 'mode-tile__title', item.title || ''));
      var descText = item.desc || '';
      if (item.id === 'listen' && state.lang !== 'en') {
        var modIds = (Array.isArray(loc.modules) ? loc.modules : [])
          .map(function (m) { return (m.audio && m.audio.id) || ''; })
          .filter(Boolean);
        var allLessonsNative = modIds.length > 0 && typeof media.isAudioNative === 'function' && modIds.every(function (aid) {
          return media.isAudioNative(state.lang, aid);
        });
        if (!allLessonsNative) {
          descText = item.descFallback || 'Full course audio in your language, plus lesson audio in English for now.';
        }
      }
      tile.appendChild(elRich('p', 'mode-tile__desc', descText));

      var cta = el('span', 'mode-tile__cta');
      cta.appendChild(el('span', '', item.cta || ''));
      cta.appendChild(svgIcon('i-arrow-right', 'ico--directional'));
      tile.appendChild(cta);

      grid.appendChild(tile);
    }
  }

  function activateLearningMode(modeId, triggerEl) {
    state.activeMode = modeId;
    var tiles = document.querySelectorAll('.mode-tile');
    for (var i = 0; i < tiles.length; i++) {
      var isMatch = tiles[i].getAttribute('data-mode') === modeId;
      tiles[i].classList.toggle('is-active', isMatch);
      tiles[i].setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }

    if (modeId === 'read') {
      scrollToTarget('mod-0');
    } else if (modeId === 'listen') {
      scrollToTarget('course-audio');
      var masterCard = document.querySelector('#masterAudioSlot .audio-card');
      if (masterCard) {
        flashTarget(masterCard);
        var playBtn = masterCard.querySelector('.audio-play-btn');
        if (playBtn) {
          playBtn.focus({ preventScroll: true });
          if (state.activeAudioId !== 'aud-master' || sharedAudio.paused) {
            playBtn.click();
          }
        }
      }
    } else if (modeId === 'watch') {
      scrollToTarget('videos');
      var stageCard = $('cinemaStageCard');
      if (stageCard) flashTarget(stageCard);
    } else if (modeId === 'talk') {
      openTalkModal(triggerEl);
    }
  }

  /* --------------------------------------------------------------------------
     6. Client-Side Multilingual Fuzzy Search (Latin, Vietnamese, Arabic, CJK)
     -------------------------------------------------------------------------- */
  var CJK_RUN_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g;
  var CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  var LATIN_WORD_RE = /^[a-z0-9]+$/;

  var SEARCH_STOP_WORDS = (function () {
    var list = [
      /* EN */
      'how', 'do', 'does', 'did', 'i', 'my', 'me', 'we', 'you', 'your', 'can', 'could', 'should', 'would', 'will',
      'a', 'an', 'the', 'to', 'in', 'on', 'of', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had',
      'what', 'where', 'when', 'why', 'who', 'which', 'it', 'its', 'this', 'that', 'these', 'those',
      'not', 'no', 'or', 'and', 'but', 'from', 'about', 'into', 'with', 'for', 'by', 'at', 'as', 'if',
      'make', 'get', 'use', 'using', 'there', 'any', 'some', 'all', 'out', 'up', 'so',
      /* ES */
      'como', 'puedo', 'puede', 'puedes', 'que', 'cual', 'cuales', 'donde', 'cuando', 'por', 'para',
      'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'en', 'con', 'sin', 'mi', 'mis',
      'tu', 'tus', 'su', 'sus', 'es', 'son', 'esta', 'estan', 'se', 'lo', 'al', 'y', 'o', 'si', 'sobre', 'hacer', 'usar',
      /* FR */
      'comment', 'puis', 'peux', 'peut', 'quel', 'quelle', 'quels', 'quelles', 'ou', 'quand', 'pourquoi',
      'une', 'des', 'le', 'les', 'du', 'd', 'dans', 'sur', 'avec', 'sans', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
      'est', 'sont', 'ce', 'cet', 'cette', 'ces', 'je', 'il', 'elle', 'nous', 'vous', 'et', 'ne', 'pas', 'pour', 'par', 'faire', 'utiliser',
      /* PT */
      'posso', 'um', 'os', 'as', 'da', 'dos', 'das', 'em', 'meu', 'minha', 'meus', 'minhas', 'e', 'nao', 'fazer',
      /* IT */
      'come', 'puo', 'che', 'cosa', 'quale', 'quali', 'dove', 'perche', 'uno', 'gli', 'di', 'della', 'nel', 'nella', 'senza', 'mio', 'mia', 'miei', 'non', 'per', 'fare', 'usare',
      /* VI */
      'lam', 'sao', 'nao', 'co', 'khong', 'toi', 'cua', 'va', 'hoac', 'trong', 'voi', 'mot', 'cac', 'nay', 'gi', 'dau', 'khi',
      /* AR (normalized) */
      'هل', 'كيف', 'ما', 'ماذا', 'اين', 'متي', 'لماذا', 'من', 'في', 'علي', 'الي', 'عن', 'مع', 'هذا', 'هذه', 'ان', 'او', 'و', 'لي', 'لدي', 'عندي', 'يمكنني', 'استطيع', 'اعمل', 'استخدم'
    ];
    var map = {};
    for (var i = 0; i < list.length; i++) map[list[i]] = 1;
    return map;
  })();

  var STEM_PROTECTED = {
    ios: 1, css: 1, csv: 1, plus: 1, this: 1, does: 1, docs: 1, tips: 1, news: 1,
    canvas: 1, focus: 1, less: 1, class: 1, access: 1, address: 1, progress: 1,
    slides: 0, files: 0, notes: 0, tasks: 0
  };

  function normalizeSearchText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')           /* Latin + Vietnamese diacritics */
      .replace(/[\u064B-\u065F\u0670]/g, '')     /* Arabic Tashkeel */
      .normalize('NFC')                          /* Restore JA dakuten/handakuten & KO Hangul */
      .replace(/[đĐ]/g, 'd')                     /* Vietnamese d-stroke */
      .replace(/[أإآٱ]/g, 'ا')                    /* Arabic Alef variants */
      .replace(/ة/g, 'ه')                        /* Arabic Teh Marbuta */
      .replace(/ى/g, 'ي')                        /* Arabic Alef Maksura */
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')         /* Strip punctuation safely */
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasCJK(str) {
    return CJK_CHAR_RE.test(str);
  }

  function extractBigrams(str) {
    var runs = String(str || '').match(CJK_RUN_RE);
    if (!runs) return [];
    var seen = {};
    var out = [];
    for (var r = 0; r < runs.length; r++) {
      var run = runs[r];
      if (run.length < 2) continue;
      for (var i = 0; i < run.length - 1; i++) {
        var bg = run.slice(i, i + 2);
        if (!seen[bg]) {
          seen[bg] = 1;
          out.push(bg);
        }
      }
    }
    return out;
  }

  function stripArDef(word) {
    if (word && word.length >= 5 && word.slice(0, 2) === 'ال') {
      return word.slice(2);
    }
    return word;
  }

  function lightStem(word) {
    if (!word || word.length <= 3) return word;
    if (!LATIN_WORD_RE.test(word)) return stripArDef(word);
    if (STEM_PROTECTED[word] === 1) return word;
    if (word === 'quizzes') return 'quiz';
    if (word.length >= 5 && word.slice(-3) === 'ies') return word.slice(0, -3) + 'y';
    if (word.length >= 5 && /(ch|sh|x|z)es$/.test(word)) return word.slice(0, -2);
    if (word.length >= 6 && word.slice(-3) === 'ing') {
      var baseIng = word.slice(0, -3);
      if (baseIng.length >= 3 && baseIng[baseIng.length - 1] === baseIng[baseIng.length - 2]) {
        baseIng = baseIng.slice(0, -1);
      }
      return baseIng;
    }
    if (word.length >= 5 && word.slice(-2) === 'ed') {
      var baseEd = word.slice(0, -2);
      if (baseEd.length >= 3 && baseEd[baseEd.length - 1] === baseEd[baseEd.length - 2]) {
        baseEd = baseEd.slice(0, -1);
      }
      return baseEd;
    }
    if (word.length >= 4 && word[word.length - 1] === 's' && !/(ss|us|is)$/.test(word)) {
      return word.slice(0, -1);
    }
    return word;
  }

  function buildWordIndex(normStr) {
    var words = normStr ? normStr.split(' ') : [];
    var exact = {};
    var stems = {};
    var list = [];
    var seenList = {};
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w) continue;
      exact[w] = 1;
      if (!seenList[w]) {
        seenList[w] = 1;
        list.push(w);
      }
      var st = lightStem(w);
      if (st) {
        stems[st] = 1;
        /* Also index silent-e base for English words like share -> shar so sharing/shared match */
        if (LATIN_WORD_RE.test(st) && st.length >= 4 && st[st.length - 1] === 'e') {
          stems[st.slice(0, -1)] = 1;
        }
      }
      var arBare = stripArDef(w);
      if (arBare !== w) {
        exact[arBare] = 1;
        stems[arBare] = 1;
      }
    }
    return {
      words: list,
      exact: exact,
      stems: stems,
      compact: normStr ? normStr.replace(/\s+/g, '') : ''
    };
  }

  /* Damerau-Levenshtein distance <= 1 (handles insertions, deletions, substitutions,
     AND adjacent transpositions like "audoi" -> "audio", "podacst" -> "podcast"). */
  function damerauWithinOne(a, b) {
    if (a === b) return true;
    var la = a.length;
    var lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0;
    var j = 0;
    var diffs = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) {
        i++;
        j++;
      } else {
        diffs++;
        if (diffs > 1) return false;
        if (la === lb && i + 1 < la && a[i] === b[j + 1] && a[i + 1] === b[j]) {
          i += 2;
          j += 2;
        } else if (la > lb) {
          i++;
        } else if (lb > la) {
          j++;
        } else {
          i++;
          j++;
        }
      }
    }
    if (i < la || j < lb) diffs++;
    return diffs <= 1;
  }

  function fuzzyWordMatches(tok, wordList) {
    if (!tok || tok.length < 5 || !wordList || !wordList.length) return false;
    var phTok = tok.length >= 6 ? tok.replace(/ph/g, 'f') : tok;
    for (var i = 0; i < wordList.length; i++) {
      var w = wordList[i];
      if (w.length < 5) continue;
      if (damerauWithinOne(tok, w)) return true;
      if (tok.length >= 6 && w.length >= 6 && w.indexOf('ph') !== -1) {
        if (damerauWithinOne(phTok, w.replace(/ph/g, 'f'))) return true;
      }
    }
    return false;
  }

  function hasPrefixInWords(tok, wordList) {
    if (!tok || tok.length < 5 || !wordList || !wordList.length) return false;
    for (var i = 0; i < wordList.length; i++) {
      var w = wordList[i];
      if (w.length > tok.length && w.indexOf(tok) === 0) return true;
    }
    return false;
  }

  function containsWordPhrase(haystack, phrase) {
    if (!haystack || !phrase) return false;
    if (hasCJK(phrase)) return haystack.indexOf(phrase) !== -1;
    return (' ' + haystack + ' ').indexOf(' ' + phrase + ' ') !== -1;
  }

  function collectConceptText(concept) {
    var bits = [];
    if (!concept) return '';
    if (concept.title) bits.push(concept.title);
    if (Array.isArray(concept.body)) bits.push(concept.body.join(' '));
    if (Array.isArray(concept.bullets)) bits.push(concept.bullets.join(' '));
    if (Array.isArray(concept.studioGrid)) {
      for (var sg = 0; sg < concept.studioGrid.length; sg++) {
        var stg = concept.studioGrid[sg];
        bits.push((stg.name || '') + ' ' + (stg.desc || '') + ' ' + (stg.bestFor || '') + ' ' + (stg.prompt || ''));
        if (Array.isArray(stg.chips)) bits.push(stg.chips.join(' '));
      }
    }
    if (Array.isArray(concept.matchList)) {
      for (var ml = 0; ml < concept.matchList.length; ml++) {
        bits.push((concept.matchList[ml].goal || '') + ' ' + (concept.matchList[ml].tool || ''));
      }
    }
    if (Array.isArray(concept.resources)) {
      for (var rs = 0; rs < concept.resources.length; rs++) {
        bits.push((concept.resources[rs].title || '') + ' ' + (concept.resources[rs].desc || ''));
      }
    }
    if (concept.disclosure) {
      if (concept.disclosure.summary) bits.push(concept.disclosure.summary);
      if (Array.isArray(concept.disclosure.items)) bits.push(concept.disclosure.items.join(' '));
      if (concept.disclosure.table) {
        var tbl = concept.disclosure.table;
        if (Array.isArray(tbl.headers)) bits.push(tbl.headers.join(' '));
        if (Array.isArray(tbl.rows)) {
          for (var tr = 0; tr < tbl.rows.length; tr++) {
            if (Array.isArray(tbl.rows[tr])) bits.push(tbl.rows[tr].join(' '));
          }
        }
        if (tbl.footnote) bits.push(tbl.footnote);
      }
    }
    if (Array.isArray(concept.steps)) {
      for (var cs = 0; cs < concept.steps.length; cs++) {
        var st = concept.steps[cs];
        if (typeof st === 'string') bits.push(st);
        else if (st && typeof st === 'object') {
          bits.push((st.pane || '') + ' ' + (st.title || st.label || '') + ' ' + (st.text || st.desc || st.body || ''));
        }
      }
    }
    if (concept.tip) bits.push(concept.tip);
    return bits.join(' ');
  }

  function makeIndexEntry(cfg) {
    var normTitle = normalizeSearchText(stripRichLinks(cfg.titleText || cfg.title || ''));
    var normBody = normalizeSearchText(stripRichLinks(cfg.bodyText || cfg.answer || ''));
    var normDirectTags = normalizeSearchText(cfg.directTags || '');
    var normTags = normalizeSearchText(cfg.tags || '');
    var enNormTitle = cfg.enTitle ? normalizeSearchText(stripRichLinks(cfg.enTitle)) : '';
    var enNormDirect = cfg.enDirectTags ? normalizeSearchText(cfg.enDirectTags) : '';
    var enNormBody = cfg.enBody ? normalizeSearchText(stripRichLinks(cfg.enBody)) : '';

    return {
      id: cfg.id || '',
      type: cfg.type,
      tag: cfg.tag || '',
      title: cfg.title || '',
      answer: cfg.answer || '',
      targetId: cfg.targetId || 'mod-0',
      audienceIdx: typeof cfg.audienceIdx === 'number' ? cfg.audienceIdx : -1,
      videoIdx: typeof cfg.videoIdx === 'number' ? cfg.videoIdx : -1,
      openDisclosure: Boolean(cfg.openDisclosure),
      normTitle: normTitle,
      normBody: normBody,
      normDirectTags: normDirectTags,
      normTags: normTags,
      titleIdx: buildWordIndex(normTitle),
      directIdx: buildWordIndex(normDirectTags),
      bodyIdx: buildWordIndex(normBody),
      tagIdx: buildWordIndex(normTags),
      enNormTitle: enNormTitle,
      enNormDirect: enNormDirect,
      enNormBody: enNormBody,
      enTitleIdx: enNormTitle ? buildWordIndex(enNormTitle) : null,
      enDirectIdx: enNormDirect ? buildWordIndex(enNormDirect) : null,
      enBodyIdx: enNormBody ? buildWordIndex(enNormBody) : null
    };
  }

  function buildSearchIndex() {
    var loc = state.locale;
    var isNonEn = state.lang !== 'en';
    var enLoc = isNonEn ? getBaseEnglish() : null;
    var entries = [];
    var i, c;

    /* Build 1-to-1 English lookup maps when browsing a non-English locale */
    var enFaqById = {};
    var enModById = {};
    var enConceptById = {};
    var enPbById = {};
    if (enLoc) {
      var enFaqs = (enLoc.search && Array.isArray(enLoc.search.faqs)) ? enLoc.search.faqs : [];
      for (i = 0; i < enFaqs.length; i++) {
        if (enFaqs[i] && enFaqs[i].id) enFaqById[enFaqs[i].id] = enFaqs[i];
      }
      var enMods = Array.isArray(enLoc.modules) ? enLoc.modules : [];
      for (i = 0; i < enMods.length; i++) {
        if (enMods[i] && enMods[i].id) {
          enModById[enMods[i].id] = enMods[i];
          var eCon = Array.isArray(enMods[i].concepts) ? enMods[i].concepts : [];
          for (c = 0; c < eCon.length; c++) {
            if (eCon[c] && eCon[c].id) enConceptById[eCon[c].id] = eCon[c];
          }
        }
      }
      var enPbs = (enLoc.playbooks && Array.isArray(enLoc.playbooks.items)) ? enLoc.playbooks.items : [];
      for (i = 0; i < enPbs.length; i++) {
        if (enPbs[i] && enPbs[i].id) enPbById[enPbs[i].id] = enPbs[i];
      }
    }

    /* 1. FAQs (precision #c-... anchors + 1-to-1 English counterpart fallback, zero module spray!) */
    var faqs = (loc.search && Array.isArray(loc.search.faqs)) ? loc.search.faqs : [];
    for (i = 0; i < faqs.length; i++) {
      var f = faqs[i];
      var modNum = (f.moduleId || 'mod-0').replace('mod-', '0');
      var enF = enFaqById[f.id] || null;
      var anchorId = f.conceptId || FAQ_CONCEPT_ANCHOR[f.id] || f.moduleId || 'mod-0';
      entries.push(makeIndexEntry({
        id: f.id || ('qa-' + i),
        type: 'faq',
        tag: 'Q&A · ' + modNum,
        title: f.q || '',
        answer: f.a || '',
        targetId: anchorId,
        openDisclosure: anchorId === 'c-0-3',
        directTags: (f.tags || []).join(' '),
        enTitle: enF ? (enF.q || '') : '',
        enDirectTags: enF ? (enF.tags || []).join(' ') : '',
        enBody: enF ? (enF.a || '') : ''
      }));
    }

    /* 2. Modules AND Direct #c-... Concept Cards */
    var modules = Array.isArray(loc.modules) ? loc.modules : [];
    for (i = 0; i < modules.length; i++) {
      var m = modules[i];
      var enM = enModById[m.id] || null;
      var conceptBits = [];
      var concepts = Array.isArray(m.concepts) ? m.concepts : [];
      for (c = 0; c < concepts.length; c++) {
        var con = concepts[c];
        var conText = collectConceptText(con);
        conceptBits.push(conText);

        if (con && con.id) {
          var enCon = enConceptById[con.id] || null;
          var conSummary = (Array.isArray(con.body) && con.body[0]) ? con.body[0] : (con.tip || m.summary || '');
          entries.push(makeIndexEntry({
            id: con.id,
            type: 'concept',
            tag: (m.num || ('0' + i)) + ' · ' + (m.kicker || ''),
            title: con.title || '',
            answer: conSummary,
            bodyText: conText,
            targetId: con.id,
            openDisclosure: con.id === 'c-0-3',
            directTags: isNonEn ? '' : (CONCEPT_EXTRA_TAGS[con.id] || ''),
            enTitle: enCon ? (enCon.title || '') : '',
            enDirectTags: enCon ? (CONCEPT_EXTRA_TAGS[con.id] || '') : '',
            enBody: enCon ? collectConceptText(enCon) : ''
          }));
        }
      }

      if (m.capabilityGrid && Array.isArray(m.capabilityGrid.groups)) {
        for (var cg = 0; cg < m.capabilityGrid.groups.length; cg++) {
          var grp = m.capabilityGrid.groups[cg];
          conceptBits.push(grp.title || '');
          var gItems = Array.isArray(grp.items) ? grp.items : [];
          for (var gi = 0; gi < gItems.length; gi++) {
            conceptBits.push((gItems[gi].name || '') + ' ' + (gItems[gi].desc || ''));
          }
        }
      }
      if (m.tryIt && m.tryIt.text) conceptBits.push(m.tryIt.text);

      entries.push(makeIndexEntry({
        id: m.id || ('mod-' + i),
        type: 'module',
        tag: (m.num || ('0' + i)) + ' · ' + (m.kicker || ''),
        title: m.title || '',
        titleText: (m.title || '') + ' ' + (m.kicker || ''),
        answer: m.summary || '',
        bodyText: (m.summary || '') + ' ' + conceptBits.join(' '),
        targetId: m.id || ('mod-' + i),
        tags: MODULE_CANONICAL_SYNONYMS[m.id] || '',
        enTitle: enM ? ((enM.title || '') + ' ' + (enM.kicker || '')) : '',
        enBody: enM ? (enM.summary || '') : ''
      }));
    }

    /* 3. What's New items (with precision anchors) */
    var wnItems = (loc.whatsNew && Array.isArray(loc.whatsNew.items)) ? loc.whatsNew.items : [];
    var enWnItems = (enLoc && enLoc.whatsNew && Array.isArray(enLoc.whatsNew.items)) ? enLoc.whatsNew.items : [];
    var wnAnchors = {
      'wn-immersive-audio': 'c-3-1',
      'wn-sites': 'c-3-3',
      'wn-comics': 'c-3-3',
      'wn-reports': 'c-3-3',
      'wn-agent-computer': 'c-6-1',
      'wn-toggles-books': 'c-6-2'
    };
    for (i = 0; i < wnItems.length; i++) {
      var wn = wnItems[i];
      var enWn = enWnItems[i] || null;
      var wnHref = wn.href || '';
      var wnTarget = wnAnchors[wn.visual] || (wnHref.charAt(0) === '#' ? wnHref.slice(1) : 'whats-new');
      entries.push(makeIndexEntry({
        id: wn.visual || ('wn-' + i),
        type: 'whatsnew',
        tag: (wn.badge || 'NEW') + ' · ' + ((loc.whatsNew && loc.whatsNew.eyebrow) || "What's New"),
        title: wn.title || '',
        answer: wn.desc || '',
        targetId: wnTarget,
        tags: 'new whats new beta update latest',
        enTitle: enWn ? (enWn.title || '') : '',
        enBody: enWn ? (enWn.desc || '') : ''
      }));
    }

    /* 4. Playbooks (each targets its own #pb-... <details> and auto-opens on jump!) */
    var pbs = (loc.playbooks && Array.isArray(loc.playbooks.items)) ? loc.playbooks.items : [];
    for (i = 0; i < pbs.length; i++) {
      var pb = pbs[i];
      var enPb = enPbById[pb.id] || null;
      entries.push(makeIndexEntry({
        id: pb.id || ('pb-' + i),
        type: 'playbook',
        tag: pb.audience || 'Example',
        title: pb.title || '',
        titleText: (pb.title || '') + ' ' + (pb.audience || ''),
        answer: (pb.sourcesNeeded || '') + ' ' + (pb.outputIdea || ''),
        bodyText: (pb.sourcesNeeded || '') + ' ' + (pb.prompt || '') + ' ' + (pb.outputIdea || ''),
        targetId: pb.id || 'playbooks',
        directTags: PLAYBOOK_EXTRA_TAGS[pb.id] || '',
        enTitle: enPb ? ((enPb.title || '') + ' ' + (enPb.audience || '')) : '',
        enDirectTags: PLAYBOOK_EXTRA_TAGS[pb.id] || '',
        enBody: enPb ? ((enPb.sourcesNeeded || '') + ' ' + (enPb.outputIdea || '')) : ''
      }));
    }

    /* 5. Audience Paths (#audiences tabs: Students, Lifelong Learners, Teachers, Work & Teams) */
    var audItems = (loc.audiences && Array.isArray(loc.audiences.items)) ? loc.audiences.items : [];
    var enAudItems = (enLoc && enLoc.audiences && Array.isArray(enLoc.audiences.items)) ? enLoc.audiences.items : [];
    var audExtra = [
      'student homework exam study test flashcards quiz class',
      'lifelong learner hobby trip reading personal',
      'teacher classroom lesson plan grading rubric students',
      'work team company meeting notes onboarding compare action items'
    ];
    for (i = 0; i < audItems.length; i++) {
      var au = audItems[i];
      var enAu = enAudItems[i] || null;
      var auSteps = Array.isArray(au.steps) ? au.steps.join(' ') : '';
      entries.push(makeIndexEntry({
        id: 'aud-' + i,
        type: 'audience',
        tag: au.tab || ((loc.audiences && loc.audiences.eyebrow) || 'Paths'),
        title: au.headline || au.tab || '',
        titleText: (au.tab || '') + ' ' + (au.headline || ''),
        answer: (au.pain || '') + ' ' + (au.result || ''),
        bodyText: (au.pain || '') + ' ' + auSteps + ' ' + (au.result || '') + ' ' + (au.promptExample || ''),
        targetId: 'audiences',
        audienceIdx: i,
        directTags: audExtra[i] || '',
        enTitle: enAu ? ((enAu.tab || '') + ' ' + (enAu.headline || '')) : '',
        enDirectTags: audExtra[i] || '',
        enBody: enAu ? ((enAu.pain || '') + ' ' + (enAu.result || '')) : ''
      }));
    }

    state.searchIndex = entries;
  }

  function matchTokenInIdx(tok, stem, idx) {
    if (!idx) return 0;
    if (hasCJK(tok)) {
      return idx.compact.indexOf(tok) !== -1 ? 2 : 0;
    }
    if (idx.exact[tok]) return 3;            /* Exact word */
    if (stem && idx.stems[stem]) return 2;   /* Plural / verb stem */
    if (tok.length >= 5 && hasPrefixInWords(tok, idx.words)) return 1;
    return 0;
  }

  function scoreSearchEntry(entry, rawNorm, tokens, contentTokens, bigrams) {
    var score = 0;
    var hasMultiToken = tokens.length > 1;
    var phraseHit = false;

    /* 1. Multi-word (or CJK) full-query / content-phrase match (never double-boost single Latin words) */
    var contentPhrase = contentTokens.length > 1 ? contentTokens.join(' ') : '';
    var allowFullPhrase = rawNorm && (hasMultiToken || hasCJK(rawNorm));
    if (allowFullPhrase) {
      if (containsWordPhrase(entry.normTitle, rawNorm)) {
        score += 125;
        phraseHit = true;
      } else if (entry.normDirectTags && containsWordPhrase(entry.normDirectTags, rawNorm)) {
        score += 105;
        phraseHit = true;
      } else if (containsWordPhrase(entry.normBody, rawNorm)) {
        score += 48;
        phraseHit = true;
      } else if (entry.enNormTitle && containsWordPhrase(entry.enNormTitle, rawNorm)) {
        score += 95;
        phraseHit = true;
      } else if (entry.enNormDirect && containsWordPhrase(entry.enNormDirect, rawNorm)) {
        score += 82;
        phraseHit = true;
      }
    }
    if (!phraseHit && contentPhrase && contentPhrase !== rawNorm) {
      if (containsWordPhrase(entry.normTitle, contentPhrase)) {
        score += 100;
        phraseHit = true;
      } else if (entry.normDirectTags && containsWordPhrase(entry.normDirectTags, contentPhrase)) {
        score += 90;
        phraseHit = true;
      } else if (entry.enNormTitle && containsWordPhrase(entry.enNormTitle, contentPhrase)) {
        score += 78;
        phraseHit = true;
      } else if (entry.enNormDirect && containsWordPhrase(entry.enNormDirect, contentPhrase)) {
        score += 72;
        phraseHit = true;
      }
    }

    /* Space-collapsed compound match (e.g. "taskmode", "mindmap", "deepresearch") */
    if (!phraseHit && tokens.length === 1 && tokens[0].length >= 6 && LATIN_WORD_RE.test(tokens[0])) {
      var cmp = tokens[0];
      if (entry.titleIdx.compact.indexOf(cmp) !== -1) {
        score += 88;
        phraseHit = true;
      } else if (entry.directIdx.compact.indexOf(cmp) !== -1) {
        score += 72;
        phraseHit = true;
      } else if (entry.enTitleIdx && entry.enTitleIdx.compact.indexOf(cmp) !== -1) {
        score += 70;
        phraseHit = true;
      } else if (entry.enDirectIdx && entry.enDirectIdx.compact.indexOf(cmp) !== -1) {
        score += 58;
        phraseHit = true;
      }
    }

    /* 2. Per-token word/stem/prefix/1-to-1-English/Damerau-1 scoring */
    var effectiveTokens = contentTokens.length ? contentTokens : tokens;
    var matchedContent = 0;

    for (var t = 0; t < effectiveTokens.length; t++) {
      var tok = effectiveTokens[t];
      if (!tok) continue;
      var stem = lightStem(tok);
      var tokScore = 0;

      var tHit = matchTokenInIdx(tok, stem, entry.titleIdx);
      var dHit = matchTokenInIdx(tok, stem, entry.directIdx);
      var bHit = matchTokenInIdx(tok, stem, entry.bodyIdx);

      if (tHit === 3) {
        var posBonus = entry.titleIdx.words.indexOf(tok) < 5 ? 6 : 0;
        tokScore = 54 + posBonus + (dHit >= 2 ? 6 : 0);
      }
      else if (dHit === 3) tokScore = 48;
      else if (tHit === 2) tokScore = 46 + (dHit >= 2 ? 6 : 0);
      else if (dHit === 2) tokScore = 38;
      else if (tHit === 1) tokScore = 34;
      else if (dHit === 1) tokScore = 28;
      else if (bHit >= 2) tokScore = 18;
      else if (bHit === 1) tokScore = 12;

      /* 1-to-1 English counterpart fallback (only when browsing non-EN locale) */
      if (tokScore === 0 && entry.enTitleIdx) {
        var etHit = matchTokenInIdx(tok, stem, entry.enTitleIdx);
        var edHit = matchTokenInIdx(tok, stem, entry.enDirectIdx);
        var ebHit = matchTokenInIdx(tok, stem, entry.enBodyIdx);
        if (etHit >= 2) tokScore = 42 + (entry.enTitleIdx.words.indexOf(tok) < 5 ? 4 : 0);
        else if (edHit >= 2) tokScore = 35;
        else if (etHit === 1) tokScore = 28;
        else if (edHit === 1) tokScore = 24;
        else if (ebHit >= 2) tokScore = 14;
      }

      /* Clean module-only canonical tags */
      if (tokScore === 0 && entry.type === 'module' && entry.tagIdx) {
        var mHit = matchTokenInIdx(tok, stem, entry.tagIdx);
        if (mHit >= 2) tokScore = 12;
      }

      /* Damerau-1 typo tolerance across title + direct tags (+ English counterpart), minLen >= 5 */
      if (tokScore === 0 && tok.length >= 5 && LATIN_WORD_RE.test(tok)) {
        var fTitle = fuzzyWordMatches(tok, entry.titleIdx.words);
        var fDirect = fuzzyWordMatches(tok, entry.directIdx.words);
        if (fTitle || fDirect) {
          tokScore = (fTitle ? 24 : 20) + (fTitle && fDirect ? 8 : 0);
        } else if (
          (entry.enTitleIdx && fuzzyWordMatches(tok, entry.enTitleIdx.words)) ||
          (entry.enDirectIdx && fuzzyWordMatches(tok, entry.enDirectIdx.words))
        ) {
          tokScore = 18;
        }
      }

      if (tokScore > 0) {
        score += tokScore;
        matchedContent += 1;
      }
    }

    /* 3. CJK-only contiguous run bigrams (never spans ASCII letters) */
    var cjkHits = 0;
    if (bigrams.length) {
      for (var b = 0; b < bigrams.length; b++) {
        var bg = bigrams[b];
        if (entry.normTitle.indexOf(bg) !== -1) {
          score += 22;
          cjkHits++;
        } else if (entry.normDirectTags && entry.normDirectTags.indexOf(bg) !== -1) {
          score += 18;
          cjkHits++;
        } else if (entry.normBody.indexOf(bg) !== -1) {
          score += 10;
          cjkHits++;
        }
      }
    }

    /* Must match at least one real content term, phrase, or CJK bigram */
    if (!phraseHit && matchedContent === 0 && cjkHits === 0) {
      return 0;
    }

    /* 4. Multi-term content coverage bonus */
    if (effectiveTokens.length > 1 && matchedContent > 0) {
      score += Math.round((matchedContent / effectiveTokens.length) * 32);
      if (matchedContent >= effectiveTokens.length) score += 28;
    } else if (bigrams.length > 1 && cjkHits >= bigrams.length) {
      score += 22;
    }

    /* 5. Direct Q&A & specific concept card preference over broad chapter summaries */
    if (entry.type === 'faq') {
      score += 16;
    } else if (entry.type === 'concept') {
      score += 6;
    } else if (entry.type === 'module' && hasMultiToken && matchedContent < effectiveTokens.length) {
      score = Math.max(1, score - 6);
    }

    return score;
  }

  function querySearchIndex(query) {
    var trimmed = String(query || '').trim();
    if (!trimmed) return [];
    var norm = normalizeSearchText(trimmed);
    var tokens = norm ? norm.split(' ') : [];
    var contentTokens = [];
    for (var t = 0; t < tokens.length; t++) {
      var tk = tokens[t];
      if (tk && !SEARCH_STOP_WORDS[tk]) contentTokens.push(tk);
    }
    var bigrams = hasCJK(norm) ? extractBigrams(norm) : [];

    var scored = [];
    for (var i = 0; i < state.searchIndex.length; i++) {
      var entry = state.searchIndex[i];
      var s = scoreSearchEntry(entry, norm, tokens, contentTokens, bigrams);
      if (s > 0) scored.push({ entry: entry, score: s });
    }
    scored.sort(function (a, b) { return b.score - a.score; });

    /* Deduplicate when both a concept card and an identical-target FAQ score back-to-back?
       Keep top 6 distinct items so users see direct Q&As + exact lesson cards cleanly. */
    return scored.slice(0, 6);
  }

  function renderSearchChrome() {
    var search = state.locale.search || {};
    var input = $('course-search-input');
    var clearBtn = $('searchClearBtn');
    var emptyHint = $('searchEmptyHint');
    var chipsWrap = $('searchQuickChips');

    if (input) {
      input.placeholder = search.placeholder || 'Search lessons or ask anything...';
      input.setAttribute('aria-label', search.placeholder || 'Search this course');
    }
    if (clearBtn) clearBtn.setAttribute('aria-label', search.clearLabel || 'Clear');
    if (emptyHint) emptyHint.textContent = search.emptyHint || '';

    if (chipsWrap) {
      chipsWrap.innerHTML = '';
      var chips = Array.isArray(search.quickChips) ? search.quickChips : [];
      for (var i = 0; i < chips.length; i++) {
        var chip = el('button', 'quick-chip', chips[i]);
        chip.type = 'button';
        chip.setAttribute('data-query', chips[i]);
        chipsWrap.appendChild(chip);
      }
    }
  }

  function renderSearchResultsInto(panel, query, options) {
    var search = state.locale.search || {};
    var opts = options || {};
    var masterUrl = mediaRegistry().getNotebookUrl('NB_MASTER');
    var trimmed = String(query || '').trim();
    if (!panel) return;
    if (!trimmed) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }

    var topMatches = querySearchIndex(trimmed);
    panel.innerHTML = '';

    if (topMatches.length === 0) {
      var emptyWrap = el('div', 'search-empty-state');
      emptyWrap.appendChild(el('p', 'search-empty-state__msg', search.noResults || 'No exact match yet. Ask our live Course Notebook directly!'));
      var recoveryChips = Array.isArray(search.quickChips) ? search.quickChips.slice(0, 4) : [];
      if (recoveryChips.length) {
        var recRow = el('div', 'search-empty-state__chips');
        for (var r = 0; r < recoveryChips.length; r++) {
          var rBtn = el('button', 'quick-chip quick-chip--recovery', recoveryChips[r]);
          rBtn.type = 'button';
          rBtn.setAttribute('data-query', recoveryChips[r]);
          recRow.appendChild(rBtn);
        }
        emptyWrap.appendChild(recRow);
      }
      panel.appendChild(emptyWrap);
    } else {
      var readMoreLabel = search.readMore || 'Read more';
      var showLessLabel = search.showLess || 'Show less';

      for (var j = 0; j < topMatches.length; j++) {
        var m = topMatches[j].entry;
        var card = el('article', 'search-result-card' + (j === 0 ? ' is-top-match' : ''));
        card.setAttribute('data-result-idx', String(j));

        var topRow = el('div', 'search-result-card__top');
        topRow.appendChild(el('span', 'search-result-card__tag mono', m.tag));
        card.appendChild(topRow);

        card.appendChild(el('h3', 'search-result-card__title', m.title));
        var ans = elRich('p', 'search-result-card__answer', m.answer);
        card.appendChild(ans);

        var actions = el('div', 'search-result-card__actions');
        var jumpBtn = el('button', 'search-jump-btn');
        jumpBtn.type = 'button';
        jumpBtn.setAttribute('data-jump-target', m.targetId);
        if (m.audienceIdx >= 0) jumpBtn.setAttribute('data-jump-audience', String(m.audienceIdx));
        if (m.videoIdx >= 0) jumpBtn.setAttribute('data-jump-video', String(m.videoIdx));
        if (m.openDisclosure) jumpBtn.setAttribute('data-open-disclosure', '1');
        if (opts.fromOverlay) jumpBtn.setAttribute('data-from-overlay', '1');
        jumpBtn.appendChild(el('span', '', search.jumpCta || 'Go to lesson'));
        jumpBtn.appendChild(svgIcon('i-arrow-right', 'ico--directional'));
        actions.appendChild(jumpBtn);

        /* Show a clear "Read more" toggle on inline cards #2..#6 when answer is long */
        if (!opts.fromOverlay && j > 0 && stripRichLinks(m.answer).length > 135) {
          (function (cardEl, btnLabelMore, btnLabelLess) {
            var moreBtn = el('button', 'search-more-btn', btnLabelMore);
            moreBtn.type = 'button';
            moreBtn.setAttribute('aria-expanded', 'false');
            moreBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              var expanded = cardEl.classList.toggle('is-expanded');
              moreBtn.textContent = expanded ? btnLabelLess : btnLabelMore;
              moreBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            });
            actions.appendChild(moreBtn);
          })(card, readMoreLabel, showLessLabel);
        }

        card.appendChild(actions);
        card.addEventListener('click', function (ev) {
          if (ev.target.closest('button, a')) return;
          var expanded = this.classList.toggle('is-expanded');
          var mb = this.querySelector('.search-more-btn');
          if (mb) {
            mb.textContent = expanded ? showLessLabel : readMoreLabel;
            mb.setAttribute('aria-expanded', expanded ? 'true' : 'false');
          }
        });
        panel.appendChild(card);
      }
    }

    /* Always include persistent Live Course Notebook footer CTA */
    var foot = el('div', 'search-results__foot');
    foot.appendChild(el('span', 'search-results__foot-copy', search.emptyHint || ''));
    var askLink = el('a', 'btn btn--primary btn--sm');
    askLink.href = masterUrl;
    askLink.target = '_blank';
    askLink.rel = 'noopener noreferrer';
    askLink.appendChild(el('span', '', search.askNotebookCta || 'Ask the Live Course Notebook'));
    askLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
    foot.appendChild(askLink);
    panel.appendChild(foot);

    panel.hidden = false;
  }

  function handleSearchInputKeydown(ev, panel) {
    if (!panel || panel.hidden) return;
    var cards = Array.prototype.slice.call(panel.querySelectorAll('.search-result-card'));
    if (!cards.length) return;
    var curIdx = -1;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].classList.contains('is-kbd-active')) {
        curIdx = i;
        break;
      }
    }
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      var nextIdx = (curIdx + 1) % cards.length;
      for (var d = 0; d < cards.length; d++) cards[d].classList.toggle('is-kbd-active', d === nextIdx);
      cards[nextIdx].scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      var prevIdx = curIdx <= 0 ? (cards.length - 1) : (curIdx - 1);
      for (var u = 0; u < cards.length; u++) cards[u].classList.toggle('is-kbd-active', u === prevIdx);
      cards[prevIdx].scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter') {
      var targetCard = cards[curIdx >= 0 ? curIdx : 0];
      var jBtn = targetCard && targetCard.querySelector('.search-jump-btn');
      if (jBtn) {
        ev.preventDefault();
        jBtn.click();
      }
    }
  }

  function runSearch(query) {
    var box = $('quickSearchBox');
    var clearBtn = $('searchClearBtn');
    var hint = $('searchEmptyHint');
    var panel = $('searchResultsPanel');

    var trimmed = String(query || '').trim();
    if (box) box.classList.toggle('has-query', Boolean(trimmed));
    if (clearBtn) clearBtn.hidden = !trimmed;
    if (hint) hint.hidden = Boolean(trimmed);
    renderSearchResultsInto(panel, query, { fromOverlay: false });
  }

  function runOverlaySearch(query) {
    var modal = $('ask-modal');
    var clearBtn = $('askModalClearBtn');
    var hint = $('askModalHint');
    var panel = $('askModalResults');
    var trimmed = String(query || '').trim();
    if (modal) modal.classList.toggle('has-query', Boolean(trimmed));
    if (clearBtn) clearBtn.hidden = !trimmed;
    if (hint) hint.hidden = Boolean(trimmed);
    renderSearchResultsInto(panel, query, { fromOverlay: true });
  }

  function getCurrentPlaceLabel() {
    var loc = state.locale || {};
    var modules = Array.isArray(loc.modules) ? loc.modules : [];
    for (var i = 0; i < modules.length; i++) {
      var mid = modules[i].id || ('mod-' + i);
      if (mid === state.activeModuleId) {
        var num = modules[i].num || ('0' + i);
        return num + ' · ' + (modules[i].title || '');
      }
    }
    var vidEl = $('videos');
    if (vidEl && vidEl.getBoundingClientRect().top <= window.innerHeight * 0.55) {
      return (loc.nav && loc.nav.links && loc.nav.links.videos) || (loc.videos && loc.videos.eyebrow) || 'Quick Clips';
    }
    if (modules.length) {
      return (modules[0].num || '00') + ' · ' + (modules[0].title || '');
    }
    return '';
  }

  function renderReturnPill() {
    var pill = $('returnPill');
    var txt = $('returnPillText');
    if (!pill || !txt) return;
    if (!state.returnStack.length) {
      pill.hidden = true;
      return;
    }
    var top = state.returnStack[state.returnStack.length - 1];
    var ui = (state.locale && state.locale.ui) || {};
    var prefix = ui.returnPrefix || 'Back to';
    var lbl = String(top.label || '').trim();
    var fullText = !lbl
      ? (ui.returnDefault || 'Back to where you were')
      : (lbl.indexOf(prefix) === 0 ? lbl : (prefix + ' ' + lbl));
    setBidiText(txt, fullText);
    pill.hidden = false;
  }

  function pushReturnPoint(customLabel, customY) {
    var y = typeof customY === 'number' ? customY : (window.scrollY || document.documentElement.scrollTop || 0);
    if (y < 220) return;
    var label = customLabel || getCurrentPlaceLabel();
    var prev = state.returnStack.length ? state.returnStack[state.returnStack.length - 1] : null;
    if (prev && Math.abs(prev.y - y) < 120) return;
    state.returnStack.push({ y: y, label: label });
    if (state.returnStack.length > 6) state.returnStack.shift();
    renderReturnPill();
  }

  function popReturnPoint() {
    if (!state.returnStack.length) return;
    var entry = state.returnStack.pop();
    renderReturnPill();
    var instant = prefersReducedMotion() || document.documentElement.style.scrollBehavior === 'auto';
    window.scrollTo({ top: entry.y, behavior: instant ? 'auto' : 'smooth' });
  }

  function renderAskOverlayChrome() {
    var loc = state.locale || {};
    var search = loc.search || {};
    var ui = loc.ui || {};
    var input = $('askModalInput');
    var clearBtn = $('askModalClearBtn');
    var hint = $('askModalHint');
    var chipsWrap = $('askModalChips');
    var closeBtn = $('askModalClose');

    if (input) {
      input.placeholder = ui.askPlaceholder || search.placeholder || 'Ask anything...';
      input.setAttribute('aria-label', input.placeholder);
    }
    if (clearBtn) {
      var clearLbl = search.clearLabel || 'Clear';
      clearBtn.textContent = clearLbl;
      clearBtn.setAttribute('aria-label', clearLbl);
    }
    if (hint) setBidiText(hint, ui.askHint || 'Get answers without losing your spot. Press Esc anytime to return.');
    if (closeBtn) closeBtn.setAttribute('aria-label', (loc.talkModal && loc.talkModal.closeLabel) || 'Close');

    if (chipsWrap) {
      chipsWrap.innerHTML = '';
      var chips = Array.isArray(search.quickChips) ? search.quickChips : [];
      for (var i = 0; i < chips.length; i++) {
        var chip = el('button', 'quick-chip', chips[i]);
        chip.type = 'button';
        chip.setAttribute('data-query', chips[i]);
        chipsWrap.appendChild(chip);
      }
    }
    renderReturnPill();
  }

  function openAskModal(triggerEl) {
    var modal = $('ask-modal');
    if (!modal) return;
    closeLangMenu(false);
    closeCourseMenu(false);
    state.askOpenedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    state.askOpenedPlace = getCurrentPlaceLabel();
    state.askLastFocusEl = triggerEl || document.activeElement;
    state.askModalOpen = true;
    modal.hidden = false;
    document.body.classList.add('has-modal');
    window.requestAnimationFrame(function () {
      modal.classList.add('is-open');
      var input = $('askModalInput');
      if (input) {
        try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      }
    });
  }

  function closeAskModal() {
    var modal = $('ask-modal');
    if (!modal || modal.hidden) return;
    state.askModalOpen = false;
    modal.classList.remove('is-open');
    if (!state.modalOpen && !state.spotModalOpen) {
      document.body.classList.remove('has-modal');
    }
    window.setTimeout(function () {
      if (!state.askModalOpen) {
        modal.hidden = true;
        /* Reset stale search query on close so reopening starts fresh & calm */
        var input = $('askModalInput');
        if (input && input.value) {
          input.value = '';
          runOverlaySearch('');
        }
      }
    }, 220);
    if (state.askLastFocusEl && typeof state.askLastFocusEl.focus === 'function') {
      state.askLastFocusEl.focus({ preventScroll: true });
    }
    state.askLastFocusEl = null;
  }

  function trapAskModalFocus(ev) {
    if (!state.askModalOpen || ev.key !== 'Tab') return;
    var modal = $('ask-modal');
    if (!modal) return;
    var focusables = modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  /* --------------------------------------------------------------------------
     7. Native Immersive Audio Overview Player (Master + Per-Module)
     -------------------------------------------------------------------------- */
  function formatTime(secs, useRound) {
    if (!isFinite(secs) || secs < 0) return '0:00';
    var total = useRound ? Math.round(secs) : Math.floor(secs);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function isActiveInlineAudioVisible() {
    if (!state.activeAudioId) return false;
    var bars = document.querySelectorAll('.clip-audio-bar[data-audio-bind="' + state.activeAudioId + '"], .audio-card[data-audio-bind="' + state.activeAudioId + '"]');
    var vh = window.innerHeight || 800;
    for (var i = 0; i < bars.length; i++) {
      var r = bars[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.bottom > 64 && r.top < vh - 20) return true;
    }
    return false;
  }

  function updateMiniAudioVisibility() {
    var mini = $('miniAudioBar');
    if (!mini) return;
    var shouldShow = Boolean(state.activeAudioId) && !isActiveInlineAudioVisible();
    mini.hidden = !shouldShow;
    document.body.classList.toggle('has-mini-audio', shouldShow);
  }

  function syncAllAudioUi(playingId, isPlaying) {
    var nodes = document.querySelectorAll('[data-audio-bind]');
    for (var i = 0; i < nodes.length; i++) {
      var aid = nodes[i].getAttribute('data-audio-bind');
      var on = Boolean(isPlaying && aid === playingId);
      nodes[i].classList.toggle('is-playing', on);
      var btn = nodes[i].matches('button') ? nodes[i] : nodes[i].querySelector('button[aria-pressed]');
      if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var mini = $('miniAudioBar');
    if (mini) {
      if (!playingId) {
        mini.hidden = true;
        mini.classList.remove('is-playing');
        document.body.classList.remove('has-mini-audio');
      } else {
        mini.classList.toggle('is-playing', Boolean(isPlaying));
        if ($('miniAudioTitle')) setBidiText($('miniAudioTitle'), state.activeAudioTitle || 'Audio');
        if ($('miniAudioSpeed')) $('miniAudioSpeed').textContent = state.playbackRates[state.activeAudioRateIdx] + 'x';
        updateMiniAudioVisibility();
      }
    }
  }

  function stopSharedAudio() {
    try {
      sharedAudio.pause();
    } catch (e) { /* Ignore */ }
    if (state.activeAudioId && state.audioPlayers[state.activeAudioId]) {
      var prev = state.audioPlayers[state.activeAudioId];
      prev.card.classList.remove('is-playing');
      prev.playBtn.setAttribute('aria-pressed', 'false');
      prev.playBtn.setAttribute('aria-label', (state.locale && state.locale.audio && state.locale.audio.play) || 'Play');
    }
    state.activeAudioId = null;
    state.activeAudioSlot = null;
    state.activeAudioCues = null;
    state.activeAudioLastCue = -1;
    state.activeAudioOnEnded = null;
    syncAllAudioUi(null, false);
  }

  function applyAudioCueToVisual(curTime) {
    if (!state.activeAudioSlot || !Array.isArray(state.activeAudioCues) || !state.activeAudioCues.length) return;
    var cues = state.activeAudioCues;
    var cueIdx = 0;
    for (var i = 0; i < cues.length; i++) {
      if (curTime + 0.08 >= cues[i]) cueIdx = i;
    }
    if (cueIdx !== state.activeAudioLastCue) {
      state.activeAudioLastCue = cueIdx;
      var stageEl = state.activeAudioSlot.querySelector('.gna-stage');
      if (stageEl && window.GN_ANIMATIONS) {
        if (stageEl.getAttribute('data-anim') === 'anim-0-hero-converge' && typeof window.GN_ANIMATIONS.setHeroScene === 'function') {
          window.GN_ANIMATIONS.setHeroScene(stageEl, cueIdx % 4, true);
        } else if (typeof window.GN_ANIMATIONS.setStep === 'function') {
          window.GN_ANIMATIONS.setStep(stageEl, cueIdx, {
            pause: true,
            source: 'audio',
            requestedIndex: cueIdx
          });
        }
      }
    }
  }

  function playSyncedTrack(opts) {
    var media = mediaRegistry();
    var audioId = opts.audioId;
    if (!audioId) return;

    /* Toggle pause if already playing this exact track */
    if (state.activeAudioId === audioId && !sharedAudio.paused && !opts.forceRestart) {
      sharedAudio.pause();
      syncAllAudioUi(audioId, false);
      if (state.audioPlayers[audioId]) {
        state.audioPlayers[audioId].card.classList.remove('is-playing');
        state.audioPlayers[audioId].playBtn.setAttribute('aria-pressed', 'false');
      }
      return;
    }

    /* Resume if paused on same track and not forcing restart */
    if (state.activeAudioId === audioId && sharedAudio.paused && sharedAudio.readyState >= 2 && !opts.forceRestart) {
      if (opts.visualSlot) state.activeAudioSlot = opts.visualSlot;
      if (opts.stepCues) state.activeAudioCues = opts.stepCues;
      if (typeof opts.onEnded === 'function') state.activeAudioOnEnded = opts.onEnded;
      sharedAudio.playbackRate = state.playbackRates[state.activeAudioRateIdx];
      sharedAudio.play().then(function () {
        syncAllAudioUi(audioId, true);
      }).catch(function () { /* Ignore */ });
      return;
    }

    stopSharedAudio();
    var src = media.getAudioUrl(state.lang, audioId);
    if (!src) return;

    var cues = opts.stepCues || (typeof media.getAudioCues === 'function' ? media.getAudioCues(state.lang, audioId) : null);
    var durLabel = opts.durationLabel || (typeof media.getAudioDuration === 'function' ? media.getAudioDuration(state.lang, audioId) : '0:35');

    state.activeAudioId = audioId;
    state.activeAudioSlot = opts.visualSlot || null;
    state.activeAudioCues = Array.isArray(cues) && cues.length ? cues : null;
    state.activeAudioLastCue = -1;
    state.activeAudioTitle = opts.title || 'Immersive Audio';
    state.activeAudioDuration = durLabel || '0:35';
    state.activeAudioOnEnded = typeof opts.onEnded === 'function' ? opts.onEnded : null;

    sharedAudio.src = src;
    sharedAudio.playbackRate = state.playbackRates[state.activeAudioRateIdx];
    var p = sharedAudio.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        if (state.activeAudioId !== audioId) return;
        syncAllAudioUi(audioId, true);
        applyAudioCueToVisual(0);
      }).catch(function () {
        if (state.activeAudioId === audioId) {
          syncAllAudioUi(audioId, false);
        }
      });
    }
  }

  function createClipAudioBar(opts) {
    var media = mediaRegistry();
    var loc = state.locale || {};
    var ui = loc.ui || {};
    var audioStrings = loc.audio || {};
    var audioId = opts.audioId;
    var durLabel = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, audioId)) || opts.duration || '0:35';
    var bar = el('div', 'clip-audio-bar');
    bar.setAttribute('data-audio-bind', audioId);

    var playBtn = el('button', 'clip-audio-bar__play');
    playBtn.type = 'button';
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.setAttribute('aria-label', ui.clipAudioPlay || audioStrings.play || 'Play synced audio');
    playBtn.appendChild(svgIcon('i-play', 'ico--play'));
    playBtn.appendChild(svgIcon('i-pause', 'ico--pause'));

    var info = el('div', 'clip-audio-bar__info');
    var row = el('div', 'clip-audio-bar__row');
    row.appendChild(el('span', 'clip-audio-bar__label', opts.label || ui.clipAudioLabel || 'Synced Immersive Audio'));
    var times = el('span', 'clip-audio-bar__times mono', '0:00 / ' + durLabel);
    row.appendChild(times);

    var range = document.createElement('input');
    range.type = 'range';
    range.className = 'audio-range';
    range.min = '0';
    range.max = '1000';
    range.value = '0';
    range.setAttribute('aria-label', opts.title || 'Synced audio progress');

    info.appendChild(row);
    info.appendChild(range);

    var speedBtn = el('button', 'clip-audio-bar__speed mono', state.playbackRates[state.activeAudioRateIdx] + 'x');
    speedBtn.type = 'button';
    speedBtn.setAttribute('aria-label', (audioStrings.speedLabel || 'Speed') + ' ' + state.playbackRates[state.activeAudioRateIdx] + 'x');

    bar.appendChild(playBtn);
    bar.appendChild(info);
    bar.appendChild(speedBtn);

    bar._timesEl = times;
    bar._rangeEl = range;
    bar._speedBtn = speedBtn;
    bar._durLabel = durLabel;

    playBtn.addEventListener('click', function () {
      playSyncedTrack({
        audioId: audioId,
        title: opts.title || opts.label || 'Immersive Audio',
        durationLabel: durLabel,
        visualSlot: opts.visualSlot || null,
        onEnded: opts.onEnded || null
      });
    });

    speedBtn.addEventListener('click', function () {
      state.activeAudioRateIdx = (state.activeAudioRateIdx + 1) % state.playbackRates.length;
      var rate = state.playbackRates[state.activeAudioRateIdx];
      var allSpds = document.querySelectorAll('.clip-audio-bar__speed, #miniAudioSpeed');
      for (var s = 0; s < allSpds.length; s++) allSpds[s].textContent = rate + 'x';
      if (state.activeAudioId) sharedAudio.playbackRate = rate;
    });

    range.addEventListener('input', function () {
      var pct = Number(range.value) / 10;
      range.style.setProperty('--pct', pct + '%');
      if (state.activeAudioId === audioId && isFinite(sharedAudio.duration) && sharedAudio.duration > 0) {
        sharedAudio.currentTime = (Number(range.value) / 1000) * sharedAudio.duration;
        applyAudioCueToVisual(sharedAudio.currentTime);
      }
    });

    return bar;
  }

  function createAudioCard(opts) {
    var audioStrings = state.locale.audio || {};
    var media = mediaRegistry();
    var isNative = typeof media.isAudioNative === 'function'
      ? media.isAudioNative(state.lang, opts.id)
      : true;
    var card = el('div', 'audio-card' + (opts.isMaster ? ' audio-card--master' : '') + (isNative ? '' : ' audio-card--fallback'));
    card.setAttribute('data-audio-id', opts.id);
    if (!isNative) card.setAttribute('data-audio-fallback', 'en');

    /* Top Meta Bar */
    var head = el('div', 'audio-card__head');
    var eyebrow = el('span', 'audio-card__eyebrow mono');
    eyebrow.appendChild(el('span', 'audio-card__dot'));
    var eyebrowLabel = opts.isMaster
      ? (audioStrings.masterEyebrow || 'Full Course Audio')
      : (audioStrings.sectionEyebrow || 'Listen to this lesson');
    eyebrow.appendChild(el('span', '', eyebrowLabel));
    head.appendChild(eyebrow);

    if (isNative) {
      var badge = el('span', 'audio-card__badge mono');
      var eq = el('span', 'audio-eq');
      eq.setAttribute('aria-hidden', 'true');
      eq.appendChild(document.createElement('i'));
      eq.appendChild(document.createElement('i'));
      eq.appendChild(document.createElement('i'));
      eq.appendChild(document.createElement('i'));
      badge.appendChild(eq);
      badge.appendChild(el('span', '', audioStrings.nativeBadge || 'Native Gemini Notebook Immersive Audio'));
      head.appendChild(badge);
    }
    card.appendChild(head);

    /* Main Row: Play button + Title */
    var mainRow = el('div', 'audio-player__main');
    var playBtn = el('button', 'audio-play-btn');
    playBtn.type = 'button';
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.setAttribute('aria-label', audioStrings.play || 'Play');
    playBtn.appendChild(svgIcon('i-play', 'ico--play'));
    playBtn.appendChild(svgIcon('i-pause', 'ico--pause'));

    var info = el('div', 'audio-player__info');
    info.appendChild(el('p', 'audio-player__title', opts.title || audioStrings.masterTitle || ''));
    if (opts.desc) info.appendChild(el('p', 'audio-player__desc', opts.desc));

    mainRow.appendChild(playBtn);
    mainRow.appendChild(info);
    card.appendChild(mainRow);

    /* Transport Controls: Scrub bar + English Audio Fallback Pill (if fallback) + Speed + Key Points Toggle */
    var controls = el('div', 'audio-player__controls');
    var scrubber = el('div', 'audio-player__scrubber');
    var range = document.createElement('input');
    range.type = 'range';
    range.className = 'audio-range';
    range.min = '0';
    range.max = '1000';
    range.value = '0';
    range.setAttribute('aria-label', opts.title || 'Audio progress');

    var times = el('span', 'audio-player__times mono', '0:00 / ' + (opts.duration || '2:15'));
    scrubber.appendChild(range);
    scrubber.appendChild(times);
    controls.appendChild(scrubber);

    var btns = el('div', 'audio-player__btns');
    if (!isNative) {
      var langPill = el('span', 'audio-lang-pill mono');
      langPill.setAttribute('data-audio-lang-pill', 'en');
      langPill.appendChild(el('span', 'audio-lang-pill__dot'));
      langPill.appendChild(el('span', '', audioStrings.englishAudioPill || 'English audio'));
      btns.appendChild(langPill);
    }

    var rateIdx = 0;
    var speedBtn = el('button', 'audio-pill-btn mono', '1x');
    speedBtn.type = 'button';
    speedBtn.setAttribute('aria-label', (audioStrings.speedLabel || 'Speed') + ' 1x');

    var transcriptBtn = el('button', 'audio-pill-btn', audioStrings.transcriptShow || 'Show key points');
    transcriptBtn.type = 'button';
    transcriptBtn.setAttribute('aria-expanded', 'false');

    btns.appendChild(speedBtn);
    btns.appendChild(transcriptBtn);
    controls.appendChild(btns);
    card.appendChild(controls);

    /* Graceful Status Note (shown cleanly if audio is still syncing/unavailable) */
    var note = el('div', 'audio-player__note');
    note.hidden = true;
    note.appendChild(el('span', '', audioStrings.comingNote || 'Made natively in Gemini Notebook'));
    var noteLink = el('a', 'audio-player__note-link');
    noteLink.href = media.getNotebookUrl(opts.notebookKey || 'NB_MASTER');
    noteLink.target = '_blank';
    noteLink.rel = 'noopener noreferrer';
    noteLink.appendChild(el('span', '', (state.locale.nav && state.locale.nav.openNotebookCta) || 'Open Gemini Notebook'));
    noteLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
    note.appendChild(noteLink);
    card.appendChild(note);

    /* Clean Expandable Key Points Drawer */
    var transcript = el('div', 'audio-player__transcript');
    transcript.hidden = true;
    var paras = Array.isArray(opts.transcript) ? opts.transcript : [];
    if (paras.length > 0) {
      transcript.appendChild(el('p', 'audio-player__drawer-title mono', audioStrings.keyPointsLabel || 'Key points'));
    }
    for (var p = 0; p < paras.length; p++) {
      transcript.appendChild(el('p', '', paras[p]));
    }
    card.appendChild(transcript);

    /* Controller record */
    var record = {
      id: opts.id,
      card: card,
      playBtn: playBtn,
      range: range,
      times: times,
      speedBtn: speedBtn,
      transcriptBtn: transcriptBtn,
      transcript: transcript,
      note: note,
      durationLabel: opts.duration || '2:15',
      rateIdx: rateIdx
    };
    state.audioPlayers[opts.id] = record;

    function toggleTranscript(forceOpen) {
      var willOpen = typeof forceOpen === 'boolean' ? forceOpen : transcript.hidden;
      transcript.hidden = !willOpen;
      transcriptBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      transcriptBtn.textContent = willOpen
        ? (audioStrings.transcriptHide || 'Hide key points')
        : (audioStrings.transcriptShow || 'Show key points');
    }

    function showAudioUnavailableGracefully() {
      stopSharedAudio();
      note.hidden = false;
      if (paras.length > 0) toggleTranscript(true);
    }

    transcriptBtn.addEventListener('click', function () {
      toggleTranscript();
    });

    speedBtn.addEventListener('click', function () {
      record.rateIdx = (record.rateIdx + 1) % state.playbackRates.length;
      var rate = state.playbackRates[record.rateIdx];
      speedBtn.textContent = rate + 'x';
      speedBtn.setAttribute('aria-label', (audioStrings.speedLabel || 'Speed') + ' ' + rate + 'x');
      if (state.activeAudioId === opts.id) {
        sharedAudio.playbackRate = rate;
      }
    });

    range.addEventListener('input', function () {
      var pct = Number(range.value) / 10;
      range.style.setProperty('--pct', pct + '%');
      if (state.activeAudioId === opts.id && isFinite(sharedAudio.duration) && sharedAudio.duration > 0) {
        sharedAudio.currentTime = (Number(range.value) / 1000) * sharedAudio.duration;
      }
    });

    playBtn.addEventListener('click', function () {
      /* If currently playing this track, pause it */
      if (state.activeAudioId === opts.id && !sharedAudio.paused) {
        sharedAudio.pause();
        card.classList.remove('is-playing');
        playBtn.setAttribute('aria-pressed', 'false');
        playBtn.setAttribute('aria-label', audioStrings.play || 'Play');
        return;
      }

      /* If paused on this exact track and already loaded, resume */
      if (state.activeAudioId === opts.id && sharedAudio.paused && sharedAudio.readyState >= 2) {
        sharedAudio.playbackRate = state.playbackRates[record.rateIdx];
        sharedAudio.play().then(function () {
          card.classList.add('is-playing');
          playBtn.setAttribute('aria-pressed', 'true');
          playBtn.setAttribute('aria-label', audioStrings.pause || 'Pause');
        }).catch(showAudioUnavailableGracefully);
        return;
      }

      /* Otherwise switch sharedAudio cleanly to this track */
      stopSharedAudio();
      var src = media.getAudioUrl(state.lang, opts.id);
      if (!src) {
        showAudioUnavailableGracefully();
        return;
      }

      state.activeAudioId = opts.id;
      state.activeAudioTitle = opts.title || 'Full Course Overview';
      state.activeAudioDuration = opts.duration || '1:55';
      note.hidden = true;
      sharedAudio.src = src;
      sharedAudio.playbackRate = state.playbackRates[record.rateIdx];
      var playPromise = sharedAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(function () {
          if (state.activeAudioId !== opts.id) return;
          card.classList.add('is-playing');
          playBtn.setAttribute('aria-pressed', 'true');
          playBtn.setAttribute('aria-label', audioStrings.pause || 'Pause');
          syncAllAudioUi(opts.id, true);
        }).catch(function () {
          if (state.activeAudioId === opts.id) {
            showAudioUnavailableGracefully();
          }
        });
      }
    });

    return card;
  }

  /* Bind sharedAudio lifecycle events once */
  sharedAudio.addEventListener('timeupdate', function () {
    if (!state.activeAudioId) return;
    var dur = isFinite(sharedAudio.duration) && sharedAudio.duration > 0 ? sharedAudio.duration : 0;
    var pct = dur ? (sharedAudio.currentTime / dur) * 100 : 0;
    var timeStr = formatTime(sharedAudio.currentTime) + ' / ' + (dur ? formatTime(dur, true) : (state.activeAudioDuration || '0:35'));

    var rec = state.audioPlayers[state.activeAudioId];
    if (rec) {
      rec.range.value = String(Math.round(pct * 10));
      rec.range.style.setProperty('--pct', pct + '%');
      rec.times.textContent = formatTime(sharedAudio.currentTime) + ' / ' + (dur ? formatTime(dur, true) : rec.durationLabel);
    }

    /* Update any inline clip-audio-bars bound to this track */
    var bars = document.querySelectorAll('.clip-audio-bar[data-audio-bind="' + state.activeAudioId + '"]');
    for (var b = 0; b < bars.length; b++) {
      if (bars[b]._rangeEl) {
        bars[b]._rangeEl.value = String(Math.round(pct * 10));
        bars[b]._rangeEl.style.setProperty('--pct', pct + '%');
      }
      if (bars[b]._timesEl) bars[b]._timesEl.textContent = timeStr;
    }

    /* Update floating mini-player */
    if ($('miniAudioFill')) $('miniAudioFill').style.inlineSize = pct.toFixed(1) + '%';
    if ($('miniAudioTime')) $('miniAudioTime').textContent = timeStr;

    /* Drive paired visual animation step highlights in lockstep! */
    applyAudioCueToVisual(sharedAudio.currentTime);
  });

  sharedAudio.addEventListener('ended', function () {
    var cb = state.activeAudioOnEnded;
    var endedId = state.activeAudioId;
    var rec = endedId && state.audioPlayers[endedId];
    if (rec) {
      rec.range.value = '0';
      rec.range.style.setProperty('--pct', '0%');
    }
    var bars = endedId ? document.querySelectorAll('.clip-audio-bar[data-audio-bind="' + endedId + '"]') : [];
    for (var b = 0; b < bars.length; b++) {
      if (bars[b]._rangeEl) {
        bars[b]._rangeEl.value = '0';
        bars[b]._rangeEl.style.setProperty('--pct', '0%');
      }
      if (bars[b]._timesEl) bars[b]._timesEl.textContent = '0:00 / ' + (bars[b]._durLabel || '0:35');
    }
    stopSharedAudio();
    if (typeof cb === 'function') cb();
  });

  sharedAudio.addEventListener('error', function () {
    var rec = state.activeAudioId && state.audioPlayers[state.activeAudioId];
    stopSharedAudio();
    if (!rec) return;
    rec.note.hidden = false;
    if (rec.transcript.childNodes.length > 0) {
      rec.transcript.hidden = false;
      rec.transcriptBtn.setAttribute('aria-expanded', 'true');
      rec.transcriptBtn.textContent = (state.locale && state.locale.audio && state.locale.audio.transcriptHide) || 'Hide key points';
    }
  });

  function renderMasterAudio() {
    var slot = $('masterAudioSlot');
    if (!slot) return;
    slot.innerHTML = '';

    var loc = state.locale;
    var media = mediaRegistry();
    var audio = loc.audio || {};
    var masterDur = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, 'aud-master')) || audio.masterDuration || '1:55';
    var transcript = Array.isArray(audio.masterTranscript) && audio.masterTranscript.length
      ? audio.masterTranscript
      : (Array.isArray(loc.modules) ? loc.modules.map(function (m) {
          return (m.num ? m.num + ' · ' : '') + (m.title || '') + ': ' + (m.summary || '');
        }) : []);

    var card = createAudioCard({
      id: 'aud-master',
      title: audio.masterTitle || 'Full Course Overview',
      desc: audio.masterDesc || '',
      duration: masterDur,
      transcript: transcript,
      notebookKey: 'NB_MASTER',
      isMaster: true
    });
    card.classList.add('audio-card--compact');
    card.setAttribute('data-audio-bind', 'aud-master');
    slot.appendChild(card);
  }

  /* --------------------------------------------------------------------------
     8. Module 0 Embed (4-Audience Switcher) & Module 5 Embed (4 Playbooks)
     -------------------------------------------------------------------------- */
  function buildAudiencesSection() {
    var loc = state.locale;
    var aud = loc.audiences || {};
    var items = Array.isArray(aud.items) ? aud.items : [];
    if (!items.length) return null;

    if (state.activeAudienceIdx >= items.length) state.activeAudienceIdx = 0;

    var wrap = el('div', 'audiences-block stage-col');
    wrap.id = 'audiences';

    var head = el('header', 'audiences-block__head');
    head.appendChild(el('p', 'eyebrow', aud.eyebrow || ''));
    head.appendChild(el('h3', 'audiences-block__title', aud.title || ''));
    if (aud.subtitle) head.appendChild(elRich('p', 'audiences-block__sub', aud.subtitle));
    wrap.appendChild(head);

    var tablist = el('div', 'audience-tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', aud.title || 'Audience paths');

    var panelHost = el('div', 'audience-panel-host');

    function renderActiveAudience() {
      var active = items[state.activeAudienceIdx] || items[0];
      var tabs = tablist.querySelectorAll('.audience-tab');
      for (var t = 0; t < tabs.length; t++) {
        var on = t === state.activeAudienceIdx;
        tabs[t].classList.toggle('is-active', on);
        tabs[t].setAttribute('aria-selected', on ? 'true' : 'false');
        tabs[t].tabIndex = on ? 0 : -1;
      }

      panelHost.innerHTML = '';
      var panel = el('div', 'audience-panel');
      panel.setAttribute('role', 'tabpanel');

      var mainCol = el('div', 'audience-main');
      mainCol.appendChild(el('h4', 'audience-panel__headline', active.headline || ''));
      mainCol.appendChild(elRich('p', 'audience-panel__pain', active.pain || ''));

      var stepsList = el('ol', 'audience-steps');
      var steps = Array.isArray(active.steps) ? active.steps : [];
      for (var s = 0; s < steps.length; s++) {
        var li = document.createElement('li');
        li.appendChild(el('span', 'audience-steps__num mono', String(s + 1)));
        li.appendChild(elRich('span', '', steps[s]));
        stepsList.appendChild(li);
      }
      mainCol.appendChild(stepsList);
      panel.appendChild(mainCol);

      var sideCol = el('div', 'audience-side');
      var resultBox = el('div', 'audience-result');
      resultBox.appendChild(el('span', 'audience-result__label mono', active.tab || ''));
      resultBox.appendChild(elRich('p', 'audience-result__text', active.result || ''));
      sideCol.appendChild(resultBox);

      if (active.promptExample) {
        var pBox = el('div', 'prompt-box');
        pBox.appendChild(el('p', 'prompt-box__text', '"' + active.promptExample + '"'));
        var pActs = el('div', 'prompt-box__actions');

        var cBtn = el('button', 'copy-btn');
        cBtn.type = 'button';
        cBtn.appendChild(svgIcon('i-copy'));
        cBtn.appendChild(el('span', 'copy-btn__label', (loc.playbooks && loc.playbooks.copyBtn) || 'Copy prompt'));
        cBtn.addEventListener('click', function () {
          copyText(active.promptExample, cBtn);
        });
        pActs.appendChild(cBtn);

        var openLink = el('a', 'link-quiet');
        openLink.href = mediaRegistry().defaultUrl;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.appendChild(el('span', '', (loc.playbooks && loc.playbooks.openBtn) || 'Try in Gemini Notebook'));
        openLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
        pActs.appendChild(openLink);

        pBox.appendChild(pActs);
        sideCol.appendChild(pBox);
      }

      panel.appendChild(sideCol);
      panelHost.appendChild(panel);
    }

    for (var i = 0; i < items.length; i++) {
      (function (idx) {
        var btn = el('button', 'audience-tab' + (idx === state.activeAudienceIdx ? ' is-active' : ''), items[idx].tab || '');
        btn.type = 'button';
        btn.setAttribute('data-audience-idx', String(idx));
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', idx === state.activeAudienceIdx ? 'true' : 'false');
        btn.tabIndex = idx === state.activeAudienceIdx ? 0 : -1;
        btn.addEventListener('click', function () {
          state.activeAudienceIdx = idx;
          renderActiveAudience();
        });
        btn.addEventListener('keydown', function (ev) {
          var isRtl = document.documentElement.getAttribute('dir') === 'rtl';
          var nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
          var prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
          if (ev.key === nextKey) {
            ev.preventDefault();
            state.activeAudienceIdx = (idx + 1) % items.length;
            renderActiveAudience();
            tablist.querySelectorAll('.audience-tab')[state.activeAudienceIdx].focus();
          } else if (ev.key === prevKey) {
            ev.preventDefault();
            state.activeAudienceIdx = (idx - 1 + items.length) % items.length;
            renderActiveAudience();
            tablist.querySelectorAll('.audience-tab')[state.activeAudienceIdx].focus();
          }
        });
        tablist.appendChild(btn);
      })(i);
    }

    wrap.appendChild(tablist);
    wrap.appendChild(panelHost);
    renderActiveAudience();
    return wrap;
  }

  function buildPlaybooksSection() {
    var loc = state.locale;
    var pb = loc.playbooks || {};
    var items = Array.isArray(pb.items) ? pb.items : [];
    if (!items.length) return null;

    var wrap = el('div', 'playbooks-block');
    wrap.id = 'playbooks';

    var head = el('header', 'section-head section-head--compact prose-col');
    head.appendChild(el('p', 'eyebrow', pb.eyebrow || ''));
    head.appendChild(el('h3', 'section-title section-title--sm', pb.title || ''));
    if (pb.subtitle) head.appendChild(elRich('p', 'section-sub', pb.subtitle));
    wrap.appendChild(head);

    var acc = el('div', 'playbooks-accordion');
    var notebookHome = mediaRegistry().defaultUrl;

    for (var i = 0; i < items.length; i++) {
      (function (item) {
        var det = document.createElement('details');
        det.className = 'playbook-item';
        if (item.id) det.id = item.id;

        var sum = document.createElement('summary');
        sum.className = 'playbook-item__summary';
        var sumHead = el('div', 'playbook-item__head');
        sumHead.appendChild(el('span', 'playbook-card__audience mono', item.audience || ''));
        sumHead.appendChild(el('span', 'playbook-item__title', item.title || ''));
        sum.appendChild(sumHead);
        sum.appendChild(svgIcon('i-chev-down', 'playbook-item__chev'));
        det.appendChild(sum);

        var body = el('div', 'playbook-item__body');
        if (item.sourcesNeeded) body.appendChild(elRich('p', 'playbook-card__sources', item.sourcesNeeded));
        body.appendChild(el('p', 'playbook-card__prompt', '"' + (item.prompt || '') + '"'));
        if (item.outputIdea) body.appendChild(elRich('p', 'playbook-card__output', item.outputIdea));

        var acts = el('div', 'playbook-card__actions');
        var copyBtn = el('button', 'copy-btn');
        copyBtn.type = 'button';
        copyBtn.appendChild(svgIcon('i-copy'));
        copyBtn.appendChild(el('span', 'copy-btn__label', pb.copyBtn || 'Copy prompt'));
        copyBtn.addEventListener('click', function () {
          copyText(item.prompt || '', copyBtn);
        });
        acts.appendChild(copyBtn);

        var openLink = el('a', 'link-quiet');
        openLink.href = notebookHome;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.appendChild(el('span', '', pb.openBtn || 'Try in Gemini Notebook'));
        openLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
        acts.appendChild(openLink);

        body.appendChild(acts);
        det.appendChild(body);
        acc.appendChild(det);
      })(items[i]);
    }

    wrap.appendChild(acc);
    return wrap;
  }

  function buildStudioExplorer(studioItems) {
    var loc = state.locale || {};
    var ui = loc.ui || {};
    var media = mediaRegistry();
    var toneVars = {
      blue: 'var(--st-blue)',
      pink: 'var(--st-pink)',
      green: 'var(--st-green)',
      purple: 'var(--st-purple)',
      gold: 'var(--st-gold)',
      teal: 'var(--st-teal)'
    };

    if (state.activeStudioToolIdx >= studioItems.length) state.activeStudioToolIdx = 0;

    var wrap = el('div', 'studio-explorer');
    var rail = el('div', 'studio-explorer__rail');
    rail.setAttribute('role', 'tablist');
    rail.setAttribute('aria-label', ui.studioExplorerEyebrow || 'All 10 Studio tools');

    var stage = el('div', 'studio-explorer__stage');
    stage.setAttribute('role', 'tabpanel');

    function buildToolDemoPreview(item) {
      var box = el('div', 'studio-stage__preview');
      var d = item.demo || {};
      var key = item.key || '';

      if (key === 'flashcards') {
        var flipped = false;
        var cardBtn = el('button', 'st-demo-flashcard');
        cardBtn.type = 'button';
        var tagEl = el('div', 'st-demo-flashcard__tag mono', ui.studioExplorerQuestionTag || 'Front · Question');
        var bodyEl = el('div', 'st-demo-flashcard__body', d.front || item.desc || '');
        var hintEl = el('div', 'st-demo-flashcard__hint', ui.studioExplorerClickFlip || 'Click card to flip');
        cardBtn.appendChild(tagEl);
        cardBtn.appendChild(bodyEl);
        cardBtn.appendChild(hintEl);
        cardBtn.addEventListener('click', function () {
          flipped = !flipped;
          tagEl.textContent = flipped ? (ui.studioExplorerAnswerTag || 'Back · Answer') : (ui.studioExplorerQuestionTag || 'Front · Question');
          bodyEl.textContent = flipped ? (d.back || item.desc || '') : (d.front || item.desc || '');
        });
        box.appendChild(cardBtn);
        var actRow = el('div', 'st-demo-pills');
        var gotBtn = el('button', 'st-demo-pill is-on', ui.studioExplorerGotIt || 'Got it!');
        gotBtn.type = 'button';
        var missBtn = el('button', 'st-demo-pill', ui.studioExplorerMissedIt || 'Missed it!');
        missBtn.type = 'button';
        gotBtn.addEventListener('click', function () { gotBtn.classList.add('is-on'); missBtn.classList.remove('is-on'); });
        missBtn.addEventListener('click', function () { missBtn.classList.add('is-on'); gotBtn.classList.remove('is-on'); });
        actRow.appendChild(gotBtn);
        actRow.appendChild(missBtn);
        box.appendChild(actRow);
        return box;
      }

      if (key === 'quiz' && Array.isArray(d.options) && d.options.length) {
        var qWrap = el('div', 'st-demo-quiz');
        qWrap.appendChild(el('p', 'st-demo-quiz__q', d.question || ''));
        var fb = el('p', 'st-demo-flashcard__hint', '');
        var optBtns = [];
        for (var o = 0; o < d.options.length; o++) {
          (function (oIdx, oTxt) {
            var ob = el('button', 'st-demo-quiz__opt', oTxt);
            ob.type = 'button';
            ob.addEventListener('click', function () {
              for (var k = 0; k < optBtns.length; k++) {
                optBtns[k].classList.remove('is-correct', 'is-wrong');
              }
              if (oIdx === (typeof d.correctIdx === 'number' ? d.correctIdx : 2)) {
                ob.classList.add('is-correct');
                fb.textContent = ui.studioExplorerCorrect || 'Nice! Grounded right in your sources [1].';
              } else {
                ob.classList.add('is-wrong');
                fb.textContent = ui.studioExplorerTryAnother || 'Not quite, try another choice.';
              }
            });
            optBtns.push(ob);
            qWrap.appendChild(ob);
          })(o, d.options[o]);
        }
        qWrap.appendChild(fb);
        box.appendChild(qWrap);
        return box;
      }

      if (key === 'sites' && Array.isArray(d.tasks)) {
        if (d.title) box.appendChild(el('p', 'st-demo-quiz__q', d.title));
        for (var ti = 0; ti < d.tasks.length; ti++) {
          (function (tIdx, tTxt) {
            var rowBtn = el('button', 'st-demo-check-row' + (tIdx === 0 ? ' is-done' : ''));
            rowBtn.type = 'button';
            var cb = el('span', 'st-demo-check-box', tIdx === 0 ? '✓' : '');
            rowBtn.appendChild(cb);
            rowBtn.appendChild(el('span', '', tTxt));
            rowBtn.addEventListener('click', function () {
              var on = rowBtn.classList.toggle('is-done');
              cb.textContent = on ? '✓' : '';
            });
            box.appendChild(rowBtn);
          })(ti, d.tasks[ti]);
        }
        return box;
      }

      if (key === 'audio') {
        var fmts = Array.isArray(d.formats) ? d.formats : ['Deep Dive', 'Brief', 'Immersive BETA'];
        var waveSets = [
          [12, 22, 16, 26, 20, 14, 24, 18, 28, 16, 20, 24, 14, 18, 26, 12, 20, 22, 16, 14, 24, 18, 22, 16, 20, 14, 24, 18, 16, 12],
          [8, 14, 18, 12, 16, 10, 18, 14, 20, 12, 16, 14, 10, 16, 18, 12, 14, 16, 12, 10, 16, 14, 18, 12, 14, 10, 16, 14, 12, 8],
          [10, 18, 28, 14, 30, 22, 12, 26, 32, 16, 24, 28, 14, 22, 30, 12, 20, 26, 16, 12, 24, 30, 15, 26, 18, 28, 14, 22, 16, 10]
        ];
        var pills = el('div', 'st-demo-pills');
        var wave = el('div', 'st-demo-wave');
        var metaNote = el('p', 'st-demo-flashcard__hint', '');
        function renderAudioFmt(fi) {
          wave.innerHTML = '';
          var hs = waveSets[fi % waveSets.length];
          for (var w = 0; w < hs.length; w++) {
            var barI = document.createElement('i');
            barI.style.blockSize = hs[w] + 'px';
            barI.style.animationDelay = (w * 0.07).toFixed(2) + 's';
            wave.appendChild(barI);
          }
          var fmtLabel = fmts[fi] || fmts[2] || '';
          metaNote.textContent = fmtLabel + (d.trackTitle ? ' · ' + d.trackTitle : '');
        }
        var pBtns = [];
        for (var f = 0; f < fmts.length; f++) {
          (function (fi, fTxt) {
            var pb = el('button', 'st-demo-pill' + (fi === 2 ? ' is-on' : ''), fTxt);
            pb.type = 'button';
            pb.addEventListener('click', function () {
              for (var k = 0; k < pBtns.length; k++) pBtns[k].classList.remove('is-on');
              pb.classList.add('is-on');
              renderAudioFmt(fi);
            });
            pBtns.push(pb);
            pills.appendChild(pb);
          })(f, fmts[f]);
        }
        renderAudioFmt(Math.min(2, fmts.length - 1));
        box.appendChild(pills);
        box.appendChild(wave);
        box.appendChild(metaNote);
        return box;
      }

      if (key === 'comics' && Array.isArray(d.panels)) {
        var cStyles = Array.isArray(d.styles) ? d.styles : ['Default', 'Watercolor', 'Kawaii', 'Fantasy'];
        var sp = el('div', 'st-demo-pills');
        var pGrid = el('div', 'st-demo-panels');
        pGrid.setAttribute('data-theme', '1');
        var sBtns = [];
        for (var cs = 0; cs < cStyles.length; cs++) {
          (function (ci, cTxt) {
            var b = el('button', 'st-demo-pill' + (ci === 1 ? ' is-on' : ''), cTxt);
            b.type = 'button';
            b.addEventListener('click', function () {
              for (var k = 0; k < sBtns.length; k++) sBtns[k].classList.remove('is-on');
              b.classList.add('is-on');
              pGrid.setAttribute('data-theme', String(ci));
            });
            sBtns.push(b);
            sp.appendChild(b);
          })(cs, cStyles[cs]);
        }
        box.appendChild(sp);
        for (var cp = 0; cp < d.panels.length; cp++) {
          var pan = el('div', 'st-demo-panel');
          pan.appendChild(el('span', 'st-demo-panel__kicker mono', '0' + (cp + 1)));
          pan.appendChild(el('span', 'st-demo-panel__txt', d.panels[cp]));
          pGrid.appendChild(pan);
        }
        box.appendChild(pGrid);
        return box;
      }

      if (key === 'mindmap' && Array.isArray(d.branches)) {
        var mm = el('div', 'st-mindmap');
        mm.appendChild(el('div', 'st-mindmap__root', d.root || item.name || 'Main Topic'));
        var brCol = el('div', 'st-mindmap__branches');
        var brBtns = [];
        var brDetail = el('p', 'st-demo-flashcard__hint', '');
        function setMindBranch(mIdx, bTxt) {
          for (var k = 0; k < brBtns.length; k++) brBtns[k].classList.toggle('is-on', k === mIdx);
          setBidiText(brDetail, bTxt + ' → [1]');
        }
        for (var mb = 0; mb < d.branches.length; mb++) {
          (function (bi, bTxt) {
            var bb = el('button', 'st-mindmap__branch' + (bi === 0 ? ' is-on' : ''));
            bb.type = 'button';
            bb.appendChild(el('span', '', bTxt));
            bb.appendChild(el('span', 'mono', '→'));
            bb.addEventListener('click', function () {
              setMindBranch(bi, bTxt);
            });
            brBtns.push(bb);
            brCol.appendChild(bb);
          })(mb, d.branches[mb]);
        }
        mm.appendChild(brCol);
        box.appendChild(mm);
        if (d.branches.length) {
          setMindBranch(0, d.branches[0]);
          box.appendChild(brDetail);
        }
        return box;
      }

      if (key === 'slides') {
        var revised = false;
        var sTag = el('span', 'st-demo-flashcard__tag mono', d.slideTag || '');
        var sTitle = el('p', 'st-demo-quiz__q', d.slideTitle || '');
        var revLbl = (loc.animations && loc.animations.anim6b && loc.animations.anim6b.reviseBtn) || 'Revise';
        var updLbl = (loc.animations && loc.animations.anim6b && loc.animations.anim6b.updated) || '✓';
        var revBtn = el('button', 'st-demo-pill is-on', revLbl + ' · "' + (d.reviseNote || '') + '"');
        revBtn.type = 'button';
        var sPanels = el('div', 'st-demo-panels');
        sPanels.setAttribute('data-theme', '0');
        function renderSlideState() {
          sPanels.innerHTML = '';
          sPanels.setAttribute('data-theme', revised ? '1' : '0');
          var cnt = revised ? 3 : 2;
          for (var si = 0; si < cnt; si++) {
            var isNewSlide = revised && si === cnt - 1;
            var sc = el('div', 'st-demo-panel');
            sc.appendChild(el('span', 'st-demo-panel__kicker mono', isNewSlide ? ('✓ 0' + (si + 1)) : ('0' + (si + 1))));
            sc.appendChild(el('span', 'st-demo-panel__txt', isNewSlide ? updLbl : (d.slideTitle || '')));
            sPanels.appendChild(sc);
          }
        }
        revBtn.addEventListener('click', function () {
          revised = !revised;
          renderSlideState();
        });
        renderSlideState();
        box.appendChild(sTag);
        box.appendChild(sTitle);
        box.appendChild(sPanels);
        box.appendChild(revBtn);
        return box;
      }

      if (key === 'reports') {
        if (d.tag) box.appendChild(el('span', 'st-demo-flashcard__tag mono', d.tag));
        if (d.heading) box.appendChild(el('p', 'st-demo-quiz__q', d.heading));
        var rActs = Array.isArray(d.actions) ? d.actions : [];
        var rPills = el('div', 'st-demo-pills');
        var embedBox = el('div', 'st-report-embed');
        var rBtns = [];
        function renderReportEmbed(ri) {
          embedBox.innerHTML = '';
          var bars = el('div', 'st-report-bars');
          var bhs = ri === 0 ? [10, 18, 24, 14, 20] : (ri === 1 ? [8, 14, 22, 18, 24] : [16, 16, 16, 16, 16]);
          for (var bh = 0; bh < bhs.length; bh++) {
            var bi = document.createElement('i');
            bi.style.blockSize = bhs[bh] + 'px';
            bars.appendChild(bi);
          }
          embedBox.appendChild(bars);
          embedBox.appendChild(el('span', '', rActs[ri] || ''));
        }
        for (var ra = 0; ra < rActs.length; ra++) {
          (function (ri, rTxt) {
            var rb = el('button', 'st-demo-pill' + (ri === 0 ? ' is-on' : ''), rTxt);
            rb.type = 'button';
            rb.addEventListener('click', function () {
              for (var k = 0; k < rBtns.length; k++) rBtns[k].classList.remove('is-on');
              rb.classList.add('is-on');
              renderReportEmbed(ri);
            });
            rBtns.push(rb);
            rPills.appendChild(rb);
          })(ra, rActs[ra]);
        }
        renderReportEmbed(0);
        box.appendChild(rPills);
        box.appendChild(embedBox);
        return box;
      }

      /* Interactive switcher + styled 3-panel visual preview for Video & Infographic */
      var pillsArr = d.styles || d.levels || [];
      var panelItems = d.frames || d.blocks || [];
      var g3 = el('div', 'st-demo-panels');
      g3.setAttribute('data-theme', '0');
      if (pillsArr.length) {
        var rowP = el('div', 'st-demo-pills');
        var vBtns = [];
        for (var pi = 0; pi < pillsArr.length; pi++) {
          (function (pIdx, pTxt) {
            var vb = el('button', 'st-demo-pill' + (pIdx === 0 ? ' is-on' : ''), pTxt);
            vb.type = 'button';
            vb.addEventListener('click', function () {
              for (var k = 0; k < vBtns.length; k++) vBtns[k].classList.remove('is-on');
              vb.classList.add('is-on');
              g3.setAttribute('data-theme', String(pIdx));
            });
            vBtns.push(vb);
            rowP.appendChild(vb);
          })(pi, pillsArr[pi]);
        }
        box.appendChild(rowP);
      }
      if (panelItems.length) {
        for (var gi = 0; gi < panelItems.length; gi++) {
          var card = el('div', 'st-demo-panel');
          card.appendChild(el('span', 'st-demo-panel__kicker mono', '0' + (gi + 1)));
          card.appendChild(el('span', 'st-demo-panel__txt', panelItems[gi]));
          g3.appendChild(card);
        }
        box.appendChild(g3);
      }
      return box;
    }

    function renderActiveTool() {
      var item = studioItems[state.activeStudioToolIdx] || studioItems[0];
      var btns = rail.querySelectorAll('.studio-tool-btn');
      for (var b = 0; b < btns.length; b++) {
        var on = b === state.activeStudioToolIdx;
        btns[b].classList.toggle('is-active', on);
        btns[b].setAttribute('aria-selected', on ? 'true' : 'false');
      }

      stage.innerHTML = '';

      var top = el('div', 'studio-stage__top');
      var tw = el('div', 'studio-stage__title-wrap');
      var dot = el('span', 'studio-tool-btn__dot');
      dot.style.setProperty('--tile-tint', toneVars[item.tone] || 'var(--st-blue)');
      tw.appendChild(dot);
      tw.appendChild(el('h4', 'studio-stage__title', item.name || ''));
      if (item.badge) tw.appendChild(el('span', 'studio-stage__badge mono', item.badge));
      top.appendChild(tw);
      if (item.spotKey && NB_SPOT_CONFIGS[item.spotKey]) {
        top.appendChild(createShowInNotebookBtn(item.spotKey));
      }
      stage.appendChild(top);

      stage.appendChild(buildToolDemoPreview(item));

      if (item.desc) stage.appendChild(elRich('p', 'studio-stage__desc', item.desc));
      if (item.bestFor) {
        var bf = el('p', 'studio-stage__desc');
        bf.appendChild(el('strong', '', (ui.studioExplorerBestFor || 'Best when:') + ' '));
        appendRichText(bf, item.bestFor);
        stage.appendChild(bf);
      }

      if (Array.isArray(item.chips) && item.chips.length) {
        var chipsRow = el('div', 'studio-stage__chips');
        for (var c = 0; c < item.chips.length; c++) {
          chipsRow.appendChild(el('span', 'studio-stage__chip', item.chips[c]));
        }
        stage.appendChild(chipsRow);
      }

      if (item.prompt) {
        var pBox = el('div', 'studio-stage__prompt');
        pBox.appendChild(el('span', 'studio-stage__prompt-text', '"' + item.prompt + '"'));
        var cBtn = el('button', 'copy-btn');
        cBtn.type = 'button';
        cBtn.appendChild(svgIcon('i-copy'));
        cBtn.appendChild(el('span', 'copy-btn__label', (loc.playbooks && loc.playbooks.copyBtn) || 'Copy prompt'));
        cBtn.addEventListener('click', function () {
          copyText(item.prompt, cBtn);
        });
        pBox.appendChild(cBtn);
        stage.appendChild(pBox);
      }

      var acts = el('div', 'studio-stage__actions');
      var openNb = el('a', 'link-quiet');
      openNb.href = media.getNotebookUrl('NB_MOD_3');
      openNb.target = '_blank';
      openNb.rel = 'noopener noreferrer';
      openNb.appendChild(el('span', '', (loc.playbooks && loc.playbooks.openBtn) || 'Try in Gemini Notebook'));
      openNb.appendChild(svgIcon('i-arrow', 'ico--arrow'));
      acts.appendChild(openNb);
      stage.appendChild(acts);
    }

    for (var i = 0; i < studioItems.length; i++) {
      (function (idx, stItem) {
        var btn = el('button', 'studio-tool-btn' + (idx === state.activeStudioToolIdx ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', idx === state.activeStudioToolIdx ? 'true' : 'false');
        var dot = el('span', 'studio-tool-btn__dot');
        dot.style.setProperty('--tile-tint', toneVars[stItem.tone] || 'var(--st-blue)');
        btn.appendChild(dot);
        btn.appendChild(el('span', '', stItem.name || ''));
        btn.addEventListener('click', function () {
          state.activeStudioToolIdx = idx;
          renderActiveTool();
        });
        rail.appendChild(btn);
      })(i, studioItems[i]);
    }

    wrap.appendChild(rail);
    wrap.appendChild(stage);
    renderActiveTool();
    return wrap;
  }

  /* --------------------------------------------------------------------------
     8B. Optional Living-Guide "What's New" Strip & Capability Matrix
     -------------------------------------------------------------------------- */
  function renderWhatsNewSection() {
    var existing = $('whats-new');
    var loc = state.locale || {};
    var wn = loc.whatsNew;
    var items = wn && Array.isArray(wn.items || wn.cards) ? (wn.items || wn.cards) : [];

    if (!wn || !items.length) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      return;
    }

    var searchSec = $('search');
    if (!searchSec || !searchSec.parentNode) return;

    var sec = existing;
    if (!sec) {
      sec = el('section', 'whatsnew-section');
      sec.id = 'whats-new';
      sec.setAttribute('aria-labelledby', 'whatsNewTitle');
      searchSec.parentNode.insertBefore(sec, searchSec);
    }
    sec.innerHTML = '';

    var inner = el('div', 'stage-col');

    var head = el('header', 'whatsnew-head');
    var headLeft = el('div', 'whatsnew-head__copy');
    var metaRow = el('div', 'whatsnew-head__meta');
    if (wn.eyebrow) metaRow.appendChild(el('p', 'eyebrow eyebrow--start', wn.eyebrow));
    if (wn.updatedBadge) {
      var upd = el('span', 'whatsnew-updated mono');
      upd.appendChild(el('span', 'whatsnew-updated__dot'));
      upd.appendChild(el('span', '', wn.updatedBadge));
      metaRow.appendChild(upd);
    }
    headLeft.appendChild(metaRow);

    var h2 = el('h2', 'section-title section-title--sm section-title--start', wn.title || "What's New in Gemini Notebook");
    h2.id = 'whatsNewTitle';
    headLeft.appendChild(h2);
    if (wn.subtitle) headLeft.appendChild(elRich('p', 'whatsnew-head__sub', wn.subtitle));
    head.appendChild(headLeft);
    inner.appendChild(head);

    var wnFallbackVisuals = [
      'wn-immersive-audio',
      'wn-sites',
      'wn-comics',
      'wn-reports',
      'wn-agent-computer',
      'wn-toggles-books'
    ];
    var strip = el('div', 'whatsnew-strip');
    for (var i = 0; i < items.length; i++) {
      (function (item, idx) {
        var href = item.href || (item.moduleId ? ('#' + item.moduleId) : mediaRegistry().defaultUrl);
        var isHash = href.charAt(0) === '#';
        var card = el('a', 'whatsnew-card');
        card.href = href;
        if (!isHash) {
          card.target = '_blank';
          card.rel = 'noopener noreferrer';
        } else {
          card.addEventListener('click', function (ev) {
            ev.preventDefault();
            scrollToTarget(href.slice(1));
          });
        }

        var visualKey = item.visual || wnFallbackVisuals[idx] || 'wn-immersive-audio';
        var media = el('div', 'whatsnew-card__media');
        media.appendChild(buildFeatureVisual(visualKey));
        var badgeText = String(item.badge || 'NEW');
        var isBeta = /beta|pro|ultra/i.test(badgeText);
        media.appendChild(el('span', 'whatsnew-badge mono' + (isBeta ? ' whatsnew-badge--gold' : ''), badgeText));
        card.appendChild(media);

        var body = el('div', 'whatsnew-card__body');
        body.appendChild(el('h3', 'whatsnew-card__title', item.title || ''));
        body.appendChild(elRich('p', 'whatsnew-card__desc', item.desc || ''));

        var foot = el('span', 'whatsnew-card__link');
        foot.appendChild(el('span', '', item.linkLabel || (isHash ? ((loc.search && loc.search.jumpCta) || 'Go to lesson') : ((loc.nav && loc.nav.openNotebookCta) || 'Open Gemini Notebook'))));
        foot.appendChild(svgIcon(isHash ? 'i-arrow-right' : 'i-arrow', isHash ? 'ico--directional' : 'ico--arrow'));
        body.appendChild(foot);
        card.appendChild(body);

        strip.appendChild(card);
      })(items[i], i);
    }

    inner.appendChild(strip);
    sec.appendChild(inner);
  }

  /* --------------------------------------------------------------------------
     8C. Interactive "Show in Notebook" Annotated Real-Screenshot Lightbox
         (10 Privacy-Cleaned 1440x900 Live notebook.google.com Dark Mode Shots
          · 100% Localized via loc.showInNotebook.spots · 1-Tap Zoom on Mobile!)
     -------------------------------------------------------------------------- */
  var ANIM_TO_SPOT_KEY = {
    'anim-0b-how-it-works': 'threePanes',
    'anim-1b-first-notebook': 'createNew',
    'anim-1-workspace-map': 'threePanes',
    'anim-2-add-sources': 'addSources',
    'anim-3-checkbox-spotlight': 'checkboxes',
    'anim-4-citations': 'citations',
    'anim-5-save-note': 'saveNote',
    'anim-6-studio-formats': 'studioGrid',
    'anim-6b-slide-revise': 'slideDeck',
    'anim-9-golden-share': 'share',
    'anim-10-power-agent': 'connectedApps',
    'anim-11-connectors-pro': 'settings'
  };

  var NB_SPOT_CONFIGS = {
    "createNew": {
      "title": "Create a notebook & add your first sources",
      "views": [
        {
          "tab": "Workspace",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click + Create notebook in the top bar, then add your files into Sources on the left.",
          "boxes": [
            {
              "rect": [
                65.5,
                1.6,
                10.0,
                3.8
              ],
              "label": "1. + Create notebook",
              "lp": [
                935,
                134
              ]
            },
            {
              "rect": [
                0.8,
                7.1,
                24.6,
                91.5
              ],
              "label": "2. Add sources on left",
              "lp": [
                618,
                158
              ]
            }
          ]
        }
      ]
    },
    "threePanes": {
      "title": "Three panes: Sources, Chat, and Studio",
      "views": [
        {
          "tab": "3-Pane Layout",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Every notebook keeps Sources on the left, Chat in the center, and Studio on the right.",
          "boxes": [
            {
              "rect": [
                0.8,
                7.1,
                24.6,
                91.5
              ],
              "label": "1 · Sources (Left)",
              "lp": [
                189,
                540
              ],
              "noArrow": true
            },
            {
              "rect": [
                26.0,
                7.1,
                47.9,
                91.5
              ],
              "label": "2 · Chat (Center)",
              "lp": [
                718,
                136
              ],
              "noArrow": true
            },
            {
              "rect": [
                74.6,
                7.1,
                24.6,
                91.5
              ],
              "label": "3 · Studio (Right)",
              "lp": [
                1251,
                96
              ],
              "noArrow": true
            }
          ]
        }
      ]
    },
    "addSources": {
      "title": "Add files, Websites, Drive, Play Books & Research",
      "views": [
        {
          "tab": "Add Sources",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Run Fast or Deep Research at the top, or pick Upload files, Websites (links & YouTube), Play Books, Drive, and Textbooks.",
          "boxes": [
            {
              "rect": [
                27.1,
                34.3,
                45.8,
                10.8
              ],
              "label": "Fast / Deep Research",
              "lp": [
                720,
                156
              ]
            },
            {
              "rect": [
                31.1,
                46.9,
                37.8,
                10.5
              ],
              "label": "Upload, Websites, Play Books, Drive",
              "lp": [
                720,
                756
              ]
            }
          ]
        }
      ]
    },
    "checkboxes": {
      "title": "Use checkboxes to pick active sources",
      "views": [
        {
          "tab": "Checkboxes",
          "img": "assets/nb_real/03_checkboxes.webp",
          "caption": "Uncheck any source on the left to skip it for now, and watch the live source count update below Chat.",
          "boxes": [
            {
              "rect": [
                21.9,
                30.0,
                2.5,
                12.2
              ],
              "label": "Uncheck any file to skip it",
              "lp": [
                190,
                495
              ]
            },
            {
              "rect": [
                62.5,
                90.1,
                5.6,
                3.6
              ],
              "label": "Live checked count",
              "lp": [
                945,
                616
              ]
            }
          ]
        }
      ]
    },
    "citations": {
      "title": "Tap [1] quotes & expand Thoughts",
      "views": [
        {
          "tab": "Quotes & Thoughts",
          "img": "assets/nb_real/05_chat_citation_save.webp",
          "caption": "Tap any numbered quote badge to jump to the matching line in Sources, or expand Thoughts above the reply.",
          "boxes": [
            {
              "rect": [
                50.0,
                29.8,
                2.2,
                3.6
              ],
              "label": "Tap [1] to jump to quote",
              "lp": [
                830,
                412
              ]
            },
            {
              "rect": [
                29.6,
                22.2,
                8.3,
                3.6
              ],
              "label": "Expandable Thoughts",
              "lp": [
                740,
                216
              ]
            }
          ]
        }
      ]
    },
    "saveNote": {
      "title": "Save your best answers to Studio",
      "views": [
        {
          "tab": "Save to Note",
          "img": "assets/nb_real/05_chat_citation_save.webp",
          "caption": "Click Save to note right underneath any helpful reply to pin it into Studio.",
          "boxes": [
            {
              "rect": [
                29.2,
                42.8,
                8.8,
                3.7
              ],
              "label": "Pin reply to Studio",
              "lp": [
                190,
                480
              ]
            }
          ]
        },
        {
          "tab": "Configure Chat",
          "img": "assets/nb_real/10_configure_chat.webp",
          "caption": "Open More options (⋮) beside Share, then click Configure Chat to pick Learning Guide, Custom style, or Shorter or Longer replies.",
          "boxes": [
            {
              "rect": [
                21.8,
                40.2,
                23.7,
                5.3
              ],
              "label": "Default, Learning Guide, Custom",
              "lp": [
                870,
                386
              ]
            },
            {
              "rect": [
                21.8,
                66.3,
                20.4,
                5.2
              ],
              "label": "Default, Longer, Shorter",
              "lp": [
                825,
                620
              ]
            }
          ]
        }
      ]
    },
    "configureChat": {
      "title": "Configure Chat & Reply Style (⋮)",
      "views": [
        {
          "tab": "More options (⋮)",
          "img": "assets/nb_real/11_more_menu.webp",
          "caption": "Click More options (⋮) beside Share, then click Configure Chat to change how Chat answers.",
          "boxes": [
            {
              "rect": [
                82.6,
                1.5,
                2.3,
                4.0
              ],
              "label": "1. Click More options (⋮)",
              "lp": [
                765,
                84
              ]
            },
            {
              "rect": [
                68.8,
                6.4,
                16.3,
                3.8
              ],
              "label": "2. Click Configure Chat",
              "lp": [
                765,
                156
              ]
            }
          ]
        },
        {
          "tab": "Configure Chat",
          "img": "assets/nb_real/10_configure_chat.webp",
          "caption": "Choose Learning Guide for step-by-step tutoring, add Custom style instructions, or pick Shorter or Longer replies.",
          "boxes": [
            {
              "rect": [
                21.8,
                40.2,
                23.7,
                5.3
              ],
              "label": "Default, Learning Guide, Custom",
              "lp": [
                870,
                386
              ]
            },
            {
              "rect": [
                21.8,
                66.3,
                20.4,
                5.2
              ],
              "label": "Default, Longer, Shorter",
              "lp": [
                825,
                620
              ]
            }
          ]
        }
      ]
    },
    "moreMenu": {
      "title": "Covers, 7-day Stats & Remove Watermarks",
      "views": [
        {
          "tab": "Covers & Stats (⋮)",
          "img": "assets/nb_real/11_more_menu.webp",
          "caption": "Open More options (⋮) beside Share, then pick Customize notebook for a cover or Analytics for 7-day visitor stats.",
          "boxes": [
            {
              "rect": [
                68.8,
                10.6,
                16.3,
                3.8
              ],
              "label": "Customize notebook (Cover)",
              "lp": [
                765,
                98
              ]
            },
            {
              "rect": [
                68.8,
                18.7,
                16.3,
                3.8
              ],
              "label": "Analytics (7-day stats)",
              "lp": [
                765,
                160
              ]
            }
          ]
        },
        {
          "tab": "Remove Watermarks",
          "img": "assets/nb_real/09_settings_menu.webp",
          "caption": "Open Settings (gear icon, top right) to switch Remove watermarks on for Pro and Ultra plans.",
          "boxes": [
            {
              "rect": [
                70.8,
                18.6,
                17.3,
                3.8
              ],
              "label": "Remove watermarks toggle",
              "lp": [
                760,
                152
              ]
            }
          ]
        }
      ]
    },
    "studioGrid": {
      "title": "All 10 Studio tools & Immersive Audio",
      "views": [
        {
          "tab": "Studio Tools",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "All 10 Studio tools live in the right pane and build from your checked sources.",
          "boxes": [
            {
              "rect": [
                75.0,
                11.8,
                22.8,
                30.8
              ],
              "label": "All 10 Studio tools (Right pane)",
              "lp": [
                795,
                148
              ]
            }
          ]
        },
        {
          "tab": "Immersive Audio & Generate later",
          "img": "assets/nb_real/07_audio_customize.webp",
          "caption": "Choose Deep Dive, Brief, or Immersive BETA in 80+ languages, pick Length & Focus, or use Generate later.",
          "boxes": [
            {
              "rect": [
                60.3,
                25.9,
                18.8,
                14.0
              ],
              "label": "Immersive BETA",
              "lp": [
                940,
                152
              ]
            },
            {
              "rect": [
                20.8,
                45.4,
                6.9,
                4.3
              ],
              "label": "80+ languages",
              "lp": [
                152,
                428
              ]
            },
            {
              "rect": [
                61.4,
                81.6,
                8.6,
                4.8
              ],
              "label": "Generate later",
              "lp": [
                946,
                666
              ]
            }
          ]
        }
      ]
    },
    "audioCustomize": {
      "aliasOf": "studioGrid",
      "initialTab": 1
    },
    "slideDeck": {
      "title": "Build & revise Slide Decks in Studio",
      "views": [
        {
          "tab": "Slide Deck",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Tap Slide Deck in Studio to review outline notes, edit any slide with a quick note, or start a slideshow.",
          "boxes": [
            {
              "rect": [
                86.7,
                12.1,
                11.0,
                5.3
              ],
              "label": "Slide Deck (Outline + Revise)",
              "lp": [
                855,
                84
              ]
            }
          ]
        }
      ]
    },
    "share": {
      "title": "Share a notebook safely",
      "views": [
        {
          "tab": "Share Dialog",
          "img": "assets/nb_real/08_share_dialog.webp",
          "caption": "Choose Viewer or Anyone with a link, turn on Allow copies, or copy a direct link to Chat view.",
          "boxes": [
            {
              "rect": [
                30.2,
                51.0,
                31.0,
                8.2
              ],
              "label": "Viewer / Anyone with link",
              "lp": [
                200,
                496
              ]
            },
            {
              "rect": [
                30.2,
                61.6,
                39.0,
                9.1
              ],
              "label": "Allow copies",
              "lp": [
                1205,
                596
              ]
            },
            {
              "rect": [
                30.8,
                73.3,
                12.0,
                4.9
              ],
              "label": "Copy link / Chat view",
              "lp": [
                530,
                810
              ]
            }
          ]
        }
      ]
    },
    "connectedApps": {
      "title": "Switch live Web & Google Drive ON/OFF in Chat",
      "views": [
        {
          "tab": "Connected Apps Toggle",
          "img": "assets/nb_real/04_connected_apps_web_toggle.webp",
          "caption": "Click the sliders icon on the bottom-left of the Chat box to toggle live Web and Google Drive ON or OFF.",
          "boxes": [
            {
              "rect": [
                29.1,
                89.7,
                2.6,
                4.2
              ],
              "label": "1. Click sliders icon here",
              "lp": [
                195,
                826
              ]
            },
            {
              "rect": [
                28.7,
                71.1,
                19.6,
                18.5
              ],
              "label": "2. Toggle Web & Drive ON/OFF",
              "lp": [
                895,
                620
              ]
            }
          ]
        }
      ]
    },
    "settings": {
      "title": "Gemini App (Task Mode), Connected Apps, Play Books & Settings",
      "views": [
        {
          "tab": "Gemini App (Task mode)",
          "isGeminiApp": true,
          "img": "assets/nb_real/11_gemini_app_task_mode.webp",
          "caption": "Open gemini.google.com, switch to Task mode, and type @GeminiNotebook to pull in your research notebooks.",
          "boxes": [
            {
              "rect": [
                26.0,
                53.8,
                52.0,
                13.0
              ],
              "label": "1. Type @GeminiNotebook",
              "lp": [
                720,
                420
              ]
            },
            {
              "rect": [
                47.4,
                68.2,
                9.2,
                5.4
              ],
              "label": "2. Switch to Task mode",
              "lp": [
                748,
                765
              ]
            }
          ]
        },
        {
          "tab": "Settings & Usage",
          "img": "assets/nb_real/09_settings_menu.webp",
          "caption": "Click the top-right gear icon for Connected apps, Notifications, Output language, Remove watermarks, and Usage.",
          "boxes": [
            {
              "rect": [
                70.8,
                5.5,
                17.3,
                49.7
              ],
              "label": "Connected apps, Language & Usage",
              "lp": [
                740,
                148
              ]
            }
          ]
        },
        {
          "tab": "Play Books & Drive",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Add eligible purchased Google Play Books and auto-syncing Google Drive files inside Add sources.",
          "boxes": [
            {
              "rect": [
                52.2,
                47.1,
                16.5,
                4.8
              ],
              "label": "Play Books & Google Drive",
              "lp": [
                1195,
                446
              ]
            }
          ]
        }
      ]
    },
    "uploadFiles": {
      "title": "Upload PDFs, Docs, photos & audio",
      "views": [
        {
          "tab": "Upload Files",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Click Upload files or drag and drop PDFs, Docs, photos, and audio right into the upload area (up to 200 MB per file).",
          "boxes": [
            {
              "rect": [
                31.3,
                47.0,
                9.8,
                4.8
              ],
              "label": "Click Upload files",
              "lp": [
                195,
                445
              ]
            },
            {
              "rect": [
                26.9,
                59.1,
                46.1,
                16.0
              ],
              "label": "Or drag & drop files here",
              "lp": [
                720,
                760
              ]
            }
          ]
        }
      ]
    },
    "driveSync": {
      "title": "Add auto-syncing Google Drive files",
      "views": [
        {
          "tab": "Google Drive",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Click Drive inside Add sources to add Google Docs, Slides, and Sheets that update automatically.",
          "boxes": [
            {
              "rect": [
                62.2,
                47.1,
                6.5,
                4.8
              ],
              "label": "Click Drive to sync files",
              "lp": [
                1195,
                446
              ]
            }
          ]
        }
      ]
    },
    "webYoutube": {
      "title": "Add Websites, YouTube links & Copied text",
      "views": [
        {
          "tab": "Websites & Text",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Click Websites to add web pages or YouTube videos, or click Copied text to paste notes or Gemini chats.",
          "boxes": [
            {
              "rect": [
                41.7,
                47.1,
                10.1,
                4.8
              ],
              "label": "Websites & YouTube links",
              "lp": [
                672,
                156
              ]
            },
            {
              "rect": [
                49.7,
                52.5,
                10.0,
                4.7
              ],
              "label": "Paste text or chats",
              "lp": [
                1195,
                493
              ]
            }
          ]
        }
      ]
    },
    "playBooks": {
      "title": "Add Google Play Books & Textbooks",
      "views": [
        {
          "tab": "Play Books & Textbooks",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Click Play Books to add eligible books you bought on Google Play, or click Textbooks for supported study books.",
          "boxes": [
            {
              "rect": [
                52.3,
                47.2,
                9.4,
                4.6
              ],
              "label": "Purchased Play Books",
              "lp": [
                820,
                156
              ]
            },
            {
              "rect": [
                40.3,
                52.6,
                9.1,
                4.6
              ],
              "label": "Supported Textbooks",
              "lp": [
                195,
                494
              ]
            }
          ]
        }
      ]
    },
    "fastDeepResearch": {
      "title": "Search the Web or Drive with Fast & Deep Research",
      "views": [
        {
          "tab": "Fast & Deep Research",
          "img": "assets/nb_real/02_add_sources.webp",
          "caption": "Type a topic in the search bar, choose Web or Drive, and pick Fast Research or Deep Research to pull in matching sources.",
          "boxes": [
            {
              "rect": [
                27.1,
                34.3,
                45.8,
                10.8
              ],
              "label": "Fast & Deep Research",
              "lp": [
                185,
                358
              ]
            }
          ]
        }
      ]
    },
    "audioTile": {
      "title": "Audio Overview: Deep Dive, Brief & Immersive",
      "views": [
        {
          "tab": "Audio Overview Tile",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Audio Overview in the top-left of Studio to turn your checked sources into a spoken audio show.",
          "boxes": [
            {
              "rect": [
                75.2,
                12.1,
                11.0,
                5.3
              ],
              "label": "Click Audio Overview",
              "lp": [
                855,
                134
              ]
            }
          ]
        },
        {
          "tab": "Immersive & Languages",
          "img": "assets/nb_real/07_audio_customize.webp",
          "caption": "Pick Deep Dive, Brief, or Immersive BETA, and choose from 80+ languages before you generate.",
          "boxes": [
            {
              "rect": [
                60.3,
                25.9,
                18.8,
                14.0
              ],
              "label": "Immersive BETA",
              "lp": [
                940,
                152
              ]
            },
            {
              "rect": [
                20.8,
                45.4,
                6.9,
                4.3
              ],
              "label": "80+ languages",
              "lp": [
                152,
                428
              ]
            }
          ]
        }
      ]
    },
    "videoTile": {
      "title": "Build Video Overviews in Studio",
      "views": [
        {
          "tab": "Video Overview",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Video Overview in Studio to turn your checked sources into a Cinematic, Explainer, or Short video.",
          "boxes": [
            {
              "rect": [
                75.2,
                18.3,
                11.0,
                5.3
              ],
              "label": "Click Video Overview",
              "lp": [
                855,
                158
              ]
            }
          ]
        }
      ]
    },
    "sitesTile": {
      "title": "Build interactive Sites in Studio",
      "views": [
        {
          "tab": "Sites",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Sites in Studio to build interactive pages, study guides, and trackers right from your sources.",
          "boxes": [
            {
              "rect": [
                75.2,
                37.0,
                11.0,
                5.3
              ],
              "label": "Click Sites",
              "lp": [
                865,
                322
              ]
            }
          ]
        }
      ]
    },
    "comicsTile": {
      "title": "Make Illustrated Comics in Studio",
      "views": [
        {
          "tab": "Comics",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Comics in Studio to turn your sources into an illustrated comic you can edit page by page.",
          "boxes": [
            {
              "rect": [
                86.7,
                37.0,
                11.0,
                5.3
              ],
              "label": "Click Comics",
              "lp": [
                865,
                314
              ]
            }
          ]
        }
      ]
    },
    "reportsTile": {
      "title": "Create Interactive & Document Reports",
      "views": [
        {
          "tab": "Reports",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Reports in Studio to build visual summaries or document reports you can export to Google Docs.",
          "boxes": [
            {
              "rect": [
                75.2,
                24.6,
                11.0,
                5.3
              ],
              "label": "Click Reports",
              "lp": [
                865,
                318
              ]
            }
          ]
        }
      ]
    },
    "studyToolsTiles": {
      "title": "Mind Map, Flashcards, Quiz & Infographic",
      "views": [
        {
          "tab": "Study Tools",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Mind Map, Flashcards, Quiz, or Infographic in Studio to turn your sources into visual maps and study practice.",
          "boxes": [
            {
              "rect": [
                86.7,
                18.3,
                11.0,
                11.6
              ],
              "label": "Mind Map & Flashcards",
              "lp": [
                855,
                146
              ]
            },
            {
              "rect": [
                75.2,
                30.8,
                22.5,
                5.3
              ],
              "label": "Quiz & Infographic",
              "lp": [
                855,
                318
              ]
            }
          ]
        }
      ]
    },
    "mindmapTile": {
      "title": "Build an interactive Mind Map",
      "views": [
        {
          "tab": "Mind Map",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Mind Map in Studio (right) to see how every topic and subtopic inside your sources connects visually.",
          "boxes": [
            {
              "rect": [86.8, 18.6, 10.9, 5.2],
              "label": "Click Mind Map",
              "lp": [940, 196]
            }
          ]
        }
      ]
    },
    "flashcardsTile": {
      "title": "Create study Flashcards in Studio",
      "views": [
        {
          "tab": "Flashcards",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Flashcards in Studio (right) to build interactive flip cards straight from your checked sources.",
          "boxes": [
            {
              "rect": [86.8, 24.7, 10.9, 5.2],
              "label": "Click Flashcards",
              "lp": [940, 250]
            }
          ]
        }
      ]
    },
    "quizTile": {
      "title": "Generate a practice Quiz in Studio",
      "views": [
        {
          "tab": "Quiz",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Quiz in Studio (right) to test yourself with multiple-choice questions backed by your sources.",
          "boxes": [
            {
              "rect": [75.2, 30.8, 10.9, 5.2],
              "label": "Click Quiz",
              "lp": [860, 305]
            }
          ]
        }
      ]
    },
    "infographicTile": {
      "title": "Create a 1-page Infographic in Studio",
      "views": [
        {
          "tab": "Infographic",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click Infographic in Studio (right) to distill long files into one crisp visual poster.",
          "boxes": [
            {
              "rect": [86.8, 30.8, 10.9, 5.2],
              "label": "Click Infographic",
              "lp": [940, 305]
            }
          ]
        }
      ]
    },
    "generateLater": {
      "title": "Generate Later & Ready Alerts",
      "views": [
        {
          "tab": "Generate Later",
          "img": "assets/nb_real/07_audio_customize.webp",
          "caption": "Click Generate later at the bottom of the window to build audio or slides without using your current limit.",
          "boxes": [
            {
              "rect": [
                61.4,
                81.6,
                8.6,
                4.8
              ],
              "label": "Click Generate later",
              "lp": [
                946,
                666
              ]
            }
          ]
        },
        {
          "tab": "Notifications",
          "img": "assets/nb_real/09_settings_menu.webp",
          "caption": "Click the Settings gear icon in the top right and open Notifications to get alerted when your item is ready.",
          "boxes": [
            {
              "rect": [
                70.8,
                10.5,
                17.3,
                3.8
              ],
              "label": "Turn on Notifications",
              "lp": [
                765,
                111
              ]
            }
          ]
        }
      ]
    },
    "usageLimits": {
      "title": "Check your Usage Limits & Plan",
      "views": [
        {
          "tab": "Usage in Settings",
          "img": "assets/nb_real/09_settings_menu.webp",
          "caption": "Click the Settings gear icon in the top right, then click Usage to check your 5-hour limits and plan.",
          "boxes": [
            {
              "rect": [
                70.8,
                46.2,
                17.3,
                3.8
              ],
              "label": "Click Usage to check limits",
              "lp": [
                832,
                626
              ]
            }
          ]
        }
      ]
    },
    "shareDirect": {
      "title": "Share Studio items without Google login",
      "views": [
        {
          "tab": "Studio Item Menu (⋮)",
          "img": "assets/nb_real/01_three_panes.webp",
          "caption": "Click the three dots (⋮) next to any finished audio, slide deck, comic, or site in Studio to share a direct link.",
          "boxes": [
            {
              "rect": [
                94.8,
                44.8,
                2.4,
                4.2
              ],
              "label": "Click ⋮ on any item to share",
              "lp": [
                890,
                616
              ]
            }
          ]
        },
        {
          "tab": "Anyone with a Link",
          "img": "assets/nb_real/08_share_dialog.webp",
          "caption": "Set Notebook Access to Anyone with a link so people can open your shared link without signing in.",
          "boxes": [
            {
              "rect": [
                30.2,
                53.8,
                31.0,
                5.4
              ],
              "label": "Pick Anyone with a link",
              "lp": [
                200,
                510
              ]
            }
          ]
        }
      ]
    }
  };

  function createCrosshairSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var c1 = document.createElementNS(ns, 'circle');
    c1.setAttribute('cx', '8');
    c1.setAttribute('cy', '8');
    c1.setAttribute('r', '4.6');
    var c2 = document.createElementNS(ns, 'circle');
    c2.setAttribute('cx', '8');
    c2.setAttribute('cy', '8');
    c2.setAttribute('r', '1.4');
    c2.setAttribute('fill', 'currentColor');
    c2.setAttribute('stroke', 'none');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2');
    svg.appendChild(c1);
    svg.appendChild(c2);
    svg.appendChild(p);
    return svg;
  }

  function createShowInNotebookBtn(spotKey, extraClass, opts) {
    var loc = state.locale || {};
    var str = loc.showInNotebook || {};
    var label = str.btnLabel || 'Show in Notebook';
    var btn = el('button', 'show-in-nb-btn' + (extraClass ? ' ' + extraClass : ''));
    btn.type = 'button';
    btn.setAttribute('data-spot-key', spotKey);
    btn.appendChild(createCrosshairSvg());
    if (opts && opts.geminiStepLabel) {
      btn.appendChild(el('span', 'show-in-nb-btn__lbl show-in-nb-btn__lbl--nb', label));
      btn.appendChild(el('span', 'show-in-nb-btn__lbl show-in-nb-btn__lbl--gapp', str.btnLabelGemini || 'Show in Gemini app'));
    } else {
      btn.appendChild(el('span', '', label));
    }
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var tabOverride = (opts && typeof opts.getInitialTab === 'function') ? opts.getInitialTab() : undefined;
      openSpotLightbox(spotKey, btn, tabOverride);
    });
    return btn;
  }

  function buildSpotAnnotationSvg(view) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'nb-spot-svg');
    svg.setAttribute('viewBox', '0 0 1440 900');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');

    var defs = document.createElementNS(ns, 'defs');
    var marker = document.createElementNS(ns, 'marker');
    marker.setAttribute('id', 'nb-spot-arrow');
    marker.setAttribute('viewBox', '0 0 12 12');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '6');
    marker.setAttribute('markerWidth', '9');
    marker.setAttribute('markerHeight', '9');
    marker.setAttribute('orient', 'auto-start-reverse');
    var arrowPath = document.createElementNS(ns, 'path');
    arrowPath.setAttribute('d', 'M1.5 2L10 6L1.5 10L3.6 6Z');
    arrowPath.setAttribute('fill', '#76a0ff');
    marker.appendChild(arrowPath);
    defs.appendChild(marker);

    var filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', 'nb-spot-shadow');
    filter.setAttribute('x', '-15%');
    filter.setAttribute('y', '-25%');
    filter.setAttribute('width', '130%');
    filter.setAttribute('height', '160%');
    var fe = document.createElementNS(ns, 'feDropShadow');
    fe.setAttribute('dx', '0');
    fe.setAttribute('dy', '4');
    fe.setAttribute('stdDeviation', '6');
    fe.setAttribute('flood-color', '#000000');
    fe.setAttribute('flood-opacity', '0.72');
    filter.appendChild(fe);
    defs.appendChild(filter);
    svg.appendChild(defs);

    var boxes = Array.isArray(view.boxes) ? view.boxes : [];
    for (var i = 0; i < boxes.length; i++) {
      var item = boxes[i];
      var r = item.rect;
      var bx = r[0] * 14.4;
      var by = r[1] * 9.0;
      var bw = r[2] * 14.4;
      var bh = r[3] * 9.0;
      var bcx = bx + bw / 2;
      var bcy = by + bh / 2;

      /* Outer soft pulse rectangle */
      var pulse = document.createElementNS(ns, 'rect');
      pulse.setAttribute('class', 'nb-spot-pulse');
      pulse.setAttribute('x', String((bx - 4).toFixed(1)));
      pulse.setAttribute('y', String((by - 4).toFixed(1)));
      pulse.setAttribute('width', String((bw + 8).toFixed(1)));
      pulse.setAttribute('height', String((bh + 8).toFixed(1)));
      pulse.setAttribute('rx', '16');
      svg.appendChild(pulse);

      /* Main crisp Luminous Blue highlight frame */
      var frame = document.createElementNS(ns, 'rect');
      frame.setAttribute('x', String(bx.toFixed(1)));
      frame.setAttribute('y', String(by.toFixed(1)));
      frame.setAttribute('width', String(bw.toFixed(1)));
      frame.setAttribute('height', String(bh.toFixed(1)));
      frame.setAttribute('rx', '12');
      frame.setAttribute('fill', 'rgba(49, 134, 255, 0.09)');
      frame.setAttribute('stroke', '#76a0ff');
      frame.setAttribute('stroke-width', '3.2');
      svg.appendChild(frame);

      /* Compute clamped pill placement (CJK full-width glyph accurate!) */
      var txt = String(item.label || '');
      var estTextW = 0;
      for (var chI = 0; chI < txt.length; chI++) {
        var cc = txt.charCodeAt(chI);
        var isWide = (cc >= 0x1100 && cc <= 0x11FF) || (cc >= 0x2E80 && cc <= 0x9FFF) ||
          (cc >= 0xAC00 && cc <= 0xD7AF) || (cc >= 0xF900 && cc <= 0xFAFF) || (cc >= 0xFF01 && cc <= 0xFF60);
        estTextW += isWide ? 19.6 : 10.8;
      }
      var pillW = Math.min(640, Math.max(172, estTextW + 46));
      var pillH = 44;
      var targetCx = item.lp ? item.lp[0] : bcx;
      var targetCy = item.lp ? item.lp[1] : (by > 90 ? by - 46 : by + bh + 46);
      var px = Math.max(18, Math.min(1440 - 18 - pillW, targetCx - pillW / 2));
      var py = Math.max(14, Math.min(900 - 14 - pillH, targetCy - pillH / 2));
      var pcx = px + pillW / 2;
      var pcy = py + pillH / 2;

      /* Connect pill edge smoothly to nearest highlight box edge with curved arrow */
      var dx = bcx - pcx;
      var dy = bcy - pcy;
      var sx, sy, ex, ey;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        sx = dx > 0 ? (px + pillW + 2) : (px - 2);
        sy = pcy;
        ex = dx > 0 ? (bx - 8) : (bx + bw + 8);
        ey = Math.max(by + 16, Math.min(by + bh - 16, pcy));
      } else {
        sx = pcx;
        sy = dy > 0 ? (py + pillH + 2) : (py - 2);
        ex = Math.max(bx + 18, Math.min(bx + bw - 18, pcx));
        ey = dy > 0 ? (by - 8) : (by + bh + 8);
      }

      var dist = item.noArrow ? 0 : Math.hypot(ex - sx, ey - sy);
      if (dist > 14) {
        var mx = (sx + ex) / 2;
        var my = (sy + ey) / 2;
        var bend = Math.min(28, dist * 0.16);
        var cx = mx + (Math.abs(dx) > Math.abs(dy) ? 0 : (dx >= 0 ? -bend : bend));
        var cy = my + (Math.abs(dx) > Math.abs(dy) ? (dy >= 0 ? -bend : bend) : 0);

        var curve = document.createElementNS(ns, 'path');
        curve.setAttribute('d', 'M ' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' Q ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1));
        curve.setAttribute('fill', 'none');
        curve.setAttribute('stroke', '#76a0ff');
        curve.setAttribute('stroke-width', '3.2');
        curve.setAttribute('stroke-linecap', 'round');
        curve.setAttribute('marker-end', 'url(#nb-spot-arrow)');
        svg.appendChild(curve);
      }

      /* Floating Luminous Cobalt Pill Label */
      var g = document.createElementNS(ns, 'g');
      g.setAttribute('filter', 'url(#nb-spot-shadow)');

      var pill = document.createElementNS(ns, 'rect');
      pill.setAttribute('x', String(px.toFixed(1)));
      pill.setAttribute('y', String(py.toFixed(1)));
      pill.setAttribute('width', String(pillW.toFixed(1)));
      pill.setAttribute('height', String(pillH));
      pill.setAttribute('rx', String(pillH / 2));
      pill.setAttribute('fill', '#1f3b9b');
      pill.setAttribute('stroke', '#76a0ff');
      pill.setAttribute('stroke-width', '2');
      g.appendChild(pill);

      var textEl = document.createElementNS(ns, 'text');
      textEl.setAttribute('x', String(pcx.toFixed(1)));
      textEl.setAttribute('y', String((pcy + 6.5).toFixed(1)));
      textEl.setAttribute('text-anchor', 'middle');
      textEl.setAttribute('fill', '#ffffff');
      textEl.setAttribute('font-family', isRtlDoc() ? "'Noto Sans Arabic', 'Google Sans', sans-serif" : "'Google Sans Flex', 'Google Sans', sans-serif");
      textEl.setAttribute('font-size', '18.5');
      textEl.setAttribute('font-weight', '500');
      if (isRtlDoc()) {
        textEl.setAttribute('direction', 'rtl');
        textEl.setAttribute('unicode-bidi', 'isolate');
      }
      textEl.textContent = txt;
      g.appendChild(textEl);

      svg.appendChild(g);
    }

    return svg;
  }

  function ensureSpotModalDom() {
    var modal = $('nb-spot-modal');
    if (modal) return modal;

    modal = el('div', 'nb-spot-modal');
    modal.id = 'nb-spot-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'nbSpotTitle');
    modal.hidden = true;

    var backdrop = el('div', 'nb-spot-backdrop');
    backdrop.id = 'nbSpotBackdrop';
    backdrop.addEventListener('click', closeSpotLightbox);

    var panel = el('div', 'nb-spot-panel');
    panel.setAttribute('role', 'document');

    var head = el('div', 'nb-spot-head');
    var headCopy = el('div', 'nb-spot-head__copy');
    var eyebrow = el('span', 'nb-spot-eyebrow');
    eyebrow.id = 'nbSpotEyebrow';
    eyebrow.appendChild(createCrosshairSvg());
    eyebrow.appendChild(el('span', '', 'Where to find this in Gemini Notebook'));
    var title = el('h2', 'nb-spot-title', '');
    title.id = 'nbSpotTitle';
    headCopy.appendChild(eyebrow);
    headCopy.appendChild(title);

    var closeBtn = el('button', 'icon-btn');
    closeBtn.id = 'nbSpotClose';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.appendChild(svgIcon('i-close'));
    closeBtn.addEventListener('click', closeSpotLightbox);

    head.appendChild(headCopy);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    var tabsWrap = el('div', 'nb-spot-tabs');
    tabsWrap.id = 'nbSpotTabs';
    tabsWrap.setAttribute('role', 'tablist');
    tabsWrap.hidden = true;
    panel.appendChild(tabsWrap);

    var viewport = el('div', 'nb-spot-viewport');
    viewport.id = 'nbSpotViewport';
    panel.appendChild(viewport);

    var foot = el('div', 'nb-spot-foot');
    var caption = el('p', 'nb-spot-caption', '');
    caption.id = 'nbSpotCaption';

    var actions = el('div', 'nb-spot-foot__actions');
    var zoomBtn = el('button', 'nb-spot-zoom-btn');
    zoomBtn.id = 'nbSpotZoomBtn';
    zoomBtn.type = 'button';
    zoomBtn.setAttribute('aria-pressed', 'false');
    zoomBtn.appendChild(svgIcon('i-search'));
    zoomBtn.appendChild(el('span', '', 'Zoom to highlight'));
    zoomBtn.addEventListener('click', toggleSpotZoom);

    var openBtn = el('a', 'btn btn--primary btn--sm');
    openBtn.id = 'nbSpotOpenBtn';
    openBtn.href = mediaRegistry().defaultUrl || 'https://notebook.google.com/';
    openBtn.target = '_blank';
    openBtn.rel = 'noopener noreferrer';
    openBtn.appendChild(el('span', '', 'Open Gemini Notebook'));
    openBtn.appendChild(svgIcon('i-arrow', 'ico--arrow'));

    actions.appendChild(zoomBtn);
    actions.appendChild(openBtn);
    foot.appendChild(caption);
    foot.appendChild(actions);
    panel.appendChild(foot);

    modal.appendChild(backdrop);
    modal.appendChild(panel);
    document.body.appendChild(modal);
    return modal;
  }

  function getLocalizedSpotView(spotKey, cfg, viewIdx) {
    var baseView = cfg.views[viewIdx];
    var loc = state.locale || {};
    var locSpot = loc.showInNotebook && loc.showInNotebook.spots && loc.showInNotebook.spots[spotKey];
    var locView = locSpot && Array.isArray(locSpot.views) && locSpot.views[viewIdx];
    var boxes = (baseView.boxes || []).map(function (b, idx) {
      var lbl = (locView && Array.isArray(locView.labels) && locView.labels[idx]) || b.label;
      return { rect: b.rect, label: lbl, lp: b.lp, noArrow: Boolean(b.noArrow) };
    });
    return {
      title: (locSpot && locSpot.title) || cfg.title || '',
      tab: (locView && locView.tab) || baseView.tab || ('View ' + (viewIdx + 1)),
      img: baseView.img,
      isGeminiApp: Boolean(baseView.isGeminiApp),
      caption: (locView && locView.caption) || baseView.caption || '',
      boxes: boxes
    };
  }

  function applySpotZoom(zoomed) {
    var viewport = $('nbSpotViewport');
    var zoomBtn = $('nbSpotZoomBtn');
    var loc = state.locale || {};
    var str = loc.showInNotebook || {};
    if (!viewport) return;
    viewport.classList.toggle('is-zoomed', zoomed);
    if (zoomBtn) {
      zoomBtn.classList.toggle('is-active', zoomed);
      zoomBtn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
      var lblSpan = zoomBtn.querySelector('span');
      if (lblSpan) lblSpan.textContent = zoomed ? (str.zoomOut || 'Reset zoom') : (str.zoomIn || 'Zoom to highlight');
    }
    if (!zoomed) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
      return;
    }
    /* Center viewport smoothly onto primary highlight box */
    var cfg = state.spotKey && NB_SPOT_CONFIGS[state.spotKey];
    var view = cfg && cfg.views && cfg.views[state.spotTabIdx];
    var box = view && view.boxes && view.boxes[0];
    if (box && box.rect) {
      var cxRatio = (box.rect[0] + box.rect[2] / 2) / 100;
      var cyRatio = (box.rect[1] + box.rect[3] / 2) / 100;
      window.requestAnimationFrame(function () {
        var targetX = Math.max(0, viewport.scrollWidth * cxRatio - viewport.clientWidth / 2);
        var targetY = Math.max(0, viewport.scrollHeight * cyRatio - viewport.clientHeight / 2);
        viewport.scrollLeft = targetX;
        viewport.scrollTop = targetY;
      });
    }
  }

  function toggleSpotZoom() {
    var viewport = $('nbSpotViewport');
    if (!viewport) return;
    applySpotZoom(!viewport.classList.contains('is-zoomed'));
  }

  function renderSpotLightboxView() {
    var cfg = state.spotKey && NB_SPOT_CONFIGS[state.spotKey];
    if (!cfg || !Array.isArray(cfg.views) || !cfg.views.length) return;
    var loc = state.locale || {};
    var str = loc.showInNotebook || {};
    var viewIdx = Math.max(0, Math.min(state.spotTabIdx, cfg.views.length - 1));
    var view = getLocalizedSpotView(state.spotKey, cfg, viewIdx);

    var eyebrowSpan = $('nbSpotEyebrow') && $('nbSpotEyebrow').querySelector('span');
    if (eyebrowSpan) {
      var modalEyebrow = view.isGeminiApp
        ? (str.modalTitleGemini || 'Where to find this in the Gemini app')
        : (str.modalTitle || 'Where to find this in Gemini Notebook');
      setBidiText(eyebrowSpan, modalEyebrow);
    }
    if ($('nbSpotTitle')) setBidiText($('nbSpotTitle'), view.title);
    if ($('nbSpotClose')) $('nbSpotClose').setAttribute('aria-label', str.closeLabel || 'Close');
    if ($('nbSpotCaption')) setBidiText($('nbSpotCaption'), view.caption);

    var openBtn = $('nbSpotOpenBtn');
    if (openBtn) {
      openBtn.href = view.isGeminiApp
        ? 'https://gemini.google.com/'
        : (mediaRegistry().defaultUrl || 'https://notebook.google.com/');
      var openSpan = openBtn.querySelector('span');
      if (openSpan) {
        var ctaTxt = view.isGeminiApp
          ? (str.openGeminiCta || 'Open Gemini app')
          : (str.openAppCta || (loc.nav && loc.nav.openNotebookCta) || 'Open Gemini Notebook');
        setBidiText(openSpan, ctaTxt);
      }
    }

    var tabsWrap = $('nbSpotTabs');
    if (tabsWrap) {
      tabsWrap.innerHTML = '';
      if (cfg.views.length > 1) {
        tabsWrap.hidden = false;
        for (var t = 0; t < cfg.views.length; t++) {
          (function (idx) {
            var locV = getLocalizedSpotView(state.spotKey, cfg, idx);
            var tBtn = el('button', 'nb-spot-tab' + (idx === viewIdx ? ' is-active' : ''), locV.tab);
            tBtn.type = 'button';
            tBtn.setAttribute('role', 'tab');
            tBtn.setAttribute('aria-selected', idx === viewIdx ? 'true' : 'false');
            tBtn.addEventListener('click', function () {
              state.spotTabIdx = idx;
              renderSpotLightboxView();
            });
            tabsWrap.appendChild(tBtn);
          })(t);
        }
      } else {
        tabsWrap.hidden = true;
      }
    }

    var viewport = $('nbSpotViewport');
    if (viewport) {
      viewport.innerHTML = '';
      applySpotZoom(false);
      var canvas = el('div', 'nb-spot-canvas');
      var img = document.createElement('img');
      img.className = 'nb-spot-img';
      img.src = view.img;
      img.alt = view.title || 'Gemini Notebook screenshot';
      img.width = 1440;
      img.height = 900;
      canvas.appendChild(img);
      canvas.appendChild(buildSpotAnnotationSvg(view));
      canvas.addEventListener('click', toggleSpotZoom);
      viewport.appendChild(canvas);
    }
  }

  function openSpotLightbox(spotKey, triggerEl, tabOverride) {
    var entry = NB_SPOT_CONFIGS[spotKey];
    if (!entry) return;
    var resolvedKey = entry.aliasOf || spotKey;
    var resolvedTab = typeof tabOverride === 'number'
      ? tabOverride
      : (typeof entry.initialTab === 'number' ? entry.initialTab : 0);
    if (!NB_SPOT_CONFIGS[resolvedKey]) return;

    var modal = ensureSpotModalDom();
    state.spotLastFocusEl = triggerEl || document.activeElement;
    state.spotKey = resolvedKey;
    state.spotTabIdx = resolvedTab;
    state.spotModalOpen = true;

    renderSpotLightboxView();
    modal.hidden = false;
    document.body.classList.add('has-modal');

    window.requestAnimationFrame(function () {
      modal.classList.add('is-open');
      var closeBtn = $('nbSpotClose');
      if (closeBtn) closeBtn.focus();
    });
  }

  function closeSpotLightbox() {
    var modal = $('nb-spot-modal');
    if (!modal || modal.hidden) return;
    state.spotModalOpen = false;
    modal.classList.remove('is-open');
    if (!state.modalOpen) document.body.classList.remove('has-modal');
    window.setTimeout(function () {
      if (!state.spotModalOpen) modal.hidden = true;
    }, 220);
    if (state.spotLastFocusEl && typeof state.spotLastFocusEl.focus === 'function') {
      state.spotLastFocusEl.focus();
    }
  }

  function trapSpotModalFocus(ev) {
    if (!state.spotModalOpen || ev.key !== 'Tab') return;
    var modal = $('nb-spot-modal');
    if (!modal) return;
    var allFocusables = modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var focusables = [];
    for (var i = 0; i < allFocusables.length; i++) {
      if (!allFocusables[i].hidden && allFocusables[i].offsetParent !== null) {
        focusables.push(allFocusables[i]);
      }
    }
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  /* --------------------------------------------------------------------------
     8D. Bespoke Luminous Micro-UI Visual Previews + Visual Tabbed Explorer
         (6 bespoke 108px stages for "New tools" + 29 distinct 82px stages for
         "Everything Gemini Notebook can do" — pure safe DOM, 100% RTL-safe)
     -------------------------------------------------------------------------- */
  function fvSvg(viewBox, shapes, className) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    for (var i = 0; i < shapes.length; i++) {
      var s = shapes[i];
      var node = document.createElementNS(ns, s.tag || 'path');
      var keys = Object.keys(s);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key === 'tag') continue;
        node.setAttribute(key, String(s[key]));
      }
      svg.appendChild(node);
    }
    return svg;
  }

  function fvLine(cls) {
    return el('span', 'fv-line' + (cls ? ' ' + cls : ''));
  }

  function fvSwitch(colorCls) {
    var track = el('span', 'fv-switch' + (colorCls ? ' ' + colorCls : ''));
    track.appendChild(el('span', 'fv-switch__knob'));
    return track;
  }

  function fvWaveBars(heights, cls) {
    var wrap = el('div', 'fv-wave' + (cls ? ' ' + cls : ''));
    for (var i = 0; i < heights.length; i++) {
      var bar = el('span', 'fv-wave__bar fv-wave__bar--' + ((i % 3) + 1));
      bar.style.setProperty('--bh', heights[i] + 'px');
      bar.style.setProperty('--bd', (i * 0.14).toFixed(2) + 's');
      wrap.appendChild(bar);
    }
    return wrap;
  }

  function resolveCapVisualKey(item, groupIdx, itemIdx) {
    if (item && item.visual) return item.visual;
    var ic = (item && item.icon) || 'spark';
    if (groupIdx === 3 && ic === 'share') return 'mobile-share';
    if (groupIdx === 4) {
      if (ic === 'share') return 'share-access';
      if (ic === 'link') return 'public-link';
      if (ic === 'gemini') return 'gemini-bridge';
      if (ic === 'spark') return 'analytics';
      if (ic === 'clock') {
        if (itemIdx >= 5 || (item && item.href === '#mod-0')) return 'usage-meter';
        return 'queue-bell';
      }
    }
    return ic;
  }

  function buildFeatureVisual(visualKey) {
    var key = String(visualKey || 'spark');
    var isWn = key.indexOf('wn-') === 0;
    var stage = el('div', 'fvis ' + (isWn ? 'fvis--wn' : 'fvis--cap') + ' fvis--' + key);
    stage.setAttribute('aria-hidden', 'true');
    stage.setAttribute('dir', 'ltr');

    /* --- 6 BESPOKE 108px STAGES FOR "New tools you can try today" --- */
    if (key === 'wn-immersive-audio') {
      var scene = el('div', 'fv-scene fv-wn-audio');
      var spkA = el('span', 'fv-spk fv-spk--a');
      spkA.appendChild(el('span', 'fv-spk__ring'));
      spkA.appendChild(el('span', 'fv-spk__dot'));
      var spkB = el('span', 'fv-spk fv-spk--b');
      spkB.appendChild(el('span', 'fv-spk__ring'));
      spkB.appendChild(el('span', 'fv-spk__dot'));

      var noteSvg = fvSvg('0 0 20 20', [
        { d: 'M8 14.5V5.5l8-1.5v9', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        { tag: 'circle', cx: '6.2', cy: '14.8', r: '2.1', fill: '#4dd2e1' },
        { tag: 'circle', cx: '14.2', cy: '13.3', r: '2.1', fill: '#a9a8ff' }
      ], 'fv-note-float');

      scene.appendChild(noteSvg);
      scene.appendChild(el('span', 'fv-shimmer-dot'));
      scene.appendChild(spkA);
      scene.appendChild(fvWaveBars([14, 24, 34, 20, 42, 30, 38, 22, 32, 18, 12], 'fv-wave--wn'));
      scene.appendChild(spkB);
      stage.appendChild(scene);
      return stage;
    }

    if (key === 'wn-sites') {
      var win = el('div', 'fv-browser');
      var bar = el('div', 'fv-browser__bar');
      bar.appendChild(el('span', 'fv-dot fv-dot--r'));
      bar.appendChild(el('span', 'fv-dot fv-dot--y'));
      bar.appendChild(el('span', 'fv-dot fv-dot--g'));
      bar.appendChild(el('span', 'fv-browser__url'));
      win.appendChild(bar);

      var kpis = el('div', 'fv-kpi-row');
      var k1 = el('div', 'fv-kpi fv-kpi--teal');
      k1.appendChild(el('span', 'fv-kpi__num'));
      k1.appendChild(el('span', 'fv-kpi__bar'));
      var k2 = el('div', 'fv-kpi fv-kpi--green');
      k2.appendChild(el('span', 'fv-kpi__num'));
      k2.appendChild(el('span', 'fv-kpi__bar'));
      kpis.appendChild(k1);
      kpis.appendChild(k2);
      win.appendChild(kpis);

      var chkRow = el('div', 'fv-site-row');
      var miniBox = el('span', 'fv-minibox fv-minibox--anim');
      miniBox.appendChild(fvSvg('0 0 12 12', [
        { d: 'M2.5 6.2L5 8.7L9.5 3.6', fill: 'none', stroke: '#000', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      ], 'fv-minibox__chk'));
      chkRow.appendChild(miniBox);
      chkRow.appendChild(fvLine('fv-line--med'));
      chkRow.appendChild(fvSwitch('fv-switch--teal fv-switch--sm'));
      win.appendChild(chkRow);

      stage.appendChild(win);
      return stage;
    }

    if (key === 'wn-comics') {
      var comic = el('div', 'fv-comic fv-comic--wn');

      var p1 = el('div', 'fv-comic__panel fv-comic__panel--gold');
      p1.appendChild(fvSvg('0 0 64 56', [
        { tag: 'circle', cx: '46', cy: '15', r: '6.5', fill: '#ecdf77', opacity: '0.88' },
        { d: 'M0 56 L18 32 L34 45 L49 28 L64 56 Z', fill: 'rgba(236,223,119,0.22)' },
        { d: 'M0 44 L18 32 L34 45 L49 28 L64 42', fill: 'none', stroke: '#ecdf77', 'stroke-width': '1.4', opacity: '0.7' }
      ], 'fv-comic__art'));

      var p2 = el('div', 'fv-comic__panel fv-comic__panel--blue');
      p2.appendChild(fvSvg('0 0 72 56', [
        { tag: 'circle', cx: '26', cy: '31', r: '7.5', fill: '#76a0ff', opacity: '0.85' },
        { d: 'M12 56 C12 44 40 44 40 56', fill: 'rgba(118,160,255,0.34)', stroke: '#76a0ff', 'stroke-width': '1.4' }
      ], 'fv-comic__art'));
      var bubble = el('span', 'fv-bubble');
      bubble.appendChild(el('span', 'fv-bubble__d'));
      bubble.appendChild(el('span', 'fv-bubble__d'));
      bubble.appendChild(el('span', 'fv-bubble__d'));
      p2.appendChild(bubble);

      var p3 = el('div', 'fv-comic__panel fv-comic__panel--pink');
      p3.appendChild(fvSvg('0 0 64 56', [
        { d: 'M32 10 L35.5 21 L47 21 L37.8 27.8 L41.2 39 L32 32.2 L22.8 39 L26.2 27.8 L17 21 L28.5 21 Z', fill: 'rgba(248,114,185,0.28)', stroke: '#f872b9', 'stroke-width': '1.3' },
        { d: 'M6 48 H58', stroke: 'rgba(248,114,185,0.45)', 'stroke-width': '1.5', 'stroke-linecap': 'round' }
      ], 'fv-comic__art'));

      comic.appendChild(p1);
      comic.appendChild(p2);
      comic.appendChild(p3);
      stage.appendChild(comic);
      return stage;
    }

    if (key === 'wn-reports') {
      var doc = el('div', 'fv-report-doc');
      var topRow = el('div', 'fv-report-doc__head');
      topRow.appendChild(fvLine('fv-line--title'));
      var addChip = el('span', 'fv-add-chip');
      addChip.textContent = '+';
      topRow.appendChild(addChip);
      doc.appendChild(topRow);
      doc.appendChild(fvLine('fv-line--full'));

      var embedRow = el('div', 'fv-report-doc__embeds');
      var miniChart = el('div', 'fv-minichart');
      var cHeights = [10, 18, 14, 22];
      for (var rc = 0; rc < cHeights.length; rc++) {
        var cbar = el('span', 'fv-minichart__bar fv-minichart__bar--' + (rc + 1));
        cbar.style.setProperty('--ch', cHeights[rc] + 'px');
        miniChart.appendChild(cbar);
      }
      var audioPill = el('div', 'fv-report-audio');
      audioPill.appendChild(el('span', 'fv-report-audio__play'));
      audioPill.appendChild(fvWaveBars([6, 12, 9, 14, 7], 'fv-wave--micro'));
      embedRow.appendChild(miniChart);
      embedRow.appendChild(audioPill);
      doc.appendChild(embedRow);

      stage.appendChild(doc);
      return stage;
    }

    if (key === 'wn-agent-computer') {
      var agent = el('div', 'fv-agent');
      var term = el('div', 'fv-term');
      var promptRow = el('div', 'fv-term__prompt');
      promptRow.appendChild(el('span', 'fv-term__sym mono', '>_'));
      promptRow.appendChild(fvLine('fv-line--code'));
      promptRow.appendChild(el('span', 'fv-term__caret'));
      term.appendChild(promptRow);

      var barsWrap = el('div', 'fv-term__bars');
      var tHeights = [16, 28, 22, 34];
      for (var tb = 0; tb < tHeights.length; tb++) {
        var tbar = el('span', 'fv-term__bar fv-term__bar--' + (tb + 1));
        tbar.style.setProperty('--ch', tHeights[tb] + 'px');
        barsWrap.appendChild(tbar);
      }
      term.appendChild(barsWrap);
      agent.appendChild(term);

      var chips = el('div', 'fv-chip-stack');
      chips.appendChild(el('span', 'fv-filechip fv-filechip--xls mono', '.xlsx'));
      chips.appendChild(el('span', 'fv-filechip fv-filechip--ppt mono', '.pptx'));
      chips.appendChild(el('span', 'fv-filechip fv-filechip--pdf mono', '.pdf'));
      agent.appendChild(chips);

      stage.appendChild(agent);
      return stage;
    }

    if (key === 'wn-toggles-books') {
      var tbWrap = el('div', 'fv-togbooks');
      var panel = el('div', 'fv-togpanel');

      var r1 = el('div', 'fv-togrow');
      r1.appendChild(fvSvg('0 0 16 16', [
        { tag: 'circle', cx: '8', cy: '8', r: '6', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.4' },
        { d: 'M2.5 8H13.5M8 2.2c1.8 1.6 2.5 3.6 2.5 5.8s-.7 4.2-2.5 5.8c-1.8-1.6-2.5-3.6-2.5-5.8s.7-4.2 2.5-5.8z', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.1' }
      ], 'fv-togrow__ico'));
      r1.appendChild(el('span', 'fv-togrow__lbl', 'Web'));
      r1.appendChild(fvSwitch('fv-switch--blue fv-switch--a'));

      var r2 = el('div', 'fv-togrow');
      r2.appendChild(fvSvg('0 0 16 16', [
        { d: 'M5.7 2.8h4.6l4 6.8-2.3 3.6H4L1.7 9.6l4-6.8z', fill: 'none', stroke: '#3fdda0', 'stroke-width': '1.35', 'stroke-linejoin': 'round' }
      ], 'fv-togrow__ico'));
      r2.appendChild(el('span', 'fv-togrow__lbl', 'Drive'));
      r2.appendChild(fvSwitch('fv-switch--teal fv-switch--b'));

      panel.appendChild(r1);
      panel.appendChild(r2);
      tbWrap.appendChild(panel);

      var book = el('div', 'fv-playbook');
      book.appendChild(el('span', 'fv-playbook__spine'));
      book.appendChild(el('span', 'fv-playbook__ribbon'));
      book.appendChild(fvSvg('0 0 16 16', [
        { d: 'M5.5 4.2L12.5 8L5.5 11.8Z', fill: '#a9a8ff' }
      ], 'fv-playbook__play'));
      tbWrap.appendChild(book);

      stage.appendChild(tbWrap);
      return stage;
    }

    /* --- 29 DISTINCT 82px STAGES FOR "Everything Gemini Notebook can do" --- */
    if (key === 'doc') {
      var fan = el('div', 'fv-fan');
      var f1 = el('div', 'fv-mini-file fv-mini-file--pdf');
      f1.appendChild(el('span', 'fv-mini-file__tag mono', 'PDF'));
      f1.appendChild(fvLine('fv-line--sm'));
      var f2 = el('div', 'fv-mini-file fv-mini-file--doc');
      f2.appendChild(el('span', 'fv-mini-file__tag mono', 'DOC'));
      f2.appendChild(fvLine('fv-line--sm'));
      f2.appendChild(fvLine('fv-line--xs'));
      var f3 = el('div', 'fv-mini-file fv-mini-file--mp3');
      f3.appendChild(el('span', 'fv-mini-file__tag mono', 'MP3'));
      f3.appendChild(fvLine('fv-line--sm'));
      fan.appendChild(f1);
      fan.appendChild(f2);
      fan.appendChild(f3);
      stage.appendChild(fan);
      return stage;
    }

    if (key === 'drive') {
      var dr = el('div', 'fv-drive');
      var bars = el('div', 'fv-drive__bars');
      bars.appendChild(el('span', 'fv-drive__row fv-drive__row--doc'));
      bars.appendChild(el('span', 'fv-drive__row fv-drive__row--slide'));
      bars.appendChild(el('span', 'fv-drive__row fv-drive__row--sheet'));
      dr.appendChild(bars);
      var syncBadge = el('span', 'fv-sync-ring');
      syncBadge.appendChild(fvSvg('0 0 24 24', [
        { d: 'M19.5 12a7.5 7.5 0 0 1-12.8 5.3', fill: 'none', stroke: '#3fdda0', 'stroke-width': '2', 'stroke-linecap': 'round' },
        { d: 'M4.5 12a7.5 7.5 0 0 1 12.8-5.3', fill: 'none', stroke: '#76a0ff', 'stroke-width': '2', 'stroke-linecap': 'round' },
        { d: 'M16.5 4.2v3.3h-3.3', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        { d: 'M7.5 19.8v-3.3h3.3', fill: 'none', stroke: '#3fdda0', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      ], 'fv-sync-ring__svg'));
      dr.appendChild(syncBadge);
      stage.appendChild(dr);
      return stage;
    }

    if (key === 'globe') {
      var tr = el('div', 'fv-trio');
      var pWeb = el('span', 'fv-trio__pill fv-trio__pill--web');
      pWeb.appendChild(fvSvg('0 0 18 18', [
        { tag: 'circle', cx: '9', cy: '9', r: '6.5', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.5' },
        { d: 'M3 9H15M9 2.5c2 1.8 2.8 4 2.8 6.5S11 13.7 9 15.5C7 13.7 6.2 11.5 6.2 9S7 4.3 9 2.5z', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.1' }
      ]));
      var pYt = el('span', 'fv-trio__pill fv-trio__pill--yt');
      pYt.appendChild(fvSvg('0 0 18 18', [
        { tag: 'rect', x: '2', y: '4', width: '14', height: '10', rx: '3', fill: 'rgba(255,107,129,0.22)', stroke: '#ff6b81', 'stroke-width': '1.4' },
        { d: 'M7.6 6.8L11.8 9L7.6 11.2Z', fill: '#ff6b81' }
      ]));
      var pGem = el('span', 'fv-trio__pill fv-trio__pill--gem');
      pGem.appendChild(fvSvg('0 0 18 18', [
        { d: 'M3.5 5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v5.4a2 2 0 0 1-2 2H7.4l-3.2 2.4V12.4h.3', fill: 'rgba(169,168,255,0.22)', stroke: '#a9a8ff', 'stroke-width': '1.4', 'stroke-linejoin': 'round' },
        { d: 'M6.5 7.4h5M6.5 9.8h3.2', stroke: '#a9a8ff', 'stroke-width': '1.3', 'stroke-linecap': 'round' }
      ]));
      tr.appendChild(pWeb);
      tr.appendChild(el('span', 'fv-trio__wire'));
      tr.appendChild(pYt);
      tr.appendChild(el('span', 'fv-trio__wire'));
      tr.appendChild(pGem);
      stage.appendChild(tr);
      return stage;
    }

    if (key === 'book') {
      var shelf = el('div', 'fv-shelf');
      shelf.appendChild(el('span', 'fv-spine fv-spine--1'));
      shelf.appendChild(el('span', 'fv-spine fv-spine--2'));
      var heroBook = el('div', 'fv-spine fv-spine--hero');
      heroBook.appendChild(el('span', 'fv-spine__ribbon'));
      shelf.appendChild(heroBook);
      shelf.appendChild(el('span', 'fv-shelf__base'));
      stage.appendChild(shelf);
      return stage;
    }

    if (key === 'search') {
      var sr = el('div', 'fv-research');
      var nodes = el('div', 'fv-research__nodes');
      nodes.appendChild(el('span', 'fv-rnode fv-rnode--1'));
      nodes.appendChild(el('span', 'fv-rnode fv-rnode--2'));
      nodes.appendChild(el('span', 'fv-rnode fv-rnode--3'));
      nodes.appendChild(fvSvg('0 0 28 28', [
        { tag: 'circle', cx: '12', cy: '12', r: '6.8', fill: 'rgba(49,134,255,0.16)', stroke: '#76a0ff', 'stroke-width': '1.8' },
        { d: 'M17.2 17.2L22.5 22.5', stroke: '#76a0ff', 'stroke-width': '2', 'stroke-linecap': 'round' }
      ], 'fv-research__lens'));
      sr.appendChild(nodes);
      sr.appendChild(el('span', 'fv-research__arrow'));
      var list = el('div', 'fv-research__list');
      list.appendChild(fvLine('fv-line--med'));
      list.appendChild(fvLine('fv-line--sm'));
      list.appendChild(fvLine('fv-line--med'));
      sr.appendChild(list);
      stage.appendChild(sr);
      return stage;
    }

    if (key === 'check') {
      var chk = el('div', 'fv-checkstack');
      for (var ci = 0; ci < 3; ci++) {
        var crow = el('div', 'fv-checkrow fv-checkrow--' + (ci + 1));
        var box = el('span', 'fv-minibox');
        box.appendChild(fvSvg('0 0 12 12', [
          { d: 'M2.5 6.2L5 8.7L9.5 3.6', fill: 'none', stroke: '#000', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
        ], 'fv-minibox__chk'));
        crow.appendChild(box);
        crow.appendChild(fvLine(ci === 2 ? 'fv-line--sm' : 'fv-line--med'));
        chk.appendChild(crow);
      }
      stage.appendChild(chk);
      return stage;
    }

    if (key === 'quote') {
      var qt = el('div', 'fv-quote');
      var ans = el('div', 'fv-quote__ans');
      ans.appendChild(fvLine('fv-line--med'));
      ans.appendChild(el('span', 'fv-cite-pill mono', '1'));
      qt.appendChild(ans);
      qt.appendChild(el('span', 'fv-quote__beam'));
      var src = el('div', 'fv-quote__src');
      src.appendChild(fvLine('fv-line--sm'));
      src.appendChild(el('span', 'fv-quote__hl'));
      src.appendChild(fvLine('fv-line--xs'));
      qt.appendChild(src);
      stage.appendChild(qt);
      return stage;
    }

    if (key === 'toggle') {
      var tg = el('div', 'fv-togpanel fv-togpanel--cap');
      var tr1 = el('div', 'fv-togrow');
      tr1.appendChild(el('span', 'fv-togdot fv-togdot--blue'));
      tr1.appendChild(el('span', 'fv-togrow__lbl', 'Web'));
      tr1.appendChild(fvSwitch('fv-switch--blue fv-switch--a'));
      var tr2 = el('div', 'fv-togrow');
      tr2.appendChild(el('span', 'fv-togdot fv-togdot--teal'));
      tr2.appendChild(el('span', 'fv-togrow__lbl', 'Drive'));
      tr2.appendChild(fvSwitch('fv-switch--teal fv-switch--b'));
      tg.appendChild(tr1);
      tg.appendChild(tr2);
      stage.appendChild(tg);
      return stage;
    }

    if (key === 'code') {
      var cd = el('div', 'fv-code');
      var cLeft = el('div', 'fv-code__term');
      cLeft.appendChild(el('span', 'fv-term__sym mono', '>_'));
      cLeft.appendChild(fvLine('fv-line--code'));
      cLeft.appendChild(el('span', 'fv-term__caret'));
      cd.appendChild(cLeft);
      var cBars = el('div', 'fv-code__bars');
      var cbH = [14, 24, 18, 30];
      for (var cbi = 0; cbi < cbH.length; cbi++) {
        var b = el('span', 'fv-term__bar fv-term__bar--' + (cbi + 1));
        b.style.setProperty('--ch', cbH[cbi] + 'px');
        cBars.appendChild(b);
      }
      cd.appendChild(cBars);
      stage.appendChild(cd);
      return stage;
    }

    if (key === 'download') {
      var dl = el('div', 'fv-download');
      var dlChips = el('div', 'fv-download__chips');
      dlChips.appendChild(el('span', 'fv-filechip fv-filechip--xls mono', '.xlsx'));
      dlChips.appendChild(el('span', 'fv-filechip fv-filechip--ppt mono', '.pptx'));
      dlChips.appendChild(el('span', 'fv-filechip fv-filechip--pdf mono', '.pdf'));
      dl.appendChild(dlChips);
      var tray = el('span', 'fv-dl-tray');
      tray.appendChild(fvSvg('0 0 22 22', [
        { d: 'M11 4.5v9.5', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.9', 'stroke-linecap': 'round' },
        { d: 'M7.5 10.8L11 14.3L14.5 10.8', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        { d: 'M5.5 17.5h11', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.8', 'stroke-linecap': 'round' }
      ], 'fv-dl-tray__svg'));
      dl.appendChild(tray);
      stage.appendChild(dl);
      return stage;
    }

    if (key === 'spark') {
      var sp = el('div', 'fv-composer-wrap');
      var spawns = el('div', 'fv-spawns');
      var sAud = el('span', 'fv-spawn fv-spawn--aud');
      sAud.appendChild(fvWaveBars([6, 11, 8, 12], 'fv-wave--micro'));
      var sSld = el('span', 'fv-spawn fv-spawn--sld');
      sSld.appendChild(fvLine('fv-line--xs'));
      sSld.appendChild(fvLine('fv-line--xxs'));
      spawns.appendChild(sAud);
      spawns.appendChild(sSld);
      sp.appendChild(spawns);

      var comp = el('div', 'fv-composer');
      comp.appendChild(fvSvg('0 0 16 16', [
        { d: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.5', 'stroke-linecap': 'round' },
        { tag: 'circle', cx: '5.5', cy: '4.5', r: '1.5', fill: '#76a0ff' },
        { tag: 'circle', cx: '10.5', cy: '8', r: '1.5', fill: '#76a0ff' },
        { tag: 'circle', cx: '6.8', cy: '11.5', r: '1.5', fill: '#76a0ff' }
      ], 'fv-composer__ico'));
      comp.appendChild(fvLine('fv-line--med'));
      comp.appendChild(el('span', 'fv-composer__send'));
      sp.appendChild(comp);
      stage.appendChild(sp);
      return stage;
    }

    if (key === 'pin') {
      var pn = el('div', 'fv-pin');
      var chatBub = el('div', 'fv-pin__chat');
      chatBub.appendChild(fvLine('fv-line--med'));
      chatBub.appendChild(fvLine('fv-line--sm'));
      pn.appendChild(chatBub);
      pn.appendChild(el('span', 'fv-pin__link'));
      var noteCard = el('div', 'fv-pin__note');
      noteCard.appendChild(el('span', 'fv-pin__head'));
      noteCard.appendChild(fvLine('fv-line--sm'));
      noteCard.appendChild(fvLine('fv-line--xs'));
      pn.appendChild(noteCard);
      stage.appendChild(pn);
      return stage;
    }

    if (key === 'wave') {
      var wv = el('div', 'fv-cap-wave');
      wv.appendChild(fvWaveBars([12, 22, 32, 18, 36, 26, 30, 16, 22], 'fv-wave--cap'));
      var joinDot = el('span', 'fv-join-dot');
      joinDot.appendChild(fvSvg('0 0 16 16', [
        { tag: 'rect', x: '6', y: '2.5', width: '4', height: '6.8', rx: '2', fill: '#3fdda0' },
        { d: 'M4 8.5a4 4 0 0 0 8 0M8 12.5v2', fill: 'none', stroke: '#3fdda0', 'stroke-width': '1.4', 'stroke-linecap': 'round' }
      ]));
      wv.appendChild(joinDot);
      stage.appendChild(wv);
      return stage;
    }

    if (key === 'slide') {
      var sl = el('div', 'fv-slide');
      sl.appendChild(fvLine('fv-line--title'));
      sl.appendChild(fvLine('fv-line--med'));
      var revLine = el('span', 'fv-slide__rev');
      sl.appendChild(revLine);
      sl.appendChild(fvLine('fv-line--sm'));
      var pen = el('span', 'fv-slide__pen');
      pen.appendChild(fvSvg('0 0 14 14', [
        { d: 'M9.8 2.2l2 2-6.6 6.6-2.4.5.5-2.4z', fill: 'none', stroke: '#ecdf77', 'stroke-width': '1.4', 'stroke-linejoin': 'round' }
      ]));
      sl.appendChild(pen);
      stage.appendChild(sl);
      return stage;
    }

    if (key === 'video') {
      var vd = el('div', 'fv-video');
      var frame = el('div', 'fv-video__frame');
      frame.appendChild(fvSvg('0 0 22 22', [
        { tag: 'circle', cx: '11', cy: '11', r: '9.5', fill: 'rgba(49,134,255,0.22)', stroke: '#76a0ff', 'stroke-width': '1.3' },
        { d: 'M9 7.6L14.8 11L9 14.4Z', fill: '#ffffff' }
      ], 'fv-video__play'));
      vd.appendChild(frame);
      var sw = el('div', 'fv-video__swatches');
      sw.appendChild(el('span', 'fv-swatch fv-swatch--green'));
      sw.appendChild(el('span', 'fv-swatch fv-swatch--pink'));
      sw.appendChild(el('span', 'fv-swatch fv-swatch--gold'));
      vd.appendChild(sw);
      stage.appendChild(vd);
      return stage;
    }

    if (key === 'site') {
      var st = el('div', 'fv-minisite');
      var stTop = el('div', 'fv-minisite__pills');
      stTop.appendChild(el('span', 'fv-mpill fv-mpill--teal'));
      stTop.appendChild(el('span', 'fv-mpill fv-mpill--green'));
      st.appendChild(stTop);
      var stBar = el('div', 'fv-minisite__bar');
      stBar.appendChild(fvLine('fv-line--sm'));
      stBar.appendChild(fvSwitch('fv-switch--teal fv-switch--sm'));
      st.appendChild(stBar);
      stage.appendChild(st);
      return stage;
    }

    if (key === 'comic') {
      var cm = el('div', 'fv-comic fv-comic--cap');
      var cmP1 = el('div', 'fv-comic__panel fv-comic__panel--gold');
      cmP1.appendChild(fvSvg('0 0 44 44', [
        { tag: 'circle', cx: '31', cy: '13', r: '5', fill: '#ecdf77', opacity: '0.85' },
        { d: 'M0 44 L14 25 L26 35 L36 22 L44 44 Z', fill: 'rgba(236,223,119,0.25)' }
      ], 'fv-comic__art'));
      var cmMid = el('div', 'fv-comic__panel fv-comic__panel--blue');
      var cbub = el('span', 'fv-bubble fv-bubble--sm');
      cbub.appendChild(el('span', 'fv-bubble__d'));
      cbub.appendChild(el('span', 'fv-bubble__d'));
      cmMid.appendChild(cbub);
      var cmP3 = el('div', 'fv-comic__panel fv-comic__panel--pink');
      cmP3.appendChild(fvSvg('0 0 44 44', [
        { d: 'M22 9 L24.6 17.5 L33.5 17.5 L26.3 22.8 L29 31.5 L22 26.2 L15 31.5 L17.7 22.8 L10.5 17.5 L19.4 17.5 Z', fill: 'rgba(248,114,185,0.28)', stroke: '#f872b9', 'stroke-width': '1.2' }
      ], 'fv-comic__art'));
      cm.appendChild(cmP1);
      cm.appendChild(cmMid);
      cm.appendChild(cmP3);
      stage.appendChild(cm);
      return stage;
    }

    if (key === 'report') {
      var rp = el('div', 'fv-cap-report');
      var rpDoc = el('div', 'fv-cap-report__sheet');
      rpDoc.appendChild(fvLine('fv-line--title'));
      rpDoc.appendChild(fvLine('fv-line--full'));
      var rpBars = el('div', 'fv-minichart fv-minichart--sm');
      var rph = [9, 16, 12];
      for (var rpi = 0; rpi < rph.length; rpi++) {
        var rpb = el('span', 'fv-minichart__bar fv-minichart__bar--' + (rpi + 1));
        rpb.style.setProperty('--ch', rph[rpi] + 'px');
        rpBars.appendChild(rpb);
      }
      rpDoc.appendChild(rpBars);
      rp.appendChild(rpDoc);
      rp.appendChild(el('span', 'fv-cap-report__badge mono', 'DOC'));
      stage.appendChild(rp);
      return stage;
    }

    if (key === 'mindmap') {
      var mm = el('div', 'fv-mindmap');
      mm.appendChild(fvSvg('0 0 140 62', [
        { d: 'M70 31 L28 14 M70 31 L112 14 M70 31 L28 48 M70 31 L112 48', stroke: 'rgba(255,255,255,0.22)', 'stroke-width': '1.4', 'stroke-linecap': 'round' }
      ], 'fv-mindmap__lines'));
      mm.appendChild(el('span', 'fv-mnode fv-mnode--center'));
      mm.appendChild(el('span', 'fv-mnode fv-mnode--1'));
      mm.appendChild(el('span', 'fv-mnode fv-mnode--2'));
      mm.appendChild(el('span', 'fv-mnode fv-mnode--3'));
      mm.appendChild(el('span', 'fv-mnode fv-mnode--4'));
      stage.appendChild(mm);
      return stage;
    }

    if (key === 'camera') {
      var cam = el('div', 'fv-cam');
      var vf = el('div', 'fv-cam__vf');
      vf.appendChild(el('span', 'fv-cam__scan'));
      vf.appendChild(fvLine('fv-line--xs'));
      vf.appendChild(fvLine('fv-line--sm'));
      cam.appendChild(vf);
      var rec = el('div', 'fv-cam__rec');
      rec.appendChild(el('span', 'fv-cam__dot'));
      rec.appendChild(fvWaveBars([6, 13, 9, 14], 'fv-wave--micro fv-wave--rec'));
      cam.appendChild(rec);
      stage.appendChild(cam);
      return stage;
    }

    if (key === 'mobile-share') {
      var ms = el('div', 'fv-mobshare');
      var shCard = el('span', 'fv-mobshare__from');
      shCard.appendChild(fvSvg('0 0 20 20', [
        { d: 'M10 13.5V4.5', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.8', 'stroke-linecap': 'round' },
        { d: 'M6.8 7.5L10 4.3L13.2 7.5', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        { d: 'M4.5 11.5v3a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-3', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.5', 'stroke-linecap': 'round' }
      ]));
      ms.appendChild(shCard);
      ms.appendChild(el('span', 'fv-mobshare__trail'));
      var nbTile = el('span', 'fv-mobshare__to');
      nbTile.appendChild(svgIcon('i-gn-mini', 'fv-gn-arch'));
      ms.appendChild(nbTile);
      stage.appendChild(ms);
      return stage;
    }

    if (key === 'offline') {
      var ofl = el('div', 'fv-offline');
      ofl.appendChild(fvWaveBars([8, 16, 12, 20, 14, 10], 'fv-wave--ofl'));
      var chkC = el('span', 'fv-offline__chk');
      chkC.appendChild(fvSvg('0 0 18 18', [
        { d: 'M4.5 9.4L7.7 12.6L13.5 5.8', fill: 'none', stroke: '#000', 'stroke-width': '2.1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      ]));
      ofl.appendChild(chkC);
      stage.appendChild(ofl);
      return stage;
    }

    if (key === 'live') {
      var lv = el('div', 'fv-live');
      lv.appendChild(el('span', 'fv-live__ring fv-live__ring--1'));
      lv.appendChild(el('span', 'fv-live__ring fv-live__ring--2'));
      lv.appendChild(el('span', 'fv-live__orb'));
      stage.appendChild(lv);
      return stage;
    }

    if (key === 'share-access' || key === 'share') {
      var sa = el('div', 'fv-access');
      var lock = el('span', 'fv-access__lock');
      lock.appendChild(fvSvg('0 0 20 20', [
        { tag: 'rect', x: '4.5', y: '9', width: '11', height: '8', rx: '2.2', fill: 'rgba(118,160,255,0.2)', stroke: '#76a0ff', 'stroke-width': '1.5' },
        { d: 'M7 9V6.8a3 3 0 0 1 6 0V9', fill: 'none', stroke: '#76a0ff', 'stroke-width': '1.5', 'stroke-linecap': 'round' }
      ]));
      sa.appendChild(lock);
      var bubs = el('div', 'fv-access__bubs');
      bubs.appendChild(el('span', 'fv-vbub fv-vbub--1'));
      bubs.appendChild(el('span', 'fv-vbub fv-vbub--2'));
      bubs.appendChild(el('span', 'fv-vbub fv-vbub--3'));
      sa.appendChild(bubs);
      stage.appendChild(sa);
      return stage;
    }

    if (key === 'public-link' || key === 'link') {
      var pl = el('div', 'fv-publink');
      var gl = el('span', 'fv-publink__globe');
      gl.appendChild(fvSvg('0 0 20 20', [
        { tag: 'circle', cx: '10', cy: '10', r: '7', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.5' },
        { d: 'M3.5 10H16.5M10 3c2 1.8 3 4.2 3 7s-1 5.2-3 7c-2-1.8-3-4.2-3-7s1-5.2 3-7z', fill: 'none', stroke: '#4dd2e1', 'stroke-width': '1.15' }
      ]));
      pl.appendChild(gl);
      pl.appendChild(el('span', 'fv-publink__dash'));
      var pcard = el('span', 'fv-publink__card');
      pcard.appendChild(fvSvg('0 0 16 16', [
        { d: 'M5.5 4.2L12 8L5.5 11.8Z', fill: '#3fdda0' }
      ]));
      pl.appendChild(pcard);
      stage.appendChild(pl);
      return stage;
    }

    if (key === 'gemini-bridge' || key === 'gemini') {
      var gb = el('div', 'fv-gbridge');
      var gOrb = el('span', 'fv-gbridge__emblem fv-gbridge__emblem--gem');
      gOrb.appendChild(fvSvg('0 0 20 20', [
        { tag: 'circle', cx: '9', cy: '9', r: '5.5', fill: 'rgba(169,168,255,0.18)', stroke: '#a9a8ff', 'stroke-width': '1.7' },
        { d: 'M13.2 13.2L17 17', stroke: '#a9a8ff', 'stroke-width': '1.9', 'stroke-linecap': 'round' }
      ]));
      var track = el('span', 'fv-gbridge__beam');
      track.appendChild(el('span', 'fv-gbridge__pulse'));
      var nbOrb = el('span', 'fv-gbridge__emblem fv-gbridge__emblem--nb');
      nbOrb.appendChild(svgIcon('i-gn-mini', 'fv-gn-arch'));
      gb.appendChild(gOrb);
      gb.appendChild(track);
      gb.appendChild(nbOrb);
      stage.appendChild(gb);
      return stage;
    }

    if (key === 'queue-bell' || key === 'clock') {
      var qb = el('div', 'fv-queue');
      var clk = el('span', 'fv-queue__clock');
      clk.appendChild(fvSvg('0 0 28 28', [
        { tag: 'circle', cx: '14', cy: '14', r: '10.5', fill: 'rgba(236,223,119,0.1)', stroke: '#ecdf77', 'stroke-width': '1.6' },
        { d: 'M14 8.5V14', stroke: '#ecdf77', 'stroke-width': '1.7', 'stroke-linecap': 'round' },
        { d: 'M14 14L18 16', stroke: '#76a0ff', 'stroke-width': '1.7', 'stroke-linecap': 'round' }
      ], 'fv-queue__dial'));
      qb.appendChild(clk);
      var bellPill = el('span', 'fv-queue__bell');
      bellPill.appendChild(fvSvg('0 0 18 18', [
        { d: 'M9 3.2a4 4 0 0 0-4 4v3.1L3.6 12h10.8L13 10.3V7.2a4 4 0 0 0-4-4z', fill: 'none', stroke: '#e6e6e6', 'stroke-width': '1.4', 'stroke-linejoin': 'round' },
        { d: 'M7.5 14a1.7 1.7 0 0 0 3 0', fill: 'none', stroke: '#e6e6e6', 'stroke-width': '1.4', 'stroke-linecap': 'round' }
      ]));
      bellPill.appendChild(el('span', 'fv-queue__dot'));
      qb.appendChild(bellPill);
      stage.appendChild(qb);
      return stage;
    }

    if (key === 'analytics') {
      var an = el('div', 'fv-analytics');
      var dots = el('div', 'fv-analytics__dots');
      dots.appendChild(el('span', 'fv-adot fv-adot--1'));
      dots.appendChild(el('span', 'fv-adot fv-adot--2'));
      dots.appendChild(el('span', 'fv-adot fv-adot--3'));
      an.appendChild(dots);
      an.appendChild(fvSvg('0 0 88 34', [
        { d: 'M4 28 L20 22 L36 25 L54 13 L70 15 L84 6', fill: 'none', stroke: '#3fdda0', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        { tag: 'circle', cx: '84', cy: '6', r: '3', fill: '#3fdda0' }
      ], 'fv-analytics__spark'));
      stage.appendChild(an);
      return stage;
    }

    if (key === 'usage-meter') {
      var um = el('div', 'fv-usage');
      var dial = el('span', 'fv-usage__dial');
      dial.appendChild(fvSvg('0 0 38 38', [
        { tag: 'circle', cx: '19', cy: '19', r: '14', fill: 'none', stroke: 'rgba(255,255,255,0.12)', 'stroke-width': '3.2' },
        { tag: 'circle', cx: '19', cy: '19', r: '14', fill: 'none', stroke: '#3186ff', 'stroke-width': '3.2', 'stroke-linecap': 'round', 'stroke-dasharray': '58 88', transform: 'rotate(-90 19 19)' }
      ], 'fv-usage__svg'));
      dial.appendChild(el('span', 'fv-usage__lbl mono', '5h'));
      um.appendChild(dial);
      var tiers = el('div', 'fv-usage__tiers');
      var th = [10, 16, 24, 32];
      for (var ti = 0; ti < th.length; ti++) {
        var tbBar = el('span', 'fv-usage__bar fv-usage__bar--' + (ti + 1));
        tbBar.style.setProperty('--ch', th[ti] + 'px');
        tiers.appendChild(tbBar);
      }
      um.appendChild(tiers);
      stage.appendChild(um);
      return stage;
    }

    /* Calm fallback visual */
    var fb = el('div', 'fv-live');
    fb.appendChild(el('span', 'fv-live__ring fv-live__ring--1'));
    fb.appendChild(el('span', 'fv-live__orb'));
    stage.appendChild(fb);
    return stage;
  }

  function buildCapabilityGridSection(cg) {
    if (!cg || !Array.isArray(cg.groups) || !cg.groups.length) return null;

    var groups = cg.groups;
    if (state.activeCapTabIdx >= groups.length) state.activeCapTabIdx = 0;

    var wrap = el('div', 'cap-grid-block stage-col');
    wrap.id = 'capabilities';

    var head = el('header', 'section-head section-head--compact');
    if (cg.eyebrow) head.appendChild(el('p', 'eyebrow', cg.eyebrow));
    head.appendChild(el('h3', 'section-title section-title--sm', cg.title || 'Everything Gemini Notebook can do'));
    if (cg.subtitle) head.appendChild(elRich('p', 'section-sub', cg.subtitle));
    wrap.appendChild(head);

    var tablist = el('div', 'cap-tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', cg.title || 'Feature explorer categories');

    var panelHost = el('div', 'cap-panel-host');

    function renderActiveCapTab() {
      var activeGrpIdx = state.activeCapTabIdx;
      var activeGrp = groups[activeGrpIdx] || groups[0];
      var tabs = tablist.querySelectorAll('.cap-tab');
      for (var t = 0; t < tabs.length; t++) {
        var on = t === activeGrpIdx;
        tabs[t].classList.toggle('is-active', on);
        tabs[t].setAttribute('aria-selected', on ? 'true' : 'false');
        tabs[t].tabIndex = on ? 0 : -1;
      }

      panelHost.innerHTML = '';
      var cardsGrid = el('div', 'cap-cards-grid');
      cardsGrid.setAttribute('role', 'tabpanel');

      var gItems = Array.isArray(activeGrp.items) ? activeGrp.items : [];
      for (var j = 0; j < gItems.length; j++) {
        (function (it, itemIdx) {
          var card = el('article', 'cap-card');
          var visualKey = resolveCapVisualKey(it, activeGrpIdx, itemIdx);
          card.appendChild(buildFeatureVisual(visualKey));

          var body = el('div', 'cap-card__body');
          var headRow = el('div', 'cap-card__head');
          headRow.appendChild(el('h4', 'cap-card__title', it.name || ''));

          if (it.href) {
            var isHash = it.href.charAt(0) === '#';
            var jumpLink = el('a', 'cap-card__jump');
            jumpLink.href = it.href;
            jumpLink.setAttribute('aria-label', it.name || 'Jump to lesson');
            if (!isHash) {
              jumpLink.target = '_blank';
              jumpLink.rel = 'noopener noreferrer';
            } else {
              jumpLink.addEventListener('click', function (ev) {
                ev.preventDefault();
                pushReturnPoint();
                scrollToTarget(it.href.slice(1));
              });
            }
            jumpLink.appendChild(svgIcon(isHash ? 'i-arrow-right' : 'i-arrow', isHash ? 'ico--directional' : 'ico--arrow'));
            headRow.appendChild(jumpLink);
          }

          body.appendChild(headRow);
          if (it.desc) body.appendChild(elRich('p', 'cap-card__desc', it.desc));

          if (it.spotKey && NB_SPOT_CONFIGS[it.spotKey]) {
            var foot = el('div', 'cap-card__foot');
            foot.appendChild(createShowInNotebookBtn(it.spotKey, 'show-in-nb-btn--card'));
            body.appendChild(foot);
          }

          card.appendChild(body);
          cardsGrid.appendChild(card);
        })(gItems[j], j);
      }

      panelHost.appendChild(cardsGrid);
    }

    for (var g = 0; g < groups.length; g++) {
      (function (idx) {
        var grp = groups[idx] || {};
        var count = Array.isArray(grp.items) ? grp.items.length : 0;
        var label = grp.tabLabel || grp.paneTag || grp.title || ('Group ' + (idx + 1));
        var btn = el('button', 'cap-tab' + (idx === state.activeCapTabIdx ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', idx === state.activeCapTabIdx ? 'true' : 'false');
        btn.tabIndex = idx === state.activeCapTabIdx ? 0 : -1;
        btn.appendChild(el('span', '', label));
        if (count) btn.appendChild(el('span', 'cap-tab__count mono', String(count)));
        btn.addEventListener('click', function () {
          state.activeCapTabIdx = idx;
          renderActiveCapTab();
        });
        btn.addEventListener('keydown', function (ev) {
          var isRtl = document.documentElement.getAttribute('dir') === 'rtl';
          var nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
          var prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
          if (ev.key === nextKey) {
            ev.preventDefault();
            state.activeCapTabIdx = (idx + 1) % groups.length;
            renderActiveCapTab();
            tablist.querySelectorAll('.cap-tab')[state.activeCapTabIdx].focus();
          } else if (ev.key === prevKey) {
            ev.preventDefault();
            state.activeCapTabIdx = (idx - 1 + groups.length) % groups.length;
            renderActiveCapTab();
            tablist.querySelectorAll('.cap-tab')[state.activeCapTabIdx].focus();
          }
        });
        tablist.appendChild(btn);
      })(g);
    }

    wrap.appendChild(tablist);
    wrap.appendChild(panelHost);
    renderActiveCapTab();
    return wrap;
  }

  /* --------------------------------------------------------------------------
     8E. Interactive Swipeable / Flickable 3D Spring Gemini Notebook Logo (#closer)
         3 separated verbatim official arch layers + damped RAF spring physics
         + velocity-driven Luminous iridescent sheen + sparkle motes + tap wave!
     -------------------------------------------------------------------------- */
  function buildArchLayerSvg(layerIdx) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 183 132');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');

    var defs = document.createElementNS(ns, 'defs');
    var sheenId = 'gn-toy-sheen-' + layerIdx;
    var sheenGrad = document.createElementNS(ns, 'linearGradient');
    sheenGrad.setAttribute('id', sheenId);
    sheenGrad.setAttribute('x1', '0%');
    sheenGrad.setAttribute('y1', '0%');
    sheenGrad.setAttribute('x2', '100%');
    sheenGrad.setAttribute('y2', '100%');
    var stops = [
      ['0%', '#3186ff'],
      ['22%', '#a9a8ff'],
      ['44%', '#4dd2e1'],
      ['66%', '#3fdda0'],
      ['84%', '#ecdf77'],
      ['100%', '#f872b9']
    ];
    for (var s = 0; s < stops.length; s++) {
      var st = document.createElementNS(ns, 'stop');
      st.setAttribute('offset', stops[s][0]);
      st.setAttribute('stop-color', stops[s][1]);
      sheenGrad.appendChild(st);
    }
    defs.appendChild(sheenGrad);

    if (layerIdx === 2) {
      var rad = document.createElementNS(ns, 'radialGradient');
      rad.setAttribute('id', 'gn-toy-inner-rad');
      rad.setAttribute('cx', '0');
      rad.setAttribute('cy', '0');
      rad.setAttribute('r', '1');
      rad.setAttribute('gradientTransform', 'matrix(-66.3048 3.99424 -5.65071 -93.8 91.7156 105.008)');
      rad.setAttribute('gradientUnits', 'userSpaceOnUse');
      var rs1 = document.createElementNS(ns, 'stop');
      rs1.setAttribute('offset', '0.566674');
      rs1.setAttribute('stop-color', '#76BBFF');
      var rs2 = document.createElementNS(ns, 'stop');
      rs2.setAttribute('offset', '1');
      rs2.setAttribute('stop-color', '#A9A8FF');
      rad.appendChild(rs1);
      rad.appendChild(rs2);
      defs.appendChild(rad);
    }

    var clip = document.createElementNS(ns, 'clipPath');
    var clipId = 'gn-toy-clip-' + layerIdx;
    clip.setAttribute('id', clipId);
    var crect = document.createElementNS(ns, 'rect');
    crect.setAttribute('width', '183');
    crect.setAttribute('height', '132');
    crect.setAttribute('fill', 'white');
    clip.appendChild(crect);
    defs.appendChild(clip);
    svg.appendChild(defs);

    var g = document.createElementNS(ns, 'g');
    g.setAttribute('clip-path', 'url(#' + clipId + ')');

    var sheenG = document.createElementNS(ns, 'g');
    sheenG.setAttribute('class', 'gn-toy__sheen');

    if (layerIdx === 0) {
      /* Outer Arch (Verbatim Official Geometry + matching left foot when fanned in 3D) */
      var pOut = document.createElementNS(ns, 'path');
      pOut.setAttribute('d', 'M11.1833 96.9908L11.1406 91.3642C11.1406 46.9808 47.1214 11 91.5048 11C135.888 11 171.869 46.9808 171.869 91.3642V96.9908');
      pOut.setAttribute('stroke', '#3186FF');
      pOut.setAttribute('stroke-width', '20.7701');
      pOut.setAttribute('stroke-miterlimit', '10');
      var legOutL = document.createElementNS(ns, 'path');
      legOutL.setAttribute('d', 'M21.5783 125.379C21.5781 128.688 18.8957 131.37 15.5871 131.37H6.79898C3.49033 131.37 0.807938 128.688 0.807768 125.379V96.9883H21.5783V125.379Z');
      legOutL.setAttribute('fill', '#3186FF');
      var legOut = document.createElementNS(ns, 'path');
      legOut.setAttribute('d', 'M182.229 125.379C182.229 128.688 179.546 131.37 176.237 131.37L167.45 131.37C164.141 131.37 161.458 128.688 161.458 125.379L161.458 96.9883L182.229 96.9883L182.229 125.379Z');
      legOut.setAttribute('fill', '#3186FF');
      g.appendChild(pOut);
      g.appendChild(legOutL);
      g.appendChild(legOut);

      var sOut = pOut.cloneNode(false);
      sOut.setAttribute('stroke', 'url(#' + sheenId + ')');
      var sLegOutL = legOutL.cloneNode(false);
      sLegOutL.setAttribute('fill', 'url(#' + sheenId + ')');
      var sLegOut = legOut.cloneNode(false);
      sLegOut.setAttribute('fill', 'url(#' + sheenId + ')');
      sheenG.appendChild(sOut);
      sheenG.appendChild(sLegOutL);
      sheenG.appendChild(sLegOut);
    } else if (layerIdx === 1) {
      /* Middle Arch (Verbatim Official Geometry + matching left foot when fanned in 3D) */
      var pMid = document.createElementNS(ns, 'path');
      pMid.setAttribute('d', 'M11.174 96.99L11.1406 92.5904C11.1406 57.8861 39.807 30.7158 73.979 30.7158C108.151 30.7158 135.854 58.4184 135.854 92.5904L135.847 96.99');
      pMid.setAttribute('stroke', '#4FA0FF');
      pMid.setAttribute('stroke-width', '20.7701');
      pMid.setAttribute('stroke-miterlimit', '10');
      var legMidL = document.createElementNS(ns, 'path');
      legMidL.setAttribute('d', 'M21.5783 125.379C21.5781 128.688 18.8957 131.37 15.5871 131.37H6.79898C3.49033 131.37 0.807938 128.688 0.807768 125.379V96.9883H21.5783V125.379Z');
      legMidL.setAttribute('fill', '#4FA0FF');
      var legMid = document.createElementNS(ns, 'path');
      legMid.setAttribute('d', 'M146.232 125.379C146.232 128.688 143.55 131.37 140.241 131.37L131.454 131.37C128.145 131.37 125.462 128.688 125.462 125.379L125.462 96.9883L146.232 96.9883L146.232 125.379Z');
      legMid.setAttribute('fill', '#4FA0FF');
      g.appendChild(pMid);
      g.appendChild(legMidL);
      g.appendChild(legMid);

      var sMid = pMid.cloneNode(false);
      sMid.setAttribute('stroke', 'url(#' + sheenId + ')');
      var sLegMidL = legMidL.cloneNode(false);
      sLegMidL.setAttribute('fill', 'url(#' + sheenId + ')');
      var sLegMid = legMid.cloneNode(false);
      sLegMid.setAttribute('fill', 'url(#' + sheenId + ')');
      sheenG.appendChild(sMid);
      sheenG.appendChild(sLegMidL);
      sheenG.appendChild(sLegMid);
    } else {
      /* Inner Arch (Verbatim Official Geometry) */
      var pIn = document.createElementNS(ns, 'path');
      pIn.setAttribute('d', 'M54.1701 40.3701C84.8 40.3702 109.699 64.9027 110.293 95.3906H110.313V125.379C110.313 128.688 107.63 131.37 104.321 131.37H95.5334C92.2247 131.37 89.5423 128.688 89.5421 125.379V96.5049C89.5352 76.9737 73.7013 61.1398 54.1701 61.1396C35.9048 61.1397 21.5304 75.3879 21.5304 92.3428V125.379C21.5781 128.688 18.8957 131.37 15.5871 131.37H6.79898C3.49033 131.37 0.807938 128.688 0.807768 125.379V91.4414C1.17257 77.2293 6.49593 64.6332 15.7404 55.4346C25.5006 45.7229 39.0511 40.3701 54.1701 40.3701Z');
      pIn.setAttribute('fill', 'url(#gn-toy-inner-rad)');
      g.appendChild(pIn);

      var sIn = pIn.cloneNode(false);
      sIn.setAttribute('fill', 'url(#' + sheenId + ')');
      sheenG.appendChild(sIn);
    }

    g.appendChild(sheenG);
    svg.appendChild(g);
    return { svg: svg, sheenEl: sheenG, gradEl: sheenGrad };
  }

  function mountCloserLogoToy(hintText) {
    var closerInner = document.querySelector('#closer .closer__inner');
    if (!closerInner) return;

    /* If already mounted, just update localized hint text */
    var existingToy = closerInner.querySelector('.gn-toy');
    if (existingToy) {
      var hEl = existingToy.querySelector('.gn-toy__hint');
      if (hEl && hintText) hEl.textContent = hintText;
      return;
    }

    var staticSvg = closerInner.querySelector('.gn-logo--xl');
    var toy = el('div', 'gn-toy');
    var stage = el('div', 'gn-toy__stage');
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('aria-label', hintText || 'Interactive Gemini Notebook logo');

    var motesWrap = el('div', 'gn-toy__motes');
    motesWrap.setAttribute('aria-hidden', 'true');
    stage.appendChild(motesWrap);

    var scene = el('div', 'gn-toy__scene');
    var archConfigs = [
      { k: 130, d: 11.5, baseZ: 0, fanMul: 0.45 },
      { k: 175, d: 13.5, baseZ: 12, fanMul: 0.90 },
      { k: 225, d: 15.5, baseZ: 24, fanMul: 1.45 }
    ];
    var layers = [];
    for (var i = 0; i < 3; i++) {
      var archWrap = el('div', 'gn-toy__arch');
      var built = buildArchLayerSvg(i);
      archWrap.appendChild(built.svg);
      scene.appendChild(archWrap);
      layers.push({
        el: archWrap,
        sheenEl: built.sheenEl,
        gradEl: built.gradEl,
        k: archConfigs[i].k,
        d: archConfigs[i].d,
        baseZ: archConfigs[i].baseZ,
        fanMul: archConfigs[i].fanMul,
        rx: 0, ry: 0, rz: 0, tx: 0, ty: 0, tz: 0, sx: 1, sy: 1,
        vrx: 0, vry: 0, vrz: 0, vtx: 0, vty: 0, vtz: 0, vsx: 0, vsy: 0
      });
    }
    stage.appendChild(scene);
    toy.appendChild(stage);
    toy.appendChild(el('span', 'gn-toy__hint', hintText || 'Try swiping or tapping the logo'));

    if (staticSvg && staticSvg.parentNode) {
      staticSvg.parentNode.replaceChild(toy, staticSvg);
    } else {
      closerInner.insertBefore(toy, closerInner.firstChild);
    }

    var MOTE_COLORS = ['#3186ff', '#76a0ff', '#a9a8ff', '#4dd2e1', '#3fdda0', '#ecdf77', '#f872b9'];
    var dragging = false;
    var activePointerId = null;
    var startX = 0;
    var startY = 0;
    var lastX = 0;
    var lastY = 0;
    var lastT = 0;
    var totalDrag = 0;
    var vx = 0;
    var vy = 0;
    var targetRx = 0;
    var targetRy = 0;
    var targetRz = 0;
    var targetTx = 0;
    var targetTy = 0;
    var rafId = null;
    var prevFrameT = 0;
    var gradPhase = 0;

    function markInteracted() {
      if (!toy.classList.contains('is-interacted')) {
        toy.classList.add('is-interacted');
      }
    }

    function emitMotes(count, dirX, dirY) {
      if (prefersReducedMotion()) return;
      for (var m = 0; m < count; m++) {
        var mote = el('span', 'gn-toy__mote');
        var angle = Math.atan2(dirY || 0, dirX || 1) + (Math.random() - 0.5) * (dirX || dirY ? 2.4 : Math.PI * 2);
        var dist = 36 + Math.random() * 58;
        var mx = Math.cos(angle) * dist;
        var my = Math.sin(angle) * dist;
        var size = 4 + Math.random() * 4.5;
        mote.style.setProperty('--mx', mx.toFixed(1) + 'px');
        mote.style.setProperty('--my', my.toFixed(1) + 'px');
        mote.style.setProperty('--ms', size.toFixed(1) + 'px');
        mote.style.setProperty('--mc', MOTE_COLORS[m % MOTE_COLORS.length]);
        motesWrap.appendChild(mote);
        (function (node) {
          window.setTimeout(function () {
            if (node.parentNode) node.parentNode.removeChild(node);
          }, 720);
        })(mote);
      }
    }

    function startLoop() {
      if (rafId !== null) return;
      prevFrameT = performance.now();
      rafId = window.requestAnimationFrame(stepPhysics);
    }

    function stepPhysics(now) {
      var dt = Math.min(0.032, Math.max(0.004, (now - prevFrameT) / 1000));
      prevFrameT = now;

      var totalEnergy = 0;
      var maxSpeed = 0;

      for (var i = 0; i < layers.length; i++) {
        var L = layers[i];
        var tRx = dragging ? targetRx * (0.75 + i * 0.24) : 0;
        var tRy = dragging ? targetRy * (0.75 + i * 0.24) : 0;
        var tRz = dragging ? targetRz * (0.70 + i * 0.25) : 0;
        var tTx = dragging ? targetTx * L.fanMul : 0;
        var tTy = dragging ? targetTy * L.fanMul : 0;
        var tTz = dragging ? (L.baseZ + i * 10) : 0;
        var tSx = dragging ? 1.04 : 1;
        var tSy = dragging ? 0.96 : 1;

        /* Damped harmonic spring integration */
        L.vrx += ((tRx - L.rx) * L.k - L.vrx * L.d) * dt;
        L.vry += ((tRy - L.ry) * L.k - L.vry * L.d) * dt;
        L.vrz += ((tRz - L.rz) * L.k - L.vrz * L.d) * dt;
        L.vtx += ((tTx - L.tx) * L.k - L.vtx * L.d) * dt;
        L.vty += ((tTy - L.ty) * L.k - L.vty * L.d) * dt;
        L.vtz += ((tTz - L.tz) * L.k - L.vtz * L.d) * dt;
        L.vsx += ((tSx - L.sx) * (L.k * 1.15) - L.vsx * L.d) * dt;
        L.vsy += ((tSy - L.sy) * (L.k * 1.15) - L.vsy * L.d) * dt;

        L.rx += L.vrx * dt;
        L.ry += L.vry * dt;
        L.rz += L.vrz * dt;
        L.tx += L.vtx * dt;
        L.ty += L.vty * dt;
        L.tz += L.vtz * dt;
        L.sx += L.vsx * dt;
        L.sy += L.vsy * dt;

        var speed = Math.abs(L.vrx) + Math.abs(L.vry) + Math.abs(L.vrz) + (Math.abs(L.vtx) + Math.abs(L.vty)) * 2;
        if (speed > maxSpeed) maxSpeed = speed;

        var extraZ = Math.min(28, speed * 0.035) * (i * 0.7);
        L.el.style.transform =
          'translate3d(' + L.tx.toFixed(2) + 'px,' + L.ty.toFixed(2) + 'px,' + (L.tz + extraZ).toFixed(2) + 'px) ' +
          'rotateX(' + L.rx.toFixed(2) + 'deg) rotateY(' + L.ry.toFixed(2) + 'deg) rotateZ(' + L.rz.toFixed(2) + 'deg) ' +
          'scale(' + L.sx.toFixed(3) + ',' + L.sy.toFixed(3) + ')';

        totalEnergy +=
          Math.abs(L.rx) + Math.abs(L.ry) + Math.abs(L.rz) +
          Math.abs(L.tx) + Math.abs(L.ty) + Math.abs(L.tz) +
          Math.abs(L.sx - 1) * 60 + Math.abs(L.sy - 1) * 60 +
          speed * 0.08;
      }

      /* Velocity-driven Luminous iridescent liquid sheen (0 at rest -> matte official logo!) */
      var sheenAlpha = Math.min(0.92, Math.max(0, (maxSpeed - 18) / 260));
      gradPhase = (gradPhase + dt * (40 + maxSpeed * 0.6)) % 360;
      for (var k = 0; k < layers.length; k++) {
        layers[k].sheenEl.style.opacity = sheenAlpha.toFixed(3);
        if (sheenAlpha > 0.02) {
          layers[k].gradEl.setAttribute('gradientTransform', 'rotate(' + (gradPhase + k * 24).toFixed(1) + ' 0.5 0.5)');
        }
      }

      if (dragging || totalEnergy > 0.14) {
        rafId = window.requestAnimationFrame(stepPhysics);
      } else {
        for (var r = 0; r < layers.length; r++) {
          layers[r].rx = layers[r].ry = layers[r].rz = layers[r].tx = layers[r].ty = layers[r].tz = 0;
          layers[r].sx = layers[r].sy = 1;
          layers[r].vrx = layers[r].vry = layers[r].vrz = layers[r].vtx = layers[r].vty = layers[r].vtz = layers[r].vsx = layers[r].vsy = 0;
          layers[r].el.style.transform = '';
          layers[r].sheenEl.style.opacity = '0';
        }
        rafId = null;
      }
    }

    function triggerTapWave() {
      markInteracted();
      if (navigator && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(10); } catch (e) { /* Ignore */ }
      }
      if (prefersReducedMotion()) {
        scene.style.transform = 'scale(1.06)';
        window.setTimeout(function () { scene.style.transform = ''; }, 140);
        return;
      }
      /* Snappy 1 -> 2 -> 3 elastic wave bounce rippling across the 3 arches */
      for (var i = 0; i < layers.length; i++) {
        (function (idx) {
          window.setTimeout(function () {
            var L = layers[idx];
            L.vty -= 210 + idx * 35;
            L.vrx += 180 + idx * 45;
            L.vry += (idx - 1) * 160;
            L.vsx += 2.2;
            L.vsy -= 1.6;
            L.vtz += 190 * (idx + 1);
            startLoop();
          }, idx * 65);
        })(i);
      }
      emitMotes(5, 0, -1);
    }

    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      dragging = true;
      activePointerId = ev.pointerId;
      startX = lastX = ev.clientX;
      startY = lastY = ev.clientY;
      lastT = performance.now();
      totalDrag = 0;
      vx = 0;
      vy = 0;
      markInteracted();
      stage.classList.add('is-grabbing');
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* Ignore */ }
      }
      startLoop();
    });

    stage.addEventListener('pointermove', function (ev) {
      if (!dragging || ev.pointerId !== activePointerId) return;
      var now = performance.now();
      var dt = Math.max(0.008, (now - lastT) / 1000);
      var dx = ev.clientX - lastX;
      var dy = ev.clientY - lastY;
      totalDrag += Math.hypot(dx, dy);
      vx = vx * 0.45 + (dx / dt) * 0.55;
      vy = vy * 0.45 + (dy / dt) * 0.55;
      lastX = ev.clientX;
      lastY = ev.clientY;
      lastT = now;

      if (!prefersReducedMotion()) {
        var relX = ev.clientX - startX;
        var relY = ev.clientY - startY;
        targetRy = Math.max(-55, Math.min(55, relX * 0.48));
        targetRx = Math.max(-42, Math.min(42, -relY * 0.42));
        targetRz = Math.max(-24, Math.min(24, relX * 0.14));
        targetTx = Math.max(-26, Math.min(26, relX * 0.22));
        targetTy = Math.max(-18, Math.min(18, relY * 0.18));
      }
    });

    function finishDrag(ev) {
      if (!dragging || (activePointerId !== null && ev.pointerId !== activePointerId)) return;
      dragging = false;
      activePointerId = null;
      stage.classList.remove('is-grabbing');
      targetRx = targetRy = targetRz = targetTx = targetTy = 0;

      if (totalDrag < 7) {
        triggerTapWave();
        return;
      }

      if (!prefersReducedMotion()) {
        var speedMag = Math.hypot(vx, vy);
        var clampedVx = Math.max(-2200, Math.min(2200, vx));
        var clampedVy = Math.max(-2200, Math.min(2200, vy));
        for (var i = 0; i < layers.length; i++) {
          var L = layers[i];
          var mul = 0.62 + i * 0.28;
          L.vry += clampedVx * 0.62 * mul;
          L.vrx += -clampedVy * 0.48 * mul;
          L.vrz += clampedVx * 0.22 * mul;
          L.vtx += clampedVx * 0.08 * L.fanMul;
          L.vty += clampedVy * 0.07 * L.fanMul;
          L.vtz += Math.min(340, speedMag * 0.18) * (i + 0.5);
        }
        if (speedMag > 320) {
          emitMotes(Math.min(10, Math.max(6, Math.round(speedMag / 180))), clampedVx, clampedVy);
          if (navigator && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(12); } catch (e) { /* Ignore */ }
          }
        }
        startLoop();
      }
    }

    stage.addEventListener('pointerup', finishDrag);
    stage.addEventListener('pointercancel', finishDrag);
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        triggerTapWave();
      }
    });
  }

  /* --------------------------------------------------------------------------
     9. Render Progressive Modules (Synchronized 2-Col Walkthroughs + Jump Rail)
     -------------------------------------------------------------------------- */
  function extractStepParts(rawStep) {
    if (rawStep && typeof rawStep === 'object') {
      return {
        pane: rawStep.pane || '',
        lead: rawStep.title || rawStep.label || '',
        desc: rawStep.text || rawStep.desc || rawStep.body || ''
      };
    }
    var cleaned = String(rawStep == null ? '' : rawStep)
      .replace(/^Step\s+\d+\s*[:.]\s*/i, '')
      .trim();
    var m = cleaned.match(/^([^:\uff1a\[]+?)\s*[:\uff1a]\s*(.+)$/);
    if (m && m[1].length >= 2 && m[1].length <= 44 && m[1].indexOf('http') === -1) {
      return {
        pane: '',
        lead: m[1],
        desc: m[2]
      };
    }
    return { pane: '', lead: '', desc: cleaned };
  }

  function wireConceptSync(syncWrap, stepBtns, visualSlot) {
    if (!syncWrap || !stepBtns.length || !visualSlot) return;

    function activateStepButton(btnIdx, isPaused, restartProgress) {
      var safeIdx = Math.max(0, Math.min(btnIdx, stepBtns.length - 1));
      syncWrap.classList.toggle('is-paused', Boolean(isPaused));

      for (var i = 0; i < stepBtns.length; i++) {
        var on = i === safeIdx;
        stepBtns[i].classList.toggle('is-active', on);
        stepBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on && restartProgress && !isPaused) {
          var prog = stepBtns[i].querySelector('.sync-step__progress');
          if (prog) {
            prog.classList.remove('is-running');
            void prog.offsetWidth;
            prog.classList.add('is-running');
          }
        }
      }
    }

    /* Initial highlight on step 0 */
    activateStepButton(0, false, true);

    /* Lockstep listener from animations.js */
    visualSlot.addEventListener('gna:stepchange', function (ev) {
      var detail = (ev && ev.detail) || {};
      var targetIdx = detail.source === 'user' && typeof detail.requestedIndex === 'number'
        ? detail.requestedIndex
        : (detail.step < stepBtns.length ? detail.step : (detail.step % stepBtns.length));
      activateStepButton(targetIdx, Boolean(detail.paused), detail.source !== 'toggle');
    });

    /* Click any step row -> immediately jump animation + pause auto-advance */
    for (var b = 0; b < stepBtns.length; b++) {
      (function (idx, btn) {
        btn.addEventListener('click', function () {
          var stageEl = visualSlot.querySelector('.gna-stage');
          activateStepButton(idx, true, false);
          if (stageEl && window.GN_ANIMATIONS && typeof window.GN_ANIMATIONS.setStep === 'function') {
            window.GN_ANIMATIONS.setStep(stageEl, idx, {
              pause: true,
              source: 'user',
              requestedIndex: idx
            });
          }
        });
      })(b, stepBtns[b]);
    }
  }

  function renderModules() {
    var loc = state.locale;
    var modules = Array.isArray(loc.modules) ? loc.modules : [];
    var menuPanel = $('courseMenuPanel');
    var mobLessons = $('mobLessonList');
    var root = $('modulesRoot');
    var media = mediaRegistry();
    if (!root) return;

    root.innerHTML = '';
    if (menuPanel) menuPanel.innerHTML = '';
    if (mobLessons) mobLessons.innerHTML = '';

    for (var i = 0; i < modules.length; i++) {
      var mod = modules[i];
      var modId = mod.id || ('mod-' + i);
      var modNum = mod.num || (i < 10 ? ('0' + i) : String(i));

      /* 1. Desktop Topbar Course Dropdown Menu Item (Zero Pills!) */
      if (menuPanel) {
        var item = el('a', 'lesson-menu__item' + (state.activeModuleId === modId ? ' is-active' : '') + (state.visitedModules[modId] ? ' is-visited' : ''));
        item.href = '#' + modId;
        item.setAttribute('role', 'menuitem');
        item.setAttribute('data-mod-item', modId);
        item.appendChild(el('span', 'lesson-menu__num mono', modNum));
        item.appendChild(el('span', 'lesson-menu__title', mod.title || ''));
        var meta = el('span', 'lesson-menu__meta mono');
        if (mod.readTime) meta.appendChild(el('span', '', mod.readTime));
        meta.appendChild(el('span', 'lesson-menu__dot'));
        item.appendChild(meta);
        menuPanel.appendChild(item);
      }

      /* 2. Mobile Single Drawer Vertical Lesson Link */
      if (mobLessons) {
        var mLink = el('a', 'mob-drawer__lesson' + (state.activeModuleId === modId ? ' is-active' : ''));
        mLink.href = '#' + modId;
        mLink.setAttribute('data-mod-item', modId);
        mLink.appendChild(el('span', 'mob-drawer__lesson-num mono', modNum));
        mLink.appendChild(el('span', 'mob-drawer__lesson-title', mod.title || ''));
        if (mod.readTime) mLink.appendChild(el('span', 'mob-drawer__lesson-time mono', mod.readTime));
        mobLessons.appendChild(mLink);
      }

      /* Module Article */
      var article = el('article', 'module-block');
      article.id = modId;
      article.setAttribute('data-module-id', modId);

      /* Header in Prose Column (ZERO giant distracting audio card above visuals!) */
      var header = el('header', 'prose-col');
      var topRow = el('div', 'module-head__top');
      var metaRow = el('div', 'module-head__meta');
      metaRow.appendChild(el('span', 'module-num-badge mono', modNum + (mod.readTime ? ' · ' + mod.readTime : '')));
      if (mod.kicker) metaRow.appendChild(el('span', 'module-kicker mono', mod.kicker));
      topRow.appendChild(metaRow);

      var modAudioId = (mod.audio && mod.audio.id) || ('aud-' + modId);
      var modAudioDur = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, modAudioId)) ||
        (mod.audio && mod.audio.duration) || '0:35';
      var primaryVisualRef = { el: null };

      /* Compact subtle Listen & follow pill in header across all lessons (zero giant distracting card!) */
      if (mod.audio) {
        (function (aId, aTitle, aDur, visRef) {
          var ui = loc.ui || {};
          var pill = el('button', 'module-listen-pill');
          pill.type = 'button';
          pill.setAttribute('data-audio-bind', aId);
          pill.setAttribute('aria-pressed', 'false');
          pill.appendChild(svgIcon('i-play', 'ico--play'));
          pill.appendChild(svgIcon('i-pause', 'ico--pause'));
          pill.appendChild(el('span', '', ui.listenPill || 'Listen & follow'));
          pill.appendChild(el('span', 'module-listen-pill__dur mono', aDur));
          pill.addEventListener('click', function () {
            playSyncedTrack({
              audioId: aId,
              title: aTitle,
              durationLabel: aDur,
              visualSlot: visRef.el || null
            });
          });
          topRow.appendChild(pill);
        })(modAudioId, (mod.audio && mod.audio.title) || mod.title, modAudioDur, primaryVisualRef);
      }

      header.appendChild(topRow);
      header.appendChild(el('h2', 'module-title', mod.title || ''));
      if (mod.summary) header.appendChild(elRich('p', 'module-summary', mod.summary));
      article.appendChild(header);

      /* Concepts: Visual-First Synchronized 2-Column Walkthroughs OR Clean Prose */
      var conceptsWrap = el('div', 'module-concepts');
      var concepts = Array.isArray(mod.concepts) ? mod.concepts : [];
      for (var c = 0; c < concepts.length; c++) {
        var concept = concepts[c];
        var cBlock = el('div', 'concept-block');
        if (concept.id) cBlock.id = concept.id;

        var hasSteps = Array.isArray(concept.steps) && concept.steps.length > 0;
        var hasBullets = Array.isArray(concept.bullets) && concept.bullets.length > 0;
        var syncItems = hasSteps ? concept.steps : (hasBullets ? concept.bullets : []);

        if (concept.animId && syncItems.length > 0) {
          /* Visual-First 2-Column Synchronized Walkthrough (.concept-sync) */
          var syncWrap = el('div', 'concept-sync');

          var syncHead = el('div', 'concept-sync__head');
          if (concept.title) syncHead.appendChild(el('h3', 'concept-sync__title', concept.title));
          var syncBodies = Array.isArray(concept.body) ? concept.body : [];
          for (var sb = 0; sb < syncBodies.length; sb++) {
            syncHead.appendChild(elRich('p', 'concept-sync__intro', syncBodies[sb]));
          }
          syncWrap.appendChild(syncHead);

          var syncGrid = el('div', 'concept-sync__grid');

          /* Left Column (42% desktop, below visual on mobile): Clickable Numbered Steps */
          var stepsCol = el('div', 'concept-sync__steps');
          var stepBtns = [];
          for (var sIdx = 0; sIdx < syncItems.length; sIdx++) {
            var parts = extractStepParts(syncItems[sIdx]);
            var sBtn = el('button', 'sync-step' + (sIdx === 0 ? ' is-active' : ''));
            sBtn.type = 'button';
            sBtn.setAttribute('data-sync-step', String(sIdx));
            sBtn.setAttribute('aria-pressed', sIdx === 0 ? 'true' : 'false');

            sBtn.appendChild(el('span', 'sync-step__num mono', String(sIdx + 1)));

            var sContent = el('span', 'sync-step__content');
            if (parts.pane) {
              sContent.appendChild(el('span', 'sync-step__pane mono', parts.pane));
            }
            if (parts.lead) {
              sContent.appendChild(elRich('span', 'sync-step__lead', parts.lead));
            }
            if (parts.desc) {
              sContent.appendChild(elRich('span', 'sync-step__desc', parts.desc));
            }
            sBtn.appendChild(sContent);

            var bar = el('span', 'sync-step__bar');
            bar.setAttribute('aria-hidden', 'true');
            bar.appendChild(el('span', 'sync-step__progress'));
            sBtn.appendChild(bar);

            stepsCol.appendChild(sBtn);
            stepBtns.push(sBtn);
          }

          /* Keep Module 4 1-click Live Chat modal trigger right beneath the steps */
          if (modId === 'mod-4' && concept.animId === 'anim-8-mobile-live') {
            var syncLiveWrap = el('div', 'concept-live-cta');
            var syncLiveBtn = el('button', 'btn btn--ghost btn--sm');
            syncLiveBtn.type = 'button';
            syncLiveBtn.appendChild(svgIcon('i-mic'));
            syncLiveBtn.appendChild(el('span', '', (loc.talkModal && loc.talkModal.title) || 'Just talk to this course'));
            syncLiveBtn.addEventListener('click', function () {
              openTalkModal(this);
            });
            syncLiveWrap.appendChild(syncLiveBtn);
            stepsCol.appendChild(syncLiveWrap);
          }

          /* Right Column (58% desktop, ON TOP on mobile < 960px): Live 3-Pane UI Mockup */
          var visualCol = el('div', 'concept-sync__visual');
          visualCol.setAttribute('data-anim-slot', concept.animId);
          safeRenderConceptAnimation(concept.animId, visualCol, loc);

          /* Inject "Show in Notebook" trigger cleanly into animation toolbar (.gna-nb3-meta__right) */
          var conceptSpotKey = concept.spotKey || ANIM_TO_SPOT_KEY[concept.animId];
          if (conceptSpotKey && NB_SPOT_CONFIGS[conceptSpotKey]) {
            var metaRight = visualCol.querySelector('.gna-nb3-meta__right');
            if (metaRight) {
              var spotOpts = concept.animId === 'anim-11-connectors-pro'
                ? {
                    geminiStepLabel: true,
                    getInitialTab: function () {
                      var st = visualCol.querySelector('.gna-stage');
                      var step = st ? Number(st.getAttribute('data-active-step') || 0) : 0;
                      if (step === 1) return 0; /* Gemini App (Task mode) */
                      if (step === 2) return 1; /* Settings & Usage */
                      return 2; /* Play Books & Drive */
                    }
                  }
                : null;
              var spotBtn = createShowInNotebookBtn(conceptSpotKey, '', spotOpts);
              var toggleInBar = metaRight.querySelector('.gna-toggle');
              if (toggleInBar) metaRight.insertBefore(spotBtn, toggleInBar);
              else metaRight.appendChild(spotBtn);
            }
          }

          /* Attach synced upbeat Immersive Audio bar right onto the lesson's primary visual (and Slide Deck Revise!) */
          if (!primaryVisualRef.el) primaryVisualRef.el = visualCol;
          var conceptAudioId = null;
          if (c === 0 && mod.audio) conceptAudioId = modAudioId;
          else if (concept.animId === 'anim-6b-slide-revise') conceptAudioId = 'aud-mod-3b';
          if (conceptAudioId) {
            var uiStrings = loc.ui || {};
            var cAudioDur = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, conceptAudioId)) || modAudioDur;
            visualCol.appendChild(createClipAudioBar({
              audioId: conceptAudioId,
              title: concept.title || mod.title,
              label: uiStrings.clipAudioLabel || 'Synced Immersive Audio',
              duration: cAudioDur,
              visualSlot: visualCol
            }));
          }

          syncGrid.appendChild(stepsCol);
          syncGrid.appendChild(visualCol);
          syncWrap.appendChild(syncGrid);

          if (Array.isArray(concept.resources) && concept.resources.length > 0) {
            var resRow = el('div', 'concept-resources');
            for (var rIdx = 0; rIdx < concept.resources.length; rIdx++) {
              var res = concept.resources[rIdx];
              var rCard = el('a', 'concept-resource-card');
              rCard.href = res.href || '#';
              var rHead = el('span', 'concept-resource-card__head');
              rHead.appendChild(el('span', 'concept-resource-card__title', res.title || ''));
              rHead.appendChild(el('span', 'concept-resource-card__arrow', '→'));
              rCard.appendChild(rHead);
              if (res.desc) rCard.appendChild(el('span', 'concept-resource-card__desc', res.desc));
              resRow.appendChild(rCard);
            }
            syncWrap.appendChild(resRow);
          }

          if (concept.tip) {
            syncWrap.appendChild(elRich('p', 'concept-tip concept-sync__tip', concept.tip));
          }

          wireConceptSync(syncWrap, stepBtns, visualCol);
          cBlock.appendChild(syncWrap);
        } else {
          /* Clean Editorial Prose Block (for text-only concepts or standalone animations) */
          var prose = el('div', 'concept-block__prose prose-col');
          if (concept.title) prose.appendChild(el('h3', '', concept.title));

          var bodies = Array.isArray(concept.body) ? concept.body : [];
          for (var b = 0; b < bodies.length; b++) {
            prose.appendChild(elRich('p', '', bodies[b]));
          }

          var hasStudioGrid = Array.isArray(concept.studioGrid) && concept.studioGrid.length > 0;
          var hasMatchList = Array.isArray(concept.matchList) && concept.matchList.length > 0;

          if (hasStudioGrid && concept.studioGrid[0] && concept.studioGrid[0].key) {
            /* Rich Interactive 10-Tool Studio Explorer (mounted full-width cleanly below prose header) */
            cBlock.appendChild(prose);
            cBlock.appendChild(buildStudioExplorer(concept.studioGrid));
            conceptsWrap.appendChild(cBlock);
            continue;
          } else if (hasStudioGrid) {
            var sGrid = el('div', 'studio-overview-grid');
            var toneVars = {
              blue: 'var(--st-blue)',
              pink: 'var(--st-pink)',
              green: 'var(--st-green)',
              purple: 'var(--st-purple)',
              gold: 'var(--st-gold)',
              teal: 'var(--st-teal)'
            };
            for (var sg = 0; sg < concept.studioGrid.length; sg++) {
              var stItem = concept.studioGrid[sg];
              var tile = el('div', 'studio-overview-tile');
              var dot = el('span', 'studio-overview-tile__dot');
              dot.style.setProperty('--tile-tint', toneVars[stItem.tone] || 'var(--st-blue)');
              tile.appendChild(dot);
              var tBody = el('div');
              tBody.appendChild(el('h4', 'studio-overview-tile__name', stItem.name || ''));
              if (stItem.desc) tBody.appendChild(elRich('p', 'studio-overview-tile__desc', stItem.desc));
              tile.appendChild(tBody);
              sGrid.appendChild(tile);
            }
            prose.appendChild(sGrid);
          } else if (hasMatchList) {
            var mGrid = el('div', 'studio-matcher-grid');
            for (var mg = 0; mg < concept.matchList.length; mg++) {
              var mItem = concept.matchList[mg];
              var mCard = el('div', 'studio-matcher-card');
              mCard.appendChild(elRich('span', 'studio-matcher-card__goal', mItem.goal || ''));
              mCard.appendChild(elRich('span', 'studio-matcher-card__tool', mItem.tool || ''));
              mGrid.appendChild(mCard);
            }
            prose.appendChild(mGrid);
          } else if (hasSteps) {
            var ol = el('ol', 'concept-steps-plain');
            for (var ps = 0; ps < concept.steps.length; ps++) {
              var sp = extractStepParts(concept.steps[ps]);
              var sli = document.createElement('li');
              sli.appendChild(el('span', 'concept-steps-plain__num mono', String(ps + 1)));
              var sTxt = el('span', 'concept-steps-plain__text');
              if (sp.lead) {
                sTxt.appendChild(elRich('strong', '', sp.lead + (sp.desc ? ': ' : '')));
              }
              if (sp.desc) appendRichText(sTxt, sp.desc);
              sli.appendChild(sTxt);
              ol.appendChild(sli);
            }
            prose.appendChild(ol);
          } else if (hasBullets) {
            var ul = el('ul', 'concept-bullets');
            for (var u = 0; u < concept.bullets.length; u++) {
              ul.appendChild(elRich('li', '', concept.bullets[u]));
            }
            prose.appendChild(ul);
          }

          if (concept.disclosure && (concept.disclosure.table || (Array.isArray(concept.disclosure.items) && concept.disclosure.items.length))) {
            var det = document.createElement('details');
            det.className = 'plans-disclosure';
            var sum = document.createElement('summary');
            sum.className = 'plans-disclosure__summary';
            sum.appendChild(el('span', '', concept.disclosure.summary || 'Plans & limits'));
            sum.appendChild(svgIcon('i-chev-down', 'plans-disclosure__chev'));
            det.appendChild(sum);
            var dBody = el('div', 'plans-disclosure__body');
            if (concept.disclosure.table && Array.isArray(concept.disclosure.table.rows)) {
              var tblWrap = el('div', 'plans-table-wrap');
              var tbl = document.createElement('table');
              tbl.className = 'plans-table';
              var hdrs = Array.isArray(concept.disclosure.table.headers) ? concept.disclosure.table.headers : [];
              if (hdrs.length) {
                var thead = document.createElement('thead');
                var htr = document.createElement('tr');
                for (var hi = 0; hi < hdrs.length; hi++) {
                  htr.appendChild(el('th', '', hdrs[hi]));
                }
                thead.appendChild(htr);
                tbl.appendChild(thead);
              }
              var tbody = document.createElement('tbody');
              var rows = concept.disclosure.table.rows;
              for (var ri = 0; ri < rows.length; ri++) {
                var tr = document.createElement('tr');
                var cells = Array.isArray(rows[ri]) ? rows[ri] : [];
                for (var ci = 0; ci < cells.length; ci++) {
                  var tdClass = ci === 0 ? ('plans-table__tier' + (ri > 0 ? ' plans-table__tier--accent' : '')) : '';
                  var tdEl = document.createElement('td');
                  if (tdClass) tdEl.className = tdClass;
                  tdEl.setAttribute('data-label', hdrs[ci] || '');
                  tdEl.appendChild(elRich('span', 'plans-table__val', cells[ci]));
                  tr.appendChild(tdEl);
                }
                tbody.appendChild(tr);
              }
              tbl.appendChild(tbody);
              tblWrap.appendChild(tbl);
              dBody.appendChild(tblWrap);
              if (concept.disclosure.table.footnote) {
                dBody.appendChild(elRich('p', 'plans-table__footnote', concept.disclosure.table.footnote));
              }
            } else {
              var dUl = el('ul', 'concept-bullets');
              for (var di = 0; di < concept.disclosure.items.length; di++) {
                dUl.appendChild(elRich('li', '', concept.disclosure.items[di]));
              }
              dBody.appendChild(dUl);
            }
            det.appendChild(dBody);
            prose.appendChild(det);
          }

          if (concept.tip) {
            prose.appendChild(elRich('p', 'concept-tip', concept.tip));
          }

          if (modId === 'mod-4' && concept.animId === 'anim-8-mobile-live') {
            var liveCtaWrap = el('div', 'concept-live-cta');
            var liveBtn = el('button', 'btn btn--ghost btn--sm');
            liveBtn.type = 'button';
            liveBtn.appendChild(svgIcon('i-mic'));
            liveBtn.appendChild(el('span', '', (loc.talkModal && loc.talkModal.title) || 'Just talk to this course'));
            liveBtn.addEventListener('click', function () {
              openTalkModal(this);
            });
            liveCtaWrap.appendChild(liveBtn);
            prose.appendChild(liveCtaWrap);
          }

          cBlock.appendChild(prose);

          if (concept.animId) {
            var animSlot = el('div', 'concept-anim-wrap');
            animSlot.setAttribute('data-anim-slot', concept.animId);
            cBlock.appendChild(animSlot);
            safeRenderConceptAnimation(concept.animId, animSlot, loc);
          }
        }

        conceptsWrap.appendChild(cBlock);
      }
      article.appendChild(conceptsWrap);

      /* Module 0 Special Embed: 4-Audience Interactive Switcher */
      if (modId === 'mod-0') {
        var audSection = buildAudiencesSection();
        if (audSection) article.appendChild(audSection);
      }

      /* Module 5 Special Embed: 4 Copy-Ready Holiday & Everyday Playbooks */
      if (modId === 'mod-5') {
        var pbSection = buildPlaybooksSection();
        if (pbSection) article.appendChild(pbSection);
      }

      /* Optional Full Capability Matrix Embed (e.g., Lesson 06 mod-6) */
      if (mod.capabilityGrid) {
        var capSection = buildCapabilityGridSection(mod.capabilityGrid);
        if (capSection) article.appendChild(capSection);
      }

      /* 60-Second Try It + Companion Gemini Notebook Card */
      var stack = el('div', 'module-actions-stack prose-col');

      if (mod.tryIt) {
        (function (tryIt) {
          var tryCard = el('div', 'tryit-card');
          var lbl = el('p', 'tryit-card__label mono');
          lbl.appendChild(svgIcon('i-gn-mini'));
          lbl.appendChild(el('span', '', tryIt.label || 'Try it in 60 seconds'));
          tryCard.appendChild(lbl);
          tryCard.appendChild(elRich('p', 'tryit-card__text', tryIt.text || ''));

          if (tryIt.copyPrompt) {
            var pRow = el('div', 'tryit-card__prompt-row');
            pRow.appendChild(el('p', 'tryit-card__prompt', '"' + tryIt.copyPrompt + '"'));
            var cBtn = el('button', 'copy-btn');
            cBtn.type = 'button';
            cBtn.appendChild(svgIcon('i-copy'));
            cBtn.appendChild(el('span', 'copy-btn__label', (loc.playbooks && loc.playbooks.copyBtn) || 'Copy prompt'));
            cBtn.addEventListener('click', function () {
              copyText(tryIt.copyPrompt, cBtn);
            });
            pRow.appendChild(cBtn);
            tryCard.appendChild(pRow);
          }
          stack.appendChild(tryCard);
        })(mod.tryIt);
      }

      if (mod.notebook) {
        var nbCard = el('div', 'nb-card');
        var nbInfo = el('div', 'nb-card__info');
        nbInfo.appendChild(svgIcon('i-gn-mini', 'nb-card__icon'));
        var nbCopy = el('div');
        nbCopy.appendChild(el('h3', 'nb-card__title', mod.notebook.title || ''));
        nbCopy.appendChild(elRich('p', 'nb-card__desc', mod.notebook.desc || ''));
        var langTipText = mod.notebook.langTip || (state.lang !== 'en' && loc.audio && loc.audio.notebookLangTip);
        if (langTipText) {
          nbCopy.appendChild(elRich('p', 'nb-card__lang-tip', langTipText));
        }
        nbInfo.appendChild(nbCopy);
        nbCard.appendChild(nbInfo);

        var nbLink = el('a', 'btn btn--primary btn--sm');
        nbLink.href = media.getNotebookUrl(mod.notebook.key);
        nbLink.target = '_blank';
        nbLink.rel = 'noopener noreferrer';
        nbLink.appendChild(el('span', '', mod.notebook.cta || 'Open Companion Notebook'));
        nbLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
        nbCard.appendChild(nbLink);
        stack.appendChild(nbCard);
      }

      article.appendChild(stack);

      /* Quiet Borderless Previous / Next Editorial Footer Links */
      var prevMod = i > 0 ? modules[i - 1] : null;
      var nextMod = i < modules.length - 1 ? modules[i + 1] : null;
      if (prevMod || nextMod) {
        var footNav = el('nav', 'module-footer-nav prose-col');
        footNav.setAttribute('aria-label', 'Lesson navigation');
        if (prevMod) {
          var pLink = el('a', 'module-footer-nav__link module-footer-nav__link--prev');
          pLink.href = '#' + (prevMod.id || ('mod-' + (i - 1)));
          pLink.appendChild(el('span', 'module-footer-nav__dir mono', '← ' + (prevMod.num || ('0' + (i - 1)))));
          pLink.appendChild(el('span', 'module-footer-nav__title', prevMod.title || ''));
          footNav.appendChild(pLink);
        }
        if (nextMod) {
          var nLink = el('a', 'module-footer-nav__link module-footer-nav__link--next');
          nLink.href = '#' + (nextMod.id || ('mod-' + (i + 1)));
          nLink.appendChild(el('span', 'module-footer-nav__dir mono', (nextMod.num || ('0' + (i + 1))) + ' →'));
          nLink.appendChild(el('span', 'module-footer-nav__title', nextMod.title || ''));
          footNav.appendChild(nLink);
        }
        article.appendChild(footNav);
      }

      root.appendChild(article);
    }
  }

  function closeCourseMenu(restoreFocus) {
    var btn = $('courseMenuBtn');
    var panel = $('courseMenuPanel');
    if (!btn || !panel || panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) btn.focus();
  }

  function toggleCourseMenu() {
    var btn = $('courseMenuBtn');
    var panel = $('courseMenuPanel');
    if (!btn || !panel) return;
    var opening = panel.hidden;
    panel.hidden = !opening;
    btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) {
      closeLangMenu(false);
      var active = panel.querySelector('.lesson-menu__item.is-active') || panel.querySelector('.lesson-menu__item');
      if (active) active.focus();
    }
  }

  /* --------------------------------------------------------------------------
     10. In-Site Video Playlist Cinema Dock
     -------------------------------------------------------------------------- */
  function stopVideoTour() {
    state.videoTourActive = false;
    if (state.videoTourTimer) {
      window.clearTimeout(state.videoTourTimer);
      state.videoTourTimer = null;
    }
    if (state.videoTourRaf) {
      window.cancelAnimationFrame(state.videoTourRaf);
      state.videoTourRaf = null;
    }
    var prog = $('cinemaTourProgress');
    var fill = $('cinemaTourFill');
    if (prog) prog.hidden = true;
    if (fill) fill.style.inlineSize = '0%';
    updatePlayAllButtonLabel();
  }

  function updatePlayAllButtonLabel() {
    var btnText = $('videosPlayAllText');
    var loc = state.locale;
    if (!btnText || !loc) return;
    if (state.videoTourActive) {
      btnText.textContent = (loc.audio && loc.audio.pause) || 'Pause';
    } else {
      btnText.textContent = (loc.videos && loc.videos.playAll) || 'Play from start';
    }
  }

  function renderVideosSection() {
    var loc = state.locale;
    var vids = loc.videos || {};
    var items = Array.isArray(vids.items) ? vids.items : [];

    if ($('videosEyebrow')) $('videosEyebrow').textContent = vids.eyebrow || '';
    if ($('videosTitle')) $('videosTitle').textContent = vids.title || '';
    if ($('videosSubtitle')) $('videosSubtitle').textContent = vids.subtitle || '';
    if ($('cinemaNowBadge')) $('cinemaNowBadge').textContent = vids.nowPlaying || 'Now playing';
    if ($('cinemaJumpText')) $('cinemaJumpText').textContent = (loc.search && loc.search.jumpCta) || 'Go to lesson';
    updatePlayAllButtonLabel();

    var list = $('videoPlaylist');
    if (!list) return;
    list.innerHTML = '';

    if (state.activeVideoIdx >= items.length) state.activeVideoIdx = 0;

    for (var i = 0; i < items.length; i++) {
      (function (idx, item) {
        var btn = el('button', 'video-item' + (idx === state.activeVideoIdx ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', idx === state.activeVideoIdx ? 'true' : 'false');
        btn.setAttribute('data-video-idx', String(idx));

        var numStr = idx + 1 < 10 ? '0' + (idx + 1) : String(idx + 1);
        btn.appendChild(el('span', 'video-item__num mono', numStr));

        var body = el('span', 'video-item__body');
        body.appendChild(el('span', 'video-item__title', item.title || ''));
        body.appendChild(el('span', 'video-item__desc', item.desc || ''));
        btn.appendChild(body);

        var clipAudioId = VIDEO_TO_AUDIO_ID[item.id] || 'aud-mod-0';
        var media = mediaRegistry();
        var itemDur = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, clipAudioId)) || item.duration || '0:32';
        btn.appendChild(el('span', 'video-item__dur mono', itemDur));

        btn.addEventListener('click', function () {
          stopVideoTour();
          selectVideoClip(idx, false, true);
        });
        list.appendChild(btn);
      })(i, items[i]);
    }

    if (items.length) {
      selectVideoClip(state.activeVideoIdx, false, false);
    }
  }

  function renderCinemaAnimationFallback(viewport, animId) {
    viewport.innerHTML = '';
    viewport.classList.add('is-live-visual');
    var host = el('div', 'cinema-anim-host');
    viewport.appendChild(host);
    safeRenderConceptAnimation(animId || 'anim-1-workspace-map', host, state.locale);
  }

  function scheduleTourAdvance(items, currentIdx) {
    var TOUR_MS = 7500;
    var prog = $('cinemaTourProgress');
    var fill = $('cinemaTourFill');
    if (prog) prog.hidden = false;
    state.videoTourStart = performance.now();

    function tick(now) {
      if (!state.videoTourActive) return;
      var ratio = Math.min(1, (now - state.videoTourStart) / TOUR_MS);
      if (fill) fill.style.inlineSize = (ratio * 100).toFixed(1) + '%';
      if (ratio < 1) {
        state.videoTourRaf = window.requestAnimationFrame(tick);
      }
    }
    state.videoTourRaf = window.requestAnimationFrame(tick);

    state.videoTourTimer = window.setTimeout(function () {
      if (!state.videoTourActive) return;
      var nextIdx = currentIdx + 1;
      if (nextIdx < items.length) {
        selectVideoClip(nextIdx, true);
      } else {
        stopVideoTour();
      }
    }, TOUR_MS);
  }

  var VIDEO_TO_AUDIO_ID = {
    'vid-01': 'aud-mod-0',
    'vid-02': 'aud-mod-1',
    'vid-03': 'aud-mod-2',
    'vid-04': 'aud-mod-3',
    'vid-05': 'aud-mod-3b',
    'vid-06': 'aud-mod-6',
    'vid-07': 'aud-mod-4',
    'vid-08': 'aud-mod-5'
  };

  function selectVideoClip(idx, autoAdvance, shouldPlay) {
    var loc = state.locale;
    var vids = loc.videos || {};
    var items = Array.isArray(vids.items) ? vids.items : [];
    var item = items[idx];
    if (!item) return;

    state.activeVideoIdx = idx;
    var playNow = Boolean(autoAdvance || shouldPlay);
    var media = mediaRegistry();
    var clipAudioId = VIDEO_TO_AUDIO_ID[item.id] || 'aud-mod-0';
    var clipDur = (typeof media.getAudioDuration === 'function' && media.getAudioDuration(state.lang, clipAudioId)) || item.duration || '0:32';

    /* Update playlist active highlight + synced durations */
    var rows = document.querySelectorAll('#videoPlaylist .video-item');
    for (var i = 0; i < rows.length; i++) {
      var on = i === idx;
      rows[i].classList.toggle('is-active', on);
      rows[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }

    /* Update Cinema Bar Copy */
    var numStr = idx + 1 < 10 ? '0' + (idx + 1) : String(idx + 1);
    var prefix = vids.durationPrefix || 'Clip';
    if ($('cinemaClipMeta')) $('cinemaClipMeta').textContent = prefix + ' ' + numStr + ' · ' + clipDur;
    if ($('cinemaClipTitle')) $('cinemaClipTitle').textContent = item.title || '';
    if ($('cinemaClipDesc')) $('cinemaClipDesc').textContent = item.desc || '';
    if ($('cinemaJumpLink')) $('cinemaJumpLink').href = '#' + (item.moduleId || 'mod-0');

    var viewport = $('cinemaViewport');
    if (!viewport) return;

    var mediaEntry = media.getVideoEntry(item.id, item);

    /* Render crisp Retina localized animation + synced native Immersive Audio bar! */
    renderCinemaAnimationFallback(viewport, mediaEntry.posterAnim);

    /* Inject/replace synced audio bar cleanly inside #cinemaBar */
    var cinemaBar = $('cinemaBar');
    if (cinemaBar) {
      var oldBar = cinemaBar.querySelector('.clip-audio-bar');
      if (oldBar && oldBar.parentNode) oldBar.parentNode.removeChild(oldBar);
      var ui = loc.ui || {};
      var audioBar = createClipAudioBar({
        audioId: clipAudioId,
        title: item.title || '',
        label: ui.clipAudioLabel || 'Synced Immersive Audio',
        duration: clipDur,
        visualSlot: viewport,
        onEnded: function () {
          if (state.videoTourActive && idx + 1 < items.length) {
            selectVideoClip(idx + 1, true, true);
          } else if (state.videoTourActive) {
            stopVideoTour();
          }
        }
      });
      cinemaBar.insertBefore(audioBar, cinemaBar.firstChild);
    }

    if (playNow) {
      var hasSrc = Boolean(media.getAudioUrl(state.lang, clipAudioId));
      if (hasSrc) {
        playSyncedTrack({
          audioId: clipAudioId,
          title: item.title || '',
          durationLabel: clipDur,
          visualSlot: viewport,
          forceRestart: true,
          onEnded: function () {
            if (state.videoTourActive && idx + 1 < items.length) {
              selectVideoClip(idx + 1, true, true);
            } else if (state.videoTourActive) {
              stopVideoTour();
            }
          }
        });
      } else if (autoAdvance && state.videoTourActive) {
        scheduleTourAdvance(items, idx);
      }
    }
  }

  /* --------------------------------------------------------------------------
     11. "Talk to This Course in Mobile Live Chat" Modal
     -------------------------------------------------------------------------- */
  function detectMobilePlatform() {
    var ua = (navigator && navigator.userAgent) || '';
    var plat = (navigator && navigator.platform) || '';
    var touch = (navigator && navigator.maxTouchPoints) || 0;
    if (/iPhone|iPad|iPod/i.test(ua) || (plat === 'MacIntel' && touch > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function renderTalkModalContent() {
    var loc = state.locale;
    var modal = loc.talkModal || {};
    var media = mediaRegistry();
    var iosUrl = (media.appLinks && media.appLinks.ios) || 'https://apps.apple.com/app/gemini-notebook/id6737527615';
    var androidUrl = (media.appLinks && media.appLinks.android) || 'https://play.google.com/store/apps/details?id=com.google.android.apps.labs.language.tailwind';
    var platform = detectMobilePlatform();

    if ($('talkEyebrow')) $('talkEyebrow').textContent = modal.eyebrow || '';
    if ($('talkTitle')) $('talkTitle').textContent = modal.title || '';
    if ($('talkSubtitle')) $('talkSubtitle').textContent = modal.subtitle || '';
    if ($('talkPrimaryText')) $('talkPrimaryText').textContent = modal.primaryCta || '';
    if ($('talkPrimaryCta')) $('talkPrimaryCta').href = media.getNotebookUrl('NB_MASTER');
    if ($('talkModalClose')) $('talkModalClose').setAttribute('aria-label', modal.closeLabel || 'Close');

    var stepsEl = $('talkSteps');
    if (stepsEl) {
      stepsEl.innerHTML = '';
      var steps = Array.isArray(modal.steps) ? modal.steps : [];
      for (var i = 0; i < steps.length; i++) {
        var li = el('li', 'modal__step');
        li.appendChild(el('span', 'modal__step-num mono', steps[i].num || String(i + 1)));
        var copy = el('div');
        copy.appendChild(el('p', 'modal__step-title', steps[i].title || ''));
        copy.appendChild(el('p', 'modal__step-desc', steps[i].desc || ''));
        li.appendChild(copy);
        stepsEl.appendChild(li);
      }
    }

    /* Live Tutor starter hint right below steps */
    var existingHint = $('talkStarterHint');
    if (existingHint && existingHint.parentNode) {
      existingHint.parentNode.removeChild(existingHint);
    }
    if (modal.starterHint && stepsEl && stepsEl.parentNode) {
      var hintEl = el('p', 'modal__hint', modal.starterHint);
      hintEl.id = 'talkStarterHint';
      stepsEl.parentNode.insertBefore(hintEl, stepsEl.nextSibling);
    }

    /* Smart device-routed App Store / Play Store links */
    var secondaryCta = $('talkSecondaryCta');
    var secondaryText = $('talkSecondaryText');
    var ctasWrap = secondaryCta ? secondaryCta.parentNode : null;
    var storeRow = $('talkStoreRow');

    if (platform === 'ios') {
      if (secondaryCta) {
        secondaryCta.hidden = false;
        secondaryCta.href = iosUrl;
      }
      if (secondaryText) secondaryText.textContent = modal.iosCta || modal.secondaryCta || 'Get iPhone App (App Store)';
      if (storeRow) storeRow.hidden = true;
    } else if (platform === 'android') {
      if (secondaryCta) {
        secondaryCta.hidden = false;
        secondaryCta.href = androidUrl;
      }
      if (secondaryText) secondaryText.textContent = modal.androidCta || modal.secondaryCta || 'Get Android App (Play Store)';
      if (storeRow) storeRow.hidden = true;
    } else {
      if (secondaryCta) {
        secondaryCta.href = iosUrl;
        secondaryCta.hidden = true;
      }
      if (ctasWrap) {
        if (!storeRow) {
          storeRow = el('div', 'modal__store-links');
          storeRow.id = 'talkStoreRow';
          ctasWrap.appendChild(storeRow);
        }
        storeRow.hidden = false;
        storeRow.innerHTML = '';

        var iosLink = el('a', 'btn btn--ghost');
        iosLink.id = 'talkIosLink';
        iosLink.href = iosUrl;
        iosLink.target = '_blank';
        iosLink.rel = 'noopener noreferrer';
        iosLink.appendChild(el('span', '', modal.iosStoreLabel || 'iPhone App Store'));
        iosLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
        storeRow.appendChild(iosLink);

        var androidLink = el('a', 'btn btn--ghost');
        androidLink.id = 'talkAndroidLink';
        androidLink.href = androidUrl;
        androidLink.target = '_blank';
        androidLink.rel = 'noopener noreferrer';
        androidLink.appendChild(el('span', '', modal.androidStoreLabel || 'Android Play Store'));
        androidLink.appendChild(svgIcon('i-arrow', 'ico--arrow'));
        storeRow.appendChild(androidLink);
      }
    }

    if (state.modalOpen) {
      safeRenderTalkPreview($('talk-modal-preview'), loc);
    }
  }

  function openTalkModal(triggerEl) {
    var modal = $('talk-modal');
    if (!modal) return;
    state.lastFocusedEl = triggerEl || document.activeElement;
    state.modalOpen = true;
    modal.hidden = false;
    document.body.classList.add('has-modal');

    safeRenderTalkPreview($('talk-modal-preview'), state.locale);

    window.requestAnimationFrame(function () {
      modal.classList.add('is-open');
      var closeBtn = $('talkModalClose');
      if (closeBtn) closeBtn.focus();
    });
  }

  function closeTalkModal() {
    var modal = $('talk-modal');
    if (!modal || modal.hidden) return;
    state.modalOpen = false;
    modal.classList.remove('is-open');
    document.body.classList.remove('has-modal');
    window.setTimeout(function () {
      if (!state.modalOpen) modal.hidden = true;
    }, 240);
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    }
  }

  function trapModalFocus(ev) {
    if (!state.modalOpen || ev.key !== 'Tab') return;
    var modal = $('talk-modal');
    if (!modal) return;
    var allFocusables = modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var focusables = [];
    for (var i = 0; i < allFocusables.length; i++) {
      if (!allFocusables[i].hidden && allFocusables[i].offsetParent !== null) {
        focusables.push(allFocusables[i]);
      }
    }
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  /* --------------------------------------------------------------------------
     11B. Floating Left-Hand Course Outline + Dynamic Subsection Scroll-Spy
     -------------------------------------------------------------------------- */
  function buildTocDomInto(container, closePopoverOnClick) {
    if (!container) return;
    container.innerHTML = '';
    var loc = state.locale || {};
    var ui = loc.ui || {};
    var modules = Array.isArray(loc.modules) ? loc.modules : [];

    for (var i = 0; i < modules.length; i++) {
      var mod = modules[i];
      var modId = mod.id || ('mod-' + i);
      var modNum = mod.num || (i < 10 ? ('0' + i) : String(i));

      var grp = el('div', 'toc-group' + (state.activeModuleId === modId ? ' is-expanded' : ''));
      grp.setAttribute('data-toc-group', modId);

      var mLink = el('a', 'toc-link' + (state.activeModuleId === modId ? ' is-active' : '') + (state.visitedModules[modId] ? ' is-visited' : ''));
      mLink.href = '#' + modId;
      mLink.setAttribute('data-toc-mod', modId);
      mLink.appendChild(el('span', 'toc-link__num mono', modNum));
      mLink.appendChild(el('span', 'toc-link__title', mod.title || ''));
      (function (targetId) {
        mLink.addEventListener('click', function (ev) {
          ev.preventDefault();
          var targetEl = $(targetId);
          if (targetEl && Math.abs(targetEl.getBoundingClientRect().top) > 700) {
            pushReturnPoint();
          }
          scrollToTarget(targetId);
          if (closePopoverOnClick) closeMobTocPopover();
        });
      })(modId);
      grp.appendChild(mLink);

      /* Nested subsections inside this lesson */
      var subs = el('div', 'toc-subs');
      var concepts = Array.isArray(mod.concepts) ? mod.concepts : [];
      for (var c = 0; c < concepts.length; c++) {
        var con = concepts[c];
        if (!con.id || !con.title) continue;
        var sLink = el('a', 'toc-sub-link', con.title);
        sLink.href = '#' + con.id;
        sLink.setAttribute('data-toc-sub', con.id);
        (function (sid) {
          sLink.addEventListener('click', function (ev) {
            ev.preventDefault();
            var targetEl = $(sid);
            if (targetEl && Math.abs(targetEl.getBoundingClientRect().top) > 700) {
              pushReturnPoint();
            }
            scrollToTarget(sid);
            if (closePopoverOnClick) closeMobTocPopover();
          });
        })(con.id);
        subs.appendChild(sLink);
      }

      if (modId === 'mod-0' && loc.audiences && loc.audiences.title) {
        var audLink = el('a', 'toc-sub-link', loc.audiences.title);
        audLink.href = '#audiences';
        audLink.setAttribute('data-toc-sub', 'audiences');
        audLink.addEventListener('click', function (ev) {
          ev.preventDefault();
          scrollToTarget('audiences');
          if (closePopoverOnClick) closeMobTocPopover();
        });
        subs.appendChild(audLink);
      }
      if (modId === 'mod-5' && loc.playbooks && loc.playbooks.title) {
        var pbLink = el('a', 'toc-sub-link', loc.playbooks.title);
        pbLink.href = '#playbooks';
        pbLink.setAttribute('data-toc-sub', 'playbooks');
        pbLink.addEventListener('click', function (ev) {
          ev.preventDefault();
          scrollToTarget('playbooks');
          if (closePopoverOnClick) closeMobTocPopover();
        });
        subs.appendChild(pbLink);
      }
      if (mod.capabilityGrid && mod.capabilityGrid.title) {
        var capLink = el('a', 'toc-sub-link', ui.tocFeatures || mod.capabilityGrid.eyebrow || 'Feature Guide');
        capLink.href = '#capabilities';
        capLink.setAttribute('data-toc-sub', 'capabilities');
        capLink.addEventListener('click', function (ev) {
          ev.preventDefault();
          scrollToTarget('capabilities');
          if (closePopoverOnClick) closeMobTocPopover();
        });
        subs.appendChild(capLink);
      }

      if (subs.childNodes.length) grp.appendChild(subs);
      container.appendChild(grp);
    }

    /* Quick Clips link at bottom of outline */
    var vidGrp = el('div', 'toc-group');
    vidGrp.setAttribute('data-toc-group', 'videos');
    var vLink = el('a', 'toc-link');
    vLink.href = '#videos';
    vLink.setAttribute('data-toc-mod', 'videos');
    vLink.appendChild(el('span', 'toc-link__num mono', '▶'));
    vLink.appendChild(el('span', 'toc-link__title', ui.tocClips || (loc.nav && loc.nav.links && loc.nav.links.videos) || 'Quick Clips'));
    vLink.addEventListener('click', function (ev) {
      ev.preventDefault();
      pushReturnPoint();
      scrollToTarget('videos');
      if (closePopoverOnClick) closeMobTocPopover();
    });
    vidGrp.appendChild(vLink);
    container.appendChild(vidGrp);
  }

  function closeMobTocPopover() {
    var pop = $('mobTocPopover');
    var btn = $('mobTocBtn');
    if (pop) pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function renderCourseToc() {
    var ui = (state.locale && state.locale.ui) || {};
    if ($('tocEyebrow')) setBidiText($('tocEyebrow'), ui.tocTitle || 'Course Outline');
    if ($('tocAskLabel')) setBidiText($('tocAskLabel'), ui.tocAsk || 'Ask a question');
    buildTocDomInto($('courseTocList'), false);
    buildTocDomInto($('mobTocPopover'), true);
    updateCourseTocScrollSpy();
  }

  function updateCourseTocScrollSpy() {
    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    var triggerY = scrollY + 180;

    /* 1. Resolve active lesson / videos section */
    var activeMod = state.activeModuleId || 'mod-0';
    var modNodes = document.querySelectorAll('.module-block, #videos');
    for (var i = 0; i < modNodes.length; i++) {
      var top = modNodes[i].getBoundingClientRect().top + scrollY;
      if (top <= triggerY) {
        activeMod = modNodes[i].id || activeMod;
      }
    }
    state.activeModuleId = activeMod;
    state.visitedModules[activeMod] = true;

    /* 2. Resolve active subsection (only within activeMod; clear at #videos!) */
    var activeSub = null;
    if (activeMod !== 'videos') {
      var activeModEl = $(activeMod);
      if (activeModEl) {
        var subNodes = activeModEl.querySelectorAll('.concept-block[id], #audiences, #playbooks, #capabilities');
        for (var j = 0; j < subNodes.length; j++) {
          var sTop = subNodes[j].getBoundingClientRect().top + scrollY;
          if (sTop <= triggerY + 40) {
            activeSub = subNodes[j].id;
          }
        }
      }
    }
    state.activeSubId = activeSub;

    /* Hide desktop sticky TOC cleanly when scrolled past #course into #videos */
    var tocEl = $('courseToc');
    var courseSecEl = $('course');
    if (tocEl && courseSecEl) {
      tocEl.classList.toggle('is-past-course', courseSecEl.getBoundingClientRect().bottom < 220);
    }
    updateMiniAudioVisibility();

    /* 3. Update TOC classes cleanly */
    var groups = document.querySelectorAll('[data-toc-group]');
    for (var g = 0; g < groups.length; g++) {
      var gid = groups[g].getAttribute('data-toc-group');
      groups[g].classList.toggle('is-expanded', gid === activeMod);
    }
    var mLinks = document.querySelectorAll('[data-toc-mod]');
    for (var ml = 0; ml < mLinks.length; ml++) {
      var mid = mLinks[ml].getAttribute('data-toc-mod');
      mLinks[ml].classList.toggle('is-active', mid === activeMod);
      if (state.visitedModules[mid]) mLinks[ml].classList.add('is-visited');
    }
    var sLinks = document.querySelectorAll('[data-toc-sub]');
    for (var sl = 0; sl < sLinks.length; sl++) {
      var sid = sLinks[sl].getAttribute('data-toc-sub');
      sLinks[sl].classList.toggle('is-active', sid === activeSub);
    }
    var modItems = document.querySelectorAll('[data-mod-item]');
    for (var p = 0; p < modItems.length; p++) {
      var pid = modItems[p].getAttribute('data-mod-item');
      modItems[p].classList.toggle('is-active', pid === activeMod);
      if (state.visitedModules[pid]) modItems[p].classList.add('is-visited');
    }

    /* 4. Update reading progress % inside TOC + mobile floating chapter dock visibility */
    var docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var pct = Math.min(100, Math.max(0, (scrollY / docHeight) * 100));
    if ($('tocPct')) $('tocPct').textContent = Math.round(pct) + '%';
    if ($('tocTrackFill')) $('tocTrackFill').style.inlineSize = pct.toFixed(1) + '%';

    var mobDock = $('mobTocDock');
    var mobLbl = $('mobTocLabel');
    if (mobDock) {
      var courseEl = $('course');
      var cRect = courseEl ? courseEl.getBoundingClientRect() : null;
      var showDock = cRect ? (cRect.top < window.innerHeight * 0.7 && cRect.bottom > 140) : (scrollY > 520);
      mobDock.hidden = !showDock;
    }
    if (mobLbl) {
      setBidiText(mobLbl, getCurrentPlaceLabel());
    }
  }

  /* --------------------------------------------------------------------------
     12. Scroll Progress, Target Highlight & IntersectionObservers
     -------------------------------------------------------------------------- */
  function flashTarget(node) {
    if (!node) return;
    node.classList.remove('is-target-flash');
    void node.offsetWidth;
    node.classList.add('is-target-flash');
    window.setTimeout(function () {
      node.classList.remove('is-target-flash');
    }, 1600);
  }

  function scrollToTarget(id, opts) {
    var o = opts || {};
    if (typeof o.audienceIdx === 'number' && o.audienceIdx >= 0) {
      var audBtn = document.querySelector('#audiences .audience-tab[data-audience-idx="' + o.audienceIdx + '"]');
      if (audBtn) audBtn.click();
    }
    if (typeof o.videoIdx === 'number' && o.videoIdx >= 0 && typeof selectVideoClip === 'function') {
      selectVideoClip(o.videoIdx, false, false);
    }
    var node = $(id);
    if (!node) return;
    if (node.tagName === 'DETAILS') {
      node.open = true;
    } else {
      var parentDet = node.closest('details');
      if (parentDet) parentDet.open = true;
      if (o.openDisclosure) {
        var childDet = node.querySelector('details');
        if (childDet) childDet.open = true;
      }
    }
    var instant = prefersReducedMotion() || document.documentElement.style.scrollBehavior === 'auto';
    node.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
    flashTarget(node);
  }

  function setupScrollObservers() {
    if (state.moduleObserver) state.moduleObserver.disconnect();
    if (state.sectionObserver) state.sectionObserver.disconnect();

    if (!('IntersectionObserver' in window)) return;

    var modules = document.querySelectorAll('.module-block');
    state.moduleObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          var id = entries[i].target.getAttribute('data-module-id');
          if (id) {
            state.activeModuleId = id;
            state.visitedModules[id] = true;
            var items = document.querySelectorAll('[data-mod-item]');
            for (var p = 0; p < items.length; p++) {
              var pid = items[p].getAttribute('data-mod-item');
              items[p].classList.toggle('is-active', pid === id);
              if (state.visitedModules[pid]) items[p].classList.add('is-visited');
            }
          }
        }
      }
    }, { rootMargin: '-22% 0px -60% 0px', threshold: 0.01 });

    for (var m = 0; m < modules.length; m++) {
      state.moduleObserver.observe(modules[m]);
    }

    var navTargets = [];
    for (var nm = 0; nm < modules.length; nm++) {
      var mid = modules[nm].getAttribute('data-module-id');
      if (!mid) continue;
      var nKey = mid === 'mod-0' ? 'why' : (mid === 'mod-4' ? 'mobile' : 'modules');
      navTargets.push({ id: mid, navKey: nKey });
    }
    navTargets.push({ id: 'playbooks', navKey: 'playbooks' });
    navTargets.push({ id: 'videos', navKey: 'videos' });
    navTargets.push({ id: 'closer', navKey: '' });

    state.sectionObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          var key = entries[i].target.getAttribute('data-observed-nav');
          var links = document.querySelectorAll('[data-nav-key]');
          for (var l = 0; l < links.length; l++) {
            links[l].classList.toggle('is-current', links[l].getAttribute('data-nav-key') === key);
          }
        }
      }
    }, { rootMargin: '-20% 0px -65% 0px', threshold: 0.01 });

    for (var n = 0; n < navTargets.length; n++) {
      var targetEl = $(navTargets[n].id);
      if (targetEl) {
        targetEl.setAttribute('data-observed-nav', navTargets[n].navKey);
        state.sectionObserver.observe(targetEl);
      }
    }
  }

  function setupReadingProgress() {
    var bar = $('readProgressBar');
    var ticking = false;

    function update() {
      ticking = false;
      if (bar) {
        var scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        var docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        var pct = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
        bar.style.inlineSize = pct.toFixed(2) + '%';
      }
      updateCourseTocScrollSpy();
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* --------------------------------------------------------------------------
     13. Master Render Orchestration & Event Wiring
     -------------------------------------------------------------------------- */
  function renderAll() {
    state.audioPlayers = {};
    renderLanguageMenu();
    renderChromeAndHero();
    renderModesStrip();
    renderWhatsNewSection();
    renderSearchChrome();
    renderAskOverlayChrome();
    buildSearchIndex();
    renderMasterAudio();
    renderModules();
    renderVideosSection();
    renderCourseToc();
    renderTalkModalContent();
    setupScrollObservers();

    /* Re-run live search (both inline and Ask Modal) if user already had a query typed */
    var searchInput = $('course-search-input');
    if (searchInput && searchInput.value.trim()) {
      runSearch(searchInput.value);
    }
    var askInput = $('askModalInput');
    if (askInput && askInput.value.trim()) {
      runOverlaySearch(askInput.value);
    }
  }

  function wireGlobalEvents() {
    /* Topbar Ask trigger -> opens Quick-Ask Overlay right over current scroll spot! */
    var navSearchBtn = $('navSearchBtn');
    if (navSearchBtn) {
      navSearchBtn.addEventListener('click', function () {
        openAskModal(navSearchBtn);
      });
    }

    var tocAskBtn = $('tocAskBtn');
    if (tocAskBtn) {
      tocAskBtn.addEventListener('click', function () {
        openAskModal(tocAskBtn);
      });
    }

    var mobAskBtn = $('mobAskBtn');
    if (mobAskBtn) {
      mobAskBtn.addEventListener('click', function () {
        closeMobTocPopover();
        openAskModal(mobAskBtn);
      });
    }

    /* Mobile Floating Chapter Pill */
    var mobTocBtn = $('mobTocBtn');
    var mobTocPopover = $('mobTocPopover');
    if (mobTocBtn && mobTocPopover) {
      mobTocBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var opening = mobTocPopover.hidden;
        mobTocPopover.hidden = !opening;
        mobTocBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      });
    }

    /* Quick-Ask Overlay Modal Events */
    var askClose = $('askModalClose');
    var askBackdrop = $('askModalBackdrop');
    var askInput = $('askModalInput');
    var askClear = $('askModalClearBtn');
    var askChips = $('askModalChips');
    var askResults = $('askModalResults');
    if (askClose) askClose.addEventListener('click', closeAskModal);
    if (askBackdrop) askBackdrop.addEventListener('click', closeAskModal);
    if (askInput) {
      askInput.addEventListener('input', function () {
        runOverlaySearch(askInput.value);
      });
      askInput.addEventListener('keydown', function (ev) {
        handleSearchInputKeydown(ev, askResults);
      });
    }
    if (askClear) {
      askClear.addEventListener('click', function () {
        if (askInput) {
          askInput.value = '';
          runOverlaySearch('');
          askInput.focus();
        }
      });
    }
    if (askChips) {
      askChips.addEventListener('click', function (ev) {
        var chip = ev.target.closest('.quick-chip');
        if (!chip || !askInput) return;
        var q = chip.getAttribute('data-query') || chip.textContent;
        askInput.value = q;
        runOverlaySearch(q);
        askInput.focus();
      });
    }
    if (askResults) {
      askResults.addEventListener('click', function (ev) {
        var recChip = ev.target.closest('.quick-chip--recovery');
        if (recChip && askInput) {
          var rq = recChip.getAttribute('data-query') || recChip.textContent;
          askInput.value = rq;
          runOverlaySearch(rq);
          askInput.focus();
          return;
        }
        var jumpBtn = ev.target.closest('.search-jump-btn');
        if (!jumpBtn) return;
        var targetId = jumpBtn.getAttribute('data-jump-target');
        if (targetId) {
          var audAttr = jumpBtn.getAttribute('data-jump-audience');
          var vidAttr = jumpBtn.getAttribute('data-jump-video');
          var openDisc = jumpBtn.getAttribute('data-open-disclosure') === '1';
          var savedY = typeof state.askOpenedScrollY === 'number' ? state.askOpenedScrollY : undefined;
          var savedLbl = state.askOpenedPlace || undefined;
          closeAskModal();
          pushReturnPoint(savedLbl, savedY);
          scrollToTarget(targetId, {
            audienceIdx: audAttr !== null ? parseInt(audAttr, 10) : -1,
            videoIdx: vidAttr !== null ? parseInt(vidAttr, 10) : -1,
            openDisclosure: openDisc
          });
        }
      });
    }

    /* Floating Smart Return Pill ("← Back to where you were") */
    var retBtn = $('returnPillBtn');
    var retClose = $('returnPillClose');
    if (retBtn) retBtn.addEventListener('click', popReturnPoint);
    if (retClose) {
      retClose.addEventListener('click', function () {
        state.returnStack = [];
        renderReturnPill();
      });
    }

    /* Floating Mini Audio Player Controls */
    var miniPlay = $('miniAudioPlay');
    var miniSpeed = $('miniAudioSpeed');
    var miniClose = $('miniAudioClose');
    if (miniPlay) {
      miniPlay.addEventListener('click', function () {
        if (!state.activeAudioId) return;
        if (sharedAudio.paused) {
          sharedAudio.play().then(function () {
            syncAllAudioUi(state.activeAudioId, true);
          }).catch(function () { /* Ignore */ });
        } else {
          sharedAudio.pause();
          syncAllAudioUi(state.activeAudioId, false);
        }
      });
    }
    if (miniSpeed) {
      miniSpeed.addEventListener('click', function () {
        state.activeAudioRateIdx = (state.activeAudioRateIdx + 1) % state.playbackRates.length;
        var rate = state.playbackRates[state.activeAudioRateIdx];
        var allSpds = document.querySelectorAll('.clip-audio-bar__speed, #miniAudioSpeed');
        for (var s = 0; s < allSpds.length; s++) allSpds[s].textContent = rate + 'x';
        if (state.activeAudioId) sharedAudio.playbackRate = rate;
      });
    }
    if (miniClose) {
      miniClose.addEventListener('click', function () {
        stopVideoTour();
        stopSharedAudio();
      });
    }

    /* Cinema jump link pushes return point */
    var cinemaJump = $('cinemaJumpLink');
    if (cinemaJump) {
      cinemaJump.addEventListener('click', function (ev) {
        var href = cinemaJump.getAttribute('href') || '';
        if (href.charAt(0) === '#') {
          ev.preventDefault();
          pushReturnPoint();
          scrollToTarget(href.slice(1));
        }
      });
    }

    /* Language Selector Menu */
    var langBtn = $('langBtn');
    var langMenu = $('langMenu');
    if (langBtn && langMenu) {
      langBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        toggleLangMenu();
      });

      langMenu.addEventListener('click', function (ev) {
        var opt = ev.target.closest('.lang-option');
        if (!opt) return;
        var code = opt.getAttribute('data-lang');
        closeLangMenu(true);
        if (code && code !== state.lang) {
          setLanguage(code, { explicit: true, updateUrl: true });
        }
      });

      langMenu.addEventListener('keydown', function (ev) {
        var opts = Array.prototype.slice.call(langMenu.querySelectorAll('.lang-option'));
        var idx = opts.indexOf(document.activeElement);
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          opts[(idx + 1) % opts.length].focus();
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          opts[(idx - 1 + opts.length) % opts.length].focus();
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          opts[0].focus();
        } else if (ev.key === 'End') {
          ev.preventDefault();
          opts[opts.length - 1].focus();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          closeLangMenu(true);
        }
      });
    }

    /* Mobile Nav Drawer */
    var mobMenuBtn = $('mobMenuBtn');
    var mobNavDrawer = $('mobNavDrawer');
    if (mobMenuBtn && mobNavDrawer) {
      mobMenuBtn.addEventListener('click', function () {
        var opening = mobNavDrawer.hidden;
        mobNavDrawer.hidden = !opening;
        mobMenuBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      });
      mobNavDrawer.addEventListener('click', function (ev) {
        if (ev.target.closest('a')) {
          mobNavDrawer.hidden = true;
          mobMenuBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    /* Hero Flipper Indicator Dots + Pause Sync + Visibility Pause */
    var heroDots = $('heroFlipDots');
    if (heroDots) {
      heroDots.addEventListener('click', function (ev) {
        var dot = ev.target.closest('.hero-flip__dot');
        if (!dot) return;
        var idx = parseInt(dot.getAttribute('data-pair-idx'), 10);
        if (!isNaN(idx)) {
          setHeroFlipIndex(idx, { restartTimer: true });
        }
      });
    }

    var heroSlotEl = $('hero-converge-slot');
    if (heroSlotEl) {
      heroSlotEl.addEventListener('gna:heropause', function (ev) {
        var paused = Boolean(ev && ev.detail && ev.detail.paused);
        state.heroPaused = paused;
        if (paused) {
          if (state.heroFlipTimer) {
            window.clearInterval(state.heroFlipTimer);
            state.heroFlipTimer = null;
          }
        } else {
          startHeroFlipTimer();
        }
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (state.heroFlipTimer) {
          window.clearInterval(state.heroFlipTimer);
          state.heroFlipTimer = null;
        }
      } else {
        startHeroFlipTimer();
      }
    });

    /* 4-Mode Strip delegation */
    var modesGrid = $('modesGrid');
    if (modesGrid) {
      modesGrid.addEventListener('click', function (ev) {
        var tile = ev.target.closest('.mode-tile');
        if (!tile) return;
        activateLearningMode(tile.getAttribute('data-mode'), tile);
      });
    }

    /* Topbar Borderless Course Dropdown Menu */
    var courseBtn = $('courseMenuBtn');
    var coursePanel = $('courseMenuPanel');

    if (courseBtn && coursePanel) {
      courseBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        toggleCourseMenu();
      });

      coursePanel.addEventListener('click', function (ev) {
        var link = ev.target.closest('.lesson-menu__item');
        if (!link) return;
        closeCourseMenu(false);
      });

      coursePanel.addEventListener('keydown', function (ev) {
        var items = Array.prototype.slice.call(coursePanel.querySelectorAll('.lesson-menu__item'));
        if (!items.length) return;
        var idx = items.indexOf(document.activeElement);
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          items[(idx + 1) % items.length].focus();
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          items[(idx - 1 + items.length) % items.length].focus();
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          items[0].focus();
        } else if (ev.key === 'End') {
          ev.preventDefault();
          items[items.length - 1].focus();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          closeCourseMenu(true);
        }
      });
    }

    /* Instant Quick-Answer Search */
    var searchInput = $('course-search-input');
    var searchClear = $('searchClearBtn');
    var chipsWrap = $('searchQuickChips');
    var resultsPanel = $('searchResultsPanel');

    if (searchInput) {
      searchInput.addEventListener('input', function () {
        runSearch(searchInput.value);
      });
      searchInput.addEventListener('keydown', function (ev) {
        handleSearchInputKeydown(ev, resultsPanel);
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', function () {
        if (searchInput) {
          searchInput.value = '';
          runSearch('');
          searchInput.focus();
        }
      });
    }

    if (chipsWrap) {
      chipsWrap.addEventListener('click', function (ev) {
        var chip = ev.target.closest('.quick-chip');
        if (!chip || !searchInput) return;
        var q = chip.getAttribute('data-query') || chip.textContent;
        searchInput.value = q;
        runSearch(q);
        searchInput.focus();
      });
    }

    if (resultsPanel) {
      resultsPanel.addEventListener('click', function (ev) {
        var recChip = ev.target.closest('.quick-chip--recovery');
        if (recChip && searchInput) {
          var rq = recChip.getAttribute('data-query') || recChip.textContent;
          searchInput.value = rq;
          runSearch(rq);
          searchInput.focus();
          return;
        }
        var jumpBtn = ev.target.closest('.search-jump-btn');
        if (!jumpBtn) return;
        var targetId = jumpBtn.getAttribute('data-jump-target');
        if (targetId) {
          var audAttr = jumpBtn.getAttribute('data-jump-audience');
          var vidAttr = jumpBtn.getAttribute('data-jump-video');
          var openDisc = jumpBtn.getAttribute('data-open-disclosure') === '1';
          var searchLabel = (state.locale && state.locale.nav && state.locale.nav.searchBtn) || 'Search';
          pushReturnPoint(searchLabel);
          scrollToTarget(targetId, {
            audienceIdx: audAttr !== null ? parseInt(audAttr, 10) : -1,
            videoIdx: vidAttr !== null ? parseInt(vidAttr, 10) : -1,
            openDisclosure: openDisc
          });
        }
      });
    }

    /* Video Playlist "Play from start" */
    var playAllBtn = $('videosPlayAllBtn');
    if (playAllBtn) {
      playAllBtn.addEventListener('click', function () {
        if (state.videoTourActive) {
          stopVideoTour();
          return;
        }
        state.videoTourActive = true;
        updatePlayAllButtonLabel();
        selectVideoClip(0, true, true);
      });
    }

    /* Talk Modal Events */
    var talkClose = $('talkModalClose');
    var talkBackdrop = $('talkModalBackdrop');
    if (talkClose) talkClose.addEventListener('click', closeTalkModal);
    if (talkBackdrop) talkBackdrop.addEventListener('click', closeTalkModal);

    /* Document Outside Click & Global Keyboard Shortcuts ('/' & 'Escape') */
    document.addEventListener('click', function (ev) {
      var switcher = $('langSwitcher');
      if (switcher && !switcher.contains(ev.target)) {
        closeLangMenu(false);
      }
      var courseDrop = $('courseNavDrop');
      if (courseDrop && !courseDrop.contains(ev.target)) {
        closeCourseMenu(false);
      }
      var mobDock = $('mobTocDock');
      if (mobDock && !mobDock.contains(ev.target)) {
        closeMobTocPopover();
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (state.askModalOpen) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeAskModal();
          return;
        }
        trapAskModalFocus(ev);
        return;
      }

      if (state.spotModalOpen) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeSpotLightbox();
          return;
        }
        trapSpotModalFocus(ev);
        return;
      }

      if (state.modalOpen) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeTalkModal();
          return;
        }
        trapModalFocus(ev);
        return;
      }

      if (ev.key === 'Escape') {
        closeLangMenu(false);
        closeCourseMenu(false);
        if (searchInput && document.activeElement === searchInput && searchInput.value) {
          searchInput.value = '';
          runSearch('');
        }
        return;
      }

      if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        var tag = document.activeElement && document.activeElement.tagName;
        var isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
          (document.activeElement && document.activeElement.isContentEditable);
        if (!isEditable) {
          ev.preventDefault();
          openAskModal(document.activeElement);
        }
      }
    });
  }

  /* --------------------------------------------------------------------------
     14. Boot Sequence
     -------------------------------------------------------------------------- */
  function init() {
    wireGlobalEvents();
    setupReadingProgress();

    var initialLang = resolveInitialLocale();
    setLanguage(initialLang, { explicit: false, updateUrl: false });
  }

  /* Expose tiny read-only helper for QA & external integrations */
  window.GN_START_APP = {
    setLanguage: function (code) { return setLanguage(code, { explicit: true, updateUrl: true }); },
    getLanguage: function () { return state.lang; },
    setHeroPair: function (idx) { setHeroFlipIndex(idx, { restartTimer: true }); },
    openTalkModal: openTalkModal,
    openAskModal: openAskModal,
    closeAskModal: closeAskModal,
    openSpotLightbox: openSpotLightbox,
    closeSpotLightbox: closeSpotLightbox,
    debugSearch: function (q) {
      return querySearchIndex(q).map(function (r) {
        return { id: r.entry.id, type: r.entry.type, title: r.entry.title, targetId: r.entry.targetId, score: r.score };
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
