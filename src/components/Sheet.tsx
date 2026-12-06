import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { IconChevron } from './icons';

/**
 * Cadre commun des feuilles plein écran.
 * - Classique : titre + bouton Retour/Fermer en haut.
 * - Immersive (match, équipe, compétition, joueur) : le contenu monte jusqu'en haut de l'écran,
 *   sous des boutons ronds en verre ; une fine barre floutée apparaît quand on fait défiler.
 */
export function Sheet({
  title,
  onTitle,
  label,
  canGoBack,
  onBack,
  children,
  immersive = false,
  center,
  right,
}: {
  title: string;
  onTitle?: () => void;
  label: string;
  canGoBack: boolean;
  onBack: () => void;
  children: ComponentChildren;
  immersive?: boolean;
  center?: ComponentChildren;
  right?: ComponentChildren;
}) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [onBack]);

  if (immersive)
    return (
      <div class="sheet immersive" role="dialog" aria-modal="true" aria-label={label}>
        <div class={`sheet-float${scrolled ? ' solid' : ''}`}>
          <button class="glass-circle" onClick={onBack} aria-label={canGoBack ? 'Retour' : 'Fermer'}>
            {canGoBack ? (
              <IconChevron dir="left" />
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            )}
          </button>
          <div class="sheet-float-center">{center}</div>
          <div class="sheet-float-right">{right}</div>
        </div>
        <div class="sheet-body" onScroll={(e) => setScrolled((e.currentTarget as HTMLElement).scrollTop > 40)}>
          {children}
        </div>
      </div>
    );

  return (
    <div class="sheet" role="dialog" aria-modal="true" aria-label={label}>
      <div class="sheet-head">
        {onTitle ? (
          <button class="sheet-title link" onClick={onTitle}>
            {title} <IconChevron dir="right" />
          </button>
        ) : (
          <h2 class="sheet-title">{title}</h2>
        )}
        <button class="pill-btn glass" onClick={onBack}>
          {canGoBack ? 'Retour' : 'Fermer'}
        </button>
      </div>
      <div class="sheet-body">{children}</div>
    </div>
  );
}
