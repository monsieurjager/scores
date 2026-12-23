import { completeTable, resultsOf, type TeamResult } from '../lib/rugbyTable';
import { toFeed, type EspnComment } from '../lib/feed';
import type { Bracket, BracketTie, Competition, CompetitionView, Leaders, Leader, RosterPlayer, EventKind, FormResult, HeadToHead, Lineup, LineupPlayer, Match, MatchEvent, MatchProvider, MatchSummary, SummaryStat, MatchStatus, StandingRow, StandingsTable, Team, TeamEntry, SportId } from '../types';
import teamsData from '../data/teams.json';
import { COMPETITIONS } from '../config/competitions';
import { rate, roleOf, type PlayerStats } from '../lib/ratings';
import { fixLogo, initials } from '../lib/logos';
import { frenchName } from '../config/teamNames';
import { clubColor, clubName, clubShort } from '../config/clubNames';
import topClubs from '../data/topClubs.json';
import { getFavorites, isFavMatch } from '../lib/favorites';
import { enabledCompetitions } from '../lib/settings';
import { knownRestDay, rememberCalendar } from '../lib/calendar';
import { addDays, dayKeyOf, todayKey } from '../lib/date';
import { rugbyMinute } from '../lib/rugbyClock';

/**
 * Adaptateur ESPN (API publique non officielle, sans clé).
 * Tout ce qui est propre au format ESPN reste dans ce fichier.
 */
const BASE = 'https://site.api.espn.com/apis/site/v2/sports';

interface EspnTeam {
  id: string;
  displayName: string;
  shortDisplayName?: string;
  abbreviation?: string;
  logo?: string;
  logos?: { href: string }[];
  color?: string;
  alternateColor?: string;
}
interface EspnCompetitor {
  homeAway: 'home' | 'away';
  score?: string;
  shootoutScore?: number;
  team: EspnTeam;
}
interface EspnDetail {
  type: { id?: string; text: string };
  clock?: { value?: number; displayValue?: string };
  team?: { id: string };
  scoringPlay?: boolean;
  yellowCard?: boolean;
  redCard?: boolean;
  penaltyKick?: boolean;
  shootout?: boolean;
  ownGoal?: boolean;
  athletesInvolved?: { displayName?: string; shortName?: string; fullName?: string }[];
}
export interface EspnEvent {
  id: string;
  date: string;
  season?: { year?: number; slug?: string };
  status: { clock?: number; period?: number; displayClock?: string; type: { name: string; state: 'pre' | 'in' | 'post' } };
  competitions: { competitors: EspnCompetitor[]; details?: EspnDetail[] }[];
}

const toTeam = (t: EspnTeam, national: boolean, sport: 'football' | 'rugby' = 'football'): Team => {
  const base = t.displayName.length > 20 && t.shortDisplayName ? t.shortDisplayName : t.displayName;
  // Coupes : adversaire pas encore connu (« Quarterfinal 1 Winner »)
  const long = national ? frenchName(base) : /\b(winner|tbd)\b/i.test(base) ? 'À déterminer' : clubName(sport, String(t.id), base);
  // Un écusson noir disparaît sur le verre sombre : on préfère la couleur alternative.
  // Quasi-noir (aucune composante vive) : invisible sur fond sombre. #0000CC (bleu France) est gardé.
  const dark = (hex?: string) => {
    if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return true;
    return Math.max(...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))) < 48;
  };
  const logo = fixLogo(sport, String(t.id), t.logo ?? t.logos?.[0]?.href, national);
  // Blanc ou gris clair (OM, Real) : aucune teinte, l'autre couleur dit mieux le club. Sans logo : ESPN met un rouge par défaut.
  const pale = (hex?: string) => !!hex && Math.min(...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))) > 190;
  const usable = [t.color, t.alternateColor].filter((c) => !dark(c));
  const color = (national ? undefined : clubColor(sport, String(t.id))) ?? (logo || national ? usable.find((c) => !pale(c)) ?? usable[0] : undefined);
  // Abréviation ESPN fausse quand le logo l'est (Perpignan « USA ») : initiales du nom à la place
  const short = logo || national ? t.abbreviation ?? long.slice(0, 3).toUpperCase() : initials(long);
  const mid = national ? undefined : clubShort(sport, String(t.id)) ?? (t.shortDisplayName && t.shortDisplayName.length < long.length ? t.shortDisplayName : undefined);
  return { id: t.id, name: long, short, logo, color, ...(mid ? { mid } : {}) };
};

function toStatus(e: EspnEvent): MatchStatus {
  const n = e.status.type.name;
  if (/POSTPONED|CANCEL|ABANDON|SUSPEND|DELAYED/.test(n)) return e.status.type.state === 'in' ? 'live' : 'postponed';
  return e.status.type.state === 'in' ? 'live' : e.status.type.state === 'post' ? 'finished' : 'scheduled';
}

function toClock(e: EspnEvent): string | undefined {
  const n = e.status.type.name;
  if (n === 'STATUS_HALFTIME') return 'MT';
  if (n === 'STATUS_END_PERIOD' || n === 'STATUS_END_OF_REGULATION') return 'Pause';
  if (/SHOOTOUT/.test(n)) return 'T.a.b.';
  const c = e.status.displayClock?.replace("'+", '+');
  return c && c !== "0'" ? c : 'En cours';
}

const RUGBY_KINDS: Record<string, [EventKind, number]> = {
  try: ['try', 5],
  conversion: ['conversion', 2],
  'penalty goal': ['penaltygoal', 3],
  'drop goal': ['dropgoal', 3],
  'penalty try': ['penaltytry', 7],
  'yellow card': ['yellow', 0],
  'red card': ['red', 0],
};

/** Buts / essais et cartons, dans l'ordre du match. ESPN crédite déjà l'équipe bénéficiaire (même pour un but contre son camp). */
export function toEvents(details: EspnDetail[] | undefined, sport: Competition['sport']): MatchEvent[] {
  const out: MatchEvent[] = [];
  (details ?? []).forEach((d, i) => {
    if (d.shootout) return; // tirs au but : pas des buts
    let kind: EventKind | null = null;
    let points = 0;
    if (sport === 'rugby') {
      const k = RUGBY_KINDS[d.type.text.toLowerCase()];
      if (k) [kind, points] = k;
    } else if (d.scoringPlay) {
      kind = d.ownGoal ? 'owngoal' : d.penaltyKick ? 'penalty' : 'goal';
      points = 1;
    } else if (d.yellowCard) kind = 'yellow';
    else if (d.redCard) kind = 'red';
    if (!kind || !d.team) return;
    const a = d.athletesInvolved?.[0];
    out.push({ id: `${i}`, kind, clock: d.clock?.displayValue?.replace("'+", '+') ?? '', seconds: d.clock?.value ?? 0, teamId: d.team.id, player: a?.shortName ?? a?.displayName ?? a?.fullName, points });
  });
  return out.sort((x, y) => x.seconds - y.seconds);
}

export function normalize(e: EspnEvent, comp: Competition): Match | null {
  const c = e.competitions?.[0];
  const home = c?.competitors.find((x) => x.homeAway === 'home');
  const away = c?.competitors.find((x) => x.homeAway === 'away');
  if (!home || !away) return null;
  if (comp.onlyTeams && !comp.onlyTeams.some((t) => t === home.team.abbreviation || t === away.team.abbreviation)) return null;
  if (comp.onlyTeamIds && !comp.onlyTeamIds.includes(String(home.team.id)) && !comp.onlyTeamIds.includes(String(away.team.id))) return null;
  const status = toStatus(e);
  const hasScore = status === 'live' || status === 'finished';
  const num = (s?: string) => (hasScore && s != null && s !== '' ? Number(s) : undefined);
  const events = toEvents(c.details, comp.sport);
  const so = (x: EspnCompetitor) => (typeof x.shootoutScore === 'number' ? x.shootoutScore : null);
  const shootout = so(home) != null && so(away) != null ? { home: so(home)!, away: so(away)! } : undefined;
  let clock = status === 'live' ? toClock(e) : undefined;
  let clockApprox: boolean | undefined;
  // Rugby : ESPN laisse l'horloge à 0 (« 1' ») pendant tout le match → minute estimée
  if (status === 'live' && comp.sport === 'rugby' && !e.status.clock && (e.status.period === 1 || e.status.period === 2) && clock !== 'MT' && clock !== 'Pause') {
    const last = Math.max(0, ...(events ?? []).map((x) => Number(/^(\d+)/.exec(x.clock)?.[1] ?? 0)));
    clock = rugbyMinute(e.status.period, new Date(e.date).getTime(), Date.now(), last);
    clockApprox = true;
  }
  return {
    id: `${comp.id}-${e.id}`,
    competitionId: comp.id,
    kickoff: new Date(e.date).toISOString(),
    status,
    clock,
    ...(clockApprox ? { clockApprox } : {}),
    ...(shootout ? { shootout } : {}),
    ...(comp.cup && e.season?.slug ? { round: e.season.slug } : {}),
    ...(e.status.type.name === 'STATUS_FINAL_AET' ? { extraTime: true } : {}),
    home: toTeam(home.team, !!comp.onlyTeams, comp.sport),
    away: toTeam(away.team, !!comp.onlyTeams, comp.sport),
    homeScore: num(home.score),
    awayScore: num(away.score),
    events,
  };
}

async function fetchScoreboard(comp: Competition, query: string, signal?: AbortSignal, fresh = false): Promise<Match[]> {
  const url = `${BASE}/${comp.espn.sport}/${comp.espn.league}/scoreboard${query}`;
  // fresh : rafraîchissement en direct, on évite le cache HTTP du navigateur (ESPN garde ses réponses ~1 à 9 s)
  const res = await fetch(url, { signal, cache: fresh ? 'no-store' : 'default' });
  if (res.status === 400 || res.status === 404) throw new LeagueGone(`ESPN ${comp.id}: HTTP ${res.status}`);
  if (!res.ok) throw new Error(`ESPN ${comp.id}: HTTP ${res.status}`);
  const json = (await res.json()) as { events?: EspnEvent[] };
  rememberCalendar(comp.id, json);
  return (json.events ?? []).map((e) => normalize(e, comp)).filter((m): m is Match => m !== null);
}

const TOP = new Set(topClubs);
const LATE_ROUNDS = new Set(['quarterfinals', 'semifinals', 'final']);
/** Petits matchs de coupe écartés des listes (ils restent visibles sur la fiche de la compétition). */
export const worthShowing = (comp: Competition, m: Match, favs: Set<string>) =>
  !comp.topOnly || LATE_ROUNDS.has(m.round ?? '') || TOP.has(m.home.id) || TOP.has(m.away.id) || isFavMatch(m, favs);
const favKeys = () => new Set(getFavorites().map((f) => f.key));

/** Mois à lire pour « À venir » : le mois en cours, et le suivant dès le 10. */
export function monthsAhead(today = todayKey()): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const key = (yy: number, mm: number) => `${yy}${String(mm).padStart(2, '0')}`;
  return d < 10 ? [key(y, m)] : [key(y, m), m === 12 ? key(y + 1, 1) : key(y, m + 1)];
}

/** Requêtes pour un mois (« 202610 »). Rugby : ESPN oublie le 31 quand on demande le mois entier. */
export function monthQueries(sport: SportId, month: string): string[] {
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(4)), 0)).getUTCDate();
  return [`?dates=${month}&limit=400`, ...(sport === 'rugby' && days === 31 ? [`?dates=${month}31`] : [])];
}

/** Compétitions ignorées lors du dernier chargement d'un jour (calendrier connu) : pour le suivi. */
export const requestStats = { lastDay: { requested: 0, skipped: 0 } };

/**
 * ESPN ne connaît pas (ou plus) cette compétition : ce n'est pas une panne passagère.
 * On fait sans elle, sans réessayer ni marquer la journée comme incomplète.
 */
class LeagueGone extends Error {}
const outage = (r: PromiseSettledResult<unknown>) => r.status === 'rejected' && !(r.reason instanceof LeagueGone);

const byDay = (comp: Competition, dayKey: string, signal?: AbortSignal, fresh = false): Promise<Match[]> => {
  // Jour de repos connu d'après le calendrier : pas de requête (jamais pour un jour passé : on préfère la certitude).
  if (dayKey >= todayKey() && knownRestDay(comp.id, dayKey)) {
    requestStats.lastDay.skipped++;
    return Promise.resolve([]);
  }
  requestStats.lastDay.requested++;
  return fetchScoreboard(comp, `?dates=${dayKey.replace(/-/g, '')}`, signal, fresh).then((ms) => {
    const favs = favKeys();
    return ms.filter((m) => worthShowing(comp, m, favs));
  });
};

export const espnProvider: MatchProvider = {
  async getMatches(dayKey, signal, only, onProgress) {
    const comps = enabledCompetitions().filter((c) => !only || only.includes(c.id));
    if (!only) requestStats.lastDay = { requested: 0, skipped: 0 };
    // ESPN découpe les jours à l'heure de la côte est des États-Unis : pour les tests de rugby
    // (matchs tôt le matin à Paris, dans l'hémisphère sud) on lit aussi la veille.
    const plan = comps.flatMap((c) => (c.sport === 'rugby' && c.onlyTeams ? [addDays(dayKey, -1), dayKey] : [dayKey]).map((d) => ({ c, d })));
    // Affichage progressif : chaque championnat qui répond est montré tout de suite, sans attendre le plus lent
    const soFar = new Map<string, Match>();
    const run = (items: typeof plan) =>
      Promise.allSettled(
        items.map(({ c, d }) =>
          byDay(c, d, signal, !!only).then((ms) => {
            if (onProgress && !signal?.aborted && ms.length > 0) {
              for (const m of ms) if (dayKeyOf(m.kickoff) === dayKey) soFar.set(m.id, m);
              onProgress([...soFar.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff)));
            }
            return ms;
          }),
        ),
      );
    let results = await run(plan);
    // Championnats en échec (réseau lent, délai dépassé) : une nouvelle tentative avant de renoncer
    let failed = plan.filter((_, i) => outage(results[i]));
    if (failed.length > 0 && failed.length < plan.length && !signal?.aborted) {
      await new Promise((r) => setTimeout(r, 700));
      const again = await run(failed);
      results = results.map((r, i) => (outage(r) ? again[failed.indexOf(plan[i])] ?? r : r));
      failed = plan.filter((_, i) => outage(results[i]));
    }
    const ok = results.filter((r): r is PromiseFulfilledResult<Match[]> => r.status === 'fulfilled');
    if (ok.length === 0 && results.length > 0) throw (results[0] as PromiseRejectedResult).reason;
    const byId = new Map<string, Match>();
    for (const r of ok) for (const m of r.value) if (dayKeyOf(m.kickoff) === dayKey) byId.set(m.id, m);
    const list = [...byId.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
    // Journée incomplète : signalée pour qu'elle ne soit ni mémorisée ni prise pour définitive
    return failed.length > 0 ? Object.assign(list, { partial: true }) : list;
  },

  async getUpcoming(signal) {
    // ESPN accepte `dates=AAAA`, `AAAAMM` ou `AAAAMMJJ`, mais pas de plage de dates.
    const year = new Date().getFullYear();
    const now = Date.now();
    const favs = favKeys();
    const next = (c: Competition, ms: Match[]) => ms.filter((m) => m.status === 'scheduled' && Date.parse(m.kickoff) > now && worthShowing(c, m, favs));
    const all = async (c: Competition, queries: string[]) => next(c, (await Promise.all(queries.map((q) => fetchScoreboard(c, q, signal)))).flat());
    const jobs = enabledCompetitions().map(async (c) => {
      // Sélections : l'année entière. Clubs : mois par mois (la « journée en cours » d'ESPN reste vide entre deux journées).
      if (c.onlyTeams) return all(c, [year, year + 1].map((y) => `?dates=${y}&limit=800`));
      const list = c.oneOff ? [] : await all(c, monthsAhead().flatMap((m) => monthQueries(c.sport, m)));
      return list.length ? list : all(c, ['']); // trêve, supercoupe : la prochaine affiche connue d'ESPN
    });
    const results = await Promise.allSettled(jobs);
    const ok = results.filter((r): r is PromiseFulfilledResult<Match[]> => r.status === 'fulfilled');
    if (ok.length === 0 && results.length > 0) throw (results[0] as PromiseRejectedResult).reason;
    const byId = new Map<string, Match>();
    for (const r of ok) for (const m of r.value) byId.set(m.id, m);
    const list = [...byId.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
    return results.some(outage) ? Object.assign(list, { partial: true }) : list;
  },

  async getTeams() {
    // Liste embarquée (scripts/fetch-teams.mjs) : les adresses /teams d'ESPN n'autorisent pas les navigateurs.
    return (teamsData as { sport: 'football' | 'rugby'; id: string; name: string; logo?: string; color?: string; national: boolean }[]).map(
      (t): TeamEntry => {
        const logo = fixLogo(t.sport, t.id, t.logo, t.national);
        const name = t.national ? frenchName(t.name) : clubName(t.sport, t.id, t.name);
        return { sport: t.sport, alias: t.name, team: { id: t.id, name, short: logo ? name.slice(0, 3).toUpperCase() : initials(name), logo, color: t.color } };
      },
    );
  },

  async getSummary(comp, matchId, signal) {
    const eid = matchId.slice(comp.id.length + 1);
    const res = await fetch(`${BASE}/${comp.espn.sport}/${comp.espn.league}/summary?event=${eid}`, { signal, cache: 'no-store' });
    if (!res.ok) return null;
    type Ath = { id: string; displayName?: string; shortName?: string };
    const j = (await res.json()) as {
      gameInfo?: { venue?: { fullName?: string; address?: { city?: string } }; attendance?: number };
      boxscore?: { teams?: { homeAway: 'home' | 'away'; statistics?: { name: string; displayValue: string }[] }[] };
      rosters?: { homeAway: 'home' | 'away'; team?: { id?: string }; formation?: string; roster?: { starter?: boolean; jersey?: string; subbedIn?: boolean; subbedOut?: boolean; position?: { abbreviation?: string }; athlete: Ath; stats?: { name: string; value?: number }[] }[] }[];
      header?: { competitions?: { status?: { type?: { state?: string } }; competitors?: { homeAway: 'home' | 'away'; score?: string; team?: { id?: string; displayName?: string } }[] }[] };
      commentary?: EspnComment[];
      keyEvents?: { id: string; type: { text: string }; scoringPlay?: boolean; clock?: { value?: number; displayValue?: string }; team?: { id: string }; participants?: { athlete: Ath }[] }[];
      lastFiveGames?: { team: { id: string }; events?: { gameResult?: string; score?: string; gameDate?: string; atVs?: string; homeTeamScore?: string; awayTeamScore?: string; opponent?: { displayName?: string } }[] }[];
      seasonseries?: { events?: { date?: string; competitors?: { homeAway: string; score?: string | { displayValue?: string }; team: { displayName?: string } }[] }[] }[];
      headToHeadGames?: { team: { displayName?: string }; events?: { gameDate?: string; score?: string; atVs?: string; opponent?: { displayName?: string } }[] }[];
    };

    // Statistiques (football : possession, tirs, etc.)
    const val = (side: 'home' | 'away', name: string) => {
      const t = j.boxscore?.teams?.find((x) => x.homeAway === side);
      const v = t?.statistics?.find((x) => x.name === name)?.displayValue;
      return v == null || v === '' ? null : Number(v);
    };
    const DEFS: [string, string, '%'?][] = [['possessionPct', 'Possession', '%'], ['totalShots', 'Tirs'], ['shotsOnTarget', 'Tirs cadrés'], ['wonCorners', 'Corners'], ['foulsCommitted', 'Fautes'], ['offsides', 'Hors-jeu'], ['saves', 'Arrêts']];
    const stats: SummaryStat[] = [];
    for (const [key, label, unit] of DEFS) {
      const h = val('home', key);
      const a = val('away', key);
      if (h != null && a != null && Number.isFinite(h) && Number.isFinite(a)) stats.push({ key, label, home: Math.round(h), away: Math.round(a), unit });
    }
    const pct = (side: 'home' | 'away') => {
      const ok = val(side, 'accuratePasses');
      const all = val(side, 'totalPasses');
      return ok != null && all ? Math.round((ok / all) * 100) : null;
    };
    const ph = pct('home');
    const pa = pct('away');
    if (ph != null && pa != null) stats.splice(3, 0, { key: 'passes', label: 'Passes réussies', home: ph, away: pa, unit: '%' });

    // Compositions
    const nameOf = (a: Ath) => a.shortName ?? a.displayName ?? '—';
    const hc = j.header?.competitions?.[0];
    const started = !!hc?.status?.type?.state && hc.status.type.state !== 'pre';
    const pts = (side: 'home' | 'away') => Number(hc?.competitors?.find((c) => c.homeAway === side)?.score ?? NaN);
    const lineup = (side: 'home' | 'away'): Lineup | null => {
      const r = j.rosters?.find((x) => x.homeAway === side);
      if (!r?.roster?.length) return null;
      const [us, them] = side === 'home' ? [pts('home'), pts('away')] : [pts('away'), pts('home')];
      const result = us > them ? 'W' : us < them ? 'L' : 'D';
      const players = r.roster.map((p): LineupPlayer & { starter: boolean } => {
        const pl: LineupPlayer & { starter: boolean } = { id: p.athlete.id, name: nameOf(p.athlete), number: p.jersey ?? '', position: p.position?.abbreviation, subbedIn: !!p.subbedIn, subbedOut: !!p.subbedOut, starter: !!p.starter };
        if (comp.sport === 'football' && p.stats?.length) {
          const st = (n: string) => p.stats!.find((x) => x.name === n)?.value ?? 0;
          const ps: PlayerStats = { goals: st('totalGoals'), assists: st('goalAssists'), shotsOnTarget: st('shotsOnTarget'), saves: st('saves'), goalsConceded: st('goalsConceded'), foulsCommitted: st('foulsCommitted'), foulsSuffered: st('foulsSuffered'), yellow: st('yellowCards'), red: st('redCards'), ownGoals: st('ownGoals') };
          if (ps.goals) pl.goals = ps.goals;
          if (ps.assists) pl.assists = ps.assists;
          if (ps.ownGoals) pl.ownGoals = ps.ownGoals;
          if (ps.yellow) pl.yellow = true;
          if (ps.red) pl.red = true;
          if (started && (p.starter || p.subbedIn)) pl.rating = rate(ps, roleOf(p.position?.abbreviation), result, !!p.starter);
        }
        return pl;
      });
      return { formation: r.formation, starters: players.filter((p) => p.starter), bench: players.filter((p) => !p.starter) };
    };
    const home = lineup('home');
    const away = lineup('away');

    // Remplacements (football) pour la chronologie
    const subs: MatchEvent[] = (j.keyEvents ?? [])
      .filter((k) => k.type.text === 'Substitution' && k.team)
      .map((k) => ({ id: `sub-${k.id}`, kind: 'sub' as const, clock: k.clock?.displayValue?.replace("'+", '+') ?? '', seconds: k.clock?.value ?? 0, teamId: k.team!.id, player: k.participants?.[0] ? nameOf(k.participants[0].athlete) : undefined, out: k.participants?.[1] ? nameOf(k.participants[1].athlete) : undefined, points: 0 }));

    // Passeurs décisifs (football) : 2e participant d'une action de but
    const assists: Record<string, string> = {};
    for (const k of j.keyEvents ?? []) {
      const helper = k.participants?.[1]?.athlete;
      if (k.scoringPlay && k.team && helper) assists[`${k.team.id}|${k.clock?.displayValue?.replace("'+", '+') ?? ''}`] = nameOf(helper);
    }

    // Forme récente : identifiants des équipes du match pour savoir qui est à domicile
    const nat = !!comp.onlyTeams;
    const nm = (n?: string) => (n ? (nat ? frenchName(n) : n) : '—');
    const [homeId, awayId] = (() => {
      const r = j.rosters ?? [];
      const h = r.find((x) => x.homeAway === 'home')?.team?.id;
      const a = r.find((x) => x.homeAway === 'away')?.team?.id;
      return [h, a];
    })();
    const formOf = (id?: string): FormResult[] =>
      (j.lastFiveGames?.find((x) => String(x.team.id) === String(id))?.events ?? [])
        .filter((e) => e.gameResult === 'W' || e.gameResult === 'D' || e.gameResult === 'L')
        .map((e): FormResult => {
          // « @ » : l'équipe jouait à l'extérieur
          const h = Number(e.homeTeamScore);
          const a = Number(e.awayTeamScore);
          const ok = e.homeTeamScore != null && e.awayTeamScore != null && Number.isFinite(h) && Number.isFinite(a);
          const [gf, ga] = e.atVs === '@' ? [a, h] : [h, a];
          return { result: e.gameResult as FormResult['result'], score: ok ? `${gf}-${ga}` : e.score ?? '', opponent: nm(e.opponent?.displayName), date: e.gameDate ?? '', ...(ok ? { gf, ga } : {}) };
        });
    const fh = formOf(homeId);
    const fa = formOf(awayId);
    const scoreTxt = (x?: string | { displayValue?: string }) => (typeof x === 'object' ? x?.displayValue : x) ?? '';
    const h2h: HeadToHead[] = [];
    for (const e of j.seasonseries?.[0]?.events ?? []) {
      const h = e.competitors?.find((x) => x.homeAway === 'home');
      const a = e.competitors?.find((x) => x.homeAway === 'away');
      if (h && a) h2h.push({ date: e.date ?? '', home: nm(h.team.displayName), away: nm(a.team.displayName), homeScore: scoreTxt(h.score), awayScore: scoreTxt(a.score) });
    }
    const hh = j.headToHeadGames?.[0];
    for (const e of hh?.events ?? []) {
      // rugby : score donné du point de vue de l'équipe de référence (« 21-19 »)
      const [us, them] = (e.score ?? '').split('-');
      const home = e.atVs !== '@';
      const team = nm(hh!.team.displayName);
      const opp = nm(e.opponent?.displayName);
      h2h.push(home ? { date: e.gameDate ?? '', home: team, away: opp, homeScore: us ?? '', awayScore: them ?? '' } : { date: e.gameDate ?? '', home: opp, away: team, homeScore: them ?? '', awayScore: us ?? '' });
    }
    h2h.sort((x, y) => y.date.localeCompare(x.date));

    // Fil du match (football) : les équipes y sont désignées par leur nom ESPN
    const sideOf = (s: 'home' | 'away') => {
      const t = hc?.competitors?.find((c) => c.homeAway === s)?.team;
      return t?.id && t.displayName ? { id: String(t.id), name: t.displayName } : null;
    };
    const [fHome, fAway] = [sideOf('home'), sideOf('away')];
    const feed = comp.sport === 'football' && fHome && fAway ? toFeed(j.commentary, fHome, fAway) : null;

    const v = j.gameInfo?.venue;
    const summary: MatchSummary = {
      venue: v?.fullName ? [v.fullName, v.address?.city].filter(Boolean).join(', ') : undefined,
      attendance: j.gameInfo?.attendance && j.gameInfo.attendance > 0 ? j.gameInfo.attendance : undefined,
      stats,
      lineups: home && away ? { home, away } : undefined,
      subs,
      form: fh.length || fa.length ? { home: fh, away: fa } : undefined,
      h2h: h2h.slice(0, 5),
      assists,
      ...(feed ? { feed } : {}),
    };
    return summary;
  },

  async getStandings(comp, teamIds, signal) {
    const key = `${comp.id}:${teamIds.join(',')}`;
    const hit = standingsCache.get(key);
    if (hit && Date.now() - hit.at < 120_000) return hit.table;
    const groups = await fetchStandingGroups(comp, signal);
    if (!groups) return null;
    const g = groups.find((x) => x.rows.some((r) => teamIds.includes(r.team.id))) ?? groups[0];
    standingsCache.set(key, { at: Date.now(), table: g });
    return g;
  },

  async getTeamMatches(sport, teamId, national, signal) {
    const comps = enabledCompetitions().filter((c) => c.sport === sport && !!c.onlyTeams === national);
    let jobs: Promise<Match[]>[];
    if (sport === 'football') {
      // ESPN : calendrier par équipe et par compétition (résultats, puis matchs à venir avec fixture=true)
      jobs = comps.flatMap((c) => ['', '?fixture=true'].map((q) => fetchTeamSchedule(c, teamId, q, signal)));
    } else {
      // Rugby : pas de calendrier par équipe chez ESPN → saisons entières des compétitions, filtrées sur l'équipe
      const y = new Date().getFullYear();
      const years = new Date().getMonth() >= 6 ? [y, y + 1] : [y - 1, y];
      jobs = comps.flatMap((c) => years.map((yy) => fetchScoreboard(c, `?dates=${yy}&limit=500`, signal)));
    }
    const res = await Promise.allSettled(jobs);
    const ok = res.filter((r): r is PromiseFulfilledResult<Match[]> => r.status === 'fulfilled');
    if (ok.length === 0 && res.length > 0) throw (res[0] as PromiseRejectedResult).reason;
    const byId = new Map<string, Match>();
    for (const r of ok) for (const m of r.value) if (m.home.id === teamId || m.away.id === teamId) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  },

  async getBracket(comp, signal) {
    if (comp.sport !== 'football' || !(comp.cup || BRACKET_COMPS.has(comp.id))) return null;
    const names = roundNames(comp.id);
    const open = { ...comp, onlyTeams: undefined, onlyTeamIds: undefined }; // tout le tableau, pas seulement les équipes suivies
    const year = async (y: number) => {
      const r = await fetch(`${BASE}/soccer/${comp.espn.league}/scoreboard?dates=${y}&limit=800`, { signal });
      return r.ok ? (((await r.json()) as { events?: BracketEvent[] }).events ?? []) : [];
    };
    const now = new Date().getFullYear();
    const events = (await Promise.all([now - 1, now, now + 1].map((y) => year(y).catch(() => [])))).flat();
    const ko = events.filter((e) => names[e.season?.slug ?? ''] !== undefined);
    if (!ko.length) return null;
    // Saison la plus récente qui a une phase finale (programmée ou jouée)
    const seasonYear = Math.max(...ko.map((e) => e.season?.year ?? 0));
    const mine = ko.filter((e) => (e.season?.year ?? 0) === seasonYear);
    const current = mine.some((e) => e.status.type.state !== 'post') || Date.now() - Math.max(...mine.map((e) => Date.parse(e.date))) < 120 * 86_400_000;
    const rounds = Object.keys(names)
      .map((slug) => ({ slug, name: names[slug], ties: ties(mine.filter((e) => e.season?.slug === slug), open, !!comp.onlyTeams) }))
      .filter((r) => r.ties.length > 0);
    const out: Bracket = { season: seasonLabel(comp.id, seasonYear), current, rounds };
    return out;
  },

  async getLeaders(comp, signal) {
    if (comp.sport !== 'football' || comp.onlyTeams) return null;
    const res = await fetch(`${BASE}/${comp.espn.sport}/${comp.espn.league}/statistics`, { signal });
    if (!res.ok) return null;
    type L = { value?: number; displayValue?: string; athlete?: { id: string; displayName?: string; shortName?: string; team?: EspnTeam } };
    const j = (await res.json()) as { stats?: { name: string; leaders?: L[] }[] };
    const list = (name: string): Leader[] =>
      (j.stats?.find((x) => x.name === name)?.leaders ?? [])
        .filter((l) => l.athlete?.team && l.value != null)
        .map((l) => ({ id: l.athlete!.id, name: l.athlete!.displayName ?? l.athlete!.shortName ?? '—', team: toTeam(l.athlete!.team!, false, comp.sport), value: l.value!, matches: Number(/Matches: (\d+)/.exec(l.displayValue ?? '')?.[1] ?? NaN) || null }));
    const out: Leaders = { goals: list('goalsLeaders'), assists: list('assistsLeaders') };
    return out.goals.length || out.assists.length ? out : null;
  },

  async getRoster(comp, teamId, signal) {
    const res = await fetch(`${BASE}/${comp.espn.sport}/${comp.espn.league}/teams/${teamId}/roster`, { signal });
    if (!res.ok) return null;
    type A = { id: string; displayName?: string; jersey?: string; position?: { abbreviation?: string } };
    const j = (await res.json()) as { athletes?: A[] };
    const list = (j.athletes ?? []).map((a): RosterPlayer => ({ id: a.id, name: a.displayName ?? '—', number: a.jersey || undefined, role: roleOf(a.position?.abbreviation) }));
    return list.length ? list : null;
  },

  async getCompetition(comp, signal) {
    const [groups, matchday] = await Promise.all([fetchStandingGroups(comp, signal).catch(() => null), fetchScoreboard(comp, '', signal).catch(() => [])]);
    // Groupes utiles : ceux où figure une équipe suivie (sélection ou club français), sinon tous.
    const followed = (t: { id: string; short: string }) => (comp.onlyTeams ? comp.onlyTeams.includes(t.short) : comp.onlyTeamIds ? comp.onlyTeamIds.includes(t.id) : true);
    const tables = (groups ?? []).filter((g) => !(comp.onlyTeams || comp.onlyTeamIds) || g.rows.some((r) => followed(r.team)));
    return { tables, matchday };
  },
};

/** Zones du classement : libellés en français, couleurs lisibles en mode sombre. */
const ZONES: [RegExp, string, string][] = [
  [/champions league qualifying|champions league qualification/i, 'Barrages Ligue des champions', '#7cb3ff'],
  [/champions league|^champions$/i, 'Ligue des champions', '#3b82f6'],
  [/europa league qualifying/i, 'Barrages Ligue Europa', '#fbbf5a'],
  [/europa league/i, 'Ligue Europa', '#f59e0b'],
  [/conference league/i, 'Ligue Conférence', '#22c55e'],
  [/relegation playoff|relegation play-off/i, 'Barrage de relégation', '#fb8a5c'],
  [/relegation/i, 'Relégation', '#ef4444'],
  [/knockout phase playoffs/i, 'Barrages', '#7cb3ff'],
  [/round of 16/i, 'Huitièmes de finale', '#3b82f6'],
  [/eliminated/i, 'Éliminé', '#6b7280'],
  [/semi|quarter|knockout|playoff|play-off|round of 16|qualif|advance/i, 'Qualification', '#3b82f6'],
];
function zoneOf(desc?: string, color?: string): StandingRow['zone'] {
  if (!desc) return undefined;
  for (const [re, label, c] of ZONES) if (re.test(desc)) return { label, color: c };
  return { label: desc, color: color || '#8e93a6' };
}

const standingsCache = new Map<string, { at: number; table: StandingsTable }>();

/** Tous les groupes du classement d'une compétition (null : pas de classement). */
async function fetchStandingGroups(comp: Competition, signal?: AbortSignal): Promise<StandingsTable[] | null> {
  type Entry = { team: EspnTeam; note?: { color?: string; description?: string }; stats?: { name: string; value?: number | string; displayValue?: string }[] };
  type Raw = { season?: { year?: number }; children?: { name?: string; standings?: { season?: number; entries?: Entry[] } }[] };
  const read = async (query = ''): Promise<Raw | null> => {
    const res = await fetch(`https://site.api.espn.com/apis/v2/sports/${comp.espn.sport}/${comp.espn.league}/standings${query}`, { signal });
    return res.ok ? ((await res.json()) as Raw) : null;
  };
  let json = await read();
  if (!json) return null;
  // ESPN sert parfois une vieille saison par défaut (Top 14 : 2022-23 !) : on redemande la saison en cours, ou rien.
  const year = json.season?.year;
  const shown = json.children?.[0]?.standings?.season;
  if (year && shown && shown !== year) json = await read(`?season=${year}&seasontype=1`);
  if (!json) return null;
  const groups = (json.children ?? []).filter((g) => g.standings?.entries?.length);
  if (groups.length === 0) return null;
  const num = (e: Entry, ...names: string[]): number | null => {
    for (const n of names) {
      const st = e.stats?.find((x) => x.name === n);
      if (st) {
        const v = Number(st.value ?? st.displayValue);
        if (!Number.isNaN(v)) return v;
      }
    }
    return null;
  };
  const txt = (e: Entry, ...names: string[]) => names.map((n) => e.stats?.find((x) => x.name === n)?.displayValue).find((v) => v != null && v !== '') ?? '';
  const tables = groups.map((g) => {
    const groupName = (g.name ?? '').replace(/^\d{4}-\d{2,4}\s+/, '').replace('Northern Hemisphere', 'Hémisphère nord').replace('Southern Hemisphere', 'Hémisphère sud').replace(/League ([A-D])/, 'Ligue $1').replace('Group', 'Groupe').replace('Pool', 'Poule');
    const rows: StandingRow[] = g.standings!.entries!
      .map((e, i): StandingRow => ({
        rank: num(e, 'rank', 'playoffSeed') ?? i + 1,
        team: toTeam(e.team, !!comp.onlyTeams, comp.sport),
        played: num(e, 'gamesPlayed'),
        won: num(e, 'wins', 'gamesWon'),
        drawn: num(e, 'ties', 'draws', 'gamesDrawn'),
        lost: num(e, 'losses', 'gamesLost'),
        diff: txt(e, 'pointDifferential', 'pointsDifference', 'differential'),
        points: num(e, 'points'),
        zone: zoneOf(e.note?.description, e.note?.color),
      }))
      .sort((a, b) => a.rank - b.rank);
    return { title: groups.length > 1 && groupName ? groupName : comp.name, rows };
  });
  if (comp.id !== 'top14' || !year) return tables;
  const results = await seasonResults(comp, year, signal).catch(() => []);
  return tables.map((t) => completeTable(t, results));
}

/** Résultats de la saison (août → aujourd'hui), mois par mois : les mois passés, définitifs, restent sur l'appareil. */
async function seasonResults(comp: Competition, year: number, signal?: AbortSignal): Promise<TeamResult[]> {
  const key = `results.v2.${comp.id}.${year}`;
  const store: Record<string, TeamResult[]> = (() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, TeamResult[]>;
    } catch {
      return {};
    }
  })();
  const now = todayKey().slice(0, 7).replace('-', '');
  const months = [...[8, 9, 10, 11, 12].map((m) => `${year - 1}${String(m).padStart(2, '0')}`), ...[1, 2, 3, 4, 5, 6].map((m) => `${year}0${m}`)].filter((m) => m <= now);
  const lists = await Promise.all(
    months.map(async (m) => {
      if (store[m]) return store[m];
      const ms = (await Promise.all(monthQueries(comp.sport, m).map((q) => fetchScoreboard(comp, q, signal)))).flat();
      const res = resultsOf([...new Map(ms.map((x) => [x.id, x])).values()], comp.id);
      // Mois clos depuis une semaine : définitif (ESPN y laisse parfois l'ancienne date d'un match reporté)
      if (m < addDays(todayKey(), -7).slice(0, 7).replace('-', '')) store[m] = res;
      return res;
    }),
  );
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch {
    /* stockage plein : relu la prochaine fois */
  }
  return lists.flat();
}

/** Calendrier d'une équipe (format « schedule » d'ESPN, ramené au format des tableaux de scores). */
async function fetchTeamSchedule(comp: Competition, teamId: string, query: string, signal?: AbortSignal): Promise<Match[]> {
  const res = await fetch(`${BASE}/${comp.espn.sport}/${comp.espn.league}/teams/${teamId}/schedule${query}`, { signal });
  if (!res.ok) return [];
  type SchedEvent = { id: string; date: string; competitions?: { status: EspnEvent['status']; competitors: (Omit<EspnCompetitor, 'score'> & { score?: string | { displayValue?: string } })[]; details?: EspnDetail[] }[] };
  const json = (await res.json()) as { events?: SchedEvent[] };
  return (json.events ?? [])
    .map((e): Match | null => {
      const c = e.competitions?.[0];
      if (!c) return null;
      const ev: EspnEvent = {
        id: e.id,
        date: e.date,
        status: c.status,
        competitions: [{ competitors: c.competitors.map((x) => ({ ...x, score: typeof x.score === 'object' ? x.score?.displayValue : x.score })), details: c.details }],
      };
      return normalize(ev, comp);
    })
    .filter((m): m is Match => m !== null);
}


// ---------------------------------------------------------------- Phase finale (tableau)

const BRACKET_COMPS = new Set(['c1', 'c3', 'c4', 'cdm', 'euro']);
const ROUND_NAMES: Record<string, string> = {
  'knockout-round-playoffs': 'Barrages',
  'round-of-32': '16es de finale',
  'round-of-16': '8es de finale',
  quarterfinals: 'Quarts de finale',
  semifinals: 'Demi-finales',
  '3rd-place-match': 'Match pour la 3e place',
  final: 'Finale',
};
/** Premiers tours des coupes, nommés comme en France (ESPN dit « third-round » pour les 32es de FA Cup). */
const EARLY_ROUNDS: Record<string, Record<string, string>> = {
  cdf: { 'round-of-64': '32es de finale' },
  fa: { 'third-round': '32es de finale', 'fourth-round': '16es de finale', 'fifth-round': '8es de finale' },
  efl: { 'third-round': '16es de finale', 'fourth-round': '8es de finale' },
  ci: { 'first-round': '32es de finale', 'second-round': '16es de finale' },
  dfb: { 'first-round': '32es de finale', 'second-round': '16es de finale' },
};
const roundNames = (compId: string): Record<string, string> => ({ ...(EARLY_ROUNDS[compId] ?? {}), ...ROUND_NAMES });
type BracketEvent = EspnEvent & { competitions: (EspnEvent['competitions'][number] & { notes?: { headline?: string }[]; competitors: (EspnCompetitor & { winner?: boolean })[] })[] };

const seasonLabel = (compId: string, y: number) => (compId === 'cdm' || compId === 'euro' || compId === 'cm' ? String(y) : `${y}-${String(y + 1).slice(2)}`);

/** Regroupe les matchs d'un tour en confrontations (aller-retour), avec score cumulé et qualifié. */
function ties(events: BracketEvent[], comp: Competition, national: boolean): BracketTie[] {
  const byPair = new Map<string, BracketEvent[]>();
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const ids = e.competitions[0]?.competitors.map((c) => c.team.id).sort().join('-');
    if (ids) byPair.set(ids, [...(byPair.get(ids) ?? []), e]);
  }
  return [...byPair.values()].map((legs) => {
    const first = legs[0].competitions[0];
    const h = first.competitors.find((c) => c.homeAway === 'home')!;
    const a = first.competitors.find((c) => c.homeAway === 'away')!;
    const matches = legs.map((e) => normalize(e, national ? { ...comp, onlyTeams: undefined } : comp)).filter((m): m is Match => m !== null).map((m) => (national ? { ...m, home: toTeam(legs[0].competitions[0].competitors.find((c) => c.team.id === m.home.id)!.team, true), away: toTeam(legs[0].competitions[0].competitors.find((c) => c.team.id === m.away.id)!.team, true) } : m));
    const played = matches.filter((m) => m.status === 'finished' || m.status === 'live');
    const goals = (id: string) => played.reduce((s, m) => s + (m.home.id === id ? m.homeScore ?? 0 : m.away.id === id ? m.awayScore ?? 0 : 0), 0);
    const homeAgg = played.length ? goals(h.team.id) : null;
    const awayAgg = played.length ? goals(a.team.id) : null;
    const last = legs[legs.length - 1];
    const lastC = last.competitions[0];
    const done = last.status.type.state === 'post';
    let winner: BracketTie['winner'];
    if (done && homeAgg != null && awayAgg != null) {
      if (homeAgg !== awayAgg) winner = homeAgg > awayAgg ? 'home' : 'away';
      else {
        const w = (lastC.competitors as (EspnCompetitor & { winner?: boolean })[]).find((c) => c.winner);
        if (w) winner = w.team.id === h.team.id ? 'home' : 'away';
      }
    }
    const pens = lastC.notes?.map((n) => n.headline ?? '').find((t) => /penalt/i.test(t));
    const note = pens ? `tirs au but ${/(\d+-\d+)/.exec(pens)?.[1] ?? ''}`.trim() : undefined;
    return { home: toTeam(h.team, national), away: toTeam(a.team, national), homeAgg, awayAgg, winner, note, legs: matches };
  });
}
