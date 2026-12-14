# Chapter 3: Materials & Optical Physics — Why Roughness Contrast Beats Polygon Count

> **Why high-poly models still look fake:** Beginners often assume photorealism requires millions of triangles. In reality, your brain identifies real-world objects in milliseconds from **how micro-surfaces reflect, scatter, and absorb light** — not from raw mesh density.

---

## 1. Physically Based Rendering (PBR) in Plain English

Older 3D graphics used arbitrary math sliders ("shininess = 42") that looked completely different under every light setup. Modern browsers, Three.js (`MeshStandardMaterial` / `MeshPhysicalMaterial`), Unreal, and Blender all use **Physically Based Rendering (PBR)** — a unified shading model rooted in real optical physics.

Every PBR surface is primarily defined by **five core maps**:

1. **Albedo (Base Color):** The pure intrinsic color of a surface *without* baked shadows or highlights. (Pro tip: Real-world dark asphalt or charcoal is rarely pure `#000000` black — it sits around `#181a1f` to `#282b32` so it can still catch subtle bounce light. Pure white snow sits around `#dde3ec`, never `#ffffff`, leaving headroom for bright specular sun-glint!)
2. **Metalness (`0.0` or `1.0`):** Real materials are either **dielectrics** (non-metals: stone, wood, snow, skin, paint, water → `0.0`) or **conductors** (raw metals: gold, brushed stainless steel, chrome, bronze → `1.0`). Non-metals reflect white tinted-by-light highlights; metals absorb diffuse color and tint specular reflections with their own base color (gold reflects golden highlights).
3. **Roughness (`0.0` mirror → `1.0` chalk):** Describes microscopic surface bumps too small to model as triangles (**microfacets**). Smooth microfacets (`roughness: 0.05`) bounce light in one sharp direction (mirror-like wet puddles, piano lacquer, wet glass). Chaotic microfacets (`roughness: 0.88`) scatter incoming light softly in every direction (weathered granite, brushed concrete, fresh powder snow).
4. **Normal Map (RGB Tangent-Space Perturbation):** Bends surface normals per pixel so light catches fine wood grain, asphalt gravel, groomed corduroy snow tracks, or hammered bronze without adding geometry.
5. **Ambient Occlusion (AO):** Darkens narrow crevices, seams, and corners where ambient sky light cannot easily reach.

---

## 2. The #1 Material Secret: High-Contrast Roughness Breakup

If you remember only ONE rule from this chapter, make it this one:

**Photorealism lives in placing matte surfaces (`roughness 0.78–0.94`) directly beside glossy/wet surfaces (`roughness 0.04–0.14`).**

When an entire scene uses a lazy default `roughness: 0.5`, everything looks like uniform matte clay or 3D-printed vinyl. The moment you break up roughness across the same surface, your brain screams *"THAT'S REAL!"*:
- **Rain-Soaked Street (`Redline Underground` & `Overlook`):** Dry coarse aggregate asphalt (`roughness: 0.86`) broken up by slick rain-pooled tire tracks (`roughness: 0.06`) reflecting razor-sharp streaks of overhead neon and taillights.
- **Alpine Sunset Slope (`Whitepine Ridge`):** Soft powdered snow berms (`roughness: 0.90`) etched with directional snowcat **corduroy micro-normals** catching icy crystalline specular glints (`roughness: 0.16`) right along the sun's grazing angle.
- **Nocturnal Piano Salon (`Clair de Lune`):** Deep clearcoated ebony lacquer (`clearcoat: 1.0`, `roughness: 0.06`) reflecting warm flickering candlelight right next to matte dark felt hammers (`roughness: 0.95`) and brushed aged brass pedals.
- **Brutalist Rocket Hangar (`Cosmodrome Bay 4`):** Chalky poured concrete walls (`roughness: 0.92`) contrasted with frost-slick steel pipes and glass observation bays (`roughness: 0.08`).

---

## 3. Grounding Every Object With Contact Ambient Occlusion (AO)

Look closely at any unconvincing 3D render and check where objects meet the floor: chairs, cars, pillars, trees, and pedestals often look **pasted on top** like bad Photoshop cutouts.

Why? Because standard shadow maps have finite resolution and small bias offsets (`shadow.bias`) to prevent self-shadow artifacts ("shadow acne"). That bias creates a tiny bright gap — called **Peter Panning** — right under an object's feet or tires, detaching it visually from the ground.

**The Solution:** Ground every hero prop, vehicle, column, and tree with a subtle darkened **Contact AO** decal, vertex-baked base darkening, or screen-space micro-shadow right where the object touches the surface. That tiny 10-centimeter ring of dark contact shadow instantly gives every object physical weight.

---

## 4. Subsurface Scattering (SSS) & Translucency

Not all surfaces are completely opaque. When strong light strikes thin organic or translucent materials from behind, light penetrates *inside*, scatters through the medium, and glows out the opposite side. This is **Subsurface Scattering (SSS)**:
- **Stormy Ocean Waves (`Beaufort 12`):** Where a steep Gerstner wave crest thins out between your camera and the low sun, seawater stops looking dark navy and glows luminous **emerald-turquoise** right through the crest!
- **Shoji Paper & Maple Leaves (`Komorebi`):** Autumn sunlight streaming through translucent Japanese paper screens and thin crimson maple foliage radiates warm amber glow even on the shadowed side.
- **Backlit Alpine Snow (`Whitepine Ridge`):** Thin wind-sculpted snowbanks glow crisp icy cyan-blue in deep shadow and warm peach along backlit ridges.

Even a lightweight analytical approximation in a fragment shader (`pow(clamp(dot(viewDir, -lightDir + normal * 0.4), 0.0, 1.0), 3.0) * thickness * sssColor`) adds astonishing optical richness for almost zero GPU cost.

---

## 5. Erasing Hard Intersections & Razor Seams

In nature, almost nothing meets another material along a ruler-straight geometric intersection line:
- Where an ocean wave meets a wooden ship hull (`The Flying Dutchman`), churning lacy white foam, wet timber darkening, and soft spray hide the polygon seam.
- Where a paved road meets desert sand or alpine snow (`Whitepine`, `Overlook`), displaced snowbanks, weathered concrete curbs, scattered gravel, or depth-blended alpha gradients soften the edge.

Whenever you inspect your own 3D world, scan every single **floor-wall joint, shoreline, road edge, and tree trunk base**. Softening hard intersections immediately raises perceived craft by a full tier.

---

## Key Takeaway for Chapter 3
Stop chasing higher triangle counts to fix plastic-looking 3D. Instead, engineer **PBR roughness contrast (matte vs. wet/glossy), micro-normal breakup, grounded Contact AO, backlit Subsurface Scattering, and soft material transitions**.
