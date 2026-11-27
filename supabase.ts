import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Identifiant technique d'un joueur : le code à 6 chiffres sert de mot de passe. Doit rester identique à tcm_private.email_of(). */
export const emailOf = (playerId: string) => `${playerId.toLowerCase()}@joueurs.tcm-defi.fr`;

/** Message d'erreur lisible. */
export function errMsg(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Pas de connexion internet';
  if (/Invalid login credentials/i.test(m)) return 'Code incorrect';
  if (/should be different/i.test(m)) return 'Le nouveau code doit être différent de l’ancien';
  if (/rate limit|too many/i.test(m)) return 'Trop d’essais : attends quelques minutes';
  return m;
}
