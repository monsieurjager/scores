import { useEffect, useRef, useState } from 'preact/hooks';
import type { Match, SportId, Team } from '../types';
import { competitionById } from '../config/competitions';
import { provider } from '../providers';
import { todayKey } from '../lib/date';
import { favKey, isFavMatch } from '../lib/favorites';
import { openMatch, publishMatches } from '../lib/matchStore';
import { outcome, readMemo, remember, toCheck, writeMemo } from '../lib/since';
import { Crest } from './ui';

interface Item {
  m: Match;
  sport: SportId;
  /** Mon équipe */
  side: 'home' | 'away';
}

/** Matchs de mes équipes terminés depuis la dernière visite (jours passés seulement). */
export function useSince(favKeys: Set<string>, ready: boolean) {
  const [items, setItems] = useState<Item[]>([]);
  const memo = useRef(readMemo());
  const doneFor = useRef('');
  const today = todayKey();
  useEffect(() => {
    if (!ready || doneFor.current === today) return;
    const days = toCheck(memo.current, today);
    if (!days.size) return;
    const ids = new Set(memo.current.watch.map((w) => w.id));
    const ctl = new AbortController();
    (async () => {
      const lists = await Promise.all([...days].map(([d, comps]) => provider.getMatches(d, ctl.signal, comps).catch(() => [] as Match[])));
      if (ctl.signal.aborted) return; // jour changé en route : on reprendra au retour sur aujourd'hui
      doneFor.current = today;
      const done = lists.flat().filter((m) => ids.has(m.id) && m.status === 'finished' && isFavMatch(m, favKeys));
      publishMatches(done);
      const out = done.map((m): Item => {
        const sport = competitionById(m.competitionId)!.sport;
        return { m, sport, side: favKeys.has(favKey(sport, m.away.id)) && !favKeys.has(favKey(sport, m.home.id)) ? 'away' : 'home' };
      });
      const shown = new Set(done.map((m) => m.id));
      memo.current = { ...memo.current, watch: memo.current.watch.map((w) => (shown.has(w.id) ? { ...w, shown: today } : w)) };
      writeMemo(memo.current);
      setItems(out.sort((a, b) => b.m.kickoff.localeCompare(a.m.kickoff)));
    })();
    return () => ctl.abort();
  }, [ready, today]);
  return {
    items,
    wantsProgramme: Date.now() - (memo.current.at ?? 0) > 24 * 3_600_000,
    note: (mine: Match[], programme: boolean) => {
      memo.current = { ...remember(memo.current, mine), at: programme ? Date.now() : memo.current.at };
      writeMemo(memo.current);
    },
    done: () => {
      const seen = new Set(items.map((x) => x.m.id));
      memo.current = { ...memo.current, watch: memo.current.watch.filter((w) => !seen.has(w.id)) };
      writeMemo(memo.current);
      setItems([]);
    },
  };
}

const RESULT = { W: 'victoire', D: 'nul', L: 'défaite' } as const;

/** Une ligne par match : mon équipe, le score (vert, gris ou rouge), l'adversaire. */
export function SinceCard({ items, onDone }: { items: Item[]; onDone: () => void }) {
  if (!items.length) return null;
  const name = (t: Team) => t.mid ?? t.name;
  return (
    <section class="section">
      <div class="snc-head">
        <h2 class="section-title">Depuis ta dernière visite</h2>
        <button class="snc-x" aria-label="Masquer" onClick={onDone}>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <ul class="snc">
        {items.map(({ m, side }) => {
          const { us, them, result, shootout } = outcome(m, side);
          const [a, b] = [name(m[side]), name(m[side === 'home' ? 'away' : 'home'])];
          return (
            <li class="snc-row" key={m.id} role="button" tabIndex={0} aria-label={`${a} ${us}–${them} ${b}, ${RESULT[result]}${shootout ? ' aux tirs au but' : ''}`} onClick={() => openMatch(m.id)} onKeyDown={(e) => e.key === 'Enter' && openMatch(m.id)}>
              <Crest team={m[side]} size={26} />
              <span class="snc-us">{a}</span>
              <span class={`snc-score tnum ${result}`}>
                {us}–{them}
              </span>
              <span class="snc-them">
                {b}
                {shootout && <small> t.a.b.</small>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
