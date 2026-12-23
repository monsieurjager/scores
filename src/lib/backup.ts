// Code de sauvegarde : équipes, joueurs, compétitions et préférences, dans un texte à garder où l'on veut.
// Rien n'est envoyé : le code est créé et relu sur l'appareil.
import { getFavorites, replaceFavorites, type Fav } from './favorites';
import { getPlayers, replacePlayers, type FollowedPlayer } from './players';
import { getSettings, updateSettings, type AlertLevel, type Settings } from './settings';

const PREFIX = 'SCORES1.';
interface Data {
  f: Fav[];
  p: FollowedPlayer[];
  h: string[];
  r: Settings['refreshSec'];
  a: Omit<Settings['alerts'], 'enabled'>;
}

const enc = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function makeCode(): string {
  const st = getSettings();
  const { enabled: _, ...a } = st.alerts;
  const data: Data = { f: getFavorites(), p: getPlayers(), h: st.hiddenComps, r: st.refreshSec, a };
  return PREFIX + enc(JSON.stringify(data));
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === 'string';
const sport = (x: unknown) => x === 'football' || x === 'rugby';
const logoOk = (x: unknown) => x === undefined || (str(x) && x.startsWith('https://a.espncdn.com/'));

/** Relit un code collé (espaces et retours à la ligne tolérés). null : code illisible ou abîmé. */
export function readCode(text: string): Data | null {
  const s = text.replace(/\s+/g, '');
  if (!s.startsWith(PREFIX)) return null;
  try {
    const d: unknown = JSON.parse(dec(s.slice(PREFIX.length)));
    if (!isObj(d) || !Array.isArray(d.f) || !Array.isArray(d.p) || !Array.isArray(d.h) || !isObj(d.a)) return null;
    const favOk = (x: unknown) => isObj(x) && str(x.key) && str(x.id) && str(x.name) && sport(x.sport) && logoOk(x.logo);
    const playerOk = (x: unknown) => isObj(x) && str(x.key) && str(x.id) && str(x.name) && sport(x.sport) && isObj(x.team) && str(x.team.id) && str(x.team.name) && logoOk(x.team.logo);
    if (!d.f.every(favOk) || !d.p.every(playerOk) || !d.h.every(str)) return null;
    return d as unknown as Data;
  } catch {
    return null;
  }
}

/** Remplace équipes, joueurs et réglages. Les alertes gardent leur état : iOS demande une autorisation par appareil. */
export function restore(d: Data) {
  const cur = getSettings().alerts;
  const LEVELS = new Set<AlertLevel>(['all', 'goals', 'final', 'none']);
  const flags = Object.fromEntries(Object.entries(d.a).filter(([k, v]) => k in cur && k !== 'teams' && k !== 'enabled' && typeof v === 'boolean'));
  const teams = Object.fromEntries(Object.entries(isObj(d.a.teams) ? d.a.teams : {}).filter(([, v]) => LEVELS.has(v as AlertLevel))) as Record<string, AlertLevel>;
  updateSettings({ hiddenComps: d.h, refreshSec: [5, 10, 30, 60].includes(d.r) ? d.r : getSettings().refreshSec, alerts: { ...cur, ...flags, teams } });
  replacePlayers(d.p);
  replaceFavorites(d.f);
}
