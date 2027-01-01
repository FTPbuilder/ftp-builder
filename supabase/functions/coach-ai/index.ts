// Coach IA (JWT Supabase requis). La clé Gemini reste côté serveur (secret GEMINI_API_KEY).
//  { action:"status" }                                   -> { ok } : l'IA est-elle disponible pour ce compte ?
//  { action:"recomp", sport, title, summary, examples? } -> { lines:[…], note } : séance écrite « comme sur un carnet », lue par le parseur de l'app
//  { action:"check", ctx }                               -> { verdict:"ok"|"deconseille", raison, alternative } : pertinence de la séance du jour modifiée (spec 005)
//     ctx : séance prévue / choisie, plan à ±3 j, prochain test ou course, forme datée, charge, dernières séances, alternatives (ids de l'app).
//     Anonyme : ni prénom, ni âge, ni GPS. L'alternative rendue est forcément une des alternatives envoyées.
//  Coach du plan (spec 006, consignes et contrôles dans coach.ts). Réservé aux adultes qui ont donné leur accord ({ consent:true }) :
//  { action:"debrief", ctx } -> { bilan, suite, option }              : retour après une séance clé, option prise dans la liste envoyée
//  { action:"say", ctx }     -> { compris, contraintes, question, urgence } : message libre traduit en contraintes, l'app calcule les changements
//  { action:"week", ctx }    -> { resume, priorite, choix:[{id,raison}] }   : bilan de la semaine, compte admin seulement
// Accès : recomp et check aux comptes admin (public.is_admin()), à tous si le secret AI_OPEN vaut "1" ;
//   debrief et say aux comptes admin, à tous si AI_COACH_OPEN vaut "1" ; week toujours aux comptes admin.
//   (n'ouvrir qu'avec une clé Gemini en facturation activée : l'offre gratuite ne peut pas servir des utilisateurs dans l'EEE).
// Quotas par compte et par jour : fonction SQL public.ai_take. Modèles : secrets GEMINI_MODEL (défaut gemini-flash-lite-latest) et GEMINI_MODEL_WEEK (défaut gemini-3.8-flash).
// Jamais envoyés : nom, e-mail, âge, GPS.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { adult, clean, LIMITS, PROMPTS, SCHEMAS } from "./coach.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `Tu es un entraîneur de triathlon. On te donne le détail mesuré d'une séance de natation ou de course à pied (segments entre les arrêts, tours, allures, fréquence cardiaque).
Tu dois retrouver la séance telle qu'elle a été construite et l'écrire comme sur un carnet d'entraînement, une ligne par bloc, en français.
Règles d'écriture (elles sont lues par un programme, respecte-les strictement) :
- Chaque ligne commence par une distance (« 400 échauffement ») ou une série (« 6x100 rapide ») ; en course, on peut aussi écrire une durée (« 15 min échauffement », « 3x10 min seuil »).
- Mots d'intensité reconnus : échauffement, éducatifs, calme, amplitude, rapide, seuil, à fond. Accessoires reconnus : pull, plaquettes, palmes, tuba, jambes. Nages : brasse, dos, pap, 4 nages.
- Récupération à la fin de la ligne : « 15'' récup » (secondes), « 1'30 récup », « 2 min récup ».
- Regroupe les répétitions identiques consécutives (« 8x50 rapide 15'' récup ») ; alternance : « 4x200 1 amplitude 2e rapide » ; enchaînement : « 75 à fond 25 calme ».
- Arrondis les distances aux longueurs de bassin (multiples de 25 m) en natation, et à des valeurs rondes en course (400, 1000, 2000 m…). La somme doit coller à la distance mesurée.
- Les efforts nettement plus rapides que le reste, ou suivis d'un arrêt, sont des blocs de travail ; les segments lents en début de séance sont l'échauffement, ceux de fin le retour au calme.
- N'invente pas de séries qui ne sont pas dans les données. Si un doute existe, écris le bloc le plus simple.
Réponds en JSON : {"lines": [...], "note": "une phrase courte sur ce que tu as reconnu, ou une incertitude"}.`;

const CHECK = `Tu es l'entraîneur d'un cycliste / triathlète qui suit un plan structuré pour progresser en FTP (puissance au seuil).
L'athlète a modifié sa séance vélo du jour (remplacée par une autre, ou cibles ajustées). On te donne le contexte en JSON : séance prévue par le plan, séance choisie, plan des jours voisins (jour 0 = aujourd'hui, négatif = passé), prochain test FTP ou course, forme du jour, charge (CTL/ATL/TSB), dernières séances, garde-fous déjà vérifiés par l'app et une liste d'alternatives.
Dis si la séance choisie est pertinente aujourd'hui.
Principes :
- La veille d'un test FTP ou d'une course : rappels courts ou récup seulement. Deux jours avant : pas de séance intense ajoutée.
- Pas deux séances intenses (seuil, sweet spot, VO2max, force) à moins de 48 h. Une semaine allégée reste légère.
- Forme basse (score < 40, TSB très négatif, ou « a_plat ») : pas de séance plus dure que prévu ; une endurance garde le volume.
- Forme haute et charge maîtrisée : une séance un peu plus dure peut se justifier.
- Données : si donnees.forme_du_jour est faux, tu ne connais PAS la forme du jour ; ne l'invente pas, juge sur le plan et la charge, et dis-le en quelques mots. Ne cite que des chiffres présents dans le contexte.
Réponds en JSON : {"verdict": "ok" ou "deconseille", "raison": "une ou deux phrases en français, tutoiement, concrètes", "alternative": "id d'une alternative de la liste si deconseille, sinon chaîne vide"}.`;

// un appel Gemini en JSON : { out } ou { error }
async function gemini(key: string, model: string, system: string, text: string, schema: unknown, cfg: { temperature: number; maxOutputTokens: number }, ms = 30000): Promise<{ out?: Record<string, unknown>; error?: string; status?: number }> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(ms),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { ...cfg, responseMimeType: "application/json", responseSchema: schema } }),
  });
  const txt = await r.text();
  if (!r.ok) { console.error("gemini", model, r.status, txt.slice(0, 300)); return { status: r.status, error: r.status === 429 ? "Quota IA atteint, réessaie plus tard" : "Le coach est indisponible pour le moment" }; }
  try { const j = JSON.parse(txt); return { out: JSON.parse(j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "{}") }; } catch { return { error: "Réponse du coach illisible, réessaie" }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Non connecté" }, 401);
    const body = await req.json().catch(() => ({}));
    const key = Deno.env.get("GEMINI_API_KEY");
    const { data: adm } = await userClient.rpc("is_admin"); const admin = adm === true;
    const allowed = admin || Deno.env.get("AI_OPEN") === "1", coach = admin || Deno.env.get("AI_COACH_OPEN") === "1";
    // l'API Gemini est réservée aux adultes : âge lu dans le profil enregistré du compte, jamais transmis à l'IA
    const isAdult = async () => { const { data } = await userClient.from("user_state").select("b:data->profile->>birthDate, a:data->profile->>age").eq("user_id", user.id).maybeSingle(); const d = data as { b?: string; a?: string } | null; return !!d && adult(d.b, d.a); };
    if (body.action === "status") { const c = coach && !!key && await isAdult(); return json({ ok: allowed && !!key, coach: c, week: c && admin }); }

    if (body.action === "debrief" || body.action === "say" || body.action === "week") {
      const act = body.action as string;
      if (!coach || (act === "week" && !admin)) return json({ error: "Coach réservé pour le moment" }, 403);
      if (!key) return json({ error: "Clé Gemini absente (secret GEMINI_API_KEY)" }, 500);
      if (body.consent !== true) return json({ error: "Active d'abord le coach IA dans les réglages" }, 403);
      if (!(await isAdult())) return json({ error: "Le coach IA est réservé aux 18 ans et plus" }, 403);
      const ctx = body.ctx && typeof body.ctx === "object" && !Array.isArray(body.ctx) ? body.ctx : null, txt0 = ctx ? JSON.stringify(ctx) : "";
      if (!ctx || txt0.length > LIMITS[act]) return json({ error: "Contexte manquant ou trop long" }, 400);
      const { data: left, error: qe } = await userClient.rpc("ai_take", { p_kind: act });
      if (qe) { console.error("ai_take", qe.message); return json({ error: "Le coach est indisponible pour le moment" }, 503); }
      if (left !== true) return json({ error: "Limite du jour atteinte : le coach revient demain" }, 429);
      const base = Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest", model = act === "week" ? Deno.env.get("GEMINI_MODEL_WEEK") || "gemini-3.8-flash" : base;
      const cfg = { temperature: act === "say" ? 0 : 0.3, maxOutputTokens: act === "week" ? 6000 : 1500 }; // marge : les tokens de réflexion comptent dans la sortie
      let r = await gemini(key, model, PROMPTS[act], txt0, SCHEMAS[act], cfg, act === "week" ? 60000 : 30000);
      if (r.error && model !== base && [400, 404].includes(r.status ?? 0)) r = await gemini(key, base, PROMPTS[act], txt0, SCHEMAS[act], cfg); // modèle retiré : on garde le service
      if (r.error) return json({ error: r.error }, 502);
      const res = clean(act, r.out, ctx);
      return res ? json(res) : json({ error: "Réponse du coach illisible, réessaie" }, 502);
    }
    if (!allowed) return json({ error: "IA réservée pour le moment" }, 403);
    if (!key) return json({ error: "Clé Gemini absente (secret GEMINI_API_KEY)" }, 500);

    if (body.action === "recomp") {
      const sport = body.sport === "run" ? "run" : "swim";
      const summary = String(body.summary ?? "").slice(0, 12000), title = String(body.title ?? "").slice(0, 120);
      const ex = (Array.isArray(body.examples) ? body.examples : []).slice(0, 3).map((t: unknown) => String(t).slice(0, 800));
      if (!summary) return json({ error: "Séance vide" }, 400);
      const prompt = `${ex.length ? `Exemples de séances déjà écrites par cet athlète (son style) :\n${ex.map((t: string, i: number) => `--- exemple ${i + 1}\n${t}`).join("\n")}\n\n` : ""}Titre de la séance : ${title || "(aucun)"}\n${summary}`;
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1500, responseMimeType: "application/json",
            responseSchema: { type: "OBJECT", properties: { lines: { type: "ARRAY", items: { type: "STRING" } }, note: { type: "STRING" } }, required: ["lines"] } },
        }),
      });
      const txt = await r.text();
      if (!r.ok) return json({ error: r.status === 429 ? "Quota IA atteint, réessaie plus tard" : `Gemini ${r.status} ${txt.slice(0, 160)}` }, 502);
      let out: { lines?: unknown[]; note?: string } = {};
      try { const j = JSON.parse(txt); out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "{}"); } catch { /* réponse illisible */ }
      const lines = (out.lines ?? []).map((l) => String(l).trim()).filter(Boolean).slice(0, 60);
      if (!lines.length) return json({ error: "L'IA n'a pas su lire cette séance" }, 502);
      return json({ lines, note: String(out.note ?? "").slice(0, 300), sport });
    }
    if (body.action === "check") {
      const ctx = body.ctx && typeof body.ctx === "object" ? body.ctx : null;
      const txt0 = ctx ? JSON.stringify(ctx) : "";
      if (!ctx || txt0.length > 8000) return json({ error: "Contexte manquant ou trop long" }, 400);
      const alts = (Array.isArray(ctx.alternatives) ? ctx.alternatives : []).map((a: { id?: unknown }) => String(a?.id ?? "")).filter(Boolean);
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: CHECK }] },
          contents: [{ role: "user", parts: [{ text: txt0 }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 400, responseMimeType: "application/json",
            responseSchema: { type: "OBJECT", properties: { verdict: { type: "STRING", enum: ["ok", "deconseille"] }, raison: { type: "STRING" }, alternative: { type: "STRING" } }, required: ["verdict", "raison"] } },
        }),
      });
      const txt = await r.text();
      if (!r.ok) return json({ error: r.status === 429 ? "Quota IA atteint, réessaie plus tard" : `Gemini ${r.status} ${txt.slice(0, 160)}` }, 502);
      let out: { verdict?: string; raison?: string; alternative?: string } = {};
      try { const j = JSON.parse(txt); out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "{}"); } catch { /* réponse illisible */ }
      if (out.verdict !== "ok" && out.verdict !== "deconseille") return json({ error: "L'IA n'a pas rendu d'avis" }, 502);
      const alt = String(out.alternative ?? "");
      return json({ verdict: out.verdict, raison: String(out.raison ?? "").slice(0, 300), alternative: out.verdict === "deconseille" && alts.includes(alt) ? alt : "" });
    }
    return json({ error: "action inconnue" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
