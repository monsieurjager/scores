export type SportId = 'football' | 'rugby';
export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'postponed';

export interface Team {
  id: string;
  name: string;
  short: string;
  /** Nom court lisible (« Dortmund », « Atlético ») pour les cartes étroites. */
  mid?: string;
  logo?: string;
  /** Couleur principale (hex sans #), utilisée pour la lueur des cartes. */
  color?: string;
}

export type EventKind = 'sub' | 'goal' | 'penalty' | 'owngoal' | 'yellow' | 'red' | 'try' | 'conversion' | 'penaltygoal' | 'dropgoal' | 'penaltytry';

/** Fait de match : but, carton, essai… */
export interface MatchEvent {
  id: string;
  kind: EventKind;
  clock: string; // « 45'+2' »
  seconds: number;
  teamId: string; // équipe créditée
  player?: string;
  points: number; // 0 pour un carton
  /** Remplacement : joueur sorti (`player` est le joueur entrant). */
  out?: string;
}

export interface SummaryStat {
  key: string;
  label: string;
  home: number;
  away: number;
  unit?: '%';
}

export interface LineupPlayer {
  id: string;
  name: string;
  number: string;
  position?: string;
  subbedIn: boolean;
  subbedOut: boolean;
  /** Faits du joueur (football : stats ESPN ; rugby : essais relevés dans les faits de match) */
  goals?: number;
  assists?: number;
  ownGoals?: number;
  tries?: number;
  yellow?: boolean;
  red?: boolean;
  /** Note estimée par Scores (football), sur 10 */
  rating?: number;
}

export interface Lineup {
  formation?: string;
  starters: LineupPlayer[];
  bench: LineupPlayer[];
}

export interface FormResult {
  result: 'W' | 'D' | 'L';
  score: string;
  opponent: string;
  date: string;
  /** Buts (ou points) marqués et encaissés par l'équipe */
  gf?: number;
  ga?: number;
}

export interface HeadToHead {
  date: string;
  home: string;
  away: string;
  homeScore: string;
  awayScore: string;
}

export interface Leader {
  id: string;
  name: string;
  team: Team;
  value: number;
  matches: number | null;
}

export interface Leaders {
  goals: Leader[];
  assists: Leader[];
}

export interface RosterPlayer {
  id: string;
  name: string;
  number?: string;
  role: 'gk' | 'def' | 'mid' | 'att';
}

export interface BracketTie {
  /** Équipe qui reçoit au match aller */
  home: Team;
  away: Team;
  homeAgg: number | null;
  awayAgg: number | null;
  winner?: 'home' | 'away';
  /** Précision : « tirs au but 4-3 » */
  note?: string;
  legs: Match[];
}

export interface Bracket {
  season: string;
  current: boolean;
  rounds: { slug: string; name: string; ties: BracketTie[] }[];
}

export interface CompetitionView {
  tables: StandingsTable[];
  matchday: Match[];
}

/** Compléments du détail : statistiques, compositions, remplacements, stade. */
export type FeedKind = 'goal' | 'shootout' | 'penalty' | 'penaltyMiss' | 'post' | 'save' | 'miss' | 'block' | 'corner' | 'offside' | 'yellow' | 'red' | 'sub' | 'var' | 'injury' | 'added' | 'phase';

/** Une action du fil du match (football). */
export interface FeedItem {
  id: string;
  kind: FeedKind;
  clock: string; // « 45'+2 »
  seconds: number;
  /** 1, 2 : mi-temps · 3, 4 : prolongation · 5 : tirs au but */
  period: number;
  teamId?: string;
  player?: string;
  title: string;
  detail?: string;
  /** Score après l'action (buts, fins de période) */
  score?: string;
  /** Temps fort */
  major: boolean;
}

export interface MatchSummary {
  /** Fil du match ; absent si ESPN ne décrit pas le jeu (rugby, petits matchs) */
  feed?: FeedItem[];
  venue?: string;
  attendance?: number;
  stats: SummaryStat[];
  lineups?: { home: Lineup; away: Lineup };
  subs: MatchEvent[];
  /** 5 derniers résultats de chaque équipe (le plus récent en premier). */
  form?: { home: FormResult[]; away: FormResult[] };
  /** Dernières confrontations directes. */
  h2h: HeadToHead[];
  /** Passeurs décisifs, par but : clé « idÉquipe|minute » (ex. « 478|80' ») */
  assists: Record<string, string>;
}

export interface StandingRow {
  rank: number;
  team: Team;
  played: number | null;
  won: number | null;
  drawn: number | null;
  lost: number | null;
  diff: string;
  points: number | null;
  /** Zone du classement (qualification européenne, relégation…) */
  zone?: { color: string; label: string };
  /** Classement en direct : match en cours de l'équipe et places gagnées (+) ou perdues (−) */
  live?: { score: string; delta: number };
}

export interface StandingsTable {
  title: string;
  rows: StandingRow[];
}

/** Modèle commun : l'UI ne connaît que ça, jamais le format d'une API. */
export interface Match {
  id: string;
  competitionId: string;
  kickoff: string; // ISO UTC
  status: MatchStatus;
  /** Minute affichée en direct : « 67' », « MT », « 2e MT »… */
  clock?: string;
  /** Minute estimée (rugby : ESPN ne la fournit pas) : affichée avec un « ~ ». */
  clockApprox?: boolean;
  /** Coupes : tirs au but (match terminé ou en cours). */
  shootout?: { home: number; away: number };
  /** Coupes : match décidé en prolongation. */
  extraTime?: boolean;
  /** Coupes : tour (identifiant ESPN, « round-of-32 »…). */
  round?: string;
  home: Team;
  away: Team;
  homeScore?: number;
  awayScore?: number;
  events?: MatchEvent[];
}

export interface Competition {
  id: string;
  sport: SportId;
  name: string;
  /** Chemin ESPN : /sports/{espn.sport}/{espn.league}/scoreboard */
  espn: { sport: 'soccer' | 'rugby'; league: string };
  /** Logo de la compétition (ESPN) */
  logo?: string;
  /** Rugby : ne garder que les matchs impliquant ces équipes. */
  onlyTeams?: string[];
  /** Coupe nationale (Coupe de France, FA Cup…) : groupée à part dans les réglages. */
  cup?: boolean;
  /** Trophée court (supercoupe, Mondial des clubs) : pas de saison à parcourir. */
  oneOff?: boolean;
  /** Avant les quarts : seulement les matchs avec un club de première division (ou un favori). */
  topOnly?: boolean;
  /** Clubs : ne garder que les matchs impliquant ces équipes (identifiants ESPN). */
  onlyTeamIds?: string[];
}

export interface TeamEntry {
  /** Nom d'origine chez ESPN, pour la recherche (« Barcelona » → Barça). */
  alias?: string;
  sport: SportId;
  team: Team;
}

export interface MatchProvider {
  /** `only` : ne recharger que ces compétitions (rafraîchissement live). */
  getMatches(dayKey: string, signal?: AbortSignal, only?: string[], onProgress?: (soFar: Match[]) => void): Promise<Match[]>;
  /** Prochains matchs à venir (toutes compétitions suivies), triés par date. */
  getUpcoming(signal?: AbortSignal): Promise<Match[]>;
  /** Statistiques, compositions et remplacements d'un match (1 appel). */
  getSummary(comp: Competition, matchId: string, signal?: AbortSignal): Promise<MatchSummary | null>;
  /** Classement de la compétition (le groupe qui contient ces équipes), ou null s'il n'existe pas. */
  getStandings(comp: Competition, teamIds: string[], signal?: AbortSignal): Promise<StandingsTable | null>;
  /** Calendrier d'une équipe (résultats et matchs à venir) dans les compétitions suivies. */
  getTeamMatches(sport: SportId, teamId: string, national: boolean, signal?: AbortSignal): Promise<Match[]>;
  /** Page d'une compétition : classements (groupes utiles) et journée en cours. */
  getCompetition(comp: Competition, signal?: AbortSignal): Promise<CompetitionView>;
  /** Meilleurs buteurs et passeurs d'une compétition (foot), ou null. */
  getLeaders(comp: Competition, signal?: AbortSignal): Promise<Leaders | null>;
  /** Effectif d'une équipe dans une compétition, ou null. */
  getRoster(comp: Competition, teamId: string, signal?: AbortSignal): Promise<RosterPlayer[] | null>;
  /** Phase finale (tableau) d'une coupe de foot, ou null. */
  getBracket(comp: Competition, signal?: AbortSignal): Promise<Bracket | null>;
  /** Équipes proposées dans le sélecteur de favoris. */
  getTeams(signal?: AbortSignal): Promise<TeamEntry[]>;
}
