import type { PresetDefinition } from '../presets/types';
import { CATEGORY_BY_ID } from '../presets/metadata/categories';
import { hrefFor } from '../app/router';
import { PreviewArt } from './PreviewArt';
import { Icon } from './Icons';
import { useStore } from '../state/store';

export function PresetCard({ preset, compact = false }: { preset: PresetDefinition; compact?: boolean }) {
  const favorite = useStore((s) => s.favorites.includes(preset.id));
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const cat = CATEGORY_BY_ID[preset.category];
  return (
    <article className={`card${compact ? ' card-compact' : ''}`} style={{ ['--card-accent' as string]: cat.accent }}>
      <div className="card-art">
        <a href={hrefFor('experience', preset.id)} className="card-art-link" aria-label={`Open ${preset.name}`} tabIndex={-1}>
          <PreviewArt palette={preset.palette} motif={preset.motif} name={preset.name} className="card-svg" />
        </a>
        <span className="card-cat">{cat.short}</span>
        {preset.featured && <span className="card-featured"><Icon name="sparkle" size={12} /> Featured</span>}
        <button
          type="button"
          className={`card-fav${favorite ? ' is-on' : ''}`}
          aria-pressed={favorite}
          aria-label={favorite ? `Remove ${preset.name} from favorites` : `Add ${preset.name} to favorites`}
          onClick={() => toggleFavorite(preset.id)}
        >
          <Icon name="heart" size={16} />
        </button>
      </div>
      <div className="card-body">
        <h3 className="card-title"><a href={hrefFor('experience', preset.id)}>{preset.name}</a></h3>
        <p className="card-tagline">{preset.tagline}</p>
        {!compact && (
          <div className="card-foot">
            <ul className="hint-chips" aria-label="Gesture interactions">
              {preset.gestures.slice(0, 3).map((g) => <li key={g}>{g}</li>)}
              {preset.gestures.length > 3 && <li className="more">+{preset.gestures.length - 3}</li>}
            </ul>
            <a href={hrefFor('experience', preset.id)} className="card-enter" aria-label={`Enter ${preset.name}`}>
              <Icon name="arrow-right" size={16} />
            </a>
          </div>
        )}
      </div>
    </article>
  );
}
