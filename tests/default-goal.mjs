// Nouvel inscrit : test final proposé 16 semaines plus tard, quelle que soit la date ; brouillon ancien remis à jour ; plan déjà en cours inchangé
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); let ko = 0; const eq = (a, w, m) => { const x = JSON.stringify(a), y = JSON.stringify(w); if (x !== y) ko++; console.log(x === y ? '✔' : '✘', m, x === y ? '' : `${x} ≠ ${y}`); };
async function at(day, draft){ const ctx = await b.newContext({ timezoneId:'Europe/Paris' }), pg = await ctx.newPage(); await pg.clock.setFixedTime(new Date(day + 'T10:00:00+01:00'));
  if (draft) await pg.addInitScript(d => { if (!localStorage.getItem('ftpb_onb_draft')) localStorage.setItem('ftpb_onb_draft', JSON.stringify(d)); }, draft);
  await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); return { ctx, pg }; }
const go = pg => pg.evaluate(() => { const d = Onboard.draft(); Onboard.finish({ ...d, age:28, weightKg:83, ftp:255 }, { quick:true }); return { goal: S.profile.goalDate, end: S.profile.endDate, n: S.plan.length }; });
const ns = []; for (const [d, goal, end] of [['2026-12-31', '2027-04-22', '2027-05-02'], ['2027-02-20', '2027-06-12', '2027-06-22'], ['2027-11-15', '2028-03-06', '2028-03-16']]) { const { ctx, pg } = await at(d), r = await go(pg); eq([r.goal, r.end], [goal, end], `inscription le ${d} : test final le ${goal}`); ns.push(r.n); await ctx.close(); }
console.log('  séances :', ns.join(', ')); eq(ns.every(n => n >= 35), true, 'plan d\'au moins 35 séances à chaque date');
{ const { ctx, pg } = await at('2027-02-20', { goalDate:'2027-03-05', endDate:'2027-03-15', name:'Zoé' }); eq(await pg.evaluate(() => [Onboard.draft().name, Onboard.draft().goalDate]), ['Zoé', '2027-06-12'], 'brouillon ancien : date remise à jour, saisie gardée'); await ctx.close(); }
{ const { ctx, pg } = await at('2026-12-31', { goalDate:'2027-03-05', endDate:'2027-03-15' }); eq((await go(pg)).goal, '2027-03-05', 'date encore valable : respectée');
  const before = await pg.evaluate(() => [S.profile.goalDate, S.profile.endDate, S.plan.length]); await pg.clock.setFixedTime(new Date('2027-02-20T10:00:00+01:00')); await pg.reload(); await pg.waitForFunction(() => Cloud.ready); eq(await pg.evaluate(() => [S.profile.goalDate, S.profile.endDate, S.plan.length]), before, 'plan en cours inchangé'); await ctx.close(); }
console.log(ko ? 'ÉCHEC' : 'OK'); await b.close(); process.exit(ko ? 1 : 0);
