// Connexion à la base Supabase du tournoi.
// Ces deux valeurs sont publiques (elles sont faites pour être dans l'appli) : la sécurité est assurée par la base (RLS).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://tywkhnlltdbhwtqokuzg.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_jyMv421Uke04gLvkIP2GQw_rZNcObst';

/**
 * Connexion Google (facultative). Passe à `true` seulement après avoir activé Google dans Supabase
 * (voir REPRISE.md, « Activer Google »). Tant que c'est `false`, les boutons Google sont cachés.
 */
export const GOOGLE_ENABLED = false;

/** Clé publique des notifications push (la clé privée est dans la base, jamais dans l'appli). */
export const VAPID_PUBLIC_KEY = 'BLGS39v37aSgNfKOgZkO1mo5M-WLEh5O46AQII68lECtw3FN0GBhKpD6e4GQcH0uofcoHxT0sh02QJW6cnmRWCY';
