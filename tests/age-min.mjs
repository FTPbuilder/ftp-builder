// Âge minimum 15 ans : case « J'ai 15 ans ou plus » obligatoire pour créer un compte (email et Google),
// date de naissance de moins de 15 ans refusée dans le questionnaire, avec la possibilité de supprimer le compte créé.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const SC = process.env.SCRATCH || '.'; let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const b = await pw.chromium.launch();
const U = { id:'u1', email:'a@b.c', aud:'authenticated', role:'authenticated' }, TOK = { access_token:'x.y.z', refresh_token:'r', token_type:'bearer', expires_in:3600, expires_at: Math.floor(Date.parse('2026-11-16T08:30:00+01:00')/1000) + 86400, user: U };
const ctx = await b.newContext({ ...pw.devices['iPhone 13'] }); const pg = await ctx.newPage(); const errs = []; let signups = 0, oauth = 0;
pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-16T08:30:00+01:00'));
await pg.route('**/supabase.js', r => r.fulfill({ path: SC + '/node_modules/@supabase/supabase-js/dist/umd/supabase.js', contentType:'application/javascript' }));
await pg.route('**/*.supabase.co/**', async r => { const u = new URL(r.request().url()), m = r.request().method(); const j = (body, s = 200) => r.fulfill({ status:s, contentType:'application/json', body: JSON.stringify(body) });
  if (u.pathname.endsWith('/auth/v1/authorize')) { oauth++; return r.abort(); }
  if (u.pathname.endsWith('/auth/v1/signup')) { signups++; return j(TOK); }
  if (u.pathname.endsWith('/auth/v1/token')) return j(TOK);
  if (u.pathname.endsWith('/auth/v1/user')) return j(U);
  if (u.pathname.endsWith('/user_state')) return r.fulfill({ status:200, contentType:'application/json', body: m === 'GET' ? 'null' : '[]' });
  return j([]); });
await pg.addInitScript(() => localStorage.setItem('ftpb_gate', '1'));
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(800);

// 1 · page d'accueil, mode « Créer un compte » : la case d'âge bloque l'email et Google
assert(await pg.locator('#lAge').count() === 1, 'case « J\'ai 15 ans ou plus » affichée à la création de compte');
await pg.fill('#lEmail', 'a@b.c'); await pg.fill('#lPass', 'bonmotdepasse'); await pg.click('#lGo'); await pg.waitForTimeout(300);
assert(/15 ans et plus/.test(await pg.textContent('#lMsg')) && signups === 0, 'email : compte refusé sans la case cochée');
await pg.click('#lGoogle'); await pg.waitForTimeout(300);
assert(oauth === 0 && /15 ans et plus/.test(await pg.textContent('#lMsg')), 'Google : inscription refusée sans la case cochée');
await pg.click('[data-amode] [data-v=in]'); await pg.waitForTimeout(100);
assert(await pg.locator('#lAge').count() === 0, 'connexion à un compte existant : pas de case d\'âge');
await pg.click('[data-amode] [data-v=up]'); await pg.waitForTimeout(100);
await pg.check('#lAge'); await pg.fill('#lEmail', 'a@b.c'); await pg.fill('#lPass', 'bonmotdepasse'); await pg.click('#lGo');
await pg.waitForSelector('.wiz #wzNext', { timeout: 10000 });
assert(signups === 1, 'case cochée : compte créé');

// 2 · questionnaire : moins de 15 ans refusé, bouton de suppression du compte ; 15 ans pile accepté
await pg.click('#wzNext');
await pg.click('[data-k=sex] [data-v=M]'); await pg.fill('[name=name]', 'Tom'); await pg.fill('[name=weightKg]', '55'); await pg.fill('[name=heightCm]', '165');
await pg.fill('[name=birthDate]', '2011-11-17'); await pg.click('#wzNext'); await pg.waitForTimeout(200);
assert(/15 ans et plus/.test(await pg.textContent('#wzMsg')) && await pg.locator('[name=birthDate]').count() === 1, '14 ans (la veille des 15 ans) : bloqué à l\'étape Toi');
assert(await pg.locator('#wzDel').count() === 1, 'bouton « Supprimer mon compte » proposé');
await pg.click('#wzDel'); await pg.waitForTimeout(200);
assert(await pg.locator('#delConf').count() === 1, 'la fenêtre de suppression du compte s\'ouvre');
await pg.evaluate(() => document.querySelector('#dlg [data-close]')?.click()); await pg.waitForTimeout(200);
await pg.fill('[name=birthDate]', '2011-11-16'); await pg.click('#wzNext'); await pg.waitForTimeout(300);
assert(await pg.locator('[name=birthDate]').count() === 0, '15 ans le jour même : étape suivante');

// 3 · réglages du profil : une date de moins de 15 ans n'est pas enregistrée
const kept = await pg.evaluate(() => { const f = document.createElement('form'); f.id = 'qform'; f.innerHTML = '<input name="birthDate" value="2014-01-01">'; document.body.append(f);
  const p = readForm({ birthDate:'1990-01-01', age:36, days:{} }); f.remove(); return p.birthDate; });
assert(kept === '1990-01-01', 'Profil : date de naissance de moins de 15 ans ignorée');

assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); process.exit(ok ? 0 : 1);
