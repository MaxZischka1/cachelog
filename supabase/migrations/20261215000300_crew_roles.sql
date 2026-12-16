-- Existing assignments keep planter privileges until a company admin promotes them.
alter table cachelog_private.members
  add column role text not null default 'planter'
    check (role in ('planter', 'crew-boss')),
  add constraint boss_requires_assignment
    check (role <> 'crew-boss' or (status = 'approved' and crew_id is not null));

create or replace function cachelog_private.directory() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
begin
  return jsonb_build_object(
    'companies', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name) from cachelog_private.companies c), '[]'),
    'adminCompanies', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name) from cachelog_private.companies c
      join cachelog_private.admins a on a.company_id = c.id where a.user_id = caller
    ), '[]'),
    'membership', (
      select jsonb_build_object(
        'companyId', m.company_id, 'companyName', c.name, 'name', m.name,
        'role', m.role, 'status', m.status, 'crewId', m.crew_id, 'crewName', t.name
      )
      from cachelog_private.members m
      join cachelog_private.companies c on c.id = m.company_id
      left join cachelog_private.crews t on (t.company_id, t.id) = (m.company_id, m.crew_id)
      where m.user_id = caller
    )
  );
end;
$$;
create or replace function cachelog_private.roster(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  return jsonb_build_object(
    'crews', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name)
      from cachelog_private.crews where company_id = p_company
    ), '[]'),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'name', m.name, 'email', u.email, 'role', m.role, 'status', m.status, 'crewId', m.crew_id
      ) order by m.name, m.user_id)
      from cachelog_private.members m join auth.users u on u.id = m.user_id
      where m.company_id = p_company
    ), '[]')
  );
end;
$$;

create function cachelog_private.set_member_role(p_company uuid, p_user uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  if p_role is null or p_role not in ('planter', 'crew-boss') then
    raise invalid_parameter_value using message = 'Choose planter or crew boss.';
  end if;
  update cachelog_private.members set role = p_role
  where company_id = p_company and user_id = p_user and status = 'approved' and crew_id is not null;
  if not found then
    raise invalid_parameter_value using message = 'Assign the member to a crew first.';
  end if;
  return '{"ok":true}';
end;
$$;

create function cachelog_private.unassign_member(p_company uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  update cachelog_private.members set crew_id = null, role = 'planter'
  where company_id = p_company and user_id = p_user and status = 'approved' and crew_id is not null;
  if not found then
    raise invalid_parameter_value using message = 'No current assignment. Refresh the roster.';
  end if;
  return '{"ok":true}';
end;
$$;

-- Caller identity and both scope IDs come from the database. Never take a target
-- company, crew or boss ID from the client in either crew operation.
create function cachelog_private.my_crew() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
  boss cachelog_private.members;
begin
  select * into boss from cachelog_private.members
  where user_id = caller and role = 'crew-boss' and status = 'approved' and crew_id is not null;
  if not found then
    raise insufficient_privilege using message = 'Current crew boss assignment required.';
  end if;
  return jsonb_build_object('members', coalesce((
    select jsonb_agg(jsonb_build_object('id', user_id, 'name', name) order by name, user_id)
    from cachelog_private.members
    where company_id = boss.company_id and crew_id = boss.crew_id
      and status = 'approved' and role = 'planter'
  ), '[]'));
end;
$$;

create function cachelog_private.add_crew_member(p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
  boss cachelog_private.members;
begin
  -- Serialize against concurrent reassignment, demotion or unassignment of this boss.
  select * into boss from cachelog_private.members
  where user_id = caller and role = 'crew-boss' and status = 'approved' and crew_id is not null
  for share;
  if not found then
    raise insufficient_privilege using message = 'Current crew boss assignment required.';
  end if;
  -- Fail closed on ambiguous matches. No prefix matching or account lookup result.
  with matches as (
    select u.id from auth.users u
    where lower(u.email) = lower(btrim(p_email)) and u.email_confirmed_at is not null
      and nullif(btrim(p_email), '') is not null
    limit 2
  )
  update cachelog_private.members m set crew_id = boss.crew_id
  where m.company_id = boss.company_id and m.status = 'approved'
    and m.crew_id is null and m.role = 'planter'
    and (select count(*) from matches) = 1 and m.user_id in (select id from matches);
  return '{"ok":true}';
end;
$$;

create function public.set_member_role(p_company uuid, p_user uuid, p_role text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.set_member_role(p_company, p_user, p_role);

create function public.unassign_member(p_company uuid, p_user uuid) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.unassign_member(p_company, p_user);

create function public.my_crew() returns jsonb
language sql stable security invoker set search_path = ''
return cachelog_private.my_crew();

create function public.add_crew_member(p_email text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.add_crew_member(p_email);

revoke all on function
  cachelog_private.set_member_role(uuid,uuid,text), cachelog_private.unassign_member(uuid,uuid),
  cachelog_private.my_crew(), cachelog_private.add_crew_member(text),
  public.set_member_role(uuid,uuid,text), public.unassign_member(uuid,uuid),
  public.my_crew(), public.add_crew_member(text)
  from public, anon, authenticated;
grant execute on function
  cachelog_private.set_member_role(uuid,uuid,text), cachelog_private.unassign_member(uuid,uuid),
  cachelog_private.my_crew(), cachelog_private.add_crew_member(text),
  public.set_member_role(uuid,uuid,text), public.unassign_member(uuid,uuid),
  public.my_crew(), public.add_crew_member(text)
  to authenticated;

notify pgrst, 'reload schema';
