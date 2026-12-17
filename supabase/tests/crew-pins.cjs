// Crew pins and piece status sent online by planters. Real PostgreSQL in memory; only Supabase auth is simulated.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync, readdirSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

async function test() {
  const db = new PGlite();
  const [company, crew, boss, sam, pat] = Array.from({ length: 5 }, () => randomUUID());
  const sql = async (query, ...params) => (await db.query(query, params)).rows[0]?.value;
  const rpc = (fn, ...args) => sql(`select public.${fn}(${args.map((_, i) => '$' + (i + 1))}) as value`, ...args);
  const as = user => sql("select set_config('request.jwt.claim.sub', $1, false)", user);
  const denied = action => assert.rejects(action, { code: '42501' });
  const invalid = action => assert.rejects(action, { code: '22023' });
  const blockId = 'block-7';
  const day = '2026-12-18', later = '2026-12-19', publishedAt = day + 'T12:00:00.000Z';
  const send = entries => rpc('send_counts', blockId, JSON.stringify(entries), crew);
  const pull = (after = 0) => rpc('pull_counts', blockId, after, crew);
  const base = { blockId, day, createdAt: publishedAt, deviceId: 'phone', author: 'Sam' };
  const pin = { ...base, id: 'pin', type: 'pin', planterId: sam, kind: 'cache-low', position: [-115.2, 54.1], note: 'Half a box left', cacheId: 'c1' };
  const resolved = { ...base, id: 'fixed', type: 'pin-resolved', planterId: sam, pinId: 'pin', note: 'Refilled' };
  const status = { ...base, id: 'status', type: 'piece-status', planterId: sam, pieceId: 'p1', status: 'in-progress' };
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
    for (const id of [boss, sam, pat]) {
      await sql("insert into auth.users values ($1, $2, now())", id, id + '@example.org');
    }
    await sql("insert into cachelog_private.companies values ($1,'North')", company);
    await sql("insert into cachelog_private.crews values ($1,$2,'Pine')", company, crew);
    await sql(`insert into cachelog_private.members (user_id,company_id,name,status,crew_id,role) values
      ($1,$4,'Dana','approved',$5,'crew-boss'), ($2,$4,'Sam','approved',$5,'planter'),
      ($3,$4,'Pat','approved',$5,'planter')`, boss, sam, pat, company, crew);
    await db.exec('set role authenticated');

    await as(boss);
    const plan = {
      format: 'cachelog-plan', formatVersion: 1, block: { id: blockId }, exportedAt: publishedAt,
      version: { blockId, version: 1, publishedAt, content: { day, blockId, planters: [{ id: sam }, { id: pat }] } },
    };
    assert.deepEqual(await rpc('publish_plan', JSON.stringify(plan), crew), { ok: true });

    await as(sam);
    // Only the sender's own pins and statuses are accepted.
    await denied(send([{ ...pin, planterId: pat }]));
    await denied(send([{ ...status, planterId: undefined }]));
    await invalid(send([{ ...pin, kind: 'party' }]));
    await invalid(send([{ ...pin, position: [-115.2] }]));
    await invalid(send([{ ...pin, position: [-215.2, 54.1] }]));
    await invalid(send([{ ...pin, position: ['west', 54.1] }]));
    await invalid(send([{ ...pin, note: 5 }]));
    await invalid(send([{ ...pin, cacheId: ' ' }]));
    await invalid(send([{ ...pin, trees: [] }]));
    await invalid(send([{ ...resolved, pinId: '' }]));
    await invalid(send([{ ...status, status: 'half' }]));
    await invalid(send([{ ...status, pieceId: 7 }]));

    assert.deepEqual(await send([pin, resolved, status]), { ok: true });
    // Retries are safe; a different entry under the same ID is not.
    assert.deepEqual(await send([pin]), { ok: true });
    await assert.rejects(send([{ ...pin, note: 'changed' }]), { code: '23505' });

    // Sam can delete the pin or reopen it on a later day. Pat cannot touch Sam's entries.
    const reopen = { ...base, day: later, id: 'reopen', type: 'void', targetId: 'fixed', reason: 'Reopened' };
    const remove = { ...base, day: later, id: 'remove', type: 'void', targetId: 'pin', reason: 'Deleted' };
    await as(pat);
    await denied(send([{ ...remove, deviceId: 'pat-phone', author: 'Pat' }]));
    await as(sam);
    assert.deepEqual(await send([reopen, remove]), { ok: true });

    // Bag-up corrections keep their same-day rule.
    const bag = { ...base, id: 'bag', type: 'bagup', planterId: sam, cacheId: 'c1', trees: [{ species: 'Sx', count: 200 }] };
    await send([bag]);
    await denied(send([{ ...base, day: later, id: 'late', type: 'void', targetId: 'bag', reason: 'duplicate' }]));

    await as(boss);
    assert.deepEqual(await pull(), { entries: [pin, resolved, status, reopen, remove, bag], cursor: 6 });
    console.log('Crew pins and piece status sync passed.');
  } finally {
    await db.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
