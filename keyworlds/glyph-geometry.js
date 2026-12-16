// keyworlds/glyph-geometry.js — Chunky Architectural Extruded 3D Typography (Zero External Font Fetches!)
// Compiles crisp beveled Three.js ExtrudeGeometry meshes for A-Z, 0-9, and symbols from clean 5x7 block-stroke paths.

import * as THREE from 'three';

// 5x7 bold geometric architectural letter bitmaps -> merged clean extruded 3D solid blocks with smooth chamfers!
const BITMAPS = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10111','10001','10001','01111'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '-': ['00000','00000','00000','11111','00000','00000','00000']
};

const glyphCache = new Map();

// Build a clean beveled chunky 3D solid tile per letter — crisp extruded letter standing proud on a sleek sculpted architectural plinth or pure sculpted bold 3D strokes!
export function getGlyphGeometry(char) {
  const ch = char.toUpperCase();
  if (glyphCache.has(ch)) return glyphCache.get(ch);

  const map = BITMAPS[ch];
  if (!map) return null;

  // Merge horizontal runs per row into clean crisp rounded boxes, then bake into one BufferGeometry!
  const cell = 0.145;
  const depth = 0.24;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOffset = 0;

  // Helper to append a beveled ExtrudeGeometry rect
  const addBar = (x0, y0, bw, bh) => {
    const r = 0.022;
    const s = new THREE.Shape();
    s.moveTo(x0 + r, y0);
    s.lineTo(x0 + bw - r, y0);
    s.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + r);
    s.lineTo(x0 + bw, y0 + bh - r);
    s.quadraticCurveTo(x0 + bw, y0 + bh, x0 + bw - r, y0 + bh);
    s.lineTo(x0 + r, y0 + bh);
    s.quadraticCurveTo(x0, y0 + bh, x0, y0 + bh - r);
    s.lineTo(x0, y0 + r);
    s.quadraticCurveTo(x0, y0, x0 + r, y0);

    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.016,
      bevelSegments: 2,
      curveSegments: 3
    });
    g.translate(0, 0, -depth / 2);

    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) indices.push(g.index.getX(i) + vOffset);
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i + vOffset);
    }
    vOffset += pos.count;
    g.dispose();
  };

  const totalW = 5 * cell;
  const totalH = 7 * cell;

  // Extract contiguous horizontal runs for clean crisp architectural bars
  for (let row = 0; row < 7; row++) {
    let c = 0;
    while (c < 5) {
      if (map[row][c] === '1') {
        const start = c;
        while (c < 5 && map[row][c] === '1') c++;
        const len = c - start;
        const x0 = start * cell - totalW / 2;
        const y0 = (6 - row) * cell - totalH / 2;
        // Slight vertical overlap (+0.008) merges stacked strokes solidly with zero hairline cracks
        addBar(x0, y0 - 0.004, len * cell, cell + 0.008);
      } else {
        c++;
      }
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  merged.computeBoundingBox();

  glyphCache.set(ch, merged);
  return merged;
}
