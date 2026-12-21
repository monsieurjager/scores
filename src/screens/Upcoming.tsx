import { useEffect, useState } from 'preact/hooks';
import type { Match } from '../types';
import { SPORTS } from '../config/competitions';
import { dayKeyOf, dayLong, todayKey } from '../lib/date';
import { useUpcoming } from '../hooks/useUpcoming';
import { useStored } from '../hooks/useStored';
import { isFavMatch, useFavorites } from '../lib/favorites';
import { isFranceMatch, isOtherNation, matchesFilter, type SportFilter } from '../lib/filters';
import { useSettings } from '../lib/settings';
import { Chips, CompGroup, Empty, Segmented, Skeletons } from '../components/ui';
import { pushSheet } from '../lib/matchStore';

type Kind = 'all' | 'mine' | 'france' | 'nations';

/** Onglet « À venir » : les prochains matchs, jour par jour (rien de tout ça sur l'écran du jour). */
export function Upcoming() {
  const all = useUpcoming(true);
  const [sport, setSport] = useStored<SportFilter>('upcoming.sport', 'all');
  const [kind, setKind] = useState<Kind>('all');
  const { keys: favKeys } = useFavorites();
  useSettings();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const today = todayKey();
  const keep = (m: Match) =>
    matchesFilter(m, sport, 'all') &&
    dayKeyOf(m.kickoff) > today && // les matchs du jour sont sur l'écran Scores
    (kind === 'all' || (kind === 'mine' ? isFavMatch(m, favKeys) : kind === 'france' ? isFranceMatch(m) : isOtherNation(m) || isFranceMatch(m)));
  const list = (all ?? []).filter(keep).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  const [shown, setShown] = useState(50);
  const days = new Map<string, Match[]>();
  for (const m of list.slice(0, shown)) {
    const k = dayKeyOf(m.kickoff);
    days.set(k, [...(days.get(k) ?? []), m]);
  }
  const kinds: { id: Kind; label: string }[] = [
    { id: 'all', label: 'Tous' },
    ...(favKeys.size ? [{ id: 'mine' as Kind, label: 'Mes équipes' }] : []),
    { id: 'france', label: sport === 'rugby' ? 'XV de France' : sport === 'football' ? 'Les Bleus' : 'France' },
    ...(sport !== 'rugby' ? [{ id: 'nations' as Kind, label: 'Sélections' }] : []),
  ];

  return (
    <>
      <div class={`status-shade${scrolled ? ' visible' : ''}`} aria-hidden="true" />
      <main class="screen screen-top">
        <div class="title-row">
          <div class="large-title">
            <h1>À venir</h1>
          </div>
        </div>
        <div class="filters">
          <Segmented<SportFilter> label="Sport" value={sport} onChange={setSport} options={[{ id: 'all', label: 'Tout' }, ...SPORTS.map((s) => ({ id: s.id as SportFilter, label: s.label }))]} />
          <Chips value={kind} options={kinds} onChange={(v) => setKind(v as Kind)} />
        </div>
        {all === null && <Skeletons />}
        {all !== null && list.length === 0 && <Empty title="Aucun match à venir" text={kind === 'mine' ? 'Aucun match programmé pour tes équipes favorites.' : 'Rien au programme pour ce filtre.'} />}
        {[...days].map(([k, ms]) => {
          // Dans chaque jour : un bloc par compétition (logo, nom, horaires)
          const byComp = new Map<string, Match[]>();
          for (const m of ms) byComp.set(m.competitionId, [...(byComp.get(m.competitionId) ?? []), m]);
          return (
            <section class="section" key={k}>
              <h2 class="day-title">
                {dayLong(k)}
                <small>
                  {ms.length} match{ms.length > 1 ? 's' : ''}
                </small>
              </h2>
              {[...byComp].map(([cid, list]) => (
                <CompGroup key={cid} id={cid} matches={list} onOpen={() => pushSheet({ type: 'comp', id: cid })} />
              ))}
            </section>
          );
        })}
        {list.length > shown && (
          <button class="tl-more solo" onClick={() => setShown(shown + 50)}>
            Afficher la suite
          </button>
        )}
      </main>
    </>
  );
}
