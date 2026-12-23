import { isHex } from './goal';

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const SURFACE = lum(rgb('17191e'));
export const contrast = (hex: string) => (lum(rgb(hex)) + 0.05) / (SURFACE + 0.05);

/** Couleur de club lisible sur les cartes sombres : éclaircie juste assez (contraste 3:1). Sans couleur : gris clair. */
export function readable(hex?: string): string {
  if (!isHex(hex)) return '#aeb4c0';
  let c = rgb(hex);
  const out = () => c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < 20 && contrast(out()) < 3; i++) c = c.map((v) => v + (255 - v) * 0.1);
  return `#${out()}`;
}
