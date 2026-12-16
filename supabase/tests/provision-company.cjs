/* global __dirname */
// Exercise the operator script against the real migrations in a disposable database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');

async function test() {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    `);
    const migrations = __dirname + '/../migrations/';
    for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(migrations + file, 'utf8'));
    }
    const [admin, other, pending] = Array.from({ length: 3 }, () => randomUUID());
    await db.query(`insert into auth.users values
      ($1,'admin@example.org',now()), ($2,'other@example.org',now()), ($3,'pending@example.org',null)`,
    [admin, other, pending]);
    const template = readFileSync(__dirname + '/../provision-company.sql', 'utf8');
    const provision = (id, email, company = 'North Pine', crew = 'Crew A') => db.exec(template
      .replace('uuid := null', `uuid := '${id}'`)
      .replace("admin_email constant text := ''", `admin_email constant text := '${email}'`)
      .replace("company_name constant text := ''", `company_name constant text := '${company}'`)
      .replace("crew_name constant text := ''", `crew_name constant text := '${crew}'`));
    await assert.rejects(db.exec(template), /Supply the administrator/);
    await assert.rejects(provision(admin, 'other@example.org'), /Check the administrator/);
    await assert.rejects(provision(randomUUID(), 'admin@example.org'), /Check the administrator/);
    await assert.rejects(provision(pending, 'pending@example.org'), /Check the administrator/);
    await assert.rejects(provision(admin, 'admin@example.org', 'North Pine', '   '), /Supply the administrator/);
    // Crew constraint failure must roll back the company and administrator too.
    await assert.rejects(provision(admin, 'admin@example.org', 'North Pine', 'a'.repeat(81)), { code: '23514' });
    await provision(admin, ' ADMIN@example.org ', ' North   Pine ', ' Crew A ');
    await assert.rejects(provision(other, 'other@example.org', ' NORTH Pine '), { code: '23505' });
    const result = await db.query(`
      select c.name as company, a.user_id as admin, r.name as crew
      from cachelog_private.companies c
      left join cachelog_private.admins a on a.company_id = c.id
      left join cachelog_private.crews r on r.company_id = c.id`);
    assert.deepEqual(result.rows, [{ company: 'North Pine', admin, crew: 'Crew A' }]);
    assert.equal((await db.query('select * from cachelog_private.members')).rows.length, 0);
    console.log('Provisioning identity, collision, rollback and role separation tests passed.');
  } finally {
    await db.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
