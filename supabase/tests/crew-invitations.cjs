// Real PostgreSQL in memory. Only Supabase's auth schema and request identity are simulated.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync, readdirSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

async function test() {
  const db = new PGlite();
  const [north, south, admin, other, worker, unverified] = Array.from({ length: 6 }, () => randomUUID());
  const sql = async (query, ...params) => (await db.query(query, params)).rows[0]?.value;
  const rpc = (fn, ...args) => sql(`select public.${fn}(${args.map((_, i) => '$' + (i + 1))}) as value`, ...args);
  const as = user => sql("select set_config('request.jwt.claim.sub', $1, false)", user);
  const denied = action => assert.rejects(action, { code: '42501' });
  const invalid = action => assert.rejects(action, { code: '22023' });
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
    `);
    const migrations = __dirname + '/../migrations/';
    for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(migrations + file, 'utf8'));
    }
    assert.equal(await sql(`select count(*)::int as value from pg_proc
      where pronamespace = 'public'::regnamespace and not prosecdef
      and has_function_privilege('authenticated', oid, 'execute')
      and not has_function_privilege('anon', oid, 'execute')`), 25);
    await sql(`insert into auth.users values ($1,'admin@example.org',now()), ($2,'other@example.org',now()),
        ($3,'worker@example.org',now()), ($4,'new@example.org',null)`, admin, other, worker, unverified);
    await sql("insert into cachelog_private.companies values ($1,'North'), ($2,'South')", north, south);
    await sql("insert into cachelog_private.admins values ($1,$2), ($3,$4)", north, admin, south, other);
    await db.exec('set role anon');
    const inbox = async () => (await rpc('my_invitations')).invitations;
    const issued = async () => (await rpc('crew_invitations', north)).invitations;
    const invite = address => rpc('invite_planter', north, a, address);
    const accept = id => rpc('accept_invitation', id, 'Jess');
    const [a, b, foreign] = Array.from({ length: 3 }, () => randomUUID());
    await denied(inbox());
    await db.exec('reset role');
    await sql("insert into cachelog_private.crews values ($1,$2,'A'),($1,$3,'B'),($4,$5,'C')", north, a, b, south, foreign);
    await db.exec('set role authenticated');
    await as(admin);
    await invalid(invite('bad'));
    await invalid(rpc('invite_planter', north, foreign, 'worker@example.org'));
    const first = await invite(' WORKER@example.org ');
    const replacement = await rpc('invite_planter', north, b, 'worker@example.org');
    assert.notEqual(first.id, replacement.id);
    assert.deepEqual(await issued(), [{ ...replacement, email: 'worker@example.org', crewId: b, crewName: 'B' }]);
    await as(other);
    await denied(issued());
    await denied(rpc('cancel_invitation', replacement.id));
    await denied(accept(replacement.id));
    assert.deepEqual(await inbox(), []);
    await as(worker);
    await denied(sql('select * from cachelog_private.crew_invitations'));
    await denied(invite('worker@example.org'));
    await denied(accept(first.id));
    await invalid(rpc('accept_invitation', replacement.id, ' '));
    assert.deepEqual(await inbox(), [{ ...replacement, companyId: north, companyName: 'North', crewId: b, crewName: 'B' }]);
    await rpc('request_membership', north, 'Jess');
    await accept(replacement.id);
    await denied(accept(replacement.id));
    const membership = (await rpc('directory')).membership;
    assert.equal(membership.crewId, b);
    assert.equal(membership.role, 'planter');
    assert.equal(membership.status, 'approved');
    await as(admin);
    const second = await invite('worker@example.org');
    await as(worker);
    await denied(accept(second.id));
    await as(admin);
    await rpc('withdraw_approval', north, worker);
    assert.deepEqual(await issued(), []);
    const canceled = await invite('new@example.org');
    await rpc('cancel_invitation', canceled.id);
    const expired = await invite('new@example.org');
    await db.exec("reset role; update cachelog_private.crew_invitations set expires_at=now(); set role authenticated");
    await as(unverified);
    await denied(inbox());
    await denied(accept(expired.id));
    await db.exec('reset role');
    await sql('update auth.users set email_confirmed_at=now() where id=$1', unverified);
    await db.exec('set role authenticated');
    await denied(accept(canceled.id));
    await denied(accept(expired.id));
    await as(admin);
    await invite('new@example.org');
    await invite('future@example.org');
    await db.exec('reset role');
    await sql('delete from auth.users where id=$1', unverified);
    await db.exec('set role authenticated');
    assert.deepEqual((await issued()).map(i => i.email), ['future@example.org']);
    await db.exec('reset role');
    await sql('delete from cachelog_private.admins where user_id=$1', admin);
    assert.equal(await sql('select count(*)::int as value from cachelog_private.crew_invitations'), 0);
    console.log('Crew invitation identity, assignment, cancellation, expiry and cleanup passed.');
  } finally {
    await db.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
