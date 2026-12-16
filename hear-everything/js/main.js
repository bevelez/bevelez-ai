import { EclipseHorizonStage } from './waveform-stage.js';
import { WorldAudioEngine } from './audio-engine.js';
import {
  BUILDER_TOPICS,
  BUILDER_STYLES,
  BUILDER_MUSIC,
  BUILDER_VIBE,
  BUILDER_VOICES,
  BUILDER_LANGS,
} from './worlds-data.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const PLAY_SVG = '<svg width="11" height="12" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M1 0.5 9.5 6 1 11.5z"/></svg>';
const PAUSE_SVG = '<svg width="11" height="12" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M1 1h2.8v10H1zM6.2 1H9v10H6.2z"/></svg>';

const fmtTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const fmtShort = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const fmtMins = (sec) => `${Math.max(1, Math.round((sec || 300) / 60))} min`;

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const SPEED_STEPS = [1, 1.25, 1.5];

let catalog = null;
let worlds = [];
let categories = [];
let films = [];
let activeIdx = 0;
let activeView = 'featured'; // 'featured' | 'all' | 'cat:<id>' | 'builder' | 'films'
let homeCatFilter = 'all';
let libFilter = 'all';
let libQuery = '';
let currentFilmId = 'v2';
let speedIdx = 0;
let isScrubbing = false;
let paletteUnlocked = false;
let engine = null;
let stage = null;
let promptsCache = null;
let promptsPromise = null;
const playedIds = new Set();

async function getWorldPrompt(w) {
  if (!w) return '';
  if (w.prompt) return w.prompt;
  if (!promptsCache) {
    if (!promptsPromise) {
      promptsPromise = fetch('assets/data/prompts.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    }
    promptsCache = await promptsPromise;
  }
  return promptsCache[w.id] || '';
}
const surpriseSeenCats = new Set();

const CAT_ALIASES = {
  'one page, many worlds': 'one-page',
  'students & study': 'students',
  'work & everyday docs': 'work',
  'music & sound design': 'music',
  'music & sound': 'music',
  'science & space': 'science',
  'nature & weather': 'science',
  'curious history': 'science',
  'architecture & cities': 'culture',
  'mind & philosophy': 'students',
  'food, travel & culture': 'culture',
  'sports, food & culture': 'culture',
  'sports, games & movies': 'culture',
  'comedy & courtroom': 'comedy',
  'global languages': 'languages',
};

function normalizeCategory(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return CAT_ALIASES[s] || s || 'one-page';
}

function getReceiptUrl(w) {
  return (w && (w.artifactUrl || w.notebookUrl)) || '';
}

// Toast
const toastEl = $('#toast');
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// Mobile Sidebar Drawer
const sidebarEl = $('#sidebar');
const railBackdrop = $('#rail-backdrop');
const mobMenuBtn = $('#mob-menu-btn');

function setSidebarOpen(open) {
  sidebarEl.classList.toggle('is-open', open);
  railBackdrop.hidden = !open;
  mobMenuBtn.setAttribute('aria-expanded', String(open));
}

mobMenuBtn.addEventListener('click', () => setSidebarOpen(!sidebarEl.classList.contains('is-open')));
$('#rail-close').addEventListener('click', () => setSidebarOpen(false));
railBackdrop.addEventListener('click', () => setSidebarOpen(false));

// Filter helper: match category including one-page sub-collection & multilingual members
function worldsForCategory(catId) {
  if (catId === 'all') return worlds;
  if (catId === 'one-page') return worlds.filter((w) => w.category === 'one-page' || Boolean(w.subCollection));
  if (catId === 'languages') return worlds.filter((w) => w.category === 'languages' || (w.language && w.language.toLowerCase() !== 'english'));
  return worlds.filter((w) => w.category === catId);
}

// ==========================================================================
// SIDEBAR & VIEW NAVIGATION (#1491 exact clean order)
// ==========================================================================
function renderSidebar() {
  const nav = $('#rail-nav');
  const populatedCats = categories.filter((c) => worldsForCategory(c.id).length > 0);
  const items = [
    { key: 'featured', label: 'Featured Worlds' },
    ...populatedCats.map((c) => ({ key: `cat:${c.id}`, label: c.label })),
    { key: 'all', label: 'All Worlds' },
    { divider: true },
    { key: 'builder', label: 'Make Your Own' },
    { key: 'films', label: 'Launch Films' },
  ];

  nav.innerHTML = items
    .map((it) =>
      it.divider
        ? '<div class="rail-divider" aria-hidden="true"></div>'
        : `<button class="r-link ${activeView === it.key ? 'is-active' : ''}" data-view-btn="${it.key}" type="button">${esc(it.label)}</button>`
    )
    .join('');

  nav.querySelectorAll('[data-view-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openView(btn.dataset.viewBtn);
      setSidebarOpen(false);
    });
  });
}

function openView(viewKey) {
  activeView = viewKey;
  renderSidebar();

  const isLib = viewKey === 'all' || viewKey.startsWith('cat:');
  $('#view-featured').hidden = viewKey !== 'featured';
  $('#view-library').hidden = !isLib;
  $('#view-builder').hidden = viewKey !== 'builder';
  $('#view-films').hidden = viewKey !== 'films';

  if (isLib) {
    libFilter = viewKey === 'all' ? 'all' : viewKey.slice(4);
    renderLibraryView();
  }
  if (viewKey === 'films') {
    hydrateFilmPoster();
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
}

$$('[data-view-link]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    openView(el.dataset.viewLink);
    setSidebarOpen(false);
  });
});

$$('[data-open-view]').forEach((btn) => {
  btn.addEventListener('click', () => openView(btn.dataset.openView));
});

// ==========================================================================
// CARD & TRACKLIST RENDERERS
// ==========================================================================
function renderCardHTML(w) {
  const idx = worlds.findIndex((x) => x.id === w.id);
  const isAct = idx === activeIdx;
  const isPlay = isAct && engine?.isPlaying;
  const langTag = w.language && w.language !== 'English' && !w.genre.toLowerCase().includes(w.language.toLowerCase()) ? `${w.language} · ` : '';
  return `
    <article class="card ${isAct ? 'is-active' : ''}" data-play-idx="${idx}" tabindex="0" role="button" aria-label="Play ${esc(w.title)}">
      <div class="cov">
        <img src="${w.cover}" width="400" height="400" alt="${esc(w.title)}" loading="lazy" decoding="async">
        <span class="cov-hover-play" aria-hidden="true">${isPlay ? PAUSE_SVG : PLAY_SVG}</span>
      </div>
      <h3 class="c-title">${esc(w.title)}</h3>
      <div class="c-meta-row">
        <p class="c-meta">${esc(langTag)}${esc(w.genre)} · ${fmtMins(w.durationSec)}</p>
        <button class="c-prompt-btn" data-prompt-idx="${idx}" type="button">Prompt</button>
      </div>
    </article>
  `;
}

function bindCardEvents(container) {
  container.querySelectorAll('[data-play-idx]').forEach((card) => {
    const trigger = () => {
      const idx = Number(card.dataset.playIdx);
      if (idx === activeIdx && engine.isPlaying) {
        engine.pause();
      } else {
        selectWorld(idx, true, 0);
      }
    };
    card.addEventListener('click', trigger);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger();
      }
    });
  });
  container.querySelectorAll('[data-prompt-idx]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRecipeDrawer(Number(btn.dataset.promptIdx));
    });
  });
}

function renderFeaturedHome() {
  const featured = worlds.filter((w) => w.featured).slice(0, 4);
  const fGrid = $('#featured-grid');
  fGrid.innerHTML = featured.map(renderCardHTML).join('');
  bindCardEvents(fGrid);

  const toasterSlice = worlds.filter((w) => w.subCollection === 'toaster').slice(0, 4);
  const opGrid = $('#home-onepage-grid');
  opGrid.innerHTML = toasterSlice.map(renderCardHTML).join('');
  bindCardEvents(opGrid);
  const opBtn = $('#btn-home-onepage-all');
  if (opBtn) opBtn.textContent = `Explore all ${worldsForCategory('one-page').length} →`;

  // Subtle inline category selector below the fold (#1491)
  const homeTabs = $('#home-cat-tabs');
  if (homeTabs) {
    const populatedCats = categories.filter((c) => worldsForCategory(c.id).length > 0);
    const tabs = [{ id: 'all', label: 'All' }, ...populatedCats];
    homeTabs.innerHTML = tabs
      .map(
        (t) => `<button class="f-tab" role="tab" aria-selected="${t.id === homeCatFilter}" data-home-cat="${t.id}" type="button">${esc(t.label)}</button>`
      )
      .join('');
    homeTabs.querySelectorAll('[data-home-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        homeCatFilter = btn.dataset.homeCat;
        renderFeaturedHome();
      });
    });
  }

  const list = worldsForCategory(homeCatFilter).slice(0, 10);
  const tl = $('#home-tracklist');
  tl.innerHTML = list
    .map((w, i) => {
      const idx = worlds.findIndex((x) => x.id === w.id);
      const isAct = idx === activeIdx;
      const isPlay = isAct && engine?.isPlaying;
      const played = playedIds.has(w.id);
      return `
        <div class="t-row ${isAct ? 'is-active' : ''}">
          <span class="t-num">${String(i + 1).padStart(2, '0')}</span>
          <div class="t-body" data-row-play="${idx}">
            <div class="t-name">${esc(w.title)}</div>
            <div class="t-sub">${esc(w.genre)} · ${esc(w.source)}${played ? ' · <span class="t-played">Played</span>' : ''}</div>
          </div>
          <button class="t-prompt" data-row-prompt="${idx}" type="button">Prompt</button>
          <button class="t-play" data-row-play="${idx}" type="button" aria-label="${isPlay ? 'Pause' : 'Play'} ${esc(w.title)}">${isPlay ? PAUSE_SVG : PLAY_SVG}</button>
        </div>
      `;
    })
    .join('');

  tl.querySelectorAll('[data-row-play]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.rowPlay);
      if (idx === activeIdx && engine.isPlaying) engine.pause();
      else selectWorld(idx, true, 0);
    });
  });
  tl.querySelectorAll('[data-row-prompt]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRecipeDrawer(Number(btn.dataset.rowPrompt));
    });
  });
}

function renderLibraryView() {
  const populatedCats = categories.filter((c) => worldsForCategory(c.id).length > 0);
  const activeCatObj = categories.find((c) => c.id === libFilter);

  if (libFilter === 'all') {
    $('#lib-heading').textContent = 'All worlds';
    $('#lib-dek').textContent = `${worlds.length} full-length productions built inside Gemini Notebook Immersive Audio. Tap any cover to listen, verify in Notebook, or grab its prompt.`;
  } else if (libFilter === 'one-page') {
    $('#lib-heading').textContent = 'One page, many worlds';
    $('#lib-dek').textContent = 'The exact same single page uploaded once and spun into completely different genres, music, settings, and languages.';
  } else if (activeCatObj) {
    $('#lib-heading').textContent = activeCatObj.label;
    $('#lib-dek').textContent = `Full-length ${activeCatObj.label.toLowerCase()} worlds generated inside Gemini Notebook Immersive Audio.`;
  }

  // Search bar inside All Worlds only (#1491); collapse toolbar cleanly on desktop category views (#1499 fix #6)
  const searchInput = $('#lib-search');
  searchInput.hidden = libFilter !== 'all';
  const toolbar = $('#lib-toolbar');
  if (toolbar) {
    toolbar.classList.toggle('is-empty', libFilter !== 'all' && window.innerWidth >= 1024);
  }
  if (libFilter !== 'all' && libQuery) {
    libQuery = '';
    searchInput.value = '';
  }

  // Quiet text filter row (#1475)
  const filterBar = $('#lib-filters');
  const tabs = [{ id: 'all', label: 'All' }, ...populatedCats];
  filterBar.innerHTML = tabs
    .map(
      (t) => `<button class="f-tab" role="tab" aria-selected="${t.id === libFilter}" data-lib-cat="${t.id}" type="button">${esc(t.label)}</button>`
    )
    .join('');

  filterBar.querySelectorAll('[data-lib-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      libFilter = btn.dataset.libCat;
      activeView = libFilter === 'all' ? 'all' : `cat:${libFilter}`;
      renderSidebar();
      renderLibraryView();
    });
  });

  const q = libQuery.trim().toLowerCase();
  const baseList = worldsForCategory(libFilter).filter((w) => {
    if (!q) return true;
    return `${w.title} ${w.genre} ${w.source} ${w.hook} ${w.language || ''}`.toLowerCase().includes(q);
  });

  const content = $('#lib-content');
  if (!baseList.length) {
    content.innerHTML = '<p class="empty-state">No audio worlds match that search yet. Try clearing the search filter.</p>';
    return;
  }

  if (libFilter === 'one-page' && !q) {
    const toaster = baseList.filter((w) => w.subCollection === 'toaster');
    const safety = baseList.filter((w) => w.subCollection === 'safety-card');
    const trail = baseList.filter((w) => w.subCollection === 'trail-guide');
    const caffeine = baseList.filter((w) => w.subCollection === 'caffeine');
    const others = baseList.filter((w) => !['toaster', 'safety-card', 'trail-guide', 'caffeine'].includes(w.subCollection));
    let html = '';
    if (toaster.length) {
      html += `<div class="group-block"><div class="group-head"><h2>Two-Slice Toaster Manual — Page 14</h2><p>One boring kitchen appliance safety page turned into ${toaster.length} completely different worlds, including Spanish, Japanese, and French.</p></div><div class="cover-grid">${toaster.map(renderCardHTML).join('')}</div></div>`;
    }
    if (safety.length) {
      html += `<div class="group-block"><div class="group-head"><h2>Passenger Safety Card — One Page, ${safety.length} Worlds</h2><p>The exact same airplane safety card transformed into ${safety.length} wildly different worlds — stage tragedy, heist briefing, bedtime story, town crier, mission control, cooking judges, ghost story, and Spanish telenovela.</p></div><div class="cover-grid">${safety.map(renderCardHTML).join('')}</div></div>`;
    }
    if (trail.length) {
      html += `<div class="group-block"><div class="group-head"><h2>Alpine Trail Guide — One Page, ${trail.length} Worlds</h2><p>The exact same 310-word backcountry hiking &amp; safety page spun into ${trail.length} contrasting worlds — meadow whisper, championship summit call, rescue cabin debrief, campfire ghost story, comedy roast, overlook keynote, Spanish mountain chronicle, and French refuge debate.</p></div><div class="cover-grid">${trail.map(renderCardHTML).join('')}</div></div>`;
    }
    if (caffeine.length) {
      html += `<div class="group-block"><div class="group-head"><h2>One-Page Caffeine Notes</h2><p>The exact same 1-page coffee note transformed into ${caffeine.length} contrasting genres, rooms, and music styles.</p></div><div class="cover-grid">${caffeine.map(renderCardHTML).join('')}</div></div>`;
    }
    if (others.length) {
      html += `<div class="group-block"><div class="group-head"><h2>More one-page comparisons</h2></div><div class="cover-grid">${others.map(renderCardHTML).join('')}</div></div>`;
    }
    content.innerHTML = html;
  } else {
    content.innerHTML = `<div class="cover-grid">${baseList.map(renderCardHTML).join('')}</div>`;
  }
  bindCardEvents(content);
}

$('#lib-search').addEventListener('input', (e) => {
  libQuery = e.target.value;
  renderLibraryView();
});

// ==========================================================================
// ACTIVE WORLD & AUDIO SYNC
// ==========================================================================
function syncPlayUI(playing) {
  const hBtn = $('#hero-play');
  const pBtn = $('#pl-play');
  hBtn.setAttribute('aria-pressed', String(playing));
  pBtn.setAttribute('aria-pressed', String(playing));
  hBtn.setAttribute('aria-label', playing ? 'Pause active world' : 'Play active world');
  pBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('#hero-play-lbl').textContent = playing ? 'Pause' : 'Play';

  renderFeaturedHome();
  if (!$('#view-library').hidden) renderLibraryView();
}

function renderActiveWorld() {
  const w = worlds[activeIdx];
  if (!w) return;
  if (paletteUnlocked && stage) stage.setPalette(w.palette || catalog.defaultPalette, true);

  $('#np-title').textContent = w.title;
  $('#np-hook').textContent = w.hook;

  // Receipts link in Now Playing bar (#1492 / #1496)
  const heroVerify = $('#btn-hero-verify');
  const receiptUrl = getReceiptUrl(w);
  if (heroVerify) {
    if (receiptUrl) {
      heroVerify.href = receiptUrl;
      heroVerify.hidden = false;
    } else {
      heroVerify.hidden = true;
    }
  }

  const chEl = $('#np-chapters');
  const cues = (w.cues || []).filter((c) => c.t > 0).slice(0, 1);
  chEl.innerHTML = cues
    .map((c) => `<button class="chap-link" data-cue-t="${c.t}" type="button"><b>${fmtShort(c.t)}</b>${esc(c.label)}</button>`)
    .join('');
  chEl.querySelectorAll('[data-cue-t]').forEach((btn) => {
    btn.addEventListener('click', () => {
      paletteUnlocked = true;
      stage.setPalette(w.palette || catalog.defaultPalette, true);
      engine.loadTrack(activeIdx, true, Number(btn.dataset.cueT));
    });
  });

  // Player bar sync
  $('#pl-thumb').src = w.cover;
  $('#pl-thumb').alt = w.title;
  $('#pl-title').textContent = w.title;
  $('#pl-sub').textContent = w.genre;
  const plOrigLink = $('#pl-orig-link');
  const plOrigSep = $('#pl-orig-sep');
  if (plOrigLink) {
    if (receiptUrl) {
      plOrigLink.href = receiptUrl;
      plOrigLink.hidden = false;
      if (plOrigSep) plOrigSep.hidden = false;
    } else {
      plOrigLink.hidden = true;
      if (plOrigSep) plOrigSep.hidden = true;
    }
  }
  $('#pl-cur').textContent = '00:00';
  $('#pl-dur').textContent = fmtTime(w.durationSec);
  $('#pl-scrub-bar').value = '0';
  $('#pl-scrub').style.setProperty('--p', '0%');

  renderFeaturedHome();
  if (!$('#view-library').hidden) renderLibraryView();
  updateMediaSessionMetadata(w);
}

function selectWorld(idx, autoplay = false, seekSec = 0) {
  activeIdx = Math.max(0, Math.min(worlds.length - 1, idx));
  paletteUnlocked = true;
  renderActiveWorld();
  if (autoplay) {
    engine.loadTrack(activeIdx, true, seekSec);
    applyPlaybackRate();
  } else {
    engine.loadTrack(activeIdx, false, null);
  }
}

function applyPlaybackRate() {
  if (!engine) return;
  engine.audio.playbackRate = SPEED_STEPS[speedIdx];
  if ('preservesPitch' in engine.audio) engine.audio.preservesPitch = true;
}

// Media Session lock-screen controls
function updateMediaSessionMetadata(w) {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: w.title,
      artist: 'Gemini Notebook · Immersive Audio',
      album: w.genre,
      artwork: [{ src: new URL(w.cover, window.location.href).href, sizes: '400x400', type: 'image/webp' }],
    });
  } catch {}
}

function syncMediaSessionState(playing) {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch {}
}

// ==========================================================================
// RECIPE DRAWER
// ==========================================================================
const drawerEl = $('#recipe-drawer');
const drawerBackdrop = $('#drawer-backdrop');
let drawerIdx = 0;

function openRecipeDrawer(idx) {
  drawerIdx = idx;
  const w = worlds[idx];
  if (!w) return;
  $('#drawer-title').textContent = w.title;
  const subParts = [w.genre, w.source];
  if (w.language && w.language !== 'English') subParts.push(w.language);
  $('#drawer-sub').textContent = subParts.filter(Boolean).join(' · ');
  $('#drawer-hook').textContent = w.hook;
  const immediatePrompt = w.prompt || promptsCache?.[w.id] || '';
  $('#drawer-prompt').textContent = immediatePrompt || 'Loading recipe…';
  if (!immediatePrompt) {
    getWorldPrompt(w).then((txt) => {
      if (drawerIdx === idx) $('#drawer-prompt').textContent = txt;
    });
  }

  const verifyEl = $('#drawer-verify');
  const receiptUrl = getReceiptUrl(w);
  if (verifyEl) {
    if (receiptUrl) {
      verifyEl.href = receiptUrl;
      verifyEl.textContent = 'Hear original in Gemini Notebook ↗';
      verifyEl.classList.add('text-act--hi');
    } else {
      verifyEl.href = 'https://notebook.google.com/';
      verifyEl.textContent = 'Open Gemini Notebook ↗';
      verifyEl.classList.remove('text-act--hi');
    }
  }

  const chEl = $('#drawer-chapters');
  chEl.innerHTML = (w.cues || [])
    .map((c) => `<button class="chap-link" data-d-cue="${c.t}" type="button"><b>${fmtShort(c.t)}</b>${esc(c.label)}</button>`)
    .join('');
  chEl.querySelectorAll('[data-d-cue]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectWorld(idx, true, Number(btn.dataset.dCue));
      closeRecipeDrawer();
    });
  });

  const xTxt = `Listen to "${w.title}" — made straight from ${w.source.toLowerCase()} inside Gemini Notebook Immersive Audio.\n\nExplore the full library & copy prompts at bevelez.ai/hear-everything #HearEverything`;
  $('#drawer-share-x').href = `https://x.com/intent/tweet?text=${encodeURIComponent(xTxt)}`;

  drawerEl.hidden = false;
  drawerBackdrop.hidden = false;
}

function closeRecipeDrawer() {
  drawerEl.hidden = true;
  drawerBackdrop.hidden = true;
}

$('#drawer-close').addEventListener('click', closeRecipeDrawer);
drawerBackdrop.addEventListener('click', closeRecipeDrawer);
$('#drawer-copy').addEventListener('click', async () => {
  const txt = await getWorldPrompt(worlds[drawerIdx]);
  copyText(txt, 'Recipe copied');
});

// ==========================================================================
// MAKE YOUR OWN BUILDER
// ==========================================================================
const bState = {
  topicIdx: 0,
  customTopic: '',
  styleIdx: 0,
  musicIdx: 0,
  vibeIdx: 0,
  voiceIdx: 0,
  length: '5 minutes',
  langIdx: 0,
};

function buildPromptText() {
  const topic = bState.customTopic.trim() || BUILDER_TOPICS[bState.topicIdx].text;
  const style = BUILDER_STYLES[bState.styleIdx];
  const music = BUILDER_MUSIC[bState.musicIdx];
  const vibe = BUILDER_VIBE[bState.vibeIdx];
  const voice = BUILDER_VOICES[bState.voiceIdx];
  const lang = BUILDER_LANGS[bState.langIdx];
  const langRule =
    lang.value === 'English'
      ? 'LANGUAGE: Natural, conversational English.'
      : `LANGUAGE: Output entirely in natural, idiomatic ${lang.value} (even if my uploaded source is in another language).`;

  return `Create a ${bState.length.replace(' minutes', '-minute')} Gemini Notebook Immersive Audio show turning ${topic} into ${style.desc}.

${music.rule}
${vibe.rule}
${voice.rule}
${langRule}

PACING: Hook the listener inside the first 10 seconds with a vivid opening line or sound cue, stay faithful to every real detail in my source, and land a memorable finish.`;
}

function updateBuilderUI() {
  $('#b-output').textContent = buildPromptText();
  const lang = BUILDER_LANGS[bState.langIdx];
  const lenTag = `${parseInt(bState.length, 10) || 5} MIN`;
  const style = BUILDER_STYLES[bState.styleIdx];
  $('#b-sig').textContent = `${style.label.toUpperCase()} · ${lenTag} · ${lang.code}`;
}

function bindRadio(container, onPick) {
  const keys = Array.from(container.querySelectorAll('[role="radio"]'));
  const select = (target, focus = false) => {
    keys.forEach((k) => {
      const on = k === target;
      k.setAttribute('aria-checked', String(on));
      k.tabIndex = on ? 0 : -1;
    });
    if (focus) target.focus();
    onPick(target);
  };
  keys.forEach((k, i) => {
    k.addEventListener('click', () => select(k, false));
    k.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % keys.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + keys.length) % keys.length;
      if (next !== null) {
        e.preventDefault();
        select(keys[next], true);
      }
    });
  });
  return { selectIdx: (i) => keys[i] && select(keys[i], false) };
}

function initBuilder() {
  const fill = (sel, arr, getLbl, activeI) => {
    const el = $(sel);
    el.innerHTML = arr
      .map(
        (x, i) =>
          `<button class="b-key" role="radio" aria-checked="${i === activeI}" tabindex="${i === activeI ? 0 : -1}" data-i="${i}" type="button">${esc(getLbl(x))}</button>`
      )
      .join('');
    return el;
  };

  const tEl = fill('#b-topics', BUILDER_TOPICS, (x) => x.label, bState.topicIdx);
  const sEl = fill('#b-styles', BUILDER_STYLES, (x) => x.label, bState.styleIdx);
  const mEl = fill('#b-music', BUILDER_MUSIC, (x) => x.label, bState.musicIdx);
  const vEl = fill('#b-vibe', BUILDER_VIBE, (x) => x.label, bState.vibeIdx);
  const voEl = fill('#b-voices', BUILDER_VOICES, (x) => x.label, bState.voiceIdx);
  const lEl = fill('#b-lang', BUILDER_LANGS, (x) => x.code, bState.langIdx);

  bindRadio(tEl, (k) => { bState.topicIdx = Number(k.dataset.i); updateBuilderUI(); });
  const mGrp = bindRadio(mEl, (k) => { bState.musicIdx = Number(k.dataset.i); updateBuilderUI(); });
  bindRadio(sEl, (k) => {
    bState.styleIdx = Number(k.dataset.i);
    if (BUILDER_STYLES[bState.styleIdx].id === 'courtroom') {
      bState.musicIdx = 2;
      mGrp.selectIdx(2);
    }
    updateBuilderUI();
  });
  bindRadio(vEl, (k) => { bState.vibeIdx = Number(k.dataset.i); updateBuilderUI(); });
  bindRadio(voEl, (k) => { bState.voiceIdx = Number(k.dataset.i); updateBuilderUI(); });
  bindRadio(lEl, (k) => { bState.langIdx = Number(k.dataset.i); updateBuilderUI(); });
  bindRadio($('#b-length'), (k) => { bState.length = k.dataset.val; updateBuilderUI(); });

  $('#b-custom-topic').addEventListener('input', (e) => { bState.customTopic = e.target.value; updateBuilderUI(); });
  $('#b-copy').addEventListener('click', () => copyText(buildPromptText(), 'Recipe copied'));
  $('#b-copy-link').addEventListener('click', () => {
    const u = new URL(window.location.href);
    u.searchParams.set('view', 'builder');
    copyText(u.toString(), 'Link copied');
  });

  updateBuilderUI();
}

// ==========================================================================
// LAUNCH FILMS
// ==========================================================================
const filmEl = $('#launch-film');
const filmStageEl = $('#film-stage');
const filmPlayBtn = $('#film-play-btn');

function hydrateFilmPoster() {
  if (filmEl && filmEl.dataset.poster && !filmEl.getAttribute('poster')) {
    filmEl.setAttribute('poster', filmEl.dataset.poster);
  }
}

function renderFilmTabs() {
  const tabsEl = $('#film-tabs');
  tabsEl.innerHTML = films
    .map((f) => {
      const lbl = f.ready ? `${f.num} · ${f.label}` : `${f.num} · ${f.label} · soon`;
      return `<button class="f-tab" role="tab" aria-selected="${f.id === currentFilmId}" data-film="${f.id}" ${f.ready ? '' : 'disabled'} type="button">${esc(lbl)}</button>`;
    })
    .join('');

  tabsEl.querySelectorAll('[data-film]:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => selectFilm(btn.dataset.film));
  });
}

function selectFilm(id) {
  const f = films.find((x) => x.id === id && x.ready);
  if (!f) return;
  currentFilmId = f.id;
  renderFilmTabs();
  filmEl.pause();
  filmEl.controls = false;
  filmStageEl.classList.remove('is-playing');
  filmEl.dataset.poster = f.poster;
  filmEl.setAttribute('poster', f.poster);
  const s = filmEl.querySelector('source');
  if (s) s.src = f.src;
  filmEl.load();
  $('#film-dur').textContent = f.duration;
  $('#film-cap').textContent = f.caption;
}

if (filmEl && filmPlayBtn) {
  filmPlayBtn.addEventListener('click', () => {
    hydrateFilmPoster();
    engine?.pause();
    filmEl.controls = true;
    filmStageEl.classList.add('is-playing');
    filmEl.play().catch(() => {});
  });
  filmEl.addEventListener('play', () => {
    engine?.pause();
    filmEl.controls = true;
    filmStageEl.classList.add('is-playing');
  });
  filmEl.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(filmEl.duration) && filmEl.duration > 0) {
      $('#film-dur').textContent = fmtTime(filmEl.duration);
    }
  });
}

async function copyText(txt, okMsg) {
  try {
    await navigator.clipboard.writeText(txt);
    showToast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(okMsg);
  }
}

// ==========================================================================
// BOOT FROM catalog.json
// ==========================================================================
async function boot() {
  const res = await fetch('assets/data/catalog.json?v=20261216-art131');
  catalog = await res.json();
  worlds = (catalog.worlds || []).map((w) => ({
    ...w,
    category: normalizeCategory(w.category),
    subCollection: w.subCollection || w.onePageGroup || null,
    source: w.sourceDoc || w.source || '',
    durationSec: w.durationSec ?? w.duration ?? 300,
  }));
  categories = catalog.categories || [];
  films = catalog.films || [];
  if (films.length) currentFilmId = films[0].id;

  // Initialize seamless screen-blended Eclipse-Horizon wave in official Gemini Cobalt
  stage = new EclipseHorizonStage($('#eclipse-canvas'), catalog.defaultPalette, {
    onTap: () => engine.togglePlay(),
    onSwipe: (dir) => selectWorld((activeIdx + dir + worlds.length) % worlds.length, true, 0),
  });

  // Single-source-of-truth Audio Engine
  engine = new WorldAudioEngine(worlds, {
    onStateChange: (playing) => {
      stage.setPlaying(playing);
      applyPlaybackRate();
      if (playing) {
        playedIds.add(worlds[activeIdx].id);
        if (!paletteUnlocked) {
          paletteUnlocked = true;
          stage.setPalette(worlds[activeIdx].palette || catalog.defaultPalette, true);
        }
        if (filmEl && !filmEl.paused) filmEl.pause();
      }
      syncPlayUI(playing);
      syncMediaSessionState(playing);
    },
    onTimeUpdate: (cur, dur) => {
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
      $('#pl-cur').textContent = fmtTime(cur);
      $('#pl-dur').textContent = fmtTime(dur);
      $('#pl-scrub').style.setProperty('--p', `${pct.toFixed(2)}%`);
      if (!isScrubbing && dur > 0) {
        $('#pl-scrub-bar').value = String(Math.round((cur / dur) * 1000));
      }
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession && dur > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: SPEED_STEPS[speedIdx],
            position: Math.min(cur, dur),
          });
        } catch {}
      }
    },
    onAutoAdvance: (nextIdx) => {
      selectWorld(nextIdx, true, 0);
      showToast(`Now playing — ${worlds[nextIdx].title}`);
    },
    onError: (msg) => showToast(msg),
  });

  engine.audio.addEventListener('loadedmetadata', applyPlaybackRate);
  engine.audio.addEventListener('play', applyPlaybackRate);

  // Media Session handlers
  if ('mediaSession' in navigator) {
    const bind = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch {} };
    bind('play', () => { if (!engine.isPlaying) engine.togglePlay(); });
    bind('pause', () => engine.pause());
    bind('previoustrack', () => selectWorld((activeIdx - 1 + worlds.length) % worlds.length, true));
    bind('nexttrack', () => selectWorld((activeIdx + 1) % worlds.length, true));
    bind('seekbackward', () => engine.seekTo(Math.max(0, (engine.audio.currentTime || 0) - 15), engine.isPlaying));
    bind('seekforward', () => engine.seekTo((engine.audio.currentTime || 0) + 15, engine.isPlaying));
    bind('seekto', (d) => { if (typeof d?.seekTime === 'number') engine.seekTo(d.seekTime, engine.isPlaying); });
  }

  // FFT -> Waveform loop (honors reduced motion)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function pumpFFT(now) {
    requestAnimationFrame(pumpFFT);
    const { bins, bass, mid, high } = engine.sampleFFT(now * 1e-3);
    const s = reduced.matches ? 0.3 : 1;
    stage.updateAudioData(bins, bass * s, mid * s, high * s);
  }
  requestAnimationFrame(pumpFFT);

  // Transport controls
  $('#hero-play').addEventListener('click', () => engine.togglePlay());
  $('#hero-play-lbl').addEventListener('click', () => engine.togglePlay());
  $('#pl-play').addEventListener('click', () => engine.togglePlay());
  $('#btn-hero-prompt').addEventListener('click', () => openRecipeDrawer(activeIdx));

  // Smart cross-category Surprise Me shuffler (#1491) — wired across hero, sidebar, mobile topbar & R hotkey!
  let rollTimer = null;
  function triggerSurprise() {
    const pills = $$('[data-surprise]');
    pills.forEach((p) => {
      p.classList.remove('is-rolling');
      void p.offsetWidth;
      p.classList.add('is-rolling');
    });
    clearTimeout(rollTimer);
    rollTimer = setTimeout(() => {
      pills.forEach((p) => p.classList.remove('is-rolling'));
    }, 580);

    const cur = worlds[activeIdx];
    if (cur) surpriseSeenCats.add(cur.category);
    let pool = worlds
      .map((w, i) => ({ w, i }))
      .filter(({ w, i }) => i !== activeIdx && !surpriseSeenCats.has(w.category) && w.genre !== cur?.genre);
    if (!pool.length) {
      surpriseSeenCats.clear();
      if (cur) surpriseSeenCats.add(cur.category);
      pool = worlds
        .map((w, i) => ({ w, i }))
        .filter(({ w, i }) => i !== activeIdx && w.category !== cur?.category);
    }
    if (!pool.length) {
      pool = worlds.map((w, i) => ({ w, i })).filter(({ i }) => i !== activeIdx);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    surpriseSeenCats.add(chosen.w.category);
    selectWorld(chosen.i, true, 0);
    setSidebarOpen(false);
    showToast(`${chosen.w.title} — ${chosen.w.genre}`);
  }
  $$('[data-surprise]').forEach((btn) => btn.addEventListener('click', triggerSurprise));

  $('#pl-back15').addEventListener('click', () => {
    engine.seekTo(Math.max(0, (engine.audio.currentTime || 0) - 15), engine.isPlaying);
  });
  $('#pl-fwd15').addEventListener('click', () => {
    const dur = Number.isFinite(engine.audio.duration) ? engine.audio.duration : worlds[activeIdx].durationSec;
    engine.seekTo(Math.min(dur, (engine.audio.currentTime || 0) + 15), engine.isPlaying);
  });
  $('#pl-next').addEventListener('click', () => selectWorld((activeIdx + 1) % worlds.length, true, 0));
  $('#pl-speed').addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEED_STEPS.length;
    applyPlaybackRate();
    const lbl = `${SPEED_STEPS[speedIdx]}×`;
    $('#pl-speed').textContent = lbl;
    $('#pl-speed').setAttribute('aria-label', `Playback speed ${lbl}`);
    showToast(`Speed ${lbl}`);
  });
  const volEl = $('#pl-vol');
  const syncVol = () => {
    const v = Number(volEl.value);
    engine.audio.volume = v / 100;
    volEl.style.setProperty('--v', `${v}%`);
  };
  volEl.addEventListener('input', syncVol);
  syncVol();

  const scrub = $('#pl-scrub-bar');
  const getActiveDur = () =>
    Number.isFinite(engine.audio.duration) && engine.audio.duration > 0
      ? engine.audio.duration
      : (worlds[activeIdx]?.durationSec || 0);
  scrub.addEventListener('input', () => {
    isScrubbing = true;
    const ratio = Number(scrub.value) / 1000;
    $('#pl-scrub').style.setProperty('--p', `${(ratio * 100).toFixed(2)}%`);
    $('#pl-cur').textContent = fmtTime(ratio * getActiveDur());
  });
  const commitScrub = () => {
    if (!isScrubbing && document.activeElement !== scrub) return;
    const dur = getActiveDur();
    engine.seekTo((Number(scrub.value) / 1000) * dur, true);
    isScrubbing = false;
  };
  scrub.addEventListener('change', commitScrub);
  scrub.addEventListener('pointercancel', () => { isScrubbing = false; });

  // Tap now-playing info on mobile/desktop to inspect Prompt & Original in Notebook
  $('.pl-left').addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    openRecipeDrawer(activeIdx);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!drawerEl.hidden) closeRecipeDrawer();
      if (sidebarEl.classList.contains('is-open')) setSidebarOpen(false);
      return;
    }
    if (e.target.matches('input, textarea, select')) return;
    if (e.code === 'Space') { e.preventDefault(); engine.togglePlay(); }
    else if (e.key === 'r' || e.key === 'R') { if (!e.metaKey && !e.ctrlKey && !e.altKey) triggerSurprise(); }
    else if (e.code === 'ArrowRight' && !e.target.closest('[role="radiogroup"]')) selectWorld((activeIdx + 1) % worlds.length, engine.isPlaying);
    else if (e.code === 'ArrowLeft' && !e.target.closest('[role="radiogroup"]')) selectWorld((activeIdx - 1 + worlds.length) % worlds.length, engine.isPlaying);
  });

  // Deep-link params (?world=...&view=builder|films|all|cat:one-page)
  const params = new URLSearchParams(window.location.search);
  const wId = params.get('world');
  if (wId) {
    const idx = worlds.findIndex((w) => w.id === wId);
    if (idx >= 0) {
      activeIdx = idx;
      paletteUnlocked = true;
    }
  }
  const viewParam = params.get('view');

  renderSidebar();
  renderFilmTabs();
  initBuilder();
  renderActiveWorld();
  if (viewParam && ['featured', 'all', 'builder', 'films'].includes(viewParam) || viewParam?.startsWith('cat:')) {
    openView(viewParam);
  }
}

boot().catch((err) => {
  console.error(err);
  showToast('Could not load catalog');
});
