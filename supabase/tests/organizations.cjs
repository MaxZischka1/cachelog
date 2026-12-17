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
  const directory = () => rpc('directory');
  const member = async () => (await directory()).membership;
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
      and not has_function_privilege('anon', oid, 'execute')`), 20);
    await sql(`insert into auth.users values ($1,'admin@example.org',now()), ($2,'other@example.org',now()),
        ($3,'worker@example.org',now()), ($4,'new@example.org',null)`, admin, other, worker, unverified);
    await sql("insert into cachelog_private.companies values ($1,'North'), ($2,'South')", north, south);
    await sql("insert into cachelog_private.admins values ($1,$2), ($3,$4)", north, admin, south, other);
    await db.exec('set role anon');
    await denied(directory());
    await denied(rpc('roster', north));
    await db.exec('set role authenticated');
    await denied(sql('select cachelog_private.directory()'));
    await as(unverified);
    await denied(directory());
    await denied(rpc('request_membership', north, 'New'));
    await denied(rpc('roster', north));
    await as(worker);
    await denied(sql('select * from cachelog_private.members'));
    await denied(sql("update cachelog_private.members set status='approved'"));
    await denied(rpc('roster', north));
    await denied(rpc('create_crew', north, 'Test'));
    await denied(rpc('review_member', north, worker, true));
    await denied(rpc('assign_crew', north, worker, randomUUID()));
    assert.deepEqual(await directory(), {
      adminCompanies: [], membership: null, companies: [{id:north,name:'North'},{id:south,name:'South'}]
    });
    await invalid(rpc('request_membership', north, '   '));
    await invalid(rpc('request_membership', north, 'a'.repeat(81)));
    await rpc('request_membership', north, ' Sam ');
    await invalid(rpc('request_membership', south, 'Sam'));
    assert.equal((await member()).status, 'pending');
    await as(other);
    await denied(rpc('roster', north));
    await denied(rpc('review_member', north, worker, true));
    await invalid(rpc('review_member', south, worker, true));
    await rpc('create_crew', south, 'Pine');
    const foreignCrew = (await rpc('roster', south)).crews[0].id;
    await as(admin);
    assert.deepEqual((await directory()).adminCompanies, [{id:north,name:'North'}]);
    assert.equal(await member(), null);
    await rpc('create_crew', north, ' Pine ');
    await invalid(rpc('create_crew', north, 'PINE'));
    const roster = await rpc('roster', north);
    const crew = roster.crews[0].id;
    assert.deepEqual(roster.members, [
      {id:worker,name:'Sam',email:'worker@example.org',status:'pending',role:'planter',crewId:null}
    ]);
    await invalid(rpc('assign_crew', north, worker, crew));
    await rpc('review_member', north, worker, false);
    await as(worker);
    assert.equal((await member()).status, 'rejected');
    await rpc('request_membership', north, 'Sam');
    await as(admin);
    await rpc('review_member', north, worker, true);
    await invalid(rpc('review_member', north, worker, false));
    await invalid(rpc('assign_crew', north, worker, foreignCrew));
    await as(worker);
    assert.equal((await member()).status, 'approved');
    assert.equal((await member()).crewId, null);
    await denied(rpc('assign_crew', north, worker, crew));
    await as(admin);
    await rpc('assign_crew', north, worker, crew);
    await as(worker);
    assert.deepEqual(await member(), {
      companyId:north, companyName:'North', name:'Sam', status:'approved', role:'planter', crewId:crew, crewName:'Pine'
    });
    await invalid(rpc('request_membership', south, 'Sam'));

    // A verified account without the assigned boss role has no crew authority.
    const add = email => rpc('add_crew_member', email);
    const list = () => rpc('my_crew');
    const promote = id => rpc('set_member_role', north, id, 'crew-boss');
    const remove = id => rpc('unassign_member', north, id);
    await denied(list());
    await denied(add('new@example.org'));
    await denied(promote(worker));
    await as(other);
    await denied(promote(worker));
    await denied(remove(worker));
    await as(admin);
    await denied(list());
    await invalid(rpc('set_member_role', north, worker, 'admin'));
    await promote(worker);
    assert.equal((await rpc('roster', north)).members[0].role, 'crew-boss');

    const [target, outside, pending, assigned, coBoss] = Array.from({length:5}, () => randomUUID());
    await db.exec('reset role');
    await sql(`insert into auth.users values
      ($1,'pat@example.org',now()), ($2,'outside@example.org',now()),
      ($3,'pending@example.org',now()), ($4,'assigned@example.org',now()),
      ($5,'second@example.org',now())`, target, outside, pending, assigned, coBoss);
    await sql(`insert into cachelog_private.members (company_id, user_id, name, status) values
      ($1,$3,'Pat','approved'), ($2,$4,'Outside','approved'), ($1,$5,'Pending','pending'),
      ($1,$6,'Assigned','approved'), ($1,$7,'Co-boss','approved'), ($1,$8,'No email','approved')`,
      north, south, target, outside, pending, assigned, coBoss, unverified);
    await db.exec('set role authenticated');
    await invalid(promote(pending));
    await invalid(promote(target));
    await rpc('create_crew', north, 'Birch');
    const second = (await rpc('roster', north)).crews.find(c => c.name === 'Birch').id;
    await rpc('assign_crew', north, assigned, second);
    await rpc('assign_crew', north, coBoss, crew);
    await promote(coBoss);
    await as(worker);
    assert.equal((await member()).role, 'crew-boss');
    await denied(rpc('roster', north));
    await denied(rpc('review_member', north, pending, true));
    await denied(rpc('create_crew', north, 'Unauthorized'));
    await denied(rpc('assign_crew', north, target, crew));
    await denied(remove(coBoss));
    await denied(promote(target));
    for (const email of ['missing', 'outside', 'pending', 'assigned', 'new', 'pa%', 'pa_']) {
      assert.deepEqual(await add(email + '@example.org'), {ok:true});
    }
    assert.deepEqual(await list(), {members:[]});
    assert.deepEqual(await add(' PAT@example.org '), {ok:true});
    assert.deepEqual(await add('pat@example.org'), {ok:true});
    assert.deepEqual(await list(), {members:[{id:target,name:'Pat'}]});
    const blockId = 'block-442';
    const day = '2026-12-18', publishedAt = day + 'T12:00:00.000Z';
    const plan = (id, version = 1) => ({
      format:'cachelog-plan', formatVersion:1, block:{id:blockId}, exportedAt:publishedAt,
      version:{blockId,version,publishedAt,content:{day,blockId,planters:[{id}]}}
    });
    const publish = (file, scope = crew) => rpc('publish_plan', JSON.stringify(file), scope);
    const pull = (after = 0, scope = crew) => rpc('pull_counts', blockId,after,scope);
    const send = (entries, scope = crew) => rpc('send_counts', blockId,JSON.stringify(entries),scope);
    const bag = {id:'bag',type:'bagup',day,createdAt:publishedAt,deviceId:'phone',author:'Pat',
                 blockId,planterId:target,cacheId:'cache',trees:[{species:'Sx',count:125}]};
    const {cacheId,trees,planterId,...base} = bag;
    const cancel = {...base,id:'undo',type:'void',targetId:'bag',reason:'duplicate'};
    const read = {...base,id:'read',type:'plan-read',version:1,publishedAt,planterId};
    await denied(sql('select * from cachelog_private.counts'));
    await denied(publish(plan(assigned)));
    await denied(publish(plan(target),second));
    await denied(rpc('plan_inbox'));
    await invalid(publish({}));
    assert.deepEqual(await publish(plan(target)), {ok:true});
    assert.deepEqual(await publish({...plan(target),exportedAt:'changed'}), {ok:true});
    await assert.rejects(publish({...plan(target),note:'changed'}),{code:'23505'});
    await as(assigned);
    assert.deepEqual(await rpc('plan_inbox'),{plans:[]});
    await denied(rpc('fetch_plan',blockId,1));
    await denied(send([{...bag,planterId:assigned}],second));
    await as(target);
    await denied(publish(plan(target)));
    await denied(rpc('plan_inbox',second));
    await denied(rpc('fetch_plan',blockId,1,second));
    assert.deepEqual(await rpc('plan_inbox',crew),{plans:[{blockId,version:1,publishedAt,day}]});
    assert.deepEqual(await rpc('fetch_plan',blockId,1,crew),plan(target));
    await denied(pull());
    await denied(send([bag],second));
    await denied(send([cancel]));
    await denied(send([{...bag,planterId:assigned}]));
    await invalid(send([bag,{...bag,type:'tally'}]));
    await invalid(send([{...bag,trees:[{species:'Sx',count:-1}]}]));
    await invalid(send([{...read,version:2}]));
    await invalid(send(Array(101).fill(bag)));
    await as(worker);
    assert.deepEqual(await pull(), {entries:[],cursor:0});
    await as(target);
    assert.deepEqual(await send([bag,read,cancel]),{ok:true});
    await send([bag,read,cancel]);
    await assert.rejects(send([{...bag,cacheId:'wrong'}]),{code:'23505'});
    await as(worker);
    await denied(pull(0,second));
    assert.deepEqual(await pull(),{entries:[bag,read,cancel],cursor:3});
    assert.deepEqual(await pull(2),{entries:[cancel],cursor:3});
    await as(admin);
    await promote(assigned);
    await as(assigned);
    assert.deepEqual(await pull(0,second),{entries:[],cursor:0});
    await as(admin);
    await rpc('set_member_role', north,coBoss,'planter');
    await as(worker);
    const shared = plan(target,2);
    shared.version.content.planters.push({id:coBoss});
    await publish(shared);
    await as(coBoss);
    await denied(send([cancel]));
    const bulk = Array.from({length:100},(_,i)=>({...bag,planterId:coBoss,id:'bulk'+i}));
    await send(bulk);
    await as(worker);
    assert.equal((await pull()).cursor,100);
    assert.deepEqual(await pull(100),{entries:bulk.slice(-3),cursor:103});
    await publish(plan(coBoss,3));
    await as(target);
    assert.deepEqual(await rpc('plan_inbox'),{plans:[]});
    await denied(rpc('fetch_plan',blockId,1));
    // Taken off the newest plan, a planter still on the crew can send counts logged earlier.
    const late = {...bag,id:'late'};
    assert.deepEqual(await send([bag,late]),{ok:true});
    await denied(send([{...late,id:'other',planterId:coBoss}]));
    await denied(send([late],second));
    await as(worker);
    assert.deepEqual(await pull(103),{entries:[late],cursor:104});
    await as(target);
    console.log('Plan delivery, corrections, retries, cursor pages and crew boundaries passed.');
    await as(target);
    assert.equal((await member()).crewId, crew);
    await denied(list());
    await as(assigned);
    assert.equal((await member()).crewId, second);
    await as(outside);
    assert.equal((await member()).crewId, null);
    await as(admin);
    await remove(target);
    await rpc('set_member_role', north, coBoss, 'planter');
    await as(coBoss);
    await denied(list());
    await as(worker);
    assert.deepEqual(await list(), {members:[{id:coBoss,name:'Co-boss'}]});
    await as(admin);
    await remove(worker);
    await as(worker);
    assert.equal((await member()).role, 'planter');
    assert.equal((await member()).crewId, null);
    await denied(list());
    await denied(add('pat@example.org'));
    const withdraw = () => rpc('withdraw_approval', north, target);
    await denied(withdraw());
    await as(other);
    await denied(withdraw());
    await as(admin);
    await promote(coBoss);
    await withdraw();
    await as(coBoss);
    await add('pat@example.org');
    assert.deepEqual(await list(), {members:[]});
    await as(target);
    assert.equal((await member()).status, 'rejected');
    await rpc('request_membership', north, 'Pat');
    assert.equal((await member()).status, 'pending');
    await as(admin);
    await rpc('withdraw_approval', north, coBoss);
    await as(coBoss);
    assert.equal((await member()).role, 'planter');
    assert.equal((await member()).crewId, null);
    await denied(list());
    await db.exec('reset role; delete from cachelog_private.admins; set role authenticated');
    await as(admin);
    await denied(rpc('roster', north));
    console.log('Organization access and membership transitions passed.');
  } finally {
    await db.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
