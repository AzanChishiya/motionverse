import { SiteHeader, SiteFooter } from '../components/SiteChrome';
import { SettingsPanel } from '../components/SettingsPanel';
import { Icon } from '../components/Icons';
import { hrefFor } from '../app/router';

export function SettingsPage() {
  return (
    <div className="page">
      <SiteHeader active="settings" />
      <main id="main" className="page-main settings-main">
        <header className="page-head page-head-tight">
          <p className="eyebrow"><span className="eyebrow-rule" /> Settings</p>
          <h1 className="page-title">Make it fit <em>your</em> device and hand.</h1>
          <p className="page-lead">
            Tracking, gesture thresholds, graphics and sound. Everything is stored only in this browser and applies the next time you enter an experience.
          </p>
        </header>

        <div className="settings-layout">
          <SettingsPanel />
          <aside className="settings-aside">
            <div className="pg-card">
              <h2><Icon name="shield" size={17} /> Privacy</h2>
              <p className="muted small">
                Camera frames are processed entirely in this browser tab. MOTIONVERSE has no backend for camera data: frames, landmarks and biometric identifiers are never uploaded, recorded or stored.
              </p>
              <p className="muted small">
                The camera starts only after you press an enable button. When you exit an experience, disable the camera, or close the tab, the media tracks are stopped.
              </p>
            </div>
            <div className="pg-card">
              <h2><Icon name="hand" size={17} /> Not sure what feels right?</h2>
              <p className="muted small">
                Open the gesture playground to watch your landmarks and test pinch, swipe and hold timing before changing thresholds.
              </p>
              <a href={hrefFor('playground')} className="btn btn-small btn-ghost">Open gesture playground <Icon name="arrow-right" size={14} /></a>
            </div>
            <div className="pg-card">
              <h2><Icon name="info" size={17} /> Autoplay and sound</h2>
              <p className="muted small">
                Sound is off by default. The first time you switch it on, the browser may show a speaker icon in the address bar because audio was started by a user action.
              </p>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
