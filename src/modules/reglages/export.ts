import { parDate, partDe, rembourse } from '../../noyau/calculs';
import { aujourdhui } from '../../noyau/dates';
import { nomDe } from '../../noyau/magasin';
import type { Tables } from '../../noyau/types';

/** Une valeur de texte ne doit jamais devenir une formule dans un tableur. */
const texte = (t: string) => '"' + (/^[=+\-@\t]/.test(t) ? "'" + t : t).replaceAll('"', '""') + '"';
const montant = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** CSV pour un tableur français : point-virgule, virgule décimale. */
export function csvDepenses(t: Tables, nom = nomDe) {
  const categorie = new Map(t.Categories.map((c) => [c.id, c.nom]));
  const voyage = new Map(t.Voyages.map((v) => [v.id, v.nom]));
  const epargne = new Map(t.Epargne.map((e) => [e.id, e.nom]));
  const lignes = parDate(t.Depenses).map((d) => [
    d.date, texte(d.nom), texte(d.description), texte(categorie.get(d.categorie_id) ?? ''), texte(d.espace === 'commun' ? 'Commun' : nom(d.espace)),
    texte(d.paye_par ? nom(d.paye_par) : ''), montant(d.montant), montant(partDe(d, 'A')), montant(partDe(d, 'B')), montant(rembourse(t, d.id)), texte(voyage.get(d.voyage_id) ?? ''),
    d.montant_devise ? montant(d.montant_devise) : '', texte(d.devise), texte(epargne.get(d.epargne_id) ?? ''),
  ].join(';'));
  const tetes = ['Date', 'Nom', 'Description', 'Catégorie', 'Espace', 'Payé par', 'Montant', 'Part de ' + nom('A'), 'Part de ' + nom('B'), 'Remboursé', 'Voyage', 'Montant d’origine', 'Monnaie', 'Payé avec l’épargne'];
  return '\ufeff' + [tetes.map(texte).join(';'), ...lignes].join('\r\n') + '\r\n';
}

/** Partage natif sur téléphone, téléchargement sinon : une appli installée sur iPhone ne télécharge pas toujours. */
export async function exporter(t: Tables) {
  const fichier = new File([csvDepenses(t)], `depenses-${aujourdhui()}.csv`, { type: 'text/csv' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    await navigator.share({ files: [fichier] }).catch((e: Error) => { if (e.name !== 'AbortError') telecharger(fichier); });
  } else telecharger(fichier);
}
function telecharger(fichier: File) {
  const url = URL.createObjectURL(fichier);
  const a = Object.assign(document.createElement('a'), { href: url, download: fichier.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
