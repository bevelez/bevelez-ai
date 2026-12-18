/* Nano Banana 3 in Gemini Notebook · interactions
   Shared wipe component, hero topic/style chips, slide editing reveal,
   48-pair archive with filters, lightbox, and methodology ledger. */
(function () {
  'use strict';

  var D = window.NB3_BENCHMARK_DATA;
  if (!D || !D.pairs) return;
  var PAIRS = D.pairs;
  var EDITS = D.slideEdits || [];

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var round1 = function (n) { return (Math.round(n * 10 + 1e-6) / 10).toFixed(1); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var FORMAT_ORDER = ['infographic', 'detailed_infographic', 'detailed_deck', 'deck'];
  var FORMAT_SHORT = {
    infographic: ['Infographic', 'Info'],
    detailed_infographic: ['Detailed info', 'Detailed'],
    detailed_deck: ['Detailed deck', 'Deck'],
    deck: ['Presenter deck', 'Presenter']
  };
  var TOPIC_SHORT = {
    'Photosynthesis & Plant Cell': 'Photosynthesis',
    'Plate Tectonics & Geology': 'Plate Tectonics',
    'Product-Led Growth (PLG)': 'Product-Led Growth'
  };

  function pairBy(styleCode, format) {
    for (var i = 0; i < PAIRS.length; i++) {
      if (PAIRS[i].styleCode === styleCode && PAIRS[i].format === format) return PAIRS[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------
     Toast + clipboard
     ------------------------------------------------------------------ */
  var toastEl = $('#toast');
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 1900);
  }
  function copyText(text, label) {
    var done = function () { toast(label || 'Copied'); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed'); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  /* ------------------------------------------------------------------
     Wipe component
     ------------------------------------------------------------------ */
  function Wipe(root, opts) {
    this.root = root;
    this.opts = opts || {};
    this.handle = $('.wipe__handle', root);
    this.pos = parseFloat(root.getAttribute('data-pos')) || 50;
    this.dragging = false;
    this.pending = null;
    this.set(this.pos, false);
    this.bind();
  }
  Wipe.prototype.set = function (p, animate) {
    p = Math.max(0, Math.min(100, p));
    this.pos = p;
    var r = this.root;
    if (animate && !reduceMotion) {
      r.classList.add('is-animating');
      clearTimeout(this._t);
      this._t = setTimeout(function () { r.classList.remove('is-animating'); }, 650);
    }
    r.style.setProperty('--pos', p + '%');
    if (this.handle) this.handle.setAttribute('aria-valuenow', String(Math.round(p)));
    if (this.opts.onChange) this.opts.onChange(p);
  };
  Wipe.prototype.fromEvent = function (e) {
    var rect = this.root.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * 100;
  };
  Wipe.prototype.bind = function () {
    var self = this;
    var r = this.root;
    r.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest && e.target.closest('.wipe__tabs')) return;
      if (e.pointerType === 'mouse' || e.target === self.handle || self.handle.contains(e.target)) {
        self.dragging = true;
        r.classList.add('is-dragging');
        try { r.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        if (e.target !== self.handle && !self.handle.contains(e.target)) self.set(self.fromEvent(e), true);
        if (e.pointerType === 'mouse') e.preventDefault();
      } else {
        self.pending = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }
    });
    r.addEventListener('pointermove', function (e) {
      if (self.pending && !self.dragging) {
        var dx = Math.abs(e.clientX - self.pending.x);
        var dy = Math.abs(e.clientY - self.pending.y);
        if (dx > 6 && dx > dy) {
          self.dragging = true;
          r.classList.add('is-dragging');
          try { r.setPointerCapture(self.pending.id); } catch (err) { /* noop */ }
          self.pending = null;
        } else if (dy > 10) {
          self.pending = null;
        }
      }
      if (self.dragging) self.set(self.fromEvent(e), false);
      if (self.opts.onHover) self.opts.onHover(e);
    });
    var end = function () {
      if (self.pending) {
        self.pending = null;
      }
      if (!self.dragging) return;
      self.dragging = false;
      r.classList.remove('is-dragging');
    };
    r.addEventListener('pointerup', function (e) {
      if (self.pending && e.pointerType !== 'mouse') {
        // A clean tap jumps the divider
        self.set(self.fromEvent(e), true);
      }
      end();
    });
    r.addEventListener('pointercancel', end);
    r.addEventListener('lostpointercapture', end);
    r.addEventListener('pointerenter', function () { r.classList.add('is-hover'); });
    r.addEventListener('pointerleave', function () { r.classList.remove('is-hover'); });
    if (this.handle) {
      this.handle.addEventListener('keydown', function (e) {
        var step = e.shiftKey ? 10 : 4;
        if (e.key === 'ArrowLeft') { self.set(self.pos - step, true); e.preventDefault(); e.stopPropagation(); }
        else if (e.key === 'ArrowRight') { self.set(self.pos + step, true); e.preventDefault(); e.stopPropagation(); }
        else if (e.key === 'Home') { self.set(0, true); e.preventDefault(); }
        else if (e.key === 'End') { self.set(100, true); e.preventDefault(); }
      });
    }
  };

  function loadPair(imgAfter, imgBefore, after, before, cb) {
    var n = 0;
    var finish = function () {
      n++;
      if (n < 2) return;
      imgAfter.src = after;
      imgBefore.src = before;
      if (cb) cb();
    };
    [after, before].forEach(function (src) {
      var im = new Image();
      im.onload = finish;
      im.onerror = finish;
      im.src = src;
    });
  }

  function pulse(wipeRoot) {
    if (reduceMotion) return;
    wipeRoot.classList.remove('is-pulsing');
    void wipeRoot.offsetWidth;
    wipeRoot.classList.add('is-pulsing');
  }

  /* ------------------------------------------------------------------
     ACT 1 · Hero chips + stage
     ------------------------------------------------------------------ */
  var TOPICS = [
    { key: 'Photosynthesis & Plant Cell', chip: '+photosynthesis' },
    { key: 'Plate Tectonics & Geology', chip: '+plate tectonics' },
    { key: 'Product-Led Growth (PLG)', chip: '+product-led growth' }
  ];
  var SHOWCASE = [
    { code: 'S08', chip: '@art deco' },
    { code: 'S07', chip: '@stained glass' },
    { code: 'S02', chip: '@scale model' },
    { code: 'S22', chip: '@swiss brutalist' },
    { code: 'S26', chip: '@16-bit RPG' },
    { code: 'S04', chip: '@papercut' },
    { code: 'S10', chip: '@cel anime' },
    { code: 'S18', chip: '@risograph' },
    { code: 'S17', chip: '@clay animation' },
    { code: 'S30', chip: '@isometric cutaway' },
    { code: 'S11', chip: '@renaissance codex' },
    { code: 'S01', chip: '@ukiyo-e' }
  ];
  SHOWCASE.forEach(function (s) {
    var p = pairBy(s.code, 'infographic');
    s.topic = p.topicLabel;
    s.styleName = p.styleName;
  });

  var hero = { idx: 0, format: 'infographic', slide: 0, touched: false, loupe: false };
  var stageRoot = $('#stageWipe');
  var stageAfter = $('#stageAfter');
  var stageBefore = $('#stageBefore');
  var topicChip = $('#topicChip');
  var styleChip = $('#styleChip');
  var formatSeg = $('#formatSeg');
  var stageSlides = $('#stageSlides');
  var loupeEl = $('.loupe', stageRoot);
  var loupeBtn = $('#loupeBtn');

  var stageWipe = new Wipe(stageRoot, {
    onHover: function (e) { if (hero.loupe) moveLoupe(e); }
  });

  function currentStagePair() { return pairBy(SHOWCASE[hero.idx].code, hero.format); }
  function currentStageSrc() {
    var p = currentStagePair();
    if (p.slides && p.slides.length) {
      var s = p.slides[Math.min(hero.slide, p.slides.length - 1)];
      return { after: s.after, before: s.before };
    }
    return { after: p.afterImg, before: p.beforeImg };
  }

  function setChip(chip, text) {
    var t = $('.chip__text', chip);
    if (t.textContent === text) return;
    if (reduceMotion) { t.textContent = text; return; }
    chip.classList.add('is-swapping');
    setTimeout(function () {
      t.textContent = text;
      chip.classList.remove('is-swapping');
    }, 180);
  }

  function renderFormatSeg() {
    var s = SHOWCASE[hero.idx];
    formatSeg.innerHTML = FORMAT_ORDER.map(function (f) {
      var p = pairBy(s.code, f);
      var won = p.winner === 'NB3';
      var labels = FORMAT_SHORT[f];
      return '<button class="seg__btn' + (f === hero.format ? ' is-active' : '') + '" type="button" data-format="' + f + '" aria-pressed="' + (f === hero.format) + '" title="' + (won ? 'Nano Banana 3 won this pair' : 'Pre-NB3 won this pair') + '">' +
        '<span class="only-wide">' + labels[0] + '</span><span class="only-narrow">' + labels[1] + '</span>' +
        '<span class="dot' + (won ? '' : ' dot--pre') + '" aria-hidden="true"></span></button>';
    }).join('');
  }

  function renderSlideSeg(container, pair, active) {
    if (!pair.slides || !pair.slides.length) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    container.hidden = false;
    container.innerHTML = pair.slides.map(function (s, i) {
      return '<button class="seg__btn' + (i === active ? ' is-active' : '') + '" type="button" data-slide="' + i + '" aria-pressed="' + (i === active) + '" title="' + esc(s.label) + '">S' + (i + 1) + '</button>';
    }).join('');
  }

  function renderStage(opts) {
    opts = opts || {};
    var s = SHOWCASE[hero.idx];
    var p = currentStagePair();
    var src = currentStageSrc();
    var meta = p.id + ' · ' + p.formatLabel + ' · NB3 ' + p.nb3Score.toFixed(1) + ' vs Pre ' + p.preScore.toFixed(1);
    if (p.winner !== 'NB3') meta += ' · Pre-NB3 won';
    $('#stageTitle').textContent = (TOPIC_SHORT[p.topicLabel] || p.topicLabel) + ' · ' + p.styleName;
    $('#stageMeta').textContent = meta;
    $('#stageVerdict').textContent = p.reason;
    var heroCount = $('#heroCount');
    if (heroCount) heroCount.textContent = (hero.idx + 1) + ' / ' + SHOWCASE.length + ' · ' + p.styleName;
    renderFormatSeg();
    renderSlideSeg(stageSlides, p, hero.slide);
    if (hero.touched) {
      setChip(topicChip, TOPICS.filter(function (t) { return t.key === s.topic; })[0].chip);
      setChip(styleChip, s.chip);
    }
    if (opts.swap) {
      stageRoot.classList.add('is-loading');
      loadPair(stageAfter, stageBefore, src.after, src.before, function () {
        stageRoot.classList.remove('is-loading');
        pulse(stageRoot);
        if (opts.recenter) stageWipe.set(50, true);
      });
    }
    prefetchNext();
  }

  var prefetched = {};
  function prefetchNext() {
    var next = SHOWCASE[(hero.idx + 1) % SHOWCASE.length];
    var p = pairBy(next.code, 'infographic');
    [p.afterImg, p.beforeImg].forEach(function (u) {
      if (prefetched[u]) return;
      prefetched[u] = true;
      var go = function () { var im = new Image(); im.src = u; };
      if ('requestIdleCallback' in window) window.requestIdleCallback(go); else setTimeout(go, 600);
    });
  }

  function hintChips() {
    [topicChip, styleChip].forEach(function (c) {
      c.classList.add('is-hinting');
      setTimeout(function () { c.classList.remove('is-hinting'); }, 700);
    });
  }

  styleChip.addEventListener('click', function () {
    hero.touched = true;
    hero.idx = (hero.idx + 1) % SHOWCASE.length;
    hero.format = 'infographic';
    hero.slide = 0;
    renderStage({ swap: true, recenter: true });
  });
  topicChip.addEventListener('click', function () {
    hero.touched = true;
    var cur = SHOWCASE[hero.idx].topic;
    var ti = 0;
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].key === cur) ti = i;
    var nextTopic = TOPICS[(ti + 1) % TOPICS.length].key;
    for (var j = 0; j < SHOWCASE.length; j++) {
      if (SHOWCASE[j].topic === nextTopic) { hero.idx = j; break; }
    }
    hero.format = 'infographic';
    hero.slide = 0;
    renderStage({ swap: true, recenter: true });
  });

  formatSeg.addEventListener('click', function (e) {
    var b = e.target.closest('[data-format]');
    if (!b || b.getAttribute('data-format') === hero.format) return;
    hero.format = b.getAttribute('data-format');
    hero.slide = 0;
    renderStage({ swap: true });
  });
  stageSlides.addEventListener('click', function (e) {
    var b = e.target.closest('[data-slide]');
    if (!b) return;
    hero.slide = parseInt(b.getAttribute('data-slide'), 10);
    renderStage({ swap: true });
  });
  $('#stageCopy').addEventListener('click', function () {
    copyText(currentStagePair().prompt, 'Studio prompt copied');
  });

  // Loupe
  function moveLoupe(e) {
    var rect = stageRoot.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
    var src = currentStageSrc();
    var showBefore = (x / rect.width) * 100 < stageWipe.pos;
    var zoom = 2;
    var half = loupeEl.offsetWidth / 2 || 100;
    loupeEl.style.left = x + 'px';
    loupeEl.style.top = y + 'px';
    loupeEl.style.backgroundImage = 'url("' + (showBefore ? src.before : src.after) + '")';
    loupeEl.style.backgroundSize = (rect.width * zoom) + 'px ' + (rect.height * zoom) + 'px';
    loupeEl.style.backgroundPosition = (half - x * zoom) + 'px ' + (half - y * zoom) + 'px';
  }
  loupeBtn.addEventListener('click', function () {
    hero.loupe = !hero.loupe;
    loupeBtn.setAttribute('aria-pressed', String(hero.loupe));
    stageRoot.classList.toggle('is-loupe', hero.loupe);
    toast(hero.loupe ? '2x loupe on. Hover the image.' : '2x loupe off');
  });

  renderStage({ swap: false });

  /* ------------------------------------------------------------------
     ACT 3 · Slide editing
     ------------------------------------------------------------------ */
  var EDIT_VIEW = [
    { title: '3D Isometric Cutaway · Photosynthesis', mark: { left: 37.2, top: 92.3, width: 25.6, height: 5.9 }, crop: { y0: 0.905, h: 0.095 }, before: 'Original caption' },
    { title: '1988 Cel Anime · Plate Tectonics', mark: { left: 36.2, top: 4.1, width: 27.6, height: 7.6 }, crop: { y0: 0.025, h: 0.11 }, before: 'Original (no headline yet)' }
  ];
  var editRoot = $('#editWipe');
  var editToggle = $('#editToggle');
  var editWipe = new Wipe(editRoot, {
    onChange: function (p) {
      if (!editToggle) return;
      var mode = p >= 97 ? '100' : p <= 3 ? '0' : '50';
      $$('.seg__btn', editToggle).forEach(function (b) {
        var on = b.getAttribute('data-pos') === mode;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
  });
  function renderEdit(i, swap) {
    var e = EDITS[i];
    var v = EDIT_VIEW[i];
    if (!e || !v) return;
    $('#editTitle').textContent = v.title;
    $('#editStat').innerHTML = round1(e.genSeconds) + 's · ' + round1(e.pixelSimilarityPct) + '% pixel similarity · <span class="nowrap">0 accidental redraws</span>';
    $('#cropBefore').parentNode.querySelector('.crop__label').textContent = v.before;
    $('#editPrompt').textContent = e.instruction;
    var m = $('#editMark');
    m.style.left = v.mark.left + '%';
    m.style.top = v.mark.top + '%';
    m.style.width = v.mark.width + '%';
    m.style.height = v.mark.height + '%';
    var setCrops = function () {
      // Crop the middle 40% horizontally (bg 250% wide) and the edited band vertically
      var py = (v.crop.y0 / (1 - v.crop.h)) * 100;
      var ratio = 1 / (2.5 * (720 / 1280) * v.crop.h);
      [['#cropBefore', e.beforeImg], ['#cropAfter', e.afterImg]].forEach(function (c) {
        var el = $(c[0]);
        el.style.backgroundImage = 'url("' + c[1] + '")';
        el.style.backgroundPosition = '50% ' + py + '%';
        el.style.aspectRatio = String(ratio);
      });
    };
    if (swap) {
      loadPair($('#editAfter'), $('#editBefore'), e.afterImg, e.beforeImg, function () {
        editWipe.set(50, true);
        setCrops();
      });
    } else {
      setCrops();
    }
  }
  $$('#editTabs [data-edit]').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = parseInt(b.getAttribute('data-edit'), 10);
      $$('#editTabs [data-edit]').forEach(function (x) {
        var on = x === b;
        x.classList.toggle('is-active', on);
        x.setAttribute('aria-selected', String(on));
      });
      renderEdit(i, true);
    });
  });
  $$('.seg__btn', editToggle).forEach(function (b) {
    b.addEventListener('click', function () { editWipe.set(parseFloat(b.getAttribute('data-pos')), true); });
  });
  renderEdit(0, false);

  /* ------------------------------------------------------------------
     ACT 4 · Archive
     ------------------------------------------------------------------ */
  var gallery = $('#gallery');
  var cards = [];
  var MARGIN = { decisive: 'decisive', moderate: 'moderate', slight: 'slight' };

  function cardHTML(p) {
    var hasSlides = p.slides && p.slides.length;
    var won = p.winner === 'NB3';
    var winText = won ? 'Nano Banana 3 won, ' + MARGIN[p.margin] : 'Pre-NB3 won, ' + MARGIN[p.margin];
    return '' +
      '<div class="wipe" data-pos="50">' +
        '<img class="wipe__img wipe__img--after" src="' + esc(p.afterImg) + '" alt="Nano Banana 3 output, ' + esc(p.styleName) + ' ' + esc(p.formatLabel) + '" width="1024" height="572" loading="lazy" decoding="async" />' +
        '<span class="wipe__tag wipe__tag--nb3" aria-hidden="true">NB3</span>' +
        '<div class="wipe__before"><img class="wipe__img" src="' + esc(p.beforeImg) + '" alt="Pre-NB3 output, ' + esc(p.styleName) + ' ' + esc(p.formatLabel) + '" width="1024" height="572" loading="lazy" decoding="async" /><span class="wipe__tag" aria-hidden="true">Before</span></div>' +
        '<div class="wipe__divider" aria-hidden="true"></div>' +
        '<button class="wipe__handle" type="button" role="slider" aria-label="Drag to compare ' + esc(p.id) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><svg class="ico" aria-hidden="true"><use href="#i-banana" /></svg></button>' +
        (hasSlides ? '<div class="seg seg--slides wipe__tabs card__slides" role="group" aria-label="Slides"></div>' : '') +
      '</div>' +
      '<div class="card__body">' +
        '<div class="card__top"><h3 class="card__title">' + esc(p.styleName) + '</h3>' +
        '<span class="mono card__score">NB3 <b>' + p.nb3Score.toFixed(1) + '</b> · Pre <b>' + p.preScore.toFixed(1) + '</b></span></div>' +
        '<p class="card__meta">' + esc(p.id) + ' · ' + esc(p.formatLabel) + ' · ' + esc(TOPIC_SHORT[p.topicLabel] || p.topicLabel) + ' <span class="win' + (won ? ' win--nb3' : ' win--pre') + '">' + winText + '</span></p>' +
        '<p class="card__verdict">' + esc(p.reason) + '</p>' +
        '<div class="card__actions">' +
          '<button class="act" type="button" data-copy><svg class="ico" aria-hidden="true"><use href="#i-copy" /></svg>Copy Prompt</button>' +
          '<button class="act" type="button" data-expand><svg class="ico" aria-hidden="true"><use href="#i-expand" /></svg>Expand</button>' +
        '</div>' +
      '</div>';
  }

  // Gallery order: strongest Nano Banana 3 lifts first, every Pre-NB3 win still included
  var ORDERED = PAIRS.slice().sort(function (a, b) {
    return (b.scoreDelta - a.scoreDelta) || (a.id < b.id ? -1 : 1);
  });
  ORDERED.forEach(function (p, idx) {
    var art = document.createElement('article');
    art.className = 'card';
    art.id = 'pair-' + p.id;
    art.setAttribute('data-id', p.id);
    art.innerHTML = cardHTML(p);
    gallery.appendChild(art);
    var w = new Wipe($('.wipe', art));
    var card = {
      el: art, pair: p, idx: idx, slide: 0, wipe: w,
      hay: [p.id, p.styleFull, p.topicLabel, p.formatLabel, p.reason, p.prompt, p.winner === 'NB3' ? 'nano banana 3 nb3 win' : 'pre-nb3 pre win'].join(' ').toLowerCase()
    };
    cards.push(card);
    var segEl = $('.card__slides', art);
    if (segEl) {
      renderSlideSeg(segEl, p, 0);
      segEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-slide]');
        if (!b) return;
        card.slide = parseInt(b.getAttribute('data-slide'), 10);
        var s = p.slides[card.slide];
        var imgs = $$('.wipe__img', art);
        loadPair(imgs[0], imgs[1], s.after, s.before, function () { pulse(w.root); });
        renderSlideSeg(segEl, p, card.slide);
      });
    }
    $('[data-copy]', art).addEventListener('click', function () { copyText(p.prompt, 'Prompt copied'); });
    $('[data-expand]', art).addEventListener('click', function () { openLightbox(card); });
  });

  // Style select
  var styleSelect = $('#styleSelect');
  var styles = {};
  PAIRS.forEach(function (p) { styles[p.styleCode] = p.styleFull; });
  Object.keys(styles).sort(function (a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); }).forEach(function (code) {
    var o = document.createElement('option');
    o.value = code;
    o.textContent = styles[code].replace(/^S\d+\s/, '');
    styleSelect.appendChild(o);
  });

  var filt = { tab: 'all', style: '', q: '', expanded: false };
  var PREVIEW = 12;
  var showAllBtn = $('#showAll');
  function applyFilters() {
    var n = 0, shown = 0;
    var active = filt.tab !== 'all' || !!filt.style || !!filt.q;
    cards.forEach(function (c) {
      var p = c.pair;
      var ok = true;
      if (filt.tab === 'pre') ok = p.winner !== 'NB3';
      else if (filt.tab !== 'all') ok = p.format === filt.tab;
      if (ok && filt.style) ok = p.styleCode === filt.style;
      if (ok && filt.q) ok = filt.q.split(/\s+/).every(function (t) { return c.hay.indexOf(t) !== -1; });
      if (ok) n++;
      var visible = ok && (active || filt.expanded || n <= PREVIEW);
      c.el.hidden = !visible;
      if (visible) shown++;
    });
    $('#archiveCount').textContent = 'Showing ' + shown + ' of 48';
    $('#archiveEmpty').hidden = n !== 0;
    showAllBtn.parentNode.hidden = active || filt.expanded || n <= PREVIEW;
  }
  showAllBtn.addEventListener('click', function () {
    filt.expanded = true;
    applyFilters();
    var next = cards[PREVIEW] && cards[PREVIEW].el;
    if (next) { var b = $('.wipe__handle', next); if (b) b.focus({ preventScroll: true }); }
  });
  $$('#filterTabs .tab').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('#filterTabs .tab').forEach(function (x) {
        var on = x === t;
        x.classList.toggle('is-active', on);
        x.setAttribute('aria-selected', String(on));
      });
      filt.tab = t.getAttribute('data-filter');
      if (filt.tab === 'all') filt.expanded = true;
      applyFilters();
    });
  });
  styleSelect.addEventListener('change', function () { filt.style = styleSelect.value; applyFilters(); });
  var qTimer;
  $('#searchInput').addEventListener('input', function (e) {
    clearTimeout(qTimer);
    var v = e.target.value.trim().toLowerCase();
    qTimer = setTimeout(function () { filt.q = v; applyFilters(); }, 120);
  });
  applyFilters();

  /* ------------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------------ */
  var lb = $('#lightbox');
  var lbWipe = new Wipe($('#lbWipe'));
  var lbState = { card: null, slide: 0, lastFocus: null };

  function lbSrc() {
    var p = lbState.card.pair;
    if (p.slides && p.slides.length) return { after: p.slides[lbState.slide].after, before: p.slides[lbState.slide].before };
    return { after: p.afterImg, before: p.beforeImg };
  }
  function renderLightbox(swap) {
    var p = lbState.card.pair;
    $('#lbMeta').textContent = p.id + ' · ' + p.formatLabel + ' · ' + (TOPIC_SHORT[p.topicLabel] || p.topicLabel);
    $('#lbTitle').textContent = p.styleName;
    $('#lbWinner').textContent = (p.winner === 'NB3' ? 'Nano Banana 3 won' : 'Pre-NB3 won') + ' · NB3 ' + p.nb3Score.toFixed(1) + ' vs Pre ' + p.preScore.toFixed(1);
    $('#lbReason').textContent = p.reason;
    $('#lbTextNb3').textContent = p.textNotesNb3;
    $('#lbTextPre').textContent = p.textNotesPre;
    $('#lbPrompt').textContent = p.prompt;
    renderSlideSeg($('#lbSlides'), p, lbState.slide);
    var src = lbSrc();
    if (swap) {
      loadPair($('#lbAfter'), $('#lbBefore'), src.after, src.before, function () { pulse($('#lbWipe')); });
    } else {
      $('#lbAfter').src = src.after;
      $('#lbBefore').src = src.before;
    }
  }
  function openLightbox(card) {
    lbState.card = card;
    lbState.slide = card.slide || 0;
    lbState.lastFocus = document.activeElement;
    renderLightbox(false);
    lbWipe.set(50, false);
    lb.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(function () { lb.classList.add('is-open'); });
    $('#lbClose').focus();
  }
  function closeLightbox() {
    lb.classList.remove('is-open');
    document.documentElement.style.overflow = '';
    setTimeout(function () { lb.hidden = true; }, 200);
    if (lbState.lastFocus && lbState.lastFocus.focus) lbState.lastFocus.focus();
  }
  function stepLightbox(dir) {
    var visible = cards.filter(function (c) { return !c.el.hidden; });
    if (!visible.length) return;
    var i = visible.indexOf(lbState.card);
    var next = visible[(i + dir + visible.length) % visible.length];
    lbState.card = next;
    lbState.slide = 0;
    renderLightbox(true);
    lbWipe.set(50, true);
  }
  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', function () { stepLightbox(-1); });
  $('#lbNext').addEventListener('click', function () { stepLightbox(1); });
  $('#lbCopy').addEventListener('click', function () { copyText(lbState.card.pair.prompt, 'Prompt copied'); });
  $('#lbSlides').addEventListener('click', function (e) {
    var b = e.target.closest('[data-slide]');
    if (!b) return;
    lbState.slide = parseInt(b.getAttribute('data-slide'), 10);
    renderLightbox(true);
  });
  document.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') { closeLightbox(); }
    else if (e.key === 'ArrowLeft' && !e.target.closest('.wipe__handle')) { stepLightbox(-1); }
    else if (e.key === 'ArrowRight' && !e.target.closest('.wipe__handle')) { stepLightbox(1); }
    else if (e.key === 'Tab') {
      var f = $$('button:not([hidden]), [href]', lb).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });

  /* ------------------------------------------------------------------
     ACT 5 · Ledger
     ------------------------------------------------------------------ */
  var FORMAT_LEDGER = { infographic: 'Standard Info', detailed_infographic: 'Detailed Info', detailed_deck: 'Detailed Deck', deck: 'Presenter Deck' };
  $('#ledgerBody').innerHTML = PAIRS.map(function (p) {
    var won = p.winner === 'NB3';
    return '<tr>' +
      '<td class="mono">' + esc(p.id) + '</td>' +
      '<td>' + FORMAT_LEDGER[p.format] + '</td>' +
      '<td>' + esc(p.styleName) + '</td>' +
      '<td>' + esc(TOPIC_SHORT[p.topicLabel] || p.topicLabel) + '</td>' +
      '<td class="' + (won ? 'w-nb3' : 'w-pre') + '">' + (won ? 'NB3' : 'Pre-NB3') + '</td>' +
      '<td>' + esc(p.margin) + '</td>' +
      '<td class="num">' + p.nb3Score.toFixed(1) + '</td>' +
      '<td class="num">' + p.preScore.toFixed(1) + '</td>' +
      '<td class="num">' + p.nb3Garbled + ' / ' + p.preGarbled + '</td>' +
      '<td class="num">' + round1(p.genSeconds) + '</td>' +
      '</tr>';
  }).join('');

  /* ------------------------------------------------------------------
     Nav: current section
     ------------------------------------------------------------------ */
  var navLinks = $$('.topnav a');
  var targets = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        navLinks.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('href') === '#' + id); });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    targets.forEach(function (t) { if (t) io.observe(t); });
  }

  // Gentle first-visit hint on the chips once the stage is visible
  setTimeout(function () { if (!hero.touched) hintChips(); }, 1400);
})();
