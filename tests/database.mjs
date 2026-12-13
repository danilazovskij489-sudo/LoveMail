import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = (n) => "00000000-0000-0000-0000-00000000000" + n;
await db.exec(`create role authenticated; create role anon; create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create table auth.users(id uuid primary key,email text, raw_user_meta_data jsonb,deleted_at timestamptz,email_confirmed_at timestamptz default now());
insert into auth.users(id,email) values ('${id(1)}','a@test.org'),('${id(2)}','b@test.org');`);
await db.exec(`create role service_role; create schema storage; grant usage on schema storage,auth to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant insert, select, delete on storage.objects to authenticated;
insert into storage.objects values ('lovemail-4k','gold-cats.webp'),('lovemail-photos','${id(1)}/photo.jpg');`);
for (const file of ["supabase_schema.sql", "premium.sql"]) {
  const script = fs.readFileSync(file, "utf8");
  await db.exec(script);
  await db.exec(script);
}
const login = (n) => db.exec(`set role authenticated; set app.uid='${id(n)}'`);
await login(1);
assert.equal(
  (await db.query("select * from public.lovemail_recipient('b@test.org')")).rows[0].user_id,
  id(2),
);
const send = (a, b, email) =>
  db.exec(
    `insert into public.letters(id,user_id,recipient_id,recipient_email,body) values (gen_random_uuid()::text,'${id(a)}','${id(b)}','${email}@test.org','test') returning id`,
  );
await send(1, 2, "b");
const msg = (await db.query("select * from letters")).rows[0];
const open = async () => (await db.query("select lovemail_open($1) as stamp", [msg.id])).rows[0].stamp;
assert.equal(await open(), null);
await login(2);
const t = await open();
assert.ok(t);
assert.deepEqual(await open(), t);
const read = async () => (await db.query("select * from letters")).rows;
assert.equal((await read())[0].sender_email, "a@test.org");
await db.exec("update letters set body='changed';delete from letters;");
assert.equal((await read())[0].body, "test");
await db.query(
  "insert into letters(id,user_id,recipient_id,recipient_email,body,card_id,reply_to) values (gen_random_uuid()::text,$1,$2,'a@test.org','reply','tree',$3)",
  [id(2), id(1), msg.id],
);
await assert.rejects(db.exec("update letters set opened_at=now()"));

await login(1);
assert.equal((await read()).length, 2);
assert.deepEqual((await read()).find((r) => r.id === msg.id).opened_at, t);
await db.exec("update letters set favorite=true");
assert.deepEqual((await read()).find((r) => r.id === msg.id).opened_at, t);
await db.exec("update letters set body='changed'");
assert.equal((await read()).find((r) => r.id === msg.id).opened_at, null);
await login(3);
assert.equal(await open(), null);
assert.equal((await read()).length, 0);
const testSource = "H4sI" + "A".repeat(100);
await db.exec(`reset role; insert into lm_card_art(card,svg_gzip,checksum)
  values ('gold-cats','${testSource}',encode(sha256(decode('${testSource}','base64')),'hex'))`);
const images = async () => (await db.query("select card,svg_gzip from lm_card_art")).rows.map((r) => r.card);
const see = async () =>
  (await db.query("select name from storage.objects order by name")).rows.map((r) => r.name);
const sendGold = () =>
  db.query(
    "insert into letters(id,user_id,recipient_id,recipient_email,card_id,photos) values (gen_random_uuid()::text,$1,$2,'b@test.org','gold-cats',$3)",
    [id(1), id(2), JSON.stringify([{ path: id(1) + "/photo.jpg" }])],
  );
const own = async () => (await db.query("select lm_my_cards() as card")).rows.map((r) => r.card);
await login(1);
assert.deepEqual(await images(), []);
await assert.rejects(sendGold(), /купите/);
assert.deepEqual(await see(), [id(1) + "/photo.jpg"]);
await login(2);
assert.deepEqual(await see(), []);
await db.exec(
  `reset role; insert into lm_orders (buyer,card,provider_id,mode,return_url,status) values ('${id(1)}','gold-cats','test-only','live','http://localhost','paid');`,
);
await login(1);
assert.deepEqual(await images(), ["gold-cats"]);
await sendGold();
await sendGold();
assert.deepEqual(await own(), ["gold-cats"]);
await login(2);
assert.deepEqual(await own(), []);
assert.deepEqual(await images(), ["gold-cats"]);
assert.equal((await see()).length, 2);
assert.equal((await db.query("select * from public.lovemail_users()")).rows.length, 2);
await login(3);
assert.deepEqual(await images(), []);
assert.deepEqual(await see(), []);
assert.deepEqual((await db.query("select * from public.list_registered_users()")).rows, []);
await db.exec("reset role;update lm_orders set status='refunded'");
await login(1);
assert.deepEqual(await own(), []);
await login(2);
assert.deepEqual(await see(), [id(1) + "/photo.jpg"]);
assert.deepEqual(await images(), []);
// privacy tests
// The recipient's read receipt and sender's favorite remain independent of content changes.
const draftKey = async () =>
  (await db.query("select lm_my_draft_key(auth.uid()) as material")).rows[0].material;
await login(1);
const mine = await draftKey();
assert.equal(mine, await draftKey());
assert.equal(Buffer.from(mine, "base64").length, 32);
await login(2);
assert.notEqual(mine, await draftKey());
await login(1);
const path = id(1) + "/sealed.bin";
await db.query("insert into storage.objects values ('lovemail-sealed',$1)", [path]);
const secretId = (
  await db.query(
    "insert into letters(id,user_id,recipient_id,recipient_email,subject,body,photos) values (gen_random_uuid()::text,$1,$2,'b@test.org','Письмо с паролем','LM1.mock',$3) returning id",
    [id(1), id(2), JSON.stringify([{ path }])],
  )
).rows[0].id;
await db.query("update letters set favorite=true where id=$1", [secretId]);
await assert.rejects(db.query("update letters set body='edit' where id=$1", [secretId]));
await assert.rejects(
  db.query("update letters set recipient_id=$1,recipient_email='a@test.org' where id=$2", [id(1), msg.id]),
);
await login(2);
assert.ok((await see()).includes(path));
assert.ok((await db.query("select lovemail_open($1) as stamp", [secretId])).rows[0].stamp);
await login(3);
assert.deepEqual(await see(), []);
await login(1);
await db.query("delete from letters where id=$1", [secretId]);
await login(2);
assert.ok(!(await see()).includes(path));
await db.close();
console.log("SQL OK");
