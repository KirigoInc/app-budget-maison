import { useEffect, useState } from 'preact/hooks';
import { Champ, Feuille, Retour } from '../../composants/ui';
import { dire } from '../../noyau/dates';
import { annoncer, etat, moi, modifier, nomDe, poser, seDeconnecter, synchroniser, trouver } from '../../noyau/magasin';
import { adresse } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import { appareils, creerCode, revoquer, type Appareil } from '../../noyau/session';
import type { Personne } from '../../noyau/types';
import { exporter } from './export';
import { Installer } from './Connexion';

function Reglages() {
  const [feuille, setFeuille] = useState<'' | 'noms' | 'code' | 'sortir'>('');
  const fermer = () => setFeuille('');
  return (
    <>
      <div class="head"><Retour vers={adresse('accueil')}>Accueil</Retour><h1>Réglages</h1></div>
      <section>
        <p class="s">Connecté en tant que {nomDe(moi())}.</p>
        <Installer />
        {etat.alertes.length > 0 && <>
          <h2>À corriger dans le fichier</h2>
          <p class="s">Ces lignes du Google Sheets sont ignorées tant qu’elles sont illisibles.</p>
          <ul>{etat.alertes.map((a) => <li key={a}>{a}</li>)}</ul>
        </>}
        <h2>Prénoms</h2>
        <button class="sec large" onClick={() => setFeuille('noms')}>{nomDe('A')} et {nomDe('B')} : modifier</button>
        <Appareils />
        <button class="sec large" onClick={() => setFeuille('code')}>Connecter un autre appareil</button>
        <h2>Données</h2>
        <p class="s">Tout est enregistré dans votre fichier Google Sheets partagé.{etat.sync === 'a_jour' && !etat.file.length && ' À jour.'}</p>
        <button class="sec large" onClick={() => void synchroniser()}>Synchroniser maintenant</button>
        <button class="sec large" onClick={() => void exporter(etat.tables)}>Exporter les dépenses (CSV)</button>
        <a class="sec large lien" href={adresse('categories')}>Catégories et budgets</a>
        <button class="large danger" onClick={() => setFeuille('sortir')}>Se déconnecter de cet appareil</button>
      </section>
      {feuille === 'noms' && <Noms onFermer={fermer} />}
      {feuille === 'code' && <CodeAppairage onFermer={fermer} />}
      {feuille === 'sortir' && (
        <Feuille titre="Se déconnecter ?" onFermer={fermer}>
          <p>{etat.file.length ? `${etat.file.length} modification(s) ne sont pas encore envoyées. Elles seront perdues.` : 'Tes données restent dans le fichier partagé.'}</p>
          <button class="pri" onClick={() => void seDeconnecter()}>Se déconnecter</button>
        </Feuille>
      )}
    </>
  );
}

function Noms({ onFermer }: { onFermer: () => void }) {
  const [noms, setNoms] = useState({ A: nomDe('A'), B: nomDe('B') });
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const annuler = modifier((['A', 'B'] as Personne[]).filter((p) => noms[p].trim()).map((p) => {
      const id = 'nom_' + p.toLowerCase();
      return poser('Reglages', id, { ...(trouver('Reglages', id) ? {} : { cle: id }), valeur: noms[p].trim() });
    }));
    onFermer();
    annoncer('Prénoms enregistrés', annuler);
  };
  return (
    <Feuille titre="Prénoms" onFermer={onFermer}>
      <form onSubmit={enregistrer}>
        <Champ titre="Première personne" value={noms.A} maxLength={20} onInput={(A) => setNoms({ ...noms, A })} />
        <Champ titre="Deuxième personne" value={noms.B} maxLength={20} onInput={(B) => setNoms({ ...noms, B })} />
        <div class="act"><button class="pri">Enregistrer</button></div>
      </form>
    </Feuille>
  );
}

const jourDe = (ms: number) => dire(new Date(ms).toISOString().slice(0, 10), { day: 'numeric', month: 'long' });

function Appareils() {
  const [liste, setListe] = useState<Appareil[] | null>(null);
  const [erreur, setErreur] = useState('');
  const jeton = etat.session?.jeton ?? '';
  const suivre = (p: Promise<Appareil[]>) => { p.then((l) => { setListe(l); setErreur(''); }, (e: Error) => setErreur(e.message)); };
  useEffect(() => suivre(appareils(jeton)), []);
  return (
    <>
      <h2>Mes appareils connectés</h2>
      {erreur ? <p class="s">{erreur}</p> : !liste ? <p class="s">Chargement…</p> : <div class="bulle liste">{liste.map((a) => (
        <div class="row" key={a.id}>
          <span class="ic" aria-hidden="true">{a.actuel ? '●' : '○'}</span>
          <span><b>{a.nom}</b><small>{a.actuel ? 'Cet appareil' : 'Utilisé le ' + jourDe(a.vue)}</small></span>
          {!a.actuel && <button class="danger" onClick={() => suivre(revoquer(jeton, a.id))} aria-label={'Déconnecter ' + a.nom}>Déconnecter</button>}
        </div>
      ))}</div>}
    </>
  );
}

function CodeAppairage({ onFermer }: { onFermer: () => void }) {
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  useEffect(() => { creerCode(etat.session?.jeton ?? '').then((r) => setCode(r.code), (e: Error) => setErreur(e.message)); }, []);
  return (
    <Feuille titre="Connecter un autre appareil" onFermer={onFermer}>
      <p>Sur l’autre appareil ou dans l’appli installée, touche « J’ai un code de connexion » et saisis :</p>
      {erreur ? <p class="err" role="alert">{erreur}</p> : <p class="code" role="status">{code ? code.slice(0, 4) + ' ' + code.slice(4) : '…'}</p>}
      <p class="s">Il sert une seule fois et expire dans 5 minutes. Il ouvre ton compte : ne le donne à personne d’autre.</p>
    </Feuille>
  );
}

export const reglages: Module = {
  id: 'reglages', titre: 'Réglages', icone: 'reglages', tables: ['Reglages'], routes: { reglages: Reglages },
};
