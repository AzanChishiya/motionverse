import { AudioEngine, type SoundProfile } from './AudioEngine';

/** One shared procedural audio engine for the whole app. It stays silent until sound is enabled. */
export const audioEngine = new AudioEngine();

export function syncAudio(enabled: boolean, volume: number, profile?: SoundProfile): void {
  audioEngine.setVolume(volume);
  audioEngine.setEnabled(enabled);
  if (profile) audioEngine.setSoundProfile(profile);
}
