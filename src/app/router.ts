import { useEffect, useState } from 'react';

export type Route =
  | { name: 'landing' }
  | { name: 'explore' }
  | { name: 'playground' }
  | { name: 'settings' }
  | { name: 'experience'; id: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (path === '' || path === 'home') return { name: 'landing' };
  if (path === 'explore') return { name: 'explore' };
  if (path === 'playground') return { name: 'playground' };
  if (path === 'settings') return { name: 'settings' };
  const m = path.match(/^experience\/([a-z0-9-]+)$/);
  if (m) return { name: 'experience', id: m[1] };
  return { name: 'landing' };
}

export function hrefFor(name: Route['name'] | 'experience', id?: string): string {
  if (name === 'landing') return '#/';
  if (name === 'experience') return `#/experience/${id ?? ''}`;
  return `#/${name}`;
}

export function navigate(name: Route['name'] | 'experience', id?: string): void {
  if (typeof window === 'undefined') return;
  const target = hrefFor(name, id);
  if (window.location.hash === target) return;
  window.location.hash = target;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(typeof window !== 'undefined' ? window.location.hash : ''));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  useEffect(() => {
    if (route.name !== 'experience') window.scrollTo(0, 0);
  }, [route]);
  return route;
}
