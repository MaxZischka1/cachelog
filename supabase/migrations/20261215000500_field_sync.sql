-- A block is claimed once. Its row is also the serialization point for publication
-- and upload. Each subsequent cursor is allocated while holding that row lock.
create table cachelog_private.sync_blocks (
  block_id text primary key check (char_length(block_id) between 1 and 256),
  company_id uuid not null,
  crew_id uuid not null,
  last_cursor bigint not null default 0,
  foreign key (company_id,crew_id) references cachelog_private.crews(company_id,id)
);
create index sync_by_crew on cachelog_private.sync_blocks(company_id,crew_id);

create table cachelog_private.publications (
  block_id text references cachelog_private.sync_blocks,
  version integer check (version > 0),
  day text not null,
  published_at text not null,
  recipients uuid[] not null,
  file jsonb not null,
  primary key(block_id,version)
);
create index publications_latest on cachelog_private.publications(block_id,day,version desc);
create table cachelog_private.counts (
  block_id text references cachelog_private.sync_blocks,
  seq bigint not null,
  sender uuid not null,
  entry_id text not null,
  entry jsonb not null,
  primary key(block_id,seq),
  unique(block_id,entry_id)
);
alter table cachelog_private.sync_blocks enable row level security;
alter table cachelog_private.publications enable row level security;
alter table cachelog_private.counts enable row level security;
revoke all on cachelog_private.sync_blocks, cachelog_private.publications, cachelog_private.counts
  from public, anon, authenticated;

create function cachelog_private.field_member(required_role text, workspace uuid) returns cachelog_private.members
language plpgsql set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
  person cachelog_private.members;
begin
  select * into person from cachelog_private.members
    where user_id = caller and status = 'approved' and (workspace is null or crew_id = workspace) and role = required_role and crew_id is not null
    for share;
  if not found then
    raise insufficient_privilege using message = 'A current crew assignment is required.';
  end if;
  return person;
end;
$$;

create function cachelog_private.publish_plan(p_file jsonb,p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  boss cachelog_private.members := cachelog_private.field_member('crew-boss',p_crew);
  v jsonb := p_file->'version';
  content jsonb := v->'content';
  block text := v->>'blockId';
  ver integer;
  ids uuid[];
  prior jsonb;
begin
  if (octet_length(p_file::text) <= 12582912 and p_file->>'format' = 'cachelog-plan'
      and p_file->'formatVersion' = '1'::jsonb and jsonb_typeof(v->'version') = 'number'
      and v->>'version' ~ '^[1-9][0-9]{0,8}$' and jsonb_typeof(v->'blockId') = 'string'
      and char_length(btrim(block)) between 1 and 256 and p_file#>'{block,id}' = v->'blockId'
      and content->'blockId' = v->'blockId' and content->>'day' ~ '^\d{4}-\d{2}-\d{2}$'
      and v->>'publishedAt' ~ '^\d{4}-\d{2}-\d{2}T' and jsonb_typeof(content->'planters') = 'array'
      and jsonb_array_length(content->'planters') between 1 and 1000) is not true then
    raise invalid_parameter_value using message = 'Invalid or oversized plan.';
  end if;
  perform (content->>'day')::date, (v->>'publishedAt')::timestamptz;
  ver := (v->>'version')::integer;
  select array_agg(eligible.user_id) into ids from (
    select m.user_id from cachelog_private.members m join auth.users u on u.id = m.user_id
    where m.company_id = boss.company_id and m.crew_id = boss.crew_id and m.role = 'planter'
      and m.status = 'approved' and u.email_confirmed_at is not null and nullif(u.email,'') is not null
      and m.user_id::text in (select value->>'id' from jsonb_array_elements(content->'planters'))
    for share of m
  ) eligible;
  if cardinality(ids) is distinct from jsonb_array_length(content->'planters') then
    raise insufficient_privilege using message = 'Choose current planters from your crew.';
  end if;
  insert into cachelog_private.sync_blocks(block_id, company_id, crew_id)
    values (block, boss.company_id, boss.crew_id) on conflict do nothing;
  perform from cachelog_private.sync_blocks where block_id = block
    and company_id = boss.company_id and crew_id = boss.crew_id for update;
  if not found then
    raise insufficient_privilege using message = 'Block unavailable.';
  end if;
  select file into prior from cachelog_private.publications where block_id = block and version = ver;
  if found then
    if prior - 'exportedAt' <> p_file - 'exportedAt' then
      raise unique_violation using message = 'A different plan already uses this version.';
    end if;
  else
    insert into cachelog_private.publications(block_id,version,day,published_at,recipients,file)
      values(block,ver,content->>'day',v->>'publishedAt',ids,p_file);
  end if;
  return '{"ok":true}';
end;
$$;

-- Apply recipient checks outside DISTINCT ON. A superseded list cannot grant access.
create function cachelog_private.visible_plans(person cachelog_private.members, target text)
returns table(block_id text, version integer, day text, published_at text)
language sql stable set search_path = '' as $$
  select latest.block_id, latest.version, latest.day, latest.published_at from (
    select distinct on (p.block_id,p.day) p.block_id,p.version,p.day,p.published_at,p.recipients
    from cachelog_private.sync_blocks b join cachelog_private.publications p using(block_id)
    where b.company_id = person.company_id and b.crew_id = person.crew_id
      and (target is null or p.block_id = target)
    order by p.block_id,p.day,p.version desc
  ) latest where person.user_id = any(latest.recipients)
$$;

create function cachelog_private.plan_inbox(p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  person cachelog_private.members := cachelog_private.field_member('planter',p_crew);
begin
  return jsonb_build_object('plans',coalesce((
    select jsonb_agg(jsonb_build_object('blockId',block_id,'version',version,
      'day',day,'publishedAt',published_at) order by day desc,block_id)
    from cachelog_private.visible_plans(person,null)
  ), '[]'));
end;
$$;

create function cachelog_private.fetch_plan(p_block text,p_version integer,p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  person cachelog_private.members := cachelog_private.field_member('planter',p_crew);
  payload jsonb;
begin
  select p.file into payload from cachelog_private.visible_plans(person,p_block) v
    join cachelog_private.publications p using(block_id,version)
    where p.block_id = p_block and p.version = p_version;
  if not found then
    raise insufficient_privilege using message = 'Plan unavailable.';
  end if;
  return payload;
end;
$$;

create function cachelog_private.send_counts(p_block text,p_entries jsonb,p_crew uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  person cachelog_private.members := cachelog_private.field_member('planter',p_crew);
  n bigint;
  item jsonb;
  prior cachelog_private.counts;
  kind text;
  tree jsonb;
begin
  if (jsonb_typeof(p_entries) = 'array' and jsonb_array_length(p_entries) between 1 and 100
      and octet_length(p_entries::text) <= 1048576) is not true then
    raise invalid_parameter_value using message = 'Invalid entry batch.';
  end if;
  select last_cursor into n from cachelog_private.sync_blocks
    where block_id = p_block and company_id = person.company_id and crew_id = person.crew_id
    for update;
  if not found or not exists (select from cachelog_private.visible_plans(person,p_block)) then
    raise insufficient_privilege using message = 'Block unavailable.';
  end if;

  for item in select value from jsonb_array_elements(p_entries) loop
    kind := item->>'type';
    if (kind in ('bagup','plan-read','void') and item->'blockId' = to_jsonb(p_block)
        and jsonb_typeof(item->'id') = 'string' and char_length(btrim(item->>'id')) between 1 and 256
        and jsonb_typeof(item->'deviceId') = 'string' and btrim(item->>'deviceId') <> ''
        and jsonb_typeof(item->'author') = 'string' and btrim(item->>'author') <> ''
        and item->>'day' ~ '^\d{4}-\d{2}-\d{2}$'
        and item->>'createdAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$'
        and octet_length(item::text) <= 16384) is not true then
      raise invalid_parameter_value using message = 'Invalid crew entry.';
    end if;
    perform (item->>'day')::date, (item->>'createdAt')::timestamptz;
    if kind = 'void' then
      if (jsonb_typeof(item->'targetId') = 'string' and jsonb_typeof(item->'reason') = 'string'
          and btrim(item->>'reason') <> '' and not (item ? 'trees' or item ? 'planterId')
          and exists (select from cachelog_private.counts
            where block_id = p_block and entry_id = item->>'targetId' and sender = person.user_id
              and entry->>'type' = 'bagup' and entry->>'day' = item->>'day')) is not true then
        raise insufficient_privilege using message = 'Only your own bag-ups can be corrected.';
      end if;
    elsif item->>'planterId' is distinct from person.user_id::text then
      raise insufficient_privilege using message = 'Only your own entries can be sent.';
    elsif kind = 'plan-read' then
      if item ? 'trees' or not exists (select from cachelog_private.publications
          where block_id = p_block and to_jsonb(version) = item->'version'
            and published_at = item->>'publishedAt' and person.user_id = any(recipients)) then
        raise invalid_parameter_value using message = 'Unknown plan receipt.';
      end if;
    else
      if (jsonb_typeof(item->'cacheId') = 'string' and btrim(item->>'cacheId') <> ''
          and jsonb_typeof(item->'trees') = 'array' and jsonb_array_length(item->'trees') between 1 and 100) is not true then
        raise invalid_parameter_value using message = 'Invalid bag-up.';
      end if;
      for tree in select value from jsonb_array_elements(item->'trees') loop
        if (jsonb_typeof(tree->'species') = 'string' and tree->>'species' ~ '[^[:space:]]'
            and jsonb_typeof(tree->'count') = 'number' and tree->>'count' ~ '^[1-9][0-9]{0,8}$') is not true then
          raise invalid_parameter_value using message = 'Invalid tree count.';
        end if;
      end loop;
    end if;
    select * into prior from cachelog_private.counts
      where block_id = p_block and entry_id = item->>'id';
    if found then
      if prior.sender <> person.user_id or prior.entry <> item then
        raise unique_violation using message = 'A different entry already uses this ID.';
      end if;
    else
      n := n + 1;
      insert into cachelog_private.counts(block_id,seq,sender,entry_id,entry)
        values (p_block,n,person.user_id,item->>'id',item);
    end if;
  end loop;
  update cachelog_private.sync_blocks set last_cursor = n where block_id = p_block;
  return '{"ok":true}';
end;
$$;

create function cachelog_private.pull_counts(p_block text,p_after bigint,p_crew uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  boss cachelog_private.members := cachelog_private.field_member('crew-boss',p_crew);
begin
  if p_after is null or p_after < 0 then
    raise invalid_parameter_value using message = 'Invalid cursor.';
  end if;
  return (select jsonb_build_object('entries',coalesce(jsonb_agg(entry order by seq),'[]'),
                                    'cursor',coalesce(max(seq),p_after))
    from (
      select c.seq,c.entry from cachelog_private.sync_blocks b join cachelog_private.counts c using(block_id)
      where b.company_id = boss.company_id and b.crew_id = boss.crew_id
        and b.block_id = p_block and c.seq > p_after
      order by c.seq limit 100
    ) page);
end;
$$;

revoke all on function cachelog_private.field_member(text,uuid),
  cachelog_private.visible_plans(cachelog_private.members,text) from public, anon, authenticated;

create function public.publish_plan(p_file jsonb,p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.publish_plan(p_file,p_crew);

create function public.plan_inbox(p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.plan_inbox(p_crew);

create function public.fetch_plan(p_block text,p_version integer,p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.fetch_plan(p_block,p_version,p_crew);

create function public.send_counts(p_block text,p_entries jsonb,p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.send_counts(p_block,p_entries,p_crew);

create function public.pull_counts(p_block text,p_after bigint,p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.pull_counts(p_block,p_after,p_crew);

revoke all on function public.publish_plan(jsonb,uuid),
  cachelog_private.publish_plan(jsonb,uuid),
  public.plan_inbox(uuid),
  cachelog_private.plan_inbox(uuid),
  public.fetch_plan(text,integer,uuid),
  cachelog_private.fetch_plan(text,integer,uuid),
  public.send_counts(text,jsonb,uuid),
  cachelog_private.send_counts(text,jsonb,uuid),
  public.pull_counts(text,bigint,uuid),
  cachelog_private.pull_counts(text,bigint,uuid)
  from public, anon, authenticated;
grant execute on function public.publish_plan(jsonb,uuid),
  cachelog_private.publish_plan(jsonb,uuid),
  public.plan_inbox(uuid),
  cachelog_private.plan_inbox(uuid),
  public.fetch_plan(text,integer,uuid),
  cachelog_private.fetch_plan(text,integer,uuid),
  public.send_counts(text,jsonb,uuid),
  cachelog_private.send_counts(text,jsonb,uuid),
  public.pull_counts(text,bigint,uuid),
  cachelog_private.pull_counts(text,bigint,uuid)
  to authenticated;

notify pgrst, 'reload schema';
