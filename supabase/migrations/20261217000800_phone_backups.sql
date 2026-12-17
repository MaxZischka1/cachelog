-- Online copy of a crew boss phone: blocks, plan versions, draft and the full tally log.
-- A boss phone holds the only copy of the boss's own entries (bag-ups logged for planters,
-- corrections, pins). Losing that phone must not lose the season's payroll counts.
--
-- One row per account, crew and phone. A replacement phone has its own ID, so its first
-- (empty) backup never overwrites the copy from the phone that was lost. Only the owner can
-- read a copy, and only while they are still a crew boss on that crew.
create table cachelog_private.phone_backups (
  user_id uuid not null references auth.users on delete cascade,
  company_id uuid not null,
  crew_id uuid not null,
  device_id text not null check (char_length(device_id) between 1 and 256),
  device_name text not null check (char_length(device_name) <= 120),
  saved_at timestamptz not null default now(),
  exported_at text not null,
  blocks integer not null check (blocks >= 0),
  entries integer not null check (entries >= 0),
  bytes integer not null check (bytes > 0),
  file jsonb not null,
  primary key (user_id, crew_id, device_id),
  foreign key (company_id, crew_id) references cachelog_private.crews (company_id, id) on delete cascade
);
alter table cachelog_private.phone_backups enable row level security;
revoke all on cachelog_private.phone_backups from public, anon, authenticated;

create function cachelog_private.save_phone_backup(p_file jsonb, p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  boss cachelog_private.members := cachelog_private.field_member('crew-boss', p_crew);
  origin jsonb := p_file->'from';
  size integer := octet_length(p_file::text);
  n_blocks integer;
  n_entries integer;
  saved timestamptz;
begin
  if (size <= 10485760 and p_file->>'format' = 'cachelog-backup' and p_file->'formatVersion' = '1'::jsonb
      and jsonb_typeof(p_file->'exportedAt') = 'string' and p_file->>'exportedAt' ~ '^\d{4}-\d{2}-\d{2}T'
      and jsonb_typeof(origin) = 'object' and origin->>'role' = 'crew-boss'
      and origin->>'accountId' = boss.user_id::text
      and jsonb_typeof(origin->'deviceId') = 'string' and char_length(btrim(origin->>'deviceId')) between 1 and 256
      and jsonb_typeof(origin->'userName') = 'string'
      and jsonb_typeof(p_file->'blocks') = 'array' and jsonb_array_length(p_file->'blocks') <= 1000) is not true then
    raise invalid_parameter_value using message = 'Invalid or oversized backup.';
  end if;
  if exists (select from jsonb_array_elements(p_file->'blocks') b
      where jsonb_typeof(b->'log') <> 'array' or jsonb_typeof(b->'versions') <> 'array') then
    raise invalid_parameter_value using message = 'Invalid or oversized backup.';
  end if;
  n_blocks := jsonb_array_length(p_file->'blocks');
  select coalesce(sum(jsonb_array_length(b->'log')), 0) into n_entries
    from jsonb_array_elements(p_file->'blocks') b;

  insert into cachelog_private.phone_backups as saved_copy
      (user_id, company_id, crew_id, device_id, device_name, exported_at, blocks, entries, bytes, file)
    values (boss.user_id, boss.company_id, boss.crew_id, origin->>'deviceId', left(origin->>'userName', 120),
      p_file->>'exportedAt', n_blocks, n_entries, size, p_file)
    on conflict (user_id, crew_id, device_id) do update set
      device_name = excluded.device_name, saved_at = now(), exported_at = excluded.exported_at,
      blocks = excluded.blocks, entries = excluded.entries, bytes = excluded.bytes, file = excluded.file
    returning saved_copy.saved_at into saved;

  -- Keep the five most recent phones for this boss and crew.
  delete from cachelog_private.phone_backups old
    where old.user_id = boss.user_id and old.crew_id = boss.crew_id
      and old.device_id not in (
        select keep.device_id from cachelog_private.phone_backups keep
        where keep.user_id = boss.user_id and keep.crew_id = boss.crew_id
        order by keep.saved_at desc, keep.device_id limit 5);
  return jsonb_build_object('ok', true, 'savedAt', saved);
end;
$$;

create function cachelog_private.list_phone_backups(p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  boss cachelog_private.members := cachelog_private.field_member('crew-boss', p_crew);
begin
  return jsonb_build_object('backups', coalesce((
    select jsonb_agg(jsonb_build_object('deviceId', device_id, 'deviceName', device_name,
      'savedAt', saved_at, 'exportedAt', exported_at, 'blocks', blocks, 'entries', entries, 'bytes', bytes)
      order by saved_at desc, device_id)
    from cachelog_private.phone_backups
    where user_id = boss.user_id and company_id = boss.company_id and crew_id = boss.crew_id
  ), '[]'));
end;
$$;

create function cachelog_private.fetch_phone_backup(p_device text, p_crew uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  boss cachelog_private.members := cachelog_private.field_member('crew-boss', p_crew);
  payload jsonb;
begin
  select file into payload from cachelog_private.phone_backups
    where user_id = boss.user_id and company_id = boss.company_id and crew_id = boss.crew_id
      and device_id = p_device;
  if not found then
    raise insufficient_privilege using message = 'Backup unavailable.';
  end if;
  return payload;
end;
$$;

create function public.save_phone_backup(p_file jsonb, p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.save_phone_backup(p_file, p_crew);

create function public.list_phone_backups(p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.list_phone_backups(p_crew);

create function public.fetch_phone_backup(p_device text, p_crew uuid default null) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.fetch_phone_backup(p_device, p_crew);

revoke all on function public.save_phone_backup(jsonb, uuid),
  cachelog_private.save_phone_backup(jsonb, uuid),
  public.list_phone_backups(uuid),
  cachelog_private.list_phone_backups(uuid),
  public.fetch_phone_backup(text, uuid),
  cachelog_private.fetch_phone_backup(text, uuid)
  from public, anon, authenticated;
grant execute on function public.save_phone_backup(jsonb, uuid),
  cachelog_private.save_phone_backup(jsonb, uuid),
  public.list_phone_backups(uuid),
  cachelog_private.list_phone_backups(uuid),
  public.fetch_phone_backup(text, uuid),
  cachelog_private.fetch_phone_backup(text, uuid)
  to authenticated;

notify pgrst, 'reload schema';
