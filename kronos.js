import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  KRONOS_BPM,
  KRONOS_BEAT_SEC,
  KRONOS_BAR_SEC,
  KRONOS_FIRST_BEAT_OFFSET,
  KRONOS_LOOP_DURATION,
  KRONOS_BEAT_TIMES,
  KRONOS_BARS,
  KRONOS_TRACK_CHARTS,
  KRONOS_FULL_DURATION,
  KRONOS_ENEMY_ARCHETYPES,
  LIGHTING_PALETTES,
  estimateBpmFromAudioBuffer,
  buildCustomTrackChart,
  getSectionAtTime,
  getLightingCueAtTime,
  computeRunResultsSummary
} from './kronos-tracks.js?v=20261019g';
import { wrapCharacterRig, loadGLBAsset, loadClipsManifest, applyKronosToonSkinning } from './anim/rig-adapter.js?v=20261019g';
import { bindSkinnedBodyToRig } from './anim/skinned-body.js?v=20261019g';
import { conformRigToClipSkeleton, stripHipsTranslation } from './anim/handbuilt-rig.js?v=20261019g';
import * as beatWarpModule from './anim/beatwarp.js?v=20261019g';
import {
  scheduleAction as scheduleBeatWarpAction,
  tickBeatWarp,
  cancelActorSchedules,
  clearActiveSchedules,
  hasActiveScheduleFor,
  setClipsManifest as setBeatWarpClipsManifest
} from './anim/beatwarp.js?v=20261019g';
import * as audioClockModule from './audio/clock.js?v=20261019g';
import {
  bindAudioEngine as clockBindAudioEngine,
  setActiveChart as clockSetActiveChart,
  scheduleSfx as clockScheduleSfx,
  songTimeToContextTime as clockSongTimeToContextTime,
  nextSubdivision as clockNextSubdivision,
  nearestSubdivision as clockNearestSubdivision
} from './audio/clock.js?v=20261019g';
import {
  applyEnemyHitReaction,
  getDirectionalHitReactionProfile,
  updateEnemyReactionState
} from './combat/reactions.js?v=20261019g';
import * as combatDirectorModule from './combat/director.js?v=20261019g';
import {
  tick as tickCombatDirector,
  evaluateCounterInput as directorEvaluateCounterInput,
  grantTakedownTokenProgress as directorGrantTokenProgress,
  consumeTakedownToken as directorConsumeTakedownToken,
  grantFeverProgress as directorGrantFeverProgress,
  getDirectorTelemetry,
  resetDirector
} from './combat/director.js?v=20261019g';

// Slice 2: enemies strike only on chart moveset markers through combat/director.js.
const DIRECTOR_ENABLED = true;
// Slice 3: the song drives the encounter (sections -> rosters, Kronos on markers, bar-39 finisher).
const SONG_ENCOUNTER = true;

// Who is in the ring during each section of the Flow track. `count` is the roster kept alive,
// `budget` the total crew the section can send before it is cleared. Phase fallbacks cover the
// instrumental and custom charts, whose sections carry only `phase`.
const ARCHETYPE_DEFS = Object.freeze({
  hook_brawler:       { label: 'HOOK BRAWLER',  hp: 130, color: 0x00e5ff },
  double_tap_striker: { label: 'ENFORCER',      hp: 145, color: 0xffe042 },
  heavy_charger:      { label: 'HEAVY CHARGER', hp: 165, color: 0xff1e38 }
});
const SECTION_ROSTERS = Object.freeze({
  intro:     { count: 2, budget: 3, archetypes: ['hook_brawler'] },
  verse_1:   { count: 3, budget: 7, archetypes: ['hook_brawler', 'double_tap_striker'] },
  hook_1:    { count: 4, budget: 9, archetypes: ['double_tap_striker', 'heavy_charger', 'hook_brawler'] },
  breakdown: { count: 3, budget: 7, archetypes: ['heavy_charger', 'double_tap_striker'] },
  verse_2:   { count: 2, budget: 4, archetypes: ['double_tap_striker', 'hook_brawler'], boss: true },
  outro:     { count: 2, budget: 3, archetypes: ['heavy_charger'], boss: true },
  byPhase: {
    stage:  { count: 3, budget: 6, archetypes: ['hook_brawler', 'double_tap_striker'] },
    unfold: { count: 3, budget: 7, archetypes: ['double_tap_striker', 'heavy_charger'] },
    ring:   { count: 1, budget: 2, archetypes: ['hook_brawler'], boss: true }
  }
});
const FEVER_RUSH_BARS = 2;
const FINISHER_INVULN_SEC = 1.2;
import { createContactShadowDecal } from './models/shared.js?v=20261019g';
import {
  buildChallengerModel,
  buildPersistentKickSmearRig
} from './models/challenger.js?v=20261019g';
import { buildKronosBossModel } from './models/kronos.js?v=20261019g';
import { buildBruiserModel } from './models/bruiser.js?v=20261019g';
import {
  buildSpectatorModel,
  buildInstancedArenaCrowd
} from './models/crowd.js?v=20261019g';
import {
  buildBoomboxStage,
  createBakedArenaAOMapTexture,
  createBakedArenaLightMapTexture,
  whenKronosV2AssetsReady,
  getKronosPBRSet
} from './models/stage.js?v=20261019g';
import {
  buildArenaEnvironment,
  buildFloorRhythmDial,
  buildSubwooferShockwaveRing,
  spawnStrikeSmearArc,
  spawn3DImpactBurst,
  createWeatheredAsphaltArenaTexture,
  ImpactBurstPool,
  SmearArcPool
} from './models/arena.js?v=20261019g';
import { initPostProcessing } from './kronos-postprocessing.js?v=20261019g';
import {
  SFX_SYNTH_TABLE,
  MAX_CATEGORY_VOICES,
  synthesizeCombatSfxVoice,
  synthesizeCrowdHypeSwell,
  scheduleBossTelegraphSfx
} from './kronos-sfx.js?v=20261019g';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';
import { getRecommendedPixelRatio } from './engine/afterlight/minimal-hud.js';

const kronosLoader = createGracefulLoader({
  title: 'DJ Kronos',
  subtitle: 'Boombox Battle · 92 BPM',
  accent: '#ffe042',
  bg: '#0a0912',
  bgMid: '#1a152e',
  maxWaitMs: 6500
});

const _bootTiming = { start: performance.now() };
const _urlParams = new URLSearchParams(window.location.search);
const IS_DEBUG_MODE = _urlParams.get('debug') === '1' || _urlParams.has('turnaround');
const IS_LOW_TIER = (
  window.matchMedia('(pointer: coarse)').matches ||
  window.innerWidth <= 900 ||
  (navigator.maxTouchPoints && navigator.maxTouchPoints > 1 && window.innerWidth < 1024)
);

// ============================================================================
// 0. CENTRALIZED TUNING CONSTANTS & ACCESSIBILITY STATE
// ============================================================================
export const TUNING = {
  ARENA_RADIUS: 4.5,
  PLAYER_MAX_RADIUS: 4.2,
  INPUT_BUFFER_WINDOW_SEC: 0.50,
  PERFECT_WINDOW_SEC: 0.085,
  ON_BEAT_WINDOW_SEC: 0.165,
  OFF_BEAT_DAMAGE_MULT: 0.6,
  AUTO_AIM_MAX_DIST: 2.30,   // covers the stalking slots so every strike lunges onto its target
  ACTIVE_HIT_MAX_DIST: 1.98,
  ACTIVE_HIT_MIN_FACING_DOT: 0.22,
  MAX_LUNGE_DIST: 1.60,
  DODGE_IFRAME_SEC: 0.22,
  DODGE_COOLDOWN_SEC: 0.38,
  COUNTER_WEAVE_LAST_WINDUP_SEC: 0.155,
  COUNTER_WEAVE_MAX_DIST: 2.20,
  ENEMY_MELEE_STRIKE_RADIUS: 1.55,
  COMBO_DECAY_SEC: 4.0,
  HIT_STOP: {
    JAB_PERFECT: 0.090,
    CROSS_PERFECT: 0.105,
    UPPERCUT_PERFECT: 0.135,
    KICK_PERFECT: 0.125,
    JAB_GOOD: 0.070,
    CROSS_GOOD: 0.082,
    UPPERCUT_GOOD: 0.105,
    KICK_GOOD: 0.100,
    DILATION: 0.08
  },
  MOVES: {
    'punch-jab':      { startup: 0.065, active: 0.060, recovery: 0.160, baseDmg: 32 },
    'punch-cross':    { startup: 0.075, active: 0.065, recovery: 0.170, baseDmg: 36 },
    'punch-uppercut': { startup: 0.085, active: 0.070, recovery: 0.190, baseDmg: 42 },
    'kick':           { startup: 0.095, active: 0.075, recovery: 0.210, baseDmg: 48 },
    'finisher':       { startup: 0.085, active: 0.070, recovery: 0.190, baseDmg: 42 },
    'miss':           { startup: 0.040, active: 0.020, recovery: 0.220, baseDmg: 0 },
    'miss':           { startup: 0.040, active: 0.020, recovery: 0.220, baseDmg: 0 }
  },
  WAVES: {
    1: {
      name: 'Cypher Vanguard',
      maxSimultaneousAttackers: 1,
      windupSec: 0.75,
      quickHookDmg: 10,
      haymakerDmg: 16,
      bruiserHp: 130,
      bruiserCount: 2,
      bossActive: false
    },
    2: {
      name: 'Heavy Hype-Crew',
      maxSimultaneousAttackers: 2,
      windupSec: 0.65,
      quickHookDmg: 14,
      haymakerDmg: 22,
      bruiserHp: 150,
      bruiserCount: 3,
      bossActive: false
    },
    3: {
      name: 'Boss Showdown (DJ Kronos + Royal Guard)',
      maxSimultaneousAttackers: 2,
      windupSec: 0.60,
      quickHookDmg: 16,
      haymakerDmg: 24,
      bruiserHp: 160,
      bruiserCount: 1,
      bossActive: true,
      bossScratchHitDmg: [10, 12, 18],
      bossBassDropDmg: 26,
      bossCounterRiposteDmg: 26,
      bossBassDropReboundDmg: 28
    }
  }
};

let reducedMotionEnabled = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__kronosReducedMotion = reducedMotionEnabled;

// ============================================================================
// 1. TABLE-DRIVEN FIGHTING FOLEY SYNTH + LYRIA 3.5 AUDIO ENGINE
// ============================================================================
class KronosAudioEngine {
  constructor() {
    this.ctx = null;
    this.userGestureUnlocked = false;
    this.musicBus = null;
    this.musicFilter = null;
    this.sidechainDucker = null;
    this.sfxBus = null;
    this.masterCompressor = null;
    this.masterGain = null;
    this.analyser = null;
    this.freqData = new Uint8Array(64);

    this.isPlaying = false;
    this.isMuted = false;
    this.volume = 0.88;
    this.activeTrackKey = 'flow';
    this._customObjectUrl = null;
    this.customChart = null;

    // Zero cold-load audio fetches (eliminates net::ERR_ABORTED on page boot):
    // Create empty preload="none" audio elements and attach src lazily ONLY on user Play/Select!
    this.trackUrls = {
      'flow': './assets/kronos-flow.mp3?v=8',
      'inst-1': './assets/kronos-lyria-inst-1.mp3?v=8',
      'inst-2': './assets/kronos-lyria-inst-2.mp3?v=8'
    };
    this.tracks = {
      'flow': new Audio(),
      'inst-1': new Audio(),
      'inst-2': new Audio()
    };
    this._trackLoaded = { 'flow': false, 'inst-1': false, 'inst-2': false };

    Object.values(this.tracks).forEach((el) => {
      el.loop = true;
      el.preload = 'none';
      el.crossOrigin = 'anonymous';
    });

    this.trackGains = {};
    this.foleyBuffers = {};
    this.noiseBuffers = {};
    this.shaperCurves = {};
    this.activeVoiceCount = 0;
    this.activeNodeCount = 0;
    this.activeSourceCount = 0;
    this.activeVoices = [];
    this.MAX_POLYPHONY = 24;
    this.MAX_CATEGORY_VOICES = { ...MAX_CATEGORY_VOICES };
    this.lastDuck = null;
    this._activeDuckTargetGain = 1.0;
    this._activeDuckEndTime = 0;
    this._activeConcCutoff = 20000;
    this._activeConcEndTime = 0;
    this.sfxCarveFilter = null;
    this.sfxLimiter = null;
    this.masterLimiter = null;

    let savedCalib = 0;
    try {
      const raw = typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem('kronos_audio_calibration_sec')
        : null;
      if (raw !== null) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) savedCalib = Math.max(-0.25, Math.min(0.25, parsed));
      }
    } catch (e) {}
    this.calibrationOffsetSec = savedCalib;
    this._tapCalibSamples = [];
  }

  getActiveChart() {
    if (this.activeTrackKey === 'custom' && this.customChart) {
      return this.customChart;
    }
    return KRONOS_TRACK_CHARTS[this.activeTrackKey] || KRONOS_TRACK_CHARTS.flow;
  }

  initAudioGraph() {
    this.userGestureUnlocked = true;
    this.initContext();
  }

  initContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.initFoleyBufferPool();
    this.initNoiseBuffers();
    this.initShaperCurves();

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.72;

    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 20000;
    this.musicFilter.Q.value = 0.707;

    this.sidechainDucker = this.ctx.createGain();
    this.sidechainDucker.gain.value = 1.0;

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.68;

    this.sfxCarveFilter = this.ctx.createBiquadFilter();
    this.sfxCarveFilter.type = 'peaking';
    this.sfxCarveFilter.frequency.value = 2100;
    this.sfxCarveFilter.Q.value = 1.1;
    this.sfxCarveFilter.gain.value = -3.5;

    this.sfxLimiter = this.ctx.createWaveShaper();
    this.sfxLimiter.curve = this.shaperCurves.softClip;
    this.sfxLimiter.oversample = '2x';

    this.masterCompressor = this.ctx.createDynamicsCompressor();
    this.masterCompressor.threshold.setValueAtTime(-8.0, this.ctx.currentTime);
    this.masterCompressor.knee.setValueAtTime(8.0, this.ctx.currentTime);
    this.masterCompressor.ratio.setValueAtTime(12.0, this.ctx.currentTime);
    this.masterCompressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
    this.masterCompressor.release.setValueAtTime(0.120, this.ctx.currentTime);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0.0 : this.volume;

    this.masterLimiter = this.ctx.createWaveShaper();
    this.masterLimiter.curve = this.shaperCurves.softClip;
    this.masterLimiter.oversample = '2x';

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.76;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.musicBus.connect(this.musicFilter);
    this.musicFilter.connect(this.sidechainDucker);
    this.sidechainDucker.connect(this.masterCompressor);

    this.sfxBus.connect(this.sfxCarveFilter);
    this.sfxCarveFilter.connect(this.sfxLimiter);
    this.sfxLimiter.connect(this.masterCompressor);

    this.masterCompressor.connect(this.masterGain);
    this.masterGain.connect(this.masterLimiter);
    this.masterLimiter.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    Object.entries(this.tracks).forEach(([key, el]) => {
      try {
        const src = this.ctx.createMediaElementSource(el);
        const g = this.ctx.createGain();
        g.gain.value = key === this.activeTrackKey ? 0.96 : 0.0;
        src.connect(g);
        g.connect(this.musicBus);
        this.trackGains[key] = g;
      } catch (e) {}
    });
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val)));
    if (this.volume > 0 && this.isMuted) {
      this.isMuted = false;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    return this.isMuted;
  }

  initFoleyBufferPool() {
    if (this.foleyBuffers && this.foleyBuffers.gloveSnap) return;
    const sr = this.ctx.sampleRate;

    const snapLen = Math.floor(sr * 0.080);
    const snapBuf = this.ctx.createBuffer(1, snapLen, sr);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      const t = i / sr;
      const crack = (Math.random() * 2 - 1) * Math.exp(-t / 0.005);
      const leather = Math.sin(2 * Math.PI * 1850 * t) * Math.exp(-t / 0.016);
      snapData[i] = 0.65 * crack + 0.35 * leather;
    }

    const whooshLen = Math.floor(sr * 0.280);
    const whooshBuf = this.ctx.createBuffer(1, whooshLen, sr);
    const whooshData = whooshBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < whooshLen; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.05;
      const env = Math.pow(t / 0.075, 1.3) * Math.exp(-Math.pow((t - 0.075) / 0.115, 2));
      whooshData[i] = pink * env;
    }

    const thudLen = Math.floor(sr * 0.160);
    const thudBuf = this.ctx.createBuffer(1, thudLen, sr);
    const thudData = thudBuf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < thudLen; i++) {
      const t = i / sr;
      const instFreq = 98 + (155 - 98) * Math.exp(-t / 0.040);
      phase += (2 * Math.PI * instFreq) / sr;
      const tone = Math.sin(phase) * Math.exp(-t / 0.055);
      const grit = (Math.random() * 2 - 1) * Math.exp(-t / 0.035) * 0.22;
      thudData[i] = Math.tanh(1.6 * (tone + grit));
    }

    const subLen = Math.floor(sr * 0.220);
    const subBuf = this.ctx.createBuffer(1, subLen, sr);
    const subData = subBuf.getChannelData(0);
    let subPhase = 0;
    for (let i = 0; i < subLen; i++) {
      const t = i / sr;
      const instFreq = 49.0 + (65.4 - 49.0) * Math.exp(-t / 0.045);
      subPhase += (2 * Math.PI * instFreq) / sr;
      const env = Math.pow(Math.max(0, 1.0 - t / 0.220), 1.2) * Math.exp(-t / 0.090);
      subData[i] = Math.sin(subPhase) * env;
    }

    const airLen = Math.floor(sr * 0.040);
    const airBuf = this.ctx.createBuffer(1, airLen, sr);
    const airData = airBuf.getChannelData(0);
    for (let i = 0; i < airLen; i++) {
      const t = i / sr;
      airData[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.007);
    }

    this.foleyBuffers = {
      gloveSnap: snapBuf,
      leatherSnap: snapBuf,
      clothWhoosh: whooshBuf,
      bodyThud: thudBuf,
      subPunch: subBuf,
      transientAir: airBuf
    };
  }

  initNoiseBuffers() {
    this.initFoleyBufferPool();
    if (this.noiseBuffers && this.noiseBuffers.crack) return;
    const sr = this.ctx.sampleRate;

    const crackLen = Math.floor(sr * 0.15);
    const crackBuf = this.ctx.createBuffer(1, crackLen, sr);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.018));
    }

    const whooshLen = Math.floor(sr * 0.35);
    const whooshBuf = this.ctx.createBuffer(1, whooshLen, sr);
    const whooshData = whooshBuf.getChannelData(0);
    for (let i = 0; i < whooshLen; i++) {
      whooshData[i] = (Math.random() * 2 - 1) * Math.sin((i / whooshLen) * Math.PI);
    }

    const whiteLen = Math.floor(sr * 2.0);
    const whiteBuf = this.ctx.createBuffer(1, whiteLen, sr);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    const crowdLen = Math.floor(sr * 1.5);
    const crowdBuf = this.ctx.createBuffer(2, crowdLen, sr);
    const crowdL = crowdBuf.getChannelData(0);
    const crowdR = crowdBuf.getChannelData(1);
    for (let i = 0; i < crowdLen; i++) {
      const env = Math.sin((i / crowdLen) * Math.PI);
      crowdL[i] = (Math.random() * 2 - 1) * env;
      crowdR[i] = (Math.random() * 2 - 1) * env;
    }

    this.noiseBuffers = {
      crack: crackBuf,
      short: crackBuf,
      whoosh: this.foleyBuffers ? this.foleyBuffers.clothWhoosh : whooshBuf,
      med: whooshBuf,
      white: whiteBuf,
      crowd: crowdBuf,
      long: crowdBuf
    };
  }

  initShaperCurves() {
    if (this.shaperCurves && this.shaperCurves.softClip) return;
    const n = 1024;
    const soft = new Float32Array(n);
    const over = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      soft[i] = (x * (1 + 0.5 * Math.abs(x))) / (1 + Math.abs(x));
      over[i] = Math.tanh(3.2 * x);
    }
    this.shaperCurves = { softClip: soft, overdrive: over };
  }

  registerVoiceCleanup(nodes, durationSec, voiceMeta = null) {
    if (!nodes) return;
    if (!Array.isArray(nodes)) nodes = [nodes];
    const validNodes = nodes.filter(Boolean);
    if (validNodes.length === 0) return;
    const sources = validNodes.filter((n) => 'onended' in n || typeof n.stop === 'function');

    this.activeVoiceCount = (this.activeVoiceCount || 0) + 1;
    this.activeNodeCount = (this.activeNodeCount || 0) + validNodes.length;
    this.activeSourceCount = (this.activeSourceCount || 0) + sources.length;

    let cleaned = false;
    let timerId = null;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      this.activeVoiceCount = Math.max(0, (this.activeVoiceCount || 0) - 1);
      this.activeNodeCount = Math.max(0, (this.activeNodeCount || 0) - validNodes.length);
      this.activeSourceCount = Math.max(0, (this.activeSourceCount || 0) - sources.length);

      if (voiceMeta && this.activeVoices) {
        const idx = this.activeVoices.indexOf(voiceMeta);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
      }

      validNodes.forEach((node) => {
        try { if (typeof node.stop === 'function') node.stop(); } catch (e) {}
        try { if (typeof node.disconnect === 'function') node.disconnect(); } catch (e) {}
      });
    };

    if (sources.length > 0) {
      let endedCount = 0;
      sources.forEach((src) => {
        src.onended = () => {
          endedCount++;
          if (endedCount >= sources.length) cleanup();
        };
      });
    }

    const timeoutMs = Math.max(20, Math.ceil(((Number(durationSec) || 0.1) + 0.08) * 1000));
    timerId = setTimeout(cleanup, timeoutMs);

    if (voiceMeta) {
      voiceMeta.immediateDispose = cleanup;
      voiceMeta.forceStop = (immediate = false) => {
        if (cleaned) return;
        const curTime = this.ctx ? this.ctx.currentTime : 0;
        validNodes.forEach((node) => {
          if (node instanceof GainNode && node !== this.sfxBus && node !== this.musicBus && node !== this.masterGain && node !== this.sidechainDucker) {
            try {
              node.gain.cancelScheduledValues(curTime);
              node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), curTime);
              node.gain.exponentialRampToValueAtTime(0.0001, curTime + 0.010);
            } catch (e) {}
          }
        });
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        if (immediate || (this.activeVoices && this.activeVoices.length >= (this.MAX_POLYPHONY || 24))) {
          cleanup();
        } else {
          timerId = setTimeout(cleanup, 12);
        }
      };
      if (!this.activeVoices) this.activeVoices = [];
      this.activeVoices.push(voiceMeta);
    }
  }

  duckMusic(amountDb = -8, durationSec = 0.32) {
    if (!this.ctx || !this.sidechainDucker) return;
    const now = this.ctx.currentTime;
    const targetGain = Math.max(0.0001, Math.pow(10, amountDb / 20));
    const newEndTime = now + durationSec;
    const duckNode = this.sidechainDucker;

    this.lastDuck = { amountDb, targetGain, durationSec, startTime: now };

    if (!this._activeDuckEndTime || now >= this._activeDuckEndTime) {
      this._activeDuckTargetGain = 1.0;
      this._activeDuckEndTime = 0;
    }

    if (targetGain <= this._activeDuckTargetGain) {
      this._activeDuckTargetGain = targetGain;
      this._activeDuckEndTime = Math.max(this._activeDuckEndTime, newEndTime);
      duckNode.gain.cancelScheduledValues(now);
      duckNode.gain.setValueAtTime(duckNode.gain.value, now);
      const attackTime = 0.012;
      duckNode.gain.linearRampToValueAtTime(targetGain, now + attackTime);
      const holdTime = Math.max(0.02, (this._activeDuckEndTime - now) * 0.35);
      duckNode.gain.setValueAtTime(targetGain, now + attackTime + holdTime);
      duckNode.gain.linearRampToValueAtTime(1.0, this._activeDuckEndTime);
      duckNode.gain.setValueAtTime(1.0, this._activeDuckEndTime);
    } else if (newEndTime > this._activeDuckEndTime) {
      this._activeDuckEndTime = newEndTime;
      duckNode.gain.cancelScheduledValues(now + 0.012);
      const holdTime = Math.max(0.02, (this._activeDuckEndTime - now) * 0.35);
      duckNode.gain.setValueAtTime(this._activeDuckTargetGain, now + 0.012 + holdTime);
      duckNode.gain.linearRampToValueAtTime(1.0, this._activeDuckEndTime);
      duckNode.gain.setValueAtTime(1.0, this._activeDuckEndTime);
    }
  }

  triggerConcussion(cutoffFreq = 450, durationSec = 0.40) {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const filterFreq = this.musicFilter.frequency;
    const safeCutoff = Math.max(20, cutoffFreq);
    const newEndTime = now + durationSec;

    if (!this._activeConcEndTime || now >= this._activeConcEndTime) {
      this._activeConcCutoff = 20000;
      this._activeConcEndTime = 0;
    }

    if (safeCutoff <= this._activeConcCutoff) {
      this._activeConcCutoff = safeCutoff;
      this._activeConcEndTime = Math.max(this._activeConcEndTime, newEndTime);
      filterFreq.cancelScheduledValues(now);
      filterFreq.setValueAtTime(Math.max(20, filterFreq.value), now);
      filterFreq.exponentialRampToValueAtTime(safeCutoff, now + 0.015);
      const holdTime = Math.min(0.12, (this._activeConcEndTime - now) * 0.30);
      filterFreq.setValueAtTime(safeCutoff, now + 0.015 + holdTime);
      filterFreq.exponentialRampToValueAtTime(20000, this._activeConcEndTime);
      filterFreq.setValueAtTime(20000, this._activeConcEndTime);
    } else if (newEndTime > this._activeConcEndTime) {
      this._activeConcEndTime = newEndTime;
      filterFreq.cancelScheduledValues(now + 0.015);
      const holdTime = Math.min(0.12, (this._activeConcEndTime - now) * 0.30);
      filterFreq.setValueAtTime(this._activeConcCutoff, now + 0.015 + holdTime);
      filterFreq.exponentialRampToValueAtTime(20000, this._activeConcEndTime);
      filterFreq.setValueAtTime(20000, this._activeConcEndTime);
    }
  }

  async toggle() {
    this.userGestureUnlocked = true;
    this.initContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.isPlaying) {
      this.pause();
      return false;
    }
    return await this.play();
  }

  ensureTrackSrc(key) {
    const k = key === 'custom' ? 'flow' : key;
    const el = this.tracks[k];
    if (!el) return null;
    if (!this._trackLoaded[k] && !(k === 'flow' && this._customObjectUrl)) {
      const url = this.trackUrls[k];
      if (url) {
        el.preload = 'auto';
        el.src = url;
        this._trackLoaded[k] = true;
      }
    }
    return el;
  }

  async play() {
    this.userGestureUnlocked = true;
    this.initContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const trackKey = this.activeTrackKey === 'custom' ? 'flow' : this.activeTrackKey;
    const activeEl = this.ensureTrackSrc(trackKey);
    if (!activeEl) {
      this.isPlaying = false;
      return false;
    }
    try {
      const playPromise = activeEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      this.isPlaying = !activeEl.paused;
      this.updateGains();
      return this.isPlaying;
    } catch (err) {
      this.isPlaying = false;
      return false;
    }
  }

  pause() {
    this.isPlaying = false;
    Object.values(this.tracks).forEach((el) => el.pause());
  }

  async restart(autoPlay = false) {
    const shouldPlay = Boolean(autoPlay || this.isPlaying);
    Object.values(this.tracks).forEach((el) => {
      try {
        el.currentTime = 0;
      } catch (e) {}
    });
    if (shouldPlay && this.userGestureUnlocked) {
      return await this.play();
    }
    return this.isPlaying;
  }

  async selectTrack(key) {
    this.userGestureUnlocked = true;
    this.initContext();
    const prevKey = this.activeTrackKey === 'custom' ? 'flow' : this.activeTrackKey;
    const prevEl = this.tracks[prevKey];
    const nextEl = this.ensureTrackSrc(key);
    if (!nextEl) return false;

    if (key === 'flow' && this._customObjectUrl) {
      URL.revokeObjectURL(this._customObjectUrl);
      this._customObjectUrl = null;
      this.customChart = null;
      this.tracks.flow.src = this.trackUrls.flow;
      this._trackLoaded.flow = true;
    }

    const chart = KRONOS_TRACK_CHARTS[key] || KRONOS_TRACK_CHARTS.flow;
    const currentPos = prevEl ? prevEl.currentTime : 0;
    this.activeTrackKey = key;
    try {
      nextEl.currentTime = currentPos % (nextEl.duration || chart.loopDuration || KRONOS_LOOP_DURATION);
    } catch (e) {}

    if (this.isPlaying) {
      Object.entries(this.tracks).forEach(([k, el]) => {
        if (k !== key) el.pause();
      });
      try {
        await nextEl.play();
        this.isPlaying = !nextEl.paused;
      } catch (e) {
        this.isPlaying = false;
      }
    }
    this.updateGains();
    return this.isPlaying;
  }

  async loadCustomFile(file) {
    if (!file) return null;
    this.userGestureUnlocked = true;
    this.initContext();

    if (this._customObjectUrl) {
      URL.revokeObjectURL(this._customObjectUrl);
      this._customObjectUrl = null;
    }

    let estimated = { bpm: 92, firstBeatOffset: 0.15, duration: 101.6 };
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
      const est = estimateBpmFromAudioBuffer(decoded);
      estimated = {
        bpm: est.bpm || 92,
        firstBeatOffset: est.firstBeatOffset || 0.12,
        duration: decoded.duration || 100.0
      };
    } catch (e) {
      // Fallback if decoding fails
    }

    const url = URL.createObjectURL(file);
    this._customObjectUrl = url;
    this.tracks.flow.src = url;
    this.activeTrackKey = 'custom';
    this.customChart = buildCustomTrackChart(file.name, estimated.bpm, estimated.firstBeatOffset, estimated.duration);

    if (this.isPlaying) {
      try {
        await this.tracks.flow.play();
        this.isPlaying = !this.tracks.flow.paused;
      } catch (e) {
        this.isPlaying = false;
      }
    }
    this.updateGains();
    return this.customChart;
  }

  updateGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const activeMediaKey = this.activeTrackKey === 'custom' ? 'flow' : this.activeTrackKey;
    Object.entries(this.trackGains).forEach(([key, g]) => {
      g.gain.setTargetAtTime(key === activeMediaKey ? 0.96 : 0.0, now, 0.03);
    });
  }

  getOutputLatencySec() {
    const ctxLat = this.ctx ? ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)) : 0;
    return ctxLat + (this.calibrationOffsetSec || 0);
  }

  setCalibrationOffsetSec(offsetSec) {
    const clamped = Math.max(-0.25, Math.min(0.25, Number(offsetSec) || 0));
    this.calibrationOffsetSec = clamped;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('kronos_audio_calibration_sec', String(clamped));
      }
    } catch (e) {}
    return this.calibrationOffsetSec;
  }

  tapCalibrate() {
    const activeMediaKey = this.activeTrackKey === 'custom' ? 'flow' : this.activeTrackKey;
    const activeEl = this.tracks[activeMediaKey];
    if (!this.isPlaying || !activeEl || activeEl.paused) return this.calibrationOffsetSec;
    const chart = this.getActiveChart();
    const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
    const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
    const ctxLat = this.ctx ? ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)) : 0;
    const uncalibratedSongTime = Math.max(0, activeEl.currentTime - ctxLat);
    const beatFloat = (uncalibratedSongTime - firstOffset) / beatSec;
    const nearestBeat = Math.round(beatFloat);
    const residualSec = (beatFloat - nearestBeat) * beatSec;
    this._tapCalibSamples.push(residualSec);
    if (this._tapCalibSamples.length > 8) this._tapCalibSamples.shift();
    const avgOffset = this._tapCalibSamples.reduce((a, b) => a + b, 0) / this._tapCalibSamples.length;
    return this.setCalibrationOffsetSec(avgOffset);
  }

  getSongTime() {
    if (IS_DEBUG_MODE && typeof gameState !== 'undefined') {
      if (gameState._debugMusicPlaying) {
        return Number(gameState._debugSongTime) || 0;
      }
      if (typeof gameState.songTime === 'number') {
        return gameState.songTime;
      }
    }
    const activeMediaKey = this.activeTrackKey === 'custom' ? 'flow' : this.activeTrackKey;
    const activeEl = this.tracks[activeMediaKey];
    if (this.isPlaying && activeEl && !activeEl.paused) {
      return Math.max(0, activeEl.currentTime - this.getOutputLatencySec());
    }
    return null;
  }

  getBassEnergy() {
    if (!this.analyser || !this.isPlaying) {
      return 0.0;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    for (let i = 0; i < 8; i++) sum += this.freqData[i];
    return sum / (8 * 255);
  }

  calculateSpatialPan(sourcePos) {
    if (!sourcePos) return 0.0;
    const cam = camera;
    if (!cam || !cam.matrixWorldInverse) return 0.0;

    let wx = 0, wy = 0, wz = 0;
    if (typeof sourcePos === 'number') {
      return Math.max(-0.92, Math.min(0.92, sourcePos));
    } else if (sourcePos.isVector3 || (typeof sourcePos.x === 'number' && typeof sourcePos.y === 'number' && typeof sourcePos.z === 'number')) {
      wx = sourcePos.x; wy = sourcePos.y; wz = sourcePos.z;
    } else if (sourcePos.rig && sourcePos.rig.root && sourcePos.rig.root.position) {
      wx = sourcePos.rig.root.position.x; wy = sourcePos.rig.root.position.y; wz = sourcePos.rig.root.position.z;
    } else {
      return 0.0;
    }

    const e = cam.matrixWorldInverse.elements;
    const xCam = e[0] * wx + e[4] * wy + e[8] * wz + e[12];
    const zCam = e[2] * wx + e[6] * wy + e[10] * wz + e[14];
    const horizDist = Math.sqrt(xCam * xCam + zCam * zCam);
    if (horizDist < 0.0001) return 0.0;
    return Math.max(-0.92, Math.min(0.92, xCam / horizDist));
  }

  _enforcePolyphony(action, categoryLimit) {
    if (!this.activeVoices) this.activeVoices = [];
    if (categoryLimit) {
      const catVoices = this.activeVoices.filter((v) => v.action === action);
      while (catVoices.length >= categoryLimit) {
        catVoices.sort((a, b) => a.startTime - b.startTime);
        const oldest = catVoices.shift();
        if (oldest) {
          if (typeof oldest.immediateDispose === 'function') oldest.immediateDispose();
          else if (typeof oldest.forceStop === 'function') oldest.forceStop(true);
          const idx = this.activeVoices.indexOf(oldest);
          if (idx !== -1) this.activeVoices.splice(idx, 1);
        } else break;
      }
    }
    const maxPoly = this.MAX_POLYPHONY || 24;
    while (this.activeVoices.length >= maxPoly || this.activeVoiceCount >= maxPoly) {
      this.activeVoices.sort((a, b) => (a.priority - b.priority) || (a.startTime - b.startTime));
      const toSteal = this.activeVoices[0];
      if (toSteal) {
        if (typeof toSteal.immediateDispose === 'function') toSteal.immediateDispose();
        else if (typeof toSteal.forceStop === 'function') toSteal.forceStop(true);
        const idx = this.activeVoices.indexOf(toSteal);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
      } else break;
    }
  }

  triggerCrowdHype(type = 'combo-4', options = {}) {
    if (!this.ctx && !this.userGestureUnlocked) return false;
    this.initContext();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    if (!options.force && this._lastCrowdTime && (now - this._lastCrowdTime < 0.16)) return false;
    this._lastCrowdTime = now;

    this._enforcePolyphony('crowd-swell', this.MAX_CATEGORY_VOICES['crowd-swell'] || 2);
    const { dur } = synthesizeCrowdHypeSwell(this, type, options, now);

    if (typeof gameState !== 'undefined' && gameState) {
      gameState.crowdHypeTimer = Math.max(gameState.crowdHypeTimer || 0, dur);
    }
    return true;
  }

  playCombatSfx(action, grade = 'PERFECT', spatialSource = null, scheduledStartTime = null) {
    if (!this.ctx && !this.userGestureUnlocked) return;
    this.initContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = scheduledStartTime !== null && scheduledStartTime !== undefined
      ? Math.max(this.ctx.currentTime, scheduledStartTime)
      : this.ctx.currentTime;
    this._enforcePolyphony(action, this.MAX_CATEGORY_VOICES ? this.MAX_CATEGORY_VOICES[action] : null);
    synthesizeCombatSfxVoice(this, action, grade, spatialSource, now);
  }

  scheduleBossTelegraphCue(pattern = 'bass_drop', beatSec = KRONOS_BEAT_SEC, windupDur = KRONOS_BEAT_SEC, spatialSource = null) {
    return scheduleBossTelegraphSfx(this, pattern, beatSec, windupDur, spatialSource);
  }
}

const audioEngine = new KronosAudioEngine();
clockBindAudioEngine(audioEngine);
_bootTiming.afterAudio = performance.now();

// ============================================================================
// 2. THREE.JS SCENE, CALIBRATED CAMERA FRAMING & CEL-SHADED LIGHTING
// ============================================================================
const stageContainer = document.getElementById('three-stage');
const renderer = new THREE.WebGLRenderer({
  antialias: !IS_LOW_TIER,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: IS_DEBUG_MODE
});
const _initW = Math.max(1, window.innerWidth || 1280);
const _initH = Math.max(1, window.innerHeight || 800);
const IS_COARSE_POINTER = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
renderer.setPixelRatio(IS_LOW_TIER ? 1 : getRecommendedPixelRatio('balanced'));
renderer.setSize(_initW, _initH);
renderer.shadowMap.enabled = !IS_LOW_TIER;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stageContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x091024);
scene.fog = new THREE.FogExp2(0x0c1328, 0.0086);

// Dynamic Procedural Cyberpunk Mega-Arena PMREM Environment Map (re-baked smoothly per Atmosphere preset!)
let _kronosEnvRT = null;
function rebuildKronosEnvironment(moodCfg = null) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    const topCol = new THREE.Color(moodCfg?.envZenith ?? 0x060b1c);
    const horCol = new THREE.Color(moodCfg?.envHorizon ?? 0x281c44);
    const keyCol = new THREE.Color(moodCfg?.envWarm ?? 0xffc858);
    const coolCol = new THREE.Color(moodCfg?.envCool ?? 0x28e5ff);
    const magCol = new THREE.Color(moodCfg?.envAccent ?? 0xff2a85);

    const envDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: topCol },
        uHor: { value: horCol },
        uKey: { value: keyCol },
        uCool: { value: coolCol },
        uMag: { value: magCol }
      },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uTop;
        uniform vec3 uHor;
        uniform vec3 uKey;
        uniform vec3 uCool;
        uniform vec3 uMag;
        varying vec3 vD;
        void main() {
          vec3 d = normalize(vD);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHor, uTop, pow(h, 0.52));
          float stageGold = pow(max(dot(d, normalize(vec3(0.20, 0.34, -0.92))), 0.0), 7.0);
          float cyanLeft = pow(max(dot(d, normalize(vec3(-0.78, 0.36, -0.50))), 0.0), 9.0);
          float goldRight = pow(max(dot(d, normalize(vec3(0.76, 0.32, -0.55))), 0.0), 9.0);
          float magentaBack = pow(max(dot(d, normalize(vec3(0.35, 0.48, 0.80))), 0.0), 12.0);
          float topKey = pow(max(dot(d, normalize(vec3(-0.22, 0.88, 0.42))), 0.0), 10.0);
          sky += uKey * stageGold * 2.4;
          sky += uCool * cyanLeft * 2.1;
          sky += uKey * goldRight * 1.9;
          sky += uMag * magentaBack * 1.2;
          sky += vec3(1.5, 1.5, 1.65) * topKey * 0.9;
          vec3 ground = mix(uHor * 0.28, vec3(0.02, 0.025, 0.042), clamp(-d.y * 2.0, 0.0, 1.0));
          vec3 outCol = clamp(mix(ground, sky, smoothstep(-0.08, 0.08, d.y)), vec3(0.0), vec3(12.0));
          gl_FragColor = vec4(outCol, 1.0);
        }
      `
    });
    const sphereGeo = new THREE.SphereGeometry(20, 24, 16);
    envScene.add(new THREE.Mesh(sphereGeo, envDomeMat));
    const nextRT = pmrem.fromScene(envScene, 0.032);
    scene.environment = nextRT.texture;
    if (_kronosEnvRT) _kronosEnvRT.dispose();
    _kronosEnvRT = nextRT;
    sphereGeo.dispose();
    envDomeMat.dispose();
    pmrem.dispose();
  } catch (err) {
    console.warn('[kronos] PMREM environment fallback:', err);
  }
}
rebuildKronosEnvironment();

const CAMERA_PRESETS = {
  orbit: {
    pos: new THREE.Vector3(-9.2, 9.8, 10.2),
    lookAt: new THREE.Vector3(0.0, 1.0, -0.5)
  },
  action: {
    pos: new THREE.Vector3(-0.65, 1.95, 5.15),
    lookAt: new THREE.Vector3(0.15, 1.45, -2.5)
  },
  booth: {
    pos: new THREE.Vector3(0.5, 3.1, -2.85),
    lookAt: new THREE.Vector3(0.0, 1.1, 3.5)
  },
  south: {
    pos: new THREE.Vector3(0.0, 2.4, 7.6),
    lookAt: new THREE.Vector3(0.0, 1.4, 0.0)
  }
};

const cameraJuice = {
  trauma: 0.0,
  fovDip: 0.0,
  baseFovDip: 0.0,
  baseDutchRoll: 0.0,
  dutchRoll: 0.0,
  punchTime: 0,
  shakeOffset: new THREE.Vector3(),
  decaySpeed: 8.5
};

const camera = new THREE.PerspectiveCamera(45, _initW / _initH, 0.25, 380);
camera.position.copy(CAMERA_PRESETS.orbit.pos);
camera.lookAt(CAMERA_PRESETS.orbit.lookAt);

const cameraState = {
  mode: 'orbit',
  currentPos: CAMERA_PRESETS.orbit.pos.clone(),
  currentLookAt: CAMERA_PRESETS.orbit.lookAt.clone(),
  targetPos: CAMERA_PRESETS.orbit.pos.clone(),
  targetLookAt: CAMERA_PRESETS.orbit.lookAt.clone(),
  orbitCenter: new THREE.Vector3(0.0, 1.35, 0.5),
  isDragging: false,
  prevPointer: { x: 0, y: 0 },
  spherical: new THREE.Spherical()
};

function setCameraPreset(mode, snap = false) {
  if (!CAMERA_PRESETS[mode]) return;
  cameraState.mode = mode;
  cameraState.targetPos.copy(CAMERA_PRESETS[mode].pos);
  cameraState.targetLookAt.copy(CAMERA_PRESETS[mode].lookAt);
  if (snap) {
    cameraState.currentPos.copy(cameraState.targetPos);
    cameraState.currentLookAt.copy(cameraState.targetLookAt);
  }
  document.querySelectorAll('.cam-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.mode === mode);
  });
}

function resetCameraToOrbit() {
  setCameraPreset('orbit');
}

let postProcessing = null;
const _rendererSizeVec = new THREE.Vector2();
renderer.getSize(_rendererSizeVec);
let _lastCanvasW = Math.max(1, Math.floor(_rendererSizeVec.x || _initW));
let _lastCanvasH = Math.max(1, Math.floor(_rendererSizeVec.y || _initH));
try {
  postProcessing = initPostProcessing(
    renderer,
    scene,
    camera,
    _lastCanvasW,
    _lastCanvasH,
    { isLowTier: IS_LOW_TIER }
  );
  if (postProcessing && postProcessing.onResize) {
    postProcessing.onResize(_lastCanvasW, _lastCanvasH);
  }
} catch (err) {
  postProcessing = null;
}
camera.layers.enable(0);
camera.layers.enable(1);

// Lights — Balanced for PBR Mega-Club Architecture + Crisp Key & Cool/Gold Rim on Skinned Fighters
const hemiLight = new THREE.HemisphereLight(0x3a5282, 0x262230, 0.95);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xcbd9f6, 0.36);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xf6f8ff, 2.05);
keyLight.position.set(-5.0, 14.0, 9.0);
keyLight.castShadow = !IS_LOW_TIER;
keyLight.shadow.mapSize.set(IS_LOW_TIER ? 1024 : 2048, IS_LOW_TIER ? 1024 : 2048);
keyLight.shadow.camera.left = -22.0;
keyLight.shadow.camera.right = 22.0;
keyLight.shadow.camera.top = 22.0;
keyLight.shadow.camera.bottom = -22.0;
keyLight.shadow.camera.near = 2.0;
keyLight.shadow.camera.far = 52.0;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.035;
keyLight.shadow.camera.updateProjectionMatrix();
scene.add(keyLight);

// Cool electric-cyan rim sculpting left silhouettes of Challenger, Bruisers, and DJ Kronos
const characterRimLight = new THREE.DirectionalLight(0x52ecff, 1.85);
characterRimLight.position.set(-4.5, 4.8, -7.2);
characterRimLight.castShadow = false;
scene.add(characterRimLight);

// Warm festival-gold rim sculpting right silhouettes so skinned fighters pop off dark club concrete
const characterGoldRimLight = new THREE.DirectionalLight(0xffcf56, 1.55);
characterGoldRimLight.position.set(5.5, 5.2, -6.2);
characterGoldRimLight.castShadow = false;
scene.add(characterGoldRimLight);

// Focused warm hero wash over DJ Kronos & the sculpted Blender DJ Booth decks
const djBoothHeroLight = new THREE.PointLight(0xfff0d4, 2.6, 10.5);
djBoothHeroLight.position.set(2.15, 3.65, -3.95);
djBoothHeroLight.castShadow = false;
scene.add(djBoothHeroLight);

// Perimeter bounce/streetlamp illumination — calibrated for deep midnight wet-mirror cyberpunk chiaroscuro (zero muddy beige wash!)
const westBounceLight = new THREE.PointLight(0xff9c38, 0.85, 14.0);
westBounceLight.position.set(-9.2, 3.8, -2.2);
scene.add(westBounceLight);

const westSconceLight = new THREE.PointLight(0xffd258, 0.48, 9.0);
westSconceLight.position.set(-7.6, 3.6, 0.5);
scene.add(westSconceLight);

const eastBounceLight = new THREE.PointLight(0xffa438, 0.62, 12.0);
eastBounceLight.position.set(8.8, 3.2, -1.0);
scene.add(eastBounceLight);

const bodegaFrontLight = new THREE.PointLight(0xffa438, 0.62, 12.0);
bodegaFrontLight.position.set(9.2, 3.2, 2.2);
scene.add(bodegaFrontLight);

const neonCyanLight = new THREE.PointLight(0x24e5ff, 2.35, 16.0);
neonCyanLight.position.set(9.0, 5.2, 2.0);
scene.add(neonCyanLight);

const neonMagentaLight = new THREE.PointLight(0xff2a85, 2.35, 16.0);
neonMagentaLight.position.set(9.0, 6.5, 2.0);
scene.add(neonMagentaLight);

const streetlampLights = [
  [-6.5, 4.2, -4.6],
  [7.4,  4.2, -3.6],
  [-6.6, 4.2,  5.8],
  [6.6,  4.2,  5.8]
].map(([lx, ly, lz]) => {
  const pLight = new THREE.PointLight(0xffc44d, 0.46, 8.0);
  pLight.position.set(lx, ly, lz);
  scene.add(pLight);
  return pLight;
});

const stageMagentaLight = new THREE.PointLight(0xff3898, 1.70, 18.0);
stageMagentaLight.position.set(2.4, 5.2, -3.5);
stageMagentaLight.castShadow = false;
scene.add(stageMagentaLight);

const stageCyanLight = new THREE.PointLight(0x24e5ff, 1.50, 18.0);
stageCyanLight.position.set(-1.5, 3.8, -3.2);
stageCyanLight.castShadow = false;
scene.add(stageCyanLight);

const vanHeadlights = [-0.65, 0.65].map((vx) => {
  const headlight = new THREE.SpotLight(0xfff099, 2.5, 22.0, 0.60, 0.45, 1.2);
  headlight.position.set(vx + 1.2, 1.35, 9.8);
  headlight.target.position.set(vx * 1.5, 0.0, 3.5);
  return headlight;
});
_bootTiming.afterLights = performance.now();

// ============================================================================
// 3. FLOOR, STAGE, ENVIRONMENT & POOLED VFX
// ============================================================================
const elStartBootStatus = document.getElementById('boot-status-text') || document.getElementById('start-loader-status') || document.getElementById('start-boot-status');
const elStartLoaderFill = document.getElementById('boot-bar-fill') || document.getElementById('start-loader-fill');
const elBtnStartCypher = document.getElementById('btn-start-cypher');
const elStartOverlay = document.getElementById('start-overlay');
const elPauseOverlay = document.getElementById('pause-overlay');
const elResultsOverlay = document.getElementById('results-overlay');

function setBootProgress(msg, pct = 100) {
  if (elStartBootStatus) elStartBootStatus.textContent = msg;
  if (elStartLoaderFill) elStartLoaderFill.style.width = `${pct}%`;
  kronosLoader.setProgress(Math.min(0.98, Math.max(0.12, pct / 100)), msg);
}

setBootProgress('Building urban asphalt floor & rhythm dial…', 60);
const floorMesh = new THREE.Mesh(
  new THREE.CircleGeometry(42, 64),
  new THREE.MeshToonMaterial({
    map: createWeatheredAsphaltArenaTexture(),
    aoMap: createBakedArenaAOMapTexture(),
    aoMapIntensity: 1.0,
    lightMap: createBakedArenaLightMapTexture(),
    lightMapIntensity: 1.0
  })
);
floorMesh.material.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <aomap_fragment>',
    `
    #include <aomap_fragment>
    #ifdef USE_AOMAP
    reflectedLight.directDiffuse *= (ambientOcclusion * 0.65 + 0.35);
    #endif
    `
  );
};
floorMesh.geometry.setAttribute('uv2', floorMesh.geometry.attributes.uv.clone());
floorMesh.name = 'floorMesh';
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const floorDial = buildFloorRhythmDial(scene);
floorDial.dialGroup.position.set(-0.22, 0.025, 1.68);
_bootTiming.afterFloor = performance.now();

setBootProgress('Constructing Transforming Boombox Stage & Courtyard…');
const boomboxStage = buildBoomboxStage(scene);
const arenaEnv = buildArenaEnvironment(scene);

// ============================================================================
// 3B. CINEMA-GRADE WET-MIRROR OBSIDIAN FLOOR, MONUMENTAL BRUTALIST SKYLINE,
//     VOLUMETRIC SPOTLIGHT CONES, ATMOSPHERE PRESETS & WIREFRAME SWEEP
//     (Pure kronos.js layer — zero edits to models/ or engine/!)
// ============================================================================
const KRONOS_ATMOSPHERES = [
  {
    key: 'cyber-cypher',
    label: 'Cyber Cypher',
    shortLabel: 'CYPHER',
    bgHex: 0x091024,
    fogHex: 0x0d142b,
    fogDensity: 0.0082,
    skyZenith: 0x050919,
    skyMid: 0x16173c,
    skyHorizon: 0x3b214f,
    skyGlow: 0x24e5ff,
    skySun: 0xffb347,
    keyHex: 0xf4f8ff,
    keyInt: 2.05,
    hemiSky: 0x456098,
    hemiGnd: 0x1a1a2c,
    rimCyan: 0x3aeaff,
    rimGold: 0xffd25a,
    envZenith: 0x060b1c,
    envHorizon: 0x281c44,
    envWarm: 0xffc858,
    envCool: 0x28e5ff,
    envAccent: 0xff2a85,
    rainIntensity: 0.22,
    wetBoost: 1.0,
    exposureEV: 0.14,
    warmth: 0.02,
    saturation: 1.08,
    bloomStrength: 0.21,
    wireAccent: 0x24e5ff,
    wireSecondary: 0xffe042
  },
  {
    key: 'neon-rainstorm',
    label: 'Neon Rainstorm',
    shortLabel: 'RAIN',
    bgHex: 0x06111c,
    fogHex: 0x091b28,
    fogDensity: 0.0098,
    skyZenith: 0x030a12,
    skyMid: 0x0d2538,
    skyHorizon: 0x184359,
    skyGlow: 0x00f0ff,
    skySun: 0xff2a85,
    keyHex: 0xbfe8ff,
    keyInt: 1.85,
    hemiSky: 0x2f6686,
    hemiGnd: 0x0f1a26,
    rimCyan: 0x00f2ff,
    rimGold: 0xff4694,
    envZenith: 0x040d16,
    envHorizon: 0x12384e,
    envWarm: 0xff3b8c,
    envCool: 0x00f0ff,
    envAccent: 0x52f8ff,
    rainIntensity: 1.0,
    wetBoost: 1.32,
    exposureEV: 0.16,
    warmth: -0.09,
    saturation: 1.12,
    bloomStrength: 0.24,
    wireAccent: 0x00f0ff,
    wireSecondary: 0xff3898
  },
  {
    key: 'sunset-rooftop',
    label: 'Sunset Rooftop',
    shortLabel: 'SUNSET',
    bgHex: 0x1a122e,
    fogHex: 0x291834,
    fogDensity: 0.0072,
    skyZenith: 0x141030,
    skyMid: 0x5e254e,
    skyHorizon: 0xe86e34,
    skyGlow: 0xffc65c,
    skySun: 0xff8a3d,
    keyHex: 0xffcfa0,
    keyInt: 2.35,
    hemiSky: 0x9b5a7c,
    hemiGnd: 0x2b1c26,
    rimCyan: 0x6cd8ff,
    rimGold: 0xffaa44,
    envZenith: 0x181234,
    envHorizon: 0x82324c,
    envWarm: 0xff9f45,
    envCool: 0x62caff,
    envAccent: 0xff5a6e,
    rainIntensity: 0.08,
    wetBoost: 0.88,
    exposureEV: 0.16,
    warmth: 0.14,
    saturation: 1.10,
    bloomStrength: 0.22,
    wireAccent: 0xffb347,
    wireSecondary: 0x68e2ff
  }
];
let kronosAtmoIndex = 0;

// 1. Clean arena floor props (hide floating foreground power-cable strips, upgrade raw perimeter tan crate to steel road-case,
//    and give overhead festoon bulbs glowing emissive filament sparkle — strictly in kronos.js, zero edits to models/!)
{
  const box = new THREE.Box3();
  const sz = new THREE.Vector3();
  const ctr = new THREE.Vector3();
  const roadCaseSet = getKronosPBRSet('metal', 2, 2, true);
  const roadCaseMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    normalMap: roadCaseSet.normalMap,
    normalScale: new THREE.Vector2(0.52, 0.52),
    roughnessMap: roadCaseSet.roughnessMap,
    roughness: 0.38,
    metalness: 0.78,
    envMapIntensity: 1.45
  });
  const roadCaseTrimMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d4,
    roughness: 0.24,
    metalness: 0.94,
    envMapIntensity: 1.85
  });
  const roadCaseLatchMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f2,
    roughness: 0.16,
    metalness: 0.98,
    envMapIntensity: 2.1
  });
  const upgradedCrateParents = new Set();
  scene.children.forEach((child) => {
    if (!child || child === floorMesh || child === floorDial.dialGroup || child.name === 'perimeter_barricades_group') return;
    if (!child.isGroup) return;
    box.setFromObject(child);
    if (box.isEmpty()) return;
    box.getSize(sz);
    if (box.min.y >= -0.08 && box.max.y <= 0.20 && (sz.x > 5.0 || sz.z > 5.0)) {
      child.visible = false;
    }
  });
  scene.traverse((obj) => {
    if (!obj || !obj.isMesh || obj === floorMesh) return;
    // Restyle merged wooden cargo crates (0x826648 body / 0x624c34 batten from viaductGroup) into anodized dark steel flight road-cases!
    if (obj.material && obj.material.color && !obj.material.map) {
      const hex = obj.material.color.getHex();
      if (hex === 0x826648) {
        obj.material = roadCaseMat;
      } else if (hex === 0x624c34) {
        obj.material = roadCaseTrimMat;
      }
    }
    box.setFromObject(obj);
    if (box.isEmpty()) return;
    box.getSize(sz);
    box.getCenter(ctr);
    // Give overhead festoon string-light bulbs warm/cyan emissive filament bloom
    if (ctr.y > 4.5 && sz.x > 0.06 && sz.x < 0.42 && Math.abs(sz.x - sz.y) < 0.08 && obj.material && 'emissive' in obj.material && !obj.material.map) {
      const c = obj.material.color;
      if (c && (c.r + c.g + c.b) > 1.2) {
        obj.material.emissive.copy(c);
        obj.material.emissiveIntensity = Math.max(obj.material.emissiveIntensity || 0, 1.85);
      }
    }
  });

  // Mount brushed-aluminum edge extrusions, ball-corners & chrome butterfly latches onto both east perimeter flight road-cases
  {
    const rcRoot = new THREE.Group();
    rcRoot.name = 'KronosFlightRoadCaseHardware';
    rcRoot.position.set(10.2, 0, 1.8);
    rcRoot.rotation.y = -0.58;
    [
      { pos: [-2.8, 0.28, 1.6], size: 0.85, rotY: 0.0 },
      { pos: [-3.9, 0.0, 1.8], size: 0.72, rotY: 0.35 }
    ].forEach(({ pos, size, rotY }) => {
      const g = new THREE.Group();
      g.position.set(pos[0], pos[1] + size * 0.5, pos[2]);
      g.rotation.y = rotY;
      const h = size * 0.506;
      const cornerGeo = new THREE.BoxGeometry(0.052, size + 0.02, 0.052);
      const ballGeo = new THREE.SphereGeometry(0.042, 8, 6);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, szSign]) => {
        const cBar = new THREE.Mesh(cornerGeo, roadCaseTrimMat);
        cBar.position.set(sx * h, 0, szSign * h);
        g.add(cBar);
        [-1, 1].forEach((sy) => {
          const ball = new THREE.Mesh(ballGeo, roadCaseLatchMat);
          ball.position.set(sx * h, sy * h, szSign * h);
          g.add(ball);
        });
      });
      [-h, h, h * 0.42].forEach((ey) => {
        const xRailF = new THREE.Mesh(new THREE.BoxGeometry(size + 0.04, 0.038, 0.038), roadCaseTrimMat);
        xRailF.position.set(0, ey, h);
        const xRailB = xRailF.clone();
        xRailB.position.z = -h;
        const zRailL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, size + 0.04), roadCaseTrimMat);
        zRailL.position.set(-h, ey, 0);
        const zRailR = zRailL.clone();
        zRailR.position.x = h;
        g.add(xRailF, xRailB, zRailL, zRailR);
      });
      // Recessed chrome butterfly latches + carry handles on arena-facing faces
      const latchZGeo = new THREE.BoxGeometry(0.095, 0.125, 0.032);
      const latchXGeo = new THREE.BoxGeometry(0.032, 0.125, 0.095);
      [-0.24, 0.24].forEach((off) => {
        const lz = new THREE.Mesh(latchZGeo, roadCaseLatchMat);
        lz.position.set(off * size, h * 0.42, h + 0.012);
        const lx = new THREE.Mesh(latchXGeo, roadCaseLatchMat);
        lx.position.set(-h - 0.012, h * 0.42, off * size);
        g.add(lz, lx);
      });
      const handleX = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.065, 0.22), roadCaseLatchMat);
      handleX.position.set(-h - 0.014, -0.02, 0);
      const handleZ = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.036), roadCaseLatchMat);
      handleZ.position.set(0, -0.02, h + 0.014);
      g.add(handleX, handleZ);
      rcRoot.add(g);
    });
    scene.add(rcRoot);
  }
}

// 1b. Upgrade Boombox Stage Speakers, Bolted Carbon-Kevlar Woofers, Studio Reference Monitors, Vinyl Decks & Soft Pyro Sparks
//     (Pure kronos.js museum-grade hardware layer — zero edits to models/!)
{
    // 1. Procedural Black Pebbled Tolex Leatherette PBR texture
    const tolexC = document.createElement('canvas');
    tolexC.width = 256; tolexC.height = 256;
    const tCtx = tolexC.getContext('2d');
    tCtx.fillStyle = '#181c24';
    tCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      const px = (i * 73) % 256;
      const py = ((i * 151) + Math.floor(i / 256) * 29) % 256;
      const shade = (i % 3 === 0) ? 38 : (i % 2 === 0 ? 12 : 26);
      tCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
      tCtx.beginPath();
      tCtx.arc(px, py, 1.4 + (i % 3) * 0.55, 0, Math.PI * 2);
      tCtx.fill();
    }
    const tolexTex = new THREE.CanvasTexture(tolexC);
    tolexTex.wrapS = tolexTex.wrapT = THREE.RepeatWrapping;
    tolexTex.repeat.set(5, 5);
    tolexTex.colorSpace = THREE.SRGBColorSpace;
    const tolexBump = new THREE.CanvasTexture(tolexC);
    tolexBump.wrapS = tolexBump.wrapT = THREE.RepeatWrapping;
    tolexBump.repeat.set(5, 5);

    const speakerTolexMat = new THREE.MeshStandardMaterial({
      color: 0x161a24,
      map: tolexTex,
      bumpMap: tolexBump,
      bumpScale: 0.045,
      roughness: 0.58,
      metalness: 0.24,
      envMapIntensity: 1.25
    });

    // 2. Procedural Perforated Hexagonal Acoustic Steel Speaker Mesh Grille
    const meshC = document.createElement('canvas');
    meshC.width = 256; meshC.height = 256;
    const mCtx = meshC.getContext('2d');
    mCtx.fillStyle = '#252b38';
    mCtx.fillRect(0, 0, 256, 256);
    mCtx.fillStyle = '#07090e';
    const stepX = 12, stepY = 10;
    for (let y = 0; y < 256; y += stepY) {
      const off = ((y / stepY) % 2) * (stepX * 0.5);
      for (let x = 0; x < 256; x += stepX) {
        mCtx.beginPath();
        mCtx.arc(x + off, y, 3.6, 0, Math.PI * 2);
        mCtx.fill();
      }
    }
    const grilleTex = new THREE.CanvasTexture(meshC);
    grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping;
    grilleTex.repeat.set(4, 4);
    grilleTex.colorSpace = THREE.SRGBColorSpace;
    const grilleBump = new THREE.CanvasTexture(meshC);
    grilleBump.wrapS = grilleBump.wrapT = THREE.RepeatWrapping;
    grilleBump.repeat.set(4, 4);

    const acousticGrilleMat = new THREE.MeshStandardMaterial({
      color: 0x2a3140,
      map: grilleTex,
      bumpMap: grilleBump,
      bumpScale: 0.055,
      roughness: 0.42,
      metalness: 0.82,
      envMapIntensity: 1.55
    });

    // 3. Procedural Ribbed Concentric Carbon-Kevlar Woofer Cone Texture
    const woofC = document.createElement('canvas');
    woofC.width = 256; woofC.height = 256;
    const wCtx = woofC.getContext('2d');
    const rg = wCtx.createRadialGradient(128, 128, 14, 128, 128, 126);
    rg.addColorStop(0.0, '#1e222e');
    rg.addColorStop(0.28, '#10131a');
    rg.addColorStop(0.76, '#1a202c');
    rg.addColorStop(1.0, '#090b10');
    wCtx.fillStyle = rg;
    wCtx.fillRect(0, 0, 256, 256);
    // Concentric acoustic molding ribs
    for (let r = 24; r < 122; r += 8) {
      wCtx.strokeStyle = r % 16 === 0 ? 'rgba(130, 148, 178, 0.24)' : 'rgba(6, 8, 12, 0.58)';
      wCtx.lineWidth = 2.4;
      wCtx.beginPath();
      wCtx.arc(128, 128, r, 0, Math.PI * 2);
      wCtx.stroke();
    }
    // Fine Kevlar radial weave lines
    wCtx.strokeStyle = 'rgba(110, 130, 160, 0.10)';
    wCtx.lineWidth = 1;
    for (let a = 0; a < 36; a++) {
      const rad = (a / 36) * Math.PI * 2;
      wCtx.beginPath();
      wCtx.moveTo(128 + Math.cos(rad) * 20, 128 + Math.sin(rad) * 20);
      wCtx.lineTo(128 + Math.cos(rad) * 124, 128 + Math.sin(rad) * 124);
      wCtx.stroke();
    }
    const wooferTex = new THREE.CanvasTexture(woofC);
    wooferTex.colorSpace = THREE.SRGBColorSpace;
    const wooferKevlarMat = new THREE.MeshStandardMaterial({
      color: 0x262c3a,
      map: wooferTex,
      bumpMap: wooferTex,
      bumpScale: 0.06,
      roughness: 0.44,
      metalness: 0.48,
      envMapIntensity: 1.45
    });

    const boltSteelMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd8,
      roughness: 0.22,
      metalness: 0.94,
      envMapIntensity: 1.9
    });
    const darkFlangeMat = new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.34,
      metalness: 0.88,
      envMapIntensity: 1.6
    });
    const deckMetalSet = getKronosPBRSet('metal', 2, 2, true);
    const deckAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x0e111a,
      normalMap: deckMetalSet.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.68,
      metalness: 0.24,
      envMapIntensity: 0.62
    });
    const djGoldAccentMat = new THREE.MeshStandardMaterial({
      color: 0xffd274,
      emissive: 0xffa628,
      emissiveIntensity: 1.35,
      roughness: 0.24,
      metalness: 0.72
    });
    const djCyanAccentMat = new THREE.MeshStandardMaterial({
      color: 0x52eaff,
      emissive: 0x1ec8ff,
      emissiveIntensity: 1.55,
      roughness: 0.22,
      metalness: 0.55
    });

    // Upgrade flat slate speaker slabs & grille panels on Boombox Stage
    if (boomboxStage && boomboxStage.soundRigGroup) {
      const sbBox = new THREE.Box3();
      const sbSz = new THREE.Vector3();
      const sbCtr = new THREE.Vector3();
      boomboxStage.soundRigGroup.traverse((n) => {
        if (!n || !n.isMesh || !n.material) return;
        const m = n.material;
        if (!m.color || m.map) return;
        const hex = m.color.getHex();
        // Flat greenish-slate or plain dark cabinet slab -> black pebbled tolex PBR!
        if (hex === 0x283b36 || hex === 0x263834 || hex === 0x1e2430 || hex === 0x222733 || hex === 0x1c202c || (m.color.g > m.color.r * 1.1 && m.color.r < 0.14 && m.color.g < 0.22 && !m.emissiveIntensity)) {
          n.material = speakerTolexMat;
        }
        sbBox.setFromObject(n);
        if (!sbBox.isEmpty()) {
          sbBox.getSize(sbSz);
          sbBox.getCenter(sbCtr);
          // Upper-mid grille boxes flanking the VU meters -> perforated acoustic steel grille!
          if (Math.abs(sbCtr.x) > 1.8 && Math.abs(sbCtr.x) < 4.5 && sbCtr.y > 2.2 && sbCtr.y < 4.5 && sbSz.x > 0.7 && sbSz.y > 0.7 && sbSz.z < 0.65 && !m.emissiveIntensity) {
            n.material = acousticGrilleMat;
          }
        }
      });

      // Dress each giant & mid woofer cone with ribbed carbon-Kevlar + bolted brushed-aluminum mounting flange!
      if (Array.isArray(boomboxStage.wooferCones)) {
        const hexBoltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.032, 6);
        hexBoltGeo.rotateX(Math.PI * 0.5);
        boomboxStage.wooferCones.forEach((coneGroup) => {
          const isBig = coneGroup.scale.x > 1.0;
          const flangeR = isBig ? 0.70 : 0.66;
          coneGroup.traverse((cm) => {
            if (!cm.isMesh || !cm.material) return;
            if (!cm.material.emissive || cm.material.emissiveIntensity < 0.35) {
              const c = cm.material.color;
              // Keep golden bronze center dome gleaming; upgrade matte outer cone to ribbed Kevlar!
              if (c && !(c.r > 0.4 && c.g > 0.22 && c.b < 0.15)) {
                cm.material = wooferKevlarMat;
              }
            }
          });
          // Concentric bolted surround flange + 8 hex socket bolts + inner dust-cap trim collar
          const flange = new THREE.Mesh(new THREE.TorusGeometry(flangeR, 0.042, 10, 36), darkFlangeMat);
          flange.position.z = 0.06;
          coneGroup.add(flange);
          const capCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 28), boltSteelMat);
          capCollar.position.z = 0.14;
          coneGroup.add(capCollar);
          for (let b = 0; b < 8; b++) {
            const ba = (b / 8) * Math.PI * 2 + Math.PI / 8;
            const bolt = new THREE.Mesh(hexBoltGeo, boltSteelMat);
            bolt.position.set(Math.cos(ba) * flangeR, Math.sin(ba) * flangeR, 0.095);
            coneGroup.add(bolt);
          }
        });
      }

      // Soften pyro spark geometry from giant yellow toothpick slivers to refined glowing embers!
      if (boomboxStage.pyroSparkMesh && boomboxStage.pyroSparkMesh.geometry) {
        boomboxStage.pyroSparkMesh.geometry.scale(0.32, 0.32, 0.32);
      }

      // Mount 3D Sculpted 4x12 Quad-Driver Cabinets & Knurled Rotary-Knob Tube Amp Heads on BOTH stage wings!
      // (Replaces the two flat grey/brown rectangular slabs sitting above the giant woofers!)
      const mountWingAmpHardware = (wing, side) => {
        if (!wing || wing.getObjectByName('KronosWingAmpHardware')) return;
        const hw = new THREE.Group();
        hw.name = 'KronosWingAmpHardware';
        const cx = side * -0.32;

        // A. Sculpted 4x12 Quad-Driver Marshall-style Speaker Cabinet (at local (cx, 0.94, 1.115))
        const cabGrp = new THREE.Group();
        cabGrp.position.set(cx, 0.94, 1.115);
        // Dark recessed baffle backing + bolted steel perimeter frame + 8 hex corner bolts
        const baffleBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.22, 0.04), speakerTolexMat);
        cabGrp.add(baffleBack);
        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.065, 0.08), darkFlangeMat);
        frameTop.position.set(0, 0.60, 0.02);
        const frameBot = frameTop.clone(); frameBot.position.y = -0.60;
        const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.24, 0.08), darkFlangeMat);
        frameL.position.set(-0.60, 0, 0.02);
        const frameR = frameL.clone(); frameR.position.x = 0.60;
        cabGrp.add(frameTop, frameBot, frameL, frameR);

        // 4 real 12" recessed carbon-Kevlar cones + brushed-aluminum bezels + brass phase-plugs in 2x2 quad array
        const quadConeGeo = new THREE.CylinderGeometry(0.24, 0.075, 0.055, 22);
        quadConeGeo.rotateX(Math.PI * 0.5);
        const quadRingGeo = new THREE.TorusGeometry(0.245, 0.018, 8, 24);
        const quadCapGeo = new THREE.SphereGeometry(0.068, 12, 10);
        const quadBoltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.026, 6);
        quadBoltGeo.rotateX(Math.PI * 0.5);
        [[-0.28, 0.29], [0.28, 0.29], [-0.28, -0.29], [0.28, -0.29]].forEach(([qx, qy]) => {
          const cone = new THREE.Mesh(quadConeGeo, wooferKevlarMat);
          cone.position.set(qx, qy, 0.018);
          const ring = new THREE.Mesh(quadRingGeo, boltSteelMat);
          ring.position.set(qx, qy, 0.042);
          const cap = new THREE.Mesh(quadCapGeo, djGoldAccentMat);
          cap.scale.set(1, 1, 0.45);
          cap.position.set(qx, qy, 0.032);
          cabGrp.add(cone, ring, cap);
          for (let kb = 0; kb < 4; kb++) {
            const ka = (kb / 4) * Math.PI * 2 + Math.PI / 4;
            const kbMesh = new THREE.Mesh(quadBoltGeo, boltSteelMat);
            kbMesh.position.set(qx + Math.cos(ka) * 0.248, qy + Math.sin(ka) * 0.248, 0.052);
            cabGrp.add(kbMesh);
          }
        });
        // Subtle perforated protective grille screen & brushed-gold KRONOS center badge bar
        const grilleOverlay = new THREE.Mesh(
          new THREE.PlaneGeometry(1.12, 1.14),
          new THREE.MeshStandardMaterial({
            color: 0x161b26,
            map: grilleTex,
            roughness: 0.45,
            metalness: 0.78,
            transparent: true,
            opacity: 0.48
          })
        );
        grilleOverlay.position.z = 0.058;
        const badgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.025), darkFlangeMat);
        badgePlate.position.set(0, 0, 0.068);
        const badgeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.028, 0.028), djGoldAccentMat);
        badgeTrim.position.set(0, 0, 0.072);
        cabGrp.add(grilleOverlay, badgePlate, badgeTrim);
        hw.add(cabGrp);

        // B. Sculpted Tube Amplifier Head Fascia (at local (cx, 1.84, 1.038) — replaces flat orange/brown slab!)
        const ampGrp = new THREE.Group();
        ampGrp.position.set(cx, 1.84, 1.038);
        const ampFace = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 0.04), deckAnodizedMat);
        const ampGoldBand = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 0.022), darkFlangeMat);
        ampGoldBand.position.set(0, -0.055, 0.022);
        const ampVentSlot = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.095, 0.025), acousticGrilleMat);
        ampVentSlot.position.set(0, 0.088, 0.020);
        ampGrp.add(ampFace, ampGoldBand, ampVentSlot);
        // 8 machined knurled chrome/gold rotary EQ & gain knobs + glowing power pilot LED + dual mini VU meters
        const knobGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.036, 12);
        knobGeo.rotateX(Math.PI * 0.5);
        for (let k = 0; k < 8; k++) {
          const kx = -0.42 + k * 0.092;
          const kn = new THREE.Mesh(knobGeo, k % 3 === 0 ? djGoldAccentMat : boltSteelMat);
          kn.position.set(kx, -0.055, 0.042);
          ampGrp.add(kn);
        }
        const pilotLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), side < 0 ? djGoldAccentMat : djCyanAccentMat);
        pilotLed.position.set(0.42, -0.055, 0.042);
        const powerToggle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 0.032), boltSteelMat);
        powerToggle.position.set(0.34, -0.055, 0.040);
        ampGrp.add(pilotLed, powerToggle);
        hw.add(ampGrp);

        wing.add(hw);
      };
      mountWingAmpHardware(boomboxStage.leftWingTower, -1);
      mountWingAmpHardware(boomboxStage.rightWingTower, 1);

      // Reposition right BOOMBOX BATTLE neon sign clear of the right truss tower (ZERO "BOO / BAT" clipping!)
      // AND dress untextured olive-grey East Viaduct / background stage-flank BoxGeometry slabs with weathered dark urban brick/concrete PBR!
      {
        const flankC = document.createElement('canvas');
        flankC.width = 512; flankC.height = 512;
        const fCtx = flankC.getContext('2d');
        fCtx.fillStyle = '#242934';
        fCtx.fillRect(0, 0, 512, 512);
        // Weathered architectural board-formed concrete & dark masonry coursework + tie-rod holes + grime drips
        for (let row = 0; row < 16; row++) {
          const y = row * 32;
          const off = (row % 2) * 32;
          for (let col = -1; col < 9; col++) {
            const x = col * 64 + off;
            const v = 30 + ((row * 37 + col * 61) & 19);
            fCtx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
            fCtx.fillRect(x + 2, y + 2, 60, 28);
          }
          // Recessed mortar / formwork seam line
          fCtx.fillStyle = 'rgba(8, 10, 16, 0.72)';
          fCtx.fillRect(0, y, 512, 2);
        }
        // Subtle weathered vertical rain stains + industrial tie holes + street-stencil color accent line
        for (let s = 0; s < 26; s++) {
          const sx = (s * 43 + 17) % 512;
          const sy = (s * 89) % 420;
          const sh = 65 + (s % 5) * 28;
          const g = fCtx.createLinearGradient(sx, sy, sx, sy + sh);
          g.addColorStop(0, 'rgba(7, 9, 14, 0.42)');
          g.addColorStop(1, 'rgba(7, 9, 14, 0.0)');
          fCtx.fillStyle = g;
          fCtx.fillRect(sx, sy, 6 + (s % 4) * 3, sh);
        }
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            fCtx.fillStyle = '#0e1118';
            fCtx.beginPath();
            fCtx.arc(c * 128 + 64, r * 128 + 64, 5, 0, Math.PI * 2);
            fCtx.fill();
          }
        }
        // Subtle recessed steel shutter rib band along bottom third
        for (let sy = 368; sy < 496; sy += 12) {
          fCtx.fillStyle = sy % 24 === 0 ? 'rgba(65, 76, 98, 0.25)' : 'rgba(6, 8, 12, 0.55)';
          fCtx.fillRect(0, sy, 512, 5);
        }
        const flankTex = new THREE.CanvasTexture(flankC);
        flankTex.wrapS = flankTex.wrapT = THREE.RepeatWrapping;
        flankTex.repeat.set(2.5, 2.5);
        flankTex.colorSpace = THREE.SRGBColorSpace;
        const flankBump = new THREE.CanvasTexture(flankC);
        flankBump.wrapS = flankBump.wrapT = THREE.RepeatWrapping;
        flankBump.repeat.set(2.5, 2.5);

        const weatheredFlankMat = new THREE.MeshStandardMaterial({
          color: 0x3b4254,
          map: flankTex,
          bumpMap: flankBump,
          bumpScale: 0.085,
          roughness: 0.86,
          metalness: 0.14,
          envMapIntensity: 0.85
        });
        weatheredFlankMat.customProgramCacheKey = () => 'kronos_berlin_viaduct_masonry_v1';
        weatheredFlankMat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vFlankWPos;\nvarying vec3 vFlankWNorm;`)
            .replace(
              '#include <worldpos_vertex>',
              `#include <worldpos_vertex>\nvFlankWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvFlankWNorm = normalize(mat3(modelMatrix) * objectNormal);`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vFlankWPos;\nvarying vec3 vFlankWNorm;\nfloat fkHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              {
                // World-space Berlin industrial ashlar/brick masonry + horizontal concrete formwork courses (0 UV stretch!)
                vec3 fn = abs(normalize(vFlankWNorm));
                float uCoord = fn.x > fn.z ? vFlankWPos.z : vFlankWPos.x;
                float rowY = vFlankWPos.y * 2.6;
                float rowIdx = floor(rowY);
                float fY = fract(rowY);
                float colX = uCoord * 1.45 + mod(rowIdx, 2.0) * 0.5;
                float colIdx = floor(colX);
                float fX = fract(colX);
                float mortar = smoothstep(0.0, 0.075, fY) * smoothstep(1.0, 0.925, fY)
                             * smoothstep(0.0, 0.045, fX) * smoothstep(1.0, 0.955, fX);
                float blockTone = 0.72 + 0.44 * fkHash(vec2(colIdx, rowIdx));
                // Architectural horizontal steel/concrete relief band every 2.0m + damp base grime AO
                float ledgeBand = 1.0 - 0.34 * (1.0 - smoothstep(0.0, 0.09, abs(fract(vFlankWPos.y * 0.5) - 0.5)));
                float baseGrime = smoothstep(0.0, 2.4, vFlankWPos.y) * 0.35 + 0.65;
                float roofCap = step(0.75, fn.y);
                // Deep moody nocturnal Berlin soot-brick & concrete formwork values (linear RGB so walls recede cleanly behind stage neon!)
                vec3 masonryTint = mix(vec3(0.018, 0.022, 0.034), vec3(0.068, 0.078, 0.104) * blockTone, mortar) * ledgeBand * baseGrime;
                // Subtle nocturnal urban street-art spray accent stripes along mid-wall (y = 1.4..3.2m)
                float tagBand = smoothstep(1.2, 1.5, vFlankWPos.y) * smoothstep(3.4, 2.9, vFlankWPos.y) * (1.0 - roofCap);
                float tagPat = smoothstep(0.76, 0.92, sin(uCoord * 2.3 + sin(vFlankWPos.y * 3.1) * 1.4) * 0.5 + 0.5);
                vec3 tagCol = mix(vec3(0.08, 0.28, 0.38), vec3(0.36, 0.08, 0.22), step(0.5, fract(uCoord * 0.19)));
                masonryTint = mix(masonryTint, masonryTint + tagCol * 0.18, tagBand * tagPat * mortar);
                diffuseColor.rgb = mix(masonryTint, vec3(0.030, 0.036, 0.052), roofCap);
              }`
            );
        };

        const fBox = new THREE.Box3();
        const fCtr = new THREE.Vector3();
        const fSz = new THREE.Vector3();
        scene.traverse((obj) => {
          if (!obj) return;
          // 1. Reposition right BOOMBOX BATTLE neon sign cleanly clear of the right truss tower!
          if (obj.name === 'stage_banner_face' && obj.parent && obj.parent.position.x > 0) {
            obj.parent.position.set(7.55, 3.05, -1.70);
            obj.parent.rotation.y = -0.82;
            obj.parent.scale.setScalar(1.06);
            return;
          }
          // 2. Dress plain untextured grey/olive concrete slabs on East Viaduct & rear stage flanks
          if (!obj.isMesh || obj.isSkinnedMesh || obj === floorMesh || !obj.material) return;
          let inSkip = false;
          for (let p = obj; p; p = p.parent) {
            if (p === boomboxStage.soundRigGroup || p.name === 'perimeter_barricades_group' || p.name === 'KronosCinemaUpgrades' || p.name === 'KronosRoadCases') {
              inSkip = true; break;
            }
          }
          if (inSkip) return;
          const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (!m || !m.color) return;
          if (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.2) return;
          fBox.setFromObject(obj);
          if (fBox.isEmpty()) return;
          fBox.getCenter(fCtr);
          fBox.getSize(fSz);
          // Match East viaduct / right flank / background concrete piers & walls (Three.js linear RGB: #484e5c has max ~0.106!)
          const r = m.color.r, g = m.color.g, b = m.color.b;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          const isPlainGreySlab = sat < 0.14 && Math.max(r, g, b) > 0.022 && Math.max(r, g, b) < 0.72 && (m.metalness === undefined || m.metalness < 0.35);
          if (isPlainGreySlab && (fCtr.x > 2.8 || (fCtr.z < -6.0 && fSz.y > 2.0)) && Math.max(fSz.x, fSz.y, fSz.z) > 0.9) {
            obj.material = weatheredFlankMat;
          }
        });
      }

      // Mount high-detail angled studio reference monitors, grooved vinyl records, S-curved chrome tonearms & mixer faders on DJ Booth!
      const enhanceDjBooth = () => {
        if (!boomboxStage.djBoothAnchor) return;
        const anchor = boomboxStage.djBoothAnchor;
        anchor.updateMatrixWorld(true);
        const invAnchor = new THREE.Matrix4().copy(anchor.matrixWorld).invert();
        const tmpBox = new THREE.Box3();
        const tmpSz = new THREE.Vector3();
        const tmpCtr = new THREE.Vector3();
        // Darken ALL flat tan/grey console desk surfaces inside KronosDJBooth_v2 into brushed anodized-obsidian finish
        // AND hide the original tiny 6-face cube monitors inside KronosDJBooth_v2 so our sculpted studio monitors sit cleanly!
        anchor.traverse((dm) => {
          if (!dm.isMesh || !dm.material) return;
          if (dm.name === 'KronosStudioMonitorsDetail' || dm.parent?.name === 'KronosStudioMonitorsDetail') return;
          let inDetail = false;
          for (let p = dm; p; p = p.parent) {
            if (p.name === 'KronosStudioMonitorsDetail') { inDetail = true; break; }
          }
          if (inDetail) return;
          const mats = Array.isArray(dm.material) ? dm.material : [dm.material];
          // Hide stock tiny 6-face cube monitors inside KronosDJBooth_v2 (replaced cleanly by sculpted near-field studio monitors!)
          if (mats.some((m) => m && (m.name === 'speaker_cabinet' || m.name === 'speaker_cone'))) {
            dm.visible = false;
            return;
          }
          mats.forEach((m) => {
            if (!m || !m.color) return;
            const isEmissive = m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.35;
            if (!isEmissive) {
              m.color.setHex(0x0f131d);
              m.roughness = 0.66;
              m.metalness = 0.24;
              m.envMapIntensity = 0.62;
              if (deckMetalSet && deckMetalSet.normalMap) {
                m.normalMap = deckMetalSet.normalMap;
                m.normalScale = new THREE.Vector2(0.28, 0.28);
              }
              m.needsUpdate = true;
            }
          });
        });

        // Sculpted angled Yamaha HS / Genelec-style matte-obsidian near-field studio reference monitors
        // (Dark gunmetal flush surrounds — ZERO bright white cartoon rings!)
        const darkBezelMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.32, metalness: 0.86, envMapIntensity: 1.5 });
        const darkTweeterMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.24, metalness: 0.90, envMapIntensity: 1.7 });
        const warmLedPinMat = new THREE.MeshStandardMaterial({ color: 0xffb848, emissive: 0xff9820, emissiveIntensity: 1.8, roughness: 0.2 });
        const buildStudioMonitor = (xPos, yaw) => {
          const mon = new THREE.Group();
          mon.position.set(xPos, 1.072, -0.02);
          mon.rotation.y = yaw;
          // Heavy chamfered obsidian enclosure + brushed isolation pad base + angled side acoustic bevels
          const isoPad = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.024, 0.27), speakerTolexMat);
          isoPad.position.y = 0.012;
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.39, 0.28), deckAnodizedMat);
          body.position.y = 0.215;
          const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.24), darkFlangeMat);
          topCap.position.y = 0.415;
          const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.355, 0.022), speakerTolexMat);
          baffle.position.set(0, 0.215, 0.142);
          // Recessed dark woven carbon-Kevlar woofer inside flush satin-gunmetal surround (zero white ring!)
          const kevlarDriver = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.052, 0.034, 24), wooferKevlarMat);
          kevlarDriver.rotation.x = Math.PI * 0.5;
          kevlarDriver.position.set(0, 0.155, 0.146);
          const drvRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 10, 28), darkBezelMat);
          drvRing.position.set(0, 0.155, 0.155);
          const drvCap = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 10), darkTweeterMat);
          drvCap.scale.set(1, 1, 0.45);
          drvCap.position.set(0, 0.155, 0.152);
          // Recessed sculpted dark tweeter waveguide + titanium dome + tiny warm amber power indicator
          const tweeterWave = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.010, 8, 22), darkBezelMat);
          tweeterWave.position.set(0, 0.305, 0.155);
          const tweeterDome = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), darkTweeterMat);
          tweeterDome.position.set(0, 0.305, 0.152);
          const bassSlot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.02), new THREE.MeshBasicMaterial({ color: 0x04060a }));
          bassSlot.position.set(0, 0.052, 0.150);
          const ledDot = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), warmLedPinMat);
          ledDot.position.set(0.102, 0.348, 0.156);
          mon.add(isoPad, body, topCap, baffle, kevlarDriver, drvRing, drvCap, tweeterWave, tweeterDome, bassSlot, ledDot);
          return mon;
        };
        if (!anchor.getObjectByName('KronosStudioMonitorsDetail')) {
          const detailRoot = new THREE.Group();
          detailRoot.name = 'KronosStudioMonitorsDetail';
          // Full-width matte powder-coated anodized-obsidian console top deck plate + beveled front trim rail (ZERO flat tan desk slab!)
          const topDeckPlate = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.052, 0.72), deckAnodizedMat);
          topDeckPlate.position.set(0, 1.046, 0.02);
          const deckEdgeTrim = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.020, 0.028), darkBezelMat);
          deckEdgeTrim.position.set(0, 1.064, 0.38);
          detailRoot.add(topDeckPlate, deckEdgeTrim);

          detailRoot.add(buildStudioMonitor(-1.46, 0.36));
          detailRoot.add(buildStudioMonitor(1.46, -0.36));

          // Twin 12" black vinyl turntable decks with crimson/gold record labels + sculpted chrome S-curved tonearms + mixer fader knobs
          const vinylMat = new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.18, metalness: 0.42, envMapIntensity: 1.8 });
          const labelMat = new THREE.MeshStandardMaterial({ color: 0xe63244, emissive: 0x620c18, emissiveIntensity: 0.35, roughness: 0.32 });
          [-0.64, 0.64].forEach((tx) => {
            const deck = new THREE.Group();
            deck.position.set(tx, 1.076, 0.04);
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.44), deckAnodizedMat);
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.20, 0.018, 32), vinylMat);
            disc.position.y = 0.036;
            const strobeRim = new THREE.Mesh(new THREE.TorusGeometry(0.202, 0.008, 8, 32), darkBezelMat);
            strobeRim.rotation.x = Math.PI * 0.5;
            strobeRim.position.y = 0.034;
            const recLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.022, 24), labelMat);
            recLabel.position.y = 0.038;
            const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.042, 10), boltSteelMat);
            spindle.position.y = 0.052;
            // Sculpted chrome tonearm base + S-bar + headshell resting over vinyl groove
            const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.042, 14), boltSteelMat);
            armBase.position.set(0.21, 0.048, -0.14);
            const armTube = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.25, 8), boltSteelMat);
            armTube.rotation.x = Math.PI * 0.5;
            armTube.rotation.z = 0.32;
            armTube.position.set(0.17, 0.068, -0.02);
            const headshell = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.048), djGoldAccentMat);
            headshell.position.set(0.125, 0.064, 0.095);
            deck.add(plinth, disc, strobeRim, recLabel, spindle, armBase, armTube, headshell);
            detailRoot.add(deck);
          });

          // Center Pioneer DJM-style club mixer: faders, rotary EQ knobs, glowing LED channel meters & RGB cue pads
          const mixer = new THREE.Group();
          mixer.position.set(0, 1.076, 0.04);
          const mixerBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.056, 0.44), deckAnodizedMat);
          mixer.add(mixerBody);
          for (let col = -2; col <= 2; col++) {
            const xk = col * 0.095;
            const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.14), new THREE.MeshBasicMaterial({ color: 0x05070c }));
            slot.position.set(xk, 0.032, 0.08);
            const faderCap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.022), boltSteelMat);
            faderCap.position.set(xk, 0.044, 0.06 + (col % 2) * 0.035);
            const eqKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.028, 12), col === 0 ? djGoldAccentMat : darkBezelMat);
            eqKnob.position.set(xk, 0.042, -0.07);
            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.042), col % 2 === 0 ? djCyanAccentMat : djGoldAccentMat);
            pad.position.set(xk, 0.034, -0.155);
            mixer.add(slot, faderCap, eqKnob, pad);
          }
          detailRoot.add(mixer);
          anchor.add(detailRoot);
        }
      };
      enhanceDjBooth();
      if (boomboxStage.djBoothReadyPromise && typeof boomboxStage.djBoothReadyPromise.then === 'function') {
        boomboxStage.djBoothReadyPromise.then(enhanceDjBooth).catch(() => {});
      }
    }
  }

  // Hide crude flat-shaded peg-mannequin balcony & south-sector spectators from models/arena.js
  // (replaced cleanly by our sculpted cel-shaded stylized streetwear b-boy crowd below!)
  {
    const pBox = new THREE.Box3();
    const pSz = new THREE.Vector3();
    scene.children.forEach((child) => {
      if (!child || child === floorMesh) return;
      // 1. West Industrial Building at (-9.8, 0, -2.6): surgically strip ONLY merged balcony peg-spectator triangles
      //    (strictly inside local balcony standing volume x ∈ [-0.88, 3.88], y ∈ [3.992, 5.88], z ∈ [3.26, 4.18],
      //     preserving 100% of steel deck, cyan LED strip, metallic pipe railings, brick facade & windows!)
      if (Math.abs(child.position.x + 9.8) < 0.5 && Math.abs(child.position.z + 2.6) < 0.5) {
        child.updateMatrixWorld(true);
        const invBld = new THREE.Matrix4().copy(child.matrixWorld).invert();
        const meshToBld = new THREE.Matrix4();
        const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
        child.traverse((obj) => {
          if (!obj || !obj.isMesh || !obj.geometry || !obj.material) return;
          const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          // Upgrade flat glowing yellow brick-loft window planes into deep dark reflective nocturnal glass w/ recessed iron mullions & varied venetian blinds!
          if (m && m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.25) {
            pBox.setFromObject(obj);
            if (!pBox.isEmpty() && pBox.max.y > 4.25) {
              const loftGlassMat = new THREE.MeshStandardMaterial({
                color: 0x101828,
                emissive: 0x22160c,
                emissiveIntensity: 0.75,
                roughness: 0.12,
                metalness: 0.72,
                envMapIntensity: 1.9
              });
              loftGlassMat.customProgramCacheKey = () => 'kronos_recessed_loft_window_v1';
              loftGlassMat.onBeforeCompile = (shader) => {
                shader.vertexShader = shader.vertexShader
                  .replace('#include <common>', `#include <common>\nvarying vec3 vLoftPos;`)
                  .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLoftPos = position;`);
                shader.fragmentShader = shader.fragmentShader
                  .replace('#include <common>', `#include <common>\nvarying vec3 vLoftPos;\nfloat lfHash(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.1))) * 43758.5453); }`)
                  .replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                    {
                      // Per-window identity from local building coords (8 loft bays: x in [-3.8,-1.8,0.8,3.2], y in [5.3,7.3])
                      float wCol = floor((vLoftPos.x + 5.0) * 0.45);
                      float wRow = step(6.3, vLoftPos.y);
                      float wSeed = lfHash(vec2(wCol, wRow));
                      // Local normalized window coords inside each 1.55x1.62 opening
                      float wy = fract((vLoftPos.y - 4.49) / 2.0);
                      float wx = fract((vLoftPos.x + 4.58) * 0.5);
                      // Varied venetian blinds & warm 2500K cozy loft interior depth (~38% softly lit, 62% dark reflective midnight glass!)
                      float blindCut = 0.28 + wSeed * 0.50;
                      float slatPat = 0.62 + 0.38 * sin(vLoftPos.y * 54.0);
                      float isLitBay = step(0.32, wSeed);
                      float warmGlow = isLitBay * smoothstep(blindCut - 0.08, blindCut + 0.10, wy) * (0.35 + 0.65 * (1.0 - wy));
                      float blindGlow = isLitBay * (1.0 - smoothstep(blindCut - 0.05, blindCut + 0.06, wy)) * slatPat * 0.24;
                      // Deep corner recess shadow AO + diagonal city-sky glass reflection band
                      float recessAO = smoothstep(0.0, 0.14, wy) * smoothstep(1.0, 0.84, wy);
                      float skyRefl = smoothstep(0.55, 0.92, sin(vLoftPos.x * 1.8 + vLoftPos.y * 1.4) * 0.5 + 0.5) * 0.16;
                      vec3 warmInterior = vec3(0.95, 0.56, 0.22) * (warmGlow * 0.52 + blindGlow);
                      vec3 nightGlass = vec3(0.04, 0.08, 0.16) + vec3(0.08, 0.18, 0.30) * skyRefl;
                      totalEmissiveRadiance = (nightGlass + warmInterior) * (0.45 + 0.55 * recessAO);
                    }`
                  );
              };
              obj.material = loftGlassMat;
            }
            return;
          }
          // Preserve metallic pipe railings & deck beams (metalness >= 0.45)
          if (m && m.metalness !== undefined && m.metalness >= 0.45) return;
          const geo = obj.geometry;
          const posAttr = geo.attributes && geo.attributes.position;
          if (!posAttr) return;
          meshToBld.multiplyMatrices(invBld, obj.matrixWorld);
          const idxAttr = geo.index;
          const inPegVol = (a, b, c) => {
            const cx = (a.x + b.x + c.x) / 3;
            const cy = (a.y + b.y + c.y) / 3;
            const cz = (a.z + b.z + c.z) / 3;
            return cx >= -0.95 && cx <= 3.95 && cy >= 3.992 && cy <= 6.10 && cz >= 3.15 && cz <= 4.30;
          };
          if (idxAttr) {
            const arr = idxAttr.array;
            let changed = false;
            for (let k = 0; k < arr.length; k += 3) {
              v0.fromBufferAttribute(posAttr, arr[k]).applyMatrix4(meshToBld);
              v1.fromBufferAttribute(posAttr, arr[k + 1]).applyMatrix4(meshToBld);
              v2.fromBufferAttribute(posAttr, arr[k + 2]).applyMatrix4(meshToBld);
              if (inPegVol(v0, v1, v2)) {
                arr[k + 1] = arr[k];
                arr[k + 2] = arr[k];
                changed = true;
              }
            }
            if (changed) idxAttr.needsUpdate = true;
          } else {
            const arr = posAttr.array;
            let changed = false;
            for (let k = 0; k < posAttr.count; k += 3) {
              v0.fromBufferAttribute(posAttr, k).applyMatrix4(meshToBld);
              v1.fromBufferAttribute(posAttr, k + 1).applyMatrix4(meshToBld);
              v2.fromBufferAttribute(posAttr, k + 2).applyMatrix4(meshToBld);
              if (inPegVol(v0, v1, v2)) {
                const i0 = k * 3;
                arr[i0 + 3] = arr[i0]; arr[i0 + 4] = arr[i0 + 1]; arr[i0 + 5] = arr[i0 + 2];
                arr[i0 + 6] = arr[i0]; arr[i0 + 7] = arr[i0 + 1]; arr[i0 + 8] = arr[i0 + 2];
                changed = true;
              }
            }
            if (changed) posAttr.needsUpdate = true;
          }
        });
        // Mount actual 3D dark cast-iron industrial factory window mullions onto all 8 loft windows (zero flat painted white lines!)
        if (!child.getObjectByName('KronosLoftWindowMullions')) {
          const mulGrp = new THREE.Group();
          mulGrp.name = 'KronosLoftWindowMullions';
          const ironMat = new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.48, metalness: 0.82 });
          const vBarGeo = new THREE.BoxGeometry(0.052, 1.62, 0.075);
          const hBarGeo = new THREE.BoxGeometry(1.56, 0.052, 0.075);
          [-3.8, -1.8, 0.8, 3.2].forEach((wx) => {
            [5.3, 7.3].forEach((wy) => {
              [-0.26, 0.26].forEach((ox) => {
                const vb = new THREE.Mesh(vBarGeo, ironMat);
                vb.position.set(wx + ox, wy, 2.355);
                mulGrp.add(vb);
              });
              [-0.27, 0.27].forEach((oy) => {
                const hb = new THREE.Mesh(hBarGeo, ironMat);
                hb.position.set(wx, wy + oy, 2.355);
                mulGrp.add(hb);
              });
            });
          });
          child.add(mulGrp);
        }
      }
      // 2. Hide south-sector peg-mannequins attached inside perimeter_barricades_group (height > 1.25m, leaving 1.05m barricades untouched)
      if (child.name === 'perimeter_barricades_group' && child.children) {
        child.children.forEach((ch) => {
          pBox.setFromObject(ch);
          if (!pBox.isEmpty()) {
            pBox.getSize(pSz);
            if (pSz.y > 1.28) ch.visible = false;
          }
        });
      }
    });
  }

// 2. Upgrade Arena Floor to Deep Wet-Mirror Rain-Slicked Obsidian-Asphalt Cypher Stage
//    (Zero muddy tan wash, zero directional blowout disc, crisp mirror neon streaks & inlaid gold/cyan beat ring!)
const wetMirrorUniforms = {
  uTime: { value: 0 },
  uBeatPulse: { value: 0 },
  uBass: { value: 0 },
  uFever: { value: 0 },
  uWetBoost: { value: 1.0 },
  uColA: { value: new THREE.Color(0xff2a85) },
  uColB: { value: new THREE.Color(0x24e5ff) },
  uSkyHorizon: { value: new THREE.Color(0x3b214f) },
  uSkyZenith: { value: new THREE.Color(0x050919) }
};

{
  const concSet = getKronosPBRSet('concrete', 8, 8, true);
  const bakedAOTex = createBakedArenaAOMapTexture();
  const wetFloorMat = new THREE.MeshPhysicalMaterial({
    color: 0x070a12,
    normalMap: concSet.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: concSet.roughnessMap,
    roughness: 0.72,
    metalness: 0.12,
    clearcoat: 0.0,
    envMapIntensity: 0.42,
    aoMap: bakedAOTex,
    aoMapIntensity: 0.80
  });
  wetFloorMat.customProgramCacheKey = () => 'kronos_wet_mirror_obsidian_v5';
  wetFloorMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWmTime = wetMirrorUniforms.uTime;
    shader.uniforms.uWmBeat = wetMirrorUniforms.uBeatPulse;
    shader.uniforms.uWmBass = wetMirrorUniforms.uBass;
    shader.uniforms.uWmFever = wetMirrorUniforms.uFever;
    shader.uniforms.uWmWet = wetMirrorUniforms.uWetBoost;
    shader.uniforms.uWmColA = wetMirrorUniforms.uColA;
    shader.uniforms.uWmColB = wetMirrorUniforms.uColB;
    shader.uniforms.uWmSkyHor = wetMirrorUniforms.uSkyHorizon;
    shader.uniforms.uWmSkyTop = wetMirrorUniforms.uSkyZenith;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWmWorldPos;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvWmWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWmWorldPos;
        uniform float uWmTime;
        uniform float uWmBeat;
        uniform float uWmBass;
        uniform float uWmFever;
        uniform float uWmWet;
        uniform vec3 uWmColA;
        uniform vec3 uWmColB;
        uniform vec3 uWmSkyHor;
        uniform vec3 uWmSkyTop;

        float wmHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float wmNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wmHash(i), wmHash(i + vec2(1.0, 0.0)), u.x),
            mix(wmHash(i + vec2(0.0, 1.0)), wmHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float wmFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += a * wmNoise(p);
            p = m * p * 2.03 + vec2(13.7, 7.9);
            a *= 0.5;
          }
          return v;
        }
        vec3 wmReflectSpot(vec3 wp, vec3 R, vec3 lPos, vec3 lCol, float inten, float spread) {
          vec3 toL = lPos - wp;
          float dist = length(toL);
          vec3 L = toL / max(dist, 0.001);
          float atten = 1.0 / (1.0 + 0.018 * dist * dist);
          float spec = pow(max(dot(R, L), 0.0), 110.0) * 2.1 + pow(max(dot(R, L), 0.0), 26.0) * 0.22;
          vec2 hR = normalize(R.xz + vec2(1e-4));
          vec2 hL = normalize(L.xz + vec2(1e-4));
          float streak = pow(max(dot(hR, hL), 0.0), spread) * smoothstep(0.02, 0.72, L.y) * (1.0 - smoothstep(0.18, 0.82, abs(R.y)));
          return lCol * inten * atten * (spec + streak * 0.85);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 wXZ = vWmWorldPos.xz;
        // Stochastic domain-warped dark rain-slicked obsidian tarmac + sharp-edged mirror puddles (ZERO grid tiling, ZERO tan wash!)
        vec2 wWarp = vec2(wmFbm(wXZ * 0.17 + vec2(2.1, 6.4)), wmFbm(wXZ * 0.17 + vec2(9.3, 1.8)));
        float pRaw = wmFbm(wXZ * 0.23 + (wWarp - 0.5) * 1.75);
        float microGrain = wmNoise(wXZ * 11.5) * 0.14 + wmNoise(wXZ * 29.0 + wWarp * 2.0) * 0.08;

        vec2 cRel = wXZ - vec2(-0.22, 1.68);
        float cDist = length(cRel);
        float arenaMask = 1.0 - smoothstep(14.5, 32.0, length(wXZ));
        float stageWet = 0.14 * exp(-pow((wXZ.y + 1.0) * 0.34, 2.0));
        float puddleVal = (pRaw + stageWet) * uWmWet * (0.62 + 0.38 * smoothstep(1.1, 2.9, cDist));

        float wmDamp = smoothstep(0.36, 0.49, puddleVal) * arenaMask;
        float wmPuddle = smoothstep(0.49, 0.545, puddleVal) * arenaMask;

        // Deep cool obsidian scuffed urban asphalt court + distressed street-cypher chalk marks & inlaid gold/cyan stage rings
        vec2 slab = abs(fract(wXZ * 0.28 + 0.5) - 0.5);
        float seam = 1.0 - smoothstep(0.004, 0.011, min(slab.x, slab.y));
        float scuff = wmFbm(wXZ * 2.4 + vec2(3.7, -1.9));
        float sneakerArc = exp(-pow((cDist - 2.35) * 3.8, 2.0)) * smoothstep(0.42, 0.72, wmNoise(wXZ * 6.5));
        float chalkTick = exp(-pow((cDist - 5.05) * 42.0, 2.0)) * step(0.45, fract(atan(cRel.y, cRel.x) * 12.732));
        float chalkDash = (1.0 - smoothstep(0.012, 0.028, min(abs(cRel.x - cRel.y), abs(cRel.x + cRel.y)))) * smoothstep(2.5, 2.8, cDist) * (1.0 - smoothstep(4.5, 4.7, cDist)) * step(0.35, fract(cDist * 3.5));
        diffuseColor.rgb = vec3(0.015, 0.020, 0.036) * (0.76 + microGrain * 1.45 + scuff * 0.24) * (1.0 - seam * 0.45 * (1.0 - wmPuddle * 0.90));
        diffuseColor.rgb += vec3(0.038, 0.044, 0.056) * sneakerArc * (1.0 - wmPuddle * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.58, 0.64), clamp((chalkTick * 0.26 + chalkDash * 0.22) * (0.55 + 0.45 * scuff), 0.0, 0.35));

        float goldRing = exp(-pow((cDist - 4.65) * 32.0, 2.0));
        float cyanRing = exp(-pow((cDist - 5.45) * 28.0, 2.0));
        float radialAxis = (1.0 - smoothstep(0.014, 0.038, min(abs(cRel.x), abs(cRel.y)))) * smoothstep(2.1, 2.4, cDist) * (1.0 - smoothstep(4.5, 4.75, cDist));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.56, 0.20), clamp(goldRing * 0.72 + radialAxis * 0.22, 0.0, 0.85));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.72, 0.90), cyanRing * 0.62);

        diffuseColor.rgb *= mix(1.0, 0.48, wmDamp);
        diffuseColor.rgb *= mix(1.0, 0.22, wmPuddle);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.74, 0.28, wmDamp);
        roughnessFactor = mix(roughnessFactor, 0.035, wmPuddle);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 wmFlatN = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, wmFlatN, clamp(wmPuddle * 0.97 + wmDamp * 0.30, 0.0, 0.98)));`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 wmV = normalize(cameraPosition - vWmWorldPos);
          vec2 fromBooth = wXZ - vec2(1.4, -4.8);
          float bDist = length(fromBooth);
          vec2 bDir = fromBooth / max(bDist, 0.001);
          float subWave = cos(bDist * 7.2 - uWmTime * 7.8) * exp(-bDist * 0.12) * (0.003 + 0.012 * uWmBeat + 0.012 * uWmBass);
          float rainRip = sin(wXZ.x * 12.0 + uWmTime * 3.6) * cos(wXZ.y * 11.5 - uWmTime * 3.1) * (0.0022 * uWmWet);
          vec3 wmN = normalize(vec3(bDir.x * subWave + rainRip, 1.0, bDir.y * subWave - rainRip));

          float ndv = clamp(dot(wmN, wmV), 0.0, 1.0);
          float schlick = 0.04 + 0.96 * pow(1.0 - ndv, 4.4);
          vec3 wmR = reflect(-wmV, wmN);

          vec3 skyRefl = mix(uWmSkyHor * 0.36, uWmSkyTop * 0.26, pow(clamp(wmR.y, 0.0, 1.0), 0.55));
          float pBoost = 0.90 + 0.55 * uWmBeat + 0.45 * uWmFever;
          vec3 goldCol = vec3(1.0, 0.78, 0.26);
          vec3 cyanCol = vec3(0.10, 0.92, 1.0);
          vec3 pinkCol = vec3(1.0, 0.22, 0.56);

          // Crisp vertically stretched cyberpunk puddle mirror streaks from KRONOS BEATS marquee, twin subwoofers & towers!
          vec3 neonRefl = vec3(0.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(-1.8, 5.4, -5.6), cyanCol, 2.35 * pBoost, 28.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(2.2, 5.4, -5.6), pinkCol, 2.25 * pBoost, 28.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(-2.8, 2.8, -5.0), goldCol, 1.55 * pBoost, 24.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(3.4, 2.8, -4.6), cyanCol, 1.65 * pBoost, 24.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(0.2, 3.6, -5.4), mix(goldCol, uWmColB, 0.35), 1.35 * pBoost, 22.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(-8.8, 5.8, -2.5), pinkCol, 1.05, 22.0);
          neonRefl += wmReflectSpot(vWmWorldPos, wmR, vec3(9.0, 5.8, 1.5), cyanCol, 1.25, 22.0);

          vec3 inlayGlow = goldCol * goldRing * (0.36 + 0.46 * uWmBeat) + cyanCol * cyanRing * (0.32 + 0.40 * uWmBeat);

          // Clamp direct light specular blowout on tarmac so midnight wet-obsidian contrast stays razor-sharp (ZERO pale tan wash!)
          outgoingLight = min(outgoingLight * 0.34, vec3(0.22, 0.26, 0.36));
          float mirrorFactor = clamp((wmPuddle * 0.88 + wmDamp * 0.14) * (0.28 + 0.72 * schlick), 0.0, 0.92);
          outgoingLight = mix(outgoingLight, skyRefl + neonRefl * 0.96, mirrorFactor);
          outgoingLight += neonRefl * (0.10 * wmDamp + 0.42 * wmPuddle * schlick) + inlayGlow;
          outgoingLight = clamp(max(outgoingLight, vec3(0.0)), vec3(0.0), vec3(18.0));
        }
        #include <opaque_fragment>`
      );
  };
  floorMesh.material = wetFloorMat;
  floorMesh.receiveShadow = true;
}

// 3. Monumental Wandering-Earth-2-Scale Brutalist Skyline, Cantilevered Stadium Light Gantries,
//    Volumetric Spotlight Cones, Atmospheric Sky Dome & Drifting Rain/Haze Bokeh
const kronosCinemaGroup = new THREE.Group();
kronosCinemaGroup.name = 'KronosMonumentalSkyline';
scene.add(kronosCinemaGroup);

const skyDomeUniforms = {
  uTime: { value: 0 },
  uBeatPulse: { value: 0 },
  uZenith: { value: new THREE.Color(0x050919) },
  uMid: { value: new THREE.Color(0x16173c) },
  uHorizon: { value: new THREE.Color(0x3b214f) },
  uGlow: { value: new THREE.Color(0x24e5ff) },
  uSun: { value: new THREE.Color(0xffb347) }
};

const kronosSkyDome = new THREE.Mesh(
  new THREE.SphereGeometry(240, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyDomeUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uBeatPulse;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSun;
      varying vec3 vDir;

      float sHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float sFbm(vec2 p) {
        float v = 0.0, a = 0.5;
        mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * sNoise(p);
          p = m * p * 2.02 + vec2(9.2, 4.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, y));
        col = mix(col, uZenith, smoothstep(0.28, 0.88, y));

        // Layered atmospheric storm/cyberpunk clouds strongly backlit by distant neon city glow
        vec2 cUv = d.xz / (y + 0.24) * 1.15 + vec2(uTime * 0.012, -uTime * 0.008);
        float c1 = sFbm(cUv);
        float c2 = sFbm(cUv * 2.1 - vec2(uTime * 0.018, 0.0));
        float cloudMask = smoothstep(0.32, 0.76, c1 * 0.65 + c2 * 0.35) * smoothstep(0.02, 0.22, y) * (1.0 - smoothstep(0.68, 0.96, y));
        vec3 cloudLit = mix(uHorizon * 1.65, mix(uSun, uGlow, 0.25) * 0.92, smoothstep(0.18, 0.82, c2));
        col = mix(col, cloudLit, cloudMask * 0.56);

        // Warm low-horizon urban/cyberpunk glow concentrated behind the DJ stage (-Z)
        float stageDir = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(0.18, 0.0, -0.98))), 0.0);
        float horizonGlow = exp(-abs(d.y - 0.05) * 6.2);
        col += mix(uSun, uGlow, 0.36) * horizonGlow * (0.36 + 0.58 * pow(stageDir, 2.2));

        // Subtle sweeping stadium searchlight beams in high atmospheric clouds
        float az = atan(d.x, -d.z);
        float beam1 = pow(max(0.0, cos((az + 0.42 - sin(uTime * 0.35) * 0.22) * 3.0)), 48.0);
        float beam2 = pow(max(0.0, cos((az - 0.48 + cos(uTime * 0.29) * 0.24) * 3.0)), 48.0);
        float beamElev = smoothstep(0.08, 0.38, y) * (1.0 - smoothstep(0.55, 0.92, y));
        col += uGlow * beam1 * beamElev * (0.36 + 0.22 * uBeatPulse);
        col += uSun * beam2 * beamElev * (0.34 + 0.20 * uBeatPulse);

        col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(6.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
kronosSkyDome.userData.skipWireframe = true;
kronosSkyDome.frustumCulled = false;
kronosCinemaGroup.add(kronosSkyDome);

// Reusable brushed steel & dark brutalist materials
const megaMetalSet = getKronosPBRSet('metal', 2, 6, true);
const megaSteelMat = new THREE.MeshStandardMaterial({
  color: 0x3b4456,
  map: megaMetalSet.map,
  normalMap: megaMetalSet.normalMap,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: megaMetalSet.roughnessMap,
  roughness: 0.42,
  metalness: 0.86,
  envMapIntensity: 1.55
});
const megaDarkSteelMat = new THREE.MeshStandardMaterial({
  color: 0x1a202e,
  normalMap: megaMetalSet.normalMap,
  normalScale: new THREE.Vector2(0.48, 0.48),
  roughness: 0.52,
  metalness: 0.78,
  envMapIntensity: 1.25
});
const pylonCyanStripMat = new THREE.MeshStandardMaterial({
  color: 0x70f4ff,
  emissive: 0x1ee6ff,
  emissiveIntensity: 2.2,
  roughness: 0.15
});
const pylonGoldStripMat = new THREE.MeshStandardMaterial({
  color: 0xffdf7a,
  emissive: 0xffb830,
  emissiveIntensity: 2.1,
  roughness: 0.15
});
const pylonBeaconMat = new THREE.MeshStandardMaterial({
  color: 0xff5a6e,
  emissive: 0xff2848,
  emissiveIntensity: 2.8,
  roughness: 0.2
});

// Helper: Build a Wandering-Earth-2-scale riveted steel truss mega-pylon + cantilevered floodlight gantry!
function buildMegaTrussPylon(height = 28, armLen = 9.5, useGoldStrip = false) {
  const g = new THREE.Group();
  const baseW = 2.6;
  // Heavy beveled concrete/steel footing
  const foot = new THREE.Mesh(new THREE.BoxGeometry(baseW * 1.25, 3.2, baseW * 1.25), megaDarkSteelMat);
  foot.position.y = 1.6;
  g.add(foot);

  // 4 Vertical main steel truss chords
  const legGeo = new THREE.BoxGeometry(0.28, height, 0.28);
  const legOff = baseW * 0.42;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const leg = new THREE.Mesh(legGeo, megaSteelMat);
    leg.position.set(sx * legOff, height * 0.5, sz * legOff);
    g.add(leg);
  });

  // Cross-bracing bays & glowing vertical architectural neon conduit
  const bays = Math.max(5, Math.floor(height / 3.4));
  const bayH = (height - 3.2) / bays;
  const horizGeo = new THREE.BoxGeometry(baseW * 0.88, 0.18, 0.18);
  const diagLen = Math.hypot(baseW * 0.85, bayH);
  const diagGeo = new THREE.BoxGeometry(0.14, diagLen, 0.14);
  const diagAngle = Math.atan2(baseW * 0.85, bayH);

  for (let b = 0; b < bays; b++) {
    const yMid = 3.2 + (b + 0.5) * bayH;
    const yTop = 3.2 + (b + 1) * bayH;
    [-legOff, legOff].forEach((zOff) => {
      const hBar = new THREE.Mesh(horizGeo, megaSteelMat);
      hBar.position.set(0, yTop, zOff);
      g.add(hBar);
      const dBar = new THREE.Mesh(diagGeo, megaDarkSteelMat);
      dBar.position.set(0, yMid, zOff);
      dBar.rotation.z = (b % 2 === 0 ? 1 : -1) * diagAngle;
      g.add(dBar);
    });
    [-legOff, legOff].forEach((xOff) => {
      const hSide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, baseW * 0.88), megaSteelMat);
      hSide.position.set(xOff, yTop, 0);
      g.add(hSide);
    });
  }

  // Luminous vertical neon rail facing the arena (+Z local)
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, height * 0.68, 0.12),
    useGoldStrip ? pylonGoldStripMat : pylonCyanStripMat
  );
  strip.position.set(0, height * 0.52, legOff + 0.14);
  g.add(strip);

  // Cantilevered upper stadium floodlight gantry arm angling inward (+Z)
  const armGroup = new THREE.Group();
  armGroup.position.set(0, height - 2.6, legOff);
  armGroup.rotation.x = 0.24;
  const armBeam = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.95, armLen), megaSteelMat);
  armBeam.position.z = armLen * 0.5;
  const armBrace = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, armLen * 0.95), megaDarkSteelMat);
  armBrace.position.set(0, -1.65, armLen * 0.42);
  armBrace.rotation.x = -0.34;
  const floodBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.42, 0.65),
    useGoldStrip ? pylonGoldStripMat : pylonCyanStripMat
  );
  floodBar.position.set(0, -0.35, armLen - 0.5);
  armGroup.add(armBeam, armBrace, floodBar);
  g.add(armGroup);

  // Aviation crown beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), pylonBeaconMat);
  beacon.position.set(0, height + 0.45, 0);
  g.add(beacon);

  return g;
}

// 6 Monumental Stadium Truss Mega-Pylons surrounding the courtyard & framing the Boombox Stage
const megaPylonSpecs = [
  { pos: [-13.5, 0, -16.5], h: 31, arm: 9.5, gold: false },
  { pos: [  0.8, 0, -21.5], h: 35, arm: 10.5, gold: true },
  { pos: [ 15.2, 0, -15.5], h: 30, arm: 9.5, gold: false },
  { pos: [ 19.8, 0,   2.5], h: 27, arm: 8.5, gold: true },
  { pos: [-18.5, 0,   4.5], h: 28, arm: 8.5, gold: false },
  { pos: [  2.5, 0,  22.5], h: 26, arm: 8.0, gold: true }
];
const megaSpotCones = [];

// Sleek, crisp Fresnel volumetric stadium spotlight shafts (ZERO milky washout across fighters!)
const megaVolBeamGeo = new THREE.CylinderGeometry(0.16, 2.15, 28.0, 18, 1, true);
megaVolBeamGeo.translate(0, -14.0, 0);

function createMegaSpotMaterial(hex, phase) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uColor: { value: new THREE.Color(hex) },
      uPhase: { value: phase },
      uOpacity: { value: 0.085 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vNormalV = normalize(normalMatrix * normal);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uBeat;
      uniform vec3 uColor;
      uniform float uPhase;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        float axial = clamp(vUv.y, 0.0, 1.0);
        float topSoft = smoothstep(1.0, 0.85, axial);
        float botFade = smoothstep(0.0, 0.48, axial);
        float ndv = abs(dot(normalize(vNormalV), normalize(vViewPos)));
        float softEdge = pow(smoothstep(0.06, 0.94, ndv), 3.0);
        float shimmer = 0.85 + 0.15 * sin(vUv.x * 12.566 + uTime * 1.2 + uPhase);
        float groundMask = smoothstep(2.4, 7.5, vWorldPos.y);
        vec3 col = clamp(uColor * (0.92 + 0.35 * ndv), vec3(0.0), vec3(3.2));
        float a = clamp(softEdge * topSoft * botFade * shimmer * groundMask * uOpacity * (0.85 + 0.38 * uBeat), 0.0, 0.14);
        gl_FragColor = vec4(col, a);
      }
    `
  });
}

const megaPylonHolders = [];
megaPylonSpecs.forEach((sp, idx) => {
  const holder = new THREE.Group();
  holder.position.set(sp.pos[0], 0, sp.pos[2]);
  holder.lookAt(0, 0, 1.0);
  const proceduralPylon = buildMegaTrussPylon(sp.h, sp.arm, sp.gold);
  holder.add(proceduralPylon);
  kronosCinemaGroup.add(holder);
  megaPylonHolders.push({ holder, proceduralPylon, spec: sp });

  // Attach dramatic volumetric stadium spotlight cone descending from gantry tip into the arena haze
  const spotPivot = new THREE.Group();
  const dirToCenter = new THREE.Vector3(-sp.pos[0], 0, 1.0 - sp.pos[2]).normalize();
  spotPivot.position.set(
    sp.pos[0] + dirToCenter.x * (sp.arm * 0.85),
    sp.h - 4.4,
    sp.pos[2] + dirToCenter.z * (sp.arm * 0.85)
  );
  const coneMat = createMegaSpotMaterial(sp.gold ? 0xffcf58 : 0x28e5ff, idx * 1.15);
  const coneMesh = new THREE.Mesh(megaVolBeamGeo, coneMat);
  coneMesh.userData.skipWireframe = true;
  spotPivot.add(coneMesh);
  kronosCinemaGroup.add(spotPivot);

  const baseTarget = new THREE.Vector3(
    (idx % 2 === 0 ? -4.8 : 4.8),
    4.2,
    (idx < 3 ? -4.5 : -1.5)
  );
  megaSpotCones.push({ pivot: spotPivot, mat: coneMat, baseTarget, phase: idx * 1.25, gold: sp.gold });
});

// Upgrade all 6 perimeter mega-pylons with Blender 4.5 sculpted `./assets/craft-v3/kronos_mega_pylon.glb`!
loadGLBAsset('./assets/craft-v3/kronos_mega_pylon.glb').then(({ scene: pylonGlb }) => {
  if (!pylonGlb) return;
  megaPylonHolders.forEach(({ holder, proceduralPylon, spec }) => {
    const inst = pylonGlb.clone(true);
    const scaleY = spec.h / 22.2;
    inst.scale.set(scaleY * 0.96, scaleY, scaleY * 0.96);
    // GLB forward is -Z; rotate Y by PI so cantilevered gantry arm angles inward toward the arena (+Z of lookAt)
    inst.rotation.y = Math.PI;
    inst.traverse((n) => {
      if (n.isMesh && n.material) {
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        mats.forEach((m) => {
          if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.65;
        });
      }
    });
    holder.add(inst);
    proceduralPylon.visible = false;
  });
  if (postProcessing && postProcessing.tagSceneLayers) {
    postProcessing.tagSceneLayers(scene);
  }
}).catch(() => {});

// Elevated Overhead Industrial Bridge Trusses linking the northern stadium pylons behind the Boombox Stage
{
  const bridgeSpecs = [
    { from: [-13.5, 19.5, -16.5], to: [0.8, 22.0, -21.5] },
    { from: [0.8, 22.0, -21.5], to: [15.2, 19.5, -15.5] },
    { from: [15.2, 18.0, -15.5], to: [19.8, 17.5, 2.5] },
    { from: [-13.5, 18.0, -16.5], to: [-18.5, 17.5, 4.5] }
  ];
  bridgeSpecs.forEach(({ from, to }, idx) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const span = new THREE.Group();
    span.position.copy(mid);
    span.lookAt(b);
    const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, len), megaSteelMat);
    topChord.position.y = 0.65;
    const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, len), megaDarkSteelMat);
    botChord.position.y = -0.65;
    const neonRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, len * 0.88),
      idx % 2 === 0 ? pylonCyanStripMat : pylonGoldStripMat
    );
    neonRail.position.set(0, -0.82, 0);
    span.add(topChord, botChord, neonRail);
    kronosCinemaGroup.add(span);
  });
}

// 4. Towering Glowing Cyberpunk Skyline Megablocks (34 skyscrapers encircling horizon 360°)
const skylineShaderUniforms = {
  uTime: { value: 0 },
  uBeat: { value: 0 },
  uFogColor: { value: new THREE.Color(0x0d142b) },
  uFogDensity: { value: 0.0082 },
  uGlowA: { value: new THREE.Color(0x24e5ff) },
  uGlowB: { value: new THREE.Color(0xffc952) },
  uGlowC: { value: new THREE.Color(0xff2a85) }
};

const skylineFacadeMat = new THREE.ShaderMaterial({
  uniforms: skylineShaderUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec2 vUv;
    varying float vViewDist;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      vec4 mv = viewMatrix * wp;
      vViewDist = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform float uTime;
    uniform float uBeat;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform vec3 uGlowA;
    uniform vec3 uGlowB;
    uniform vec3 uGlowC;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec2 vUv;
    varying float vViewDist;

    float bHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec3 N = normalize(vWorldNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      float isRoof = step(0.75, abs(N.y));
      // Deep brutalist architectural concrete & dark steel silhouette with subtle grazing rim against backlit clouds
      float heightGrad = clamp(vWorldPos.y / 64.0, 0.0, 1.0);
      float edgeFresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 3.0);
      vec3 base = mix(vec3(0.016, 0.020, 0.038), vec3(0.036, 0.046, 0.076), heightGrad);
      base += mix(uGlowA, uFogColor * 1.6, 0.65) * edgeFresnel * 0.14;

      // Fine architectural curtain-wall glazing with real structural mullions, floor spandrel slabs & corner concrete pilasters!
      float faceCoord = abs(N.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      float cornerPilaster = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
      vec2 grid = vec2(faceCoord * 1.38, vWorldPos.y * 0.78);
      vec2 cell = floor(grid);
      vec2 f = fract(grid);

      // Horizontal structural floor spandrel + recessed fine window bay + thin vertical mullion bar
      float spandrel = step(0.26, f.y) * step(f.y, 0.80);
      float mullion = step(0.12, f.x) * step(f.x, 0.88) * (1.0 - step(0.47, f.x) * step(f.x, 0.53));
      float winGlass = spandrel * mullion * cornerPilaster * (1.0 - isRoof);

      // Subtle cool reflective sky sheen on unlit glass bays so tower architecture reads solid & unmistakable
      base += vec3(0.032, 0.052, 0.095) * winGlass * (0.35 + 0.65 * heightGrad);

      // Floor-level & office-room occupancy (realistic 30% occupancy with blind-height variance, warm 2700K & cool 5500K!)
      float towerId = floor(vWorldPos.x * 0.07) * 19.0 + floor(vWorldPos.z * 0.07) * 37.0;
      float floorHash = bHash(vec2(towerId, cell.y));
      float roomHash = bHash(cell + vec2(towerId * 0.17, floorHash * 11.0));
      float blindCut = step(0.26 + roomHash * 0.24, f.y);
      float lit = step(0.66, roomHash) * step(0.28, floorHash) * blindCut * step(5.0, vWorldPos.y);

      vec3 warm2700K = vec3(1.0, 0.78, 0.48);
      vec3 cool5500K = vec3(0.76, 0.90, 1.0);
      vec3 winTint = roomHash > 0.93 ? uGlowA : (roomHash > 0.84 ? cool5500K : mix(warm2700K, uGlowC, step(0.95, floorHash)));
      float winFadeV = 0.72 + 0.28 * smoothstep(0.26, 0.78, f.y);
      vec3 col = base + winTint * winGlass * lit * winFadeV * 0.92;

      // Crisp horizontal mechanical floor ledge & luminous neon crown accent near top of each skyscraper
      float mechBand = smoothstep(0.46, 0.49, fract(vUv.y * 3.0)) * (1.0 - smoothstep(0.51, 0.54, fract(vUv.y * 3.0))) * (1.0 - isRoof);
      col *= (1.0 - mechBand * 0.45);
      float crownBand = smoothstep(0.94, 0.965, vUv.y) * (1.0 - smoothstep(0.975, 0.992, vUv.y)) * (1.0 - isRoof);
      vec3 crownCol = bHash(vec2(towerId, 7.1)) > 0.5 ? uGlowA : uGlowB;
      col += crownCol * crownBand * (1.15 + 0.30 * uBeat);

      // Smooth exponential aerial-perspective fog blending distant towers naturally into glowing cloud horizon
      float fogF = 1.0 - exp(-pow(vViewDist * uFogDensity * 0.98, 1.55));
      col = mix(col, uFogColor * 1.15, clamp(fogF, 0.0, 0.88));
      col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(10.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `
});

{
  let seed = 92051;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const towerCount = 34;
  for (let i = 0; i < towerCount; i++) {
    const ang = (i / towerCount) * Math.PI * 2 + (rand() - 0.5) * 0.10;
    const dist = 36 + rand() * 58;
    const w = 6.5 + rand() * 11.5;
    const d = 6.5 + rand() * 11.5;
    // Extra dramatic tall heroic arcologies behind the Boombox Stage (-Z)
    const northHeroBoost = Math.max(0, -Math.cos(ang)) * 22.0;
    const h = 24 + rand() * 38 + northHeroBoost;

    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skylineFacadeMat);
    tower.position.set(Math.sin(ang) * dist, h * 0.5 - 1.0, Math.cos(ang) * dist);
    tower.rotation.y = (rand() - 0.5) * 0.35;
    kronosCinemaGroup.add(tower);

    // Vertical neon cyber-kanban accent blade on northern hero megatowers
    if (northHeroBoost > 8.0 && i % 2 === 0) {
      const signH = h * 0.36;
      const signBlade = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, signH, 1.45),
        i % 4 === 0 ? pylonCyanStripMat : pylonGoldStripMat
      );
      signBlade.position.set(
        tower.position.x + Math.cos(tower.rotation.y) * (w * 0.52),
        h * 0.56,
        tower.position.z - Math.sin(tower.rotation.y) * (w * 0.52)
      );
      signBlade.rotation.y = tower.rotation.y;
      kronosCinemaGroup.add(signBlade);
    }

    // Stepped cyberpunk crown / rooftop mechanical penthouse & antenna spire on hero monoliths
    if (i % 3 === 0) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, h * 0.18, d * 0.58), skylineFacadeMat);
      cap.position.set(tower.position.x, h + h * 0.08 - 1.0, tower.position.z);
      cap.rotation.y = tower.rotation.y;
      kronosCinemaGroup.add(cap);

      const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, 2.4, d * 0.28), megaDarkSteelMat);
      hvac.position.set(tower.position.x + w * 0.12, h + h * 0.17 + 0.2, tower.position.z);
      kronosCinemaGroup.add(hvac);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.24, 9.5, 6), megaSteelMat);
      spire.position.set(tower.position.x, h + h * 0.17 + 3.6, tower.position.z);
      kronosCinemaGroup.add(spire);

      const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), pylonBeaconMat);
      tipBeacon.position.set(tower.position.x, h + h * 0.17 + 8.5, tower.position.z);
      kronosCinemaGroup.add(tipBeacon);
    }
  }
}

// 5. Floating Atmospheric Bokeh Motes & Neon Rain Streaks (skipWireframe = true)
const kronosRainData = (() => {
  const count = IS_LOW_TIER ? 140 : 320;
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 34;
    pos[i * 3 + 1] = 0.6 + Math.random() * 18;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 34;
    vel[i] = 1.6 + Math.random() * 4.5;
  }
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  geo.setAttribute('position', attr);

  // Soft circular luminous bokeh particle texture
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(24, 24, 2, 24, 24, 22);
  grad.addColorStop(0.0, 'rgba(255, 252, 240, 1.0)');
  grad.addColorStop(0.35, 'rgba(140, 232, 255, 0.65)');
  grad.addColorStop(0.75, 'rgba(255, 208, 120, 0.22)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.PointsMaterial({
    color: 0xb8f0ff,
    map: tex,
    size: 0.14,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.skipWireframe = true;
  kronosCinemaGroup.add(pts);
  return { pts, pos, vel, attr, mat, count };
})();

// 6. Live Architectural Wireframe Sweep (`Shift+W` / mobile `WIRE` button)
const kronosWireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0x24e5ff,
  secondaryHex: 0xffe042,
  backdropHex: 0x060a14,
  maxDist: 145.0
});

// 7. Cinema Auto-Tour Director Cam (4 Curated Stops strictly INSIDE perimeter barricades — zero fence clipping!)
const KRONOS_TOUR_STOPS = [
  // 0: Low-Angle Arena Wide Sweep (inside courtyard ring: unobstructed wet-mirror floor, fighters, Boombox Stage & skyline!)
  {
    name: 'Low-Angle Arena Wide',
    pos: new THREE.Vector3(-4.5, 2.75, 5.45),
    lookAt: new THREE.Vector3(0.35, 2.35, -3.2),
    fov: 52,
    dof: false,
    aperture: 5.6,
    focalMm: 34,
    orbitAmpX: 1.05,
    orbitAmpY: 0.22,
    orbitSpeed: 0.24
  },
  // 1: Macro DJ Kronos Booth Close-Up (heroic wider framing showcasing 4x12 Marshall cabs, bolted Kevlar woofer, VU meters, dark anodized DJ console & active DJ Kronos!)
  {
    name: 'Macro DJ Kronos Booth',
    pos: new THREE.Vector3(-0.42, 3.10, 0.56),
    lookAt: new THREE.Vector3(0.08, 2.50, -4.85),
    fov: 46,
    dof: true,
    focusOnDj: true,
    aperture: 4.0,
    focalMm: 44,
    orbitAmpX: 0.34,
    orbitAmpY: 0.08,
    orbitSpeed: 0.30
  },
  // 2: Fighter Cypher Low-Angle Close-Up (shallow f/2.8 Bokeh DoF!)
  {
    name: 'Fighter Cypher Close-Up',
    pos: new THREE.Vector3(-2.35, 1.38, 4.05),
    lookAt: new THREE.Vector3(-0.10, 1.12, 1.25),
    fov: 40,
    dof: true,
    aperture: 2.8,
    focalMm: 58,
    orbitAmpX: 0.75,
    orbitAmpY: 0.14,
    orbitSpeed: 0.32
  },
  // 3: Monumental Brutalist Neon Skyline Wide (elevated above perimeter fence — full truss pylons + cyberpunk skyline!)
  {
    name: 'Brutalist Neon Skyline',
    pos: new THREE.Vector3(-5.6, 4.15, 6.2),
    lookAt: new THREE.Vector3(0.6, 6.8, -9.0),
    fov: 56,
    dof: false,
    aperture: 6.4,
    focalMm: 30,
    orbitAmpX: 1.2,
    orbitAmpY: 0.30,
    orbitSpeed: 0.22
  }
];

const kronosCinemaState = {
  autoTour: true,
  tourStopIdx: 0,
  tourTimer: 0,
  uiHidden: false,
  rainIntensity: 0.22,
  tourCamInitialized: false,
  tourCurPos: KRONOS_TOUR_STOPS[0].pos.clone(),
  tourCurLook: KRONOS_TOUR_STOPS[0].lookAt.clone(),
  tourCurFov: KRONOS_TOUR_STOPS[0].fov
};

function applyKronosAtmosphere(idxOrKey) {
  let nextIdx = kronosAtmoIndex;
  if (typeof idxOrKey === 'number') {
    nextIdx = ((Math.round(idxOrKey) % KRONOS_ATMOSPHERES.length) + KRONOS_ATMOSPHERES.length) % KRONOS_ATMOSPHERES.length;
  } else if (typeof idxOrKey === 'string') {
    const found = KRONOS_ATMOSPHERES.findIndex((a) => a.key === idxOrKey || a.label.toLowerCase() === idxOrKey.toLowerCase());
    if (found >= 0) nextIdx = found;
  }
  kronosAtmoIndex = nextIdx;
  const cfg = KRONOS_ATMOSPHERES[kronosAtmoIndex];

  scene.background.setHex(cfg.bgHex);
  scene.fog.color.setHex(cfg.fogHex);
  scene.fog.density = cfg.fogDensity;

  skyDomeUniforms.uZenith.value.setHex(cfg.skyZenith);
  skyDomeUniforms.uMid.value.setHex(cfg.skyMid);
  skyDomeUniforms.uHorizon.value.setHex(cfg.skyHorizon);
  skyDomeUniforms.uGlow.value.setHex(cfg.skyGlow);
  skyDomeUniforms.uSun.value.setHex(cfg.skySun);

  skylineShaderUniforms.uFogColor.value.setHex(cfg.fogHex);
  skylineShaderUniforms.uFogDensity.value = cfg.fogDensity;
  skylineShaderUniforms.uGlowA.value.setHex(cfg.skyGlow);
  skylineShaderUniforms.uGlowB.value.setHex(cfg.skySun);

  wetMirrorUniforms.uSkyHorizon.value.setHex(cfg.skyHorizon);
  wetMirrorUniforms.uSkyZenith.value.setHex(cfg.skyZenith);
  wetMirrorUniforms.uWetBoost.value = cfg.wetBoost;

  keyLight.color.setHex(cfg.keyHex);
  keyLight.intensity = cfg.keyInt;
  hemiLight.color.setHex(cfg.hemiSky);
  hemiLight.groundColor.setHex(cfg.hemiGnd);
  characterRimLight.color.setHex(cfg.rimCyan);
  characterGoldRimLight.color.setHex(cfg.rimGold);

  kronosCinemaState.rainIntensity = cfg.rainIntensity;
  kronosRainData.mat.opacity = 0.24 + cfg.rainIntensity * 0.34;
  kronosRainData.mat.size = cfg.rainIntensity > 0.6 ? 0.18 : 0.13;

  rebuildKronosEnvironment(cfg);
  kronosWireSweep.setPalette(cfg.wireAccent, cfg.wireSecondary, 0x060a14);

  if (postProcessing && postProcessing.setAtmosphereGrade) {
    postProcessing.setAtmosphereGrade({
      exposureEV: cfg.exposureEV,
      bloomStrength: cfg.bloomStrength,
      warmth: cfg.warmth,
      saturation: cfg.saturation
    });
  }

  const dockAtmoBtn = document.getElementById('btn-kronos-atmo');
  if (dockAtmoBtn) dockAtmoBtn.textContent = cfg.label;
  const hudAtmoBtn = document.getElementById('btn-hud-atmo');
  if (hudAtmoBtn) hudAtmoBtn.textContent = cfg.shortLabel;
  return cfg;
}

function setKronosTourStop(idx, snap = false) {
  kronosCinemaState.tourStopIdx = ((Math.round(Number(idx) || 0) % KRONOS_TOUR_STOPS.length) + KRONOS_TOUR_STOPS.length) % KRONOS_TOUR_STOPS.length;
  kronosCinemaState.tourTimer = 0;
  kronosCinemaState.autoTour = true;
  if (snap) kronosCinemaState.tourCamInitialized = false;
  syncKronosTourUi();
  return KRONOS_TOUR_STOPS[kronosCinemaState.tourStopIdx];
}

function toggleKronosAutoTour(forceVal = null) {
  kronosCinemaState.autoTour = typeof forceVal === 'boolean' ? forceVal : !kronosCinemaState.autoTour;
  if (!kronosCinemaState.autoTour && postProcessing && postProcessing.setDof) {
    postProcessing.setDof({ enabled: false });
  }
  syncKronosTourUi();
  return kronosCinemaState.autoTour;
}

function syncKronosTourUi() {
  const b1 = document.getElementById('btn-kronos-tour');
  if (b1 && b1.dataset) b1.dataset.active = String(kronosCinemaState.autoTour);
  const b2 = document.getElementById('btn-hud-tour');
  if (b2) b2.classList.toggle('active', kronosCinemaState.autoTour);
}

function toggleKronosHideUi(forceVal = null) {
  kronosCinemaState.uiHidden = typeof forceVal === 'boolean' ? forceVal : !kronosCinemaState.uiHidden;
  document.body.classList.toggle('ui-hidden', kronosCinemaState.uiHidden);
  return kronosCinemaState.uiHidden;
}

applyKronosAtmosphere(0);
whenKronosV2AssetsReady().then(() => {
  scene.userData.kronosV2Ready = true;
  if (postProcessing && postProcessing.tagSceneLayers) {
    postProcessing.tagSceneLayers(scene);
  }
});
if (postProcessing && postProcessing.tagSceneLayers) {
  postProcessing.tagSceneLayers(scene);
}
_bootTiming.afterStage = performance.now();

// ============================================================================
// 4. CHALLENGER, BOSS DJ KRONOS, BRUISERS & DEFERRED INSTANCED CROWD
// ============================================================================
setBootProgress('Rigging Challenger & Boss DJ Kronos…');
const challengerRig = buildChallengerModel();
challengerRig.root.position.set(-0.46, 0, 1.68);
challengerRig.root.scale.setScalar(1.02);
scene.add(challengerRig.root);

const kickSmear = buildPersistentKickSmearRig(challengerRig.root);

// Kick trail: a ribbon drawn through the foot's actual positions over the last frames, so the
// smear follows the clip's path instead of a fixed crescent plane.
function createFootTrail(sceneRef, maxPoints = 14, width = 0.13) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(maxPoints * 2 * 3);
  const col = new Float32Array(maxPoints * 2 * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const idx = [];
  for (let i = 0; i < maxPoints - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, b, c, b, d, c);
  }
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData.noOutline = true;
  sceneRef.add(mesh);
  const pts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let fade = 0;
  function rebuild() {
    const n = pts.length;
    for (let i = 0; i < maxPoints; i++) {
      const k = Math.min(i, n - 1);
      const p = pts[k];
      if (!p) continue;
      const q = pts[Math.max(0, k - 1)];
      dir.subVectors(p, q);
      if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
      side.crossVectors(dir.normalize(), up).normalize();
      const w = width * (k / Math.max(1, n - 1)) * fade;
      const o = i * 6;
      pos[o] = p.x - side.x * w; pos[o + 1] = p.y - side.y * w; pos[o + 2] = p.z - side.z * w;
      pos[o + 3] = p.x + side.x * w; pos[o + 4] = p.y + side.y * w; pos[o + 5] = p.z + side.z * w;
      const alpha = Math.pow(k / Math.max(1, n - 1), 1.5) * fade;
      const c = i * 8;
      col[c] = 1.0; col[c + 1] = 1.0; col[c + 2] = 1.0; col[c + 3] = alpha;
      col[c + 4] = 0.55; col[c + 5] = 0.95; col[c + 6] = 1.0; col[c + 7] = alpha;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }
  return {
    mesh,
    sample(worldPos, strength = 1.0) {
      fade = Math.min(1, strength);
      if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(worldPos) > 1e-6) {
        pts.push(worldPos.clone());
        if (pts.length > maxPoints) pts.shift();
      }
      mesh.visible = pts.length > 1;
      rebuild();
    },
    release(rawDt) {
      if (!mesh.visible) return;
      fade -= rawDt * 6.5;
      if (fade <= 0 || pts.length < 2) { mesh.visible = false; pts.length = 0; fade = 0; return; }
      rebuild();
    },
    hide() { mesh.visible = false; pts.length = 0; fade = 0; }
  };
}
const footTrail = createFootTrail(scene);
const _footWorld = new THREE.Vector3();

// Authored fight clips (assets/models/kronos-clips-challenger.glb, animation-only) drive the
// hand-built Challenger through an AnimationMixer. The hand-built rig keeps its meshes; only four
// pivots (spine, neck, shoulders) are inserted so every clip track binds by name.
/**
 * Attaches the authored clips of one fighter type to a hand-built rig: conform the hierarchy to
 * the clip skeleton, build an AnimationMixer, keep hips translation only for the idle dances
 * (enemy launch/knockback physics owns the hips otherwise).
 */
// Generated, textured bodies (assets/models/<type>-skinned.glb) replace the procedural meshes; the
// hand-built joint Groups stay the skeleton so clips, the pose blender and knockback physics still
// drive everything. ?skinned=0 keeps the procedural bodies for A/B checks.
const SKINNED_BODIES = !/[?&]skinned=0(&|$)/.test(window.location.search);
// Fighters whose generated body has shipped (assets/models/<type>-skinned.glb). Kronos and the
// Bruiser join once their meshes come out of the pipeline.
const SKINNED_BODY_TYPES = new Set(['challenger', 'kronos', 'bruiser']);
const SKINNED_BODY_SELF_LIGHT = 0.09;   // keeps fighter hue vivid against dark Berlin club concrete while preserving 2-band cel shadow read
let _skinnedBodyGradientMap = null;
function getSkinnedBodyGradientMap() {
  if (_skinnedBodyGradientMap) return _skinnedBodyGradientMap;
  const tex = new THREE.DataTexture(new Uint8Array([118, 255]), 2, 1, THREE.RedFormat);   // hard two-tone: shadow at 46 %
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  _skinnedBodyGradientMap = tex;
  return _skinnedBodyGradientMap;
}
const _skinnedBodyMissing = new Set();
const _bruiserVariantTexCache = new Map();
function getRecoloredBruiserTexture(baseMap, variantKey) {
  if (!baseMap || !baseMap.image) return baseMap;
  if (_bruiserVariantTexCache.has(variantKey)) return _bruiserVariantTexCache.get(variantKey);
  try {
    const img = baseMap.image;
    const w = img.width || 512;
    const h = img.height || 512;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // Deepen Rival #1's natural skin tone subtly toward warm bronze so Rival #0 & Rival #1 look distinctly different!
      const isWarmSkin = r > 118 && g > 72 && b > 48 && r > g && g >= b - 8 && (r - g) < 78 && (r / Math.max(1, g)) < 1.56;
      if (isWarmSkin) {
        d[i] = Math.round(r * 0.84);
        d[i + 1] = Math.round(g * 0.78);
        d[i + 2] = Math.round(b * 0.74);
        continue;
      }
      // 1. Shift deep crimson shirt/vest fabric (high R, low G & B) -> vivid street gold/amber jersey!
      if (r > 96 && g < 88 && b < 88 && r > g * 1.48 && r > b * 1.48) {
        d[i] = Math.min(255, Math.round(r * 1.05 + 22));
        d[i + 1] = Math.min(255, Math.round(r * 0.78 + 16));
        d[i + 2] = Math.min(255, Math.round(b * 0.55 + 10));
      } else if (r < 92 && g < 92 && b < 102 && (r + g + b) > 28) {
        // 2. Shift dark black/charcoal leather jacket & cargos -> rich weathered tactical olive-slate bomber!
        d[i] = Math.min(255, Math.round(r * 0.86 + 10));
        d[i + 1] = Math.min(255, Math.round(g * 1.16 + 18));
        d[i + 2] = Math.min(255, Math.round(b * 0.88 + 8));
      }
    }
    ctx.putImageData(id, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.flipY = baseMap.flipY;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    _bruiserVariantTexCache.set(variantKey, tex);
    return tex;
  } catch (_) {
    return baseMap;
  }
}

async function attachSkinnedBody(rig, type, variantIdx = 0) {
  if (!SKINNED_BODIES || !SKINNED_BODY_TYPES.has(type) || _skinnedBodyMissing.has(type)) return null;
  try {
    const { scene: bodyScene } = await loadGLBAsset(`./assets/models/${type}-skinned.glb?v=20261019g`);
    // Hi-Fi Rush read: the projected art already carries its own shading, so the generated bodies
    // get a flat two-band ramp (lit / 46 % shadow) + crisp rim edge + gentle self-light so fighters pop cleanly.
    applyKronosToonSkinning(bodyScene, { castShadow: true, receiveShadow: true, gradientMap: getSkinnedBodyGradientMap(), rimIntensity: 0.52, creviceAO: 0.0 });
    const isCobaltBruiser = type === 'bruiser' && (variantIdx % 2 === 1);
    bodyScene.traverse((n) => {
      if (!n.isMesh && !n.isSkinnedMesh) return;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      const nextMats = mats.map((orig) => {
        if (!orig || !orig.isMeshToonMaterial) return orig;
        const m = isCobaltBruiser ? orig.clone() : orig;
        if (isCobaltBruiser && m.map) {
          m.map = getRecoloredBruiserTexture(m.map, 'cobalt_vanguard');
        }
        if (m.map) { m.emissiveMap = m.map; m.emissive.setScalar(SKINNED_BODY_SELF_LIGHT); }
        m.needsUpdate = true;
        return m;
      });
      n.material = Array.isArray(n.material) ? nextMats : nextMats[0];
    });
    const report = bindSkinnedBodyToRig(rig, bodyScene);
    rig.skinnedBodyReport = report;
    // Differentiate Rival #1's head/face silhouette cleanly using EXACT measured bruiser-skinned.glb vertex bounds
    // (head bone [0, 1.926, -0.016], crown y_local=+0.114, face front z_local=+0.193, eyes y_local=-0.005)
    // Tailored flush olive knit watch-cap beanie + dual-lens street sunglasses + matte neck gaiter (ZERO boxy blocks or floating armor!)
    if (type === 'bruiser' && isCobaltBruiser && rig.headGroup && !rig.headGroup.getObjectByName('RivalTacticalHeadgear')) {
      const hg = new THREE.Group();
      hg.name = 'RivalTacticalHeadgear';
      const beanieMat = new THREE.MeshStandardMaterial({ color: 0x1b2920, roughness: 0.88, metalness: 0.04 });
      const trimGoldMat = new THREE.MeshStandardMaterial({ color: 0xc89228, roughness: 0.50, metalness: 0.35 });
      const shadeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.14, metalness: 0.88, envMapIntensity: 1.7 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1e28, roughness: 0.42, metalness: 0.65 });
      const gaiterMat = new THREE.MeshStandardMaterial({ color: 0x16201a, roughness: 0.90, metalness: 0.02 });
      // Flush fitted knit watch-cap beanie hugging brow & skull crown cleanly
      const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.124, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
      capDome.scale.set(1.01, 0.94, 1.10);
      capDome.position.set(0, 0.012, 0.042);
      const capCuff = new THREE.Mesh(new THREE.TorusGeometry(0.120, 0.020, 8, 22), beanieMat);
      capCuff.rotation.x = Math.PI * 0.5;
      capCuff.scale.set(1.01, 1.10, 1.0);
      capCuff.position.set(0, 0.012, 0.042);
      const capPatch = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.010), trimGoldMat);
      capPatch.position.set(0.068, 0.014, 0.168);
      capPatch.rotation.y = 0.45;
      // Sleek dual-lens dark streetwear sunglasses contoured tightly across eyes (NOT a flat block!)
      const lensGeo = new THREE.BoxGeometry(0.064, 0.030, 0.016);
      const lensL = new THREE.Mesh(lensGeo, shadeMat);
      lensL.position.set(-0.044, -0.014, 0.168);
      lensL.rotation.y = -0.20;
      const lensR = new THREE.Mesh(lensGeo, shadeMat);
      lensR.position.set(0.044, -0.014, 0.168);
      lensR.rotation.y = 0.20;
      const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.008, 0.012), frameMat);
      noseBridge.position.set(0, -0.009, 0.176);
      const templeGeo = new THREE.BoxGeometry(0.010, 0.011, 0.128);
      const templeL = new THREE.Mesh(templeGeo, frameMat);
      templeL.position.set(-0.080, -0.010, 0.106);
      const templeR = new THREE.Mesh(templeGeo, frameMat);
      templeR.position.set(0.080, -0.010, 0.106);
      // Matte charcoal-olive streetwear neck-gaiter collar tucked neatly below jawline
      const neckScarf = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.026, 10, 18), gaiterMat);
      neckScarf.rotation.x = Math.PI * 0.5;
      neckScarf.scale.set(1.06, 1.12, 1.0);
      neckScarf.position.set(0, -0.104, 0.026);
      hg.add(capDome, capCuff, capPatch, lensL, lensR, noseBridge, templeL, templeR, neckScarf);
      rig.headGroup.add(hg);
    }
    return report;
  } catch (err) {
    _skinnedBodyMissing.add(type);
    console.info(`[kronos] no skinned body for ${type}; keeping the procedural mesh`, err && err.message ? err.message : err);
    return null;
  }
}

// Authored walk / run cycles (tools/character-pipeline/author_locomotion.py). Rotation-only so the
// same clips drive every fighter; position and scale tracks are dropped on load.
let _locomotionClipsPromise = null;
// The cycles are authored for the Challenger, who faces glTF -Z. Enemies face +Z, so their copy is
// the same motion turned 180 degrees about Y: every quaternion (x, y, z, w) becomes (-x, y, -z, w).
function mirrorClipFacing(clip) {
  const c = clip.clone();
  for (const t of c.tracks) {
    if (!/\.quaternion$/.test(t.name)) continue;
    const v = t.values;
    for (let i = 0; i < v.length; i += 4) { v[i] = -v[i]; v[i + 2] = -v[i + 2]; }
  }
  return c;
}
function loadLocomotionClips(mirrorForPlusZ = false) {
  if (!_locomotionClipsPromise) {
    _locomotionClipsPromise = loadGLBAsset(`./assets/models/kronos-clips-locomotion.glb?v=20261019g`).then(({ animations }) =>
      animations.map((clip) => {
        const c = clip.clone();
        c.tracks = c.tracks.filter((t) => /\.quaternion$/.test(t.name));
        return c;
      })
    ).catch((err) => {
      console.warn('[kronos] locomotion clips unavailable', err);
      return [];
    });
  }
  return _locomotionClipsPromise.then((clips) => (mirrorForPlusZ ? clips.map(mirrorClipFacing) : clips.map((c) => c.clone())));
}

// How far in front of the root the striking limb is on each move's impact frame, measured from the
// clips themselves so the lunge can put the fist on the body instead of next to it.
function measureStrikeReach(rig) {
  if (!rig || !rig.sampleClipAt || !rig.clips) return;
  const probes = { 'punch-jab': ['jab', 'leftHand'], 'punch-cross': ['cross', 'rightHand'], 'punch-uppercut': ['uppercut', 'rightHand'], 'finisher': ['uppercut', 'rightHand'], 'kick': ['kick', 'rightAnkle'] };
  const reach = {};
  const world = new THREE.Vector3();
  const local = new THREE.Vector3();
  const savedQuat = rig.root.quaternion.clone();
  rig.root.quaternion.identity();
  for (const [moveKey, [clipName, limb]] of Object.entries(probes)) {
    const meta = _clipManifest && _clipManifest.clips && _clipManifest.clips[clipName];
    const impactFrame = meta && meta.impactFrame !== undefined ? meta.impactFrame : 0.25;
    if (!rig.clips.get(clipName) || !rig[limb]) continue;
    rig.sampleClipAt(clipName, impactFrame);
    rig[limb].getWorldPosition(world);
    rig.root.worldToLocal(local.copy(world));
    reach[moveKey] = Math.max(0.3, -local.z);   // the Challenger faces -Z in root space
  }
  rig.root.quaternion.copy(savedQuat);
  rig.mixer.stopAllAction();
  rig.playClip(rig._defaultIdleClip || 'idle-dance', { loop: true, fadeInSec: 0 });
  rig.strikeReach = reach;
  return reach;
}

// Idle <-> walk <-> run by ground speed; cycles lock to the beat grid (walk = 2 beats, run = 1 beat)
// so footfalls land on beats. Returns true when a locomotion clip owns the body this frame.
function updateLocomotionClip(rig, speed, songTime) {
  if (!rig || !rig.clipDriven || !rig.playClip || !rig.clips || !rig.clips.get('walk')) return false;
  const prev = rig._locoSpeed !== undefined ? rig._locoSpeed : speed;
  const sp = rig._locoSpeed = prev + (speed - prev) * 0.35;
  const current = rig._activeClipName;
  const moving = current === 'walk' || current === 'run';
  if (sp < (moving ? 0.22 : 0.38)) return false;
  const clipName = sp > (current === 'run' ? 1.45 : 1.75) ? 'run' : 'walk';
  const chart = audioEngine.getActiveChart();
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const clip = rig.clips.get(clipName);
  const cycleBeats = clipName === 'run' ? 1 : 2;
  const timeScale = clip.duration / (beatSec * cycleBeats);
  if (current !== clipName || !rig._activeAction || !rig._activeAction.isRunning()) {
    const cycleSec = beatSec * cycleBeats;
    const phase = (songTime !== null && songTime !== undefined)
      ? ((((songTime - firstOffset) % cycleSec) + cycleSec) % cycleSec) / cycleSec
      : 0;
    rig.playClip(clipName, { loop: true, fadeInSec: 0.16, timeScale, startTime: phase * clip.duration });
  } else if (rig._activeAction) {
    rig._activeAction.setEffectiveTimeScale(timeScale);
  }
  return true;
}

function groundSpeedOf(entity, dt) {
  const pos = entity.rig.root.position;
  const prev = entity._prevGroundPos || (entity._prevGroundPos = pos.clone());
  const sp = dt > 0 ? Math.hypot(pos.x - prev.x, pos.z - prev.z) / dt : 0;
  prev.copy(pos);
  return sp;
}

// Body flashes (hit confirms, telegraph windows) on the generated bodies' toon materials.
function setBodyEmissive(rig, hex, intensity) {
  const sm = rig && rig.skinnedBody;
  if (!sm) return;
  const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
  for (const m of mats) {
    if (!m || !m.emissive) continue;
    if (!m.userData.baseEmissive) m.userData.baseEmissive = m.emissive.clone();
    m.emissive.copy(m.userData.baseEmissive);
    if (intensity > 0) m.emissive.lerp(new THREE.Color(hex), Math.min(1, intensity));
  }
}
const _bodyFlashes = [];
function flashBody(rig, hex = 0xffffff, sec = 0.09, intensity = 1.0) {
  if (!rig || !rig.skinnedBody) return;
  _bodyFlashes.push({ rig, hex, t: sec, dur: sec, intensity });
}
function updateBodyFlashes(rawDt) {
  for (let i = _bodyFlashes.length - 1; i >= 0; i--) {
    const f = _bodyFlashes[i];
    f.t -= rawDt;
    if (f.t <= 0) { setBodyEmissive(f.rig, f.hex, 0); _bodyFlashes.splice(i, 1); continue; }
    setBodyEmissive(f.rig, f.hex, f.intensity * (f.t / f.dur));
  }
}

async function attachClipsToRig(rig, type, manifest, variantIdx = 0) {
  const { scene, animations } = await loadGLBAsset(`./assets/models/kronos-clips-${type}.glb?v=20261019g`);
  const report = conformRigToClipSkeleton(rig, scene);
  const locomotion = await loadLocomotionClips(type !== 'challenger');
  const clips = (type === 'challenger' ? animations : stripHipsTranslation(animations)).concat(locomotion);
  wrapCharacterRig(rig, {
    animations: clips,
    clipMetadata: manifest && manifest.clips ? manifest.clips : undefined,
    preserveDirectJointProps: true
  });
  rig.clipDriven = true;
  rig.clipType = type;
  rig.clipPivotReport = report;
  rig._defaultIdleClip = type === 'kronos' ? 'boss-idle' : 'idle-dance';
  await attachSkinnedBody(rig, type, variantIdx);
  if (type === 'challenger') measureStrikeReach(rig);
  if (report.maxDeviationM > 0.005) {
    console.warn(`[kronos] ${type} rig moved ${report.maxDeviationM} m while conforming to its clip skeleton`, report);
  }
  return clips.length;
}

const _clipPreloadPromise = (async () => {
  const manifest = await loadClipsManifest('./assets/models/clips.json?v=20261019g');
  if (manifest) setBeatWarpClipsManifest(manifest);
  _clipManifest = manifest;
  return attachClipsToRig(challengerRig, 'challenger', manifest);
})().catch((err) => {
  console.warn('[kronos] authored clips unavailable; Challenger falls back to the pose blender', err);
  challengerRig.clipDriven = false;
  return 0;
});
let _clipManifest = null;
let _enemyClipPreloadPromise = null;
function preloadEnemyClips() {
  if (_enemyClipPreloadPromise) return _enemyClipPreloadPromise;
  _enemyClipPreloadPromise = _clipPreloadPromise.then((n) => {
    if (!n || !_clipManifest) return [];
    return Promise.all([
      attachClipsToRig(kronosRig, 'kronos', _clipManifest, 0),
      ...bruisers.map((b) => attachClipsToRig(b.rig, 'bruiser', _clipManifest, b.idx))
    ]);
  }).catch((err) => {
    console.warn('[kronos] enemy clips unavailable; enemies stay on the pose blender', err);
    return [];
  });
  return _enemyClipPreloadPromise;
}

const kronosRig = buildKronosBossModel();
const _djAnchor = boomboxStage.djAnchor || { x: 0, y: 0.90, z: 0.34, scale: 1.06 };
kronosRig.root.position.set(_djAnchor.x, _djAnchor.y, _djAnchor.z);
kronosRig.root.scale.setScalar(_djAnchor.scale);
boomboxStage.soundRigGroup.add(kronosRig.root);

const challengerContactShadow = challengerRig.contactShadowDecal || createContactShadowDecal(1.25, 0.95, 0.50);
scene.add(challengerContactShadow);

const kronosContactShadow = kronosRig.contactShadowDecal || createContactShadowDecal(1.60, 1.20, 0.52);
if (!kronosRig.contactShadowDecal) scene.add(kronosContactShadow);
_bootTiming.afterHeroModels = performance.now();

function createEnemyOverheadBadge(title = 'BRUISER #1') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.236),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.position.set(0, 2.18, 0);

  function update(hp, maxHp, state, labelOverride = null, attackType = null) {
    ctx.clearRect(0, 0, 256, 72);
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const isWindup = state === 'windup' || state === 'striking' ||
                     state === 'windup_combo' || state === 'striking_combo' ||
                     state === 'windup_shockwave' || state === 'shockwave_active';
    const isStunned = state === 'stunned';
    const isCounterStun = state === 'counter_stun';
    const isGuard = state === 'guard';
    const isGuardBreak = state === 'guard_break';

    let bannerFill = 'rgba(14, 16, 26, 0.88)';
    let strokeColor = '#08080c';
    let textColor = '#ffffff';
    let headerTxt = labelOverride || title;

    if (isCounterStun) {
      bannerFill = 'rgba(255, 208, 36, 0.98)';
      strokeColor = '#ff1e38';
      textColor = '#101018';
      headerTxt = labelOverride || '★ COUNTER-STUN PUNISH! ★';
    } else if (isGuard) {
      bannerFill = 'rgba(0, 168, 204, 0.95)';
      strokeColor = '#00e5ff';
      headerTxt = labelOverride || '🛡️ DEFENSIVE GUARD 🛡️';
    } else if (isGuardBreak) {
      bannerFill = 'rgba(255, 140, 0, 0.95)';
      strokeColor = '#ffe042';
      textColor = '#101018';
      headerTxt = labelOverride || '💥 GUARD SHATTERED! 💥';
    } else if (isWindup) {
      if (attackType === 'quick_hook') {
        bannerFill = 'rgba(255, 170, 24, 0.96)';
        strokeColor = '#00e5ff';
        headerTxt = labelOverride || '! QUICK HOOK [A] !';
      } else if (attackType === 'bass_drop' || attackType === 'bass_shockwave' || (labelOverride && labelOverride.includes('BASS DROP'))) {
        bannerFill = 'rgba(255, 30, 56, 0.98)';
        strokeColor = '#ffe042';
        textColor = '#ffffff';
        headerTxt = labelOverride || '! BASS DROP [WEAVE BEAT 3] !';
      } else if (attackType === 'scratch_combo' || attackType === 'mic_drop_combo' || (labelOverride && labelOverride.includes('SCRATCH'))) {
        bannerFill = 'rgba(0, 212, 245, 0.98)';
        strokeColor = '#ffe042';
        textColor = '#0a0c14';
        headerTxt = labelOverride || '! SCRATCH COMBO [WEAVE 3RD] !';
      } else {
        bannerFill = 'rgba(225, 24, 48, 0.96)';
        strokeColor = '#ffe042';
        headerTxt = labelOverride || '! DODGE [A] / COUNTER !';
      }
    } else if (isStunned) {
      bannerFill = 'rgba(255, 208, 36, 0.95)';
      strokeColor = '#ffe042';
      textColor = '#101018';
      headerTxt = labelOverride || '★ STUNNED! STRIKE NOW!';
    }

    ctx.fillStyle = bannerFill;
    ctx.fillRect(14, 4, 228, 30);
    ctx.lineWidth = 3;
    ctx.strokeStyle = strokeColor;
    ctx.strokeRect(14, 4, 228, 30);

    ctx.font = '900 16px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = textColor;
    ctx.fillText(headerTxt, 128, 25);

    ctx.fillStyle = '#0c0d14';
    ctx.fillRect(24, 40, 208, 20);
    ctx.fillStyle = isGuard ? '#00e5ff' : (isWindup ? '#ff2a48' : (ratio > 0.5 ? '#36e86c' : (ratio > 0.25 ? '#ffc424' : '#ff2a3c')));
    ctx.fillRect(27, 43, Math.round(202 * ratio), 14);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(24, 40, 208, 20);

    tex.needsUpdate = true;
  }

  update(100, 100, 'stalking');
  return { mesh, update };
}

const bruisers = [0, 1, 2, 3, 4].map((idx) => {
  const bObj = buildBruiserModel(idx % 2);
  const badge = createEnemyOverheadBadge(`HYPE BRUISER #${idx + 1}`);
  bObj.rig.root.add(badge.mesh);

  const teleGeo = new THREE.RingGeometry(0.42, 0.56, 28);
  teleGeo.rotateX(-Math.PI / 2);
  const teleMat = new THREE.MeshBasicMaterial({
    color: 0xff1e38,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  const teleRing = new THREE.Mesh(teleGeo, teleMat);
  teleRing.position.y = 0.036;
  teleRing.renderOrder = 3;
  bObj.rig.root.add(teleRing);

  const contactShadow = (bObj.rig && bObj.rig.contactShadowDecal) || createContactShadowDecal(1.20, 0.90, 0.50);
  scene.add(contactShadow);
  scene.add(bObj.rig.root);

  return {
    idx,
    isBoss: false,
    ...bObj,
    badge,
    teleRing,
    teleMat,
    contactShadow,
    active: idx < 2,
    hp: 100,
    maxHp: 100,
    state: 'stalking',
    stateTimer: 0,
    windupTotalDur: KRONOS_BEAT_SEC,
    targetStrikeBeat: -1,
    attackType: idx % 2 === 0 ? 'quick_hook' : 'heavy_haymaker',
    isGuarding: false,
    slotIndex: [5, 1, 0, 3, 2][idx] || 0,
    guardCooldown: 3.0 + idx * 1.5,
    attackCooldown: 1.4 + idx * 1.35,
    angle: idx === 0 ? -0.48 : (idx === 1 ? 0.58 : 0.05),
    orbitRadius: idx === 0 ? 1.75 : (idx === 1 ? 1.95 : 1.85),
    strafeDir: idx % 2 === 0 ? 1 : -1,
    flying: null
  };
});

const kronosRingBadge = createEnemyOverheadBadge('★ BOSS DJ KRONOS ★');
kronosRingBadge.mesh.position.set(0, 2.15, 0);
kronosRingBadge.mesh.visible = false;
kronosRig.root.add(kronosRingBadge.mesh);

const kronosTeleGeo = new THREE.RingGeometry(0.55, 0.72, 32);
kronosTeleGeo.rotateX(-Math.PI / 2);
const kronosTeleMat = new THREE.MeshBasicMaterial({
  color: 0xff1e38,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.0,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3
});
const kronosTeleRing = new THREE.Mesh(kronosTeleGeo, kronosTeleMat);
kronosTeleRing.position.y = 0.038;
kronosTeleRing.renderOrder = 3;
kronosRig.root.add(kronosTeleRing);
kronosRig.teleRing = kronosTeleRing;
kronosRig.teleMat = kronosTeleMat;

// Sculpted Anime GLB Streetwear Cypher Crowd (100% real 21-bone skinned anime humans — ZERO primitive sphere/cylinder peg-mannequins!)
const crowdSpectators = [];
let instancedCrowdHandle = null;
const crowdAngles = [-1.32, -1.06, -0.82, -0.58, 1.08, 1.32];

const _crowdTexVariantCache = new Map();
function getCrowdDarkenedTexture(baseMap, tintHex, isChallenger) {
  if (!baseMap || !baseMap.image) return baseMap;
  const key = `${baseMap.uuid}_${tintHex}_${isChallenger ? 1 : 0}`;
  if (_crowdTexVariantCache.has(key)) return _crowdTexVariantCache.get(key);
  try {
    const img = baseMap.image;
    const w = img.width || 512;
    const h = img.height || 512;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const tc = new THREE.Color(tintHex);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      // Subdue high-contrast white skull logo on challenger crowd clones so protagonist stays 100% unique!
      if (isChallenger && r > 175 && g > 175 && b > 175) {
        r *= 0.42; g *= 0.44; b *= 0.50;
      }
      // Shift bright skin/hair/jacket tones cleanly into shadowy nocturnal hip-hop streetwear club lighting!
      const lum = (r * 0.299 + g * 0.587 + b * 0.114);
      const isWarmSkin = r > 120 && r > g * 1.08 && g > b * 1.08;
      if (isWarmSkin) {
        d[i] = Math.round(r * 0.62);
        d[i + 1] = Math.round(g * 0.58);
        d[i + 2] = Math.round(b * 0.56);
      } else {
        const mixT = lum < 145 ? 0.55 : 0.38;
        d[i] = Math.min(255, Math.round((r * (1 - mixT) + lum * tc.r * 1.65 * mixT) * 0.52));
        d[i + 1] = Math.min(255, Math.round((g * (1 - mixT) + lum * tc.g * 1.65 * mixT) * 0.52));
        d[i + 2] = Math.min(255, Math.round((b * (1 - mixT) + lum * tc.b * 1.65 * mixT) * 0.52));
      }
    }
    ctx.putImageData(id, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.flipY = baseMap.flipY;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    _crowdTexVariantCache.set(key, tex);
    return tex;
  } catch (_) {
    return baseMap;
  }
}

function buildDeferredInstancedCrowd() {
  if (instancedCrowdHandle) return;
  const crowdRoot = new THREE.Group();
  crowdRoot.name = 'KronosSculptedAnimeCrowd';
  scene.add(crowdRoot);

  const dancers = [];
  instancedCrowdHandle = {
    root: crowdRoot,
    update(crowdTime, bpm, jumpAmp) {
      const beatRad = crowdTime * (bpm / 60) * Math.PI * 2;
      for (let i = 0; i < dancers.length; i++) {
        const { wrapper, bones, phaseOffset, animMode, isBalcony, baseY, isChallenger } = dancers[i];
        const b = Math.sin(beatRad + phaseOffset);
        const b2 = Math.sin(beatRad * 0.5 + phaseOffset);
        // challenger-skinned.glb faces -Z (rotated Math.PI inside wrapper), so forward arm pitch is +X instead of -X!
        const fwd = isChallenger ? 1 : -1;
        wrapper.position.y = baseY + (isBalcony ? Math.max(0, b) * 0.025 : Math.max(0, b) * jumpAmp * 0.28);
        if (bones.torso) {
          bones.torso.rotation.set(fwd * (isBalcony ? -(0.18 + b * 0.04) : -(0.05 + b * 0.05)), b2 * 0.08, b2 * 0.04);
        }
        if (bones.head) {
          bones.head.rotation.set(fwd * -(0.06 + Math.max(0, b) * 0.14), b2 * 0.12, 0);
        }
        // Keep crowd shoulder rotations super gentle (<= 22°) & bend cleanly at elbows so GLB sleeves stay 100% tear-free!
        if (bones.leftArm && bones.rightArm) {
          if (isBalcony) {
            bones.leftArm.rotation.set(fwd * 0.16, 0.06, 0.06);
            bones.rightArm.rotation.set(fwd * (0.18 + Math.max(0, b) * 0.08), -0.06, -0.06);
            if (bones.leftElbow) bones.leftElbow.rotation.set(fwd * 0.62, 0, 0);
            if (bones.rightElbow) bones.rightElbow.rotation.set(fwd * 0.68, 0, 0);
          } else if (animMode === 0) {
            bones.leftArm.rotation.set(fwd * (0.14 - b * 0.06), 0.06, 0.06);
            bones.rightArm.rotation.set(fwd * (0.20 - b * 0.08), -0.06, -0.06);
            if (bones.leftElbow) bones.leftElbow.rotation.set(fwd * 0.65, 0, 0);
            if (bones.rightElbow) bones.rightElbow.rotation.set(fwd * 0.92, 0, 0);
          } else {
            bones.leftArm.rotation.set(fwd * (0.15 + b * 0.05), 0.08, 0.08);
            bones.rightArm.rotation.set(fwd * (0.15 - b * 0.05), -0.08, -0.08);
            if (bones.leftElbow) bones.leftElbow.rotation.set(fwd * 0.82, 0, 0);
            if (bones.rightElbow) bones.rightElbow.rotation.set(fwd * 0.82, 0, 0);
          }
        }
      }
    }
  };

  Promise.all([
    loadGLBAsset('./assets/models/challenger-skinned.glb?v=20261019g'),
    loadGLBAsset('./assets/models/bruiser-skinned.glb?v=20261019g')
  ]).then(([chalGlb, bruiGlb]) => {
    const tintPal = [0x385080, 0x70344c, 0x2c605c, 0x5c4a32, 0x48386e, 0x2e4c68];
    const spawnSculptedSpectator = (parentGrp, x, y, z, rotY, scale, idx, isBalcony) => {
      const useChallenger = (idx % 2 === 0);
      const src = useChallenger ? chalGlb.scene : bruiGlb.scene;
      const clone = SkeletonUtils.clone(src);
      const tintHex = tintPal[idx % tintPal.length];
      applyKronosToonSkinning(clone, {
        castShadow: false,
        receiveShadow: true,
        gradientMap: getSkinnedBodyGradientMap(),
        rimIntensity: 0.42,
        creviceAO: 0.0
      });
      clone.traverse((n) => {
        if (!n.isMesh && !n.isSkinnedMesh) return;
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        const nextMats = mats.map((orig) => {
          if (!orig) return orig;
          const m = orig.clone();
          if (m.map) {
            m.map = getCrowdDarkenedTexture(m.map, tintHex, useChallenger);
            m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0x0b0e18);
            m.emissiveIntensity = 0.05;
          }
          m.needsUpdate = true;
          return m;
        });
        n.material = Array.isArray(n.material) ? nextMats : nextMats[0];
      });

      const wrapper = new THREE.Group();
      wrapper.name = `SculptedAnimeSpectator_${idx}`;
      wrapper.position.set(x, y, z);
      wrapper.rotation.y = rotY;
      wrapper.scale.setScalar(scale);
      // challenger-skinned.glb faces -Z while bruiser-skinned.glb faces +Z -> normalize both to face +Z toward arena!
      if (useChallenger) clone.rotation.y = Math.PI;
      wrapper.add(clone);
      parentGrp.add(wrapper);

      const bones = {};
      clone.traverse((n) => {
        if (n.name === 'hips' || n.name === 'torso' || n.name === 'head' || n.name === 'leftArm' || n.name === 'rightArm' || n.name === 'leftElbow' || n.name === 'rightElbow' || n.name === 'rightHand') {
          bones[n.name] = n;
        }
      });
      // Attach varied flush streetwear headgear onto real bones.head using EXACT measured GLB skull centers:
      // challenger-skinned.glb: head bone [0,1.736,+0.049], hair crown y_local=+0.144, skull z_local=-0.054
      // bruiser-skinned.glb:    head bone [0,1.926,-0.016], hair crown y_local=+0.114, skull z_local=+0.048
      // -> every beanie/cap/bucket-hat/hoodie sits millimeter-snug down over hair (ZERO hovering hats!)
      if (bones.head) {
        const hatMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(tintHex).multiplyScalar(0.52), roughness: 0.88, metalness: 0.04 });
        const trimHatMat = new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.80, metalness: 0.06 });
        const zDir = useChallenger ? -1 : 1;
        const hy = useChallenger ? 0.018 : 0.006;
        const hz = useChallenger ? -0.054 : 0.048;
        const hr = useChallenger ? 0.146 : 0.125;
        const hatStyle = idx % 5;
        if (hatStyle === 0) {
          // Ribbed knit watch-cap beanie hugging forehead & crown snugly
          const bDome = new THREE.Mesh(new THREE.SphereGeometry(hr, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
          bDome.scale.set(1.02, 0.94, 1.06);
          bDome.position.set(0, hy, hz);
          const bCuff = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.98, 0.022, 8, 18), trimHatMat);
          bCuff.rotation.x = Math.PI * 0.5;
          bCuff.scale.set(1.02, 1.06, 1.0);
          bCuff.position.set(0, hy + 0.004, hz);
          bones.head.add(bDome, bCuff);
        } else if (hatStyle === 1) {
          // Backwards snapback cap seated flush on forehead
          const cDome = new THREE.Mesh(new THREE.SphereGeometry(hr, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), trimHatMat);
          cDome.scale.set(1.02, 0.92, 1.06);
          cDome.position.set(0, hy, hz);
          const cBrim = new THREE.Mesh(new THREE.BoxGeometry(hr * 1.38, 0.014, hr * 1.05), hatMat);
          cBrim.position.set(0, hy + 0.012, hz - zDir * hr * 0.88);
          bones.head.add(cDome, cBrim);
        } else if (hatStyle === 2) {
          // Deep streetwear bucket hat seated cleanly around brow & temples
          const top = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.90, hr * 1.04, 0.095, 16), hatMat);
          top.position.set(0, hy + 0.068, hz);
          const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.02, hr * 1.38, 0.052, 16, 1, true), hatMat);
          brim.material.side = THREE.DoubleSide;
          brim.position.set(0, hy + 0.010, hz);
          bones.head.add(top, brim);
        } else if (hatStyle === 3) {
          // Forward curved street cap seated flush on forehead
          const cDome = new THREE.Mesh(new THREE.SphereGeometry(hr, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hatMat);
          cDome.scale.set(1.02, 0.92, 1.06);
          cDome.position.set(0, hy, hz);
          const cBrim = new THREE.Mesh(new THREE.BoxGeometry(hr * 1.42, 0.014, hr * 1.05), trimHatMat);
          cBrim.position.set(0, hy + 0.008, hz + zDir * hr * 0.90);
          cBrim.rotation.x = zDir * 0.14;
          bones.head.add(cDome, cBrim);
        } else {
          // Pulled-up dark streetwear hoodie cowl wrapping back & crown of head
          const hood = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68), trimHatMat);
          hood.scale.set(1.02, 0.96, 1.10);
          hood.position.set(0, hy - 0.006, hz - zDir * 0.014);
          bones.head.add(hood);
        }
      }
      // Mount subtle glowing filming smartphone in select crowd members' hands
      if (bones.rightHand && idx % 3 === 1) {
        const ph = new THREE.Mesh(
          new THREE.BoxGeometry(0.068, 0.128, 0.012),
          new THREE.MeshStandardMaterial({ color: 0x10141e, roughness: 0.35 })
        );
        const scr = new THREE.Mesh(
          new THREE.PlaneGeometry(0.058, 0.114),
          new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x52e8ff : 0xffd274 })
        );
        scr.position.z = 0.008;
        ph.add(scr);
        ph.position.set(0, -0.04, 0.05);
        bones.rightHand.add(ph);
      }
      const phaseOffset = idx * 0.72;
      const animMode = idx % 2;
      dancers.push({ wrapper, bones, phaseOffset, animMode, isBalcony, baseY: y, isChallenger: useChallenger });
      crowdSpectators.push({
        spec: { root: wrapper, hips: bones.hips || wrapper, torso: bones.torso || wrapper, headGroup: bones.head || wrapper },
        phaseOffset,
        animMode
      });
    };

    // Frame-sliced crowd spawning (1-2 skinned clones per animation frame with graceful try/catch
    // so Safari & mobile NEVER block the main thread or blank out during cold boot!)
    const spawnQueue = [];

    // 1. Perimeter barricade crowd (6 sculpted anime streetwear dancers — West & East flanks)
    const activeAngles = IS_LOW_TIER ? crowdAngles.filter((_, idx) => idx % 2 === 0) : crowdAngles;
    activeAngles.forEach((ang, i) => {
      const isWest = ang < -0.4;
      const r = isWest ? (7.48 + (i % 2) * 0.24) : (7.64 + (i % 2) * 0.34);
      const x = Math.sin(ang) * r;
      const z = -Math.cos(ang) * r + 0.5;
      const rotY = Math.atan2(-x, 1.68 - z);
      spawnQueue.push(() => spawnSculptedSpectator(crowdRoot, x, 0, z, rotY, (i % 2 === 0 ? 0.94 : 0.86), i, false));
    });

    // 2. Upper-left VIP steel catwalk balcony crowd (5 sculpted anime streetwear fans leaning on rail!)
    const balconyRoot = new THREE.Group();
    balconyRoot.position.set(-9.8, 0, -2.6);
    balconyRoot.rotation.y = 1.15;
    crowdRoot.add(balconyRoot);
    const balconyBx = IS_LOW_TIER ? [-0.25, 1.38, 3.05] : [-0.25, 0.55, 1.38, 2.22, 3.05];
    balconyBx.forEach((bx, b) => {
      spawnQueue.push(() => spawnSculptedSpectator(balconyRoot, bx, 3.98, 3.68, 0.06 * (b - 2), (b % 2 === 0 ? 0.84 : 0.78), b + 10, true));
    });

    const clonesPerFrame = IS_LOW_TIER ? 1 : 2;
    let qIdx = 0;
    const drainCrowdSlice = () => {
      const limit = Math.min(spawnQueue.length, qIdx + clonesPerFrame);
      while (qIdx < limit) {
        try {
          spawnQueue[qIdx]();
        } catch (err) {
          console.warn('Kronos crowd spectator fallback:', err);
        }
        qIdx++;
      }
      if (qIdx < spawnQueue.length) {
        requestAnimationFrame(drainCrowdSlice);
      }
    };
    requestAnimationFrame(drainCrowdSlice);
  }).catch((err) => {
    console.warn('Kronos deferred crowd skipped gracefully:', err);
  });

  _bootTiming.afterCrowd = performance.now();
}

const impactBurstPool = new ImpactBurstPool(scene, 6);
const smearArcPool = new SmearArcPool(scene, 6);

// ============================================================================
// 5. RHYTHM-ACTION GAME STATE, ACCURACY RANKING & ACTIVE-PHASE COMBAT
// ============================================================================
const gameState = {
  gameStarted: false,
  isPaused: false,
  isGameOver: false,
  runStartTimeMs: 0,
  runElapsedSec: 0,

  basePos: new THREE.Vector3(-0.46, 0, 1.68),
  playerPos: new THREE.Vector3(-0.46, 0, 1.68),
  playerTarget: new THREE.Vector3(-0.46, 0, 1.68),
  pose: 'idle',
  poseTimer: 0,
  hitStopTimer: 0,
  dodgeInvulnTimer: 0,
  lastDodgeTime: -10.0,
  counterBonusTimer: 0,
  combatEngagementTimer: 0,

  combo: 0,
  maxCombo: 0,
  comboDecayTimer: 0,
  confirmedHits: 0,
  perfectHits: 0,
  onBeatHits: 0,
  missedPresses: 0,
  styleRank: '—',
  styleDamageMultiplier: 1.0,
  styleRankMultiplier: 1.0,
  hype: 0.0,
  combatIdleTimer: 0,
  lastFinisher: null,
  guardBreakActive: false,

  playerHp: 100,
  maxPlayerHp: 100,
  crewHp: 100,
  bossHp: 100,
  wave: 1,
  maxWaves: 3,

  kronosInRing: false,
  kronosRingPos: new THREE.Vector3(0.45, 0, 0.15),
  kronosRingState: 'idle',
  kronosStateTimer: 0,
  kronosAttackCooldown: 2.2,
  bossAttackPattern: 'idle',
  bossComboStep: 0,
  bossShockwave: null,
  bossShockwaveActive: false,
  bossCounterStunActive: false,
  bossPatternCycle: 0,
  shockwaveDodged: false,
  totalKoz: 0,

  cameraKick: 0,
  cameraDutch: 0,
  punchStep: 0,
  lastPunchTime: 0,
  activeSmears: [],

  isAttacking: false,
  attackType: null,
  attackPhase: 'idle',
  attackTimer: 0,
  recoveryTimer: 0,
  canCancel: false,
  pendingHit: null,
  inputBuffer: null,
  cancelHistory: [],
  lastCancel: null,
  lastCancelLatency: 0,
  phaseDurations: { startup: 0.065, active: 0.060, recovery: 0.160, total: 0.285 },

  lastHit: null,
  hitHistory: [],
  impactBeatOffsetsMs: [],
  impactTargetOffsetsMs: [],
  wallSlamCount: 0,
  takedownTokens: 0,
  feverMeter: 0,
  feverRushTimer: 0,
  feverActivations: 0,
  perfectCounters: 0,
  imperfectCounters: 0,
  counterAttempts: 0,
  finishers: 0,
  takedowns: 0,
  lastCounterTime: -10,
  directorScheduled: [],
  sectionId: null,
  sectionName: '',
  sectionBarIndex: 0,
  sectionLog: [],
  sectionBudgetLeft: 0,
  sectionBudgetTotal: 0,
  sectionCleared: false,
  respawnTimer: 0,
  spawnSeq: 0,
  bossPhase: 0,
  finisherSeq: null,
  endReason: '',
  enemyStrikeEvents: [],
  playerHitStunTimer: 0,
  attackStartPose: null,
  activeImpactVFX: [],
  lastContactPoint: null,
  priorityTargetCache: null
};

const elPlayerHpFill = document.getElementById('player-hp-fill');
const elPlayerHpPips = document.getElementById('challenger-hp-pips');
const elBossHpFill = document.getElementById('boss-hp-fill');
const elKronosHpText = document.getElementById('kronos-hp-text');
const elWaveStatusPill = document.getElementById('wave-status-pill');
const elDamageFlash = document.getElementById('damage-flash');
const elHitsNumber = document.getElementById('hits-number');
const elRankWord = document.getElementById('rank-word');
const elKrakoomBurst = document.getElementById('krakoom-burst');
const elKrakoomMain = document.getElementById('krakoom-text-main');
const elKrakoomShadow = document.getElementById('krakoom-text-shadow');
const elLyricSection = document.getElementById('lyric-section');
const elLyricLine = document.getElementById('lyric-line');
const elTempoReadout = document.getElementById('tempo-readout');

const btnPlay = document.getElementById('btn-play');
const btnA = document.getElementById('btn-a');
const btnS = document.getElementById('btn-s');
const btnD = document.getElementById('btn-d');
const btnF = document.getElementById('btn-f');

function computeAccuracyRank() {
  const hasHistory = Array.isArray(gameState.hitHistory) && gameState.hitHistory.length > 0;
  const confirmedCount = hasHistory
    ? gameState.hitHistory.filter((h) => h && h.confirmed !== false).length
    : gameState.confirmedHits;
  const perfectCount = hasHistory
    ? gameState.hitHistory.filter((h) => h && h.confirmed !== false && h.grade === 'PERFECT').length
    : gameState.perfectHits;

  if (confirmedCount <= 0) {
    return { rank: '—', shortRank: '—', mult: 1.0, perfectPct: 0, confirmedCount: 0, perfectCount: 0 };
  }
  const perfectPct = (perfectCount / Math.max(1, confirmedCount)) * 100;
  if (perfectPct >= 75 && confirmedCount >= 5) {
    return { rank: 'S-RANK', shortRank: 'S', mult: 1.8, perfectPct, confirmedCount, perfectCount };
  }
  if (perfectPct >= 55 && confirmedCount >= 3) {
    return { rank: 'A-RANK', shortRank: 'A', mult: 1.5, perfectPct, confirmedCount, perfectCount };
  }
  if (perfectPct >= 35 && confirmedCount >= 2) {
    return { rank: 'B-RANK', shortRank: 'B', mult: 1.25, perfectPct, confirmedCount, perfectCount };
  }
  if (perfectPct >= 15 || confirmedCount >= 1) {
    return { rank: 'C-RANK', shortRank: 'C', mult: 1.1, perfectPct, confirmedCount, perfectCount };
  }
  return { rank: 'D-RANK', shortRank: 'D', mult: 1.0, perfectPct, confirmedCount, perfectCount };
}

function updateStyleRankAndHype(dt = 0) {
  if (dt > 0 && gameState.combo > 0) {
    gameState.comboDecayTimer = Math.max(0, (gameState.comboDecayTimer || 0) - dt);
    if (gameState.comboDecayTimer <= 0) {
      gameState.combo = 0;
    }
  }

  const acc = computeAccuracyRank();
  gameState.styleRank = acc.rank;
  gameState.styleDamageMultiplier = acc.mult;
  gameState.styleRankMultiplier = acc.mult;

  if (dt > 0) {
    gameState.combatIdleTimer = (gameState.combatIdleTimer || 0) + dt;
    if (gameState.combatIdleTimer > 2.0 && gameState.hype > 0.0) {
      gameState.hype = Math.max(0.0, gameState.hype - dt * 3.5);
    }
  }
}

function findNearestChartBeat(songTime, chart) {
  const activeChart = chart || audioEngine.getActiveChart();
  const beatSec = (activeChart && activeChart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (activeChart && activeChart.firstBeatOffset !== undefined) ? activeChart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;

  const beatFloat = (songTime - firstOffset) / beatSec;
  const gridBeatIdx = Math.round(beatFloat);
  let nearestBeatTime = firstOffset + gridBeatIdx * beatSec;
  let minAbsDelta = Math.abs(songTime - nearestBeatTime);
  let nextBeatTime = firstOffset + Math.ceil(beatFloat) * beatSec;
  if (nextBeatTime <= songTime + 1e-4) {
    nextBeatTime += beatSec;
  }

  if (activeChart && !activeChart.moduloOnly && Array.isArray(activeChart.beatTimes) && activeChart.beatTimes.length > 0) {
    let bestFuture = Infinity;
    for (let i = 0; i < activeChart.beatTimes.length; i++) {
      const bt = activeChart.beatTimes[i];
      const d = Math.abs(songTime - bt);
      if (d < minAbsDelta) {
        minAbsDelta = d;
        nearestBeatTime = bt;
      }
      if (bt > songTime + 1e-4 && bt < bestFuture) {
        bestFuture = bt;
      }
    }
    if (bestFuture < Infinity) {
      nextBeatTime = bestFuture;
    }
  }

  const signedDelta = songTime - nearestBeatTime;
  const timeUntilBeat = signedDelta < -1e-4 ? -signedDelta : Math.max(0.012, nextBeatTime - songTime);
  return {
    nearestBeatTime,
    nextBeatTime,
    signedDelta,
    absDelta: minAbsDelta,
    timeUntilBeat
  };
}

/**
 * First grid line (chart beat or beat midpoint when div <= 0.5) at or after `minSongTime`.
 * Uses the chart's transient-snapped beat times when present so warped impacts land on the
 * audible beat, not on an idealised BPM grid.
 */
function findNextChartSubdivision(minSongTime, chart, div = 0.5) {
  const activeChart = chart || audioEngine.getActiveChart();
  const beatSec = (activeChart && activeChart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (activeChart && activeChart.firstBeatOffset !== undefined) ? activeChart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const subSec = Math.max(0.05, beatSec * div);

  if (activeChart && !activeChart.moduloOnly && Array.isArray(activeChart.beatTimes) && activeChart.beatTimes.length > 0) {
    const bts = activeChart.beatTimes;
    for (let i = 0; i < bts.length; i++) {
      const bt = bts[i];
      if (bt >= minSongTime - 1e-4) return bt;
      if (div <= 0.5 && i + 1 < bts.length) {
        const mid = 0.5 * (bt + bts[i + 1]);
        if (mid >= minSongTime - 1e-4) return mid;
      }
    }
  }
  const subFloat = (minSongTime - firstOffset) / subSec;
  return firstOffset + Math.ceil(subFloat - 1e-4) * subSec;
}

function findNearestChartSubdivision(songTime, chart, div = 0.5) {
  const activeChart = chart || audioEngine.getActiveChart();
  const beatSec = (activeChart && activeChart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (activeChart && activeChart.firstBeatOffset !== undefined) ? activeChart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const subSec = Math.max(0.05, beatSec * div);
  let best = firstOffset + Math.round((songTime - firstOffset) / subSec) * subSec;
  let bestD = Math.abs(songTime - best);
  if (activeChart && !activeChart.moduloOnly && Array.isArray(activeChart.beatTimes) && activeChart.beatTimes.length > 0) {
    const bts = activeChart.beatTimes;
    for (let i = 0; i < bts.length; i++) {
      const cands = [bts[i]];
      if (div <= 0.5 && i + 1 < bts.length) cands.push(0.5 * (bts[i] + bts[i + 1]));
      for (const c of cands) {
        const d = Math.abs(songTime - c);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
  }
  return best;
}

// Clock facade handed to BeatWarp so its targets follow the chart's real beats.
const beatWarpClock = {
  now: () => audioEngine.getSongTime(),
  nextSubdivision: (t, div = 0.5, chart = undefined) => findNextChartSubdivision(t, chart || audioEngine.getActiveChart(), div),
  nearestSubdivision: (t, div = 0.5, chart = undefined) => findNearestChartSubdivision(t, chart || audioEngine.getActiveChart(), div),
  scheduleSfx: (name, t, opts) => clockScheduleSfx(name, t, opts)
};

const MOVE_CLIP_NAMES = Object.freeze({
  'punch-jab': 'jab',
  'punch-cross': 'cross',
  'punch-uppercut': 'uppercut',
  'kick': 'kick',
  'finisher': 'uppercut'
});

/** Combat timers run on song time when the track is playing so cooldowns and strings follow the music. */
function combatClockSec() {
  const st = audioEngine.getSongTime();
  return (st !== null && st !== undefined) ? st : performance.now() * 0.001;
}

/** True while a cooldown is still running; a clock that went backwards (loop, pause, restart) counts as expired. */
function cooldownActive(lastT, nowT, cooldownSec) {
  return Number.isFinite(lastT) && nowT >= lastT && (nowT - lastT) < cooldownSec;
}

function predictHitStopSec(action, punchStep, grade) {
  if (grade === 'MISS') return 0.024;
  const perfect = grade === 'PERFECT';
  const H = TUNING.HIT_STOP;
  if (action === 'kick') return perfect ? H.KICK_PERFECT : H.KICK_GOOD;
  if (punchStep === 1) return perfect ? H.CROSS_PERFECT : H.CROSS_GOOD;
  if (punchStep === 2) return perfect ? H.UPPERCUT_PERFECT : H.UPPERCUT_GOOD;
  return perfect ? H.JAB_PERFECT : H.JAB_GOOD;
}

function evaluateBeatWindow(songTime) {
  const chart = audioEngine.getActiveChart();

  // No grading in silence unless explicitly forced by debug test harness
  if (songTime === null || songTime === undefined) {
    if (IS_DEBUG_MODE && window.__kronosForceBeatGrade) {
      return window.__kronosForceBeatGrade;
    }
    return {
      grade: 'SILENT',
      label: 'PRESS PLAY!',
      color: '#8899aa',
      mult: 1.0,
      onBeat: false,
      delta: Infinity,
      signedDelta: 0,
      timeUntilBeat: 0.065,
      nearestBeatTime: null,
      targetBeatTime: null
    };
  }

  const info = findNearestChartBeat(songTime, chart);
  const delta = info.absDelta;
  const signedDelta = info.signedDelta;
  const timeUntilBeat = info.timeUntilBeat;
  const nearestBeatTime = info.nearestBeatTime;

  if (delta <= TUNING.PERFECT_WINDOW_SEC) {
    return {
      grade: 'PERFECT',
      label: 'PERFECT!',
      color: '#ffe042',
      mult: 1.5,
      onBeat: true,
      delta,
      signedDelta,
      timeUntilBeat,
      nearestBeatTime,
      targetBeatTime: nearestBeatTime
    };
  }
  if (delta <= TUNING.ON_BEAT_WINDOW_SEC) {
    return {
      grade: 'GOOD',
      label: 'ON BEAT!',
      color: '#42f56c',
      mult: 1.15,
      onBeat: true,
      delta,
      signedDelta,
      timeUntilBeat,
      nearestBeatTime,
      targetBeatTime: nearestBeatTime
    };
  }
  return {
    grade: 'MISS',
    label: 'OFF-BEAT',
    color: '#ff385c',
    mult: 1.0,
    onBeat: false,
    delta,
    signedDelta,
    timeUntilBeat,
    nearestBeatTime,
    targetBeatTime: info.nextBeatTime
  };
}

let starburstTimer = null;
function setStarburstText(word, scale = 1.04) {
  if (!elKrakoomMain || !elKrakoomShadow || !elKrakoomBurst) return;
  elKrakoomMain.textContent = word;
  elKrakoomShadow.textContent = word;
  // Auto-fit long comic callouts cleanly inside upper-center SVG with scaled stroke-width (paint-order: stroke fill = razor crisp!)
  const len = String(word || '').length;
  const fontSize = len > 16 ? 48 : (len > 11 ? 72 : 102);
  const mainStroke = len > 16 ? 6.5 : (len > 11 ? 8 : 9.5);
  const shadowStroke = len > 16 ? 10 : (len > 11 ? 12 : 14);
  elKrakoomMain.setAttribute('font-size', String(fontSize));
  elKrakoomShadow.setAttribute('font-size', String(fontSize));
  elKrakoomMain.setAttribute('stroke-width', String(mainStroke));
  elKrakoomShadow.setAttribute('stroke-width', String(shadowStroke));
  const clampedScale = Math.min(1.04, Math.max(0.76, Number(scale) || 1.0));
  elKrakoomBurst.style.opacity = '1';
  const rot = reducedMotionEnabled ? 0 : (Math.random() - 0.5) * 3.5;
  elKrakoomBurst.style.transform = `translateX(-50%) scale(${clampedScale}) rotate(${rot}deg)`;
  if (starburstTimer) clearTimeout(starburstTimer);
  starburstTimer = setTimeout(() => {
    elKrakoomBurst.style.opacity = '0';
    elKrakoomBurst.style.transform = 'translateX(-50%) scale(0.4) rotate(0deg)';
  }, 450);
}

let damageFlashTimer = null;
let lastDamageSfxTime = 0;
function triggerDamageFlash() {
  gameState.hype = Math.max(0.0, (gameState.hype || 0) - 20.0);
  const now = performance.now();
  if (now - lastDamageSfxTime > 120) {
    audioEngine.playCombatSfx('player-damaged');
    lastDamageSfxTime = now;
  }
  if (!elDamageFlash || reducedMotionEnabled) return;
  elDamageFlash.style.opacity = '1';
  if (damageFlashTimer) clearTimeout(damageFlashTimer);
  damageFlashTimer = setTimeout(() => {
    elDamageFlash.style.opacity = '0';
  }, 220);
}

function getActiveBruiserCount() {
  return bruisers.filter((b) => b.active && b.state !== 'ko' && b.state !== 'flying').length;
}

function updateHudNumbers() {
  updateStyleRankAndHype(0);
  if (elHitsNumber) elHitsNumber.textContent = String(gameState.combo);
  if (elRankWord) {
    elRankWord.textContent = gameState.styleRank;
    const rankColors = {
      '—': '#8899aa',
      'D-RANK': '#8899aa',
      'C-RANK': '#24e5ff',
      'B-RANK': '#36e86c',
      'A-RANK': '#ffc424',
      'S-RANK': '#ff1e38'
    };
    const compactHud = (window.innerWidth || 1280) <= 759;
    elRankWord.style.color = rankColors[gameState.styleRank] || '#8899aa';
    elRankWord.style.textShadow = gameState.styleRank === 'S-RANK'
      ? (compactHud ? '0 0 10px rgba(255, 30, 56, 0.8), 1.5px 1.5px 0 #000' : '0 0 14px rgba(255, 30, 56, 0.8), 3px 3px 0 #000')
      : (compactHud ? '1.5px 1.5px 0 #000' : '3px 3px 0 #000');
  }
  const elHypeFill = document.getElementById('hype-fill');
  const elHypeVal = document.getElementById('hype-val-text');
  const feverPct = Math.max(0, Math.min(100, gameState.feverMeter || 0));
  if (elHypeFill) elHypeFill.style.width = `${gameState.feverRushTimer > 0 ? 100 : feverPct}%`;
  if (elHypeVal) elHypeVal.textContent = gameState.feverRushTimer > 0 ? 'RUSH!' : `${Math.round(feverPct)}%`;
  const elFeverBox = document.getElementById('hype-meter-container');
  if (elFeverBox) elFeverBox.classList.toggle('fever-rush', gameState.feverRushTimer > 0);
  for (let i = 0; i < 3; i++) {
    const sk = document.getElementById(`token-${i}`);
    if (sk) sk.classList.toggle('ready', (gameState.takedownTokens || 0) > i);
  }
  if (btnD) btnD.classList.toggle('token-ready', (gameState.takedownTokens || 0) >= 1);

  if (elPlayerHpFill) elPlayerHpFill.style.width = `${Math.max(0, Math.min(100, gameState.playerHp))}%`;
  if (elPlayerHpPips) {
    const filledPips = Math.ceil((gameState.playerHp / 100) * 6);
    const pips = elPlayerHpPips.querySelectorAll('.hp-pip');
    pips.forEach((pip, idx) => {
      pip.classList.toggle('empty', idx >= filledPips);
      pip.classList.toggle('yellow', idx === 0 && filledPips > 0);
    });
  }

  if (gameState.wave < 3) {
    // Waves 1 & 2 display CREW / STAGE meter separately from Boss HP
    let totalCrewHp = 0;
    let totalCrewMax = 0;
    bruisers.forEach((b) => {
      if (b.maxHp > 0 && (b.active || b.state === 'ko' || b.state === 'flying')) {
        totalCrewHp += Math.max(0, b.hp);
        totalCrewMax += b.maxHp;
      }
    });
    let crewPct = totalCrewMax > 0 ? Math.round((totalCrewHp / totalCrewMax) * 100) : 100;
    let crewText = `CREW: ${crewPct}%`;
    if (SONG_ENCOUNTER && gameState.sectionBudgetTotal > 0) {
      const standing = bruisers.filter((b) => b.active && b.state !== 'ko' && b.state !== 'flying').length;
      const left = Math.max(0, gameState.sectionBudgetLeft) + standing;
      crewPct = Math.round((left / gameState.sectionBudgetTotal) * 100);
      crewText = `CREW: ${left}/${gameState.sectionBudgetTotal}`;
    }
    gameState.crewHp = crewPct;
    if (elBossHpFill) elBossHpFill.style.width = `${Math.max(0, Math.min(100, crewPct))}%`;
    if (elKronosHpText) elKronosHpText.textContent = crewText;
  } else {
    if (elBossHpFill) elBossHpFill.style.width = `${Math.max(0, Math.min(100, gameState.bossHp))}%`;
    if (elKronosHpText) elKronosHpText.textContent = `KRONOS: ${Math.round(gameState.bossHp)}%`;
  }

  if (elWaveStatusPill) {
    const activeCount = getActiveBruiserCount();
    if (SONG_ENCOUNTER && gameState.sectionName) {
      const chart = audioEngine.getActiveChart();
      const totalBars = chart && Array.isArray(chart.bars) ? chart.bars.length : 39;
      const barNo = Math.max(0, gameState.sectionBarIndex) + 1;
      const boss = gameState.kronosInRing ? ' · KRONOS' : '';
      const compact = (window.innerWidth || 1280) < 760;
      elWaveStatusPill.textContent = compact
        ? `${gameState.sectionName} · ${barNo}/${totalBars}${boss}`
        : `${gameState.sectionName} · BAR ${String(barNo).padStart(2, '0')}/${totalBars} · ${activeCount} IN RING${boss}`;
    } else if (SONG_ENCOUNTER && !gameState.gameStarted) {
      elWaveStatusPill.textContent = 'INTRO · BAR 01/39 · READY';
    } else if (gameState.wave === 1) {
      elWaveStatusPill.textContent = `WAVE 1/3 · CYPHER VANGUARD (${activeCount} ACTIVE)`;
    } else if (gameState.wave === 2) {
      elWaveStatusPill.textContent = `WAVE 2/3 · HEAVY HYPE-CREW (${activeCount} ACTIVE)`;
    } else {
      elWaveStatusPill.textContent = `WAVE 3/3 · BOSS DJ KRONOS IN THE RING!`;
    }
  }
}

function spawnWave(waveNum) {
  gameState.wave = waveNum;
  const waveCfg = TUNING.WAVES[waveNum] || TUNING.WAVES[1];
  if (waveNum === 1) {
    gameState.kronosRingState = 'idle';
    gameState.crewHp = 100;
    gameState.bossHp = 100;
    kronosTeleMat.opacity = 0;
    if (gameState.kronosInRing) {
      gameState.kronosInRing = false;
      boomboxStage.soundRigGroup.add(kronosRig.root);
      const a = boomboxStage.djAnchor || { x: 0, y: 0.90, z: 0.34, scale: 1.06 };
      kronosRig.root.scale.setScalar(a.scale);
      kronosRig.root.position.set(a.x, a.y, a.z);
      kronosRig.root.rotation.set(0, 0, 0);
      kronosRingBadge.mesh.visible = false;
    }
    const wave1Configs = [
      { active: true, angle: -0.52, radius: 1.75, hp: waveCfg.bruiserHp, cd: 1.4 },
      { active: true, angle: 0.62,  radius: 1.95, hp: waveCfg.bruiserHp, cd: 2.6 },
      { active: false, angle: 0.0,  radius: 3.50, hp: 0,                 cd: 99 }
    ];
    bruisers.forEach((b, idx) => {
      const cfg = wave1Configs[idx] || { active: false, angle: 0.0, radius: 3.50, hp: 0, cd: 99 };   // pool is larger than the wave list
      b.active = cfg.active;
      b.hp = cfg.hp;
      b.maxHp = cfg.hp;
      b.state = cfg.active ? 'stalking' : 'ko';
      b.stateTimer = 0;
      b.attackType = idx === 0 ? 'quick_hook' : 'heavy_haymaker';
      b.isGuarding = false;
      b.slotIndex = idx === 0 ? 5 : (idx === 1 ? 1 : 3);
      b.guardCooldown = 99;
      b.attackCooldown = cfg.cd;
      b.angle = cfg.angle;
      b.orbitRadius = cfg.radius;
      b.flying = null;
      b.rig.root.visible = cfg.active;
      b.rig.root.rotation.set(0, 0, 0);
      b.teleMat.opacity = 0;
      if (cfg.active) {
        b.badge.update(b.hp, b.maxHp, b.state, `VANGUARD #${idx + 1}`);
        b.rig.root.position.set(
          gameState.basePos.x + Math.sin(cfg.angle) * cfg.radius,
          0,
          gameState.basePos.z - Math.cos(cfg.angle) * cfg.radius
        );
      } else {
        b.rig.root.position.set(-4.5, 0, -6.5);
      }
    });
  } else if (waveNum === 2) {
    setStarburstText('WAVE 2 // HEAVY CREW!', 1.18);
    floorDial.updateBadge('WAVE 2!', '#ffe042');
    gameState.crewHp = 100;
    kronosTeleMat.opacity = 0;
    const wave2Configs = [
      { active: true, angle: -0.78, radius: 1.85, hp: waveCfg.bruiserHp, cd: 1.1 },
      { active: true, angle: 0.04,  radius: 1.78, hp: waveCfg.bruiserHp, cd: 1.8 },
      { active: true, angle: 0.82,  radius: 2.00, hp: waveCfg.bruiserHp, cd: 2.7 }
    ];
    bruisers.forEach((b, idx) => {
      const cfg = wave2Configs[idx] || { active: false, angle: 0.0, radius: 3.50, hp: 0, cd: 99 };   // pool is larger than the wave list
      b.active = true;
      b.hp = cfg.hp;
      b.maxHp = cfg.hp;
      b.state = 'stalking';
      b.stateTimer = 0;
      b.attackType = idx % 2 === 0 ? 'quick_hook' : 'heavy_haymaker';
      b.isGuarding = false;
      b.slotIndex = idx === 0 ? 5 : (idx === 1 ? 0 : 1);
      b.guardCooldown = 1.8 + idx * 1.4;
      b.attackCooldown = cfg.cd;
      b.angle = cfg.angle;
      b.orbitRadius = cfg.radius;
      b.flying = null;
      b.rig.root.visible = true;
      b.rig.root.rotation.set(0, 0, 0);
      b.teleMat.opacity = 0;
      b.badge.update(b.hp, b.maxHp, b.state, `HEAVY CREW #${idx + 1}`);
      b.rig.root.position.set(
        gameState.basePos.x + Math.sin(cfg.angle) * (cfg.radius + 1.0),
        0,
        gameState.basePos.z - Math.cos(cfg.angle) * (cfg.radius + 1.0)
      );
    });
  } else if (waveNum === 3) {
    // BOSS DJ KRONOS ENTERS WAVE 3 AT FULL 100% HP!
    setStarburstText('BOSS SHOWDOWN!', 1.22);
    floorDial.updateBadge('KRONOS IN RING!', '#ff2a3c');
    gameState.bossHp = 100;
    gameState.kronosInRing = true;
    gameState.kronosRingState = 'stalking';
    gameState.kronosStateTimer = 0;
    gameState.kronosAttackCooldown = 0.25;
    gameState.kronosRingPos.set(0.32, 0, 0.05);
    gameState.bossAttackPattern = 'idle';
    gameState.bossComboStep = 0;
    gameState.bossCounterStunActive = false;
    const curSongTime = audioEngine.getSongTime();
    const activeChart = audioEngine.getActiveChart();
    const bSec = (activeChart && activeChart.beatSec) || KRONOS_BEAT_SEC;
    const fOff = (activeChart && activeChart.firstBeatOffset !== undefined) ? activeChart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
    gameState.wave3StartBeatFloat = curSongTime !== null ? Math.max(0, (curSongTime - fOff) / bSec) : undefined;
    gameState.wave3BeatFloat = 0;
    gameState.wave3LastBassDropBar = -1;
    gameState.wave3LastScratchBar = -1;
    gameState.shockwavePreWeaved = false;
    gameState.bossStepWeaved = false;
    gameState.wave3BeatWeaveTimer = 0;
    kronosTeleMat.opacity = 0;
    if (gameState.bossShockwave && gameState.bossShockwave.mesh) {
      scene.remove(gameState.bossShockwave.mesh);
      gameState.bossShockwave.mesh.geometry.dispose();
      gameState.bossShockwave.mesh.material.dispose();
    }
    gameState.bossShockwave = null;
    gameState.bossShockwaveActive = false;

    scene.add(kronosRig.root);
    kronosRig.root.scale.setScalar(0.98);
    kronosRig.root.position.copy(gameState.kronosRingPos);
    kronosRingBadge.mesh.visible = true;
    kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');

    bruisers.forEach((b, idx) => {
      if (idx === 0) {
        b.active = true;
        b.hp = waveCfg.bruiserHp;
        b.maxHp = waveCfg.bruiserHp;
        b.state = 'stalking';
        b.stateTimer = 0;
        b.attackType = 'heavy_haymaker';
        b.isGuarding = false;
        b.slotIndex = 4;
        b.guardCooldown = 99;
        b.attackCooldown = 1.6;
        b.angle = -0.72;
        b.orbitRadius = 2.00;
        b.flying = null;
        b.rig.root.visible = true;
        b.rig.root.rotation.set(0, 0, 0);
        b.teleMat.opacity = 0;
        b.badge.update(b.hp, b.maxHp, b.state, 'ROYAL GUARD');
        b.rig.root.position.set(-2.1, 0, 0.25);
      } else {
        b.active = false;
        b.hp = 0;
        b.maxHp = 0;
        b.state = 'ko';
        b.isGuarding = false;
        b.flying = null;
        b.rig.root.visible = false;
        b.rig.root.position.set(-5.0, 0, -6.5);
      }
    });
  }
  updateHudNumbers();
}

function launchBruiserIntoStage(b) {
  if (!b || b.state === 'flying' || (b.state === 'ko' && !b.active)) return;
  b.state = 'flying';
  b.teleMat.opacity = 0;
  b.badge.update(0, b.maxHp, 'ko', 'SPEAKERBOX K.O.!');
  if (b.rig && b.rig.clipDriven && b.rig.playClip) {
    b.rig.playClip('KO-fall', { fadeInSec: 0.05, loop: false });
  } else if (b.blender) {
    b.blender.setTarget({
      torso: [-0.35, 0, 0],
      headGroup: [-0.2, 0, 0],
      leftArm: [-1.2, 0, -0.5],
      rightArm: [-1.2, 0, 0.5],
      leftElbow: [-0.4, 0, 0],
      rightElbow: [-0.4, 0, 0],
      leftLeg: [0.3, 0, -0.15],
      rightLeg: [0.3, 0, 0.15],
      leftKnee: [0.1, 0, 0],
      rightKnee: [0.1, 0, 0]
    });
  }
  const startPos = b.rig.root.position.clone();
  const targetPos = new THREE.Vector3(2.1 + (Math.random() - 0.5) * 1.4, 2.5, -4.8);
  b.flying = { t: 0, duration: 0.68, startPos, targetPos };
  gameState.totalKoz += 1;
  setStarburstText('SPEAKERBOX K.O.!', 1.25);
}

function findBestCombatTarget(maxAcquireDist = TUNING.AUTO_AIM_MAX_DIST) {
  let bestTarget = null;
  let bestScore = Infinity;

  bruisers.forEach((b) => {
    if (!b.active || b.state === 'ko' || b.state === 'flying') return;
    const d = gameState.playerPos.distanceTo(b.rig.root.position);
    if (d > maxAcquireDist) return;
    const priorityBonus = (b.state === 'windup' || b.state === 'striking') ? -2.0
      : ((b.state === 'stunned' || b.state === 'guard_break' || b.state === 'dazed' || b.state === 'wall_slam' || b.state === 'launch') ? -1.0 : (b.state === 'guard' ? -0.5 : 0));
    const score = d + priorityBonus;
    if (score < bestScore) {
      bestScore = score;
      bestTarget = { type: 'bruiser', obj: b, pos: b.rig.root.position, dist: d };
    }
  });

  if (gameState.kronosInRing && gameState.kronosRingState !== 'ko') {
    const kd = gameState.playerPos.distanceTo(kronosRig.root.position);
    const kMaxDist = (gameState.wave === 3) ? Math.max(maxAcquireDist, 2.25) : maxAcquireDist;
    if (kd <= kMaxDist) {
      const isAttacking = gameState.kronosRingState === 'windup' || gameState.kronosRingState === 'striking' ||
                          gameState.kronosRingState === 'windup_combo' || gameState.kronosRingState === 'striking_combo' ||
                          gameState.kronosRingState === 'windup_shockwave' || gameState.kronosRingState === 'shockwave_active';
      const isVulnerable = gameState.kronosRingState === 'counter_stun' || gameState.kronosRingState === 'stunned';
      const kPriority = isAttacking ? -2.5 : (isVulnerable ? -3.0 : (gameState.wave === 3 ? -1.8 : -0.4));
      const score = kd + kPriority;
      if (score < bestScore || !bestTarget) {
        bestScore = score;
        bestTarget = { type: 'kronos', obj: kronosRig, pos: kronosRig.root.position, dist: kd };
      }
    }
  }

  return bestTarget;
}

function isEnemyWithinStrikingRange(maxDist = TUNING.ACTIVE_HIT_MAX_DIST) {
  for (let i = 0; i < bruisers.length; i++) {
    const b = bruisers[i];
    if (b.active && b.state !== 'ko' && b.state !== 'flying') {
      if (gameState.playerPos.distanceTo(b.rig.root.position) <= maxDist) return true;
    }
  }
  if (gameState.kronosInRing && gameState.kronosRingState !== 'ko') {
    if (gameState.playerPos.distanceTo(kronosRig.root.position) <= maxDist) return true;
  }
  return false;
}

function getAttackingLimbWorldPos(action, punchStep) {
  const v = new THREE.Vector3();
  if (action === 'kick') {
    if (challengerRig.rightAnkle) challengerRig.rightAnkle.getWorldPosition(v);
    else if (challengerRig.rightLeg) challengerRig.rightLeg.getWorldPosition(v);
  } else if (punchStep === 0) {
    if (challengerRig.leftHand) challengerRig.leftHand.getWorldPosition(v);
    else if (challengerRig.leftArm) challengerRig.leftArm.getWorldPosition(v);
  } else {
    if (challengerRig.rightHand) challengerRig.rightHand.getWorldPosition(v);
    else if (challengerRig.rightArm) challengerRig.rightArm.getWorldPosition(v);
  }
  return v;
}

function calculateContactPoint(targetObj, limbPos, action, punchStep) {
  const targetPos = new THREE.Vector3();
  if (targetObj && targetObj.rig && targetObj.rig.torso) {
    targetObj.rig.torso.getWorldPosition(targetPos);
  } else if (targetObj && targetObj.rig && targetObj.rig.root) {
    targetObj.rig.root.getWorldPosition(targetPos);
    targetPos.y += 1.30;
  } else if (targetObj && targetObj.root) {
    targetObj.root.getWorldPosition(targetPos);
    targetPos.y += 1.30;
  } else {
    targetPos.copy(gameState.playerPos);
    targetPos.y = 1.30;
    targetPos.z -= 1.0;
  }

  const contact = limbPos.clone().lerp(targetPos, 0.65);
  if (action === 'kick') contact.y = 1.42;
  else if (punchStep === 0) contact.y = 1.34;
  else if (punchStep === 1) contact.y = 1.32;
  else if (punchStep === 2) contact.y = 1.40;
  contact.y = THREE.MathUtils.clamp(contact.y, 0.9, 1.7);
  return contact;
}

function updateCameraJuiceState() {
  if (reducedMotionEnabled) {
    cameraJuice.trauma = 0;
    cameraJuice.fovDip = 0;
    cameraJuice.dutchRoll = 0;
    cameraJuice.punchTime = 0;
    if (camera) {
      camera.fov = 45.0;
      camera.updateProjectionMatrix();
    }
    return;
  }
  const now = performance.now() * 0.001;
  if (cameraJuice.punchTime > 0) {
    const age = now - cameraJuice.punchTime;
    const peakHold = 0.12;
    const totalDuration = 0.32;
    const decayDuration = 0.20;
    const peakFov = cameraJuice.baseFovDip !== undefined ? cameraJuice.baseFovDip : 3.5;

    if (age < peakHold) {
      cameraJuice.fovDip = peakFov;
      cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
    } else if (age < totalDuration) {
      const t = (age - peakHold) / decayDuration;
      cameraJuice.fovDip = peakFov * (1.0 - t);
      cameraJuice.dutchRoll = cameraJuice.baseDutchRoll * (1.0 - t);
    } else {
      cameraJuice.fovDip = 0.0;
      cameraJuice.dutchRoll = 0.0;
      cameraJuice.punchTime = 0;
    }
  }
  if (camera) {
    camera.fov = 45.0 - cameraJuice.fovDip;
    camera.updateProjectionMatrix();
  }
}

function triggerCameraJuice(action, isPerfect, punchStep) {
  if (reducedMotionEnabled) return;
  const mult = isPerfect ? 1.4 : 1.0;
  cameraJuice.punchTime = performance.now() * 0.001;
  cameraJuice.baseFovDip = (isPerfect && action !== 'dodge') ? 3.5 : 0.0;
  cameraJuice.fovDip = cameraJuice.baseFovDip;

  if (action === 'kick') {
    cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.60 * mult);
    cameraJuice.baseDutchRoll = 0.0384 * mult;
    cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
  } else if (action === 'punch') {
    if (punchStep === 0) {
      cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.30 * mult);
      cameraJuice.baseDutchRoll = 0.0175 * mult;
      cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
    } else if (punchStep === 1) {
      cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.38 * mult);
      cameraJuice.baseDutchRoll = -0.0314 * mult;
      cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
    } else {
      cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.45 * mult);
      cameraJuice.baseDutchRoll = 0.0209 * mult;
      cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
    }
  } else if (action === 'dodge') {
    cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.20);
    cameraJuice.baseDutchRoll = -0.0436;
    cameraJuice.dutchRoll = cameraJuice.baseDutchRoll;
  }
  if (camera) {
    camera.fov = 45.0 - cameraJuice.fovDip;
    camera.updateProjectionMatrix();
  }
}

function formatClearTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function triggerGameEnd(isVictory) {
  if (gameState.isGameOver) return;
  gameState.isGameOver = true;
  let historySpanSec = 0;
  if (Array.isArray(gameState.hitHistory) && gameState.hitHistory.length >= 2) {
    const firstHit = gameState.hitHistory[0];
    const lastHit = gameState.hitHistory[gameState.hitHistory.length - 1];
    if (typeof firstHit.songTime === 'number' && typeof lastHit.songTime === 'number' && lastHit.songTime > firstHit.songTime) {
      historySpanSec = lastHit.songTime - firstHit.songTime;
    } else if (typeof firstHit.timestamp === 'number' && typeof lastHit.timestamp === 'number' && lastHit.timestamp > firstHit.timestamp) {
      historySpanSec = (lastHit.timestamp - firstHit.timestamp) * 0.001;
    }
  }
  const wallElapsedSec = (typeof gameState.runStartTimeMs === 'number')
    ? Math.max(0, (performance.now() - gameState.runStartTimeMs) * 0.001)
    : 0;
  gameState.runElapsedSec = historySpanSec > 0 ? Math.max(historySpanSec, wallElapsedSec) : wallElapsedSec;
  audioEngine.pause();
  if (btnPlay) {
    btnPlay.classList.remove('playing');
    btnPlay.textContent = '▶ PLAY';
  }

  const acc = computeAccuracyRank();
  const hasHistory = Array.isArray(gameState.hitHistory) && gameState.hitHistory.length > 0;
  const trueConfirmedHits = hasHistory ? acc.confirmedCount : gameState.confirmedHits;
  const truePerfectPct = Math.round(acc.perfectPct);
  if (hasHistory) {
    gameState.confirmedHits = trueConfirmedHits;
    gameState.perfectHits = acc.perfectCount;
  }

  const elKicker = document.getElementById('results-tag') || document.getElementById('results-kicker');
  const elTitle = document.getElementById('results-title');
  const elRankBadge = document.getElementById('results-rank') || document.getElementById('results-rank-badge');
  const elHits = document.getElementById('results-hits');
  const elAccuracy = document.getElementById('results-accuracy');
  const elTime = document.getElementById('results-time');
  const elSubtext = document.getElementById('results-subtitle') || document.getElementById('results-subtext');

  if (elKicker) elKicker.textContent = isVictory ? 'STAGE CLEAR // VICTORY' : 'K.O. // DEFEATED';
  if (elTitle) elTitle.textContent = isVictory ? 'CYPHER CROWNED' : 'CHALLENGER DOWN';
  const runSummary = computeRunResultsSummary({
    perfectHits: gameState.perfectHits,
    onBeatHits: gameState.onBeatHits,
    missedPresses: gameState.missedPresses,
    confirmedHits: trueConfirmedHits,
    maxCombo: gameState.maxCombo,
    damageTaken: Math.max(0, 100 - (gameState.playerHp || 0)),
    feverActivations: gameState.feverActivations || 0
  });
  gameState.lastRunResultsSummary = runSummary;
  if (elRankBadge) elRankBadge.textContent = isVictory ? (runSummary.rank || 'B') : 'D';
  if (elHits) elHits.textContent = String(trueConfirmedHits);
  if (elAccuracy) elAccuracy.textContent = `${Number.isFinite(runSummary.justTimingPct) ? runSummary.justTimingPct : truePerfectPct}%`;
  if (elTime) elTime.textContent = formatClearTime(gameState.runElapsedSec);
  if (elSubtext) {
    const fcBadge = runSummary.fullCombo ? 'FULL COMBO' : `MAX COMBO ${gameState.maxCombo}`;
    const where = gameState.sectionName ? `${gameState.sectionName} · BAR ${Math.max(0, gameState.sectionBarIndex) + 1}` : `Wave ${gameState.wave}/3`;
    elSubtext.textContent = isVictory
      ? `DJ Kronos defeated in ${where}! Just-Timing ${runSummary.justTimingPct}% · ${fcBadge}`
      : `${gameState.endReason || 'Knocked out'} in ${where}. Just-Timing ${runSummary.justTimingPct}% · ${fcBadge}`;
    const defenseLine = ` · Counters: ${gameState.perfectCounters} perfect / ${gameState.imperfectCounters} · Finishers: ${gameState.finishers} · Takedowns: ${gameState.takedowns}`;
    elSubtext.textContent += defenseLine;
  }
  if (elResultsOverlay) {
    elResultsOverlay.classList.remove('hidden');
  }
}

function restartGame(options = {}) {
  gameState.isGameOver = false;
  gameState.isPaused = false;
  gameState.gameStarted = true;
  document.body.dataset.state = 'playing';
  toggleKronosAutoTour(false);
  gameState.runStartTimeMs = performance.now();
  gameState.runElapsedSec = 0;

  gameState.playerHp = 100;
  gameState.crewHp = 100;
  gameState.bossHp = 100;
  gameState.combo = 0;
  gameState.maxCombo = 0;
  gameState.comboDecayTimer = 0;
  gameState.confirmedHits = 0;
  gameState.perfectHits = 0;
  gameState.onBeatHits = 0;
  gameState.missedPresses = 0;
  gameState.hitHistory = [];
  gameState.impactBeatOffsetsMs = [];
  gameState.impactTargetOffsetsMs = [];
  gameState.enemyStrikeEvents = [];
  gameState.punchStep = 0;
  gameState.lastPunchTime = -10;
  gameState.wallSlamCount = 0;
  gameState.totalKoz = 0;
  gameState.takedownTokens = 0;
  gameState.feverMeter = 0;
  gameState.feverRushTimer = 0;
  gameState.feverActivations = 0;
  gameState.perfectCounters = 0;
  gameState.imperfectCounters = 0;
  gameState.counterAttempts = 0;
  gameState.finishers = 0;
  gameState.takedowns = 0;
  gameState.lastCounterTime = -10;
  gameState.directorScheduled = [];
  gameState.sectionId = null;
  gameState.sectionName = '';
  gameState.sectionBarIndex = 0;
  gameState.sectionLog = [];
  gameState.sectionBudgetLeft = 0;
  gameState.sectionBudgetTotal = 0;
  gameState.sectionCleared = false;
  gameState.respawnTimer = 0;
  gameState.spawnSeq = 0;
  gameState.bossPhase = 0;
  gameState.finisherSeq = null;
  gameState.endReason = '';
  gameState.kronosStaggerShown = 0;
  resetDirector({ wave: 1 });
  _directorKnownStrikes = new Set();
  _directorLastSongTime = null;
  gameState.hitStopTimer = 0;
  gameState.lastBeatWarpSchedule = null;
  clearActiveSchedules();
  if (challengerRig.clipDriven && challengerRig.mixer) {
    challengerRig.mixer.stopAllAction();
    challengerRig._activeAction = null;
    challengerRig._activeClipName = null;
  }
  gameState.playerHitStunTimer = 0;
  gameState.attackStartPose = null;
  gameState.styleRank = '—';
  gameState.hype = 0.0;
  gameState.kronosRingState = 'idle';
  gameState.bossAttackPattern = 'idle';
  gameState.bossComboStep = 0;
  gameState.lastProcessedBeatIdx = -1;
  gameState.wave3StartBeatIdx = undefined;
  gameState.wave3StartBeatFloat = undefined;
  gameState.wave3BeatFloat = 0;
  gameState.wave3BarIdx = 0;
  gameState.wave3BeatInBar = 0;
  gameState.wave3BeatWeaveTimer = 0;
  gameState.isAttacking = false;
  gameState.attackPhase = 'idle';
  gameState.pendingHit = null;
  gameState.inputBuffer = null;
  gameState.playerPos.copy(gameState.basePos);
  gameState.playerTarget.copy(gameState.basePos);

  if (challengerBlender) {
    challengerBlender.snapToPose(CHALLENGER_POSES.idle);
    challengerBlender.setTargetHipsPosition(0, 1.0, 0);
  }

  activeBarIdx = -1;
  if (elLyricSection) elLyricSection.textContent = '';
  if (elLyricLine) elLyricLine.textContent = '';

  const shouldAutoPlay = Boolean(
    (options && options.fromUserGesture) ||
    audioEngine.isPlaying ||
    _wasPlayingBeforePause
  );
  _wasPlayingBeforePause = false;
  if (options && options.fromUserGesture) {
    audioEngine.userGestureUnlocked = true;
  }
  audioEngine.restart(shouldAutoPlay).then((playing) => {
    if (btnPlay) {
      btnPlay.classList.toggle('playing', playing);
      btnPlay.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
    }
  });

  if (elStartOverlay) elStartOverlay.classList.add('hidden');
  if (elPauseOverlay) elPauseOverlay.classList.add('hidden');
  if (elResultsOverlay) elResultsOverlay.classList.add('hidden');

  spawnWave(1);
  updateHudNumbers();
}

// ============================================================================
// ACTIVE-PHASE HIT RESOLUTION (Section 2.1, 2.2, 2.6, 2.8)
// ============================================================================
function getStrikeRecoilProfile(action, punchStep) {
  let recoilType = 'hit-react-jab';
  let recoilVector = new THREE.Vector3(0.00, 0.00, -0.35);
  let targetTorsoRot = new THREE.Vector3(0.10, 0.18, -0.04);
  let targetHeadRot = new THREE.Vector3(0.12, 0.15, -0.12);
  let pushSpeed = 1.1;
  let recoilDur = 0.55;
  let microAxis = 'x';
  let microAmp = 0.06;
  let microDur = 0.048;
  let vfxType = 'spark-burst';

  if (action === 'kick') {
    recoilType = 'hit-react-kick';
    recoilVector = new THREE.Vector3(0.85, 0.30, -0.95);
    targetTorsoRot = new THREE.Vector3(0.14, 0.45, 0.22);
    targetHeadRot = new THREE.Vector3(0.10, 0.35, 0.18);
    pushSpeed = 2.6;
    recoilDur = 0.65;
    microAxis = 'xy';
    microAmp = 0.18;
    microDur = 0.100;
    vfxType = 'comic-starburst-3d';
  } else if (punchStep === 1) {
    recoilType = 'hit-react-cross';
    recoilVector = new THREE.Vector3(-0.45, 0.00, -0.60);
    targetTorsoRot = new THREE.Vector3(0.18, -0.25, 0.08);
    targetHeadRot = new THREE.Vector3(-0.15, -0.28, 0.16);
    pushSpeed = 1.4;
    recoilDur = 0.55;
    microAxis = 'x';
    microAmp = 0.10;
    microDur = 0.070;
    vfxType = 'slash-spark';
  } else if (punchStep === 2) {
    recoilType = 'hit-react-uppercut';
    recoilVector = new THREE.Vector3(0.00, 0.90, -0.30);
    targetTorsoRot = new THREE.Vector3(-0.35, 0.00, 0.00);
    targetHeadRot = new THREE.Vector3(-0.40, 0.00, 0.00);
    pushSpeed = 1.0;
    recoilDur = 0.65;
    microAxis = 'y';
    microAmp = 0.14;
    microDur = 0.110;
    vfxType = 'impact-ring';
  }
  return { recoilType, recoilVector, targetTorsoRot, targetHeadRot, pushSpeed, recoilDur, microAxis, microAmp, microDur, vfxType };
}

function applyBruiserConfirmedHit(obj, action, punchStep, timing, totalHitDmg, isBeatDropFinisher, profile, validTargetPos) {
  const { recoilType, recoilVector, targetTorsoRot, targetHeadRot, pushSpeed, recoilDur, microAxis, microAmp, microDur } = profile;
  if (obj.state === 'guard') {
    if (action === 'kick') {
      obj.state = 'guard_break';
      obj.isGuarding = false;
      obj.stateTimer = 1.2;
      obj.recoilTotalTimer = 1.2;
      obj.recoilType = 'guard-break';
      obj.hp = Math.max(0, obj.hp - totalHitDmg);

      const pushDir = new THREE.Vector3().subVectors(obj.rig.root.position, gameState.playerPos);
      pushDir.y = 0;
      if (pushDir.lengthSq() < 0.001) pushDir.set(0, 0, -1);
      pushDir.normalize();
      obj.velocity = pushDir.clone().multiplyScalar(2.4);

      setStarburstText('GUARD SHATTER!', 1.25);
      floorDial.updateBadge('GUARD SHATTERED!', '#ffe042');
      audioEngine.playCombatSfx('guard-break', timing.grade, validTargetPos);
      gameState.hype = Math.min(100.0, (gameState.hype || 0) + 12.0);
      gameState.guardBreakActive = true;
      obj.badge.update(obj.hp, obj.maxHp, 'guard_break', '💥 GUARD SHATTERED! 💥');

      if (obj.hp <= 0) launchBruiserIntoStage(obj);
    } else {
      const chipDmg = Math.max(1, Math.round(totalHitDmg * 0.20));
      obj.hp = Math.max(0, obj.hp - chipDmg);
      audioEngine.playCombatSfx('guard-deflect', timing.grade, validTargetPos);
      setStarburstText('BLOCKED!', 1.05);
      floorDial.updateBadge('DEFLECTED!', '#00e5ff');
      obj.badge.update(obj.hp, obj.maxHp, 'guard', '🛡️ BLOCKED (-80%)');

      obj.isMicroShaking = true;
      obj.microShakeDuration = 0.04;
      obj.microShakeTimer = 0.04;
      obj.microShakeAmp = 0.04;
      obj.microShakeVertAmp = 0.005;
      obj.microShakeAxis = 'x';
      if (obj.hp <= 0) launchBruiserIntoStage(obj);
    }
  } else {
    obj.isGuarding = false;
    const wasWindup = obj.state === 'windup' || obj.state === 'striking';
    const heavyHit = action === 'kick' || punchStep === 2 || isBeatDropFinisher;
    if (DIRECTOR_ENABLED && wasWindup && !heavyHit) {
      // A marker swing has armor against light hits: the damage lands but the swing continues,
      // so the player must counter, dodge, or interrupt with a heavy (kick / uppercut).
      obj.hp = Math.max(0, obj.hp - Math.round(totalHitDmg * 0.75));
      obj.isMicroShaking = true;
      obj.microShakeDuration = 0.05;
      obj.microShakeTimer = 0.05;
      obj.microShakeAmp = 0.05;
      obj.microShakeVertAmp = 0.006;
      obj.microShakeAxis = 'x';
      obj.microShakeNormal = { x: 1, y: 0, z: 0 };
      floorDial.updateBadge('ARMORED SWING! COUNTER [F]', '#ff9f1c');
      obj.lastHitStrike = punchStep === 0 ? 'jab' : 'cross';
      if (obj.hp <= 0) {
        obj.hp = 0;
        launchBruiserIntoStage(obj);
      }
      return;
    }
    // Directional reaction with anticipation/overshoot curve, launch on uppercut, knockback that
    // can wall-slam against the barricades (combat/reactions.js). Damage is applied inside.
    const sideSign = (obj.rig.root.position.x - gameState.playerPos.x) >= 0 ? 1 : -1;
    const reactProfile = getDirectionalHitReactionProfile(action, punchStep, { sideSign });
    applyEnemyHitReaction(obj, {
      action,
      punchStep,
      damage: totalHitDmg,
      playerPos: gameState.playerPos,
      isPerfect: timing.grade === 'PERFECT',
      wasWindup,
      profile: reactProfile
    }, { gameState });
    if (!obj.velocity || typeof obj.velocity.lengthSq !== 'function') {
      const v = obj.velocity || { x: 0, y: 0, z: 0 };
      obj.velocity = new THREE.Vector3(v.x || 0, v.y || 0, v.z || 0);
    }
    obj.badge.update(obj.hp, obj.maxHp, obj.state === 'launch' ? 'hit' : obj.state);
    obj.lastHitStrike = action === 'kick' ? 'kick' : (punchStep === 0 ? 'jab' : (punchStep === 1 ? 'cross' : 'uppercut'));

    if (obj.hp <= 0) {
      obj.hp = 0;
      launchBruiserIntoStage(obj);
    }
  }
}

function applyKronosConfirmedHit(action, timing, counterMult, styleMult, profile, validTargetPos, contactPoint, punchStep = 0, pressSongTime = null) {
  const { recoilType, recoilVector, targetTorsoRot, targetHeadRot, recoilDur, microAxis, microAmp, microDur } = profile;
  let bossDmg = (action === 'kick' ? 11.5 : 7.5) * (timing.mult || 1.0) * counterMult * styleMult;
  const heavyHit = action === 'kick' || punchStep === 2;
  const fin = gameState.finisherSeq;
  if (fin) {
    // The four finisher beats are judged on the press (the warped impact lands a half-beat later).
    const judgeT = (pressSongTime !== null && pressSongTime !== undefined) ? pressSongTime : audioEngine.getSongTime();
    let step = null;
    if (judgeT !== null) {
      for (const st of fin.steps) {
        if (!fin.used.has(st.step) && Math.abs(judgeT - st.time) <= TUNING.ON_BEAT_WINDOW_SEC + 0.02) { step = st; break; }
      }
    }
    if (step) {
      fin.used.add(step.step);
      fin.landed += 1;
      bossDmg *= step.damageMult || 1.0;
      setStarburstText(`${step.label.replace(/^BEAT \d: /, '')}!`, 1.2 + 0.05 * fin.landed);
      floorDial.updateBadge(`FINISHER ${fin.landed}/4`, '#ffe042');
      if (step.isKnockoutBlow && fin.landed >= 2) {
        fin.koReleased = true;
        bossDmg = Math.max(bossDmg, gameState.bossHp + 1);
      }
    }
  }
  const bossBusy = gameState.kronosRingState === 'windup_combo' || gameState.kronosRingState === 'striking_combo' ||
    gameState.kronosRingState === 'windup_shockwave' || gameState.kronosRingState === 'shockwave_active';
  if (DIRECTOR_ENABLED && bossBusy && !heavyHit && !fin) {
    // Kronos has swing armor on his marker attacks: light hits chip him but do not stop the swing.
    gameState.bossHp = Math.max(0, gameState.bossHp - bossDmg * 0.75);
    applyKronosHpFloor('hit');
    gameState.kronosIsMicroShaking = true;
    gameState.kronosMicroShakeTimer = 0.05;
    gameState.kronosMicroShakeDuration = 0.05;
    gameState.kronosMicroShakeAmp = 0.05;
    gameState.kronosMicroShakeAxis = 'x';
    floorDial.updateBadge('ARMORED SCRATCH! COUNTER [F]', '#ff9f1c');
    kronosRingBadge.update(gameState.bossHp, 100, gameState.kronosRingState, null, gameState.bossAttackPattern);
    return false;
  }
  gameState.bossHp = Math.max(0, gameState.bossHp - bossDmg);
  applyKronosHpFloor('hit');
  gameState.kronosRingState = 'hit';
  gameState.kronosStateTimer = recoilDur;
  gameState.kronosRecoilTotal = recoilDur;
  gameState.kronosRecoilType = recoilType;
  gameState.kronosRecoilVector = recoilVector.clone();
  gameState.kronosTargetTorsoRot = targetTorsoRot;
  gameState.kronosTargetHeadRot = targetHeadRot;
  gameState.kronosIsMicroShaking = true;
  gameState.kronosMicroShakeTimer = microDur;
  gameState.kronosMicroShakeDuration = microDur;
  gameState.kronosMicroShakeAmp = microAmp;
  gameState.kronosMicroShakeAxis = microAxis;

  if (counterMult >= 2.0) {
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + 20.0);
    setStarburstText('CRITICAL PUNISH!', 1.25);
  }

  kronosRingBadge.update(gameState.bossHp, 100, 'hit', '★ BOSS DJ KRONOS ★');

  if (gameState.bossHp <= 0) {
    gameState.bossHp = 0;
    gameState.kronosRingState = 'ko';
    kronosRingBadge.update(0, 100, 'ko', '★ K.O.! VICTORY! ★');
    setStarburstText('K.O.! STAGE CLEAR!', 1.35);
    floorDial.updateBadge('STAGE CLEAR!', '#ffe042');
    audioEngine.playCombatSfx('stage-ko', timing.grade, validTargetPos);
    if (postProcessing && postProcessing.triggerImpact) {
      postProcessing.triggerImpact('KO', contactPoint);
    }
    if (boomboxStage && boomboxStage.triggerPyroBurst && !reducedMotionEnabled) {
      boomboxStage.triggerPyroBurst(1.6, true, 0);
    }
    updateHudNumbers();
    triggerGameEnd(true);
    return true;
  }
  return false;
}

function resolveActivePhaseAttack(hitCtx) {
  if (!hitCtx || hitCtx.resolved) return;
  hitCtx.resolved = true;

  const { action, punchStep, timing, moveKey } = hitCtx;

  const frameSongTime = audioEngine.getSongTime();
  const impactSongTime = (hitCtx.targetImpactSongTime !== undefined && hitCtx.targetImpactSongTime !== null)
    ? hitCtx.targetImpactSongTime
    : frameSongTime;
  const stepSongTime = (
    hitCtx.pressSongTime !== undefined &&
    hitCtx.pressSongTime !== null &&
    impactSongTime !== null &&
    hitCtx.pressSongTime >= impactSongTime
  ) ? hitCtx.pressSongTime : frameSongTime;
  let impactBeatOffsetMs = 0;
  if (stepSongTime !== null && stepSongTime !== undefined) {
    const chart = audioEngine.getActiveChart();
    const beatInfo = findNearestChartBeat(stepSongTime, chart);
    let absDelta = beatInfo.absDelta;
    if (hitCtx.beatWarp) {
      // Warped impacts target the half-beat grid; measure against the nearest grid line and the target.
      const gridT = findNearestChartSubdivision(stepSongTime, chart, 0.5);
      absDelta = Math.min(absDelta, Math.abs(stepSongTime - gridT));
      if (impactSongTime !== null) {
        gameState.impactTargetOffsetsMs.push(Number((Math.abs(stepSongTime - impactSongTime) * 1000).toFixed(2)));
      }
    }
    impactBeatOffsetMs = Number((absDelta * 1000).toFixed(2));
    gameState.impactBeatOffsetsMs.push(impactBeatOffsetMs);
  }

  // Live Distance + Facing check AT THE ACTIVE PHASE MOMENT! The enemy the lunge aimed at is
  // preferred while it is still a legal target, so the hit lands on the body we moved toward.
  let targetInfo = findBestCombatTarget(
    gameState.wave === 3 ? Math.max(TUNING.ACTIVE_HIT_MAX_DIST, 2.15) : TUNING.ACTIVE_HIT_MAX_DIST
  );
  const lungeTarget = gameState.lunge && gameState.lunge.target;
  if (lungeTarget && lungeTarget.rig && lungeTarget.active !== false && lungeTarget.state !== 'ko' && lungeTarget.state !== 'flying' && (!targetInfo || targetInfo.obj !== lungeTarget)) {
    const lp = lungeTarget.rig.root.position;
    const ld = Math.hypot(lp.x - gameState.playerPos.x, lp.z - gameState.playerPos.z);
    if (ld <= TUNING.ACTIVE_HIT_MAX_DIST) {
      targetInfo = { type: lungeTarget.isBoss ? 'kronos' : 'bruiser', obj: lungeTarget, pos: lp.clone(), dist: ld };
    }
  }

  let validTarget = null;
  if (targetInfo && targetInfo.pos) {
    const toTarget = new THREE.Vector3().subVectors(targetInfo.pos, gameState.playerPos);
    toTarget.y = 0;
    const liveDist = toTarget.length();
    const maxHitDist = (targetInfo.type === 'kronos') ? 2.15 : TUNING.ACTIVE_HIT_MAX_DIST;

    if (liveDist <= maxHitDist) {
      let facingDot = 1.0;
      if (liveDist > 0.05 && challengerRig.root) {
        toTarget.normalize();
        const yaw = challengerRig.root.rotation.y;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        facingDot = fwdX * toTarget.x + fwdZ * toTarget.z;
      }
      if (facingDot >= TUNING.ACTIVE_HIT_MIN_FACING_DOT) {
        validTarget = targetInfo;
      }
    }
  }

  const limbPos = getAttackingLimbWorldPos(action, punchStep);
  if (validTarget && validTarget.obj && validTarget.obj.rig) {
    const tp = new THREE.Vector3();
    (validTarget.obj.rig.torso || validTarget.obj.rig.root).getWorldPosition(tp);
    const bodyRadius = validTarget.type === 'kronos' ? 0.34 : 0.24;
    const gap = Math.max(0, Math.hypot(limbPos.x - tp.x, limbPos.z - tp.z) - bodyRadius);
    (gameState.contactDistances || (gameState.contactDistances = [])).push(Number(gap.toFixed(3)));
    const lg = gameState.lunge;
    (gameState.contactDebug || (gameState.contactDebug = [])).push({
      move: moveKey, gap: Number(gap.toFixed(3)),
      rootDist: Number(Math.hypot(gameState.playerPos.x - tp.x, gameState.playerPos.z - tp.z).toFixed(3)),
      limbFromRoot: Number(Math.hypot(limbPos.x - gameState.playerPos.x, limbPos.z - gameState.playerPos.z).toFixed(3)),
      lunge: lg ? Number(lg.from.distanceTo(lg.to).toFixed(3)) : null,
      desired: lg ? Number(lg.desiredDist.toFixed(3)) : null,
      phase: gameState.attackPhase, t: Number(gameState.attackTimer.toFixed(3))
    });
  }

  // Air Whiff ONLY if no enemy passes live distance + facing check inside ACTIVE window
  if (!validTarget) {
    const contactPoint = limbPos.clone().add(new THREE.Vector3(0, 0, -0.55));
    contactPoint.y = THREE.MathUtils.clamp(contactPoint.y, 0.9, 1.6);
    gameState.lastContactPoint = contactPoint;
    audioEngine.playCombatSfx('miss-whiff', timing.grade, gameState.playerPos);
    floorDial.updateBadge('WHIFF!', '#8899aa');
    updateHudNumbers();
    return;
  }

  // CONFIRMED HIT ON ENEMY IN ACTIVE PHASE!
  const { type, obj } = validTarget;
  const isPerfect = timing.grade === 'PERFECT';
  const isOffBeat = timing.grade === 'MISS';

  // Finisher on a dazed enemy (S) and token takedown (D) resolve as KOs on the warped impact frame.
  if (type === 'bruiser' && (hitCtx.isFinisher || hitCtx.isTakedown)) {
    const stillDazed = obj.state === 'dazed' || obj.isDazed || obj.state === 'stunned' || obj.state === 'wall_slam';
    let resolvedAsKo = false;
    if (hitCtx.isFinisher && stillDazed) {
      obj.hp = 0;
      obj.isDazed = false;
      obj.vulnerableToFinisher = false;
      launchBruiserIntoStage(obj);
      gameState.finishers += 1;
      gameState.dodgeInvulnTimer = Math.max(gameState.dodgeInvulnTimer, FINISHER_INVULN_SEC);
      directorGrantTokenProgress(0.5, 'finisher');
      directorGrantFeverProgress(15.0, 'finisher');
      setStarburstText('FINISHER!', 1.32);
      floorDial.updateBadge('FINISHER K.O.!', '#ffe042');
      resolvedAsKo = true;
    } else if (hitCtx.isTakedown && obj.state !== 'ko' && obj.state !== 'flying') {
      const res = directorConsumeTakedownToken(obj, { gameState, launchBruiserIntoStage });
      if (res.consumed) {
        gameState.takedowns += 1;
        gameState.takedownTokens = res.remainingTokens;
        directorGrantFeverProgress(10.0, 'takedown');
        setStarburstText('TAKEDOWN!', 1.32);
        floorDial.updateBadge(`TAKEDOWN! ${res.remainingTokens} TOKEN${res.remainingTokens === 1 ? '' : 'S'} LEFT`, '#ff3fb4');
        resolvedAsKo = true;
      }
    }
    if (resolvedAsKo) {
      gameState.combo += 1;
      gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
      gameState.comboDecayTimer = TUNING.COMBO_DECAY_SEC;
      gameState.confirmedHits += 1;
      if (!isOffBeat) { if (isPerfect) gameState.perfectHits += 1; else gameState.onBeatHits += 1; }
      gameState.hype = Math.min(100.0, (gameState.hype || 0) + 20.0);
      const koPoint = calculateContactPoint(obj, limbPos, action, punchStep);
      gameState.lastContactPoint = koPoint.clone();
      gameState.activeImpactVFX.push(impactBurstPool.acquire(koPoint, 'comic-starburst-3d'));
      audioEngine.playCombatSfx('stage-ko', 'PERFECT', validTarget.pos);
      gameState.hitStopTimer = 0.12;
      gameState.cameraKick = 0.42;
      gameState.cameraDutch = 0.05;
      cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.35);
      if (postProcessing && postProcessing.triggerImpact) postProcessing.triggerImpact('PERFECT', koPoint);
      updateStyleRankAndHype(0);
      updateHudNumbers();
      return;
    }
  }
  const counterMult = (gameState.kronosRingState === 'counter_stun' || gameState.counterBonusTimer > 0) ? 2.0 : 1.0;
  if (counterMult > 1.0 && gameState.kronosRingState !== 'counter_stun') {
    gameState.counterBonusTimer = 0;
  }

  if (!isOffBeat) {
    gameState.combo += 1;
    gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
    gameState.comboDecayTimer = TUNING.COMBO_DECAY_SEC;
    if (isPerfect) {
      gameState.perfectHits += 1;
    } else {
      gameState.onBeatHits += 1;
    }
  }
  gameState.confirmedHits += 1;
  gameState.combatIdleTimer = 0;

  const baseHitDmg = TUNING.MOVES[moveKey] ? TUNING.MOVES[moveKey].baseDmg : (action === 'kick' ? 48 : 32);
  const profile = getStrikeRecoilProfile(action, punchStep);
  const { recoilType, recoilVector, microAxis, microAmp, microDur, vfxType } = profile;

  const contactPoint = calculateContactPoint(obj, limbPos, action, punchStep);
  gameState.lastContactPoint = contactPoint.clone();

  const impactVFX = impactBurstPool.acquire(contactPoint, vfxType);
  if (obj && obj.rig) flashBody(obj.rig, 0xffffff, isPerfect ? 0.11 : 0.08, 0.9);
  gameState.activeImpactVFX.push(impactVFX);

  const hitEntry = {
    attackType: moveKey,
    action,
    grade: timing.grade,
    confirmed: true,
    timestamp: performance.now(),
    songTime: impactSongTime,
    impactBeatOffsetMs,
    enemyIdx: validTarget.obj && validTarget.obj.idx !== undefined ? validTarget.obj.idx : 0,
    hitReactState: recoilType,
    recoilVector: recoilVector.clone(),
    microShake: {
      active: true,
      axis: microAxis,
      amplitude: microAmp,
      duration: microDur
    },
    contactPoint: contactPoint.clone(),
    impactVfx: {
      spawned: true,
      vfxType,
      count: action === 'kick' ? 16 : 12
    }
  };
  gameState.lastHit = hitEntry;
  gameState.hitHistory.push(hitEntry);

  updateStyleRankAndHype(0);

  if (!isOffBeat && (gameState.combo === 4 || gameState.combo === 8 || gameState.combo === 12)) {
    audioEngine.triggerCrowdHype(`combo-${gameState.combo}`, { combo: gameState.combo });
  }

  const impactCtxTime = (hitCtx.beatWarp && impactSongTime !== null && impactSongTime !== undefined)
    ? clockSongTimeToContextTime(impactSongTime)
    : null;
  audioEngine.playCombatSfx(moveKey, timing.grade, validTarget.pos, impactCtxTime);

  gameState.hitStopTimer = predictHitStopSec(action, punchStep, timing.grade);

  const feverMult = gameState.feverRushTimer > 0 ? 1.5 : 1.0;
  const styleMult = (isOffBeat ? 1.0 : (gameState.styleDamageMultiplier || 1.0)) * feverMult;
  // Off-beat basics still land (never a whiff) but at reduced effect; on-beat is the reward.
  const timingMult = isOffBeat ? TUNING.OFF_BEAT_DAMAGE_MULT : (timing.mult || 1.0);
  let totalHitDmg = Math.round(baseHitDmg * timingMult * counterMult * styleMult);
  hitEntry.damage = totalHitDmg;

  if (!isOffBeat) {
    directorGrantFeverProgress(isPerfect ? 14.0 : 8.0, 'hit');
    directorGrantTokenProgress(isPerfect ? 0.20 : 0.10, 'hit');
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + (isPerfect ? 8.0 : 4.0) * styleMult);
    floorDial.updateBadge(timing.label || 'ON BEAT!', timing.color || '#42f56c');
    const burstWords = action === 'kick'
      ? ['BEAT KICK!', 'HEAVY KICK!', 'KRA-KOOM!', 'BA-DOOM!']
      : ['POW-SNAP!', 'KRA-KOOM!', 'ON-BEAT HIT!'];
    setStarburstText(burstWords[gameState.combo % burstWords.length], action === 'kick' ? 1.18 : 1.10);
  } else {
    directorGrantFeverProgress(-6.0, 'off-beat');
    floorDial.updateBadge('OFF-BEAT ×0.6', '#ff385c');
  }

  const isSrank = !isOffBeat && (gameState.styleRank === 'S-RANK' || gameState.combo >= 10);
  const isFinisherMove = action === 'kick' || (action === 'punch' && punchStep === 2);
  const isBeatDropFinisher = isSrank && isFinisherMove;

  if (isBeatDropFinisher) {
    totalHitDmg = Math.round(totalHitDmg * 1.5);
    hitEntry.damage = totalHitDmg;
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + 12.0);
    setStarburstText('BEAT DROP ×1.5!', 1.18);
    floorDial.updateBadge('BEAT DROP ×1.5!', '#ff1e38');
    gameState.lastFinisher = { action, timing: timing.grade, timestamp: performance.now() };
  }

  if (type === 'bruiser') {
    applyBruiserConfirmedHit(obj, action, punchStep, timing, totalHitDmg, isBeatDropFinisher, profile, validTarget.pos);
  } else if (type === 'kronos') {
    if (applyKronosConfirmedHit(action, timing, counterMult, styleMult, profile, validTarget.pos, contactPoint, punchStep, hitCtx.pressSongTime)) {
      return;
    }
  }

  gameState.cameraKick = isOffBeat ? 0.14 : (action === 'kick' ? 0.35 : 0.22);
  gameState.cameraDutch = (action === 'kick' ? 1 : -1) * (isOffBeat ? 0.020 : 0.035);
  triggerCameraJuice(action, isPerfect, punchStep);
  if (isPerfect && postProcessing && postProcessing.triggerImpact) {
    postProcessing.triggerImpact('PERFECT', contactPoint);
  }
  if (isPerfect && boomboxStage && boomboxStage.triggerPyroBurst && !reducedMotionEnabled) {
    boomboxStage.triggerPyroBurst(action === 'kick' ? 1.05 : 0.78, gameState.feverRushTimer > 0, _vfxFrameCount);
  }
  updateHudNumbers();
}

function executeDodgeAction(nowSec, timing, isBufferedDequeue = false) {
  if (!isBufferedDequeue && cooldownActive(gameState.lastDodgeTime, nowSec, TUNING.DODGE_COOLDOWN_SEC)) {
    return;
  }
  gameState.lastDodgeTime = nowSec;

  if (gameState.isAttacking || (gameState.pose !== 'idle' && gameState.pose !== 'dodge')) {
    gameState.lastCancel = {
      fromPose: gameState.pose,
      toPose: 'dodge',
      canceledWithinFrames: 1,
      inputDropped: false,
      timestamp: performance.now()
    };
    gameState.lastCancelLatency = 1;
    gameState.cancelHistory.push(gameState.lastCancel);
  }
  gameState.isAttacking = false;
  gameState.attackPhase = 'idle';
  gameState.attackType = 'dodge';
  gameState.pendingHit = null;
  gameState.canCancel = false;
  gameState.inputBuffer = null;
  gameState.pose = 'dodge';
  gameState.poseTimer = 0.34;
  gameState.dodgeInvulnTimer = TUNING.DODGE_IFRAME_SEC;
  cancelActorSchedules(challengerRig);
  if (timing.onBeat || timing.grade === 'SILENT') {
    gameState.wave3BeatWeaveTimer = 0.52;
  }

  const side = Math.random() > 0.5 ? 1 : -1;
  if (challengerRig.clipDriven && challengerRig.playClip) {
    challengerRig.playClip(side > 0 ? 'dodge-R' : 'dodge-L', { fadeInSec: 0.05, loop: false });
  }
  const newX = Math.max(-4.0, Math.min(4.0, gameState.playerPos.x + side * 0.62));
  gameState.playerTarget.set(newX, 0, gameState.playerPos.z);
  if (gameState.playerTarget.length() > TUNING.PLAYER_MAX_RADIUS) {
    gameState.playerTarget.setLength(TUNING.PLAYER_MAX_RADIUS);
  }
  gameState.cameraDutch = side * 0.04;
  triggerCameraJuice('dodge', timing.grade === 'PERFECT', 0);

  let counteredAttacker = false;
  bruisers.forEach((b) => {
    if (DIRECTOR_ENABLED) return; // the director grades the dodge at the marker (evaded strike -> dazed enemy)
    if (!b.active) return;
    const d = gameState.playerPos.distanceTo(b.rig.root.position);
    if (d > TUNING.COUNTER_WEAVE_MAX_DIST) return;
    if ((b.state === 'windup' && b.stateTimer <= TUNING.COUNTER_WEAVE_LAST_WINDUP_SEC) || b.state === 'striking') {
      b.state = 'stunned';
      b.stateTimer = 1.45;
      b.teleMat.opacity = 0;
      b.badge.update(b.hp, b.maxHp, 'stunned');
      counteredAttacker = true;
    }
  });

  if (!DIRECTOR_ENABLED && gameState.kronosInRing) {
    const kd = gameState.playerPos.distanceTo(kronosRig.root.position);
    const w3Cfg = TUNING.WAVES[3];
    // 1. BASS DROP SHOCKWAVE: weave on Beat 3 during windup_shockwave OR weave across active shockwave ring
    if (
      gameState.kronosRingState === 'windup_shockwave' ||
      (gameState.bossShockwave && gameState.bossShockwave.active && !gameState.bossShockwave.evaded)
    ) {
      const canWeaveShockwave = gameState.kronosRingState === 'windup_shockwave' ||
        Math.abs(kd - gameState.bossShockwave.radius) <= 1.25;
      if (canWeaveShockwave && !gameState.shockwavePreWeaved) {
        gameState.shockwavePreWeaved = true;
        if (gameState.bossShockwave) {
          gameState.bossShockwave.evaded = true;
        }
        gameState.shockwaveDodged = true;
        gameState.kronosRingState = 'counter_stun';
        gameState.kronosStateTimer = 0.85;
        gameState.counterBonusTimer = 1.6;
        gameState.bossCounterStunActive = true;
        gameState.bossAttackPattern = 'idle';
        kronosTeleMat.opacity = 0;
        const reboundDmg = w3Cfg ? w3Cfg.bossBassDropReboundDmg : 28;
        gameState.bossHp = Math.max(0, gameState.bossHp - reboundDmg);
        kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', `★ BASS REBOUND (-${reboundDmg})! ★`);
        counteredAttacker = true;
      }
    } else if (
      gameState.kronosRingState === 'windup_combo' ||
      gameState.kronosRingState === 'striking_combo'
    ) {
      // 2. SCRATCH COMBO 3-HIT STRING: counter window on the 3rd hit (step === 2)
      const step = gameState.bossComboStep || 0;
      if (step === 2) {
        gameState.bossStepWeaved = true;
        gameState.kronosRingState = 'counter_stun';
        gameState.kronosStateTimer = 0.85;
        gameState.counterBonusTimer = 1.6;
        gameState.bossCounterStunActive = true;
        gameState.bossAttackPattern = 'idle';
        kronosTeleMat.opacity = 0;
        const riposteDmg = w3Cfg ? w3Cfg.bossCounterRiposteDmg : 26;
        gameState.bossHp = Math.max(0, gameState.bossHp - riposteDmg);
        kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', `★ SCRATCH COUNTER (-${riposteDmg})! ★`);
        counteredAttacker = true;
      } else {
        gameState.bossStepWeaved = true;
      }
    } else if (kd <= TUNING.COUNTER_WEAVE_MAX_DIST) {
      const inLateWindup = (
        gameState.kronosRingState === 'windup' &&
        gameState.kronosStateTimer <= TUNING.COUNTER_WEAVE_LAST_WINDUP_SEC
      ) || gameState.kronosRingState === 'striking';
      if (inLateWindup) {
        gameState.kronosRingState = 'stunned';
        gameState.kronosStateTimer = 1.1;
        gameState.bossAttackPattern = 'idle';
        kronosTeleMat.opacity = 0;
        kronosRingBadge.update(gameState.bossHp, 100, 'stunned', '★ KRONOS STUNNED! ★');
        counteredAttacker = true;
      }
    }

    if (gameState.bossHp <= 0) {
      gameState.bossHp = 0;
      gameState.kronosRingState = 'ko';
      kronosTeleMat.opacity = 0;
      kronosRingBadge.update(0, 100, 'ko', '★ K.O.! VICTORY! ★');
      setStarburstText('K.O.! STAGE CLEAR!', 1.35);
      floorDial.updateBadge('STAGE CLEAR!', '#ffe042');
      audioEngine.playCombatSfx('stage-ko', timing.grade, kronosRig.root.position);
      updateHudNumbers();
      triggerGameEnd(true);
      return;
    }
  }

  if (counteredAttacker) {
    if (challengerRig.clipDriven && challengerRig.playClip) {
      challengerRig.playClip('counter-riposte', { fadeInSec: 0.05, loop: false });
      gameState.poseTimer = Math.max(gameState.poseTimer, 0.55);
    }
    gameState.counterBonusTimer = (gameState.kronosRingState === 'counter_stun') ? 1.6 : Math.max(gameState.counterBonusTimer, 1.5);
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + (gameState.kronosRingState === 'counter_stun' ? 25.0 : 15.0));
    floorDial.updateBadge('COUNTER WEAVE!', '#ffe042');
    setStarburstText('COUNTER WEAVE!', 1.16);
    audioEngine.playCombatSfx('counter-weave', timing.grade, gameState.playerPos);
    if (postProcessing && postProcessing.triggerImpact) {
      postProcessing.triggerImpact('COUNTER', challengerRig.root.position);
    }
  } else {
    setStarburstText('WEAVE!', 1.06);
    audioEngine.playCombatSfx('dodge', timing.grade, gameState.playerPos);
  }
  updateHudNumbers();
}

let _directorKnownStrikes = new Set();
let _directorLastSongTime = null;

// DJ Kronos as a director entity: the director reads/writes these fields; they map onto the
// existing boss state in gameState so the boss state machine keeps animating as before.
const kronosDirectorEntity = {
  id: 'kronos',
  isBoss: true,
  idx: 99,
  hp: 100,
  maxHp: 100,
  get active() { return Boolean(gameState.kronosInRing) && gameState.bossHp > 0 && gameState.kronosRingState !== 'ko'; },
  set active(v) {},
  get state() { return gameState.kronosRingState; },
  set state(v) { gameState.kronosRingState = v; },
  get stateTimer() { return gameState.kronosStateTimer; },
  set stateTimer(v) { gameState.kronosStateTimer = v; },
  get attackCooldown() { return gameState.kronosAttackCooldown || 0; },
  set attackCooldown(v) { gameState.kronosAttackCooldown = v; },
  get attackType() { return gameState.bossAttackPattern; },
  set attackType(v) { gameState.bossAttackPattern = v; },
  attackPattern: null,
  get targetImpactSongTime() { return gameState.kronosTargetImpactSongTime; },
  set targetImpactSongTime(v) {
    gameState.kronosTargetImpactSongTime = v;
    gameState.kronosTargetWindupEndSongTime = (v === null || v === undefined) ? null : v - KRONOS_BEAT_SEC * 0.28;
  },
  get windupTotalDur() { return gameState.kronosWindupTotal; },
  set windupTotalDur(v) { gameState.kronosWindupTotal = v; },
  get rig() { return kronosRig; },
  get teleMat() { return kronosTeleMat; },
  get teleRing() { return kronosTeleRing; },
  get badge() { return kronosRingBadge; },
  isDazed: false,
  vulnerableToFinisher: false
};

function resolveSectionAt(chart, songTime) {
  if (songTime === null || songTime === undefined) return null;
  if (chart && Array.isArray(chart.sections) && chart.sections.length > 0) {
    return getSectionAtTime(chart, songTime);
  }
  if (chart && Array.isArray(chart.bars) && chart.bars.length > 0) {
    const bar = chart.bars.find((b) => songTime >= b.startTime && songTime < b.endTime) || chart.bars[chart.bars.length - 1];
    const phase = bar.phase || 'stage';
    return {
      id: `phase_${phase}`,
      name: (bar.section || phase).toUpperCase(),
      phase,
      wave: phase === 'ring' ? 3 : (phase === 'unfold' ? 2 : 1),
      bossPhase: phase === 'ring' ? 1 : null,
      startTime: bar.startTime,
      endTime: bar.endTime
    };
  }
  return null;
}

function rosterForSection(section) {
  if (!section) return SECTION_ROSTERS.byPhase.stage;
  return SECTION_ROSTERS[section.id] || SECTION_ROSTERS.byPhase[section.phase] || SECTION_ROSTERS.byPhase.stage;
}

function assignBruiserArchetype(b, archetypeId) {
  const def = ARCHETYPE_DEFS[archetypeId] || ARCHETYPE_DEFS.hook_brawler;
  const arch = KRONOS_ENEMY_ARCHETYPES[archetypeId];
  b.archetype = archetypeId;
  b.hp = def.hp;
  b.maxHp = def.hp;
  b.attackType = arch ? (arch.pattern === 'charge' ? 'heavy_haymaker' : arch.pattern) : 'quick_hook';
  b.attackPattern = arch ? arch.pattern : 'quick_hook';
  gameState.spawnSeq += 1;
  b.badgeTitle = `${def.label} #${gameState.spawnSeq}`;
  b.badge.update(b.hp, b.maxHp, 'stalking', b.badgeTitle);
}

function respawnBruiser(b, archetypeId) {
  const toCenter = Math.atan2(-gameState.playerPos.x, -gameState.playerPos.z);
  const a = toCenter + (Math.random() - 0.5) * 2.2;
  const r = 3.6;
  b.rig.root.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
  b.rig.root.rotation.set(0, 0, 0);
  b.rig.root.visible = true;
  b.rig.hips.position.set(0, 1.0, 0);
  b.active = true;
  b.state = 'stalking';
  b.stateTimer = 0;
  b.isGuarding = false;
  b.isDazed = false;
  b.vulnerableToFinisher = false;
  b.isAirborne = false;
  b.verticalVelocity = 0;
  b.flying = null;
  b.guardCooldown = 99;
  b.attackCooldown = 0.9;
  if (b.velocity && typeof b.velocity.set === 'function') b.velocity.set(0, 0, 0);
  b.teleMat.opacity = 0;
  assignBruiserArchetype(b, archetypeId);
}

function beginSongSection(section, chart, songTime) {
  const prev = gameState.sectionId;
  gameState.sectionId = section.id;
  gameState.sectionName = section.name || section.id;
  gameState.bossPhase = section.bossPhase || 0;
  const roster = rosterForSection(section);
  gameState.sectionBudgetTotal = roster.budget;
  gameState.sectionBudgetLeft = roster.budget;
  gameState.sectionCleared = false;
  gameState.respawnTimer = 0;
  gameState.sectionRosterCursor = 0;
  const bar = Array.isArray(chart && chart.bars) ? chart.bars.findIndex((b) => songTime >= b.startTime && songTime < b.endTime) : -1;
  gameState.sectionLog.push({ id: section.id, name: gameState.sectionName, songTime: Number(songTime.toFixed(4)), expectedStart: section.startTime, barIndex: bar });

  const targetWave = section.wave || (section.phase === 'ring' ? 3 : (section.phase === 'unfold' ? 2 : 1));
  if (targetWave === 3 && !gameState.kronosInRing) {
    spawnWave(3); // Kronos leaps into the ring; the roster below keeps a flanker alive
  } else if (targetWave !== gameState.wave) {
    gameState.wave = targetWave;
  }
  if (prev !== null) {
    setStarburstText(`${gameState.sectionName}!`, 1.12);
    audioEngine.triggerCrowdHype('section-change', { section: section.id });
  }
  // Count the crew already standing against this section's budget.
  const standing = bruisers.filter((b) => b.active && b.state !== 'ko' && b.state !== 'flying').length;
  gameState.sectionBudgetLeft = Math.max(0, roster.budget - standing);
  // Retire surplus crew at a section start only when nobody is mid-swing.
  let surplus = standing - roster.count;
  for (let i = bruisers.length - 1; i >= 0 && surplus > 0; i--) {
    const b = bruisers[i];
    if (b.active && b.state === 'stalking') {
      b.active = false;
      b.state = 'ko';
      b.rig.root.visible = false;
      b.teleMat.opacity = 0;
      surplus -= 1;
      gameState.sectionBudgetLeft += 1;
    }
  }
  updateHudNumbers();
}

function maintainSectionRoster(section, dt) {
  const roster = rosterForSection(section);
  if (gameState.respawnTimer > 0) gameState.respawnTimer = Math.max(0, gameState.respawnTimer - dt);
  const standing = bruisers.filter((b) => b.active && b.state !== 'ko' && b.state !== 'flying').length;
  const anyFlying = bruisers.some((b) => b.state === 'flying');
  if (standing < roster.count && gameState.sectionBudgetLeft > 0 && gameState.respawnTimer <= 0 && !anyFlying) {
    const slot = bruisers.find((b) => !b.active || b.state === 'ko');
    if (slot) {
      const arch = roster.archetypes[(gameState.sectionRosterCursor || 0) % roster.archetypes.length];
      gameState.sectionRosterCursor = (gameState.sectionRosterCursor || 0) + 1;
      respawnBruiser(slot, arch);
      gameState.sectionBudgetLeft -= 1;
      gameState.respawnTimer = 1.1;
      floorDial.updateBadge(`${ARCHETYPE_DEFS[arch].label} STEPS IN`, '#ffffff');
      updateHudNumbers();
    }
  }
  if (!roster.boss && !gameState.sectionCleared && gameState.sectionBudgetLeft <= 0 && standing === 0 && !anyFlying) {
    gameState.sectionCleared = true;
    directorGrantFeverProgress(12.0, 'section-clear');
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + 10.0);
    setStarburstText('CREW CLEARED!', 1.2);
    floorDial.updateBadge('CREW CLEARED · DANCE TO THE NEXT DROP', '#ffe042');
  }
}

function startFinalBarFinisher(seq, songTime) {
  gameState.finisherSeq = {
    steps: seq.steps,
    startTime: seq.startTime,
    endTime: seq.endTime,
    landed: 0,
    used: new Set()
  };
  cancelActorSchedules(challengerRig);
  const holdSec = Math.max(0.5, seq.endTime - songTime + 0.5);
  gameState.kronosRingState = 'counter_stun';
  gameState.kronosStateTimer = holdSec;
  gameState.counterBonusTimer = holdSec;
  gameState.bossCounterStunActive = true;
  gameState.bossAttackPattern = 'idle';
  kronosTeleMat.opacity = 0;
  kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', '★ FINISH HIM · 4 BEATS [S] ★');
  setStarburstText('FINAL BAR! FINISH HIM!', 1.3);
  floorDial.updateBadge('HIT EVERY BEAT · JAB · CROSS · UPPERCUT · SLAM', '#ffe042');
  audioEngine.triggerCrowdHype('finisher-call', {});
  if (!reducedMotionEnabled) cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.25);
}

/**
 * Kronos survives to the music: through boss phase 1 his HP floors at 45, through phase 2 at 1,
 * and only the final-bar finisher can take him to 0 (Dead as Disco: a sync resolves to a K.O.
 * on its last marker). Returns true when the floor caught a would-be knockout.
 */
function kronosHpFloor() {
  if (!SONG_ENCOUNTER || !gameState.kronosInRing) return 0;
  if (gameState.finisherSeq) return gameState.finisherSeq.koReleased ? 0 : 1;
  if (gameState.bossPhase >= 2) return 1;
  return 45;
}

function applyKronosHpFloor(sourceLabel = '') {
  const floor = kronosHpFloor();
  if (floor > 0 && gameState.bossHp < floor) {
    gameState.bossHp = floor;
    if (gameState.kronosRingState === 'ko') {
      // A riposte or rebound would have knocked him out; he staggers instead and stays in the fight.
      gameState.kronosRingState = 'counter_stun';
      gameState.kronosStateTimer = 0.85;
      gameState.counterBonusTimer = Math.max(gameState.counterBonusTimer || 0, 1.2);
      gameState.bossCounterStunActive = true;
      gameState.bossAttackPattern = 'idle';
    }
    if (!gameState.kronosStaggerShown || gameState.kronosStaggerShown !== floor) {
      gameState.kronosStaggerShown = floor;
      setStarburstText(floor >= 45 ? 'KRONOS STAGGERS!' : 'KRONOS ON THE ROPES!', 1.22);
      floorDial.updateBadge(floor >= 45 ? 'HE HOLDS ON — RIDE OUT THE VERSE' : 'HOLD HIM TO THE FINAL BAR', '#ffe042');
      kronosRingBadge.update(gameState.bossHp, 100, 'stunned', floor >= 45 ? '★ STAGGERED · PHASE 1 ★' : '★ ON THE ROPES ★');
    }
    return true;
  }
  return false;
}

function finishBossKo(label = 'K.O.! STAGE CLEAR!') {
  if (gameState.isGameOver) return;
  gameState.bossHp = 0;
  gameState.kronosRingState = 'ko';
  kronosTeleMat.opacity = 0;
  kronosRingBadge.update(0, 100, 'ko', '★ K.O.! VICTORY! ★');
  setStarburstText(label, 1.35);
  floorDial.updateBadge('STAGE CLEAR!', '#ffe042');
  audioEngine.playCombatSfx('stage-ko', 'PERFECT', kronosRig.root.position);
  if (postProcessing && postProcessing.triggerImpact) postProcessing.triggerImpact('KO', kronosRig.root.position);
  if (!reducedMotionEnabled) cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.6);
  updateHudNumbers();
  triggerGameEnd(true);
}

/** Drives sections, rosters, the final-bar finisher and the song-end rule from song time. */
function updateSongEncounter(songTime, chart, dt) {
  if (!SONG_ENCOUNTER || songTime === null || songTime === undefined) return;
  const fullDuration = (chart && (chart.fullDuration || chart.loopDuration)) || KRONOS_FULL_DURATION;
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;

  // Song end: a looped track wraps, a one-shot track runs out.
  const wrapped = _directorLastSongTime !== null && songTime < _directorLastSongTime - 5.0;
  if (wrapped || songTime >= fullDuration - 0.06) {
    if (gameState.kronosInRing && gameState.bossHp > 0) {
      const f = gameState.finisherSeq;
      if (f && f.landed >= 2) {
        f.koReleased = true;
        finishBossKo('SPEAKERBOX K.O.!');
      } else {
        gameState.endReason = "TIME'S UP · KRONOS STANDS";
        triggerGameEnd(false);
      }
    } else if (!gameState.kronosInRing) {
      gameState.endReason = "TIME'S UP · THE CYPHER CLOSES";
      triggerGameEnd(false);
    }
    return;
  }

  const section = resolveSectionAt(chart, songTime);
  if (section && section.id !== gameState.sectionId) {
    beginSongSection(section, chart, songTime);
  }
  if (!gameState.kronosInRing && chart && Array.isArray(chart.sections)) {
    const bossSec = chart.sections.find((sec) => (sec.wave === 3 || sec.phase === 'ring') && sec.startTime > songTime);
    if (bossSec && bossSec.startTime - songTime <= 1.3) {
      spawnWave(3);
      gameState.bossPhase = bossSec.bossPhase || 1;
      setStarburstText('KRONOS DROPS IN!', 1.28);
    }
  }
  if (section) {
    const barIdx = Array.isArray(chart && chart.bars) ? chart.bars.findIndex((b) => songTime >= b.startTime && songTime < b.endTime) : -1;
    if (barIdx !== gameState.sectionBarIndex) gameState.sectionBarIndex = barIdx;
    maintainSectionRoster(section, dt);
  }

  // Final-bar finisher: when the last bar arrives with Kronos still standing, he is held open
  // and the player lands the four beats.
  const seq = chart && chart.finisherSequence;
  if (seq && Array.isArray(seq.steps) && gameState.kronosInRing && gameState.bossHp > 0 && !gameState.finisherSeq &&
      songTime >= seq.startTime - beatSec * 0.5) {
    startFinalBarFinisher(seq, songTime);
  }
}

function findBruiserByDirectorId(id) {
  for (let i = 0; i < bruisers.length; i++) {
    const b = bruisers[i];
    if (b.id === id || `bruiser_${b.idx}` === id) return b;
  }
  return null;
}

const STRIKE_CLIP_BY_PATTERN = Object.freeze({
  quick_hook: 'hook',
  hook: 'hook',
  double_tap: 'double-tap',
  heavy_haymaker: 'haymaker',
  haymaker: 'haymaker',
  bass_drop: 'bass-drop'
});

/** Plays an enemy's strike clip time-scaled so its authored impact frame lands on the marker. */
function playEnemyStrikeClip(rig, strike, songTime) {
  if (!rig || !rig.clipDriven || !rig.playClip) return;
  let clipName = STRIKE_CLIP_BY_PATTERN[strike.pattern] || STRIKE_CLIP_BY_PATTERN[strike.attackType] || null;
  if (strike.pattern === 'scratch_combo' || strike.attackType === 'scratch_combo') {
    clipName = ['scratch-1', 'scratch-2', 'scratch-3'][Math.max(0, Math.min(2, strike.comboStep || 0))];
  }
  if (!clipName || strike.pattern === 'charge') return; // the charge keeps its hand-posed rush
  const meta = rig.clipMetadata ? rig.clipMetadata[clipName] : null;
  const impactFrame = meta && Number.isFinite(meta.impactFrame) ? meta.impactFrame : 0.3;
  const remaining = Math.max(0.08, strike.markerTime - songTime);
  const timeScale = Math.max(0.35, Math.min(3.0, impactFrame / remaining));
  rig.playClip(clipName, { fadeInSec: 0.14, loop: false, timeScale });
}

/** Visual-only subwoofer shockwave for a director-resolved bass drop (damage is the director's). */
function spawnBassDropShockwaveVisual() {
  if (gameState.bossShockwave && gameState.bossShockwave.mesh) {
    scene.remove(gameState.bossShockwave.mesh);
    gameState.bossShockwave.mesh.geometry.dispose();
    gameState.bossShockwave.mesh.material.dispose();
  }
  kronosRig.hips.position.y = 0.90;
  kronosTeleMat.opacity = 0;
  setStarburstText('BASS DROP!', 1.25);
  if (!reducedMotionEnabled) cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.45);
  audioEngine.playCombatSfx('subwoofer-bass-drop', 'PERFECT', kronosRig.root.position);
  const shockwaveMesh = buildSubwooferShockwaveRing();
  const spawnPos = kronosRig.root.position.clone();
  shockwaveMesh.position.set(spawnPos.x, 0.04, spawnPos.z);
  scene.add(shockwaveMesh);
  gameState.bossShockwave = {
    active: true,
    visualOnly: true,
    radius: 0.25,
    innerRadius: 0.25,
    maxRadius: 6.5,
    speed: 5.5,
    evaded: true,
    hit: true,
    mesh: shockwaveMesh,
    pos: spawnPos
  };
  gameState.bossShockwaveActive = true;
}

/**
 * Runs the song-marker director for one frame: schedules enemy wind-ups so strikes land on
 * chart markers, resolves strikes/evasions, and syncs tokens and Fever into gameState.
 */
function runCombatDirector(songTime, dt, chart, waveCfg) {
  if (_directorLastSongTime !== null && songTime < _directorLastSongTime - 5.0) {
    // Song looped: re-arm the markers but keep the player's tokens and Fever.
    const tel = getDirectorTelemetry();
    resetDirector({ wave: gameState.wave, initialTakedownTokens: tel.takedownTokens, initialFeverMeter: tel.feverMeter });
    _directorKnownStrikes = new Set();
  }
  _directorLastSongTime = songTime;

  kronosDirectorEntity.hp = gameState.bossHp;
  const result = tickCombatDirector(songTime, dt, {
    gameState,
    chart,
    wave: gameState.wave,
    bruisers: bruisers.filter((b) => b.active && b.state !== 'ko' && b.state !== 'flying'),
    kronos: (gameState.kronosInRing && !gameState.finisherSeq) ? kronosDirectorEntity : null,
    challengerRig,
    maxSimultaneousAttackers: waveCfg.maxSimultaneousAttackers + (gameState.kronosInRing ? 1 : 0),
    onPlayerHit: (dmg, strike) => {
      const light = strike.attackType === 'quick_hook' || strike.attackType === 'double_tap';
      applyPlayerDamage(dmg, light ? 'BAM!' : 'WHAM!', light ? 0.25 : 0.38, light ? -0.035 : 0.055);
      floorDial.updateBadge('HIT! COUNTER [F] · DODGE [A]', '#ff1e38');
    }
  });

  const nowIds = new Set();
  for (const s of result.scheduledStrikes) {
    nowIds.add(s.markerId);
    if (!_directorKnownStrikes.has(s.markerId)) {
      if (s.attackerId === 'kronos') {
        const beatSecK = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
        audioEngine.scheduleBossTelegraphCue(
          s.attackType === 'bass_drop' ? 'bass_drop' : 'scratch_combo',
          beatSecK,
          Math.max(0.1, s.markerTime - songTime),
          kronosRig.root.position
        );
      } else {
        const b = findBruiserByDirectorId(s.attackerId);
        audioEngine.playCombatSfx('enemy-telegraph', 'PERFECT', b ? b.rig.root.position : gameState.playerPos);
        if (b) playEnemyStrikeClip(b.rig, s, songTime);
      }
      if (s.attackerId === 'kronos') playEnemyStrikeClip(kronosRig, s, songTime);
    }
  }
  _directorKnownStrikes = nowIds;
  gameState.directorScheduled = result.scheduledStrikes;

  for (const r of result.resolvedStrikes) {
    const rig = r.attackerId === 'kronos' ? kronosRig : (findBruiserByDirectorId(r.attackerId) || {}).rig;
    if (rig && rig._activeAction && !rig._activeAction.paused) rig._activeAction.timeScale = 1.0;
    if (r.attackerId === 'kronos' && (r.attackType === 'bass_drop' || r.pattern === 'bass_drop')) {
      spawnBassDropShockwaveVisual();
      if (boomboxStage && boomboxStage.triggerPyroBurst && !reducedMotionEnabled) {
        boomboxStage.triggerPyroBurst(1.4, gameState.feverRushTimer > 0, 0);
      }
      if (r.evaded) setStarburstText('BASS REBOUND!', 1.22);
    } else if (r.evaded && !r.countered) {
      floorDial.updateBadge('EVADED! FINISH [S]!', '#ffe042');
    }
  }
  if (gameState.kronosInRing) {
    applyKronosHpFloor('director');
    if (gameState.bossHp <= 0 && !gameState.isGameOver) {
      finishBossKo('K.O.! STAGE CLEAR!');
      return;
    }
  }

  gameState.takedownTokens = result.takedownTokens;
  gameState.feverMeter = result.feverMeter;

  const barSec = (chart && chart.barSec) || KRONOS_BAR_SEC;
  if (gameState.feverRushTimer > 0) {
    gameState.feverRushTimer = Math.max(0, gameState.feverRushTimer - dt);
    directorGrantFeverProgress(-100.0 * dt / (barSec * FEVER_RUSH_BARS), 'fever-drain');
    if (gameState.feverRushTimer <= 0) {
      floorDial.updateBadge('FEVER OVER', '#8899aa');
    }
  } else if (result.feverMeter >= 100.0) {
    gameState.feverRushTimer = barSec * FEVER_RUSH_BARS;
    gameState.feverActivations += 1;
    setStarburstText('FEVER RUSH!', 1.34);
    floorDial.updateBadge('FEVER RUSH! ×1.5 DAMAGE', '#ff3fb4');
    audioEngine.triggerCrowdHype('fever-rush', { combo: gameState.combo });
    if (boomboxStage && boomboxStage.triggerPyroBurst && !reducedMotionEnabled) {
      boomboxStage.triggerPyroBurst(1.65, true, 0);
    }
    if (!reducedMotionEnabled) cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.3);
  }
}

/**
 * Counter (F). Perfect: instant KO riposte on the attacker. Imperfect: strike negated, attacker dazed.
 * With no strike in its window the Challenger just guards for a beat.
 */
function executeCounterAction(nowSec, timing) {
  if (cooldownActive(gameState.lastCounterTime, nowSec, 0.22)) return;
  gameState.lastCounterTime = nowSec;
  const songTime = audioEngine.getSongTime();
  const chart = audioEngine.getActiveChart();

  if (gameState.isAttacking) {
    cancelActorSchedules(challengerRig);
    gameState.isAttacking = false;
    gameState.attackPhase = 'idle';
    gameState.pendingHit = null;
    gameState.inputBuffer = null;
  }
  gameState.counterAttempts += 1;

  const res = (DIRECTOR_ENABLED && songTime !== null)
    ? directorEvaluateCounterInput(songTime, 'counter', {
      chart,
      gameState,
      challengerRig,
      launchBruiserIntoStage,
      scheduleAction: (rig, clipName, t) => scheduleBeatWarpAction(rig, 'counter-riposte', t, {
        chart,
        clock: beatWarpClock,
        scheduleImpactSfx: false
      })
    })
    : { countered: false, grade: 'NONE' };

  if (res.countered) {
    const perfect = res.grade === 'PERFECT_COUNTER';
    if (perfect) gameState.perfectCounters += 1; else gameState.imperfectCounters += 1;
    if (gameState.kronosInRing) applyKronosHpFloor('counter');
    gameState.pose = 'counter';
    gameState.poseTimer = perfect ? 0.76 : 0.45;
    gameState.combo += 1;
    gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
    gameState.comboDecayTimer = TUNING.COMBO_DECAY_SEC;
    gameState.counterBonusTimer = 1.5;
    gameState.hype = Math.min(100.0, (gameState.hype || 0) + (perfect ? 25.0 : 12.0));
    gameState.takedownTokens = res.takedownTokens !== undefined ? res.takedownTokens : gameState.takedownTokens;
    if (!perfect && challengerRig.clipDriven && challengerRig.playClip) {
      challengerRig.playClip('guard', { fadeInSec: 0.04, loop: false });
    }
    floorDial.updateBadge(perfect ? 'PERFECT COUNTER K.O.!' : 'COUNTER! FINISH [S]!', perfect ? '#ffe042' : '#00e5ff');
    setStarburstText(perfect ? 'PERFECT COUNTER!' : 'COUNTER!', perfect ? 1.28 : 1.08);
    audioEngine.playCombatSfx('counter-weave', perfect ? 'PERFECT' : 'GOOD', gameState.playerPos);
    if (!reducedMotionEnabled) {
      gameState.cameraKick = perfect ? 0.34 : 0.18;
      gameState.cameraDutch = perfect ? -0.045 : -0.02;
    }
    triggerCameraJuice('dodge', perfect, 0);
    if (perfect) {
      gameState.hitStopTimer = 0.09;
      if (postProcessing && postProcessing.triggerImpact) postProcessing.triggerImpact('COUNTER', challengerRig.root.position);
    }
    updateStyleRankAndHype(0);
  } else {
    gameState.pose = 'counter';
    gameState.poseTimer = 0.30;
    if (challengerRig.clipDriven && challengerRig.playClip) {
      challengerRig.playClip('guard', { fadeInSec: 0.05, loop: false });
    }
    floorDial.updateBadge('NOTHING TO COUNTER', '#8899aa');
    audioEngine.playCombatSfx('dodge', 'MISS', gameState.playerPos);
  }
  updateHudNumbers();
}

function triggerCombatAction(action, isBufferedDequeue = false) {
  if (gameState.isPaused || gameState.isGameOver) return;

  const nowSec = combatClockSec();
  const songTime = audioEngine.getSongTime();
  const timing = evaluateBeatWindow(songTime);

  const btnMap = { dodge: btnA, punch: btnS, kick: btnD, counter: btnF };
  if (btnMap[action]) {
    btnMap[action].classList.add('pressed');
    setTimeout(() => btnMap[action].classList.remove('pressed'), 100);
  }

  // 1. BALANCED DODGE / WEAVE (Key: A) — Cooldown > i-frames, Last-155ms Counter Window, No Heal, No Combo Increment
  if (action === 'dodge') {
    executeDodgeAction(nowSec, timing, isBufferedDequeue);
    return;
  }
  if (action === 'counter') {
    executeCounterAction(nowSec, timing);
    return;
  }

  // Finisher (S on a dazed enemy) and token takedown (D with a token on a standing enemy)
  const fTarget = gameState.priorityTargetCache || findBestCombatTarget(TUNING.AUTO_AIM_MAX_DIST + 0.4);
  const fObj = fTarget && fTarget.type === 'bruiser' ? fTarget.obj : null;
  const wantsFinisher = Boolean(action === 'punch' && fObj && fObj.active && (fObj.state === 'dazed' || fObj.isDazed) && fTarget.dist <= TUNING.AUTO_AIM_MAX_DIST + 0.4);
  const wantsTakedown = Boolean(action === 'kick' && fObj && fObj.active && gameState.takedownTokens >= 1 &&
    fObj.state !== 'dazed' && fObj.state !== 'ko' && fObj.state !== 'flying' && fTarget.dist <= TUNING.AUTO_AIM_MAX_DIST + 0.4);

  // 2. ATTACK BUFFERING & RECOVERY CANCELING
  if (gameState.isAttacking) {
    if (gameState.attackPhase === 'startup' || gameState.attackPhase === 'active') {
      gameState.inputBuffer = {
        action,
        timestamp: nowSec
      };
      return;
    } else if (gameState.attackPhase === 'recovery') {
      gameState.isAttacking = false;
      gameState.attackPhase = 'idle';
      gameState.inputBuffer = null;
    }
  }

  // 3. OFF-BEAT MISS CHECK (Phase 3 Dead as Disco: off-beat resets combo & increments missedPresses, but executes normal ×1.0 attack!)
  if (timing.grade === 'MISS') {
    gameState.missedPresses += 1;
    gameState.combo = 0;
    gameState.comboDecayTimer = 0;
    updateStyleRankAndHype(0);
    floorDial.updateBadge('OFF-BEAT ×0.6', '#ff385c');
    updateHudNumbers();
  }

  // 4. START REAL BEAT-WARPED ATTACK LIFECYCLE (Section 2.1 & 2.3)
  gameState.isAttacking = true;
  gameState.combatEngagementTimer = 0.85;
  gameState.attackStartPose = challengerBlender ? challengerBlender.getCurrentPoseDict() : null;

  let currentPunchStep = 0;
  let moveKey = 'kick';
  if (wantsFinisher) {
    moveKey = 'finisher';
    currentPunchStep = 2;
    gameState.pose = 'punch-uppercut';
    gameState.attackType = 'finisher';
    gameState.punchStep = 0;
    gameState.lastPunchTime = nowSec;
  } else if (action === 'punch') {
    if (!cooldownActive(gameState.lastPunchTime, nowSec, 0.85)) {
      gameState.punchStep = 0;
    }
    currentPunchStep = gameState.punchStep || 0;
    moveKey = currentPunchStep === 0 ? 'punch-jab' : (currentPunchStep === 1 ? 'punch-cross' : 'punch-uppercut');
    gameState.pose = moveKey;
    gameState.attackType = moveKey;
    gameState.punchStep = (currentPunchStep + 1) % 3;
    gameState.lastPunchTime = nowSec;
  } else {
    moveKey = 'kick';
    gameState.pose = 'kick';
    gameState.attackType = 'kick';
  }

  // BeatWarp (Dead as Disco): the clip starts on the press; its wind-up section is time-warped so the
  // impact frame lands on the next half-beat of the chart, and the recovery section is stretched to
  // end on the following grid line. Grading judges the press; the warp guarantees the hit lands in time.
  const chart = audioEngine.getActiveChart();
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const moveCfg = TUNING.MOVES[moveKey] || TUNING.MOVES['punch-jab'];
  let startupDur = moveCfg.startup;
  let activeDur = moveCfg.active;
  let recoveryDur = moveCfg.recovery;
  let targetImpactSongTime = null;
  let beatWarp = null;
  if (songTime !== null && challengerRig.clipDriven) {
    beatWarp = scheduleBeatWarpAction(challengerRig, MOVE_CLIP_NAMES[moveKey] || moveKey, songTime, {
      chart,
      clock: beatWarpClock,
      fromCancel: Boolean(isBufferedDequeue),
      hitStopSec: predictHitStopSec(action, currentPunchStep, timing.grade),
      scheduleImpactSfx: false
    });
    targetImpactSongTime = beatWarp.impactTime;
    startupDur = Math.max(0.008, targetImpactSongTime - songTime);
    recoveryDur = Math.max(0.080, beatWarp.recoveryEndTime - targetImpactSongTime - activeDur);
    gameState.lastBeatWarpSchedule = beatWarp;
  } else if (songTime !== null) {
    if (timing.onBeat && timing.targetBeatTime !== undefined && timing.targetBeatTime !== null) {
      targetImpactSongTime = timing.targetBeatTime;
      const timeToTarget = targetImpactSongTime - songTime;
      startupDur = Math.max(0.008, Math.min(TUNING.ON_BEAT_WINDOW_SEC, timeToTarget));
    } else if (timing.timeUntilBeat !== undefined) {
      startupDur = THREE.MathUtils.clamp(timing.timeUntilBeat, 0.030, 0.165);
      targetImpactSongTime = songTime + startupDur;
    }
    recoveryDur = Math.max(0.120, beatSec * 0.25);
  }
  const totalDur = startupDur + activeDur + recoveryDur;

  gameState.attackPhase = 'startup';
  gameState.attackTimer = 0;
  gameState.recoveryTimer = recoveryDur;
  gameState.poseTimer = totalDur;
  gameState.canCancel = false;
  gameState.phaseDurations = {
    startup: startupDur,
    active: activeDur,
    recovery: recoveryDur,
    total: totalDur,
    beatWarp
  };

  // Lunge so the striking limb reaches the body on the impact frame: the distance comes from the
  // clip's own reach (measured at boot) plus the target's body radius, and the slide is eased over
  // the wind-up so the fighter arrives as the hit lands rather than gliding afterwards.
  const feverLunge = (gameState.feverRushTimer > 0 || wantsFinisher || wantsTakedown) ? 1.6 : 1.0;
  const targetInfo = findBestCombatTarget(
    (gameState.wave === 3 ? Math.max(TUNING.AUTO_AIM_MAX_DIST, 2.15) : TUNING.AUTO_AIM_MAX_DIST) * feverLunge
  );
  const reach = (challengerRig.strikeReach && challengerRig.strikeReach[moveKey]) || (moveKey === 'kick' ? 0.95 : 0.62);
  const targetRadius = targetInfo && targetInfo.type === 'kronos' ? 0.34 : 0.24;
  const desiredDist = Math.max(0.45, reach + targetRadius - (moveKey === 'kick' ? 0.18 : 0.07));   // kicks step in deeper: the shin, not the toe, should meet the body
  gameState.lunge = null;
  if (targetInfo) {   // always track the target through the wind-up; travel may start at zero and grow as it is knocked back
    const lungeDir = new THREE.Vector3().subVectors(targetInfo.pos, gameState.playerPos);
    lungeDir.y = 0;
    const lungeDist = Math.min(TUNING.MAX_LUNGE_DIST * feverLunge, Math.max(0, targetInfo.dist - desiredDist));
    lungeDir.normalize().multiplyScalar(lungeDist);
    const nextTarget = gameState.playerPos.clone().add(lungeDir);
    nextTarget.y = 0;
    if (nextTarget.length() > TUNING.PLAYER_MAX_RADIUS) nextTarget.setLength(TUNING.PLAYER_MAX_RADIUS);
    gameState.playerTarget.copy(nextTarget);
    gameState.lunge = {
      from: gameState.playerPos.clone(),
      to: nextTarget.clone(),
      target: targetInfo.obj || null,
      desiredDist,
      startSong: songTime,
      endSong: targetImpactSongTime,
      startWall: nowSec,
      dur: Math.max(0.05, startupDur)
    };
  } else {
    gameState.playerTarget.copy(gameState.playerPos);
  }

  // Queue hit resolution for the ACTIVE phase (damage is NOT applied on key-down!)
  gameState.pendingHit = {
    resolved: false,
    isMiss: false,
    action,
    punchStep: currentPunchStep,
    moveKey,
    timing,
    pressSongTime: songTime,
    targetImpactSongTime,
    beatWarp,
    isFinisher: wantsFinisher,
    isTakedown: wantsTakedown
  };

  gameState.activeSmears.push(smearArcPool.acquire(challengerRig.root.position, action === 'kick'));
}

// ============================================================================
// 6. CONTINUOUS POSE BLENDER & SKELETAL ANIMATION SYSTEM
// ============================================================================
class ContinuousPoseBlender {
  constructor(rig, options = {}) {
    this.rig = rig;
    this.lambda = options.lambda !== undefined ? options.lambda : 26.0;
    this.omegaMax = options.omegaMax !== undefined ? options.omegaMax : 16.0;
    this.maxStepFloor = options.maxStepFloor !== undefined ? options.maxStepFloor : 0.25;
    this.controlRootYaw = options.controlRootYaw !== undefined ? options.controlRootYaw : true;
    this.controlHipsPos = options.controlHipsPos !== undefined ? options.controlHipsPos : true;
    // facingSign: -1 for Challenger (-Z rig), +1 for Bruisers and Kronos (+Z rigs)
    this.facingSign = options.facingSign !== undefined ? options.facingSign : -1;

    this.jointNames = [
      'leftArm', 'leftElbow', 'rightArm', 'rightElbow',
      'leftLeg', 'leftKnee', 'leftAnkle', 'rightLeg',
      'rightKnee', 'rightAnkle', 'torso', 'hips'
    ];
    this.auxJointNames = ['headGroup'];
    this.allJoints = [...this.jointNames, ...this.auxJointNames];

    this.current = {};
    this.target = {};
    this.currentHipsPos = new THREE.Vector3(0, 1.0, 0);
    this.targetHipsPos = new THREE.Vector3(0, 1.0, 0);
    this.currentRootYaw = -0.18;
    this.targetRootYaw = -0.18;

    this.initJoints();
  }

  initJoints() {
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const node = this.rig[j];
      if (node && node.rotation) {
        this.current[j] = { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z };
      } else {
        this.current[j] = { x: 0, y: 0, z: 0 };
      }
      this.target[j] = { ...this.current[j] };
    }
    this.enforceJointLimits(this.current);
    this.enforceJointLimits(this.target);
    if (this.rig.hips && this.rig.hips.position) {
      this.currentHipsPos.copy(this.rig.hips.position);
      this.targetHipsPos.copy(this.rig.hips.position);
    }
    if (this.rig.root && this.rig.root.rotation) {
      this.currentRootYaw = this.rig.root.rotation.y;
      this.targetRootYaw = this.rig.root.rotation.y;
    }
  }

  enforceJointLimits(stateMap) {
    if (!stateMap) return;
    if (this.facingSign < 0) {
      // -Z rig (Challenger): forward elbow flexion in [0, 1.65], backward knee flexion in [-1.65, 0]
      if (stateMap.leftElbow) stateMap.leftElbow.x = THREE.MathUtils.clamp(stateMap.leftElbow.x, 0.0, 1.65);
      if (stateMap.rightElbow) stateMap.rightElbow.x = THREE.MathUtils.clamp(stateMap.rightElbow.x, 0.0, 1.65);
      if (stateMap.leftKnee) stateMap.leftKnee.x = THREE.MathUtils.clamp(stateMap.leftKnee.x, -1.65, 0.0);
      if (stateMap.rightKnee) stateMap.rightKnee.x = THREE.MathUtils.clamp(stateMap.rightKnee.x, -1.65, 0.0);
    } else {
      // +Z rig (Bruisers, DJ Kronos): forward elbow flexion in [-1.65, 0], backward knee flexion in [0, 1.65]
      if (stateMap.leftElbow) stateMap.leftElbow.x = THREE.MathUtils.clamp(stateMap.leftElbow.x, -1.65, 0.0);
      if (stateMap.rightElbow) stateMap.rightElbow.x = THREE.MathUtils.clamp(stateMap.rightElbow.x, -1.65, 0.0);
      if (stateMap.leftKnee) stateMap.leftKnee.x = THREE.MathUtils.clamp(stateMap.leftKnee.x, 0.0, 1.65);
      if (stateMap.rightKnee) stateMap.rightKnee.x = THREE.MathUtils.clamp(stateMap.rightKnee.x, 0.0, 1.65);
    }
  }

  getCurrentPoseDict() {
    const out = {};
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const cur = this.current[j];
      out[j] = cur ? [cur.x, cur.y, cur.z] : [0, 0, 0];
    }
    return out;
  }

  static wrapAngle(diff) {
    return ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  setTargetPose(poseDict) {
    if (!poseDict) return;
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const p = poseDict[j];
      if (p && this.target[j]) {
        if (Array.isArray(p)) {
          this.target[j].x = p[0];
          this.target[j].y = p[1];
          this.target[j].z = p[2];
        } else if (typeof p === 'object') {
          if (p.x !== undefined) this.target[j].x = p.x;
          if (p.y !== undefined) this.target[j].y = p.y;
          if (p.z !== undefined) this.target[j].z = p.z;
        }
      }
    }
    this.enforceJointLimits(this.target);
  }

  setTarget(poseDict) {
    this.setTargetPose(poseDict);
  }

  setTargetHipsPosition(x, y, z) {
    if (typeof x === 'object' && x !== null) {
      this.targetHipsPos.copy(x);
    } else {
      this.targetHipsPos.set(x, y, z);
    }
  }

  setTargetRootYaw(yaw) {
    this.targetRootYaw = yaw;
  }

  snapToPose(poseDict) {
    this.setTargetPose(poseDict);
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      if (this.current[j] && this.target[j]) {
        this.current[j].x = this.target[j].x;
        this.current[j].y = this.target[j].y;
        this.current[j].z = this.target[j].z;
      }
    }
    this.enforceJointLimits(this.current);
    this.applyToRig();
  }

  update(dt) {
    if (dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);
    const decayFactor = 1.0 - Math.exp(-this.lambda * clampedDt);
    const maxStep = Math.min(this.maxStepFloor, this.omegaMax * clampedDt);

    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const cur = this.current[j];
      const tgt = this.target[j];
      if (!cur || !tgt) continue;

      const dx = ContinuousPoseBlender.wrapAngle(tgt.x - cur.x);
      const dy = ContinuousPoseBlender.wrapAngle(tgt.y - cur.y);
      const dz = ContinuousPoseBlender.wrapAngle(tgt.z - cur.z);

      let sx = Math.abs(dx) < 1e-6 ? dx : dx * decayFactor;
      let sy = Math.abs(dy) < 1e-6 ? dy : dy * decayFactor;
      let sz = Math.abs(dz) < 1e-6 ? dz : dz * decayFactor;

      const stepMag = Math.hypot(sx, sy, sz);
      if (stepMag > maxStep && stepMag > 1e-6) {
        const scale = maxStep / stepMag;
        sx *= scale;
        sy *= scale;
        sz *= scale;
      }

      if (Math.abs(sx) > Math.abs(dx)) sx = dx;
      if (Math.abs(sy) > Math.abs(dy)) sy = dy;
      if (Math.abs(sz) > Math.abs(dz)) sz = dz;

      cur.x += sx;
      cur.y += sy;
      cur.z += sz;
    }

    const posAlpha = 1.0 - Math.exp(-18.0 * clampedDt);
    this.currentHipsPos.lerp(this.targetHipsPos, posAlpha);

    const yawDiff = ContinuousPoseBlender.wrapAngle(this.targetRootYaw - this.currentRootYaw);
    const maxYawStep = Math.min(0.25, 12.0 * clampedDt);
    let yawStep = yawDiff * (1.0 - Math.exp(-14.0 * clampedDt));
    if (Math.abs(yawStep) > maxYawStep) yawStep = Math.sign(yawStep) * maxYawStep;
    if (Math.abs(yawStep) > Math.abs(yawDiff)) yawStep = yawDiff;
    this.currentRootYaw += yawStep;

    this.enforceJointLimits(this.current);
    this.applyToRig();
  }

  /** Reads the rig's current joint rotations into the blender so it resumes from the clip's last pose. */
  syncCurrentFromRig() {
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const node = this.rig[j];
      if (node && node.rotation && this.current[j]) {
        this.current[j].x = node.rotation.x;
        this.current[j].y = node.rotation.y;
        this.current[j].z = node.rotation.z;
      }
    }
    if (this.rig.hips && this.rig.hips.position) this.currentHipsPos.copy(this.rig.hips.position);
  }

  updateYawOnly(dt) {
    if (dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);
    const yawDiff = ContinuousPoseBlender.wrapAngle(this.targetRootYaw - this.currentRootYaw);
    const maxYawStep = Math.min(0.25, 12.0 * clampedDt);
    let yawStep = yawDiff * (1.0 - Math.exp(-14.0 * clampedDt));
    if (Math.abs(yawStep) > maxYawStep) yawStep = Math.sign(yawStep) * maxYawStep;
    if (Math.abs(yawStep) > Math.abs(yawDiff)) yawStep = yawDiff;
    this.currentRootYaw += yawStep;
    if (this.controlRootYaw && this.rig.root && this.rig.root.rotation) {
      this.rig.root.rotation.set(0, this.currentRootYaw, 0);
    }
  }

  applyToRig() {
    for (let i = 0; i < this.allJoints.length; i++) {
      const j = this.allJoints[i];
      const node = this.rig[j];
      const cur = this.current[j];
      if (node && node.rotation && cur) {
        node.rotation.set(cur.x, cur.y, cur.z);
      }
    }
    if (this.controlHipsPos && this.rig.hips && this.rig.hips.position) {
      this.rig.hips.position.copy(this.currentHipsPos);
    }
    if (this.controlRootYaw && this.rig.root && this.rig.root.rotation) {
      this.rig.root.rotation.set(0, this.currentRootYaw, 0);
    }
  }
}

const challengerBlender = new ContinuousPoseBlender(challengerRig, {
  lambda: 26.0,
  omegaMax: 16.0,
  maxStepFloor: 0.25,
  controlRootYaw: true,
  controlHipsPos: true,
  facingSign: -1
});

bruisers.forEach((b) => {
  b.blender = new ContinuousPoseBlender(b.rig, {
    lambda: 22.0,
    omegaMax: 16.0,
    maxStepFloor: 0.25,
    controlRootYaw: false,
    controlHipsPos: false,
    facingSign: 1
  });
});

const kronosBlender = new ContinuousPoseBlender(kronosRig, {
  lambda: 22.0,
  omegaMax: 16.0,
  maxStepFloor: 0.25,
  controlRootYaw: false,
  controlHipsPos: false,
  facingSign: 1
});
kronosRig.blender = kronosBlender;

const CHALLENGER_POSES = {
  idle: {
    hips: [-0.02, -0.14, 0], torso: [0.04, -0.10, 0.02], headGroup: [-0.02, 0.12, 0],
    leftArm: [0.65, -0.22, -0.40], leftElbow: [1.35, 0, 0],
    rightArm: [0.75, 0.22, 0.40], rightElbow: [1.30, 0, 0],
    leftLeg: [0.24, 0.14, -0.18], leftKnee: [-0.40, 0, 0], leftAnkle: [0.16, 0, 0.18],
    rightLeg: [-0.14, -0.14, 0.18], rightKnee: [-0.24, 0, 0], rightAnkle: [0.38, 0, -0.18]
  },
  'punch-jab': {
    chamber: {
      hips: [0.02, -0.08, 0], torso: [0.05, -0.04, 0], headGroup: [-0.02, 0.08, 0],
      leftArm: [0.82, -0.14, -0.28], leftElbow: [1.12, 0, 0],
      rightArm: [0.78, 0.24, 0.38], rightElbow: [1.38, 0, 0],
      leftLeg: [0.16, 0.10, -0.14], leftKnee: [-0.28, 0, 0], leftAnkle: [0.12, 0, 0.10],
      rightLeg: [-0.08, -0.10, 0.14], rightKnee: [-0.18, 0, 0], rightAnkle: [0.24, 0, -0.10]
    },
    apex: {
      hips: [0.06, -0.24, 0], torso: [0.08, -0.34, -0.04], headGroup: [-0.04, 0.26, 0],
      leftArm: [1.54, -0.06, -0.12], leftElbow: [0.08, 0, 0],
      rightArm: [0.82, 0.26, 0.36], rightElbow: [1.42, 0, 0],
      leftLeg: [0.08, 0.06, -0.12], leftKnee: [-0.14, 0, 0], leftAnkle: [0.06, 0, 0.06],
      rightLeg: [-0.18, -0.08, 0.16], rightKnee: [-0.12, 0, 0], rightAnkle: [0.22, 0, -0.08]
    }
  },
  'punch-cross': {
    chamber: {
      hips: [0.04, -0.26, 0], torso: [0.06, -0.32, 0.03], headGroup: [-0.02, 0.22, 0],
      leftArm: [0.92, -0.16, -0.26], leftElbow: [1.10, 0, 0],
      rightArm: [0.62, 0.28, 0.44], rightElbow: [1.42, 0, 0],
      leftLeg: [0.14, 0.08, -0.14], leftKnee: [-0.24, 0, 0], leftAnkle: [0.10, 0, 0.08],
      rightLeg: [-0.10, -0.12, 0.16], rightKnee: [-0.22, 0, 0], rightAnkle: [0.26, 0, -0.12]
    },
    apex: {
      hips: [0.10, 0.30, 0], torso: [0.12, 0.44, -0.05], headGroup: [-0.06, -0.34, 0],
      leftArm: [0.72, -0.24, -0.38], leftElbow: [1.42, 0, 0],
      rightArm: [1.56, 0.08, 0.14], rightElbow: [0.08, 0, 0],
      leftLeg: [0.22, 0.04, -0.12], leftKnee: [-0.18, 0, 0], leftAnkle: [0.06, 0, 0.04],
      rightLeg: [-0.24, 0.12, 0.18], rightKnee: [-0.10, 0, 0], rightAnkle: [0.30, 0, -0.08]
    }
  },
  'punch-uppercut': {
    chamber: {
      hips: [0.06, -0.24, 0.06], torso: [0.14, -0.30, 0.10], headGroup: [-0.04, 0.20, -0.04],
      leftArm: [0.74, -0.20, -0.36], leftElbow: [1.38, 0, 0],
      rightArm: [0.32, 0.18, 0.32], rightElbow: [1.52, 0, 0],
      leftLeg: [0.28, 0.08, -0.16], leftKnee: [-0.46, 0, 0], leftAnkle: [0.18, 0, 0.10],
      rightLeg: [-0.06, -0.10, 0.16], rightKnee: [-0.36, 0, 0], rightAnkle: [0.32, 0, -0.10]
    },
    apex: {
      hips: [-0.06, 0.28, -0.06], torso: [-0.12, 0.42, -0.10], headGroup: [0.06, -0.28, 0.04],
      leftArm: [0.68, -0.26, -0.42], leftElbow: [1.40, 0, 0],
      rightArm: [1.72, 0.12, 0.16], rightElbow: [0.68, 0, 0],
      leftLeg: [0.08, 0.04, -0.12], leftKnee: [-0.12, 0, 0], leftAnkle: [0.04, 0, 0.04],
      rightLeg: [-0.18, 0.10, 0.14], rightKnee: [-0.08, 0, 0], rightAnkle: [0.22, 0, -0.06]
    }
  },
  kick: {
    chamber: {
      hips: [-0.08, 0.18, 0.14], torso: [-0.06, 0.12, 0.10], headGroup: [0.02, -0.12, -0.04],
      leftArm: [0.58, -0.12, -0.42], leftElbow: [1.22, 0, 0],
      rightArm: [0.36, 0.16, 0.56], rightElbow: [1.05, 0, 0],
      leftLeg: [0.08, 0.14, -0.18], leftKnee: [-0.22, 0, 0], leftAnkle: [0.12, 0, 0.10],
      rightLeg: [1.18, -0.18, 0.38], rightKnee: [-1.15, 0, 0], rightAnkle: [0.25, 0, 0]
    },
    apex: {
      hips: [-0.16, 0.42, 0.28], torso: [-0.14, -0.22, 0.18], headGroup: [0.06, -0.18, -0.08],
      leftArm: [0.46, 0.12, -0.52], leftElbow: [1.05, 0, 0],
      rightArm: [-0.18, -0.14, 0.92], rightElbow: [0.48, 0, 0],
      leftLeg: [-0.10, 0.18, -0.22], leftKnee: [-0.14, 0, 0], leftAnkle: [0.08, 0, 0.08],
      rightLeg: [1.46, -0.24, 0.62], rightKnee: [-0.06, 0, 0], rightAnkle: [-0.35, 0, 0]
    }
  },
  dodge: {
    hips: [-0.18, 0.20, 0.38], torso: [0.22, -0.22, 0.18], headGroup: [0.10, -0.15, 0.12],
    leftArm: [0.85, 0.30, -0.35], leftElbow: [1.35, 0, 0],
    rightArm: [0.90, -0.25, 0.35], rightElbow: [1.30, 0, 0],
    leftLeg: [0.32, 0, -0.22], leftKnee: [-0.40, 0, 0], leftAnkle: [0, 0, 0],
    rightLeg: [-0.24, 0, 0.28], rightKnee: [-0.24, 0, 0], rightAnkle: [0, 0, 0]
  },
  hurt: {
    hips: [-0.14, 0.16, -0.08], torso: [-0.28, 0.22, -0.10], headGroup: [-0.22, -0.18, 0.08],
    leftArm: [0.42, 0.25, -0.52], leftElbow: [1.45, 0, 0],
    rightArm: [0.48, -0.25, 0.52], rightElbow: [1.42, 0, 0],
    leftLeg: [0.28, 0.10, -0.20], leftKnee: [-0.48, 0, 0], leftAnkle: [0.20, 0, 0.14],
    rightLeg: [-0.22, -0.10, 0.20], rightKnee: [-0.36, 0, 0], rightAnkle: [0.32, 0, -0.14]
  }
};

const _LERP_JOINT_LIST = [
  'leftArm', 'leftElbow', 'rightArm', 'rightElbow',
  'leftLeg', 'leftKnee', 'leftAnkle', 'rightLeg',
  'rightKnee', 'rightAnkle', 'torso', 'hips', 'headGroup'
];

function lerpPoseDict(pA, pB, t) {
  const result = {};
  for (let i = 0; i < _LERP_JOINT_LIST.length; i++) {
    const j = _LERP_JOINT_LIST[i];
    const a = pA[j] || [0, 0, 0];
    const b = pB[j] || a;
    result[j] = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }
  return result;
}

function ensureChallengerIdleClip(songTime) {
  const rig = challengerRig;
  if (!rig.clipDriven || !rig.playClip) return;
  if (rig._activeClipName === 'idle-dance' && rig._activeAction && rig._activeAction.isRunning()) return;
  const chart = audioEngine.getActiveChart();
  const barSec = (chart && chart.barSec) || KRONOS_BAR_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const clip = rig.clips ? rig.clips.get('idle-dance') : null;
  const clipDur = clip && clip.duration > 0 ? clip.duration : 2.6;
  // Start the two-bar groove at the song's current bar phase (Hi-Fi Rush rule), scaled to the bar length.
  const phase = (songTime !== null && barSec > 0)
    ? ((((songTime - firstOffset) % barSec) + barSec) % barSec) / barSec
    : 0;
  rig.playClip('idle-dance', {
    loop: true,
    fadeInSec: 0.14,
    startTime: phase * clipDur,
    timeScale: clipDur / barSec
  });
}

function poseChallengerClipDriven(rig, pose, elapsed, beatPulse, dt, rawDt) {
  challengerBlender.updateYawOnly(dt);
  if (gameState.debugFreezeClip) return; // debug: hold whatever clip frame was sampled
  if (gameState.isAttacking && gameState.phaseDurations) {
    const p = gameState.phaseDurations;
    const t = gameState.attackTimer;
    const startupEnd = p.startup || 0.065;
    const activeEnd = startupEnd + (p.active || 0.060);
    const total = p.total || (activeEnd + (p.recovery || 0.160));
    const isKick = gameState.pose === 'kick' || gameState.pose === 'showcase-kick';
    kickSmear.smearGroup.visible = false;
    if (isKick && challengerRig.rightAnkle) {
      if (t < startupEnd) {
        const tau = Math.min(1.0, Math.max(0.0, t / Math.max(0.001, startupEnd)));
        if (tau > 0.35) {
          challengerRig.rightAnkle.getWorldPosition(_footWorld);
          footTrail.sample(_footWorld, (tau - 0.35) / 0.65);
        }
      } else if (t < activeEnd + 0.06) {
        challengerRig.rightAnkle.getWorldPosition(_footWorld);
        footTrail.sample(_footWorld, 1.0);
      } else {
        footTrail.release(rawDt);
      }
    } else {
      footTrail.release(rawDt);
    }
    return;
  }
  kickSmear.smearGroup.visible = false;
  footTrail.release(rawDt);
  if (pose === 'hurt' || gameState.playerHitStunTimer > 0 || pose === 'dodge' || pose === 'counter') return;
  const songTime = audioEngine.getSongTime();
  // Beat-locked footwork: while the Challenger drifts, step clips plant on the half-beats.
  const prev = gameState._stepPrevPos || (gameState._stepPrevPos = gameState.playerPos.clone());
  const speed = dt > 0 ? prev.distanceTo(gameState.playerPos) / dt : 0;
  prev.copy(gameState.playerPos);
  if (hasActiveScheduleFor(challengerRig)) return;
  if (updateLocomotionClip(challengerRig, speed, songTime)) return;
  ensureChallengerIdleClip(songTime);
}

function poseChallenger(rig, pose, elapsed, beatPulse, dt = 0.016, rawDt = dt) {
  const kneeBounce = beatPulse * 0.045;
  const breath = Math.sin(elapsed * 2.8) * 0.03;

  let targetYaw = -0.18;
  const targetInfo = gameState.priorityTargetCache;
  if (targetInfo && targetInfo.pos && (gameState.isAttacking || gameState.combatEngagementTimer > 0)) {
    const dx = targetInfo.pos.x - gameState.playerPos.x;
    const dz = targetInfo.pos.z - gameState.playerPos.z;
    targetYaw = Math.atan2(-dx, -dz);
    targetYaw = Math.max(-1.15, Math.min(1.15, targetYaw));
  }
  challengerBlender.setTargetRootYaw(targetYaw);

  if (challengerRig.clipDriven) {
    poseChallengerClipDriven(rig, pose, elapsed, beatPulse, dt, rawDt);
    return;
  }

  let targetJoints = null;
  let targetHipsY = 1.00;

  if (gameState.isAttacking && gameState.phaseDurations) {
    const p = gameState.phaseDurations;
    const t = gameState.attackTimer;
    const startupEnd = p.startup || 0.065;
    const activeEnd = startupEnd + (p.active || 0.060);
    const total = p.total || (activeEnd + (p.recovery || 0.160));

    const actKey = (gameState.pose === 'punch' || gameState.pose === 'punch-cross') ? 'punch-cross' :
      (gameState.pose === 'punch-jab' ? 'punch-jab' :
      (gameState.pose === 'punch-uppercut' ? 'punch-uppercut' :
      (gameState.pose === 'kick' || gameState.pose === 'showcase-kick' ? 'kick' : null)));

    if (actKey && CHALLENGER_POSES[actKey]) {
      const config = CHALLENGER_POSES[actKey];
      const idleConfig = CHALLENGER_POSES.idle;
      const startPose = gameState.attackStartPose || idleConfig;

      if (t < startupEnd) {
        const tau = Math.min(1.0, Math.max(0.0, t / Math.max(0.001, startupEnd)));
        if (tau < 0.40) {
          const u = tau / 0.40;
          const ease = u * u * (3.0 - 2.0 * u);
          targetJoints = lerpPoseDict(startPose, config.chamber, ease);
          targetHipsY = 1.00 - ease * (actKey === 'punch-uppercut' ? 0.07 : 0.03);
        } else {
          const u = (tau - 0.40) / 0.60;
          const ease = Math.sin(u * Math.PI * 0.5);
          targetJoints = lerpPoseDict(config.chamber, config.apex, ease);
          targetHipsY = 1.00 + (actKey === 'kick' ? 0.03 : (actKey === 'punch-uppercut' ? 0.06 : 0.01)) * ease;
        }
        if (actKey === 'kick' && tau > 0.40 && kickSmear.updateSweep) {
          kickSmear.updateSweep((tau - 0.40) / 0.60 * 0.85, false, beatPulse);
        } else {
          kickSmear.smearGroup.visible = false;
        }
      } else if (t < activeEnd) {
        // Hold full 100% apex extension on the beat & throughout active phase / hit-stop
        targetJoints = config.apex;
        targetHipsY = 1.00 + (actKey === 'kick' ? 0.03 : (actKey === 'punch-uppercut' ? 0.06 : 0.01));
        if (actKey === 'kick') {
          if (kickSmear.updateSweep) {
            kickSmear.updateSweep(1.0, false, beatPulse);
          } else {
            kickSmear.smearGroup.visible = true;
            kickSmear.arcMat.opacity = 0.92 + beatPulse * 0.08;
          }
        } else {
          kickSmear.smearGroup.visible = false;
        }
      } else {
        const tau = Math.min(1.0, Math.max(0.0, (t - activeEnd) / Math.max(0.001, total - activeEnd)));
        const ease = 1.0 - Math.pow(1.0 - tau, 2.0);
        targetJoints = lerpPoseDict(config.apex, idleConfig, ease);
        targetHipsY = 1.00 - (1.0 - ease) * 0.02;
        if (actKey === 'kick') {
          if (kickSmear.updateSweep) {
            kickSmear.updateSweep(ease, true, beatPulse);
          } else {
            kickSmear.arcMat.opacity = Math.max(0, 0.92 * (1.0 - ease));
            if (ease > 0.8) kickSmear.smearGroup.visible = false;
          }
        } else {
          kickSmear.smearGroup.visible = false;
        }
      }
    }
  }

  if (!targetJoints) {
    if (pose === 'hurt' || gameState.playerHitStunTimer > 0) {
      targetJoints = CHALLENGER_POSES.hurt;
      targetHipsY = 0.93;
      kickSmear.smearGroup.visible = false;
    } else if (pose === 'dodge' || pose === 'counter') {
      targetJoints = CHALLENGER_POSES.dodge;
      targetHipsY = 0.88;
      kickSmear.smearGroup.visible = false;
    } else {
      targetJoints = {
        hips: [-0.02, -0.14, 0],
        torso: [0.04 + breath, -0.10, 0.02],
        headGroup: [-0.02, 0.12, 0],
        leftLeg: [0.24, 0.14, -0.18],
        leftKnee: [-0.40 - kneeBounce, 0, 0],
        leftAnkle: [0.16, 0, 0.18],
        rightLeg: [-0.14, -0.14, 0.18],
        rightKnee: [-0.24 - kneeBounce, 0, 0],
        rightAnkle: [0.38, 0, -0.18],
        leftArm: [0.65, -0.22, -0.40],
        leftElbow: [1.35 + breath * 0.5, 0, 0],
        rightArm: [0.75, 0.22, 0.40],
        rightElbow: [1.30 + breath * 0.5, 0, 0]
      };
      targetHipsY = 1.00 - kneeBounce;
      kickSmear.smearGroup.visible = false;
    }
  }

  challengerBlender.setTargetPose(targetJoints);
  challengerBlender.setTargetHipsPosition(0, targetHipsY, 0);
  const blenderDt = (gameState.isAttacking && gameState.attackPhase === 'active' && gameState.hitStopTimer > 0)
    ? rawDt
    : dt;
  challengerBlender.update(blenderDt);
}

// ============================================================================
// 7. SHELL OVERLAYS, INPUT LISTENERS, VISIBILITY & ACCESSIBILITY CONTROLS
// ============================================================================
let _wasPlayingBeforePause = false;

function togglePause(forceState = null) {
  if (!gameState.gameStarted || gameState.isGameOver) return;
  const nextPaused = forceState !== null ? Boolean(forceState) : !gameState.isPaused;
  if (nextPaused === gameState.isPaused) return;
  gameState.isPaused = nextPaused;

  if (gameState.isPaused) {
    _wasPlayingBeforePause = audioEngine.isPlaying;
    audioEngine.pause();
    if (btnPlay) {
      btnPlay.classList.remove('playing');
      btnPlay.textContent = '▶ PLAY';
    }
    if (elPauseOverlay) elPauseOverlay.classList.remove('hidden');
  } else {
    if (elPauseOverlay) elPauseOverlay.classList.add('hidden');
    try { clock.getDelta(); } catch (e) { /* visibility change before the clock exists */ }
    if (_wasPlayingBeforePause) {
      audioEngine.play().then((playing) => {
        if (btnPlay) {
          btnPlay.classList.toggle('playing', playing);
          btnPlay.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
        }
      });
    }
  }
}

async function enterCypherFromStartOverlay() {
  gameState.gameStarted = true;
  gameState.isPaused = false;
  gameState.isGameOver = false;
  gameState.runStartTimeMs = performance.now();
  document.body.dataset.state = 'playing';
  toggleKronosAutoTour(false);
  setCameraPreset('orbit', false);
  if (elStartOverlay) elStartOverlay.classList.add('hidden');
  clock.getDelta();
  const playing = await audioEngine.play();
  if (btnPlay) {
    btnPlay.classList.toggle('playing', playing);
    btnPlay.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
  }
}

if (elBtnStartCypher) {
  const _startBtnText = 'ENTER THE CYPHER';
  elBtnStartCypher.disabled = true;
  elBtnStartCypher.textContent = 'LOADING…';
  setBootProgress('Loading authored fight clips…', 92);
  const _kronosAssetsWait = Promise.race([
    whenKronosV2AssetsReady().catch(() => {}),
    new Promise((r) => setTimeout(r, 3200))
  ]);
  const _kronosClipsWait = Promise.race([
    _clipPreloadPromise
      .then((clipCount) => preloadEnemyClips().then((enemyCounts) => ({ clipCount, enemyCounts })))
      .catch(() => ({ clipCount: 0, enemyCounts: [] })),
    new Promise((r) => setTimeout(() => r({ clipCount: 0, enemyCounts: [] }), 3600))
  ]);

  Promise.all([_kronosClipsWait, _kronosAssetsWait]).then(([{ clipCount, enemyCounts }]) => {
    elBtnStartCypher.disabled = false;
    elBtnStartCypher.textContent = _startBtnText;
    const total = clipCount + (Array.isArray(enemyCounts) ? enemyCounts.reduce((a, b) => a + (b || 0), 0) : 0);
    setBootProgress(total > 0 ? `Arena Ready · ${total} fight clips · 92 BPM` : 'Arena Ready · 92 BPM Cypher Loaded', 100);
    const bootWrap = document.getElementById('boot-progress-wrap');
    if (bootWrap) {
      setTimeout(() => { bootWrap.classList.add('boot-complete'); }, 650);
    }
    kronosLoader.done();
  });
  elBtnStartCypher.addEventListener('click', () => {
    enterCypherFromStartOverlay();
  });
}

// Bind Cinema Launch Dock & Gameplay Utility Controls (Auto tour, Atmosphere, WIRE, Hide UI)
{
  const btnDockTour = document.getElementById('btn-kronos-tour');
  const btnDockAtmo = document.getElementById('btn-kronos-atmo');
  const btnDockWire = document.getElementById('btn-kronos-wire');
  const btnDockHide = document.getElementById('btn-kronos-hide');
  const btnRestoreUi = document.getElementById('btn-kronos-restore-ui');
  const btnHudTour = document.getElementById('btn-hud-tour');
  const btnHudAtmo = document.getElementById('btn-hud-atmo');
  const btnHudWire = document.getElementById('btn-hud-wire');

  if (btnDockTour) {
    btnDockTour.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!kronosCinemaState.autoTour) toggleKronosAutoTour(true);
      else setKronosTourStop(kronosCinemaState.tourStopIdx + 1);
    });
  }
  if (btnHudTour) {
    btnHudTour.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleKronosAutoTour();
    });
  }
  if (btnDockAtmo) {
    btnDockAtmo.addEventListener('click', (e) => {
      e.stopPropagation();
      applyKronosAtmosphere(kronosAtmoIndex + 1);
    });
  }
  if (btnHudAtmo) {
    btnHudAtmo.addEventListener('click', (e) => {
      e.stopPropagation();
      applyKronosAtmosphere(kronosAtmoIndex + 1);
    });
  }
  if (btnDockWire) {
    btnDockWire.addEventListener('click', (e) => {
      e.stopPropagation();
      kronosWireSweep.triggerSweep();
    });
  }
  if (btnHudWire) {
    btnHudWire.addEventListener('click', (e) => {
      e.stopPropagation();
      kronosWireSweep.triggerSweep();
    });
  }
  if (btnDockHide) {
    btnDockHide.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleKronosHideUi();
    });
  }
  if (btnRestoreUi) {
    btnRestoreUi.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleKronosHideUi(false);
    });
  }
}

const btnPause = document.getElementById('btn-pause');
const btnResume = document.getElementById('btn-resume-cypher') || document.getElementById('btn-resume');
const btnRestart = document.getElementById('btn-restart');
const btnPauseRestart = document.getElementById('btn-pause-restart');
const btnResultsRestart = document.getElementById('btn-results-restart');

if (btnPause) btnPause.addEventListener('click', () => togglePause());
if (btnResume) btnResume.addEventListener('click', () => togglePause(false));
if (btnRestart) btnRestart.addEventListener('click', () => restartGame({ fromUserGesture: true }));
if (btnPauseRestart) btnPauseRestart.addEventListener('click', () => restartGame({ fromUserGesture: true }));
if (btnResultsRestart) btnResultsRestart.addEventListener('click', () => restartGame({ fromUserGesture: true }));

const btnReducedMotion = document.getElementById('btn-reduced-motion');
function updateReducedMotionPill() {
  if (!btnReducedMotion) return;
  btnReducedMotion.textContent = reducedMotionEnabled ? 'MOTION: REDUCED' : 'MOTION: FULL';
  btnReducedMotion.setAttribute('aria-pressed', String(reducedMotionEnabled));
  btnReducedMotion.classList.toggle('active', reducedMotionEnabled);
}
updateReducedMotionPill();
if (btnReducedMotion) {
  btnReducedMotion.addEventListener('click', () => {
    reducedMotionEnabled = !reducedMotionEnabled;
    window.__kronosReducedMotion = reducedMotionEnabled;
    updateReducedMotionPill();
  });
}

const btnMute = document.getElementById('btn-mute');
const volumeSlider = document.getElementById('volume-slider');
if (btnMute) {
  btnMute.addEventListener('click', () => {
    const muted = audioEngine.toggleMute();
    btnMute.textContent = muted ? 'MUTE' : 'VOL';
    btnMute.setAttribute('aria-pressed', String(muted));
  });
}
if (volumeSlider) {
  volumeSlider.addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    audioEngine.setVolume(v);
    if (btnMute) {
      btnMute.textContent = audioEngine.isMuted ? 'MUTE' : 'VOL';
      btnMute.setAttribute('aria-pressed', String(audioEngine.isMuted));
    }
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (gameState.gameStarted && !gameState.isGameOver && !gameState.isPaused) {
      togglePause(true);
    } else if (audioEngine.isPlaying) {
      audioEngine.pause();
      if (btnPlay) {
        btnPlay.classList.remove('playing');
        btnPlay.textContent = '▶ PLAY';
      }
    }
  } else {
    clock.getDelta();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'h') {
    e.preventDefault();
    toggleKronosHideUi();
    return;
  }
  if (k === 'w' && e.shiftKey) {
    e.preventDefault();
    kronosWireSweep.triggerSweep();
    return;
  }
  if (k === 'p' || k === 'escape') {
    togglePause();
    return;
  }
  if (k === 'm') {
    if (btnMute) btnMute.click();
    return;
  }
  if (k === 'r') {
    restartGame({ fromUserGesture: true });
    return;
  }
  if (k === 'c') {
    toggleKronosAutoTour(false);
    resetCameraToOrbit();
    return;
  }
  if (k === ' ') {
    e.preventDefault();
    if (!gameState.gameStarted && elBtnStartCypher) {
      enterCypherFromStartOverlay();
    } else if (btnPlay) {
      btnPlay.click();
    }
    return;
  }
  if (!gameState.gameStarted && elStartOverlay && !elStartOverlay.classList.contains('hidden')) {
    gameState.gameStarted = true;
    document.body.dataset.state = 'playing';
    toggleKronosAutoTour(false);
    gameState.runStartTimeMs = performance.now();
    elStartOverlay.classList.add('hidden');
  }
  if (k === 'a') triggerCombatAction('dodge');
  else if (k === 's') triggerCombatAction('punch');
  else if (k === 'd') triggerCombatAction('kick');
  else if (k === 'f') triggerCombatAction('counter');
});

[
  { el: btnA, act: 'dodge' },
  { el: btnF, act: 'counter' },
  { el: btnS, act: 'punch' },
  { el: btnD, act: 'kick' }
].forEach(({ el, act }) => {
  if (!el) return;
  let lastActionTime = 0;
  let lastPointerTime = 0;

  const triggerAction = (e) => {
    if (e) {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    }
    const now = performance.now();
    const minDebounce = act === 'dodge' ? (TUNING.DODGE_COOLDOWN_SEC * 1000) : 140;
    if (now - lastActionTime < minDebounce) return;
    lastActionTime = now;
    if (!gameState.gameStarted && elStartOverlay) {
      gameState.gameStarted = true;
      gameState.runStartTimeMs = performance.now();
      elStartOverlay.classList.add('hidden');
    }
    triggerCombatAction(act);
  };

  el.addEventListener('pointerdown', (e) => {
    lastPointerTime = performance.now();
    triggerAction(e);
  });

  el.addEventListener('click', (e) => {
    const now = performance.now();
    if (now - lastPointerTime < 350) {
      if (e) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    triggerAction(e);
  });
});

const btnResetCam = document.getElementById('btn-reset-cam');
if (btnResetCam) {
  btnResetCam.addEventListener('click', () => resetCameraToOrbit());
  btnResetCam.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    resetCameraToOrbit();
  });
}

document.querySelectorAll('.cam-pill[data-mode]').forEach((pill) => {
  const mode = pill.dataset.mode;
  pill.addEventListener('click', () => setCameraPreset(mode));
  pill.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    setCameraPreset(mode);
  });
});

function onPointerDown(e) {
  if (e.target.closest('button, a, input, .top-right-dock, .top-left-hud, .bottom-right-arcade-deck, .interactive-dock, .kronos-launch-dock, .shell-card, .kronos-modal-overlay')) {
    return;
  }
  if (kronosCinemaState.autoTour) {
    toggleKronosAutoTour(false);
  }
  cameraState.isDragging = true;
  cameraState.prevPointer = { x: e.clientX, y: e.clientY };
}

function onPointerMove(e) {
  if (!cameraState.isDragging) return;
  const dx = (e.clientX - cameraState.prevPointer.x) * 0.005;
  const dy = (e.clientY - cameraState.prevPointer.y) * 0.005;
  cameraState.prevPointer = { x: e.clientX, y: e.clientY };

  cameraState.mode = 'custom';
  document.querySelectorAll('.cam-pill').forEach((p) => p.classList.remove('active'));

  const offset = new THREE.Vector3().subVectors(cameraState.targetPos, cameraState.orbitCenter);
  cameraState.spherical.setFromVector3(offset);
  cameraState.spherical.theta -= dx;
  cameraState.spherical.phi = Math.max(0.12, Math.min(Math.PI * 0.48, cameraState.spherical.phi - dy));

  offset.setFromSpherical(cameraState.spherical);
  cameraState.targetPos.copy(cameraState.orbitCenter).add(offset);
  cameraState.targetLookAt.copy(cameraState.orbitCenter);
}

function onPointerUp() {
  cameraState.isDragging = false;
}

function onWheel(e) {
  const zoomFactor = e.deltaY > 0 ? 1.08 : 0.92;
  const offset = new THREE.Vector3().subVectors(cameraState.targetPos, cameraState.targetLookAt);
  const newDist = offset.length() * zoomFactor;
  if (newDist >= 3.0 && newDist <= 28.0) {
    offset.setLength(newDist);
    cameraState.targetPos.copy(cameraState.targetLookAt).add(offset);
    if (cameraState.mode !== 'custom') {
      cameraState.mode = 'custom';
      document.querySelectorAll('.cam-pill').forEach((p) => p.classList.remove('active'));
    }
  }
}

window.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('wheel', onWheel, { passive: true });
function syncViewportResize() {
  const w = Math.max(1, Math.floor(window.innerWidth || _lastCanvasW || 1280));
  const h = Math.max(1, Math.floor(window.innerHeight || _lastCanvasH || 800));
  const isPhone = w <= 600 || IS_LOW_TIER;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(isPhone ? 1.0 : getRecommendedPixelRatio('balanced'));
  renderer.shadowMap.enabled = !isPhone;
  renderer.setSize(w, h);
  renderer.getSize(_rendererSizeVec);
  _lastCanvasW = Math.max(1, Math.floor(_rendererSizeVec.x || w));
  _lastCanvasH = Math.max(1, Math.floor(_rendererSizeVec.y || h));
  if (postProcessing && postProcessing.onResize) {
    postProcessing.onResize(_lastCanvasW, _lastCanvasH);
  }
}
window.addEventListener('resize', syncViewportResize);

let activeBarIdx = -1;
function refreshTrackReadoutOnSwitch() {
  const chart = audioEngine.getActiveChart();
  activeBarIdx = -1;
  if (elTempoReadout) {
    elTempoReadout.textContent = `${chart.bpm || 92} BPM`;
  }
  if (!audioEngine.isPlaying) {
    if (elLyricSection) elLyricSection.textContent = '';
    if (elLyricLine) elLyricLine.textContent = '';
  }
}

if (btnPlay) {
  btnPlay.addEventListener('click', async () => {
    if (!gameState.gameStarted && elStartOverlay) {
      gameState.gameStarted = true;
      gameState.runStartTimeMs = performance.now();
      elStartOverlay.classList.add('hidden');
    }
    const playing = await audioEngine.toggle();
    btnPlay.classList.toggle('playing', playing);
    btnPlay.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
    if (!playing) {
      refreshTrackReadoutOnSwitch();
    }
  });
}

document.querySelectorAll('#track-pills .pill-btn[data-track]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    document.querySelectorAll('#track-pills .pill-btn[data-track]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const playing = await audioEngine.selectTrack(btn.dataset.track);
    refreshTrackReadoutOnSwitch();
    if (!playing && btnPlay) {
      btnPlay.click();
    }
  });
});

const btnLoadFlow = document.getElementById('btn-load-flow');
const flowFileInput = document.getElementById('flow-file-input');
if (btnLoadFlow && flowFileInput) {
  btnLoadFlow.addEventListener('click', () => flowFileInput.click());
  flowFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      const customChart = await audioEngine.loadCustomFile(file);
      if (customChart && btnLoadFlow) {
        btnLoadFlow.textContent = `${customChart.bpm} BPM`;
      }
      refreshTrackReadoutOnSwitch();
      if (!audioEngine.isPlaying && btnPlay) btnPlay.click();
    }
  });
}

// Initialize Wave 1 and zeroed HUD
spawnWave(1);
updateHudNumbers();

// ============================================================================
// 8. MODULAR 60FPS UPDATE PIPELINE (updatePlayer / updateFighterFSM / updateVFX / updateCamera)
// ============================================================================
const RADIAL_SLOTS = [
  { angle: 0, radius: 1.55 },
  { angle: Math.PI / 3, radius: 1.65 },
  { angle: (2 * Math.PI) / 3, radius: 1.75 },
  { angle: Math.PI, radius: 1.68 },
  { angle: (4 * Math.PI) / 3, radius: 1.75 },
  { angle: (5 * Math.PI) / 3, radius: 1.65 }
];

// The attack buttons blink on every beat so the input rhythm reads without looking at the floor dial.
let _lastPulseBeat = -1;
function pulseInputButtonsOnBeat(songTime) {
  if (songTime === null || songTime === undefined) return;
  const chart = audioEngine.getActiveChart();
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const beatIdx = Math.floor((songTime - firstOffset) / beatSec);
  if (beatIdx === _lastPulseBeat) return;
  _lastPulseBeat = beatIdx;
  for (const el of [btnS, btnD]) {
    if (!el) continue;
    el.classList.add('beat');
    setTimeout(() => el.classList.remove('beat'), 110);
  }
}

const _playerMoveTmp = new THREE.Vector3();
function updatePlayer(dt, rawDt, elapsed, beatPulse) {
  if (gameState.dodgeInvulnTimer > 0) gameState.dodgeInvulnTimer = Math.max(0, gameState.dodgeInvulnTimer - dt);
  if (gameState.counterBonusTimer > 0) gameState.counterBonusTimer = Math.max(0, gameState.counterBonusTimer - dt);
  if (gameState.playerHitStunTimer > 0) gameState.playerHitStunTimer = Math.max(0, gameState.playerHitStunTimer - dt);

  // Attack lifecycle. With a BeatWarp schedule the phases follow song time (impact on the warped
  // impact frame, cancel window at the clip's cancelFrom, end on the quantized recovery end);
  // without one they follow the per-move startup/active/recovery timers.
  if (gameState.isAttacking) {
    gameState.attackTimer += dt;
    const p = gameState.phaseDurations;
    const startupEnd = p.startup || 0.065;
    const activeDur = p.active || 0.060;
    const activeEnd = startupEnd + activeDur;
    const impactApexTime = startupEnd;
    const total = p.total || (activeEnd + (p.recovery || 0.160));
    const curSongTime = audioEngine.getSongTime();
    const pending = gameState.pendingHit;
    const hasSongTarget = Boolean(
      curSongTime !== null &&
      pending &&
      !pending.resolved &&
      pending.targetImpactSongTime !== null &&
      pending.targetImpactSongTime !== undefined &&
      (pending.pressSongTime === null || pending.pressSongTime === undefined || Math.abs(curSongTime - pending.pressSongTime) > 1e-6)
    );
    const reachedTargetBeat = hasSongTarget && (curSongTime >= pending.targetImpactSongTime - 1e-6);
    const bw = p.beatWarp || null;

    let phase;
    if (bw && curSongTime !== null) {
      if (pending && !pending.resolved && !reachedTargetBeat) phase = 'startup';
      else if (curSongTime < bw.cancelReadyTime - 1e-6) phase = 'active';
      else if (curSongTime < bw.recoveryEndTime - 1e-6) phase = 'recovery';
      else phase = 'done';
    } else if ((hasSongTarget && !reachedTargetBeat) || (!hasSongTarget && gameState.attackTimer < startupEnd)) {
      phase = 'startup';
    } else if (gameState.attackTimer < activeEnd) {
      phase = 'active';
    } else if (gameState.attackTimer < total) {
      phase = 'recovery';
    } else {
      phase = 'done';
    }

    if (phase !== 'startup' && pending && !pending.resolved && (bw || reachedTargetBeat || !hasSongTarget || gameState.attackTimer >= impactApexTime)) {
      resolveActivePhaseAttack(pending);
    }

    if (phase === 'startup') {
      gameState.attackPhase = 'startup';
      gameState.canCancel = false;
    } else if (phase === 'active') {
      gameState.attackPhase = 'active';
      gameState.canCancel = false;
    } else if (phase === 'recovery') {
      gameState.attackPhase = 'recovery';
      gameState.canCancel = true;

      if (gameState.inputBuffer) {
        const nowSec = combatClockSec();
        if (cooldownActive(gameState.inputBuffer.timestamp, nowSec, TUNING.INPUT_BUFFER_WINDOW_SEC) || gameState.inputBuffer.timestamp > nowSec) {
          const act = gameState.inputBuffer.action;
          gameState.inputBuffer = null;
          gameState.isAttacking = false;
          gameState.attackPhase = 'idle';
          triggerCombatAction(act, true);
        } else {
          gameState.inputBuffer = null;
        }
      }
      // Hold position through recovery: no slide back to the base mark between hits.
    } else {
      if (gameState.pendingHit && !gameState.pendingHit.resolved) {
        resolveActivePhaseAttack(gameState.pendingHit);
      }
      gameState.isAttacking = false;
      gameState.attackPhase = 'idle';
      gameState.pendingHit = null;
      gameState.canCancel = false;
      gameState.pose = 'idle';
      if (gameState.combatEngagementTimer > 0 || isEnemyWithinStrikingRange(TUNING.ACTIVE_HIT_MAX_DIST)) {
        gameState.playerTarget.copy(gameState.playerPos);
      } else {
        gameState.playerTarget.copy(gameState.basePos);
      }
    }
  }

  if (gameState.poseTimer > 0) {
    gameState.poseTimer -= dt;
    if (gameState.poseTimer <= 0 && !gameState.isAttacking) {
      gameState.pose = 'idle';
      if (gameState.combatEngagementTimer > 0 || isEnemyWithinStrikingRange(TUNING.ACTIVE_HIT_MAX_DIST)) {
        gameState.playerTarget.copy(gameState.playerPos);
      } else {
        gameState.playerTarget.copy(gameState.basePos);
      }
    }
  }

  if (gameState.combatEngagementTimer > 0) {
    gameState.combatEngagementTimer = Math.max(0, gameState.combatEngagementTimer - dt);
    if (gameState.combatEngagementTimer <= 0 && !gameState.isAttacking && gameState.pose === 'idle') {
      if (!isEnemyWithinStrikingRange(TUNING.ACTIVE_HIT_MAX_DIST)) {
        gameState.playerTarget.copy(gameState.basePos);
      } else {
        gameState.playerTarget.copy(gameState.playerPos);
      }
    }
  }

  const lunge = gameState.lunge;
  if (lunge && gameState.isAttacking && gameState.attackPhase === 'startup') {
    const st = audioEngine.getSongTime();
    let u;
    if (st !== null && lunge.startSong !== null && lunge.endSong !== null && lunge.endSong > lunge.startSong) {
      u = (st - lunge.startSong) / (lunge.endSong - lunge.startSong);
    } else {
      u = gameState.attackTimer / lunge.dur;
    }
    u = THREE.MathUtils.clamp(u / 0.92, 0, 1);       // arrive just before the impact frame
    const ease = u * u * (3 - 2 * u);
    // re-aim at the target's current position: enemies keep moving during the wind-up
    const tgt = lunge.target && lunge.target.rig && lunge.target.rig.root ? lunge.target.rig.root.position : null;
    if (tgt) {
      const dir = new THREE.Vector3(tgt.x - lunge.from.x, 0, tgt.z - lunge.from.z);
      const len = dir.length();
      if (len > 1e-4) {
        dir.multiplyScalar(1 / len);
        const travel = Math.max(0, Math.min(2.0, len - lunge.desiredDist));
        lunge.to.set(lunge.from.x + dir.x * travel, 0, lunge.from.z + dir.z * travel);
        if (lunge.to.length() > TUNING.PLAYER_MAX_RADIUS) lunge.to.setLength(TUNING.PLAYER_MAX_RADIUS);
        gameState.playerTarget.copy(lunge.to);
      }
    }
    gameState.playerPos.lerpVectors(lunge.from, lunge.to, ease);
  } else {
    if (lunge && (!gameState.isAttacking || gameState.attackPhase !== 'startup')) gameState.lunge = null;
    // drift and return at a pace the walk / run cycles can carry (no more snapping back to the mark)
    const before = _playerMoveTmp.copy(gameState.playerPos);
    gameState.playerPos.lerp(gameState.playerTarget, Math.min(1.0, dt * 12));
    const step = gameState.playerPos.distanceTo(before);
    const maxStep = dt * (gameState.combatEngagementTimer > 0 ? 3.2 : 2.4);
    if (step > maxStep && step > 1e-6) gameState.playerPos.lerpVectors(before, gameState.playerPos, maxStep / step);
  }
  if (gameState.pose === 'idle' && gameState.playerPos.distanceTo(gameState.basePos) < 0.005) {
    gameState.playerPos.copy(gameState.basePos);
  }
  challengerRig.root.position.copy(gameState.playerPos);

  if (floorDial && floorDial.dialGroup) {
    floorDial.dialGroup.position.x = gameState.playerPos.x;
    floorDial.dialGroup.position.z = gameState.playerPos.z;
    floorDial.dialGroup.position.y = 0.025;
  }

  poseChallenger(challengerRig, gameState.pose, elapsed, beatPulse, dt, rawDt);
  if (challengerRig.clipDriven && challengerRig.update && !gameState.debugFreezeClip) {
    challengerRig.update(dt);
  }
}

function quantizeWindupToBeat(songTime, chart, beatsAhead = 1.0, strikeDur = 0.0) {
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  if (songTime === null || songTime === undefined) {
    return { canStart: true, windupDur: Math.max(0.20, beatSec * beatsAhead - strikeDur), targetImpactSongTime: null };
  }
  const beatFloat = (songTime - firstOffset) / beatSec;
  const nextIntBeat = Math.ceil(beatFloat);
  const timeToNextBeat = (nextIntBeat - beatFloat) * beatSec;
  const nearBeat = timeToNextBeat <= 0.075 || (beatSec - timeToNextBeat) <= 0.075;
  const startBeat = nearBeat
    ? (timeToNextBeat <= 0.075 ? nextIntBeat : (nextIntBeat - 1))
    : Math.round(beatFloat);
  const targetDownbeat = Math.max(nextIntBeat, startBeat + Math.max(1, Math.round(beatsAhead)));
  const targetImpactSongTime = firstOffset + targetDownbeat * beatSec;
  const totalTelegraphDur = Math.max(beatSec * 0.65, targetImpactSongTime - songTime);
  const exactWindupDur = Math.max(0.16, totalTelegraphDur - strikeDur);
  return { canStart: nearBeat, windupDur: exactWindupDur, targetImpactSongTime };
}

function recordEnemyStrikeEvent(type, songTime, chart) {
  if (songTime === null || songTime === undefined) return;
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const beatFloat = (songTime - firstOffset) / beatSec;
  const nearestBeatIdx = Math.round(beatFloat);
  const deltaMs = Number((Math.abs(beatFloat - nearestBeatIdx) * beatSec * 1000).toFixed(2));
  gameState.enemyStrikeEvents.push({
    type,
    songTime: Number(songTime.toFixed(4)),
    nearestBeatDeltaMs: deltaMs,
    onBeatMarker: deltaMs <= 25.0
  });
}

function applyPlayerDamage(dmg, hitWord, kickAmt = 0.28, dutchAmt = 0.04) {
  gameState.playerHp = Math.max(0, gameState.playerHp - dmg);
  gameState.combo = 0;
  gameState.comboDecayTimer = 0;
  gameState.playerHitStunTimer = 0.150;
  gameState.isAttacking = false;
  gameState.attackPhase = 'idle';
  gameState.pendingHit = null;
  gameState.inputBuffer = null;
  gameState.pose = 'hurt';
  gameState.poseTimer = 0.150;
  // A hit-react drops the attack outright (Dead as Disco), it is never rescheduled.
  cancelActorSchedules(challengerRig);
  if (challengerRig.clipDriven && challengerRig.playClip) {
    challengerRig.playClip(dmg >= 18 ? 'hurt-heavy' : 'hurt-light', { fadeInSec: 0.04, loop: false });
    gameState.poseTimer = dmg >= 18 ? 0.30 : 0.20;
  }
  if (!reducedMotionEnabled) {
    gameState.cameraKick = kickAmt;
    gameState.cameraDutch = dutchAmt;
  }
  triggerDamageFlash();
  floorDial.updateBadge('HIT! DODGE [A]!', '#ff1e38');
  setStarburstText(hitWord, 1.12);
  updateHudNumbers();
  if (gameState.playerHp <= 0) {
    triggerGameEnd(false);
  }
}

function updateBruiserBadgeAndFlying(b, dt) {
  const idx = b.idx;
  if (b.badge && b.badge.mesh) {
    const showBadge = document.body.dataset.state === 'playing' && !kronosCinemaState.uiHidden && b.active && b.state !== 'ko' && b.state !== 'flying';
    b.badge.mesh.visible = showBadge;
    if (showBadge) {
      b.badge.mesh.lookAt(camera.position);
      let closeNeighbor = null;
      let minD = 999;
      for (let i = 0; i < bruisers.length; i++) {
        const other = bruisers[i];
        if (other === b || !other.active || other.state === 'ko' || other.state === 'flying') continue;
        const dx = b.rig.root.position.x - other.rig.root.position.x;
        const dz = b.rig.root.position.z - other.rig.root.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 1.4 && dist < minD) {
          minD = dist;
          closeNeighbor = other;
        }
      }
      const isTelegraph = b.state === 'windup' || b.state === 'striking';
      let targetY = 2.18;
      let targetRenderOrder = 10;
      if (closeNeighbor) {
        const neighborTelegraph = closeNeighbor.state === 'windup' || closeNeighbor.state === 'striking';
        if (isTelegraph && !neighborTelegraph) { targetY = 2.42; targetRenderOrder = 30; }
        else if (!isTelegraph && neighborTelegraph) { targetY = 2.08; targetRenderOrder = 10; }
        else if (idx > closeNeighbor.idx) { targetY = 2.42; targetRenderOrder = 20; }
        else { targetY = 2.08; targetRenderOrder = 10; }
      } else if (isTelegraph) {
        targetY = 2.42; targetRenderOrder = 25;
      }
      b.badge.mesh.position.y = THREE.MathUtils.lerp(b.badge.mesh.position.y, targetY, Math.min(1.0, dt * 10));
      b.badge.mesh.renderOrder = targetRenderOrder;
    }
  }

  if (b.state === 'flying' && b.flying) {
    b.flying.t += dt / b.flying.duration;
    const u = Math.min(1.0, b.flying.t);
    b.rig.root.position.lerpVectors(b.flying.startPos, b.flying.targetPos, u);
    b.rig.root.position.y = Math.sin(u * Math.PI) * 3.6 + u * 2.2;
    b.rig.root.rotation.x += dt * 14.0;
    b.rig.root.rotation.z += dt * 8.0;
    if (b.blender) b.blender.update(dt);

    if (u >= 1.0) {
      b.state = 'ko';
      b.active = false;
      b.hp = 0;
      b.rig.root.visible = false;
      b.flying = null;
      if (!reducedMotionEnabled) gameState.cameraKick = 0.45;
      setStarburstText('SPEAKERBOX K.O.!', 1.25);
      floorDial.updateBadge('STAGE K.O.!', '#ffe042');
      audioEngine.playCombatSfx('stage-ko', 'PERFECT', b.rig.root.position);
      if (postProcessing && postProcessing.triggerImpact) {
        postProcessing.triggerImpact('KO', b.rig.root.position);
      }
      gameState.hype = Math.min(100.0, (gameState.hype || 0) + 15.0);
      updateHudNumbers();
    }
    return true;
  }
  return false;
}

function updateBruiserMicroShake(b, rawDt) {
  if (gameState.hitStopTimer <= 0 || !b.isMicroShaking) {
    if (b.isMicroShaking && gameState.hitStopTimer <= 0) {
      b.isMicroShaking = false;
      b.microShakeTimer = 0;
      b.rig.hips.position.x = 0;
      b.rig.hips.position.z = 0;
      if (b.state !== 'hit') b.rig.hips.position.y = 1.0;
    }
  } else if (b.microShakeTimer > 0) {
    b.microShakeTimer -= rawDt;
    if (b.microShakeTimer <= 0) {
      b.isMicroShaking = false;
      b.rig.hips.position.x = 0;
      b.rig.hips.position.z = 0;
    } else {
      const t = b.microShakeDuration - b.microShakeTimer;
      const decay = Math.exp(-22.0 * t);
      const latShake = b.microShakeAmp * decay * Math.sin(2 * Math.PI * 50.0 * t);
      const vertShake = b.microShakeVertAmp * decay * Math.sin(2 * Math.PI * 50.0 * t + Math.PI * 0.5);
      if (b.microShakeNormal) {
        b.rig.hips.position.x = b.microShakeNormal.x * latShake;
        b.rig.hips.position.z = b.microShakeNormal.z * latShake;
      }
      b.rig.hips.position.y += vertShake;
    }
  }
}

function updateBruiserHitStunGuardBreakState(b, dt, elapsed) {
  if (b.state === 'hit') {
    b.stateTimer -= dt;
    const progress = Math.max(0, b.stateTimer / (b.recoilTotalTimer || 0.35));
    const ease = Math.sin(progress * Math.PI * 0.5);
    const torsoTgt = b.targetTorsoRot ? [b.targetTorsoRot.x * ease, b.targetTorsoRot.y * ease, b.targetTorsoRot.z * ease] : [-0.32 * ease, 0, 0];
    const headTgt = b.targetHeadRot ? [b.targetHeadRot.x * ease, b.targetHeadRot.y * ease, b.targetHeadRot.z * ease] : [0, 0, 0];
    if (b.blender) {
      b.blender.setTarget({
        torso: torsoTgt, headGroup: headTgt,
        leftArm: [-0.4 * ease, 0, -0.5 * ease], rightArm: [-0.4 * ease, 0, 0.5 * ease],
        leftElbow: [-0.6 * ease, 0, 0], rightElbow: [-0.6 * ease, 0, 0],
        leftLeg: [-0.15 * ease, 0, 0], rightLeg: [-0.15 * ease, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.08, 0, 0]
      });
    }
    if (b.verticalVelocity) {
      b.rig.hips.position.y += b.verticalVelocity * dt;
      b.verticalVelocity -= 14.0 * dt;
      if (b.rig.hips.position.y <= 1.0) { b.rig.hips.position.y = 1.0; b.verticalVelocity = 0; }
    } else {
      b.rig.hips.position.y = 1.0 - 0.04 * ease;
    }
    if (b.velocity && b.velocity.lengthSq() > 0.001) {
      b.rig.root.position.addScaledVector(b.velocity, dt);
      b.velocity.multiplyScalar(Math.exp(-12.0 * dt));
    }
    if (b.stateTimer <= 0) {
      b.state = 'stalking';
      b.recoilType = 'none';
      b.isMicroShaking = false;
      b.verticalVelocity = 0;
      b.rig.hips.position.x = 0;
      b.rig.hips.position.z = 0;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    }
  } else if (b.state === 'stunned') {
    b.stateTimer -= dt;
    b.rig.hips.position.y = 0.92 + Math.sin(elapsed * 8) * 0.04;
    if (b.blender) {
      b.blender.setTarget({
        torso: [0.22, Math.sin(elapsed * 10) * 0.25, 0],
        headGroup: [0.10, Math.sin(elapsed * 8) * 0.15, 0],
        leftArm: [-0.2, 0, -0.35], rightArm: [-0.2, 0, 0.35],
        leftElbow: [-0.35, 0, 0], rightElbow: [-0.35, 0, 0],
        leftLeg: [-0.10, 0, 0], rightLeg: [-0.10, 0, 0],
        leftKnee: [0.12, 0, 0], rightKnee: [0.12, 0, 0]
      });
    }
    if (b.stateTimer <= 0) {
      b.state = 'stalking';
      b.attackCooldown = 1.6;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    }
  } else if (b.state === 'guard_break') {
    b.stateTimer -= dt;
    b.isGuarding = false;
    b.rig.hips.position.y = 0.92 + Math.sin(elapsed * 12.0) * 0.04;
    if (b.blender) {
      b.blender.setTarget({
        torso: [-0.25, Math.sin(elapsed * 8.0) * 0.15, 0], headGroup: [-0.20, 0, 0],
        leftArm: [0.35, 0, -0.45], leftElbow: [-0.20, 0, 0],
        rightArm: [0.35, 0, 0.45], rightElbow: [-0.20, 0, 0],
        leftLeg: [-0.15, 0, 0], rightLeg: [-0.15, 0, 0],
        leftKnee: [0.14, 0, 0], rightKnee: [0.14, 0, 0]
      });
    }
    if (b.stateTimer <= 0) {
      b.state = 'stalking';
      b.attackCooldown = 1.8;
      b.guardCooldown = 4.5;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    }
  }
}

// Telegraph read on the body itself: the enemy glows in its attack colour as the wind-up builds,
// ticks on the half-way beat, and flashes white on the frame the perfect counter opens.
function updateEnemyTelegraphFlash(b) {
  const rig = b && b.rig;
  if (!rig || !rig.skinnedBody) return;
  const winding = b.state === 'windup' || b.state === 'striking' || b.state === 'windup_combo' || b.state === 'striking_combo';
  if (!winding || !b.teleMat || b.teleMat.opacity <= 0.001) {
    if (b._teleGlow) { b._teleGlow = false; b._teleStage = 0; if (!_bodyFlashes.some((f) => f.rig === rig)) setBodyEmissive(rig, 0xffffff, 0); }
    return;
  }
  b._teleGlow = true;
  const hex = b.teleMat.color.getHex();
  const perfect = hex === 0xffe042;
  const counterable = hex === 0x00e5ff || perfect;
  const build = THREE.MathUtils.clamp((b.teleMat.opacity - 0.25) / 0.70, 0, 1);
  if (perfect) {
    setBodyEmissive(rig, 0xffffff, 1.0);
    if (b._teleStage < 2) {
      b._teleStage = 2;
      audioEngine.playCombatSfx('enemy-telegraph', 'PERFECT', rig.root.position);
      if (!gameState.counterHintShown) {
        gameState.counterHintShown = true;
        setStarburstText('F = COUNTER ON THE FLASH', 1.5);
      }
    }
  } else {
    setBodyEmissive(rig, counterable ? 0x00e5ff : hex, 0.12 + 0.55 * build * build);
    if (build > 0.5 && b._teleStage < 1) {
      b._teleStage = 1;
      audioEngine.playCombatSfx('enemy-telegraph', 'GOOD', rig.root.position);
    }
  }
}

function updateBruiserWindupState(b, dt, elapsed, songTime) {
  const strikeDur = (b.attackType === 'quick_hook' || b.attackType === 'double_tap') ? 0.18 : 0.22;
  if (songTime !== null && songTime !== undefined && b.targetImpactSongTime) {
    b.stateTimer = (b.targetImpactSongTime - strikeDur) - songTime;
  } else {
    b.stateTimer -= dt;
  }
  b.isGuarding = false;
  const toPlayer = new THREE.Vector3().subVectors(gameState.playerPos, b.rig.root.position);
  toPlayer.y = 0;
  const dist = toPlayer.length();
  const isCharge = b.attackPattern === 'charge';
  if (dist > (isCharge ? 1.05 : 1.38)) {
    toPlayer.normalize().multiplyScalar(dt * (isCharge ? 3.6 : 1.9));
    b.rig.root.position.add(toPlayer);
  }
  b.rig.hips.position.y = THREE.MathUtils.lerp(b.rig.hips.position.y, isCharge ? 0.90 : 0.95, Math.min(1, dt * 9));

  if (isCharge) {
    if (b.blender) {
      b.blender.setTarget({
        torso: [0.42, 0, 0], headGroup: [-0.2, 0, 0],
        leftArm: [0.55, 0.15, -0.35], leftElbow: [-0.95, 0, 0],
        rightArm: [0.55, -0.15, 0.35], rightElbow: [-0.95, 0, 0],
        leftLeg: [-0.55, 0, 0], rightLeg: [0.45, 0, 0],
        leftKnee: [0.35, 0, 0], rightKnee: [0.65, 0, 0]
      });
    }
    b.teleMat.color.setHex(0xff1e38);
    b.teleRing.scale.setScalar(reducedMotionEnabled ? 1.2 : (1.15 + Math.sin(elapsed * 8) * 0.2));
    b.teleMat.opacity = 0.9;
  } else if (b.attackType === 'double_tap') {
    if (b.blender) {
      b.blender.setTarget({
        torso: [0.10, 0.25, 0],
        leftArm: [-1.25, 0.30, -0.25], leftElbow: [-1.35, 0, 0],
        rightArm: [-1.05, -0.25, 0.25], rightElbow: [-1.30, 0, 0],
        leftLeg: [-0.12, 0, 0], rightLeg: [0.12, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.08, 0, 0], headGroup: [0, 0.1, 0]
      });
    }
    b.teleMat.color.setHex(0xffe042);
    b.teleRing.scale.setScalar(reducedMotionEnabled ? 1.0 : (0.9 + Math.sin(elapsed * 20) * 0.1));
    b.teleMat.opacity = 0.9;
  } else if (b.attackType === 'quick_hook') {
    if (b.blender) {
      b.blender.setTarget({
        torso: [0.12, 0.45, 0],
        leftArm: [-1.45, 0.40, -0.30], leftElbow: [-1.25, 0, 0],
        rightArm: [-0.85, -0.20, 0.20], rightElbow: [-1.30, 0, 0],
        leftLeg: [-0.15, 0, 0], rightLeg: [0.15, 0, 0],
        leftKnee: [0.10, 0, 0], rightKnee: [0.10, 0, 0], headGroup: [0, 0, 0]
      });
    }
    const flashColor = (!reducedMotionEnabled && Math.sin(elapsed * 16) > 0) ? 0x00e5ff : 0xffe042;
    b.teleMat.color.setHex(flashColor);
    b.teleRing.scale.setScalar(reducedMotionEnabled ? 1.0 : (0.92 + Math.sin(elapsed * 12) * 0.14));
    b.teleMat.opacity = 0.92;
  } else {
    if (b.blender) {
      b.blender.setTarget({
        torso: [-0.18, -0.55, 0],
        rightArm: [-2.15, 0, 0.45], rightElbow: [-1.10, 0, 0],
        leftArm: [-0.85, 0, -0.25], leftElbow: [-1.15, 0, 0],
        leftLeg: [0.15, 0, 0], rightLeg: [-0.15, 0, 0],
        leftKnee: [0.10, 0, 0], rightKnee: [0.10, 0, 0], headGroup: [0, 0, 0]
      });
    }
    b.teleMat.color.setHex(0xff1e38);
    b.teleRing.scale.setScalar(reducedMotionEnabled ? 1.0 : (0.88 + Math.sin(elapsed * 10) * 0.16));
    b.teleMat.opacity = 0.88;
  }

  if (b.stateTimer <= 0) {
    b.state = 'striking';
    b.stateTimer = (songTime !== null && songTime !== undefined && b.targetImpactSongTime)
      ? Math.max(0.016, b.targetImpactSongTime - songTime)
      : strikeDur;
    b.badge.update(b.hp, b.maxHp, 'striking', null, b.attackType);
  }
}

function updateBruiserStrikingState(b, dt, contextState, songTime, chart) {
  const idx = b.idx;
  if (songTime !== null && songTime !== undefined && b.targetImpactSongTime) {
    b.stateTimer = b.targetImpactSongTime - songTime;
  } else {
    b.stateTimer -= dt;
  }
  b.isGuarding = false;
  b.rig.hips.position.y = 1.02;
  if (b.blender) {
    if (b.attackPattern === 'charge') {
      b.blender.setTarget({
        torso: [0.55, 0, 0], headGroup: [-0.1, 0, 0],
        leftArm: [-0.9, 0.2, -0.6], leftElbow: [-0.6, 0, 0],
        rightArm: [-0.9, -0.2, 0.6], rightElbow: [-0.6, 0, 0],
        leftLeg: [0.35, 0, 0], rightLeg: [-0.45, 0, 0],
        leftKnee: [0.15, 0, 0], rightKnee: [0.45, 0, 0]
      });
    } else if (b.attackType === 'double_tap') {
      b.blender.setTarget({
        torso: [0.18, -0.35, 0],
        leftArm: [-1.55, 0.1, 0.1], leftElbow: [-0.2, 0, 0],
        rightArm: [-0.9, -0.2, 0.3], rightElbow: [-1.2, 0, 0],
        leftLeg: [0.15, 0, 0], rightLeg: [-0.15, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.08, 0, 0], headGroup: [0, 0, 0]
      });
    } else if (b.attackType === 'quick_hook') {
      b.blender.setTarget({
        torso: [0.22, -0.55, 0],
        leftArm: [-1.25, 0.45, 0.35], leftElbow: [-0.35, 0, 0],
        rightArm: [-0.60, -0.25, 0.30], rightElbow: [-1.20, 0, 0],
        leftLeg: [0.18, 0, 0], rightLeg: [-0.18, 0, 0],
        leftKnee: [0.10, 0, 0], rightKnee: [0.10, 0, 0], headGroup: [0, 0, 0]
      });
    } else {
      b.blender.setTarget({
        torso: [0.28, 0.65, 0],
        rightArm: [-1.35, -0.25, -0.15], rightElbow: [-0.15, 0, 0],
        leftArm: [-0.5, 0, -0.3], leftElbow: [-0.80, 0, 0],
        leftLeg: [-0.20, 0, 0], rightLeg: [0.20, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.12, 0, 0], headGroup: [0, 0, 0]
      });
    }
  }
  b.teleMat.opacity = 0.95;

  if (DIRECTOR_ENABLED) {
    // The director resolves the strike on its marker (damage, evade -> dazed, counter).
    if (b.stateTimer <= -0.25) { b.state = 'stalking'; b.teleMat.opacity = 0; b.badge.update(b.hp, b.maxHp, 'stalking'); }
    return;
  }

  if (b.stateTimer <= 0) {
    b.teleMat.opacity = 0;
    recordEnemyStrikeEvent(`bruiser_${b.attackType}`, songTime, chart);
    b.targetImpactSongTime = null;
    const hitDist = b.rig.root.position.distanceTo(gameState.playerPos);
    const waveCfg = (contextState && contextState.waveCfg) || TUNING.WAVES[gameState.wave] || TUNING.WAVES[1];
    const isDodging = gameState.dodgeInvulnTimer > 0 || (gameState.wave === 3 && (gameState.wave3BeatWeaveTimer || 0) > 0);
    if (isDodging) {
      b.state = 'stunned';
      b.stateTimer = b.attackType === 'quick_hook' ? 1.15 : 1.45;
      b.badge.update(b.hp, b.maxHp, 'stunned');
      floorDial.updateBadge('EVADED!', '#ffe042');
    } else if (hitDist <= TUNING.ENEMY_MELEE_STRIKE_RADIUS) {
      const strikeDmg = b.attackType === 'quick_hook' ? waveCfg.quickHookDmg : waveCfg.haymakerDmg;
      applyPlayerDamage(strikeDmg, 'BAM! DODGE [A]!', b.attackType === 'quick_hook' ? 0.25 : 0.38, b.attackType === 'quick_hook' ? -0.035 : 0.055);
      b.state = 'stalking';
      b.attackCooldown = 1.6 + idx * 0.5;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    } else {
      floorDial.updateBadge('OUTSPACED!', '#24e5ff');
      b.state = 'stalking';
      b.attackCooldown = 1.6;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    }
  }
}

function updateBruiserStalkingAndGuardState(b, dt, elapsed, beatPulse, songTime, chart, beatSec, contextState) {
  const idx = b.idx;
  if (b.state === 'guard') {
    b.stateTimer -= dt;
    b.isGuarding = true;
    const slot = RADIAL_SLOTS[b.slotIndex !== undefined ? b.slotIndex : (idx % 6)];
    const desiredX = gameState.playerPos.x + Math.sin(slot.angle) * slot.radius;
    const desiredZ = gameState.playerPos.z - Math.cos(slot.angle) * slot.radius;
    b.rig.root.position.x = THREE.MathUtils.lerp(b.rig.root.position.x, desiredX, dt * 2.8);
    b.rig.root.position.z = THREE.MathUtils.lerp(b.rig.root.position.z, desiredZ, dt * 2.8);
    b.rig.hips.position.y = 0.98 + Math.sin(elapsed * 5.0) * 0.02;
    if (b.blender) {
      b.blender.setTarget({
        torso: [0.08, 0, 0], headGroup: [0.12, 0, 0],
        leftArm: [-1.15, 0.35, -0.22], leftElbow: [-1.60, 0, 0],
        rightArm: [-1.15, -0.35, 0.22], rightElbow: [-1.60, 0, 0],
        leftLeg: [0.10, 0, 0], rightLeg: [-0.10, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.08, 0, 0]
      });
    }
    b.teleMat.opacity = 0;
    if (b.stateTimer <= 0) {
      b.state = 'stalking';
      b.isGuarding = false;
      b.guardCooldown = 4.2 + idx * 1.5;
      b.badge.update(b.hp, b.maxHp, 'stalking');
    }
    return;
  }

  b.isGuarding = false;
  const slot = RADIAL_SLOTS[b.slotIndex !== undefined ? b.slotIndex : (idx % 6)];
  let desiredX = gameState.playerPos.x + Math.sin(slot.angle) * slot.radius;
  let desiredZ = gameState.playerPos.z - Math.cos(slot.angle) * slot.radius;

  for (let i = 0; i < bruisers.length; i++) {
    const other = bruisers[i];
    if (other === b || !other.active || other.state === 'ko' || other.state === 'flying') continue;
    const ox = b.rig.root.position.x - other.rig.root.position.x;
    const oz = b.rig.root.position.z - other.rig.root.position.z;
    const d2 = ox * ox + oz * oz;
    if (d2 < 1.69 && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const repel = (1.30 - d) * 0.75;
      desiredX += (ox / d) * repel;
      desiredZ += (oz / d) * repel;
    }
  }

  {
    // approach at walking pace (the walk cycle is tuned to ~1.6 m/s), never glide
    const nx = THREE.MathUtils.lerp(b.rig.root.position.x, desiredX, dt * 3.4);
    const nz = THREE.MathUtils.lerp(b.rig.root.position.z, desiredZ, dt * 3.4);
    const mdx = nx - b.rig.root.position.x, mdz = nz - b.rig.root.position.z;
    const md = Math.hypot(mdx, mdz), maxStep = dt * 1.7;
    const k = md > maxStep ? maxStep / md : 1.0;
    b.rig.root.position.x += mdx * k;
    b.rig.root.position.z += mdz * k;
  }

  const stride = Math.sin(elapsed * 6.5 + idx * 1.7) * 0.28;
  b.rig.hips.position.y = 1.00 + (b.rig.clipDriven ? 0.0 : beatPulse * 0.08);
  if (b.blender) {
    b.blender.setTarget({
      torso: [0.08, Math.sin(elapsed * 3.2 + idx) * 0.12, 0],
      leftArm: [-0.95 + beatPulse * 0.15, 0.25, -0.22], leftElbow: [-1.15, 0, 0],
      rightArm: [-0.95 - beatPulse * 0.15, -0.25, 0.22], rightElbow: [-1.15, 0, 0],
      leftLeg: [stride, 0, 0], rightLeg: [-stride, 0, 0],
      leftKnee: [0, 0, 0], rightKnee: [0, 0, 0], headGroup: [0, 0, 0]
    });
  }
  b.teleMat.opacity = 0;

  const waveCfg = (contextState && contextState.waveCfg) || TUNING.WAVES[gameState.wave] || TUNING.WAVES[1];
  const canAddAttacker = contextState
    ? (contextState.activeAttackerCount < contextState.maxSimultaneousAttackers)
    : true;

  if (b.guardCooldown > 0) b.guardCooldown -= dt;
  if (gameState.wave === 2 && b.guardCooldown <= 0 && canAddAttacker) {
    b.state = 'guard';
    b.isGuarding = true;
    b.stateTimer = 2.2;
    b.guardCooldown = 4.5 + idx * 1.4;
    b.badge.update(b.hp, b.maxHp, 'guard', '🛡️ GUARD [BREAK: KICK D]!');
    return;
  }

  b.attackCooldown -= dt;
  if (!DIRECTOR_ENABLED && b.attackCooldown <= 0 && canAddAttacker) {
    const nextType = (b.attackType === 'quick_hook') ? 'heavy_haymaker' : 'quick_hook';
    const strikeDur = nextType === 'quick_hook' ? 0.18 : 0.22;
    const beatsAhead = nextType === 'heavy_haymaker' ? 2.0 : 1.0;
    const q = quantizeWindupToBeat(songTime, chart, beatsAhead, strikeDur);
    if (q.canStart || (songTime === null && b.attackCooldown < -beatSec)) {
      b.state = 'windup';
      b.attackType = nextType;
      const scaledWindup = songTime !== null ? q.windupDur : (waveCfg.windupSec || q.windupDur);
      b.stateTimer = scaledWindup;
      b.windupTotalDur = scaledWindup;
      b.targetImpactSongTime = q.targetImpactSongTime;
      if (b.attackType === 'heavy_haymaker') {
        b.teleMat.color.setHex(0xff1e38);
        b.badge.update(b.hp, b.maxHp, 'windup', '! DODGE [A] / COUNTER !', 'heavy_haymaker');
      } else {
        b.teleMat.color.setHex(0x00e5ff);
        b.badge.update(b.hp, b.maxHp, 'windup', '! QUICK HOOK [A] !', 'quick_hook');
      }
      audioEngine.playCombatSfx('enemy-telegraph', 'PERFECT', b.rig.root.position);
      if (contextState) {
        contextState.activeAttackerCount += 1;
        contextState.someoneWindingUp = contextState.activeAttackerCount >= contextState.maxSimultaneousAttackers;
      }

      bruisers.forEach((other) => {
        if (other !== b && other.active && other.state === 'stalking') {
          other.attackCooldown = Math.max(other.attackCooldown, beatSec * 0.75);
        }
      });
    }
  }
}

function updateKronosHitAndStunState(dt, elapsed, beatSec) {
  if (gameState.kronosRingState === 'hit') {
    gameState.kronosStateTimer -= dt;
    kronosTeleMat.opacity = 0;
    const progress = Math.max(0, gameState.kronosStateTimer / (gameState.kronosRecoilTotal || 0.40));
    const ease = Math.sin(progress * Math.PI * 0.5);
    const torsoTgt = gameState.kronosTargetTorsoRot
      ? [gameState.kronosTargetTorsoRot.x * ease, gameState.kronosTargetTorsoRot.y * ease, gameState.kronosTargetTorsoRot.z * ease]
      : [-0.28 * ease, 0, 0];
    const headTgt = gameState.kronosTargetHeadRot && kronosRig.headGroup
      ? [gameState.kronosTargetHeadRot.x * ease, gameState.kronosTargetHeadRot.y * ease, gameState.kronosTargetHeadRot.z * ease]
      : [0, 0, 0];
    if (kronosBlender) {
      kronosBlender.setTarget({
        torso: torsoTgt, headGroup: headTgt,
        leftArm: [-0.5 * ease, 0, -0.4 * ease], rightArm: [-0.5 * ease, 0, 0.4 * ease],
        leftElbow: [-0.7 * ease, 0, 0], rightElbow: [-0.7 * ease, 0, 0],
        leftLeg: [-0.15 * ease, 0, 0], rightLeg: [-0.15 * ease, 0, 0],
        leftKnee: [0.08, 0, 0], rightKnee: [0.08, 0, 0]
      });
    }
    if (gameState.kronosStateTimer <= 0) {
      if (gameState.counterBonusTimer > 0) {
        gameState.kronosRingState = 'counter_stun';
        gameState.kronosStateTimer = gameState.counterBonusTimer;
        gameState.bossCounterStunActive = true;
        kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', '★ COUNTER-STUN PUNISH! ★');
      } else {
        gameState.kronosRingState = 'stalking';
        gameState.kronosRecoilType = 'none';
        gameState.kronosIsMicroShaking = false;
        kronosRig.hips.position.x = 0;
        kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
      }
    }
  } else if (gameState.kronosRingState === 'counter_stun' || gameState.kronosRingState === 'stunned') {
    gameState.kronosStateTimer -= dt;
    kronosTeleMat.opacity = 0;
    if (gameState.kronosRingState === 'counter_stun') {
      gameState.counterBonusTimer = Math.max(0, gameState.kronosStateTimer);
      gameState.bossCounterStunActive = true;
    }
    if (kronosBlender) {
      kronosBlender.setTarget({
        torso: [0.28, Math.sin(elapsed * 10.0) * 0.22, 0],
        headGroup: [0.18, Math.sin(elapsed * 8.0) * 0.16, 0],
        leftArm: [-0.2, 0, -0.35], rightArm: [-0.2, 0, 0.35],
        leftElbow: [-0.35, 0, 0], rightElbow: [-0.35, 0, 0],
        leftLeg: [-0.12, 0, 0], rightLeg: [-0.12, 0, 0],
        leftKnee: [0.14, 0, 0], rightKnee: [0.14, 0, 0]
      });
    }
    if (gameState.kronosStateTimer <= 0) {
      gameState.kronosRingState = 'stalking';
      gameState.counterBonusTimer = 0;
      gameState.bossCounterStunActive = false;
      gameState.kronosAttackCooldown = beatSec * 0.55;
      kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
    }
  }
}

function updateKronosScratchComboState(dt, elapsed, beatSec, w3Cfg, songTime, chart) {
  if (gameState.kronosRingState === 'windup_combo') {
    gameState.kronosStateTimer -= dt;
    const step = gameState.bossComboStep || 0;
    const toPlayer = new THREE.Vector3().subVectors(gameState.playerPos, kronosRig.root.position);
    toPlayer.y = 0;
    if (toPlayer.length() > 1.25) {
      toPlayer.normalize().multiplyScalar(dt * 2.4);
      kronosRig.root.position.add(toPlayer);
    }
    kronosTeleMat.color.setHex(step === 2 ? 0xffe042 : 0x00e5ff);
    kronosTeleRing.scale.setScalar(reducedMotionEnabled ? 1.0 : (0.92 + Math.sin(elapsed * 16.0) * 0.14));
    kronosTeleMat.opacity = 0.92;

    if (kronosBlender) {
      if (step === 0) {
        kronosBlender.setTarget({ torso: [-0.15, 0.35, 0], leftArm: [-1.45, 0.25, -0.2], leftElbow: [-1.2, 0, 0], rightArm: [-0.65, -0.2, 0.2], rightElbow: [-0.8, 0, 0] });
      } else if (step === 1) {
        kronosBlender.setTarget({ torso: [-0.18, -0.45, 0], rightArm: [-1.85, -0.3, 0.3], rightElbow: [-1.3, 0, 0], leftArm: [-0.75, 0.2, -0.2], leftElbow: [-0.9, 0, 0] });
      } else {
        kronosRig.hips.position.y = 1.08 + Math.sin(elapsed * 14.0) * 0.08;
        kronosBlender.setTarget({ torso: [-0.35, 0, 0], leftArm: [-2.4, 0, -0.35], leftElbow: [-0.4, 0, 0], rightArm: [-2.4, 0, 0.35], rightElbow: [-0.4, 0, 0], headGroup: [-0.15, 0, 0] });
      }
    }
    const windupDone = (songTime !== null && gameState.kronosTargetWindupEndSongTime !== undefined && gameState.kronosTargetWindupEndSongTime !== null)
      ? (songTime >= gameState.kronosTargetWindupEndSongTime)
      : (gameState.kronosStateTimer <= 0);
    if (windupDone) {
      gameState.kronosRingState = 'striking_combo';
      gameState.kronosStateTimer = (songTime !== null && gameState.kronosTargetImpactSongTime !== undefined && gameState.kronosTargetImpactSongTime !== null)
        ? Math.max(0.02, gameState.kronosTargetImpactSongTime - songTime)
        : (beatSec * 0.28);
      const label = step === 2 ? '! SCRATCH COUNTER [3/3 · A] !' : (step === 1 ? '! SCRATCH CUT [2/3] !' : '! SCRATCH SLASH [1/3] !');
      kronosRingBadge.update(gameState.bossHp, 100, 'striking', label, 'scratch_combo');
    }
    return false;
  }

  gameState.kronosStateTimer -= dt;
  const step = gameState.bossComboStep || 0;
  kronosTeleMat.color.setHex(step === 2 ? 0xffe042 : 0x00e5ff);
  kronosTeleMat.opacity = 0.96;

  if (kronosBlender) {
    if (step === 0) {
      kronosBlender.setTarget({ torso: [0.22, 0.45, 0], leftArm: [-1.65, 0, -0.1], leftElbow: [-0.15, 0, 0], rightArm: [-0.5, -0.2, 0.2], rightElbow: [-0.8, 0, 0] });
    } else if (step === 1) {
      kronosBlender.setTarget({ torso: [0.25, -0.55, 0], rightArm: [-1.55, 0, 0.15], rightElbow: [-0.2, 0, 0], leftArm: [-0.6, 0.2, -0.2], leftElbow: [-0.7, 0, 0] });
    } else {
      kronosRig.hips.position.y = 0.94;
      kronosBlender.setTarget({ torso: [0.45, 0, 0], leftArm: [-1.2, 0, -0.25], leftElbow: [-0.8, 0, 0], rightArm: [-1.2, 0, 0.25], rightElbow: [-0.8, 0, 0], headGroup: [0.2, 0, 0] });
    }
  }
  const strikeDone = (songTime !== null && gameState.kronosTargetImpactSongTime !== undefined && gameState.kronosTargetImpactSongTime !== null)
    ? (songTime >= gameState.kronosTargetImpactSongTime)
    : (gameState.kronosStateTimer <= 0);
  if (strikeDone && DIRECTOR_ENABLED) {
    // The director resolves the scratch on its marker; hold the strike pose until it moves us on.
    if (songTime !== null && gameState.kronosTargetImpactSongTime !== null && gameState.kronosTargetImpactSongTime !== undefined &&
        songTime > gameState.kronosTargetImpactSongTime + 0.30 && gameState.kronosRingState === 'striking_combo') {
      gameState.kronosRingState = 'stalking';
      gameState.bossAttackPattern = 'idle';
      kronosTeleMat.opacity = 0;
      kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
    }
    return false;
  }
  if (strikeDone) {
    recordEnemyStrikeEvent('kronos', songTime, chart);
    const isDodging = gameState.dodgeInvulnTimer > 0 || (gameState.wave3BeatWeaveTimer || 0) > 0 || gameState.bossStepWeaved;
    const hitDist = kronosRig.root.position.distanceTo(gameState.playerPos);
    const scratchDmgs = (w3Cfg && w3Cfg.bossScratchHitDmg) || [10, 12, 18];

    if (step === 2) {
      kronosTeleMat.opacity = 0;
      gameState.bossStepWeaved = false;
      gameState.kronosTargetWindupEndSongTime = null;
      gameState.kronosTargetImpactSongTime = null;
      if (isDodging) {
        const riposteDmg = w3Cfg ? w3Cfg.bossCounterRiposteDmg : 26;
        gameState.bossHp = Math.max(0, gameState.bossHp - riposteDmg);
        gameState.kronosRingState = 'counter_stun';
        gameState.kronosStateTimer = 0.85;
        gameState.counterBonusTimer = 1.6;
        gameState.bossCounterStunActive = true;
        gameState.bossAttackPattern = 'idle';
        gameState.kronosAttackCooldown = beatSec * 0.75;
        kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', `★ SCRATCH COUNTER (-${riposteDmg})! ★`);
        setStarburstText('COUNTER WEAVE!', 1.2);
        audioEngine.playCombatSfx('counter-weave', 'PERFECT', kronosRig.root.position);
        updateHudNumbers();
        if (gameState.bossHp <= 0) {
          gameState.bossHp = 0;
          gameState.kronosRingState = 'ko';
          kronosRingBadge.update(0, 100, 'ko', '★ K.O.! VICTORY! ★');
          triggerGameEnd(true);
          return true;
        }
      } else {
        if (hitDist <= TUNING.ENEMY_MELEE_STRIKE_RADIUS + 0.35) {
          applyPlayerDamage(scratchDmgs[2], 'SCRATCH FINISHER!', 0.36, 0.05);
        }
        gameState.kronosRingState = 'stalking';
        gameState.bossAttackPattern = 'idle';
        gameState.kronosAttackCooldown = beatSec * 0.75;
        kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
      }
    } else {
      if (!isDodging && hitDist <= TUNING.ENEMY_MELEE_STRIKE_RADIUS + 0.25) {
        applyPlayerDamage(scratchDmgs[step], step === 0 ? 'SCRATCH SLASH!' : 'SCRATCH CUT!', 0.22, -0.03);
      }
      gameState.bossComboStep = step + 1;
      gameState.bossStepWeaved = false;
      gameState.kronosRingState = 'windup_combo';
      const strikeDur = beatSec * 0.28;
      if (songTime !== null) {
        const q = quantizeWindupToBeat(songTime, chart, 1.0, strikeDur);
        const windupDur = q.windupDur;
        gameState.kronosStateTimer = windupDur;
        gameState.kronosTargetWindupEndSongTime = q.targetImpactSongTime !== null ? (q.targetImpactSongTime - strikeDur) : (songTime + windupDur);
        gameState.kronosTargetImpactSongTime = q.targetImpactSongTime !== null ? q.targetImpactSongTime : (songTime + windupDur + strikeDur);
      } else {
        gameState.kronosStateTimer = beatSec * 0.72;
        gameState.kronosTargetWindupEndSongTime = null;
        gameState.kronosTargetImpactSongTime = null;
      }
      const nextLabel = (step === 0) ? '! SCRATCH CUT [2/3] !' : '! SCRATCH COUNTER [3/3 · A] !';
      kronosTeleMat.color.setHex(step === 0 ? 0x00e5ff : 0xffe042);
      kronosRingBadge.update(gameState.bossHp, 100, 'windup', nextLabel, 'scratch_combo');
    }
  }
  return false;
}

function updateKronosBassDropState(dt, elapsed, beatSec, w3Cfg) {
  if (gameState.kronosRingState === 'windup_shockwave') {
    gameState.kronosStateTimer -= dt;
    kronosTeleMat.color.setHex(0xff1e38);
    kronosTeleRing.scale.setScalar(reducedMotionEnabled ? 1.0 : (0.95 + Math.sin(elapsed * 18.0) * 0.18));
    kronosTeleMat.opacity = 0.94;

    const totalWindup = gameState.kronosWindupTotal || (beatSec * 1.5);
    const leapProgress = 1.0 - (gameState.kronosStateTimer / Math.max(0.1, totalWindup));
    const jumpHeight = Math.sin(Math.min(1.0, Math.max(0, leapProgress)) * Math.PI) * 0.42;
    kronosRig.hips.position.y = 1.04 + jumpHeight;
    if (kronosBlender) {
      kronosBlender.setTarget({
        torso: [-0.35, 0, 0],
        leftArm: [-2.2, 0.3, -0.4], leftElbow: [-0.6, 0, 0],
        rightArm: [-2.2, -0.3, 0.4], rightElbow: [-0.6, 0, 0],
        leftLeg: [0.35, 0, 0], rightLeg: [-0.25, 0, 0],
        leftKnee: [0.4, 0, 0], rightKnee: [0.3, 0, 0]
      });
    }
    if (!DIRECTOR_ENABLED && gameState.kronosStateTimer <= 0) {
      kronosRig.hips.position.y = 0.90;
      kronosTeleMat.opacity = 0;
      setStarburstText('BASS DROP!', 1.25);
      if (!reducedMotionEnabled) cameraJuice.trauma = Math.min(1.0, cameraJuice.trauma + 0.45);
      audioEngine.playCombatSfx('subwoofer-bass-drop', 'PERFECT', kronosRig.root.position);

      const shockwaveMesh = buildSubwooferShockwaveRing();
      const spawnPos = kronosRig.root.position.clone();
      shockwaveMesh.position.set(spawnPos.x, 0.04, spawnPos.z);
      scene.add(shockwaveMesh);

      const preWeaved = Boolean(gameState.shockwavePreWeaved);
      gameState.bossShockwave = {
        active: true,
        radius: 0.25,
        innerRadius: 0.25,
        maxRadius: 6.5,
        speed: 5.5,
        evaded: preWeaved,
        hit: false,
        mesh: shockwaveMesh,
        pos: spawnPos
      };
      gameState.bossShockwaveActive = true;
      gameState.kronosRingState = 'shockwave_active';
      gameState.kronosStateTimer = (6.5 - 0.25) / 5.5;
      kronosRingBadge.update(gameState.bossHp, 100, 'striking', '! SUBWOOFER BASS DROP !', 'bass_drop');
    }
  } else if (gameState.kronosRingState === 'shockwave_active') {
    gameState.kronosStateTimer -= dt;
    kronosRig.hips.position.y = 0.95;
    if (kronosBlender) {
      kronosBlender.setTarget({
        torso: [0.38, 0, 0],
        leftArm: [-1.2, 0, -0.3], leftElbow: [-0.9, 0, 0],
        rightArm: [-1.2, 0, 0.3], rightElbow: [-0.9, 0, 0]
      });
    }
    if (gameState.kronosStateTimer <= 0) {
      if (gameState.bossShockwave && gameState.bossShockwave.mesh) {
        scene.remove(gameState.bossShockwave.mesh);
        gameState.bossShockwave.mesh.geometry.dispose();
        gameState.bossShockwave.mesh.material.dispose();
      }
      gameState.bossShockwave = null;
      gameState.bossShockwaveActive = false;
      gameState.kronosRingState = 'stalking';
      gameState.bossAttackPattern = 'idle';
      gameState.kronosAttackCooldown = beatSec * 0.65;
      kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
    }
  }

  if (gameState.bossShockwave && gameState.bossShockwave.active) {
    const wave = gameState.bossShockwave;
    wave.radius += wave.speed * dt;
    const progress = Math.min(1.0, (wave.radius - 0.25) / (wave.maxRadius - 0.25));
    const curScale = Math.max(0.1, wave.radius / 0.55);
    wave.mesh.scale.set(curScale, curScale, 1);
    wave.mesh.material.opacity = Math.max(0.0, 0.95 * (1.0 - progress));
    wave.mesh.material.color.setHex(0xff1e38);

    const d = gameState.playerPos.distanceTo(wave.pos);
    const inWaveFront = Math.abs(d - wave.radius) <= 0.75;
    const isPlayerDodging = gameState.dodgeInvulnTimer > 0 || (gameState.wave3BeatWeaveTimer || 0) > 0;

    if (inWaveFront && !wave.visualOnly) {
      if (isPlayerDodging && !wave.evaded) {
        wave.evaded = true;
        gameState.shockwaveDodged = true;
        gameState.hype = Math.min(100.0, (gameState.hype || 0) + 25.0);
        floorDial.updateBadge('COUNTER WEAVE!', '#ffe042');
        setStarburstText('COUNTER WEAVE!', 1.25);
        audioEngine.playCombatSfx('counter-weave', 'PERFECT', gameState.playerPos);

        const reboundDmg = w3Cfg ? w3Cfg.bossBassDropReboundDmg : 28;
        gameState.bossHp = Math.max(0, gameState.bossHp - reboundDmg);
        gameState.kronosRingState = 'counter_stun';
        gameState.kronosStateTimer = 0.85;
        gameState.counterBonusTimer = 1.6;
        gameState.bossCounterStunActive = true;
        gameState.bossAttackPattern = 'idle';
        kronosRingBadge.update(gameState.bossHp, 100, 'counter_stun', `★ BASS REBOUND (-${reboundDmg})! ★`);
        updateHudNumbers();
        if (gameState.bossHp <= 0) {
          gameState.bossHp = 0;
          gameState.kronosRingState = 'ko';
          kronosRingBadge.update(0, 100, 'ko', '★ K.O.! VICTORY! ★');
          triggerGameEnd(true);
          return true;
        }
      } else if (!isPlayerDodging && !wave.hit && !wave.evaded) {
        wave.hit = true;
        const bassDropDmg = w3Cfg ? w3Cfg.bossBassDropDmg : 26;
        applyPlayerDamage(bassDropDmg, 'SUB-BASS IMPACT!', 0.40, 0.06);
        const knockDir = gameState.playerPos.clone().sub(wave.pos).normalize();
        if (knockDir.lengthSq() < 0.001) knockDir.set(0, 0, 1);
        gameState.playerTarget.addScaledVector(knockDir, 1.25);
      }
    }

    if (wave.radius >= wave.maxRadius) {
      scene.remove(wave.mesh);
      wave.mesh.geometry.dispose();
      wave.mesh.material.dispose();
      gameState.bossShockwave = null;
      gameState.bossShockwaveActive = false;
      if (gameState.kronosRingState === 'shockwave_active') {
        gameState.kronosRingState = 'stalking';
        gameState.bossAttackPattern = 'idle';
        gameState.kronosAttackCooldown = beatSec * 0.65;
        kronosRingBadge.update(gameState.bossHp, 100, 'stalking', '★ BOSS DJ KRONOS ★');
      }
    }
  }
  return false;
}

function updateKronosStalkingState(dt, elapsed, beatPulse, beatSec, songTime, chart, contextState) {
  kronosTeleMat.opacity = 0;
  const kAngle = elapsed * 0.55;
  const targetKx = gameState.playerPos.x + Math.sin(kAngle) * 1.48;
  const targetKz = gameState.playerPos.z - Math.cos(kAngle) * 1.48;
  kronosRig.root.position.x = THREE.MathUtils.lerp(kronosRig.root.position.x, targetKx, dt * 3.2);
  kronosRig.root.position.z = THREE.MathUtils.lerp(kronosRig.root.position.z, targetKz, dt * 3.2);
  kronosRig.hips.position.y = 1.04 + beatPulse * 0.09;

  const kStride = Math.sin(elapsed * 6.0) * 0.25;
  if (kronosBlender) {
    kronosBlender.setTarget({
      torso: [0.06, Math.sin(elapsed * 2.8) * 0.15, 0],
      leftArm: [-0.85 + beatPulse * 0.18, 0.2, -0.2], leftElbow: [-1.10, 0, 0],
      rightArm: [-0.90 - beatPulse * 0.18, -0.2, 0.2], rightElbow: [-1.10, 0, 0],
      leftLeg: [kStride, 0, 0], rightLeg: [-kStride, 0, 0],
      leftKnee: [0.05, 0, 0], rightKnee: [0.05, 0, 0], headGroup: [0, 0, 0]
    });
  }

  const canBossAttack = contextState
    ? (contextState.activeAttackerCount < contextState.maxSimultaneousAttackers)
    : true;
  gameState.kronosAttackCooldown -= dt;
  if (!DIRECTOR_ENABLED && gameState.kronosAttackCooldown <= 0 && canBossAttack) {
    const strikeDur = beatSec * 0.28;
    let windupDur = beatSec * 0.72;
    if (songTime !== null) {
      const q = quantizeWindupToBeat(songTime, chart, 1.0, strikeDur);
      windupDur = q.windupDur;
      gameState.kronosTargetWindupEndSongTime = q.targetImpactSongTime !== null ? (q.targetImpactSongTime - strikeDur) : (songTime + windupDur);
      gameState.kronosTargetImpactSongTime = q.targetImpactSongTime !== null ? q.targetImpactSongTime : (songTime + windupDur + strikeDur);
    } else {
      gameState.kronosTargetWindupEndSongTime = null;
      gameState.kronosTargetImpactSongTime = null;
    }
    gameState.bossAttackPattern = 'scratch_combo';
    gameState.bossComboStep = 0;
    gameState.bossStepWeaved = false;
    gameState.kronosRingState = 'windup_combo';
    gameState.kronosStateTimer = windupDur;
    kronosTeleMat.color.setHex(0x00e5ff);
    kronosTeleMat.opacity = 0.92;
    kronosRingBadge.update(gameState.bossHp, 100, 'windup', '! SCRATCH SLASH [1/3] !', 'scratch_combo');
    audioEngine.scheduleBossTelegraphCue('scratch_combo', beatSec, windupDur, kronosRig.root.position);
    if (contextState) {
      contextState.activeAttackerCount += 1;
      contextState.someoneWindingUp = contextState.activeAttackerCount >= contextState.maxSimultaneousAttackers;
    }
  }
}

/**
 * Enemy animation arbitration: while an authored clip is running the mixer owns the joints and the
 * pose blender stands down; when the clip ends the blender resumes from the clip's last pose.
 */
function updateEnemyAnimation(rig, blender, dt) {
  if (gameState.debugFreezeClip) return;
  const clipActive = Boolean(rig && rig.clipDriven && rig.isClipPlaying && rig.isClipPlaying());
  if (clipActive) {
    rig._clipWasActive = true;
  } else if (blender) {
    if (rig && rig._clipWasActive) {
      blender.syncCurrentFromRig();
      rig._clipWasActive = false;
    }
    blender.update(dt);
  }
  if (rig && rig.clipDriven && rig.update) rig.update(dt);
}

function ensureEnemyIdleClip(rig, clipName, songTime) {
  if (!rig || !rig.clipDriven || !rig.playClip) return;
  if (rig._activeClipName === clipName && rig._activeAction && rig._activeAction.isRunning()) return;
  const owner = rig._activeClipName;
  if (rig._activeAction && rig._activeAction.isRunning() && owner !== 'walk' && owner !== 'run') return; // another clip (hurt, strike) owns the body
  const chart = audioEngine.getActiveChart();
  const barSec = (chart && chart.barSec) || KRONOS_BAR_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const clip = rig.clips ? rig.clips.get(clipName) : null;
  const clipDur = clip && clip.duration > 0 ? clip.duration : 2.6;
  const phase = (songTime !== null && songTime !== undefined && barSec > 0)
    ? ((((songTime - firstOffset) % barSec) + barSec) % barSec) / barSec
    : 0;
  rig.playClip(clipName, { loop: true, fadeInSec: 0.18, startTime: phase * clipDur, timeScale: clipDur / barSec });
}

function updateFighterFSM(entity, dt, rawDt, elapsed, beatPulse, songTime, chart, contextState) {
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;

  if (!entity.isBoss) {
    const b = entity;
    if (!b.active) return;
    if (updateBruiserBadgeAndFlying(b, dt)) return;
    if (b.state === 'ko') return;

    b.rig.root.lookAt(gameState.playerPos.x, 0, gameState.playerPos.z);
    updateBruiserMicroShake(b, rawDt);

    if (!gameState.gameStarted || gameState.isPaused || gameState.isGameOver) {
      // Drive clean, anatomically distinct brawler stances via pose blender (stops Challenger's high-guard idle-dance clip
      // that hyper-flexed Bruiser shoulders past 90° and caused ripped sleeve triangles — ZERO twin clones, ZERO tearing!)
      if (b.rig && b.rig.mixer && b.rig._activeAction && b.rig._activeAction.isRunning()) {
        b.rig._activeAction.stop();
      }
      if (b.blender) {
        const isCobalt = (b.idx % 2 === 1);
        const ph = elapsed * (KRONOS_BPM / 60) * Math.PI * 2 + (isCobalt ? 1.85 : 0.0);
        const bob = Math.sin(ph) * 0.06;
        const sway = Math.cos(ph * 0.5) * 0.08;
        if (b.rig.hips) b.rig.hips.position.y = 0.98 + Math.max(0, bob) * 0.25;
        if (!isCobalt) {
          // Rival #0 (Left — Studded Biker Heavy): Keep upper arms super close to smooth bind-pose (|x|<=0.14 -> 0% vest-strap clipping!)
          // and express aggressive southpaw boxing stance cleanly via torso yaw/lean + elbow flexion + footwork!
          b.blender.setTarget({
            torso: [0.10 + bob * 0.25, 0.26 + sway, -0.03],
            headGroup: [-0.02 + bob * 0.35, -0.22, 0.03],
            leftArm: [-0.12 + bob * 0.14, 0.04, 0.04],
            leftElbow: [-0.94, 0, 0],
            rightArm: [-0.14 - bob * 0.12, -0.04, -0.04],
            rightElbow: [-1.14, 0, 0],
            leftLeg: [0.15, 0.14, 0.06],
            leftKnee: [-0.24, 0, 0],
            rightLeg: [-0.14, -0.12, -0.06],
            rightKnee: [-0.20, 0, 0]
          });
        } else {
          // Rival #1 (Right — Tactical Olive/Gold Heavy w/ Beanie, Shades & Bandana): Tall menacing orthodox stance!
          // Shoulders stay near neutral rest (|x|<=0.12 -> ZERO vest collar spikes clipping behind biceps!)
          b.blender.setTarget({
            torso: [0.05 - bob * 0.20, -0.30 - sway, 0.03],
            headGroup: [0.02 - bob * 0.30, 0.26, -0.04],
            leftArm: [-0.10 - bob * 0.10, 0.04, 0.05],
            leftElbow: [-0.78, 0, 0],
            rightArm: [-0.08 + bob * 0.12, -0.04, -0.05],
            rightElbow: [-0.62, 0, 0],
            leftLeg: [-0.12, 0.10, 0.08],
            leftKnee: [-0.16, 0, 0],
            rightLeg: [0.14, -0.14, -0.05],
            rightKnee: [-0.18, 0, 0]
          });
        }
        b.blender.update(dt);
      }
      return;
    }

    if (b.state === 'hit' || b.state === 'launch' || b.state === 'wall_slam' || b.state === 'dazed') {
      updateEnemyReactionState(b, dt, elapsed, {
        arenaRadius: TUNING.ARENA_RADIUS,
        wallSlamRadius: TUNING.ARENA_RADIUS - 0.20,
        gameState,
        cameraJuice,
        floorDial,
        setStarburstText,
        audioEngine
      });
    } else if (b.state === 'stunned' || b.state === 'guard_break') {
      updateBruiserHitStunGuardBreakState(b, dt, elapsed);
    } else if (b.state === 'windup') {
      updateBruiserWindupState(b, dt, elapsed, songTime);
    } else if (b.state === 'striking') {
      updateBruiserStrikingState(b, dt, contextState, songTime, chart);
    } else {
      updateBruiserStalkingAndGuardState(b, dt, elapsed, beatPulse, songTime, chart, beatSec, contextState);
    }

    const groundSpeed = groundSpeedOf(b, dt);
    if (b.state === 'stalking' || b.state === 'guard') {
      if (!updateLocomotionClip(b.rig, groundSpeed, songTime)) {
        if (b.rig && b.rig._activeAction && b.rig._activeAction.isRunning() && (b.rig._activeClipName === 'walk' || b.rig._activeClipName === 'run' || b.rig._activeClipName === 'idle-dance')) {
          b.rig._activeAction.stop();
        }
      }
    }
    updateEnemyTelegraphFlash(b);
    updateEnemyAnimation(b.rig, b.blender, dt);
    if (b.state !== 'flying') {
      const rad = Math.hypot(b.rig.root.position.x, b.rig.root.position.z);
      if (rad > TUNING.ARENA_RADIUS) {
        b.rig.root.position.x = (b.rig.root.position.x / rad) * TUNING.ARENA_RADIUS;
        b.rig.root.position.z = (b.rig.root.position.z / rad) * TUNING.ARENA_RADIUS;
      }
    }
    return;
  }

  // BOSS DJ KRONOS FSM (Working the Turntable Decks in Waves 1-2 & Showcase, Beat-Grid Ring Combat in Wave 3)
  if (!gameState.kronosInRing) {
    kronosTeleMat.opacity = 0;
    // Pause any boxing idle clip while behind the DJ console so he actively scratches the vinyl & cues headphones!
    if (kronosRig && kronosRig.mixer && kronosRig._activeAction && kronosRig._activeAction.isRunning()) {
      kronosRig._activeAction.stop();
    }
    kronosRig.hips.position.y = 1.02 + beatPulse * 0.04;
    if (kronosBlender) {
      const scratchMotion = Math.sin(elapsed * 7.8) * 0.16;
      const micGroove = Math.sin(elapsed * 2.4) * 0.10;
      kronosBlender.setTarget({
        torso: [0.18, Math.sin(elapsed * 1.9) * 0.10, Math.sin(elapsed * 1.9) * 0.04],
        // leftArm (-X, viewer's left) holds vintage chrome microphone raised near chest/mouth spitting bars!
        leftArm: [-1.05 + micGroove, 0.26, 0.30],
        leftElbow: [-1.18 - beatPulse * 0.16, 0, 0],
        // rightArm (+X, viewer's right) reaches forward & inward onto the 12" black vinyl turntable actively scratching!
        rightArm: [-0.94 + scratchMotion * 0.45, -0.26 + scratchMotion * 0.75, -0.28],
        rightElbow: [-0.42 + scratchMotion * 0.5, 0, 0],
        leftLeg: [0, 0, 0], rightLeg: [0, 0, 0],
        leftKnee: [0, 0, 0], rightKnee: [0, 0, 0],
        headGroup: [0.14 + beatPulse * 0.10, Math.sin(elapsed * 1.9) * 0.12, 0.05]
      });
      kronosBlender.update(dt);
    }
    return;
  }

  if (kronosRingBadge && kronosRingBadge.mesh) {
    kronosRingBadge.mesh.lookAt(camera.position);
  }
  kronosRig.root.lookAt(gameState.playerPos.x, 0, gameState.playerPos.z);

  if (gameState.hitStopTimer <= 0) {
    if (gameState.kronosIsMicroShaking) {
      gameState.kronosIsMicroShaking = false;
      gameState.kronosMicroShakeTimer = 0;
      kronosRig.hips.position.x = 0;
    }
  } else if (gameState.kronosIsMicroShaking && gameState.kronosMicroShakeTimer > 0) {
    gameState.kronosMicroShakeTimer -= rawDt;
    if (gameState.kronosMicroShakeTimer <= 0) {
      gameState.kronosIsMicroShaking = false;
      kronosRig.hips.position.x = 0;
    } else {
      const t = gameState.kronosMicroShakeDuration - gameState.kronosMicroShakeTimer;
      const decay = Math.exp(-22.0 * t);
      kronosRig.hips.position.x = (gameState.kronosMicroShakeAmp || 0.05) * decay * Math.sin(2 * Math.PI * 50.0 * t) * 0.5;
    }
  } else {
    kronosRig.hips.position.x = 0;
  }

  if (!gameState.gameStarted || gameState.isPaused || gameState.isGameOver) {
    updateEnemyAnimation(kronosRig, kronosBlender, dt);
    return;
  }

  const w3Cfg = TUNING.WAVES[3];
  if (songTime !== null) {
    const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
    const curBeatFloat = Math.max(0, (songTime - firstOffset) / beatSec);
    if (
      gameState.wave3StartBeatFloat === undefined ||
      gameState.wave3StartBeatFloat === null ||
      curBeatFloat < gameState.wave3StartBeatFloat
    ) {
      gameState.wave3StartBeatFloat = curBeatFloat;
    }
    gameState.wave3BeatFloat = Math.max(0, curBeatFloat - gameState.wave3StartBeatFloat);
  } else {
    gameState.wave3BeatFloat = (gameState.wave3BeatFloat || 0) + dt / beatSec;
  }
  const totalBeats = gameState.wave3BeatFloat;
  const barIndex = Math.floor(totalBeats / 4);
  const beatInBar = totalBeats - barIndex * 4;
  gameState.wave3BarIdx = barIndex;
  gameState.wave3BeatInBar = beatInBar;

  // Every 4th bar (barIndex % 4 === 3, starting on Beat 3 -> 4th-bar downbeat): trigger BASS DROP ring shockwave
  if (
    !DIRECTOR_ENABLED &&
    (barIndex % 4) === 3 &&
    beatInBar >= 2.0 &&
    gameState.wave3LastBassDropBar !== barIndex &&
    gameState.kronosRingState !== 'ko' &&
    gameState.kronosRingState !== 'windup_shockwave' &&
    gameState.kronosRingState !== 'shockwave_active'
  ) {
    gameState.wave3LastBassDropBar = barIndex;
    const windupDur = Math.max(beatSec * 0.85, (4.0 - beatInBar) * beatSec);
    gameState.bossAttackPattern = 'bass_drop';
    gameState.kronosRingState = 'windup_shockwave';
    gameState.kronosStateTimer = windupDur;
    gameState.kronosWindupTotal = windupDur;
    gameState.shockwavePreWeaved = false;
    kronosTeleMat.color.setHex(0xff1e38);
    kronosTeleMat.opacity = 0.92;
    kronosRingBadge.update(gameState.bossHp, 100, 'windup', '! BASS DROP [WEAVE BEAT 3] !', 'bass_drop');
    audioEngine.scheduleBossTelegraphCue('bass_drop', beatSec, windupDur, kronosRig.root.position);
  }

  if (gameState.kronosRingState === 'hit' || gameState.kronosRingState === 'counter_stun' || gameState.kronosRingState === 'stunned') {
    updateKronosHitAndStunState(dt, elapsed, beatSec);
  } else if (gameState.kronosRingState === 'windup_combo' || gameState.kronosRingState === 'striking_combo') {
    if (updateKronosScratchComboState(dt, elapsed, beatSec, w3Cfg, songTime, chart)) return;
  } else if (gameState.kronosRingState === 'windup_shockwave' || gameState.kronosRingState === 'shockwave_active') {
    if (updateKronosBassDropState(dt, elapsed, beatSec, w3Cfg)) return;
  } else {
    updateKronosStalkingState(dt, elapsed, beatPulse, beatSec, songTime, chart, contextState);
  }

  if (gameState.kronosRingState !== 'windup_shockwave' && gameState.kronosRingState !== 'shockwave_active' && gameState.bossShockwave && gameState.bossShockwave.active) {
    if (updateKronosBassDropState(dt, elapsed, beatSec, w3Cfg)) return;
  }

  if (gameState.kronosRingState === 'stalking') ensureEnemyIdleClip(kronosRig, 'boss-idle', songTime);
  updateEnemyAnimation(kronosRig, kronosBlender, dt);
}

let _vfxFrameCount = 0;
let _lastPyroBeatIdx = -1;
let _lastPyroHalfBeatIdx = -1;
let _idlePyroAccum = 1.9;
let _feverVisualBlend = 0.0;
const _lightTargetA = new THREE.Color(0xff2a85);
const _lightTargetB = new THREE.Color(0x00e5ff);

function updateVFX(dt, elapsed, beatPulse, beatPhase, bass, songTime, chart) {
  _vfxFrameCount += 1;
  const isPhoneViewport = (window.innerWidth || 1280) <= 600 || IS_LOW_TIER;
  const bpm = (chart && chart.bpm) || KRONOS_BPM;
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const feverActive = (gameState.feverRushTimer || 0) > 0;
  _feverVisualBlend = THREE.MathUtils.lerp(
    _feverVisualBlend,
    feverActive ? 1.0 : 0.0,
    Math.min(1.0, dt * 6.0)
  );

  // Advance lyrics/bar readout ONLY when audio is actively playing (songTime !== null)
  if (songTime !== null && chart && Array.isArray(chart.bars)) {
    const barIdx = chart.bars.findIndex((b) => songTime >= b.startTime && songTime < b.endTime);
    if (barIdx !== -1 && barIdx !== activeBarIdx) {
      activeBarIdx = barIdx;
      const bar = chart.bars[barIdx];
      if (elLyricSection) elLyricSection.textContent = bar.section;
      if (elLyricLine) elLyricLine.textContent = bar.line;
      if (elTempoReadout) {
        elTempoReadout.textContent = `${bpm} BPM · BAR ${String(barIdx + 1).padStart(2, '0')}/${chart.bars.length}`;
      }
    }
  }

  if (!isPhoneViewport) {
    if ((_vfxFrameCount % 2) === 0) {
      boomboxStage.updateStageDisplays(
        audioEngine.isPlaying ? audioEngine.freqData : null,
        bass,
        beatPulse,
        dt * 2,
        gameState.hype
      );
    }
  } else if (audioEngine.isPlaying && (_vfxFrameCount % 12) === 0) {
    boomboxStage.updateStageDisplays(
      audioEngine.freqData,
      bass,
      beatPulse,
      dt * 12,
      gameState.hype
    );
  }

  let stageStrobeIntensity = 1.0;
  const feverLightBoost = 1.0 + 0.24 * _feverVisualBlend;
  if (songTime !== null && !reducedMotionEnabled) {
    const beatSin = Math.sin((Math.PI * songTime) / beatSec);
    const beatMod = beatSin * beatSin;
    const cue = getLightingCueAtTime(chart, songTime);
    const cueMult = cue && Number.isFinite(cue.intensity) ? Math.min(1.25, Math.max(0.85, 0.6 + cue.intensity * 0.55)) : 1.0;
    const strobeMult = (cue && cue.strobe && cue.strobeHz && !reducedMotionEnabled) ? (0.78 + 0.22 * Math.max(0, Math.sin(songTime * cue.strobeHz * Math.PI * 2))) : 1.0;
    stageStrobeIntensity = cueMult * strobeMult * feverLightBoost;
    stageMagentaLight.intensity = 1.68 * (1.0 + 0.16 * beatMod) * stageStrobeIntensity;
    stageCyanLight.intensity = 1.48 * (1.0 + 0.16 * beatMod) * cueMult * feverLightBoost;
    const palKey = cue ? (cue.palette || cue.paletteKey || cue.lightingPalette) : null;
    const pal = palKey && LIGHTING_PALETTES[palKey] ? LIGHTING_PALETTES[palKey] : null;
    if (pal) {
      _lightTargetA.setStyle(pal.primaryHex);
      _lightTargetB.setStyle(pal.secondaryHex);
      stageMagentaLight.color.lerp(_lightTargetA, Math.min(1, dt * 4));
      stageCyanLight.color.lerp(_lightTargetB, Math.min(1, dt * 4));
    }
  } else {
    stageStrobeIntensity = feverLightBoost;
    stageMagentaLight.intensity = 1.68 * feverLightBoost;
    stageCyanLight.intensity = 1.48 * feverLightBoost;
  }

  // Tier-2 Zero-Blender Shaders: wet street puddles, sweeping volumetric spotlights, GPU-instanced stage pyro
  wetMirrorUniforms.uTime.value = elapsed;
  wetMirrorUniforms.uBeatPulse.value = beatPulse;
  wetMirrorUniforms.uBass.value = bass;
  wetMirrorUniforms.uFever.value = _feverVisualBlend;
  wetMirrorUniforms.uColA.value.copy(stageMagentaLight.color);
  wetMirrorUniforms.uColB.value.copy(stageCyanLight.color);

  skyDomeUniforms.uTime.value = elapsed;
  skyDomeUniforms.uBeatPulse.value = beatPulse;
  skylineShaderUniforms.uTime.value = elapsed;
  skylineShaderUniforms.uBeat.value = beatPulse;

  // Sweep monumental volumetric stadium spotlight cones cleanly over the arena mist
  const _tmpSpotTarget = new THREE.Vector3();
  for (let i = 0; i < megaSpotCones.length; i++) {
    const sc = megaSpotCones[i];
    const sweepAmp = reducedMotionEnabled ? 0.0 : 3.2;
    _tmpSpotTarget.set(
      sc.baseTarget.x + Math.sin(elapsed * 0.55 + sc.phase) * sweepAmp,
      sc.baseTarget.y,
      sc.baseTarget.z + Math.cos(elapsed * 0.42 + sc.phase) * (sweepAmp * 0.75)
    );
    sc.pivot.lookAt(_tmpSpotTarget);
    sc.pivot.rotateX(-Math.PI * 0.5);
    sc.mat.uniforms.uTime.value = elapsed;
    sc.mat.uniforms.uBeat.value = beatPulse;
  }

  // Animate atmospheric haze & rain bokeh motes
  if (kronosRainData && !reducedMotionEnabled) {
    const fallMul = 0.55 + kronosCinemaState.rainIntensity * 3.8;
    const driftX = kronosCinemaState.rainIntensity > 0.5 ? 1.8 : 0.35;
    for (let i = 0; i < kronosRainData.count; i++) {
      const idx = i * 3;
      kronosRainData.pos[idx + 1] -= dt * kronosRainData.vel[i] * fallMul;
      kronosRainData.pos[idx] += dt * driftX * (i % 2 === 0 ? 1 : -0.4);
      if (kronosRainData.pos[idx + 1] < 0.25) {
        kronosRainData.pos[idx + 1] = 15.5 + (i % 5);
        kronosRainData.pos[idx] = ((i * 7.31) % 34) - 17;
      }
    }
    kronosRainData.attr.needsUpdate = true;
  }

  if (arenaEnv && arenaEnv.updatePuddles) {
    arenaEnv.updatePuddles(
      elapsed,
      beatPulse,
      bass,
      stageMagentaLight.color,
      stageCyanLight.color,
      stageStrobeIntensity,
      _feverVisualBlend,
      reducedMotionEnabled
    );
  }

  if (boomboxStage && boomboxStage.updateSpotlights) {
    boomboxStage.updateSpotlights(
      elapsed,
      beatPulse,
      bass,
      stageMagentaLight.color,
      stageCyanLight.color,
      stageStrobeIntensity,
      _feverVisualBlend,
      reducedMotionEnabled
    );
  }

  if (boomboxStage && boomboxStage.pyroSparkMesh) {
    // Keep Macro DJ Booth close-up clean of close-passing spark streaks while keeping sparks active on wide & combat shots
    boomboxStage.pyroSparkMesh.visible = !(kronosCinemaState.autoTour && kronosCinemaState.tourStopIdx === 1);
  }
  if (boomboxStage && boomboxStage.updatePyroSparks) {
    boomboxStage.updatePyroSparks(
      dt,
      elapsed,
      beatPulse,
      stageMagentaLight.color,
      stageCyanLight.color,
      _feverVisualBlend
    );
    if (boomboxStage.triggerPyroBurst) {
      if (songTime !== null) {
        const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
        const beatFloat = Math.max(0, (songTime - firstOffset) / beatSec);
        const beatIdx = Math.floor(beatFloat);
        const halfBeatIdx = Math.floor(beatFloat * 2.0);

        if (beatIdx < _lastPyroBeatIdx) {
          _lastPyroBeatIdx = -1;
          _lastPyroHalfBeatIdx = -1;
        }

        if (beatIdx !== _lastPyroBeatIdx) {
          _lastPyroBeatIdx = beatIdx;
          const isDownbeat = (beatIdx % 4) === 0;
          const isHeavyHit = isDownbeat || bass >= 0.45 || feverActive || (gameState.hype || 0) >= 65;
          if (!reducedMotionEnabled) {
            boomboxStage.triggerPyroBurst(
              isDownbeat ? 1.2 : (isHeavyHit ? 0.85 : 0.48),
              feverActive,
              beatIdx
            );
          } else if (isDownbeat) {
            boomboxStage.triggerPyroBurst(0.35, false, beatIdx);
          }
        }

        if (feverActive && !reducedMotionEnabled && halfBeatIdx !== _lastPyroHalfBeatIdx) {
          _lastPyroHalfBeatIdx = halfBeatIdx;
          if ((halfBeatIdx & 1) === 1) {
            boomboxStage.triggerPyroBurst(1.05, true, halfBeatIdx);
          }
        }
      } else {
        _lastPyroBeatIdx = -1;
        _lastPyroHalfBeatIdx = -1;
        if (!reducedMotionEnabled) {
          _idlePyroAccum += dt;
          const idleInterval = feverActive ? 0.30 : 2.4;
          if (_idlePyroAccum >= idleInterval) {
            _idlePyroAccum = 0.0;
            boomboxStage.triggerPyroBurst(feverActive ? 1.25 : 0.72, feverActive, _vfxFrameCount);
          }
        }
      }
    }
  }

  boomboxStage.wooferCones.forEach((cone) => {
    const baseS = cone.scale.x > 1.0 ? 1.38 : 0.66;
    const pump = baseS * (1.0 + bass * 0.18 + beatPulse * 0.12);
    cone.scale.set(pump, pump, baseS * (1.0 + bass * 0.28));
  });
  boomboxStage.platters.forEach((p) => {
    p.rotation.y += dt * (audioEngine.isPlaying ? 4.2 : 0.8);
  });

  // Beat ring pulses ONLY when audio is playing (and respects reduced motion)
  const ringScale = (songTime !== null && !reducedMotionEnabled)
    ? (0.72 + (1.0 - beatPhase) * 0.68)
    : 1.0;
  floorDial.pulseRing.scale.setScalar(ringScale);
  const hypeFactor = Math.max(0, Math.min(1.0, (gameState.hype || 0) / 100));
  floorDial.pulseMat.opacity = songTime !== null ? (0.45 + beatPulse * (0.40 + 0.50 * hypeFactor)) : 0.32;
  if (gameState.styleRank === 'S-RANK' || hypeFactor >= 0.90) {
    floorDial.pulseMat.color.set('#ff204e');
  } else if (gameState.styleRank === 'A-RANK' || hypeFactor >= 0.60) {
    floorDial.pulseMat.color.set('#ffdd00');
  } else {
    floorDial.pulseMat.color.set('#00e5ff');
  }

  if (floorDial && floorDial.threatChevronGroup) {
    const priorityTarget = gameState.priorityTargetCache;
    if (priorityTarget && priorityTarget.pos) {
      const dx = priorityTarget.pos.x - challengerRig.root.position.x;
      const dz = priorityTarget.pos.z - challengerRig.root.position.z;
      const ang = Math.atan2(dx, dz);
      floorDial.threatChevronGroup.rotation.y = ang + Math.PI;
      floorDial.threatChevronGroup.position.set(0, 0.03, 0);
    }
  }

  if (instancedCrowdHandle) {
    if (instancedCrowdHandle.instancedGroup) {
      instancedCrowdHandle.instancedGroup.visible = !isPhoneViewport;
    }
    if (!isPhoneViewport && instancedCrowdHandle.update) {
      const hypeRatio = Math.max(0, Math.min(1.0, (gameState.hype || 0) / 100));
      const jumpAmp = reducedMotionEnabled ? 0.04 : (0.14 + 0.14 * hypeRatio);
      const crowdTime = songTime !== null ? songTime : elapsed;
      instancedCrowdHandle.update(crowdTime, bpm, jumpAmp);
    }
  }

  for (let i = gameState.activeImpactVFX.length - 1; i >= 0; i--) {
    const vfx = gameState.activeImpactVFX[i];
    const alive = vfx && typeof vfx.update === 'function' ? vfx.update(dt, camera.position) : false;
    if (!alive) {
      if (vfx && typeof vfx.dispose === 'function') vfx.dispose(scene);
      gameState.activeImpactVFX.splice(i, 1);
    }
  }

  for (let i = gameState.activeSmears.length - 1; i >= 0; i--) {
    const s = gameState.activeSmears[i];
    if (s && typeof s.update === 'function') {
      const alive = s.update(dt);
      if (!alive) {
        gameState.activeSmears.splice(i, 1);
      }
    } else if (s) {
      s.life -= dt;
      s.mesh.material.opacity = Math.max(0, s.life / 0.22);
      s.mesh.scale.multiplyScalar(1 + dt * 2.2);
      if (s.life <= 0) {
        if (s.release) s.release();
        gameState.activeSmears.splice(i, 1);
      }
    }
  }

  if (challengerContactShadow) {
    const pPos = gameState.playerPos;
    challengerContactShadow.position.set(pPos.x, 0.015, pPos.z);
    challengerContactShadow.rotation.set(0, challengerRig.root ? challengerRig.root.rotation.y : 0, 0);
  }
  if (kronosContactShadow && kronosRig && kronosRig.root) {
    if (gameState.kronosInRing) {
      kronosContactShadow.position.set(0, (0.015 - kronosRig.root.position.y) / (kronosRig.root.scale.y || 1.0), 0);
    } else {
      kronosContactShadow.position.set(0, 0.015, 0);
    }
  }
  for (let i = 0; i < bruisers.length; i++) {
    const b = bruisers[i];
    if (b.contactShadow) {
      if (b.active && b.rig && b.rig.root && b.state !== 'ko') {
        b.contactShadow.visible = true;
        b.contactShadow.position.set(b.rig.root.position.x, 0.015, b.rig.root.position.z);
      } else {
        b.contactShadow.visible = false;
      }
    }
  }
}

function updateCamera(dt, rawDt, elapsed) {
  cameraJuice.trauma = Math.max(0, cameraJuice.trauma - rawDt * cameraJuice.decaySpeed);
  updateCameraJuiceState();

  // Cinema Auto Tour Director Camera (sweeping low-angle arena wide, Macro DJ Booth, Fighter Cypher, Brutalist Skyline)
  if (kronosCinemaState.autoTour && !(IS_DEBUG_MODE && gameState.debugCameraOverride)) {
    kronosCinemaState.tourTimer += rawDt;
    if (kronosCinemaState.tourTimer >= 7.5) {
      kronosCinemaState.tourTimer = 0;
      kronosCinemaState.tourStopIdx = (kronosCinemaState.tourStopIdx + 1) % KRONOS_TOUR_STOPS.length;
    }
    const stop = KRONOS_TOUR_STOPS[kronosCinemaState.tourStopIdx] || KRONOS_TOUR_STOPS[0];
    const vpW = window.innerWidth || 1280;
    const vpH = window.innerHeight || 800;
    const aspect = vpW / Math.max(1, vpH);
    const isPortrait = aspect < 0.78;

    let goalPos;
    let goalLook;
    let targetFov;
    if (isPortrait && kronosCinemaState.tourStopIdx === 0) {
      // Portrait 390x844 & Fold-8 344x882 hero framing: pull back ~18% & center laterally so ALL fighters + Boombox Stage + skyline frame unclipped!
      const narrowPush = aspect < 0.46 ? 0.55 : 0.0;
      goalPos = new THREE.Vector3(
        -2.05 + Math.sin(elapsed * stop.orbitSpeed) * 0.42,
        3.02 + Math.cos(elapsed * stop.orbitSpeed * 0.7) * 0.12,
        6.55 + narrowPush + Math.cos(elapsed * stop.orbitSpeed * 0.85) * 0.18
      );
      goalLook = new THREE.Vector3(0.18, 2.12, -1.95);
      targetFov = aspect < 0.46 ? 65 : 62;
    } else {
      const portraitFovAdd = isPortrait ? 11.0 : 0.0;
      goalPos = new THREE.Vector3(
        stop.pos.x + Math.sin(elapsed * stop.orbitSpeed) * stop.orbitAmpX,
        stop.pos.y + Math.cos(elapsed * stop.orbitSpeed * 0.7) * stop.orbitAmpY,
        stop.pos.z + Math.cos(elapsed * stop.orbitSpeed * 0.85) * (stop.orbitAmpX * 0.35)
      );
      goalLook = stop.lookAt.clone();
      targetFov = stop.fov + portraitFovAdd;
    }

    const snappedThisFrame = !kronosCinemaState.tourCamInitialized;
    if (snappedThisFrame) {
      kronosCinemaState.tourCurPos.copy(goalPos);
      kronosCinemaState.tourCurLook.copy(goalLook);
      kronosCinemaState.tourCurFov = targetFov;
      kronosCinemaState.tourCamInitialized = true;
    } else {
      const alpha = 1.0 - Math.exp(-3.2 * Math.max(0.001, rawDt));
      kronosCinemaState.tourCurPos.lerp(goalPos, alpha);
      kronosCinemaState.tourCurLook.lerp(goalLook, alpha);
      kronosCinemaState.tourCurFov = THREE.MathUtils.lerp(kronosCinemaState.tourCurFov, targetFov, alpha);
    }

    camera.position.copy(kronosCinemaState.tourCurPos);
    camera.lookAt(kronosCinemaState.tourCurLook);
    camera.fov = kronosCinemaState.tourCurFov;
    camera.updateProjectionMatrix();

    if (postProcessing && postProcessing.setDof) {
      let focusTarget = kronosCinemaState.tourCurLook;
      if (stop.focusOnDj && kronosRig && kronosRig.root) {
        const djPos = new THREE.Vector3();
        kronosRig.root.getWorldPosition(djPos);
        djPos.y += 1.05;
        djPos.z += 0.22;
        focusTarget = djPos;
      }
      const focusD = Math.max(2.0, camera.position.distanceTo(focusTarget));
      postProcessing.setDof({
        enabled: stop.dof,
        focusDist: focusD,
        aperture: stop.aperture,
        focalLengthMm: stop.focalMm,
        dt: rawDt,
        snap: snappedThisFrame
      });
    }
    return;
  }

  kronosCinemaState.tourCamInitialized = false;
  if (postProcessing && postProcessing.setDof) {
    postProcessing.setDof({ enabled: false });
  }

  if (reducedMotionEnabled) {
    cameraJuice.shakeOffset.set(0, 0, 0);
    gameState.cameraKick = 0;
    gameState.cameraDutch = 0;
  } else {
    const traumaSq = cameraJuice.trauma * cameraJuice.trauma;
    cameraJuice.shakeOffset.set(
      Math.sin(elapsed * 48.0) * 0.12 * traumaSq,
      Math.cos(elapsed * 54.0) * 0.10 * traumaSq,
      Math.sin(elapsed * 62.0) * 0.08 * traumaSq
    );
    const camDecay = Math.min(1.0, dt * 14);
    gameState.cameraKick = THREE.MathUtils.lerp(gameState.cameraKick, 0, camDecay);
    if (Math.abs(gameState.cameraKick) < 0.0005) gameState.cameraKick = 0;
    gameState.cameraDutch = THREE.MathUtils.lerp(gameState.cameraDutch, 0, camDecay);
    if (Math.abs(gameState.cameraDutch) < 0.0005) gameState.cameraDutch = 0;
  }

  const camLerpSpeed = cameraState.isDragging ? 18.0 : 6.0;
  cameraState.currentPos.lerp(cameraState.targetPos, dt * camLerpSpeed);
  cameraState.currentLookAt.lerp(cameraState.targetLookAt, dt * camLerpSpeed);

  if (cameraState.mode === 'action') {
    camera.position.set(
      cameraState.currentPos.x + (gameState.playerPos.x + 0.46) * 0.25,
      cameraState.currentPos.y - gameState.cameraKick * 0.16,
      cameraState.currentPos.z - gameState.cameraKick * 0.38
    ).add(cameraJuice.shakeOffset);
  } else {
    camera.position.copy(cameraState.currentPos).add(cameraJuice.shakeOffset);
  }
  camera.lookAt(cameraState.currentLookAt);
  camera.rotation.z += gameState.cameraDutch + cameraJuice.dutchRoll;
  camera.fov = 45.0 - cameraJuice.fovDip;
  camera.updateProjectionMatrix();
  if (IS_DEBUG_MODE && gameState.debugCameraOverride) {
    const o = gameState.debugCameraOverride;
    if (o.position) camera.position.set(o.position[0], o.position[1], o.position[2]);
    if (o.lookAt) camera.lookAt(o.lookAt[0], o.lookAt[1], o.lookAt[2]);
    if (o.fov && camera.fov !== o.fov) { camera.fov = o.fov; camera.updateProjectionMatrix(); }
  }
}

function updateEnemies(dt, rawDt, elapsed, beatPulse, songTime, chart) {
  if (gameState.wave3BeatWeaveTimer > 0) {
    gameState.wave3BeatWeaveTimer = Math.max(0, gameState.wave3BeatWeaveTimer - dt);
  }

  // Single findBestCombatTarget evaluation per frame
  gameState.priorityTargetCache = findBestCombatTarget(
    gameState.wave === 3 ? Math.max(TUNING.AUTO_AIM_MAX_DIST, 2.25) : TUNING.AUTO_AIM_MAX_DIST
  );

  // Assign radial stalking slots once per frame
  const occupiedSlots = new Set();
  for (let i = 0; i < bruisers.length; i++) {
    const b = bruisers[i];
    if (b.active && b.state !== 'ko' && b.state !== 'flying' && (b.state === 'windup' || b.state === 'striking') && b.slotIndex !== undefined) {
      occupiedSlots.add(b.slotIndex);
    }
  }
  for (let i = 0; i < bruisers.length; i++) {
    const b = bruisers[i];
    if (!b.active || b.state === 'ko' || b.state === 'flying') continue;
    if (b.slotIndex !== undefined && !occupiedSlots.has(b.slotIndex)) {
      occupiedSlots.add(b.slotIndex);
      continue;
    }
    const dx = b.rig.root.position.x - gameState.playerPos.x;
    const dz = b.rig.root.position.z - gameState.playerPos.z;
    let curAngle = Math.atan2(dx, -dz);
    if (curAngle < 0) curAngle += Math.PI * 2;
    let bestSlot = 0;
    let minDiff = Infinity;
    for (let s = 0; s < 6; s++) {
      if (occupiedSlots.has(s)) continue;
      let diff = Math.abs(curAngle - RADIAL_SLOTS[s].angle);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < minDiff) { minDiff = diff; bestSlot = s; }
    }
    b.slotIndex = bestSlot;
    occupiedSlots.add(bestSlot);
  }

  const waveCfg = TUNING.WAVES[gameState.wave] || TUNING.WAVES[1];
  let activeAttackerCount = bruisers.filter((b) => b.active && (b.state === 'windup' || b.state === 'striking')).length;
  if (gameState.kronosInRing && (
    gameState.kronosRingState === 'windup' || gameState.kronosRingState === 'striking' ||
    gameState.kronosRingState === 'windup_combo' || gameState.kronosRingState === 'striking_combo' ||
    gameState.kronosRingState === 'windup_shockwave' || gameState.kronosRingState === 'shockwave_active'
  )) {
    activeAttackerCount += 1;
  }

  const contextState = {
    waveCfg,
    activeAttackerCount,
    maxSimultaneousAttackers: waveCfg.maxSimultaneousAttackers,
    someoneWindingUp: activeAttackerCount >= waveCfg.maxSimultaneousAttackers
  };

  if (gameState.gameStarted && !gameState.isPaused && !gameState.isGameOver && songTime !== null) {
    updateSongEncounter(songTime, chart, dt);
    if (gameState.isGameOver) return;
    if (DIRECTOR_ENABLED) runCombatDirector(songTime, dt, chart, waveCfg);
  }

  for (let i = 0; i < bruisers.length; i++) {
    updateFighterFSM(bruisers[i], dt, rawDt, elapsed, beatPulse, songTime, chart, contextState);
  }

  // Wave progression when all Bruisers in Wave 1 or Wave 2 are defeated
  if (!SONG_ENCOUNTER && gameState.wave === 1 && getActiveBruiserCount() === 0 && !bruisers.some((b) => b.state === 'flying')) {
    audioEngine.triggerCrowdHype('wave-clear');
    spawnWave(2);
  } else if (!SONG_ENCOUNTER && gameState.wave === 2 && getActiveBruiserCount() === 0 && !bruisers.some((b) => b.state === 'flying')) {
    audioEngine.triggerCrowdHype('wave-clear');
    spawnWave(3);
  }

  updateFighterFSM({ isBoss: true }, dt, rawDt, elapsed, beatPulse, songTime, chart, contextState);
}

function updateHud(dt) {
  updateStyleRankAndHype(dt);
  updateHudNumbers();
}

const clock = new THREE.Clock();
let _debugHarnessRef = null;
let _crowdDeferredScheduled = false;
let _lastClockChart = null;

function animate() {
  requestAnimationFrame(animate);
  const _cpuStart = performance.now();

  const curWinW = Math.max(1, Math.floor(window.innerWidth || _lastCanvasW));
  const curWinH = Math.max(1, Math.floor(window.innerHeight || _lastCanvasH));
  if (curWinW !== _lastCanvasW || curWinH !== _lastCanvasH) {
    syncViewportResize();
  }

  const rawDt = Math.min(clock.getDelta(), 0.1);
  if (gameState.hitStopTimer > 0) {
    gameState.hitStopTimer -= rawDt;
  }
  const dt = gameState.hitStopTimer > 0 ? rawDt * TUNING.HIT_STOP.DILATION : rawDt;
  const elapsed = clock.getElapsedTime();

  if (postProcessing && postProcessing.update) {
    postProcessing.update(dt, rawDt);
  }

  const chart = audioEngine.getActiveChart();
  const songTime = audioEngine.getSongTime();
  if (chart !== _lastClockChart) {
    _lastClockChart = chart;
    clockSetActiveChart(chart);
  }
  if (songTime !== null) {
    tickBeatWarp(songTime, rawDt, Math.max(0, gameState.hitStopTimer || 0));
  }
  const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
  const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
  const beatFloat = songTime !== null ? Math.max(0, (songTime - firstOffset) / beatSec) : 0;
  const beatPhase = songTime !== null ? (beatFloat % 1) : 0;
  const beatPulse = songTime !== null ? Math.exp(-beatPhase * 4.5) : 0;
  updateBodyFlashes(rawDt);
  pulseInputButtonsOnBeat(songTime);
  const bass = audioEngine.getBassEnergy();

  updatePlayer(dt, rawDt, elapsed, beatPulse);
  updateEnemies(dt, rawDt, elapsed, beatPulse, songTime, chart);
  updateVFX(dt, elapsed, beatPulse, beatPhase, bass, songTime, chart);
  updateCamera(dt, rawDt, elapsed);
  updateHud(dt);

  if (_debugHarnessRef && _debugHarnessRef.recordJointSampleFrame) {
    _debugHarnessRef.recordJointSampleFrame();
  }

  if (postProcessing && postProcessing.render) {
    postProcessing.render(rawDt);
  } else {
    renderer.render(scene, camera);
  }
  kronosWireSweep.update(rawDt, elapsed);
  if (kronosWireSweep.active) {
    kronosWireSweep.render();
  }

  if (!_crowdDeferredScheduled) {
    _crowdDeferredScheduled = true;
    setTimeout(() => {
      buildDeferredInstancedCrowd();
    }, 0);
  }

  const _cpuMs = performance.now() - _cpuStart;
  gameState.lastFrameCpuMs = _cpuMs;
  if (window.__kronosRecordCpuFrames && Array.isArray(window.__kronosFrameCpuSamples)) {
    window.__kronosFrameCpuSamples.push(_cpuMs);
  }
}

// Dynamically load kronos-debug.js ONLY when ?debug=1 or ?turnaround= is present
if (IS_DEBUG_MODE) {
  import('./kronos-debug.js?v=20261019g').then(({ attachKronosDebugHarness }) => {
    _debugHarnessRef = attachKronosDebugHarness({
      THREE,
      renderer,
      scene,
      bruisers,
      footTrail,
      camera,
      cameraState,
      cameraJuice,
      CAMERA_PRESETS,
      setCameraPreset,
      updateCameraJuiceState,
      triggerCameraJuice,
      gameState,
      audioEngine,
      TUNING,
      postProcessing,
      challengerRig,
      challengerBlender,
      CHALLENGER_POSES,
      kronosRig,
      kronosBlender,
      kronosRingBadge,
      bruisers,
      crowdSpectators,
      boomboxStage,
      arenaEnv,
      floorMesh,
      floorDial,
      challengerContactShadow,
      kronosContactShadow,
      spawnWave,
      triggerCombatAction,
      startGameSession: enterCypherFromStartOverlay,
      restartGameSession: restartGame,
      triggerGameEnd,
      getActiveBruiserCount,
      computeAccuracyRank,
      evaluateBeatWindow: (t, applyOutputLatency = audioEngine.isPlaying) => {
        if (t === undefined) return evaluateBeatWindow(audioEngine.getSongTime());
        const compT = (t !== null && applyOutputLatency) ? Math.max(0, t - audioEngine.getOutputLatencySec()) : t;
        return evaluateBeatWindow(compT);
      },
      evaluateBeatWindowAtTime: (t, applyOutputLatency = audioEngine.isPlaying) => {
        const compT = (t !== null && t !== undefined && applyOutputLatency) ? Math.max(0, t - audioEngine.getOutputLatencySec()) : t;
        return evaluateBeatWindow(compT);
      },
      quantizeWindupToBeat,
      estimateBpmFromAudioBuffer,
      buildCustomTrackChart,
      KRONOS_TRACK_CHARTS,
      KRONOS_BPM,
      KRONOS_BEAT_SEC,
      KRONOS_LOOP_DURATION,
      KRONOS_BEAT_TIMES,
      KRONOS_BARS,
      beatwarp: beatWarpModule,
      clock: audioClockModule,
      director: combatDirectorModule,
      getDirectorTelemetry,
      executeCounterAction,
      kronosDirectorEntity,
      getSectionAtTime,
      computeRunResultsSummary,
      beatWarpClock,
      scheduleBeatWarpAction,
      tickBeatWarp,
      clearActiveSchedules,
      cancelActorSchedules,
      clockNextSubdivision,
      clockNearestSubdivision,
      findNextChartSubdivision,
      findNearestChartSubdivision,
      clipPreloadPromise: _clipPreloadPromise,
      stepSimulation: (dtSec = 0.016) => {
        const chart = audioEngine.getActiveChart();
        const songTime = audioEngine.getSongTime();
        if (gameState.hitStopTimer > 0) gameState.hitStopTimer -= dtSec;
        if (songTime !== null) tickBeatWarp(songTime, dtSec, Math.max(0, gameState.hitStopTimer || 0));
        const beatSec = (chart && chart.beatSec) || KRONOS_BEAT_SEC;
        const firstOffset = (chart && chart.firstBeatOffset !== undefined) ? chart.firstBeatOffset : KRONOS_FIRST_BEAT_OFFSET;
        const beatFloat = songTime !== null ? Math.max(0, (songTime - firstOffset) / beatSec) : 0;
        const beatPhase = songTime !== null ? (beatFloat % 1) : 0;
        const beatPulse = songTime !== null ? Math.exp(-beatPhase * 4.5) : 0;
        const bass = audioEngine.getBassEnergy();
        const elapsed = clock.getElapsedTime();
        updatePlayer(dtSec, dtSec, elapsed, beatPulse);
        updateEnemies(dtSec, dtSec, elapsed, beatPulse, songTime, chart);
        updateVFX(dtSec, elapsed, beatPulse, beatPhase, bass, songTime, chart);
        updateCamera(dtSec, dtSec, elapsed);
        updateHud(dtSec);
        if (_debugHarnessRef && _debugHarnessRef.recordJointSampleFrame) {
          _debugHarnessRef.recordJointSampleFrame();
        }
      },
      updateHudNumbers,
      buildChallengerModel,
      buildKronosBossModel,
      buildBruiserModel,
      buildSpectatorModel,
      buildSubwooferShockwaveRing,
      setStarburstText,
      kickSmear,
      kronosTeleRing,
      kronosTeleMat,
      lights: {
        keyLight,
        hemiLight,
        characterRimLight,
        westBounceLight,
        westSconceLight,
        eastBounceLight,
        bodegaFrontLight,
        neonCyanLight,
        neonMagentaLight,
        streetlampLights,
        stageMagentaLight,
        stageCyanLight,
        vanHeadlights
      }
    });
  });
}

window.KronosCinema = {
  setTourStop: setKronosTourStop,
  toggleAutoTour: toggleKronosAutoTour,
  setAtmosphere: applyKronosAtmosphere,
  triggerWireSweep: () => kronosWireSweep.triggerSweep(),
  setWireProgress: (p) => kronosWireSweep.setProgress(p),
  toggleHideUi: toggleKronosHideUi,
  setStarburstText,
  getAtmospheres: () => KRONOS_ATMOSPHERES.map((a) => a.label),
  getTourStops: () => KRONOS_TOUR_STOPS.map((s) => s.name)
};

animate();
