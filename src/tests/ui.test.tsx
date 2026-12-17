import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../app/App';
import { DEFAULT_SETTINGS, useStore } from '../state/store';
import { DEFAULT_CALIBRATION } from '../vision/calibration/calibration';
import { FakeExperienceRenderer } from './helpers/fakeRenderer';

vi.mock('../engine/rendering/ExperienceRenderer', async () => {
  const { FakeExperienceRenderer: Fake } = await import('./helpers/fakeRenderer');
  return { ExperienceRenderer: Fake };
});

function setHash(hash: string): void {
  window.location.hash = hash;
}

beforeEach(() => {
  FakeExperienceRenderer.instances.length = 0;
  useStore.setState({ ...DEFAULT_SETTINGS, calibration: DEFAULT_CALIBRATION, favorites: [], recent: [] });
  setHash('#/');
});

describe('landing page', () => {
  it('renders the hero, live scene, featured presets and collections', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /your hands are the controller/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /explore the library/i })).toHaveAttribute('href', '#/explore');
    expect(screen.getByRole('link', { name: /test your camera/i })).toHaveAttribute('href', '#/playground');
    // Hero scene mounts a real preset through the renderer
    await waitFor(() => expect(FakeExperienceRenderer.instances.length).toBeGreaterThan(0));
    expect(FakeExperienceRenderer.instances[0].loadedId).toBe('galaxy-creator');
    expect(FakeExperienceRenderer.instances[0].started).toBe(true);
    // Featured cards
    expect(screen.getByRole('heading', { name: /start with these eight/i })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3, name: 'Koi Pond' }).length).toBeGreaterThan(0);
    // Collections
    expect(screen.getByRole('heading', { name: /six directions/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /browse collection/i })).toHaveLength(6);
    // Navigation
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: 'Library' })).toHaveAttribute('href', '#/explore');
    expect(within(nav).getByRole('link', { name: 'Gesture playground' })).toHaveAttribute('href', '#/playground');
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#/settings');
  });
});

describe('experience explorer', () => {
  it('lists all 52 presets and filters by search, category, favorites and recent', async () => {
    setHash('#/explore');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /52 worlds/i })).toBeInTheDocument();
    expect(document.querySelectorAll('.card')).toHaveLength(52);

    const search = screen.getByRole('searchbox', { name: /search experiences/i });
    fireEvent.change(search, { target: { value: 'wormhole' } });
    expect(document.querySelectorAll('.card')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3, name: 'Wormhole' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(document.querySelectorAll('.card')).toHaveLength(52);

    fireEvent.click(screen.getByRole('button', { name: /^Magic/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(8);
    expect(screen.getByRole('heading', { level: 3, name: 'Dragon Egg' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(52);

    // Favorites are stored locally and filter the grid
    const favButtons = screen.getAllByRole('button', { name: /add .* to favorites/i });
    fireEvent.click(favButtons[0]);
    expect(useStore.getState().favorites).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Favorites/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(1);

    // Empty favorites state
    fireEvent.click(screen.getByRole('button', { name: /remove .* from favorites/i }));
    expect(screen.getByRole('heading', { name: /no favorites yet/i })).toBeInTheDocument();

    // Recent list
    useStore.getState().pushRecent('koi-pond');
    fireEvent.click(screen.getByRole('button', { name: /^Recently used/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3, name: 'Koi Pond' })).toBeInTheDocument();
  });

  it('shows an empty state for a search with no matches', () => {
    setHash('#/explore');
    render(<App />);
    fireEvent.change(screen.getByRole('searchbox', { name: /search experiences/i }), { target: { value: 'zzzz-nothing' } });
    expect(screen.getByRole('heading', { name: /no experiences match/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /show all experiences/i }));
    expect(document.querySelectorAll('.card')).toHaveLength(52);
  });

  it('opens a category directly from a collection link', () => {
    setHash('#/explore?cat=seasonal');
    render(<App />);
    expect(document.querySelectorAll('.card')).toHaveLength(5);
    expect(screen.getByRole('heading', { level: 3, name: 'Snow Globe' })).toBeInTheDocument();
  });
});

describe('settings page', () => {
  it('renders all preference groups and updates the store', () => {
    setHash('#/settings');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /make it fit/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /camera & tracking/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^gestures$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /graphics & performance/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^sound$/i })).toBeInTheDocument();

    // Tracking quality segmented control
    const trackingGroup = screen.getByRole('group', { name: 'Tracking quality' });
    fireEvent.click(within(trackingGroup).getByRole('button', { name: 'High' }));
    expect(useStore.getState().trackingQuality).toBe('high');

    // Sound switch
    const soundSwitch = screen.getByRole('switch', { name: /sound enabled/i });
    expect(soundSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(soundSwitch);
    expect(useStore.getState().soundEnabled).toBe(true);
    expect(soundSwitch).toHaveAttribute('aria-checked', 'true');

    // Performance mode switch
    fireEvent.click(screen.getByRole('switch', { name: /performance mode/i }));
    expect(useStore.getState().performanceMode).toBe(true);

    // Preferred hand
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(useStore.getState().calibration.dominantHand).toBe('Left');

    // Sensitivity slider
    const sliders = screen.getAllByRole('slider');
    expect(sliders.length).toBeGreaterThanOrEqual(6);
    fireEvent.change(screen.getByRole('slider', { name: /gesture sensitivity/i }), { target: { value: '1.5' } });
    expect(useStore.getState().calibration.sensitivity).toBe(1.5);

    // Reset calibration
    fireEvent.click(screen.getByRole('button', { name: /reset calibration/i }));
    expect(useStore.getState().calibration).toEqual(DEFAULT_CALIBRATION);
  });
});

describe('routing', () => {
  it('shows a helpful page for an unknown experience id', () => {
    setHash('#/experience/not-a-real-world');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /there is no world called/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse the library/i })).toHaveAttribute('href', '#/explore');
  });
});
