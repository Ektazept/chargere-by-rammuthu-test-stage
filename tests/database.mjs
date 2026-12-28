import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid',true)::uuid$$;
grant usage on schema auth to authenticated;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text);alter table storage.objects enable row level security;`);
  for (const file of ["migrations/202612280001_store.sql", "seed.sql"])
    await db.exec(readFileSync("supabase/" + file, "utf8"));
  await db.exec(`insert into products(name,slug,product_type,price,active) values('A','a','phones',25,true),('B','b','phones',12,false);
insert into auth.users values(gen_random_uuid()); insert into profiles(id,name,role,permissions) select id,'Staff','Staff','{products}' from auth.users;
select set_config('test.uid',id::text,false) from auth.users;set role anon;`);
  assert.deepEqual((await db.query("select name,price from catalogue")).rows, [
    { name: "A", price: null },
  ]);
  for (const sql of [
    "select * from repairs",
    "select price from products",
    "select * from profiles",
    "delete from content",
    "select admission('x')",
  ])
    await assert.rejects(db.exec(sql));
  await db.exec("set role authenticated;update products set stock_quantity=2;");
  await assert.rejects(db.exec("update products set stock_quantity=-1"));
  await assert.rejects(
    db.exec("insert into content(kind,slug,name) values('pages','x','X')"),
  );
  assert.equal((await db.query("select * from repairs")).rows.length, 0);
  await db.exec("reset role");
  assert.equal(
    (await db.query("select * from logs where after_value='2'")).rows.length,
    2,
  );
  await db.exec(`insert into repairs(name,phone,brand,model,issue,description,branch,contact,consent)
    select 'Test','0000000000','Test','Model',i.id,'Test enquiry',b.id,'Phone',true from content i,content b
    where i.kind='issues' and b.kind='branches' limit 1;
    insert into storage.objects values('repairs'),('media');grant usage on schema storage to authenticated; grant select on storage.objects to authenticated;
    set role authenticated;`);
  assert.equal((await db.query("select * from repairs")).rows.length, 0);
  assert.equal(
    (await db.query("select * from storage.objects")).rows.length,
    0,
  );
  await db.exec(
    "reset role; update profiles set permissions='{repairs}'; set role authenticated;",
  );
  assert.equal((await db.query("select * from repairs")).rows.length, 1);
  assert.equal((await db.query("select * from repair_staff")).rows.length, 1);
  assert.deepEqual((await db.query("select * from storage.objects")).rows, [
    { bucket_id: "repairs" },
  ]);
  await db.exec("update repairs set status='Contacted',notes='Private';");
  await assert.rejects(db.exec("update repairs set phone='000'"));
  await assert.rejects(db.exec("update repairs set status='Unknown'"));
  await db.exec(
    "reset role; update profiles set role='Admin';set role authenticated;update profiles set role='Super Admin';",
  );
  assert.equal(
    (await db.query("select role from profiles")).rows[0].role,
    "Admin",
  );
  assert.equal(
    (
      await db.query(
        "select * from logs where before_value='New' and after_value='Contacted'",
      )
    ).rows.length,
    1,
  );
  await assert.rejects(
    db.exec("update content set link='javascript:alert(1)'"),
  );
  await db.exec(
    "reset role; update profiles set active=false; set role authenticated;",
  );
  assert.equal((await db.query("select * from repairs")).rows.length, 0);
  await db.exec("reset role");
  for (let i = 0; i < 6; i++)
    assert.equal(
      (await db.query("select admission('x') ok")).rows[0].ok,
      i < 5,
    );
  console.log(
    "Migration, seed, privacy, stock, audit and throttle checks passed",
  );
} catch (e) {
  console.error(e.message, e.position, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
