-- An invitation records a company administrator's approval for exactly one
-- crew. Only the person who verifies the addressed inbox can take that place.
create table cachelog_private.crew_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  crew_id uuid not null,
  issued_by uuid not null,
  email text not null,
  expires_at timestamptz not null,
  unique (company_id, email),
  foreign key (company_id, crew_id) references cachelog_private.crews on delete cascade,
  foreign key (company_id, issued_by) references cachelog_private.admins on delete cascade
);
create index invites_by_recipient on cachelog_private.crew_invitations (email, expires_at);
create index invites_by_crew on cachelog_private.crew_invitations (company_id, crew_id);
create index invites_by_issuer on cachelog_private.crew_invitations (company_id, issued_by);
alter table cachelog_private.crew_invitations enable row level security;
revoke all on cachelog_private.crew_invitations from public, anon, authenticated;

-- Clear offers to a former verified address so they cannot survive account
-- deletion or transfer to a new inbox owner.
create function cachelog_private.clear_inbox_offers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is not null then
    delete from cachelog_private.crew_invitations where email = lower(btrim(old.email));
  end if;
  return null;
end;
$$;
create trigger clear_deleted_inbox after delete on auth.users
  for each row execute function cachelog_private.clear_inbox_offers();
create trigger clear_changed_inbox after update of email on auth.users
  for each row when (lower(old.email) is distinct from lower(new.email))
  execute function cachelog_private.clear_inbox_offers();

-- Approval withdrawal and ordinary roster assignments invalidate outstanding
-- offers too. A prior invite must never undo later offboarding.
create function cachelog_private.clear_roster_offers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from cachelog_private.crew_invitations
    where company_id = new.company_id
      and email = (select lower(btrim(email)) from auth.users where id = new.user_id);
  return null;
end;
$$;
create trigger clear_assigned_offers after insert on cachelog_private.members
  for each row when (new.crew_id is not null)
  execute function cachelog_private.clear_roster_offers();
create trigger clear_roster_offers after update of crew_id, status on cachelog_private.members
  for each row when (new.crew_id is not null or new.status = 'rejected' or old.crew_id is not null)
  execute function cachelog_private.clear_roster_offers();
revoke all on function cachelog_private.clear_roster_offers(), cachelog_private.clear_inbox_offers()
  from public, anon, authenticated;

create function cachelog_private.invite_planter(p_company uuid, p_crew uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target text := lower(btrim(p_email));
  offer cachelog_private.crew_invitations;
begin
  perform cachelog_private.require_admin(p_company);
  if target is null or length(target) > 254 or target !~ '^[^@[:space:][:cntrl:]]+@[^@[:space:][:cntrl:]]+[.][^@[:space:][:cntrl:]]+$' then
    raise invalid_parameter_value using message = 'Enter a valid email.';
  end if;
  if not exists (select from cachelog_private.crews where company_id = p_company and id = p_crew) then
    raise invalid_parameter_value using message = 'Select a crew in your company.';
  end if;
  delete from cachelog_private.crew_invitations where company_id = p_company and expires_at <= now();
  insert into cachelog_private.crew_invitations(company_id, crew_id, issued_by, email, expires_at)
  values (p_company, p_crew, auth.uid(), target, now() + interval '7 days')
  on conflict (company_id, email) do update set id = excluded.id, issued_by = excluded.issued_by,
    crew_id = excluded.crew_id, expires_at = excluded.expires_at
  returning * into offer;
  return jsonb_build_object('id', offer.id, 'expiresAt', offer.expires_at);
end;
$$;

create function cachelog_private.crew_invitations(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  return jsonb_build_object('invitations', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'crewId', t.id,
      'crewName', t.name, 'expiresAt', i.expires_at) order by i.email)
    from cachelog_private.crew_invitations i
    join cachelog_private.crews t on (t.company_id,t.id) = (i.company_id,i.crew_id)
    where i.company_id = p_company and i.expires_at > now()
  ), '[]'));
end;
$$;

create function cachelog_private.my_invitations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
begin
  return jsonb_build_object('invitations', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'companyId', c.id, 'companyName', c.name,
      'crewId', t.id, 'crewName', t.name, 'expiresAt', i.expires_at) order by c.name)
    from cachelog_private.crew_invitations i
    join cachelog_private.crews t on (t.company_id,t.id) = (i.company_id,i.crew_id)
    join cachelog_private.companies c on c.id = i.company_id
    where i.email = (select lower(btrim(email)) from auth.users where id = caller)
      and i.expires_at > now()
      and not exists (select from cachelog_private.members m where m.user_id = caller
        and m.status <> 'rejected' and (m.company_id <> i.company_id or m.crew_id is not null))
  ), '[]'));
end;
$$;

create function cachelog_private.cancel_invitation(p_invitation uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
begin
  delete from cachelog_private.crew_invitations i using cachelog_private.admins a
    where i.id = p_invitation and a.company_id = i.company_id and a.user_id = caller;
  if not found then raise insufficient_privilege using message = 'Invitation unavailable.'; end if;
  return '{"ok":true}';
end;
$$;

create function cachelog_private.accept_invitation(p_invitation uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
  target text;
  offer cachelog_private.crew_invitations;
begin
  select lower(btrim(email)) into target from auth.users
    where id = caller and email_confirmed_at is not null for update;
  perform from cachelog_private.members where user_id = caller for update;
  delete from cachelog_private.crew_invitations where id = p_invitation
    and email = target and expires_at > clock_timestamp() returning * into offer;
  if not found then raise insufficient_privilege using message = 'Invitation unavailable.'; end if;
  insert into cachelog_private.members as m (user_id, company_id, name, status, crew_id, role)
  values (caller, offer.company_id, cachelog_private.clean_name(p_name), 'approved', offer.crew_id, 'planter')
  on conflict (user_id) do update set company_id = excluded.company_id, name = excluded.name,
    status = excluded.status, crew_id = excluded.crew_id, role = excluded.role
  where m.crew_id is null and (m.company_id = excluded.company_id or m.status = 'rejected');
  if not found then raise insufficient_privilege using message = 'Existing membership prevents acceptance.'; end if;
  return '{"ok":true}';
end;
$$;

create function public.invite_planter(p_company uuid, p_crew uuid, p_email text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.invite_planter(p_company, p_crew, p_email);
revoke all on function public.invite_planter(uuid,uuid,text), cachelog_private.invite_planter(uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.invite_planter(uuid,uuid,text), cachelog_private.invite_planter(uuid,uuid,text)
  to authenticated;

create function public.crew_invitations(p_company uuid) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.crew_invitations(p_company);
revoke all on function public.crew_invitations(uuid), cachelog_private.crew_invitations(uuid)
  from public, anon, authenticated;
grant execute on function public.crew_invitations(uuid), cachelog_private.crew_invitations(uuid)
  to authenticated;

create function public.my_invitations() returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.my_invitations();
revoke all on function public.my_invitations(), cachelog_private.my_invitations()
  from public, anon, authenticated;
grant execute on function public.my_invitations(), cachelog_private.my_invitations()
  to authenticated;

create function public.cancel_invitation(p_invitation uuid) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.cancel_invitation(p_invitation);
revoke all on function public.cancel_invitation(uuid), cachelog_private.cancel_invitation(uuid)
  from public, anon, authenticated;
grant execute on function public.cancel_invitation(uuid), cachelog_private.cancel_invitation(uuid)
  to authenticated;

create function public.accept_invitation(p_invitation uuid, p_name text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.accept_invitation(p_invitation, p_name);
revoke all on function public.accept_invitation(uuid,text), cachelog_private.accept_invitation(uuid,text)
  from public, anon, authenticated;
grant execute on function public.accept_invitation(uuid,text), cachelog_private.accept_invitation(uuid,text)
  to authenticated;
notify pgrst, 'reload schema';
