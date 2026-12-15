-- Only public RPCs are exposed. Keep cachelog_private out of the Data API.
create schema cachelog_private;
revoke all on schema cachelog_private from public, anon, authenticated;

create table cachelog_private.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name))
);
create unique index company_names on cachelog_private.companies (lower(name));

create table cachelog_private.admins (
  company_id uuid references cachelog_private.companies on delete cascade,
  user_id uuid references auth.users on delete cascade,
  primary key (company_id, user_id)
);

create table cachelog_private.crews (
  company_id uuid references cachelog_private.companies on delete cascade,
  id uuid default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  primary key (company_id, id)
);
create unique index crew_names on cachelog_private.crews (company_id, lower(name));

create table cachelog_private.members (
  user_id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references cachelog_private.companies on delete cascade,
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  crew_id uuid,
  foreign key (company_id, crew_id) references cachelog_private.crews (company_id, id),
  check (status = 'approved' or crew_id is null)
);
create index members_by_company on cachelog_private.members (company_id);

alter table cachelog_private.companies enable row level security;
alter table cachelog_private.admins enable row level security;
alter table cachelog_private.crews enable row level security;
alter table cachelog_private.members enable row level security;
revoke all on all tables in schema cachelog_private from public, anon, authenticated;

create function cachelog_private.verified_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if not exists (
    select from auth.users where id = caller and email_confirmed_at is not null
    and nullif(email, '') is not null
  ) then
    raise insufficient_privilege using message = 'Sign in with a verified email.';
  end if;
  return caller;
end;
$$;

create function cachelog_private.require_admin(company uuid) returns void
language plpgsql stable set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
begin
  if not exists (
    select from cachelog_private.admins where user_id = caller and company_id = company
  ) then
    raise insufficient_privilege using message = 'Company administrator access required.';
  end if;
end;
$$;

create function cachelog_private.clean_name(input text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  cleaned text := regexp_replace(input, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if cleaned is null or char_length(cleaned) not between 1 and 80 or cleaned ~ '[[:cntrl:]]' then
    raise invalid_parameter_value using message = 'Enter a name of 1 to 80 characters on one line.';
  end if;
  return cleaned;
end;
$$;
revoke all on all functions in schema cachelog_private from public, anon, authenticated;

create function public.directory() returns jsonb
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
        'status', m.status, 'crewId', m.crew_id, 'crewName', t.name
      )
      from cachelog_private.members m
      join cachelog_private.companies c on c.id = m.company_id
      left join cachelog_private.crews t on (t.company_id, t.id) = (m.company_id, m.crew_id)
      where m.user_id = caller
    )
  );
end;
$$;

create function public.request_membership(p_company uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
begin
  if not exists (select from cachelog_private.companies where id = p_company) then
    raise invalid_parameter_value using message = 'Choose a company from the directory.';
  end if;
  -- Serialize competing applications on the applicant's primary key.
  insert into cachelog_private.members as m (user_id, company_id, name)
    values (caller, p_company, cachelog_private.clean_name(p_name))
    on conflict (user_id) do update
      set name = excluded.name, company_id = excluded.company_id, status = 'pending'
      where m.status = 'rejected';
  if not found then
    raise invalid_parameter_value using message = 'You already have an active membership or application.';
  end if;
  return '{"ok":true}';
end;
$$;

create function public.roster(p_company uuid) returns jsonb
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
        'id', m.user_id, 'name', m.name, 'email', u.email, 'status', m.status, 'crewId', m.crew_id
      ) order by m.name, m.user_id)
      from cachelog_private.members m join auth.users u on u.id = m.user_id
      where m.company_id = p_company
    ), '[]')
  );
end;
$$;

create function public.review_member(p_company uuid, p_user uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  if p_approve is null then
    raise invalid_parameter_value using message = 'Choose approve or reject.';
  end if;
  -- PostgreSQL rechecks the pending predicate after waiting on a concurrent review.
  update cachelog_private.members
  set status = case when p_approve then 'approved' else 'rejected' end
  where company_id = p_company and user_id = p_user and status = 'pending';
  if not found then
    raise invalid_parameter_value using message = 'No pending request. Refresh the roster.';
  end if;
  return '{"ok":true}';
end;
$$;

create function public.create_crew(p_company uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  insert into cachelog_private.crews (company_id, name)
  values (p_company, cachelog_private.clean_name(p_name));
  return '{"ok":true}';
exception when unique_violation then
  raise invalid_parameter_value using message = 'This company already has a crew with that name.';
end;
$$;

create function public.assign_crew(p_company uuid, p_user uuid, p_crew uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  if not exists (select from cachelog_private.crews where company_id = p_company and id = p_crew) then
    raise invalid_parameter_value using message = 'Choose a crew in this company.';
  end if;
  update cachelog_private.members set crew_id = p_crew
  where company_id = p_company and user_id = p_user and status = 'approved';
  if not found then
    raise invalid_parameter_value using message = 'Approve this member before assigning a crew.';
  end if;
  return '{"ok":true}';
end;
$$;

revoke all on function public.directory(), public.request_membership(uuid,text), public.roster(uuid),
  public.review_member(uuid,uuid,boolean), public.create_crew(uuid,text), public.assign_crew(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.directory(), public.request_membership(uuid,text), public.roster(uuid),
  public.review_member(uuid,uuid,boolean), public.create_crew(uuid,text), public.assign_crew(uuid,uuid,uuid)
  to authenticated;
