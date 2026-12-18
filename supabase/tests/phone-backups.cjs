// Online phone backups for crew bosses. Real PostgreSQL in memory; only Supabase auth is simulated.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync, readdirSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

async function test() {
  const db = new PGlite();
  const [company, crew, otherCrew, boss, planter, otherBoss, outsider] = Array.from({ length: 7 }, () => randomUUID());
  const sql = async (query, ...params) => (await db.query(query, params)).rows[0]?.value;
  const rpc = (fn, ...args) => sql(`select public.${fn}(${args.map((_, i) => '$' + (i + 1))}) as value`, ...args);
  const as = user => sql("select set_config('request.jwt.claim.sub', $1, false)", user);
  const denied = action => assert.rejects(action, { code: '42501' });
  const invalid = action => assert.rejects(action, { code: '22023' });
  const backup = (device, entries, changes = {}) => ({
    format: 'cachelog-backup', formatVersion: 1, exportedAt: '2026-12-16T20:00:00.000Z',
    from: { deviceId: device, userName: 'Dana', role: 'crew-boss', accountId: boss },
    blocks: [{ blockId: 'B', block: { id: 'B' }, versions: [],
      log: Array.from({ length: entries }, (_, i) => ({ id: device + i, type: 'bagup' })) }],
    ...changes,
  });
  const save = file => rpc('save_phone_backup', JSON.stringify(file));
  const list = async () => (await rpc('list_phone_backups')).backups;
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
    for (const id of [boss, planter, otherBoss, outsider]) {
      await sql("insert into auth.users values ($1, $2, now())", id, id + '@example.org');
    }
    await sql("insert into cachelog_private.companies values ($1,'North')", company);
    await sql("insert into cachelog_private.crews values ($1,$2,'Pine'), ($1,$3,'Spruce')", company, crew, otherCrew);
    await sql(`insert into cachelog_private.members (user_id,company_id,name,status,crew_id,role) values
      ($1,$4,'Dana','approved',$5,'crew-boss'), ($2,$4,'Sam','approved',$5,'planter'),
      ($3,$4,'Lee','approved',$5,'crew-boss')`, boss, planter, otherBoss, company, crew);

    await db.exec('set role anon');
    await denied(list());
    await db.exec('set role authenticated');
    await denied(sql('select * from cachelog_private.phone_backups'));
    await as(planter);
    await denied(list());
    await denied(save({ ...backup('p1', 1), from: { ...backup('p1', 1).from, accountId: planter } }));
    await as(outsider);
    await denied(list());

    await as(boss);
    assert.deepEqual(await list(), []);
    await invalid(save({ ...backup('lost', 1), format: 'cachelog-plan' }));
    await invalid(save({ ...backup('lost', 1), from: { ...backup('lost', 1).from, accountId: otherBoss } }));
    await invalid(save({ ...backup('lost', 1), from: { ...backup('lost', 1).from, role: 'planter' } }));
    await invalid(save({ ...backup('lost', 1), from: { ...backup('lost', 1).from, deviceId: ' ' } }));
    await invalid(save({ ...backup('lost', 1), blocks: [{ blockId: 'B', versions: [], log: 'x' }] }));
    await invalid(save({ ...backup('lost', 1), padding: 'x'.repeat(10485760) }));
    await denied(rpc('save_phone_backup', JSON.stringify(backup('lost', 1)), otherCrew));

    assert.equal((await save(backup('lost', 3))).ok, true);
    // Missing JSON fields previously bypassed <> checks through SQL NULL.
    for (const key of ['block', 'blockId', 'log', 'versions']) {
      const incomplete = backup('lost', 1);
      delete incomplete.blocks[0][key];
      await invalid(save(incomplete));
    }
    const mismatched = backup('lost', 1);
    mismatched.blocks[0].block.id = 'different';
    await invalid(save(mismatched));
    assert.deepEqual(await rpc('fetch_phone_backup', 'lost'), backup('lost', 3));
    // A replacement phone's empty first backup leaves the lost phone's copy alone.
    await save(backup('new', 0));
    assert.deepEqual((await list()).map(b => [b.deviceId, b.entries]).sort(), [['lost', 3], ['new', 0]]);
    // The same phone replaces its own copy.
    await save(backup('lost', 5));
    const lost = (await list()).find(b => b.deviceId === 'lost');
    assert.equal(lost.entries, 5);
    assert.equal(lost.blocks, 1);
    assert.equal(lost.deviceName, 'Dana');
    assert.ok(lost.bytes > 0);
    const fetched = await rpc('fetch_phone_backup', 'lost');
    assert.equal(fetched.blocks[0].log.length, 5);
    assert.deepEqual(fetched, backup('lost', 5));
    await denied(rpc('fetch_phone_backup', 'missing'));

    // Only five phones are kept, newest first.
    for (const device of ['a', 'b', 'c', 'd']) {
      await db.exec('reset role');
      await sql("update cachelog_private.phone_backups set saved_at = saved_at - interval '1 hour'");
      await db.exec('set role authenticated');
      await save(backup(device, 1));
    }
    const kept = (await list()).map(b => b.deviceId);
    // The empty copy from the new phone is the oldest, so it is the one dropped.
    assert.deepEqual(kept, ['d', 'c', 'b', 'a', 'lost']);

    // Another boss on the same crew sees none of it.
    await as(otherBoss);
    assert.deepEqual(await list(), []);
    await denied(rpc('fetch_phone_backup', 'd'));

    // A boss moved off the crew loses access; moving back restores it.
    await db.exec('reset role');
    await sql("update cachelog_private.members set role = 'planter' where user_id = $1", boss);
    await db.exec('set role authenticated');
    await as(boss);
    await denied(list());
    await denied(rpc('fetch_phone_backup', 'd'));
    await db.exec('reset role');
    await sql("update cachelog_private.members set role = 'crew-boss' where user_id = $1", boss);
    await db.exec('set role authenticated');
    assert.equal((await list()).length, 5);

    // Deleting the account deletes its backups.
    await db.exec('reset role');
    await sql('delete from auth.users where id = $1', boss);
    assert.equal(await sql('select count(*)::int as value from cachelog_private.phone_backups'), 0);
    console.log('phone backups ok');
  } finally {
    await db.close();
  }
}

test().catch(e => { console.error(e); process.exit(1); });
