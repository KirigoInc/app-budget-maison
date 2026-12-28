import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { pourcent } from '../noyau/argent';
import { Icone } from './icones';

type Option<V> = readonly [V, string];

/** Choix exclusif, toujours visible en entier. */
export function Segment<V extends string | number | boolean>({ valeur, options, onChange, etiquette }: {
  valeur: V; options: readonly Option<V>[]; onChange: (v: V) => void; etiquette: string;
}) {
  return (
    <div class="seg" role="group" aria-label={etiquette}>
      {options.map(([v, t]) => (
        <button type="button" key={String(v)} aria-pressed={v === valeur} onClick={() => onChange(v)}>{t}</button>
      ))}
    </div>
  );
}

export const Barre = ({ valeur, max, alerte, nue }: { valeur: number; max: number; alerte?: boolean; nue?: boolean }) => (
  <div class={'bar' + (nue ? ' nue' : '') + (alerte ? ' alerte' : '')}><i style={{ width: pourcent(valeur, max) + '%' }} /></div>
);

/** Anneau des grandes cartes. Décoratif : les montants sont toujours écrits à côté. */
export const Anneau = ({ valeur, max, alerte }: { valeur: number; max: number; alerte?: boolean }) => max > 0 ? (
  <div class={'anneau' + (alerte ? ' alerte' : '')} aria-hidden="true">
    <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" />
      {valeur > 0 && <circle class="part" cx="50" cy="50" r="42" pathLength={100} stroke-dasharray={`${pourcent(valeur, max)} 100`} />}</svg>
    <b>{Math.max(0, Math.floor((valeur / max) * 100))} %</b>
  </div>
) : null;

export const Point = ({ espace }: { espace: string }) => <i class={'dot d-' + espace} />;

export function Champ({ titre, aide, erreur, ...props }: {
  titre: string; aide?: string; erreur?: string; value: string; onInput: (v: string) => void;
  name?: string; inputMode?: 'decimal'; maxLength?: number; placeholder?: string; autoFocus?: boolean; autoComplete?: string;
}) {
  const id = useId();
  const { onInput, autoFocus, ...reste } = props;
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, []);
  return (
    <div>
      <label for={id}><small>{titre}</small></label>
      <input ref={ref} class="f" id={id} autoComplete="off" {...reste} onInput={(e) => onInput(e.currentTarget.value)}
        aria-invalid={erreur ? true : undefined} aria-describedby={erreur ? id + '-e' : aide ? id + '-a' : undefined} />
      {aide && <small class="aide" id={id + '-a'}>{aide}</small>}
      {erreur && <p class="err gauche" id={id + '-e'} role="alert">{erreur}</p>}
    </div>
  );
}

export const Case = ({ coche, onChange, children }: { coche: boolean; onChange: (v: boolean) => void; children: ComponentChildren }) => (
  <label class="case"><input type="checkbox" checked={coche} onChange={(e) => onChange(e.currentTarget.checked)} /><span>{children}</span></label>
);

/** Feuille du bas. S'ouvre au montage ; le bouton retour d'Android et Échap la ferment. */
export function Feuille({ titre, entete, onFermer, children }: {
  titre: string; entete?: ComponentChildren; onFermer: () => void; children: ComponentChildren;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={titre} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onFermer(); } }}
      onClick={(e) => { if (e.target === ref.current) onFermer(); }}>
      <div class="feuille">
        <div class="top">{entete ?? <h2 class="titre">{titre}</h2>}
          <button type="button" class="rond" onClick={onFermer} aria-label="Fermer"><Icone nom="croix" /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export const Retour = ({ vers, children }: { vers: string; children: ComponentChildren }) => (
  <a class="retour" href={vers}>‹ {children}</a>
);
