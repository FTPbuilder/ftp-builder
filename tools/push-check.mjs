// Contrôle hors Supabase des notifications : migration, triggers, droits (PGlite) et chiffrement Web Push (déchiffré par http_ece).
// Usage : SCRATCH=/dossier/avec/node_modules node --experimental-strip-types tools/push-check.mjs   (npm i @electric-sql/pglite http_ece dans SCRATCH)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), req = createRequire(path.join(process.env.SCRATCH || '/tmp/ftpb', 'node_modules', 'x.js'));
const { PGlite } = await import(req.resolve('@electric-sql/pglite')); const db = new PGlite(); let ko = 0; const ok = (c, m) => { if (!c) ko++; console.log(c ? '✔' : '✘', m); };
const [A, B, C] = ['a', 'b', 'c'].map(x => `${x.repeat(8)}-0000-4000-8000-000000000000`);
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role; insert into auth.users values ('${A}'), ('${B}'), ('${C}');
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema extensions; create function extensions.gen_random_bytes(int) returns bytea language sql as $$ select decode(md5(random()::text), 'hex') $$;
  create schema net; create table net.calls (h jsonb); create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls values (headers); select 1::bigint $$;
  create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
  create table public.cron_keys (name text primary key, value text not null);`);
for (const f of ['20261110_community.sql', '20261230_sport_challenges.sql', '20261231_push_notifications.sql']) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
await db.exec(`insert into public.members (user_id, display_name) values ('${A}', 'Arnaud'), ('${B}', 'Titouan'), ('${C}', 'Léa')`);
async function as(u, sql, p = []){ await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u}', false); set role authenticated;`);
  try { return { rows: (await db.query(sql, p)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); } }
const box = async () => (await db.query(`select user_id, title, body, target from public.push_outbox order by id`)).rows, last = async () => (await box()).at(-1), n = async () => (await box()).length;
const sub = u => db.query(`insert into public.push_subs (endpoint, user_id, p256dh, auth) values ($1, $2, 'k', 'a')`, ['https://web.push.apple.com/' + u, u]);

await as(C, `insert into public.friendships (a, b) values ($1, $2)`, [C, A]); ok(await n() === 0, 'membre sans appareil abonné : rien en attente');
await sub(A); await sub(B);
ok(!(await as(A, `insert into public.friendships (a, b) values ($1, $2)`, [A, B])).error, 'demande d\'ami enregistrée'); let m = await last(); ok(m?.user_id === B && m.body.startsWith('Arnaud veut') && m.target === 'friends', 'B prévenu de la demande');
await as(B, `update public.friendships set status = 'accepted' where a = $1 and b = $2`, [A, B]); m = await last(); ok(m.user_id === A && m.body.startsWith('Titouan a accepté'), 'A prévenu de l\'acceptation');
const day = async k => (await db.query(`select (current_date + ${k})::text d`)).rows[0].d;
const id = (await as(A, `select public.social_create_challenge('sport', 'Janvier', 'km', $1, $2, 0, 100, $3::uuid[], 'run') id`, [await day(0), await day(30), [B]])).rows[0].id;
m = await last(); ok(m.user_id === B && m.body === 'Arnaud t\'invite à « Janvier ».', 'B invité');
const set = (u, s) => as(u, `update public.challenge_members set ${s} where challenge_id = $1 and user_id = $2`, [id, u]);
await set(B, `status = 'joined', start_val = 0, goal = 50, progress = 0`); m = await last(); ok(m.user_id === A && m.title === 'Défi rejoint', 'A prévenu que B participe');
let k = await n(); await set(A, 'progress = 10'); ok(await n() === k, 'B encore à 0 : pas de « doublé »');
await set(B, 'progress = 6'); m = await last(); ok(m.user_id === A && /Titouan passe devant toi.*12 % contre 10 %/.test(m.body), 'A doublé : ' + m.body);
k = await n(); await set(A, 'progress = 13'); ok(await n() === k + 1, 'A redouble B : B prévenu'); await set(B, 'progress = 7'); ok(await n() === k + 1, 'un seul dépassement par défi et par jour');
await set(B, 'goal = 8'); ok(await n() === k + 1, 'changer d\'objectif ne prévient personne'); await set(B, 'progress = 8'); m = await last(); ok(m.title.startsWith('Objectif atteint') && m.user_id === A, 'objectif atteint');
await set(B, 'progress = 7'); await set(B, 'progress = 9'); ok(await n() === k + 2, 'objectif annoncé une seule fois');
await db.query(`insert into public.push_prefs values ($1, false, true)`, [A]); await db.exec(`delete from public.friendships`); k = await n(); await as(C, `insert into public.friendships (a, b) values ($1, $2)`, [C, A]); ok(await n() === k, 'réglage « amis » coupé : rien');
await db.exec(`insert into public.push_outbox (user_id, pref, title, body, target, dedup) select '${B}', 'social', 't', 'b', 'chals', 'x' || g from generate_series(1, 25) g`); k = await n(); await as(C, `insert into public.friendships (a, b) values ($1, $2)`, [C, B]); ok(await n() === k, 'plafond de 20 par jour');
await db.exec(`delete from public.push_outbox where dedup like 'x%'; delete from public.friendships`);
await db.exec(`alter table public.push_outbox rename to hidden`); ok(!(await as(C, `insert into public.friendships (a, b) values ($1, $2)`, [C, B])).error, 'panne des notifications : la demande d\'ami passe quand même'); await db.exec(`alter table public.hidden rename to push_outbox`);
for (const t of ['push_subs', 'push_prefs', 'push_vapid', 'push_outbox']) ok((await as(A, `select * from public.${t}`)).error, `${t} illisible depuis l'app`);
ok((await as(A, `select * from public.push_claim()`)).error, 'push_claim réservé au serveur'); ok((await as(A, `select private.push_add($1, 'social', 'x', 'x', 'x', 'x')`, [B])).error, 'personne ne peut fabriquer une notification');
ok((await db.query(`select count(*)::int c from net.calls where h->>'x-cron-key' is not null`)).rows[0].c > 0, 'envoi déclenché');
const cl = async () => { await db.exec('set role service_role'); const r = (await db.query(`select * from public.push_claim()`)).rows; await db.exec('reset role'); return r; };
const c1 = await cl(); ok(c1.length > 0 && (await cl()).length === 0, 'chaque message n\'est pris qu\'une fois'); await db.exec(`update public.push_outbox set claimed_at = now() - interval '11 minutes'`); ok((await cl()).length === c1.length, 'message non envoyé : repris ensuite');
ok(!(await db.query(`select private.push_tick()`)).error, 'ménage périodique');

// chiffrement et signature
const W = await import(path.join(root, 'supabase/functions/push/webpush.ts')), ece = req('http_ece');
const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16), msg = JSON.stringify({ title: 'Tu t\'es fait doubler', body: 'é 🎯 '.repeat(60) });
const enc = await W.encrypt(ua.getPublicKey('base64url'), auth.toString('base64url'), msg);
ok(ece.decrypt(Buffer.from(enc), { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString() === msg, 'message déchiffré par une bibliothèque indépendante');
const v = await W.newVapid(), h = await W.vapidHeader('https://web.push.apple.com/abc', v, 'https://ex.fr/'), [, t, pk] = h.match(/^vapid t=(.+), k=(.+)$/), [h1, p1, s1] = t.split('.');
ok(pk === v.public_key && crypto.verify('sha256', Buffer.from(h1 + '.' + p1), { key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: v.private_jwk.x, y: v.private_jwk.y }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s1, 'base64url')), 'signature VAPID valide');
ok(JSON.parse(Buffer.from(p1, 'base64url')).aud === 'https://web.push.apple.com', 'destinataire de la signature');
for (const [u, w] of [['https://web.push.apple.com/x', true], ['https://fcm.googleapis.com/fcm/send/x', true], ['https://updates.push.services.mozilla.com/wpush/v2/x', true], ['https://evilpush.apple.com.ex.fr/x', false], ['http://web.push.apple.com/x', false], ['https://169.254.169.254/', false], ['https://xfcm.googleapis.com/', false]]) ok(W.validEndpoint(u) === w, `adresse ${w ? 'acceptée' : 'refusée'} : ${u}`);
console.log(ko ? `${ko} échec(s)` : 'OK'); process.exit(ko ? 1 : 0);
