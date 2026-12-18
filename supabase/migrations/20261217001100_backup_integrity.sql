-- Cover the composite crew foreign key for crew changes and cascading deletes.
create index phone_backups_by_crew on cachelog_private.phone_backups (company_id, crew_id);

-- Inspect only incoming copies. Leave retention to the existing save procedure.
create function cachelog_private.validate_backup_blocks() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.file->'blocks') is distinct from 'array' then
    raise invalid_parameter_value using message = 'Invalid backup blocks.';
  end if;
  if exists (select from jsonb_array_elements(new.file->'blocks') b
      where jsonb_typeof(b->'log') is distinct from 'array'
         or jsonb_typeof(b->'versions') is distinct from 'array'
         or jsonb_typeof(b->'blockId') is distinct from 'string'
         or btrim(b->>'blockId') = ''
         or (b->'block'->'id') is distinct from (b->'blockId')) then
    raise invalid_parameter_value using message = 'Invalid or oversized backup.';
  end if;
  return new;
end;
$$;
revoke all on function cachelog_private.validate_backup_blocks() from public, anon, authenticated;
create trigger validate_backup_blocks before insert or update of file on cachelog_private.phone_backups
  for each row execute function cachelog_private.validate_backup_blocks();
