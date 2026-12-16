// keyworlds/pixel-pal.js — Strictly 2D 16-Bit Pixel Art Desk Companion Engine (ZERO Voxels!)
// Renders authentic multi-frame 16-bit pixel art sprites on a crisp NearestFilter CRT CanvasTexture.

import * as THREE from 'three';

// Compact 16x16 pixel-art sprite matrices (each character maps to a palette color)
// Strictly 2D pixel art rendered with imageSmoothingEnabled = false and THREE.NearestFilter.
const SPRITES = {
  ZELDA: {
    bgTop: '#162822',
    bgBot: '#0c1814',
    floor: '#244736',
    palette: {
      '.': null,
      'k': '#14171c', // outline
      'g': '#2fa85a', // tunic green
      'G': '#1f7a40', // dark green shadow
      'y': '#f6d254', // golden hair / triforce
      'Y': '#c99422', // deep gold
      's': '#f4cca6', // skin
      'S': '#d49d72', // skin shadow
      'b': '#3b6fe0', // Hylian shield blue
      'c': '#8eeeff', // Master Sword blade cyan
      'w': '#f5f7fa', // bright highlight / tunic collar
      'r': '#d64545', // belt / shield crest
      'n': '#6e4526'  // leather boots / belt
    },
    idle: [
      '......gggg......',
      '....gggggggg....',
      '...ggyyyyyygg...',
      '..ggyyssssyygg..',
      '..gyskswwsksyg..',
      '...yssssssssy...',
      '....yssssssy....',
      '...kggwwwwggk...',
      '..kgggnnnngggk..',
      '..ksggnYYnggsk..',
      '..kbbggggggkck..',
      '..kbrbggggkcck..',
      '..kbbbGggGkcck..',
      '...kkGG..GGkk...',
      '....knn..nnk....',
      '....kkk..kkk....'
    ],
    action: [
      '.............cc.',
      '......gggg..ccc.',
      '....ggggggggcc..',
      '...ggyyyyyyggY..',
      '..ggyyssssyygY..',
      '..gyskswwsksyk..',
      '...yssssssssy...',
      '...kggwwwwggsk..',
      '..kbbgnnnngggk..',
      '..kbrbnYYngggk..',
      '..kbbbggggggk...',
      '...kkGggggGkk...',
      '....kGG..GGk....',
      '...knn....nnk...',
      '...kkk....kkk...',
      '................'
    ]
  },

  FF7: {
    bgTop: '#102426',
    bgBot: '#091316',
    floor: '#1a383a',
    palette: {
      '.': null,
      'k': '#11141a',
      'y': '#ffe169', // spiky blonde hair
      'Y': '#d6a428',
      's': '#f4cfb0',
      'c': '#4cf5d4', // glowing Mako eyes / Materia
      'u': '#2c3556', // SOLDIER indigo uniform
      'U': '#1c2238',
      'm': '#8b95a5', // Buster Sword steel
      'M': '#525b6a', // steel dark edge
      'w': '#e6eef5', // blade gleam
      'n': '#634329', // pauldrons / straps
      'r': '#d96b38'
    },
    idle: [
      '...y..y..y..mw..',
      '..yyyyyyyy.mMw..',
      '.yyyyyyyyymMw...',
      '..yyYssssyMw....',
      '...yskcsksM.....',
      '...yssssssy.....',
      '....kssssk......',
      '..knuuuuuunk....',
      '..kcuuuuuuuk....',
      '..kssunnnusk....',
      '...kkuuuuuuk....',
      '....kUUuuUUk....',
      '....kUU..UUk....',
      '....knn..nnk....',
      '....kkk..kkk....',
      '................'
    ],
    action: [
      '...........www..',
      '...y..y..y.mww..',
      '..yyyyyyyy.mMw..',
      '.yyyyyyyyy.mM...',
      '..yyYssssy.mM...',
      '...yskcsks.k....',
      '...yssssssyk....',
      '..knuuuuuunsk...',
      '..kcuuuuuuukk...',
      '...kkunnnuk.....',
      '....kuuuuuuk....',
      '...kUU....UUk...',
      '...knn....nnk...',
      '...kkk....kkk...',
      '................',
      '................'
    ]
  },

  NIER: {
    bgTop: '#24211c',
    bgBot: '#14120f',
    floor: '#38332b',
    palette: {
      '.': null,
      'k': '#121216',
      'w': '#eae8e2', // silver-white bob hair
      'W': '#b8b4aa',
      's': '#f5dfd0', // pale porcelain skin
      'v': '#1b1d24', // YoRHa visor / gothic dress
      'V': '#353844', // trim
      'g': '#d9c598', // embroidery gold
      'c': '#ffffff', // Virtuous Contract katana white
      'r': '#e85d44', // Pod 042 eye glow
      'p': '#767a84'  // Pod 042 metal
    },
    idle: [
      '.ppp..wwwwww....',
      '.prp.wwwwwwww...',
      '.ppp.wwWwwWww...',
      '....wwvvvvvvww..',
      '....wssssssssw..',
      '....wwssssssww..',
      '.....kwvvvvvk...',
      '....kvvgvvgvvk..',
      '...ksvvvvvvvskc.',
      '...kkvvvvvvvkcc.',
      '....kvvvvvvvkc..',
      '...kvvvggvvvk...',
      '...kVVvvvvVVk...',
      '....kss..ssk....',
      '....kvv..vvk....',
      '....kkk..kkk....'
    ],
    action: [
      '.ppp..........c.',
      '.prp..wwwwww.cc.',
      '.ppp.wwwwwwwwc..',
      '....wwWwwWwwcc..',
      '....wwvvvvvvg...',
      '....wssssssssk..',
      '....kwvvvvvvsk..',
      '...kvvgvvvvvk...',
      '...kvvvvvvvvk...',
      '...kvvvggvvvk...',
      '..kVVvvvvvvVVk..',
      '...kkss..sskk...',
      '...kvv....vvk...',
      '...kkk....kkk...',
      '................',
      '................'
    ]
  },

  MARIO: {
    bgTop: '#162542',
    bgBot: '#0d1629',
    floor: '#2b4728',
    palette: {
      '.': null,
      'k': '#141318',
      'r': '#e83b33', // cap & shirt red
      'R': '#a8221d',
      'b': '#2e6be6', // overalls blue
      'B': '#1d47a1',
      's': '#f6c89f', // skin
      'n': '#693c1e', // hair / mustache / boots
      'y': '#ffd644', // buttons / ? block gold
      'Y': '#c98d1a',
      'w': '#ffffff'  // gloves / M badge
    },
    idle: [
      '.....rrrrrr.....',
      '....rrwrrrrr....',
      '...rrrrrrrrrr...',
      '...nnnsssnk.....',
      '..nsnsssskss....',
      '..nsnnssssnnn...',
      '...nnsssssss....',
      '...krrbbbbrrk...',
      '..krrrbyybrrrk..',
      '..kwwrbbbbrwwk..',
      '...kkbbbbbbkk...',
      '....kbbBBbbk....',
      '...kbbb..bbbk...',
      '...knnn..nnnk...',
      '..knnnn..nnnnk..',
      '..kkkk....kkkk..'
    ],
    action: [
      '..yyyyy.........',
      '..yYwYy...w.....',
      '..yyyyy..rrw....',
      '....rrrrrrrk....',
      '...rrrrrrrrr....',
      '...nnnsssnk.....',
      '..nsnsssskss....',
      '...nnssssnnn....',
      '..krrrbyybrrk...',
      '..kwwrbbbbrrk...',
      '...kkbbbbbbk....',
      '...kbbBBbbk.....',
      '..knnn..nnnk....',
      '..kkkk..kkkk....',
      '................',
      '................'
    ]
  },

  GTA: {
    bgTop: '#331538',
    bgBot: '#180c24',
    floor: '#2b1d3d',
    palette: {
      '.': null,
      'k': '#120d1a',
      'm': '#ff4fa3', // Vice neon magenta
      'c': '#2ce6d6', // Miami teal shirt
      'C': '#179994',
      'o': '#ff944d', // sunset coral
      'y': '#ffd84d', // 5 wanted stars gold
      's': '#e8b38a', // sun-tanned skin
      'h': '#3a241b', // hair
      'g': '#101420', // retro aviators
      'w': '#f8f8ff'  // lens glint / jacket
    },
    idle: [
      '..y..y..y..y..y.',
      '................',
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '....hssssssh....',
      '....sgwggwgs....',
      '....hssssssh....',
      '.....kssssk.....',
      '...kmccccccmk...',
      '..kmmcoCCocmmk..',
      '..ksmccccccmsk..',
      '...kkcccccckk...',
      '....kggggggk....',
      '....kgg..ggk....',
      '....kww..wwk....',
      '....kkk..kkk....'
    ],
    action: [
      '.y..y..y..y..y..',
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '....hssssssh....',
      '....sgwggwgs....',
      '....hssssssh....',
      '...kmccccccmk...',
      '..ksmoCCCComsk..',
      '..kkmmccccmmkk..',
      '....kcccccck....',
      '....kggggggk....',
      '...kgg....ggk...',
      '...kww....wwk...',
      '...kkk....kkk...',
      '................',
      '................'
    ]
  },

  DESTINY: {
    bgTop: '#131b30',
    bgBot: '#090d1a',
    floor: '#1f2842',
    palette: {
      '.': null,
      'k': '#0f131f',
      'w': '#e8eef8', // Guardian armor white
      'W': '#9aa8c4', // armor shadow
      'c': '#5ceeff', // Ghost / visor cyan Light
      'C': '#2898d4',
      'g': '#f4b844', // Solar gold accents
      'v': '#8b5cf6', // Void cloak purple
      'V': '#5230a8',
      'd': '#252c40'  // under-armor
    },
    idle: [
      '..c....wwww.....',
      '.cwc..wwwwww....',
      '..c..wwccccww...',
      '.....wWccccWw...',
      '.....kwwwwwwk...',
      '....kvvggggvvk..',
      '...kvvwwwwwwvvk.',
      '...kdvwwggwwvdk.',
      '...kVvvwwwwvvVk.',
      '...kVVvddddvVVk.',
      '...kVV.kddk.VVk.',
      '....kk.kWWk.kk..',
      '.......kWWk.....',
      '......kdd.dk....',
      '......kkk.kk....',
      '................'
    ],
    action: [
      '.wcw............',
      'wcccw..wwww.....',
      '.wcw..wwwwww....',
      '.....wwccccww...',
      '.....wWccccWw...',
      '....kvvggggvvk..',
      '..gkvvwwwwwwvvkg',
      '..gkdvwwggwwvdkg',
      '...kVvvwwwwvvVk.',
      '...kVVvddddvVVk.',
      '....kk.kWWk.kk..',
      '......kWW.Wk....',
      '.....kdd...dk...',
      '.....kkk...kk...',
      '................',
      '................'
    ]
  }
};

export class PixelPalScreen {
  constructor() {
    // Low-res 96x72 logical pixel screen scaled cleanly via NearestFilter for authentic 16-bit look!
    this.w = 96;
    this.h = 72;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;

    this.realmId = 'ZELDA';
    this.state = 'idle'; // idle | type | slam | combo | miss | victory
    this.stateTimer = 0;
    this.clock = 0;
    this.bounceOffset = 0;
    this.streak = 0;
    this.bubbleText = '';
    this.bubbleTimer = 0;
    this.particles = [];
    this._dirtyAccum = 0;

    this.render();
  }

  setRealm(realmId) {
    if (SPRITES[realmId]) {
      this.realmId = realmId;
      this.particles = [];
      this.trigger('slam', 'READY!');
    }
  }

  trigger(kind, text = '') {
    this.state = kind;
    this.stateTimer = kind === 'slam' ? 0.55 : kind === 'miss' ? 0.42 : kind === 'victory' ? 1.8 : 0.16;
    if (text) {
      this.bubbleText = text;
      this.bubbleTimer = kind === 'victory' ? 2.2 : 0.85;
    }
    if (kind === 'slam' || kind === 'victory') {
      const sp = SPRITES[this.realmId];
      const colors = [sp.palette.y || '#ffd84d', sp.palette.c || '#68f0df', '#ffffff'];
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
        const spd = 18 + Math.random() * 28;
        this.particles.push({
          x: 48,
          y: 36,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          life: 0.45 + Math.random() * 0.35,
          color: colors[i % colors.length]
        });
      }
    } else if (kind === 'type') {
      this.particles.push({
        x: 48 + (Math.random() - 0.5) * 20,
        y: 52,
        vx: (Math.random() - 0.5) * 18,
        vy: -22 - Math.random() * 14,
        life: 0.28,
        color: '#fff2b0'
      });
    }
    this.render();
  }

  setStreak(streak) {
    this.streak = streak;
  }

  update(dt) {
    this.clock += dt;
    if (this.stateTimer > 0) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = this.streak >= 10 ? 'combo' : 'idle';
      }
    }
    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 65 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Crisp 15 FPS authentic 16-bit sprite cadence (saves GPU texture uploads too!)
    this._dirtyAccum += dt;
    if (this._dirtyAccum >= 1 / 15) {
      this._dirtyAccum = 0;
      this.render();
    }
  }

  render() {
    const ctx = this.ctx;
    const sp = SPRITES[this.realmId] || SPRITES.ZELDA;
    const w = this.w;
    const h = this.h;

    // 1. Crisp 2-band 16-bit sky / backdrop + subtle twinkling pixel stars
    ctx.fillStyle = sp.bgTop;
    ctx.fillRect(0, 0, w, 44);
    ctx.fillStyle = sp.bgBot;
    ctx.fillRect(0, 44, w, 14);
    ctx.fillStyle = sp.floor;
    ctx.fillRect(0, 58, w, h - 58);

    // Checkerboard 16-bit tile highlight along horizon floor
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 0; x < w; x += 8) {
      ctx.fillRect(x, 58, 4, 2);
      ctx.fillRect(x + 4, 62, 4, 2);
    }

    // Ambient twinkling pixels
    for (let i = 0; i < 10; i++) {
      const px = (i * 19 + 7) % (w - 8) + 4;
      const py = (i * 11 + 5) % 34 + 6;
      const blink = Math.floor(this.clock * 3 + i) % 3 === 0;
      ctx.fillStyle = blink ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(px, py, 1, 1);
    }

    // Combo Super-Aura behind Pixel Pal when streak >= 10
    if (this.streak >= 10 || this.state === 'victory') {
      const pulse = Math.floor(this.clock * 10) % 2 === 0;
      ctx.fillStyle = pulse ? 'rgba(255, 214, 92, 0.24)' : 'rgba(104, 240, 223, 0.18)';
      ctx.fillRect(28, 18, 40, 40);
      ctx.fillStyle = pulse ? 'rgba(255, 232, 140, 0.35)' : 'rgba(104, 240, 223, 0.28)';
      ctx.fillRect(34, 22, 28, 34);
    }

    // 2. Grounded 2D pixel contact shadow under Pixel Pal
    const useAction = this.state === 'slam' || this.state === 'victory' || (this.state === 'combo' && Math.floor(this.clock * 6) % 2 === 0);
    let jumpY = 0;
    let shakeX = 0;
    if (this.state === 'slam' || this.state === 'victory') {
      jumpY = -Math.round(Math.abs(Math.sin(this.clock * 14)) * 7);
    } else if (this.state === 'type') {
      jumpY = -3;
    } else if (this.state === 'miss') {
      shakeX = Math.floor(this.clock * 32) % 2 === 0 ? -2 : 2;
    } else {
      jumpY = Math.floor(this.clock * 2.6) % 2 === 0 ? 0 : -1;
    }

    const shadowW = jumpY < -3 ? 20 : 28;
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(Math.round(48 - shadowW / 2) + shakeX, 59, shadowW, 4);

    // 3. Draw 16x16 Pixel Pal scaled 2x (32x32 crisp logical pixels!)
    const grid = useAction ? sp.action : sp.idle;
    const scale = 2;
    const ox = Math.round(48 - 16) + shakeX;
    const oy = 29 + jumpY;

    for (let r = 0; r < 16; r++) {
      const row = grid[r];
      for (let c = 0; c < 16; c++) {
        const ch = row[c];
        const col = sp.palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(ox + c * scale, oy + r * scale, scale, scale);
      }
    }

    // Miss sweatdrop pixel glyph
    if (this.state === 'miss') {
      ctx.fillStyle = '#68e8ff';
      ctx.fillRect(ox + 32, oy + 4, 2, 4);
      ctx.fillRect(ox + 31, oy + 6, 4, 3);
    }

    // 4. Crisp 2D pixel particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }

    // 5. Crisp top-left status & floating pixel speech tag
    ctx.font = 'bold 7px monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillText(this.realmId, 4, 4);

    if (this.streak >= 3) {
      const sTxt = `${this.streak}x`;
      ctx.fillStyle = this.streak >= 10 ? '#ffd84d' : '#68f0df';
      ctx.fillText(sTxt, w - sTxt.length * 5 - 4, 4);
    }

    if (this.bubbleTimer > 0 && this.bubbleText) {
      const bw = Math.min(w - 8, this.bubbleText.length * 5 + 8);
      const bx = Math.round((w - bw) / 2);
      const by = 13;
      ctx.fillStyle = '#0e1118';
      ctx.fillRect(bx, by, bw, 11);
      ctx.fillStyle = this.state === 'miss' ? '#ff6b6b' : '#ffd84d';
      ctx.fillRect(bx, by, bw, 1);
      ctx.fillRect(bx, by + 10, bw, 1);
      ctx.fillRect(bx, by, 1, 11);
      ctx.fillRect(bx + bw - 1, by, 1, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.bubbleText, bx + 4, by + 2);
    }

    // 6. Subtle CRT phosphor scanline sheen (every 2px)
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 2) {
      ctx.fillRect(0, y, w, 1);
    }

    this.texture.needsUpdate = true;
  }
}
