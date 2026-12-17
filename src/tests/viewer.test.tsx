import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../app/App';
import { DEFAULT_SETTINGS, useStore } from '../state/store';
import { DEFAULT_CALIBRATION } from '../vision/calibration/calibration';
import { FakeExperienceRenderer, FakeHandLandmarkerDetector } from './helpers/fakeRenderer';

vi.mock('../engine/rendering/ExperienceRenderer', async () => {
  const { FakeExperienceRenderer: Fake } = await import('./helpers/fakeRenderer');
  return { ExperienceRenderer: Fake };
});

vi.mock('../vision/mediapipe/HandLandmarkerService', async () => {
  const { FakeHandLandmarkerDetector: Fake } = await import('./helpers/fakeRenderer');
  return { HandLandmarkerDetector: Fake };
});

const originalMediaDevices = navigator.mediaDevices;

function installMediaDevices(getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>): void {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(getUserMedia) },
  });
}

function fakeStream() {
  const stop = vi.fn();
  const track = { stop, kind: 'video', readyState: 'live' };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  return { stream, stop };
}

beforeEach(() => {
  FakeExperienceRenderer.instances.length = 0;
  FakeHandLandmarkerDetector.instances.length = 0;
  useStore.setState({ ...DEFAULT_SETTINGS, calibration: DEFAULT_CALIBRATION, favorites: [], recent: [] });
  window.location.hash = '#/experience/koi-pond';
  // jsdom has no media pipeline: make the video element look ready so startCamera resolves at once.
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { configurable: true, get: () => 4 });
  // videoWidth/videoHeight live on HTMLVideoElement.prototype, so stub them there (not on HTMLMediaElement).
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 480 });
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: originalMediaDevices });
  vi.restoreAllMocks();
});

describe('experience viewer', () => {
  it('explains camera use, loads the preset and falls back to touch controls', async () => {
    render(<App />);
    // Consent explanation is shown before any camera request
    expect(screen.getByRole('dialog', { name: /a tree of light|ripples, lily pads/i })).toBeInTheDocument();
    expect(screen.getByText(/stays on this device/i)).toBeInTheDocument();
    expect(navigator.mediaDevices?.getUserMedia).toBeUndefined();

    const renderer = FakeExperienceRenderer.instances[0];
    expect(renderer).toBeDefined();
    expect(renderer.loadedId).toBe('koi-pond');
    expect(renderer.started).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /continue with touch & mouse/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText(/touch & mouse controls/i)).toBeInTheDocument();
    // No camera was requested by choosing touch
    expect(navigator.mediaDevices?.getUserMedia).toBeUndefined();

    // Pointer input drives the scene through the renderer's input provider
    const viewer = document.querySelector('.viewer') as HTMLElement;
    fireEvent.pointerDown(viewer, { pointerId: 1, pointerType: 'mouse', clientX: 400, clientY: 300 });
    const input = renderer.provider();
    expect(input.active).toBe(true);
    expect(input.pointer.down).toBe(true);
    expect(input.events.some((e) => e.type === 'click')).toBe(true);
    fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'mouse', clientX: 400, clientY: 300 });

    // Keyboard fallback: E expands, ArrowRight rotates
    fireEvent.keyDown(window, { key: 'e' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    const keyInput = renderer.provider();
    expect(keyInput.expand).toBe(1);
    expect(keyInput.rotateDelta).toBeGreaterThan(0);
    fireEvent.keyUp(window, { key: 'e' });
    fireEvent.keyUp(window, { key: 'ArrowRight' });

    // Reset control reloads the scene
    fireEvent.click(screen.getByRole('button', { name: /reset scene/i }));
    await waitFor(() => expect(renderer.reloads).toBe(1));
  });

  it('disposes the renderer when leaving the viewer', async () => {
    const { unmount } = render(<App />);
    const renderer = FakeExperienceRenderer.instances[0];
    fireEvent.click(screen.getByRole('button', { name: /continue with touch & mouse/i }));
    unmount();
    expect(renderer.disposed).toBe(true);
  });

  it('handles camera permission denial gracefully and keeps touch controls available', async () => {
    installMediaDevices(() => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /enable camera & track hands/i }));

    await waitFor(() => expect(screen.getByText(/camera permission denied/i)).toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByRole('alert')).toHaveTextContent(/camera permission was denied/i);
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    // The experience is still running with touch controls
    expect(FakeExperienceRenderer.instances[0].disposed).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /use touch controls/i }));
    expect(screen.queryByRole('region', { name: /camera preview/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /show camera/i })).toBeInTheDocument();
  });

  it('starts real tracking after consent and stops every camera track on exit', async () => {
    const { stream, stop } = fakeStream();
    const gum = vi.fn(() => Promise.resolve(stream));
    installMediaDevices(gum);
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /enable camera & track hands/i }));
    await waitFor(() => expect(gum).toHaveBeenCalledTimes(1), { timeout: 4000 });
    await waitFor(() => expect(screen.getByText(/tracker ready — show a hand/i)).toBeInTheDocument(), { timeout: 4000 });
    expect(FakeHandLandmarkerDetector.instances).toHaveLength(1);
    expect(FakeHandLandmarkerDetector.instances[0].activeDelegate).toBe('CPU');

    // Camera on/off button in the preview stops the tracks
    fireEvent.click(screen.getByRole('button', { name: /turn camera off/i }));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(FakeHandLandmarkerDetector.instances[0].closed).toBe(true);

    // Turn it back on, then unmount: tracks must be stopped again
    fireEvent.click(screen.getByRole('button', { name: /turn camera on/i }));
    await waitFor(() => expect(gum).toHaveBeenCalledTimes(2), { timeout: 4000 });
    await waitFor(() => expect(FakeHandLandmarkerDetector.instances).toHaveLength(2), { timeout: 4000 });
    unmount();
    expect(stop).toHaveBeenCalledTimes(2);
    expect(FakeHandLandmarkerDetector.instances[1].closed).toBe(true);
  });

  it('opens the calibration wizard from the viewer', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /continue with touch & mouse/i }));
    fireEvent.click(screen.getByRole('button', { name: /calibrate hand tracking/i }));
    expect(screen.getByRole('dialog', { name: /fit the tracker to your hand/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^close calibration$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /fit the tracker/i })).not.toBeInTheDocument());
  });

  it('opens the settings drawer and can toggle sound', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /continue with touch & mouse/i }));
    const drawer = document.querySelector('.drawer') as HTMLElement;
    expect(drawer).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    expect(drawer).toHaveClass('is-open');
    expect(drawer).toHaveAttribute('aria-hidden', 'false');
    fireEvent.click(screen.getByRole('switch', { name: /sound enabled/i }));
    expect(useStore.getState().soundEnabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /close settings/i }));
    expect(drawer).not.toHaveClass('is-open');
    expect(drawer).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('gesture playground', () => {
  it('renders the live stage, metrics and calibration status without starting the camera', () => {
    window.location.hash = '#/playground';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /see what the tracker sees/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /recognized gesture/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /landmark coordinates/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /gesture history/i })).toBeInTheDocument();
    expect(screen.getByText(/the camera is off/i)).toBeInTheDocument();
    expect(screen.getByText('Using defaults')).toBeInTheDocument();
    expect(FakeHandLandmarkerDetector.instances).toHaveLength(0);
  });

  it('starts tracking on request and shows live status', async () => {
    const { stream } = fakeStream();
    installMediaDevices(() => Promise.resolve(stream));
    window.location.hash = '#/playground';
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /enable camera/i })[0]);
    await waitFor(() => expect(screen.getAllByText(/tracker ready — show a hand/i).length).toBeGreaterThan(0), { timeout: 4000 });
    expect(screen.getAllByText(/mediapipe · cpu delegate/i).length).toBeGreaterThan(0);
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
    expect(FakeHandLandmarkerDetector.instances[0].detectCalls).toBeGreaterThan(0);
  });
});
