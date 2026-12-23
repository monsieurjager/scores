import { useMemo, useState } from 'preact/hooks';
import type { FeedItem, FeedKind, Match, MatchEvent } from '../types';
import { pressure } from '../lib/feed';
import { readable } from '../lib/color';
import { Crest } from './ui';

export const BallSvg = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="#fff" />
    <path d="M12 7.6l3.4 2.5-1.3 4H9.9l-1.3-4z" fill="#07080b" />
  </svg>
);

const PATHS: Partial<Record<FeedKind, string>> = {
  save: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  miss: 'M5 19L19 5M10 5h9v9',
  block: 'M7 4v16M12 12h9M17 8l4 4-4 4',
  post: 'M4 20V5h16v15',
  corner: 'M6 21V4l11 4-11 4',
  offside: 'M5 21V4h13v8H5',
  sub: 'M7 4v14M3.5 14.5L7 18l3.5-3.5M17 20V6M13.5 9.5L17 6l3.5 3.5',
  injury: 'M12 5v14M5 12h14',
  added: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  penalty: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11.9v.2',
  penaltyMiss: 'M6 6l12 12M18 6L6 18',
};

function FeedIcon({ x }: { x: FeedItem }) {
  if (x.kind === 'goal' || (x.kind === 'shootout' && x.title.endsWith('réussi')))
    return (
      <span class="tl-goal small" aria-hidden="true">
        <BallSvg />
      </span>
    );
  if (x.kind === 'yellow' || x.kind === 'red') return <span class={`tl-ico ${x.kind}`} aria-hidden="true" />;
  if (x.kind === 'var') return <span class="fd-var" aria-hidden="true">VAR</span>;
  return (
    <span class="fd-ico" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d={PATHS[x.kind] ?? PATHS.penaltyMiss} />
      </svg>
    </span>
  );
}

function FeedRow({ x, m }: { x: FeedItem; m: Match }) {
  if (x.kind === 'phase')
    return (
      <li class="fd-phase">
        <span>
          {x.title}
          {x.score && <b class="tnum">{x.score}</b>}
        </span>
      </li>
    );
  const team = x.teamId === m.home.id ? m.home : x.teamId === m.away.id ? m.away : undefined;
  return (
    <li class={`fd-row${x.kind === 'goal' ? ' is-goal' : ''}${x.major ? '' : ' minor'}`}>
      <span class="fd-min tnum">{x.clock}</span>
      <FeedIcon x={x} />
      <div class="fd-text">
        <span class="fd-title">
          {x.title}
          {x.kind === 'goal' && x.score && <b class="tnum">{x.score}</b>}
        </span>
        {(x.player || x.detail) && (
          <span class="fd-detail">
            {x.player && <b>{x.player}</b>}
            {x.player && x.detail ? ' · ' : ''}
            {x.detail}
          </span>
        )}
      </div>
      {team && <Crest team={team} size={22} />}
    </li>
  );
}

/** Fil du match : temps forts d'abord, tout le détail en un geste. En direct, le plus récent en haut. */
export function MatchFeed({ m, feed }: { m: Match; feed: FeedItem[] }) {
  const [all, setAll] = useState(false);
  const live = m.status === 'live';
  const shown = feed.filter((x) => all || x.major);
  const list = live ? [...shown].reverse() : shown;
  return (
    <>
      <div class="seg-mini fd-seg" role="tablist" aria-label="Niveau de détail">
        <button role="tab" aria-selected={!all} onClick={() => setAll(false)}>
          Temps forts
        </button>
        <button role="tab" aria-selected={all} onClick={() => setAll(true)}>
          Tout
        </button>
      </div>
      <ul class="glass-panel fd">
        {list.map((x) => (
          <FeedRow key={x.id} x={x} m={m} />
        ))}
      </ul>
    </>
  );
}

/** Trois dernières actions, sur le résumé d'un match en direct. */
export function LatestActions({ m, feed, onMore }: { m: Match; feed: FeedItem[]; onMore: () => void }) {
  const list = feed.filter((x) => x.kind !== 'phase').slice(-3).reverse();
  if (!list.length) return null;
  return (
    <div class="glass-panel">
      <ul class="fd flat">
        {list.map((x) => (
          <FeedRow key={x.id} x={x} m={m} />
        ))}
      </ul>
      <button class="tl-more" onClick={onMore}>
        Tout le fil du match
      </button>
    </div>
  );
}

/**
 * Courbe de pression : une barre par minute, vers le haut pour l'équipe à domicile, vers le bas pour l'autre.
 * Buts et cartons rouges sur les bords. Glisser le doigt donne la minute et ce qui s'y est passé.
 */
export function PressureChart({ m, feed, events }: { m: Match; feed: FeedItem[]; events: MatchEvent[] }) {
  const live = m.status === 'live';
  const p = useMemo(() => pressure(feed, m.home.id, live), [feed, m.home.id, live]);
  const [cur, setCur] = useState<number | null>(null);
  if (!p) return null;
  const marks = [...feed.filter((x) => x.kind === 'goal' || x.kind === 'red')];
  // Le score arrive avant le fil : un but déjà connu y figure tout de suite
  const known = new Set(marks.map((x) => `${x.teamId}|${x.clock}`));
  const extra = events.filter((e) => (e.kind === 'goal' || e.kind === 'penalty' || e.kind === 'owngoal') && !known.has(`${e.teamId}|${e.clock}`));
  const goalsInFeed = marks.filter((x) => x.kind === 'goal').length;
  const total = (m.homeScore ?? 0) + (m.awayScore ?? 0);
  const all = [...marks.map((x) => ({ id: x.id, red: x.kind === 'red', home: x.teamId === m.home.id, x: p.at(x) })), ...(goalsInFeed < total ? extra.slice(goalsInFeed - total) : []).map((e) => ({ id: e.id, red: false, home: e.teamId === m.home.id, x: p.at(e) }))];
  const pct = (v: number) => (v / p.total) * 100;
  const move = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * p.total);
    setCur(i >= 0 && i < p.bins.length ? i : null);
  };
  const here = cur == null ? [] : feed.filter((x) => x.kind !== 'phase' && x.period <= 4 && Math.max(0, Math.ceil(p.at(x)) - 1) === cur);
  const top = here.find((x) => x.major) ?? here[0];
  const away = 100 - p.homeShare;
  const lead = p.homeShare === away ? undefined : p.homeShare > away ? m.home : m.away;
  const minuteAt = (i: number) => {
    const near = feed.filter((x) => x.period <= 4 && x.kind !== 'phase' && Math.max(0, Math.ceil(p.at(x)) - 1) === i)[0];
    if (near) return near.clock;
    const h = p.breaks.filter((b) => b <= i).length; // périodes déjà passées
    const start = [0, 45, 90, 105][h];
    const len = [45, 45, 15, 15][h];
    const into = i + 1 - (h ? p.breaks[h - 1] : 0);
    return into <= len ? `${start + into}'` : `${start + len}'+${Math.round(into - len)}`;
  };
  return (
    <div class="glass-panel pr" style={{ '--h': readable(m.home.color), '--a': readable(m.away.color) }}>
      <div class="pr-legend">
        <span>
          <i class="h" />
          {m.home.name}
        </span>
        <b class="tnum">{p.homeShare} %</b>
      </div>
      <div class="pr-plot" role="img" aria-label={lead ? `Pression : ${lead.name} domine, ${Math.max(p.homeShare, away)} % du total` : 'Pression partagée'} onPointerDown={move} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? move(e) : undefined)} onPointerLeave={() => setCur(null)} onPointerUp={(e) => e.pointerType !== 'mouse' && setTimeout(() => setCur(null), 1800)}>
        <span class="pr-base" />
        {p.breaks.map((b) => (
          <span key={b} class="pr-break" style={{ left: `${pct(b)}%` }} />
        ))}
        {p.bins.map((v, i) => (
          <span key={i} class={`pr-bar ${v >= 0 ? 'h' : 'a'}${cur === i ? ' on' : ''}`} style={{ left: `${pct(i)}%`, width: `${pct(1)}%`, height: `${Math.max(1, Math.abs(v) * 50 * 0.94)}%` }} />
        ))}
        {all.map((x) => (
          <span key={x.id} class={`pr-mark ${x.home ? 'h' : 'a'}`} style={{ left: `${Math.min(97.5, Math.max(2.5, pct(x.x - 0.5)))}%` }}>
            {x.red ? <span class="flow-card red" /> : <BallSvg size={16} />}
          </span>
        ))}
        {cur != null && <span class="pr-cur" style={{ left: `${pct(cur + 0.5)}%` }} />}
      </div>
      <div class="pr-axis tnum" aria-hidden="true">
        <span style={{ left: 0 }}>0'</span>
        {p.breaks.map((b, i) => (
          <span key={b} style={{ left: `${pct(b)}%` }} class="mid">
            {['MT', "90'", ''][i]}
          </span>
        ))}
        <span class="end">{p.breaks.length > 1 ? "120'" : "90'"}</span>
      </div>
      <div class="pr-legend">
        <span>
          <i class="a" />
          {m.away.name}
        </span>
        <b class="tnum">{away} %</b>
      </div>
      <p class="pr-note" role="status">
        {cur != null ? (
          <>
            <b class="tnum">{minuteAt(cur)}</b> {top ? [top.title, top.player].filter(Boolean).join(' · ') : 'Rien de notable'}
          </>
        ) : (
          "Calculée par Scores d'après les tirs et les corners"
        )}
      </p>
    </div>
  );
}
