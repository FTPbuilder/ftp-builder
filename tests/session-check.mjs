// Spec 005 : contrôle de pertinence des séances — garde-fous par règles (veille de test, 48 h) et avis du coach IA sur des données relues
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], colorScheme: 'dark' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-15T08:40:00+01:00'));
await pg.addInitScript(() => {
  if (localStorage.getItem('ftpb_state_v1')) return;
  const days = { 0:{avail:true,max:75}, 1:{avail:true,max:75}, 2:{avail:false,max:75}, 3:{avail:true,max:75}, 4:{avail:false,max:75}, 5:{avail:true,max:120}, 6:{avail:false,max:120} };
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:3, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:36, weightKg:83, heightCm:181, ftp:270, hrMax:195, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40, sport:'bike' }, plan:[], activities:[], ftpHistory:[], settings:{ theme:'auto', tourSeen:true } }));
});
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname); await pg.waitForTimeout(300);
// plan maîtrisé : rappels aujourd'hui (veille de test), test rampe demain, seuil il y a 2 jours
const setup = (today = 'openers') => pg.evaluate(today => {
  const P = (d, w, kind = 'key', block = 'Allégée + retest') => ({ id: 'p' + d + w, date: addDays(todayISO(), d), week: 7, block, kind, workoutId: w, status: d < 0 ? 'done' : 'planned' });
  S.plan = [P(-2, 'thr_4x8', 'key', 'Seuil'), P(0, today, 'recovery'), P(1, 'ramp', 'test'), P(4, 'vo2_5x4', 'key', 'VO2')];
  if (S.settings) delete S.settings.flatDay;
  window._sc = { v: 70, level: 'mid', parts: [] }; Health.score = () => window._sc; save(); render(); return S.plan[1].id;
}, today);
let sid = await setup();
const cur = () => pg.evaluate(id => S.plan.find(x => x.id === id).workoutId, sid);
const tss = await pg.evaluate(() => ({ op: wTSS('openers'), rec: wTSS('rec_45'), ou: wTSS('ou_3x9') }));
console.log('TSS', tss);

// 1. bibliothèque : les séances interdites la veille d'un test sont marquées
await pg.evaluate(id => wlibDlg(id), sid); await pg.waitForTimeout(150);
const ouRow = pg.locator('#dlg .wl-row', { has: pg.locator('[data-wpick="ou_3x9"]') });
assert(/⛔ veille de test FTP/.test(await ouRow.innerText()), 'bibliothèque : over-unders marquées « veille de test FTP »');
const recRow = pg.locator('#dlg .wl-row', { has: pg.locator('[data-wpick="rec_45"]') });
assert(!/⛔|⚠️/.test(await recRow.innerText()), 'bibliothèque : la récup n\'est pas marquée');
await pg.screenshot({ path: out + '/check-1.png' });

// 2. choisir les over-unders : fenêtre de blocage, « Garder » ne change rien
await ouRow.locator('[data-wpick="ou_3x9"]').tap(); await pg.waitForTimeout(150);
assert(/Pas cette séance aujourd'hui/i.test(await pg.locator('#dlg').innerText()) && /Veille de test FTP/.test(await pg.locator('#dlg').innerText()), 'veille de test : fenêtre de blocage avec la raison');
assert(!/le lendemain : deux séances intenses/.test(await pg.locator('#dlg').innerText()), 'le test du lendemain n\'est pas compté deux fois (règle 48 h)');
await pg.screenshot({ path: out + '/check-2.png' });
await pg.locator('#scKeep').tap(); await pg.waitForTimeout(150);
assert(await cur() === 'openers', 'garder : la séance prévue reste « Rappels »');

// 3. « Remplacer quand même » : l'utilisateur garde la main, mais le conseil du jour signale la séance
await pg.evaluate(id => wlibDlg(id), sid); await pg.waitForTimeout(100);
await pg.locator('#dlg [data-wpick="ou_3x9"]').tap(); await pg.waitForTimeout(100);
await pg.locator('#scGo').tap(); await pg.waitForTimeout(150);
assert(await cur() === 'ou_3x9', 'remplacer quand même : over-unders appliquées');
await pg.evaluate(() => { closeDlg(); TAB = 'today'; render(); }); await pg.waitForTimeout(100);
const adv = await pg.evaluate(() => { const a = formeAdvice(); return a && { lvl: a.lvl, title: a.title, text: a.text, btns: a.btns }; });
assert(adv?.title === 'Séance du jour à revoir' && adv.lvl === 'bad' && /Veille de test FTP/.test(adv.text) && /btn sm primary" data-sx="orig"/.test(adv.btns), 'conseil du jour : séance à revoir, « Revenir à la séance prévue » en avant');
await pg.evaluate(id => sessionDlg(id), sid); await pg.waitForTimeout(150);
await pg.screenshot({ path: out + '/check-3.png' });
await pg.locator('#dlg .fadv [data-sx="orig"]').first().tap(); await pg.waitForTimeout(150);
assert(await cur() === 'openers', 'retour à la séance prévue');

// 4. la récup passe sans fenêtre
await pg.evaluate(id => wlibDlg(id, 'rec'), sid); await pg.waitForTimeout(100);
await pg.locator('#dlg [data-wpick="rec_45"]').tap(); await pg.waitForTimeout(150);
assert(await cur() === 'rec_45' && !/Pas cette séance/.test(await pg.locator('#dlg').innerText()), 'récup choisie sans blocage');

// 5. 48 h : seuil hier, endurance prévue aujourd'hui (hors veille de test) → « Plus dur » vers un seuil avertit
await pg.evaluate(() => { S.plan = S.plan.filter(x => x.workoutId !== 'ramp'); });
sid = await setup('end_60'); await pg.evaluate(() => { S.plan = S.plan.filter(x => x.workoutId !== 'ramp'); S.plan[0].date = addDays(todayISO(), -1); save(); });
const r48 = await pg.evaluate(id => SessionCheck.rules(S.plan.find(x => x.id === id), 'thr_4x8'), sid);
assert(r48.verdict === 'warn' && r48.tags.includes('intense < 48 h') && r48.tags.includes('semaine allégée'), 'règles : 48 h et semaine allégée ' + JSON.stringify(r48.tags));

// 6. avis du coach IA : données relues avant l'appel, contexte daté, verdict affiché, relancé quand une donnée change
sid = await setup('thr_4x8');
await pg.evaluate(id => {
  const s = S.plan.find(x => x.id === id); s.kind = 'key'; s.block = 'Seuil'; S.plan = S.plan.filter(x => x.workoutId !== 'ramp');
  window._io = { load: 0, icu: 0, inbox: 0, calls: [] }; window._fr = { loadedAt: 0, lastSleep: '2026-12-10', lastHrv: '2026-12-10' };
  Object.defineProperty(Cloud, 'user', { get: () => ({ id: 'u1' }), configurable: true });
  Object.defineProperty(Cloud, 'icu', { get: () => ({ connected: true }), configurable: true });
  Object.defineProperty(Cloud, 'sb', { get: () => ({ functions: { invoke: async (fn, { body }) => { window._io.calls.push(body); await new Promise(r => setTimeout(r, 50));
    return { data: { verdict: 'deconseille', raison: 'Seuil avant-hier et VO2max dans 4 jours : garde une endurance.', alternative: 'end_60' } }; } } }), configurable: true });
  Cloud.autoIcu = async () => { window._io.icu++; }; Cloud.importInbox = async () => { window._io.inbox++; return 0; };
  Health.load = async () => { window._io.load++; window._fr.loadedAt = Date.now(); }; Health.freshness = () => ({ ...window._fr });
  CoachAI.check = async () => true;
  save(); render();
}, sid);
await pg.evaluate(id => sessionDlg(id), sid); await pg.waitForTimeout(100);
await pg.locator('#dlg [data-sx="easier"]').first().tap(); await pg.waitForTimeout(600);
const io = await pg.evaluate(() => window._io);
assert(io.icu === 1 && io.inbox === 1 && io.load === 1, 'données relues avant l\'avis (Intervals, boîte Strava, Apple Santé) ' + JSON.stringify({ icu: io.icu, inbox: io.inbox, load: io.load }));
const c0 = io.calls[0]?.ctx;
assert(io.calls.length === 1 && io.calls[0].action === 'check' && c0.prevue.id === 'thr_4x8' && c0.choisie.id !== 'thr_4x8', 'appel « check » : séance prévue et séance choisie');
assert(c0.donnees.forme_du_jour === false && c0.forme === null && c0.donnees.derniere_nuit === '2026-12-10', 'données de forme anciennes : signalées, forme non envoyée');
assert(Array.isArray(c0.plan_autour) && c0.plan_autour.some(x => x.jour === -2) && c0.alternatives.some(a => a.id === 'end_60') && !/"name"|Arnaud|\blat\b|\blon\b/.test(JSON.stringify(c0)), 'contexte : plan autour, alternatives, anonyme');
let a = await pg.evaluate(() => { const a = formeAdvice(); return a && { title: a.title, text: a.text, btns: a.btns }; });
assert(a?.title === 'Le coach a un doute' && /sans données de forme de la nuit/.test(a.text) && /data-wpick="end_60"/.test(a.btns), 'avis affiché : doute du coach, alternative proposée');
await pg.evaluate(() => { closeDlg(); render(); }); await pg.waitForTimeout(100);
await pg.screenshot({ path: out + '/check-4.png' });
await pg.waitForTimeout(300);
assert((await pg.evaluate(() => window._io.calls.length)) === 1, 'avis gardé tant que le contexte ne change pas (pas de nouvel appel)');
// la nuit arrive : nouvel avis, avec la forme du jour
await pg.evaluate(() => { window._fr.lastSleep = todayISO(); window._sc = { v: 72, level: 'mid', parts: [{ k: 'Sommeil', d: '7 h 40 cette nuit' }] }; render(); }); await pg.waitForTimeout(600);
const c1 = await pg.evaluate(() => window._io.calls[1]?.ctx);
assert(c1 && c1.donnees.forme_du_jour === true && c1.forme?.score === 72, 'nouvelle nuit : avis relancé avec la forme du jour');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close();
