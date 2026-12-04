// Garde-fou de chargement : un fichier js/ qui ne se charge pas (coupure réseau) → un rechargement automatique, puis un bandeau « Réessayer ».
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const url = new URL('../index.html', import.meta.url).href;
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); let loads = 0; pg.on('framenavigated', f => { if (f === pg.mainFrame()) loads++; }); // chaque ouverture, même interrompue par un rechargement

// chargement normal : pas de bandeau, pas de rechargement
await pg.goto(url); await pg.waitForTimeout(500);
assert(loads === 1, 'chargement normal : une seule ouverture');
assert(await pg.locator('#loadFail').count() === 0, 'chargement normal : pas de bandeau');

// 05-charts.js ne se charge pas : un rechargement automatique, puis le bandeau
await pg.route('**/js/05-charts.js*', r => r.abort()); loads = 0;
await pg.goto(url); await pg.waitForSelector('#loadFail', { timeout: 10000 }).catch(() => {});
assert(loads === 2, `fichier manquant : rechargé une seule fois tout seul (${loads} ouverture(s))`);
assert(await pg.locator('#loadFail').isVisible(), 'fichier manquant : bandeau affiché');
assert(/Connexion instable/.test(await pg.locator('#loadFail').innerText()), 'le bandeau explique le souci');

// le réseau revient : « Réessayer » recharge et l'app repart normalement
await pg.unroute('**/js/05-charts.js*'); loads = 0;
await pg.locator('#loadFail button').tap(); await pg.waitForLoadState('load'); await pg.waitForTimeout(500);
assert(loads === 1, 'Réessayer recharge la page');
assert(await pg.locator('#loadFail').count() === 0, 'réseau revenu : plus de bandeau');
assert(await pg.evaluate(() => typeof lineChart === 'function'), 'réseau revenu : les graphiques sont disponibles');
assert(await pg.evaluate(() => sessionStorage.getItem('ftpb_load_retry')) === null, 'réseau revenu : le compteur de rechargement est remis à zéro');

// fichier arrivé tronqué (erreur de syntaxe) : même garde-fou
await pg.evaluate(() => sessionStorage.clear());
await pg.route('**/js/05-charts.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'function lineChart({ series' })); loads = 0;
await pg.goto(url); await pg.waitForSelector('#loadFail', { timeout: 10000 }).catch(() => {});
assert(loads === 2 && await pg.locator('#loadFail').isVisible(), `fichier tronqué : rechargé une fois puis bandeau (${loads} ouverture(s))`);
await pg.screenshot({ path: (process.env.SCRATCH || '.') + '/load-fail.png' });
await b.close();
