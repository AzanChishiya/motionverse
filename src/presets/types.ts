import type { ExperienceFactory } from '../engine/types';
import type { QualityTier } from '../engine/performance/quality';
import type { SoundProfile } from '../engine/audio/AudioEngine';

export type CategoryId = 'nature' | 'cosmic' | 'abstract' | 'magic' | 'creative' | 'seasonal';

export interface PresetCategory {
  id: CategoryId;
  name: string;
  short: string;
  description: string;
  accent: string;
}

export interface PresetMeta {
  id: string;
  name: string;
  category: CategoryId;
  tagline: string;
  description: string;
  /** [backdrop, primary, accent] used by the procedural preview and cards. */
  palette: [string, string, string];
  /** Procedural preview motif key (see components/PreviewArt.tsx). */
  motif: string;
  /** Short interaction hints shown on cards and in the viewer. */
  gestures: string[];
  audio: SoundProfile;
  minTier: QualityTier;
  particles: number;
  featured?: boolean;
  tags: string[];
}

export interface PresetDefinition extends PresetMeta {
  load: () => Promise<{ default: ExperienceFactory }>;
}
