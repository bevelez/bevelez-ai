# Chapter 1: Inside the 16.6 Millisecond Frame — How Real-Time Browser 3D Actually Works

> **Why this curriculum exists:** Watching everyone build creative 3D worlds in the browser right now is awesome — and if you've ever felt curious or unsure about what's actually going on behind the screen, you're in the right place. Models and tools keep getting better every few weeks, and learning the foundational 3D rendering pipeline (geometry, light physics, PBR materials, GPU frame budgets, and visual debugging) lets you understand how it all fits together and create even cooler worlds with any tool you love.

---

## 1. The 16.6 Millisecond Race

When you open an interactive 3D world in a web browser at **60 frames per second (FPS)** — like the 12 worlds running live on [bevelez.ai](https://bevelez.ai) — your graphics card (GPU) is not playing back a pre-rendered movie. Every **16.6 milliseconds**, your GPU constructs an entire high-resolution picture from raw mathematics and throws away the previous frame.

If your code takes **18 milliseconds** instead of **16.6 milliseconds**, the screen misses its refresh window, drops immediately to **30 FPS**, and the illusion of a living physical space starts feeling choppy.

Understanding the **six sequential stages** inside those 16.6 milliseconds gives you X-ray vision into every 3D scene you will ever inspect or build.

---

## 2. The Six Stages of the Real-Time 3D Rendering Pipeline

### Stage 1 — Geometry, Topology & Coordinate Spaces (~1.5 ms)
Every 3D object — whether a gothic stone cathedral, a stainless-steel sports car, or an alpine pine tree — is stored as a list of 3D points (**vertices**) connected into flat **triangles** (**meshes**).
To figure out where each triangle appears on your flat 2D monitor or phone screen, the GPU runs a tiny program called a **Vertex Shader** that multiplies every point through four coordinate spaces:
1. **Model Space:** Coordinates relative to the object's own center (e.g., the steering wheel is 0.4m left of the car's center).
2. **World Space:** Where that object sits inside the entire world (e.g., the car is 140 meters along the viaduct).
3. **Camera (View) Space:** Coordinates re-centered around the viewer's eye.
4. **Clip / Screen Space:** Perspective projection that makes distant objects shrink toward the vanishing point, mapping 3D space onto your 2D pixel grid.

### Stage 2 — UV Coordinates, Normals & Tangent Space (~1.0 ms)
A triangle alone is just a flat geometric shard. Two extra attributes stored at each vertex bring surfaces to life:
- **UV Coordinates (`u, v` from `0.0` to `1.0`):** Tell the GPU how to wrap a 2D image texture (stained glass, asphalt grain, weathered stone) around a 3D shape — just like flattening a cardboard box into a 2D template.
- **Surface Normals:** Invisible unit arrows pointing straight out of the surface. Lighting equations compare each pixel's normal arrow against the direction of incoming light to decide whether a surface faces the sun (bright) or turns away (shadow). **Normal Maps** perturb these arrows per pixel so a simple 2-triangle wall reflects light like intricately chiseled stone.

### Stage 3 — Rasterization & The Depth Buffer (Z-Buffer) (~1.5 ms)
Next, the GPU converts projected triangles into millions of individual candidate screen pixels (**fragments**). Because thousands of triangles overlap from the camera's viewpoint, the GPU maintains a **Depth Buffer (Z-buffer)** — an invisible grayscale distance map recording how close the nearest drawn surface is at every single pixel.
- If a new triangle pixel is *closer* than what's already in the Z-buffer, it overwrites both the color and the depth.
- If it is *farther*, it is discarded instantly.
- **Classic Bug Alert:** When two flat surfaces occupy the exact same mathematical depth (like sliding wooden doors or overlapping road decals), finite Z-buffer rounding causes them to rapidly trade places pixel-by-pixel, creating ugly flickering stripes called **Z-fighting**.

### Stage 4 — Fragment Shading & Physically Based Materials (~3.0 ms)
For every visible pixel, a **Fragment Shader** computes its final physical color by combining the surface's material properties (**Albedo, Roughness, Metalness, Emissive, Ambient Occlusion**) with incoming light sources. This is where **Physically Based Rendering (PBR)** lives — covered in full depth in Chapter 3.

### Stage 5 — Direct Lighting, Global Illumination & Atmosphere (~4.5 ms)
Here the GPU evaluates both **direct lights** (sunlight, streetlamps, headlights, magma cracks, shadow maps) and **indirect bounced light** (pre-baked Global Illumination lightmaps or environment probes), plus distance fog, volumetric light shafts, and semi-transparent layers (glass, ocean foam, mist, glowing particles).

### Stage 6 — HDR Tone Mapping, Post-Processing & Anti-Aliasing (~2.8 ms)
Before pixels reach your display, the scene exists in **High Dynamic Range (HDR)** — bright sunbeams might have a mathematical brightness of `8.0`, while dark crypt corners sit at `0.03`. A **Tone Mapper** (such as **ACES Filmic**) gracefully compresses HDR luminance into your screen's `0.0–1.0` display range without turning highlights into harsh chalky patches, followed by subtle bloom, temporal eye adaptation, and **MSAA** anti-aliasing to smooth jagged diagonal edges.

---

## 3. Your Live Interactive Classroom: Press `X` on `bevelez.ai`

Reading about triangles and shaders is helpful, but **seeing them live in motion** makes everything click permanently.

Every single world across [bevelez.ai](https://bevelez.ai) and the 12-world Curated Showcase at [bevelez.ai/vault.html](https://bevelez.ai/vault.html) ships with a built-in zero-mutation **Real-Time X-Ray Wireframe Lab** (`engine/afterlight/wireframe-sweep.js`):
- **On Desktop:** Press **`X`** at any moment (even while driving the DeLorean or walking inside Temple of Time!).
- **On Mobile / Z Fold:** Tap **`Wire`** (top-right on the homepage) or open the **bottom-right sliders icon → `Wireframe Sweep`** inside any showcase world.

Watch closely as the glowing cyan sweep peels back the lit image:
1. Notice how clean architectural rooms (Temple of Time, Komorebi, Cosmodrome) use relatively **modest triangle counts** — proving that **lighting, baked indirect bounce, and roughness maps**, not millions of brute-force polygons, produce cinema-grade visuals.
2. Notice how high-detail hero assets (the DeLorean, the Master Sword, the sailing galleon, alpine snow ridges) concentrate geometric density right where silhouettes catch the viewer's eye.
3. Notice how **nothing floats** and how smooth continuous curves (bridges, roads, waves) stay crisp even in wireframe.

---

## Key Takeaway for Chapter 1
Every stunning 3D scene you see online is just these **six stages executing cleanly inside 16.6 milliseconds**. When a 3D prototype looks "off" or runs slowly, the culprit always lives in one specific stage — and now you have the map to find it.
