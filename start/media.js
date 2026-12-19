/* ==========================================================================
   bevelez.ai/start · Shared Media & Public Gemini Notebook Registry
   Exposes window.GN_START_MEDIA for app.js and 10-locale synced audio/visuals.
   ========================================================================== */
(function () {
  'use strict';

  var DEFAULT_NOTEBOOK_URL = 'https://notebook.google.com/';
  var HELP_CENTER_URL = 'https://support.google.com/gemininotebook';

  var AUDIO_IDS = ["aud-master", "aud-mod-0", "aud-mod-1", "aud-mod-2", "aud-mod-3", "aud-mod-3b", "aud-mod-4", "aud-mod-5", "aud-mod-6"];
  var LOCALES = ["en", "es", "pt", "ja", "fr", "vi", "zh", "ar", "it", "ko"];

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

    /* Upbeat native Gemini Notebook Immersive Audio tracks across ALL 10 languages (90 tracks) */
    audio: buildAudioMap(),

    audioReady: {
  "en": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "es": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "pt": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "ja": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "fr": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "vi": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "zh": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "ar": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "it": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  },
  "ko": {
    "aud-mod-0": true,
    "aud-mod-1": true,
    "aud-mod-2": true,
    "aud-mod-3": true,
    "aud-mod-3b": true,
    "aud-mod-4": true,
    "aud-mod-5": true,
    "aud-mod-6": true,
    "aud-master": true
  }
},

    audioDurations: {
  "en": {
    "aud-mod-0": "0:34",
    "aud-mod-1": "0:35",
    "aud-mod-2": "0:38",
    "aud-mod-3": "0:42",
    "aud-mod-3b": "0:32",
    "aud-mod-4": "0:38",
    "aud-mod-5": "0:33",
    "aud-mod-6": "0:40",
    "aud-master": "2:00"
  },
  "es": {
    "aud-mod-0": "0:24",
    "aud-mod-1": "0:30",
    "aud-mod-2": "0:31",
    "aud-mod-3": "0:37",
    "aud-mod-3b": "0:28",
    "aud-mod-4": "0:37",
    "aud-mod-5": "0:36",
    "aud-mod-6": "0:28",
    "aud-master": "2:20"
  },
  "pt": {
    "aud-mod-0": "0:31",
    "aud-mod-1": "0:33",
    "aud-mod-2": "0:36",
    "aud-mod-3": "0:40",
    "aud-mod-3b": "0:26",
    "aud-mod-4": "0:32",
    "aud-mod-5": "0:26",
    "aud-mod-6": "0:31",
    "aud-master": "2:08"
  },
  "ja": {
    "aud-mod-0": "0:39",
    "aud-mod-1": "0:34",
    "aud-mod-2": "0:34",
    "aud-mod-3": "0:39",
    "aud-mod-3b": "0:29",
    "aud-mod-4": "0:36",
    "aud-mod-5": "0:36",
    "aud-mod-6": "0:37",
    "aud-master": "2:29"
  },
  "fr": {
    "aud-mod-0": "0:24",
    "aud-mod-1": "0:31",
    "aud-mod-2": "0:27",
    "aud-mod-3": "0:34",
    "aud-mod-3b": "0:29",
    "aud-mod-4": "0:37",
    "aud-mod-5": "0:30",
    "aud-mod-6": "0:30",
    "aud-master": "2:14"
  },
  "vi": {
    "aud-mod-0": "0:29",
    "aud-mod-1": "0:25",
    "aud-mod-2": "0:24",
    "aud-mod-3": "0:28",
    "aud-mod-3b": "0:27",
    "aud-mod-4": "0:27",
    "aud-mod-5": "0:29",
    "aud-mod-6": "0:27",
    "aud-master": "2:08"
  },
  "zh": {
    "aud-mod-0": "0:24",
    "aud-mod-1": "0:28",
    "aud-mod-2": "0:31",
    "aud-mod-3": "0:38",
    "aud-mod-3b": "0:30",
    "aud-mod-4": "0:39",
    "aud-mod-5": "0:29",
    "aud-mod-6": "0:27",
    "aud-master": "2:17"
  },
  "ar": {
    "aud-mod-0": "0:38",
    "aud-mod-1": "0:37",
    "aud-mod-2": "0:33",
    "aud-mod-3": "0:33",
    "aud-mod-3b": "0:34",
    "aud-mod-4": "0:37",
    "aud-mod-5": "0:34",
    "aud-mod-6": "0:38",
    "aud-master": "2:25"
  },
  "it": {
    "aud-mod-0": "0:27",
    "aud-mod-1": "0:34",
    "aud-mod-2": "0:33",
    "aud-mod-3": "0:42",
    "aud-mod-3b": "0:25",
    "aud-mod-4": "0:39",
    "aud-mod-5": "0:33",
    "aud-mod-6": "0:36",
    "aud-master": "2:25"
  },
  "ko": {
    "aud-mod-0": "0:28",
    "aud-mod-1": "0:38",
    "aud-mod-2": "0:30",
    "aud-mod-3": "0:33",
    "aud-mod-3b": "0:28",
    "aud-mod-4": "0:37",
    "aud-mod-5": "0:39",
    "aud-mod-6": "0:32",
    "aud-master": "2:14"
  }
},

    audioCues: {
  "en": {
    "aud-mod-0": [
      0.0,
      9.54,
      17.62,
      25.93
    ],
    "aud-mod-1": [
      0.0,
      9.77,
      22.69
    ],
    "aud-mod-2": [
      0.0,
      12.31,
      25.0
    ],
    "aud-mod-3": [
      0.0,
      15.54,
      23.54,
      30.77
    ],
    "aud-mod-3b": [
      0.0,
      7.0,
      21.08
    ],
    "aud-mod-4": [
      0.0,
      11.62,
      28.93
    ],
    "aud-mod-5": [
      0.0,
      7.7,
      21.54
    ],
    "aud-mod-6": [
      0.0,
      7.46,
      13.7,
      22.46
    ],
    "aud-master": [
      0.0,
      7.93,
      18.24,
      27.77,
      34.46,
      39.77,
      48.54,
      55.46,
      66.08,
      76.23,
      86.84,
      92.94,
      101.84,
      110.64
    ]
  },
  "es": {
    "aud-mod-0": [
      0.0,
      6.3,
      11.8,
      15.9
    ],
    "aud-mod-1": [
      0.0,
      9.4,
      21.2
    ],
    "aud-mod-2": [
      0.0,
      10.1,
      20.0
    ],
    "aud-mod-3": [
      0.0,
      9.3,
      17.8,
      27.2
    ],
    "aud-mod-3b": [
      0.0,
      9.1,
      18.0
    ],
    "aud-mod-4": [
      0.0,
      11.6,
      23.8
    ],
    "aud-mod-5": [
      0.0,
      12.1,
      23.5
    ],
    "aud-mod-6": [
      0.0,
      6.4,
      14.0,
      20.9
    ],
    "aud-master": [
      0.0,
      15.9,
      36.9,
      54.3,
      78.2,
      106.0,
      119.1
    ]
  },
  "pt": {
    "aud-mod-0": [
      0.0,
      8.2,
      16.0,
      22.7
    ],
    "aud-mod-1": [
      0.0,
      11.0,
      25.3
    ],
    "aud-mod-2": [
      0.0,
      11.8,
      23.3
    ],
    "aud-mod-3": [
      0.0,
      10.4,
      19.3,
      28.5
    ],
    "aud-mod-3b": [
      0.0,
      8.4,
      16.4
    ],
    "aud-mod-4": [
      0.0,
      10.8,
      21.4
    ],
    "aud-mod-5": [
      0.0,
      8.3,
      16.3
    ],
    "aud-mod-6": [
      0.0,
      9.5,
      14.7,
      22.8
    ],
    "aud-master": [
      0.0,
      22.7,
      30.7,
      55.1,
      74.1,
      91.1,
      108.4
    ]
  },
  "ja": {
    "aud-mod-0": [
      0.0,
      9.7,
      19.1,
      28.8
    ],
    "aud-mod-1": [
      0.0,
      11.0,
      21.9
    ],
    "aud-mod-2": [
      0.0,
      11.2,
      21.9
    ],
    "aud-mod-3": [
      0.0,
      10.0,
      19.4,
      26.2
    ],
    "aud-mod-3b": [
      0.0,
      9.8,
      19.0
    ],
    "aud-mod-4": [
      0.0,
      11.9,
      23.7
    ],
    "aud-mod-5": [
      0.0,
      12.1,
      23.5
    ],
    "aud-mod-6": [
      0.0,
      7.1,
      14.69,
      27.17
    ],
    "aud-master": [
      0.0,
      21.5,
      36.6,
      63.5,
      84.6,
      105.6,
      126.7
    ]
  },
  "fr": {
    "aud-mod-0": [
      0.0,
      7.2,
      11.8,
      17.7
    ],
    "aud-mod-1": [
      0.0,
      10.3,
      20.2
    ],
    "aud-mod-2": [
      0.0,
      8.9,
      17.6
    ],
    "aud-mod-3": [
      0.0,
      8.7,
      18.7,
      25.0
    ],
    "aud-mod-3b": [
      0.0,
      9.4,
      18.5
    ],
    "aud-mod-4": [
      0.0,
      12.4,
      25.1
    ],
    "aud-mod-5": [
      0.0,
      9.8,
      19.1
    ],
    "aud-mod-6": [
      0.0,
      9.0,
      14.4,
      21.9
    ],
    "aud-master": [
      0.0,
      23.5,
      33.6,
      57.3,
      78.7,
      90.6,
      114.2
    ]
  },
  "vi": {
    "aud-mod-0": [
      0.0,
      7.1,
      13.9,
      20.7
    ],
    "aud-mod-1": [
      0.0,
      7.7,
      16.4
    ],
    "aud-mod-2": [
      0.0,
      8.0,
      15.8
    ],
    "aud-mod-3": [
      0.0,
      6.9,
      13.7,
      19.2
    ],
    "aud-mod-3b": [
      0.0,
      8.9,
      19.3
    ],
    "aud-mod-4": [
      0.0,
      8.9,
      17.5
    ],
    "aud-mod-5": [
      0.0,
      18.55,
      21.71
    ],
    "aud-mod-6": [
      0.0,
      5.91,
      11.62,
      18.19
    ],
    "aud-master": [
      0.0,
      22.57,
      38.63,
      60.37,
      81.05,
      100.9,
      119.1
    ]
  },
  "zh": {
    "aud-mod-0": [
      0.0,
      6.3,
      11.8,
      17.3
    ],
    "aud-mod-1": [
      0.0,
      9.2,
      18.2
    ],
    "aud-mod-2": [
      0.0,
      10.3,
      19.9
    ],
    "aud-mod-3": [
      0.0,
      9.6,
      20.7,
      28.2
    ],
    "aud-mod-3b": [
      0.0,
      9.8,
      19.2
    ],
    "aud-mod-4": [
      0.0,
      12.9,
      24.3
    ],
    "aud-mod-5": [
      0.0,
      9.6,
      18.8
    ],
    "aud-mod-6": [
      0.0,
      6.7,
      13.4,
      19.5
    ],
    "aud-master": [
      0.0,
      17.3,
      40.5,
      60.9,
      72.2,
      96.2,
      116.5
    ]
  },
  "ar": {
    "aud-mod-0": [
      0.0,
      9.6,
      18.9,
      27.6
    ],
    "aud-mod-1": [
      0.0,
      12.1,
      21.6
    ],
    "aud-mod-2": [
      0.0,
      11.3,
      21.4
    ],
    "aud-mod-3": [
      0.0,
      8.0,
      16.4,
      24.1
    ],
    "aud-mod-3b": [
      0.0,
      11.3,
      21.9
    ],
    "aud-mod-4": [
      0.0,
      12.1,
      24.8
    ],
    "aud-mod-5": [
      0.0,
      11.5,
      21.8
    ],
    "aud-mod-6": [
      0.0,
      11.7,
      18.8,
      27.7
    ],
    "aud-master": [
      0.0,
      27.07,
      54.21,
      71.23,
      85.63,
      104.64,
      130.6
    ]
  },
  "it": {
    "aud-mod-0": [
      0.0,
      7.0,
      13.1,
      20.0
    ],
    "aud-mod-1": [
      0.0,
      11.5,
      22.0
    ],
    "aud-mod-2": [
      0.0,
      10.8,
      21.2
    ],
    "aud-mod-3": [
      0.0,
      10.6,
      20.4,
      31.5
    ],
    "aud-mod-3b": [
      0.0,
      8.1,
      15.7
    ],
    "aud-mod-4": [
      0.0,
      12.6,
      25.5
    ],
    "aud-mod-5": [
      0.0,
      11.0,
      21.5
    ],
    "aud-mod-6": [
      0.0,
      10.7,
      20.4,
      26.8
    ],
    "aud-master": [
      0.0,
      20.0,
      41.3,
      62.0,
      84.3,
      99.5,
      128.6
    ]
  },
  "ko": {
    "aud-mod-0": [
      0.0,
      8.5,
      13.7,
      20.0
    ],
    "aud-mod-1": [
      0.0,
      13.1,
      28.5
    ],
    "aud-mod-2": [
      0.0,
      9.7,
      19.4
    ],
    "aud-mod-3": [
      0.0,
      8.6,
      16.1,
      23.4
    ],
    "aud-mod-3b": [
      0.0,
      8.7,
      17.7
    ],
    "aud-mod-4": [
      0.0,
      12.4,
      24.1
    ],
    "aud-mod-5": [
      0.0,
      12.9,
      28.6
    ],
    "aud-mod-6": [
      0.0,
      8.3,
      15.6,
      23.4
    ],
    "aud-master": [
      0.0,
      22.6,
      31.8,
      57.1,
      69.6,
      93.0,
      113.9
    ]
  }
},

    /* Interactive localized walkthrough scenes synced 1:1 with native Immersive Audio */
    videos: {
      'vid-01': { src: '', poster: '', posterAnim: 'anim-0-hero-converge', audioId: 'aud-mod-0', ready: false },
      'vid-02': { src: '', poster: '', posterAnim: 'anim-3-checkbox-spotlight', audioId: 'aud-mod-1', ready: false },
      'vid-03': { src: '', poster: '', posterAnim: 'anim-4-citations', audioId: 'aud-mod-2', ready: false },
      'vid-04': { src: '', poster: '', posterAnim: 'anim-6-studio-formats', audioId: 'aud-mod-3', ready: false },
      'vid-05': { src: '', poster: '', posterAnim: 'anim-6b-slide-revise', audioId: 'aud-mod-3b', ready: false },
      'vid-06': { src: '', poster: '', posterAnim: 'anim-10-power-agent', audioId: 'aud-mod-6', ready: false },
      'vid-07': { src: '', poster: '', posterAnim: 'anim-8-mobile-live', audioId: 'aud-mod-4', ready: false },
      'vid-08': { src: '', poster: '', posterAnim: 'anim-9-golden-share', audioId: 'aud-mod-5', ready: false }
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

    getAudioDuration: function (langCode, audioId) {
      var code = (langCode || 'en').toLowerCase();
      if (registry.audioDurations[code] && registry.audioDurations[code][audioId]) {
        return registry.audioDurations[code][audioId];
      }
      if (registry.audioDurations.en && registry.audioDurations.en[audioId]) {
        return registry.audioDurations.en[audioId];
      }
      return '0:35';
    },

    getAudioCues: function (langCode, audioId) {
      var code = (langCode || 'en').toLowerCase();
      if (registry.audioCues[code] && registry.audioCues[code][audioId]) {
        return registry.audioCues[code][audioId];
      }
      if (registry.audioCues.en && registry.audioCues.en[audioId]) {
        return registry.audioCues.en[audioId];
      }
      return [0];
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
      if (entry && typeof entry === 'object') {
        return {
          src: entry.src || (fallbackItem && fallbackItem.src) || '',
          poster: entry.poster || (fallbackItem && fallbackItem.poster) || '',
          posterAnim: entry.posterAnim || (fallbackItem && fallbackItem.posterAnim) || 'anim-1-workspace-map',
          audioId: entry.audioId || 'aud-mod-0',
          ready: Boolean(entry.ready)
        };
      }
      return {
        src: (fallbackItem && fallbackItem.src) || '',
        posterAnim: (fallbackItem && fallbackItem.posterAnim) || 'anim-1-workspace-map',
        audioId: 'aud-mod-0',
        ready: false
      };
    }
  };

  window.GN_START_MEDIA = registry;
})();
