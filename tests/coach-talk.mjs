// Spec 006 : coach IA — accord explicite, retour après une séance clé, « Dis-le au coach » (règles de recasage, annulation), bilan de la semaine (admin)
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.'; let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], colorScheme: 'dark' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.route('**/*supabase*', r => r.abort());
const at = s => pg.clock.setFixedTime(new Date(s)), wait = ms => pg.waitForTimeout(ms), ev = (f, a) => pg.evaluate(f, a), dlgT = () => pg.locator('#dlg').innerText();
await at('2027-01-04T09:00:00+01:00'); // lundi
await pg.goto(new URL('../index.html', import.meta.url).href); await wait(400);
await ev(() => {
  const days = {}; for (let i = 0; i < 7; i++) days[i] = { avail: ![4, 6].includes(i), max: 120 };
  S.profile = { ...defaultProfile(), name:'Zoé', sex:'F', age:36, birthDate:'1990-05-02', weightKg:60, ftp:250, hrMax:190, startDate:'2026-12-01', endDate:'2027-04-30', goalDate:'2027-04-20', days, sport:'bike' };
  Object.assign(S.settings, { tourSeen: true, onbStep: null, newsSeen: '2026-12-31' });
  window.P = (id, d, w, kind = 'key', x = {}) => ({ id, date: d, week: 5, block: 'Seuil', kind, workoutId: w, status: 'planned', ...x });
  window.reset = () => { S.plan = [P('hier', '2027-01-03', 'thr_4x8', 'key', { status: 'done', activityId: 'a1' }), P('mar', '2027-01-05', 'vo2_5x4'), P('jeu', '2027-01-07', 'thr_3x12'), P('sam', '2027-01-09', 'end_120'), P('opt', '2027-01-10', 'end_60', 'optional'), P('m2', '2027-01-12', 'thr_2x15')]; S.coachLog = []; S.profile.absences = []; save(); render(); };
  S.activities = [{ id:'a1', date:'2027-01-03', name:'HT', durationS:3600, avgHr:160, np:225, tss:80, planId:'hier', source:'fit', indoor:true, feel:null }];
  reset();
  window.io = []; window.rep = {};
  Object.defineProperty(Cloud, 'user', { get: () => ({ id: 'u1' }), configurable: true });
  Object.defineProperty(Cloud, 'sb', { get: () => ({ functions: { invoke: async (fn, { body }) => { io.push(body); await new Promise(r => setTimeout(r, 30)); const r = rep[body.action]; return { data: typeof r === 'function' ? r(body.ctx) : r }; } } }), configurable: true });
});
const calls = a => ev(a => io.filter(x => x.action === a), a);

// 1. fermé côté serveur : rien ne change
await ev(() => { rep.status = { ok: false, coach: false, week: false }; }); await ev(() => Coach.boot()); await ev(() => { TODAY_PANE = 'prog'; render(); });
assert(await pg.locator('[data-coachsay]').count() === 0 && await ev(() => Coach.settingsHTML()) === '', 'coach fermé : aucun élément affiché');

// 2. ouvert : accord demandé avant le premier envoi
await ev(() => { rep.status = { ok: false, coach: true, week: false }; Coach.state.uid = null; }); await ev(() => Coach.boot()); await wait(100);
assert(await pg.locator('form.coach-say').count() === 1, 'ouvert : « Dis-le au coach » dans Programme');
await ev(() => { rep.say = { compris: 'Tu n\'es pas disponible jeudi.', contraintes: [{ type: 'indispo', du: '2027-01-07', au: '2027-01-07', sports: [] }], question: '', urgence: false }; });
await pg.fill('#csIn', 'Pas dispo jeudi'); await pg.locator('.coach-say button').tap(); await wait(150);
assert(/Google Gemini/.test(await dlgT()) && !(await calls('say')).length, 'accord : destinataire et données annoncés, rien d\'envoyé avant');
await pg.screenshot({ path: out + '/coach-1.png' });
await pg.tap('#aiYes'); await wait(250);
const s1 = (await calls('say'))[0];
assert(s1?.consent === true && s1.ctx.date === '2027-01-04' && s1.ctx.jours['2027-01-07'] === 'Jeu' && s1.ctx.seances.some(x => x.id === 'jeu'), 'message envoyé après accord, avec le calendrier');
assert(!/Zoé|1990|"age"|lat|e-?mail/i.test(JSON.stringify(s1)), 'message anonyme');
await pg.screenshot({ path: out + '/coach-2.png' });
assert(/Seuil 3 × 12|3 × 12/.test(await dlgT()) && await ev(() => S.plan.find(x => x.id === 'jeu').date) === '2027-01-07', 'proposition affichée, plan pas encore touché');
await pg.tap('[data-coachia="sayok"]'); await wait(150);
const r1 = await ev(() => { const x = S.plan.find(x => x.id === 'jeu'), hard = S.plan.filter(y => y.status !== 'skipped' && isHard(y.workoutId)).map(y => y.date).sort(); return { d: x.date, st: x.status, gap: Math.min(...hard.slice(1).map((d, i) => diffDays(hard[i], d))), abs: S.profile.absences.length }; });
assert(r1.d !== '2027-01-07' && r1.st === 'planned' && r1.gap >= 2 && r1.abs === 1, 'appliqué : séance clé recasée, 48 h respectées, absence notée ' + JSON.stringify(r1));
await pg.locator('.toast button').tap(); await wait(100);
assert(await ev(() => S.plan.find(x => x.id === 'jeu').date) === '2027-01-07' && await ev(() => S.profile.absences.length) === 0, 'Annuler : plan et absence remis comme avant');
// depuis la liste des absences aussi
await ev(() => { const R = CoachPlan.resolve([{ type: 'indispo', du: '2027-01-07', au: '2027-01-07' }]); CoachPlan.apply(R.ops, { src: 'say', text: '', absences: R.absences }); undoAbsence(S.profile.absences[0].id); });
assert(await ev(() => S.plan.find(x => x.id === 'jeu').date === '2027-01-07' && !S.profile.absences.length), 'annulation depuis la carte Absences');

// 3. règles de recasage
const res = L => ev(L => { reset(); const R = CoachPlan.resolve(L); return { ops: R.ops.map(c => [c.id, c.op, c.to]), notes: R.notes, abs: R.absences, same: S.plan.find(x => x.id === 'jeu').date === '2027-01-07' && S.plan.every(x => x.status !== 'skipped') }; }, L);
let r = await res([{ type: 'indispo', du: '2027-01-09', au: '2027-01-10' }]);
assert(r.ops.find(o => o[0] === 'opt')?.[1] === 'skip' && r.ops.find(o => o[0] === 'sam')?.[1] === 'move' && r.same, 'week-end pris : optionnelle retirée, sortie longue recasée, plan réel intact ' + JSON.stringify(r.ops));
r = await res([{ type: 'duree_max', du: '2027-01-07', minutes: 45 }]);
assert(r.ops.length === 1 && r.ops[0][1] === 'move', 'durée max trop courte pour un seuil : il change de jour plutôt que de devenir une récup ' + JSON.stringify(r.ops));
r = await res([{ type: 'duree_max', du: '2027-01-09', minutes: 75 }]); assert(r.ops[0]?.[1] === 'short' && await ev(w => wDur(w) <= 75*60, r.ops[0][2]), 'sortie longue et 75 min : version courte ' + JSON.stringify(r.ops));
r = await res([{ type: 'deplacer', seance: 'jeu', du: '2027-01-06' }]);
assert(/48 h/.test(r.notes.join()) && !/\.\./.test(r.notes.join()) && r.ops.every(o => o[2] !== '2027-01-06'), 'déplacement refusé à moins de 48 h d\'une séance dure, raison donnée ' + JSON.stringify(r));
r = await res([{ type: 'fatigue', niveau: 'legere' }]); assert(r.ops[0]?.[0] === 'mar' && r.ops[0][1] === 'adj' && r.ops[0][2] === 0.95, 'jambes lourdes : cibles −5 % sur la prochaine séance dure');
r = await res([{ type: 'fatigue', niveau: 'forte' }]); assert(['move', 'easier'].includes(r.ops[0]?.[1]), 'épuisé : reportée ou remplacée par de l\'endurance ' + JSON.stringify(r.ops));
r = await res([{ type: 'douleur', sports: ['bike'] }]); assert(r.ops.length === 2 && r.ops.every(o => o[1] === 'skip') && /médecin/.test(r.notes.join()), 'douleur : 3 jours sans le sport concerné, médecin si ça dure ' + JSON.stringify(r.ops));
const n0 = (await calls('say')).length; await ev(() => Coach.tell('j\'ai eu une douleur dans la poitrine hier')); assert(/112/.test(await dlgT()) && (await calls('say')).length === n0, 'signe grave : 15 / 112, sans passer par l\'IA');
await ev(() => { rep.say = { compris: '', contraintes: [], question: 'Quel jour veux-tu libérer ?', urgence: false }; }); await ev(() => Coach.tell('bof')); assert(/Quel jour/.test(await dlgT()) && await pg.locator('#dlg [data-coachsay]').count() === 1, 'message flou : une question, pas de changement');
await ev(() => { rep.say = { error: 'Limite du jour atteinte : le coach revient demain' }; }); await ev(() => Coach.tell('pas dispo mardi')); assert(/Limite du jour/.test(await dlgT()), 'quota atteint : message clair');
// plan changé entre la proposition et l'acceptation
assert(await ev(() => { reset(); const R = CoachPlan.resolve([{ type: 'fatigue', niveau: 'legere' }]); S.plan.find(x => x.id === 'mar').workoutId = 'end_60'; return CoachPlan.apply(R.ops, { src: 'say', text: '' }).ok; }) === false, 'séance modifiée entre-temps : rien appliqué');

// 4. retour après une séance clé
await ev(() => { closeDlg(); reset(); rep.debrief = c => ({ bilan: 'Les blocs sont passés mais à 9 d\'effort.', suite: 'On baisse un peu mardi.', option: c.options[1]?.id || 'rien' });
  const real = sessionEval; window.sessionEval = sessionEval = (a, pl, f) => a.id === 'a1' && a.feel?.rpe ? { lvl: 2, cause: 'hard', title: 'Cibles non tenues', advice: 'x', units: [{ label: 'Bloc 1', target: 240, got: 225, r: .94, cover: 1, lvl: 1 }], C: { rpe: { v: 9, lvl: 2 } }, rpe: a.feel.rpe, rpeRange: [7, 8], type: 'thr' } : real(a, pl, f); });
await ev(() => activityDlg('a1')); await wait(150); assert(!(await calls('debrief')).length, 'pas de ressenti : pas d\'appel');
await ev(() => feelDlg('a1')); await pg.locator('[data-feel="rpe"] [data-v="9"]').tap(); await pg.fill('#fNote', 'chaud'); await pg.tap('#fSave'); await wait(300);
const d = (await calls('debrief'))[0]?.ctx; assert(d?.realise.effort === 9 && d.realise.note === 'chaud' && d.options.length >= 2 && d.options[0].id === 'rien' && !/Zoé|1990/.test(JSON.stringify(d)), 'ressenti enregistré : contexte anonyme avec options ' + JSON.stringify(d?.options));
await ev(() => { TODAY_PANE = null; TAB = 'today'; render(); }); await pg.screenshot({ path: out + '/coach-3.png' });
assert(/à 9 d'effort/.test(await pg.locator('[data-back="b:hier"]').innerText()), 'retour affiché sur l\'accueil');
await pg.locator('[data-coachia="bapply:b:hier"]').tap(); await wait(100); assert(await ev(() => { const x = S.plan.find(x => x.id === 'mar'); return x.adj === 0.97 || x.workoutId !== 'vo2_5x4'; }), 'ajustement accepté : séance suivante modifiée');
await pg.locator('[data-coachia="bundo:b:hier"]').tap(); await wait(100); assert(await ev(() => { const x = S.plan.find(x => x.id === 'mar'); return !x.adj && x.workoutId === 'vo2_5x4'; }), 'et annulable');
await ev(() => activityDlg('a1')); await wait(200); assert((await calls('debrief')).length === 1 && await pg.locator('#dlg [data-back]').count() === 1, 'fiche : retour gardé, pas de nouvel appel'); await pg.screenshot({ path: out + '/coach-4.png' });
await pg.locator('#dlg [data-coachia^="up:"]').tap(); assert(/Merci/.test(await pg.locator('#dlg [data-back]').innerText()), '« Utile ? » noté');

// 5. bilan de la semaine : admin seulement, du dimanche 17 h au mercredi
await ev(() => { closeDlg(); reset(); rep.week = c => ({ resume: 'Semaine correcte.', priorite: 'Réussir le seuil.', choix: c.options.slice(0, 2).map(o => ({ id: o.id, raison: 'Effort à 9 dimanche.' })) }); });
assert(await ev(() => Coach.weekDue()) === null, 'membre : pas de bilan');
await ev(() => { rep.status = { ok: true, coach: true, week: true }; Coach.state.uid = null; }); await ev(() => Coach.boot()); assert(await ev(() => Coach.weekDue()) === '2026-12-28', 'admin, lundi : bilan de la semaine passée');
await at('2027-01-08T09:00:00+01:00'); assert(await ev(() => Coach.weekDue()) === null, 'vendredi : rien'); await at('2027-01-10T18:00:00+01:00'); assert(await ev(() => Coach.weekDue()) === '2027-01-04', 'dimanche 18 h : bilan de la semaine en cours');
await ev(() => render()); await pg.locator('[data-coachia="week"]').tap(); await wait(400); const w = (await calls('week'))[0]?.ctx;
assert(w?.semaine.seances.length >= 3 && w.semaine_prochaine.length && !/Zoé|1990/.test(JSON.stringify(w)), 'bilan : semaine faite et à venir, anonyme'); console.log('options', JSON.stringify(w?.options), JSON.stringify(w).length, 'car.');
assert(/Semaine correcte/.test(await dlgT()) && await pg.locator('[data-coachia^="wyes"]').count() >= 1, 'propositions à accepter une par une'); await pg.screenshot({ path: out + '/coach-5.png' });
const before = await ev(() => JSON.stringify(S.plan)); await pg.locator('[data-coachia^="wyes"]').first().tap(); await wait(100); assert(await ev(() => JSON.stringify(S.plan)) !== before && /1 proposition acceptée sur 1/.test(await dlgT()), 'accepter : plan modifié, taux d\'acceptation suivi');
await pg.locator('[data-coachia^="wundo"]').first().tap(); await wait(100); assert(await ev(() => JSON.stringify(S.plan)) === before, 'annuler : plan identique');

// 6. coupé dans les réglages
await ev(() => { closeDlg(); TAB = 'profile'; PROFILE_PANE = 'settings'; render(); }); await pg.locator('[data-coachia="off"]').tap(); await wait(100);
const nb = await ev(() => io.length); await ev(() => { activityDlg('a1'); Coach.afterFeel('b', S.plan[0]); TAB = 'today'; TODAY_PANE = 'prog'; closeDlg(); render(); }); await wait(100);
assert(await ev(() => io.length) === nb && await pg.locator('.coach-say').count() === 0, 'désactivé : plus aucun envoi, plus rien d\'affiché');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); process.exit(ok ? 0 : 1);
