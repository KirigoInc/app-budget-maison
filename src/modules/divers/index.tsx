import { useState } from 'preact/hooks';
import { ChampDirect } from '../../composants/direct';
import { Dossier } from '../../composants/dossier';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { Anneau, Barre, Case, Champ, Feuille, Retour, Segment } from '../../composants/ui';
import { euros, eurosRonds, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { annoncer, autre, etat, modifier, moi, nomDe, nouvelId, poser, retirer } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Espace, EtatLigne, Projet, ProjetLigne } from '../../noyau/types';
import { depense } from '../depenses/donnees';
import { optionsEspace } from '../depenses/Formulaire';
import { depensesLibres, empechement, enregistrerLigne, lignesDuProjet, lignesOrphelines, prixPaye, projet, supprimerProjet, type Saisie } from './donnees';

type Modele = Projet['modele'];
const ETATS: Record<Modele, [EtatLigne, string, string][]> = {
  cadeaux: [['a_faire', 'Idée', 'Idées'], ['achete', 'Acheté', 'Achetés'], ['offert', 'Offert', 'Offerts']],
  liste: [['a_faire', 'À acheter', 'À acheter'], ['achete', 'Acheté', 'Achetés']],
};

function Divers({ suite }: { suite: string[] }) {
  const choisi = projet(suite[0] ?? '');
  if (choisi) return <DetailProjet projet={choisi} />;
  const orphelines = lignesOrphelines();
  return (
    <>
      <div class="head"><Retour vers={adresse('projets')}>Projets</Retour><h1>Divers</h1></div>
      <section style={{ paddingTop: '12px' }}>
        {[...etat.tables.Projets].reverse().map((p) => {
          const l = lignesDuProjet(p.id);
          const [paye, prevu] = [somme(l, (x) => prixPaye(etat.tables, x)), somme(l, (x) => x.prevu ?? 0)];
          return <a class="carte" key={p.id} href={adresse('divers', p.id)}><b>{p.nom}</b>
            <small>{l.filter((x) => x.etat !== 'a_faire').length} sur {l.length} achetés</small><Barre valeur={paye} max={prevu} />
            <small><b class="n">{euros(paye)}</b> dépensés sur {euros(prevu)} prévus</small></a>;
        })}
        {!etat.tables.Projets.length && <p>Aucun projet pour le moment.</p>}
        <button class="sec large" onClick={() => montrer(() => <CreerProjet />)}>Créer un projet</button>
        {orphelines.length > 0 && <><h2>Sans projet</h2><p class="s">Le projet de ces surprises a été supprimé.</p>
          <div class="bulle liste">{orphelines.map((l) => <Ligne key={l.id} ligne={l} modele="cadeaux" nom="" />)}</div></>}
      </section>
    </>
  );
}

function DetailProjet({ projet: p }: { projet: Projet }) {
  const lignes = lignesDuProjet(p.id);
  const paye = somme(lignes, (l) => prixPaye(etat.tables, l));
  const prevu = somme(lignes, (l) => l.prevu ?? 0);
  return (
    <>
      <div class="hero"><Retour vers={adresse('divers')}>Divers</Retour>
        <ChampDirect classe="vn" etiquette="Nom du projet" placeholder="Nom du projet" valeur={p.nom} max={40} onChange={(nom) => nom.trim() && modifier([poser('Projets', p.id, { nom: nom.trim() })])} />
        <div class="bulle tete"><div><p class="big n">{eurosRonds(paye)}</p>
        <small>{euros(prevu)} prévus. {paye > prevu ? `Dépassé de ${euros(paye - prevu)}` : `Reste ${euros(prevu - paye)}`}.</small></div><Anneau valeur={paye} max={prevu} alerte={paye > prevu} /></div></div>
      <section>
        {ETATS[p.modele].map(([e, , titre]) => {
          const l = lignes.filter((x) => (x.etat === 'offert' && p.modele === 'liste' ? 'achete' : x.etat) === e);
          return l.length > 0 && <div key={e}><h2>{titre}</h2><div class="bulle liste">{l.map((x) => <Ligne key={x.id} ligne={x} modele={p.modele} nom={p.nom} />)}</div></div>;
        })}
        {!lignes.length && <p style={{ marginTop: '24px' }}>La liste est vide. Ajoute une première ligne.</p>}
        <button class="pri large" onClick={() => montrer(() => <FicheLigne projet={p} />)}>{p.modele === 'cadeaux' ? 'Ajouter un cadeau' : 'Ajouter une ligne'}</button>
        <button class="large danger" onClick={() => { const annuler = supprimerProjet(p.id); aller('divers'); annoncer('Projet supprimé, dépenses conservées', annuler); }}>Supprimer ce projet</button>
      </section>
    </>
  );
}

function Ligne({ ligne: l, modele, nom }: { ligne: ProjetLigne; modele: Modele; nom: string }) {
  const paye = prixPaye(etat.tables, l);
  const cadeaux = modele === 'cadeaux';
  return (
    <button class="row" onClick={() => montrer(() => <FicheLigne projet={{ id: l.projet_id, modele, nom }} ligne={l} />)}>
      <Pastille nom={l.cache_par ? 'cache' : cadeaux ? 'cadeaux' : 'liste'} />
      <span><b>{(cadeaux ? l.pour_qui : l.quoi) || 'Sans nom'}</b>{cadeaux && l.quoi && <small>{l.quoi}</small>}{l.cache_par && <small>Caché à {nomDe(autre(l.cache_par))}</small>}</span>
      <span class="fin"><b class="n">{euros(paye || (l.prevu ?? 0))}</b><small class={paye > (l.prevu ?? 0) && l.prevu ? 'over' : ''}>{!paye ? 'prévus' : l.prevu ? euros(l.prevu) + ' prévus' : 'payés'}</small></span>
    </button>
  );
}

function FicheLigne({ projet: p, ligne: l }: { projet: Pick<Projet, 'id' | 'modele' | 'nom'>; ligne?: ProjetLigne }) {
  const cadeaux = p.modele === 'cadeaux';
  const dejaReliee = l?.depense_id ? depense(l.depense_id) : undefined;
  const [qui, setQui] = useState(l?.pour_qui ?? '');
  const [quoi, setQuoi] = useState(l?.quoi ?? '');
  const [prevu, setPrevu] = useState(montantSaisi(l?.prevu ?? null));
  const [avancement, setAvancement] = useState<EtatLigne>(l?.etat ?? 'a_faire');
  const [prix, setPrix] = useState(montantSaisi(dejaReliee?.montant ?? l?.prix_hors_depenses ?? null));
  const [cache, setCache] = useState(!!l?.cache_par);
  const [lien, setLien] = useState<Saisie['lien']>(l?.prix_hors_depenses ? 'aucune' : 'nouvelle');
  const [espace, setEspace] = useState<Espace>('commun');
  const [erreur, setErreur] = useState('');
  const lautre = nomDe(autre());
  const achete = avancement !== 'a_faire';
  const cacheEffectif = cadeaux && cache && avancement !== 'offert';

  const enregistrer = (e: Event) => {
    e.preventDefault();
    const [mPrevu, mPrix] = [prevu, achete ? prix : ''].map((x) => (x.trim() ? lireMontant(x) : 0));
    if (!(cadeaux ? qui : quoi).trim()) return setErreur(cadeaux ? 'Indique pour qui est ce cadeau.' : 'Indique de quoi il s’agit.');
    if (mPrevu === null || mPrix === null) return setErreur('Un des montants n’est pas lisible.');
    const s: Saisie = { pour_qui: qui.trim(), quoi: quoi.trim(), prevu: mPrevu || null, etat: avancement, prix: mPrix ?? 0, cache: cadeaux && cache, lien, espace };
    const souci = empechement(s, dejaReliee ?? (achete ? depense(lien) : undefined), moi());
    if (souci) return setErreur(souci);
    const annuler = enregistrerLigne(p, l, s);
    fermerFeuille();
    annoncer(achete && s.prix && lien === 'nouvelle' && !dejaReliee ? 'Enregistré, dépense ajoutée' : 'Enregistré', annuler);
  };
  return (
    <Feuille titre={l ? 'Modifier' : cadeaux ? 'Ajouter un cadeau' : 'Ajouter une ligne'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        {cadeaux && <Champ titre="Pour qui ?" value={qui} onInput={setQui} maxLength={40} autoFocus={!l} />}
        <Champ titre={cadeaux ? 'Idée de cadeau' : 'Quoi ?'} value={quoi} onInput={setQuoi} maxLength={60} autoFocus={!l && !cadeaux} />
        <Champ titre="Budget prévu, en euros" value={prevu} onInput={setPrevu} inputMode="decimal" />
        <div><small>Où en est-on ?</small><Segment etiquette="État" valeur={avancement} options={ETATS[p.modele].map(([e, t]) => [e, t] as const)}
          onChange={(e) => { setAvancement(e); if (e !== 'a_faire' && !prix) setPrix(prevu); }} /></div>
        {cadeaux && avancement !== 'offert' && <div><Case coche={cache} onChange={setCache}>Cacher à {lautre} jusqu’à « Offert »</Case>
          <small>Caché dans l’appli, mais toujours lisible dans votre fichier Google Sheets.</small></div>}
        {cadeaux && cache && avancement === 'offert' && <p class="s">{lautre} verra ce cadeau et sa dépense.</p>}
        {achete && <>
          <Champ titre="Prix payé, en euros" value={prix} onInput={setPrix} inputMode="decimal" />
          {dejaReliee ? <p class="s">Relié à la dépense « {dejaReliee.nom} ».</p> : <>
            <div><label for="relier"><small>Dans les dépenses</small></label>
              <select class="f" id="relier" value={lien} onChange={(e) => {
                const v = e.currentTarget.value;
                setLien(v);
                const d = depense(v);
                if (d) setPrix(montantSaisi(d.montant));
              }}>
                <option value="nouvelle">Créer la dépense</option>
                {depensesLibres(p.modele).map((d) => <option key={d.id} value={d.id}>Déjà saisie : {d.nom}, {euros(d.montant)}</option>)}
                <option value="aucune">Ne pas la compter</option>
              </select></div>
            {lien === 'nouvelle' && (cacheEffectif ? <p class="s">La dépense ira dans l’espace de {nomDe(moi())}, sans que {lautre} la voie.</p>
              : <div><small>Dépense de</small><Segment etiquette="Dépense de" valeur={espace} options={optionsEspace()} onChange={setEspace} /></div>)}
          </>}
        </>}
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {l && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([retirer('Projet_lignes', l.id)]);
            fermerFeuille();
            annoncer(dejaReliee ? 'Ligne supprimée, dépense conservée' : 'Ligne supprimée', annuler);
          }}>Supprimer</button>}
          <button class="pri">Enregistrer</button></div>
      </form>
    </Feuille>
  );
}

function CreerProjet() {
  const [nom, setNom] = useState('');
  const [modele, setModele] = useState<Modele>('cadeaux');
  const [erreur, setErreur] = useState('');
  return (
    <Feuille titre="Créer un projet" onFermer={fermerFeuille}>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!nom.trim()) return setErreur('Donne un nom au projet.');
        const id = nouvelId();
        const annuler = modifier([poser('Projets', id, { nom: nom.trim(), modele })]);
        fermerFeuille();
        aller('divers', id);
        annoncer('Projet créé', annuler);
      }}>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={40} placeholder="Anniversaire de Léa, jardin…" erreur={erreur} autoFocus />
        <div><small>Modèle</small><Segment etiquette="Modèle" valeur={modele} options={[['cadeaux', 'Cadeaux'], ['liste', 'Liste simple']]} onChange={setModele} />
          <small class="aide">{modele === 'cadeaux' ? 'Une ligne par personne, avec une idée, un budget et un état.' : 'Une ligne par achat, avec un budget et un état.'}</small></div>
        <div class="act"><button class="pri">Créer</button></div>
      </form>
    </Feuille>
  );
}

const DossierDivers = () => {
  const p = etat.tables.Projets;
  return <Dossier vers={adresse('divers')} icone="cadeaux" titre="Divers" nombre={p.length} detail={p.at(-1)?.nom ?? ''} />;
};
export const divers: Module = { id: 'divers', titre: 'Divers', icone: 'cadeaux', tables: ['Projets', 'Projet_lignes'], routes: { divers: Divers }, onglet: 'projets', carteProjets: DossierDivers };
