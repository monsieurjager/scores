import { useEffect, useState } from 'preact/hooks';
import type { Match } from '../types';
import { provider } from '../providers';
import { enabledCompetitions } from '../lib/settings';
import { publishMatches } from '../lib/matchStore';
import { cachedUpcoming, storeUpcoming, upcomingFresh } from '../lib/dayCache';

/**
 * Prochains matchs : les derniers connus s'affichent tout de suite, puis une seule mise à jour (pas de rafraîchissement).
 * null : en chargement. En cas d'échec sans données connues : liste vide (les sections sont masquées).
 */
export function useUpcoming(enabled: boolean) {
  const [matches, setMatches] = useState<Match[] | null>(() => {
    const c = cachedUpcoming();
    if (c) publishMatches(c);
    return c;
  });
  useEffect(() => {
    if (!enabled) return;
    const sig = `v2:${enabledCompetitions().map((c) => c.id).join()}`;
    if (upcomingFresh(sig)) return;
    const ctl = new AbortController();
    provider.getUpcoming(ctl.signal).then(
      (m) => {
        publishMatches(m);
        if (!(m as { partial?: boolean }).partial) storeUpcoming(m, sig);
        setMatches(m);
      },
      () => !ctl.signal.aborted && setMatches((prev) => prev ?? []),
    );
    return () => ctl.abort();
  }, [enabled]);
  return matches;
}
