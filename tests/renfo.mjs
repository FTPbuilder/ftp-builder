// Lecteur de séances de renfo : la description Strava (Hevy) met à jour les défis, une seule fois par séance
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], timezoneId: 'Europe/Paris' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-24T13:12:00+01:00'));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
const fail = [], eq = (a, e, m) => { const c = JSON.stringify(a) === JSON.stringify(e); console.log(c ? 'ok' : 'ÉCHEC', m, c ? '' : JSON.stringify(a)); if (!c) fail.push(m); };
const TXT = `Enregistré avec hevyapp.com

Squat (Machine)
Série 1: 110 kg x 8 
Série 2: 130 kg x 8 
Série 3: 140 kg x 8 
Série 4: 140 kg x 10 

Split Squat Bulgare (Haltère)
Série 1: 20 kg x 20 
Série 2: 20 kg x 20 
Série 3: 20 kg x 20 
Série 4: 20 kg x 20 

Chaise
Série 1: 2min 0s
Série 2: 2min 0s

Extension Dos (Hyperextension Lestée)
Série 1: 52.5 kg x 10 

Planche
Série 1: 1min 0s

Planche Latérale
Série 1: 1min 0s
Série 2: 1min 0s

Hollow Rock
Série 1: 1min 0s
`;
const ROW = { strava_id: 21453790587, start_at: '2026-12-24T10:55:05+00:00', name: 'Séance jambes', description: TXT };
const D = '2026-12-24';
const run = (row, times = 1) => pg.evaluate(([row, n]) => { for (let i = 0; i < n; i++) Renfo.applyAll([row]); }, [row, times]);
const day = () => pg.evaluate(D => Object.fromEntries(FTPB.S.challenges.map(c => [c.name, c.entries[D] || 0])), D);
const reset = () => pg.evaluate(() => { const mk = (id, name, unit, x = {}) => ({ id, name, unit, target: 300, step: [1, 2, 5], start: '2026-12-01', end: '2027-03-15', entries: {}, ...x });
  FTPB.S.challenges = [mk('bulgares', 'Squats bulgares', 'reps'), mk('chaise', 'Chaise', 'min'), mk('sh-a', 'Défi chaise', 'min', { shared: 'a' }), mk('squats', 'Squats', 'reps'), mk('gainage', 'Gainage', 'min'), mk('fentes', 'Fentes', 'reps'), mk('perso~1', 'Extensions dos', 'reps')]; FTPB.save(); render(); });
const WANT = { 'Squats bulgares': 80, Chaise: 4, 'Défi chaise': 4, Squats: 34, Gainage: 3, Fentes: 0, 'Extensions dos': 10 };

await reset(); await run(ROW); eq(await day(), WANT, 'séance Hevy lue, défi entre amis et défi personnalisé compris');
eq(/\+80 reps · Squats bulgares/.test((await pg.locator('.toast').allInnerTexts()).join()), true, 'message affiché');
await run(ROW, 3); eq(await day(), WANT, 'relue : rien de plus');
await run({ ...ROW, description: TXT.replace('Série 2: 2min 0s', 'Série 2: 1min 0s') }); eq((await day()).Chaise, 3, 'séance corrigée dans Hevy : écart seulement');
// saisie manuelle
await reset(); await pg.evaluate(() => chAdd('chaise', 4)); await run(ROW); eq(await day(), WANT, 'déjà saisi à la main : pas compté deux fois'); await run(ROW); eq((await day()).Chaise, 4, 'idem à la relecture');
await reset(); await run(ROW); await pg.evaluate(D => { const c = FTPB.S.challenges.find(c => c.id === 'chaise'); chPut(c, D, -4, { ts: Date.now(), fix: true }); }, D); await run(ROW); eq((await day()).Chaise, 0, 'jour effacé à la main : la séance ne revient pas');
// séries saisies une par une, les premières avant le lancement de Hevy (28 déc. : 2 + 1,5 + 1,5 min puis « Chaise » 5 min)
const man = l => pg.evaluate(([l, t0]) => { const c = FTPB.S.challenges.find(c => c.id === 'sh-a'); for (const [m, v] of l) chPut(c, '2026-12-24', v, { ts: t0 + m*60000 }); }, [l, Date.parse(ROW.start_at)]);
const dc = async () => (await day())['Défi chaise'];
await reset(); await man([[-7, 1], [-3, 1.5], [1, 1.5]]); await run(ROW, 3); eq(await dc(), 4, 'séries saisies une par une autour de la séance : comptées une fois');
await reset(); await man([[-3, 1.5]]); await run(ROW, 3); eq(await dc(), 4, 'une partie saisie à la main : seul le reste est ajouté');
await reset(); await man([[2, 5]]); await run(ROW, 3); eq(await dc(), 5, 'plus saisi à la main que dans Hevy : rien de plus, rien de retiré');
await reset(); await man([[-180, 2]]); await run(ROW, 3); eq(await dc(), 6, 'série faite 3 h avant : elle compte en plus');
// l'inverse : séance déjà lue, puis saisie à la main
let said = '', yes = false; pg.on('dialog', x => { said = x.message(); yes ? x.accept() : x.dismiss(); });
await reset(); await run(ROW); await pg.evaluate(() => chAdd('sh-a', 2)); eq([await dc(), (await day()).Chaise, /Séance jambes.*4 min/.test(said)], [4, 4, true], 'saisie après lecture : demande, refus = rien ajouté');
yes = true; await pg.evaluate(() => chAdd('sh-a', 2)); await run(ROW); eq([await dc(), (await day()).Chaise], [6, 6], 'saisie après lecture : accord = ajoutée');
// garde-fous
await reset(); await run({ ...ROW, strava_id: 1, start_at: '2026-12-23T10:55:05+00:00' }); eq(await pg.evaluate(() => FTPB.S.challenges.some(c => Object.keys(c.entries).length)), false, 'séance antérieure à la fonction ignorée');
await reset(); await pg.evaluate(() => { FTPB.S.challenges[1].id = 'chaise~' + Date.now(); }); await run(ROW); eq((await day()).Chaise, 0, 'défi remis à zéro après la séance');
await reset(); await pg.evaluate(() => { FTPB.S.challenges[1].noLink = true; }); await run(ROW); const nl = await day(); eq([nl.Chaise, nl['Défi chaise']], [0, 4], 'défi délié');
// deux appareils : lignes identiques
const logs = []; for (let i = 0; i < 2; i++) { await reset(); await run(ROW); logs.push(await pg.evaluate(() => FTPB.S.challenges.map(c => (c.log || []).map(e => e.ts + ':' + e.v)))); } eq(logs[0], logs[1], 'même journal sur deux appareils');
// formats
const p = t => pg.evaluate(t => Renfo.parse(t).map(x => [x.name, x.reps, +x.min.toFixed(2)]), t);
eq(await p('Logged with hevyapp.com\n\nWall Sit\nSet 1: 45s\nSet 2: 1min 30s\n\nPush Up\nSet 1: 20 reps\nSet 2: +10 kg x 8 @ 8 rpe [Failure]'), [['Wall Sit', 0, 2.25], ['Push Up', 28, 0]], 'Hevy en anglais');
eq(await p('Super séance\nChaise 2x1min30\n- Pompes : 3 x 20\nSquat 4x8 100 kg'), [['Chaise', 0, 3], ['Pompes', 60, 0], ['Squat', 32, 0]], 'écrit à la main');
eq(await p('Que ça PR avec Paco Taco'), [], 'texte libre ignoré');
await reset(); await run(ROW); await pg.evaluate(() => { TAB = 'today'; TODAY_PANE = 'defis'; render(); chEditDlg('chaise'); }); eq(/\+4 min lu dans « Séance jambes »/.test(await pg.locator('#dlg').innerText()), true, 'détail du défi');
if (process.env.SCRATCH) await pg.screenshot({ path: process.env.SCRATCH + '/renfo.png' });
eq(errs, [], 'erreurs JS'); await b.close(); process.exit(fail.length ? 1 : 0);
