// Mode « sans programme » : objectif de N séances / semaine sur les sports cochés (ex. course + renfo, 15 min mini).
// Passage depuis Profil (plan course retiré, historique gardé), accueil « Objectif 2/3 », volet, calendrier, bilan du dimanche.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], colorScheme:'dark' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-06T18:00:00+01:00')); // dimanche 18 h : bilan de la semaine 30/11 → 6/12
await pg.route('**/*supabase*', r => r.abort());
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(300);
await pg.evaluate(() => {
  S.profile = { ...defaultProfile(), name:'C', sex:'F', age:32, weightKg:58, sport:'run', runLevel:'deb', runVolumeKm:10, startDate:'2026-11-01' }; S.plan = [];
  S.settings.tourSeen = true; S.settings.onbStep = null;
  const T = { ...RUN_DEF(), enabled:true, dist:10, start:'2026-11-30', runDays:[1, 3, 5], runPerWeek:3, vma:12, race:{ name:'10 km', date:'2027-02-14', run:10, runDp:0, swim:0, bike:0, bikeDp:0 } };
  S.tri = T; S.triPlan = generateRun(T, '2026-12-01'); save();
  const W = (d, h, type, min) => ({ start_at: `${d}T${h}:00:00Z`, type, duration_min: min, source:'Apple Watch' });
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], token:null, workouts:[
    W('2026-12-01', '07', 'Course à pied', 35), W('2026-12-01', '07', 'Course à pied', 34), // doublon Santé / Strava : une seule séance
    W('2026-12-03', '18', 'Renforcement musculaire', 45), W('2026-12-04', '12', 'Marche', 60), W('2026-12-05', '09', 'Renforcement musculaire', 10), // marche non cochée, renfo trop court
    W('2026-11-24', '07', 'Course à pied', 30), W('2026-11-26', '07', 'Course à pied', 30), W('2026-11-28', '07', 'Renforcement musculaire', 40), // semaine d'avant : 3/3
  ] }));
});
await pg.reload(); await pg.waitForTimeout(600);
// passage en mode objectif depuis Profil
await pg.evaluate(() => { document.querySelector('button[data-tab=profile]').click(); }); await pg.waitForTimeout(300);
const hasOpt = await pg.evaluate(() => !!document.querySelector('[data-sport-switch] option[value=free]'));
assert(hasOpt, 'Profil : option « Sans programme (objectif hebdo) »');
await pg.evaluate(() => { const s = document.querySelector('[data-sport-switch]'); s.value = 'free'; s.dispatchEvent(new Event('change', { bubbles:true })); }); await pg.waitForTimeout(300);
const now0 = await pg.locator('#fgNow').innerText();
assert(/2\/3/.test(now0), `réglages : aperçu de la semaine (${now0})`);
await pg.screenshot({ path: out + '/free-settings.png' });
await pg.click('#fgSave'); await pg.waitForTimeout(400);
const st = await pg.evaluate(() => ({ sport: S.profile.sport, tri: triOn(), goal: S.freeGoal, future: (S.triPlan || []).length }));
assert(st.sport === 'free' && !st.tri && st.goal.perWeek === 3 && st.goal.sports.join() === 'rn,st', 'mode objectif enregistré, plan course désactivé');
// accueil
await pg.evaluate(() => document.querySelector('button[data-tab=today]').click()); await pg.waitForTimeout(400);
const hero = (await pg.locator('.home .hero').innerText()).replace(/\s+/g, ' ');
assert(/Objectif/i.test(hero) && /2\s*\/\s*3/.test(hero), `accueil : Objectif 2/3 (${hero})`);
await pg.screenshot({ path: out + '/free-home.png' });
// volet Objectif
await pg.click('.home .hero'); await pg.waitForTimeout(400);
const pane = await pg.locator('#todayPane').innerText();
assert(/encore 1 séance/i.test(pane) && /moins de 15 min/.test(pane) && /sport non compté/.test(pane), 'volet : séances comptées, trop courtes, sport non coché');
await pg.locator('#todayPane').screenshot({ path: out + '/free-pane.png' });
// calendrier
await pg.evaluate(() => document.querySelector('button[data-tab=cal]').click()); await pg.waitForTimeout(400);
const cal = await pg.locator('body').innerText();
assert(/Mon objectif/i.test(cal) && !/Préparer une course/i.test(cal), 'calendrier : carte « Mon objectif », pas de programme');
// barre de l'historique touchée : détail de la semaine
await pg.locator('[data-fgw="2026-11-30"]').first().dispatchEvent('click'); await pg.waitForTimeout(300);
const wd = await pg.locator('#dlgBody').innerText();
assert(/2\/3/.test(wd) && /Course\s*×1/.test(wd) && /Renfo\s*×1/.test(wd) && /sport non compté/.test(wd), 'barre touchée : sports comptés de la semaine');
await pg.screenshot({ path: out + '/free-week.png' });
await pg.evaluate(() => closeDlg());
// bilan du dimanche
await pg.evaluate(() => document.querySelector('button[data-tab=today]').click()); await pg.waitForTimeout(300);
const ban = await pg.locator('[data-story]').first().innerText();
assert(/Séances, objectif, régularité/.test(ban), 'bandeau du bilan adapté');
await pg.click('[data-story]'); await pg.waitForTimeout(400);
const s1 = await pg.locator('#story .sty-s.on').innerText();
assert(/2\s*\/\s*3/.test(s1) && /une séance près/i.test(s1), `bilan : 2/3, à une séance près (${s1.replace(/\s+/g, ' ').slice(0, 80)})`);
await pg.screenshot({ path: out + '/free-story1.png' });
await pg.evaluate(() => showSlide(2)); await pg.waitForTimeout(200);
await pg.screenshot({ path: out + '/free-story3.png' });
console.log(ok && !errs.length ? 'OK' : 'ÉCHEC', 'erreurs', errs); await b.close(); process.exit(ok && !errs.length ? 0 : 1);
