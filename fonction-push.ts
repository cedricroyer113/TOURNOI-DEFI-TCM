// =====================================================================
// TOURNOI DÉFI TCM — fonction Supabase « push »
// À coller dans Supabase → Edge Functions → Deploy a new function → Via Editor,
// nom de la fonction : push   (puis « Deploy function »).
// Rien d'autre à régler : les clés sont dans la base (script schema.sql).
// =====================================================================
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Sub = { endpoint: string; p256dh: string; auth: string };

Deno.serve(async (req) => {
  try {
    const { kind, id } = await req.json();
    if (!kind || !id) return new Response('paramètres manquants', { status: 400 });
    const { data, error } = await supabase.rpc('push_payload', { kind: String(kind), item_id: String(id) });
    if (error) return new Response(error.message, { status: 500 });
    if (!data) return new Response(JSON.stringify({ sent: 0 }), { headers: { 'Content-Type': 'application/json' } });

    webpush.setVapidDetails(data.vapid.subject, data.vapid.public, data.vapid.private);
    const payload = JSON.stringify({ title: data.title, body: data.body, url: data.url, tag: data.tag });
    let sent = 0;
    await Promise.all(
      (data.subs as Sub[]).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: 'high' });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // Téléphone désabonné ou appli désinstallée : on oublie cet abonnement.
          if (code === 404 || code === 410) await supabase.rpc('push_gone', { endpoint: s.endpoint });
          else console.error('push', code, (e as Error).message);
        }
      }),
    );
    return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
