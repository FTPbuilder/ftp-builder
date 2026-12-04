// Contrôle hors Supabase de la migration « Roule avec un pote » : Postgres embarqué (PGlite), schéma auth et rôles simulés.
// Usage : SCRATCH=/dossier/avec/node_modules node tools/ride-sql-check.mjs   (npm i @electric-sql/pglite dans SCRATCH)
// Rejoue les migrations communauté + ride, puis vérifie RPC et règles d'accès entre 4 comptes : A, B (amis), C (tiers), D (ami de A, sans invitation).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const req = createRequire(path.join(process.env.SCRATCH || '/tmp/ftpb', 'node_modules', 'x.js'));
const { PGlite } = await import(req.resolve('@electric-sql/pglite'));
const db = new PGlite(); let ko = 0;
const ok = (c, m) => { if (!c) { ko++; console.error('✘', m); } else console.log('✔', m); };
const A = 'aaaaaaaa-0000-4000-8000-00000000000a', B = 'bbbbbbbb-0000-4000-8000-00000000000b', C = 'cccccccc-0000-4000-8000-00000000000c', D = 'dddddddd-0000-4000-8000-00000000000d';

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${D}');`);
for (const f of ['20261110_community.sql', '20261205_ride_together.sql']) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
await db.exec(`insert into public.friendships (a, b, status) values ('${A}', '${B}', 'accepted'), ('${A}', '${D}', 'accepted');`);

// exécute en tant qu'utilisateur connecté (ou anonyme si u est null) ; renvoie { rows, error }
async function as(u, sql, params = []){
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u || ''}', false); set role ${u ? 'authenticated' : 'anon'};`);
  try { return { rows: (await db.query(sql, params)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role;'); }
}
const today = (await db.query(`select current_date::text d`)).rows[0].d, plus = k => (`(date '${today}' + ${k})::text`);
const day = async k => (await db.query(`select ${plus(k)} d`)).rows[0].d;
const d2 = await day(2), d3 = await day(3), d4 = await day(4);

// ---------- création ----------
let r = await as(A, `select public.ride_invite_create($1, $2, 'workout', 'ss_3x12', 'Sweet spot 3×12', 3900) id`, [B, d2]); const inv1 = r.rows?.[0]?.id;
ok(inv1, 'A invite B sur une séance');
r = await as(A, `select public.ride_invite_create($1, $2, 'free', null, null, null)`, [B, d2]); ok(/déjà envoyée/.test(r.error || ''), 'pas deux invitations actives le même jour : ' + r.error);
r = await as(A, `select public.ride_invite_create($1, $2, 'free', null, null, null)`, [C, d2]); ok(/pas amis/.test(r.error || ''), 'pas d\'invitation à un non-ami');
r = await as(A, `select public.ride_invite_create($1, $2, 'free', null, null, null)`, [A, d2]); ok(r.error, 'pas d\'invitation à soi-même');
r = await as(A, `select public.ride_invite_create($1, $2, 'workout', '', null, null)`, [D, d2]); ok(/Séance manquante/.test(r.error || ''), 'séance obligatoire pour une invitation « séance »');
r = await as(A, `select public.ride_invite_create($1, (date '${today}' - 5), 'free', null, null, null)`, [D]); ok(/Date impossible/.test(r.error || ''), 'pas de date passée');
r = await as(null, `select public.ride_invite_create($1, $2, 'free', null, null, null)`, [B, d3]); ok(r.error, 'anonyme : refusé');
r = await as(A, `insert into public.ride_invites (from_user, to_user, ride_date, kind) values ($1, $2, $3, 'free')`, [A, B, d4]); ok(r.error, 'pas d\'écriture directe dans ride_invites');

// ---------- lecture ----------
ok((await as(B, `select id from public.ride_invites`)).rows?.length === 1, 'B voit l\'invitation reçue');
ok((await as(C, `select id from public.ride_invites`)).rows?.length === 0, 'C ne voit rien');

// ---------- trace avant acceptation ----------
const track = (u, inv) => as(u, `insert into public.ride_tracks (invite_id, user_id, start_ts, sample_secs, duration_s, weight_kg, pw) values ($1, $2, 1, 3600, 3600, 75, '[200,210]')`, [inv, u]);
r = await track(A, inv1); ok(r.error, 'pas de trace tant que l\'invitation n\'est pas acceptée');

// ---------- réponses ----------
r = await as(A, `select public.ride_invite_respond($1, 'workout')`, [inv1]); ok(/introuvable/.test(r.error || ''), 'l\'inviteur ne répond pas à sa propre invitation');
r = await as(C, `select public.ride_invite_cancel($1)`, [inv1]); ok(r.error, 'un tiers ne peut pas annuler');
r = await as(B, `select public.ride_invite_respond($1, 'workout') st`, [inv1]); ok(r.rows?.[0]?.st === 'accepted_workout', 'B accepte la séance');
r = await as(B, `select public.ride_invite_respond($1, 'free')`, [inv1]); ok(/déjà une réponse/.test(r.error || ''), 'pas de seconde réponse');
r = await as(A, `select public.ride_invite_cancel($1)`, [inv1]); ok(r.error, 'plus d\'annulation après acceptation');

// ---------- traces ----------
ok(!(await track(A, inv1)).error, 'A publie sa trace'); ok(!(await track(B, inv1)).error, 'B publie sa trace');
r = await as(A, `insert into public.ride_tracks (invite_id, user_id, start_ts, sample_secs, duration_s, weight_kg, pw) values ($1, $2, 1, 60, 60, 70, '[1]')`, [inv1, B]); ok(r.error, 'A ne peut pas écrire au nom de B');
ok((await as(A, `select user_id from public.ride_tracks`)).rows?.length === 2, 'A lit sa trace et celle de B');
ok((await as(C, `select user_id from public.ride_tracks`)).rows?.length === 0, 'C ne lit aucune trace');
ok((await as(D, `select user_id from public.ride_tracks`)).rows?.length === 0, 'D (ami de A, hors invitation) ne lit aucune trace');
r = await as(A, `update public.ride_tracks set weight_kg = 80 where user_id = $1`, [B]); ok(!r.error && (await db.query(`select weight_kg from public.ride_tracks where user_id = $1`, [B])).rows[0].weight_kg == 75, 'A ne modifie pas la trace de B');
r = await as(A, `update public.ride_tracks set user_id = $1 where user_id = $2`, [C, A]); ok(r.error, 'impossible de changer le propriétaire d\'une trace');
r = await as(A, `insert into public.ride_tracks (invite_id, user_id, start_ts, sample_secs, duration_s, weight_kg) values ($1, $2, 1, 60, 60, 70)`, [inv1, A]); ok(r.error, 'trace sans puissance ni vitesse refusée');
r = await as(A, `update public.ride_tracks set pw = (select jsonb_agg(g) from generate_series(1, 401) g) where user_id = $1`, [A]); ok(r.error, 'trace limitée à 400 points');

// ---------- amitié retirée ----------
await as(B, `delete from public.friendships where (a = $1 and b = $2) or (a = $2 and b = $1)`, [A, B]);
ok((await as(A, `select user_id from public.ride_tracks where user_id = $1`, [B])).rows?.length === 0, 'amitié retirée : A ne lit plus la trace de B');
ok((await as(A, `select user_id from public.ride_tracks where user_id = $1`, [A])).rows?.length === 1, 'amitié retirée : A garde la sienne');

// ---------- free, refus, annulation, expiration ----------
r = await as(A, `select public.ride_invite_create($1, $2, 'free', null, null, null) id`, [D, d3]); const inv2 = r.rows?.[0]?.id;
r = await as(D, `select public.ride_invite_respond($1, 'workout')`, [inv2]); ok(/impossible/.test(r.error || ''), 'free ride : pas d\'acceptation « séance »');
r = await as(D, `select public.ride_invite_respond($1, 'decline') st`, [inv2]); ok(r.rows?.[0]?.st === 'declined', 'D refuse');
ok((await track(D, inv2)).error, 'refusée : pas de trace');
r = await as(A, `select public.ride_invite_create($1, $2, 'free', null, null, null) id`, [D, d3]); const inv3 = r.rows?.[0]?.id; ok(inv3, 'nouvelle invitation possible après un refus');
r = await as(A, `select public.ride_invite_cancel($1)`, [inv3]); ok(!r.error, 'A annule une invitation en attente');
ok((await as(D, `select status from public.ride_invites where id = $1`, [inv3])).rows?.[0]?.status === 'cancelled', 'D la voit annulée');
await db.exec(`insert into public.ride_invites (id, from_user, to_user, ride_date, kind) values ('eeeeeeee-0000-4000-8000-00000000000e', '${A}', '${D}', date '${today}' - 8, 'free')`);
r = await as(D, `select public.ride_invite_respond('eeeeeeee-0000-4000-8000-00000000000e', 'free')`); ok(/expiré/.test(r.error || ''), 'invitation expirée à J+8');

console.log(ko ? `\n${ko} échec(s)` : '\nOK — migration ride_together'); process.exit(ko ? 1 : 0);
