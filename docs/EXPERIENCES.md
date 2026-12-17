# Experiences

MOTIONVERSE ships 52 interactive experiences in six categories. Every experience is a separate module in `src/experiences/<id>.ts`, loaded on demand by `src/presets/registry/index.ts`. All of them react to hand gestures when tracking is active and to mouse, touch and keyboard at all times.

## Nature & Ecosystems (11)

| Id | Name | Tagline |
| --- | --- | --- |
| `christmas-wonderland` | Christmas Wonderland | A tree of light, gifts and drifting snow |
| `koi-pond` | Koi Pond | Ripples, lily pads and living koi |
| `enchanted-forest` | Enchanted Forest | Glowing mushrooms and fireflies after dusk |
| `butterfly-garden` | Butterfly Garden | A meadow of living origami wings |
| `underwater-world` | Underwater World | Reef fish, coral and rising bubbles |
| `zen-garden` | Japanese Zen Garden | Rake sand, balance stones, breathe |
| `flower-bloom` | Flower Bloom | Procedural flowers that open to your hand |
| `floating-islands` | Floating Islands | Sky islands, waterfalls and slow clouds |
| `aurora-landscape` | Aurora Landscape | Polar lights over snowy peaks |
| `ocean-waves` | Ocean Waves | Rolling swells, foam and open horizon |
| `lumen-jellyfish` | Lumen Jellyfish | Bioluminescent drift in deep water |

## Cosmic & Space (10)

| Id | Name | Tagline |
| --- | --- | --- |
| `galaxy-creator` | Galaxy Creator | Spin a spiral galaxy from 10,000 stars |
| `black-hole` | Black Hole | An accretion disc that bends matter |
| `solar-system` | Solar System | Orrery of planets under your control |
| `nebula-explorer` | Nebula Explorer | Fly through volumetric gas clouds |
| `cosmic-dust` | Cosmic Dust | A reactive field of ten thousand grains |
| `planet-sculptor` | Planet Sculptor | Shape continents and paint atmospheres |
| `star-constellations` | Star Constellations | Connect stars, lock a constellation |
| `wormhole` | Wormhole | Accelerate through a folding tunnel |
| `meteor-shower` | Meteor Shower | Draw meteors across the night sky |
| `cosmic-clock` | Cosmic Clock | An astronomical clockwork of orbit and time |

## Abstract & Particle Art (11)

| Id | Name | Tagline |
| --- | --- | --- |
| `particle-universe` | Particle Universe | Thousands of points, completely responsive |
| `liquid-metal` | Liquid Metal | Chrome forms that flow between shapes |
| `magnetic-field` | Magnetic Field | Iron-filing lines bend around your poles |
| `plasma-storm` | Plasma Storm | Luminous filaments crackling around a core |
| `geometric-sculptures` | Geometric Sculptures | Polyhedra that unfold into new forms |
| `fractal-world` | Fractal World | Recursive structures that never repeat |
| `infinite-tunnel` | Infinite Tunnel | Endless geometric depth in motion |
| `energy-orb` | Energy Orb | A pulsing core wrapped in orbiting rings |
| `morphing-typography` | Morphing Typography | 3D letterforms transforming in space |
| `digital-rain` | Digital Rain | Columns of glyphs streaming into the night |
| `quantum-lattice` | Quantum Lattice | A crystal lattice vibrating with energy |

## Magic & Fantasy (8)

| Id | Name | Tagline |
| --- | --- | --- |
| `floating-lanterns` | Floating Lanterns | Sky lanterns rising over still water |
| `magical-spellcaster` | Magical Spellcaster | Draw glowing sigils in the air |
| `crystal-cave` | Crystal Cave | Grow and lift luminous crystal clusters |
| `fairy-dust` | Fairy Dust | A sparkling trail that follows your hand |
| `dragon-egg` | Dragon Egg | A hatching egg lit by inner fire |
| `magical-portal` | Magical Portal | A ring of runes opening onto elsewhere |
| `phoenix-rebirth` | Phoenix Rebirth | A bird of fire that rises and reforms |
| `dream-castle` | Dream Castle | A floating castle among moonlit clouds |

## Creative & Interactive Objects (7)

| Id | Name | Tagline |
| --- | --- | --- |
| `molecular-explorer` | Molecular Explorer | Build and bend molecules in 3D |
| `dna-helix` | DNA Helix | A double helix unwinding in light |
| `musical-particles` | Musical Particles | Particles that dance to your input |
| `sand-sculptor` | 3D Sand Sculptor | Carve and pile a real sand surface |
| `fluid-canvas` | Fluid Canvas | Paint with living ink and currents |
| `voxel-builder` | Voxel Builder | Stack colourful blocks on a turning board |
| `origami-world` | Origami World | Paper cranes that fold and take flight |

## Seasonal & Special (5)

| Id | Name | Tagline |
| --- | --- | --- |
| `halloween-mansion` | Halloween Mansion | A haunted house under a lightning moon |
| `cherry-blossom` | Cherry Blossom | Petals on the wind around a torii gate |
| `snow-globe` | Snow Globe | Shake a miniature winter village |
| `fireworks-symphony` | Fireworks Symphony | Choreograph fireworks over a night harbour |
| `rainbow-waterfall` | Rainbow Waterfall | A luminous cascade under rainbow arcs |

## Shared behaviour

- Route: `#/experience/<id>`. Deep links and refresh work; an unknown id shows a clear not-found state.
- Each experience has its own Three.js scene (procedural geometry, shaders, particle fields) and its own tick logic. Preview cards in the explorer show an illustrated motif, not a screenshot of the scene.
- Scene resources are disposed on every preset switch. Switching preset while tracking is active keeps the camera stream and tracker alive.
- A visible hint bar lists the active gesture, mouse, touch and keyboard bindings.
- Quality tiers (Auto/Low/Medium/High/Ultra) scale pixel ratio and particle counts through `ctx.quality.particleScale`.
