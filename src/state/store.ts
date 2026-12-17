import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_CALIBRATION, normalizeCalibration, type CalibrationProfile } from '../vision/calibration/calibration';
import type { QualityTier } from '../engine/performance/quality';

export type TrackingQuality = 'low' | 'medium' | 'high';
export type GraphicsSetting = 'auto' | QualityTier;

export interface AppSettings {
  graphics: GraphicsSetting;
  particleDensity: number;
  trackingQuality: TrackingQuality;
  mirrorPreview: boolean;
  /** PiP width as a fraction of the viewport width. */
  previewScale: number;
  /** PiP top-left position as fractions of free space, or null for the default bottom-right anchor. */
  previewPos: { x: number; y: number } | null;
  reducedMotion: boolean;
  performanceMode: boolean;
  soundEnabled: boolean;
  volume: number;
  calibration: CalibrationProfile;
  calibrated: boolean;
}

export interface AppState extends AppSettings {
  favorites: string[];
  recent: string[];
  setGraphics: (g: GraphicsSetting) => void;
  setParticleDensity: (v: number) => void;
  setTrackingQuality: (q: TrackingQuality) => void;
  setMirrorPreview: (v: boolean) => void;
  setPreviewScale: (v: number) => void;
  setPreviewPos: (p: { x: number; y: number } | null) => void;
  setReducedMotion: (v: boolean) => void;
  setPerformanceMode: (v: boolean) => void;
  setSoundEnabled: (v: boolean) => void;
  setVolume: (v: number) => void;
  updateCalibration: (patch: Partial<CalibrationProfile>, calibrated?: boolean) => void;
  setCalibration: (profile: CalibrationProfile) => void;
  resetCalibration: () => void;
  toggleFavorite: (id: string) => void;
  pushRecent: (id: string) => void;
  resetSettings: () => void;
}

const prefersReduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DEFAULT_SETTINGS: AppSettings = {
  graphics: 'auto',
  particleDensity: 1,
  trackingQuality: 'medium',
  mirrorPreview: true,
  previewScale: 0.2,
  previewPos: null,
  reducedMotion: prefersReduced,
  performanceMode: false,
  soundEnabled: false,
  volume: 0.6,
  calibration: DEFAULT_CALIBRATION,
  calibrated: false,
};

const clampNum = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const TRACKING_PRESETS: Record<TrackingQuality, { fps: number; width: number; height: number; label: string; hint: string }> = {
  low: { fps: 12, width: 480, height: 360, label: 'Low', hint: '12 detections/s · 480p capture · weakest devices' },
  medium: { fps: 24, width: 640, height: 480, label: 'Balanced', hint: '24 detections/s · 640p capture · recommended' },
  high: { fps: 36, width: 960, height: 720, label: 'High', hint: '36 detections/s · 720p capture · fast devices' },
};

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      favorites: [],
      recent: [],

      setGraphics: (graphics) => set({ graphics }),
      setParticleDensity: (v) => set({ particleDensity: clampNum(v, 0.4, 1.6) }),
      setTrackingQuality: (trackingQuality) => set({ trackingQuality }),
      setMirrorPreview: (mirrorPreview) => set({ mirrorPreview }),
      setPreviewScale: (v) => set({ previewScale: clampNum(v, 0.14, 0.34) }),
      setPreviewPos: (previewPos) => set({ previewPos }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setPerformanceMode: (performanceMode) => set({ performanceMode }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setVolume: (v) => set({ volume: clampNum(v, 0, 1) }),
      updateCalibration: (patch, calibrated) => set({
        calibration: normalizeCalibration({ ...get().calibration, ...patch }),
        calibrated: calibrated ?? get().calibrated,
      }),
      setCalibration: (profile) => set({ calibration: normalizeCalibration(profile), calibrated: true }),
      resetCalibration: () => set({ calibration: DEFAULT_CALIBRATION, calibrated: false }),
      toggleFavorite: (id) => set((s) => ({
        favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [id, ...s.favorites],
      })),
      pushRecent: (id) => set((s) => ({ recent: [id, ...s.recent.filter((r) => r !== id)].slice(0, 12) })),
      resetSettings: () => set({ ...DEFAULT_SETTINGS, calibration: DEFAULT_CALIBRATION, calibrated: false }),
    }),
    {
      name: 'motionverse-settings-v1',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({
        graphics: state.graphics,
        particleDensity: state.particleDensity,
        trackingQuality: state.trackingQuality,
        mirrorPreview: state.mirrorPreview,
        previewScale: state.previewScale,
        previewPos: state.previewPos,
        reducedMotion: state.reducedMotion,
        performanceMode: state.performanceMode,
        soundEnabled: state.soundEnabled,
        volume: state.volume,
        calibration: state.calibration,
        calibrated: state.calibrated,
        favorites: state.favorites,
        recent: state.recent,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...p,
          calibration: normalizeCalibration({ ...current.calibration, ...(p.calibration ?? {}) }),
          favorites: Array.isArray(p.favorites) ? p.favorites : current.favorites,
          recent: Array.isArray(p.recent) ? p.recent : current.recent,
        };
      },
    },
  ),
);
