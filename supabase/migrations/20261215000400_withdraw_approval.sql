-- Offboarding differs from moving a planter to the available pool.
-- Keep the request record. A new application requires fresh review.
create function cachelog_private.withdraw_approval(p_company uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform cachelog_private.require_admin(p_company);
  update cachelog_private.members
    set status = 'rejected', crew_id = null, role = 'planter'
    where company_id = p_company and user_id = p_user and status = 'approved';
  if not found then
    raise invalid_parameter_value using message = 'No approved membership. Refresh the roster.';
  end if;
  return '{"ok":true}';
end;
$$;
create function public.withdraw_approval(p_company uuid, p_user uuid) returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.withdraw_approval(p_company, p_user);
revoke all on function cachelog_private.withdraw_approval(uuid,uuid), public.withdraw_approval(uuid,uuid)
  from public, anon, authenticated;
grant execute on function cachelog_private.withdraw_approval(uuid,uuid), public.withdraw_approval(uuid,uuid)
  to authenticated;
notify pgrst, 'reload schema';
