import { useEffect, useMemo, useState } from 'react';
import { SiteHeader, SiteFooter } from '../components/SiteChrome';
import { PresetCard } from '../components/PresetCard';
import { Icon } from '../components/Icons';
import { CATEGORIES } from '../presets/metadata/categories';
import { PRESETS, getPreset, searchPresets } from '../presets/registry';
import { useStore } from '../state/store';
import type { CategoryId } from '../presets/types';

type View = 'all' | 'favorites' | 'recent';

function initialCategory(): CategoryId | 'all' {
  if (typeof window === 'undefined') return 'all';
  const m = window.location.hash.match(/[?&]cat=([a-z]+)/);
  const cat = m?.[1];
  return CATEGORIES.some((c) => c.id === cat) ? (cat as CategoryId) : 'all';
}

export function ExplorerPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | 'all'>(initialCategory);
  const [view, setView] = useState<View>('all');
  const favorites = useStore((s) => s.favorites);
  const recent = useStore((s) => s.recent);

  // Follow in-app links that arrive while this page is already mounted (e.g. landing → collection)
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/[?&]cat=([a-z]+)/);
      if (m && CATEGORIES.some((c) => c.id === m[1])) {
        setCategory(m[1] as CategoryId);
        setView('all');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const results = useMemo(() => {
    const base = searchPresets(query, category);
    if (view === 'favorites') return base.filter((p) => favorites.includes(p.id));
    if (view === 'recent') {
      const order = recent.map((id) => base.find((p) => p.id === id)).filter(Boolean);
      return order as typeof base;
    }
    return base;
  }, [query, category, view, favorites, recent]);

  const recentPresets = useMemo(
    () => recent.map((id) => getPreset(id)).filter((p): p is NonNullable<typeof p> => Boolean(p)).slice(0, 6),
    [recent],
  );
  const showingDefault = view === 'all' && query.trim() === '' && category === 'all';

  return (
    <div className="page">
      <SiteHeader active="explore" />
      <main id="main" className="page-main">
        <header className="page-head">
          <p className="eyebrow"><span className="eyebrow-rule" /> The library</p>
          <h1 className="page-title">{PRESETS.length} worlds.<br /><em>One pair of hands.</em></h1>
          <p className="page-lead">
            Search by name, mood or gesture. Hover a favorite with the heart, and open any experience to enter it full-screen.
          </p>
        </header>

        <section className="explorer-controls" aria-label="Search and filter experiences">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search experiences, e.g. water, galaxy, fireworks…"
              aria-label="Search experiences"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <Icon name="close" size={15} />
              </button>
            )}
          </div>
          <div className="chips" role="group" aria-label="Filter by collection">
            <button type="button" className={`chip${category === 'all' ? ' is-active' : ''}`} aria-pressed={category === 'all'} onClick={() => { setCategory('all'); setView('all'); }}>
              All <span>{PRESETS.length}</span>
            </button>
            {CATEGORIES.map((c) => {
              const count = PRESETS.filter((p) => p.category === c.id).length;
              return (
                <button key={c.id} type="button" className={`chip${category === c.id ? ' is-active' : ''}`} aria-pressed={category === c.id} onClick={() => { setCategory(c.id); setView('all'); }}>
                  {c.short} <span>{count}</span>
                </button>
              );
            })}
          </div>
          <div className="toolbar-row">
            <div className="chips" role="group" aria-label="Filter by your lists">
              <button type="button" className={`chip chip-quiet${view === 'all' ? ' is-active' : ''}`} aria-pressed={view === 'all'} onClick={() => setView('all')}>Everything</button>
              <button type="button" className={`chip chip-quiet${view === 'favorites' ? ' is-active' : ''}`} aria-pressed={view === 'favorites'} onClick={() => setView('favorites')}>
                <Icon name="heart" size={13} /> Favorites <span>{favorites.length}</span>
              </button>
              <button type="button" className={`chip chip-quiet${view === 'recent' ? ' is-active' : ''}`} aria-pressed={view === 'recent'} onClick={() => setView('recent')}>
                <Icon name="reset" size={13} /> Recently used <span>{recent.length}</span>
              </button>
            </div>
            <p className="count-line" aria-live="polite">{results.length} experience{results.length === 1 ? '' : 's'}</p>
          </div>
        </section>

        {showingDefault && recentPresets.length > 0 && (
          <section className="recent-strip" aria-labelledby="recent-title">
            <div className="row-between">
              <h2 id="recent-title" className="strip-title">Pick up where you left off</h2>
              <span className="muted small">Stored only in this browser</span>
            </div>
            <div className="grid-cards recent-grid">
              {recentPresets.map((p) => <PresetCard key={p.id} preset={p} compact />)}
            </div>
          </section>
        )}

        {results.length > 0 ? (
          <section aria-label="Experiences">
            <div className="grid-cards library-grid">
              {results.map((p) => <PresetCard key={p.id} preset={p} />)}
            </div>
          </section>
        ) : (
          <div className="empty-state">
            <span className="pillar-icon"><Icon name={view === 'favorites' ? 'heart' : view === 'recent' ? 'reset' : 'search'} size={22} /></span>
            <h2>{view === 'favorites' ? 'No favorites yet' : view === 'recent' ? 'Nothing opened yet' : 'No experiences match that search'}</h2>
            <p className="muted">
              {view === 'favorites'
                ? 'Press the heart on any experience card and it will be kept here on this device.'
                : view === 'recent'
                  ? 'Experiences you open appear here so you can return to them quickly.'
                  : 'Try a different word, or clear the filters to see all 52 experiences.'}
            </p>
            <button type="button" className="btn btn-primary" onClick={() => { setQuery(''); setCategory('all'); setView('all'); }}>Show all experiences</button>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
