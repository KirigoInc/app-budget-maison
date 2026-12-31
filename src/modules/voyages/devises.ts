import { appeler } from '../../noyau/api';
import { etat } from '../../noyau/magasin';

/** Monnaies proposées : celles que cote la Banque centrale européenne, puis d'autres destinations courantes, sans taux officiel. */
export const DEVISES = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
  'AED', 'ALL', 'ARS', 'CLP', 'COP', 'CRC', 'EGP', 'GEL', 'JOD', 'KES', 'LKR', 'MAD', 'MUR', 'NPR', 'PEN', 'RSD', 'TND', 'TWD', 'TZS', 'VND', 'XOF', 'XPF',
];
const noms = new Intl.DisplayNames('fr', { type: 'currency' });
export const nomDevise = (code: string) => { try { return noms.of(code) ?? code; } catch { return code; } };

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
/** 45000 -> « 450 THB ». */
export const enDevise = (centimes: number, devise: string) => `${nombre.format(centimes / 100)} ${devise}`;

/** « 1 € = 38,5 » : nombre positif, ou null. */
export function lireTaux(saisie: string): number | null {
  const t = saisie.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  const n = /^\d{1,7}(\.\d{1,6})?$/.test(t) ? Number(t) : 0;
  return n > 0 ? n : null;
}
export const versEuros = (montant: number, taux: number) => Math.round(montant / taux);
export const versDevise = (montant: number, taux: number) => Math.round(montant * taux);

/** Taux officiel du jour, demandé au script. */
export const tauxDuJour = (devise: string) => appeler<{ taux: string; date: string }>('taux', { session: etat.session?.jeton ?? '', devise });
