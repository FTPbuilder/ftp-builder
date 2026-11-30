// Coach IA (JWT Supabase requis). La clé Gemini reste côté serveur (secret GEMINI_API_KEY).
//  { action:"status" }                                   -> { ok } : l'IA est-elle disponible pour ce compte ?
//  { action:"recomp", sport, title, summary, examples? } -> { lines:[…], note } : séance écrite « comme sur un carnet », lue par le parseur de l'app
// Accès : comptes admin (public.is_admin()) ; tout le monde si le secret AI_OPEN vaut "1"
//   (n'ouvrir qu'avec une clé Gemini en facturation activée : l'offre gratuite ne peut pas servir des utilisateurs dans l'EEE).
// Modèle : secret GEMINI_MODEL (par défaut gemini-flash-lite-latest). Aucune donnée personnelle envoyée : chiffres de tours + titre de séance.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Non connecté" }, 401);
    const body = await req.json().catch(() => ({}));
    const key = Deno.env.get("GEMINI_API_KEY");
    let allowed = Deno.env.get("AI_OPEN") === "1";
    if (!allowed) { const { data } = await userClient.rpc("is_admin"); allowed = data === true; }
    if (body.action === "status") return json({ ok: allowed && !!key });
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
    return json({ error: "action inconnue" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
