import { useEffect } from 'react';
import { useRoute, hrefFor, type Route } from './router';
import { useStore } from '../state/store';
import { syncAudio } from '../engine/audio/audioService';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { LandingPage } from '../pages/LandingPage';
import { ExplorerPage } from '../pages/ExplorerPage';
import { ViewerPage } from '../pages/ViewerPage';
import { PlaygroundPage } from '../pages/PlaygroundPage';
import { SettingsPage } from '../pages/SettingsPage';
import { getPreset } from '../presets/registry';
import { Icon } from '../components/Icons';

function routeKey(route: Route): string {
  return route.name === 'experience' ? `experience/${route.id}` : route.name;
}

function NotFoundExperience({ id }: { id: string }) {
  return (
    <main className="not-found" id="main">
      <p className="eyebrow"><span className="eyebrow-rule" /> Unknown experience</p>
      <h1 className="page-title">There is no world called <em>{id}</em>.</h1>
      <p className="page-lead">The address may be mistyped, or the preset was removed. All 52 experiences are listed in the library.</p>
      <div className="row gap-sm wrap center">
        <a href={hrefFor('explore')} className="btn btn-primary">Browse the library <Icon name="arrow-right" size={16} /></a>
        <a href={hrefFor('landing')} className="btn btn-ghost">Back to home</a>
      </div>
    </main>
  );
}

export default function App() {
  const route = useRoute();
  const soundEnabled = useStore((s) => s.soundEnabled);
  const volume = useStore((s) => s.volume);
  const reducedMotion = useStore((s) => s.reducedMotion);

  useEffect(() => {
    syncAudio(soundEnabled, volume);
  }, [soundEnabled, volume]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion);
  }, [reducedMotion]);

  const preset = route.name === 'experience' ? getPreset(route.id) : undefined;

  return (
    <ErrorBoundary key={routeKey(route)} label="Page">
      {route.name === 'landing' && <LandingPage />}
      {route.name === 'explore' && <ExplorerPage />}
      {route.name === 'playground' && <PlaygroundPage />}
      {route.name === 'settings' && <SettingsPage />}
      {route.name === 'experience' && (preset ? <ViewerPage key={preset.id} preset={preset} /> : <NotFoundExperience id={route.id} />)}
    </ErrorBoundary>
  );
}
