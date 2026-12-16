// Isolated PostgreSQL. Mock Supabase's session tables and trusted JWT claims only.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync, readdirSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

async function test() {
  const db = new PGlite();
  const sql = async (q, ...values) => (await db.query(q, values)).rows[0]?.value;
  const [me, peer, company, crew, sid, unconfirmed] = Array.from({ length: 6 }, () => randomUUID());
  const remove = () => sql('select public.delete_my_account() as value');
  const denied = promise => assert.rejects(promise, { code: '42501' });
  const now = Math.floor(Date.now() / 1000);
  const login = (changes = {}) => sql("select set_config('request.jwt.claims',$1,false)", JSON.stringify({
    sub: me, email: 'me@example.org', session_id: sid, amr: [{ method: 'otp', timestamp: now }], ...changes,
  }));
  const retry = { deleted: false, reason: 'reauthenticate' };
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
      create table auth.sessions(id uuid primary key, user_id uuid references auth.users on delete cascade,
        created_at timestamptz default now(), not_after timestamptz);
      create function auth.jwt() returns jsonb language sql stable as
        $$ select current_setting('request.jwt.claims',true)::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    `);
    const migrations = __dirname + '/../migrations/';
    for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(migrations + file, 'utf8'));
    }
    await sql(`insert into auth.users values ($1,'me@example.org',now()),($2,'peer@example.org',now()),
      ($3,'unconfirmed@example.org',null)`, me, peer, unconfirmed);
    await sql("insert into cachelog_private.companies values ($1,'North')", company);
    await sql("insert into cachelog_private.crews values ($1,$2,'Crew')", company, crew);
    await sql('insert into cachelog_private.admins values ($1,$2), ($1,$3)', company, me, unconfirmed);
    await sql('insert into auth.sessions(id,user_id) values ($1,$2), (gen_random_uuid(),$2)', sid, me);
    await db.exec('set role anon');
    await denied(remove());
    await db.exec('set role authenticated');
    await denied(sql('select cachelog_private.delete_my_account()'));
    await login({ sub: unconfirmed });
    await denied(remove());
    for (const changes of [
      { email: 'peer@example.org' }, { session_id: randomUUID() }, { session_id: null }, { session_id: 'invalid' },
      { sub: peer, email: 'peer@example.org' }, { amr: null }, { amr: [] },
      { amr: [{ method: 'otp', timestamp: 'invalid' }] },
      { amr: [{ method: 'password', timestamp: now }] },
      { amr: [{ method: 'otp', timestamp: now - 301 }] },
      { amr: [{ method: 'otp', timestamp: now + 600 }] },
    ]) {
      await login(changes);
      assert.deepEqual(await remove(), retry);
    }
    await login();
    await db.exec("reset role; update auth.sessions set not_after = now() - interval '1 minute'; set role authenticated");
    assert.deepEqual(await remove(), retry);
    await db.exec("reset role; update auth.sessions set not_after = null, created_at = now() - interval '6 minutes'; set role authenticated");
    assert.deepEqual(await remove(), retry);
    await db.exec('reset role; update auth.sessions set created_at = now(); set role authenticated');
    assert.deepEqual(await remove(), { deleted: false, reason: 'last_admin' });
    await db.exec('reset role');
    await sql('insert into cachelog_private.admins values ($1,$2)', company, peer);
    await sql("insert into cachelog_private.members (user_id,company_id,name) values ($1,$2,'Sam')", me, company);
    await sql("insert into cachelog_private.sync_blocks values ('B',$1,$2,1)", company, crew);
    await sql(`insert into cachelog_private.publications values ('B',1,'2026-01-01','date',array[$1,$2]::uuid[],'{"original":true}')`, me, peer);
    await sql("insert into cachelog_private.counts values ('B',1,$1,'one','{}')", me);
    await db.exec('set role authenticated');
    assert.deepEqual(await remove(), { deleted: true });
    await denied(remove());
    await denied(sql('select public.directory()'));
    await db.exec('reset role');
    for (const table of ['auth.sessions', 'cachelog_private.members']) {
      assert.equal(await sql('select count(*)::int as value from ' + table), 0);
    }
    assert.equal(await sql('select count(*)::int as value from auth.users where id=$1', me), 0);
    assert.equal(await sql('select count(*)::int as value from auth.users where id=$1', peer), 1);
    assert.equal(await sql('select count(*)::int as value from cachelog_private.admins where user_id=$1', me), 0);
    assert.equal(await sql('select count(*)::int as value from cachelog_private.admins where user_id=$1', peer), 1);
    assert.deepEqual(await sql('select recipients as value from cachelog_private.publications'), [peer]);
    assert.deepEqual(await sql('select file as value from cachelog_private.publications'), { original: true });
    assert.equal(await sql('select count(*)::int as value from cachelog_private.counts'), 1);
    console.log('Account deletion, OTP freshness, revoked sessions, admin coverage and retained history passed.');
  } finally { await db.close(); }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
