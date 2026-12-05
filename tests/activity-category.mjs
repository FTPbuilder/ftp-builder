// Catégorie d'une sortie vélo choisie à la main : Home trainer / Sortie / Vélotaf · déplacement (« Modifier l'activité »).
// Cas réel : trajet vers un spot de course rangé en home trainer faute de distance → déplacement ; un trajet de 25 km reste un déplacement ;
// une vraie sortie de 7 km n'est plus prise pour un vélotaf. Le calendrier et la fiche suivent.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const fails = [], assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); fails.push(m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-05T21:00:00+01:00'));
await pg.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
  const days = {}; for (let d = 0; d < 7; d++) days[d] = { avail: true, max: 90 };
  const act = (id, km, x) => ({ id, date: '2026-12-05', name: id, durationS: 1300, source: 'intervals', startTs: 1796462389, tss: 16, distanceKm: km, spdSample: Array(300).fill(20), sampleSecs: 1300, ...x });
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version: 2, updatedAt: Date.now(), profile: { name: 'Arnaud', sex: 'M', age: 35, weightKg: 81, heightCm: 180, ftp: 255, hrMax: 190, goalFtp: 300,
    goalDate: '2027-03-15', endDate: '2027-03-15', minSessions: 35, startDate: '2026-10-26', days, keyPerWeek: 2, optionalPerWeek: 0, holidays: true, testProtocol: 'ramp', intensityAdj: 1, ctl0: 40 },
    plan: [], ftpHistory: [{ date: '2026-10-26', ftp: 255, source: 'test' }], settings: { theme: 'auto', tourSeen: true },
    activities: [act('spot', null, { indoor: true }), act('trajet25', 25, { indoor: false }), act('boucle7', 7, { indoor: false })] }));
});
await pg.goto(new URL('../index.html', import.meta.url).href);
await pg.waitForFunction(() => window.FTPB);
const cats = () => pg.evaluate(() => Object.fromEntries(FTPB.S.activities.map(a => [a.id, actCat(a)])));
assert(JSON.stringify(await cats()) === JSON.stringify({ spot: 'ht', trajet25: 'out', boucle7: 'taf' }), 'au départ : home trainer (pas de distance), sortie (25 km), vélotaf (7 km) ' + JSON.stringify(await cats()));

const setCat = async (id, v) => {
  await pg.evaluate(id => activityDlg(id), id); await pg.click('#editAct'); await pg.waitForSelector('#eCat');
  await pg.click(`#eCat [data-v="${v}"]`); const hint = await pg.locator('#eCatHint').innerText(); await pg.click('#eSave'); await pg.waitForTimeout(150); return hint;
};
await pg.evaluate(() => activityDlg('spot')); await pg.click('#editAct'); await pg.waitForSelector('#eCat');
const seg = await pg.evaluate(() => [...document.querySelectorAll('#eCat button')].map(x => [x.dataset.v, x.innerText, x.classList.contains('on')]));
assert(seg.map(x => x[0]).join() === 'ht,out,taf' && seg[0][2] && /Déplacement/.test(seg[2][1]), 'trois catégories, home trainer sélectionné');
const fit = await pg.evaluate(() => { const s = document.querySelector('#eCat'); return s.scrollWidth <= s.clientWidth + 1; });
assert(fit, 'les trois boutons tiennent sur la largeur d\'un téléphone');
await pg.screenshot({ path: out + '/activity-category.png' });
await pg.click('#eCancel');

const h = await setCat('spot', 'taf');
assert(/aller à une course/.test(h), 'explication du déplacement : ' + h);
await setCat('trajet25', 'taf'); await setCat('boucle7', 'out');
const s = await pg.evaluate(() => FTPB.S.activities.map(a => [a.id, a.cat, a.indoor, actCat(a), isVelotaf(a), isIndoor(a)]));
assert(JSON.stringify(s.map(x => x[3])) === JSON.stringify(['taf', 'taf', 'out']), 'catégories choisies appliquées ' + JSON.stringify(s));
assert(s[0][2] === false && s[0][1] === 'taf' && !s[0][5], 'le trajet n\'est plus compté en home trainer');
await pg.evaluate(() => activityDlg('trajet25'));
assert(/Vélotaf · déplacement/.test(await pg.locator('#dlg .act-cat').innerText()), 'la fiche affiche la catégorie');
await pg.evaluate(() => closeDlg());

// calendrier : deux pastilles vélotaf, une sortie
await pg.evaluate(() => { TAB = 'cal'; render(); });
const cell = await pg.evaluate(() => { const c = document.querySelector('[data-calday="2026-12-05"]'); return c ? { dots: [...c.querySelectorAll('.dots i')].map(i => i.className), title: c.title } : null; });
assert(cell && cell.dots.filter(x => x === 'taf').length === 2 && cell.dots.includes('ext') && !cell.dots.includes('in'), 'calendrier : ' + JSON.stringify(cell?.dots));
assert(/Vélotaf · spot/.test(cell?.title || ''), 'infobulle du jour : ' + (cell?.title || '').replace(/\n/g, ' | '));

// un ré-import ne défait pas la catégorie (comme le reste d'une correction)
const keep = await pg.evaluate(() => { const a = FTPB.S.activities.find(x => x.id === 'spot'); return a.linkManual === true && a.cat === 'taf'; });
assert(keep, 'correction marquée manuelle (conservée au ré-import)');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
if (fails.length) console.error('ÉCHECS :', fails.join(' | '));
await b.close();
