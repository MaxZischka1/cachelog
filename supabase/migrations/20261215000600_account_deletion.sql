-- No target ID is accepted. Caller identity and proof of recent verification
-- come only from Supabase Auth and its signed, server-issued claims.
create function cachelog_private.delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := cachelog_private.verified_user();
  claims jsonb := auth.jwt();
  proof jsonb := claims->'amr';
  checked_at timestamptz := clock_timestamp();
  retry constant jsonb := '{"deleted":false,"reason":"reauthenticate"}';
begin
  -- Lock the identity before checking admin coverage. This also serializes
  -- new grants to this user via the admins.user_id foreign key.
  perform from auth.users where id = caller and email_confirmed_at is not null
    and lower(email) = lower(claims->>'email') for update;
  if not found then return retry; end if;

  -- An unexpired access token can outlive its session. A refresh cannot
  -- substitute for a new email sign-in. Reject stale or missing evidence.
  if (claims->>'session_id') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then
    return retry;
  end if;
  perform from auth.sessions s
    where s.id = (claims->>'session_id')::uuid and s.user_id = caller
      and s.created_at between checked_at - interval '5 minutes' and checked_at
      and (s.not_after is null or s.not_after > checked_at)
    for update;
  if not found then return retry; end if;
  if jsonb_typeof(proof) is distinct from 'array' then return retry; end if;
  if not exists (
    select from jsonb_array_elements(proof) as amr
    where amr->>'method' = 'otp'
      and (case when (amr->>'timestamp') ~ '^[0-9]{1,12}$'
                then (amr->>'timestamp')::bigint end) between floor(extract(epoch from checked_at)) - 300
        and floor(extract(epoch from checked_at))
  ) then return retry; end if;

  -- Lock all co-admin rows in stable order before counting. Concurrent
  -- deletions cannot both rely on the other admin remaining in place.
  perform from cachelog_private.admins a
    where a.company_id in (select company_id from cachelog_private.admins where user_id = caller)
    order by a.company_id, a.user_id for update;
  if exists (
    select from cachelog_private.admins mine
    where mine.user_id = caller and not exists (
      select from cachelog_private.admins other join auth.users u on u.id = other.user_id
      where other.company_id = mine.company_id and other.user_id <> caller
        and u.email_confirmed_at is not null and nullif(u.email,'') is not null
    )
  ) then
    return '{"deleted":false,"reason":"last_admin"}';
  end if;

  -- Publication holds a shared membership lock while checking recipients.
  -- Wait for any such transaction before removing this delivery address.
  perform from cachelog_private.members where user_id = caller for update;
  update cachelog_private.publications
    set recipients = array_remove(recipients, caller)
    where caller = any(recipients);
  -- Shared plan snapshots and accounting events stay in company history.
  -- Auth sessions, identities, memberships and admin grants cascade.
  delete from auth.users where id = caller;
  if not found then raise exception 'Account deletion failed.'; end if;
  return '{"deleted":true}';
end;
$$;

create function public.delete_my_account() returns jsonb
language sql security invoker set search_path = ''
return cachelog_private.delete_my_account();

revoke all on function public.delete_my_account(), cachelog_private.delete_my_account()
  from public, anon, authenticated;
grant execute on function public.delete_my_account(), cachelog_private.delete_my_account()
  to authenticated;
notify pgrst, 'reload schema';
