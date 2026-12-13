// temple-of-time/architecture.js — Browser Three.js Builder for Temple of Time Architecture
// Consumes the exact bit-for-bit geometry & 2048x2048 UV2 atlas from architecture-core.js,
// applies analytic round-edge bevels (applyRoundEdgeMargins) to EVERY procedural masonry surface,
// and attaches Afterlight PBR + dual-layer C++ GI v2 materials.

import * as THREE from 'three';
import { generateTempleArchitectureData } from './architecture-core.js';
import { applyRoundEdgeMargins } from '../engine/afterlight/round-edge.js';

export function buildTempleArchitecture(materials) {
  const data = generateTempleArchitectureData();
  const group = new THREE.Group();
  group.name = 'TempleArchitecture';

  const meshesByMat = {};
  const floorMeshes = [];
  const stainedGlassMeshes = [];

  for (const mData of data.allMeshes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mData.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(mData.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(mData.uvs, 2));
    if (mData.uv2s) {
      geo.setAttribute('uv2', new THREE.BufferAttribute(mData.uv2s, 2));
    }
    if (mData.indices && mData.indices.length > 0) {
      geo.setIndex(new THREE.BufferAttribute(mData.indices, 1));
    }

    // Apply analytic beveled-edge margins to ALL procedural masonry so ZERO sharp CGI box edges exist!
    if (mData.roundEdge) {
      applyRoundEdgeMargins(geo);
    }

    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = materials.arch[mData.matKey];
    if (!mat) {
      console.warn(`[TempleArch] Missing material for key "${mData.matKey}"`);
      continue;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = mData.name;

    const isGlass = mData.matKey.includes('Glass') || mData.matKey.startsWith('lancet') || mData.matKey === 'roseGlass';
    mesh.castShadow = !isGlass && mData.matKey !== 'marbleFloor' && mData.matKey !== 'courtyardStone';
    mesh.receiveShadow = !isGlass;

    group.add(mesh);
    meshesByMat[mData.matKey] = mesh;
    if (mData.matKey === 'marbleFloor') floorMeshes.push(mesh);
    if (isGlass) stainedGlassMeshes.push(mesh);
  }

  return {
    group,
    meshesByMat,
    floorMeshes,
    stainedGlassMeshes,
    atlasStats: data.atlasStats,
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh && obj.geometry) obj.geometry.dispose();
      });
    },
  };
}
