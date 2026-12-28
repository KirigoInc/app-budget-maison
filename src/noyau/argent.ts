/** Texte saisi vers centimes. Renvoie null si le texte n'est pas un montant. */
export function lireMontant(saisie: string): number | null {
  const m = /^(\d{1,9})?(?:[.,](\d{0,2}))?$/.exec(saisie.replace(/[\s\u00a0\u202f€]/g, ''));
  if (!m || (m[1] === undefined && !m[2])) return null;
  return Number(m[1] ?? 0) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

const rond = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const precis = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** 1250 -> « 12,50 € », 1200 -> « 12 € ». */
export const euros = (c: number) => (c % 100 ? precis : rond).format(c / 100);
/** Sans les centimes, pour les grands chiffres. */
export const eurosRonds = (c: number) => rond.format(Math.round(c / 100) + 0);
/** Pour préremplir un champ de saisie. */
export function montantSaisi(c: number | null): string {
  if (!c) return '';
  const reste = c % 100;
  return Math.trunc(c / 100) + (reste ? ',' + String(reste).padStart(2, '0') : '');
}
export const somme = <T,>(liste: readonly T[], f: (x: T) => number) => liste.reduce((t, x) => t + f(x), 0);
export const pourcent = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
