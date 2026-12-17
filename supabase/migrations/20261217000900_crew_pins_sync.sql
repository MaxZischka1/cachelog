-- Crew pins and piece status now reach the crew boss online, the same way bag-ups do.
-- Before this change a planter's "Cache low" or "Hazard" pin, its resolution and a piece marked
-- Planting or Done only travelled by radio or a shared log file, so a boss relying on the
-- network never saw them. send_counts now also accepts a planter's own 'pin', 'pin-resolved' and
-- 'piece-status' entries, and a void of the planter's own pin, resolution or piece status
-- (deleting a pin or reopening it). pull_counts is unchanged: it returns whatever was stored.
-- Identity, crew, block access, batch limits and the duplicate-ID rule are unchanged.
create or replace function cachelog_private.send_counts(p_block text,p_entries jsonb,p_crew uuid default null)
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
  if not found or not exists (select from cachelog_private.publications
      where block_id = p_block and person.user_id = any(recipients)) then
    raise insufficient_privilege using message = 'Block unavailable.';
  end if;

  for item in select value from jsonb_array_elements(p_entries) loop
    kind := item->>'type';
    if (kind in ('bagup','plan-read','void','pin','pin-resolved','piece-status') and item->'blockId' = to_jsonb(p_block)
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
              and ((entry->>'type' = 'bagup' and entry->>'day' = item->>'day')
                -- A pin can be deleted or reopened on a later day than it was dropped.
                or entry->>'type' in ('pin','pin-resolved','piece-status')))) is not true then
        raise insufficient_privilege using message = 'Only your own bag-ups and pins can be corrected.';
      end if;
    elsif item->>'planterId' is distinct from person.user_id::text then
      raise insufficient_privilege using message = 'Only your own entries can be sent.';
    elsif kind = 'plan-read' then
      if item ? 'trees' or not exists (select from cachelog_private.publications
          where block_id = p_block and to_jsonb(version) = item->'version'
            and published_at = item->>'publishedAt' and person.user_id = any(recipients)) then
        raise invalid_parameter_value using message = 'Unknown plan receipt.';
      end if;
    elsif kind = 'pin' then
      if (not item ? 'trees'
          and item->>'kind' in ('hazard','cache-low','need-trees','unplantable','access','done','question','note')
          and jsonb_typeof(item->'position') = 'array' and jsonb_array_length(item->'position') = 2
          and case when jsonb_typeof(item->'position'->0) = 'number' and jsonb_typeof(item->'position'->1) = 'number'
            then abs((item->'position'->>0)::float8) <= 180 and abs((item->'position'->>1)::float8) <= 90 end
          and (not item ? 'note' or jsonb_typeof(item->'note') = 'string')
          and (not item ? 'cacheId' or (jsonb_typeof(item->'cacheId') = 'string' and btrim(item->>'cacheId') <> ''))
          and (not item ? 'pieceId' or (jsonb_typeof(item->'pieceId') = 'string' and btrim(item->>'pieceId') <> ''))) is not true then
        raise invalid_parameter_value using message = 'Invalid pin.';
      end if;
    elsif kind = 'pin-resolved' then
      if (not item ? 'trees'
          and jsonb_typeof(item->'pinId') = 'string' and btrim(item->>'pinId') <> ''
          and (not item ? 'note' or jsonb_typeof(item->'note') = 'string')) is not true then
        raise invalid_parameter_value using message = 'Invalid pin update.';
      end if;
    elsif kind = 'piece-status' then
      if (not item ? 'trees'
          and jsonb_typeof(item->'pieceId') = 'string' and btrim(item->>'pieceId') <> ''
          and item->>'status' in ('not-started','in-progress','complete')) is not true then
        raise invalid_parameter_value using message = 'Invalid piece status.';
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
