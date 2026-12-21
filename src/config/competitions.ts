import type { Competition } from '../types';
import frenchRugbyClubs from '../data/frenchRugbyClubs.json';

/** Sélections nationales de foot suivies (abréviations ESPN). La France est traitée à part (« Les Bleus »). */
export const BIG_NATIONS = ['FRA', 'ESP', 'ENG', 'GER', 'ITA', 'POR', 'NED', 'BEL', 'CRO', 'BRA', 'ARG', 'URU'];
export const FRANCE = 'FRA';
const LOGO = (id: number) => `https://a.espncdn.com/i/leaguelogos/soccer/500/${id}.png`;

/**
 * Registre des compétitions suivies.
 * Pour en ajouter une : ajouter une entrée ici, rien d'autre.
 */
export const COMPETITIONS: Competition[] = [
  { id: 'l1', sport: 'football', name: 'Ligue 1', espn: { sport: 'soccer', league: 'fra.1' }, logo: LOGO(9) },
  { id: 'pl', sport: 'football', name: 'Premier League', espn: { sport: 'soccer', league: 'eng.1' }, logo: LOGO(23) },
  { id: 'liga', sport: 'football', name: 'Liga', espn: { sport: 'soccer', league: 'esp.1' }, logo: LOGO(15) },
  { id: 'sa', sport: 'football', name: 'Serie A', espn: { sport: 'soccer', league: 'ita.1' }, logo: LOGO(12) },
  { id: 'bl', sport: 'football', name: 'Bundesliga', espn: { sport: 'soccer', league: 'ger.1' }, logo: LOGO(10) },
  { id: 'c1', sport: 'football', name: 'Ligue des champions', espn: { sport: 'soccer', league: 'uefa.champions' }, logo: LOGO(2) },
  { id: 'c3', sport: 'football', name: 'Ligue Europa', espn: { sport: 'soccer', league: 'uefa.europa' }, logo: LOGO(2310) },
  { id: 'c4', sport: 'football', name: 'Ligue Conférence', espn: { sport: 'soccer', league: 'uefa.europa.conf' }, logo: LOGO(20296) },
  // Coupes nationales des cinq grands championnats
  { id: 'cdf', sport: 'football', name: 'Coupe de France', espn: { sport: 'soccer', league: 'fra.coupe_de_france' }, logo: LOGO(182), cup: true, topOnly: true },
  { id: 'fa', sport: 'football', name: 'FA Cup', espn: { sport: 'soccer', league: 'eng.fa' }, logo: LOGO(40), cup: true },
  { id: 'efl', sport: 'football', name: 'Carabao Cup', espn: { sport: 'soccer', league: 'eng.league_cup' }, logo: LOGO(41), cup: true },
  { id: 'cdr', sport: 'football', name: 'Coupe du Roi', espn: { sport: 'soccer', league: 'esp.copa_del_rey' }, logo: LOGO(80), cup: true },
  { id: 'ci', sport: 'football', name: "Coupe d'Italie", espn: { sport: 'soccer', league: 'ita.coppa_italia' }, logo: LOGO(2192), cup: true },
  { id: 'dfb', sport: 'football', name: "Coupe d'Allemagne", espn: { sport: 'soccer', league: 'ger.dfb_pokal' }, logo: LOGO(2061), cup: true },
  { id: 'tdc', sport: 'football', name: "Trophée des champions", espn: { sport: 'soccer', league: 'fra.super_cup' }, cup: true, oneOff: true },
  { id: 'cs', sport: 'football', name: "Community Shield", espn: { sport: 'soccer', league: 'eng.charity' }, cup: true, oneOff: true },
  { id: 'sce', sport: 'football', name: "Supercoupe d'Espagne", espn: { sport: 'soccer', league: 'esp.super_cup' }, logo: LOGO(431), cup: true, oneOff: true },
  { id: 'sci', sport: 'football', name: "Supercoupe d'Italie", espn: { sport: 'soccer', league: 'ita.super_cup' }, cup: true, oneOff: true },
  { id: 'scd', sport: 'football', name: "Supercoupe d'Allemagne", espn: { sport: 'soccer', league: 'ger.super_cup' }, cup: true, oneOff: true },
  { id: 'sue', sport: 'football', name: "Supercoupe de l'UEFA", espn: { sport: 'soccer', league: 'uefa.super_cup' }, logo: LOGO(1272), cup: true, oneOff: true },
  { id: 'cm', sport: 'football', name: "Coupe du monde des clubs", espn: { sport: 'soccer', league: 'fifa.cwc' }, logo: LOGO(1932), cup: true, oneOff: true },
  { id: 'eft', sport: 'football', name: "EFL Trophy", espn: { sport: 'soccer', league: 'eng.trophy' }, logo: LOGO(42), cup: true, topOnly: true },
  // Équipe de France de football (matchs internationaux)
  { id: 'ldn', sport: 'football', name: 'Ligue des nations', espn: { sport: 'soccer', league: 'uefa.nations' }, logo: LOGO(2395), onlyTeams: BIG_NATIONS },
  { id: 'amical', sport: 'football', name: 'Match amical', espn: { sport: 'soccer', league: 'fifa.friendly' }, logo: LOGO(53), onlyTeams: BIG_NATIONS },
  { id: 'cdm', sport: 'football', name: 'Coupe du monde', espn: { sport: 'soccer', league: 'fifa.world' }, logo: LOGO(4), onlyTeams: BIG_NATIONS },
  { id: 'q-cdm', sport: 'football', name: 'Qualifications Coupe du monde', espn: { sport: 'soccer', league: 'fifa.worldq.uefa' }, logo: LOGO(67), onlyTeams: BIG_NATIONS },
  { id: 'euro', sport: 'football', name: 'Euro', espn: { sport: 'soccer', league: 'uefa.euro' }, logo: LOGO(74), onlyTeams: BIG_NATIONS },
  { id: 'q-euro', sport: 'football', name: 'Qualifications Euro', espn: { sport: 'soccer', league: 'uefa.euroq' }, logo: LOGO(56), onlyTeams: BIG_NATIONS },
  // Rugby : XV de France
  { id: 'nations', sport: 'rugby', name: 'Championnat des Nations', espn: { sport: 'rugby', league: '17567' }, onlyTeams: ['FRA'] },
  { id: 'six', sport: 'rugby', name: 'Six Nations', espn: { sport: 'rugby', league: '180659' }, onlyTeams: ['FRA'] },
  { id: 'tests', sport: 'rugby', name: 'Tests internationaux', espn: { sport: 'rugby', league: '289234' }, onlyTeams: ['FRA'] },
  { id: 'rwc', sport: 'rugby', name: 'Coupe du monde de rugby', espn: { sport: 'rugby', league: '164205' }, onlyTeams: ['FRA'] },
  // Rugby : clubs
  { id: 'top14', sport: 'rugby', name: 'Top 14', espn: { sport: 'rugby', league: '270559' } },
  // Coupes d'Europe : uniquement les matchs des clubs français (clubs du Top 14)
  { id: 'rcc', sport: 'rugby', name: 'Champions Cup', espn: { sport: 'rugby', league: '271937' }, onlyTeamIds: frenchRugbyClubs },
  { id: 'rchc', sport: 'rugby', name: 'Challenge Cup', espn: { sport: 'rugby', league: '272073' }, onlyTeamIds: frenchRugbyClubs },
];

export const SPORTS = [
  { id: 'football', label: 'Foot' },
  { id: 'rugby', label: 'Rugby' },
] as const;

export const competitionById = (id: string) => COMPETITIONS.find((c) => c.id === id);

/** Compétition « équipes nationales » : on ne garde que les matchs des sélections listées (onlyTeams). */
export const isNational = (c: Competition) => !!c.onlyTeams;
