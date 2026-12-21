import { useEffect, useRef } from 'preact/hooks';
import type { Bracket, BracketTie, SportId } from '../types';
import { favKey, useFavorites } from '../lib/favorites';
import { openMatch } from '../lib/matchStore';
import { Crest } from './ui';

function Tie({ t, mine }: { t: BracketTie; mine: boolean }) {
  const legs = t.legs.filter((m) => m.homeScore != null && m.awayScore != null);
  const target = t.legs[t.legs.length - 1];
  const side = (s: 'home' | 'away') => {
    const team = t[s];
    const agg = s === 'home' ? t.homeAgg : t.awayAgg;
    const cls = t.winner ? (t.winner === s ? ' win' : ' out') : '';
    return (
      <span class={`tie-team${cls}`}>
        <Crest team={team} size={20} />
        <span class="tie-name">{team.name}</span>
        <span class="tie-agg tnum">{agg ?? ''}</span>
      </span>
    );
  };
  return (
    <button class={`tie${mine ? ' mine' : ''}`} onClick={() => target && openMatch(target.id)} aria-label={`${t.home.name} contre ${t.away.name}`}>
      {side('home')}
      {side('away')}
      {(legs.length > 1 || t.note || t.legs.some((m) => m.status === 'live')) && (
        <span class="tie-legs">
          {t.legs.some((m) => m.status === 'live') && <span class="tie-live">En direct · </span>}
          {legs.length > 1 && legs.map((m, i) => `${i === 0 ? 'Aller' : 'Retour'} ${m.home.id === t.home.id ? `${m.homeScore}–${m.awayScore}` : `${m.awayScore}–${m.homeScore}`}`).join(' · ')}
          {t.note ? `${legs.length > 1 ? ' · ' : ''}${t.note}` : ''}
        </span>
      )}
      {legs.length === 0 && target && <span class="tie-legs">{new Date(target.kickoff).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' })}</span>}
    </button>
  );
}

/** Tableau de la phase finale : un tour par colonne, qui défile horizontalement. */
export function BracketView({ b, sport, cup = false }: { b: Bracket; sport: SportId; cup?: boolean }) {
  const { keys } = useFavorites();
  const mine = (t: BracketTie) => keys.has(favKey(sport, t.home.id)) || keys.has(favKey(sport, t.away.id));
  // Ouverture sur le tour en cours : le premier qui n'est pas terminé (sinon la finale)
  const box = useRef<HTMLDivElement>(null);
  const open = b.rounds.findIndex((r) => r.ties.some((t) => t.legs.some((m) => m.status !== 'finished')));
  const at = open < 0 ? b.rounds.length - 1 : open;
  useEffect(() => {
    const el = box.current;
    const col = el?.children[at] as HTMLElement | undefined;
    if (el && col) el.scrollLeft = col.offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
  }, [b, at]);
  return (
    <div>
      <p class="bracket-season">
        {/^\d{4}$/.test(b.season) ? `Édition ${b.season}` : `Saison ${b.season}`}
        {!cup && !b.current && !/^\d{4}$/.test(b.season) && ' · la phase finale de la saison en cours commence en février'}
      </p>
      <div class={`bracket${cup ? ' cup' : ''}`} role="list" ref={box}>
        {b.rounds.map((r) => (
          <section class="bracket-col" key={r.slug} role="listitem" aria-label={r.name}>
            <h3>{r.name}</h3>
            <div class="bracket-ties">
              {(cup ? [...r.ties].sort((x, y) => Number(mine(y)) - Number(mine(x))) : r.ties).map((t) => (
                <Tie key={`${t.home.id}-${t.away.id}-${t.legs[0]?.id}`} t={t} mine={mine(t)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
