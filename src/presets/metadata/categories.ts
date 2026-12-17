import type { CategoryId, PresetCategory } from '../types';

export const CATEGORIES: PresetCategory[] = [
  {
    id: 'nature',
    name: 'Nature & Ecosystems',
    short: 'Nature',
    description: 'Living landscapes, water, forests and seasonal gardens that breathe with your hands.',
    accent: '#5fe0b0',
  },
  {
    id: 'cosmic',
    name: 'Cosmic & Space',
    short: 'Cosmic',
    description: 'Galaxies, black holes and orbital systems on a scale you can hold in your palm.',
    accent: '#9a8cff',
  },
  {
    id: 'abstract',
    name: 'Abstract & Particle Art',
    short: 'Abstract',
    description: 'Particles, fields, geometry and generative type that react to every movement.',
    accent: '#5fd8ff',
  },
  {
    id: 'magic',
    name: 'Magic & Fantasy',
    short: 'Magic',
    description: 'Spellcasting, glowing crystals, portals and creatures from imagined worlds.',
    accent: '#d08cff',
  },
  {
    id: 'creative',
    name: 'Creative & Interactive',
    short: 'Creative',
    description: 'Tools disguised as toys: paint with ink, stack voxels, fold paper, sculpt sand.',
    accent: '#ffb86b',
  },
  {
    id: 'seasonal',
    name: 'Seasonal & Special',
    short: 'Seasonal',
    description: 'Haunted mansions, cherry blossoms, fireworks and snow-globe winters.',
    accent: '#ff8aa8',
  },
];

export const CATEGORY_BY_ID: Record<CategoryId, PresetCategory> = CATEGORIES.reduce(
  (acc, c) => { acc[c.id] = c; return acc; },
  {} as Record<CategoryId, PresetCategory>,
);
