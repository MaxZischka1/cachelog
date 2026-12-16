-- Keep elevated code off the Data API. ALTER preserves each operation's existing
-- authenticated-only execute grant and its verified user and company checks.
alter function public.directory() set schema cachelog_private;
alter function public.roster(uuid) set schema cachelog_private;
alter function public.request_membership(uuid,text) set schema cachelog_private;
alter function public.review_member(uuid,uuid,boolean) set schema cachelog_private;
alter function public.create_crew(uuid,text) set schema cachelog_private;
alter function public.assign_crew(uuid,uuid,uuid) set schema cachelog_private;

-- SQL-standard bodies bind names at creation. Callers need no schema usage
-- or table privileges in cachelog_private, and execute as themselves here.
create function public.directory() returns jsonb
language sql stable security invoker set search_path = ''
return cachelog_private.directory();

create function public.roster(p_company uuid) returns jsonb
language sql stable security invoker set search_path = ''
return cachelog_private.roster(p_company);

create function public.request_membership(p_company uuid, p_name text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.request_membership(p_company, p_name);

create function public.review_member(p_company uuid, p_user uuid, p_approve boolean) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.review_member(p_company, p_user, p_approve);

create function public.create_crew(p_company uuid, p_name text) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.create_crew(p_company, p_name);

create function public.assign_crew(p_company uuid, p_user uuid, p_crew uuid) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.assign_crew(p_company, p_user, p_crew);

revoke all on function public.directory(), public.request_membership(uuid,text), public.roster(uuid),
  public.review_member(uuid,uuid,boolean), public.create_crew(uuid,text), public.assign_crew(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.directory(), public.request_membership(uuid,text), public.roster(uuid),
  public.review_member(uuid,uuid,boolean), public.create_crew(uuid,text), public.assign_crew(uuid,uuid,uuid)
  to authenticated;

create index admins_by_user on cachelog_private.admins (user_id);
-- The leading company column also covers the existing roster lookup.
create index members_by_company_crew on cachelog_private.members (company_id, crew_id);
drop index cachelog_private.members_by_company;
notify pgrst, 'reload schema';
