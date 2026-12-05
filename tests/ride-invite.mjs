// Roule avec un pote · invitations (Supabase simulé, compte de Béa, amie d'Alex) : fenêtre et pastille à l'ouverture, accepter la séance
// (ajout au plan à sa FTP, séance du jour reportée), accepter en free, inviter (séance prévue ou free), annuler, expirée, aucun ami,
// association automatique de la sortie du jour et publication de la trace, puis rejeu.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const fs = await import('fs'); const SC = process.env.SCRATCH || '/tmp/sbjs';
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const A = 'aaaaaaaa-0000-4000-8000-00000000000a', B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const TODAY = '2026-12-07', day = k => { const d = new Date(TODAY + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };

// ---------- base simulée ----------
const db = {
  members: [{ user_id: A, display_name: 'Alex', searchable: true }, { user_id: B, display_name: 'Béa', searchable: true }],
  friendships: [{ a: A, b: B, status: 'accepted', created_at: '2026-11-01T10:00:00Z' }],
  ride_invites: [
    { id: 'inv-workout', from_user: A, to_user: B, ride_date: day(2), kind: 'workout', workout_id: 'ss_3x12', workout_name: 'Sweet spot 3×12', duration_s: 3900, mode: 'replay', status: 'pending', created_at: '2026-12-06T10:00:00Z' },
    { id: 'inv-free', from_user: A, to_user: B, ride_date: day(4), kind: 'free', workout_id: null, workout_name: null, duration_s: null, mode: 'replay', status: 'pending', created_at: '2026-12-06T11:00:00Z' },
    { id: 'inv-today', from_user: A, to_user: B, ride_date: day(0), kind: 'free', workout_id: null, workout_name: null, duration_s: null, mode: 'replay', status: 'pending', created_at: '2026-12-07T07:30:00Z' },
    { id: 'inv-old', from_user: A, to_user: B, ride_date: day(-8), kind: 'free', workout_id: null, workout_name: null, duration_s: null, mode: 'replay', status: 'pending', created_at: '2026-11-28T11:00:00Z' },
    { id: 'inv-past', from_user: A, to_user: B, ride_date: day(-1), kind: 'free', workout_id: null, workout_name: null, duration_s: null, mode: 'replay', status: 'accepted_free', created_at: '2026-12-01T11:00:00Z' }],
  ride_tracks: [{ invite_id: 'inv-past', user_id: A, start_ts: Math.floor(Date.parse(day(-1) + 'T17:05:00Z')/1000), sample_secs: 3600, duration_s: 3600, distance_km: 36, weight_kg: 72, pw: Array(300).fill(215), hr: Array(300).fill(148), spd: null, bike: { model: 'aero', look: { paint: 'ciel' } } }],
};
const calls = [], cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const filt = (rows, q) => rows.filter(r => [...q].every(([k, v]) => { if (['select', 'order', 'limit', 'on_conflict', 'columns'].includes(k)) return true;
  const m = v.match(/^(eq|in)\.(.*)$/); if (!m) return true; return m[1] === 'eq' ? String(r[k]) === m[2] : m[2].replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')).includes(String(r[k])); }));
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: body === undefined ? '' : JSON.stringify(body) });
let newId = 0;

const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.route('**/three@0.147.0/**', r => r.abort());
await pg.route('**/supabase.js', r => r.fulfill({ path: SC + '/node_modules/@supabase/supabase-js/dist/umd/supabase.js', contentType: 'application/javascript' }));
await pg.route('**/jhemwfhmohqncywjixgh.supabase.co/**', async r => {
  const q = r.request(), u = new URL(q.url()), M = q.method(), path = u.pathname;
  if (M === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
  if (path.includes('/auth/v1/user')) return json(r, { id: B, email: 'bea@test.invalid', aud: 'authenticated' });
  if (path.includes('/rest/v1/rpc/')) {
    const fn = path.split('/').pop(), a = JSON.parse(q.postData() || '{}'); calls.push({ fn, a });
    if (fn === 'ride_invite_respond') { const i = db.ride_invites.find(x => x.id === a.p_id); i.status = a.p_answer === 'workout' ? 'accepted_workout' : a.p_answer === 'free' ? 'accepted_free' : 'declined'; return json(r, i.status); }
    if (fn === 'ride_invite_create') { const id = 'inv-new-' + (++newId); db.ride_invites.unshift({ id, from_user: B, to_user: a.p_to, ride_date: a.p_date, kind: a.p_kind, workout_id: a.p_workout_id, workout_name: a.p_workout_name, duration_s: a.p_duration_s, mode: 'replay', status: 'pending' }); return json(r, id); }
    if (fn === 'ride_invite_cancel') { const i = db.ride_invites.find(x => x.id === a.p_id); i.status = 'cancelled'; return json(r, null); }
    return json(r, null);
  }
  const tbl = path.split('/rest/v1/')[1]; if (!tbl) return json(r, []);
  const rows = db[tbl] || [], one = /vnd\.pgrst\.object/.test(q.headers()['accept'] || '');
  if (M === 'GET' || M === 'HEAD') { const out = filt(rows, u.searchParams); return one ? (out.length ? json(r, out[0]) : r.fulfill({ status: 406, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) })) : json(r, out); }
  if (M === 'POST') { const body = JSON.parse(q.postData() || '[]'); calls.push({ fn: 'insert:' + tbl, a: body }); if (db[tbl]) for (const x of [].concat(body)) db[tbl].push(x); return json(r, undefined, 201); }
  if (M === 'PATCH') { const body = JSON.parse(q.postData() || '{}'); calls.push({ fn: 'update:' + tbl, a: body }); for (const x of filt(rows, u.searchParams)) Object.assign(x, body); return json(r, undefined, 204); }
  return json(r, undefined, 204);
});

await pg.clock.setFixedTime(new Date(TODAY + 'T09:00:00+01:00'));
await pg.addInitScript(({ B, TODAY, day }) => {
  if (!localStorage.getItem('ride_off')) localStorage.setItem('ftpb_ride', '1'); // fonctionnalité masquée par défaut ; activée pour le parcours
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
  localStorage.setItem('sb-jhemwfhmohqncywjixgh-auth-token', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now()/1000) + 3600, user: { id: B, email: 'bea@test.invalid', aud: 'authenticated' } }));
  const days = {}; for (let d = 0; d < 7; d++) days[d] = { avail: true, max: 90 };
  const D = k => { const d = new Date(TODAY + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
  const plan = [
    { id: 'p-today', date: TODAY, week: 6, block: 'Seuil', kind: 'key', workoutId: 'thr_4x8', status: 'planned' },
    { id: 'p-wed', date: D(2), week: 6, block: 'Seuil', kind: 'key', workoutId: 'tempo_2x20', status: 'planned' }];
  const ts = Math.floor(Date.parse(D(-1) + 'T18:10:00Z')/1000);
  const activities = [{ id: 'act-y', date: D(-1), name: 'Sortie du soir', durationS: 3720, indoor: true, hasPower: true, tss: 60, np: 225, source: 'intervals', startTs: ts, distanceKm: 37.4,
    pwSample: Array.from({ length: 300 }, (_, i) => 220 + (i % 7)), hrSample: Array.from({ length: 300 }, () => 150), sampleSecs: 3720 },
    { id: 'act-t', date: TODAY, name: 'Home trainer matin', durationS: 3000, indoor: true, hasPower: true, tss: 45, np: 200, source: 'intervals', startTs: Math.floor(Date.parse(TODAY + 'T06:00:00Z')/1000), distanceKm: 30,
    pwSample: Array.from({ length: 300 }, () => 200), hrSample: Array.from({ length: 300 }, () => 140), sampleSecs: 3000 },
    { id: 'act-y2', date: D(-1), name: 'Petit matin', durationS: 2400, indoor: true, hasPower: true, tss: 30, np: 180, source: 'intervals', startTs: ts - 9*3600, distanceKm: 22,
    pwSample: Array.from({ length: 300 }, () => 180), sampleSecs: 2400 }];
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version: 2, updatedAt: Date.now(), syncedUser: B, profile: { name: 'Béa', sex: 'F', age: 30, weightKg: 61, heightCm: 168, ftp: 210, hrMax: 190, goalFtp: 240,
    goalDate: '2027-03-05', endDate: '2027-03-15', minSessions: 35, startDate: '2026-10-26', days, keyPerWeek: 2, optionalPerWeek: 0, holidays: true, testProtocol: 'ramp', intensityAdj: 1, ctl0: 40 },
    plan, activities, ftpHistory: [{ date: '2026-10-26', ftp: 210, source: 'test' }], settings: { theme: 'auto', tourSeen: true }, garage: { bikes: [{ id: 'bk1', model: 'clm', look: { paint: 'fluo' } }], sel: 'bk1' } }));
}, { B, TODAY, day: null });

await pg.goto(new URL('../index.html', import.meta.url).href);
await pg.waitForFunction(() => window.FTPB && Cloud.ready);

// ---------- 1. à l'ouverture : fenêtre d'invitation + pastille ----------
await pg.waitForSelector('#dlg[open] .ride-inv', { timeout: 15000 }).catch(() => {});
const ask1 = await pg.evaluate(() => ({ txt: document.querySelector('#dlg .ride-inv')?.innerText.replace(/\s+/g, ' ') || '', dot: document.querySelector('#tabs [data-tab="today"]').classList.contains('dot'), btns: [...document.querySelectorAll('[data-ride-answer]')].map(b => b.dataset.rideAnswer) }));
assert(/alex te propose une sortie à deux/i.test(ask1.txt) && /mer\.? 9 déc/.test(ask1.txt) && /Sweet spot 3×12/.test(ask1.txt), 'fenêtre à l\'ouverture : ' + ask1.txt.slice(0, 110));
assert(/FTP 210 W/.test(ask1.txt) && /Tempo 2×20|reportée/.test(ask1.txt), 'séance à sa FTP, et la séance déjà prévue ce jour-là sera reportée');
assert(ask1.dot, 'pastille sur l\'onglet Aujourd\'hui'); await pg.screenshot({ path: SC + '/ride-ask.png' });
assert(ask1.btns.join() === 'workout,free,decline', 'trois réponses : séance, free, pas cette fois');

// ---------- 2. accepter la séance ----------
await pg.click('[data-ride-answer="workout"]');
await pg.waitForFunction(() => FTPB.S.plan.some(s => s.rideInvite === 'inv-workout'));
const p = await pg.evaluate(() => ({ ride: FTPB.S.plan.find(s => s.rideInvite === 'inv-workout'), wed: FTPB.S.plan.find(s => s.id === 'p-wed') }));
assert(calls.some(c => c.fn === 'ride_invite_respond' && c.a.p_id === 'inv-workout' && c.a.p_answer === 'workout'), 'réponse envoyée : séance acceptée');
assert(p.ride.date === day(2) && p.ride.workoutId === 'ss_3x12' && p.ride.status === 'planned', 'la séance proposée arrive dans le plan le bon jour');
assert(p.wed.date !== day(2) || p.wed.status === 'skipped', `la séance prévue ce jour-là est reportée (${p.wed.date}, ${p.wed.status})`);

// ---------- 3. invitation suivante (free) ----------
await pg.waitForSelector('#dlg[open] .ride-inv', { timeout: 5000 }).catch(() => {});
const ask2 = await pg.evaluate(() => ({ txt: document.querySelector('#dlg .ride-inv')?.innerText.replace(/\s+/g, ' ') || '', btns: [...document.querySelectorAll('[data-ride-answer]')].map(b => b.dataset.rideAnswer) }));
assert(/Free ride/.test(ask2.txt) && ask2.btns.join() === 'free,decline', 'invitation free ride : pas de bouton « accepter la séance »');
const n0 = await pg.evaluate(() => FTPB.S.plan.length);
await pg.click('[data-ride-answer="free"]'); await pg.waitForTimeout(400);
assert(calls.some(c => c.fn === 'ride_invite_respond' && c.a.p_id === 'inv-free' && c.a.p_answer === 'free') && await pg.evaluate(() => FTPB.S.plan.length) === n0, 'free : réponse envoyée, plan inchangé');
// invitation du jour, sortie déjà faite : la trace part dès l'acceptation
await pg.waitForSelector('#dlg[open] .ride-inv', { timeout: 5000 }).catch(() => {});
await pg.click('[data-ride-answer="free"]'); await pg.waitForTimeout(500);
assert(calls.some(c => c.fn === 'insert:ride_tracks' && c.a.invite_id === 'inv-today' && c.a.sample_secs === 3000), 'invitation du jour acceptée : la sortie du matin est partagée aussitôt');
assert(!(await pg.evaluate(() => document.querySelector('#tabs [data-tab="today"]').classList.contains('dot'))), 'plus d\'invitation en attente : pastille retirée');
assert(!(await pg.evaluate(() => document.querySelector('#dlg').open)), 'l\'invitation expirée (J-8) n\'est pas proposée');

// ---------- 4. trace de la sortie d'hier publiée automatiquement ----------
const ins = calls.find(c => c.fn === 'insert:ride_tracks' && c.a.invite_id === 'inv-past');
assert(ins && ins.a.invite_id === 'inv-past' && ins.a.user_id === B && ins.a.pw.length === 300 && ins.a.weight_kg === 61 && ins.a.bike?.model === 'clm' && !('np' in ins.a), 'trace minimale publiée pour la sortie d\'hier (puissance, FC, poids, vélo)');

// ---------- 5. carte « Sorties à deux » ----------
await pg.evaluate(() => { TAB = 'today'; TODAY_PANE = 'defis'; render(); });
await pg.waitForSelector('#rideList');
await pg.locator('#rideList').screenshot({ path: SC + '/ride-card.png' });
const card = await pg.evaluate(() => ({ txt: document.querySelector('#rideList').innerText.replace(/\s+/g, ' '), play: !!document.querySelector('[data-ride="play"][data-id="inv-past"]') }));
assert(/À venir/.test(card.txt) && /Acceptée · même séance/.test(card.txt) && /Acceptée · en free/.test(card.txt), 'à venir : séance acceptée et free');
assert(card.play && /Prête à rejouer/.test(card.txt), 'sortie d\'hier : « Voir notre sortie »');
assert(/Historique \(1\)/.test(card.txt), 'invitation expirée rangée dans l\'historique');

// ---------- 6. inviter (séance prévue d'aujourd'hui) puis annuler ----------
await pg.click('[data-ride="new"]'); await pg.waitForSelector('#dlg .ride-new');
const nd = await pg.evaluate(() => ({ to: [...document.querySelectorAll('[data-ride-to]')].map(b => [b.innerText, b.classList.contains('on')]), kinds: [...document.querySelectorAll('[data-ride-kind]')].map(b => [b.dataset.rideKind, b.classList.contains('on'), b.innerText.replace(/\s+/g, ' ')]) }));
await pg.screenshot({ path: SC + '/ride-new.png' });
assert(nd.to.length === 1 && nd.to[0][0] === 'Alex' && nd.to[0][1], 'seul ami : présélectionné');
assert(nd.kinds[0][0] === 'workout' && nd.kinds[0][1] && /Seuil 4 × 8/.test(nd.kinds[0][2]), 'séance prévue du jour proposée par défaut : ' + nd.kinds[0][2]);
await pg.click('#rideSend'); await pg.waitForTimeout(400);
const cr = calls.find(c => c.fn === 'ride_invite_create');
assert(cr && cr.a.p_to === A && cr.a.p_date === TODAY && cr.a.p_kind === 'workout' && cr.a.p_workout_id === 'thr_4x8' && cr.a.p_duration_s > 0, 'invitation envoyée : séance prévue, bon jour, bon ami');
// free ride un jour sans séance
await pg.click('[data-ride="new"]'); await pg.waitForSelector('#dlg .ride-new');
await pg.evaluate(d => { const i = document.querySelector('#rideDate'); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }, day(5));
const k2 = await pg.evaluate(() => [...document.querySelectorAll('[data-ride-kind]')].map(b => b.dataset.rideKind));
assert(k2.join() === 'free', 'jour sans séance : free ride seulement');
await pg.click('#rideSend'); await pg.waitForTimeout(400);
assert(calls.filter(c => c.fn === 'ride_invite_create').pop().a.p_kind === 'free', 'invitation free ride envoyée');
// la fiche de la séance d'aujourd'hui mentionne la sortie à deux
await pg.evaluate(() => sessionDlg('p-today'));
assert(/Sortie à deux avec Alex/.test(await pg.locator('#dlg .ride-note').innerText()), 'fiche séance : « Sortie à deux avec Alex »');
await pg.evaluate(() => closeDlg());
await pg.evaluate(() => { TAB = 'today'; TODAY_PANE = 'defis'; render(); });
const cancelBtn = pg.locator('[data-ride="cancel"]').first(); await cancelBtn.click(); await pg.waitForTimeout(400);
assert(calls.some(c => c.fn === 'ride_invite_cancel'), 'annulation envoyée');
assert(/Historique \(2\)/.test(await pg.locator('#rideList').innerText()), 'invitation annulée rangée dans l\'historique');

// ---------- 7. changer la sortie associée ----------
await pg.click('[data-ride="pick"][data-id="inv-past"]'); await pg.waitForSelector('#dlg [data-ride-act]');
const opts = await pg.evaluate(() => [...document.querySelectorAll('[data-ride-act]')].map(b => [b.dataset.rideAct, b.classList.contains('on')]));
assert(opts.length === 2 && opts.find(o => o[0] === 'act-y')[1], 'deux sorties ce jour-là ; celle du soir (proche du départ d\'Alex) est retenue');
await pg.click('[data-ride-act="act-y2"]'); await pg.waitForTimeout(400);
const up = calls.filter(c => c.fn === 'update:ride_tracks').pop();
assert(up && up.a.sample_secs === 2400 && !('invite_id' in up.a) && !('user_id' in up.a), 'autre sortie choisie : trace mise à jour, sans toucher aux colonnes clés');

// ---------- 8. rejeu ----------
await pg.click('[data-ride="play"][data-id="inv-past"]');
await pg.waitForFunction(() => FTPB.Velodrome.state?.view, null, { timeout: 8000 }).catch(() => {});
const v = await pg.evaluate(() => ({ st: FTPB.Velodrome.state, names: [...document.querySelectorAll('.velo-r b')].map(b => b.textContent) }));
assert(v.st?.view === '2d' && v.names.join() === 'Béa,Alex', 'vélodrome ouvert avec les deux cyclistes (vue de dessus sans 3D)');
await pg.evaluate(() => document.getElementById('fsDlg').close());

// ---------- 9. aucun ami ----------
await pg.evaluate(() => { window._fr = Social.data.friends; Social.data.friends = []; FTPB.Ride.inviteDlg(); });
assert(/ajoute-le d'abord en ami/.test(await pg.locator('#dlg').innerText()), 'aucun ami : explication');
await pg.click('[data-ride="friends"]'); await pg.waitForTimeout(300);
assert(await pg.evaluate(() => TODAY_PANE === 'defis' && document.querySelector('[data-socsq="friends"]').getAttribute('aria-expanded') === 'true'), 'renvoi vers « Ajouter des amis »');
await pg.evaluate(() => { Social.data.friends = window._fr; });

// ---------- 10. masquée par défaut ----------
await pg.evaluate(() => { localStorage.removeItem('ftpb_ride'); localStorage.setItem('ride_off', '1'); }); await pg.reload(); await pg.waitForFunction(() => window.FTPB && Cloud.ready); await pg.waitForTimeout(800);
const off = await pg.evaluate(() => { TAB = 'today'; TODAY_PANE = 'defis'; render(); const s = FTPB.S.plan.find(x => x.status === 'planned' && x.date >= todayISO());
  return { on: FTPB.Ride.on, card: !!document.querySelector('#rideList'), dlg: !!document.querySelector('#dlg[open] .ride-inv'), dot: document.querySelector('#tabs [data-tab="today"]').classList.contains('dot'), btn: s ? FTPB.Ride.sessionHTML(s) : '' }; });
assert(!off.on && !off.card && !off.dlg && !off.dot && off.btn === '', 'sans l\'interrupteur : ni carte, ni invitation, ni pastille, ni bouton ' + JSON.stringify(off));
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close();
