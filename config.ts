// Connexion à la base Supabase du tournoi.
// Ces deux valeurs sont publiques (elles sont faites pour être dans l'appli) : la sécurité est assurée par la base (RLS).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://tywkhnlltdbhwtqokuzg.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_jyMv421Uke04gLvkIP2GQw_rZNcObst';

/**
 * Connexion Google (facultative). Passe à `true` seulement après avoir activé Google dans Supabase
 * (voir REPRISE.md, « Activer Google »). Tant que c'est `false`, les boutons Google sont cachés.
 */
export const GOOGLE_ENABLED = false;
