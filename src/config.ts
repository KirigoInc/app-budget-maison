/** Identifiants publics par nature, fournis à la construction (voir docs/mise-en-ligne.md). */
export const URL_API: string = import.meta.env.VITE_API_URL ?? '';
export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
export const VERSION_SCHEMA = 1;
/** Adresse exacte de l'appli : elle doit figurer dans les URI de redirection autorisés chez Google. */
export const adresseAppli = () => location.origin + import.meta.env.BASE_URL;
