// Notifications push. Deux appelants :
//  - la base (en-tête x-cron-key) : { action:'flush' } envoie les notifications en attente (push_outbox)
//  - l'app (JWT Supabase) : status, subscribe, unsubscribe, prefs, test
// La clé VAPID est créée au premier appel et ne quitte pas la base.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { encrypt, newVapid, validEndpoint, validKeys, vapidHeader } from "./webpush.ts";
const APP = "https://ftpbuilder.github.io/ftp-builder/";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

async function vapid() {
  const get = async () => must(await db.from("push_vapid").select("public_key, private_jwk").maybeSingle());
  let v = await get();
  if (!v) { await db.from("push_vapid").upsert(await newVapid(), { onConflict: "id", ignoreDuplicates: true }); v = await get(); } // deux premiers appels simultanés : une seule clé gardée
  if (!v) throw new Error("Clé de notification indisponible");
  return v;
}
type Msg = { title: string; body: string; target: string; tag: string };
// envoie à tous les appareils d'un membre ; false s'il faut réessayer plus tard
async function send(user: string, m: Msg) {
  const v = await vapid(), subs = must(await db.from("push_subs").select("endpoint, p256dh, auth").eq("user_id", user)) ?? [];
  const res = await Promise.all(subs.map(async (s) => {
    try {
      const r = await fetch(s.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: await encrypt(s.p256dh, s.auth, JSON.stringify(m)),
        headers: { Authorization: await vapidHeader(s.endpoint, v, APP), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "normal" } });
      await r.body?.cancel();
      if (r.status === 404 || r.status === 410) { await db.from("push_subs").delete().eq("endpoint", s.endpoint); return "gone"; }
      if (!r.ok) console.warn("push", new URL(s.endpoint).hostname, r.status);
      return r.ok ? "ok" : "fail";
    } catch (e) { console.warn("push", String(e)); return "fail"; }
  }));
  return { ok: res.filter((x) => x === "ok").length, retry: !res.includes("ok") && res.includes("fail") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({})), ck = req.headers.get("x-cron-key");
    if (ck) {
      const k = must(await db.from("cron_keys").select("value").eq("name", "push").maybeSingle());
      if (!k || k.value !== ck) return json({ error: "Refusé" }, 401);
      const rows = must(await db.rpc("push_claim")) as (Msg & { id: number; user_id: string })[]; let sent = 0;
      await Promise.all(rows.map(async (r) => {
        const s = await send(r.user_id, { title: r.title, body: r.body, target: r.target, tag: r.tag });
        if (!s.retry) { await db.from("push_outbox").update({ sent_at: new Date().toISOString() }).eq("id", r.id); sent++; }
      }));
      return json({ claimed: rows.length, sent });
    }
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: { user } } = await db.auth.getUser(jwt); if (!user) return json({ error: "Non connecté" }, 401);
    const uid = user.id, ep = body.endpoint;
    if (body.action === "status") {
      const p = must(await db.from("push_prefs").select("social, ranking").eq("user_id", uid).maybeSingle());
      const s = ep ? must(await db.from("push_subs").select("endpoint").eq("user_id", uid).eq("endpoint", String(ep)).maybeSingle()) : null;
      return json({ key: (await vapid()).public_key, on: !!s, prefs: p ?? { social: true, ranking: true } });
    }
    if (body.action === "subscribe") {
      if (!validEndpoint(ep) || !validKeys(body.p256dh, body.auth)) return json({ error: "Navigateur non pris en charge" }, 400);
      // un appareil = un seul compte : le dernier connecté
      must(await db.from("push_subs").upsert({ endpoint: ep, user_id: uid, p256dh: body.p256dh, auth: body.auth, created_at: new Date().toISOString() }));
      const old = must(await db.from("push_subs").select("endpoint").eq("user_id", uid).order("created_at", { ascending: false }).range(10, 50)) ?? [];
      if (old.length) await db.from("push_subs").delete().eq("user_id", uid).in("endpoint", old.map((x) => x.endpoint));
      return json({ on: true });
    }
    if (body.action === "unsubscribe") { must(await db.from("push_subs").delete().eq("user_id", uid).eq("endpoint", String(ep))); return json({ on: false }); }
    if (body.action === "prefs") { must(await db.from("push_prefs").upsert({ user_id: uid, social: body.social !== false, ranking: body.ranking !== false })); return json({ ok: true }); }
    if (body.action === "test") { const s = await send(uid, { title: "FTP Builder", body: "Les notifications marchent 💪", target: "chals", tag: "test" }); return json({ sent: s.ok }); }
    return json({ error: "Action inconnue" }, 400);
  } catch (e) { console.error(e); return json({ error: "Erreur du service de notifications" }, 500); }
});
