import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Match, Team } from '../types';
import { competitionById } from '../config/competitions';
import { formatShortDate, formatTime } from '../lib/date';
import { clockLabel, isStale } from '../lib/matchStats';
import { IconBall, IconWarn } from './icons';
import { openMatch } from '../lib/matchStore';
import { initials } from '../lib/logos';
import { scorers } from '../lib/scorers';
import { goalText, needsDarkText } from '../lib/goal';
import { useGoal } from '../hooks/useGoal';

const openProps = (id: string) => ({
  role: 'button' as const,
  tabIndex: 0,
  onClick: () => openMatch(id),
  onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openMatch(id)),
});

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div class="segmented glass" role="tablist" aria-label={label} style={{ '--n': options.length, '--i': i }}>
      <span class="segmented-thumb" />
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="chips" role="tablist">
      {options.map((o) => (
        <button key={o.id} class="chip" role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Logo ESPN redimensionné côté ESPN (≈ 7 Ko au lieu de 60 Ko), à 3× la taille affichée pour les écrans Retina. */
export function sizedLogo(url: string, size: number): string {
  const m = /^https:\/\/a\.espncdn\.com(\/i\/.+\.png)$/.exec(url);
  if (!m) return url;
  const px = size <= 24 ? 72 : size <= 40 ? 128 : 220;
  return `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${px}&h=${px}`;
}

export function Crest({ team, size }: { team: Team; size: number }) {
  // 0 : logo redimensionné · 1 : logo d'origine · 2 : initiales
  const [attempt, setAttempt] = useState(0);
  const style = { '--s': `${size}px` };
  if (!team.logo || attempt >= 2) {
    // Pastille neutre avec les initiales (discrète à côté des vrais logos)
    return (
      <span class="crest crest-fallback" style={style} aria-hidden="true">
        {(team.short || initials(team.name)).slice(0, 4)}
      </span>
    );
  }
  const src = attempt === 0 ? sizedLogo(team.logo, size) : team.logo;
  return (
    <img
      key={src}
      class="crest"
      style={style}
      src={src}
      width={size}
      height={size}
      alt=""
      loading="eager"
      decoding="async"
      crossOrigin="anonymous"
      onError={() => setAttempt((n) => n + 1)}
      // Image « chargée » mais vide (réponse invalide) : on passe à la solution suivante
      onLoad={(e) => (e.currentTarget as HTMLImageElement).naturalWidth === 0 && setAttempt((n) => n + 1)}
    />
  );
}

const hex = (c: string | undefined, alpha = 'd9') => (c && /^[0-9a-f]{6}$/i.test(c) ? `#${c}${alpha}` : `rgba(255,255,255,.08)`);
/** Équipe battue : score le plus bas ; à égalité (tirs au but), celle qui perd la séance. */
const lost = (m: Match, side: 'home' | 'away'): boolean => {
  if (m.status !== 'finished' || m.homeScore == null || m.awayScore == null) return false;
  const [h, a] = m.homeScore === m.awayScore && m.shootout ? [m.shootout.home, m.shootout.away] : [m.homeScore, m.awayScore];
  return side === 'home' ? h < a : a < h;
};
const scoreOf = (m: Match) => (m.homeScore != null && m.awayScore != null ? ([m.homeScore, m.awayScore] as const) : null);



export function Section({ title, live = false, children }: { title: string; live?: boolean; children: ComponentChildren }) {
  return (
    <section class="section">
      <h2 class={`section-title${live ? ' is-live' : ''}`}>
        {live && <span class="live-dot" />}
        {title}
      </h2>
      <ul class="cards">{children}</ul>
    </section>
  );
}

export function Skeletons() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <section class="section">
        <div class="skeleton skeleton-title" />
        <ul class="cards">
          {[0, 1].map((i) => (
            <li class="card card-live" key={i}>
              <div class="skeleton skeleton-line tiny" />
              <div class="skeleton skeleton-line" />
              <div class="skeleton skeleton-line short" />
            </li>
          ))}
        </ul>
      </section>
      <section class="section">
        <div class="skeleton skeleton-title" />
        <ul class="cards">
          {[0, 1].map((i) => (
            <li class="card card-compact" key={i}>
              <div class="lines">
                <div class="skeleton skeleton-line" />
                <div class="skeleton skeleton-line short" />
              </div>
              <div class="skeleton skeleton-time" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function Empty({ title, text, action, onAction, error = false }: { title: string; text: string; action?: string; onAction?: () => void; error?: boolean }) {
  return (
    <div class="empty">
      <div class="empty-icon">{error ? <IconWarn /> : <IconBall />}</div>
      <h2>{title}</h2>
      <p>{text}</p>
      {action && (
        <button class="btn" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Accueil (refonte)

/** Logo de compétition sur une pastille claire (lisible en mode sombre) ; ballon générique sinon. */
/** Monogrammes des compétitions sans logo ESPN (rugby). */
const COMP_MARK: Record<string, [string, string]> = {
  top14: ['T14', '#0b2a5b'], rcc: ['CC', '#1d3f8f'], rchc: ['ChC', '#0f6a4e'],
  six: ['6N', '#14365f'], nations: ['NC', '#3a2a73'], tests: ['XV', '#1b3a6b'], rwc: ['CM', '#8a6a1f'],
};

export function CompLogo({ id, size = 22 }: { id: string; size?: number }) {
  const comp = competitionById(id);
  const [failed, setFailed] = useState(false);
  const mark = COMP_MARK[id];
  if ((!comp?.logo || failed) && mark) {
    return (
      <span class="comp-logo mark" style={{ '--s': `${size}px`, background: mark[1] }} aria-hidden="true">
        <b style={{ fontSize: `${Math.round(size * (mark[0].length > 2 ? 0.34 : 0.42))}px` }}>{mark[0]}</b>
      </span>
    );
  }
  return (
    <span class="comp-logo" style={{ '--s': `${size}px` }} aria-hidden="true">
      {comp?.logo && !failed ? <img src={sizedLogo(comp.logo, size)} alt="" crossOrigin="anonymous" onError={() => setFailed(true)} onLoad={(e) => (e.currentTarget as HTMLImageElement).naturalWidth === 0 && setFailed(true)} /> : <IconBall />}
    </span>
  );
}

/** Minute affichée → avancement du match (0 à 1). */
export function progressOf(m: Match, sport: 'football' | 'rugby'): number {
  if (m.status === 'finished') return 1;
  if (m.status !== 'live') return 0;
  const total = sport === 'rugby' ? 80 : 90;
  if (/MT|mi-temps|half/i.test(m.clock ?? '')) return 0.5;
  const n = Number(/(\d+)/.exec(m.clock ?? '')?.[1] ?? 0);
  return Math.max(0.02, Math.min(1, n / total));
}






/** Bloc d'une compétition sur l'écran Scores : le nom ouvre la fiche, le nombre de matchs replie ou déplie la liste. */
export function FoldGroup({ id, matches, folded, onFold, onOpen }: { id: string; matches: Match[]; folded: boolean; onFold: () => void; onOpen: () => void }) {
  const name = competitionById(id)?.name ?? id;
  const n = `${matches.length} match${matches.length > 1 ? 's' : ''}`;
  return (
    <section class={`section fold${folded ? ' folded' : ''}`}>
      <div class="fold-head">
        <button class="sc-group" onClick={folded ? onFold : onOpen} aria-label={folded ? `Afficher ${name}` : `Fiche de ${name}`}>
          <CompLogo id={id} size={20} />
          <span>{name}</span>
        </button>
        <button class="fold-btn" aria-expanded={!folded} aria-label={`${name}, ${n} : ${folded ? 'déplier' : 'replier'}`} onClick={onFold}>
          {n}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 9l7 7 7-7" />
          </svg>
        </button>
      </div>
      {!folded && (
        <ul class="live-list">
          {matches.map((m) => (
            <ScoreCard key={m.id} m={m} withComp={false} withDate={false} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ligne de match dans un bloc de compétition : statut à gauche, équipes, scores à droite. */
export function MatchRow({ m }: { m: Match }) {
  const s = scoreOf(m);
  const live = m.status === 'live';
  const done = m.status === 'finished';
  const stale = isStale(m);
  const st = live ? clockLabel(m) : done ? (m.shootout ? `T.a.b.` : m.extraTime ? 'Prol.' : 'Fin') : m.status === 'postponed' ? 'Rep.' : stale ? 'n.c.' : formatTime(m.kickoff).replace(' h 00', ' h');
  const hw = lost(m, 'away');
  const aw = lost(m, 'home');
  return (
    <li class="mrow" aria-label={`${m.home.name} contre ${m.away.name}, détail du match`} {...openProps(m.id)}>
      <span class={`mrow-st tnum${live ? ' live' : ''}`}>
        {st}
        {done && m.shootout && <small>{m.shootout.home}–{m.shootout.away}</small>}
      </span>
      <span class="mrow-teams">
        <span class={`mrow-team${aw ? ' dim' : hw ? ' win' : ''}`}>
          <Crest team={m.home} size={20} />
          <span class="team-name">{m.home.name}</span>
        </span>
        <span class={`mrow-team${hw ? ' dim' : aw ? ' win' : ''}`}>
          <Crest team={m.away} size={20} />
          <span class="team-name">{m.away.name}</span>
        </span>
      </span>
      {s && (live || done) ? (
        <span class={`mrow-score tnum${live ? ' live' : ''}`}>
          <span class={aw ? 'dim' : ''}>{s[0]}</span>
          <span class={hw ? 'dim' : ''}>{s[1]}</span>
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}

/** Bloc d'une compétition : en-tête (logo, nom, lien vers le classement) puis ses matchs. */
export function CompGroup({ id, matches, onOpen }: { id: string; matches: Match[]; onOpen: () => void }) {
  const comp = competitionById(id);
  return (
    <section class="cgroup">
      <button class="cgroup-head" onClick={onOpen}>
        <CompLogo id={id} />
        <span class="cgroup-name">{comp?.name ?? id}</span>
        <span class="cgroup-link">{id === 'amical' || comp?.oneOff ? 'Matchs' : comp?.cup ? 'Tableau' : 'Classement'}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
      <ul class="cgroup-list">
        {matches.map((m) => (
          <MatchRow key={m.id} m={m} />
        ))}
      </ul>
    </section>
  );
}



/** Le nom du buteur reste collé à sa première minute. */
const tie = (t: string) => t.replace(/^\D+/, (name) => name.replace(/ /g, '\u00a0'));

/** Chiffre du score : petite animation quand il change (pas à l'affichage). */
export function ScoreDigit({ value, class: cls = '' }: { value: number | undefined; class?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    const changed = prev.current != null && value != null && prev.current !== value;
    prev.current = value;
    if (!changed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.current?.animate?.([{ transform: 'translateY(45%)', opacity: 0 }, { transform: 'translateY(-6%)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [value]);
  return (
    <span ref={el} class={cls}>
      {value ?? ''}
    </span>
  );
}

/**
 * Carte de match « à la Apple Sports » : horizontale et compacte.
 * Écussons sur les bords, scores en grand près du centre, statut au milieu, buteurs en petit dessous.
 */
export function ScoreCard({ m, withComp = true, big, withDate, foot }: { m: Match; withComp?: boolean; big?: boolean; withDate?: boolean; foot?: string }) {
  const comp = competitionById(m.competitionId);
  const s = scoreOf(m);
  const sport = comp?.sport ?? 'football';
  const live = m.status === 'live';
  const done = m.status === 'finished';
  const started = (live || done) && s;
  const hs = started ? scorers(m.events ?? [], m.home.id, sport) : [];
  const as = started ? scorers(m.events ?? [], m.away.id, sport) : [];
  const lose = (side: 'home' | 'away') => lost(m, side);
  const p = progressOf(m, sport);
  const goal = useGoal(m);
  const goalClass = goal ? ` goal${needsDarkText(m[goal].color) ? ' on-light' : ''}` : '';
  // Grande carte pour le direct ; ligne compacte pour les matchs terminés ou à venir (plus de matchs à l'écran)
  const compact = !(big ?? live);
  const max = compact ? 10 : 13;
  const label = (t: Team) => {
    const n = t.name.length <= max ? t.name : t.mid && t.mid.length < t.name.length ? t.mid : t.name;
    // Carte compacte : « Le Havre AC » → « Le Havre » (suffixes de club inutiles)
    return compact && n.length > max ? n.replace(/\s+(AC|FC|CF|SC|AFC|SK|FK|BK|CD|UD)$/, '') : n;
  };
  /** Noms longs : deux lignes si possible, sinon un caractère plus petit (jamais « Stade T… »). */
  const fit = (n: string) => {
    const w = Math.max(...n.split(/[\s-]/).map((x) => x.length));
    return !compact || w <= 9 ? undefined : w <= 11 ? 'n-md' : 'n-sm';
  };
  const crest = compact ? 34 : 42;
  return (
    <li class={`sc${live ? ' is-live' : ''}${compact ? ' compact' : ''}${goalClass}`} style={{ ...(goal ? { '--goal': hex(m[goal].color, '') } : {}), '--t1': hex(m.home.color, 'ff'), '--t2': hex(m.away.color, 'ff') }} aria-label={`${m.home.name} contre ${m.away.name}, détail du match`} {...openProps(m.id)}>
      {goal && <span class="goal-light" aria-hidden="true" />}
      {withComp && (
        <div class="sc-top">
          <CompLogo id={m.competitionId} size={14} />
          <span>{comp?.name}</span>
        </div>
      )}
      <div class="sc-main">
        <div class={`sc-team${lose('home') ? ' lose' : ''}`}>
          <Crest team={m.home} size={crest} />
          <span class={fit(label(m.home))}>{label(m.home)}</span>
        </div>
        <ScoreDigit class={`sc-score tnum${lose('home') ? ' lose' : ''}${goal === 'home' ? ' scored' : ''}`} value={started ? s![0] : undefined} />
        <div class="sc-mid">
          {live ? (
            <span class="sc-live tnum">{clockLabel(m)}</span>
          ) : done ? (
            <>
              <span class="sc-status">{m.shootout ? 'T.a.b.' : 'Fin'}</span>
              {m.shootout ? <span class="sc-date tnum">{m.shootout.home}–{m.shootout.away}</span> : m.extraTime ? <span class="sc-date">Prol.</span> : null}
            </>
          ) : m.status === 'postponed' ? (
            <span class="sc-status">Reporté</span>
          ) : (
            <>
              <span class="sc-time tnum">{formatTime(m.kickoff).replace(' h ', ':').replace(' h', ':00')}</span>
              {(withDate ?? (!compact || new Date(m.kickoff).toDateString() !== new Date().toDateString())) && <span class="sc-date">{formatShortDate(m.kickoff)}</span>}
            </>
          )}
        </div>
        <ScoreDigit class={`sc-score tnum${lose('away') ? ' lose' : ''}${goal === 'away' ? ' scored' : ''}`} value={started ? s![1] : undefined} />
        <div class={`sc-team${lose('away') ? ' lose' : ''}`}>
          <Crest team={m.away} size={crest} />
          <span class={fit(label(m.away))}>{label(m.away)}</span>
        </div>
      </div>
      {!compact && foot && <p class="sc-foot">{foot}</p>}
      {!compact && (goal || hs.length > 0 || as.length > 0) && (
        <div class="sc-scorers">
          {goal && (
            <strong class="goal-text" role="status">
              {goalText(m, goal, sport)}
            </strong>
          )}
          <p>{hs.map(tie).join(' · ')}</p>
          <p>{as.map(tie).join(' · ')}</p>
        </div>
      )}
      {live && (
        <div class="sc-bar" aria-hidden="true">
          <span style={{ width: `${p * 100}%` }} />
        </div>
      )}
    </li>
  );
}
