// Spec 004 : bibliothèque de séances par famille (Ajuster), conseil forme basse → endurance, « Je me sens à plat », séance clé recasée
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], colorScheme: 'dark' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-10T07:30:00+01:00'));
await pg.addInitScript(() => {
  if (localStorage.getItem('ftpb_state_v1')) return;
  const days = { 0:{avail:false,max:75}, 1:{avail:true,max:75}, 2:{avail:true,max:75}, 3:{avail:false,max:75}, 4:{avail:true,max:75}, 5:{avail:false,max:120}, 6:{avail:true,max:120} };
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:1, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:30, weightKg:84, heightCm:181, ftp:260, hrMax:193, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, holidays:true, testProtocol:'ramp', intensityAdj:1, ctl0:40 }, plan:[], activities:[], ftpHistory:[], settings:{ theme:'auto' } }));
});
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname); await pg.waitForTimeout(300);
const setup = () => pg.evaluate(() => {
  S.plan = generatePlan(S.profile);
  let s = S.plan.find(x => x.date === todayISO()); if (!s) { s = S.plan.find(x => x.status === 'planned'); s.date = todayISO(); }
  s.workoutId = 'thr_2x15'; s.kind = 'key'; s.status = 'planned'; delete s.adj; delete s.origWorkoutId;
  if (S.settings) delete S.settings.flatDay;
  window._sc = { v:70, level:'ok' }; Health.score = () => window._sc; save(); render(); return s.id;
});
let sid = await setup();
// 1. bibliothèque depuis Ajuster (fiche séance)
await pg.evaluate(id => sessionDlg(id), sid); await pg.waitForTimeout(150);
await pg.locator(`#dlg [data-wlib="${sid}"]:not([data-wfam])`).first().tap(); await pg.waitForTimeout(150);
assert(/Bibliothèque de séances/i.test(await pg.locator('#dlg').innerText()), 'bibliothèque ouverte depuis Ajuster');
const secs = await pg.locator('#dlg .wl-sec').count();
assert(secs === 8, `toutes les familles listées (${secs})`);
await pg.screenshot({ path: out + '/wlib-1.png' });
await pg.locator('#dlg .wl-chips [data-wfam="end"]').tap(); await pg.waitForTimeout(150);
assert(await pg.locator('#dlg .wl-sec').count() === 1 && /Endurance/.test(await pg.locator('#dlg .wl-sec').innerText()), 'filtre Endurance');
const w = await pg.locator('#dlg .wl-row').first().innerText();
assert(/\d+ W/.test(w) && /TSS/.test(w), 'ligne : durée, TSS et watts sur la FTP');
await pg.locator('#dlg [data-wpick="end_60"]').tap(); await pg.waitForTimeout(150);
let st = await pg.evaluate(id => { const s = S.plan.find(x => x.id === id), m = S.plan.find(x => x.movedFrom === id); return { w: s.workoutId, o: s.origWorkoutId, m: m && { w: m.workoutId, d: m.date }, today: todayISO(), conflict: m ? hardConflict(m, m.date) : null }; }, sid);
assert(st.w === 'end_60' && st.o === 'thr_2x15', 'séance remplacée par Endurance 1 h');
assert(st.m && st.m.w === 'thr_2x15' && st.m.d > st.today && !st.conflict, 'séance clé recasée plus tard sans conflit ' + JSON.stringify(st.m));
await pg.locator(`#dlg [data-sx="orig"]`).first().tap(); await pg.waitForTimeout(150);
st = await pg.evaluate(id => ({ w: S.plan.find(x => x.id === id).workoutId, m: S.plan.filter(x => x.movedFrom === id).length }), sid);
assert(st.w === 'thr_2x15' && st.m === 0, 'revenir à la séance prévue : séance recasée retirée');
// raccourci « Remplacer par une récup » → filtre Récup
await pg.locator(`#dlg [data-wfam="rec"][data-wlib]`).first().tap(); await pg.waitForTimeout(150);
assert(await pg.locator('#dlg .wl-chips [data-wfam="rec"].on').count() === 1 && await pg.locator('#dlg .wl-sec').count() === 1, 'récup : bibliothèque ouverte sur Récup');
await pg.evaluate(() => closeDlg());
// 2. énergie basse → endurance / endurance avec relances
sid = await setup();
await pg.evaluate(() => { window._sc = { v:32, level:'bad' }; render(); });
const fa = pg.locator('#app .fadv.fa-home');
assert(await fa.locator('[data-wpick="end_60"]').count() === 1 && await fa.locator('[data-wpick="end_neuro"]').count() === 1, 'conseil : endurance ou endurance avec relances');
await pg.screenshot({ path: out + '/wlib-2.png' });
await fa.locator('[data-wpick="end_neuro"]').tap(); await pg.waitForTimeout(200);
await pg.evaluate(() => closeDlg());
assert(await pg.evaluate(id => S.plan.find(x => x.id === id).workoutId, sid) === 'end_neuro', 'conseil : endurance avec relances choisie');
assert(/remplacée par/.test(await pg.locator('#app .fadv.fa-home').innerText()), 'conseil : rappel de la séance remplacée');
// 3. « Je me sens à plat » avec une énergie haute
sid = await setup();
await pg.evaluate(() => { window._sc = { v:85, level:'ok' }; render(); });
await pg.evaluate(id => sessionDlg(id), sid); await pg.waitForTimeout(150);
await pg.locator(`#dlg [data-flat="${sid}"]`).tap(); await pg.waitForTimeout(200);
assert(await pg.locator('#dlg .fadv [data-wpick="end_60"]').count() === 1, '« Je me sens à plat » : endurance proposée dans la fiche');
await pg.evaluate(() => closeDlg());
assert(/à plat/.test(await pg.locator('#app .fadv.fa-home').innerText()), '« Je me sens à plat » : conseil sur l\'accueil');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close();
