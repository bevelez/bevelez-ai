---
name: 3d-secret-sauce
description: Open-source craft doctrine, 100-point visual rubric, and 60 FPS GPU engineering playbook for building photorealistic real-time Three.js / WebGL2 browser worlds with AI. Built 100% with Google (Gemini 4, Antigravity, Google Flow Music / Lyria 3.5, Nano Banana, Gemini Notebook).
author: Brandon Edward Velez (@bevelez)
license: MIT
---

# The 3D Secret Sauce — Real-Time 60 FPS Browser 3D Craft Skill

> **Zero gatekeeping. Show the receipts.** Drop this file into Antigravity, Gemini, or any AI coding assistant whenever you build Three.js, WebGL2, or WebGPU scenes so the model stops producing flat, untextured, 12 FPS prototypes and starts shipping museum-grade 60 FPS worlds.

---

## Core Mission

When building a 3D world in the browser, treat **lighting, material contrast, grounded geometry, responsive physics, studio sound, and 60 FPS GPU budgets** as first-class engineering requirements — never afterthoughts.

---

## The 10 Laws of Real-Time Browser 3D

### 1. Dual-Temperature Chiaroscuro (Lighting Drives 80% of "WOW")
- Always establish an explicit **warm-vs-cool contrast ratio**: e.g., a low golden-hour key light (`2600K–3400K`), incandescent amber lamp, or molten core set against deep cool azure/indigo shadow troughs (`6500K–9500K`).
- **NEVER** flood a scene with flat high-intensity `AmbientLight` or `HemisphereLight` (`> 0.65`) — it erases depth and makes PBR materials look like matte plastic.
- Use ACES Filmic tone mapping (`renderer.toneMapping = THREE.ACESFilmicToneMapping`), calibrated exposure (`0.95–1.25`), and real distance-attenuated fog (`FogExp2` or layered height-mist bands) to build atmospheric aerial perspective.

### 2. Real Dynamic VFX Bounce Lights
- Every major emissive or kinetic light event — torches, campfires, lava cracks, neon gantries, brake lights, N2O exhaust jets, lanterns, portals, bioluminescent flora — **must** drive a live colored `PointLight` (or pooled light cluster) that casts real tinted bounce onto nearby walls, wet asphalt, stone pedestals, and snowbanks.
- Couple light intensity smoothly to particle/audio energy (soft flicker or acceleration curve), never harsh random stroboscopic jumps.

### 3. Roughness Breakup & Contact AO Beat Raw Polygon Count
- Photorealism lives in **roughness contrast**: place matte weathered surfaces (`roughness: 0.78–0.94` — stone, bark, groomed snow, brushed concrete) right next to glossy specular accents (`roughness: 0.04–0.14` — rain puddles, clearcoated paint, polished brass, wet basalt, lacquered wood).
- Never use uniform flat colors. Generate procedural or image-backed diffuse + roughness + normal micro-detail maps (grime, grain, corduroy grooves, panel seams, chipped edges).
- Ground **every single prop** with baked or radial contact ambient occlusion (AO) directly under its base so nothing ever appears to float above the floor.

### 4. Subsurface Scattering (SSS) & Soft Intersections
- For oceans, alpine snow ridges, foliage, wax, or stained glass, simulate **backlit subsurface scattering** (e.g. emerald/turquoise glow where thin wave crests face the sun, or warm amber transmittance through shoji paper).
- Eliminate hard razor-sharp intersection seams where water meets hulls/shorelines or roads meet terrain: use displaced berms, foam gradients, or depth-softened fades.

### 5. Route-by-Object Modeling (Right Tool for Every Asset)
- **Procedural / parametric math**: use code for architecture, archways, trusses, bridges, roads, splines, terrain heightfields, and precision instruments.
- **Sculpted `.glb` meshes (Blender / CC-licensed hero assets with attribution)**: use real modeled geometry for hero vehicles, statues, swords, complex foliage, and organic silhouettes.
- **Never** ship raw untextured boxes/cylinders/cones as hero foreground props. Check winding order and UV orientation on every custom plane or window (avoid mirrored/shredded UVs and z-fighting coplanar faces with explicit depth offsets).

### 6. Baked vs. Dynamic GI + The Scientific Blue→Red Test
- **Scope-first discipline**: get ONE enclosed room or vista looking extraordinary from **360°** (including looking down at your feet and turning 180° behind the opening camera!) before expanding the map.
- **Partition lighting smartly**: bake static multi-bounce Global Illumination (GI) and AO offline (C++ path tracer, Blender Cycles lightmaps, or irradiance probes) and reserve real-time GPU lights/reflections for dynamic moving objects.
- **Prove real GI bounce scientifically**: freeze camera and exposure, frame ONLY a shaded wall (with the sunlit floor out of view), swap the sunlit floor albedo from blue to red, and re-bake. If the shaded wall visibly shifts from cool cyan bounce to warm crimson bounce, you have real indirect illumination — not fake ambient fill.

### 7. Temporal HDR Eye Adaptation & Lens Optics
- Simulate human vision with **smooth temporal exposure adaptation**: staring into bright stained-glass shafts or exit tunnels tightens exposure; panning back into deep shadows lets the eye slowly adjust and reveal hidden surface detail.
- Keep bloom restrained (`threshold: 0.85–1.05`, `strength: 0.25–0.55`) so highlights glow naturally without smearing the whole image into milky soup.

### 8. Weighted Physics & Smooth Camera Springs
- Driving, carving, and flying must feel weighty — never twitchy arcade snaps or rigid rails.
- Use **progressive speed-sensitive steering**, continuous smooth lateral slip buildup (`Math.tanh(...)` instead of discontinuous `Math.sign(...)` flips that cause steering whip!), over-damped suspension & chase cameras (`damping ratio ζ ≈ 1.08–1.18`), subtle speed-linked FOV/roll feedback, and **tangential guardrail sliding** (never pinball velocity inversion!).

### 9. Radical Minimalist UI (`Afterlight` Standard) & 60 FPS GPU Budgets
- **95–100% pure canvas**: zero center-screen modals, popups, telemetry walls, or tutorial banners blocking the opening vista.
- Use a quiet bottom-left title + subtle primary action pill + one collapsible bottom-right glass drawer (`Camera / Quality / Sound / Wireframe`), with `H` toggling 100% clean canvas and `X` triggering live X-Ray Wireframe inspect.
- **60 FPS Default Budget**:
  - Cap default `devicePixelRatio` at `Math.min(window.devicePixelRatio, 1.5)` (expose `Balanced 60 FPS` vs `Ultra` quality toggle).
  - Default MSAA to `2x` (`4x` reserved for `Ultra`).
  - **NEVER** set `castShadow = true` on thousands of instanced trees, grass blades, or distant buildings! Bake ground contact AO blobs and keep real-time shadow casting limited to close hero objects.
  - Throttle planar mirror reflections to half-resolution and motion-gated updates.

### 10. Studio Sound Design (Zero Toy Beeps)
- Never ship raw Web Audio square/sawtooth oscillator loops as final music.
- Score worlds with real stereo instrumental tracks (e.g., generated in **Google Flow Music / Lyria 3.5**), loudness-matched (`-16 dBFS` RMS), played through an **equal-power 3.0s crossfade loop** with lazy user-gesture audio decoding (never trigger `ERR_ABORTED` on cold page load!).
- Layer restrained, physically filtered acoustic foley (wind, rain, stone footsteps, brook water, analog tire slip) underneath.

---

## Mandatory Workflow: Separate Builder vs. Fresh Visual Critic Loop

Never trust code compilation alone. After every visual milestone:
1. Render the live scene in a real GPU-backed browser (desktop `1440×900`, mobile `390px`, narrow cover `344px`, plus oblique close-ups of hero assets and UV-mapped textures).
2. Switch hats to a **ruthless Fresh Visual Critic** (zero sunk-cost bias).
3. Grade the screenshots against the **100-Point Rubric** below and log **`≤ 5` concrete numeric fixes** (e.g., *"Reduce ambient intensity 0.62 → 0.18; shift snowbank spruce radius +1.4m outside trail edge; fix east-wall UV X-inversion"*).
4. Apply the fixes, re-capture, and repeat until the scene hits **≥ 90 / 100** at **55–60 FPS** with **0 console errors** and **0px horizontal overflow**.

---

## The 100-Point Real-Time 3D Visual Quality Rubric (10 pts each)

1. **Dual-Temperature Lighting & Chiaroscuro (10)** — Dramatic warm-vs-cool contrast, directional shadows, zero flat washed-out fill.
2. **Dynamic VFX Bounce & Atmosphere (10)** — Colored point/area bounce tied to flames/lights/jets, layered fog/mist/god-rays.
3. **Material Craft & Roughness Contrast (10)** — Crisp matte-vs-gloss breakup, procedural/photo micro-normals, zero uniform plastic.
4. **Geometry Quality & Zero Seams (10)** — Clean silhouettes, sculpted hero assets, contact AO, zero floating props, zero z-fighting, zero mirrored UVs.
5. **Optical Depth & Water/Snow/Glass Physics (10)** — Backlit SSS, Fresnel reflections, soft intersection blending, crisp specular highlights.
6. **360° Conviction & Framing (10)** — Compelling opening composition AND full 360° reverse-angle / floor close-up fidelity.
7. **Physics, Motion & Camera Feel (10)** — Smooth over-damped camera springs, weighted steering/slip, zero clipping or jitter.
8. **Radical Minimalist UI & Responsive Craft (10)** — 95%+ pure canvas, zero center clutter, clean drawer, 0px overflow on desktop/mobile/Fold.
9. **60 FPS GPU Discipline (10)** — Solid 55–60 FPS default, capped DPR/MSAA, Balanced/Ultra toggle, zero shadow-casting instance traps, 0 console errors.
10. **Studio Audio & Immersion (10)** — Real stereo instrumental score with seamless equal-power crossfade + subtle acoustic foley, lazy decode.

---

## The Open-Source Full Google Stack Recipe

Everything in `bevelez.ai` was built 100% with Google tools & models:
- **Gemini 4** — Shaders, WebGL2 architecture, C++ GI baker, physics & visual critique
- **Antigravity** — Agentic IDE orchestrating multi-world engineering & automated Chrome Metal GPU verification
- **Google Flow Music (Lyria 3.5)** — Original stereo instrumental scores for all 12 curated worlds
- **Nano Banana** — High-craft textures, stained-glass plates & visual art-direction assets
- **Gemini Notebook** — Interactive study hub, Video Overview & Audio Overview teaching every technique here

Live Playground (`Press X` in any world for live X-Ray Wireframe): **https://bevelez.ai**
Open-Source Code: **https://github.com/bevelez/bevelez-ai**
Interactive 3D Pipeline Guide: **https://bevelez.ai/3d-secret-sauce/**
Free Gemini Notebook 3D Pipeline Course: **https://notebook.google.com/notebook/dab92462-08b1-4a42-aeb9-a021a3f63d20**
