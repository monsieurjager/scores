import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Match } from '../types';
import { COMPETITIONS, SPORTS, isNational } from '../config/competitions';
import { addDays, dayKeyOf, todayKey } from '../lib/date';
import { cachedDay } from '../lib/dayCache';
import { DayStrip } from '../components/DayStrip';
import { isStale } from '../lib/matchStats';
import { useMatches } from '../hooks/useMatches';
import { useUpcoming } from '../hooks/useUpcoming';
import { usePlayers } from '../lib/players';
import { useStored } from '../hooks/useStored';
import { isFavMatch, lightOf, useFavorites } from '../lib/favorites';
import { effectiveComp, foldedByDefault, matchesFilter, type SportFilter } from '../lib/filters';
import { enabledCompetitions, useSettings } from '../lib/settings';
import { useOnline } from '../hooks/useOnline';
import { Chips, Empty, FoldGroup, ScoreCard, Section, Segmented, Skeletons } from '../components/ui';
import { SinceCard, useSince } from '../components/SinceCard';
import { StakeCard } from '../components/StakeCard';
import { pushSheet } from '../lib/matchStore';
import { useGestures } from '../hooks/useGestures';
import { IconCalendar, IconSearch } from '../components/icons';


/** `?day=2026-11-07` ouvre directement ce jour (pratique pour tester). */
let dayParamUsed = false;
const initialDay = () => {
  const d = new URLSearchParams(location.search).get('day');
  if (dayParamUsed || !d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    // Passé minuit, un match de la veille encore en cours : on reste sur la veille
    const eve = addDays(todayKey(), -1);
    const recent = (m: Match) => Date.now() - Date.parse(m.kickoff) < 3.5 * 3_600_000;
    return cachedDay(eve)?.some((m) => recent(m) && Date.parse(m.kickoff) < Date.now() && (m.status === 'live' || m.status === 'scheduled')) ? eve : todayKey();
  }
  dayParamUsed = true;
  return d;
};

/** Forme des cartes (comparaison) : ?forme=1 (direct en cartes horizontales) | 2 (tous les matchs). */

export function Today({ onUpcoming }: { onUpcoming: () => void }) {
  const [dayKey, setDayKey] = useState(initialDay);
  const [sport, setSport] = useStored<SportFilter>('filter.sport', 'all');
  const [comp, setComp] = useStored<string>('filter.comp', 'all');
  const [scrolled, setScrolled] = useState(false);
  const { state, retry, refresh } = useMatches(dayKey);
  const { keys: favKeys } = useFavorites();
  useSettings();
  const online = useOnline();
  const dateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 110);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Pastilles : championnats de clubs, puis « Les Bleus » / « XV de France » (la France seule) et « Sélections » (foot : toutes les nations suivies)
  const enabled = enabledCompetitions();
  const sportComps = enabled.filter((c) => sport === 'all' || c.sport === sport);
  const clubComps = sportComps.filter((c) => !isNational(c));
  const hasNational = sportComps.some(isNational);
  const compOptions = [
    { id: 'all', label: 'Toutes' },
    ...clubComps.map((c) => ({ id: c.id, label: c.name })),
    ...(hasNational ? [{ id: 'bleus', label: sport === 'rugby' ? 'XV de France' : 'Les Bleus' }] : []),
    ...(hasNational && sport === 'football' ? [{ id: 'selections', label: 'Sélections' }] : []),
  ];
  const isToday = dayKey === todayKey();
  const showChips = sport !== 'all';
  // La compétition choisie ne s'applique que si les pastilles sont visibles (filtre Foot ou Rugby).
  const activeComp = effectiveComp(sport, comp, compOptions.map((o) => o.id));
  const filter = (m: Match) => matchesFilter(m, sport, activeComp);
  const visible: Match[] = useMemo(() => (state.status === 'ready' ? state.matches.filter(filter) : []), [state, sport, activeComp]);
  // Lumière de stade : la page prend la couleur de mon équipe du jour (tous sports, quel que soit le filtre)
  const light = state.status === 'ready' ? lightOf(state.matches, favKeys) : undefined;
  useEffect(() => {
    if (state.status !== 'ready') return; // pendant le chargement, on garde la lumière en place (pas de clignotement)
    const root = document.documentElement;
    root.toggleAttribute('data-light', !!light);
    if (light) root.style.setProperty('--light', `#${light}`);
  }, [light, state.status]);
  // Jour sans match : renvoi vers l'onglet « À venir » (les matchs des autres jours n'ont rien à faire ici).
  const emptyDay = state.status === 'ready' && visible.length === 0;
  // En direct : carrousel (mes équipes d'abord). Puis mes équipes, puis un bloc par compétition.
  const isLive = (m: Match) => m.status === 'live';
  const liveAll = visible.filter(isLive).sort((a, b) => Number(isFavMatch(b, favKeys)) - Number(isFavMatch(a, favKeys)));
  const favMatches = visible.filter((m) => !isLive(m) && isFavMatch(m, favKeys)).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  // Au-delà de deux matchs, une seule grande carte : le prochain à jouer, sinon le dernier terminé
  const lead = favMatches.find((m) => m.status === 'scheduled') ?? favMatches[favMatches.length - 1];
  const groups = COMPETITIONS.map((c) => ({ id: c.id, matches: visible.filter((m) => !isLive(m) && !isFavMatch(m, favKeys) && m.competitionId === c.id).sort((a, b) => a.kickoff.localeCompare(b.kickoff)) })).filter((g) => g.matches.length > 0);
  // Compétitions repliées ou dépliées à la main (choix gardé par compétition)
  const [folds, setFolds] = useStored<Record<string, boolean>>('folds.v1', {});
  const isFolded = (id: string) => activeComp === 'all' && (folds[id] ?? foldedByDefault(id, visible.length));
  // Aucune de mes équipes aujourd'hui : leur prochain match prend la place, en tête
  const { players } = usePlayers();
  const wantNext = isToday && state.status === 'ready' && favKeys.size + players.length > 0 && !visible.some((m) => isFavMatch(m, favKeys));
  const since = useSince(favKeys, isToday && state.status === 'ready');
  const upcoming = useUpcoming(wantNext || since.wantsProgramme);
  // Mes matchs connus : retenus, pour dire à la prochaine visite ce qu'ils ont donné
  useEffect(() => since.note([...(state.status === 'ready' ? state.matches : []), ...(upcoming ?? [])].filter((m) => isFavMatch(m, favKeys)), !!upcoming), [state, upcoming]);
  const nextMatch = wantNext ? upcoming?.find((m) => dayKeyOf(m.kickoff) > dayKey && isFavMatch(m, favKeys) && filter(m)) : undefined;
  const [slide, setSlide] = useState<'' | 'next' | 'prev'>('');
  const go = (n: number) => {
    setSlide(n > 0 ? 'next' : 'prev');
    setDayKey(addDays(dayKey, n));
  };
  const pick = (d: string) => {
    if (d === dayKey) return;
    setSlide(d > dayKey ? 'next' : 'prev');
    setDayKey(d);
  };
  // Balayer à gauche / à droite : jour suivant / précédent. Tirer vers le bas en haut de page : rafraîchir.
  const { pull, refreshing, handlers } = useGestures({ onSwipe: (dir) => go(dir === 'left' ? 1 : -1), onRefresh: refresh });

  return (
    <>
      <div class={`status-shade${scrolled ? ' visible' : ''}`} aria-hidden="true" />
      <main class="screen screen-top" {...handlers}>
        <div class={`ptr${refreshing ? ' busy' : ''}`} style={{ height: `${refreshing ? 48 : pull}px`, opacity: refreshing ? 1 : Math.min(pull / 60, 1) }} aria-hidden={!refreshing}>
          <span class="ptr-spin" style={{ transform: `rotate(${pull * 4}deg)` }} />
        </div>
        <div class="title-row">
          <div class="large-title">
            <h1>Scores</h1>
          </div>
          <button class="glass icon-btn round" aria-label="Rechercher une équipe ou une compétition" onClick={() => pushSheet({ type: 'search' })}>
            <IconSearch />
          </button>
          <label class="glass icon-btn round" aria-label="Choisir une date">
            <IconCalendar />
            <input
              ref={dateInput}
              type="date"
              value={dayKey}
              onChange={(e) => {
                const v = (e.target as HTMLInputElement).value;
                if (v) pick(dayKeyOf(`${v}T12:00:00Z`));
              }}
            />
          </label>
        </div>
        {!online && <span class="offline-pill">Hors ligne · dernières données enregistrées</span>}
        <DayStrip value={dayKey} onChange={pick} stuck={scrolled} />

        <div class="filters">
          <div class="filters-row">
          <Segmented<SportFilter> label="Sport" value={sport} onChange={(v) => { setSport(v); setComp('all'); }} options={[{ id: 'all', label: 'Tout' }, ...SPORTS.map((s) => ({ id: s.id as SportFilter, label: s.label }))]} />
            {liveAll.length > 0 && (
              <span class="live-count">
                <span class="live-dot" />
                {liveAll.length} en direct
              </span>
            )}
          </div>
          {showChips && <Chips value={activeComp} options={compOptions} onChange={setComp} />}
          {showChips && COMPETITIONS.some((c) => c.id === activeComp) && (
            <button class="comp-link" onClick={() => pushSheet({ type: 'comp', id: activeComp })}>
              {COMPETITIONS.find((c) => c.id === activeComp)!.cup ? 'Tableau et matchs' : 'Classement et journée'} · {COMPETITIONS.find((c) => c.id === activeComp)!.name} ›
            </button>
          )}
        </div>

        <div key={dayKey + sport + activeComp + state.status} class={`fade-in${slide ? ` slide-${slide}` : ''}`}>
          {state.status === 'loading' && <Skeletons />}
          {state.status === 'error' && <Empty error title="Impossible de charger les scores" text="Vérifie ta connexion, puis réessaie." action="Réessayer" onAction={retry} />}
          {emptyDay && (
            <Empty
              title="Aucun match ce jour"
              text={sport === 'all' && activeComp === 'all' ? 'Rien au programme de tes compétitions.' : 'Rien au programme pour ce filtre.'}
              action="Voir les matchs à venir"
              onAction={onUpcoming}
            />
          )}
          {isToday && activeComp === 'all' && since.items.length > 0 && <SinceCard items={since.items.filter((x) => sport === 'all' || x.sport === sport)} onDone={since.done} />}
          {liveAll.length > 0 && (
            <section class="section">
              <h2 class="section-title is-live">
                <span class="live-dot" />
                En direct
              </h2>
              <ul class="live-list">
                {liveAll.map((m) => (
                  <ScoreCard key={m.id} m={m} />
                ))}
              </ul>
            </section>
          )}
          {nextMatch && (
            <Section title="Prochain match">
              <StakeCard m={nextMatch} withDate />
            </Section>
          )}
          {favMatches.length > 0 && (
            <Section title="Mes équipes">
              {favMatches.map((m) => (
                favMatches.length <= 2 || m === lead ? <StakeCard key={m.id} m={m} withDate={false} /> : <ScoreCard key={m.id} m={m} withDate={false} big={false} />
              ))}
            </Section>
          )}
          {groups.map((g) => (
            <FoldGroup key={g.id} id={g.id} matches={g.matches} folded={isFolded(g.id)} onFold={() => setFolds({ ...folds, [g.id]: !isFolded(g.id) })} onOpen={() => pushSheet({ type: 'comp', id: g.id })} />
          ))}
        </div>
      </main>
    </>
  );
}
