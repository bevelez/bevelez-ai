// Hear Everything — Uncaged Full-Bleed 1-to-1 Eclipse-Horizon Waveform (Canvas2D, 60 FPS)
const BW = 420, BH = 210, LG = [0.58, 0.76, 1.0], M = Math;
const CFG = [
  [1.85, 3.60, 0.78, -0.52, 0.4, 0.44, 0.17, 0.215],
  [2.70, 4.90, -1.16, 0.86, 2.1, 0.57, 0.17, 0.175],
  [2.15, 3.30, 0.96, -0.68, 4.0, 0.50, 0.13, 0.260],
];
const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export class EclipseHorizonStage {
  constructor(canvas, initialPalette, cb = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cb = cb;
    this.eL = this.eM = this.eH = this.eT = this.W = this.H = 0;
    this.on = false;
    this.pulse = 0;
    this.vis = true;
    this.dr = null;
    this.t0 = performance.now() * 1e-3;

    this.cR = rgb(initialPalette.rim);
    this.cM = rgb(initialPalette.mist);
    this.tR = [...this.cR];
    this.tM = [...this.cM];

    const o = document.createElement('canvas');
    o.width = BW;
    o.height = BH;
    this.off = o;
    this.octx = o.getContext('2d');
    this.img = this.octx.createImageData(BW, BH);
    this.px = this.img.data;
    this.u32 = new Uint32Array(this.px.buffer);

    this.win = new Float32Array(BW);
    this.vig = new Float32Array(BW);
    this.yA = [0, 1, 2].map(() => new Float32Array(BW));
    this.iN = [0, 1, 2].map(() => new Float32Array(BW));
    for (let x = 0; x < BW; x++) {
      const s = M.max(M.sin((M.PI * x) / (BW - 1)), 0);
      this.win[x] = s ** 1.65;
      this.vig[x] = 0.68 + 0.32 * s ** 0.75;
    }
    this._rsz();
    this._bind();
    this._loop();
  }

  _rsz() {
    const r = this.c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const d = M.min(window.devicePixelRatio || 1, 1.5);
    this.W = M.round(r.width);
    this.H = M.round(r.height);
    this.c.width = M.round(this.W * d);
    this.c.height = M.round(this.H * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  _bind() {
    new ResizeObserver(() => this._rsz()).observe(this.c);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (e) => { this.vis = e[0]?.isIntersecting ?? true; },
        { threshold: 0.02 }
      ).observe(this.c);
    }
    const on = (t, ev, fn) => t.addEventListener(ev, fn, { passive: true });
    on(this.c, 'pointerdown', (e) => {
      this.dr = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    });
    on(window, 'pointerup', (e) => {
      const d = this.dr;
      if (!d || e.pointerId !== d.id) return;
      this.dr = null;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      if (M.abs(dx) > 48 && M.abs(dx) > M.abs(dy) * 1.4) {
        this.cb.onSwipe?.(dx < 0 ? 1 : -1);
      } else if (M.abs(dx) <= 7 && M.abs(dy) <= 7) {
        this.cb.onTap?.();
      }
    });
    on(window, 'pointercancel', () => { this.dr = null; });
  }

  setPalette(palette, gentlePulse = true) {
    this.tR = rgb(palette.rim);
    this.tM = rgb(palette.mist);
    if (gentlePulse) this.pulse = 0.55;
  }

  setPlaying(p) {
    this.on = Boolean(p);
  }

  updateAudioData(_bins, lo = 0, mi = 0, hi = 0) {
    this.eL += (lo - this.eL) * (lo > this.eL ? 0.28 : 0.14);
    this.eM += (mi - this.eM) * (mi > this.eM ? 0.28 : 0.14);
    this.eH += (hi - this.eH) * (hi > this.eH ? 0.28 : 0.14);
    this.eT = this.eL * 0.42 + this.eM * 0.43 + this.eH * 0.15;
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    if (!this.vis || !this.W || !this.H) return;
    const t = performance.now() * 1e-3 - this.t0;
    for (let c = 0; c < 3; c++) {
      this.cR[c] += (this.tR[c] - this.cR[c]) * 0.06;
      this.cM[c] += (this.tM[c] - this.cM[c]) * 0.06;
    }
    this.pulse = this.pulse < 0.005 ? 0 : this.pulse * 0.90;
    this._renderEclipse(t);
    this._blitCrispRim();
  }

  _renderEclipse(t) {
    const b32 = 0xff000000;
    this.u32.fill(b32);
    const idle = this.on ? 0 : 0.68 + 0.15 * M.sin(t * 0.82);
    const sp = 1 - this.pulse * 0.42;
    const ac = M.max(this.on ? M.min(1, this.eT * 2.25) : 0, idle) * sp;
    const mx = M.min(1, ac * 2.3 + (this.on ? 0.14 : 0.80));
    const fl = [56, 66, 84];
    const rC = [0, 1, 2].map((i) => fl[i] + (this.cR[i] - fl[i]) * mx);
    const mC = [0, 1, 2].map((i) => fl[i] * 0.52 + (this.cM[i] - fl[i] * 0.52) * mx);
    const y0 = 0.68 * BH;
    const bd = [
      (this.on ? this.eL * 1.54 : idle * 0.96) * sp,
      (this.on ? this.eH * 1.44 + this.eM * 0.44 : idle * 0.80) * sp,
      (this.on ? this.eM * 1.64 + this.eL * 0.25 : idle * 1.16) * sp,
    ];
    const sH = (ac < 0.55 ? 0.028 + (ac / 0.55) * 0.042 : 0.070 - M.min(1, (ac - 0.55) / 0.45) * 0.020) * BH;
    const iH = 1 / M.max(2.5, sH);
    const iR = 1 / 1.5;

    let mY = 0;
    for (let k = 0; k < 3; k++) {
      const [f1, f2, s1, s2, p0, bc, bw, ah] = CFG[k];
      const yA = this.yA[k];
      const iN = this.iN[k];
      const amp = bd[k] * BH * ah;
      const w1 = f1 * 6.2832;
      const w2 = f2 * 6.2832;
      const p1 = t * s1 + p0;
      const p2 = t * s2 + p0 * 1.7;
      const sm = 0.42 + 0.22 * M.sin(t * 1.35 + k * 1.9);
      for (let x = 0; x < BW; x++) {
        const u = x / (BW - 1);
        const du = (u - bc) / bw;
        const yv = y0 - this.win[x] * amp * ((0.6 * M.sin(u * w1 + p1) + 0.4 * M.sin(u * w2 + p2)) * 0.76 + M.exp(-du * du) * sm * 0.72);
        yA[x] = yv;
        if (yv > mY) mY = yv;
      }
      for (let x = 0; x < BW; x++) {
        const dy = yA[M.min(BW - 1, x + 1)] - yA[M.max(0, x - 1)];
        iN[x] = 1 / M.sqrt(1 + 0.25 * dy * dy);
      }
    }

    const [r0, r1, r2] = rC;
    const d0 = mC[0] - r0;
    const d1 = mC[1] - r1;
    const d2 = mC[2] - r2;
    const px = this.px;
    const span = M.ceil(sH * 4);
    const cB = M.min(BH - 1, M.ceil(mY) + 3);
    const hK = 0.34 * M.min(1, ac + 0.20);

    for (let k = 0; k < 3; k++) {
      const yA = this.yA[k];
      const iN = this.iN[k];
      const g = LG[k];
      const mB = (0.40 + 0.64 * M.min(1, ac * 1.5)) * g;
      const rB = (0.52 + 0.56 * M.min(1, ac * 1.3)) * g;
      for (let x = 0; x < BW; x++) {
        const yk = yA[x];
        const iv = iN[x];
        const v = this.vig[x];
        const yT = M.max(0, M.floor(yk) - span);
        const yE = M.min(BH - 1, M.ceil(yk) + 2);
        for (let y = yT; y <= yE; y++) {
          const dU = yk - y;
          const i = (y * BW + x) << 2;
          if (dU > -0.75) {
            const dp = dU > 0 ? dU * iv : 0;
            const a = M.min(0.95, (M.exp(-0.5 * dp * dp * iR * iR) * rB + M.exp(-dp * iH) * 0.58 * mB) * v) * cl((dU + 0.75) / 1.5);
            if (a > 0.003) {
              const sh = M.min(1, dp * iH * 0.85);
              const ia = 1 - a;
              let sr = r0 + d0 * sh;
              let sg = r1 + d1 * sh;
              let sb = r2 + d2 * sh;
              if (k === 2 && hK > 0) {
                const ht = M.exp(-0.5 * dp * dp * iR * iR * 1.4) * hK;
                sr += (255 - sr) * ht;
                sg += (255 - sg) * ht;
                sb += (255 - sb) * ht;
              }
              px[i] = sr * a + px[i] * ia;
              px[i + 1] = sg * a + px[i + 1] * ia;
              px[i + 2] = sb * a + px[i + 2] * ia;
            }
          }
          if (dU < -0.05) {
            const oc = cl((-dU - 0.05) / 1.25);
            const kp = 1 - oc;
            px[i] *= kp;
            px[i + 1] *= kp;
            px[i + 2] *= kp;
          }
        }
        for (let y = yE + 1; y <= cB; y++) {
          if (y >= 0) this.u32[y * BW + x] = b32;
        }
      }
    }
    this.octx.putImageData(this.img, 0, 0);
  }

  _blitCrispRim() {
    const cx = this.ctx;
    const W = this.W;
    const H = this.H;
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(this.off, 0, 0, W, H);
    const [r, g, b] = this.cR.map(M.round);
    const sx = W / (BW - 1);
    const sy = H / BH;
    const c = `${r},${g},${b}`;
    const yF = this.yA[2];
    const rg = cx.createLinearGradient(0, 0, W, 0);
    rg.addColorStop(0, `rgba(${c},.12)`);
    rg.addColorStop(0.5, `rgba(${M.min(255, r + 55)},${M.min(255, g + 55)},${M.min(255, b + 55)},.78)`);
    rg.addColorStop(1, `rgba(${c},.12)`);
    cx.beginPath();
    cx.moveTo(0, yF[0] * sy);
    for (let x = 2; x < BW - 2; x += 2) {
      cx.quadraticCurveTo(x * sx, yF[x] * sy, (x + 1) * sx, (yF[x] + yF[x + 2]) * 0.5 * sy);
    }
    cx.lineTo(W, yF[BW - 1] * sy);
    cx.strokeStyle = rg;
    cx.lineWidth = 1.4;
    cx.stroke();
  }
}
