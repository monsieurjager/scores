// Logos d'équipes : corrections des erreurs d'ESPN.
// - ESPN donne parfois un drapeau de pays comme logo de club (Perpignan → États-Unis, Vannes → Vanuatu) : jamais de drapeau pour un club.
// - Certains clubs existent sous deux identifiants ESPN, dont un sans logo : on reprend le logo de l'autre.
// - Club sans aucun logo chez ESPN : pastille aux initiales (voir initials()).

const RUGBY = (id: number) => `https://a.espncdn.com/i/teamlogos/rugby/teams/500/${id}.png`;

/** Identifiant sans logo → identifiant du même club qui en a un. */
const RUGBY_ALIAS: Record<string, number> = {
  '126831': 143737, // Bordeaux → Union Bordeaux-Bègles
  '289852': 143736, // LOU Rugby → Lyon
  '289568': 143736, // Lyon Rugby → Lyon
  '289553': 270567, // Section Paloise → Pau
  '289564': 270567,
  '289546': 25922, // Stade Toulousain
  '289506': 25900, // Gloucester
  '289563': 25906, // Newcastle
  '289507': 25968, // Ospreys
  '289566': 25966, // Scarlets
  '289512': 25951, // Edinburgh
  '289508': 25923, // Connacht
  '289567': 25965, // Cardiff
  '289573': 167124, // Zebre
  '289513': 25961, // Sharks
  '289562': 25958, // Lions
};

/** Logo fiable pour une équipe (ou undefined → pastille aux initiales). */
export function fixLogo(sport: 'football' | 'rugby', id: string, logo: string | undefined, national: boolean): string | undefined {
  if (sport === 'rugby' && RUGBY_ALIAS[id]) return RUGBY(RUGBY_ALIAS[id]);
  if (!logo) return undefined;
  const url = logo.replace(/^http:/, 'https:');
  if (!national && /\/countries\//.test(url)) return undefined; // drapeau à la place d'un logo de club
  return url;
}

/** Initiales d'une équipe sans logo : « US Montauban » → USM, « RC Vannes » → RCV, « Perpignan » → PER. */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\d ]/gu, ' ').split(/\s+/).filter(Boolean);
  const acro = words.filter((w) => w.length <= 3 && w === w.toUpperCase());
  if (acro.length && words.length > acro.length) return (acro.join('') + words.find((w) => !acro.includes(w))![0]).toUpperCase().slice(0, 4);
  const main = words.find((w) => w.length > 3) ?? words[0] ?? '?';
  return main.slice(0, 3).toUpperCase();
}

/** Logo ESPN redimensionné côté ESPN (≈ 7 Ko au lieu de 60 Ko), à 3× la taille affichée pour les écrans Retina. */
export function sizedLogo(url: string, size: number): string {
  const m = /^https:\/\/a\.espncdn\.com(\/i\/.+\.png)$/.exec(url);
  if (!m) return url;
  const px = size <= 24 ? 72 : size <= 48 ? 128 : 220; // 128 px couvre l'écusson de carte (direct ou compact) en Retina
  return `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${px}&h=${px}`;
}
