import { useEffect, useRef } from 'preact/hooks';

/** Grand montant centré. La largeur suit la saisie. */
export function GrandMontant({ valeur, onInput, autoFocus, devise }: { valeur: string; onInput: (v: string) => void; autoFocus?: boolean; /** Code de la monnaie, si ce n'est pas l'euro. */ devise?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, []);
  return (
    <label class="amt">
      <input ref={ref} name="montant" inputMode="decimal" autoComplete="off" placeholder="0" maxLength={11} value={valeur} aria-label={`Montant en ${devise || 'euros'}`}
        style={{ width: Math.max(1, valeur.length) * 0.62 + 0.15 + 'em' }} onInput={(e) => onInput(e.currentTarget.value)} />&nbsp;{devise ? <span class="unite">{devise}</span> : '€'}
    </label>
  );
}
