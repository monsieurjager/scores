import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Match } from '../types';
import { provider } from '../providers';
import { addDays, todayKey } from '../lib/date';
import { publishMatches } from '../lib/matchStore';
import { cachedDay, storeDay } from '../lib/dayCache';
import { useSettings } from '../lib/settings';

export type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; matches: Match[] };

// Intervalle choisi dans les réglages (5 s par défaut : ESPN garde ses réponses 1 à 9 s, descendre plus bas ne servirait à rien).

/** Jour à rafraîchir : aujourd'hui, et la veille tant qu'un match commencé avant minuit n'est pas fini. */
const isCurrent = (dayKey: string) => dayKey === todayKey() || dayKey === addDays(todayKey(), -1);

/** Compétitions qui ont besoin d'être rafraîchies : match en cours, ou coup d'envoi dépassé. */
function activeCompetitions(matches: Match[]): string[] {
  const now = Date.now();
  const ids = new Set<string>();
  for (const m of matches) {
    const k = new Date(m.kickoff).getTime();
    // Au-delà de 6 h, un match resté « en cours » ou jamais commencé ne bougera plus : inutile d'insister
    if ((m.status === 'live' || (m.status === 'scheduled' && k <= now + 60_000)) && now - k < 6 * 3_600_000) ids.add(m.competitionId);
  }
  return [...ids];
}

/**
 * Charge les matchs d'un jour. Tant qu'un match est en cours, rafraîchit toutes les 5 s
 * uniquement les compétitions concernées. Sinon : aucun appel, sauf un minuteur au prochain coup d'envoi.
 */
export function useMatches(dayKey: string) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const { refreshSec } = useSettings();
  const abort = useRef<AbortController | undefined>(undefined);
  const retries = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(
    async (silent: boolean, only?: string[]) => {
      abort.current?.abort();
      const ctl = (abort.current = new AbortController());
      if (!silent) {
        // Affichage instantané des dernières données connues, puis mise à jour en arrière-plan.
        const cached = only ? null : cachedDay(dayKey);
        if (cached) {
          publishMatches(cached);
          setState({ status: 'ready', matches: cached });
          silent = true;
        } else setState({ status: 'loading' });
      }
      // Rien en mémoire : on montre les matchs au fur et à mesure que les championnats répondent
      const progressive = !only && !silent;
      try {
        const fresh = await provider.getMatches(dayKey, ctl.signal, only, progressive ? (soFar) => !ctl.signal.aborted && setState({ status: 'ready', matches: soFar }) : undefined);
        if (ctl.signal.aborted) return;
        // Journée incomplète (des championnats n'ont pas répondu) : affichée, mais pas mémorisée, et réessayée
        const partial = !only && (fresh as Match[] & { partial?: boolean }).partial === true;
        publishMatches(fresh);
        setState((prev) => {
          const matches = !only || prev.status !== 'ready' ? fresh : [...prev.matches.filter((m) => !only.includes(m.competitionId)), ...fresh].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
          if (!partial) storeDay(dayKey, matches);
          return { status: 'ready', matches };
        });
        clearTimeout(retryTimer.current);
        if (partial && retries.current < 3) {
          retries.current++;
          retryTimer.current = setTimeout(() => load(true), 4000 * retries.current);
        } else if (!partial) retries.current = 0;
      } catch {
        if (ctl.signal.aborted) return;
        // un échec de rafraîchissement silencieux garde les données affichées
        setState((s) => (silent && s.status === 'ready' ? s : { status: 'error' }));
      }
    },
    [dayKey],
  );

  useEffect(() => {
    retries.current = 0;
    load(false);
    return () => {
      abort.current?.abort();
      clearTimeout(retryTimer.current);
    };
  }, [load]);

  useEffect(() => {
    if (state.status !== 'ready' || !isCurrent(dayKey)) return;
    const active = activeCompetitions(state.matches);
    if (active.length > 0) {
      const id = setInterval(() => document.visibilityState === 'visible' && load(true, active), refreshSec * 1000);
      return () => clearInterval(id);
    }
    const next = state.matches
      .filter((m) => m.status === 'scheduled')
      .map((m) => new Date(m.kickoff).getTime())
      .filter((k) => k > Date.now())
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const id = setTimeout(() => load(true), Math.min(next - Date.now() - 60_000, 2 ** 31 - 1) + 1000);
    return () => clearTimeout(id);
  }, [state, dayKey, load, refreshSec]);

  // Retour au premier plan : mise à jour immédiate si un match est en cours
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible' || state.status !== 'ready' || !isCurrent(dayKey)) return;
      const active = activeCompetitions(state.matches);
      if (active.length > 0) load(true, active);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state, dayKey, load]);

  return { state, retry: () => load(false), refresh: () => load(true) };
}
