// Coach IA côté serveur (spec 006) : contrôle des réponses de l'IA — rien hors des listes envoyées, dates bornées, 18 ans révolus
import { adult, clean, isDay, LIMITS, PROMPTS, SCHEMAS } from '../supabase/functions/coach-ai/coach.ts';
import fs from 'fs';
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); }, J = JSON.stringify;
for (const a of ['debrief', 'say', 'week']) assert(PROMPTS[a] && SCHEMAS[a] && LIMITS[a], `${a} : consigne, schéma et taille max`);
// retour de séance
const o = { options: [{ id: 'rien' }, { id: 'moins3' }] };
assert(clean('debrief', { bilan: 'B', suite: 'S', option: 'moins3' }, o).option === 'moins3', 'retour : option de la liste gardée');
assert(clean('debrief', { bilan: 'B', suite: 'S', option: 'plus20' }, o).option === 'rien', 'retour : option inventée → rien');
assert(clean('debrief', { suite: 'S' }, o) === null && clean('debrief', null, o) === null, 'retour : sans bilan → refusé');
assert(clean('debrief', { bilan: 'x'.repeat(900), suite: 'S' }, o).bilan.length === 260, 'retour : texte borné');
// bilan de la semaine
const w = clean('week', { resume: 'R', priorite: 'P', choix: [{ id: 'o1', raison: 'a' }, { id: 'o1', raison: 'b' }, { id: 'zz', raison: 'c' }, { id: 'o2' }, { id: 'o3', raison: 'd' }, { id: 'o4', raison: 'e' }] }, { options: ['o1', 'o2', 'o3', 'o4'].map(id => ({ id })) });
assert(J(w.choix.map(c => c.id)) === J(['o1', 'o2', 'o3']), 'semaine : 3 choix au plus, sans doublon ni id inconnu');
// contraintes
const cx = { date: '2027-01-01', seances: [{ id: 's1' }] }, C = L => clean('say', { compris: 'c', contraintes: L }, cx).contraintes;
assert(J(C([{ type: 'indispo', du: '2027-01-07' }])) === J([{ type: 'indispo', du: '2027-01-07', au: '2027-01-07', sports: [] }]), 'indispo : un seul jour');
assert(C([{ type: 'indispo', du: '2026-12-30', au: '2027-01-02' }])[0].du === '2027-01-01', 'indispo commencée hier : ramenée à aujourd\'hui');
assert(!C([{ type: 'indispo', du: '2027-02-31' }, { type: 'indispo', du: '2027-06-01' }, { type: 'indispo', du: '2027-01-09', au: '2027-01-08' }, { type: 'indispo' }]).length, 'dates fausses, trop lointaines ou inversées : rejetées');
assert(!C([{ type: 'deplacer', du: '2027-01-05', seance: 'inconnue' }, { type: 'duree_max', du: '2027-01-05', minutes: 2 }, { type: 'supprimer_plan' }]).length, 'séance inconnue, durée absurde, type inventé : rejetés');
assert(C([{ type: 'deplacer', du: '2027-01-05', seance: 's1' }]).length === 1 && C([{ type: 'douleur', sports: ['run', 'ski'] }])[0].sports.join() === 'run', 'déplacement et sports connus gardés');
assert(clean('say', { compris: 'c', contraintes: [] }, { date: 'hier' }) === null && clean('autre', {}, {}) === null, 'contexte sans date ou action inconnue : refusé');
// âge
const now = new Date('2027-01-01T12:00:00Z');
assert(adult('2009-01-01', null, now) && !adult('2009-01-02', null, now) && !adult('2011-05-05', 30, now), '18 ans : jour exact, la date de naissance prime');
assert(adult(null, '36', now) && !adult(null, '17', now) && !adult(null, null, now) && !adult('', '', now), 'âge déclaré, ou rien : refusé sans âge');
assert(isDay('2028-02-29') && !isDay('2027-02-29'), 'années bissextiles');
// la fonction garde ses verrous
const src = fs.readFileSync(new URL('../supabase/functions/coach-ai/index.ts', import.meta.url), 'utf8');
assert(/act === "week" && !admin/.test(src) && /body\.consent !== true/.test(src) && /rpc\("ai_take"/.test(src) && /await isAdult\(\)/.test(src), 'bilan réservé à l\'admin ; accord, âge et quota vérifiés avant l\'appel');
process.exit(ok ? 0 : 1);
