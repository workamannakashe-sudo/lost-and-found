-- 006_hardening.sql
-- Production-safe hardening migration (Phases 1-3).
-- Do NOT modify applied migrations 001-005.
--
-- PREFLIGHT (run read-only queries in the Supabase SQL Editor BEFORE applying):
--   See the Phase 2 preflight section below before enabling any length/format constraints.

-- =====================================================================
-- PHASE 1: set_item_embedding() access & vector validation
-- =====================================================================
create or replace function public.set_item_embedding(
  p_kind text,
  p_id uuid,
  p_embedding float4[]
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_val float4;
  v_norm_sq float8 := 0;
  v_vec extensions.vector(512);
begin
  perform need(1);

  -- Reject NULL, empty, or wrong-length arrays (array_length(NULL,1) is NULL, so use IS DISTINCT FROM)
  if p_embedding is null or array_length(p_embedding, 1) is distinct from 512 then
    raise exception 'expected 512-dim embedding';
  end if;

  -- Reject NULL elements, NaN, Infinity, and compute squared L2 norm
  foreach v_val in array p_embedding loop
    if v_val is null or v_val = 'NaN'::float4 or v_val = 'Infinity'::float4 or v_val = '-Infinity'::float4 then
      raise exception 'embedding contains invalid value';
    end if;
    v_norm_sq := v_norm_sq + (v_val::float8 * v_val::float8);
  end loop;

  if v_norm_sq = 0 then
    raise exception 'embedding cannot be all zeros';
  end if;

  v_vec := p_embedding::extensions.vector(512);

  if p_kind = 'lost' then
    update lost_posts set embedding = v_vec
    where id = p_id
      and (owner_id = auth.uid() or my_rank() >= 2);
    if not found then
      raise exception 'lost post not found or not allowed';
    end if;
    perform refresh_matches(p_id, null);
  elsif p_kind = 'found' then
    perform need(2);
    update found_items set embedding = v_vec
    where id = p_id;
    if not found then
      raise exception 'found item not found';
    end if;
    perform refresh_matches(null, p_id);
  else
    raise exception 'unknown kind';
  end if;
end $$;

revoke execute on function public.set_item_embedding(text, uuid, float4[]) from public, anon, authenticated;
grant execute on function public.set_item_embedding(text, uuid, float4[]) to authenticated;

-- =====================================================================
-- PHASE 2: Security, privacy & server-side validation
-- =====================================================================
-- READ-ONLY PREFLIGHT QUERIES (run BEFORE adding/validating constraints):
/*
-- Check existing settings keys and match_min_score value
select key, value from public.settings order by key;

-- Check existing lost_posts with full names or overly long fields
select id, poster_name, length(place) as place_len, length(brand) as brand_len, length(colour) as colour_len
from public.lost_posts
where poster_name like '% %'
   or length(place) > 120 or length(brand) > 80 or length(colour) > 60;

-- Check existing found_items text lengths
select id, length(place) as place_len, length(brand) as brand_len, length(colour) as colour_len
from public.found_items
where length(place) > 120 or length(brand) > 80 or length(colour) > 60;

-- Check existing profiles phone/college_id/name anomalies
select id, length(name) as name_len, length(coalesce(college_id,'')) as cid_len, phone
from public.profiles
where length(name) > 100
   or length(coalesce(college_id,'')) > 40
   or (phone is not null and phone <> '' and phone !~ '^[0-9]{10}$');

-- Check existing returns text lengths
select id, length(receiver_name) as rn, length(college_id) as cid, length(department) as dep, length(verification_note) as note_len
from public.returns
where length(receiver_name) > 100 or length(college_id) > 40 or length(department) > 80 or length(verification_note) > 1000;

-- Check existing secrets/shelf lengths
select lost_post_id, length(hidden_detail) from public.lost_secrets where length(hidden_detail) > 500;
select found_item_id, length(hidden_detail), length(shelf) from public.found_private where length(hidden_detail) > 500 or length(shelf) > 80;

-- Check existing lost_posts with photos in categories where show_photo = false
select pi.id, pi.lost_post_id, c.name, pi.path
from public.post_images pi
join public.lost_posts lp on lp.id = pi.lost_post_id
join public.categories c on c.id = lp.category_id
where not c.show_photo;

-- OPTIONAL one-time backfill to trim existing public poster_name to first name only:
-- update public.lost_posts set poster_name = split_part(trim(poster_name), ' ', 1) where poster_name like '% %';
*/

-- 2a. Strict settings allowlist & validation (including match_min_score 0..100 integer)
create or replace function public.update_setting(p_key text, p_value text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  k text := trim(coalesce(p_key, ''));
  v text := trim(coalesce(p_value, ''));
  v_score int;
begin
  perform need(3);
  if k = '' or v = '' then
    raise exception 'key and value required';
  end if;

  if k = 'student_domain' then
    v := lower(v);
    if v = '*' or position('@' in v) > 0 or position(' ' in v) > 0 or position('.' in v) = 0 or length(v) > 253 then
      raise exception 'invalid student_domain; wildcard "*" is not allowed';
    end if;
  elsif k = 'match_min_score' then
    if v !~ '^[0-9]{1,3}$' then
      raise exception 'match_min_score must be an integer between 0 and 100';
    end if;
    v_score := v::int;
    if v_score < 0 or v_score > 100 then
      raise exception 'match_min_score must be between 0 and 100';
    end if;
    v := v_score::text;
  else
    raise exception 'unknown setting key';
  end if;

  insert into settings(key, value) values (k, v)
  on conflict (key) do update set value = excluded.value;
  perform log_it('setting_updated', k, v);
end $$;

-- 2b. Validate create_lost_post fields, profile fields, and store FIRST NAME only on public post
create or replace function public.create_lost_post(p jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  v_full_name text;
  v_first_name text;
  v_college_id text := trim(coalesce(p->>'college_id', ''));
  v_phone text := trim(coalesce(p->>'phone', ''));
  v_item_name text := trim(coalesce(p->>'item_name', ''));
  v_brand text := trim(coalesce(p->>'brand', ''));
  v_colour text := trim(coalesce(p->>'colour', ''));
  v_desc text := trim(coalesce(p->>'description', ''));
  v_place text := trim(coalesce(p->>'place', ''));
  v_secret text := trim(coalesce(p->>'hidden_detail', ''));
begin
  perform need(1);
  select id into v from lost_posts where request_id = (p->>'request_id')::uuid and owner_id = auth.uid();
  if v is not null then return v; end if;

  if (select count(*) from lost_posts where owner_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
    raise exception 'daily limit reached';
  end if;
  if (p->>'lost_date')::date > current_date then
    raise exception 'date is in the future';
  end if;

  v_full_name := coalesce(nullif(trim(p->>'poster_name'), ''), (select name from profiles where id = auth.uid()));
  if length(v_full_name) < 2 or length(v_full_name) > 100 then
    raise exception 'name must be between 2 and 100 characters';
  end if;
  if length(v_college_id) > 40 then
    raise exception 'college_id too long (max 40 characters)';
  end if;
  if v_phone <> '' and v_phone !~ '^[0-9]{10}$' then
    raise exception 'phone must be 10 digits';
  end if;
  if length(v_item_name) < 2 or length(v_item_name) > 80 then
    raise exception 'item name must be between 2 and 80 characters';
  end if;
  if length(v_place) < 2 or length(v_place) > 120 then
    raise exception 'place must be between 2 and 120 characters';
  end if;
  if length(v_brand) > 80 or length(v_colour) > 60 or length(v_desc) > 500 or length(v_secret) > 500 then
    raise exception 'one or more fields exceed maximum length';
  end if;

  v_first_name := split_part(v_full_name, ' ', 1);

  update profiles set
    name = coalesce(nullif(trim(p->>'poster_name'), ''), name),
    college_id = coalesce(nullif(v_college_id, ''), college_id),
    phone = case when v_phone <> '' then v_phone else phone end
  where id = auth.uid();

  insert into lost_posts(owner_id, poster_name, item_name, category_id, brand, colour, description, place, lost_date, request_id)
  values (
    auth.uid(),
    v_first_name,
    v_item_name,
    (p->>'category_id')::int,
    v_brand,
    v_colour,
    v_desc,
    v_place,
    (p->>'lost_date')::date,
    (p->>'request_id')::uuid
  )
  returning id into v;

  insert into lost_secrets values (v, v_secret);
  perform refresh_matches(v, null);
  perform log_it('lost_created', v::text);
  return v;
end $$;

-- 2c. Validate update_lost_post text lengths & preserve hidden_detail when omitted/null
create or replace function public.update_lost_post(p_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_item_name text := trim(coalesce(p->>'item_name', ''));
  v_brand text := trim(coalesce(p->>'brand', ''));
  v_colour text := trim(coalesce(p->>'colour', ''));
  v_desc text := trim(coalesce(p->>'description', ''));
  v_place text := trim(coalesce(p->>'place', ''));
  v_secret text;
begin
  perform need(1);
  if (p->>'lost_date')::date > current_date then
    raise exception 'date is in the future';
  end if;
  if length(v_item_name) < 2 or length(v_item_name) > 80 then
    raise exception 'item name must be between 2 and 80 characters';
  end if;
  if length(v_place) < 2 or length(v_place) > 120 then
    raise exception 'place must be between 2 and 120 characters';
  end if;
  if length(v_brand) > 80 or length(v_colour) > 60 or length(v_desc) > 500 then
    raise exception 'one or more fields exceed maximum length';
  end if;

  update lost_posts set
    item_name = v_item_name,
    category_id = (p->>'category_id')::int,
    brand = v_brand,
    colour = v_colour,
    description = v_desc,
    place = v_place,
    lost_date = (p->>'lost_date')::date
  where id = p_id
    and (owner_id = auth.uid() or my_rank() >= 3)
    and status in ('open','expired');
  if not found then
    raise exception 'post not available';
  end if;

  if p ? 'hidden_detail' and p->>'hidden_detail' is not null then
    v_secret := trim(p->>'hidden_detail');
    if length(v_secret) > 500 then
      raise exception 'hidden detail too long (max 500 characters)';
    end if;
    update lost_secrets
      set hidden_detail = v_secret
      where lost_post_id = p_id;
  end if;

  perform refresh_matches(p_id, null);
  perform log_it('lost_updated', p_id::text);
end $$;

-- 2d. Validate create_found_item & scope idempotency lookup to posted_by = auth.uid()
create or replace function public.create_found_item(p jsonb)
returns table(item_id uuid, receipt bigint)
language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  v_item_name text := trim(coalesce(p->>'item_name', ''));
  v_brand text := trim(coalesce(p->>'brand', ''));
  v_colour text := trim(coalesce(p->>'colour', ''));
  v_desc text := trim(coalesce(p->>'description', ''));
  v_place text := trim(coalesce(p->>'place', ''));
  v_secret text := trim(coalesce(p->>'hidden_detail', ''));
  v_shelf text := trim(coalesce(p->>'shelf', ''));
begin
  perform need(2);
  select fp.found_item_id into v
  from found_private fp
  where fp.request_id = (p->>'request_id')::uuid
    and fp.posted_by = auth.uid();

  if v is null then
    if (p->>'found_date')::date > current_date then
      raise exception 'date is in the future';
    end if;
    if length(v_item_name) < 2 or length(v_item_name) > 80 then
      raise exception 'item name must be between 2 and 80 characters';
    end if;
    if length(v_place) < 2 or length(v_place) > 120 then
      raise exception 'place must be between 2 and 120 characters';
    end if;
    if length(v_brand) > 80 or length(v_colour) > 60 or length(v_desc) > 500 or length(v_secret) > 500 or length(v_shelf) > 80 then
      raise exception 'one or more fields exceed maximum length';
    end if;

    insert into found_items(item_name, category_id, brand, colour, description, place, found_date, desk_id)
    values (v_item_name, (p->>'category_id')::int, v_brand, v_colour, v_desc, v_place, (p->>'found_date')::date, (p->>'desk_id')::int)
    returning id into v;

    insert into found_private(found_item_id, hidden_detail, shelf, posted_by, request_id)
    values (v, v_secret, v_shelf, auth.uid(), (p->>'request_id')::uuid);

    perform refresh_matches(null, v);
    perform log_it('found_created', v::text);
  end if;
  return query select v, fp.receipt_no from found_private fp where fp.found_item_id = v;
end $$;

-- 2e. Validate update_found_item text lengths
create or replace function public.update_found_item(p_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_item_name text := trim(coalesce(p->>'item_name', ''));
  v_brand text := trim(coalesce(p->>'brand', ''));
  v_colour text := trim(coalesce(p->>'colour', ''));
  v_desc text := trim(coalesce(p->>'description', ''));
  v_place text := trim(coalesce(p->>'place', ''));
  v_secret text;
  v_shelf text;
begin
  perform need(2);
  if (p->>'found_date')::date > current_date then
    raise exception 'date is in the future';
  end if;
  if length(v_item_name) < 2 or length(v_item_name) > 80 then
    raise exception 'item name must be between 2 and 80 characters';
  end if;
  if length(v_place) < 2 or length(v_place) > 120 then
    raise exception 'place must be between 2 and 120 characters';
  end if;
  if length(v_brand) > 80 or length(v_colour) > 60 or length(v_desc) > 500 then
    raise exception 'one or more fields exceed maximum length';
  end if;

  update found_items set
    item_name = v_item_name,
    category_id = (p->>'category_id')::int,
    brand = v_brand,
    colour = v_colour,
    description = v_desc,
    place = v_place,
    found_date = (p->>'found_date')::date
  where id = p_id
    and status in ('open','pending','expired');
  if not found then
    raise exception 'item not available';
  end if;

  v_secret := case when p ? 'hidden_detail' and p->>'hidden_detail' is not null then trim(p->>'hidden_detail') else null end;
  v_shelf := case when p ? 'shelf' and p->>'shelf' is not null then trim(p->>'shelf') else null end;
  if v_secret is not null and length(v_secret) > 500 then
    raise exception 'hidden detail too long (max 500 characters)';
  end if;
  if v_shelf is not null and length(v_shelf) > 80 then
    raise exception 'shelf too long (max 80 characters)';
  end if;

  update found_private set
    hidden_detail = coalesce(v_secret, hidden_detail),
    shelf = coalesce(v_shelf, shelf)
  where found_item_id = p_id;

  perform refresh_matches(null, p_id);
  perform log_it('found_updated', p_id::text);
end $$;

-- 2f. Validate complete_return text lengths
create or replace function public.complete_return(p jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  f found_items;
  lp uuid := nullif(p->>'lost_post_id','')::uuid;
  path text := p->>'photo_path';
  v_receiver text := trim(coalesce(p->>'receiver_name',''));
  v_college_id text := trim(coalesce(p->>'college_id',''));
  v_dept text := trim(coalesce(p->>'department',''));
  v_phone text := trim(coalesce(p->>'phone',''));
  v_email text := trim(coalesce(p->>'email',''));
  v_note text := trim(coalesce(p->>'verification_note',''));
begin
  perform need(2);
  select * into f from found_items where id = (p->>'found_item_id')::uuid for update;
  if f.id is null or f.status not in ('open','pending','expired') then
    raise exception 'item not available';
  end if;
  if split_part(coalesce(path,''),'/',1) <> auth.uid()::text
     or not exists (select 1 from storage.objects where bucket_id='return-photos' and name=path) then
    raise exception 'photo required';
  end if;
  if exists (select 1 from returns where photo_path = path) then
    raise exception 'take a new photo';
  end if;
  if v_receiver = '' or v_college_id = '' or v_dept = '' or v_email !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then
    raise exception 'fill every field';
  end if;
  if length(v_receiver) > 100 or length(v_college_id) > 40 or length(v_dept) > 80 or length(v_email) > 254 or length(v_note) > 1000 then
    raise exception 'one or more fields exceed maximum length';
  end if;
  if lp is not null then
    perform 1 from lost_posts where id = lp and status in ('open','expired') for update;
    if not found then
      raise exception 'lost post not available';
    end if;
  end if;

  insert into returns(found_item_id,lost_post_id,receiver_name,college_id,department,phone,email,photo_path,verification_note,consent,owner_confirmed,staff_id)
  values (f.id, lp, v_receiver, v_college_id, v_dept, v_phone, v_email, path,
    v_note, (p->>'consent')::boolean, (p->>'owner_confirmed')::boolean, auth.uid())
  returning id into v;

  update found_items set status = 'returned' where id = f.id;
  update lost_posts set status = 'returned' where id = lp;
  delete from matches where state = 'suggested' and (found_item_id = f.id or lost_post_id = lp);
  perform log_it('returned', f.id::text);
  return v;
end $$;

-- 2g. Block photos when category show_photo is false (both lost & found)
--     AND block attaching new images to returned, hidden, closed, or disposed posts (Phase 3 #14)
create or replace function public.add_post_image(p_kind text, p_id uuid, p_path text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(1);
  if split_part(p_path,'/',1) <> auth.uid()::text then
    raise exception 'bad path';
  end if;
  if not exists (select 1 from storage.objects where bucket_id='post-images' and name=p_path) then
    raise exception 'upload missing';
  end if;

  if p_kind = 'lost' then
    if not exists (
      select 1 from lost_posts l
      where l.id = p_id
        and l.owner_id = auth.uid()
        and l.status in ('open','expired')
    ) then
      raise exception 'not allowed';
    end if;
    if not coalesce((
      select c.show_photo
      from lost_posts l
      join categories c on c.id = l.category_id
      where l.id = p_id
    ), false) then
      raise exception 'no public photo for this category';
    end if;
    insert into post_images(lost_post_id, path) values (p_id, p_path);
  elsif p_kind = 'found' then
    perform need(2);
    if not exists (
      select 1 from found_items f
      where f.id = p_id
        and f.status in ('open','pending','expired')
    ) then
      raise exception 'item not available';
    end if;
    if not coalesce((
      select c.show_photo
      from found_items f
      join categories c on c.id = f.category_id
      where f.id = p_id
    ), false) then
      raise exception 'no public photo for this category';
    end if;
    insert into post_images(found_item_id, path) values (p_id, p_path);
  else
    raise exception 'unknown kind';
  end if;
end $$;

-- 2h. Safe NOT VALID table CHECK constraints (protect new writes without failing on legacy rows)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lost_posts_place_len_chk') then
    alter table public.lost_posts add constraint lost_posts_place_len_chk check (length(place) <= 120) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lost_posts_brand_len_chk') then
    alter table public.lost_posts add constraint lost_posts_brand_len_chk check (length(brand) <= 80) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lost_posts_colour_len_chk') then
    alter table public.lost_posts add constraint lost_posts_colour_len_chk check (length(colour) <= 60) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'found_items_place_len_chk') then
    alter table public.found_items add constraint found_items_place_len_chk check (length(place) <= 120) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'found_items_brand_len_chk') then
    alter table public.found_items add constraint found_items_brand_len_chk check (length(brand) <= 80) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'found_items_colour_len_chk') then
    alter table public.found_items add constraint found_items_colour_len_chk check (length(colour) <= 60) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_name_len_chk') then
    alter table public.profiles add constraint profiles_name_len_chk check (length(name) <= 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_college_id_len_chk') then
    alter table public.profiles add constraint profiles_college_id_len_chk check (college_id is null or length(college_id) <= 40) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_phone_chk') then
    alter table public.profiles add constraint profiles_phone_chk check (phone is null or phone = '' or phone ~ '^[0-9]{10}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lost_secrets_len_chk') then
    alter table public.lost_secrets add constraint lost_secrets_len_chk check (length(hidden_detail) <= 500) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'found_private_len_chk') then
    alter table public.found_private add constraint found_private_len_chk check (length(hidden_detail) <= 500 and length(shelf) <= 80) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'returns_len_chk') then
    alter table public.returns add constraint returns_len_chk check (
      length(receiver_name) <= 100 and length(college_id) <= 40 and length(department) <= 80
      and length(email) <= 254 and length(verification_note) <= 1000
    ) not valid;
  end if;
end $$;

revoke execute on function
  public.update_setting(text, text),
  public.create_lost_post(jsonb),
  public.update_lost_post(uuid, jsonb),
  public.create_found_item(jsonb),
  public.update_found_item(uuid, jsonb),
  public.complete_return(jsonb),
  public.add_post_image(text, uuid, text)
from public, anon, authenticated;

grant execute on function
  public.update_setting(text, text),
  public.create_lost_post(jsonb),
  public.update_lost_post(uuid, jsonb),
  public.create_found_item(jsonb),
  public.update_found_item(uuid, jsonb),
  public.complete_return(jsonb),
  public.add_post_image(text, uuid, text)
to authenticated;

-- =====================================================================
-- PHASE 3: Atomic email claim state on notifications.email_status
-- =====================================================================
do $$
begin
  alter table public.notifications drop constraint if exists notifications_email_status_check;
  alter table public.notifications
    add constraint notifications_email_status_check
    check (email_status in ('pending', 'sending', 'sent', 'failed'));
end $$;
