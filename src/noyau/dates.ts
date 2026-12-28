/** Les dates circulent en AAAA-MM-JJ. Les calculs se font en UTC, donc sans changement d'heure. */
const utc = (j: string) => new Date(j + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

export const aujourdhui = (maintenant = new Date()) => paris.format(maintenant);
export const moisDe = (jour: string) => jour.slice(0, 7);
export function ajouterJours(jour: string, n: number) {
  const d = utc(jour);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function ajouterMois(mois: string, n: number) {
  const d = utc(mois + '-01');
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d).slice(0, 7);
}
export const joursDuMois = (mois: string) => Number(ajouterJours(ajouterMois(mois, 1) + '-01', -1).slice(8));
/** 0 pour lundi, 6 pour dimanche. */
export const rangSemaine = (jour: string) => (utc(jour).getUTCDay() + 6) % 7;

export function dire(jour: string, format: Intl.DateTimeFormatOptions) {
  return utc(jour).toLocaleDateString('fr-FR', { ...format, timeZone: 'UTC' }).replace(/(^|\s)1 (?=[a-zéû])/, '$11er ');
}
export const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const direMois = (mois: string) => dire(mois + '-01', { month: 'long', year: 'numeric' });
export const nomMois = (mois: string) => dire(mois + '-01', { month: 'long' });
/** « de décembre », « d'octobre ». */
export const deMois = (mois: string) => (/^[aeiouéô]/.test(nomMois(mois)) ? 'd’' : 'de ') + nomMois(mois);
export function direJour(jour: string, auj = aujourdhui()) {
  if (jour === auj) return 'Aujourd’hui';
  if (jour === ajouterJours(auj, -1)) return 'Hier';
  const annee = jour.slice(0, 4) === auj.slice(0, 4) ? {} : ({ year: 'numeric' } as const);
  return majuscule(dire(jour, { weekday: 'long', day: 'numeric', month: 'long', ...annee }));
}
