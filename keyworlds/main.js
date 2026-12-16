// keyworlds/main.js — 3D Kinetic Video-Game Typing Experience w/ Strictly 2D 16-Bit Pixel Pals
// Built 100% in zero-bundler WebGL2 / Three.js with real Lyria 3.5 scores & custom lubed PBT mechanical audio.

import * as THREE from 'three';
import { REALMS, REALM_MAP, pickRoundWords } from './realms.js';
import { PixelPalScreen } from './pixel-pal.js';
import { KeyboardStage } from './keyboard-stage.js';
import { WordPhysicsSystem } from './word-physics.js';
import { KeyworldsAudio } from './audio-engine.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import { getSavedQualityTier, getRecommendedPixelRatio } from '../engine/afterlight/minimal-hud.js';

const WORDS_PER_ROUND = 10;
const MAX_LIVES = 3;

const canvas = document.getElementById('kw-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
let qualityTier = getSavedQualityTier();
renderer.setPixelRatio(getRecommendedPixelRatio(qualityTier));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#efe8db');
scene.fog = new THREE.Fog('#efe8db', 18, 42);

// Responsive camera framing so BOTH the 2D Pixel Pal CRT (left) AND 3D keyboard + words fit cleanly on Desktop, Mobile & Fold!
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.2, 80);
const baseCamPos = new THREE.Vector3(-0.35, 6.25, 11.4);
const baseCamLook = new THREE.Vector3(-0.35, 1.55, 0.35);

function updateCameraForAspect() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.aspect = aspect;
  if (aspect < 0.72) {
    // Portrait phone / Fold cover screen: full CRT + full keyboard + all 6 realm tiles cleanly framed!
    camera.fov = 52;
    baseCamPos.set(-0.25, 10.2, 26.2);
    baseCamLook.set(-0.25, 2.0, 0.35);
  } else if (aspect < 1.15) {
    camera.fov = 46;
    baseCamPos.set(-0.45, 7.6, 15.6);
    baseCamLook.set(-0.45, 1.85, 0.35);
  } else {
    camera.fov = 40;
    baseCamPos.set(-0.55, 6.45, 12.85);
    baseCamLook.set(-0.55, 1.80, 0.25);
  }
  camera.updateProjectionMatrix();
}
updateCameraForAspect();

// Core Systems
const pixelPal = new PixelPalScreen();
const stage = new KeyboardStage(scene, pixelPal);
const wordsSys = new WordPhysicsSystem(scene);
const audio = new KeyworldsAudio();
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  lineColor: 0x36c7b8,
  bgColor: 0x0b0e14
});

wordsSys.buildLobby(REALMS);
stage.setRealmStyle(REALMS[0]);

// Game State
const state = {
  mode: 'lobby', // lobby | playing | summary
  lobbyBuffer: '',
  realm: REALMS[0],
  queue: [],
  wordIndex: 0,
  lives: MAX_LIVES,
  streak: 0,
  bestStreak: 0,
  correctChars: 0,
  totalChars: 0,
  wordsCleared: 0,
  startTime: 0,
  camPunchY: 0,
  camShake: 0,
  previewRealmIdx: 0,
  previewTimer: 0
};

// HUD Elements
const elPlayHud = document.getElementById('play-hud');
const elRealmBadge = document.getElementById('hud-realm');
const elPips = document.getElementById('hud-pips');
const elLives = document.getElementById('hud-lives');
const elStreak = document.getElementById('hud-streak');
const elWpm = document.getElementById('hud-wpm');
const elLobbyHint = document.getElementById('lobby-hint');
const elTypedEcho = document.getElementById('lobby-typed');
const elSummary = document.getElementById('summary-card');
const elSumTitle = document.getElementById('sum-title');
const elSumWpm = document.getElementById('sum-wpm');
const elSumAcc = document.getElementById('sum-acc');
const elSumStreak = document.getElementById('sum-streak');
const elSumBest = document.getElementById('sum-best');
const elDrawer = document.getElementById('kw-drawer');
const elDrawerToggle = document.getElementById('btn-drawer-toggle');
const elBtnSound = document.getElementById('btn-sound');
const elBtnQuality = document.getElementById('btn-quality');
const elBtnWire = document.getElementById('btn-wire');
const elBtnLobby = document.getElementById('btn-lobby');
const elMobileInput = document.getElementById('mobile-type-input');
const elMobileKeyBtn = document.getElementById('btn-mobile-kb');

function renderHUD() {
  const playing = state.mode === 'playing';
  elPlayHud.classList.toggle('is-visible', playing);
  elLobbyHint.classList.toggle('is-hidden', state.mode !== 'lobby');
  elSummary.classList.toggle('is-visible', state.mode === 'summary');

  if (playing) {
    elRealmBadge.textContent = `${state.realm.label} · ${state.realm.subtitle}`;
    elRealmBadge.style.borderColor = state.realm.accentHex;
    elRealmBadge.style.color = state.realm.accentHex;

    // 10-word pip bar
    elPips.innerHTML = '';
    for (let i = 0; i < WORDS_PER_ROUND; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip' + (i < state.wordsCleared ? ' done' : i === state.wordIndex ? ' cur' : '');
      if (i < state.wordsCleared) pip.style.background = state.realm.accentHex;
      elPips.appendChild(pip);
    }

    // 3 lives
    elLives.innerHTML = '';
    for (let i = 0; i < MAX_LIVES; i++) {
      const h = document.createElement('span');
      h.className = 'life' + (i < state.lives ? ' on' : '');
      h.textContent = '◆';
      elLives.appendChild(h);
    }

    elStreak.textContent = state.streak >= 2 ? `${state.streak}× STREAK` : 'READY';
    const elapsedMin = Math.max(0.05, (performance.now() - state.startTime) / 60000);
    const wpm = Math.round((state.correctChars / 5) / elapsedMin);
    elWpm.textContent = `${wpm} WPM`;
  }

  if (state.mode === 'lobby') {
    elTypedEcho.textContent = state.lobbyBuffer || 'TYPE A REALM (ZELDA · FF7 · NIER · MARIO · GTA · DESTINY)';
  }
}

function getNextLobbyTargetChar() {
  if (!state.lobbyBuffer) return 'Z';
  const match = REALMS.find((r) => r.id.startsWith(state.lobbyBuffer));
  if (!match) return null;
  return match.id[state.lobbyBuffer.length] || null;
}

function enterLobby() {
  state.mode = 'lobby';
  state.lobbyBuffer = '';
  wordsSys.clearActiveWord();
  wordsSys.setLobbyVisible(true);
  wordsSys.updateLobbyTyping('');
  stage.setTargetKey(getNextLobbyTargetChar());
  pixelPal.setStreak(0);
  pixelPal.trigger('idle');
  renderHUD();
}

function startRealm(realmId) {
  const realm = REALM_MAP[realmId] || REALMS[0];
  state.realm = realm;
  state.mode = 'playing';
  state.lobbyBuffer = '';
  state.queue = pickRoundWords(realm, WORDS_PER_ROUND);
  state.wordIndex = 0;
  state.lives = MAX_LIVES;
  state.streak = 0;
  state.bestStreak = 0;
  state.correctChars = 0;
  state.totalChars = 0;
  state.wordsCleared = 0;
  state.startTime = performance.now();

  stage.setRealmStyle(realm);
  wordsSys.setAccent(realm.accentHex);
  wordsSys.setLobbyVisible(false);
  pixelPal.setRealm(realm.id);
  pixelPal.setStreak(0);
  audio.setRealmTrack(realm.audioSrc);
  audio.ensureMusicOnGesture();

  spawnNextWord();
  renderHUD();
}

function spawnNextWord() {
  if (state.wordIndex >= state.queue.length) {
    finishRound(true);
    return;
  }
  const text = state.queue[state.wordIndex];
  const speedMult = 1.0 + state.wordIndex * 0.065;
  const w = wordsSys.spawnWord(text, state.realm, speedMult);
  stage.setTargetKey(w.text[0]);
  renderHUD();
}

function finishRound(won) {
  state.mode = 'summary';
  wordsSys.clearActiveWord();
  stage.setTargetKey(null);

  const elapsedMin = Math.max(0.05, (performance.now() - state.startTime) / 60000);
  const wpm = Math.round((state.correctChars / 5) / elapsedMin);
  const acc = state.totalChars > 0 ? Math.round((state.correctChars / state.totalChars) * 100) : 100;

  const pbKey = `kw_pb_${state.realm.id}`;
  const prevPB = Number(localStorage.getItem(pbKey) || 0);
  const newPB = Math.max(prevPB, wpm);
  if (won && wpm > prevPB) localStorage.setItem(pbKey, String(wpm));

  elSumTitle.textContent = won ? `${state.realm.label} CLEARED!` : `${state.realm.label} · TRY AGAIN`;
  elSumWpm.textContent = `${wpm}`;
  elSumAcc.textContent = `${acc}%`;
  elSumStreak.textContent = `${state.bestStreak}×`;
  elSumBest.textContent = `${newPB} WPM`;

  pixelPal.trigger(won ? 'victory' : 'miss', won ? state.realm.comboWord : state.realm.missWord);
  if (won) audio.playWordSlam(12);
  renderHUD();
}

function handleCharacterInput(rawChar) {
  const ch = rawChar === ' ' ? ' ' : rawChar.toUpperCase();
  if (!/^[A-Z0-9 ]$/.test(ch)) return;

  audio.ensureMusicOnGesture();

  // Lobby: diegetic zero-button typed realm selection!
  if (state.mode === 'lobby') {
    if (ch === ' ') return;
    const candidate = state.lobbyBuffer + ch;
    const match = REALMS.find((r) => r.id.startsWith(candidate));
    if (match) {
      state.lobbyBuffer = candidate;
      stage.pressKey(ch, true);
      audio.playKeyThock(false, candidate.length);
      stage.setRealmStyle(match);
      pixelPal.setRealm(match.id);
      pixelPal.trigger('type');
      wordsSys.updateLobbyTyping(state.lobbyBuffer);

      if (match.id === state.lobbyBuffer) {
        audio.playWordSlam(4);
        startRealm(match.id);
      } else {
        stage.setTargetKey(match.id[state.lobbyBuffer.length]);
        renderHUD();
      }
    } else {
      // Allow immediate pivot if user starts typing a different realm's first letter
      const fresh = REALMS.find((r) => r.id.startsWith(ch));
      if (fresh) {
        state.lobbyBuffer = ch;
        stage.pressKey(ch, true);
        audio.playKeyThock(false, 1);
        stage.setRealmStyle(fresh);
        pixelPal.setRealm(fresh.id);
        wordsSys.updateLobbyTyping(state.lobbyBuffer);
        stage.setTargetKey(fresh.id[1] || null);
        renderHUD();
      } else {
        state.lobbyBuffer = '';
        stage.pressKey(ch, false);
        audio.playMiss();
        wordsSys.updateLobbyTyping('');
        stage.setTargetKey(getNextLobbyTargetChar());
        renderHUD();
      }
    }
    return;
  }

  // Summary screen: Enter / R restarts, Esc returns to lobby
  if (state.mode === 'summary') {
    if (ch === ' ') {
      startRealm(state.realm.id);
    }
    return;
  }

  // Active Gameplay
  const w = wordsSys.activeWord;
  if (!w) return;

  const expected = w.text[w.typedIndex];
  state.totalChars++;

  if (ch === expected) {
    state.correctChars++;
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    stage.pressKey(ch, true);
    audio.playKeyThock(ch === ' ', state.streak);
    wordsSys.markTyped(w.typedIndex);
    pixelPal.setStreak(state.streak);
    pixelPal.trigger('type');
    state.camPunchY = -0.055;

    if (w.typedIndex >= w.text.length) {
      // WORD CLEARED — SLAM SHATTER!
      const pos = wordsSys.shatterActiveWord(true);
      stage.triggerSlamBounce(pos);
      audio.playWordSlam(state.streak);
      state.wordsCleared++;
      state.wordIndex++;
      state.camPunchY = -0.18;
      const cheer = state.streak >= 10 ? state.realm.comboWord : state.realm.cheerWord;
      pixelPal.trigger('slam', cheer);
      spawnNextWord();
    } else {
      stage.setTargetKey(w.text[w.typedIndex]);
      renderHUD();
    }
  } else {
    // Typo feedback (tactile shake + sweatdrop Pixel Pal, no harsh buzzer!)
    state.streak = 0;
    stage.pressKey(ch, false);
    audio.playMiss();
    wordsSys.triggerTypoShake();
    pixelPal.setStreak(0);
    pixelPal.trigger('miss', state.realm.missWord);
    state.camShake = 0.16;
    renderHUD();
  }
}

// Keyboard Listener (Every A-Z / 0-9 / Space reserved purely for typing!)
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Tab' || e.code === 'F2') {
    e.preventDefault();
    wireSweep.triggerSweep();
    return;
  }
  if (e.code === 'Escape') {
    e.preventDefault();
    if (state.mode !== 'lobby') enterLobby();
    else {
      state.lobbyBuffer = '';
      wordsSys.updateLobbyTyping('');
      stage.setTargetKey(getNextLobbyTargetChar());
      renderHUD();
    }
    return;
  }
  if (e.code === 'Backspace' && state.mode === 'lobby') {
    e.preventDefault();
    state.lobbyBuffer = state.lobbyBuffer.slice(0, -1);
    wordsSys.updateLobbyTyping(state.lobbyBuffer);
    stage.setTargetKey(getNextLobbyTargetChar());
    renderHUD();
    return;
  }
  if (e.code === 'Enter' && state.mode === 'summary') {
    e.preventDefault();
    startRealm(state.realm.id);
    return;
  }
  if (e.key.length === 1 && /^[a-zA-Z0-9 ]$/.test(e.key)) {
    if (document.activeElement === elMobileInput) return; // handled by input event on mobile!
    e.preventDefault();
    handleCharacterInput(e.key);
  }
});

// Mobile soft-keyboard bridge
elMobileInput.addEventListener('input', () => {
  const v = elMobileInput.value;
  if (v) {
    for (const ch of v) handleCharacterInput(ch);
    elMobileInput.value = '';
  }
});
elMobileKeyBtn.addEventListener('click', () => {
  audio.ensureMusicOnGesture();
  elMobileInput.focus();
});

// Direct 3D Raycast Click/Tap on 3D Keys & 3D Realm Plinths!
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  if (state.mode === 'lobby') {
    const realmHits = raycaster.intersectObjects(wordsSys.lobbyClickables, false);
    if (realmHits.length > 0 && realmHits[0].object.userData.realmId) {
      audio.ensureMusicOnGesture();
      audio.playWordSlam(4);
      startRealm(realmHits[0].object.userData.realmId);
      return;
    }
  }

  const keyHits = raycaster.intersectObjects(stage.clickableMeshes, false);
  if (keyHits.length > 0 && keyHits[0].object.userData.keyLabel) {
    handleCharacterInput(keyHits[0].object.userData.keyLabel);
  }
});

// Summary Buttons & Corner Glass Drawer
document.getElementById('btn-play-again').addEventListener('click', () => startRealm(state.realm.id));
document.getElementById('btn-back-lobby').addEventListener('click', () => enterLobby());

elDrawerToggle.addEventListener('click', () => {
  const open = elDrawer.classList.toggle('is-open');
  elDrawerToggle.setAttribute('aria-expanded', String(open));
});

elBtnSound.addEventListener('click', () => {
  const on = audio.toggleMute();
  elBtnSound.querySelector('span:last-child').textContent = on ? 'ON' : 'OFF';
});

elBtnQuality.addEventListener('click', () => {
  qualityTier = qualityTier === 'ultra' ? 'balanced' : 'ultra';
  localStorage.setItem('bevelez_quality_tier', qualityTier);
  renderer.setPixelRatio(getRecommendedPixelRatio(qualityTier));
  elBtnQuality.querySelector('span:last-child').textContent = qualityTier === 'ultra' ? 'ULTRA' : '60 FPS';
});
elBtnQuality.querySelector('span:last-child').textContent = qualityTier === 'ultra' ? 'ULTRA' : '60 FPS';

elBtnWire.addEventListener('click', () => {
  wireSweep.triggerSweep();
});

elBtnLobby.addEventListener('click', () => {
  enterLobby();
  elDrawer.classList.remove('is-open');
});

window.addEventListener('resize', () => {
  updateCameraForAspect();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose clean debug hooks for verification
window.__KEYWORLDS__ = {
  startRealm,
  enterLobby,
  typeChar: handleCharacterInput,
  getNextChar: () => {
    const w = wordsSys.activeWord;
    return w ? w.text[w.typedIndex] || null : null;
  },
  triggerWireframe: () => wireSweep.triggerSweep(),
  getState: () => ({ mode: state.mode, realm: state.realm.id, wordsCleared: state.wordsCleared, streak: state.streak })
};

// Initial HUD + Main 60 FPS Render Loop
stage.setTargetKey(getNextLobbyTargetChar());
renderHUD();

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;

  // Gently showcase different Pixel Pals every 4.5s while idle in Lobby (when nothing typed yet!)
  if (state.mode === 'lobby' && !state.lobbyBuffer) {
    state.previewTimer += dt;
    if (state.previewTimer > 4.5) {
      state.previewTimer = 0;
      state.previewRealmIdx = (state.previewRealmIdx + 1) % REALMS.length;
      const r = REALMS[state.previewRealmIdx];
      pixelPal.setRealm(r.id);
      stage.setRealmStyle(r);
    }
  }

  pixelPal.update(dt);
  stage.update(dt, elapsed);
  const hitFloor = wordsSys.update(dt, elapsed);

  if (hitFloor && state.mode === 'playing') {
    const pos = wordsSys.shatterActiveWord(false);
    stage.triggerSlamBounce(pos);
    audio.playMiss();
    state.lives--;
    state.streak = 0;
    state.wordIndex++;
    state.camShake = 0.28;
    pixelPal.setStreak(0);
    pixelPal.trigger('miss', state.realm.missWord);
    if (state.lives <= 0) {
      finishRound(false);
    } else {
      spawnNextWord();
    }
  }

  // Smooth over-damped spring camera micro-breath + punch/shake
  state.camPunchY += (0 - state.camPunchY) * Math.min(1, dt * 12);
  state.camShake = Math.max(0, state.camShake - dt * 1.4);
  const sx = state.camShake > 0 ? Math.sin(elapsed * 64) * state.camShake * 0.28 : 0;
  const sy = state.camShake > 0 ? Math.cos(elapsed * 52) * state.camShake * 0.16 : 0;

  camera.position.set(
    baseCamPos.x + Math.sin(elapsed * 0.42) * 0.16 + sx,
    baseCamPos.y + Math.cos(elapsed * 0.35) * 0.06 + state.camPunchY + sy,
    baseCamPos.z
  );
  camera.lookAt(baseCamLook);

  // Sync subtle fog color to cyclorama tint
  scene.background.copy(stage.curCycloColor);
  scene.fog.color.copy(stage.curCycloColor);

  renderer.render(scene, camera);
  wireSweep.update(dt);
  if (wireSweep.active) {
    wireSweep.render();
  }
}

animate();
