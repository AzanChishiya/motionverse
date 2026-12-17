import { Icon } from './Icons';
import { hrefFor, type Route } from '../app/router';

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
      <circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      <path d="M7 22 L11.5 10 L16 18 L20.5 10 L25 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="5.4" r="1.7" fill="var(--volt)" />
    </svg>
  );
}

export function SiteHeader({ active }: { active?: Route['name'] }) {
  const links: Array<{ name: Route['name']; label: string }> = [
    { name: 'explore', label: 'Library' },
    { name: 'playground', label: 'Gesture playground' },
    { name: 'settings', label: 'Settings' },
  ];
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a href={hrefFor('landing')} className="brand" aria-label="MOTIONVERSE home">
          <BrandMark />
          <span className="brand-word">MOTION<span>VERSE</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          {links.map((l) => (
            <a key={l.name} href={hrefFor(l.name)} className={`nav-link${active === l.name ? ' is-active' : ''}`} aria-current={active === l.name ? 'page' : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <a href={hrefFor('explore')} className="btn btn-primary btn-small nav-cta">
            Enter an experience <Icon name="arrow-right" size={15} />
          </a>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand">
          <a href={hrefFor('landing')} className="brand" aria-label="MOTIONVERSE home">
            <BrandMark size={22} />
            <span className="brand-word">MOTION<span>VERSE</span></span>
          </a>
          <p className="muted small">Gesture-controlled 3D experiences that run entirely in your browser.</p>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <a href={hrefFor('explore')}>Library</a>
          <a href={hrefFor('playground')}>Gesture playground</a>
          <a href={hrefFor('settings')}>Settings</a>
        </nav>
        <p className="footer-note small muted">
          Camera frames and hand landmarks stay on your device. No account, no uploads, no tracking pixels.
        </p>
      </div>
    </footer>
  );
}
