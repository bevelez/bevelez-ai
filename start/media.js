/* ==========================================================================
   bevelez.ai/start · Shared Media & Public Gemini Notebook Registry
   Exposes window.GN_START_MEDIA for app.js and multi-locale media routing.
   ========================================================================== */
(function () {
  'use strict';

  var DEFAULT_NOTEBOOK_URL = 'https://notebook.google.com/';
  var HELP_CENTER_URL = 'https://support.google.com/gemininotebook';

  var AUDIO_IDS = [
    'aud-master',
    'aud-mod-0',
    'aud-mod-1',
    'aud-mod-2',
    'aud-mod-3',
    'aud-mod-4',
    'aud-mod-5',
    'aud-mod-6'
  ];

  var LOCALES = ['en', 'es', 'pt', 'ja', 'fr', 'vi', 'zh', 'ar', 'it', 'ko'];

  function buildAudioMap() {
    var map = {};
    for (var i = 0; i < LOCALES.length; i++) {
      var code = LOCALES[i];
      map[code] = {};
      for (var j = 0; j < AUDIO_IDS.length; j++) {
        var id = AUDIO_IDS[j];
        map[code][id] = 'assets/audio/' + code + '/' + id + '.m4a';
      }
    }
    return map;
  }

  var registry = {
    defaultUrl: DEFAULT_NOTEBOOK_URL,
    helpCenterUrl: HELP_CENTER_URL,

    /* Official Gemini Notebook app links */
    appLinks: {
      web: DEFAULT_NOTEBOOK_URL,
      download: DEFAULT_NOTEBOOK_URL,
      ios: 'https://apps.apple.com/app/google-notebooklm/id6737527615',
      android: 'https://play.google.com/store/apps/details?id=com.google.android.apps.labs.language.tailwind'
    },

    /* Unified Public Course Notebook (ALL 7 lessons + Live Tutor Starter Menu + 10-language Audio in ONE notebook) */
    notebooks: {
      NB_MASTER: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_0: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_1: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_2: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_3: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_4: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_5: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d',
      NB_MOD_6: 'https://notebook.google.com/notebook/074f10eb-975e-4e9e-a031-5e2d0d1bc99d'
    },

    /* Native Gemini Notebook Immersive Audio tracks per locale + module */
    audio: buildAudioMap(),

    /* Track readiness flags (all 7 EN lessons + all 10 native language Full Course
       Immersive Audio Overviews are deployed and verified real native .m4a streams) */
    audioReady: {
      en: {
        'aud-master': true,
        'aud-mod-0': true,
        'aud-mod-1': true,
        'aud-mod-2': true,
        'aud-mod-3': true,
        'aud-mod-4': true,
        'aud-mod-5': true,
        'aud-mod-6': true
      },
      es: { 'aud-master': true },
      pt: { 'aud-master': true },
      ja: { 'aud-master': true },
      fr: { 'aud-master': true },
      vi: { 'aud-master': true },
      zh: { 'aud-master': true },
      ar: { 'aud-master': true },
      it: { 'aud-master': true },
      ko: { 'aud-master': true }
    },

    /* Interactive walkthrough scenes for the In-Site Cinema Dock.
       Uses live localized window.GN_ANIMATIONS scenes so every clip stays
       100% topic-matched, translated across all 10 languages (including Arabic RTL),
       and crisp on mobile 390px without stale baked-in video captions. */
    videos: {
      'vid-01': { src: '', poster: '', posterAnim: 'anim-0-hero-converge', ready: false },
      'vid-02': { src: '', poster: '', posterAnim: 'anim-3-checkbox-spotlight', ready: false },
      'vid-03': { src: '', poster: '', posterAnim: 'anim-4-citations', ready: false },
      'vid-04': { src: '', poster: '', posterAnim: 'anim-6-studio-formats', ready: false },
      'vid-05': { src: '', poster: '', posterAnim: 'anim-6b-slide-revise', ready: false },
      'vid-06': { src: '', poster: '', posterAnim: 'anim-10-power-agent', ready: false },
      'vid-07': { src: '', poster: '', posterAnim: 'anim-8-mobile-live', ready: false },
      'vid-08': { src: '', poster: '', posterAnim: 'anim-9-golden-share', ready: false }
    },

    getNotebookUrl: function (key) {
      if (key && registry.notebooks && registry.notebooks[key]) {
        return registry.notebooks[key];
      }
      return DEFAULT_NOTEBOOK_URL;
    },

    getAudioUrl: function (langCode, audioId) {
      var code = (langCode || 'en').toLowerCase();
      if (registry.audioReady[code] && registry.audioReady[code][audioId] &&
          registry.audio[code] && registry.audio[code][audioId]) {
        return registry.audio[code][audioId];
      }
      if (registry.audioReady.en && registry.audioReady.en[audioId] &&
          registry.audio.en && registry.audio.en[audioId]) {
        return registry.audio.en[audioId];
      }
      return '';
    },

    isAudioKnownReady: function (langCode, audioId) {
      var code = (langCode || 'en').toLowerCase();
      return Boolean(
        (registry.audioReady[code] && registry.audioReady[code][audioId]) ||
        (registry.audioReady.en && registry.audioReady.en[audioId])
      );
    },

    isAudioNative: function (langCode, audioId) {
      var code = (langCode || 'en').toLowerCase();
      return Boolean(registry.audioReady[code] && registry.audioReady[code][audioId]);
    },

    getVideoEntry: function (vidId, fallbackItem) {
      var entry = registry.videos && registry.videos[vidId];
      if (typeof entry === 'string') {
        return {
          src: entry,
          posterAnim: (fallbackItem && fallbackItem.posterAnim) || 'anim-1-workspace-map',
          ready: true
        };
      }
      if (entry && typeof entry === 'object') {
        return {
          src: entry.src || (fallbackItem && fallbackItem.src) || '',
          poster: entry.poster || (fallbackItem && fallbackItem.poster) || '',
          posterAnim: entry.posterAnim || (fallbackItem && fallbackItem.posterAnim) || 'anim-1-workspace-map',
          ready: Boolean(entry.ready)
        };
      }
      return {
        src: (fallbackItem && fallbackItem.src) || '',
        posterAnim: (fallbackItem && fallbackItem.posterAnim) || 'anim-1-workspace-map',
        ready: false
      };
    }
  };

  window.GN_START_MEDIA = registry;
})();
