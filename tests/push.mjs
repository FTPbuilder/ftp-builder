// Notifications : réglages (iPhone non installé, activer, préférences, test, couper), déconnexion, ouverture depuis une notification, et vrai service worker (message reçu → notification affichée)
import http from 'http'; import fs from 'fs'; import path from 'path';
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.', root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); let ko = 0;
const eq = (a, w, m) => { const x = JSON.stringify(a), y = JSON.stringify(w); if (x !== y) ko++; console.log(x === y ? '✔' : '✘', m, x === y ? '' : `${x} ≠ ${y}`); };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0].replace(/\/$/, '/index.html'))); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': { '.js':'text/javascript', '.html':'text/html', '.png':'image/png', '.webmanifest':'application/json' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://localhost:${srv.address().port}/`;
const b = await pw.chromium.launch(); const errs = [];
async function open(ctx, q = ''){ const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); await pg.goto(url + q); await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); return pg; }
const start = pg => pg.evaluate(() => { if (!S.profile) Onboard.finish({ ...Onboard.draft(), age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' }, { quick:true }); });
const mock = pg => pg.evaluate(() => { window._c = []; let on = false, prefs = { social:true, ranking:true }; const key = 'B' + 'A'.repeat(86);
  const sb = { functions:{ invoke: async (fn, { body }) => { _c.push(body.action); if (body.action === 'subscribe') on = true; if (body.action === 'unsubscribe') on = false; if (body.action === 'prefs') prefs = { social:body.social, ranking:body.ranking }; return { data: body.action === 'status' ? { key, on, prefs } : body.action === 'test' ? { sent:1 } : { ok:true } }; } }, auth:{ signOut: () => _c.push('signOut') } };
  Object.defineProperty(Cloud, 'sb', { get: () => sb, configurable:true }); Object.defineProperty(Cloud, 'user', { get: () => ({ id:'me', email:'a@b.fr' }), configurable:true });
  PROFILE_PANE = 'settings'; TAB = 'profile'; render(); });
const card = pg => pg.locator('#pushCard').innerText();

// 1. iPhone dans Safari : pas d'API, mode d'emploi
{ const ctx = await b.newContext({ ...pw.devices['iPhone 13'] }); await ctx.addInitScript(() => { delete window.PushManager; delete window.Notification; }); const pg = await open(ctx); await start(pg); await mock(pg); eq(/Sur l'écran d'accueil/.test(await card(pg)), true, 'iPhone non installé : mode d\'emploi'); await ctx.close(); }

// 2. activer, régler, tester, couper (service push simulé)
{ const ctx = await b.newContext({ ...pw.devices['iPhone 13'] }); await ctx.addInitScript(() => { let sub = null, perm = 'default';
    Object.defineProperty(Notification, 'permission', { get: () => perm }); Notification.requestPermission = async () => perm = window._deny ? 'denied' : 'granted';
    PushManager.prototype.getSubscription = async () => sub; PushManager.prototype.subscribe = async o => sub = { endpoint:'https://web.push.apple.com/x', options:{}, toJSON: () => ({ endpoint:'https://web.push.apple.com/x', keys:{ p256dh:'k', auth:'a' } }), unsubscribe: async () => (sub = null, true) }; });
  const pg = await open(ctx); await start(pg); await pg.evaluate(() => navigator.serviceWorker.register('sw.js')); await mock(pg);
  await pg.click('#pushCard [data-push="on"]'); await pg.waitForSelector('[data-pushpref="ranking"]'); eq(await pg.evaluate(() => _c.includes('subscribe')), true, 'abonnement envoyé'); await pg.locator('#pushCard').screenshot({ path: out + '/push-on.png' });
  await pg.uncheck('[data-pushpref="ranking"]'); await pg.waitForFunction(() => _c.includes('prefs')); eq(await pg.evaluate(() => Push.data.prefs), { social:true, ranking:false }, 'classement coupé');
  await pg.click('[data-push="test"]'); await pg.waitForFunction(() => _c.includes('test'));
  await pg.click('[data-push="off"]'); await pg.waitForSelector('#pushCard [data-push="on"]'); eq(await pg.evaluate(() => _c.at(-1)), 'unsubscribe', 'coupé');
  await pg.click('#pushCard [data-push="on"]'); await pg.waitForSelector('[data-pushpref]'); await pg.evaluate(() => Push.disable(true)); eq(await pg.evaluate(async () => [_c.at(-1), await (await navigator.serviceWorker.ready).pushManager.getSubscription()]), ['unsubscribe', null], 'déconnexion : appareil désabonné');
  await ctx.close(); }

// 3. vrai service worker : un message reçu affiche la notification ; ouverture depuis une notification
// (Chromium complet : la version allégée des tests refuse toute notification)
{ const b2 = await pw.chromium.launch({ channel:'chromium' }), ctx = await b2.newContext(); await ctx.grantPermissions(['notifications'], { origin: url.slice(0, -1) }); const pg = await open(ctx); await start(pg);
  const cdp = await ctx.newCDPSession(pg); let regId = null; cdp.on('ServiceWorker.workerRegistrationUpdated', e => { regId = e.registrations.find(r => !r.isDeleted)?.registrationId ?? regId; }); await cdp.send('ServiceWorker.enable');
  await pg.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); for (let i = 0; i < 40 && !regId; i++) await pg.waitForTimeout(100);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: url.slice(0, -1), registrationId: regId, data: JSON.stringify({ title:'Tu t\'es fait doubler', body:'Titouan passe devant toi', target:'chals', tag:'p1' }) });
  const seen = () => pg.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => [n.title, n.body, n.data?.target])); let s = []; for (let i = 0; i < 40 && !s.length; i++) { await pg.waitForTimeout(100); s = await seen(); }
  eq(s, [['Tu t\'es fait doubler', 'Titouan passe devant toi', 'chals']], 'notification affichée');
  // membre connecté (session et serveur simulés) : la notification ouvre directement la page des amis
  await ctx.route('**/supabase.js', r => r.fulfill({ path: out + '/node_modules/@supabase/supabase-js/dist/umd/supabase.js', contentType: 'application/javascript' }));
  const user = { id:'u1', email:'a@b.c', aud:'authenticated', role:'authenticated' };
  await ctx.route('**/*.supabase.co/**', r => { const p = new URL(r.request().url()).pathname; return r.fulfill({ status:200, contentType:'application/json', body: p.includes('/auth/v1/user') ? JSON.stringify(user) : p.endsWith('/user_state') ? 'null' : '[]' }); });
  await ctx.addInitScript(u => localStorage.setItem('sb-jhemwfhmohqncywjixgh-auth-token', JSON.stringify({ access_token:'x.y.z', refresh_token:'r', token_type:'bearer', expires_in:3600, expires_at:Math.floor(Date.now()/1000)+3600, user:u })), user);
  const p2 = await open(ctx, '?notif=friends'); await p2.waitForSelector('#socQ', { timeout: 10000 }).catch(() => {});
  eq(await p2.evaluate(() => [TAB, TODAY_PANE, location.search, !!document.querySelector('#socQ')]), ['today', 'defis', '', true], 'ouverture directe sur les amis'); await b2.close(); }
console.log(ko ? 'ÉCHEC' : 'OK', 'erreurs', errs); await b.close(); srv.close(); process.exit(ko || errs.length ? 1 : 0);
