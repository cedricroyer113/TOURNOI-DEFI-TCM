import { VAPID_PUBLIC_KEY } from './config';
import { errMsg, supabase } from './supabase';

/** Notifications push : abonnement du téléphone (Web Push + service worker sw.js). */
export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhone / iPad : le push ne marche que si l'appli a été ajoutée à l'écran d'accueil. */
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}

const toKey = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const b64url = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '');

async function registration() {
  return Promise.race([
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Le service de notifications ne démarre pas. Ferme puis relance l’application.')), 8000)),
  ]);
}

/** Ce téléphone reçoit-il les notifications de ce joueur ? */
export async function pushStatus(): Promise<'unsupported' | 'denied' | 'on' | 'off'> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await Promise.race([registration(), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (!sub) return 'off';
    const { data } = await supabase.rpc('has_push_subscription', { endpoint: sub.endpoint });
    return data ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

/** Active les notifications sur ce téléphone. Renvoie un message d'erreur, ou null si tout va bien. */
export async function enablePush(): Promise<string | null> {
  if (!pushSupported()) {
    return isIos() && !isStandalone()
      ? 'Sur iPhone : ajoute d’abord l’appli à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-la depuis l’icône.'
      : 'Ce téléphone ou ce navigateur ne gère pas les notifications.';
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'Notifications refusées. Autorise-les dans les réglages du téléphone pour cette appli.';
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC_KEY) }));
    const { error } = await supabase.rpc('save_push_subscription', { endpoint: sub.endpoint, p256dh: b64url(sub.getKey('p256dh')), auth: b64url(sub.getKey('auth')) });
    return error ? errMsg(error) : null;
  } catch (e) {
    return errMsg(e);
  }
}

/** Coupe les notifications sur ce téléphone. */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await supabase.rpc('delete_push_subscription', { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch {
    /* ignore */
  }
}
