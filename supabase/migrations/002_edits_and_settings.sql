-- 002_edits_and_settings.sql
-- Adds RPCs for editing lost/found posts and managing categories, desks, and settings.
-- Same role checks (need(1..3)) and audit logging (log_it) as 001_init.sql.

create or replace function update_lost_post(p_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(1);
  if (p->>'lost_date')::date > current_date then
    raise exception 'date is in the future';
  end if;
  update lost_posts set
    item_name = trim(p->>'item_name'),
    category_id = (p->>'category_id')::int,
    brand = coalesce(p->>'brand',''),
    colour = coalesce(p->>'colour',''),
    description = coalesce(p->>'description',''),
    place = p->>'place',
    lost_date = (p->>'lost_date')::date
  where id = p_id
    and owner_id = auth.uid()
    and status in ('open','expired');
  if not found then
    raise exception 'post not available';
  end if;
  update lost_secrets
    set hidden_detail = coalesce(p->>'hidden_detail','')
    where lost_post_id = p_id;
  perform refresh_matches(p_id, null);
  perform log_it('lost_updated', p_id::text);
end $$;

create or replace function update_found_item(p_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(2);
  if (p->>'found_date')::date > current_date then
    raise exception 'date is in the future';
  end if;
  update found_items set
    item_name = trim(p->>'item_name'),
    category_id = (p->>'category_id')::int,
    brand = coalesce(p->>'brand',''),
    colour = coalesce(p->>'colour',''),
    description = coalesce(p->>'description',''),
    place = p->>'place',
    found_date = (p->>'found_date')::date
  where id = p_id
    and status in ('open','pending','expired');
  if not found then
    raise exception 'item not available';
  end if;
  update found_private set
    hidden_detail = coalesce(p->>'hidden_detail', hidden_detail),
    shelf = coalesce(p->>'shelf', shelf)
  where found_item_id = p_id;
  perform refresh_matches(null, p_id);
  perform log_it('found_updated', p_id::text);
end $$;

create or replace function upsert_category(
  p_id int,
  p_name text,
  p_show_photo boolean,
  p_active boolean
) returns int
language plpgsql security definer set search_path = public as $$
declare v_id int;
begin
  perform need(3);
  if length(trim(coalesce(p_name,''))) < 2 then
    raise exception 'category name required';
  end if;
  if p_id is null then
    insert into categories(name, show_photo, active)
    values (trim(p_name), coalesce(p_show_photo, true), coalesce(p_active, true))
    returning id into v_id;
    perform log_it('category_created', v_id::text, trim(p_name));
  else
    update categories set
      name = trim(p_name),
      show_photo = coalesce(p_show_photo, show_photo),
      active = coalesce(p_active, active)
    where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'category not found'; end if;
    perform log_it('category_updated', v_id::text, trim(p_name));
  end if;
  return v_id;
end $$;

create or replace function upsert_desk(
  p_id int,
  p_name text,
  p_location text,
  p_active boolean
) returns int
language plpgsql security definer set search_path = public as $$
declare v_id int;
begin
  perform need(3);
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_location,''))) < 2 then
    raise exception 'desk name and location required';
  end if;
  if p_id is null then
    insert into desks(name, location, active)
    values (trim(p_name), trim(p_location), coalesce(p_active, true))
    returning id into v_id;
    perform log_it('desk_created', v_id::text, trim(p_name));
  else
    update desks set
      name = trim(p_name),
      location = trim(p_location),
      active = coalesce(p_active, active)
    where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'desk not found'; end if;
    perform log_it('desk_updated', v_id::text, trim(p_name));
  end if;
  return v_id;
end $$;

create or replace function update_setting(p_key text, p_value text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(3);
  if length(trim(coalesce(p_key,''))) = 0 or length(trim(coalesce(p_value,''))) = 0 then
    raise exception 'key and value required';
  end if;
  insert into settings(key, value) values (trim(p_key), trim(p_value))
  on conflict (key) do update set value = excluded.value;
  perform log_it('setting_updated', trim(p_key), trim(p_value));
end $$;

revoke execute on function update_lost_post(uuid, jsonb),
  update_found_item(uuid, jsonb),
  upsert_category(int, text, boolean, boolean),
  upsert_desk(int, text, text, boolean),
  update_setting(text, text) from public, anon, authenticated;

grant execute on function update_lost_post(uuid, jsonb),
  update_found_item(uuid, jsonb),
  upsert_category(int, text, boolean, boolean),
  upsert_desk(int, text, text, boolean),
  update_setting(text, text) to authenticated;
