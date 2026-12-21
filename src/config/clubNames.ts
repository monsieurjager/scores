import type { SportId } from '../types';

/** Noms de clubs corrigés ou raccourcis (clé « sport:identifiant ESPN ») : [nom complet, nom court des petites cartes]. */
const CLUBS: Record<string, [string, string?]> = {
  'football:83': ['Barça'],
  'football:86': ['Real Madrid', 'Real'],
  'football:89': ['Real Sociedad', 'Sociedad'],
  'football:110': ['Inter'],
  'football:122': ['Cologne'],
  'football:126': ['Fribourg'],
  'football:125': ['Francfort'],
  'football:598': ['Union Berlin'],
  'football:160': ['Paris Saint-Germain', 'PSG'],
  'football:174': ['AS Monaco', 'Monaco'],
  'football:384': ['Crystal Palace', 'Palace'],
  'football:393': ['Nottingham Forest', 'Forest'],
  'football:367': ['Tottenham'],
  'football:3236': ['Le Havre'],
  'rugby:25916': ['Castres Olympique', 'Castres'],
  'rugby:25917': ['Clermont'],
  'rugby:25918': ['Montpellier'],
  'rugby:25921': ['Stade Français'],
  'rugby:25922': ['Stade Toulousain', 'Toulouse'],
  'rugby:289546': ['Stade Toulousain', 'Toulouse'],
  'rugby:143737': ['Bordeaux-Bègles', 'Bordeaux'],
  'rugby:126831': ['Bordeaux-Bègles', 'Bordeaux'],
};

export const clubName = (sport: SportId, id: string, fallback: string) => CLUBS[`${sport}:${id}`]?.[0] ?? fallback;
export const clubShort = (sport: SportId, id: string) => CLUBS[`${sport}:${id}`]?.[1];

/** Couleurs mal renseignées par ESPN (noir, blanc ou bleu passe-partout). */
const COLORS: Record<string, string> = {
  'football:160': '1B3F8B',
  'football:176': '2FAEE0',
  'rugby:25922': 'C8102E',
  'rugby:289546': 'C8102E',
  'rugby:25916': '1C63B8',
  'rugby:143737': '7A1F3D',
  'rugby:126831': '7A1F3D',
};
export const clubColor = (sport: SportId, id: string) => COLORS[`${sport}:${id}`];
