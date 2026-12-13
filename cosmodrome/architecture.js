// cosmodrome/architecture.js — Browser Three.js Builder for Cosmodrome Bay 4 Brutalist Hangar
// Consumes exact bit-for-bit geometry & 2048x2048 UV2 atlas from architecture-core.js,
// applies analytic beveled-edge margins (applyRoundEdgeMargins) to EVERY procedural concrete & steel surface,
// and attaches Afterlight WebGL2 PBR + 5-bounce C++ GI v2 materials!

import * as THREE from 'three';
import { generateCosmodromeArchitectureData } from './architecture-core.js';
import { applyRoundEdgeMargins } from '../engine/afterlight/round-edge.js';

export function buildCosmodromeArchitecture(materials) {
  const data = generateCosmodromeArchitectureData();
  const group = new THREE.Group();
  group.name = 'CosmodromeArchitecture';

  const meshesByMat = {};
  const floorMeshes = [];

  for (const mData of data.allMeshes) {
    // ExteriorShadowShell is a GI/shadow-caster occlusion hull (invisible from inside, casts crisp sun shadows!)
    const isShadowShell = mData.matKey === 'shadowShell';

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

    // Apply analytic beveled-edge margins so ZERO sharp CGI box corners exist on brutalist concrete or steel!
    if (mData.roundEdge && !isShadowShell) {
      applyRoundEdgeMargins(geo);
    }

    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = isShadowShell ? materials.arch.shadowShell : materials.arch[mData.matKey];
    if (!mat) {
      console.warn(`[CosmodromeArch] Missing material for key "${mData.matKey}"`);
      continue;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = mData.name;
    mesh.castShadow = mData.matKey !== 'hangarFloor' && mData.matKey !== 'controlGlass' && mData.matKey !== 'blastStencil';
    mesh.receiveShadow = !isShadowShell && mData.matKey !== 'controlGlass';

    group.add(mesh);
    meshesByMat[mData.matKey] = mesh;
    if (mData.matKey === 'hangarFloor') floorMeshes.push(mesh);
  }

  return {
    group,
    meshesByMat,
    floorMeshes,
    atlasStats: data.atlasStats,
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh && obj.geometry) obj.geometry.dispose();
      });
    },
  };
}
