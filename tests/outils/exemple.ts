import { completer } from '../../src/noyau/rejeu';
import type { Tables } from '../../src/noyau/types';

/** Données d'exemple de la maquette, avec des noms fictifs. Décembre 2026, vues par Alice (A). */
type D = [id: string, date: string, nom: string, cat: string, montant: number, espace: string, paye: string, plus?: object];
const D: D[] = [
  ['d1', '2026-12-03', 'Loyer', 'logement', 95000, 'commun', 'A'], ['d2', '2026-12-04', 'Salle de sport', 'loisirs', 3500, 'A', 'A'],
  ['d3', '2026-12-05', 'Électricité', 'logement', 8400, 'commun', 'B'], ['d4', '2026-12-06', 'Supermarché', 'courses', 9640, 'commun', 'B'],
  ['d5', '2026-12-07', 'Coiffeur', 'divers', 4800, 'B', 'B'], ['d6', '2026-12-08', 'Hôtel à Lyon', 'transport', 11200, 'A', 'A', { a_rembourser: true, description: 'Déplacement professionnel, une nuit' }],
  ['d7', '2026-12-09', 'Pharmacie', 'sante', 1750, 'B', 'B'], ['d8', '2026-12-10', 'Train pour Lyon', 'transport', 8400, 'A', 'A', { a_rembourser: true }],
  ['d9', '2026-12-12', 'Restaurant', 'loisirs', 5800, 'commun', 'B'], ['d10', '2026-12-13', 'Supermarché', 'courses', 11275, 'commun', 'A'],
  ['d11', '2026-12-14', 'Librairie', 'loisirs', 2200, 'B', 'B'], ['d12', '2026-12-15', 'Essence', 'transport', 6200, 'commun', 'A'],
  ['d13', '2026-12-16', 'Chaussures', 'divers', 8900, 'A', 'A'], ['d14', '2026-12-18', 'Cadeaux des familles', 'cadeaux', 18700, 'commun', 'A', { part_a: 11000 }],
  ['d15', '2026-12-19', 'Cinéma', 'loisirs', 2300, 'commun', 'A'], ['d16', '2026-12-20', 'Supermarché', 'courses', 13820, 'commun', 'B'],
  ['d17', '2026-12-21', 'Cadeau pour Hugo', 'cadeaux', 4500, 'B', 'B'], ['d30', '2026-12-22', 'Cadeau pour Bob', 'cadeaux', 8500, 'A', 'A', { cache_par: 'A', description: 'Bracelet' }],
  ['d18', '2026-12-23', 'Repas de Noël', 'courses', 16450, 'commun', 'A'],
  ['d19', '2026-12-26', 'Essence et péages', 'transport', 6400, 'commun', 'A', { voyage_id: 'v3' }], ['d20', '2026-12-26', 'Raclette au village', 'loisirs', 5200, 'commun', 'B', { voyage_id: 'v3' }],
  ['d21', '2026-10-18', 'Studio à Annecy', 'logement', 35000, 'commun', 'B', { voyage_id: 'v3' }],
  ['d22', '2026-08-20', 'Billets d’avion', 'transport', 31200, 'commun', 'A', { voyage_id: 'v2' }], ['d23', '2026-10-09', 'Appartement Lisbonne', 'logement', 38000, 'commun', 'B', { voyage_id: 'v2' }],
  ['d24', '2026-10-11', 'Restaurants', 'loisirs', 28600, 'commun', 'A', { voyage_id: 'v2' }], ['d25', '2026-10-12', 'Tramway et musées', 'loisirs', 7400, 'commun', 'B', { voyage_id: 'v2' }],
];
const L = (voyage_id: string, etape_id: string, nom: string, euros: number, mode = 'jour') => ({ id: `${voyage_id}-${etape_id}-${nom}`, rev: 1, voyage_id, etape_id, nom, montant: euros * 100, mode });

export function exemple(): Tables {
  const t = completer({
    Reglages: [{ id: 'nom_a', rev: 1, cle: 'nom_a', valeur: 'Alice' }, { id: 'nom_b', rev: 1, cle: 'nom_b', valeur: 'Bob' }],
    Categories: [['logement', 'Logement', 105000], ['courses', 'Courses', 50000], ['transport', 'Transport', 15000], ['loisirs', 'Loisirs', 20000], ['sante', 'Santé', 6000], ['cadeaux', 'Cadeaux', 25000], ['divers', 'Divers', 10000]]
      .map(([id, nom, budget], i) => ({ id, rev: 1, nom, icone: id, budget, ordre: i + 1 })) as object[],
    Depenses: D.map(([id, date, nom, categorie_id, montant, espace, paye_par, plus]) => ({
      id, rev: 1, date, nom, categorie_id, montant, espace, paye_par, part_a: espace === 'commun' ? Math.round(montant / 2) : 0, ...plus,
    })),
    Revenus: [
      { id: 'r1', rev: 1, date: '2026-12-01', personne: 'A', type: 'salaire', montant: 215000 }, { id: 'r2', rev: 1, date: '2026-12-01', personne: 'B', type: 'salaire', montant: 208000 },
      { id: 'r3', rev: 1, date: '2026-12-22', personne: 'A', type: 'entreprise', montant: 8400, depense_id: 'd8' }, { id: 'r4', rev: 1, date: '2026-12-24', personne: 'B', type: 'cadeau', montant: 10000 },
    ],
    Voyages: [{ id: 'v4', rev: 1, nom: 'Italie', depart: '2027-06-12' }, { id: 'v3', rev: 1, nom: 'Annecy', depart: '2026-12-26' }, { id: 'v2', rev: 1, nom: 'Lisbonne', depart: '2026-10-09' }],
    Etapes: [
      { id: 'e1', rev: 1, voyage_id: 'v4', ville: 'Rome', jours: 4, ordre: 1 }, { id: 'e2', rev: 1, voyage_id: 'v4', ville: 'Florence', jours: 3, ordre: 2 },
      { id: 'e3', rev: 1, voyage_id: 'v3', ville: 'Annecy', jours: 5, ordre: 1 }, { id: 'e4', rev: 1, voyage_id: 'v2', ville: 'Lisbonne', jours: 4, ordre: 1 },
    ],
    Voyage_lignes: [
      L('v4', '', 'Avion', 600, 'fixe'), L('v4', '', 'Voiture', 350, 'fixe'), L('v4', 'e1', 'Logement', 90), L('v4', 'e1', 'Repas', 50), L('v4', 'e2', 'Logement', 100), L('v4', 'e2', 'Repas', 50),
      L('v3', '', 'Essence et péages', 120, 'fixe'), L('v3', 'e3', 'Logement', 70), L('v3', 'e3', 'Repas', 40),
      L('v2', '', 'Avion', 320, 'fixe'), L('v2', 'e4', 'Logement', 95), L('v2', 'e4', 'Repas', 60),
    ],
  });
  // Les mois précédents sont soldés : dans la maquette, seul décembre reste à régler.
  const avant = t.Depenses.filter((d) => d.date < '2026-12').reduce((s, d) => s + (d.paye_par === 'A' ? d.montant : 0) - d.part_a!, 0);
  t.Reglements = [{ id: 's1', rev: 1, date: '2026-11-30', de: avant > 0 ? 'B' : 'A', montant: Math.abs(avant) }];
  return t;
}
