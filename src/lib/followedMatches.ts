import { useEffect, useState } from 'preact/hooks';
import type { Match } from '../types';

/**
 * Matchs suivis à l'unité (sans suivre les équipes) : seuls leurs buts sont notifiés, sans son.
 * Stockés localement ; seul l'identifiant du match part au service d'alertes.
 * Un match est oublié 6 h après son coup d'envoi.
 */
const KEY = 'matches.v1';
const TTL = 6 * 3_600_000;

const fresh = (list: Match[]) => list.filter((m) => new Date(m.kickoff).getTime() + TTL > Date.now());

const read = (): Match[] => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? fresh(JSON.parse(raw) as Match[]) : [];
  } catch {
    return [];
  }
};

let state: Match[] = read();
const subs = new Set<() => void>();
const write = (next: Match[]) => {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* stockage indisponible : on garde l'état en mémoire */
  }
  subs.forEach((f) => f());
  window.dispatchEvent(new Event('favorites-changed')); // resynchronise les alertes
};

/** Identifiants des matchs suivis encore d'actualité. */
export const followedMatchIds = () => fresh(state).map((m) => m.id);

const snapshot = (m: Match): Match => ({ id: m.id, competitionId: m.competitionId, kickoff: m.kickoff, status: m.status, home: m.home, away: m.away });

export function useFollowedMatches() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  }, []);
  const list = fresh(state).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  return {
    matches: list,
    ids: new Set(list.map((m) => m.id)),
    toggle: (m: Match) => write(state.some((x) => x.id === m.id) ? state.filter((x) => x.id !== m.id) : [...fresh(state), snapshot(m)]),
  };
}
