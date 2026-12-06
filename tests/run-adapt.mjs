// Recalage du plan course à pied (spec 003, US2) : au démarrage de la semaine, et sur ressenti « très dur » ou douleur.
// Séance clé manquée recasée, 2 séances très dures → −10 %, douleur → footing et −20 %, 3 qualités trop rapides → allures relevées,
// plafond de hausse sur le réalisé (10 % intermédiaire), annulation, séance du jour jamais modifiée, bandeau et historique.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const b = await pw.chromium.launch();
const NOW = '2026-12-15T07:30:00+01:00', T0 = '2026-12-15'; // mardi : la semaine écoulée = 8 → 14 déc.
// prépare un plan semi (mar., jeu., sam., dim.) commencé le 1er déc., puis applique `tweak` (ressentis, séances faites) et recharge :
// au démarrage, le recalage hebdomadaire tourne tout seul (hors ligne : juste après l'initialisation)
async function scenario(name, tweak, after){
  const ctx = await b.newContext({ ...pw.devices['iPhone 13'] }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.clock.setFixedTime(new Date(NOW)); await pg.route('**/*supabase*', r => r.abort());
  await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(300);
  const work = await pg.evaluate(tw => {
    S.profile = { ...defaultProfile(), name:'A', sex:'M', age:35, weightKg:70, sport:'run', runLevel:'inter', runVolumeKm:30, startDate:'2026-12-01' }; S.plan = [];
    S.settings.tourSeen = true; S.settings.onbStep = null; S.runAdapt = []; S.runAdaptWeek = null;
    const T = { ...RUN_DEF(), enabled:true, dist:21, start:'2026-11-30', runDays:[1, 3, 5, 6], runPerWeek:4, vma:15, race:{ name:'Semi', date:'2027-03-21', run:21.1, runDp:0, swim:0, bike:0, bikeDp:0 } };
    S.tri = T; S.triPlan = generateRun(T, '2026-12-01');
    const past = S.triPlan.filter(x => x.sport === 'run' && x.date >= '2026-12-01' && x.date < '2026-12-15');
    const done = (new Function('P', 'S', tw))(past, S) || past; // séances faites (par défaut toutes)
    save();
    return done.map(x => ({ start_at: x.date + 'T07:00:00Z', type:'Course à pied', duration_min: Math.round(triEst(x).sec/60), distance_km: Math.round(triEst(x).m/100*(S.__kmF || 1))/10, avg_hr:150, source:'Intervals.icu' }));
  }, tweak);
  await pg.evaluate(w => localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], token:null, workouts: w })), work);
  const before = await pg.evaluate(() => JSON.stringify(S.triPlan));
  await pg.reload(); await pg.waitForTimeout(600);
  await after(pg, JSON.parse(before));
  assert(!errs.length, `${name} : aucune erreur JS ${errs.join(' | ')}`); await ctx.close();
}
const next7 = `S.triPlan.filter(x => x.sport === 'run' && x.date > '${T0}' && x.date <= '2026-12-22')`;
const byId = (L, id) => L.find(x => x.id === id);

// (a) séance clé manquée → recasée dans la semaine, jamais deux séances clés de suite ; la séance du jour n'est pas touchée
await scenario('manquée', `const m = P.find(x => x.wid === 'qual' && x.date >= '2026-12-08'); S.__m = m.id; return P.filter(x => x !== m);`, async (pg, before) => {
  const r = await pg.evaluate(() => { const id = S.__m || S.triPlan.find(x => x.wasMissed || x.recased)?.id, m = S.triPlan.find(x => x.id === id), e = S.runAdapt.at(-1);
    const keyDays = S.triPlan.filter(x => x.sport === 'run' && x.status === 'planned' && x.date > todayISO() && x.kind === 'key' && x.wid !== 'easy').map(x => x.date).sort();
    const consec = keyDays.some((d, i) => i && diffDays(keyDays[i - 1], d) === 1);
    return { date: m?.date, status: m?.status, recased: m?.recased, reasons: e?.reasons, text: e?.text, consec, today: JSON.stringify(S.triPlan.filter(x => x.date === todayISO())), week: S.runAdaptWeek,
      banner: document.querySelector('.radapt')?.innerText || '' }; });
  const todayBefore = JSON.stringify(before.filter(x => x.date === T0));
  assert(r.recased && r.reasons?.includes('missed') && (r.status === 'skipped' || (r.date > T0 && r.date <= '2026-12-21')), `séance manquée : recasée le ${r.date} ou retirée (${r.status}) · « ${r.text} »`);
  assert(!r.consec, 'jamais deux séances clés deux jours de suite');
  assert(r.today === todayBefore, 'la séance du jour n\'est jamais modifiée');
  assert(r.week === '2026-12-14' && /Semaine recalée/.test(r.banner), 'recalage hebdomadaire fait une fois pour la semaine, bandeau sur l\'accueil');
  // pas de second recalage le même semaine
  const again = await pg.evaluate(() => RunAdapt.check('semaine')); assert(again === null, 'pas de second recalage hebdomadaire la même semaine');
  // annuler
  await pg.click('.radapt [data-radapt^="undo"]'); await pg.waitForTimeout(200);
  const u = await pg.evaluate(() => ({ plan: JSON.stringify(S.triPlan.map(({ id, date, status, min, vd, wid }) => ({ id, date, status, min, vd, wid }))), undone: S.runAdapt.at(-1).undone, banner: !!document.querySelector('.radapt') }));
  const ref = JSON.stringify(before.map(({ id, date, status, min, vd, wid }) => ({ id, date, status, min, vd, wid })));
  assert(u.undone && u.plan === ref && !u.banner, 'Annuler : la semaine revient exactement comme avant, bandeau retiré');
});

// (b) 2 séances notées 9/10 → volume −10 %, allures de qualité un cran plus douces (déclenché par le ressenti)
await scenario('très dur', `return P;`, async pg => {
  await pg.evaluate(() => RunAdapt.check('semaine', { force:true })); // la semaine a déjà été vue
  const r = await pg.evaluate(n7 => { const N = eval(n7), snap = N.map(x => ({ id: x.id, min: x.min, vd: x.vd, wid: x.wid }));
    const past = S.triPlan.filter(x => x.sport === 'run' && x.date >= '2026-12-10' && x.date < todayISO()).slice(-2);
    past.forEach(x => x.feel = { rpe: 9 }); save();
    const e = RunAdapt.check('ressenti'), N2 = eval(n7);
    return { snap, now: N2.map(x => ({ id: x.id, min: x.min, vd: x.vd, wid: x.wid })), reasons: e?.reasons, text: e?.text, again: RunAdapt.check('ressenti') }; }, next7);
  const easy = r.snap.filter(x => x.wid === 'easy' || x.wid === 'long'), q = r.snap.filter(x => x.wid === 'qual');
  assert(r.reasons?.includes('hard') && easy.every(x => Math.abs(byId(r.now, x.id).min - Math.max(x.wid === 'long' ? 30 : 20, Math.round(x.min*0.9/5)*5)) <= 0), `2 séances à 9/10 : footings et longue −10 % (« ${r.text} »)`);
  assert(q.length && q.every(x => Math.abs(byId(r.now, x.id).vd - (x.vd - 0.5)) < 0.01), 'qualité un cran plus douce (VDOT −0,5)');
  assert(r.again === null, 'le même ressenti ne recale pas deux fois');
});

// (c) douleur → qualité remplacée par du footing, −20 %, aucune hausse
await scenario('douleur', `return P;`, async pg => {
  await pg.evaluate(() => RunAdapt.check('semaine', { force:true }));
  // saisie dans la fiche de la séance d'hier
  const id = await pg.evaluate(() => S.triPlan.filter(x => x.sport === 'run' && x.date < todayISO()).at(-1).id);
  const km0 = await pg.evaluate(n7 => runKmOf(eval(n7)), next7);
  await pg.evaluate(i => triDlg(i), id); await pg.waitForTimeout(150);
  assert(await pg.locator('#dlg [data-rfeel=rpe] button').count() === 10, 'fiche : ressenti de 1 à 10, case douleur');
  await pg.click('#dlg [data-rfeel=rpe] button[data-v="6"]'); await pg.check('#rfPain'); await pg.click('#rfSave'); await pg.waitForTimeout(200);
  const r = await pg.evaluate(n7 => { const N = eval(n7); return { qual: N.filter(x => ['qual', 'hills', 'walkrun', 'downhill'].includes(x.wid)).length, km: runKmOf(N), e: S.runAdapt.at(-1), feel: S.triPlan.filter(x => x.feel?.pain).length }; }, next7);
  assert(r.feel === 1 && r.e.reasons.includes('pain') && r.qual === 0, `douleur : plus de séance de qualité cette semaine (« ${r.e.text} »)`);
  assert(r.km < km0*0.85, `volume en baisse (${km0.toFixed(1)} → ${r.km.toFixed(1)} km)`);
});

// (d) 3 séances de qualité de suite « trop rapides » → allures relevées
await scenario('trop rapide', `P.filter(x => x.wid === 'qual').slice(-3).forEach(x => x.eval = { verdict:'fast' }); return P;`, async pg => {
  const r = await pg.evaluate(() => ({ e: S.runAdapt.at(-1), fut: S.triPlan.filter(x => x.sport === 'run' && x.date > todayISO()).slice(0, 3).map(x => x.vd), orig: S.triPlan.filter(x => x.sport === 'run' && x.date > todayISO()).slice(0, 3).map(x => x.origin?.vd) }));
  assert(r.e?.reasons.includes('fast') && r.fut.every((v, i) => Math.abs(v - r.orig[i] - 0.5) < 0.01), `3 qualités trop rapides : VDOT +0,5 sur les séances à venir (${r.orig} → ${r.fut})`);
});

// (e) plafond : semaine réelle bien plus faible que prévu → la semaine à venir ne dépasse pas réel × 1,10
await scenario('plafond', `S.__kmF = 0.6; return P;`, async pg => {
  const r = await pg.evaluate(n7 => { const e = S.runAdapt.at(-1), past = S.triPlan.filter(x => x.sport === 'run' && x.date >= '2026-12-08' && x.date < todayISO());
    const real = past.filter(x => triStatus(x) === 'done').reduce((s, x) => s + (+triDone(x).w.distance_km), 0), plan = runKmOf(past);
    return { e, km: runKmOf(eval(n7).filter(x => x.status === 'planned')), base: Math.max(real, 0.5*plan) }; }, next7);
  assert(r.e?.reasons.includes('cap') && r.km <= r.base*1.10 + 0.6, `plafond 10 % (intermédiaire) : ${r.km.toFixed(1)} km prévus pour ${r.base.toFixed(1)} km de base`);
  await pg.evaluate(() => { TAB = 'profile'; render(); });
  assert(/Recalages du plan course/i.test(await pg.locator('#app').innerText()), 'Profil : historique des recalages');
  await pg.click('#app [data-radapt^="view"]'); await pg.waitForTimeout(150);
  assert(/plafond appliqué : \+10 %/i.test(await pg.locator('#dlg').innerText()), 'détail : avant → après et plafond appliqué');
});

// (f) absence : séances pendant l'absence recasées juste après ou retirées
await scenario('absence', `return P;`, async pg => {
  await pg.evaluate(() => RunAdapt.check('semaine', { force:true }));
  const r = await pg.evaluate(() => { S.profile.absences = [{ id:'ab1', from:'2026-12-17', to:'2026-12-20', moves:[] }]; const e = RunAdapt.check('absence');
    return { e, inAbs: S.triPlan.filter(x => x.sport === 'run' && x.status === 'planned' && x.date >= '2026-12-17' && x.date <= '2026-12-20').length }; });
  assert(r.e?.reasons.includes('absence') && r.inAbs === 0, `absence : plus aucune séance pendant l'absence (« ${r.e?.text} »)`);
});

// (g) export montre : séance de course au format FIT (sport course, cibles de vitesse), validée par le SDK Garmin
await scenario('montre', `return P;`, async pg => {
  const bytes = await pg.evaluate(() => Array.from(encodeRunWorkout(S.triPlan.find(x => x.wid === 'qual' && x.date > todayISO()))));
  const { createRequire } = await import('module'), req = createRequire((process.env.SCRATCH || '.') + '/package.json');
  const { Decoder, Stream } = await import(req.resolve('@garmin/fitsdk'));
  const dec = new Decoder(Stream.fromBuffer(Buffer.from(bytes))), integ = dec.isFIT() && dec.checkIntegrity(), { messages, errors } = dec.read();
  const wk = messages.workoutMesgs?.[0], st = messages.workoutStepMesgs || [];
  const sp = st.find(s => s.targetType === 'speed');
  assert(integ && !errors.length && wk?.sport === 'running' && st.length === wk.numValidSteps && !!sp, `FIT course : intégrité, sport course, ${st.length} étapes, cibles de vitesse`);
  const dl = pg.waitForEvent('download'); await pg.evaluate(() => triDlg(S.triPlan.find(x => x.wid === 'qual' && x.date > todayISO()).id)); await pg.click('#dlg [data-runwatch]');
  assert(/\.fit$/.test((await dl).suggestedFilename()), 'sans Intervals.icu : « Envoyer sur ma montre » télécharge le .fit');
  const icu = await pg.evaluate(() => { const x = S.triPlan.find(y => y.wid === 'hills') || { ...S.triPlan.find(y => y.wid === 'qual'), wid:'hills', p:0.5 }; return triIcuText(x); });
  assert(/Z4 HR/.test(icu) && !/Z4 HR/.test(await pg.evaluate(() => triIcuText(S.triPlan.find(x => x.wid === 'qual' && x.date > todayISO())))), 'Intervals.icu : montées à la FC (Z4 HR), fractions à l\'allure (% Pace)');
});

console.log(ok ? 'OK' : 'ÉCHEC'); await b.close(); process.exit(ok ? 0 : 1);
