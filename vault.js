import * as THREE from 'three';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';

const vaultLoader = createGracefulLoader({
  title: 'The Archive',
  subtitle: '28 Curated Works · Obsidian Vitrine Gallery',
  light: false,
  accent: '#e6be70',
  bg: '#07080b',
  bgMid: '#151720',
  autoTrackNet: false,
  maxWaitMs: 6500
});
vaultLoader.setProgress(0.24, 'Illuminating obsidian vitrines…');

// ============================================================================
// 1. CURATED CASSETTE ARCHIVE — 2-ACROSS VERTICAL GRID OF 3D TAPES
//    Categories: 'game' | 'shader-demo' | 'external-link'
//    To add a new External Gemini 4 URL in 10 seconds, duplicate any entry in
//    the EXTERNAL DISPATCHES section below with `external: true`.
// ============================================================================
const TAPES = [
  // ── FLAGSHIP BAKED MULTI-BOUNCE GI + BLENDER SCULPTED SHOWCASES (NO. 20, 18, 19)
  {
    id: '20',
    category: 'game',
    creatorTag: 'BAKED GI · GEMINI 4',
    giShowcase: true,
    indexMeta: 'No. 20 — Baked Multi-Bounce GI · Blender Sculpted Cathedral',
    title: 'TEMPLE OF TIME',
    desc: 'Step inside an overgrown Gothic stone sanctuary built with Blender 4.5 sculpted hero architecture, Baked Multi-Bounce GI · WebGL2 lightmaps with directional irradiance & vertex contact AO, beveled masonry, stained-glass sunbeams, and a 35mm Universal Camera.',
    unlocked: true,
    url: './temple-of-time.html',
    ctaLabel: 'Enter The Temple',
    stackBadges: ['Baked Multi-Bounce GI', 'Blender Sculpted', 'Universal Cam', 'WebGL2 PBR'],
    shellColor: 0x1c3d73,
    shellAttenuation: 0x07122b,
    ribColor: 0x263559,
    hubColor: 0xf7d678,
    iridescenceAccent: 0xf7cf65,
    sheenColor: 0x7cb4ff,
    artStyle: 'temple'
  },
  {
    id: '18',
    category: 'game',
    creatorTag: 'BAKED GI · GEMINI 4',
    giShowcase: true,
    indexMeta: 'No. 18 — Baked Multi-Bounce GI · Blender Sculpted Kyoto Onsen',
    title: 'KOMOREBI',
    desc: 'Walk through a rain-cleared Kyoto cedar bathhouse and vermilion Torii courtyard built with Blender 4.5 sculpted roofs, stone lanterns, and branching Japanese maples, lit by Baked Multi-Bounce GI · WebGL2 probes, steaming planar-mirror water, and a 35mm Universal Camera.',
    unlocked: true,
    url: './komorebi.html',
    ctaLabel: 'Walk The Courtyard',
    stackBadges: ['Baked Multi-Bounce GI', 'Blender Sculpted', 'Universal Cam', 'WebGL2 PBR'],
    shellColor: 0x7a2618,
    shellAttenuation: 0x290a05,
    ribColor: 0x4b1810,
    hubColor: 0xf5c87a,
    iridescenceAccent: 0xf06b42,
    sheenColor: 0xf5ca7e,
    artStyle: 'komorebi'
  },
  {
    id: '19',
    category: 'game',
    creatorTag: 'BAKED GI · GEMINI 4',
    giShowcase: true,
    indexMeta: 'No. 19 — Baked Multi-Bounce GI · Blender Sculpted Hangar',
    title: 'COSMODROME BAY 4',
    desc: 'Inspect a 48-meter derelict brutalist orbital booster hangar built with Blender 4.5 sculpted 5-engine Buran-Energia rocket hardware, gantry crane, scissor lift, and cryo tanks, lit by Baked Multi-Bounce GI · WebGL2 lightmaps, flooded flame-trench planar reflections, and a 35mm Universal Camera.',
    unlocked: true,
    url: './cosmodrome.html',
    ctaLabel: 'Inspect Bay 04',
    stackBadges: ['Baked Multi-Bounce GI', 'Blender Sculpted', 'Universal Cam', 'WebGL2 PBR'],
    shellColor: 0x363b45,
    shellAttenuation: 0x101318,
    ribColor: 0x242830,
    hubColor: 0xf58a36,
    iridescenceAccent: 0xffa047,
    sheenColor: 0xa2bddb,
    artStyle: 'cosmodrome'
  },

  // ── ARCHIVE CLASSICS (NO. 01–09) ──────────────────────────────────────────
  {
    id: '01',
    category: 'game',
    indexMeta: 'No. 01 — Claude Debussy, 1890',
    title: 'Clair de Lune',
    desc: 'An intimate nocturnal study for dark felt grand piano in D♭ major. Listen as the piano performs, or play directly across the keys.',
    unlocked: true,
    url: './clair-de-lune.html',
    ctaLabel: 'Enter Clair de Lune',
    shellColor: 0x1e2942,
    shellAttenuation: 0x0b101d,
    ribColor: 0x151d30,
    hubColor: 0xe8dfd1,
    artStyle: 'clair'
  },
  {
    id: '02',
    category: 'game',
    indexMeta: 'No. 02 — G. F. Handel, HWV 432/6',
    title: 'Passacaglia in G Minor',
    desc: 'A visual story of a life told through intricate 3D Fourier line sculptures that flow across eight movements of Handel’s Passacaglia.',
    unlocked: true,
    url: './passacaglia.html',
    ctaLabel: 'Enter Passacaglia',
    shellColor: 0x241d34,
    shellAttenuation: 0x0c0816,
    ribColor: 0x1a1426,
    hubColor: 0xf4e8d1,
    artStyle: 'passacaglia'
  },
  {
    id: '03',
    category: 'game',
    indexMeta: 'No. 03 — Architectural Twilight Courtyard',
    title: 'Obsidian Courtyard',
    desc: 'Monolithic basalt reflecting basin, kinetic brass astrolabe, procedural felt-piano & rain soundscapes, and a quiet lantern-lit back alley.',
    unlocked: true,
    url: './index.html',
    ctaLabel: 'Enter the Courtyard',
    shellColor: 0x1b1c22,
    shellAttenuation: 0x0b0c10,
    ribColor: 0x14151a,
    hubColor: 0xd99622,
    artStyle: 'drive'
  },
  {
    id: '04',
    category: 'game',
    indexMeta: 'No. 04 — The City in 3D, Day & Night',
    title: 'Mountain View 3D',
    desc: 'Mountain View, CA as a 3D map you can orbit, by day and by night: every street, park and creek, 8,000 buildings, trees along the blocks, Moffett Field, the Googleplex and the Shoreline tent, with the windows and street lights coming on after dark. Press Ride for a first-person bike commute up the Stevens Creek Trail to Gradient Canopy.',
    unlocked: true,
    url: './mountain-view.html',
    ctaLabel: 'Open the Map',
    shellColor: 0x142624,
    shellAttenuation: 0x071211,
    ribColor: 0x0e1c1a,
    hubColor: 0xefe9dc,
    artStyle: 'mountainview'
  },
  {
    id: '05',
    category: 'game',
    indexMeta: 'No. 05 — Rhythm Arena Brawler, Lyria 3.5 Score',
    title: 'DJ Kronos',
    desc: 'A cel-shaded 3D rhythm brawler. Punch, kick and weave on the beat of a 92 BPM Lyria 3.5 boss track, clear three waves of the Hype Crew, then face DJ Kronos in the cypher.',
    unlocked: true,
    url: './kronos.html',
    ctaLabel: 'Enter the Cypher',
    shellColor: 0x1a1210,
    shellAttenuation: 0x090504,
    ribColor: 0x120c0a,
    hubColor: 0xffe042,
    artStyle: 'kronos'
  },
  {
    id: '06',
    category: 'game',
    indexMeta: 'No. 06 — Aetheric Nautical Rig, 1889 · 2D & 3D CAD',
    title: 'The Flying Dutchman',
    desc: 'An interactive isometric & 3D steampunk galleon anatomy figure: three square-rigged masts, a 15.5 bar Scotch marine aether-boiler, twin sidewheel levitation sponsons, six broadside brass cannons and a shrouded stern Kort propulsor. Switch between Light and Dark mode, click any assembly to explode the rig, or 3D orbit, pan and zoom around the ship.',
    unlocked: true,
    url: './flying-dutchman.html',
    ctaLabel: 'Board the Dutchman',
    shellColor: 0x102422,
    shellAttenuation: 0x05100f,
    ribColor: 0x0b1918,
    hubColor: 0xe6c886,
    artStyle: 'dutchman',
    dualTheme3D: true
  },
  {
    id: '07',
    category: 'game',
    indexMeta: 'No. 07 — 107.7 FM Mountain View · 118 BPM',
    title: 'Pirate Frequency',
    desc: 'A cel-shaded hoverboard courier run across dusk Mountain View. Carve city blocks, grind neon highway overpasses and Castro Street rails, and land bootleg cassette drops on the 118 BPM beat to un-mute all four funk and breakbeat broadcast stems before sign-off.',
    unlocked: true,
    url: './pirate-frequency.html',
    ctaLabel: 'Start Broadcast',
    shellColor: 0xd9480f,
    shellAttenuation: 0x6e1d04,
    ribColor: 0xa63208,
    hubColor: 0xffe042,
    artStyle: 'pirate'
  },
  {
    id: '08',
    category: 'game',
    indexMeta: 'No. 08 — Cloud-Sea Gunnery & CAD, 1889 · 6/8',
    title: 'Aether Broadside',
    desc: 'Command the 1889 aether-steam galleon across four cloud-sea naval waves: balance the 15.5-bar Scotch boiler across propulsion, lift and ordnance, unleash six-gun port and starboard brass broadsides, and toggle live into isometric X-ray CAD view to dispatch repair crews and vent steam.',
    unlocked: true,
    url: './aether-broadside.html',
    ctaLabel: 'Weigh Anchor',
    shellColor: 0x16322c,
    shellAttenuation: 0x071512,
    ribColor: 0x0f241f,
    hubColor: 0xe0bc75,
    artStyle: 'broadside'
  },
  {
    id: '09',
    category: 'game',
    indexMeta: 'No. 09 — Synesthetic Rail-Shooter · 124 BPM',
    title: 'Harmonic Lock',
    desc: 'Fly a three-form evolving vector craft through four architectural and Fourier spline megastructures, sweeping an eight-slot paint-lock reticle so every homing salvo and detonation plays quantized 16th-note percussion and synth harmony against SERAPH-IX.',
    unlocked: true,
    url: './harmonic-lock.html',
    ctaLabel: 'Initiate Sync',
    shellColor: 0x0f3d63,
    shellAttenuation: 0x04182b,
    ribColor: 0x0a2b46,
    hubColor: 0x00f0ff,
    artStyle: 'harmonic'
  },

  // ── FLAGSHIP GEMINI 4 GAMES — BLENDER 4.5 + AFTERLIGHT PBR (NO. 10–17) ──────
  {
    id: '10',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 10 — Open-Ocean Storm Hydrofoil Rescue',
    title: 'BEAUFORT 12: STORMFOIL',
    desc: 'Pilot the SAR-12 search-and-rescue hydrofoil across six-meter lightning-lit Gerstner ocean swells through a rain-lashed wiper cockpit lens. Ride backlit emerald crests, dodge drifting cargo, and winch crimson SOS flare buoys in a Force-12 squall.',
    unlocked: true,
    url: './beaufort-12.html',
    ctaLabel: 'Launch SAR-12',
    stackBadges: ['Blender 4.5', 'WebGL2', 'Gerstner', 'Volumetrics'],
    secondaryLinks: [
      { label: 'Glass Tide Lab', url: './lab-glass-tide.html', title: 'Open the Glass Tide open-ocean shader lab', isLab: true }
    ],
    shellColor: 0x0b3642,
    shellAttenuation: 0x03141b,
    ribColor: 0x082630,
    hubColor: 0x5ff5d2,
    iridescenceAccent: 0x42f5d4,
    artStyle: 'beaufort'
  },
  {
    id: '11',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 11 — Orbital-to-Canyon Mach-1 Slalom',
    title: 'THERMOSPHERE',
    desc: 'Drop from orbital darkness through incandescent re-entry plasma into golden-hour volumetric cloud rivers and a Mach-1 stratified red-rock canyon slalom. Skim sandstone walls for ground-effect multipliers and snap a Prandtl-Glauert vapor cone.',
    unlocked: true,
    url: './thermosphere.html',
    ctaLabel: 'Initiate Re-Entry',
    stackBadges: ['Blender 4.5', 'WebGL2', 'Rayleigh/Mie', 'Mach-1'],
    shellColor: 0x1a284e,
    shellAttenuation: 0x080f24,
    ribColor: 0x121d38,
    hubColor: 0xff9b4a,
    iridescenceAccent: 0xffa452,
    artStyle: 'thermosphere'
  },
  {
    id: '12',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 12 — Flooded Brutalist FPV Time-Trial',
    title: 'SOLSTICE VAULT',
    desc: 'Pilot an agile FPV micro-drone through a monumental sunlit brutalist concrete sanctum flooded in planar mirror water. Carve real-time downwash ripples beneath golden skylight shafts and projected Voronoi caustics.',
    unlocked: true,
    url: './solstice-vault.html',
    ctaLabel: 'Enter the Sanctum',
    stackBadges: ['Blender 4.5', 'Planar Mirror', 'C++ GI', 'FPV'],
    secondaryLinks: [
      { label: 'Caustic Sanctum', url: './lab-caustic-sanctum.html', title: 'Open the Caustic Sanctum mirror water & caustics shader lab', isLab: true }
    ],
    shellColor: 0x3b3328,
    shellAttenuation: 0x17120c,
    ribColor: 0x2b241b,
    hubColor: 0xf4d28b,
    iridescenceAccent: 0xf7d68c,
    artStyle: 'solstice'
  },
  {
    id: '13',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 13 — Wet-Viaduct Vehicular Combat',
    title: 'BLACK ASPHALT: WRECKAGE',
    desc: 'Rain-lashed nocturnal brutalist viaduct arena combat where tire hydroplaning, shattering concrete pillars, and flaming wreckage mirror cleanly across black-glass puddles. Drift dry ribs, strip rival armor, and survive the Juggernaut Rig.',
    unlocked: true,
    url: './black-asphalt.html',
    ctaLabel: 'Ignite Interceptor',
    stackBadges: ['Blender 4.5', 'Planar Wet', 'Destruction', 'C++ GI'],
    shellColor: 0x241016,
    shellAttenuation: 0x0b0406,
    ribColor: 0x18090e,
    hubColor: 0xff3b52,
    iridescenceAccent: 0xff465e,
    artStyle: 'asphalt'
  },
  {
    id: '14',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 14 — Abyssal SDF Sonar Survival',
    title: 'HADAL',
    desc: 'Pilot a dual-floodlight deep-sea bathyscaphe through zero-polygon organic-monolith SDF megacaverns. Fire expanding cyan-amber sonar contour waves to map twisting gyroid tunnels and recover black-box beacons in the crushing dark.',
    unlocked: true,
    url: './hadal.html',
    ctaLabel: 'Descend 10,900m',
    stackBadges: ['Blender 4.5', 'SDF Raymarch', 'Sonar', '6-DOF'],
    secondaryLinks: [
      { label: 'Gyroid Abyss', url: './lab-gyroid-abyss.html', title: 'Open the Gyroid Abyss SDF cavern & sonar shader lab', isLab: true }
    ],
    shellColor: 0x071e2d,
    shellAttenuation: 0x020911,
    ribColor: 0x04141f,
    hubColor: 0x2df2ff,
    iridescenceAccent: 0x25ebff,
    artStyle: 'hadal'
  },
  {
    id: '15',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 15 — Living Volcanic Basalt Crawler',
    title: 'CALDERA 1200',
    desc: 'Drive a heavy 6×6 articulated expedition crawler across living Voronoi basalt plates where 1200°C blackbody magma pulses underneath and fractures beneath your tires. Flash-quench molten fissures with Cryo-Foam to extract seismic cores.',
    unlocked: true,
    url: './caldera-1200.html',
    ctaLabel: 'Deploy 6×6 Rig',
    stackBadges: ['Blender 4.5', 'Voronoi POM', 'Blackbody', '6×6'],
    secondaryLinks: [
      { label: 'Magma Fracture', url: './lab-magma-fracture.html', title: 'Open the Magma Fracture blackbody & glacier shader lab', isLab: true }
    ],
    shellColor: 0x2b130a,
    shellAttenuation: 0x110502,
    ribColor: 0x1d0b05,
    hubColor: 0xff7722,
    iridescenceAccent: 0xff842e,
    artStyle: 'caldera'
  },
  {
    id: '16',
    category: 'game',
    creatorTag: 'GEMINI 4',
    frostedShell: true,
    indexMeta: 'No. 16 — Alpenglow Alpine Powder Snowmobile',
    title: 'WHITEPINE: POWDER RUN',
    desc: 'Carve a turbo mountain sled through an alpenglow alpine pine forest as a live falling-snow blizzard sweeps across frozen creek crossings. Cut persistent deformable track trenches through deep drifts, throw glowing powder roostertails, and thread backcountry timber gates.',
    unlocked: true,
    url: './whitepine.html',
    ctaLabel: 'Drop Into Powder',
    stackBadges: ['Blender 4.5', 'WebGL2', 'Snow Trails', 'Blizzard'],
    shellColor: 0x5c90ba,
    shellAttenuation: 0x1b3f60,
    ribColor: 0x376285,
    hubColor: 0xe6f7ff,
    iridescenceAccent: 0x9ce6ff,
    sheenColor: 0xffc6b2,
    artStyle: 'whitepine'
  },
  {
    id: '17',
    category: 'game',
    creatorTag: 'GEMINI 4',
    indexMeta: 'No. 17 — Wet-Neon Midnight Street Circuit',
    title: 'REDLINE UNDERGROUND',
    desc: 'Tear a widebody JDM tuner coupe across a rain-soaked midnight downtown circuit lined with glowing neon chevron turn walls, elevated overpasses, and illuminated tunnels. Chain handbrake hairpins, near-miss traffic passes, and slipstream drafts to fire blue-white N2O bursts and live customizable underglow.',
    unlocked: true,
    url: './redline-underground.html',
    ctaLabel: 'Hit The Streets',
    stackBadges: ['Blender 4.5', 'WebGL2', 'Street Race', 'Underglow'],
    shellColor: 0x26164a,
    shellAttenuation: 0x0c0620,
    ribColor: 0x190e33,
    hubColor: 0x3ef5ff,
    iridescenceAccent: 0x45f2ff,
    sheenColor: 0xff3ea5,
    artStyle: 'underground'
  },

  // ── GEMINI 4 LABS — PURE-SHADER INTERACTIVE STUDIES (LAB 01–04) ─────────────
  {
    id: 'lab-01',
    category: 'shader-demo',
    creatorTag: 'GEMINI 4',
    prismaticShell: true,
    indexMeta: 'LAB 01 — Pure-Shader Study · Feeds No. 10',
    title: 'GLASS TIDE',
    desc: 'Open-Ocean Gerstner Swell, Volumetric Storm & Wiper Lens Lab. Drag sun elevation from molten sunset into a midnight lightning squall, swipe physical wake ripples across emerald swells, and test the refractive windshield wiper.',
    unlocked: true,
    url: './lab-glass-tide.html',
    ctaLabel: 'Open Glass Tide Lab',
    stackBadges: ['Pure GLSL', 'Gerstner', 'Nishita PMREM', 'Wiper Lens'],
    secondaryLinks: [
      { label: 'Beaufort 12', url: './beaufort-12.html', title: 'Launch Beaufort 12: Stormfoil' }
    ],
    shellColor: 0x17444b,
    shellAttenuation: 0x061b20,
    ribColor: 0x0e2f36,
    hubColor: 0x8ef9eb,
    iridescenceAccent: 0x5effea,
    artStyle: 'lab-glass-tide'
  },
  {
    id: 'lab-02',
    category: 'shader-demo',
    creatorTag: 'GEMINI 4',
    prismaticShell: true,
    indexMeta: 'LAB 02 — Pure-Shader Study · Feeds No. 12',
    title: 'CAUSTIC SANCTUM',
    desc: 'Flooded Brutalist Mirror Water & Projected Voronoi Caustics Lab. Orbit an init-time CSG concrete cathedral, sweep skylight sunbeams through overhead oculi, and ripple coplanar mirror water with real-time projected caustics.',
    unlocked: true,
    url: './lab-caustic-sanctum.html',
    ctaLabel: 'Open Caustic Sanctum',
    stackBadges: ['Pure GLSL', 'Planar Mirror', 'Voronoi Caustics', 'CSG'],
    secondaryLinks: [
      { label: 'Solstice Vault', url: './solstice-vault.html', title: 'Launch Solstice Vault' }
    ],
    shellColor: 0x3f372d,
    shellAttenuation: 0x181410,
    ribColor: 0x2c251d,
    hubColor: 0xffe4a8,
    iridescenceAccent: 0xffdf99,
    artStyle: 'lab-caustic-sanctum'
  },
  {
    id: 'lab-03',
    category: 'shader-demo',
    creatorTag: 'GEMINI 4',
    prismaticShell: true,
    indexMeta: 'LAB 03 — Pure-Shader Study · Feeds No. 14',
    title: 'GYROID ABYSS',
    desc: 'Zero-Polygon Hybrid gl_FragDepth SDF Cavern & Sonar Wave Lab. Drift through infinite minimal-surface gyroid math impossible to sculpt in Blender, aim volumetric floodlights through marine snow, and fire topographic sonar rings.',
    unlocked: true,
    url: './lab-gyroid-abyss.html',
    ctaLabel: 'Open Gyroid Abyss',
    stackBadges: ['Pure GLSL', 'gl_FragDepth', 'SDF Gyroid', 'Sonar'],
    secondaryLinks: [
      { label: 'Hadal', url: './hadal.html', title: 'Launch Hadal' }
    ],
    shellColor: 0x102d3d,
    shellAttenuation: 0x04121b,
    ribColor: 0x0a1f2b,
    hubColor: 0x62f4ff,
    iridescenceAccent: 0x52f2ff,
    artStyle: 'lab-gyroid-abyss'
  },
  {
    id: 'lab-04',
    category: 'shader-demo',
    creatorTag: 'GEMINI 4',
    prismaticShell: true,
    indexMeta: 'LAB 04 — Pure-Shader Study · Feeds No. 15',
    title: 'MAGMA FRACTURE',
    desc: 'Interactive 1200°C Blackbody Basalt & Refractive Glacier Shader Lab. Press and drag across volcanic rock to crack glowing Voronoi fissures with shimmering heat-haze and GPU embers — or flip into crystalline refractive Glacier Mode.',
    unlocked: true,
    url: './lab-magma-fracture.html',
    ctaLabel: 'Open Magma Fracture',
    stackBadges: ['Pure GLSL', 'Voronoi POM', 'Blackbody', 'Glacier Dual'],
    secondaryLinks: [
      { label: 'Caldera 1200', url: './caldera-1200.html', title: 'Launch Caldera 1200' }
    ],
    shellColor: 0x2c1b29,
    shellAttenuation: 0x120912,
    ribColor: 0x1e111d,
    hubColor: 0xffa652,
    iridescenceAccent: 0x70e5ff,
    artStyle: 'lab-magma-fracture'
  },

  // ── EXTERNAL DISPATCHES & BENCHMARKS (OPEN SAFELY IN NEW TAB) ─────────────
  // Drop in any future external Gemini 4 deployment, AI Studio applet, or shader
  // link here by copying an entry below with `external: true`.
  {
    id: 'ext-01',
    category: 'external-link',
    external: true,
    indexMeta: 'Dispatch 01 — Frontier AI Workbench',
    title: 'Google AI Studio',
    desc: 'Frontier Gemini & Lyria prototyping workbench powering interactive applets, generative audio experiments, and rapid one-shot 3D shader exploration.',
    unlocked: true,
    url: 'https://aistudio.google.com',
    ctaLabel: 'Open AI Studio',
    stackBadges: ['Gemini', 'Lyria', 'AI Applets'],
    shellColor: 0x1b2336,
    shellAttenuation: 0x090d17,
    ribColor: 0x121826,
    hubColor: 0x82b4ff,
    iridescenceAccent: 0x82b4ff,
    artStyle: 'dispatch',
    dispatchCode: 'EXT 01',
    dispatchHeader: 'EXTERNAL DISPATCH  ·  FRONTIER AI WORKBENCH',
    dispatchHost: 'AISTUDIO.GOOGLE.COM',
    dispatchAccent: '#7eb6ff',
    dispatchSubAccent: '#e2c286',
    dispatchLines: ['GEMINI MODELS', 'LYRIA AUDIO', 'LIVE APPLETS']
  },
  {
    id: 'ext-02',
    category: 'external-link',
    external: true,
    indexMeta: 'Dispatch 02 — AI 3D Game Showcase Directory',
    title: 'Vibecode.game',
    desc: 'Community showcase and discovery hub tracking browser-native AI-built 3D games, zero-install web arcades, and X launch dispatches.',
    unlocked: true,
    url: 'https://vibecode.game/',
    ctaLabel: 'Visit Vibecode.game',
    stackBadges: ['AI Games', 'Directory', 'Browser 3D'],
    shellColor: 0x241933,
    shellAttenuation: 0x0d0815,
    ribColor: 0x191124,
    hubColor: 0xd7a8ff,
    iridescenceAccent: 0xd7a8ff,
    artStyle: 'dispatch',
    dispatchCode: 'EXT 02',
    dispatchHeader: 'EXTERNAL DISPATCH  ·  AI 3D GAME DIRECTORY',
    dispatchHost: 'VIBECODE.GAME',
    dispatchAccent: '#d6a4ff',
    dispatchSubAccent: '#65f2df',
    dispatchLines: ['WEB ARCADES', 'AI-BUILT 3D', 'SHOWCASE HUB']
  },
  {
    id: 'ext-03',
    category: 'external-link',
    external: true,
    indexMeta: 'Dispatch 03 — Three.js AI Showcase Hub',
    title: 'ThreeJSAI',
    desc: 'Curated directory of frontier LLM-engineered Three.js scenes, pure-code graphics benchmarks, and zero-asset interactive browser experiments.',
    unlocked: true,
    url: 'https://threejsai.com/',
    ctaLabel: 'Visit ThreeJSAI',
    stackBadges: ['Three.js', 'AI Demos', 'Benchmarks'],
    shellColor: 0x142b29,
    shellAttenuation: 0x061211,
    ribColor: 0x0d1f1d,
    hubColor: 0x62f2df,
    iridescenceAccent: 0x62f2df,
    artStyle: 'dispatch',
    dispatchCode: 'EXT 03',
    dispatchHeader: 'EXTERNAL DISPATCH  ·  THREE.JS AI BENCHMARKS',
    dispatchHost: 'THREEJSAI.COM',
    dispatchAccent: '#62f2df',
    dispatchSubAccent: '#f0c574',
    dispatchLines: ['THREE.JS + AI', 'ZERO-ASSET 3D', 'SHADER BENCH']
  },
  {
    id: 'ext-04',
    category: 'external-link',
    external: true,
    indexMeta: 'Dispatch 04 — Official WebGPU & TSL Reference',
    title: 'Three.js WebGPU / TSL',
    desc: 'Official Three.js Shading Language (TSL) and WebGPU examples — including Raging Sea, Procedural Terrain, Volume Cloud, and Earth shader references.',
    unlocked: true,
    url: 'https://threejs.org/examples/#webgpu_tsl_raging_sea',
    ctaLabel: 'Open TSL Examples',
    stackBadges: ['WebGPU', 'TSL', 'Raging Sea'],
    shellColor: 0x26221b,
    shellAttenuation: 0x0f0d0a,
    ribColor: 0x1a1712,
    hubColor: 0xf0c574,
    iridescenceAccent: 0xf0c574,
    artStyle: 'dispatch',
    dispatchCode: 'EXT 04',
    dispatchHeader: 'EXTERNAL DISPATCH  ·  OFFICIAL WEBGPU / TSL',
    dispatchHost: 'THREEJS.ORG/EXAMPLES',
    dispatchAccent: '#f0c574',
    dispatchSubAccent: '#7eb6ff',
    dispatchLines: ['TSL SHADERS', 'RAGING SEA', 'VOLUME CLOUDS']
  }
];

// ============================================================================
// 2. SINGLE SHARED OFFSCREEN WEBGL RENDERER & PMREM ENVIRONMENT
// ============================================================================
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const isMobile = isCoarsePointer || window.innerWidth < 900 || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth < 1024);

function getStagePixelRatio() {
  const dpr = Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
    ? window.devicePixelRatio
    : 1;
  return Math.min(dpr, isMobile ? 1.25 : 2);
}

let sharedRenderW = 520;
let sharedRenderH = 248;
let sharedRenderDpr = getStagePixelRatio();

const sharedRenderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance'
});
sharedRenderer.setPixelRatio(sharedRenderDpr);
sharedRenderer.setSize(sharedRenderW, sharedRenderH, false);
sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
sharedRenderer.toneMappingExposure = 1.18;

// Custom Museum Vitrine 3-Point Studio HDR PMREM Environment
// (Overhead 3800K softbox + Warm 3200K golden rim strip + Cool 6500K edge kick strip)
const pmremGenerator = new THREE.PMREMGenerator(sharedRenderer);
const studioEnvScene = new THREE.Scene();
const studioEnvDome = new THREE.Mesh(
  new THREE.SphereGeometry(20, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float az = atan(d.z, d.x);
        float elev = d.y;
        // Deep museum charcoal ambient base so clearcoat & titanium speculars pop cleanly
        vec3 col = mix(vec3(0.035, 0.040, 0.052), vec3(0.075, 0.082, 0.105), 0.5 + 0.5 * elev);

        // Overhead warm-ivory gallery softbox strip
        float overhead = pow(max(0.0, elev), 6.0) * (0.65 + 0.35 * cos(az * 2.0));
        col += vec3(1.95, 1.82, 1.56) * overhead * 1.45;

        // Warm 3200K golden studio rim strip (right-rear)
        float warmRim = exp(-pow(az - 0.72, 2.0) * 6.5) * exp(-pow(elev - 0.24, 2.0) * 9.0);
        col += vec3(2.85, 1.72, 0.78) * warmRim * 1.55;

        // Cool 6500K silver-blue studio edge kick strip (left-rear)
        float coolKick = exp(-pow(az + 2.25, 2.0) * 6.5) * exp(-pow(elev - 0.18, 2.0) * 9.0);
        col += vec3(0.82, 1.45, 2.55) * coolKick * 1.42;

        // Subtle frontal architectural horizon specular band for brushed titanium & glass bevels
        float frontStrip = exp(-pow(az - 1.57, 2.0) * 14.0) * exp(-pow(elev - 0.38, 2.0) * 18.0);
        col += vec3(1.45, 1.52, 1.65) * frontStrip * 1.15;

        // Warm museum vitrine brass horizon reflection
        float horizon = exp(-abs(elev + 0.04) * 16.0);
        col += vec3(0.45, 0.36, 0.24) * horizon * 0.75;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
studioEnvScene.add(studioEnvDome);
const sharedEnvTexture = pmremGenerator.fromScene(studioEnvScene, 0.028).texture;
studioEnvDome.geometry.dispose();
studioEnvDome.material.dispose();
pmremGenerator.dispose();

function createShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Wide soft architectural gallery penumbra (slight directional offset from overhead key)
  const penumbra = ctx.createRadialGradient(246, 134, 14, 246, 134, 232);
  penumbra.addColorStop(0, 'rgba(4, 5, 8, 0.42)');
  penumbra.addColorStop(0.52, 'rgba(4, 5, 8, 0.16)');
  penumbra.addColorStop(1, 'rgba(4, 5, 8, 0)');
  ctx.fillStyle = penumbra;
  ctx.fillRect(0, 0, 512, 256);

  // Crisp elliptical contact occlusion core directly under the cassette bottom rail
  ctx.save();
  ctx.translate(256, 128);
  ctx.scale(1.0, 0.30);
  const core = ctx.createRadialGradient(0, 0, 8, 0, 0, 184);
  core.addColorStop(0, 'rgba(2, 3, 5, 0.78)');
  core.addColorStop(0.45, 'rgba(2, 3, 5, 0.42)');
  core.addColorStop(0.82, 'rgba(2, 3, 5, 0.08)');
  core.addColorStop(1, 'rgba(2, 3, 5, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 188, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return new THREE.CanvasTexture(c);
}

function createAccentBounceTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.translate(128, 64);
  ctx.scale(1.0, 0.44);
  const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, 120);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

function createPlinthSheenTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 128);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.32, 'rgba(255, 232, 190, 0.14)');
  g.addColorStop(0.50, 'rgba(255, 255, 255, 0.28)');
  g.addColorStop(0.68, 'rgba(150, 206, 255, 0.14)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);
  return new THREE.CanvasTexture(c);
}

const shadowGeo = new THREE.PlaneGeometry(5.10, 1.48);
shadowGeo.rotateX(-Math.PI / 2);
const accentShadowGeo = new THREE.PlaneGeometry(4.85, 1.32);
accentShadowGeo.rotateX(-Math.PI / 2);
const plinthSheenGeo = new THREE.PlaneGeometry(5.35, 1.56);
plinthSheenGeo.rotateX(-Math.PI / 2);
const sharedShadowTex = createShadowTexture();
const sharedAccentBounceTex = createAccentBounceTexture();
const sharedPlinthSheenTex = createPlinthSheenTexture();

// ============================================================================
// 3. BESPOKE COVER ART GENERATOR FOR EACH CASSETTE TAPE
// ============================================================================
function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawClairDeLuneArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 0, 480);
  bg.addColorStop(0, '#0a0f1d');
  bg.addColorStop(0.6, '#121b30');
  bg.addColorStop(1, '#080b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  const moonGlow = ctx.createRadialGradient(825, 140, 10, 825, 140, 200);
  moonGlow.addColorStop(0, 'rgba(238, 219, 173, 0.35)');
  moonGlow.addColorStop(0.45, 'rgba(150, 182, 230, 0.12)');
  moonGlow.addColorStop(1, 'rgba(10, 15, 29, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  ctx.fillStyle = '#f3e3be';
  ctx.beginPath();
  ctx.arc(825, 132, 48, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(196, 174, 128, 0.35)';
  ctx.beginPath();
  ctx.arc(810, 120, 15, 0, Math.PI * 2);
  ctx.arc(840, 145, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(235, 212, 160, 0.55)';
  for (let i = 0; i < 14; i++) {
    const y = 205 + i * 11;
    const spread = 22 + i * 3.5;
    const xOffset = Math.sin(i * 1.7) * 7;
    ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(825 - spread + xOffset, y);
    ctx.lineTo(825 + spread + xOffset, y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#070910';
  ctx.fillRect(16, 396, 992, 68);

  ctx.strokeStyle = '#c8ad78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const keyStartX = 340;
  const numKeys = 23;
  const keyW = 15;
  for (let k = 0; k < numKeys; k++) {
    const kx = keyStartX + k * keyW;
    ctx.fillStyle = 'rgba(236, 229, 214, 0.82)';
    ctx.fillRect(kx, 404, keyW - 2, 44);
  }
  for (let k = 0; k < numKeys - 1; k++) {
    const mod = k % 7;
    if (mod !== 2 && mod !== 6) {
      const kx = keyStartX + k * keyW + 10;
      ctx.fillStyle = '#0a0d16';
      ctx.fillRect(kx, 404, 9, 26);
    }
  }

  ctx.fillStyle = '#c8ad78';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('CLAUDE DEBUSSY  ·  SUITE BERGAMASQUE, L. 75', 56, 62);

  ctx.fillStyle = '#f5f1e8';
  ctx.font = 'italic 600 68px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Clair de Lune', 54, 132);

  ctx.fillStyle = '#c8ad78';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('SIDE A', 56, 245);
  ctx.fillStyle = 'rgba(245, 241, 232, 0.68)';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('D♭ MAJOR', 56, 270);
  ctx.fillText('9/8 RUBATO', 56, 294);
  ctx.fillText('FELT PIANO', 56, 318);

  ctx.fillStyle = '#c8ad78';
  ctx.fillText('NO. 01', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('CrO₂ · 90 MIN', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(200, 173, 120, 0.65)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawPassacagliaArtwork(ctx) {
  // 1. Deep nocturnal midnight-indigo & warm obsidian cosmos backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#050812');
  bg.addColorStop(0.5, '#0c1326');
  bg.addColorStop(1, '#120c1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Dual harmonic auras: ice-cyan & warm champagne gold around the waltzing couple stage
  const cyanAura = ctx.createRadialGradient(892, 210, 6, 892, 210, 185);
  cyanAura.addColorStop(0, 'rgba(102, 212, 255, 0.34)');
  cyanAura.addColorStop(0.45, 'rgba(102, 212, 255, 0.12)');
  cyanAura.addColorStop(1, 'rgba(5, 8, 18, 0)');
  ctx.fillStyle = cyanAura;
  ctx.fillRect(0, 0, 1024, 480);

  const goldAura = ctx.createRadialGradient(855, 145, 8, 855, 145, 170);
  goldAura.addColorStop(0, 'rgba(242, 198, 120, 0.26)');
  goldAura.addColorStop(0.5, 'rgba(212, 165, 90, 0.08)');
  goldAura.addColorStop(1, 'rgba(5, 8, 18, 0)');
  ctx.fillStyle = goldAura;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle starlight harmonic dust across the top sky
  const starCoords = [
    [540, 52, 1.4], [585, 84, 1.1], [630, 46, 1.6], [678, 72, 1.2],
    [725, 58, 1.8], [768, 92, 1.3], [818, 48, 1.5], [948, 64, 1.4],
    [965, 118, 1.2], [835, 355, 1.3], [962, 342, 1.5], [148, 192, 1.3]
  ];
  starCoords.forEach(([sx, sy, sr], idx) => {
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(130, 224, 255, 0.7)' : 'rgba(245, 212, 148, 0.7)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  });

  // 2. Optimal-Transport Geodesic Ribbons sweeping across the upper sky (x=510..875, y=55..148)
  ctx.save();
  for (let r = 0; r < 4; r++) {
    ctx.strokeStyle = r % 2 === 0
      ? `rgba(115, 216, 255, ${0.28 + r * 0.08})`
      : `rgba(240, 196, 120, ${0.26 + r * 0.08})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 515; x <= 870; x += 6) {
      const t = (x - 515) / 355;
      const y = 118 - Math.sin(t * Math.PI) * (36 - r * 7) + Math.sin(t * 9 + r * 1.4) * 5;
      if (x === 515) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 3. Fourier Epicycle Orbits behind the Waltzing Couple (Right Stage x=892, y=218)
  ctx.save();
  const cx = 892;
  const cy = 218;
  const rings = [
    { x: cx, y: cy, r: 78, color: 'rgba(235, 195, 120, 0.25)' },
    { x: cx + 22, y: cy - 28, r: 46, color: 'rgba(115, 216, 255, 0.30)' },
    { x: cx + 8, y: cy - 48, r: 22, color: 'rgba(245, 218, 165, 0.38)' }
  ];
  rings.forEach((ring) => {
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  // 4. Iconic 3D Calligraphic Line Sculpture: The Waltzing Couple (Scene I & VII)
  // Helper to stroke a calligraphic curve with cyan outer luminescence & warm ivory-cyan core
  function strokeCalligraphicPath(points, close = false, isGoldAccent = false) {
    if (points.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer glow pass
    ctx.strokeStyle = isGoldAccent ? 'rgba(242, 196, 115, 0.55)' : 'rgba(102, 212, 255, 0.62)';
    ctx.shadowColor = isGoldAccent ? '#f2c473' : '#66d4ff';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const mx = (prev[0] + curr[0]) * 0.5;
      const my = (prev[1] + curr[1]) * 0.5;
      ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last[0], last[1]);
    if (close) ctx.closePath();
    ctx.stroke();

    // Crisp luminous core pass
    ctx.shadowBlur = 4;
    ctx.strokeStyle = isGoldAccent ? '#fff3d6' : '#e8f9ff';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();
  }

  // Gentleman silhouette & waltz posture (left partner of the waltz)
  strokeCalligraphicPath([
    [872, 114], [863, 122], [864, 136], [873, 144], [879, 138], [876, 124]
  ], true);
  // Gentleman shoulders, tailored coat & torso
  strokeCalligraphicPath([
    [866, 148], [852, 168], [848, 206], [854, 248], [851, 296], [847, 344]
  ]);
  strokeCalligraphicPath([
    [874, 152], [877, 195], [874, 245], [876, 298], [880, 346]
  ]);
  // Gentleman leading arm raised to clasp her hand
  strokeCalligraphicPath([
    [868, 156], [884, 174], [898, 166], [906, 152]
  ], false, true);
  // Gentleman embrace arm around her waist
  strokeCalligraphicPath([
    [862, 170], [885, 192], [912, 196]
  ]);

  // Lady head in profile & flowing hair ribbon (right partner of the waltz)
  strokeCalligraphicPath([
    [920, 122], [912, 130], [914, 143], [924, 148], [931, 138], [928, 125]
  ], true);
  strokeCalligraphicPath([
    [928, 126], [942, 134], [952, 150], [948, 168]
  ], false, true);
  // Lady raised arm meeting his hand at (906, 152)
  strokeCalligraphicPath([
    [906, 152], [914, 164], [922, 156]
  ], false, true);
  // Lady bodice & arched waltz back
  strokeCalligraphicPath([
    [916, 154], [908, 182], [906, 206]
  ]);
  strokeCalligraphicPath([
    [928, 156], [930, 184], [926, 208]
  ]);

  // Swirling 3D Fourier Waltz Gown — cascading calligraphic contour ribbons
  const dressRibbons = [
    [[906, 206], [894, 242], [882, 286], [868, 336], [892, 348]],
    [[911, 207], [904, 246], [898, 294], [894, 346], [918, 354]],
    [[916, 208], [918, 248], [922, 298], [926, 350], [948, 346]],
    [[922, 208], [934, 246], [948, 292], [964, 338], [942, 348]],
    [[926, 208], [946, 240], [966, 280], [978, 322]]
  ];
  dressRibbons.forEach((ribbon, idx) => {
    strokeCalligraphicPath(ribbon, false, idx % 2 === 1);
  });

  // Swirling hemline harmonic wave connecting the gown folds in 3D space
  strokeCalligraphicPath([
    [866, 336], [884, 350], [906, 342], [928, 354], [952, 344], [976, 324]
  ], false, true);

  // 5. Lower Frieze: The 8 Scenes of a Life Harmonic Timeline (y=396..464)
  ctx.fillStyle = '#04060d';
  ctx.fillRect(16, 396, 992, 68);

  ctx.strokeStyle = '#d8b474';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  // Dual interweaving Fourier waves (cyan & gold) across the center of the frieze
  ctx.save();
  ctx.strokeStyle = 'rgba(102, 212, 255, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = 235; x <= 775; x += 3) {
    const u = ((x - 235) / 540) * Math.PI * 4;
    const y = 426 + Math.sin(u) * 10 + Math.cos(u * 2.5) * 4;
    if (x === 235) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 190, 116, 0.78)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = 235; x <= 775; x += 3) {
    const u = ((x - 235) / 540) * Math.PI * 4;
    const y = 426 - Math.sin(u) * 9 + Math.sin(u * 3.0) * 3.5;
    if (x === 235) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 8 Glowing Life-Variation Nodes (I through VIII)
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  numerals.forEach((num, idx) => {
    const nx = 255 + idx * (500 / 7);
    ctx.fillStyle = idx % 2 === 0 ? '#73d8ff' : '#f0c678';
    ctx.beginPath();
    ctx.arc(nx, 422, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(245, 240, 230, 0.72)';
    ctx.fillText(num, nx, 452);
  });
  ctx.restore();

  // 6. Editorial Typography & Archival Metadata
  ctx.fillStyle = '#e0bc7c';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('G. F. HANDEL  ·  HWV 432/6  ·  A LIFE IN 8 SCENES', 56, 62);

  ctx.save();
  ctx.fillStyle = '#f7f3eb';
  ctx.shadowColor = 'rgba(102, 212, 255, 0.28)';
  ctx.shadowBlur = 10;
  ctx.font = 'italic 600 68px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Passacaglia', 54, 132);
  ctx.restore();

  ctx.fillStyle = '#73d8ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('8 MOVEMENTS', 56, 242);
  ctx.fillStyle = 'rgba(247, 243, 235, 0.72)';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('G MINOR', 56, 268);
  ctx.fillText('3D FOURIER', 56, 292);
  ctx.fillText('LINE STORY', 56, 316);

  ctx.fillStyle = '#e0bc7c';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 02', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('∑ cₙ e^(inωt) · 8 VAR.', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(224, 188, 124, 0.68)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawNightDriveArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0c0c10');
  bg.addColorStop(0.58, '#171922');
  bg.addColorStop(1, '#261f18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle architectural brass astrolabe rings & warm alleyway lantern glow
  const glow = ctx.createRadialGradient(825, 165, 12, 825, 165, 120);
  glow.addColorStop(0, 'rgba(217, 150, 34, 0.48)');
  glow.addColorStop(0.55, 'rgba(217, 150, 34, 0.12)');
  glow.addColorStop(1, 'rgba(217, 150, 34, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(680, 30, 300, 290);

  ctx.strokeStyle = 'rgba(217, 150, 34, 0.78)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(825, 165, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 244, 240, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(825, 165, 78, 28, -0.32, 0, Math.PI * 2);
  ctx.stroke();

  // Reflecting basin band at base
  ctx.fillStyle = '#090a0e';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = 'rgba(217, 150, 34, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.fillStyle = '#d99622';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('ARCHITECTURAL STUDY  ·  TWILIGHT BASIN & ALLEYWAY', 56, 62);

  ctx.fillStyle = '#f5f4f0';
  ctx.font = 'italic 600 66px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Obsidian Courtyard', 54, 132);

  ctx.fillStyle = '#d99622';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('SIDE A', 56, 245);
  ctx.fillStyle = 'rgba(245, 244, 240, 0.68)';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('FELT PIANO & RAIN', 56, 270);
  ctx.fillText('THREE.JS PBR', 56, 294);

  ctx.fillStyle = '#d99622';
  ctx.fillText('NO. 03', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('MATTE OBSIDIAN · 60 FPS', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(217, 150, 34, 0.46)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawMountainViewArtwork(ctx) {
  // 1. Deep obsidian-slate & SF Bay emerald-teal cartographic backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#070c10');
  bg.addColorStop(0.55, '#0b1919');
  bg.addColorStop(1, '#102422');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle GIS topographic grid & SF Bay wetland stipple on right half
  ctx.save();
  ctx.strokeStyle = 'rgba(72, 219, 178, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 480; gx < 1000; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 40; gy < 390; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(480, gy);
    ctx.lineTo(1000, gy);
    ctx.stroke();
  }

  // SF Bay Wetlands radial glow in upper-right
  const bayGlow = ctx.createRadialGradient(855, 115, 10, 855, 115, 175);
  bayGlow.addColorStop(0, 'rgba(64, 214, 172, 0.28)');
  bayGlow.addColorStop(0.55, 'rgba(0, 210, 255, 0.10)');
  bayGlow.addColorStop(1, 'rgba(7, 12, 16, 0)');
  ctx.fillStyle = bayGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Shoreline Amphitheatre iconic white tensile twin peaks (right stage x=845, y=135)
  ctx.fillStyle = 'rgba(244, 241, 232, 0.92)';
  ctx.beginPath();
  ctx.moveTo(785, 156);
  ctx.quadraticCurveTo(812, 138, 826, 92);
  ctx.quadraticCurveTo(844, 132, 864, 96);
  ctx.quadraticCurveTo(878, 138, 906, 156);
  ctx.quadraticCurveTo(845, 168, 785, 156);
  ctx.closePath();
  ctx.fill();

  // Google Bay View Dragon-Scale Canopy diamond lattice (x=830..955, y=185..250)
  ctx.strokeStyle = 'rgba(238, 194, 118, 0.78)';
  ctx.lineWidth = 1.5;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const dx = 838 + c * 22 + (r % 2) * 11;
      const dy = 195 + r * 14;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 7);
      ctx.lineTo(dx + 10, dy);
      ctx.lineTo(dx, dy + 7);
      ctx.lineTo(dx - 10, dy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // US-101 & Caltrain Cyan Telemetry Corridors + Castro St Amber Spine
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(760, 255);
  ctx.lineTo(975, 315);
  ctx.moveTo(775, 282);
  ctx.lineTo(975, 342);
  ctx.stroke();

  ctx.strokeStyle = '#f3b659';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(815, 365);
  ctx.lineTo(895, 245);
  ctx.stroke();
  ctx.restore();

  // Lower Telemetry Frieze
  ctx.fillStyle = '#05090c';
  ctx.fillRect(16, 396, 992, 68);

  ctx.strokeStyle = '#d8b474';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  // Live telemetry bar ticks along bottom frieze
  for (let i = 0; i < 28; i++) {
    const bx = 280 + i * 16;
    const bh = 8 + Math.round(Math.abs(Math.sin(i * 0.65)) * 22);
    ctx.fillStyle = i % 3 === 0 ? '#42e6b5' : (i % 2 === 0 ? '#38e8ff' : '#e0bc7c');
    ctx.fillRect(bx, 442 - bh, 8, bh);
  }

  // Editorial Typography & GIS Metadata
  ctx.fillStyle = '#42e6b5';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('37.3861° N, 122.0839° W  ·  THE CITY IN 3D', 56, 62);

  ctx.fillStyle = '#f5f2ea';
  ctx.font = 'italic 600 64px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Mountain View', 54, 130);

  ctx.fillStyle = '#e0bc7c';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('3D MAP', 56, 242);
  ctx.fillStyle = 'rgba(245, 242, 234, 0.74)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('DAY & NIGHT', 56, 268);
  ctx.fillText('STREETS · PARKS · TREES', 56, 292);
  ctx.fillText('MOFFETT · GOOGLEPLEX', 56, 316);

  ctx.fillStyle = '#e0bc7c';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 04', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('OPENSTREETMAP · DAY & NIGHT', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(216, 180, 116, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawKronosArtwork(ctx) {
  // 1. Ink-black backdrop with a warm stage-light wash from the upper right
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0a0608');
  bg.addColorStop(0.6, '#140b0c');
  bg.addColorStop(1, '#1d0f0a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  const stageGlow = ctx.createRadialGradient(850, 120, 10, 850, 120, 240);
  stageGlow.addColorStop(0, 'rgba(255, 123, 25, 0.34)');
  stageGlow.addColorStop(0.5, 'rgba(224, 36, 36, 0.12)');
  stageGlow.addColorStop(1, 'rgba(10, 6, 8, 0)');
  ctx.fillStyle = stageGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // 2. Ben-Day halftone screen on the right half (comic-book print texture)
  ctx.save();
  ctx.fillStyle = 'rgba(255, 224, 66, 0.10)';
  for (let gy = 36; gy < 392; gy += 14) {
    for (let gx = 500; gx < 1000; gx += 14) {
      const r = 1.2 + ((gx + gy) % 42) / 42 * 2.4;
      ctx.beginPath();
      ctx.arc(gx + ((gy / 14) % 2) * 7, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Boombox silhouette: chassis, twin speaker cones, cassette deck and handle
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#120a0c';
  ctx.strokeStyle = '#ffe042';
  ctx.lineWidth = 4;
  roundedRectPath(ctx, 776, 112, 206, 118, 14);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(812, 112);
  ctx.quadraticCurveTo(879, 72, 946, 112);
  ctx.stroke();

  [818, 940].forEach((cx) => {
    ctx.fillStyle = '#e02424';
    ctx.beginPath();
    ctx.arc(cx, 171, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe042';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#0a0608';
    ctx.beginPath();
    ctx.arc(cx, 171, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff7b19';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 171, 25, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.fillStyle = '#24e5ff';
  roundedRectPath(ctx, 858, 150, 42, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#0a0608';
  ctx.beginPath();
  ctx.arc(869, 165, 5, 0, Math.PI * 2);
  ctx.arc(889, 165, 5, 0, Math.PI * 2);
  ctx.fill();

  // LED equaliser bars across the deck face
  for (let i = 0; i < 9; i++) {
    const bx = 858 + i * 5;
    const bh = 4 + Math.round(Math.abs(Math.sin(i * 1.3)) * 10);
    ctx.fillStyle = i % 3 === 0 ? '#ffe042' : (i % 2 === 0 ? '#ff7b19' : '#24e5ff');
    ctx.fillRect(bx, 206 - bh, 3, bh);
  }
  ctx.restore();

  // 4. Comic impact burst with the title call-out
  ctx.save();
  ctx.translate(870, 300);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#ffe042';
  ctx.strokeStyle = '#0a0608';
  ctx.lineWidth = 4;
  ctx.beginPath();
  const spikes = 14;
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 === 0 ? 74 : 46;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const px = Math.cos(a) * rad * 1.35;
    const py = Math.sin(a) * rad * 0.78;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e02424';
  ctx.font = '900 30px "Bangers", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KRA-KOOM!', 0, 11);
  ctx.restore();

  // 5. Lower frieze: beat grid at 92 BPM
  ctx.fillStyle = '#05030a';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ffe042';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let i = 0; i < 28; i++) {
    const bx = 280 + i * 16;
    const onBeat = i % 4 === 0;
    const bh = onBeat ? 30 : 8 + Math.round(Math.abs(Math.sin(i * 0.9)) * 14);
    ctx.fillStyle = onBeat ? '#ffe042' : (i % 2 === 0 ? '#e02424' : '#ff7b19');
    ctx.fillRect(bx, 442 - bh, 8, bh);
  }

  // 6. Editorial typography (left column, clear of the tape window)
  ctx.fillStyle = '#24e5ff';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('92 BPM  ·  3D CEL-SHADED RHYTHM BRAWLER', 56, 62);

  ctx.fillStyle = '#fff6d6';
  ctx.font = 'italic 600 64px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('DJ Kronos', 54, 130);

  ctx.fillStyle = '#ffe042';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('BOOMBOX BATTLE', 56, 242);
  ctx.fillStyle = 'rgba(255, 246, 214, 0.74)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('A · DODGE', 56, 268);
  ctx.fillText('S · PUNCH', 56, 292);
  ctx.fillText('D · KICK', 56, 316);

  ctx.fillStyle = '#ffe042';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 05', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('LYRIA 3.5 · BOSS TRACK', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 224, 66, 0.55)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawFlyingDutchmanArtwork(ctx) {
  // 1. Deep nocturnal sea-obsidian & verdigris bronze backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#060c0c');
  bg.addColorStop(0.55, '#0b1817');
  bg.addColorStop(1, '#122421');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Ectoplasmic turquoise furnace/sponson aura on right stage
  const aetherGlow = ctx.createRadialGradient(885, 220, 8, 885, 220, 185);
  aetherGlow.addColorStop(0, 'rgba(56, 217, 169, 0.34)');
  aetherGlow.addColorStop(0.5, 'rgba(56, 217, 169, 0.10)');
  aetherGlow.addColorStop(1, 'rgba(6, 12, 12, 0)');
  ctx.fillStyle = aetherGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Blueprint isometric drafting grid on right half
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 200, 134, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 520; gx < 1000; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 32);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 44; gy < 390; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(520, gy);
    ctx.lineTo(1000, gy);
    ctx.stroke();
  }

  // 2. Right Stage (x = 815..985): 3-Masted Steampunk Galleon Blueprint Silhouette
  // Ectoplasmic levitation ring on slipway floor
  ctx.strokeStyle = '#38d9a9';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(892, 326, 44, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56, 217, 169, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(892, 326, 62, 20, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 3-tier riveted galleon hull + high poop castle + forecastle + bowsprit
  ctx.fillStyle = '#0d1918';
  ctx.strokeStyle = '#e6c886';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(818, 252);
  ctx.lineTo(848, 252);
  ctx.lineTo(852, 272);
  ctx.lineTo(932, 272);
  ctx.lineTo(936, 260);
  ctx.lineTo(966, 260);
  ctx.lineTo(960, 298);
  ctx.lineTo(826, 298);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bowsprit & hanging ghost-lantern
  ctx.beginPath();
  ctx.moveTo(966, 266);
  ctx.lineTo(992, 252);
  ctx.moveTo(988, 254);
  ctx.lineTo(988, 268);
  ctx.stroke();
  ctx.fillStyle = '#38d9a9';
  ctx.beginPath();
  ctx.arc(988, 271, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Three stepped masts (mizzen, mainmast, foremast) + fighting tops + square yards
  const masts = [
    { x: 836, y0: 252, y1: 148, yTop: 184, yards: [212, 170], span: 18 },
    { x: 888, y0: 272, y1: 102, yTop: 152, yards: [196, 136], span: 28 },
    { x: 948, y0: 260, y1: 132, yTop: 172, yards: [204, 158], span: 22 }
  ];
  masts.forEach((m) => {
    ctx.strokeStyle = '#f2ede0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(m.x, m.y0);
    ctx.lineTo(m.x, m.y1);
    ctx.stroke();

    // Crow's nest fighting top
    ctx.fillStyle = '#122421';
    ctx.strokeStyle = '#e6c886';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(m.x, m.yTop, 8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Horizontal square yards
    ctx.strokeStyle = '#e6c886';
    ctx.lineWidth = 2.0;
    m.yards.forEach((yy, idx) => {
      const s = idx === 0 ? m.span : m.span * 0.78;
      ctx.beginPath();
      ctx.moveTo(m.x - s, yy - 5);
      ctx.lineTo(m.x + s, yy + 5);
      ctx.stroke();
    });
  });

  // Midship compound smokestack funnel & glowing plume
  ctx.fillStyle = '#152926';
  ctx.strokeStyle = '#38d9a9';
  ctx.lineWidth = 2.0;
  ctx.fillRect(908, 214, 12, 58);
  ctx.strokeRect(908, 214, 12, 58);

  // Sidewheel paddle-sponson wheel
  ctx.fillStyle = '#091211';
  ctx.strokeStyle = '#e6c886';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(892, 288, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(892 - Math.cos(a) * 15, 288 - Math.sin(a) * 15);
    ctx.lineTo(892 + Math.cos(a) * 15, 288 + Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Lower Frieze: Bourdon Gauge Pressure Scale
  ctx.fillStyle = '#040808';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#e6c886';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let i = 0; i < 29; i++) {
    const bx = 276 + i * 16;
    const major = i % 4 === 0;
    const bh = major ? 26 : 12;
    ctx.fillStyle = major ? '#38d9a9' : 'rgba(230, 200, 134, 0.68)';
    ctx.fillRect(bx, 442 - bh, 3, bh);
  }

  // 4. Editorial Typography & Archival Metadata
  ctx.fillStyle = '#38d9a9';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('AETHERIC NAUTICAL RIG, 1889  ·  3D ORBIT & BLUEPRINT', 56, 62);

  ctx.fillStyle = '#f5f2ea';
  ctx.font = 'italic 600 60px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Flying Dutchman', 54, 128);

  ctx.fillStyle = '#e6c886';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('AETHER GALLEON', 56, 242);
  ctx.fillStyle = 'rgba(245, 242, 234, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('15.5 BAR · 42 TF', 56, 268);
  ctx.fillText('LIGHT & DARK MODE', 56, 292);
  ctx.fillText('3D PAN & ZOOM', 56, 316);

  ctx.fillStyle = '#e6c886';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 06', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('LIGHT / DARK · 3D ORBIT', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(230, 200, 134, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawPirateFrequencyArtwork(ctx) {
  // 1. Deep nocturnal indigo-to-sunset broadcast sky backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0b0719');
  bg.addColorStop(0.52, '#220e38');
  bg.addColorStop(0.84, '#681938');
  bg.addColorStop(1, '#b83714');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Sunset FM transmitter radial wash on the upper-right flank
  const sunsetGlow = ctx.createRadialGradient(904, 138, 8, 904, 138, 195);
  sunsetGlow.addColorStop(0, 'rgba(255, 224, 66, 0.34)');
  sunsetGlow.addColorStop(0.45, 'rgba(255, 107, 26, 0.22)');
  sunsetGlow.addColorStop(0.75, 'rgba(0, 240, 255, 0.10)');
  sunsetGlow.addColorStop(1, 'rgba(11, 7, 25, 0)');
  ctx.fillStyle = sunsetGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Zine diagonal speed-screen texture across upper-right sky
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 66, 0.08)';
  ctx.lineWidth = 1.2;
  for (let sx = 540; sx < 1020; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, 28);
    ctx.lineTo(sx - 64, 160);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Right Flank (x = 825..985): Pirate Radio Mast, FM Wave Rings & Cassette Hoverboard Deck
  ctx.save();
  const mastX = 906;
  const beaconY = 104;

  // Concentric cyan & gold FM broadcast wave arcs radiating from tower beacon
  [24, 40, 56, 72].forEach((rad, i) => {
    ctx.strokeStyle = i % 2 === 0 ? '#00f0ff' : '#ffe042';
    ctx.lineWidth = i < 2 ? 2.6 : 1.9;
    ctx.beginPath();
    ctx.arc(mastX, beaconY, rad, -0.58, 0.58);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mastX, beaconY, rad, Math.PI - 0.58, Math.PI + 0.58);
    ctx.stroke();
  });

  // Steel-ink & gold lattice broadcast tower
  ctx.strokeStyle = '#ffe042';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(mastX - 28, 268);
  ctx.lineTo(mastX - 4, beaconY + 8);
  ctx.moveTo(mastX + 28, 268);
  ctx.lineTo(mastX + 4, beaconY + 8);
  ctx.moveTo(mastX, beaconY + 8);
  ctx.lineTo(mastX, beaconY - 12);
  ctx.stroke();

  // Lattice cross-bracing struts
  ctx.strokeStyle = 'rgba(248, 247, 255, 0.82)';
  ctx.lineWidth = 1.6;
  const tiers = [
    [136, 8],
    [168, 13],
    [202, 18],
    [236, 23]
  ];
  for (let t = 0; t < tiers.length; t++) {
    const [ty, halfSpan] = tiers[t];
    ctx.beginPath();
    ctx.moveTo(mastX - halfSpan, ty);
    ctx.lineTo(mastX + halfSpan, ty);
    if (t < tiers.length - 1) {
      const [ny, nextSpan] = tiers[t + 1];
      ctx.moveTo(mastX - halfSpan, ty);
      ctx.lineTo(mastX + nextSpan, ny);
      ctx.moveTo(mastX + halfSpan, ty);
      ctx.lineTo(mastX - nextSpan, ny);
    }
    ctx.stroke();
  }

  // Hot-magenta & cyan transmitter beacon bulb
  ctx.fillStyle = '#ff2a85';
  ctx.beginPath();
  ctx.arc(mastX, beaconY, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mastX, beaconY, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Neon overpass grind rail + spark burst beneath hoverboard
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(826, 356);
  ctx.lineTo(984, 326);
  ctx.stroke();

  // Grind sparks at contact point
  ctx.strokeStyle = '#ffe042';
  ctx.lineWidth = 2.2;
  [
    [872, 344, 846, 334],
    [876, 344, 854, 362],
    [934, 334, 958, 348]
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  });

  // Angled cel-shaded Cassette Hoverboard Deck
  ctx.save();
  ctx.translate(906, 314);
  ctx.rotate(-0.18);

  // Anti-grav cyan thruster pads under nose & tail
  [-50, 50].forEach((tx) => {
    ctx.strokeStyle = '#1aff9c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(tx, 18, 15, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Hoverboard deck body with ink outline
  ctx.fillStyle = '#ff6b1a';
  ctx.strokeStyle = '#09080f';
  ctx.lineWidth = 4;
  roundedRectPath(ctx, -74, -18, 148, 34, 16);
  ctx.fill();
  ctx.stroke();

  // Yellow zine racing stripe + embedded twin cassette reels
  ctx.fillStyle = '#ffe042';
  roundedRectPath(ctx, -54, -10, 108, 18, 7);
  ctx.fill();

  [-22, 22].forEach((rx) => {
    ctx.fillStyle = '#09080f';
    ctx.beginPath();
    ctx.arc(rx, -1, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.restore();
  ctx.restore();

  // 3. Lower Frieze (y = 396..464): 4-Stem Spectrum Analyzer (DRUMS · BASS · RHODES · LEAD)
  ctx.fillStyle = '#070510';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ffe042';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const stems = [
    { name: 'DRUMS', color: '#ff6b1a', bars: [26, 18, 30, 14, 24] },
    { name: 'BASS', color: '#00f0ff', bars: [22, 28, 20, 26, 16] },
    { name: 'RHODES', color: '#ffe042', bars: [16, 24, 29, 21, 18] },
    { name: 'LEAD', color: '#ff2a85', bars: [20, 31, 25, 28, 22] }
  ];
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  stems.forEach((stem, sIdx) => {
    const groupX = 258 + sIdx * 126;
    stem.bars.forEach((bh, bIdx) => {
      const bx = groupX + bIdx * 14;
      ctx.fillStyle = stem.color;
      ctx.fillRect(bx, 439 - bh, 9, bh);
      ctx.fillStyle = '#fff8e7';
      ctx.fillRect(bx, 436 - bh, 9, 2);
    });
    ctx.fillStyle = 'rgba(248, 247, 255, 0.84)';
    ctx.fillText(stem.name, groupX + 32, 455);
  });
  ctx.restore();

  // 4. Editorial / Pirate Zine Typography
  ctx.fillStyle = '#00f0ff';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('107.7 FM // MOUNTAIN VIEW  ·  BOOTLEG COURIER', 56, 62);

  // Zine offset ink + hot-tangerine print shadow on bold italic title
  ctx.save();
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillStyle = '#09080f';
  ctx.fillText('Pirate Frequency', 58, 134);
  ctx.fillStyle = '#ff6b1a';
  ctx.fillText('Pirate Frequency', 56, 132);
  ctx.fillStyle = '#fff8e7';
  ctx.fillText('Pirate Frequency', 54, 130);
  ctx.restore();

  // Left-flank metadata (strictly clear of winX = 216)
  ctx.fillStyle = '#ffe042';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('107.7 FM LIVE', 56, 242);
  ctx.fillStyle = 'rgba(248, 247, 255, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('HOVERBOARD', 56, 268);
  ctx.fillText('RAIL GRIND', 56, 292);
  ctx.fillText('ON-BEAT DROP', 56, 316);

  ctx.fillStyle = '#ffe042';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 07', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('118 BPM · 4-STEM', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 224, 66, 0.68)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawAetherBroadsideArtwork(ctx) {
  // 1. Dark Admiralty Slate-Emerald Technical Plate Backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#050b0a');
  bg.addColorStop(0.55, '#0c1c19');
  bg.addColorStop(1, '#16302a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle brass & aether glow over right gunnery plate
  const plateGlow = ctx.createRadialGradient(904, 195, 10, 904, 195, 195);
  plateGlow.addColorStop(0, 'rgba(56, 217, 169, 0.26)');
  plateGlow.addColorStop(0.55, 'rgba(224, 188, 117, 0.14)');
  plateGlow.addColorStop(1, 'rgba(5, 11, 10, 0)');
  ctx.fillStyle = plateGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Isometric X-Ray CAD drafting grid on right plate
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 188, 117, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 520; gx < 1000; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 32);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 44; gy < 390; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(520, gy);
    ctx.lineTo(1000, gy);
    ctx.stroke();
  }

  // 2. Right Flank Upper (x = 825..985, y = 78..236): Drafted Compass Rose + 6-Gun Trajectory Fan
  const roseX = 906;
  const roseY = 156;

  // Concentric brass compass rings
  ctx.strokeStyle = 'rgba(224, 188, 117, 0.78)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(roseX, roseY, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56, 217, 169, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(roseX, roseY, 42, 0, Math.PI * 2);
  ctx.stroke();

  // 16 azimuth degree ticks around outer rose
  ctx.strokeStyle = '#e0bc75';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r0 = i % 4 === 0 ? 45 : 49;
    ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(roseX + Math.cos(a) * r0, roseY + Math.sin(a) * r0);
    ctx.lineTo(roseX + Math.cos(a) * 54, roseY + Math.sin(a) * 54);
    ctx.stroke();
  }

  // 8-point drafted compass star
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const tipR = i % 2 === 0 ? 36 : 22;
    ctx.strokeStyle = i % 2 === 0 ? '#f4f0e6' : 'rgba(224, 188, 117, 0.75)';
    ctx.lineWidth = i % 2 === 0 ? 2.0 : 1.3;
    ctx.beginPath();
    ctx.moveTo(roseX, roseY);
    ctx.lineTo(roseX + Math.cos(a) * tipR, roseY + Math.sin(a) * tipR);
    ctx.stroke();
  }

  // 6-Gun Starboard Broadside Parabolic Trajectory Fan arcing right-upward
  for (let g = 0; g < 6; g++) {
    const spread = (g - 2.5) * 0.14;
    const startX = roseX - 10;
    const startY = roseY + (g - 2.5) * 5.5;
    const endX = roseX + Math.cos(-0.22 + spread) * 70;
    const endY = roseY + Math.sin(-0.22 + spread) * 66;
    const ctrlX = (startX + endX) * 0.5 + 8;
    const ctrlY = (startY + endY) * 0.5 - 12;

    ctx.strokeStyle = g % 2 === 0 ? 'rgba(255, 174, 82, 0.88)' : 'rgba(56, 217, 169, 0.82)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.stroke();

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(endX, endY, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top-down galleon hull icon at center of compass rose
  ctx.fillStyle = '#091513';
  ctx.strokeStyle = '#e0bc75';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(roseX, roseY - 18);
  ctx.quadraticCurveTo(roseX + 9, roseY - 4, roseX + 7, roseY + 16);
  ctx.lineTo(roseX - 7, roseY + 16);
  ctx.quadraticCurveTo(roseX - 9, roseY - 4, roseX, roseY - 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. Right Flank Lower (x = 842..970, y = 250..366): 15.5-Bar Scotch Boiler Gauge Dial
  const dialX = 906;
  const dialY = 312;
  const dialR = 46;

  ctx.fillStyle = '#081210';
  ctx.strokeStyle = '#e0bc75';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Green operating arc (0..15.5 bar) + crimson 19.5 bar overpressure arc
  ctx.strokeStyle = '#38d9a9';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR - 8, Math.PI * 0.78, Math.PI * 1.88);
  ctx.stroke();

  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR - 8, Math.PI * 1.90, Math.PI * 2.22);
  ctx.stroke();

  // Gauge needle pointing to 15.5 BAR
  const needleAngle = Math.PI * 1.84;
  ctx.strokeStyle = '#f4f0e6';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(dialX, dialY);
  ctx.lineTo(dialX + Math.cos(needleAngle) * (dialR - 13), dialY + Math.sin(needleAngle) * (dialR - 13));
  ctx.stroke();

  ctx.fillStyle = '#e0bc75';
  ctx.beginPath();
  ctx.arc(dialX, dialY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f4f0e6';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('15.5 BAR', dialX, dialY + 26);
  ctx.textAlign = 'left';
  ctx.restore();

  // 4. Lower Frieze (y = 396..464): 15.5-Bar Boiler Allocation Pips (PROP · LIFT · ORD)
  ctx.fillStyle = '#040908';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#e0bc75';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const channels = [
    { label: 'PROP', lit: 5, total: 6, color: '#38d9a9' },
    { label: 'LIFT', lit: 4, total: 6, color: '#6b9bff' },
    { label: 'ORD', lit: 6, total: 6, color: '#f4c867' }
  ];
  ctx.save();
  ctx.font = '600 12px "JetBrains Mono", monospace';
  channels.forEach((ch, cIdx) => {
    const baseX = 252 + cIdx * 172;
    ctx.fillStyle = '#e0bc75';
    ctx.fillText(ch.label, baseX, 435);
    for (let p = 0; p < ch.total; p++) {
      const px = baseX + 46 + p * 16;
      const py = 421;
      if (p < ch.lit) {
        ctx.fillStyle = ch.color;
        ctx.fillRect(px, py, 11, 18);
      } else {
        ctx.strokeStyle = 'rgba(224, 188, 117, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(px, py, 11, 18);
      }
    }
  });
  ctx.restore();

  // 5. Editorial Typography & Admiralty Plate Metadata
  ctx.fillStyle = '#38d9a9';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('CLOUD-SEA TACTICAL DUEL, 1889  ·  3D & CAD X-RAY', 56, 62);

  ctx.fillStyle = '#f4f0e6';
  ctx.font = 'italic 600 60px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Aether Broadside', 54, 128);

  ctx.fillStyle = '#e0bc75';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('6-GUN VOLLEY', 56, 242);
  ctx.fillStyle = 'rgba(244, 240, 230, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('15.5 BAR BOILER', 56, 268);
  ctx.fillText('4 NAVAL WAVES', 56, 292);
  ctx.fillText('X-RAY REPAIR', 56, 316);

  ctx.fillStyle = '#e0bc75';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 08', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('3D HELM · X-RAY CAD', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(224, 188, 117, 0.65)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawHarmonicLockArtwork(ctx) {
  // 1. Deep Void-Cyan Phosphor Vector Backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#03050c');
  bg.addColorStop(0.55, '#061329');
  bg.addColorStop(1, '#0b2242');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Dual synesthetic bloom auras: crimson-magenta boss core + cyan reticle
  const bossAura = ctx.createRadialGradient(906, 124, 6, 906, 124, 150);
  bossAura.addColorStop(0, 'rgba(255, 42, 133, 0.36)');
  bossAura.addColorStop(0.5, 'rgba(255, 209, 102, 0.14)');
  bossAura.addColorStop(1, 'rgba(3, 5, 12, 0)');
  ctx.fillStyle = bossAura;
  ctx.fillRect(0, 0, 1024, 480);

  const reticleAura = ctx.createRadialGradient(906, 298, 6, 906, 298, 140);
  reticleAura.addColorStop(0, 'rgba(0, 240, 255, 0.30)');
  reticleAura.addColorStop(0.55, 'rgba(26, 255, 178, 0.10)');
  reticleAura.addColorStop(1, 'rgba(3, 5, 12, 0)');
  ctx.fillStyle = reticleAura;
  ctx.fillRect(0, 0, 1024, 480);

  // Perspective phosphor spline lattice across right void
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.11)';
  ctx.lineWidth = 1;
  for (let gx = 520; gx <= 996; gx += 34) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 40; gy <= 388; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(520, gy);
    ctx.lineTo(996, gy);
    ctx.stroke();
  }

  // 2. Right Flank (x = 825..985): 8-Octagon Paint-Lock Reticle + Bézier Homing Salvo -> Boss Core
  const bossX = 906;
  const bossY = 122;
  const retX = 906;
  const retY = 298;
  const retR = 44;

  // Curving Magenta / Cyan / Gold Bézier Homing Ribbons from 8 octagon nodes to SERAPH-IX core
  const ribbonColors = [
    '#00f0ff', '#ff2a85', '#ffd166', '#1affb2',
    '#00f0ff', '#ff2a85', '#ffd166', '#1affb2'
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const sx = retX + Math.cos(a) * retR;
    const sy = retY + Math.sin(a) * retR;
    const side = sx >= retX ? 1 : -1;
    const bow = (i % 2 === 0 ? 48 : 30) * side;
    const midX = (sx + bossX) * 0.5 + bow;
    const midY = (sy + bossY) * 0.5;

    ctx.strokeStyle = ribbonColors[i];
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(midX, midY, bossX, bossY);
    ctx.stroke();
  }

  // Icosahedral Boss Core (SERAPH-IX) at (bossX, bossY)
  const icoOuterR = 34;
  const icoInnerR = 17;
  const outerPts = [];
  const innerPts = [];
  for (let v = 0; v < 6; v++) {
    const oa = (v / 6) * Math.PI * 2 - Math.PI / 2;
    const ia = oa + Math.PI / 6;
    outerPts.push([bossX + Math.cos(oa) * icoOuterR, bossY + Math.sin(oa) * icoOuterR]);
    innerPts.push([bossX + Math.cos(ia) * icoInnerR, bossY + Math.sin(ia) * icoInnerR]);
  }

  // Faceted wireframe cage
  ctx.fillStyle = 'rgba(12, 18, 38, 0.85)';
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  outerPts.forEach(([px, py], idx) => {
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let v = 0; v < 6; v++) {
    const [ox, oy] = outerPts[v];
    const [ix, iy] = innerPts[v];
    const [nx, ny] = innerPts[(v + 5) % 6];
    ctx.moveTo(ox, oy);
    ctx.lineTo(ix, iy);
    ctx.moveTo(ox, oy);
    ctx.lineTo(nx, ny);
    ctx.moveTo(ix, iy);
    ctx.lineTo(innerPts[(v + 1) % 6][0], innerPts[(v + 1) % 6][1]);
  }
  ctx.stroke();

  // Singularity magenta core
  ctx.fillStyle = '#ff2a85';
  ctx.beginPath();
  ctx.arc(bossX, bossY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f9ff';
  ctx.beginPath();
  ctx.arc(bossX, bossY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 8-Octagon Paint-Lock Reticle at (retX, retY)
  [retR, retR * 0.58].forEach((radius, rIdx) => {
    ctx.strokeStyle = rIdx === 0 ? '#00f0ff' : '#ffd166';
    ctx.lineWidth = rIdx === 0 ? 2.4 : 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2 + (rIdx * Math.PI) / 8;
      const vx = retX + Math.cos(a) * radius;
      const vy = retY + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
  });

  // 8 Paint-Lock Octet Nodes + center crosshair
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const vx = retX + Math.cos(a) * retR;
    const vy = retY + Math.sin(a) * retR;
    ctx.fillStyle = ribbonColors[i];
    ctx.beginPath();
    ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#e8f9ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(retX - 9, retY);
  ctx.lineTo(retX + 9, retY);
  ctx.moveTo(retX, retY - 9);
  ctx.lineTo(retX, retY + 9);
  ctx.stroke();
  ctx.restore();

  // 3. Lower Frieze (y = 396..464): 16-Step Quantized Harmonic Pulse Sequencer Grid
  ctx.fillStyle = '#02040a';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  // 16th-note step matrix (3 harmonic voices x 16 steps across x = 254..746)
  const voiceRows = [
    { y: 409, color: '#00f0ff', pattern: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1] },
    { y: 424, color: '#ffd166', pattern: [0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { y: 439, color: '#ff2a85', pattern: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1] }
  ];
  for (let step = 0; step < 16; step++) {
    const sx = 254 + step * 31;
    const isBeat = step % 4 === 0;
    voiceRows.forEach((row) => {
      if (row.pattern[step]) {
        ctx.fillStyle = row.color;
        ctx.fillRect(sx, row.y, 22, 10);
      } else {
        ctx.strokeStyle = isBeat ? 'rgba(0, 240, 255, 0.42)' : 'rgba(232, 249, 255, 0.16)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(sx, row.y, 22, 10);
      }
    });
  }

  // 4. Editorial Typography & Synesthetic Telemetry Metadata
  ctx.fillStyle = '#00f0ff';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('SYNESTHETIC SPLINE SHOOTER  ·  QUANTIZED 124 BPM', 56, 62);

  ctx.save();
  ctx.fillStyle = '#e8f9ff';
  ctx.shadowColor = 'rgba(0, 240, 255, 0.38)';
  ctx.shadowBlur = 12;
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Harmonic Lock', 54, 130);
  ctx.restore();

  ctx.fillStyle = '#ffd166';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('PAINT-LOCK', 56, 242);
  ctx.fillStyle = 'rgba(232, 249, 255, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('3 EVO FORMS', 56, 268);
  ctx.fillText('4 SPLINE AREAS', 56, 292);
  ctx.fillText('1/16 QUANTIZED', 56, 316);

  ctx.fillStyle = '#00f0ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 09', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('8-LOCK · SERAPH-IX', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(0, 240, 255, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 10 — BEAUFORT 12: STORMFOIL ─────────────────────────────────────────
function drawBeaufort12Artwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#030a12');
  bg.addColorStop(0.55, '#071d29');
  bg.addColorStop(1, '#0e3a42');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Backlit emerald wave-crest & lightning atmospheric aura on right stage
  const stormGlow = ctx.createRadialGradient(904, 152, 8, 904, 152, 210);
  stormGlow.addColorStop(0, 'rgba(130, 248, 255, 0.34)');
  stormGlow.addColorStop(0.45, 'rgba(26, 214, 174, 0.18)');
  stormGlow.addColorStop(1, 'rgba(3, 10, 18, 0)');
  ctx.fillStyle = stormGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Crimson SOS flare glow on right horizon
  const flareGlow = ctx.createRadialGradient(962, 224, 3, 962, 224, 72);
  flareGlow.addColorStop(0, 'rgba(255, 59, 82, 0.65)');
  flareGlow.addColorStop(0.5, 'rgba(255, 92, 66, 0.18)');
  flareGlow.addColorStop(1, 'rgba(3, 10, 18, 0)');
  ctx.fillStyle = flareGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Diagonal wind-driven squall rain streaks across upper-right
  ctx.save();
  ctx.strokeStyle = 'rgba(176, 244, 255, 0.16)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const rx = 560 + i * 20;
    const ry = 36 + (i * 37) % 140;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 18, ry + 54);
    ctx.stroke();
  }

  // Volumetric thunderhead cloud silhouettes at top right (x=820..992)
  ctx.fillStyle = 'rgba(13, 35, 48, 0.92)';
  [
    [852, 88, 34], [892, 76, 42], [936, 86, 36], [968, 98, 28], [876, 104, 32]
  ].forEach(([cx, cy, r]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Electric cyan-white forked lightning bolt piercing thunderhead
  ctx.strokeStyle = '#dffcff';
  ctx.shadowColor = '#4ef5e2';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(906, 62);
  ctx.lineTo(892, 114);
  ctx.lineTo(914, 130);
  ctx.lineTo(886, 198);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(904, 122);
  ctx.lineTo(930, 162);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Crimson SOS flare buoy + rising smoke ribbon
  ctx.fillStyle = '#ff3b52';
  ctx.beginPath();
  ctx.arc(962, 224, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5f7';
  ctx.beginPath();
  ctx.arc(962, 224, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Layered backlit emerald Gerstner swells (x=814..996)
  const waveBands = [
    { y0: 256, amp: 14, color: '#0d4f57', foam: 'rgba(148, 255, 232, 0.55)' },
    { y0: 292, amp: 18, color: '#11706d', foam: 'rgba(180, 255, 240, 0.78)' },
    { y0: 332, amp: 20, color: '#0a333e', foam: 'rgba(232, 255, 252, 0.90)' }
  ];
  waveBands.forEach((w, wIdx) => {
    ctx.beginPath();
    ctx.moveTo(814, 392);
    for (let x = 814; x <= 996; x += 6) {
      const t = (x - 814) / 182;
      const y = w.y0 - Math.sin(t * Math.PI * 1.45 + wIdx * 1.2) * w.amp
        - Math.sin(t * Math.PI * 3.1 + wIdx) * (w.amp * 0.25);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(996, 392);
    ctx.closePath();
    ctx.fillStyle = w.color;
    ctx.fill();

    ctx.strokeStyle = w.foam;
    ctx.lineWidth = wIdx === 2 ? 2.8 : 2.0;
    ctx.beginPath();
    for (let x = 814; x <= 996; x += 6) {
      const t = (x - 814) / 182;
      const y = w.y0 - Math.sin(t * Math.PI * 1.45 + wIdx * 1.2) * w.amp
        - Math.sin(t * Math.PI * 3.1 + wIdx) * (w.amp * 0.25);
      if (x === 814) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });

  // SAR-12 Hydrofoil silhouette cresting the wave at (894, 266)
  ctx.save();
  ctx.translate(894, 264);
  ctx.rotate(-0.24);
  // Hydrofoil submerged struts + wing
  ctx.strokeStyle = '#5ff5d2';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-22, 10);
  ctx.lineTo(-28, 30);
  ctx.moveTo(22, 10);
  ctx.lineTo(28, 30);
  ctx.moveTo(-36, 30);
  ctx.lineTo(36, 30);
  ctx.stroke();
  // Deep-V white/rescue-orange hull
  ctx.fillStyle = '#f2f7f7';
  ctx.beginPath();
  ctx.moveTo(-48, 8);
  ctx.lineTo(44, 6);
  ctx.lineTo(62, -6);
  ctx.lineTo(14, -8);
  ctx.lineTo(-10, -20);
  ctx.lineTo(-34, -18);
  ctx.lineTo(-48, -2);
  ctx.closePath();
  ctx.fill();
  // Rescue orange stripe + cyan cockpit glass
  ctx.fillStyle = '#ff542e';
  ctx.fillRect(-38, -2, 74, 6);
  ctx.fillStyle = '#092533';
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.lineTo(12, -16);
  ctx.lineTo(20, -6);
  ctx.lineTo(-16, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Lower Frieze: Beaufort Force 1–12 Wind Scale Bar
  ctx.fillStyle = '#02070c';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#5ff5d2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let b = 0; b < 12; b++) {
    const bx = 266 + b * 40;
    const bh = 8 + b * 2.5;
    ctx.fillStyle = b < 6 ? '#38d9a9' : (b < 10 ? '#ffd166' : '#ff3b52');
    ctx.fillRect(bx, 444 - bh, 26, bh);
  }

  // Editorial Typography
  ctx.fillStyle = '#5ff5d2';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  OPEN-OCEAN STORM HYDROFOIL RESCUE', 56, 62);

  ctx.fillStyle = '#f2fbf9';
  ctx.font = 'italic 600 60px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Beaufort 12', 54, 128);

  ctx.fillStyle = '#5ff5d2';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('SAR-12 FOIL', 56, 242);
  ctx.fillStyle = 'rgba(242, 251, 249, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('6M GERSTNER', 56, 268);
  ctx.fillText('VOLUMETRICS', 56, 292);
  ctx.fillText('WIPER LENS', 56, 316);

  ctx.fillStyle = '#5ff5d2';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 10', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · FORCE-12', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(95, 245, 210, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 11 — THERMOSPHERE ───────────────────────────────────────────────────
function drawThermosphereArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 0, 480);
  bg.addColorStop(0, '#040716');
  bg.addColorStop(0.45, '#0e2452');
  bg.addColorStop(0.76, '#6e341e');
  bg.addColorStop(1, '#29100c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Orbital plasma glow & Mie golden sunset rim
  const plasmaGlow = ctx.createRadialGradient(898, 178, 6, 898, 178, 165);
  plasmaGlow.addColorStop(0, 'rgba(255, 224, 148, 0.45)');
  plasmaGlow.addColorStop(0.45, 'rgba(255, 118, 42, 0.24)');
  plasmaGlow.addColorStop(1, 'rgba(4, 7, 22, 0)');
  ctx.fillStyle = plasmaGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Orbital starfield in upper sky
  [
    [548, 48, 1.3], [612, 74, 1.1], [678, 46, 1.6], [744, 68, 1.2],
    [826, 54, 1.4], [952, 62, 1.5], [976, 94, 1.1]
  ].forEach(([sx, sy, sr]) => {
    ctx.fillStyle = 'rgba(220, 238, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Curved planetary Rayleigh limb across right stage
  ctx.strokeStyle = '#6ec8ff';
  ctx.shadowColor = '#46b0ff';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(906, 498, 386, -Math.PI * 0.64, -Math.PI * 0.36);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Stratified red-rock sandstone canyon mesas (x=814..996, y=268..392)
  ctx.fillStyle = '#471a12';
  ctx.beginPath();
  ctx.moveTo(814, 392);
  ctx.lineTo(814, 282);
  ctx.lineTo(846, 268);
  ctx.lineTo(870, 296);
  ctx.lineTo(892, 338);
  ctx.lineTo(920, 338);
  ctx.lineTo(942, 276);
  ctx.lineTo(976, 260);
  ctx.lineTo(996, 272);
  ctx.lineTo(996, 392);
  ctx.closePath();
  ctx.fill();

  // Geological strata contour lines across the canyon walls
  ctx.strokeStyle = 'rgba(255, 168, 92, 0.42)';
  ctx.lineWidth = 1.4;
  for (let sy = 286; sy <= 372; sy += 14) {
    ctx.beginPath();
    ctx.moveTo(818, sy);
    ctx.lineTo(874, sy + 6);
    ctx.moveTo(932, sy + 4);
    ctx.lineTo(992, sy - 4);
    ctx.stroke();
  }

  // Golden volumetric cloud river floating across the gorge
  ctx.fillStyle = 'rgba(255, 206, 140, 0.28)';
  ctx.beginPath();
  ctx.ellipse(904, 248, 86, 16, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Delta-wing interceptor diving through incandescent plasma bow-shock + Mach cone
  ctx.save();
  ctx.translate(904, 186);
  ctx.rotate(0.62);

  // Plasma bow-shock arc
  ctx.strokeStyle = '#ff8b38';
  ctx.shadowColor = '#ff6a1a';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-46, -24);
  ctx.quadraticCurveTo(44, 0, -46, 24);
  ctx.stroke();
  ctx.strokeStyle = '#fff5d6';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Prandtl-Glauert Mach vapor condensation rings
  ctx.strokeStyle = 'rgba(232, 246, 255, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 8, 30, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Faceted delta-wing fuselage
  ctx.fillStyle = '#edf3fa';
  ctx.strokeStyle = '#09152b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.lineTo(-26, -24);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-26, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Lower Frieze: Orbital Altitude & Mach Descent Curve
  ctx.fillStyle = '#040610';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ff9b4a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = '#6ec8ff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(256, 412);
  ctx.bezierCurveTo(385, 412, 465, 444, 742, 444);
  ctx.stroke();
  const altLabels = ['18 KM', 'PLASMA', 'CLOUDS', 'MACH 1.4'];
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  altLabels.forEach((lbl, idx) => {
    const ax = 286 + idx * 144;
    ctx.fillStyle = idx === 1 ? '#ff9b4a' : '#cde4ff';
    ctx.fillText(lbl, ax, 456);
    ctx.fillRect(ax - 1, 416, 2, 16);
  });
  ctx.restore();

  // Editorial Typography
  ctx.fillStyle = '#ff9b4a';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  ORBITAL-TO-CANYON SUPERSONIC SLALOM', 56, 62);

  ctx.fillStyle = '#faf5ec';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Thermosphere', 54, 130);

  ctx.fillStyle = '#6ec8ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('18 KM DROP', 56, 242);
  ctx.fillStyle = 'rgba(250, 245, 236, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('RAYLEIGH / MIE', 56, 268);
  ctx.fillText('CLIPMAP CANYON', 56, 292);
  ctx.fillText('MACH-1 CONE', 56, 316);

  ctx.fillStyle = '#ff9b4a';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 11', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · MACH 1+', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 155, 74, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 12 — SOLSTICE VAULT ─────────────────────────────────────────────────
function drawSolsticeVaultArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#14110d');
  bg.addColorStop(0.55, '#292219');
  bg.addColorStop(1, '#3e3325');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Golden solstice skylight beam wash
  const sunWash = ctx.createRadialGradient(904, 104, 8, 904, 145, 210);
  sunWash.addColorStop(0, 'rgba(255, 224, 148, 0.42)');
  sunWash.addColorStop(0.5, 'rgba(244, 194, 106, 0.16)');
  sunWash.addColorStop(1, 'rgba(20, 17, 13, 0)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Overhead brutalist circular skylight oculus at (906, 98)
  ctx.fillStyle = '#fff1cc';
  ctx.strokeStyle = '#d9b571';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(906, 98, 44, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Diagonal volumetric golden sunbeam shaft from oculus down to flooded floor
  const shaftGrad = ctx.createLinearGradient(906, 98, 886, 305);
  shaftGrad.addColorStop(0, 'rgba(255, 232, 168, 0.44)');
  shaftGrad.addColorStop(1, 'rgba(255, 212, 128, 0.04)');
  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.moveTo(868, 102);
  ctx.lineTo(944, 102);
  ctx.lineTo(982, 304);
  ctx.lineTo(824, 304);
  ctx.closePath();
  ctx.fill();

  // Monumental brutalist concrete colonnade piers (x=822..986)
  [834, 884, 938, 974].forEach((px, pIdx) => {
    const pw = pIdx === 1 || pIdx === 2 ? 18 : 14;
    ctx.fillStyle = '#1b1712';
    ctx.strokeStyle = 'rgba(244, 210, 139, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px, 126, pw, 172);
    ctx.strokeRect(px, 126, pw, 172);
    // Mirrored inverted reflection in coplanar water below y=298
    ctx.fillStyle = 'rgba(27, 23, 18, 0.52)';
    ctx.fillRect(px, 300, pw, 86);
  });

  // Glassy planar mirror water surface (y=298..390)
  const waterGrad = ctx.createLinearGradient(816, 298, 816, 392);
  waterGrad.addColorStop(0, 'rgba(104, 214, 198, 0.34)');
  waterGrad.addColorStop(0.5, 'rgba(244, 210, 139, 0.16)');
  waterGrad.addColorStop(1, 'rgba(18, 28, 28, 0.72)');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(814, 298, 182, 94);

  // Horizon mirror seam line + FPV concentric downwash ripples
  ctx.strokeStyle = '#f4d28b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(814, 298);
  ctx.lineTo(996, 298);
  ctx.stroke();

  [18, 34, 52].forEach((rad, rIdx) => {
    ctx.strokeStyle = rIdx === 0 ? '#8ef5e4' : 'rgba(244, 210, 139, 0.65)';
    ctx.lineWidth = 1.6 - rIdx * 0.3;
    ctx.beginPath();
    ctx.ellipse(906, 336, rad, rad * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Shimmering Voronoi caustic web along lower colonnade
  ctx.strokeStyle = 'rgba(148, 245, 224, 0.52)';
  ctx.lineWidth = 1.2;
  const causticPts = [
    [838, 244], [858, 258], [886, 236], [912, 260], [944, 240], [972, 254], [906, 276]
  ];
  for (let i = 0; i < causticPts.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(causticPts[i][0], causticPts[i][1]);
    ctx.lineTo(causticPts[i + 1][0], causticPts[i + 1][1]);
    ctx.stroke();
  }

  // Agile FPV micro-drone silhouette banking inside the skylight shaft
  ctx.save();
  ctx.translate(906, 222);
  ctx.rotate(-0.22);
  ctx.strokeStyle = '#fff5dc';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();
  [-22, 22].forEach((rx) => {
    ctx.strokeStyle = '#8ef5e4';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(rx, -4, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.fillStyle = '#f4d28b';
  ctx.fillRect(-7, -5, 14, 9);
  ctx.restore();
  ctx.restore();

  // Lower Frieze: Medal Split Bar & Architectural Elevation Ruler
  ctx.fillStyle = '#0d0b08';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#f4d28b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const medals = [
    { name: 'BRONZE', color: '#c48a54' },
    { name: 'SILVER', color: '#d0d6dc' },
    { name: 'GOLD', color: '#f4d28b' },
    { name: 'SOLSTICE S', color: '#7ef5e2' }
  ];
  ctx.save();
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  medals.forEach((m, idx) => {
    const mx = 294 + idx * 134;
    ctx.fillStyle = m.color;
    ctx.fillRect(mx - 42, 414, 84, 6);
    ctx.fillStyle = 'rgba(248, 242, 228, 0.82)';
    ctx.fillText(m.name, mx, 444);
  });
  ctx.restore();

  // Editorial Typography
  ctx.fillStyle = '#f4d28b';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  FLOODED BRUTALIST FPV TIME-TRIAL', 56, 62);

  ctx.fillStyle = '#fbf6ec';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Solstice Vault', 54, 130);

  ctx.fillStyle = '#8ef5e4';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('CSG ATRIUM', 56, 242);
  ctx.fillStyle = 'rgba(251, 246, 236, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('PLANAR MIRROR', 56, 268);
  ctx.fillText('CAUSTIC WEB', 56, 292);
  ctx.fillText('6-DOF FPV', 56, 316);

  ctx.fillStyle = '#f4d28b';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 12', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · CAUSTICS', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(244, 210, 139, 0.64)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 13 — BLACK ASPHALT: WRECKAGE ────────────────────────────────────────
function drawBlackAsphaltArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#07060a');
  bg.addColorStop(0.55, '#160d14');
  bg.addColorStop(1, '#260d16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Sodium-vapor overhead lamp glow + fiery crimson brake aura
  const sodiumGlow = ctx.createRadialGradient(904, 102, 6, 904, 102, 145);
  sodiumGlow.addColorStop(0, 'rgba(255, 174, 66, 0.36)');
  sodiumGlow.addColorStop(0.5, 'rgba(255, 132, 42, 0.10)');
  sodiumGlow.addColorStop(1, 'rgba(7, 6, 10, 0)');
  ctx.fillStyle = sodiumGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const brakeGlow = ctx.createRadialGradient(904, 268, 8, 904, 268, 150);
  brakeGlow.addColorStop(0, 'rgba(255, 42, 72, 0.48)');
  brakeGlow.addColorStop(0.55, 'rgba(255, 42, 72, 0.14)');
  brakeGlow.addColorStop(1, 'rgba(7, 6, 10, 0)');
  ctx.fillStyle = brakeGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Heavy nocturnal rain streaks on right stage
  ctx.strokeStyle = 'rgba(220, 228, 242, 0.15)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 22; i++) {
    const rx = 560 + i * 21;
    const ry = 32 + (i * 43) % 180;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 12, ry + 58);
    ctx.stroke();
  }

  // Brutalist viaduct arch concrete piers
  ctx.fillStyle = '#121016';
  ctx.strokeStyle = 'rgba(255, 174, 66, 0.38)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(818, 286);
  ctx.lineTo(818, 118);
  ctx.lineTo(992, 118);
  ctx.lineTo(992, 286);
  ctx.lineTo(966, 286);
  ctx.lineTo(966, 174);
  ctx.quadraticCurveTo(905, 134, 844, 174);
  ctx.lineTo(844, 286);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Overhead sodium lamp bar
  ctx.fillStyle = '#ffbb54';
  ctx.fillRect(884, 128, 42, 6);

  // Wet black-mirror asphalt floor (y=286..390)
  ctx.fillStyle = '#09070c';
  ctx.fillRect(814, 286, 182, 106);

  // Sweeping crimson twin brake-light drift streaks + mirrored wet reflections
  ctx.strokeStyle = '#ff2a48';
  ctx.shadowColor = '#ff2a48';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(824, 266);
  ctx.quadraticCurveTo(894, 248, 976, 262);
  ctx.moveTo(828, 276);
  ctx.quadraticCurveTo(898, 260, 980, 274);
  ctx.stroke();

  // Mirrored crimson streaks rippled in wet asphalt puddles below
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(824, 314);
  ctx.quadraticCurveTo(894, 336, 976, 318);
  ctx.moveTo(828, 326);
  ctx.quadraticCurveTo(898, 348, 980, 330);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // Armored muscle-interceptor silhouette mid-drift
  ctx.fillStyle = '#18161f';
  ctx.strokeStyle = '#ff4b66';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(856, 274);
  ctx.lineTo(866, 250);
  ctx.lineTo(894, 240);
  ctx.lineTo(936, 242);
  ctx.lineTo(954, 258);
  ctx.lineTo(954, 276);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // HDR orange collision spark spray
  ctx.strokeStyle = '#ffae42';
  ctx.lineWidth = 1.9;
  [
    [860, 274, 836, 252], [862, 276, 830, 268], [866, 276, 842, 290],
    [944, 274, 972, 256], [948, 278, 978, 286]
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  });

  // Puddle raindrop ripple ellipses
  ctx.strokeStyle = 'rgba(255, 174, 66, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(876, 356, 26, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(942, 366, 20, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Lower Frieze: Hydroplane Grip & Carnage Bars
  ctx.fillStyle = '#050408';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ff3b52';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let i = 0; i < 24; i++) {
    const bx = 266 + i * 20;
    const bh = 10 + Math.round(Math.abs(Math.sin(i * 0.55)) * 22);
    ctx.fillStyle = i % 5 === 0 ? '#ffae42' : (i % 2 === 0 ? '#ff3b52' : 'rgba(242, 236, 238, 0.45)');
    ctx.fillRect(bx, 444 - bh, 11, bh);
  }

  // Editorial Typography
  ctx.fillStyle = '#ff4b66';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  WET-VIADUCT VEHICULAR COMBAT ARENA', 56, 62);

  ctx.fillStyle = '#faf4f5';
  ctx.font = 'italic 600 60px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Black Asphalt', 54, 128);

  ctx.fillStyle = '#ffae42';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('WRECKAGE', 56, 242);
  ctx.fillStyle = 'rgba(250, 244, 245, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('PLANAR PUDDLES', 56, 268);
  ctx.fillText('HYDROPLANE', 56, 292);
  ctx.fillText('CSG ARENA', 56, 316);

  ctx.fillStyle = '#ff4b66';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 13', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · DESTRUCTION', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 75, 102, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 14 — HADAL ──────────────────────────────────────────────────────────
function drawHadalArtwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#02050b');
  bg.addColorStop(0.55, '#041320');
  bg.addColorStop(1, '#082538');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Cyan sonar ping aura on right stage
  const sonarGlow = ctx.createRadialGradient(904, 218, 6, 904, 218, 170);
  sonarGlow.addColorStop(0, 'rgba(45, 242, 255, 0.34)');
  sonarGlow.addColorStop(0.55, 'rgba(45, 242, 255, 0.08)');
  sonarGlow.addColorStop(1, 'rgba(2, 5, 11, 0)');
  ctx.fillStyle = sonarGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Organic gyroid SDF cavern topographic contour bands (x=816..992)
  for (let ring = 0; ring < 7; ring++) {
    const rBase = 24 + ring * 21;
    ctx.strokeStyle = ring % 3 === 0
      ? 'rgba(255, 184, 77, 0.68)'
      : `rgba(45, 242, 255, ${0.82 - ring * 0.09})`;
    ctx.lineWidth = ring === 2 ? 2.6 : 1.5;
    ctx.beginPath();
    for (let s = 0; s <= 48; s++) {
      const a = (s / 48) * Math.PI * 2;
      const warp = Math.sin(a * 3 + ring * 0.7) * 9 + Math.cos(a * 2 - ring) * 6;
      const px = 904 + Math.cos(a) * (rBase * 0.68 + warp * 0.5);
      const py = 218 + Math.sin(a) * (rBase * 0.92 + warp);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Twin volumetric bathyscaphe floodlight cones slicing upward-right
  const coneGrad = ctx.createLinearGradient(866, 344, 926, 134);
  coneGrad.addColorStop(0, 'rgba(176, 250, 255, 0.36)');
  coneGrad.addColorStop(1, 'rgba(45, 242, 255, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(862, 342);
  ctx.lineTo(836, 152);
  ctx.lineTo(902, 138);
  ctx.lineTo(882, 342);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(926, 342);
  ctx.lineTo(912, 138);
  ctx.lineTo(978, 154);
  ctx.lineTo(946, 342);
  ctx.closePath();
  ctx.fill();

  // Drifting bioluminescent marine-snow bokeh particles
  [
    [838, 132, 2.2], [872, 168, 1.8], [946, 146, 2.5], [964, 210, 1.9],
    [844, 276, 2.0], [952, 294, 2.3], [904, 108, 1.7], [890, 260, 2.1]
  ].forEach(([mx, my, mr], idx) => {
    ctx.fillStyle = idx % 3 === 0 ? '#ffb84d' : '#a8fbff';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sonar origin reticle at center of gyroid tunnel
  ctx.fillStyle = '#2df2ff';
  ctx.beginPath();
  ctx.arc(904, 218, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Lower Frieze: Bathymetric Sonar Echo Waveform
  ctx.fillStyle = '#010408';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#2df2ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = '#2df2ff';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let x = 250; x <= 758; x += 4) {
    const t = (x - 250) / 508;
    const ping = Math.exp(-Math.pow((t - 0.34) * 14, 2)) * 20
      + Math.exp(-Math.pow((t - 0.72) * 16, 2)) * 14;
    const y = 434 - Math.sin(t * 48) * (3 + ping);
    if (x === 250) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // Editorial Typography
  ctx.fillStyle = '#2df2ff';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  DEEP-SEA HYBRID SDF SONAR SURVIVAL', 56, 62);

  ctx.fillStyle = '#e8fbff';
  ctx.font = 'italic 600 66px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Hadal', 54, 132);

  ctx.fillStyle = '#ffb84d';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('-10,900 M', 56, 242);
  ctx.fillStyle = 'rgba(232, 251, 255, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('ZERO POLYGONS', 56, 268);
  ctx.fillText('gl_FragDepth', 56, 292);
  ctx.fillText('ACTIVE SONAR', 56, 316);

  ctx.fillStyle = '#2df2ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 14', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · 6-DOF SDF', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(45, 242, 255, 0.62)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 15 — CALDERA 1200 ───────────────────────────────────────────────────
function drawCaldera1200Artwork(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0a0504');
  bg.addColorStop(0.55, '#1d0b06');
  bg.addColorStop(1, '#341208');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Incandescent blackbody underglow on right stage
  const magmaGlow = ctx.createRadialGradient(904, 248, 8, 904, 248, 175);
  magmaGlow.addColorStop(0, 'rgba(255, 238, 178, 0.36)');
  magmaGlow.addColorStop(0.4, 'rgba(255, 114, 34, 0.24)');
  magmaGlow.addColorStop(1, 'rgba(10, 5, 4, 0)');
  ctx.fillStyle = magmaGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Voronoi fractured basalt plate network with glowing 1200°C fissures (x=816..992)
  const voronoiPolys = [
    [[820, 168], [866, 152], [890, 196], [856, 232], [818, 212]],
    [[870, 150], [930, 144], [946, 192], [894, 196]],
    [[934, 146], [986, 164], [984, 220], [948, 194]],
    [[822, 222], [858, 236], [892, 286], [834, 304]],
    [[862, 236], [894, 200], [946, 198], [942, 266], [896, 286]],
    [[950, 200], [988, 224], [986, 294], [946, 268]],
    [[836, 308], [894, 290], [944, 272], [978, 348], [898, 366], [826, 350]]
  ];

  // Glowing molten blackbody under-veins
  ctx.strokeStyle = '#ff6b1a';
  ctx.shadowColor = '#ff5400';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 5.0;
  voronoiPolys.forEach((poly) => {
    ctx.beginPath();
    poly.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
  });

  // White-hot 1200°C core along central magma cracks
  ctx.strokeStyle = '#fff1b8';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(862, 236);
  ctx.lineTo(894, 200);
  ctx.lineTo(946, 198);
  ctx.moveTo(894, 200);
  ctx.lineTo(896, 286);
  ctx.lineTo(944, 270);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Dark cooled basalt plates sitting over the molten fissures
  ctx.fillStyle = '#140c0a';
  voronoiPolys.forEach((poly) => {
    ctx.beginPath();
    poly.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
  });

  // Stylized 6x6 articulated crawler rig silhouette perched on top ridge
  ctx.save();
  ctx.translate(904, 114);
  ctx.fillStyle = '#d8cec4';
  ctx.strokeStyle = '#0a0504';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-48, 8);
  ctx.lineTo(-42, -14);
  ctx.lineTo(14, -14);
  ctx.lineTo(34, -22);
  ctx.lineTo(50, -6);
  ctx.lineTo(50, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Six heavy off-road tires
  [-34, 0, 34].forEach((wx) => {
    ctx.fillStyle = '#120b09';
    ctx.strokeStyle = '#ff8b38';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(wx, 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();

  // Rising embers & Cryo-Foam blue quench mist accent
  [
    [846, 94, 2.2, '#ffae42'], [888, 72, 2.0, '#fff1b8'], [948, 84, 2.4, '#ff6b1a'],
    [966, 126, 2.0, '#72e8ff'], [834, 134, 1.8, '#ff8b38']
  ].forEach(([ex, ey, er, col]) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Lower Frieze: Physical Blackbody Radiation Spectrum (400°C -> 1200°C)
  ctx.fillStyle = '#070302';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ff7722';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const bbGrad = ctx.createLinearGradient(262, 0, 742, 0);
  bbGrad.addColorStop(0, '#2a0808');
  bbGrad.addColorStop(0.35, '#991812');
  bbGrad.addColorStop(0.68, '#ff6b1a');
  bbGrad.addColorStop(0.88, '#ffd166');
  bbGrad.addColorStop(1, '#fff8e0');
  ctx.fillStyle = bbGrad;
  ctx.fillRect(262, 415, 480, 14);
  ctx.fillStyle = 'rgba(255, 240, 224, 0.78)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('400°C', 262, 448);
  ctx.fillText('800°C', 476, 448);
  ctx.textAlign = 'right';
  ctx.fillText('1200°C BLACKBODY', 742, 448);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = '#ff8b38';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  LIVING VOLCANIC BASALT 6×6 CRAWLER', 56, 62);

  ctx.fillStyle = '#fff5ea';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Caldera 1200', 54, 130);

  ctx.fillStyle = '#ffd166';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('6×6 RIG', 56, 242);
  ctx.fillStyle = 'rgba(255, 245, 234, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('VORONOI POM', 56, 268);
  ctx.fillText('CRUST COLLAPSE', 56, 292);
  ctx.fillText('CRYO-FOAM', 56, 316);

  ctx.fillStyle = '#ff8b38';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 15', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 · 1200°C', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 139, 56, 0.64)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 16 — WHITEPINE: POWDER RUN ──────────────────────────────────────────
function drawWhitepineArtwork(ctx) {
  // Rose-gold alpenglow alpine dusk sky transitioning to glacial twilight basin
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0b1628');
  bg.addColorStop(0.36, '#242947');
  bg.addColorStop(0.68, '#8a4c5e');
  bg.addColorStop(0.84, '#d98a7a');
  bg.addColorStop(1, '#102136');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Warm rose-gold alpenglow dusk bloom behind eastern peaks
  const alpenGlow = ctx.createRadialGradient(892, 146, 12, 892, 146, 210);
  alpenGlow.addColorStop(0, 'rgba(255, 214, 186, 0.56)');
  alpenGlow.addColorStop(0.42, 'rgba(236, 134, 132, 0.28)');
  alpenGlow.addColorStop(0.76, 'rgba(130, 82, 122, 0.10)');
  alpenGlow.addColorStop(1, 'rgba(11, 22, 40, 0)');
  ctx.fillStyle = alpenGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // Cool glacier-ice reflection glow over lower powder basin
  const iceGlow = ctx.createRadialGradient(900, 326, 8, 900, 326, 155);
  iceGlow.addColorStop(0, 'rgba(156, 230, 255, 0.30)');
  iceGlow.addColorStop(0.6, 'rgba(92, 168, 224, 0.12)');
  iceGlow.addColorStop(1, 'rgba(11, 22, 40, 0)');
  ctx.fillStyle = iceGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Distant serrated alpine mountain ridge catching rose-gold alpenglow (visible above tape window & right stage)
  ctx.fillStyle = '#1b223b';
  ctx.beginPath();
  ctx.moveTo(516, 178);
  ctx.lineTo(568, 122);
  ctx.lineTo(614, 148);
  ctx.lineTo(676, 94);
  ctx.lineTo(732, 136);
  ctx.lineTo(796, 86);
  ctx.lineTo(848, 124);
  ctx.lineTo(906, 68);
  ctx.lineTo(958, 118);
  ctx.lineTo(996, 92);
  ctx.lineTo(996, 286);
  ctx.lineTo(516, 286);
  ctx.closePath();
  ctx.fill();

  // Rose-gold alpenglow sunlit peak facets on eastern slopes
  const sunFacets = [
    [[676, 94], [708, 128], [684, 142], [662, 120]],
    [[796, 86], [834, 126], [808, 142], [784, 114]],
    [[906, 68], [950, 122], [918, 146], [892, 112]]
  ];
  sunFacets.forEach((poly) => {
    const fg = ctx.createLinearGradient(poly[0][0], poly[0][1], poly[1][0], poly[2][1]);
    fg.addColorStop(0, 'rgba(255, 224, 198, 0.78)');
    fg.addColorStop(0.55, 'rgba(240, 152, 138, 0.48)');
    fg.addColorStop(1, 'rgba(130, 86, 116, 0.08)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fill();
  });

  // Backlit alpine snowfield & frozen ice-creek basin on right stage (x=812..996, y=246..396)
  const snowSlope = ctx.createLinearGradient(812, 246, 996, 396);
  snowSlope.addColorStop(0, '#3a5678');
  snowSlope.addColorStop(0.45, '#1d3654');
  snowSlope.addColorStop(1, '#0d1e33');
  ctx.fillStyle = snowSlope;
  ctx.beginPath();
  ctx.moveTo(810, 266);
  ctx.quadraticCurveTo(902, 238, 998, 256);
  ctx.lineTo(998, 396);
  ctx.lineTo(810, 396);
  ctx.closePath();
  ctx.fill();

  // Glassy frozen creek crossing ribbon glinting diagonally across lower drift
  const creekGrad = ctx.createLinearGradient(814, 344, 994, 318);
  creekGrad.addColorStop(0, 'rgba(116, 214, 248, 0.52)');
  creekGrad.addColorStop(0.5, 'rgba(218, 248, 255, 0.78)');
  creekGrad.addColorStop(1, 'rgba(96, 186, 228, 0.36)');
  ctx.fillStyle = creekGrad;
  ctx.beginPath();
  ctx.moveTo(812, 346);
  ctx.quadraticCurveTo(904, 330, 996, 322);
  ctx.lineTo(996, 336);
  ctx.quadraticCurveTo(904, 348, 812, 366);
  ctx.closePath();
  ctx.fill();

  // Helper to draw snow-laden alpine pine silhouettes with heavy frosted boughs
  function drawSnowPine(cx, baseY, h, w) {
    const tiers = 5;
    ctx.fillStyle = '#081321';
    ctx.fillRect(cx - Math.max(1.5, w * 0.08), baseY - h * 0.16, Math.max(3, w * 0.16), h * 0.16);
    for (let t = 0; t < tiers; t++) {
      const frac = t / tiers;
      const topY = baseY - h + frac * h * 0.72;
      const tierH = h * (0.28 + frac * 0.05);
      const halfW = w * (0.22 + frac * 0.40);
      // Deep spruce pine silhouette
      ctx.fillStyle = '#081524';
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW, topY + tierH);
      ctx.lineTo(cx - halfW, topY + tierH);
      ctx.closePath();
      ctx.fill();
      // Heavy snow-laden cap with rose-gold alpenglow rim on upper boughs
      ctx.fillStyle = t < 2 ? 'rgba(255, 228, 218, 0.90)' : 'rgba(214, 242, 255, 0.82)';
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW * 0.84, topY + tierH * 0.62);
      ctx.quadraticCurveTo(cx + halfW * 0.25, topY + tierH * 0.42, cx, topY + tierH * 0.56);
      ctx.quadraticCurveTo(cx - halfW * 0.25, topY + tierH * 0.42, cx - halfW * 0.84, topY + tierH * 0.62);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Upper treeline silhouette tips along top-right ridge
  drawSnowPine(632, 166, 46, 22);
  drawSnowPine(712, 166, 52, 25);
  drawSnowPine(768, 166, 58, 28);

  // Foreground snow-laden alpine pines framing the right-stage powder run
  drawSnowPine(836, 266, 114, 48);
  drawSnowPine(864, 252, 86, 36);
  drawSnowPine(958, 260, 128, 54);
  drawSnowPine(984, 282, 102, 44);

  // Twin deformable carved snowmobile track trenches sweeping down the powder slope
  ctx.lineCap = 'round';
  // Shadowed deep trench cuts
  ctx.strokeStyle = '#071424';
  ctx.lineWidth = 8.0;
  ctx.beginPath();
  ctx.moveTo(918, 268);
  ctx.bezierCurveTo(892, 298, 864, 336, 834, 392);
  ctx.moveTo(936, 272);
  ctx.bezierCurveTo(912, 304, 886, 342, 862, 392);
  ctx.stroke();

  // Frosted raised powder berm edges catching headlight & alpenglow rim light
  ctx.strokeStyle = 'rgba(216, 244, 255, 0.86)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(913, 268);
  ctx.bezierCurveTo(887, 298, 859, 336, 829, 392);
  ctx.moveTo(941, 272);
  ctx.bezierCurveTo(917, 304, 891, 342, 867, 392);
  ctx.stroke();

  // Twin blazing sled headlight beams sweeping down over the carved snow tracks
  const beamGrad = ctx.createLinearGradient(918, 272, 838, 386);
  beamGrad.addColorStop(0, 'rgba(255, 248, 226, 0.62)');
  beamGrad.addColorStop(0.45, 'rgba(168, 236, 255, 0.28)');
  beamGrad.addColorStop(1, 'rgba(156, 230, 255, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(910, 276);
  ctx.lineTo(816, 366);
  ctx.lineTo(874, 390);
  ctx.lineTo(926, 280);
  ctx.closePath();
  ctx.fill();

  // Backlit alpenglow powder roostertail spray kicked up behind the sled
  const roostGrad = ctx.createRadialGradient(944, 260, 4, 944, 260, 34);
  roostGrad.addColorStop(0, 'rgba(255, 232, 218, 0.72)');
  roostGrad.addColorStop(0.55, 'rgba(198, 238, 255, 0.32)');
  roostGrad.addColorStop(1, 'rgba(156, 230, 255, 0)');
  ctx.fillStyle = roostGrad;
  ctx.beginPath();
  ctx.arc(944, 260, 34, 0, Math.PI * 2);
  ctx.fill();

  // Stylized turbo mountain snowmobile carving through deep drifts
  ctx.save();
  ctx.translate(918, 272);
  ctx.rotate(-0.34);
  // Dual front ski runners
  ctx.strokeStyle = '#9ce6ff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-26, 10);
  ctx.lineTo(-4, 12);
  ctx.moveTo(-22, 15);
  ctx.lineTo(0, 17);
  ctx.stroke();
  // Sled cowl & alpine rescue-coral / glacier-white body
  ctx.fillStyle = '#edf8ff';
  ctx.strokeStyle = '#091524';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(-8, -8);
  ctx.lineTo(12, -10);
  ctx.lineTo(24, -2);
  ctx.lineTo(22, 8);
  ctx.lineTo(-14, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Alpenglow accent stripe + dark windscreen
  ctx.fillStyle = '#ff8566';
  ctx.fillRect(-10, 0, 26, 4);
  ctx.fillStyle = '#12243b';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(4, -14);
  ctx.lineTo(10, -8);
  ctx.closePath();
  ctx.fill();
  // Glowing dual LED headlights
  ctx.fillStyle = '#fff9e6';
  ctx.shadowColor = '#9ce6ff';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(-15, 2, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // Falling blizzard snow streaks & glittering backcountry bokeh flakes
  ctx.strokeStyle = 'rgba(236, 248, 255, 0.34)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 20; i++) {
    const sx = 548 + i * 23;
    const sy = 36 + (i * 47) % 190;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 10, sy + 24);
    ctx.stroke();
  }
  const snowFlakes = [
    [536, 62, 1.8], [588, 96, 2.2], [648, 56, 1.6], [718, 84, 2.4], [784, 52, 1.9],
    [828, 104, 2.5], [872, 82, 2.0], [928, 62, 2.6], [968, 98, 2.1], [848, 162, 2.3],
    [912, 152, 1.9], [978, 174, 2.4], [834, 298, 2.2], [952, 296, 2.0], [976, 354, 2.5],
    [892, 362, 1.8], [934, 376, 2.1], [154, 198, 1.6], [186, 344, 1.8]
  ];
  snowFlakes.forEach(([fx, fy, fr], idx) => {
    ctx.fillStyle = idx % 3 === 0 ? 'rgba(255, 232, 220, 0.88)' : 'rgba(232, 248, 255, 0.86)';
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Lower Frieze: Alpine Elevation Descent Profile & Powder Telemetry
  ctx.fillStyle = '#060e18';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#9ce6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.save();
  const elevFill = ctx.createLinearGradient(256, 412, 744, 452);
  elevFill.addColorStop(0, 'rgba(255, 184, 162, 0.36)');
  elevFill.addColorStop(0.55, 'rgba(156, 230, 255, 0.24)');
  elevFill.addColorStop(1, 'rgba(156, 230, 255, 0.06)');
  ctx.fillStyle = elevFill;
  ctx.beginPath();
  ctx.moveTo(256, 452);
  ctx.lineTo(256, 416);
  ctx.lineTo(334, 418);
  ctx.lineTo(408, 428);
  ctx.lineTo(492, 430);
  ctx.lineTo(568, 442);
  ctx.lineTo(662, 439);
  ctx.lineTo(744, 448);
  ctx.lineTo(744, 452);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#9ce6ff';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(256, 416);
  ctx.lineTo(334, 418);
  ctx.lineTo(408, 428);
  ctx.lineTo(492, 430);
  ctx.lineTo(568, 442);
  ctx.lineTo(662, 439);
  ctx.lineTo(744, 448);
  ctx.stroke();

  ctx.fillStyle = 'rgba(236, 248, 255, 0.82)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('2,840M RIDGE', 258, 446);
  ctx.fillText('FROZEN CREEK', 462, 422);
  ctx.textAlign = 'right';
  ctx.fillText('VALLEY RUN', 742, 432);
  ctx.textAlign = 'left';
  ctx.restore();

  // Editorial Typography
  ctx.fillStyle = '#ffb8a2';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  ALPENGLOW ALPINE SNOWMOBILE RUN', 56, 62);

  ctx.fillStyle = '#f5fbff';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Whitepine', 54, 130);

  ctx.fillStyle = '#9ce6ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('POWDER RUN', 56, 242);
  ctx.fillStyle = 'rgba(245, 251, 255, 0.80)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('SNOW TRAILS', 56, 268);
  ctx.fillText('CREEK ICE', 56, 292);
  ctx.fillText('TURBO SLED', 56, 316);

  ctx.fillStyle = '#9ce6ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 16', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffb8a2';
  ctx.fillText('GEMINI 4 · ALPENGLOW', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(156, 230, 255, 0.66)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 17 — REDLINE UNDERGROUND ────────────────────────────────────────────
function drawRedlineUndergroundArtwork(ctx) {
  // Nocturnal rain-soaked midnight violet & obsidian downtown backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#060412');
  bg.addColorStop(0.45, '#13092b');
  bg.addColorStop(0.8, '#210c3a');
  bg.addColorStop(1, '#080a1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Dual nocturnal street-race neon glows: hot magenta skyline + electric cyan underglow
  const magentaGlow = ctx.createRadialGradient(904, 138, 8, 904, 138, 175);
  magentaGlow.addColorStop(0, 'rgba(255, 56, 156, 0.44)');
  magentaGlow.addColorStop(0.48, 'rgba(158, 42, 214, 0.18)');
  magentaGlow.addColorStop(1, 'rgba(6, 4, 18, 0)');
  ctx.fillStyle = magentaGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const cyanGlow = ctx.createRadialGradient(904, 294, 8, 904, 294, 160);
  cyanGlow.addColorStop(0, 'rgba(62, 245, 255, 0.44)');
  cyanGlow.addColorStop(0.5, 'rgba(62, 245, 255, 0.14)');
  cyanGlow.addColorStop(1, 'rgba(6, 4, 18, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Rain-soaked downtown skyscraper skyline silhouettes (x=548..996)
  const towers = [
    [556, 98, 42, 74, '#ff3ea5'],
    [610, 76, 54, 96, '#3ef5ff'],
    [682, 108, 44, 64, '#ffaa33'],
    [742, 82, 52, 90, '#ff3ea5'],
    [814, 68, 44, 158, '#3ef5ff'],
    [864, 48, 52, 178, '#ff3ea5'],
    [922, 74, 40, 152, '#ffaa33'],
    [966, 56, 30, 170, '#3ef5ff']
  ];
  towers.forEach(([tx, ty, tw, th, neon]) => {
    ctx.fillStyle = '#0c0720';
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = 'rgba(120, 110, 180, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx, ty, tw, th);
    // Vertical neon cyber-billboard trim
    ctx.fillStyle = neon;
    ctx.fillRect(tx + 4, ty + 10, 3, Math.min(th - 22, 56));
    // Crisp lit skyscraper window dots
    ctx.fillStyle = 'rgba(226, 238, 255, 0.34)';
    for (let wy = ty + 14; wy < ty + th - 16; wy += 12) {
      for (let wx = tx + 13; wx < tx + tw - 8; wx += 9) {
        if ((wx + wy) % 3 !== 0) {
          ctx.fillRect(wx, wy, 4, 5);
        }
      }
    }
  });

  // Falling midnight rain streaks across skyline & streetlights
  ctx.strokeStyle = 'rgba(176, 232, 255, 0.16)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 22; i++) {
    const rx = 556 + i * 21;
    const ry = 32 + (i * 41) % 190;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 9, ry + 54);
    ctx.stroke();
  }

  // Iconic NFS Underground glowing holographic neon chevron turn-barrier wall (x=814..996, y=194..242)
  ctx.fillStyle = 'rgba(10, 6, 26, 0.88)';
  ctx.fillRect(814, 196, 182, 46);
  ctx.strokeStyle = 'rgba(62, 245, 255, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(814, 196);
  ctx.lineTo(996, 196);
  ctx.moveTo(814, 242);
  ctx.lineTo(996, 242);
  ctx.stroke();

  // Animated-style luminous chevron arrows (>>>) along the hairpin wall
  for (let c = 0; c < 6; c++) {
    const cx = 826 + c * 29;
    const isCyan = c % 2 === 0;
    ctx.strokeStyle = isCyan ? '#3ef5ff' : '#ff3ea5';
    ctx.shadowColor = isCyan ? '#3ef5ff' : '#ff3ea5';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx, 204);
    ctx.lineTo(cx + 14, 219);
    ctx.lineTo(cx, 234);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Glossy wet black-glass midnight asphalt circuit (y=242..396)
  const wetRoad = ctx.createLinearGradient(814, 242, 814, 396);
  wetRoad.addColorStop(0, '#090716');
  wetRoad.addColorStop(0.5, '#0d0921');
  wetRoad.addColorStop(1, '#06050f');
  ctx.fillStyle = wetRoad;
  ctx.fillRect(814, 242, 182, 154);

  // Painted red-white drift apex curb along right corner
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#ff2a55' : '#eaf6ff';
    ctx.beginPath();
    ctx.moveTo(966 + k * 5, 246 + k * 28);
    ctx.lineTo(984 + k * 3, 246 + k * 28);
    ctx.lineTo(992 + k * 2, 270 + k * 28);
    ctx.lineTo(972 + k * 4, 270 + k * 28);
    ctx.closePath();
    ctx.fill();
  }

  // Swept lane dashes + mirrored wet neon reflection pools beneath tuner
  ctx.strokeStyle = 'rgba(232, 244, 255, 0.32)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(870, 244);
  ctx.quadraticCurveTo(852, 316, 828, 392);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vivid electric-cyan neon underglow pool mirrored across wet puddles
  const underglowPool = ctx.createRadialGradient(904, 308, 6, 904, 308, 68);
  underglowPool.addColorStop(0, 'rgba(62, 245, 255, 0.72)');
  underglowPool.addColorStop(0.45, 'rgba(62, 245, 255, 0.26)');
  underglowPool.addColorStop(1, 'rgba(62, 245, 255, 0)');
  ctx.fillStyle = underglowPool;
  ctx.beginPath();
  ctx.ellipse(904, 310, 68, 22, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Mirrored vertical rain-puddle streaks of taillights & magenta chevrons
  const puddles = [
    [858, 324, 18, 48, 'rgba(255, 34, 72, 0.30)'],
    [934, 326, 20, 44, 'rgba(255, 34, 72, 0.28)'],
    [894, 332, 34, 42, 'rgba(62, 245, 255, 0.28)'],
    [840, 348, 12, 32, 'rgba(255, 62, 165, 0.24)']
  ];
  puddles.forEach(([px, py, pw, ph, col]) => {
    ctx.fillStyle = col;
    ctx.fillRect(px, py, pw, ph);
  });

  // Sculpted widebody JDM tuner coupe rear-quarter silhouette mid-drift
  ctx.save();
  ctx.translate(904, 286);
  // Aggressive elevated GT rear carbon wing
  ctx.fillStyle = '#090616';
  ctx.strokeStyle = '#3ef5ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-48, -24);
  ctx.lineTo(48, -24);
  ctx.lineTo(44, -18);
  ctx.lineTo(-44, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-30, -18, 4, 10);
  ctx.fillRect(26, -18, 4, 10);

  // Widebody flared fenders & fastback metallic violet shell
  const carGrad = ctx.createLinearGradient(-54, -20, 54, 16);
  carGrad.addColorStop(0, '#1c103b');
  carGrad.addColorStop(0.5, '#3b1e74');
  carGrad.addColorStop(1, '#1a1136');
  ctx.fillStyle = carGrad;
  ctx.strokeStyle = '#7bf5ff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-54, 10);
  ctx.lineTo(-50, -6);
  ctx.lineTo(-34, -16);
  ctx.lineTo(34, -16);
  ctx.lineTo(50, -6);
  ctx.lineTo(54, 10);
  ctx.lineTo(48, 16);
  ctx.lineTo(-48, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rear diffuser & deep-dish wide rear tires
  ctx.fillStyle = '#06050d';
  ctx.fillRect(-52, 10, 16, 12);
  ctx.fillRect(36, 10, 16, 12);
  ctx.fillRect(-34, 8, 68, 8);

  // Razor-sharp glowing crimson LED taillight bar signatures
  ctx.fillStyle = '#ff2248';
  ctx.shadowColor = '#ff2248';
  ctx.shadowBlur = 12;
  ctx.fillRect(-44, -6, 22, 6);
  ctx.fillRect(22, -6, 22, 6);
  ctx.fillStyle = '#ffd0da';
  ctx.fillRect(-42, -5, 18, 2);
  ctx.fillRect(24, -5, 18, 2);

  // Blazing blue-white N2O exhaust backfire flames from dual titanium tips
  ctx.shadowColor = '#3ef5ff';
  ctx.shadowBlur = 14;
  [-20, 20].forEach((ex) => {
    ctx.fillStyle = '#3ef5ff';
    ctx.beginPath();
    ctx.moveTo(ex - 5, 12);
    ctx.lineTo(ex + 5, 12);
    ctx.lineTo(ex, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(ex - 2.4, 12);
    ctx.lineTo(ex + 2.4, 12);
    ctx.lineTo(ex, 22);
    ctx.closePath();
    ctx.fill();
  });
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();

  // Lower Frieze: 9,000 RPM Redline Tachometer & N2O Purge Strip
  ctx.fillStyle = '#05030c';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#3ef5ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let t = 0; t < 24; t++) {
    const bx = 258 + t * 20;
    const bh = 10 + Math.round(t * 0.9);
    ctx.fillStyle = t < 14 ? '#3ef5ff' : (t < 19 ? '#ff3ea5' : '#ff2248');
    ctx.fillRect(bx, 444 - bh, 12, bh);
  }
  ctx.fillStyle = 'rgba(248, 244, 255, 0.80)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('RPM', 258, 418);
  ctx.fillStyle = '#ff3b5c';
  ctx.textAlign = 'right';
  ctx.fillText('9K REDLINE · N2O', 730, 418);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = '#3ef5ff';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4  ·  WET-NEON MIDNIGHT STREET CIRCUIT', 56, 62);

  ctx.fillStyle = '#f8f4ff';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Redline', 54, 130);

  ctx.fillStyle = '#ff5ab4';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('UNDERGROUND', 56, 242);
  ctx.fillStyle = 'rgba(248, 244, 255, 0.80)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('WIDEBODY JDM', 56, 268);
  ctx.fillText('N2O DRIFT', 56, 292);
  ctx.fillText('UNDERGLOW', 56, 316);

  ctx.fillStyle = '#3ef5ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 17', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff5ab4';
  ctx.fillText('GEMINI 4 · 132 BPM', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(62, 245, 255, 0.64)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 20 — TEMPLE OF TIME (C++ MULTI-BOUNCE GI + 35MM FILM CAM) ───────────
function drawTempleOfTimeArtwork(ctx) {
  // Deep cathedral twilight sapphire-obsidian backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#060a18');
  bg.addColorStop(0.42, '#0e1b38');
  bg.addColorStop(0.78, '#17284b');
  bg.addColorStop(1, '#090f22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Radiant golden rose-window aura & sapphire sanctuary bloom
  const roseGlow = ctx.createRadialGradient(902, 114, 10, 902, 114, 195);
  roseGlow.addColorStop(0, 'rgba(255, 224, 130, 0.56)');
  roseGlow.addColorStop(0.38, 'rgba(244, 184, 76, 0.24)');
  roseGlow.addColorStop(0.75, 'rgba(54, 112, 214, 0.12)');
  roseGlow.addColorStop(1, 'rgba(6, 10, 24, 0)');
  ctx.fillStyle = roseGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const altarGlow = ctx.createRadialGradient(902, 314, 8, 902, 314, 145);
  altarGlow.addColorStop(0, 'rgba(255, 218, 122, 0.38)');
  altarGlow.addColorStop(0.48, 'rgba(92, 152, 255, 0.18)');
  altarGlow.addColorStop(1, 'rgba(6, 10, 24, 0)');
  ctx.fillStyle = altarGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Upper panoramic Gothic cathedral ribbed vault bays & lancet windows (x=520..820, y=24..164)
  const naveBays = [534, 610, 686, 762];
  naveBays.forEach((bx, idx) => {
    const bw = 64;
    const archTop = 34 + idx * 3;
    // Recessed limestone pointed Gothic lancet arch
    ctx.fillStyle = '#0a1226';
    ctx.strokeStyle = 'rgba(138, 162, 206, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, 162);
    ctx.lineTo(bx, archTop + 44);
    ctx.quadraticCurveTo(bx, archTop + 10, bx + bw * 0.5, archTop);
    ctx.quadraticCurveTo(bx + bw, archTop + 10, bx + bw, archTop + 44);
    ctx.lineTo(bx + bw, 162);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing stained-glass lancet jewel panes inside each bay
    const paneColors = ['#2f73e0', '#e3b24c', '#299c7a', '#b63c54'];
    const paneGrad = ctx.createLinearGradient(bx, archTop + 12, bx, 154);
    paneGrad.addColorStop(0, paneColors[idx % paneColors.length]);
    paneGrad.addColorStop(0.55, 'rgba(247, 204, 104, 0.42)');
    paneGrad.addColorStop(1, 'rgba(26, 48, 96, 0.20)');
    ctx.fillStyle = paneGrad;
    ctx.beginPath();
    ctx.moveTo(bx + 12, 152);
    ctx.lineTo(bx + 12, archTop + 46);
    ctx.quadraticCurveTo(bx + 12, archTop + 20, bx + bw * 0.5, archTop + 12);
    ctx.quadraticCurveTo(bx + bw - 12, archTop + 20, bx + bw - 12, archTop + 46);
    ctx.lineTo(bx + bw - 12, 152);
    ctx.closePath();
    ctx.fill();

    // Diagonal Gothic stone vault rib lines
    ctx.strokeStyle = 'rgba(247, 214, 128, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(bx, 160);
    ctx.quadraticCurveTo(bx + bw * 0.5, archTop - 4, bx + bw, 160);
    ctx.stroke();
  });

  // Flanking Gothic stone piers & pointed cathedral arch framing the right sanctuary (x=814..996)
  ctx.fillStyle = '#151e34';
  ctx.fillRect(814, 168, 16, 228);
  ctx.fillRect(976, 168, 18, 228);
  // Warm 3-bounce gilded stone highlight grazing the inner pier bevels
  const pierLightL = ctx.createLinearGradient(824, 170, 832, 392);
  pierLightL.addColorStop(0, 'rgba(255, 220, 128, 0.56)');
  pierLightL.addColorStop(0.65, 'rgba(240, 182, 82, 0.28)');
  pierLightL.addColorStop(1, 'rgba(104, 146, 214, 0.22)');
  ctx.fillStyle = pierLightL;
  ctx.fillRect(826, 172, 4, 222);
  ctx.fillRect(976, 172, 4, 222);

  // Pointed sanctuary rib arch spanning over the rose window & altar
  ctx.strokeStyle = 'rgba(244, 206, 118, 0.52)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(822, 392);
  ctx.lineTo(822, 114);
  ctx.quadraticCurveTo(824, 46, 902, 30);
  ctx.quadraticCurveTo(980, 46, 982, 114);
  ctx.lineTo(982, 392);
  ctx.stroke();

  // Volumetric golden god-ray beam descending from the Triforce rose window onto the Master Sword
  const beamOuter = ctx.createLinearGradient(902, 110, 902, 366);
  beamOuter.addColorStop(0, 'rgba(255, 232, 150, 0.44)');
  beamOuter.addColorStop(0.55, 'rgba(255, 205, 102, 0.20)');
  beamOuter.addColorStop(1, 'rgba(255, 198, 86, 0.04)');
  ctx.fillStyle = beamOuter;
  ctx.beginPath();
  ctx.moveTo(868, 116);
  ctx.lineTo(936, 116);
  ctx.lineTo(966, 368);
  ctx.lineTo(838, 368);
  ctx.closePath();
  ctx.fill();

  const beamCore = ctx.createLinearGradient(902, 116, 902, 356);
  beamCore.addColorStop(0, 'rgba(255, 246, 204, 0.48)');
  beamCore.addColorStop(0.65, 'rgba(255, 224, 132, 0.22)');
  beamCore.addColorStop(1, 'rgba(255, 214, 112, 0.05)');
  ctx.fillStyle = beamCore;
  ctx.beginPath();
  ctx.moveTo(886, 120);
  ctx.lineTo(918, 120);
  ctx.lineTo(936, 358);
  ctx.lineTo(868, 358);
  ctx.closePath();
  ctx.fill();

  // Glowing Golden Triforce Stained-Glass Rose Window (cx=902, cy=114, R=56)
  const rx = 902;
  const ry = 114;
  const roseR = 54;
  ctx.fillStyle = '#0a1024';
  ctx.beginPath();
  ctx.arc(rx, ry, roseR + 5, 0, Math.PI * 2);
  ctx.fill();

  const petalPalette = [
    '#2a6de0', '#f7ca56', '#7b4ad4', '#26a37c',
    '#d64258', '#f7ca56', '#2a6de0', '#f4a242',
    '#7b4ad4', '#f7ca56', '#26a37c', '#d64258'
  ];
  for (let p = 0; p < 12; p++) {
    const a0 = (p / 12) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((p + 1) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = petalPalette[p];
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.arc(rx, ry, roseR, a0, a1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#12182b';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  // Concentric Gothic tracery rings
  ctx.strokeStyle = '#f8d878';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(rx, ry, roseR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#141a2e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(rx, ry, 36, 0, Math.PI * 2);
  ctx.stroke();

  // Inner luminous sanctuary medallion backing the Triforce
  const coreDisk = ctx.createRadialGradient(rx, ry, 2, rx, ry, 34);
  coreDisk.addColorStop(0, '#fff7d6');
  coreDisk.addColorStop(0.55, '#f4c14e');
  coreDisk.addColorStop(1, '#26448a');
  ctx.fillStyle = coreDisk;
  ctx.beginPath();
  ctx.arc(rx, ry, 33, 0, Math.PI * 2);
  ctx.fill();

  // Glowing Golden Triforce emblem centered in the rose window
  function drawTriforceTriangle(cx, cy, size) {
    const h = size * 0.866;
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.62);
    ctx.lineTo(cx - size * 0.5, cy + h * 0.38);
    ctx.lineTo(cx + size * 0.5, cy + h * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.save();
  ctx.shadowColor = '#ffe484';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff1b5';
  ctx.strokeStyle = '#6e4a0c';
  ctx.lineWidth = 1.6;
  drawTriforceTriangle(rx, ry - 11, 20);
  drawTriforceTriangle(rx - 10.5, ry + 7, 20);
  drawTriforceTriangle(rx + 10.5, ry + 7, 20);
  ctx.restore();

  // Stepped Stone Pedestal of Time & Sanctuary Altar Floor (y=338..396)
  const floorGrad = ctx.createLinearGradient(814, 346, 994, 396);
  floorGrad.addColorStop(0, '#121a30');
  floorGrad.addColorStop(0.5, '#2b334c');
  floorGrad.addColorStop(1, '#101628');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(814, 366, 180, 30);

  // Lower & upper chamfered Pedestal of Time plinths
  ctx.fillStyle = '#2d3752';
  ctx.strokeStyle = 'rgba(247, 212, 124, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(848, 390);
  ctx.lineTo(858, 366);
  ctx.lineTo(946, 366);
  ctx.lineTo(956, 390);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const pedGrad = ctx.createLinearGradient(864, 336, 940, 368);
  pedGrad.addColorStop(0, '#3a4666');
  pedGrad.addColorStop(0.5, '#687394');
  pedGrad.addColorStop(1, '#2a334c');
  ctx.fillStyle = pedGrad;
  ctx.beginPath();
  ctx.moveTo(864, 368);
  ctx.lineTo(874, 340);
  ctx.lineTo(930, 340);
  ctx.lineTo(940, 368);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden engraved Triforce crest on the stone Pedestal of Time
  ctx.fillStyle = '#f7d26e';
  ctx.strokeStyle = '#382a10';
  ctx.lineWidth = 0.8;
  drawTriforceTriangle(902, 351, 9);
  drawTriforceTriangle(897, 359, 9);
  drawTriforceTriangle(907, 359, 9);

  // The Master Sword embedded upright in the Pedestal of Time (x=902, y=224..344)
  ctx.save();
  // Gleaming forged silver-steel blade
  const bladeGrad = ctx.createLinearGradient(895, 276, 909, 276);
  bladeGrad.addColorStop(0, '#8ba6cc');
  bladeGrad.addColorStop(0.45, '#ffffff');
  bladeGrad.addColorStop(0.55, '#d6e6ff');
  bladeGrad.addColorStop(1, '#5d78a6');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(895, 278);
  ctx.lineTo(909, 278);
  ctx.lineTo(907, 341);
  ctx.lineTo(897, 341);
  ctx.closePath();
  ctx.fill();
  // Razor blade center ridge catchlight
  ctx.strokeStyle = '#fff5cf';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(902, 280);
  ctx.lineTo(902, 340);
  ctx.stroke();

  // Iconic winged royal-sapphire crossguard
  ctx.fillStyle = '#2558c8';
  ctx.strokeStyle = '#9cc4ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(902, 266);
  ctx.lineTo(918, 268);
  ctx.lineTo(936, 254);
  ctx.lineTo(926, 278);
  ctx.lineTo(910, 282);
  ctx.lineTo(902, 286);
  ctx.lineTo(894, 282);
  ctx.lineTo(878, 278);
  ctx.lineTo(868, 254);
  ctx.lineTo(886, 268);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central golden diamond hilt jewel
  ctx.fillStyle = '#ffe27a';
  ctx.shadowColor = '#ffd452';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(902, 267);
  ctx.lineTo(908, 275);
  ctx.lineTo(902, 283);
  ctx.lineTo(896, 275);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Indigo-violet grip & gilded pommel
  ctx.fillStyle = '#1b2b68';
  ctx.fillRect(898, 238, 8, 28);
  ctx.strokeStyle = '#6da4ff';
  ctx.lineWidth = 1.2;
  for (let gy = 243; gy <= 262; gy += 6) {
    ctx.beginPath();
    ctx.moveTo(898, gy);
    ctx.lineTo(906, gy + 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#f5cb62';
  ctx.beginPath();
  ctx.moveTo(902, 224);
  ctx.lineTo(909, 232);
  ctx.lineTo(906, 239);
  ctx.lineTo(898, 239);
  ctx.lineTo(895, 232);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Floating sunlit golden dust motes drifting through the cathedral god-ray
  const motes = [
    [878, 186, 1.9], [924, 198, 1.6], [892, 212, 2.2], [936, 228, 1.4],
    [864, 238, 1.8], [918, 248, 2.0], [872, 294, 1.7], [932, 304, 2.1],
    [886, 326, 1.5], [916, 330, 1.9], [848, 318, 1.4], [954, 276, 1.5],
    [618, 84, 1.5], [704, 96, 1.8], [778, 72, 1.6]
  ];
  motes.forEach(([mx, my, mr]) => {
    ctx.fillStyle = 'rgba(255, 238, 174, 0.86)';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Lower Frieze: 3-Bounce C++ GI Radiance Ladder & 35mm Camera Strip
  ctx.fillStyle = '#050814';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#f7d06b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const bounceBars = [
    { x: 258, w: 146, col0: '#fff2be', col1: '#f7c54f', label: 'B1 · SUN SHAFT' },
    { x: 416, w: 146, col0: '#f5b84e', col1: '#c87e28', label: 'B2 · GOLD STONE' },
    { x: 574, w: 162, col0: '#5e9dff', col1: '#2854b8', label: 'B3 · ROSE GLASS' }
  ];
  bounceBars.forEach((b) => {
    const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
    g.addColorStop(0, b.col0);
    g.addColorStop(1, b.col1);
    ctx.fillStyle = g;
    ctx.fillRect(b.x, 415, b.w, 11);
    ctx.fillStyle = 'rgba(246, 239, 224, 0.80)';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillText(b.label, b.x, 445);
  });

  // Editorial Typography
  ctx.fillStyle = '#f7d06b';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('C++ MULTI-BOUNCE GI  ·  35MM FILM SANCTUARY', 56, 62);

  ctx.fillStyle = '#fdf8ec';
  ctx.font = 'italic 600 58px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Temple of Time', 54, 128);

  ctx.fillStyle = '#f7d06b';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('3-BOUNCE GI', 56, 242);
  ctx.fillStyle = 'rgba(253, 248, 236, 0.82)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('L1 SH PROBES', 56, 268);
  ctx.fillText('ROSE GOD-RAYS', 56, 292);
  ctx.fillText('35MM CAMERA', 56, 316);

  ctx.fillStyle = '#f7d06b';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 20', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#92beff';
  ctx.fillText('C++ 3-BOUNCE GI · 35MM', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(247, 208, 107, 0.72)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 18 — KOMOREBI (C++ MULTI-BOUNCE GI + 35MM FILM CAM) ─────────────────
function drawKomorebiArtwork(ctx) {
  // Warm Kyoto dusk-cedar & deep lacquer shadow backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#0d0806');
  bg.addColorStop(0.45, '#1d110b');
  bg.addColorStop(0.78, '#2b160e');
  bg.addColorStop(1, '#0e1111');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Golden afternoon komorebi sunlight & warm vermilion bounce radiance
  const sunGlow = ctx.createRadialGradient(854, 108, 10, 854, 108, 210);
  sunGlow.addColorStop(0, 'rgba(255, 224, 148, 0.52)');
  sunGlow.addColorStop(0.42, 'rgba(245, 168, 86, 0.24)');
  sunGlow.addColorStop(1, 'rgba(13, 8, 6, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const vermilionGlow = ctx.createRadialGradient(904, 244, 12, 904, 244, 150);
  vermilionGlow.addColorStop(0, 'rgba(235, 78, 46, 0.36)');
  vermilionGlow.addColorStop(0.55, 'rgba(235, 78, 46, 0.12)');
  vermilionGlow.addColorStop(1, 'rgba(13, 8, 6, 0)');
  ctx.fillStyle = vermilionGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Upper Panoramic Torn Shoji Screen & Cedar Lattice Shadows (x=520..816, y=28..162)
  const shojiX = 524;
  const shojiY = 30;
  const shojiW = 286;
  const shojiH = 128;

  // Backlit warm washi paper panel
  const washiGrad = ctx.createLinearGradient(shojiX, shojiY, shojiX + shojiW, shojiY + shojiH);
  washiGrad.addColorStop(0, 'rgba(245, 226, 186, 0.18)');
  washiGrad.addColorStop(0.65, 'rgba(255, 220, 152, 0.32)');
  washiGrad.addColorStop(1, 'rgba(242, 162, 94, 0.20)');
  ctx.fillStyle = washiGrad;
  ctx.fillRect(shojiX, shojiY, shojiW, shojiH);

  // Hand-torn dark openings in the aged shoji paper revealing sunset sky
  const tears = [
    [[576, 76], [608, 64], [626, 86], [612, 118], [582, 114], [568, 96]],
    [[694, 52], [732, 44], [748, 74], [728, 100], [696, 88]],
    [[758, 104], [790, 96], [802, 128], [776, 146], [752, 130]]
  ];
  tears.forEach((poly) => {
    ctx.fillStyle = '#140c08';
    ctx.beginPath();
    poly.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 182, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });

  // Aged cedar shoji kumiko lattice grid + crisp diagonal komorebi shadows
  ctx.strokeStyle = '#3c2416';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(shojiX, shojiY, shojiW, shojiH);
  ctx.lineWidth = 1.5;
  for (let gx = shojiX + 36; gx < shojiX + shojiW; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, shojiY);
    ctx.lineTo(gx, shojiY + shojiH);
    ctx.stroke();
  }
  for (let gy = shojiY + 32; gy < shojiY + shojiH; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(shojiX, gy);
    ctx.lineTo(shojiX + shojiW, gy);
    ctx.stroke();
  }

  // Soft diagonal afternoon sun shafts slicing across the shoji & Torii courtyard
  const beamG = ctx.createLinearGradient(796, 40, 966, 326);
  beamG.addColorStop(0, 'rgba(255, 224, 142, 0.34)');
  beamG.addColorStop(0.55, 'rgba(255, 194, 104, 0.16)');
  beamG.addColorStop(1, 'rgba(255, 184, 96, 0.02)');
  ctx.fillStyle = beamG;
  ctx.beginPath();
  ctx.moveTo(816, 48);
  ctx.lineTo(876, 36);
  ctx.lineTo(984, 320);
  ctx.lineTo(884, 320);
  ctx.closePath();
  ctx.fill();

  // Mirror Koi Pool (x=814..996, y=316..396)
  const poolGrad = ctx.createLinearGradient(814, 316, 814, 396);
  poolGrad.addColorStop(0, '#0a1717');
  poolGrad.addColorStop(0.5, '#0e2221');
  poolGrad.addColorStop(1, '#071010');
  ctx.fillStyle = poolGrad;
  ctx.fillRect(814, 316, 182, 80);

  // Waterline shore stone edge
  ctx.strokeStyle = 'rgba(136, 212, 194, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(814, 316);
  ctx.lineTo(996, 316);
  ctx.stroke();

  // Inverted mirrored vermilion Torii pillars & warm gold sunlight shimmer in pond
  ctx.fillStyle = 'rgba(218, 66, 38, 0.34)';
  ctx.fillRect(850, 318, 14, 64);
  ctx.fillRect(942, 318, 14, 64);
  ctx.fillStyle = 'rgba(218, 66, 38, 0.24)';
  ctx.fillRect(832, 356, 142, 10);
  ctx.fillStyle = 'rgba(255, 216, 134, 0.24)';
  for (let r = 0; r < 6; r++) {
    const ry = 325 + r * 11;
    const rw = 44 + (r % 3) * 20;
    ctx.fillRect(880 - rw * 0.25 + r * 4, ry, rw, 2);
  }

  // Two luminous Nishikigoi koi fish gliding under concentric ripples
  function drawKoi(kx, ky, angle, scale) {
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    // Concentric celadon ripple ring
    ctx.strokeStyle = 'rgba(132, 216, 198, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Ivory body
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.quadraticCurveTo(4, -6, -12, -2);
    ctx.lineTo(-20, -6);
    ctx.lineTo(-17, 0);
    ctx.lineTo(-20, 6);
    ctx.lineTo(-12, 2);
    ctx.quadraticCurveTo(4, 6, 14, 0);
    ctx.closePath();
    ctx.fill();
    // Crimson Kohaku dorsal spot
    ctx.fillStyle = '#e8482c';
    ctx.beginPath();
    ctx.ellipse(3, 0, 6.5, 3.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawKoi(886, 354, -0.22, 0.92);
  drawKoi(938, 374, 2.75, 0.78);

  // Hero Weathered Vermilion Kyoto Torii Gate (cx=904, y=132..318)
  // Shadowed stone base sleeves (nemaki)
  ctx.fillStyle = '#181414';
  ctx.fillRect(846, 294, 22, 22);
  ctx.fillRect(938, 294, 22, 22);

  // Twin weathered vermilion hashira pillars
  const pillarGradL = ctx.createLinearGradient(850, 166, 864, 166);
  pillarGradL.addColorStop(0, '#ff8658');
  pillarGradL.addColorStop(0.45, '#db4226');
  pillarGradL.addColorStop(1, '#7a1c0e');
  ctx.fillStyle = pillarGradL;
  ctx.beginPath();
  ctx.moveTo(852, 162);
  ctx.lineTo(865, 162);
  ctx.lineTo(863, 296);
  ctx.lineTo(849, 296);
  ctx.closePath();
  ctx.fill();

  const pillarGradR = ctx.createLinearGradient(940, 166, 956, 166);
  pillarGradR.addColorStop(0, '#ff8658');
  pillarGradR.addColorStop(0.45, '#db4226');
  pillarGradR.addColorStop(1, '#7a1c0e');
  ctx.fillStyle = pillarGradR;
  ctx.beginPath();
  ctx.moveTo(941, 162);
  ctx.lineTo(954, 162);
  ctx.lineTo(957, 296);
  ctx.lineTo(943, 296);
  ctx.closePath();
  ctx.fill();

  // Secondary vermilion nuki tie-beam & wedge blocks (kusabi)
  ctx.fillStyle = '#d63e22';
  ctx.fillRect(830, 194, 148, 12);
  ctx.fillStyle = '#ff9266';
  ctx.fillRect(830, 194, 148, 2.5);
  ctx.fillStyle = '#1b1412';
  ctx.fillRect(848, 191, 20, 4);
  ctx.fillRect(938, 191, 20, 4);

  // Central lacquered shrine tablet (gakuzuka) with gold trim
  ctx.fillStyle = '#141010';
  ctx.strokeStyle = '#f5c378';
  ctx.lineWidth = 1.6;
  ctx.fillRect(894, 165, 20, 34);
  ctx.strokeRect(894, 165, 20, 34);
  ctx.fillStyle = '#f5c378';
  ctx.fillRect(903, 173, 2.5, 18);

  // Curved upturned vermilion shimaki & black tiled kasagi roof lintel
  ctx.fillStyle = '#df4427';
  ctx.beginPath();
  ctx.moveTo(818, 152);
  ctx.quadraticCurveTo(904, 168, 990, 152);
  ctx.lineTo(985, 166);
  ctx.quadraticCurveTo(904, 178, 823, 166);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#171313';
  ctx.beginPath();
  ctx.moveTo(814, 144);
  ctx.quadraticCurveTo(904, 162, 994, 144);
  ctx.lineTo(990, 154);
  ctx.quadraticCurveTo(904, 170, 818, 154);
  ctx.closePath();
  ctx.fill();

  // Golden afternoon catchlight kissing the upturned Torii roof crest
  ctx.strokeStyle = '#ffd98c';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(817, 145);
  ctx.quadraticCurveTo(904, 162, 991, 145);
  ctx.stroke();

  // Drifting autumn maple leaves (Momiji) across sunbeams & koi pool
  function drawMapleLeaf(lx, ly, r, rot, color) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.42;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const leaves = [
    [556, 56, 7.5, 0.4, '#e6492d'], [648, 128, 6.5, -0.5, '#f29538'],
    [742, 76, 7.0, 0.9, '#d63622'], [834, 108, 8.0, 0.2, '#f5a847'],
    [886, 232, 6.2, -0.7, '#e84c2c'], [932, 268, 6.8, 0.6, '#f5b452'],
    [836, 336, 6.0, 0.3, '#e04226'], [966, 344, 6.6, -0.4, '#f2983a'],
    [914, 382, 5.8, 0.8, '#dc3c24']
  ];
  leaves.forEach(([lx, ly, lr, rot, col]) => drawMapleLeaf(lx, ly, lr, rot, col));
  ctx.restore();

  // Lower Frieze: Vermilion Color-Bleed Radiance & 35mm Film Telemetry
  ctx.fillStyle = '#080504';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#f06d46';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const bounceStrip = ctx.createLinearGradient(258, 0, 738, 0);
  bounceStrip.addColorStop(0, '#ffe3a3');
  bounceStrip.addColorStop(0.36, '#f06d46');
  bounceStrip.addColorStop(0.68, '#b5301a');
  bounceStrip.addColorStop(1, '#5ec4af');
  ctx.fillStyle = bounceStrip;
  ctx.fillRect(258, 415, 480, 11);
  ctx.fillStyle = 'rgba(253, 244, 232, 0.82)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('KOMOREBI SUN · VERMILION BLEED', 258, 445);
  ctx.textAlign = 'right';
  ctx.fillText('KODAK GOLD 200 · KOI MIRROR', 738, 445);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = '#f06d46';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('C++ MULTI-BOUNCE GI  ·  KYOTO BATHHOUSE & COURTYARD', 56, 62);

  ctx.fillStyle = '#fdf6ea';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Komorebi', 54, 130);

  ctx.fillStyle = '#f5c378';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('3-BOUNCE GI', 56, 242);
  ctx.fillStyle = 'rgba(253, 246, 234, 0.82)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('TORII BOUNCE', 56, 268);
  ctx.fillText('SHOJI SHAFTS', 56, 292);
  ctx.fillText('35MM CAMERA', 56, 316);

  ctx.fillStyle = '#f5c378';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 18', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f06d46';
  ctx.fillText('C++ 3-BOUNCE GI · 35MM', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(240, 109, 70, 0.72)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 19 — COSMODROME BAY 4 (C++ MULTI-BOUNCE GI + 35MM FILM CAM) ─────────
function drawCosmodromeArtwork(ctx) {
  // Monumental brutalist aerospace hangar concrete-slate & smoked titanium backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#07080b');
  bg.addColorStop(0.45, '#13161d');
  bg.addColorStop(0.8, '#1d222b');
  bg.addColorStop(1, '#090b10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Overhead cathedral skylight sunbeam glow & safety-orange gantry radiance
  const skylightGlow = ctx.createRadialGradient(866, 78, 12, 866, 78, 215);
  skylightGlow.addColorStop(0, 'rgba(255, 238, 198, 0.50)');
  skylightGlow.addColorStop(0.42, 'rgba(245, 178, 96, 0.22)');
  skylightGlow.addColorStop(1, 'rgba(7, 8, 11, 0)');
  ctx.fillStyle = skylightGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const gantryGlow = ctx.createRadialGradient(946, 238, 8, 946, 238, 136);
  gantryGlow.addColorStop(0, 'rgba(242, 104, 34, 0.34)');
  gantryGlow.addColorStop(0.55, 'rgba(242, 104, 34, 0.10)');
  gantryGlow.addColorStop(1, 'rgba(7, 8, 11, 0)');
  ctx.fillStyle = gantryGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Upper Panoramic Brutalist Concrete Roof Girders & Blazing Skylight Bays (x=520..996, y=24..164)
  ctx.fillStyle = '#0c0e13';
  ctx.fillRect(524, 28, 470, 56);
  const skylightXs = [542, 622, 702, 782, 862, 932];
  skylightXs.forEach((sx, idx) => {
    const sw = idx < 4 ? 58 : 50;
    const skyBar = ctx.createLinearGradient(sx, 34, sx, 74);
    skyBar.addColorStop(0, '#fff9e6');
    skyBar.addColorStop(0.6, '#ffcf84');
    skyBar.addColorStop(1, 'rgba(245, 168, 82, 0.25)');
    ctx.fillStyle = skyBar;
    ctx.fillRect(sx, 36, sw, 32);

    // Volumetric cathedral sunbeam descending diagonally from each skylight
    const ray = ctx.createLinearGradient(sx + sw * 0.5, 68, sx + 56, idx >= 4 ? 336 : 168);
    ray.addColorStop(0, 'rgba(255, 236, 188, 0.28)');
    ray.addColorStop(0.65, 'rgba(245, 188, 112, 0.10)');
    ray.addColorStop(1, 'rgba(245, 174, 92, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(sx + 4, 68);
    ctx.lineTo(sx + sw - 4, 68);
    ctx.lineTo(sx + sw + (idx >= 4 ? 48 : 34), idx >= 4 ? 336 : 164);
    ctx.lineTo(sx + (idx >= 4 ? 14 : 10), idx >= 4 ? 336 : 164);
    ctx.closePath();
    ctx.fill();
  });

  // Heavy coffered concrete hangar roof ribs
  ctx.strokeStyle = 'rgba(162, 178, 200, 0.28)';
  ctx.lineWidth = 2.2;
  for (let gx = 524; gx <= 994; gx += 80) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, 160);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 210, 146, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(524, 84);
  ctx.lineTo(994, 84);
  ctx.stroke();

  // Flooded Concrete Flame Trench Planar Mirror Water (x=814..996, y=322..396)
  const trenchGrad = ctx.createLinearGradient(814, 322, 814, 396);
  trenchGrad.addColorStop(0, '#070a0f');
  trenchGrad.addColorStop(0.5, '#101620');
  trenchGrad.addColorStop(1, '#06080c');
  ctx.fillStyle = trenchGrad;
  ctx.fillRect(814, 322, 182, 74);

  // Waterline concrete deck ledge
  ctx.fillStyle = '#252a33';
  ctx.fillRect(814, 316, 182, 8);
  ctx.strokeStyle = 'rgba(255, 200, 128, 0.44)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(814, 324);
  ctx.lineTo(996, 324);
  ctx.stroke();

  // Crisp planar water mirror reflections of booster, skylights & safety-orange gantry
  ctx.fillStyle = 'rgba(218, 224, 232, 0.24)';
  ctx.fillRect(866, 326, 34, 62);
  ctx.fillStyle = 'rgba(255, 220, 152, 0.24)';
  ctx.fillRect(844, 326, 16, 56);
  ctx.fillStyle = 'rgba(242, 104, 34, 0.38)';
  ctx.fillRect(934, 326, 32, 62);
  // Subtle dark horizontal water-ripple breaks across reflection
  ctx.fillStyle = 'rgba(7, 10, 15, 0.52)';
  for (let wy = 334; wy < 392; wy += 9) {
    ctx.fillRect(816, wy, 178, 2.2);
  }

  // Colossal Derelict Orbital Booster Rocket (cx=882, y=102..318)
  const rx = 882;
  // Tapered fairing nosecone & main cylindrical core hull
  const hullGrad = ctx.createLinearGradient(rx - 22, 0, rx + 22, 0);
  hullGrad.addColorStop(0, '#f0e2c8');
  hullGrad.addColorStop(0.32, '#c8ced6');
  hullGrad.addColorStop(0.72, '#5c6472');
  hullGrad.addColorStop(1, '#262b34');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(rx, 102);
  ctx.quadraticCurveTo(rx + 18, 128, rx + 18, 156);
  ctx.lineTo(rx + 18, 294);
  ctx.lineTo(rx - 18, 294);
  ctx.lineTo(rx - 18, 156);
  ctx.quadraticCurveTo(rx - 18, 128, rx, 102);
  ctx.closePath();
  ctx.fill();

  // Twin side strap-on orbital boosters
  [-24, 24].forEach((ox) => {
    ctx.fillStyle = ox < 0 ? '#a8b0bc' : '#434a57';
    ctx.beginPath();
    ctx.moveTo(rx + ox, 198);
    ctx.lineTo(rx + ox + 8, 218);
    ctx.lineTo(rx + ox + 8, 296);
    ctx.lineTo(rx + ox - 8, 296);
    ctx.lineTo(rx + ox - 8, 218);
    ctx.closePath();
    ctx.fill();
  });

  // Aerospace interstage band rings & stenciled orange fuselage stripe
  ctx.fillStyle = '#1b1f28';
  ctx.fillRect(rx - 18, 174, 36, 9);
  ctx.fillRect(rx - 18, 232, 36, 8);
  ctx.fillStyle = '#f26822';
  ctx.fillRect(rx - 18, 190, 36, 5);
  // Crisp sunlit rim highlight along left hull flank
  ctx.strokeStyle = 'rgba(255, 240, 206, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rx, 103);
  ctx.quadraticCurveTo(rx - 18, 128, rx - 18, 156);
  ctx.lineTo(rx - 18, 294);
  ctx.stroke();

  // Scorched engine nozzle bells hovering above the flame trench
  [-15, -5, 5, 15].forEach((nx) => {
    ctx.fillStyle = '#1a1d24';
    ctx.strokeStyle = '#ffae54';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rx + nx - 4, 294);
    ctx.lineTo(rx + nx + 4, 294);
    ctx.lineTo(rx + nx + 6.5, 315);
    ctx.lineTo(rx + nx - 6.5, 315);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Safety-Orange Steel Gantry Crane Tower & Cantilevered Service Arms (x=932..986, y=132..318)
  const gx = 938;
  const gw = 38;
  ctx.strokeStyle = '#f26822';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(gx, 134);
  ctx.lineTo(gx, 318);
  ctx.moveTo(gx + gw, 134);
  ctx.lineTo(gx + gw, 318);
  ctx.stroke();

  // Industrial X-bracing lattice bays on the gantry tower
  ctx.strokeStyle = '#ff8a42';
  ctx.lineWidth = 1.7;
  for (let by = 140; by < 304; by += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, by);
    ctx.lineTo(gx + gw, by);
    ctx.moveTo(gx, by);
    ctx.lineTo(gx + gw, by + 28);
    ctx.moveTo(gx + gw, by);
    ctx.lineTo(gx, by + 28);
    ctx.stroke();
  }

  // Twin cantilevered umbilical access arms embracing the booster
  [168, 224].forEach((ay) => {
    ctx.fillStyle = '#e05818';
    ctx.fillRect(rx + 18, ay, gx - (rx + 18), 7);
    ctx.fillStyle = '#ffba6b';
    ctx.fillRect(rx + 18, ay, gx - (rx + 18), 2);
  });

  // Overhead yellow-orange hangar bridge crane beam & cable hook
  ctx.fillStyle = '#f26822';
  ctx.fillRect(820, 126, 166, 8);
  ctx.fillStyle = '#ffca6b';
  ctx.fillRect(820, 126, 166, 2.5);
  ctx.strokeStyle = 'rgba(232, 236, 242, 0.62)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(848, 134);
  ctx.lineTo(848, 178);
  ctx.stroke();
  ctx.restore();

  // Lower Frieze: 48M Hangar Bay Section & 35mm CineStill Telemetry
  ctx.fillStyle = '#06070a';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#f26822';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  for (let rib = 0; rib < 16; rib++) {
    const bx = 258 + rib * 30;
    const isLit = rib >= 4 && rib <= 11;
    ctx.fillStyle = isLit ? (rib % 2 === 0 ? '#ffae42' : '#f26822') : 'rgba(156, 170, 190, 0.34)';
    ctx.fillRect(bx, 415, 18, isLit ? 12 : 8);
  }
  ctx.fillStyle = 'rgba(243, 239, 232, 0.82)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('48M HANGAR · SKYLIGHT SHAFTS', 258, 446);
  ctx.textAlign = 'right';
  ctx.fillText('CINESTILL 800T · FLOODED TRENCH', 730, 446);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = '#ffae42';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('C++ MULTI-BOUNCE GI  ·  DERELICT ORBITAL HANGAR', 56, 62);

  ctx.fillStyle = '#f5f2ec';
  ctx.font = 'italic 600 58px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Cosmodrome', 54, 128);

  ctx.fillStyle = '#f26822';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('BAY 04 · 48M', 56, 242);
  ctx.fillStyle = 'rgba(245, 242, 236, 0.82)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('3-BOUNCE GI', 56, 268);
  ctx.fillText('FLOODED TRENCH', 56, 292);
  ctx.fillText('35MM CAMERA', 56, 316);

  ctx.fillStyle = '#ffae42';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 19', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f26822';
  ctx.fillText('C++ 3-BOUNCE GI · 35MM', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(242, 104, 34, 0.72)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── NO. 21 — ROUTE 66: LAST STOP (C++ MULTI-BOUNCE GI + 35MM FILM CAM) ──────
function drawRoute66Artwork(ctx) {
  // Deep Mojave nocturnal indigo twilight sky backdrop (CineStill 800T tungsten-teal grade)
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#050816');
  bg.addColorStop(0.38, '#0c1534');
  bg.addColorStop(0.72, '#18244a');
  bg.addColorStop(1, '#091020');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle desert twilight horizon band across the upper panorama (y=90..176)
  const duskBand = ctx.createLinearGradient(0, 74, 0, 184);
  duskBand.addColorStop(0, 'rgba(18, 28, 66, 0)');
  duskBand.addColorStop(0.55, 'rgba(46, 56, 108, 0.34)');
  duskBand.addColorStop(0.86, 'rgba(138, 72, 86, 0.24)');
  duskBand.addColorStop(1, 'rgba(22, 26, 46, 0)');
  ctx.fillStyle = duskBand;
  ctx.fillRect(0, 74, 1024, 110);

  // Warm fluorescent canopy radiance pooling under the station roof (cx=902, cy=252)
  const canopyGlow = ctx.createRadialGradient(902, 246, 12, 902, 246, 168);
  canopyGlow.addColorStop(0, 'rgba(255, 244, 198, 0.52)');
  canopyGlow.addColorStop(0.38, 'rgba(255, 200, 114, 0.26)');
  canopyGlow.addColorStop(0.72, 'rgba(66, 224, 212, 0.10)');
  canopyGlow.addColorStop(1, 'rgba(5, 8, 22, 0)');
  ctx.fillStyle = canopyGlow;
  ctx.fillRect(0, 0, 1024, 480);

  // CineStill 800T crimson halation halo behind the glowing LAST STOP neon pylon sign
  const neonHalo = ctx.createRadialGradient(940, 88, 8, 940, 88, 124);
  neonHalo.addColorStop(0, 'rgba(255, 72, 92, 0.46)');
  neonHalo.addColorStop(0.45, 'rgba(255, 92, 76, 0.18)');
  neonHalo.addColorStop(0.78, 'rgba(64, 228, 218, 0.10)');
  neonHalo.addColorStop(1, 'rgba(5, 8, 22, 0)');
  ctx.fillStyle = neonHalo;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Crisp Mojave desert twilight stars across the indigo upper sky (x=538..886, y=32..118)
  const desertStars = [
    [544, 42, 1.3], [586, 36, 1.0], [624, 52, 1.5], [660, 38, 1.1],
    [698, 48, 1.6], [740, 34, 1.2], [780, 56, 1.4], [814, 40, 1.7],
    [852, 48, 1.3], [876, 36, 1.1], [604, 82, 1.0], [724, 76, 1.2],
    [796, 86, 1.1], [866, 98, 1.2]
  ];
  desertStars.forEach(([sx, sy, sr], idx) => {
    ctx.fillStyle = idx % 3 === 0 ? 'rgba(176, 232, 255, 0.85)' : 'rgba(255, 240, 214, 0.78)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Distant stepped Mojave flat-top mesas along the dusk horizon (x=518..996, y=132..174)
  ctx.fillStyle = '#0e152c';
  ctx.beginPath();
  ctx.moveTo(518, 168);
  ctx.lineTo(536, 148);
  ctx.lineTo(590, 148);
  ctx.lineTo(606, 158);
  ctx.lineTo(644, 158);
  ctx.lineTo(662, 138);
  ctx.lineTo(728, 138);
  ctx.lineTo(748, 154);
  ctx.lineTo(798, 154);
  ctx.lineTo(818, 144);
  ctx.lineTo(886, 144);
  ctx.lineTo(904, 160);
  ctx.lineTo(996, 160);
  ctx.lineTo(996, 174);
  ctx.lineTo(518, 174);
  ctx.closePath();
  ctx.fill();

  // Subtle violet-amber sunset rim tracing the desert mesa tops
  ctx.strokeStyle = 'rgba(222, 132, 118, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(536, 148);
  ctx.lineTo(590, 148);
  ctx.moveTo(662, 138);
  ctx.lineTo(728, 138);
  ctx.moveTo(818, 144);
  ctx.lineTo(886, 144);
  ctx.stroke();

  // Wooden Highway Utility Poles & Sagging Catenary Desert Power Lines (x=528..896)
  const poles = [
    { x: 566, topY: 66, baseY: 164, armW: 26, scale: 0.74 },
    { x: 694, topY: 54, baseY: 164, armW: 32, scale: 0.86 },
    { x: 834, topY: 42, baseY: 224, armW: 38, scale: 1.0 }
  ];

  // Sagging desert power lines spanning between utility poles & dropping to the station canopy
  ctx.strokeStyle = 'rgba(176, 198, 232, 0.44)';
  ctx.lineWidth = 1.2;
  const wireOffsets = [
    { yOff: 12, xSign: -0.44, sag: 17 },
    { yOff: 12, xSign: 0.44, sag: 21 },
    { yOff: 22, xSign: -0.36, sag: 19 },
    { yOff: 22, xSign: 0.36, sag: 23 }
  ];
  wireOffsets.forEach((w) => {
    ctx.beginPath();
    // Lead-in span cleanly below the eyebrow strip into the first pole
    const p0x = poles[0].x + poles[0].armW * w.xSign;
    const p0y = poles[0].topY + w.yOff * poles[0].scale;
    ctx.moveTo(524, p0y + 10);
    ctx.quadraticCurveTo(545, p0y + w.sag * 0.75, p0x, p0y);

    // Span Pole 0 -> Pole 1
    const p1x = poles[1].x + poles[1].armW * w.xSign;
    const p1y = poles[1].topY + w.yOff * poles[1].scale;
    ctx.quadraticCurveTo((p0x + p1x) * 0.5, Math.max(p0y, p1y) + w.sag, p1x, p1y);

    // Span Pole 1 -> Pole 2
    const p2x = poles[2].x + poles[2].armW * w.xSign;
    const p2y = poles[2].topY + w.yOff * poles[2].scale;
    ctx.quadraticCurveTo((p1x + p2x) * 0.5, Math.max(p1y, p2y) + w.sag + 4, p2x, p2y);
    ctx.stroke();

    // Service drop cable sagging from Pole 2 into the gas station canopy fascia
    ctx.beginPath();
    ctx.moveTo(p2x, p2y);
    ctx.quadraticCurveTo(862, p2y + 62, 878, 192);
    ctx.stroke();
  });

  // Render the three weathered timber utility poles & ceramic insulators
  poles.forEach((pole) => {
    ctx.fillStyle = '#181c2e';
    ctx.strokeStyle = 'rgba(130, 154, 198, 0.36)';
    ctx.lineWidth = 1.0;
    const pw = 4.2 * pole.scale;
    ctx.fillRect(pole.x - pw * 0.5, pole.topY, pw, pole.baseY - pole.topY);

    // Twin timber crossarms
    const armY1 = pole.topY + 12 * pole.scale;
    const armY2 = pole.topY + 22 * pole.scale;
    ctx.fillStyle = '#21263d';
    ctx.fillRect(pole.x - pole.armW * 0.5, armY1 - 1.8, pole.armW, 3.2 * pole.scale);
    ctx.fillRect(pole.x - pole.armW * 0.42, armY2 - 1.5, pole.armW * 0.84, 2.8 * pole.scale);

    // Diagonal steel crossarm braces & tiny glass insulators
    ctx.strokeStyle = 'rgba(154, 178, 218, 0.34)';
    ctx.beginPath();
    ctx.moveTo(pole.x - pole.armW * 0.28, armY1);
    ctx.lineTo(pole.x, armY1 + 10 * pole.scale);
    ctx.lineTo(pole.x + pole.armW * 0.28, armY1);
    ctx.stroke();

    ctx.fillStyle = '#70d8d4';
    [-0.44, 0.44].forEach((side) => {
      ctx.fillRect(pole.x + pole.armW * side - 1.2, armY1 - 4.2, 2.4, 3.0);
    });
  });

  // Towering Vintage Neon "LAST STOP" Pylon Sign (right skyline x=890..988, y=46..196)
  // Steel pylon mast anchoring the sign behind the canopy
  const mastGrad = ctx.createLinearGradient(935, 114, 945, 114);
  mastGrad.addColorStop(0, '#5a6882');
  mastGrad.addColorStop(0.5, '#252c3e');
  mastGrad.addColorStop(1, '#121624');
  ctx.fillStyle = mastGrad;
  ctx.fillRect(936, 114, 9, 82);

  // Scalloped retro enamel neon sign cabinet
  ctx.save();
  ctx.shadowColor = '#ff4358';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#121324';
  roundedRectPath(ctx, 892, 50, 94, 62, 12);
  ctx.fill();
  ctx.strokeStyle = '#ff4b5e';
  ctx.lineWidth = 3.0;
  roundedRectPath(ctx, 892, 50, 94, 62, 12);
  ctx.stroke();

  // Inner electric CineStill teal neon raceway tube
  ctx.shadowColor = '#3cf0e2';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#6cf7ec';
  ctx.lineWidth = 1.4;
  roundedRectPath(ctx, 898, 56, 82, 50, 8);
  ctx.stroke();

  // Glowing Neon "LAST STOP" Typography
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ff5268';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#fff2df';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('LAST', 939, 77);
  ctx.shadowColor = '#3cece0';
  ctx.fillStyle = '#b4fff7';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('STOP', 939, 98);

  // Sub-cabinet miniature amber "RT 66 · GAS" badge mounted on the pylon mast
  ctx.shadowColor = '#ffaa44';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#141522';
  ctx.strokeStyle = '#ffbe62';
  ctx.lineWidth = 1.6;
  roundedRectPath(ctx, 908, 120, 62, 22, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe5ad';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('RT 66 GAS', 939, 135);
  ctx.textAlign = 'left';
  ctx.restore();

  // Matte-First Cracked Desert Asphalt Forecourt (x=814..996, y=322..396)
  const asphaltGrad = ctx.createLinearGradient(814, 322, 814, 396);
  asphaltGrad.addColorStop(0, '#131622');
  asphaltGrad.addColorStop(0.45, '#1a1b24');
  asphaltGrad.addColorStop(1, '#0c0e16');
  ctx.fillStyle = asphaltGrad;
  ctx.fillRect(814, 322, 182, 74);

  // Warm multi-bounce fluorescent + neon GI pool diffused across matte desert tarmac
  const tarmacPool = ctx.createRadialGradient(904, 344, 10, 904, 354, 96);
  tarmacPool.addColorStop(0, 'rgba(255, 222, 148, 0.34)');
  tarmacPool.addColorStop(0.5, 'rgba(255, 168, 86, 0.16)');
  tarmacPool.addColorStop(0.82, 'rgba(66, 226, 214, 0.08)');
  tarmacPool.addColorStop(1, 'rgba(12, 14, 22, 0)');
  ctx.fillStyle = tarmacPool;
  ctx.fillRect(814, 322, 182, 74);

  // Subtle crimson neon bleed grazing the right asphalt shoulder
  const redBleed = ctx.createRadialGradient(972, 342, 4, 972, 348, 56);
  redBleed.addColorStop(0, 'rgba(255, 72, 88, 0.24)');
  redBleed.addColorStop(1, 'rgba(12, 14, 22, 0)');
  ctx.fillStyle = redBleed;
  ctx.fillRect(814, 322, 182, 74);

  // Faded ochre forecourt bay stripes & fine matte desert asphalt cracks
  ctx.strokeStyle = 'rgba(232, 188, 98, 0.30)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(824, 358);
  ctx.lineTo(846, 336);
  ctx.moveTo(984, 358);
  ctx.lineTo(962, 336);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(5, 7, 13, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(836, 376);
  ctx.lineTo(858, 364);
  ctx.lineTo(874, 372);
  ctx.lineTo(898, 360);
  ctx.moveTo(918, 382);
  ctx.lineTo(942, 368);
  ctx.lineTo(968, 378);
  ctx.stroke();

  // Recessed Desert Service Station Storefront Behind the Fuel Island (x=838..966, y=224..322)
  ctx.fillStyle = '#1b1d28';
  ctx.fillRect(840, 226, 126, 96);
  // Warm interior tungsten-lit convenience store bay window
  const shopWindow = ctx.createLinearGradient(854, 240, 854, 306);
  shopWindow.addColorStop(0, '#ffe6a8');
  shopWindow.addColorStop(0.55, '#f0a652');
  shopWindow.addColorStop(1, '#7a4524');
  ctx.fillStyle = shopWindow;
  ctx.fillRect(854, 242, 98, 56);
  // Window mullions & subtle backlit shelf silhouettes
  ctx.fillStyle = 'rgba(24, 20, 26, 0.42)';
  ctx.fillRect(854, 274, 98, 5);
  ctx.fillRect(854, 288, 98, 10);
  ctx.strokeStyle = '#252736';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(854, 242, 98, 56);
  ctx.beginPath();
  ctx.moveTo(886, 242);
  ctx.lineTo(886, 298);
  ctx.moveTo(920, 242);
  ctx.lineTo(920, 298);
  ctx.stroke();

  // Tiny glowing ruby "OPEN" neon sign inside the storefront window
  ctx.save();
  ctx.shadowColor = '#ff3d54';
  ctx.shadowBlur = 7;
  ctx.strokeStyle = '#ff5468';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(892, 250, 22, 11);
  ctx.fillStyle = '#ffeef0';
  ctx.font = '700 6.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OPEN', 903, 258);
  ctx.textAlign = 'left';
  ctx.restore();

  // Volumetric Warm Fluorescent Canopy Downlight Cone (y=212..330)
  const fluorCone = ctx.createLinearGradient(902, 212, 902, 336);
  fluorCone.addColorStop(0, 'rgba(255, 250, 214, 0.44)');
  fluorCone.addColorStop(0.45, 'rgba(255, 226, 152, 0.18)');
  fluorCone.addColorStop(1, 'rgba(255, 204, 120, 0.02)');
  ctx.fillStyle = fluorCone;
  ctx.beginPath();
  ctx.moveTo(824, 212);
  ctx.lineTo(982, 212);
  ctx.lineTo(992, 336);
  ctx.lineTo(814, 336);
  ctx.closePath();
  ctx.fill();

  // Twin Steel Canopy Support Stanchion Columns (catching warm inward GI & cool outer moonlight)
  [828, 970].forEach((cx) => {
    const colGrad = ctx.createLinearGradient(cx, 0, cx + 10, 0);
    if (cx < 900) {
      colGrad.addColorStop(0, '#273452');
      colGrad.addColorStop(0.55, '#596174');
      colGrad.addColorStop(1, '#ffe2a6');
    } else {
      colGrad.addColorStop(0, '#ffe2a6');
      colGrad.addColorStop(0.45, '#596174');
      colGrad.addColorStop(1, '#273452');
    }
    ctx.fillStyle = colGrad;
    ctx.fillRect(cx, 212, 10, 116);
    // Concrete protective bollard footing
    ctx.fillStyle = '#383b48';
    ctx.fillRect(cx - 2, 316, 14, 14);
  });

  // Hero Mid-Century Gas Station Canopy Roof & Glowing Fluorescent Soffit (x=814..992, y=184..214)
  // Upper weathered off-white enamel canopy fascia
  ctx.fillStyle = '#dfd8c8';
  ctx.fillRect(814, 186, 178, 22);
  // Subtle indigo night-sky top overhang shadow
  ctx.fillStyle = '#8b94ad';
  ctx.fillRect(814, 186, 178, 4);
  // Iconic Route 66 crimson mid-century racing band across the canopy fascia
  ctx.fillStyle = '#d9362e';
  ctx.fillRect(814, 195, 178, 7);
  // Electric CineStill teal neon accent tube tracing the canopy lip
  ctx.save();
  ctx.shadowColor = '#38f0e2';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#7cfff5';
  ctx.fillRect(814, 206, 178, 3);
  ctx.restore();

  // Glowing Warm Fluorescent Tube Banks recessed beneath the canopy soffit
  ctx.save();
  ctx.shadowColor = '#ffea9c';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fffbe0';
  ctx.fillRect(838, 210, 50, 5);
  ctx.fillRect(916, 210, 50, 5);
  ctx.restore();

  // Raised Concrete Fuel Pump Island & Grounded Contact Shadow (x=848..958, y=318..332)
  ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
  ctx.fillRect(844, 330, 118, 6);
  ctx.fillStyle = '#4e505c';
  roundedRectPath(ctx, 848, 318, 110, 13, 5);
  ctx.fill();
  ctx.fillStyle = '#e5a93a';
  ctx.fillRect(852, 326, 102, 4);

  // Twin Vintage 1960s Red Fuel Pumps with Glowing Milk-Glass Globes & Draped Hoses
  function drawVintageFuelPump(px) {
    // Contact shadow on island
    ctx.fillStyle = 'rgba(8, 8, 12, 0.55)';
    ctx.fillRect(px - 14, 316, 28, 4);

    // Vintage rounded-top red enamel pump cabinet
    const pumpGrad = ctx.createLinearGradient(px - 12, 266, px + 12, 266);
    pumpGrad.addColorStop(0, '#ff6d59');
    pumpGrad.addColorStop(0.4, '#d92b24');
    pumpGrad.addColorStop(1, '#6f1110');
    ctx.fillStyle = pumpGrad;
    roundedRectPath(ctx, px - 12, 264, 24, 54, 6);
    ctx.fill();

    // Brushed chrome upper & lower trim ribs
    ctx.fillStyle = '#e2e6ef';
    ctx.fillRect(px - 12, 294, 24, 2.5);
    ctx.fillRect(px - 13, 313, 26, 5);

    // Warm backlit cream analog price & gallon register dial
    ctx.fillStyle = '#fff2cc';
    ctx.fillRect(px - 8.5, 272, 17, 17);
    ctx.fillStyle = '#242228';
    ctx.fillRect(px - 6.5, 275, 13, 4);
    ctx.fillRect(px - 6.5, 282, 13, 4);
    ctx.fillStyle = '#ffe5a0';
    ctx.fillRect(px - 5, 276, 3, 2);
    ctx.fillRect(px - 1, 276, 3, 2);
    ctx.fillRect(px + 3, 276, 2.5, 2);

    // Illuminated vintage milk-glass globe perched atop the pump
    ctx.save();
    ctx.shadowColor = '#fff1be';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(px, 255, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#d92b24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, 255, 7.2, 0, Math.PI * 2);
    ctx.stroke();

    // Draped black rubber fuel hose & chrome nozzle holster on pump flank
    ctx.strokeStyle = '#0c0d14';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px + 12, 276);
    ctx.quadraticCurveTo(px + 20, 304, px + 12, 310);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 224, 162, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(px + 12, 276);
    ctx.quadraticCurveTo(px + 18, 298, px + 12, 308);
    ctx.stroke();
  }
  drawVintageFuelPump(876);
  drawVintageFuelPump(926);
  ctx.restore();

  // Lower Frieze: CineStill 800T Practical GI Radiance Spectrum & 35mm Film Telemetry
  ctx.fillStyle = '#05070f';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#4ae3d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const giSpectrum = ctx.createLinearGradient(258, 0, 738, 0);
  giSpectrum.addColorStop(0, '#fff4c4');
  giSpectrum.addColorStop(0.28, '#ffad4d');
  giSpectrum.addColorStop(0.56, '#ff485a');
  giSpectrum.addColorStop(0.80, '#3ee6d8');
  giSpectrum.addColorStop(1, '#264488');
  ctx.fillStyle = giSpectrum;
  ctx.fillRect(258, 415, 480, 11);

  // Subtle 35mm film sprocket ticks framing the spectrum strip
  ctx.fillStyle = 'rgba(248, 242, 232, 0.32)';
  for (let fx = 264; fx <= 728; fx += 24) {
    ctx.fillRect(fx, 408, 8, 3);
  }

  ctx.fillStyle = 'rgba(248, 242, 232, 0.84)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('FLUORESCENT CANOPY · NEON BLEED', 258, 446);
  ctx.textAlign = 'right';
  ctx.fillText('CINESTILL 800T · MOJAVE DUSK', 738, 446);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = '#ffbe62';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('C++ MULTI-BOUNCE GI  ·  MOJAVE NOCTURNAL STATION', 56, 62);

  ctx.fillStyle = '#fdf6eb';
  ctx.font = 'italic 600 54px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Route 66: Last Stop', 54, 128);

  ctx.fillStyle = '#4ae3d6';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('3-BOUNCE GI', 56, 242);
  ctx.fillStyle = 'rgba(253, 246, 235, 0.84)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('FLUORESCENT', 56, 268);
  ctx.fillText('NEON BLEED', 56, 292);
  ctx.fillText('CINESTILL 800T', 56, 316);

  ctx.fillStyle = '#ffbe62';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NO. 21', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#4ae3d6';
  ctx.fillText('C++ 3-BOUNCE GI · 35MM', 968, 436);
  ctx.textAlign = 'left';

  // Dual-tone tungsten-to-teal archival cassette border frame
  const borderGrad = ctx.createLinearGradient(26, 24, 998, 456);
  borderGrad.addColorStop(0, 'rgba(255, 190, 98, 0.78)');
  borderGrad.addColorStop(0.5, 'rgba(255, 88, 102, 0.72)');
  borderGrad.addColorStop(1, 'rgba(74, 227, 214, 0.80)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── SHARED TECHNICAL LAB GRID HELPER FOR GEMINI 4 LABS ──────────────────────
function drawLabGridBackdrop(ctx, c0, c1, c2, gridColor) {
  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, c0);
  bg.addColorStop(0.55, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let gx = 520; gx <= 996; gx += 26) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 36; gy <= 388; gy += 26) {
    ctx.beginPath();
    ctx.moveTo(520, gy);
    ctx.lineTo(996, gy);
    ctx.stroke();
  }
  ctx.restore();
}

// ── LAB 01 — GLASS TIDE ─────────────────────────────────────────────────────
function drawLabGlassTideArtwork(ctx) {
  drawLabGridBackdrop(ctx, '#040e12', '#09242c', '#13424a', 'rgba(116, 250, 232, 0.09)');

  const prismGlow = ctx.createRadialGradient(904, 204, 10, 904, 204, 165);
  prismGlow.addColorStop(0, 'rgba(116, 250, 232, 0.34)');
  prismGlow.addColorStop(0.55, 'rgba(66, 178, 255, 0.12)');
  prismGlow.addColorStop(1, 'rgba(4, 14, 18, 0)');
  ctx.fillStyle = prismGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Circular wiper-lens aperture arc on right stage
  ctx.strokeStyle = 'rgba(142, 249, 235, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(904, 254, 72, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  // Wiper blade sweeping through arc
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(904, 254);
  ctx.lineTo(946, 194);
  ctx.stroke();

  // Analytical Gerstner wave curves + surface normal arrows
  for (let l = 0; l < 4; l++) {
    ctx.strokeStyle = l === 1 ? '#8ef9eb' : `rgba(110, 224, 242, ${0.42 + l * 0.14})`;
    ctx.lineWidth = l === 1 ? 2.4 : 1.5;
    ctx.beginPath();
    for (let x = 818; x <= 990; x += 5) {
      const t = (x - 818) / 172;
      const y = 276 + l * 22 - Math.sin(t * Math.PI * 2.2 + l * 0.9) * 16;
      if (x === 818) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Specular raindrop beads on outer rim
  [[846, 126, 4.5], [876, 112, 3.2], [954, 134, 5.0], [968, 172, 3.5]].forEach(([dx, dy, dr]) => {
    ctx.strokeStyle = '#8ef9eb';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  // Lower Frieze: GLSL Uniform Sliders
  ctx.fillStyle = '#02080a';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#8ef9eb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const uniforms = [
    { name: 'SWELL', v: 0.78 },
    { name: 'WIND', v: 0.65 },
    { name: 'SSS', v: 0.88 },
    { name: 'WIPER', v: 0.52 }
  ];
  ctx.save();
  ctx.font = '500 10px "JetBrains Mono", monospace';
  uniforms.forEach((u, idx) => {
    const ux = 258 + idx * 124;
    ctx.fillStyle = 'rgba(232, 255, 250, 0.78)';
    ctx.fillText(u.name, ux, 422);
    ctx.fillStyle = 'rgba(142, 249, 235, 0.22)';
    ctx.fillRect(ux, 430, 94, 6);
    ctx.fillStyle = '#8ef9eb';
    ctx.fillRect(ux, 430, Math.round(94 * u.v), 6);
  });
  ctx.restore();

  ctx.fillStyle = '#8ef9eb';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4 LABS  ·  PURE-SHADER OCEAN & WIPER STUDY', 56, 62);

  ctx.fillStyle = '#f2fffd';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Glass Tide', 54, 130);

  ctx.fillStyle = '#8ef9eb';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('SHADER LAB', 56, 242);
  ctx.fillStyle = 'rgba(242, 255, 253, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('8-OCT GERSTNER', 56, 268);
  ctx.fillText('NISHITA PMREM', 56, 292);
  ctx.fillText('FEEDS NO. 10', 56, 316);

  ctx.fillStyle = '#8ef9eb';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('LAB 01', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 LABS · GLSL', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(142, 249, 235, 0.66)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── LAB 02 — CAUSTIC SANCTUM ────────────────────────────────────────────────
function drawLabCausticSanctumArtwork(ctx) {
  drawLabGridBackdrop(ctx, '#0e0c09', '#211c15', '#342b20', 'rgba(255, 228, 168, 0.08)');

  const rayGlow = ctx.createRadialGradient(904, 182, 8, 904, 182, 165);
  rayGlow.addColorStop(0, 'rgba(255, 228, 168, 0.34)');
  rayGlow.addColorStop(0.55, 'rgba(116, 242, 224, 0.14)');
  rayGlow.addColorStop(1, 'rgba(14, 12, 9, 0)');
  ctx.fillStyle = rayGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Optical oculus aperture + ray reflection bounce diagram
  ctx.strokeStyle = '#ffe4a8';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(904, 96, 40, 12, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Incident & reflected optical rays bouncing off y=280 mirror plane
  ctx.strokeStyle = 'rgba(255, 228, 168, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(876, 102);
  ctx.lineTo(904, 280);
  ctx.lineTo(966, 164);
  ctx.moveTo(932, 102);
  ctx.lineTo(864, 280);
  ctx.lineTo(824, 188);
  ctx.stroke();

  // Mirror plane axis y=280
  ctx.strokeStyle = '#7ef5e2';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(818, 280);
  ctx.lineTo(990, 280);
  ctx.stroke();

  // Projected Voronoi caustic interference mesh below mirror axis
  ctx.strokeStyle = 'rgba(126, 245, 226, 0.65)';
  ctx.lineWidth = 1.3;
  const nodes = [
    [834, 304], [872, 318], [910, 300], [952, 322], [978, 304],
    [852, 352], [898, 344], [942, 358]
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [1, 5], [1, 6], [2, 6], [3, 7], [4, 7], [5, 6], [6, 7]];
  edges.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(nodes[a][0], nodes[a][1]);
    ctx.lineTo(nodes[b][0], nodes[b][1]);
    ctx.stroke();
  });
  ctx.restore();

  // Lower Frieze: Pipeline Pass Readout
  ctx.fillStyle = '#090705';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ffe4a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const passes = ['CSG BATCH', '0.5× MIRROR', 'VORONOI CAUSTICS', 'N8AO'];
  ctx.save();
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  passes.forEach((p, idx) => {
    const px = 296 + idx * 134;
    ctx.strokeStyle = idx % 2 === 0 ? '#ffe4a8' : '#7ef5e2';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px - 52, 415, 104, 28);
    ctx.fillStyle = 'rgba(255, 248, 232, 0.85)';
    ctx.fillText(p, px, 433);
  });
  ctx.restore();

  ctx.fillStyle = '#ffe4a8';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4 LABS  ·  MIRROR WATER & CAUSTICS STUDY', 56, 62);

  ctx.fillStyle = '#fff9ed';
  ctx.font = 'italic 600 58px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Caustic Sanctum', 54, 128);

  ctx.fillStyle = '#7ef5e2';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('SHADER LAB', 56, 242);
  ctx.fillStyle = 'rgba(255, 249, 237, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('PLANAR MIRROR', 56, 268);
  ctx.fillText('VORONOI PROJ', 56, 292);
  ctx.fillText('FEEDS NO. 12', 56, 316);

  ctx.fillStyle = '#ffe4a8';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('LAB 02', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 LABS · GLSL', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 228, 168, 0.66)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── LAB 03 — GYROID ABYSS ───────────────────────────────────────────────────
function drawLabGyroidAbyssArtwork(ctx) {
  drawLabGridBackdrop(ctx, '#030a12', '#071c2b', '#0d3145', 'rgba(98, 244, 255, 0.09)');

  const sdfGlow = ctx.createRadialGradient(904, 214, 6, 904, 214, 165);
  sdfGlow.addColorStop(0, 'rgba(98, 244, 255, 0.36)');
  sdfGlow.addColorStop(0.55, 'rgba(84, 164, 255, 0.12)');
  sdfGlow.addColorStop(1, 'rgba(3, 10, 18, 0)');
  ctx.fillStyle = sdfGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Gyroid minimal-surface iso-lattice waves (x=820..988, y=82..354)
  for (let row = 0; row < 8; row++) {
    const baseY = 98 + row * 34;
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(98, 244, 255, 0.78)' : 'rgba(255, 202, 112, 0.54)';
    ctx.lineWidth = row === 3 || row === 4 ? 2.2 : 1.3;
    ctx.beginPath();
    for (let x = 820; x <= 988; x += 4) {
      const u = ((x - 820) / 168) * Math.PI * 3;
      const y = baseY + Math.sin(u + row * 0.8) * Math.cos(row * 0.65) * 14;
      if (x === 820) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Sphere-tracing step circles converging toward surface hit
  const steps = [
    [846, 216, 26], [872, 216, 18], [890, 216, 12], [902, 216, 7], [909, 216, 3.5]
  ];
  steps.forEach(([sx, sy, sr]) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  // Lower Frieze: Raymarch Step & FragDepth Strip
  ctx.fillStyle = '#02060c';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#62f4ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.fillStyle = 'rgba(232, 251, 255, 0.82)';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('sin(x)cos(y) + sin(y)cos(z) + sin(z)cos(x) = 0  ·  gl_FragDepth', 512, 435);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#62f4ff';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4 LABS  ·  HYBRID gl_FragDepth SDF STUDY', 56, 62);

  ctx.fillStyle = '#ecfcff';
  ctx.font = 'italic 600 62px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Gyroid Abyss', 54, 130);

  ctx.fillStyle = '#62f4ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('SHADER LAB', 56, 242);
  ctx.fillStyle = 'rgba(236, 252, 255, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('≤48 MARCH STEPS', 56, 268);
  ctx.fillText('SONAR CONTOUR', 56, 292);
  ctx.fillText('FEEDS NO. 14', 56, 316);

  ctx.fillStyle = '#62f4ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('LAB 03', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 LABS · GLSL', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(98, 244, 255, 0.66)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── LAB 04 — MAGMA FRACTURE ─────────────────────────────────────────────────
function drawLabMagmaFractureArtwork(ctx) {
  drawLabGridBackdrop(ctx, '#160908', '#1d1220', '#092434', 'rgba(255, 196, 130, 0.08)');

  const warmGlow = ctx.createRadialGradient(888, 152, 8, 888, 152, 135);
  warmGlow.addColorStop(0, 'rgba(255, 132, 42, 0.42)');
  warmGlow.addColorStop(1, 'rgba(22, 9, 8, 0)');
  ctx.fillStyle = warmGlow;
  ctx.fillRect(0, 0, 1024, 480);

  const iceGlow = ctx.createRadialGradient(924, 296, 8, 924, 296, 135);
  iceGlow.addColorStop(0, 'rgba(112, 229, 255, 0.40)');
  iceGlow.addColorStop(1, 'rgba(9, 36, 52, 0)');
  ctx.fillStyle = iceGlow;
  ctx.fillRect(0, 0, 1024, 480);

  ctx.save();
  // Diagonal phase-transition split between 1200°C Magma (upper) and Glacier Ice (lower)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(816, 272);
  ctx.lineTo(992, 168);
  ctx.stroke();
  ctx.setLineDash([]);

  // Upper volcanic Voronoi veins (incandescent orange-white)
  ctx.strokeStyle = '#ff7b24';
  ctx.shadowColor = '#ff5400';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(830, 106);
  ctx.lineTo(882, 146);
  ctx.lineTo(936, 114);
  ctx.moveTo(882, 146);
  ctx.lineTo(896, 206);
  ctx.lineTo(846, 226);
  ctx.moveTo(896, 206);
  ctx.lineTo(958, 174);
  ctx.stroke();
  ctx.strokeStyle = '#fff2c2';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Lower refractive glacier fractures (crystalline ice cyan)
  ctx.strokeStyle = '#70e5ff';
  ctx.shadowColor = '#38cfff';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(848, 286);
  ctx.lineTo(902, 268);
  ctx.lineTo(962, 242);
  ctx.moveTo(902, 268);
  ctx.lineTo(918, 336);
  ctx.lineTo(858, 358);
  ctx.moveTo(918, 336);
  ctx.lineTo(976, 326);
  ctx.stroke();
  ctx.strokeStyle = '#ebfcff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();

  // Lower Frieze: Dual-State Magma ↔ Glacier Spectrum
  ctx.fillStyle = '#07050a';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = '#ffa652';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  const dualGrad = ctx.createLinearGradient(262, 0, 742, 0);
  dualGrad.addColorStop(0, '#ff4d1a');
  dualGrad.addColorStop(0.38, '#ffd166');
  dualGrad.addColorStop(0.5, '#ffffff');
  dualGrad.addColorStop(0.66, '#70e5ff');
  dualGrad.addColorStop(1, '#1c6ea8');
  ctx.fillStyle = dualGrad;
  ctx.fillRect(262, 415, 480, 14);
  ctx.fillStyle = 'rgba(250, 248, 255, 0.82)';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText('1200°C MAGMA', 262, 448);
  ctx.textAlign = 'right';
  ctx.fillText('IOR 1.31 GLACIER', 742, 448);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffa652';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('GEMINI 4 LABS  ·  BLACKBODY BASALT & GLACIER STUDY', 56, 62);

  ctx.fillStyle = '#fff6f0';
  ctx.font = 'italic 600 58px "Cormorant Garamond", "Georgia", serif';
  ctx.fillText('Magma Fracture', 54, 128);

  ctx.fillStyle = '#70e5ff';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('SHADER LAB', 56, 242);
  ctx.fillStyle = 'rgba(255, 246, 240, 0.78)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('TRAIL HEAT RT', 56, 268);
  ctx.fillText('DUAL MODE', 56, 292);
  ctx.fillText('FEEDS NO. 15', 56, 316);

  ctx.fillStyle = '#ffa652';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('LAB 04', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('GEMINI 4 LABS · GLSL', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255, 166, 82, 0.66)';
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

// ── EXTERNAL DISPATCHES & BENCHMARKS (DYNAMIC ARCHIVAL COVER GENERATOR) ─────
function drawExternalDispatchArtwork(ctx, tape) {
  const accent = tape.dispatchAccent || '#e2c286';
  const subAccent = tape.dispatchSubAccent || '#7eb6ff';

  const bg = ctx.createLinearGradient(0, 0, 1024, 480);
  bg.addColorStop(0, '#090a0f');
  bg.addColorStop(0.55, '#131520');
  bg.addColorStop(1, '#1b1d2a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 480);

  const glow = ctx.createRadialGradient(904, 198, 8, 904, 198, 175);
  glow.addColorStop(0, `${accent}44`);
  glow.addColorStop(0.55, `${subAccent}18`);
  glow.addColorStop(1, 'rgba(9, 10, 15, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 480);

  // Subtle architectural drafting lines
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 240, 232, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 520; gx <= 996; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, 392);
    ctx.stroke();
  }
  for (let gy = 40; gy <= 388; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(520, gy);
    ctx.lineTo(996, gy);
    ctx.stroke();
  }

  // Right-flank orbital dispatch globe & external link arrow emblem (x=904, y=206)
  const cx = 904;
  const cy = 206;
  [64, 46, 26].forEach((r, idx) => {
    ctx.strokeStyle = idx === 0 ? accent : (idx === 1 ? subAccent : 'rgba(244, 240, 232, 0.55)');
    ctx.lineWidth = idx === 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Meridians & tilted orbital ring
  ctx.strokeStyle = 'rgba(244, 240, 232, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 64, 22, -0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 24, 64, 0.25, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp external dispatch northeast arrow (↗) inside emblem
  ctx.strokeStyle = '#faf7f0';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 14);
  ctx.lineTo(cx + 14, cy - 14);
  ctx.moveTo(cx - 2, cy - 14);
  ctx.lineTo(cx + 14, cy - 14);
  ctx.lineTo(cx + 14, cy + 2);
  ctx.stroke();

  // Coordinate ticks below emblem
  ctx.fillStyle = accent;
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EXTERNAL LINK ↗', cx, 314);
  ctx.textAlign = 'left';
  ctx.restore();

  // Lower Frieze: Archival Dispatch Host & Telemetry Bar
  ctx.fillStyle = '#06070b';
  ctx.fillRect(16, 396, 992, 68);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 396);
  ctx.lineTo(1008, 396);
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 240, 232, 0.78)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(tape.dispatchHost || 'EXTERNAL DISPATCH', 512, 435);
  ctx.textAlign = 'left';

  // Editorial Typography
  ctx.fillStyle = accent;
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(tape.dispatchHeader || 'EXTERNAL DISPATCH  ·  CURATED SHOWCASE', 56, 62);

  ctx.fillStyle = '#faf7f0';
  const titleFontSize = tape.title.length > 18 ? 50 : 60;
  ctx.font = `italic 600 ${titleFontSize}px "Cormorant Garamond", "Georgia", serif`;
  ctx.fillText(tape.title, 54, 128);

  ctx.fillStyle = subAccent;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('NEW TAB ↗', 56, 242);
  ctx.fillStyle = 'rgba(250, 247, 240, 0.76)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  const lines = tape.dispatchLines || ['CURATED LINK', 'OPEN SAFELY', 'ARCHIVE HUB'];
  lines.slice(0, 3).forEach((line, lIdx) => {
    ctx.fillText(line, 56, 268 + lIdx * 24);
  });

  ctx.fillStyle = accent;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(tape.dispatchCode || 'EXT', 56, 436);
  ctx.textAlign = 'right';
  ctx.fillText('OPENS NEW TAB ↗', 968, 436);
  ctx.textAlign = 'left';

  ctx.strokeStyle = `${accent}aa`;
  ctx.lineWidth = 3;
  roundedRectPath(ctx, 26, 24, 972, 432, 20);
  ctx.stroke();
}

function drawCassetteStickerToCanvas(canvas, tape) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  roundedRectPath(ctx, 12, 12, 1000, 456, 28);
  ctx.clip();

  if (tape.artStyle === 'clair') {
    drawClairDeLuneArtwork(ctx);
  } else if (tape.artStyle === 'passacaglia') {
    drawPassacagliaArtwork(ctx);
  } else if (tape.artStyle === 'drive') {
    drawNightDriveArtwork(ctx);
  } else if (tape.artStyle === 'kronos') {
    drawKronosArtwork(ctx);
  } else if (tape.artStyle === 'dutchman') {
    drawFlyingDutchmanArtwork(ctx);
  } else if (tape.artStyle === 'pirate') {
    drawPirateFrequencyArtwork(ctx);
  } else if (tape.artStyle === 'broadside') {
    drawAetherBroadsideArtwork(ctx);
  } else if (tape.artStyle === 'harmonic') {
    drawHarmonicLockArtwork(ctx);
  } else if (tape.artStyle === 'beaufort') {
    drawBeaufort12Artwork(ctx);
  } else if (tape.artStyle === 'thermosphere') {
    drawThermosphereArtwork(ctx);
  } else if (tape.artStyle === 'solstice') {
    drawSolsticeVaultArtwork(ctx);
  } else if (tape.artStyle === 'asphalt') {
    drawBlackAsphaltArtwork(ctx);
  } else if (tape.artStyle === 'hadal') {
    drawHadalArtwork(ctx);
  } else if (tape.artStyle === 'caldera') {
    drawCaldera1200Artwork(ctx);
  } else if (tape.artStyle === 'whitepine') {
    drawWhitepineArtwork(ctx);
  } else if (tape.artStyle === 'underground') {
    drawRedlineUndergroundArtwork(ctx);
  } else if (tape.artStyle === 'temple') {
    drawTempleOfTimeArtwork(ctx);
  } else if (tape.artStyle === 'komorebi') {
    drawKomorebiArtwork(ctx);
  } else if (tape.artStyle === 'cosmodrome') {
    drawCosmodromeArtwork(ctx);
  } else if (tape.artStyle === 'lab-glass-tide') {
    drawLabGlassTideArtwork(ctx);
  } else if (tape.artStyle === 'lab-caustic-sanctum') {
    drawLabCausticSanctumArtwork(ctx);
  } else if (tape.artStyle === 'lab-gyroid-abyss') {
    drawLabGyroidAbyssArtwork(ctx);
  } else if (tape.artStyle === 'lab-magma-fracture') {
    drawLabMagmaFractureArtwork(ctx);
  } else if (tape.artStyle === 'dispatch') {
    drawExternalDispatchArtwork(ctx, tape);
  } else {
    drawMountainViewArtwork(ctx);
  }
  ctx.restore();

  const winX = 216;
  const winY = 166;
  const winW = 592;
  const winH = 204;
  const winR = 102;

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  roundedRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.fill();
  ctx.restore();

  const windowStrokeColors = {
    pirate: '#ffe042',
    broadside: '#e0bc75',
    harmonic: '#00f0ff',
    kronos: '#ffe042',
    dutchman: '#e6c886',
    drive: '#ffbe76',
    beaufort: '#5ff5d2',
    thermosphere: '#ff9b4a',
    solstice: '#f4d28b',
    asphalt: '#ff4b66',
    hadal: '#2df2ff',
    caldera: '#ff8b38',
    whitepine: '#9ce6ff',
    underground: '#3ef5ff',
    temple: '#f7d06b',
    komorebi: '#f06d46',
    cosmodrome: '#ff9d42',
    'lab-glass-tide': '#8ef9eb',
    'lab-caustic-sanctum': '#ffe4a8',
    'lab-gyroid-abyss': '#62f4ff',
    'lab-magma-fracture': '#ffa652',
    dispatch: tape.dispatchAccent || '#e2c286'
  };

  ctx.save();
  ctx.strokeStyle = windowStrokeColors[tape.artStyle] || '#c8ad78';
  ctx.lineWidth = 6;
  roundedRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.stroke();
  ctx.restore();
}

function createCassetteStickerTexture(tape) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 480;
  drawCassetteStickerToCanvas(canvas, tape);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// ============================================================================
// 4. SHARED CASSETTE GEOMETRIES & PER-TAPE 3D CASSETTE BUILDER
// ============================================================================
const SHELL_W = 4.2;
const SHELL_H = 2.68;
const WALL_T = 0.14;

function createHollowFrameGeometry(w, h, depth, cornerR, wallThickness) {
  const outer = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  outer.moveTo(-hw + cornerR, -hh);
  outer.lineTo(hw - cornerR, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + cornerR);
  outer.lineTo(hw, hh - cornerR);
  outer.quadraticCurveTo(hw, hh, hw - cornerR, hh);
  outer.lineTo(-hw + cornerR, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - cornerR);
  outer.lineTo(-hw, -hh + cornerR);
  outer.quadraticCurveTo(-hw, -hh, -hw + cornerR, -hh);

  const inner = new THREE.Path();
  const ihw = hw - wallThickness;
  const ihh = hh - wallThickness;
  const ir = Math.max(0.04, cornerR - wallThickness * 0.6);
  inner.moveTo(-ihw + ir, -ihh);
  inner.lineTo(ihw - ir, -ihh);
  inner.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  inner.lineTo(ihw, ihh - ir);
  inner.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  inner.lineTo(-ihw + ir, ihh);
  inner.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  inner.lineTo(-ihw, -ihh + ir);
  inner.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  outer.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: depth,
    bevelEnabled: false,
    curveSegments: 24
  });
  geo.center();
  return geo;
}

function createStadiumPath(cx, cy, w, h, PathCtor = THREE.Path, clockwise = false) {
  const p = new PathCtor();
  const r = h / 2;
  const s = Math.max(0.001, w / 2 - r);
  if (!clockwise) {
    p.absarc(cx + s, cy, r, -Math.PI / 2, Math.PI / 2, false);
    p.absarc(cx - s, cy, r, Math.PI / 2, Math.PI * 1.5, false);
  } else {
    p.absarc(cx + s, cy, r, Math.PI / 2, -Math.PI / 2, true);
    p.absarc(cx - s, cy, r, -Math.PI / 2, -Math.PI * 1.5, true);
  }
  p.closePath();
  return p;
}

// Exact world-space alignment with sticker pill cutout (winX=216, winY=166, winW=592, winH=204 on 1024x480)
const WIN_CENTER_Y = 0.20;
const WIN_W = 2.08;
const WIN_H = 0.69;

function createWindowedPlateGeometry(w, h, depth, cornerR, winY, winW, winH) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + cornerR, -hh);
  shape.lineTo(hw - cornerR, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cornerR);
  shape.lineTo(hw, hh - cornerR);
  shape.quadraticCurveTo(hw, hh, hw - cornerR, hh);
  shape.lineTo(-hw + cornerR, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cornerR);
  shape.lineTo(-hw, -hh + cornerR);
  shape.quadraticCurveTo(-hw, -hh, -hw + cornerR, -hh);

  // Physical stadium cutout opening straight through the shell plate for unobstructed 3D reels
  shape.holes.push(createStadiumPath(0, winY, winW, winH, THREE.Path, true));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: false,
    curveSegments: 28
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createWindowBezelGeometry(outerW, outerH, innerW, innerH, depth) {
  const shape = createStadiumPath(0, 0, outerW, outerH, THREE.Shape, false);
  shape.holes.push(createStadiumPath(0, 0, innerW, innerH, THREE.Path, true));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 28
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createWindowGlassGeometry(w, h) {
  const shape = createStadiumPath(0, 0, w, h, THREE.Shape, false);
  const geo = new THREE.ShapeGeometry(shape, 28);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w * 0.5) / w, (pos.getY(i) + h * 0.5) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

function createDeckCavityPlateGeometry(w, h, depth, boreOffsetX, boreRadius) {
  const shape = createStadiumPath(0, 0, w, h, THREE.Shape, false);
  [-boreOffsetX, boreOffsetX].forEach((bx) => {
    const hole = new THREE.Path();
    hole.absarc(bx, 0, boreRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  });
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: false,
    curveSegments: 28
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createTapeSpoolTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256;
  const cy = 256;

  // Deep glossy ferro-chrome magnetic oxide base
  ctx.fillStyle = '#1b1721';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle anisotropic satin sheen wedges so rotation of the wound magnetic tape is visible
  for (let a = 0; a < 4; a++) {
    const startA = a * (Math.PI / 2) - 0.36;
    const endA = startA + 0.56;
    const grad = ctx.createRadialGradient(cx, cy, 82, cx, cy, 250);
    grad.addColorStop(0, 'rgba(135, 122, 152, 0.22)');
    grad.addColorStop(0.55, 'rgba(98, 86, 114, 0.12)');
    grad.addColorStop(1, 'rgba(42, 34, 52, 0.04)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 256, startA, endA);
    ctx.closePath();
    ctx.fill();
  }

  // Fine concentric wound magnetic tape layer grooves
  for (let r = 104; r <= 250; r += 3.2) {
    const shade = (Math.floor(r) % 2 === 0) ? 'rgba(210, 194, 170, 0.13)' : 'rgba(6, 5, 9, 0.45)';
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer satin oxide rim & subtle inner wind tension ring
  ctx.strokeStyle = 'rgba(232, 204, 154, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createWindowGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 336;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 336);

  // Subtle ultra-clear optical anti-reflective diagonal glass catchlights (never obscuring the reels)
  const diag = ctx.createLinearGradient(0, 0, 1024, 336);
  diag.addColorStop(0.0, 'rgba(220, 238, 255, 0.06)');
  diag.addColorStop(0.18, 'rgba(255, 250, 238, 0.15)');
  diag.addColorStop(0.24, 'rgba(255, 255, 255, 0.02)');
  diag.addColorStop(0.68, 'rgba(220, 236, 255, 0.02)');
  diag.addColorStop(0.76, 'rgba(210, 235, 255, 0.11)');
  diag.addColorStop(0.84, 'rgba(255, 255, 255, 0.02)');
  diag.addColorStop(1.0, 'rgba(255, 240, 210, 0.05)');
  ctx.fillStyle = diag;
  ctx.fillRect(0, 0, 1024, 336);

  // Etched audiophile CrO2 tape-counter calibration scale centered between the two spinning hubs
  const scaleLeft = 392;
  const scaleRight = 632;
  const midX = 512;
  const baseY = 236;

  // Fine horizontal datum rule
  ctx.strokeStyle = 'rgba(244, 224, 178, 0.52)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(scaleLeft, baseY);
  ctx.lineTo(scaleRight, baseY);
  ctx.stroke();

  // Graduated vertical precision ticks (100 .. 50 .. 0)
  const tickCount = 12;
  for (let i = 0; i <= tickCount; i++) {
    const tx = scaleLeft + (i / tickCount) * (scaleRight - scaleLeft);
    const isMajor = (i % 6 === 0);
    const isMid = (i % 3 === 0);
    const th = isMajor ? 22 : (isMid ? 15 : 9);
    ctx.strokeStyle = isMajor ? 'rgba(252, 234, 188, 0.86)' : 'rgba(244, 224, 178, 0.54)';
    ctx.lineWidth = isMajor ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, baseY);
    ctx.lineTo(tx, baseY - th);
    ctx.stroke();
  }

  // Center brass alignment caret above datum
  ctx.fillStyle = 'rgba(246, 206, 122, 0.88)';
  ctx.beginPath();
  ctx.moveTo(midX, baseY - 34);
  ctx.lineTo(midX - 6, baseY - 24);
  ctx.lineTo(midX + 6, baseY - 24);
  ctx.closePath();
  ctx.fill();

  // Subtle etched gauge numerals
  ctx.fillStyle = 'rgba(250, 236, 204, 0.84)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('100', scaleLeft, baseY + 24);
  ctx.fillText('50', midX, baseY + 24);
  ctx.fillText('0', scaleRight, baseY + 24);

  // Tiny upper-center audiophile index micro-marks
  ctx.strokeStyle = 'rgba(244, 224, 178, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(436, 86);
  ctx.lineTo(588, 86);
  ctx.stroke();
  ctx.fillStyle = 'rgba(246, 226, 184, 0.72)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText('CrO₂ · HIGH BIAS', midX, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const rimFrameGeo = createHollowFrameGeometry(SHELL_W, SHELL_H, 0.36, 0.18, WALL_T);
const plateGeo = createWindowedPlateGeometry(SHELL_W, SHELL_H, 0.028, 0.18, WIN_CENTER_Y, WIN_W, WIN_H);
const windowBezelGeo = createWindowBezelGeometry(WIN_W + 0.06, WIN_H + 0.06, WIN_W - 0.02, WIN_H - 0.02, 0.064);
const windowGlassGeo = createWindowGlassGeometry(WIN_W + 0.01, WIN_H + 0.01);
const cavityPlateGeo = createDeckCavityPlateGeometry(2.30, 0.86, 0.022, 0.70, 0.190);
const cavityPinGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.14, 12);
cavityPinGeo.rotateX(Math.PI / 2);
const sharedTapeSpoolTex = createTapeSpoolTexture();
const sharedWindowGlassTex = createWindowGlassTexture();

const trapShape = new THREE.Shape();
trapShape.moveTo(-1.36, -0.28);
trapShape.lineTo(1.36, -0.28);
trapShape.lineTo(1.14, 0.26);
trapShape.lineTo(-1.14, 0.26);
trapShape.closePath();

[-0.86, -0.44, 0.44, 0.86].forEach((hx, i) => {
  const hole = new THREE.Path();
  const radius = (i === 0 || i === 3) ? 0.10 : 0.078;
  const hy = (i === 0 || i === 3) ? -0.04 : 0.0;
  hole.absarc(hx, hy, radius, 0, Math.PI * 2, false);
  trapShape.holes.push(hole);
});

const trapPlateGeo = new THREE.ExtrudeGeometry(trapShape, {
  depth: 0.022,
  bevelEnabled: false,
  curveSegments: 20
});
trapPlateGeo.center();

const ribGeo = new THREE.BoxGeometry(0.032, 0.44, 0.32);
const padShieldGeo = new THREE.BoxGeometry(0.36, 0.20, 0.22);

const metalMat = new THREE.MeshStandardMaterial({
  color: 0xd4dbe6,
  metalness: 0.94,
  roughness: 0.17,
  envMapIntensity: 2.1
});

const brassDetailMat = new THREE.MeshStandardMaterial({
  color: 0xf2cf7d,
  emissive: 0x3b2a0e,
  emissiveIntensity: 0.42,
  metalness: 0.90,
  roughness: 0.19,
  envMapIntensity: 2.45
});

const reelToothMat = new THREE.MeshStandardMaterial({
  color: 0xf4f7fc,
  emissive: 0x363d4d,
  emissiveIntensity: 0.48,
  metalness: 0.78,
  roughness: 0.18,
  envMapIntensity: 2.2
});

const windowBezelMat = new THREE.MeshStandardMaterial({
  color: 0x1a1e28,
  metalness: 0.88,
  roughness: 0.24,
  envMapIntensity: 1.95
});

const deckCavityMat = new THREE.MeshStandardMaterial({
  color: 0x0b0d13,
  roughness: 0.56,
  metalness: 0.38,
  envMapIntensity: 0.75
});

const windowGlassGaugeMat = new THREE.MeshPhysicalMaterial({
  map: sharedWindowGlassTex,
  color: 0xffffff,
  transparent: true,
  opacity: 0.96,
  roughness: 0.05,
  metalness: 0.04,
  clearcoat: 1.0,
  clearcoatRoughness: 0.02,
  envMapIntensity: 1.85,
  depthWrite: false
});

const windowGlassSheenMat = new THREE.MeshPhysicalMaterial({
  color: 0xdff2ff,
  transparent: true,
  opacity: 0.085,
  roughness: 0.025,
  metalness: 0.05,
  clearcoat: 1.0,
  clearcoatRoughness: 0.015,
  reflectivity: 1.0,
  envMapIntensity: 2.35,
  depthWrite: false
});

const tapeOxideMat = new THREE.MeshStandardMaterial({
  map: sharedTapeSpoolTex,
  color: 0xffffff,
  emissive: 0x18131d,
  emissiveIntensity: 0.32,
  roughness: 0.32,
  metalness: 0.36,
  envMapIntensity: 1.65
});

const tapeRibbonMat = new THREE.MeshStandardMaterial({
  color: 0x15121a,
  roughness: 0.28,
  metalness: 0.32,
  envMapIntensity: 1.4
});

const rollerMat = new THREE.MeshStandardMaterial({
  color: 0x1b1d26,
  roughness: 0.24,
  metalness: 0.68,
  envMapIntensity: 1.65
});

// Shared Museum Vitrine Bevelled Obsidian/Titanium Display Plinth Geometry
function createVitrinePlinthGeometry(w, d, h, cornerR) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  shape.moveTo(-hw + cornerR, -hd);
  shape.lineTo(hw - cornerR, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + cornerR);
  shape.lineTo(hw, hd - cornerR);
  shape.quadraticCurveTo(hw, hd, hw - cornerR, hd);
  shape.lineTo(-hw + cornerR, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - cornerR);
  shape.lineTo(-hw, -hd + cornerR);
  shape.quadraticCurveTo(-hw, -hd, -hw + cornerR, -hd);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.032,
    bevelSegments: 2,
    curveSegments: 16
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + hw) / w, (pos.getZ(i) + hd) / d);
  }
  uv.needsUpdate = true;
  return geo;
}

function createVitrineFeltInlayGeometry(w, d, h, cornerR) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  shape.moveTo(-hw + cornerR, -hd);
  shape.lineTo(hw - cornerR, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + cornerR);
  shape.lineTo(hw, hd - cornerR);
  shape.quadraticCurveTo(hw, hd, hw - cornerR, hd);
  shape.lineTo(-hw + cornerR, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - cornerR);
  shape.lineTo(-hw, -hd + cornerR);
  shape.quadraticCurveTo(-hw, -hd, -hw + cornerR, -hd);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 16
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + hw) / w, (pos.getZ(i) + hd) / d);
  }
  uv.needsUpdate = true;
  return geo;
}

const plinthSlabGeo = createVitrinePlinthGeometry(5.55, 1.88, 0.14, 0.22);
const plinthBevelRailGeo = createHollowFrameGeometry(5.68, 1.98, 0.068, 0.24, 0.082);
plinthBevelRailGeo.rotateX(Math.PI / 2);
const plinthUpperLipGeo = createHollowFrameGeometry(5.54, 1.86, 0.024, 0.21, 0.048);
plinthUpperLipGeo.rotateX(Math.PI / 2);
const plinthFeltGeo = createVitrineFeltInlayGeometry(5.30, 1.66, 0.012, 0.16);

function createVelvetFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090a0f';
  ctx.fillRect(0, 0, 256, 128);
  // Subtle woven baize / museum velvet micro-grain
  for (let i = 0; i < 4200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 37 + Math.floor(i / 256) * 19) % 128;
    const v = 14 + (i % 13);
    ctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
    ctx.fillRect(x, y, 2, 1);
  }
  // Fine inset perimeter stitching hairline
  ctx.strokeStyle = 'rgba(220, 188, 124, 0.14)';
  ctx.lineWidth = 1.5;
  roundedRectPath(ctx, 8, 8, 240, 112, 14);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sharedVelvetFeltTex = createVelvetFeltTexture();

const reelBrassFlangeGeo = new THREE.TorusGeometry(0.292, 0.015, 10, 36);
const reelAccentRingGeo = new THREE.TorusGeometry(0.242, 0.017, 10, 32);
const reelBrassInnerGeo = new THREE.TorusGeometry(0.194, 0.013, 10, 28);
const reelWitnessGeo = new THREE.BoxGeometry(0.028, 0.088, 0.014);
const screwBezelGeo = new THREE.TorusGeometry(0.068, 0.009, 8, 18);

// Exact concentric alignment with the two circular ends of the pill window (X = ±0.70, Y = 0.20)
const reelPositionsX = [-0.70, 0.70];
const reelRadii = [0.62, 0.45];
const pancakeGeos = reelRadii.map((packRadius) => {
  const innerHubR = 0.286;
  const pancakeShape = new THREE.Shape();
  pancakeShape.absarc(0, 0, packRadius, 0, Math.PI * 2, false);
  const pancakeHole = new THREE.Path();
  pancakeHole.absarc(0, 0, innerHubR, 0, Math.PI * 2, true);
  pancakeShape.holes.push(pancakeHole);
  const geo = new THREE.ExtrudeGeometry(pancakeShape, {
    depth: 0.18,
    bevelEnabled: false,
    curveSegments: 44
  });
  geo.center();
  // Normalize UVs onto [0, 1] centered on the reel axis so concentric magnetic-oxide grooves map cleanly
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const diam = packRadius * 2;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / diam + 0.5, pos.getY(i) / diam + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
});

const collarShape = new THREE.Shape();
collarShape.absarc(0, 0, 0.290, 0, Math.PI * 2, false);
const collarHole = new THREE.Path();
collarHole.absarc(0, 0, 0.194, 0, Math.PI * 2, true);
collarShape.holes.push(collarHole);
const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
  depth: 0.21,
  bevelEnabled: false,
  curveSegments: 32
});
collarGeo.center();

const toothGeo = new THREE.BoxGeometry(0.044, 0.082, 0.19);
const rollerGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.18, 20);
rollerGeo.rotateX(Math.PI / 2);
const spokeGeo = new THREE.BoxGeometry(0.24, 0.026, 0.21);
const pinGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.25, 14);
pinGeo.rotateX(Math.PI / 2);

const bossGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.34, 18);
bossGeo.rotateX(Math.PI / 2);
const screwCapGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14);
screwCapGeo.rotateX(Math.PI / 2);
const stickerGeo = new THREE.PlaneGeometry(3.68, 1.72);

const tapePathPoints = [
  new THREE.Vector3(-1.30, 0.20, 0),
  new THREE.Vector3(-1.76, -0.88, 0),
  new THREE.Vector3(-1.32, -1.14, 0),
  new THREE.Vector3(1.32, -1.14, 0),
  new THREE.Vector3(1.76, -0.88, 0),
  new THREE.Vector3(1.14, 0.20, 0)
];

function buildCassetteInstance(tape, stageEl) {
  const itemScene = new THREE.Scene();
  const itemCamera = new THREE.PerspectiveCamera(31, 1.5, 0.5, 50);
  itemCamera.position.set(0, 0.24, 8.55);
  itemCamera.lookAt(0, -0.18, 0);

  const stageCanvas = document.createElement('canvas');
  const initW = Math.max(1, stageEl.clientWidth || 520);
  const initH = Math.max(1, stageEl.clientHeight || 274);
  const dpr = getStagePixelRatio();
  stageCanvas.width = Math.max(1, Math.floor(initW * dpr));
  stageCanvas.height = Math.max(1, Math.floor(initH * dpr));
  const stageCtx = stageCanvas.getContext('2d');
  stageEl.appendChild(stageCanvas);

  itemScene.environment = sharedEnvTexture;

  const isGiShowcase = Boolean(tape.giShowcase);
  const isGemini4 = Boolean(tape.creatorTag && (tape.creatorTag.includes('GEMINI 4') || tape.creatorTag.includes('NEON 4')));
  const isLab = Boolean(tape.prismaticShell);
  const isFrosted = Boolean(tape.frostedShell);
  const accentHex = tape.iridescenceAccent || tape.hubColor || 0xe6be70;
  const sheenHex = tape.sheenColor || accentHex;

  // Dramatic 3-Point Museum Vitrine Studio Rim Lighting:
  // Overhead gallery softbox + Warm 3200K golden rim + Cool 6500K edge kick + balanced reel cavity fill
  const hemiLight = new THREE.HemisphereLight(0xa6bddb, 0x241a10, 0.72);
  itemScene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, isGiShowcase ? 3.05 : 2.85);
  keyLight.position.set(3.4, 8.8, 5.8);
  itemScene.add(keyLight);

  const warmRimCol = new THREE.Color(0xffb65c).lerp(new THREE.Color(accentHex), isGiShowcase ? 0.25 : 0.12);
  const warmRimLight = new THREE.DirectionalLight(warmRimCol, isGiShowcase ? 3.2 : (isGemini4 ? 2.95 : 2.65));
  warmRimLight.position.set(6.4, 4.0, -6.2);
  itemScene.add(warmRimLight);

  const coolKickCol = new THREE.Color(0x88c8ff).lerp(new THREE.Color(accentHex), isLab ? 0.34 : 0.14);
  const coolKickLight = new THREE.DirectionalLight(coolKickCol, isGemini4 ? 2.45 : 2.15);
  coolKickLight.position.set(-6.8, 3.4, -4.4);
  itemScene.add(coolKickLight);

  const fillLight = new THREE.DirectionalLight(0xf6f8ff, 1.38);
  fillLight.position.set(-2.4, 1.6, 6.4);
  itemScene.add(fillLight);

  const rearFillLight = new THREE.DirectionalLight(0xffeed8, 1.05);
  rearFillLight.position.set(2.4, 1.4, -6.2);
  itemScene.add(rearFillLight);

  // Sculpted Museum Vitrine Display Plinth: beveled brushed-brass outer frame + recessed velvet felt top inlay
  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: 0x06070b,
    roughness: 0.44,
    metalness: 0.18,
    clearcoat: 0.0,
    specularIntensity: 0.16,
    envMapIntensity: 0.34
  });
  const plinthTrimMat = new THREE.MeshStandardMaterial({
    color: isGiShowcase ? 0xe8be6b : 0xbba478,
    metalness: 0.94,
    roughness: 0.22,
    envMapIntensity: 2.35
  });
  const plinthFeltMat = new THREE.MeshPhysicalMaterial({
    map: sharedVelvetFeltTex,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.62,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x2c2936),
    specularIntensity: 0.06,
    envMapIntensity: 0.18
  });

  const plinthGroup = new THREE.Group();
  plinthGroup.position.set(0, -1.64, 0);
  const plinthSlab = new THREE.Mesh(plinthSlabGeo, plinthMat);
  const plinthTrim = new THREE.Mesh(plinthBevelRailGeo, plinthTrimMat);
  plinthTrim.position.y = 0.042;
  const plinthUpperLip = new THREE.Mesh(plinthUpperLipGeo, plinthTrimMat);
  plinthUpperLip.position.y = 0.098;
  const plinthFelt = new THREE.Mesh(plinthFeltGeo, plinthFeltMat);
  plinthFelt.position.y = 0.098;
  plinthGroup.add(plinthSlab, plinthTrim, plinthUpperLip, plinthFelt);
  itemScene.add(plinthGroup);

  // Soft dual-layer contact & directional offset museum drop shadow on the plinth felt top
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedShadowTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const floorShadow = new THREE.Mesh(shadowGeo, shadowMat);
  floorShadow.position.set(0, -1.524, 0);
  itemScene.add(floorShadow);

  // Colored translucent shell reflection bounce pool across the plush velvet-obsidian plinth
  const shellReflCol = new THREE.Color(tape.shellColor).lerp(new THREE.Color(accentHex), 0.72);
  const accentShadowMat = new THREE.MeshBasicMaterial({
    map: sharedAccentBounceTex,
    color: shellReflCol,
    transparent: true,
    opacity: 0.66,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const accentShadow = new THREE.Mesh(accentShadowGeo, accentShadowMat);
  accentShadow.position.set(0, -1.521, 0.04);
  itemScene.add(accentShadow);

  // Subtle grazing studio sheen across the plinth bevel surface
  const plinthSheenMat = new THREE.MeshBasicMaterial({
    map: sharedPlinthSheenTex,
    color: new THREE.Color(0xffeed4),
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const plinthSheen = new THREE.Mesh(plinthSheenGeo, plinthSheenMat);
  plinthSheen.position.set(0, -1.519, 0);
  itemScene.add(plinthSheen);

  const root = new THREE.Group();
  root.position.y = 0.06;
  itemScene.add(root);

  const baseIridescence = isGiShowcase ? 0.94 : (isLab ? 0.94 : (isFrosted ? 0.86 : (isGemini4 ? 0.78 : 0.38)));
  const baseEnvIntensity = isGiShowcase ? 1.88 : (isLab ? 1.84 : (isFrosted ? 1.66 : (isGemini4 ? 1.62 : 1.48)));

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: tape.shellColor,
    attenuationColor: new THREE.Color(tape.shellAttenuation),
    attenuationDistance: 0.82,
    transparent: false,
    opacity: 1.0,
    transmission: isGiShowcase ? 0.86 : (isLab ? 0.88 : (isFrosted ? 0.85 : 0.84)),
    ior: isGiShowcase ? 1.54 : (isLab ? 1.55 : 1.51),
    thickness: 0.56,
    roughness: isGiShowcase ? 0.042 : (isLab ? 0.042 : (isFrosted ? 0.085 : 0.055)),
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: isFrosted ? 0.048 : 0.032,
    iridescence: baseIridescence,
    iridescenceIOR: isGiShowcase ? 1.44 : (isLab ? 1.46 : (isGemini4 ? 1.38 : 1.34)),
    iridescenceThicknessRange: isGiShowcase ? [190, 620] : (isLab ? [180, 640] : (isFrosted ? [180, 560] : (isGemini4 ? [160, 540] : [140, 390]))),
    specularIntensity: 1.0,
    specularColor: new THREE.Color(isGemini4 ? accentHex : 0xfff8eb),
    sheen: isGiShowcase ? 0.46 : (isFrosted ? 0.40 : (isGemini4 ? 0.36 : 0.16)),
    sheenRoughness: 0.22,
    sheenColor: new THREE.Color(sheenHex),
    envMapIntensity: baseEnvIntensity
  });

  if ('dispersion' in shellMat) {
    shellMat.dispersion = isGiShowcase ? 0.58 : (isLab ? 0.66 : (isGemini4 ? 0.38 : 0.16));
  }

  const ribMat = new THREE.MeshPhysicalMaterial({
    color: tape.ribColor,
    transparent: true,
    opacity: (isLab || isGiShowcase) ? 0.78 : 0.82,
    ior: 1.49,
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: isGiShowcase ? 0.62 : (isLab ? 0.64 : (isGemini4 ? 0.48 : 0.22)),
    iridescenceIOR: 1.34,
    iridescenceThicknessRange: [150, 440],
    envMapIntensity: isGiShowcase ? 1.65 : (isGemini4 ? 1.52 : 1.38)
  });

  const hubMat = new THREE.MeshStandardMaterial({
    color: tape.hubColor,
    emissive: new THREE.Color(tape.hubColor),
    emissiveIntensity: 0.28,
    roughness: 0.20,
    metalness: isGemini4 ? 0.64 : 0.52,
    envMapIntensity: 2.0
  });

  root.add(new THREE.Mesh(rimFrameGeo, ribMat));

  const frontPlate = new THREE.Mesh(plateGeo, shellMat);
  frontPlate.position.z = 0.200;
  root.add(frontPlate);

  const backPlate = new THREE.Mesh(plateGeo, shellMat);
  backPlate.position.z = -0.200;
  root.add(backPlate);

  // Recessed machined gunmetal window bezels framing the pill cutout on both faces
  const frontBezel = new THREE.Mesh(windowBezelGeo, windowBezelMat);
  frontBezel.position.set(0, WIN_CENTER_Y, 0.184);
  root.add(frontBezel);

  const backBezel = new THREE.Mesh(windowBezelGeo, windowBezelMat);
  backBezel.position.set(0, WIN_CENTER_Y, -0.184);
  root.add(backBezel);

  // Dark anodized internal deck cavity backing with twin open-through spindle bores
  const cavityPlate = new THREE.Mesh(cavityPlateGeo, deckCavityMat);
  cavityPlate.position.set(0, WIN_CENTER_Y, 0);
  root.add(cavityPlate);

  // Precision machined internal tension-guide pins visible inside the deck window bay
  [
    [-0.18, WIN_CENTER_Y + 0.23],
    [0.18, WIN_CENTER_Y + 0.23],
    [-0.18, WIN_CENTER_Y - 0.23],
    [0.18, WIN_CENTER_Y - 0.23]
  ].forEach(([px, py]) => {
    const pin = new THREE.Mesh(cavityPinGeo, metalMat);
    pin.position.set(px, py, 0);
    root.add(pin);
  });

  const trapFront = new THREE.Mesh(trapPlateGeo, ribMat);
  trapFront.position.set(0, -0.96, 0.228);
  root.add(trapFront);

  const trapBack = new THREE.Mesh(trapPlateGeo, ribMat);
  trapBack.position.set(0, -0.96, -0.228);
  root.add(trapBack);

  [-0.65, -0.22, 0.22, 0.65].forEach((rx) => {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(rx, -0.96, 0);
    root.add(rib);
  });

  const padShield = new THREE.Mesh(padShieldGeo, metalMat);
  padShield.position.set(0, -1.06, 0);
  root.add(padShield);

  const reels = [];
  reelPositionsX.forEach((rx, idx) => {
    const reelGroup = new THREE.Group();
    reelGroup.position.set(rx, WIN_CENTER_Y, 0);
    reelGroup.add(new THREE.Mesh(pancakeGeos[idx], tapeOxideMat));
    reelGroup.add(new THREE.Mesh(collarGeo, brassDetailMat));

    // Machined brushed-brass concentric reel retaining rings + bespoke accent inner track
    const brassFrontRing = new THREE.Mesh(reelBrassFlangeGeo, brassDetailMat);
    brassFrontRing.position.z = 0.110;
    const brassBackRing = new THREE.Mesh(reelBrassFlangeGeo, brassDetailMat);
    brassBackRing.position.z = -0.110;
    const accentFrontRing = new THREE.Mesh(reelAccentRingGeo, hubMat);
    accentFrontRing.position.z = 0.108;
    const accentBackRing = new THREE.Mesh(reelAccentRingGeo, hubMat);
    accentBackRing.position.z = -0.108;
    const brassInnerFront = new THREE.Mesh(reelBrassInnerGeo, brassDetailMat);
    brassInnerFront.position.z = 0.112;
    const brassInnerBack = new THREE.Mesh(reelBrassInnerGeo, brassDetailMat);
    brassInnerBack.position.z = -0.112;
    reelGroup.add(
      brassFrontRing,
      brassBackRing,
      accentFrontRing,
      accentBackRing,
      brassInnerFront,
      brassInnerBack
    );

    // 6 crisp satin-ivory machined drive teeth protruding cleanly into the open spindle bore
    for (let t = 0; t < 6; t++) {
      const angle = (t / 6) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, reelToothMat);
      tooth.position.set(Math.cos(angle) * 0.162, Math.sin(angle) * 0.162, 0);
      tooth.rotation.z = angle + Math.PI / 2;
      reelGroup.add(tooth);
    }

    // 3 high-contrast radial witness spokes (120° apart) so spinning motion reads unmistakably
    for (let s = 0; s < 3; s++) {
      const sAngle = (s / 3) * Math.PI * 2 + (idx === 0 ? 0.35 : 1.05);
      const wx = Math.cos(sAngle) * 0.242;
      const wy = Math.sin(sAngle) * 0.242;
      const witnessFront = new THREE.Mesh(reelWitnessGeo, reelToothMat);
      witnessFront.position.set(wx, wy, 0.116);
      witnessFront.rotation.z = sAngle + Math.PI / 2;
      const witnessBack = new THREE.Mesh(reelWitnessGeo, reelToothMat);
      witnessBack.position.set(wx, wy, -0.116);
      witnessBack.rotation.z = sAngle + Math.PI / 2;
      reelGroup.add(witnessFront, witnessBack);
    }

    root.add(reelGroup);
    reels.push(reelGroup);
  });

  // Recessed crystal-clear optical acrylic window panes + etched tape-counter gauge ticks
  const windowGlassFront = new THREE.Mesh(windowGlassGeo, windowGlassGaugeMat);
  windowGlassFront.position.set(0, WIN_CENTER_Y, 0.168);
  windowGlassFront.renderOrder = 4;
  root.add(windowGlassFront);

  const windowSheenFront = new THREE.Mesh(windowGlassGeo, windowGlassSheenMat);
  windowSheenFront.position.set(0, WIN_CENTER_Y, 0.172);
  windowSheenFront.renderOrder = 5;
  root.add(windowSheenFront);

  const windowGlassBack = new THREE.Mesh(windowGlassGeo, windowGlassGaugeMat);
  windowGlassBack.position.set(0, WIN_CENTER_Y, -0.168);
  windowGlassBack.rotation.y = Math.PI;
  windowGlassBack.renderOrder = 4;
  root.add(windowGlassBack);

  const windowSheenBack = new THREE.Mesh(windowGlassGeo, windowGlassSheenMat);
  windowSheenBack.position.set(0, WIN_CENTER_Y, -0.172);
  windowSheenBack.rotation.y = Math.PI;
  windowSheenBack.renderOrder = 5;
  root.add(windowSheenBack);

  const guideRollers = [];
  [-1.62, 1.62].forEach((gx) => {
    const rGroup = new THREE.Group();
    rGroup.position.set(gx, -0.88, 0);
    rGroup.add(new THREE.Mesh(rollerGeo, rollerMat));
    rGroup.add(new THREE.Mesh(spokeGeo, metalMat));
    rGroup.add(new THREE.Mesh(pinGeo, metalMat));
    root.add(rGroup);
    guideRollers.push(rGroup);
  });

  for (let i = 0; i < tapePathPoints.length - 1; i++) {
    const start = tapePathPoints[i];
    const end = tapePathPoints[i + 1];
    const len = start.distanceTo(end);
    const segGeo = new THREE.BoxGeometry(len, 0.016, 0.16);
    const segMesh = new THREE.Mesh(segGeo, tapeRibbonMat);
    segMesh.position.copy(start).lerp(end, 0.5);
    segMesh.rotation.z = Math.atan2(end.y - start.y, end.x - start.x);
    root.add(segMesh);
  }

  [
    [-1.88, 1.12],
    [1.88, 1.12],
    [-1.88, -1.12],
    [1.88, -1.12]
  ].forEach(([sx, sy]) => {
    const boss = new THREE.Mesh(bossGeo, ribMat);
    boss.position.set(sx, sy, 0);
    root.add(boss);

    const screwFront = new THREE.Mesh(screwCapGeo, metalMat);
    screwFront.position.set(sx, sy, 0.222);
    root.add(screwFront);

    const bezelFront = new THREE.Mesh(screwBezelGeo, brassDetailMat);
    bezelFront.position.set(sx, sy, 0.224);
    root.add(bezelFront);

    const screwBack = new THREE.Mesh(screwCapGeo, metalMat);
    screwBack.position.set(sx, sy, -0.222);
    root.add(screwBack);

    const bezelBack = new THREE.Mesh(screwBezelGeo, brassDetailMat);
    bezelBack.position.set(sx, sy, -0.224);
    root.add(bezelBack);
  });

  const stickerTexture = createCassetteStickerTexture(tape);
  const stickerMat = new THREE.MeshStandardMaterial({
    map: stickerTexture,
    alphaTest: 0.4,
    transparent: false,
    roughness: 0.24,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const stickerFrontMesh = new THREE.Mesh(stickerGeo, stickerMat);
  stickerFrontMesh.position.set(0, 0.30, 0.224);
  root.add(stickerFrontMesh);

  const stickerBackMesh = new THREE.Mesh(stickerGeo, stickerMat);
  stickerBackMesh.position.set(0, 0.30, -0.224);
  stickerBackMesh.rotation.y = Math.PI;
  root.add(stickerBackMesh);

  return {
    root,
    reels,
    guideRollers,
    itemScene,
    itemCamera,
    floorShadow,
    accentShadow,
    plinthSheen,
    plinthMat,
    plinthTrimMat,
    plinthFeltMat,
    shellMat,
    stickerMat,
    stickerTexture,
    hemiLight,
    keyLight,
    rimLight: warmRimLight,
    coolKickLight,
    baseIridescence,
    baseEnvIntensity,
    baseRimIntensity: isGiShowcase ? 3.2 : (isGemini4 ? 2.95 : 2.65),
    baseCoolIntensity: isGemini4 ? 2.45 : 2.15,
    isGiShowcase,
    isGemini4,
    isLab,
    stageCanvas,
    stageCtx
  };
}

// ============================================================================
// 5. BUILD 2-ACROSS VERTICAL GRID CARDS, FILTER BAR & INTERACTION HANDLERS
// ============================================================================
const tapeGridEl = document.getElementById('tape-grid');
const filterStripEl = document.getElementById('filter-strip');
const filterSummaryEl = document.getElementById('filter-summary');
const btnRewind = document.getElementById('btn-rewind');
const btnReelPlay = document.getElementById('btn-reel-play');
const reelPlayLabel = document.getElementById('reel-play-label');
const btnOrbit = document.getElementById('btn-orbit');
const btnBackdrop = document.getElementById('btn-backdrop');

let isPlayingAnim = true;
let isRewinding = false;
let isAutoOrbit = true;
let isDarkRoom = document.body.classList.contains('theme-dark');
let activeFilter = 'all';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isGemini4Tape(tape) {
  return Boolean(tape.creatorTag && (tape.creatorTag.includes('GEMINI 4') || tape.creatorTag.includes('NEON 4')));
}

function matchesFilter(tape, filterKey) {
  if (filterKey === 'gi') return Boolean(tape.giShowcase);
  if (filterKey === 'games') return tape.category === 'game';
  if (filterKey === 'gemini4' || filterKey === 'neon4') return isGemini4Tape(tape);
  if (filterKey === 'labs') return tape.category === 'shader-demo';
  if (filterKey === 'external') return tape.category === 'external-link';
  return true;
}

const FILTER_SUMMARIES = {
  all: 'Twenty-eight cassettes — twenty playable worlds, four shader labs & four external dispatches',
  gi: 'Flagship Baked Multi-Bounce GI · WebGL2, Blender 4.5 & Universal Camera Showcases (No. 18–20)',
  games: 'Cassettes No. 01–20 — led by Baked Multi-Bounce GI & Blender 4.5 playable 3D works',
  gemini4: 'Baked Multi-Bounce GI showcases, Blender 4.5 3D games & interactive GLSL shader labs',
  labs: 'Interactive GLSL studies & material labs engineered for Gemini 4',
  external: 'Curated frontier AI 3D showcases & WebGPU / Three.js benchmarks'
};

const tapeItems = TAPES.map((tape, idx) => {
  const cardEl = document.createElement('article');
  const giClass = tape.giShowcase ? ' is-gi-showcase' : '';
  cardEl.className = `tape-card ${tape.unlocked ? 'unlocked' : 'locked'}${giClass}`;
  cardEl.dataset.url = tape.url || '';
  cardEl.dataset.category = tape.category || 'game';
  if (tape.creatorTag) cardEl.dataset.creator = tape.creatorTag;
  if (tape.giShowcase) cardEl.dataset.giShowcase = 'true';
  cardEl.setAttribute('role', tape.unlocked ? 'link' : 'region');
  if (tape.unlocked) {
    cardEl.tabIndex = 0;
  }
  if (tape.external) {
    cardEl.title = `${tape.title} — Opens external link in a new tab`;
  }

  let creatorBadgeHtml = '';
  if (tape.giShowcase && tape.creatorTag) {
    creatorBadgeHtml = `<span class="creator-pill creator-pill-gi"><span class="creator-spark-gi" aria-hidden="true">✦</span> ${escapeHtml(tape.creatorTag)}</span>`;
  } else if (tape.creatorTag) {
    creatorBadgeHtml = `<span class="creator-pill">✦ ${escapeHtml(tape.creatorTag)}</span>`;
  } else if (tape.external) {
    creatorBadgeHtml = `<span class="creator-pill creator-pill-ext">DISPATCH ↗</span>`;
  }

  const flagshipRibbonHtml = tape.giShowcase
    ? `<div class="gi-flagship-ribbon" aria-label="Flagship Baked Multi-Bounce Global Illumination Showcase">
        <span class="gi-ribbon-rule" aria-hidden="true"></span>
        <span class="gi-ribbon-pill"><span class="gi-ribbon-spark" aria-hidden="true">✦</span> FLAGSHIP · BAKED MULTI-BOUNCE GI</span>
        <span class="gi-ribbon-rule gi-ribbon-rule-right" aria-hidden="true"></span>
      </div>`
    : '';

  const stackBadgesHtml = Array.isArray(tape.stackBadges) && tape.stackBadges.length > 0
    ? `<div class="stack-badges">${tape.stackBadges.map((b) => `<span class="stack-badge">${escapeHtml(b)}</span>`).join('')}</div>`
    : '';

  const dualThemeHtml = tape.dualTheme3D
    ? `
      <button class="open-work-sub" type="button" data-launch-theme="light" title="Open in Light Mode">☀ Light</button>
      <button class="open-work-sub" type="button" data-launch-theme="dark" title="Open in Dark Mode">☾ Dark</button>
      <button class="open-work-sub" type="button" data-launch-mode="3d" title="Open directly in 3D Orbit, Pan & Zoom mode">3D Pan &amp; Zoom</button>
    `
    : '';

  const secondaryLinksHtml = Array.isArray(tape.secondaryLinks) && tape.secondaryLinks.length > 0
    ? tape.secondaryLinks.map((link) => {
        const cls = link.isLab ? 'open-work-sub open-work-sub-lab' : 'open-work-sub';
        const arrow = link.external ? ' ↗' : '';
        return `<button class="${cls}" type="button" data-sub-url="${escapeHtml(link.url)}" data-sub-external="${link.external ? 'true' : 'false'}" title="${escapeHtml(link.title || link.label)}">${escapeHtml(link.label)}${arrow}</button>`;
      }).join('')
    : '';

  const primaryArrow = tape.external ? '↗' : '→';
  const accessionCode = tape.external
    ? `EXT · ${String(tape.id || '').replace(/^ext-/, '').toUpperCase()}`
    : (tape.category === 'shader-demo'
        ? `LAB · ${String(tape.id || '').replace(/^lab-/, '').toUpperCase()}`
        : `ACC. ${String(tape.id || '').toUpperCase()}`);
  const vitrineLabel = tape.giShowcase
    ? 'VITRINE · BAKED GI'
    : (tape.category === 'shader-demo'
        ? 'VITRINE · GLSL'
        : (tape.external ? 'VITRINE · DISPATCH' : 'VITRINE · CrO₂'));

  cardEl.innerHTML = `
    ${flagshipRibbonHtml}
    <div class="tape-stage" id="tape-stage-${idx}">
      <div class="vitrine-chrome" aria-hidden="true">
        <span class="vitrine-corner tl"></span>
        <span class="vitrine-corner tr"></span>
        <span class="vitrine-corner bl"></span>
        <span class="vitrine-corner br"></span>
        <span class="vitrine-stamp vitrine-stamp-left">${escapeHtml(accessionCode)}</span>
        <span class="vitrine-stamp vitrine-stamp-right">${escapeHtml(vitrineLabel)}</span>
        <span class="vitrine-horizon"></span>
      </div>
    </div>
    <div class="tape-caption">
      <div class="work-meta-row">
        <div class="work-index">${escapeHtml(tape.indexMeta)}</div>
        ${creatorBadgeHtml}
      </div>
      <h2 class="work-title">${escapeHtml(tape.title)}</h2>
      ${stackBadgesHtml}
      <p class="work-desc">${escapeHtml(tape.desc)}</p>
      <div class="tape-action-row">
        <button class="open-work-btn" type="button" ${tape.unlocked ? '' : 'disabled'}>
          <span>${escapeHtml(tape.ctaLabel)}</span>
          ${tape.unlocked ? `<span aria-hidden="true">${primaryArrow}</span>` : ''}
        </button>
        ${dualThemeHtml}
        ${secondaryLinksHtml}
      </div>
    </div>
  `;

  tapeGridEl.appendChild(cardEl);
  const stageEl = cardEl.querySelector('.tape-stage');
  const model = buildCassetteInstance(tape, stageEl);

  const item = {
    tape,
    idx,
    cardEl,
    stageEl,
    model,
    hovered: false,
    hoverAmt: 0,
    isDragging: false,
    dragDistance: 0,
    prevX: 0,
    prevY: 0,
    rotY: (idx % 2 === 0 ? -0.34 : 0.28) + ((idx % 5) - 2) * 0.09,
    rotX: 0.07,
    hoverOffsetX: 0,
    hoverOffsetY: 0,
    isFilteredOut: false,
    hasRenderedInitialFrame: false,
    needsRedraw: true
  };

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      item.needsRedraw = true;
    });
    ro.observe(stageEl);
  }

  function launchUrl(targetUrl, isExternal) {
    if (!targetUrl) return;
    if (isExternal) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    window.location.href = targetUrl;
  }

  function navigateToWork(opts = {}) {
    if (!tape.unlocked || !tape.url) return;
    if (tape.external) {
      launchUrl(tape.url, true);
      return;
    }
    if (tape.dualTheme3D) {
      const activeTheme = opts.theme || (document.body.classList.contains('theme-dark') ? 'dark' : 'light');
      const parts = [`theme=${encodeURIComponent(activeTheme)}`];
      if (opts.mode) parts.push(`mode=${encodeURIComponent(opts.mode)}`);
      window.location.href = `${tape.url}?${parts.join('&')}`;
      return;
    }
    launchUrl(tape.url, false);
  }

  cardEl.querySelectorAll('[data-launch-theme]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateToWork({ theme: btn.dataset.launchTheme });
    });
  });

  cardEl.querySelectorAll('[data-launch-mode]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateToWork({ mode: btn.dataset.launchMode });
    });
  });

  cardEl.querySelectorAll('[data-sub-url]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      launchUrl(btn.dataset.subUrl, btn.dataset.subExternal === 'true');
    });
  });

  cardEl.addEventListener('pointerenter', () => {
    item.hovered = true;
  });

  cardEl.addEventListener('pointerleave', () => {
    item.hovered = false;
    item.isDragging = false;
    item.hoverOffsetX = 0;
    item.hoverOffsetY = 0;
    stageEl.style.setProperty('--rx', '0deg');
    stageEl.style.setProperty('--ry', '0deg');
    stageEl.style.setProperty('--mx', '50%');
    stageEl.style.setProperty('--my', '28%');
  });

  cardEl.addEventListener('pointermove', (e) => {
    const rect = cardEl.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    item.hoverOffsetX = nx * 0.16;
    item.hoverOffsetY = ny * 0.10;

    // Smooth pointer-tracked 3D museum vitrine hover tilt & dynamic specular glass sheen (desktop)
    if (e.pointerType !== 'touch' && !isCoarsePointer) {
      const sRect = stageEl.getBoundingClientRect();
      const sx = THREE.MathUtils.clamp((e.clientX - sRect.left) / Math.max(1, sRect.width), 0, 1);
      const sy = THREE.MathUtils.clamp((e.clientY - sRect.top) / Math.max(1, sRect.height), 0, 1);
      stageEl.style.setProperty('--mx', `${(sx * 100).toFixed(1)}%`);
      stageEl.style.setProperty('--my', `${(sy * 100).toFixed(1)}%`);
      stageEl.style.setProperty('--ry', `${((sx - 0.5) * 5.6).toFixed(2)}deg`);
      stageEl.style.setProperty('--rx', `${((0.5 - sy) * 4.4).toFixed(2)}deg`);
    }

    if (item.isDragging) {
      const dx = e.clientX - item.prevX;
      const dy = e.clientY - item.prevY;
      item.dragDistance += Math.hypot(dx, dy);
      item.rotY += dx * 0.010;
      item.rotX = THREE.MathUtils.clamp(item.rotX + dy * 0.008, -0.65, 0.65);
      item.prevX = e.clientX;
      item.prevY = e.clientY;
    }
  });

  stageEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    item.isDragging = true;
    item.dragDistance = 0;
    item.prevX = e.clientX;
    item.prevY = e.clientY;
  });

  window.addEventListener('pointerup', () => {
    item.isDragging = false;
  });

  cardEl.addEventListener('click', () => {
    if (item.dragDistance > 10) {
      item.dragDistance = 0;
      return;
    }
    navigateToWork();
  });

  cardEl.addEventListener('keydown', (e) => {
    if (e.target !== cardEl && e.target.closest && e.target.closest('button, a')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      navigateToWork();
    }
  });

  return item;
});

function updateFilterCounts() {
  const keys = ['all', 'gi', 'games', 'gemini4', 'labs', 'external'];
  keys.forEach((key) => {
    const count = TAPES.filter((t) => matchesFilter(t, key)).length;
    const badge = document.querySelector(`[data-count-for="${key}"]`);
    if (badge) badge.textContent = String(count);
  });
}

function filterFromHash(hashStr) {
  const cleaned = String(hashStr || '').replace(/^#/, '').trim().toLowerCase();
  if (cleaned === 'gi' || cleaned === 'cpp-gi' || cleaned === 'c++-gi' || cleaned === 'global-illumination') return 'gi';
  if (cleaned === 'gemini4' || cleaned === 'gemini-4' || cleaned === 'neon4' || cleaned === 'neon-4') return 'gemini4';
  if (cleaned === 'labs' || cleaned === 'gemini4-labs' || cleaned === 'neon4-labs' || cleaned === 'shader-labs') return 'labs';
  if (cleaned === 'games') return 'games';
  if (cleaned === 'external' || cleaned === 'external-links' || cleaned === 'dispatches') return 'external';
  return 'all';
}

function hashForFilter(filterKey) {
  if (filterKey === 'gi') return '#gi';
  if (filterKey === 'gemini4') return '#gemini4';
  if (filterKey === 'labs') return '#labs';
  if (filterKey === 'games') return '#games';
  if (filterKey === 'external') return '#external';
  return '';
}

function applyFilter(filterKey, { syncHash = false } = {}) {
  const normalized = filterKey === 'neon4' ? 'gemini4' : filterKey;
  const nextFilter = ['all', 'gi', 'games', 'gemini4', 'labs', 'external'].includes(normalized) ? normalized : 'all';
  activeFilter = nextFilter;

  const visibleItems = [];
  tapeItems.forEach((item) => {
    const isVisible = matchesFilter(item.tape, nextFilter);
    item.isFilteredOut = !isVisible;
    item.cardEl.classList.toggle('is-filtered-out', !isVisible);
    item.cardEl.classList.remove('is-centerpiece-odd');
    if (isVisible) {
      visibleItems.push(item);
      item.needsRedraw = true;
    }
  });

  if (visibleItems.length % 2 === 1) {
    const lastVisible = visibleItems[visibleItems.length - 1];
    lastVisible.cardEl.classList.add('is-centerpiece-odd');
    if (!lastVisible.hasRenderedInitialFrame) {
      lastVisible.rotY = 0;
    }
  }

  if (filterStripEl) {
    filterStripEl.querySelectorAll('.filter-tab').forEach((tab) => {
      const isActive = tab.dataset.filter === nextFilter;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  }

  if (filterSummaryEl) {
    filterSummaryEl.textContent = FILTER_SUMMARIES[nextFilter] || FILTER_SUMMARIES.all;
  }

  if (syncHash && typeof history !== 'undefined' && typeof history.replaceState === 'function') {
    const targetHash = hashForFilter(nextFilter);
    const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`;
    history.replaceState(null, '', nextUrl);
  }
}

updateFilterCounts();
applyFilter(filterFromHash(window.location.hash), { syncHash: false });
vaultLoader.setProgress(0.78, 'Rendering cassette deck…');

if (filterStripEl) {
  filterStripEl.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      applyFilter(tab.dataset.filter, { syncHash: true });
    });
  });
}

window.addEventListener('hashchange', () => {
  applyFilter(filterFromHash(window.location.hash), { syncHash: false });
});

// Refresh canvas sticker typography once Google Fonts finish loading
if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) {
  document.fonts.ready.then(() => {
    tapeItems.forEach((item) => {
      const tex = item.model.stickerTexture;
      if (tex && tex.image) {
        drawCassetteStickerToCanvas(tex.image, item.tape);
        tex.needsUpdate = true;
        item.needsRedraw = true;
      }
    });
  });
}

if (btnRewind) {
  btnRewind.addEventListener('click', () => {
    isRewinding = !isRewinding;
    if (isRewinding) isPlayingAnim = true;
    btnRewind.classList.toggle('active', isRewinding);
    btnReelPlay.classList.toggle('active', isPlayingAnim);
    reelPlayLabel.textContent = isRewinding ? 'Rewinding' : (isPlayingAnim ? 'Playing' : 'Paused');
  });
}

if (btnReelPlay) {
  btnReelPlay.addEventListener('click', () => {
    isPlayingAnim = !isPlayingAnim;
    if (!isPlayingAnim) isRewinding = false;
    if (btnRewind) btnRewind.classList.remove('active');
    btnReelPlay.classList.toggle('active', isPlayingAnim);
    reelPlayLabel.textContent = isPlayingAnim ? 'Playing' : 'Paused';
  });
}

if (btnOrbit) {
  btnOrbit.addEventListener('click', () => {
    isAutoOrbit = !isAutoOrbit;
    btnOrbit.classList.toggle('active', isAutoOrbit);
  });
}

function setDarkRoom(enabled) {
  isDarkRoom = Boolean(enabled);
  document.body.classList.toggle('theme-dark', isDarkRoom);
  if (document.documentElement && document.documentElement.classList) {
    document.documentElement.classList.toggle('theme-dark', isDarkRoom);
  }
  if (btnBackdrop) {
    btnBackdrop.textContent = isDarkRoom ? 'Ivory gallery' : 'Obsidian gallery';
  }
  tapeItems.forEach((item) => {
    if (!item.isFilteredOut) item.needsRedraw = true;
  });
}

if (btnBackdrop) {
  btnBackdrop.textContent = isDarkRoom ? 'Ivory gallery' : 'Obsidian gallery';
  btnBackdrop.addEventListener('click', () => {
    setDarkRoom(!isDarkRoom);
  });
}

window.__VAULT__ = {
  setDarkRoom,
  isDarkRoom: () => isDarkRoom,
  applyFilter: (k) => applyFilter(k, { syncHash: false }),
  getCardCount: () => tapeItems.length,
  getVisibleCount: () => tapeItems.filter((it) => !it.isFilteredOut).length,
};

// ============================================================================
// 6. SHARED-RENDERER ANIMATION LOOP (VIEWPORT-CULLED 2D STAGE COMPOSITING)
// ============================================================================
const clock = new THREE.Clock();

function isStageNearViewport(stageEl) {
  if (!stageEl || typeof stageEl.getBoundingClientRect !== 'function') return true;
  const rect = stageEl.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.bottom === 0)) {
    return true;
  }
  const vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 900;
  return rect.bottom >= -300 && rect.top <= vh + 300;
}

function renderStageToCanvas(item, width, height, cam) {
  const dpr = getStagePixelRatio();
  const cw = Math.max(1, Math.floor(width * dpr));
  const ch = Math.max(1, Math.floor(height * dpr));

  const stageCanvas = item.model.stageCanvas;
  if (stageCanvas.width !== cw || stageCanvas.height !== ch) {
    stageCanvas.width = cw;
    stageCanvas.height = ch;
  }

  if (sharedRenderW !== width || sharedRenderH !== height || sharedRenderDpr !== dpr) {
    sharedRenderer.setPixelRatio(dpr);
    sharedRenderer.setSize(width, height, false);
    sharedRenderW = width;
    sharedRenderH = height;
    sharedRenderDpr = dpr;
  }

  sharedRenderer.render(item.model.itemScene, cam);

  const ctx2d = item.model.stageCtx;
  if (ctx2d) {
    ctx2d.clearRect(0, 0, cw, ch);
    if (sharedRenderer.domElement) {
      ctx2d.drawImage(sharedRenderer.domElement, 0, 0, cw, ch);
    }
  }

  item.hasRenderedInitialFrame = true;
  item.needsRedraw = false;
}

let _vaultFirstFrameDone = false;

function animate() {
  requestAnimationFrame(animate);

  const rawDt = clock.getDelta();
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.1) : 0.016;
  const rawElapsed = clock.getElapsedTime();
  const elapsed = Number.isFinite(rawElapsed) ? rawElapsed : 0;
  const poseLerp = Math.min(1, dt * 8);
  const orbitLerp = Math.min(1, dt * 3);
  const hoverLerp = Math.min(1, dt * 7);

  tapeItems.forEach((item, idx) => {
    if (item.isFilteredOut) return;

    const width = Math.max(1, item.stageEl.clientWidth || 520);
    const height = Math.max(1, item.stageEl.clientHeight || 248);

    item.hoverAmt = THREE.MathUtils.lerp(item.hoverAmt, item.hovered ? 1 : 0, hoverLerp);

    if (isPlayingAnim) {
      const speedBoost = 1.0 + item.hoverAmt * 0.65;
      const reelVel = (isRewinding ? 15.0 : -2.4) * speedBoost;
      item.model.reels.forEach((r, rIdx) => {
        const radiusFactor = rIdx === 0 ? 0.85 : 1.15;
        r.rotation.z += reelVel * radiusFactor * dt;
      });
      item.model.guideRollers.forEach((gr) => {
        gr.rotation.z += reelVel * 2.4 * dt;
      });
    }

    if (isAutoOrbit && !item.isDragging) {
      const orbitRate = 0.24 + (idx % 3) * 0.035;
      item.rotY += dt * orbitRate;
      item.rotX = THREE.MathUtils.lerp(item.rotX, 0.07 + Math.sin(elapsed * 0.8 + idx) * 0.035, orbitLerp);
    }

    const targetY = item.rotY + item.hoverOffsetX;
    const targetX = item.rotX + item.hoverOffsetY;
    item.model.root.rotation.y = THREE.MathUtils.lerp(item.model.root.rotation.y, targetY, poseLerp);
    item.model.root.rotation.x = THREE.MathUtils.lerp(item.model.root.rotation.x, targetX, poseLerp);

    const floatBob = Math.sin(elapsed * 1.7 + idx * 0.9) * 0.036;
    const hoverLift = item.hoverAmt * 0.085;
    item.model.root.position.y = THREE.MathUtils.lerp(item.model.root.position.y, 0.06 + floatBob + hoverLift, poseLerp);
    item.model.root.rotation.z = Math.sin(elapsed * 1.1 + idx) * 0.012;

    // Smooth 3-point studio rim & thin-film iridescence shimmer on hover
    const shimmerWave = Math.sin(elapsed * 2.8 + idx * 1.3);
    item.model.keyLight.position.x = 3.4 + shimmerWave * 2.4 * item.hoverAmt;
    item.model.rimLight.intensity = item.model.baseRimIntensity + item.hoverAmt * (item.model.isGemini4 ? 1.45 : 1.05);
    item.model.coolKickLight.intensity = item.model.baseCoolIntensity + item.hoverAmt * 0.95;
    item.model.hemiLight.intensity = isDarkRoom ? 0.72 : 1.18;
    item.model.shellMat.iridescence = Math.min(1.0, item.model.baseIridescence + item.hoverAmt * (item.model.isGemini4 ? 0.24 : 0.18));
    item.model.shellMat.envMapIntensity = item.model.baseEnvIntensity + item.hoverAmt * 0.36;
    item.model.stickerMat.roughness = THREE.MathUtils.lerp(0.22, 0.12, item.hoverAmt);

    // Sync sculpted brass-bevelled velvet-felt museum display plinth cleanly between Obsidian & Ivory gallery modes
    item.model.plinthMat.color.setHex(isDarkRoom ? 0x06070b : 0xcdc7bc);
    item.model.plinthMat.metalness = isDarkRoom ? 0.18 : 0.06;
    item.model.plinthMat.roughness = isDarkRoom ? 0.44 : 0.64;
    item.model.plinthMat.clearcoat = 0.0;
    item.model.plinthMat.specularIntensity = isDarkRoom ? 0.16 : 0.10;
    item.model.plinthMat.envMapIntensity = isDarkRoom ? 0.34 : 0.26;
    item.model.plinthTrimMat.color.setHex(
      item.model.isGiShowcase ? (isDarkRoom ? 0xe8be6b : 0x9c6e26) : (isDarkRoom ? 0xbba478 : 0x766956)
    );
    item.model.plinthFeltMat.color.setHex(isDarkRoom ? 0xffffff : 0xded9cf);
    item.model.plinthFeltMat.sheenColor.setHex(isDarkRoom ? 0x2c2936 : 0xb8b0a2);

    // Crisp dual-layer museum contact shadow + glossy plinth colored shell reflection pool
    const profileScale = 0.56 + 0.44 * Math.abs(Math.cos(item.model.root.rotation.y));
    const liftFactor = 1 - (floatBob + hoverLift * 0.4) * 0.45;
    item.model.floorShadow.scale.x = profileScale * liftFactor;
    item.model.floorShadow.scale.z = 0.92 + 0.08 * liftFactor;
    const baseShadowOpacity = isDarkRoom ? 0.98 : 0.90;
    item.model.floorShadow.material.opacity = Math.max(0.45, baseShadowOpacity + item.hoverAmt * 0.04 - floatBob * 0.8);

    const bounceBase = isDarkRoom
      ? (item.model.isGiShowcase ? 0.78 : (item.model.isLab ? 0.72 : (item.model.isGemini4 ? 0.66 : 0.56)))
      : (item.model.isGiShowcase ? 0.28 : (item.model.isGemini4 ? 0.22 : 0.14));
    item.model.accentShadow.scale.x = profileScale * (1.06 + item.hoverAmt * 0.16);
    item.model.accentShadow.material.opacity = Math.min(0.94, bounceBase + item.hoverAmt * 0.22);

    item.model.plinthSheen.material.opacity = (isDarkRoom ? 0.16 : 0.08) + item.hoverAmt * 0.14;
    item.model.plinthSheen.position.x = Math.sin(item.model.root.rotation.y) * 0.45;

    const cam = item.model.itemCamera;
    cam.aspect = width / height;
    const aspectAdjust = cam.aspect < 1.35 ? (1.35 - cam.aspect) * 3.05 : 0;
    cam.position.z = (8.62 - item.hoverAmt * 0.32) + aspectAdjust;
    cam.lookAt(0, -0.18, 0);
    cam.updateProjectionMatrix();

    if (isStageNearViewport(item.stageEl)) {
      renderStageToCanvas(item, width, height, cam);
    }
  });

  if (!_vaultFirstFrameDone) {
    _vaultFirstFrameDone = true;
    vaultLoader.setProgress(0.96, 'Finalizing typography…');
    const fontWait = (document.fonts && document.fonts.ready)
      ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 380))])
      : Promise.resolve();
    fontWait.finally(() => {
      vaultLoader.done();
    });
  }
}

animate();
