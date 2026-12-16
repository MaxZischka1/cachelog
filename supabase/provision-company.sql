-- Operator only. Fill in all four values in a private copy. Run the entire
-- statement once as the database owner. Never ship this script in the app.
do $provision$
declare
  admin_id constant uuid := null;
  admin_email constant text := '';
  company_name constant text := '';
  crew_name constant text := '';
  new_company uuid;
begin
  if admin_id is null or coalesce(btrim(admin_email), '') = ''
     or coalesce(company_name, '') !~ '[^[:space:]]'
     or coalesce(crew_name, '') !~ '[^[:space:]]' then
    raise exception 'Supply the administrator UUID, confirmed email, company and first crew.';
  end if;

  -- Hold the verified identity stable until the admin grant commits.
  perform 1 from auth.users u
    where u.id = admin_id and lower(u.email) = lower(btrim(admin_email))
      and u.email_confirmed_at is not null
    for share;
  if not found then
    raise exception 'Check the administrator UUID and confirmed email.';
  end if;

  -- The unique lower(name) index rejects existing companies, even if two
  -- operators submit at once. Never grant rights on a conflicting record.
  insert into cachelog_private.companies (name)
    values (btrim(regexp_replace(company_name, '[[:space:]]+', ' ', 'g')))
    returning id into new_company;
  insert into cachelog_private.admins (company_id, user_id)
    values (new_company, admin_id);
  insert into cachelog_private.crews (company_id, name)
    values (new_company, btrim(regexp_replace(crew_name, '[[:space:]]+', ' ', 'g')));
end;
$provision$;
