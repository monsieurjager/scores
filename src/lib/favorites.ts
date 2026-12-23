import { useEffect, useState } from 'preact/hooks';
import type { Match, SportId, Team } from '../types';
import { competitionById } from '../config/competitions';
import { clubName } from '../config/clubNames';
import { playerTeamKeys } from './players';
import { followedMatchIds } from './followedMatches';

/** Équipe favorite, stockée localement (jamais envoyée sur le réseau). */
export interface Fav {
  key: string; // « football:160 » : les identifiants ESPN ne sont uniques que par sport
  id: string;
  sport: SportId;
  name: string;
  logo?: string;
  color?: string;
}

const KEY = 'favorites.v1';
export const favKey = (sport: SportId, id: string) => `${sport}:${id}`;
export const toFav = (sport: SportId, t: Team): Fav => ({ key: favKey(sport, t.id), id: t.id, sport, name: t.name, logo: t.logo, color: t.color });

const read = (): Fav[] => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Fav[]).map((f) => ({ ...f, name: clubName(f.sport, f.id, f.name) })) : [];
  } catch {
    return [];
  }
};

// Petit magasin partagé : l'écran Scores et l'écran Favoris restent synchronisés.
let state: Fav[] = read();
const subs = new Set<() => void>();
const write = (next: Fav[]) => {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* stockage indisponible : on garde l'état en mémoire */
  }
  subs.forEach((f) => f());
  window.dispatchEvent(new Event('favorites-changed'));
};

/** Équipes de départ, ajoutées une seule fois (le retrait par l'utilisateur reste définitif). */
const SEED_KEY = 'favorites.seed.v1';
const T = (s: string, i: string) => `https://a.espncdn.com/i/teamlogos/${s}/500/${i}.png`;
const SEED: Fav[] = [
  { key: 'football:160', id: '160', sport: 'football', name: 'Paris Saint-Germain', logo: T('soccer', '160'), color: '011F68' },
  { key: 'football:176', id: '176', sport: 'football', name: 'Marseille', logo: T('soccer', '176'), color: '1CA6E8' },
  { key: 'football:83', id: '83', sport: 'football', name: 'Barça', logo: T('soccer', '83'), color: '990000' },
  { key: 'football:478', id: '478', sport: 'football', name: 'France', logo: 'https://a.espncdn.com/i/teamlogos/countries/500/fra.png', color: '000080' },
  { key: 'rugby:25922', id: '25922', sport: 'rugby', name: 'Stade Toulousain', logo: T('rugby/teams', '25922'), color: 'C8102E' },
  { key: 'rugby:25916', id: '25916', sport: 'rugby', name: 'Castres Olympique', logo: T('rugby/teams', '25916'), color: '000066' },
];
try {
  if (!localStorage.getItem(SEED_KEY)) {
    localStorage.setItem(SEED_KEY, '1');
    write([...state, ...SEED.filter((f) => !state.some((x) => x.key === f.key))]);
  }
} catch {
  /* stockage indisponible */
}

export const getFavorites = () => state;
export const replaceFavorites = (list: Fav[]) => write(list);

export function useFavorites() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  }, []);
  return {
    favs: state,
    keys: new Set(state.map((f) => f.key)),
    toggle: (f: Fav) => write(state.some((x) => x.key === f.key) ? state.filter((x) => x.key !== f.key) : [...state, f]),
  };
}

/** Match d'une équipe favorite, ou de l'équipe d'un joueur suivi. */
export function isFavMatch(m: Match, keys: Set<string>): boolean {
  const c = competitionById(m.competitionId);
  if (!c) return false;
  if (followedMatchIds().includes(m.id)) return true;
  const pk = playerTeamKeys();
  const has = (id: string) => keys.has(favKey(c.sport, id)) || pk.has(favKey(c.sport, id));
  return has(m.home.id) || has(m.away.id);
}

/**
 * « Lumière de stade » : couleur de mon équipe qui joue ce jour-là.
 * En direct d'abord, puis la prochaine à jouer, sinon la dernière à avoir joué. Aucune : app neutre.
 */
export function lightOf(matches: Match[], keys: Set<string>): string | undefined {
  const rank = (m: Match) => (m.status === 'live' ? 0 : m.status === 'scheduled' ? 1 : 2);
  const mine = matches
    .flatMap((m) => {
      const sport = competitionById(m.competitionId)?.sport;
      const team = !sport || m.status === 'postponed' ? undefined : [m.home, m.away].find((t) => keys.has(favKey(sport, t.id)) && t.color);
      return team ? [{ m, color: team.color! }] : [];
    })
    .sort((a, b) => rank(a.m) - rank(b.m) || (rank(a.m) === 2 ? b.m.kickoff.localeCompare(a.m.kickoff) : a.m.kickoff.localeCompare(b.m.kickoff)));
  return mine[0]?.color;
}
