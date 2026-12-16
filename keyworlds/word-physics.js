// keyworlds/word-physics.js — Chunky Extruded 3D Kinetic Words, Diegetic Realm Tiles, Cel Dust Puffs (SLAM) & Shatter Shards

import * as THREE from 'three';
import { getGlyphGeometry } from './glyph-geometry.js';

export class WordPhysicsSystem {
  constructor(scene) {
    this.scene = scene;
    this.activeWord = null;
    this.lobbyGroup = new THREE.Group();
    this.scene.add(this.lobbyGroup);
    this.lobbyTiles = [];
    this.lobbyClickables = [];

    this.shards = [];
    this.dustPuffs = [];
    this.accentColor = new THREE.Color('#e0533c');

    // Shared cel dust sphere & shard cube geometries
    this._puffGeo = new THREE.IcosahedronGeometry(0.28, 1);
    this._shardGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  }

  setAccent(hex) {
    this.accentColor.set(hex);
  }

  // Build diegetic 3D Lobby Title + 6 Clickable/Typeable Chunky 3D Realm Cards right on the studio desk!
  buildLobby(realms) {
    this.clearLobby();
    this.lobbyTiles = [];
    this.lobbyClickables = [];

    // Sculpted 3D Title "KEYWORLDS" framed cleanly below top margin
    const titleGroup = this._create3DWordMesh('KEYWORLDS', 0.56, 0x23242a, 0xd98a1e);
    titleGroup.position.set(0.65, 4.45, -2.55);
    this.lobbyGroup.add(titleGroup);

    // 2 rows x 3 cols of tactile 3D realm plinths right above the keyboard
    const positions = [
      [-2.3, 3.05, -1.65], [0.75, 3.05, -1.65], [3.8, 3.05, -1.65],
      [-2.3, 1.55, -0.75], [0.75, 1.55, -0.75], [3.8, 1.55, -0.75]
    ];

    realms.forEach((realm, idx) => {
      const [px, py, pz] = positions[idx];
      const tileGroup = new THREE.Group();
      tileGroup.position.set(px, py, pz);
      this.lobbyGroup.add(tileGroup);

      // Matte architectural travertine slab with colored accent edge strip
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0xf4efe6,
        roughness: 0.78,
        metalness: 0.05
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.72, 1.02, 0.24), slabMat);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.userData = { realmId: realm.id };
      tileGroup.add(slab);
      this.lobbyClickables.push(slab);

      // Vibrant top accent stripe per game realm
      const stripMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(realm.accentHex),
        emissive: new THREE.Color(realm.accentHex),
        emissiveIntensity: 0.25,
        roughness: 0.35
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.085, 0.26), stripMat);
      strip.position.y = 0.48;
      tileGroup.add(strip);

      // Real chunky 3D extruded letters on the front face of the plinth!
      const letterScale = realm.label.length >= 7 ? 0.34 : 0.40;
      const letters = [];
      const spacing = 0.86 * letterScale;
      const totalW = (realm.label.length - 1) * spacing;
      for (let i = 0; i < realm.label.length; i++) {
        const ch = realm.label[i];
        const geo = getGlyphGeometry(ch);
        if (!geo) continue;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x24252b,
          roughness: 0.56,
          metalness: 0.14,
          emissive: new THREE.Color(realm.accentHex),
          emissiveIntensity: 0.0
        });
        const m = new THREE.Mesh(geo, mat);
        m.scale.setScalar(letterScale);
        m.position.set(i * spacing - totalW / 2, -0.04, 0.14);
        m.castShadow = true;
        m.userData = { realmId: realm.id };
        tileGroup.add(m);
        this.lobbyClickables.push(m);
        letters.push({ char: ch, mesh: m, mat });
      }

      this.lobbyTiles.push({
        realm,
        group: tileGroup,
        baseY: py,
        slabMat,
        stripMat,
        letters,
        phase: idx * 0.9
      });
    });
  }

  updateLobbyTyping(prefix) {
    const p = (prefix || '').toUpperCase();
    let bestRealm = null;
    for (const tile of this.lobbyTiles) {
      const id = tile.realm.id;
      const matches = p.length > 0 && id.startsWith(p);
      if (matches && !bestRealm) bestRealm = tile.realm;

      tile.slabMat.color.set(matches ? '#fff8ec' : '#f4efe6');
      tile.stripMat.emissiveIntensity = matches ? 0.85 : 0.22;
      tile.letters.forEach((lt, idx) => {
        const lit = matches && idx < p.length;
        lt.mat.color.set(lit ? tile.realm.accentHex : '#24252b');
        lt.mat.emissiveIntensity = lit ? 0.72 : 0.0;
        lt.mesh.position.z = lit ? 0.22 : 0.14;
      });
    }
    return bestRealm;
  }

  setLobbyVisible(visible) {
    this.lobbyGroup.visible = visible;
  }

  clearLobby() {
    while (this.lobbyGroup.children.length > 0) {
      this.lobbyGroup.remove(this.lobbyGroup.children[0]);
    }
  }

  _create3DWordMesh(text, scale, baseColorHex, accentHex) {
    const group = new THREE.Group();
    const chars = text.toUpperCase().split('');
    const spacing = 0.90 * scale;
    const spaceW = 0.62 * scale;

    // Precompute total width
    let totalW = 0;
    const widths = chars.map((ch) => (ch === ' ' ? spaceW : spacing));
    widths.forEach((w) => { totalW += w; });
    totalW -= spacing * 0.25;

    let curX = -totalW / 2;
    chars.forEach((ch, idx) => {
      if (ch === ' ') {
        curX += spaceW;
        return;
      }
      const geo = getGlyphGeometry(ch);
      if (geo) {
        const mat = new THREE.MeshStandardMaterial({
          color: baseColorHex,
          roughness: 0.48,
          metalness: 0.14,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.0
        });
        const m = new THREE.Mesh(geo, mat);
        m.scale.setScalar(scale);
        m.position.set(curX + spacing * 0.42, 0, 0);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      }
      curX += spacing;
    });
    return group;
  }

  spawnWord(text, realm, speedMultiplier = 1.0) {
    this.clearActiveWord();
    const upper = text.toUpperCase();
    const group = new THREE.Group();
    const scale = upper.length > 13 ? 0.56 : upper.length > 9 ? 0.68 : 0.80;
    const spacing = 0.90 * scale;
    const spaceW = 0.60 * scale;

    const chars = upper.split('');
    let totalW = 0;
    chars.forEach((c) => { totalW += c === ' ' ? spaceW : spacing; });
    totalW -= spacing * 0.2;

    const letterEntries = [];
    let curX = -totalW / 2;
    chars.forEach((ch, idx) => {
      if (ch === ' ') {
        // Subtle glowing spacebar indicator pip between words!
        const pipMat = new THREE.MeshStandardMaterial({
          color: 0xa69f92,
          roughness: 0.5,
          emissive: new THREE.Color(realm.accentHex),
          emissiveIntensity: 0
        });
        const pip = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.12 * scale, 0.16 * scale), pipMat);
        pip.position.set(curX + spaceW * 0.45, -0.38 * scale, 0);
        group.add(pip);
        letterEntries.push({ char: ' ', mesh: pip, mat: pipMat, baseY: -0.38 * scale, pop: 0 });
        curX += spaceW;
      } else {
        const geo = getGlyphGeometry(ch);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x24262d,
          roughness: 0.46,
          metalness: 0.16,
          emissive: new THREE.Color(realm.accentHex),
          emissiveIntensity: 0.0
        });
        const m = new THREE.Mesh(geo, mat);
        m.scale.setScalar(scale);
        m.position.set(curX + spacing * 0.42, 0, 0);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        letterEntries.push({ char: ch, mesh: m, mat, baseY: 0, pop: 0 });
        curX += spacing;
      }
    });

    // Subtle matte-terracotta landing shadow bar beneath word so height-above-danger feels physical!
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x241d15,
      transparent: true,
      opacity: 0.26,
      depthWrite: false
    });
    const groundShadow = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(2.2, totalW + 0.8), 0.72), shadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.set(0.75, 0.045, -0.85);
    this.scene.add(groundShadow);

    // Spawn cleanly in the upper sunlit sweet spot BELOW the top HUD pill & drop gracefully!
    group.position.set(0.75, 4.45, -0.85);
    this.scene.add(group);

    this.activeWord = {
      text: upper,
      realm,
      group,
      groundShadow,
      shadowMat,
      letters: letterEntries,
      typedIndex: 0,
      y: 4.45,
      fallSpeed: (0.34 + realm.speedBase * 0.32) * speedMultiplier,
      dangerY: 0.92,
      shakeTime: 0,
      scaleBounce: 1.18,
      age: 0
    };

    // Entrance cel puff!
    this.spawnDustPuffs(new THREE.Vector3(0.75, 4.35, -0.85), 5, 0.72);
    return this.activeWord;
  }

  markTyped(index) {
    if (!this.activeWord) return;
    const entry = this.activeWord.letters[index];
    if (!entry) return;
    entry.mat.color.set(this.activeWord.realm.accentHex);
    entry.mat.emissive.set(this.activeWord.realm.accentGlow);
    entry.mat.emissiveIntensity = 0.58;
    entry.pop = 1.0;
    this.activeWord.typedIndex = index + 1;
    // Slight upward kinetic buoyancy lift per correct keystroke (capped below HUD pill!)
    this.activeWord.y = Math.min(4.55, this.activeWord.y + 0.08);
  }

  triggerTypoShake() {
    if (!this.activeWord) return;
    this.activeWord.shakeTime = 0.28;
  }

  shatterActiveWord(isSuccess = true) {
    if (!this.activeWord) return new THREE.Vector3(0.75, 2.5, -0.85);
    const w = this.activeWord;
    const center = new THREE.Vector3();
    w.group.getWorldPosition(center);

    // Burst every letter into tumbling 3D architectural shards + cel dust SLAM cloud!
    const shardColor = isSuccess ? new THREE.Color(w.realm.accentHex) : new THREE.Color('#d93b44');
    const secColor = isSuccess ? new THREE.Color(w.realm.accentGlow) : new THREE.Color('#2b2426');

    w.letters.forEach((lt, idx) => {
      const lp = new THREE.Vector3();
      lt.mesh.getWorldPosition(lp);
      const count = isSuccess ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const mat = new THREE.MeshStandardMaterial({
          color: k === 0 ? shardColor : (k === 1 ? secColor : 0x262830),
          roughness: 0.42,
          metalness: 0.16,
          emissive: isSuccess ? shardColor : new THREE.Color(0x000000),
          emissiveIntensity: isSuccess ? 0.35 : 0
        });
        const shard = new THREE.Mesh(this._shardGeo, mat);
        const s = 0.75 + Math.random() * 0.95;
        shard.scale.set(s, s * 0.85, s * 1.1);
        shard.position.copy(lp).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.2));
        shard.castShadow = true;
        this.scene.add(shard);
        this.shards.push({
          mesh: shard,
          mat,
          vx: (lp.x - center.x) * 1.6 + (Math.random() - 0.5) * 5.2,
          vy: 3.2 + Math.random() * 4.4,
          vz: 0.8 + (Math.random() - 0.5) * 3.8,
          rx: (Math.random() - 0.5) * 12,
          ry: (Math.random() - 0.5) * 12,
          rz: (Math.random() - 0.5) * 12,
          age: 0,
          maxAge: 1.45 + Math.random() * 0.5
        });
      }
    });

    this.spawnDustPuffs(center, isSuccess ? 14 : 10, isSuccess ? 1.25 : 0.95, isSuccess ? 0xfaf6ee : 0xff7070);
    this.clearActiveWord();
    return center;
  }

  spawnDustPuffs(origin, count = 10, scale = 1.0, hexColor = 0xfaf6ee) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const mat = new THREE.MeshStandardMaterial({
        color: hexColor,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.88
      });
      const puff = new THREE.Mesh(this._puffGeo, mat);
      puff.position.copy(origin).add(new THREE.Vector3(Math.cos(ang) * 0.35, (Math.random() - 0.3) * 0.25, Math.sin(ang) * 0.25));
      const s0 = (0.35 + Math.random() * 0.5) * scale;
      puff.scale.setScalar(s0);
      this.scene.add(puff);
      this.dustPuffs.push({
        mesh: puff,
        mat,
        vx: Math.cos(ang) * (2.0 + Math.random() * 2.2),
        vy: 0.6 + Math.random() * 1.4,
        vz: Math.sin(ang) * (1.2 + Math.random() * 1.4),
        s0,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.25
      });
    }
  }

  clearActiveWord() {
    if (!this.activeWord) return;
    this.scene.remove(this.activeWord.group);
    this.scene.remove(this.activeWord.groundShadow);
    this.activeWord.groundShadow.geometry.dispose();
    this.activeWord.shadowMat.dispose();
    this.activeWord = null;
  }

  update(dt, clock) {
    // Gentle architectural float on lobby plinths
    if (this.lobbyGroup.visible) {
      for (const tile of this.lobbyTiles) {
        tile.group.position.y = tile.baseY + Math.sin(clock * 1.8 + tile.phase) * 0.045;
      }
    }

    // Active word drop + kinetic letter pop + danger check
    let hitFloor = false;
    if (this.activeWord) {
      const w = this.activeWord;
      w.age += dt;
      w.y -= w.fallSpeed * dt;
      w.scaleBounce += (1.0 - w.scaleBounce) * Math.min(1, dt * 14);

      let shakeX = 0;
      if (w.shakeTime > 0) {
        w.shakeTime = Math.max(0, w.shakeTime - dt);
        shakeX = Math.sin(w.shakeTime * 75) * 0.22 * (w.shakeTime / 0.28);
      }

      w.group.position.set(0.75 + shakeX, w.y, -0.85);
      w.group.scale.setScalar(w.scaleBounce);

      // Update ground shadow opacity & size based on height
      const hFrac = THREE.MathUtils.clamp(1 - (w.y - w.dangerY) / 5.8, 0.15, 1.0);
      w.shadowMat.opacity = 0.10 + hFrac * 0.34;
      w.groundShadow.scale.setScalar(0.65 + hFrac * 0.45);

      // Pulse the next required letter + animate typed letter pop
      const nextIdx = w.typedIndex;
      w.letters.forEach((lt, idx) => {
        if (lt.pop > 0) {
          lt.pop = Math.max(0, lt.pop - dt * 5.2);
          lt.mesh.position.y = lt.baseY + Math.sin(lt.pop * Math.PI) * 0.28;
          lt.mesh.position.z = Math.sin(lt.pop * Math.PI) * 0.22;
        } else if (idx === nextIdx) {
          const p = 0.5 + 0.5 * Math.sin(clock * 8.5);
          lt.mesh.position.y = lt.baseY + p * 0.08;
          lt.mat.emissive.set(w.realm.accentGlow);
          lt.mat.emissiveIntensity = 0.18 + p * 0.32;
        } else if (idx > nextIdx) {
          lt.mesh.position.y = lt.baseY;
          lt.mat.emissiveIntensity = 0;
        }
      });

      if (w.y <= w.dangerY) {
        hitFloor = true;
      }
    }

    // Update bouncing 3D shatter shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.age += dt;
      if (sh.age >= sh.maxAge) {
        this.scene.remove(sh.mesh);
        sh.mat.dispose();
        this.shards.splice(i, 1);
        continue;
      }
      sh.vy -= 14.5 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      sh.mesh.rotation.z += sh.rz * dt;

      // Crisp stone-desk floor bounce!
      if (sh.mesh.position.y < 0.12) {
        sh.mesh.position.y = 0.12;
        sh.vy = Math.abs(sh.vy) * 0.42;
        sh.vx *= 0.78;
        sh.vz *= 0.78;
      }

      const fade = 1 - Math.max(0, (sh.age - sh.maxAge * 0.65) / (sh.maxAge * 0.35));
      sh.mesh.scale.multiplyScalar(0.992);
      if (fade < 1) {
        sh.mat.transparent = true;
        sh.mat.opacity = fade;
      }
    }

    // Update stylized cel dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const dp = this.dustPuffs[i];
      dp.age += dt;
      const p = dp.age / dp.maxAge;
      if (p >= 1) {
        this.scene.remove(dp.mesh);
        dp.mat.dispose();
        this.dustPuffs.splice(i, 1);
        continue;
      }
      dp.mesh.position.x += dp.vx * dt * (1 - p);
      dp.mesh.position.y += dp.vy * dt * (1 - p * 0.5);
      dp.mesh.position.z += dp.vz * dt * (1 - p);
      const s = dp.s0 * (1 + p * 1.45);
      dp.mesh.scale.setScalar(s);
      dp.mat.opacity = (1 - p) * (1 - p) * 0.85;
    }

    return hitFloor;
  }
}
