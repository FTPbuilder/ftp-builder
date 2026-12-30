// Contrôle hors Supabase de la migration « défis de sport » : Postgres embarqué (PGlite), schéma auth et rôles simulés.
// Usage : SCRATCH=/dossier/avec/node_modules node tools/sport-challenges-sql-check.mjs   (npm i @electric-sql/pglite dans SCRATCH)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { PGlite } = await import(createRequire(path.join(process.env.SCRATCH || '/tmp/ftpb', 'node_modules', 'x.js')).resolve('@electric-sql/pglite'));
const db = new PGlite(); let ko = 0; const ok = (c, m) => { if (!c) ko++; console.log(c ? '✔' : '✘', m); };
const [A, B, C] = ['a', 'b', 'c'].map(x => `${x.repeat(8)}-0000-4000-8000-000000000000`);
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; insert into auth.users values ('${A}'), ('${B}'), ('${C}');`);
const mig = f => db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
await mig('20261110_community.sql'); await db.exec(`insert into public.friendships (a, b, status) values ('${A}', '${B}', 'accepted')`);
async function as(u, sql, p = []){ await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u || ''}', false); set role ${u ? 'authenticated' : 'anon'};`);
  try { return { rows: (await db.query(sql, p)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); } }
const mk = (u, kind, unit, sport) => as(u, `select public.social_create_challenge(p_kind => $1, p_name => 'Janvier', p_unit => $2, p_start => '2027-01-01', p_end => '2027-01-31', p_start_val => 0, p_goal => 120, p_invitees => $3::uuid[]${sport === undefined ? '' : ', p_sport => $4'}) id`, [kind, unit, [B, C], ...(sport === undefined ? [] : [sport])]);
ok((await mk(A, 'renfo', 'min')).rows, 'avant : défi renfo existant');
await mig('20261230_sport_challenges.sql');
ok((await db.query(`select count(*)::int n from public.shared_challenges`)).rows[0].n === 1, 'défi existant conservé');
ok((await mk(A, 'renfo', 'reps')).rows, 'ancienne version de l\'app : renfo sans p_sport'); ok((await mk(A, 'ftp', null)).rows, 'ancienne version : FTP');
const r = await mk(A, 'sport', 'km', 'run'), id = r.rows?.[0]?.id; ok(id, 'défi course en km ' + (r.error || '')); ok((await mk(A, 'sport', 'min', 'swim')).rows, 'défi natation en minutes');
for (const [k, u, s, m] of [['sport', 'reps', 'run', 'sport en répétitions'], ['sport', 'km', null, 'sport sans sport'], ['sport', null, 'run', 'sport sans unité'], ['sport', 'km', 'golf', 'sport inconnu'], ['renfo', 'km', null, 'renfo en km'], ['renfo', null, null, 'renfo sans unité']]) ok((await mk(A, k, u, s)).error, 'refusé : ' + m);
ok((await mk(null, 'sport', 'km', 'run')).error, 'refusé : anonyme');
const see = u => as(u, `select sport, unit from public.shared_challenges where id = $1`, [id]);
ok((await see(B)).rows?.[0]?.sport === 'run', 'l\'ami invité voit le défi'); ok((await see(C)).rows?.length === 0, 'un non-ami n\'est pas invité et ne voit rien');
await as(B, `update public.challenge_members set status = 'joined', goal = 60, progress = 12.5 where challenge_id = $1 and user_id = $2`, [id, B]);
ok(+(await as(A, `select progress from public.challenge_members where challenge_id = $1 and user_id = $2`, [id, B])).rows?.[0]?.progress === 12.5, 'A voit les 12,5 km de B');
await as(A, `update public.challenge_members set progress = 99 where challenge_id = $1 and user_id = $2`, [id, B]);
ok(+(await as(B, `select progress from public.challenge_members where challenge_id = $1 and user_id = $2`, [id, B])).rows?.[0]?.progress === 12.5, 'A ne peut pas changer le total de B');
console.log(ko ? `${ko} échec(s)` : 'OK'); process.exit(ko ? 1 : 0);
