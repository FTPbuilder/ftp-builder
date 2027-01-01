// Outils Strava partagés (tokens, récupération d'activité + flux)
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export const admin = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const CID = () => Deno.env.get("STRAVA_CLIENT_ID")!;
const SECRET = () => Deno.env.get("STRAVA_CLIENT_SECRET")!;

export async function tokenRequest(body: Record<string, string>) {
  const r = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: CID(), client_secret: SECRET(), ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Strava token: ${r.status} ${JSON.stringify(j)}`);
  return j;
}

// Renvoie un access token valide pour l'utilisateur (rafraîchi si besoin)
export async function accessTokenFor(db: SupabaseClient, where: { user_id?: string; athlete_id?: number }) {
  let q = db.from("strava_tokens").select("*");
  q = where.user_id ? q.eq("user_id", where.user_id) : q.eq("athlete_id", where.athlete_id!);
  const { data: t, error } = await q.maybeSingle();
  if (error) throw error;
  if (!t) return null;
  if (new Date(t.expires_at).getTime() - Date.now() > 120_000) return { token: t.access_token as string, user_id: t.user_id as string };
  const j = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh_token });
  await db.from("strava_tokens").update({
    access_token: j.access_token, refresh_token: j.refresh_token, expires_at: new Date(j.expires_at * 1000).toISOString(),
  }).eq("user_id", t.user_id);
  return { token: j.access_token as string, user_id: t.user_id as string };
}

export const RIDES = new Set(["Ride", "VirtualRide", "EBikeRide", "GravelRide", "MountainBikeRide"]);
// autres sports importés depuis Strava -> health_workouts (même table que les séances Apple Santé / Intervals.icu)
export const OTHERS: Record<string, string> = {
  Run: "Course à pied", TrailRun: "Trail", VirtualRun: "Course (tapis)",
  Swim: "Natation", OpenWaterSwim: "Natation eau libre",
  WeightTraining: "Renforcement musculaire", HighIntensityIntervalTraining: "HIIT",
  Soccer: "Football", Tennis: "Tennis", Padel: "Padel", Squash: "Squash", Badminton: "Badminton", Pickleball: "Pickleball", Basketball: "Basket",
};
const LAPS: Record<string, string> = { Run: "run", TrailRun: "run", VirtualRun: "run", Swim: "swim", OpenWaterSwim: "swim" };
export const sportOf = (a: Record<string, unknown>) => String(a.sport_type ?? a.type ?? "");
export const isOther = (a: Record<string, unknown>) => sportOf(a) in OTHERS;
const kmh = (v: unknown) => (v != null && Number(v) > 0 ? +(Number(v) * 3.6).toFixed(1) : null);

// détail d'une séance de renfo (texte écrit par Hevy dans la description Strava) -> strength_sessions, lu par l'app pour les défis (js/23-renfo.js)
const STRENGTH = new Set(["WeightTraining", "HighIntensityIntervalTraining"]);
async function keepStrength(db: SupabaseClient, token: string, user_id: string, a: Record<string, unknown>, type: string, budget: { laps: number }) {
  if (!STRENGTH.has(type)) return;
  const start = new Date(String(a.start_date));
  try {
    let d = a;
    if (a.description === undefined) { // résumé de liste (synchro manuelle) : description absente, on lit l'activité, séances récentes seulement
      if (Date.now() - start.getTime() > 14 * 86400000 || budget.laps <= 0) return;
      budget.laps--;
      const r = await fetch(`https://www.strava.com/api/v3/activities/${a.id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) return;
      d = await r.json();
    }
    const { error } = await db.from("strength_sessions").upsert({ user_id, strava_id: Number(a.id), start_at: start.toISOString(), name: String(d.name ?? "").slice(0, 120),
      description: String(d.description ?? "").slice(0, 8000), updated_at: new Date().toISOString() });
    if (error) console.error("strength_sessions", error);
  } catch (e) { console.error("strength_sessions", e); } // la séance elle-même est importée quand même
}

// tracé GPS d'une course ou d'une nage en eau libre -> activity_tracks (Fil, vue 3D) ; même format compact (≤ 800 points) que les sorties vélo, une seule fois par séance
const GPS = new Set(["Run", "TrailRun", "OpenWaterSwim"]);
async function keepTrack(db: SupabaseClient, token: string, user_id: string, a: Record<string, unknown>, type: string, budget: { laps: number }) {
  if (!GPS.has(type) || a.trainer === true || !(a.start_latlng as unknown[] | null)?.length || budget.laps <= 0) return;
  try {
    const ts = Math.floor(new Date(String(a.start_date)).getTime() / 1000);
    const { data: have } = await db.from("activity_tracks").select("start_ts").eq("user_id", user_id).gte("start_ts", ts - 180).lte("start_ts", ts + 180).limit(1);
    if (have?.length) return;
    budget.laps--;
    const sr = await fetch(`https://www.strava.com/api/v3/activities/${a.id}/streams?keys=time,latlng,altitude,distance,velocity_smooth,heartrate&key_by_type=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!sr.ok) return;
    const st = await sr.json(), ll = (st.latlng?.data ?? []) as number[][], g = (k: string) => (st[k]?.data ?? []) as number[];
    const idx = ll.map((_, i) => i).filter((i) => ll[i]?.length === 2 && (ll[i][0] || ll[i][1])); if (idx.length < 10) return;
    const k = Math.max(1, Math.ceil(idx.length / 800)), pick = idx.filter((_, j) => j % k === 0); if (pick[pick.length - 1] !== idx[idx.length - 1]) pick.push(idx[idx.length - 1]);
    const col = (v: number[], n: number, f = 1) => (v.length ? pick.map((i) => (v[i] == null ? null : +(v[i] * f).toFixed(n))) : null);
    const track = { v: 1, lat: pick.map((i) => +ll[i][0].toFixed(5)), lon: pick.map((i) => +ll[i][1].toFixed(5)), alt: col(g("altitude"), 1), d: col(g("distance"), 3, 0.001), t: col(g("time"), 0), spd: col(g("velocity_smooth"), 1, 3.6), hr: col(g("heartrate"), 0) };
    const { error } = await db.from("activity_tracks").upsert({ user_id, start_ts: ts, source: "strava", track, updated_at: new Date().toISOString() });
    if (error) console.error("activity_tracks", error);
  } catch (e) { console.error("activity_tracks", e); } // la séance elle-même est importée quand même
}

// séance course / trail / natation / renfo / HIIT (résumé Strava suffisant) -> health_workouts ; intervalles course/natation -> workout_laps
export async function ingestOther(db: SupabaseClient, token: string, user_id: string, a: Record<string, unknown>, budget = { laps: 99 }) {
  const type = sportOf(a);
  const s = new Date(String(a.start_date));
  if (isNaN(s.getTime()) || !a.moving_time) return { skipped: true };
  const row = {
    user_id, start_at: s.toISOString(), end_at: a.elapsed_time ? new Date(s.getTime() + Number(a.elapsed_time) * 1000).toISOString() : null,
    type: OTHERS[type], duration_min: Number(a.moving_time) / 60, distance_km: a.distance ? Number(a.distance) / 1000 : null,
    energy_kcal: (a.calories as number) || null, avg_hr: (a.average_heartrate as number) ?? null, source: "Strava", indoor: null,
    elevation_m: a.total_elevation_gain != null ? Math.round(Number(a.total_elevation_gain)) : null,
    avg_speed_kmh: kmh(a.average_speed), max_speed_kmh: kmh(a.max_speed), updated_at: new Date().toISOString(),
  };
  // même séance déjà là (montre via Apple Santé, Intervals.icu) à ±5 min : on complète seulement les champs vides
  const { data: near } = await db.from("health_workouts").select("*").eq("user_id", user_id)
    .gte("start_at", new Date(s.getTime() - 300000).toISOString()).lte("start_at", new Date(s.getTime() + 300000).toISOString());
  await keepStrength(db, token, user_id, a, type, budget);
  await keepTrack(db, token, user_id, a, type, budget);
  let added = false;
  if (near && near.length) {
    const o = near[0] as Record<string, unknown>, patch: Record<string, unknown> = {};
    for (const k of ["end_at", "duration_min", "distance_km", "energy_kcal", "avg_hr", "elevation_m", "avg_speed_kmh", "max_speed_kmh"]) if (o[k] == null && (row as Record<string, unknown>)[k] != null) patch[k] = (row as Record<string, unknown>)[k];
    if (Object.keys(patch).length) await db.from("health_workouts").update(patch).eq("user_id", user_id).eq("start_at", o.start_at);
  } else { await db.from("health_workouts").upsert(row); added = true; }
  // intervalles + flux temps/distance/FC (course, natation), une seule fois par séance
  if (LAPS[type] && budget.laps > 0) {
    const icu_id = `strava:${a.id}`;
    const { data: have } = await db.from("workout_laps").select("icu_id").eq("user_id", user_id).eq("icu_id", icu_id).maybeSingle();
    if (!have) {
      budget.laps--; // 2 appels Strava par séance : plafonné par synchro (limite 100 appels / 15 min)
      try {
        const h = { Authorization: `Bearer ${token}` };
        const n = (v: unknown, k = 0) => (v == null || !isFinite(Number(v)) ? null : +Number(v).toFixed(k));
        const lr = await fetch(`https://www.strava.com/api/v3/activities/${a.id}/laps`, { headers: h });
        const raw = lr.ok ? await lr.json() as Record<string, unknown>[] : [];
        const intervals = raw.map((x) => ({ d: n(x.distance) ?? 0, t: n(x.moving_time) ?? 0, e: n(x.elapsed_time) ?? n(x.moving_time) ?? 0, hr: n(x.average_heartrate), w: 1 })).filter((x) => x.e > 0);
        const sr = await fetch(`https://www.strava.com/api/v3/activities/${a.id}/streams?keys=time,distance,heartrate&key_by_type=true`, { headers: h });
        const st = sr.ok ? await sr.json() : {};
        const t = (st.time?.data ?? []) as number[], d = (st.distance?.data ?? []) as number[], hr = (st.heartrate?.data ?? []) as number[];
        let sm = null;
        if (t.length > 10 && d.length === t.length) {
          const k = Math.max(1, Math.ceil(t.length / 1500)), idx: number[] = [];
          for (let i = 0; i < t.length; i += k) idx.push(i);
          if (idx[idx.length - 1] !== t.length - 1) idx.push(t.length - 1);
          sm = { t: idx.map((i) => t[i]), d: idx.map((i) => n(d[i], 1)), hr: hr.length === t.length ? idx.map((i) => hr[i] ?? null) : null };
        }
        if (sm || intervals.length) await db.from("workout_laps").upsert({ user_id, icu_id, start_at: s.toISOString(), sport: LAPS[type], laps: { v: 2, intervals, s: sm }, updated_at: new Date().toISOString() });
      } catch { /* sans intervalles */ }
    }
  }
  return { ok: true, added };
}

// Récupère une activité + ses flux et la dépose dans strava_inbox (vélo) ou health_workouts (autres sports suivis)
export async function ingestActivity(db: SupabaseClient, token: string, user_id: string, stravaId: number) {
  const h = { Authorization: `Bearer ${token}` };
  const ar = await fetch(`https://www.strava.com/api/v3/activities/${stravaId}`, { headers: h });
  if (!ar.ok) throw new Error(`activity ${stravaId}: ${ar.status}`);
  const a = await ar.json();
  if (isOther(a)) return await ingestOther(db, token, user_id, a);
  if (!RIDES.has(a.sport_type) && !RIDES.has(a.type)) return { skipped: true };
  const sr = await fetch(`https://www.strava.com/api/v3/activities/${stravaId}/streams?keys=time,watts,heartrate,cadence,latlng,altitude,distance,velocity_smooth&key_by_type=true`, { headers: h });
  const streams = sr.ok ? await sr.json() : null;
  const activity = {
    id: a.id, name: a.name, sport_type: a.sport_type, start_date: a.start_date, start_date_local: a.start_date_local,
    moving_time: a.moving_time, elapsed_time: a.elapsed_time, distance: a.distance, trainer: a.trainer,
    average_watts: a.average_watts, weighted_average_watts: a.weighted_average_watts, max_watts: a.max_watts, device_watts: a.device_watts,
    average_heartrate: a.average_heartrate, max_heartrate: a.max_heartrate, average_cadence: a.average_cadence,
    total_elevation_gain: a.total_elevation_gain ?? null, average_speed: a.average_speed ?? null, max_speed: a.max_speed ?? null,
    gear_id: a.gear_id ?? null, gear_name: a.gear?.name ?? null, // vélo utilisé (Garage)
  };
  const compact = streams ? {
    time: streams.time?.data ?? null, watts: streams.watts?.data ?? null,
    heartrate: streams.heartrate?.data ?? null, cadence: streams.cadence?.data ?? null,
    // sorties extérieures : GPS pour la vue 3D (l'app en fait un tracé compact)
    latlng: a.trainer ? null : streams.latlng?.data ?? null, altitude: a.trainer ? null : streams.altitude?.data ?? null,
    distance: a.trainer ? null : streams.distance?.data ?? null, velocity_smooth: a.trainer ? null : streams.velocity_smooth?.data ?? null,
  } : null;
  const { error } = await db.from("strava_inbox").upsert(
    { user_id, strava_id: a.id, activity, streams: compact, imported: false },
    { onConflict: "user_id,strava_id", ignoreDuplicates: true },
  );
  if (error) throw error;
  return { ok: true };
}

// Jeton de vérification du webhook : secret STRAVA_VERIFY_TOKEN s'il existe, sinon dérivé du client secret
export async function verifyToken() {
  const env = Deno.env.get("STRAVA_VERIFY_TOKEN"); if (env) return env;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ftpb-webhook:" + SECRET()));
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Identifiant de notre abonnement aux webhooks Strava (mis en cache) : un événement qui ne le porte pas ne vient pas de Strava
let SUB_ID: number | null = null;
export async function subscriptionId(): Promise<number | null> {
  if (SUB_ID) return SUB_ID;
  const q = new URLSearchParams({ client_id: CID(), client_secret: SECRET() });
  const r = await fetch(`https://www.strava.com/api/v3/push_subscriptions?${q}`).catch(() => null);
  const list = r?.ok ? await r.json().catch(() => []) : [];
  SUB_ID = Array.isArray(list) && list[0]?.id ? Number(list[0].id) : null;
  return SUB_ID;
}
// L'accès est-il vraiment révoqué ? (on vérifie auprès de Strava avant d'effacer quoi que ce soit)
export async function stravaRevoked(db: SupabaseClient, athlete_id: number): Promise<boolean> {
  try {
    const tk = await accessTokenFor(db, { athlete_id });
    if (!tk) return true;
    const r = await fetch("https://www.strava.com/api/v3/athlete", { headers: { Authorization: `Bearer ${tk.token}` } });
    return r.status === 401;
  } catch { return true; } // jeton de rafraîchissement refusé : accès bien retiré
}
// S'abonne aux événements Strava (une seule fois par application Strava) ; renvoie l'état
export async function ensureSubscription() {
  const q = new URLSearchParams({ client_id: CID(), client_secret: SECRET() });
  const r = await fetch(`https://www.strava.com/api/v3/push_subscriptions?${q}`);
  const list = r.ok ? await r.json() : [];
  if (Array.isArray(list) && list.length) return { subscribed: true, id: list[0].id, existing: true };
  const callback = Deno.env.get("SUPABASE_URL")!.replace(/\/$/, "") + "/functions/v1/strava-webhook";
  const body = new URLSearchParams({ client_id: CID(), client_secret: SECRET(), callback_url: callback, verify_token: await verifyToken() });
  const c = await fetch("https://www.strava.com/api/v3/push_subscriptions", { method: "POST", body });
  const j = await c.json().catch(() => ({}));
  return c.ok ? { subscribed: true, id: j.id, existing: false } : { subscribed: false, error: JSON.stringify(j).slice(0, 200) };
}

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
export const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
