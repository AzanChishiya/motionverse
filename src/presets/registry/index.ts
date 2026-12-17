import type { ExperienceFactory } from '../../engine/types';
import type { CategoryId, PresetDefinition } from '../types';
import { PRESET_METADATA } from '../metadata/presets';
import { CATEGORIES, CATEGORY_BY_ID } from '../metadata/categories';

export { CATEGORIES, CATEGORY_BY_ID };
export type { CategoryId, PresetDefinition, PresetCategory, PresetMeta } from '../types';

type Loader = () => Promise<{ default: ExperienceFactory }>;

/** Dynamic imports: every preset is its own chunk and only loads when opened. */
const LOADERS: Record<string, Loader> = {
  'christmas-wonderland': () => import('../../experiences/christmas-wonderland'),
  'koi-pond': () => import('../../experiences/koi-pond'),
  'enchanted-forest': () => import('../../experiences/enchanted-forest'),
  'butterfly-garden': () => import('../../experiences/butterfly-garden'),
  'underwater-world': () => import('../../experiences/underwater-world'),
  'zen-garden': () => import('../../experiences/zen-garden'),
  'flower-bloom': () => import('../../experiences/flower-bloom'),
  'floating-islands': () => import('../../experiences/floating-islands'),
  'aurora-landscape': () => import('../../experiences/aurora-landscape'),
  'ocean-waves': () => import('../../experiences/ocean-waves'),
  'lumen-jellyfish': () => import('../../experiences/lumen-jellyfish'),
  'galaxy-creator': () => import('../../experiences/galaxy-creator'),
  'black-hole': () => import('../../experiences/black-hole'),
  'solar-system': () => import('../../experiences/solar-system'),
  'nebula-explorer': () => import('../../experiences/nebula-explorer'),
  'cosmic-dust': () => import('../../experiences/cosmic-dust'),
  'planet-sculptor': () => import('../../experiences/planet-sculptor'),
  'star-constellations': () => import('../../experiences/star-constellations'),
  'wormhole': () => import('../../experiences/wormhole'),
  'meteor-shower': () => import('../../experiences/meteor-shower'),
  'cosmic-clock': () => import('../../experiences/cosmic-clock'),
  'particle-universe': () => import('../../experiences/particle-universe'),
  'liquid-metal': () => import('../../experiences/liquid-metal'),
  'magnetic-field': () => import('../../experiences/magnetic-field'),
  'plasma-storm': () => import('../../experiences/plasma-storm'),
  'geometric-sculptures': () => import('../../experiences/geometric-sculptures'),
  'fractal-world': () => import('../../experiences/fractal-world'),
  'infinite-tunnel': () => import('../../experiences/infinite-tunnel'),
  'energy-orb': () => import('../../experiences/energy-orb'),
  'morphing-typography': () => import('../../experiences/morphing-typography'),
  'digital-rain': () => import('../../experiences/digital-rain'),
  'quantum-lattice': () => import('../../experiences/quantum-lattice'),
  'floating-lanterns': () => import('../../experiences/floating-lanterns'),
  'magical-spellcaster': () => import('../../experiences/magical-spellcaster'),
  'crystal-cave': () => import('../../experiences/crystal-cave'),
  'fairy-dust': () => import('../../experiences/fairy-dust'),
  'dragon-egg': () => import('../../experiences/dragon-egg'),
  'magical-portal': () => import('../../experiences/magical-portal'),
  'phoenix-rebirth': () => import('../../experiences/phoenix-rebirth'),
  'dream-castle': () => import('../../experiences/dream-castle'),
  'molecular-explorer': () => import('../../experiences/molecular-explorer'),
  'dna-helix': () => import('../../experiences/dna-helix'),
  'musical-particles': () => import('../../experiences/musical-particles'),
  'sand-sculptor': () => import('../../experiences/sand-sculptor'),
  'fluid-canvas': () => import('../../experiences/fluid-canvas'),
  'voxel-builder': () => import('../../experiences/voxel-builder'),
  'origami-world': () => import('../../experiences/origami-world'),
  'halloween-mansion': () => import('../../experiences/halloween-mansion'),
  'cherry-blossom': () => import('../../experiences/cherry-blossom'),
  'snow-globe': () => import('../../experiences/snow-globe'),
  'fireworks-symphony': () => import('../../experiences/fireworks-symphony'),
  'rainbow-waterfall': () => import('../../experiences/rainbow-waterfall'),
};

export const PRESETS: PresetDefinition[] = PRESET_METADATA
  .filter((meta) => typeof LOADERS[meta.id] === 'function')
  .map((meta) => ({ ...meta, load: LOADERS[meta.id] }));

const BY_ID = new Map(PRESETS.map((p) => [p.id, p]));

export function getPreset(id: string | null | undefined): PresetDefinition | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function presetsByCategory(category: CategoryId | 'all'): PresetDefinition[] {
  if (category === 'all') return PRESETS;
  return PRESETS.filter((p) => p.category === category);
}

export function featuredPresets(): PresetDefinition[] {
  return PRESETS.filter((p) => p.featured);
}

export function searchPresets(query: string, category: CategoryId | 'all' = 'all'): PresetDefinition[] {
  const q = query.trim().toLowerCase();
  const pool = presetsByCategory(category);
  if (!q) return pool;
  const terms = q.split(/\s+/);
  return pool.filter((p) => {
    const haystack = `${p.name} ${p.tagline} ${p.description} ${p.tags.join(' ')} ${p.category}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

export function countByCategory(): Record<CategoryId, number> {
  const out = { nature: 0, cosmic: 0, abstract: 0, magic: 0, creative: 0, seasonal: 0 } as Record<CategoryId, number>;
  for (const p of PRESETS) out[p.category]++;
  return out;
}

/** Load the factory for a preset id. Rejects for unknown ids. */
export async function loadPreset(id: string): Promise<{ default: ExperienceFactory }> {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown experience "${id}"`);
  return def.load();
}
