(() => {
  'use strict';

  const DATA = window.EDITABLE_SLIDES_DATA || { styles: [], liveProofIds: [], archetypes: [], notebookUrl: 'https://notebook.google.com/' };
  const STYLES = Array.isArray(DATA.styles) ? DATA.styles : [];
  const ARCHETYPES = Array.isArray(DATA.archetypes) ? DATA.archetypes : [];

  const state = {
    filter: 'all',
    archetypeFilter: 'all',
    search: '',
    sort: 'number',
    theme: localStorage.getItem('editable_slides_theme') || 'dark',
    heroStyleNum: null,
    heroXrayOn: true,
    modalStyleNum: null,
    deckMode: 'standard', // 'standard' | 'live'
    slideIndex: 0,
    xrayOn: false,
    selectedBoxIdx: null
  };

  // DOM refs
  const els = {
    heroArchetypeRail: document.getElementById('heroArchetypeRail'),
    heroStageDot: document.getElementById('heroStageDot'),
    heroStageName: document.getElementById('heroStageName'),
    heroStageArch: document.getElementById('heroStageArch'),
    heroStageTopic: document.getElementById('heroStageTopic'),
    heroStageCanvas: document.getElementById('heroStageCanvas'),
    heroStageImg: document.getElementById('heroStageImg'),
    heroXrayLayer: document.getElementById('heroXrayLayer'),
    heroXrayBtn: document.getElementById('heroXrayBtn'),
    heroStageStrip: document.getElementById('heroStageStrip'),
    liveProofGrid: document.getElementById('liveProofGrid'),
    styleGrid: document.getElementById('styleGrid'),
    emptyState: document.getElementById('emptyState'),
    galleryCountText: document.getElementById('galleryCountText'),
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

    // Modal
    modal: document.getElementById('receiptModal'),
    modalStyleNum: document.getElementById('modalStyleNum'),
    modalStyleName: document.getElementById('modalStyleName'),
    modalArchBadge: document.getElementById('modalArchBadge'),
    modalTopicBadge: document.getElementById('modalTopicBadge'),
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
    modalPromptBoxCopyBtn: document.getElementById('modalPromptBoxCopyBtn')
  };

  let toastTimer = null;
  const styleTextCache = new Map();

  function showToast(msg, duration = 2600) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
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
    if (labelEl) labelEl.textContent = persist ? '✓ Copied' : 'Copied!';
    if (!persist) {
      setTimeout(() => {
        btn.classList.remove('is-copied');
        if (labelEl && btn.dataset.origLabel) labelEl.textContent = btn.dataset.origLabel;
      }, 1700);
    }
  }

  async function copyStyleFileText(style, btn, persist = false) {
    if (!style || !style.styleFileUrl) return;
    const toastMsg = 'Style copied! In Gemini Notebook: Add sources → Copied text → paste → Insert.';
    const cached = styleTextCache.get(style.num);
    if (cached) {
      await copyText(cached, btn, toastMsg, persist);
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function') {
        const blobPromise = fetchStyleText(style).then((txt) => new Blob([txt], { type: 'text/plain' }));
        await navigator.clipboard.write([new window.ClipboardItem({ 'text/plain': blobPromise })]);
        showToast(toastMsg, 3600);
        markCopiedButton(btn, persist);
        return;
      }
    } catch (_) {
      // Fallback below
    }
    try {
      const txt = await fetchStyleText(style);
      if (txt) {
        await copyText(txt, btn, toastMsg, persist);
      }
    } catch (_) {
      showToast('Could not copy style text. Use Download .md instead.', 3200);
    }
  }

  async function copyText(text, btn, doneLabel, persist = false) {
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
    showToast(doneLabel || 'Copied to clipboard', 3200);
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
    if (Array.isArray(DATA.heroShowcaseIds) && DATA.heroShowcaseIds.length) {
      const list = DATA.heroShowcaseIds.map((n) => getStyleByNum(n)).filter(Boolean);
      if (list.length) return list;
    }
    if (Array.isArray(DATA.liveProofIds) && DATA.liveProofIds.length) {
      const list = DATA.liveProofIds.map((n) => getStyleByNum(n)).filter(Boolean);
      if (list.length) return list;
    }
    return STYLES.slice(0, 10);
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
      const hay = [
        s.num,
        s.name,
        s.medium,
        s.familyLabel,
        s.archetypeCode,
        s.archetypeLabel,
        s.archetypeShort,
        s.topic,
        s.themeMode,
        s.fonts?.title,
        s.fonts?.body,
        s.fonts?.num,
        ...(s.keywords || [])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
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
    if (els.statPptxCount) els.statPptxCount.textContent = String(STYLES.filter((s) => s.pptxUrl).length);
    if (els.navLiveCount) els.navLiveCount.textContent = String(counts.live);
  }

  function renderArchetypeFilters() {
    if (!els.archFilterRow) return;
    if (!ARCHETYPES.length) {
      els.archFilterRow.hidden = true;
      return;
    }
    els.archFilterRow.hidden = false;
    const allActive = state.archetypeFilter === 'all' ? ' is-active' : '';
    const pills = [
      `<button class="arch-pill${allActive}" type="button" data-arch-filter="all">All ${ARCHETYPES.length} Layouts</button>`
    ];
    for (const a of ARCHETYPES) {
      const active = state.archetypeFilter === a.key ? ' is-active' : '';
      pills.push(
        `<button class="arch-pill${active}" type="button" data-arch-filter="${escapeHtml(a.key)}">` +
        `<span class="arch-pill__dot" style="background:${escapeHtml(a.color || '#3186FF')}"></span>` +
        `<span>${escapeHtml(a.shortLabel || a.label)}</span>` +
        `</button>`
      );
    }
    els.archFilterRow.innerHTML = pills.join('');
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
        const slidesBtn = live.googleSlidesUrl
          ? `<a class="card-btn card-btn--live" href="${escapeHtml(live.googleSlidesUrl)}" target="_blank" rel="noopener noreferrer">
               <span>Google Slides</span>
               <svg class="ico" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
             </a>`
          : '';
        return `
          <article class="live-card" data-style-num="${escapeHtml(s.num)}">
            <div class="live-card__media" data-open-live="${escapeHtml(s.num)}" role="button" tabindex="0" aria-label="Inspect ${escapeHtml(live.title || s.name)} live receipt">
              <img class="live-card__img" src="${escapeHtml(coverImg)}" alt="${escapeHtml(live.title || s.name)} real Google Slides cover" loading="lazy" />
            </div>
            <div class="live-card__body">
              <div class="live-card__top">
                <span class="live-pill">
                  <span class="live-dot live-dot--sm" aria-hidden="true"></span>
                  5-Slide Walkthrough
                </span>
                <span class="live-card__num mono">#${escapeHtml(s.num)}</span>
              </div>
              <h3 class="live-card__title" data-open-live="${escapeHtml(s.num)}">${escapeHtml(live.title || s.name)}</h3>
              <p class="live-card__meta">${escapeHtml(live.summary || `${live.slideCount || 5} slides · Editable table · Speaker notes`)}</p>
              <div class="live-card__actions">
                <button class="card-btn card-btn--primary" type="button" data-open-live="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-layers" /></svg>
                  <span>Inspect Slides</span>
                </button>
                ${slidesBtn}
                <button class="card-btn" type="button" data-copy-style-file="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
                  <span>Copy Style</span>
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
      els.galleryCountText.textContent = `Showing ${list.length} of ${STYLES.length} styles`;
    }

    if (!list.length) {
      els.styleGrid.innerHTML = '';
      if (els.emptyState) els.emptyState.hidden = false;
      return;
    }
    if (els.emptyState) els.emptyState.hidden = true;

    els.styleGrid.innerHTML = list
      .map((s) => {
        const s1 = (s.slides && s.slides[0] && s.slides[0].img) || '';
        const s2 = (s.slides && s.slides[1] && s.slides[1].img) || s1;
        const s3 = (s.slides && s.slides[2] && s.slides[2].img) || s1;
        const fontLabel = `${s.fonts?.title || 'Space Grotesk'} · ${s.fonts?.body || 'Inter'}`;
        const slideCount = (s.slides && s.slides.length) || 3;
        const receiptLabel = `${slideCount} slides · Editable table · Speaker notes`;
        const paletteHtml = (s.palette || [])
          .slice(0, 5)
          .map(
            (hex) =>
              `<button class="palette-dot" type="button" style="background:${escapeHtml(hex)}" title="Copy ${escapeHtml(hex)}" aria-label="Copy color ${escapeHtml(hex)}" data-copy-hex="${escapeHtml(hex)}"></button>`
          )
          .join('');
        const liveTag = s.liveDeck
          ? `<span class="style-card__live-tag"><span class="live-dot live-dot--sm" aria-hidden="true"></span>5-Slide</span>`
          : '';
        const archTag = s.archetypeShort || s.archetypeLabel
          ? `<span class="mini-badge mini-badge--arch"><i class="mini-badge__dot" style="background:${escapeHtml(s.archetypeColor || '#3186FF')}"></i>${escapeHtml(s.archetypeShort || s.archetypeLabel)}</span>`
          : '';
        const topicTag = s.topic
          ? `<span class="mini-badge mini-badge--topic">${escapeHtml(s.topic)}</span>`
          : '';
        const copyStyleBtn = s.styleFileUrl
          ? `<button class="card-btn" type="button" data-copy-style-file="${escapeHtml(s.num)}" title="Copy full style text to paste into Gemini Notebook Sources" aria-label="Copy ${escapeHtml(s.name)} style text">
               <svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>
               <span>Copy Style</span>
             </button>`
          : '';
        const slidesLink = s.googleSlidesUrl
          ? `<a class="card-btn card-btn--live" href="${escapeHtml(s.googleSlidesUrl)}" target="_blank" rel="noopener noreferrer" title="Open in Google Slides (click File → Make a copy)" aria-label="Open ${escapeHtml(s.name)} in Google Slides">
               <span>Slides</span>
               <svg class="ico" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>
             </a>`
          : (s.pptxUrl
              ? `<a class="card-btn" href="${escapeHtml(s.pptxUrl)}" download="${escapeHtml(s.pptxName || '')}" title="Download sample PowerPoint file" aria-label="Download ${escapeHtml(s.name)} PowerPoint file">
                   <svg class="ico" aria-hidden="true"><use href="#i-download" /></svg>
                   <span>.pptx</span>
                 </a>`
              : '');

        return `
          <article class="style-card" data-style-num="${escapeHtml(s.num)}">
            <div class="style-card__media">
              <div class="style-card__cover" data-open-style="${escapeHtml(s.num)}" data-open-slide="0" role="button" tabindex="0" aria-label="Inspect ${escapeHtml(s.name)} cover slide">
                <img class="style-card__img" src="${escapeHtml(s1)}" alt="${escapeHtml(s.name)} Google Slides cover" loading="lazy" />
                <span class="slide-chip">Cover</span>
                <span class="style-card__hover-hint">Inspect &amp; toggle outlines</span>
              </div>
              <div class="style-card__subs">
                <div class="style-card__sub-tile" data-open-style="${escapeHtml(s.num)}" data-open-slide="1" role="button" tabindex="0" aria-label="Inspect ${escapeHtml(s.name)} native table slide">
                  <img class="style-card__img" src="${escapeHtml(s2)}" alt="${escapeHtml(s.name)} native editable table slide" loading="lazy" />
                  <span class="slide-chip">Table</span>
                </div>
                <div class="style-card__sub-tile" data-open-style="${escapeHtml(s.num)}" data-open-slide="2" role="button" tabindex="0" aria-label="Inspect ${escapeHtml(s.name)} takeaways slide">
                  <img class="style-card__img" src="${escapeHtml(s3)}" alt="${escapeHtml(s.name)} takeaways slide" loading="lazy" />
                  <span class="slide-chip">Takeaways</span>
                </div>
              </div>
            </div>
            <div class="style-card__body">
              <div class="style-card__head-row">
                <div class="style-card__id-group">
                  <span class="style-card__num mono">#${escapeHtml(s.num)}</span>
                  ${liveTag}
                </div>
                <div class="palette-dots" aria-label="5-color palette">${paletteHtml}</div>
              </div>

              ${archTag || topicTag ? `<div class="style-card__tags">${archTag}${topicTag}</div>` : ''}

              <h3 class="style-card__title" data-open-style="${escapeHtml(s.num)}">${escapeHtml(s.name)}</h3>
              <p class="style-card__medium">${escapeHtml(s.medium)}</p>

              <div class="style-card__badges">
                <div class="font-badge" title="Google Fonts used in this deck">
                  <svg class="ico" aria-hidden="true"><use href="#i-font" /></svg>
                  <span>${escapeHtml(fontLabel)}</span>
                </div>
                <div class="receipt-badge">
                  <svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>
                  <span>${escapeHtml(receiptLabel)}</span>
                </div>
              </div>

              <div class="style-card__footer">
                <button class="card-btn card-btn--primary card-btn--grow" type="button" data-open-style="${escapeHtml(s.num)}">
                  <svg class="ico" aria-hidden="true"><use href="#i-layers" /></svg>
                  <span>Inspect</span>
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
        slides: style.liveDeck.slides,
        receipt: style.liveDeck.receipt || style.receipt,
        pptxUrl: style.liveDeck.pptxUrl || style.pptxUrl,
        pptxName: style.liveDeck.pptxName || style.pptxName,
        googleSlidesUrl: style.liveDeck.googleSlidesUrl || null
      };
    }
    return {
      isLiveView: false,
      slides: style.slides || [],
      receipt: style.receipt || {},
      pptxUrl: style.pptxUrl,
      pptxName: style.pptxName,
      googleSlidesUrl: style.googleSlidesUrl || (style.liveDeck ? style.liveDeck.googleSlidesUrl : null)
    };
  }

  function getShortBoxTag(box) {
    const kind = box.kind || 'text';
    if (kind === 'table') return 'Editable Table';
    if (kind === 'art') return box.w >= 0.90 && box.h >= 0.85 ? 'Edge-to-Edge Art' : 'Art Layer';
    if (kind === 'rule') return 'Accent Rule';
    if (box.shortLabel) return box.shortLabel;
    const lbl = (box.label || '').trim();
    if (lbl && lbl.length <= 16) return lbl;
    return 'Text Box';
  }

  function getBoxDescription(box, style) {
    if (!box) return '';
    const kind = box.kind || 'text';
    const detail = box.detail || box.label || '';
    if (kind === 'table') {
      return `Selected: Editable Table · Click any cell in Google Slides to edit text or numbers.`;
    }
    if (kind === 'art') {
      return `Selected: Swappable Art Canvas · Drag, crop, or swap this artwork directly in Google Slides.`;
    }
    if (kind === 'rule') {
      return `Selected: Accent Line · Editable shape line or frame.`;
    }
    const snippet = detail && detail.toLowerCase() !== 'text box' ? ` "${detail.slice(0, 44)}${detail.length > 44 ? '...' : ''}"` : '';
    const fontHint = style?.fonts?.title ? ` (${style.fonts.title} / ${style.fonts.body})` : '';
    return `Selected: Editable Text Box${snippet}${fontHint} · Click and retype any word in Google Slides.`;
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

  function renderHeroStage() {
    if (!els.heroStageImg || !els.heroStageStrip) return;
    const featured = getHeroPool();
    if (!featured.length) return;

    if (!state.heroStyleNum || !featured.some((s) => s.num === state.heroStyleNum)) {
      state.heroStyleNum = featured[0].num;
    }

    const activeStyle = getStyleByNum(state.heroStyleNum) || featured[0];
    const activeSlide = (activeStyle.slides && activeStyle.slides[0]) || (activeStyle.liveDeck && activeStyle.liveDeck.slides && activeStyle.liveDeck.slides[0]) || {};

    // Render 10-Layout Pill Rail above the hero slide
    if (els.heroArchetypeRail) {
      els.heroArchetypeRail.innerHTML = featured
        .map((s) => {
          const active = s.num === activeStyle.num ? ' is-active' : '';
          const dotColor = s.archetypeColor || (s.palette && s.palette[2]) || '#3186FF';
          const label = s.archetypeShort || s.archetypeLabel || s.name.split(' ')[0];
          return `
            <button class="hero-rail-pill${active}" type="button" role="tab" aria-selected="${active ? 'true' : 'false'}" data-hero-style="${escapeHtml(s.num)}">
              <span class="hero-rail-pill__dot" style="background:${escapeHtml(dotColor)}"></span>
              <span>${escapeHtml(label)}</span>
            </button>
          `;
        })
        .join('');
    }

    if (els.heroStageDot) {
      els.heroStageDot.style.background = activeStyle.archetypeColor || '#22c58b';
    }
    if (els.heroStageName) {
      els.heroStageName.textContent = `#${activeStyle.num} ${activeStyle.name}`;
    }
    if (els.heroStageArch) {
      if (activeStyle.archetypeShort || activeStyle.archetypeLabel) {
        els.heroStageArch.textContent = activeStyle.archetypeShort || activeStyle.archetypeLabel;
        els.heroStageArch.hidden = false;
      } else {
        els.heroStageArch.hidden = true;
      }
    }
    if (els.heroStageTopic) {
      if (activeStyle.topic) {
        els.heroStageTopic.textContent = activeStyle.topic;
        els.heroStageTopic.hidden = false;
      } else {
        els.heroStageTopic.hidden = true;
      }
    }

    els.heroStageImg.src = activeSlide.img || '';
    els.heroStageImg.alt = `${activeStyle.name} editable Google Slides cover`;

    if (els.heroXrayBtn) {
      els.heroXrayBtn.setAttribute('aria-checked', state.heroXrayOn ? 'true' : 'false');
    }
    if (els.heroXrayLayer) {
      els.heroXrayLayer.hidden = !state.heroXrayOn;
      els.heroXrayLayer.innerHTML = state.heroXrayOn ? renderBoxMarkup(activeSlide.boxes || [], null, true).html : '';
    }

    els.heroStageStrip.innerHTML = featured
      .map((s) => {
        const sl = (s.slides && s.slides[0]) || (s.liveDeck && s.liveDeck.slides && s.liveDeck.slides[0]) || {};
        const active = s.num === activeStyle.num ? ' is-active' : '';
        const tag = `#${s.num}`;
        return `
          <button class="hero-thumb-btn${active}" type="button" data-hero-style="${escapeHtml(s.num)}" title="${escapeHtml(s.name)}" aria-label="Preview ${escapeHtml(s.name)}">
            <img src="${escapeHtml(sl.img || '')}" alt="${escapeHtml(s.name)}" loading="eager" />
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

    if (!state.xrayOn) {
      els.xrayLayer.innerHTML = '';
      if (els.xrayInspector) {
        els.xrayInspector.innerHTML = `${boxes.length} editable pieces on this slide · Turn on Show Editable Outlines <span class="kbd-hint">(or press X)</span> to inspect them.`;
      }
      return;
    }

    const { visibleBoxes, html } = renderBoxMarkup(boxes, state.selectedBoxIdx, false);
    els.xrayLayer.innerHTML = html;

    if (els.xrayInspector) {
      const activeBox = state.selectedBoxIdx !== null ? visibleBoxes[state.selectedBoxIdx] : null;
      els.xrayInspector.textContent = activeBox
        ? getBoxDescription(activeBox, style)
        : `Showing ${visibleBoxes.length} movable pieces on this slide · Tap any outline to inspect it.`;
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

    // Header
    els.modalStyleNum.textContent = `#${style.num}`;
    els.modalStyleName.textContent = style.name;
    els.modalStyleMedium.textContent = `${style.medium} · ${style.familyLabel}`;
    els.modalLiveBadge.hidden = !style.liveDeck;

    if (els.modalArchBadge) {
      if (style.archetypeShort || style.archetypeLabel) {
        els.modalArchBadge.textContent = style.archetypeShort || style.archetypeLabel;
        els.modalArchBadge.hidden = false;
      } else {
        els.modalArchBadge.hidden = true;
      }
    }
    if (els.modalTopicBadge) {
      if (style.topic) {
        els.modalTopicBadge.textContent = style.topic;
        els.modalTopicBadge.hidden = false;
      } else {
        els.modalTopicBadge.hidden = true;
      }
    }

    // Deck mode toggle
    const hasLiveSlides = Boolean(style.liveDeck && style.liveDeck.slides && style.liveDeck.slides.length);
    if (els.modalDeckModeSwitch) {
      els.modalDeckModeSwitch.hidden = !hasLiveSlides;
      els.modalDeckModeSwitch.querySelectorAll('.deck-mode-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-deck-mode') === state.deckMode);
      });
    }

    // Slide tabs
    if (els.modalSlideTabs) {
      els.modalSlideTabs.innerHTML = slides
        .map(
          (sl, i) => {
            const rawLbl = sl.label || `Slide ${i + 1}`;
            const compactLbl = rawLbl.replace(/^Slide\s+(\d+):\s*/i, '$1. ');
            return `
              <button class="slide-tab${i === state.slideIndex ? ' is-active' : ''}" type="button" role="tab" aria-selected="${i === state.slideIndex ? 'true' : 'false'}" data-slide-idx="${i}">
                ${escapeHtml(compactLbl)}
              </button>
            `;
          }
        )
        .join('');
    }

    // Carousel dots
    if (els.modalSlideDots) {
      els.modalSlideDots.innerHTML = slides
        .map(
          (_, i) => `
            <button class="slide-dot${i === state.slideIndex ? ' is-active' : ''}" type="button" data-slide-idx="${i}" aria-label="Go to slide ${i + 1}"></button>
          `
        )
        .join('');
    }

    // Slide image
    if (els.modalSlideImg) {
      els.modalSlideImg.src = slide.img || '';
      els.modalSlideImg.alt = `${style.name} ${slide.label || `Slide ${state.slideIndex + 1}`} in Google Slides`;
    }

    // X-Ray overlay
    renderXrayOverlay(slide, style);

    // Speaker notes
    if (els.notesPanelHeading) {
      els.notesPanelHeading.textContent = `Speaker Notes · ${slide.label || `Slide ${state.slideIndex + 1}`}`;
    }
    if (els.modalSpeakerNotes) {
      els.modalSpeakerNotes.textContent =
        slide.notes || 'Every slide includes built-in presenter notes inside the PowerPoint and Google Slides Notes pane.';
    }

    // Download Style File (desktop & mobile)
    const styleDlTargets = [els.modalDownloadStyleBtn, els.mobileDownloadStyleBtn].filter(Boolean);
    for (const sBtn of styleDlTargets) {
      if (style.styleFileUrl) {
        sBtn.href = style.styleFileUrl;
        sBtn.setAttribute('download', style.styleFileName || `${style.num}_${style.slug}.md`);
        sBtn.hidden = false;
      } else {
        sBtn.hidden = true;
      }
    }

    // Download sample .pptx
    if (els.modalDownloadPptxBtn) {
      if (deck.pptxUrl) {
        els.modalDownloadPptxBtn.href = deck.pptxUrl;
        els.modalDownloadPptxBtn.setAttribute('download', deck.pptxName || `${style.num}_${style.slug}_editable.pptx`);
        els.modalDownloadPptxBtn.hidden = false;
      } else {
        els.modalDownloadPptxBtn.hidden = true;
      }
    }

    const liveSlidesTargets = [els.modalLiveSlidesBtn, els.mobileLiveSlidesBtn].filter(Boolean);
    for (const lBtn of liveSlidesTargets) {
      if (deck.googleSlidesUrl) {
        lBtn.href = deck.googleSlidesUrl;
        lBtn.hidden = false;
      } else {
        lBtn.hidden = true;
      }
    }
    if (els.modalCopyTipNote) {
      els.modalCopyTipNote.hidden = !deck.googleSlidesUrl;
    }

    // Reset modal button copied states when switching styles
    [els.modalCopyStyleBtn, els.mobileCopyStyleBtn, els.modalCopyPromptBtn, els.mobileCopyPromptBtn].forEach((b) => {
      if (!b) return;
      b.classList.remove('is-copied');
      const sp = b.querySelector('span');
      if (sp && b.dataset.origLabel) sp.textContent = b.dataset.origLabel;
    });

    // Receipt checklist (plain English — no internal "0 shadows" QA jargon!)
    const r = deck.receipt || {};
    const totalSlides = r.slides || slides.length || 3;
    const notesCount = r.notes ?? totalSlides;
    if (els.modalReceiptList) {
      els.modalReceiptList.innerHTML = `
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>Movable text boxes</span>
          <span class="receipt-item__val mono">${escapeHtml(r.textBoxes ?? 12)} text boxes</span>
        </li>
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>Editable table</span>
          <span class="receipt-item__val mono">${escapeHtml(r.tables ?? 1)} editable table</span>
        </li>
        <li class="receipt-item">
          <span class="receipt-item__left"><svg class="ico" aria-hidden="true"><use href="#i-check" /></svg>Built-in speaker notes</span>
          <span class="receipt-item__val mono">${escapeHtml(notesCount)} of ${escapeHtml(totalSlides)} slides</span>
        </li>
      `;
    }

    // Palette chips
    if (els.modalPaletteRow) {
      els.modalPaletteRow.innerHTML = (style.palette || [])
        .slice(0, 5)
        .map(
          (hex) => `
            <button class="palette-chip" type="button" data-copy-hex="${escapeHtml(hex)}" title="Copy ${escapeHtml(hex)}">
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
          <span class="font-chip__role">Titles</span>
          <span class="font-chip__name" title="${escapeHtml(f.title || '')}">${escapeHtml(f.title || 'Space Grotesk')}</span>
        </div>
        <div class="font-chip">
          <span class="font-chip__role">Body</span>
          <span class="font-chip__name" title="${escapeHtml(f.body || '')}">${escapeHtml(f.body || 'Inter')}</span>
        </div>
        <div class="font-chip">
          <span class="font-chip__role">Numbers</span>
          <span class="font-chip__name" title="${escapeHtml(f.num || '')}">${escapeHtml(f.num || 'DM Sans')}</span>
        </div>
      `;
    }

    // Ready-to-paste prompt
    if (els.modalPromptText) {
      els.modalPromptText.textContent = style.chatPrompt || '';
    }
  }

  function openModal(num, options = {}) {
    const style = getStyleByNum(num);
    if (!style || !els.modal) return;

    state.modalStyleNum = style.num;
    state.deckMode = options.preferLive && style.liveDeck && style.liveDeck.slides?.length ? 'live' : 'standard';
    state.slideIndex = Number(options.slideIndex) || 0;
    if (typeof options.xrayOn === 'boolean') {
      state.xrayOn = options.xrayOn;
    }
    state.selectedBoxIdx = null;
    // Warm the style text cache so 1-tap Copy Style inside modal is 0ms instant on iOS Safari!
    fetchStyleText(style).catch(() => {});

    renderModal();
    els.modal.hidden = false;
    document.body.classList.add('modal-open');
    els.modalCloseBtn?.focus({ preventScroll: true });

    try {
      const hash = `#style-${style.num}`;
      if (window.location.hash !== hash) {
        history.replaceState(null, '', hash);
      }
    } catch (_) {}
  }

  function closeModal() {
    if (!els.modal || els.modal.hidden) return;
    els.modal.hidden = true;
    document.body.classList.remove('modal-open');
    state.modalStyleNum = null;
    try {
      if (window.location.hash.startsWith('#style-')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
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
    // Hero live stage controls
    els.heroXrayBtn?.addEventListener('click', () => {
      state.heroXrayOn = !state.heroXrayOn;
      renderHeroStage();
    });

    els.heroStageCanvas?.addEventListener('click', () => {
      if (state.heroStyleNum) {
        openModal(state.heroStyleNum, { preferLive: false, xrayOn: state.heroXrayOn });
      }
    });

    const handleHeroSelect = (e) => {
      const btn = e.target.closest('[data-hero-style]');
      if (!btn) return;
      state.heroStyleNum = btn.getAttribute('data-hero-style');
      renderHeroStage();
    };
    els.heroStageStrip?.addEventListener('click', handleHeroSelect);
    els.heroArchetypeRail?.addEventListener('click', handleHeroSelect);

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
        copyText(hex, null, `Copied color ${hex}`);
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
        if (style) copyText(style.chatPrompt, copyStyleBtn, 'Copied! Paste into Gemini Notebook Chat with your style checked in Sources.');
        return;
      }

      const openLiveTrigger = e.target.closest('[data-open-live]');
      if (openLiveTrigger) {
        openModal(openLiveTrigger.getAttribute('data-open-live'), { preferLive: true });
        return;
      }

      const openStyleTrigger = e.target.closest('[data-open-style]');
      if (openStyleTrigger) {
        const slideIdx = Number(openStyleTrigger.getAttribute('data-open-slide') || 0);
        openModal(openStyleTrigger.getAttribute('data-open-style'), { preferLive: false, slideIndex: slideIdx });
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
        const slide = deck?.slides?.[state.slideIndex];
        renderXrayOverlay(slide, style);
      }
    });

    // Hover inspector on X-Ray boxes
    els.xrayLayer?.addEventListener('mouseover', (e) => {
      const xrayBox = e.target.closest('.xray-box');
      if (!xrayBox) return;
      const idx = Number(xrayBox.getAttribute('data-box-idx'));
      const style = getStyleByNum(state.modalStyleNum);
      const deck = getActiveDeck(style);
      const slide = deck?.slides?.[state.slideIndex];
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
      const slide = deck?.slides?.[state.slideIndex];
      renderXrayOverlay(slide, style);
    });

    const copyModalPrompt = (btn, persist = false) => {
      const style = getStyleByNum(state.modalStyleNum);
      if (style) copyText(style.chatPrompt, btn, 'Copied! Paste into Gemini Notebook Chat with your style checked in Sources.', persist);
    };

    const copyModalStyleFile = (btn) => {
      const style = getStyleByNum(state.modalStyleNum);
      if (style) copyStyleFileText(style, btn, true);
    };

    els.modalCopyStyleBtn?.addEventListener('click', () => copyModalStyleFile(els.modalCopyStyleBtn));
    els.mobileCopyStyleBtn?.addEventListener('click', () => copyModalStyleFile(els.mobileCopyStyleBtn));
    els.modalCopyPromptBtn?.addEventListener('click', () => copyModalPrompt(els.modalCopyPromptBtn, true));
    els.mobileCopyPromptBtn?.addEventListener('click', () => copyModalPrompt(els.mobileCopyPromptBtn, true));
    els.modalPromptBoxCopyBtn?.addEventListener('click', () => copyModalPrompt(els.modalPromptBoxCopyBtn, false));

    [els.modalDownloadStyleBtn, els.mobileDownloadStyleBtn].forEach((dl) => {
      dl?.addEventListener('click', () => {
        showToast('Saved .md file. In Gemini Notebook: Add sources → Upload (no need to open it).', 3800);
      });
    });

    if (els.wfCopyReqBtn) {
      const doCopyWfReq = (ev) => {
        ev.stopPropagation();
        const req = DATA.universalRequest || 'Make a 3-slide editable PowerPoint (.pptx) presentation from my checked sources using the Editable Slides blueprint in my checked style file.';
        copyText(req, els.wfCopyReqBtn, 'Copied! Same sentence works with every style.');
      };
      els.wfCopyReqBtn.addEventListener('click', doCopyWfReq);
      els.wfCopyReqBtn.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          doCopyWfReq(ev);
        }
      });
    }

    // Global modal shortcuts
    window.addEventListener('keydown', (e) => {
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
    if (!slot) return;

    const WF_STYLES = [
      {
        pill: 'Gouache',
        nbTitle: 'Forest Science',
        srcNotes: 'Forests.pdf',
        srcStyle: 'Gouache.md',
        fileName: 'Forests.pptx',
        gsTitle: 'Forests',
        s1: './assets/thumbs/15_1990s_theatrical_gouache_s1.webp',
        s2: './assets/thumbs/15_1990s_theatrical_gouache_s2.webp',
        s3: './assets/thumbs/15_1990s_theatrical_gouache_s3.webp',
        titleBox: { x: 4.2, y: 13.4, w: 48.2, h: 26.7 },
        statBox: { x: 3.8, y: 77.6, w: 22.8, h: 11.4 },
        editBefore: '31%',
        editAfter: '33%',
        editBg: '#1b4634',
        editInk: '#f7c659',
        note: 'Whole woodlands act like giant living sponges. Every leaf pulls carbon from the sky and cools the air underneath.'
      },
      {
        pill: 'Woodblock',
        nbTitle: 'Earth Science',
        srcNotes: 'Plates.pdf',
        srcStyle: 'Woodblock.md',
        fileName: 'Plates.pptx',
        gsTitle: 'Plates',
        s1: './assets/thumbs/01_ukiyoe_edo_woodblock_s1.webp',
        s2: './assets/thumbs/01_ukiyoe_edo_woodblock_s2.webp',
        s3: './assets/thumbs/01_ukiyoe_edo_woodblock_s3.webp',
        titleBox: { x: 5.8, y: 13.7, w: 38.0, h: 19.6 },
        statBox: { x: 3.5, y: 60.1, w: 11.2, h: 16.8 },
        editBefore: '7',
        editAfter: '8',
        editBg: '#efe6d2',
        editInk: '#8c2b1e',
        note: 'Earth feels rock solid under our feet, yet its outer crust is broken into seven giant stone slabs called tectonic plates.'
      },
      {
        pill: 'Stained Glass',
        nbTitle: 'Ancient Arches',
        srcNotes: 'Arches.pdf',
        srcStyle: 'Glass.md',
        fileName: 'Arches.pptx',
        gsTitle: 'Arches',
        s1: './assets/thumbs/07_stained_glass_mosaic_s1.webp',
        s2: './assets/thumbs/07_stained_glass_mosaic_s2.webp',
        s3: './assets/thumbs/07_stained_glass_mosaic_s3.webp',
        titleBox: { x: 3.9, y: 56.1, w: 41.4, h: 22.5 },
        statBox: { x: 46.8, y: 57.2, w: 17.6, h: 21.6 },
        editBefore: '2,000',
        editAfter: '2,100',
        editBg: '#281433',
        editInk: '#f5c84c',
        note: 'Builders two thousand years ago shaped curved stone rings that push heavy weight sideways into solid piers.'
      }
    ];

    const CALLOUTS = [
      'Step 1 · Check the boxes for your files and a style file in Sources (left)',
      'Step 2 · Gemini Notebook Chat makes a PowerPoint file and puts it in Studio (right)',
      'Step 3 · Click the three dots (⋮) in Studio and pick Export to Google Slides',
      'Step 4 · Click any title, number, table, or speaker note in Google Slides to change it'
    ];
    const DURATIONS = [3200, 3600, 3200, 5600];
    const REQ_TEXT = DATA.universalRequest || 'Make a 3-slide editable PowerPoint (.pptx) presentation from my checked sources using the Editable Slides blueprint in my checked style file.';
    const CURSOR_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M5 3L19 12.2L12.3 13.7L9.4 20L5 3Z" fill="#ffffff" stroke="#0d1117" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const SLIDERS_SVG = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="2" y1="5" x2="14" y2="5"/><circle cx="6" cy="5" r="1.5" fill="currentColor"/><line x1="2" y1="11" x2="14" y2="11"/><circle cx="11" cy="11" r="1.5" fill="currentColor"/></svg>';

    let step = 0;
    let phase = 'b';
    let styleIdx = 0;
    let paused = false;
    let stepTimer = null;
    let phaseTimer = null;

    const st0 = WF_STYLES[0];
    const pillsHtml = WF_STYLES.map((s, i) =>
      `<button type="button" class="wf-style-pill${i === 0 ? ' is-active' : ''}" data-wf-style="${i}">${escapeHtml(s.pill)}</button>`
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
            <button type="button" class="wf-pause-btn" data-wf="pauseBtn">&#10074;&#10074; Pause</button>
          </div>
        </div>

        <div class="wf-viewport">
          <div class="wf-scene wf-scene--nb">
            <div class="wf-nb-bar">
              <div class="wf-nb-bar__left">
                <svg class="gn-logo wf-gn-ico" viewBox="0 0 183 132" aria-hidden="true"><use href="#gn-logo" /></svg>
                <span class="wf-nb-bar__title" data-wf="nbTitle">${escapeHtml(st0.nbTitle)}</span>
              </div>
              <div class="wf-nb-bar__right">
                <span class="wf-nb-chip">Share</span>
                <span class="wf-nb-avatar"></span>
              </div>
            </div>

            <div class="wf-nb-panes">
              <div class="wf-nb-pane wf-nb-pane--sources">
                <div class="wf-nb-pane__head"><span>Sources</span><span class="wf-nb-pane__sub mono" data-wf="srcCount">2 / 2</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-wf="srcNotes">${escapeHtml(st0.srcNotes)}</span></div>
                    <span class="wf-src-tag">Your file</span>
                  </div>
                  <div class="wf-src-row wf-src-row--style">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name" data-wf="srcStyle">${escapeHtml(st0.srcStyle)}</span></div>
                    <span class="wf-src-tag">Style file</span>
                  </div>
                  <div class="wf-src-helper">Gemini Notebook only reads checked files.</div>
                </div>
              </div>

              <div class="wf-nb-pane wf-nb-pane--chat">
                <div class="wf-nb-pane__head"><span>Gemini Notebook Chat</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-chat-prompt">${escapeHtml(REQ_TEXT)}</div>
                  <div class="wf-chat-working"><span class="wf-chat-working__dot"></span><span>Building 3 slides with speaker notes...</span></div>
                  <div class="wf-chat-reply">
                    <div class="wf-chat-thoughts"><span class="wf-chat-thoughts__dot"></span><span>Made 3 slides with speaker notes</span></div>
                    <div class="wf-chat-art">
                      <div class="wf-chat-art-card"><img data-wf="imgS1" src="${escapeHtml(st0.s1)}" alt="Slide 1 preview" /><span>Slide 1 · Cover</span></div>
                      <div class="wf-chat-art-card"><img data-wf="imgS2" src="${escapeHtml(st0.s2)}" alt="Slide 2 preview" /><span>Slide 2 · Table</span></div>
                    </div>
                  </div>
                  <div class="wf-chat-done"><span class="wf-pptx-badge">P</span><span data-wf="doneFile">${escapeHtml(st0.fileName)}</span></div>
                  <div class="wf-composer">
                    <span class="wf-composer__input">Ask Gemini Notebook Chat...</span>
                    <div class="wf-composer__bar">
                      <span class="wf-composer__left"><span class="wf-sliders">${SLIDERS_SVG}</span><span data-wf="composerSrc">2 sources</span></span>
                      <span class="wf-send-btn">&#8593;</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="wf-nb-pane wf-nb-pane--studio">
                <div class="wf-nb-pane__head"><span>Studio</span></div>
                <div class="wf-nb-pane__body">
                  <div class="wf-studio-tiles">
                    <span class="wf-studio-tile wf-studio-tile--audio"><i></i>Audio</span>
                    <span class="wf-studio-tile wf-studio-tile--slides"><i></i>Slide Deck</span>
                  </div>
                  <div class="wf-studio-card">
                    <div class="wf-studio-card__top">
                      <div class="wf-studio-card__info">
                        <span class="wf-pptx-badge">P</span>
                        <div style="min-width:0">
                          <div class="wf-studio-name" data-wf="studioFile">${escapeHtml(st0.fileName)}</div>
                          <div class="wf-studio-sub">3 slides · Notes</div>
                        </div>
                      </div>
                      <span class="wf-studio-dots">&#8942;</span>
                    </div>
                    <div class="wf-studio-menu">
                      <div class="wf-studio-menu-item">Rename</div>
                      <div class="wf-studio-menu-item is-selected"><span class="wf-gs-mini"></span><span>Export to Google Slides</span></div>
                      <div class="wf-studio-menu-item">Download</div>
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
                    <div class="wf-gs-title" data-wf="gsTitle">${escapeHtml(st0.gsTitle)}</div>
                    <div class="wf-gs-menus"><span>File</span><span>Edit</span><span>View</span><span>Insert</span><span>Format</span><span>Slide</span></div>
                  </div>
                </div>
                <div class="wf-gs-topbar__right">
                  <span class="wf-gs-pill">Slideshow</span>
                  <span class="wf-gs-pill wf-gs-pill--share">Share</span>
                </div>
              </div>
              <div class="wf-gs-toolbar">
                <span>+</span><span class="wf-gs-sep"></span>
                <span>&#8630;</span><span>&#8631;</span><span class="wf-gs-sep"></span>
                <span class="wf-gs-tb-on">T</span><span>Img</span><span class="wf-gs-sep"></span>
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
                      <img data-wf="mainSlide" src="${escapeHtml(st0.s1)}" alt="Editable slide in Google Slides" />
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
                    <span class="wf-gs-notes__lbl">Speaker notes</span>
                    <span class="wf-gs-notes__txt" data-wf="gsNote">${escapeHtml(st0.note)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="wf-cursor">${CURSOR_SVG}</div>
        </div>

        <div class="wf-callout" aria-live="polite">
          <span class="wf-callout__dot"></span>
          <span data-wf="callout">${escapeHtml(CALLOUTS[0])}</span>
        </div>
      </div>
    `;

    const root = slot.querySelector('.wf-stage');
    const q = (k) => root.querySelector(`[data-wf="${k}"]`);
    const stepBtns = Array.from(document.querySelectorAll('[data-wf-go]'));

    function applyStyle() {
      const st = WF_STYLES[styleIdx];
      q('nbTitle').textContent = st.nbTitle;
      q('srcNotes').textContent = st.srcNotes;
      q('srcStyle').textContent = st.srcStyle;
      q('doneFile').textContent = st.fileName;
      q('studioFile').textContent = st.fileName;
      q('gsTitle').textContent = st.gsTitle;
      q('gsNote').textContent = st.note;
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
      const st = WF_STYLES[styleIdx];
      const oneSrc = step === 0 && phase === 'a';
      q('srcCount').textContent = oneSrc ? '1 / 2' : '2 / 2';
      q('composerSrc').textContent = oneSrc ? '1 source' : '2 sources';
      q('counter').textContent = `${step + 1} / 4`;
      q('callout').textContent = CALLOUTS[step];
      q('editPill').textContent = (step === 3 && phase === 'b')
        ? `Edited: ${st.editBefore} \u2192 ${st.editAfter}`
        : 'Click any text or number to edit';
      q('pauseBtn').innerHTML = paused ? '&#9654; Play' : '&#10074;&#10074; Pause';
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

    applyStyle();
    tick();
  }

  function initStyleMakerMiniAnim() {
    const slot = document.getElementById('smWorkflowAnimSlot');
    if (!slot) return;

    const CALLOUTS = [
      'Step 1 · Open the public Style Maker notebook (guide files already loaded)',
      'Step 2 · Describe any look in Gemini Notebook Chat to generate your style file',
      'Step 3 · Copy the reply into your notebook via Add sources → Copied text → Insert'
    ];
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
              ${[0, 1, 2].map((i) => `<button type="button" class="wf-dot${i === step ? ' is-active' : ''}" data-sm-dot="${i}" aria-label="Make your own step ${i + 1}"></button>`).join('')}
            </div>
            <span class="wf-counter mono" data-sm="counter">${step + 1} / 3</span>
          </div>
          <div class="wf-meta__right">
            <button type="button" class="wf-pause-btn" data-sm="pauseBtn">&#10074;&#10074; Pause</button>
          </div>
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
            <!-- LEFT: SOURCES PANE (Step 1: Style Maker guide ready; Step 3: Add sources -> Copied text -> Park_Poster.md checked!) -->
            <div class="wf-nb-pane sm-pane-sources">
              <div class="wf-nb-pane__head"><span>Sources</span><span class="wf-nb-pane__sub mono" data-sm="srcCount">2 / 2</span></div>
              <div class="wf-nb-pane__body">
                <div class="sm-src-group sm-src-group--maker">
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name">Style_Maker_Guide</span></div>
                    <span class="wf-src-tag">Ready to use</span>
                  </div>
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name">Editable_Slides_Spec</span></div>
                    <span class="wf-src-tag">Built in</span>
                  </div>
                  <div class="wf-src-helper">Nothing to install or configure.</div>
                </div>

                <div class="sm-src-group sm-src-group--yours">
                  <div class="sm-add-pill">+ Add sources &rarr; Copied text</div>
                  <div class="wf-src-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name">Trip_Notes.pdf</span></div>
                    <span class="wf-src-tag">Your file</span>
                  </div>
                  <div class="wf-src-row wf-src-row--style sm-new-style-row">
                    <div class="wf-src-row__top"><span class="wf-src-chk">&#10003;</span><span class="wf-src-name">Park_Poster.md</span></div>
                    <span class="wf-src-tag">Your custom style</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- RIGHT: GEMINI NOTEBOOK CHAT & GENERATED STYLE CARD -->
            <div class="wf-nb-pane sm-pane-chat">
              <div class="wf-nb-pane__head"><span>Gemini Notebook Chat</span></div>
              <div class="wf-nb-pane__body sm-chat-body">
                <div class="sm-prompt-bubble">1970s national park poster in warm ochre, pine green, and sunlit sky blue</div>

                <div class="sm-reply-card">
                  <div class="sm-reply-top">
                    <span class="sm-reply-badge">Style file ready</span>
                    <span class="sm-copy-chip" data-sm="copyChip">Copy reply</span>
                  </div>
                  <div class="sm-reply-name mono">Park_Poster.md</div>
                  <div class="sm-swatches" aria-hidden="true">
                    <span style="background:#D95A2B"></span>
                    <span style="background:#F2B63D"></span>
                    <span style="background:#1E6B52"></span>
                    <span style="background:#5899C4"></span>
                    <span style="background:#FAF3E3"></span>
                  </div>
                  <div class="sm-reply-meta">Works in Google Slides &amp; Studio Slide Deck</div>
                </div>

                <div class="sm-ready-strip">
                  <div class="sm-ready-head">Ready to build slides in your custom look</div>
                  <div class="sm-ready-thumbs">
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS1)}" alt="Custom poster style cover preview" loading="lazy" /><span>Cover</span></div>
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS2)}" alt="Custom poster style table preview" loading="lazy" /><span>Table</span></div>
                    <div class="sm-ready-thumb"><img src="${escapeHtml(smS3)}" alt="Custom poster style takeaways preview" loading="lazy" /><span>Notes</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="wf-callout" aria-live="polite">
          <span class="wf-callout__dot sm-callout__dot"></span>
          <span data-sm="callout">${escapeHtml(CALLOUTS[step])}</span>
        </div>
      </div>
    `;

    const root = slot.querySelector('.sm-stage');
    const q = (k) => root.querySelector(`[data-sm="${k}"]`);
    const stepBtns = Array.from(document.querySelectorAll('[data-sm-go]'));

    function sync() {
      root.dataset.smStep = String(step);
      q('counter').textContent = `${step + 1} / 3`;
      q('callout').textContent = CALLOUTS[step];
      q('nbTitle').textContent = step === 2 ? 'Your Notebook' : 'Style Maker';
      q('nbChip').textContent = step === 2 ? 'Copied text inserted' : 'Public Notebook';
      q('srcCount').textContent = '2 / 2';
      q('copyChip').textContent = step === 2 ? '✓ Copied' : 'Copy reply';
      q('pauseBtn').innerHTML = paused ? '&#9654; Play' : '&#10074;&#10074; Pause';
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

    sync();
    tick();
  }

  function init() {
    applyTheme(state.theme);
    updateCounts();
    renderArchetypeFilters();
    renderHeroStage();
    renderLiveProofStrip();
    renderStyleGrid();
    initWorkflowMiniAnim();
    initStyleMakerMiniAnim();
    bindEvents();
    handleInitialHash();
    window.addEventListener('hashchange', handleInitialHash);
  }

  init();
})();
