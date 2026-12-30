// Contrôle hors Supabase de la migration « clubs et idées » : qui voit qui, qui lit quoi (PGlite).
// Usage : SCRATCH=/dossier/avec/node_modules node tools/club-check.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { PGlite } = await import(createRequire(path.join(process.env.SCRATCH || '/tmp/ftpb', 'node_modules', 'x.js')).resolve('@electric-sql/pglite'));
const db = new PGlite(); let ko = 0; const ok = (c, m) => { if (!c) ko++; console.log(c ? '✔' : '✘', m); };
const [A, B, C, Z] = ['a', 'b', 'c', 'f'].map(x => `${x.repeat(8)}-0000-4000-8000-000000000000`);
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${Z}');
  alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.bike_requests (id int);`);
for (const f of ['20261110_community.sql', '20261114_admins.sql', '20270101_clubs_ideas.sql']) { const s = fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'); await db.exec(f.includes('admins') ? s.split('drop policy if exists "admin reads bike')[0] : s); }
await db.exec(`insert into public.members (user_id, display_name, searchable) values ('${A}', 'Arnaud', true), ('${B}', 'Titouan', false), ('${C}', 'Léa', true), ('${Z}', 'Zoé', true); insert into public.admins (user_id) values ('${Z}');`);
async function as(u, sql, p = []){ await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u || ''}', false); set role ${u ? 'authenticated' : 'anon'};`);
  try { return { rows: (await db.query(sql, p)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); } }
const set = (u, siren, name, vis) => as(u, `select public.club_set($1, $2, 'Ville', $3)`, [siren, name, vis]), mates = async u => (await as(u, `select display_name from public.club_mates()`)).rows?.map(r => r.display_name).join();
ok(!(await set(A, '410201925', 'Issy Triathlon', true)).error, 'A choisit son club'); await set(B, '410201925', 'ISSY TRIATHLON', false); await set(C, null, 'Expatriés  Triathlon', true);
ok(await mates(A) === '', 'B non visible : A ne le voit pas'); ok(await mates(B) === '', 'B non visible ne voit pas A non plus');
ok((await as(A, `select * from public.social_search('Tito')`)).rows.length === 0, 'B introuvable par pseudo');
await as(B, `update public.member_clubs set visible = true`); ok(await mates(A) === 'Titouan' && await mates(B) === 'Arnaud', 'les deux visibles : ils se voient');
ok((await as(A, `select * from public.social_search('Tito')`)).rows.length === 1, 'B trouvé par pseudo entre membres du club'); ok((await as(C, `select * from public.social_search('Tito')`)).rows.length === 0, '… mais pas par un autre club');
ok(await mates(C) === '', 'autre club : rien'); ok((await as(C, `select * from public.member_clubs`)).rows.length === 1, 'chacun ne lit que son club');
await as(Z, `select public.club_join('nom:expatriestriathlon', true)`); ok(await mates(C) === 'Zoé', 'club saisi à la main : rejoint par suggestion');
ok((await as(A, `select name, n from public.club_suggest('EXPATRIES')`)).rows?.[0]?.n === 2, 'suggestion sans accents');
ok((await as(A, `select public.club_join('siren:000000000', true)`)).error, 'club inconnu refusé'); ok((await set(A, 'abc', 'x y', true)).error && (await set(A, null, '!!', true)).error, 'saisies invalides refusées');
ok((await as(A, `update public.member_clubs set club_key = 'nom:x'`)).error, 'clé non modifiable à la main'); ok((await as(null, `select * from public.club_suggest('issy')`)).error, 'anonyme refusé');
await as(A, `delete from public.member_clubs`); ok(await mates(B) === '', 'club retiré : plus visible');
const idea = (u, t) => as(u, `insert into public.ideas (body, who) values ($1, 'x')`, [t]);
ok(!(await idea(A, 'Un mode nuit')).error, 'A envoie une idée'); ok((await idea(A, 'x')).error, 'idée vide refusée'); ok((await as(A, `insert into public.ideas (body, user_id) values ('au nom de B', $1)`, [B])).error, 'pas au nom d\'un autre');
ok((await as(B, `select * from public.ideas`)).rows.length === 0, 'B ne lit pas l\'idée de A'); ok((await as(Z, `select * from public.ideas`)).rows.length === 1, 'l\'admin la lit');
await as(A, `update public.ideas set status = 'fait'`); ok((await as(A, `select status from public.ideas`)).rows[0].status === 'nouveau', 'seul l\'admin change le statut'); await as(Z, `update public.ideas set status = 'prevu'`); ok((await as(A, `select status from public.ideas`)).rows[0].status === 'prevu', 'A voit « Prévue »');
for (let i = 0; i < 9; i++) await idea(A, 'Idée ' + i + ' !'); ok((await idea(A, 'Une de trop')).error, '10 idées par jour au plus');
console.log(ko ? `${ko} échec(s)` : 'OK'); process.exit(ko ? 1 : 0);
