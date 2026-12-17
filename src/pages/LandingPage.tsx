import { SiteHeader, SiteFooter } from '../components/SiteChrome';
import { HeroScene } from '../components/HeroScene';
import { PresetCard } from '../components/PresetCard';
import { PreviewArt } from '../components/PreviewArt';
import { Icon } from '../components/Icons';
import { CATEGORIES } from '../presets/metadata/categories';
import { PRESETS, countByCategory, featuredPresets, presetsByCategory } from '../presets/registry';
import { hrefFor } from '../app/router';

const STEPS = [
  { n: '01', title: 'Choose a world', text: 'Browse 52 experiences across six collections. Every one has its own scene, shaders and reactions.' },
  { n: '02', title: 'Allow the camera', text: 'MOTIONVERSE explains why it needs the front camera, then asks for permission only when you press the button.' },
  { n: '03', title: 'Calibrate once', text: 'A 15-second guided sweep measures your reach and pinch so gestures fit your hand and your room.' },
  { n: '04', title: 'Move', text: 'Your hands drive the scene live. No camera? Touch, mouse and keyboard control everything too.' },
];

const PILLARS = [
  {
    icon: 'hand' as const,
    title: 'Real hand tracking, on your device',
    text: 'MediaPipe Hand Landmarker finds 21 landmarks on up to two hands, straight from your camera. The detection runs in your browser: no frames, landmarks or biometric data are ever uploaded, recorded or saved.',
  },
  {
    icon: 'grid' as const,
    title: 'Built for phones first',
    text: 'Four quality tiers pick themselves from your hardware and step down if the frame rate drops. The camera preview moves and resizes freely so it never sits on top of what you are touching. Portrait and landscape both work.',
  },
  {
    icon: 'sparkle' as const,
    title: 'Never just a recolour',
    text: 'Each preset has its own geometry, materials, shaders, particle logic and gesture reactions. Each one loads on demand as a separate file and frees its GPU memory when you leave.',
  },
];

export function LandingPage() {
  const featured = featuredPresets().slice(0, 8);
  const counts = countByCategory();
  return (
    <div className="landing">
      <SiteHeader active="landing" />

      <main id="main">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-rule" /> Gesture-controlled 3D experiences</p>
            <h1 className="hero-title">
              Your hands are<br /><em>the controller.</em>
            </h1>
            <p className="hero-lead">
              Step into 52 living 3D worlds and shape them in real time with open palms, pinches, fists and waves.
              A camera finds your hands on your device; your browser renders the rest.
            </p>
            <div className="hero-actions">
              <a href={hrefFor('explore')} className="btn btn-primary btn-large">Explore the library <Icon name="arrow-right" size={17} /></a>
              <a href={hrefFor('playground')} className="btn btn-ghost btn-large"><Icon name="camera" size={17} /> Test your camera</a>
            </div>
            <dl className="hero-meta">
              <div><dt>{PRESETS.length}</dt><dd>hand-built experiences</dd></div>
              <div><dt>{CATEGORIES.length}</dt><dd>collections</dd></div>
              <div><dt>2</dt><dd>hands tracked at once</dd></div>
              <div><dt>0</dt><dd>frames leave your device</dd></div>
            </dl>
          </div>
          <div className="hero-visual">
            <HeroScene />
          </div>
        </section>

        <section className="section how" aria-labelledby="how-title">
          <div className="section-head">
            <p className="eyebrow">How it works</p>
            <h2 id="how-title" className="section-title">From page to palm in four moves.</h2>
          </div>
          <ol className="steps-grid">
            {STEPS.map((s) => (
              <li key={s.n} className="step-card">
                <span className="step-num">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="section" aria-labelledby="featured-title">
          <div className="section-head row-between">
            <div>
              <p className="eyebrow">Featured</p>
              <h2 id="featured-title" className="section-title">Start with these eight.</h2>
            </div>
            <a href={hrefFor('explore')} className="link-more">View all {PRESETS.length} <Icon name="arrow-right" size={15} /></a>
          </div>
          <div className="grid-cards featured-grid">
            {featured.map((p) => <PresetCard key={p.id} preset={p} />)}
          </div>
        </section>

        <section className="section" aria-labelledby="collections-title">
          <div className="section-head">
            <p className="eyebrow">Collections</p>
            <h2 id="collections-title" className="section-title">Six directions. One way to move.</h2>
          </div>
          <div className="cat-grid">
            {CATEGORIES.map((cat) => {
              const sample = presetsByCategory(cat.id)[0];
              return (
                <a key={cat.id} href={`${hrefFor('explore')}?cat=${cat.id}`} className="cat-tile">
                  <div className="cat-art">
                    {sample && <PreviewArt palette={sample.palette} motif={sample.motif} name={cat.name} className="cat-svg" />}
                  </div>
                  <div className="cat-body">
                    <div className="cat-top">
                      <h3>{cat.name}</h3>
                      <span className="cat-count">{counts[cat.id]}</span>
                    </div>
                    <p>{cat.description}</p>
                    <span className="cat-link">Browse collection <Icon name="arrow-right" size={14} /></span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        <section className="section" aria-labelledby="platform-title">
          <div className="section-head">
            <p className="eyebrow">Under the hood</p>
            <h2 id="platform-title" className="section-title">Private by design. Fast on real hardware.</h2>
          </div>
          <div className="pillars">
            {PILLARS.map((p) => (
              <article key={p.title} className="pillar">
                <span className="pillar-icon"><Icon name={p.icon} size={22} /></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
          <div className="cta-band">
            <div>
              <h2>Pick a world. Show your hand.</h2>
              <p className="muted">Camera optional. Everything also works with touch, mouse and keyboard.</p>
            </div>
            <div className="row gap-sm wrap">
              <a href={hrefFor('explore')} className="btn btn-primary btn-large">Browse experiences <Icon name="arrow-right" size={17} /></a>
              <a href={hrefFor('settings')} className="btn btn-ghost btn-large">Tune performance</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
