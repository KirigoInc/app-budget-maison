import { useEffect, useRef, useState } from 'preact/hooks';
import { lireMontant, montantSaisi } from '../noyau/argent';

/** Champ enregistré tout seul, peu après la dernière frappe ou en le quittant. */
export function ChampDirect({ valeur, onChange, etiquette, classe = 'f', placeholder, decimal, max = 60, autoFocus }: {
  valeur: string; onChange: (v: string) => void; etiquette: string; classe?: string; placeholder?: string; decimal?: boolean; max?: number; autoFocus?: boolean;
}) {
  const [texte, setTexte] = useState<string | null>(null);
  const attente = useRef<{ texte: string; minuterie: ReturnType<typeof setTimeout> } | null>(null);
  const envoyer = useRef(onChange);
  envoyer.current = onChange;
  const ref = useRef<HTMLInputElement>(null);
  const vider = () => {
    if (!attente.current) return;
    clearTimeout(attente.current.minuterie);
    const t = attente.current.texte;
    attente.current = null;
    envoyer.current(t);
  };
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
    addEventListener('pagehide', vider);
    return () => { removeEventListener('pagehide', vider); vider(); };
  }, []);
  return (
    <input ref={ref} class={classe} aria-label={etiquette} placeholder={placeholder} maxLength={max} autoComplete="off" inputMode={decimal ? 'decimal' : undefined}
      value={texte ?? valeur}
      onInput={(e) => {
        const t = e.currentTarget.value;
        setTexte(t);
        if (attente.current) clearTimeout(attente.current.minuterie);
        attente.current = { texte: t, minuterie: setTimeout(vider, 400) };
      }}
      onBlur={() => { vider(); setTexte(null); }} />
  );
}

/** Variante pour un montant : une saisie illisible n'est pas enregistrée. */
export const MontantDirect = ({ valeur, onChange, ...reste }: { valeur: number | null; onChange: (c: number | null) => void; etiquette: string; placeholder?: string }) => (
  <ChampDirect {...reste} decimal max={10} valeur={montantSaisi(valeur)} onChange={(t) => {
    const c = t.trim() ? lireMontant(t) : null;
    if (c !== null || !t.trim()) onChange(c);
  }} />
);
export const Compteur = ({ valeur, unite, min = 1, max = 365, onChange, etiquette }: {
  valeur: number; unite: string; min?: number; max?: number; onChange: (n: number) => void; etiquette: string;
}) => (
  <div class="cnt" role="group" aria-label={etiquette}>
    <button type="button" aria-label={`${etiquette} : un de moins`} disabled={valeur <= min} onClick={() => onChange(valeur - 1)}>−</button>
    <b aria-live="polite">{valeur} {unite}</b>
    <button type="button" aria-label={`${etiquette} : un de plus`} disabled={valeur >= max} onClick={() => onChange(valeur + 1)}>+</button>
  </div>
);
