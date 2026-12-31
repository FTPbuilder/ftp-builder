// Calendrier : semaines passées repliées, semaine en cours et suivantes visibles, ouverture gardée après un réaffichage
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.', b = await pw.chromium.launch(), errs = []; let ko = 0;
const eq = (a, w, m) => { const x = JSON.stringify(a), y = JSON.stringify(w); if (x !== y) ko++; console.log(x === y ? '✔' : '✘', m, x === y ? '' : `${x} ≠ ${y}`); };
const pg = await (await b.newContext({ ...pw.devices['iPhone 13'], timezoneId:'Europe/Paris' })).newPage(); pg.on('pageerror', e => errs.push(e.message)); await pg.clock.setFixedTime(new Date('2026-12-31T11:00:00+01:00'));
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready);
await pg.evaluate(() => { Onboard.finish({ ...Onboard.draft(), age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21', goalDate:'2027-03-05', endDate:'2027-03-15' }, { quick:true }); S.plan.filter(s => s.date < '2026-12-20').forEach(s => s.status = 'done'); TAB = 'cal'; render(); });
if (!await pg.locator('.week').count()) await pg.locator('#tabs button').nth(1).click();
const vis = s => pg.locator(s).evaluateAll(L => L.filter(e => e.offsetParent).length), n = await pg.evaluate(() => { const w = monday(todayISO()); return { past: new Set(S.plan.filter(s => s.date < w).map(s => monday(s.date))).size, next: S.plan.filter(s => s.date >= w).length }; });
eq([await vis('.week.past'), await vis('.sess')], [0, n.next], 'semaines passées cachées, le reste visible'); eq((await pg.locator('.cal-past').innerText()).includes(`${n.past} sem.`), true, 'résumé des semaines passées');
await pg.locator('.cal-past').scrollIntoViewIfNeeded(); await pg.screenshot({ path: out + '/cal-1.png' });
await pg.click('[data-calpast]'); eq([await vis('.week.past'), await vis('.week.past .sess')], [n.past, 0], 'ouvert : une ligne par semaine, sans détail');
await pg.locator('[data-calwk]').first().click(); eq(await vis('.week.past .sess') > 0, true, 'une semaine dépliée'); await pg.locator('.cal-past').evaluate(e => e.scrollIntoView()); await pg.screenshot({ path: out + '/cal-2.png' });
const a = await vis('.week.past .sess'); await pg.evaluate(() => render()); eq(await vis('.week.past .sess'), a, 'état gardé après réaffichage');
await pg.locator('.week.past .sess').first().click(); eq(await pg.evaluate(() => dlg.open), true, 'séance passée toujours consultable'); await pg.evaluate(() => closeDlg()); await pg.click('[data-calpast]'); eq(await vis('.week.past'), 0, 'refermé');
console.log(ko ? 'ÉCHEC' : 'OK', 'erreurs', errs); await b.close(); process.exit(ko || errs.length ? 1 : 0);
