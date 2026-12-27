-- 001_init.sql
-- Before running on Supabase:
--   1. Seed initial desks in public.desks (if not already seeded).
--   2. Insert the first two super_admin rows into public.allowed_users.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create type app_role as enum ('student','staff','admin','super_admin');
create type found_status as enum ('open','pending','expired','returned','disposed','hidden');
create type lost_status as enum ('open','closed','returned','expired','hidden');

create table settings (key text primary key, value text not null);
insert into settings values ('student_domain','*'),('match_min_score','50');

create table allowed_users (
  email text primary key check (email = lower(email)),
  name text not null, role app_role not null default 'staff',
  active boolean not null default true);

create table profiles (
  id uuid primary key references auth.users(id),
  email text not null unique, name text not null,
  college_id text, department text, phone text,
  role app_role not null, active boolean not null default true,
  created_at timestamptz not null default now());

create table categories (id serial primary key, name text not null unique, show_photo boolean not null default true, active boolean not null default true);
insert into categories(name,show_photo) values ('ID card',false),('Wallet',false),('Keys',true),('Electronics',true),('Other',true);
create table desks (id serial primary key, name text not null unique, location text not null, active boolean not null default true);

create table lost_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id), poster_name text not null,
  item_name text not null check (length(item_name) between 2 and 80),
  category_id int not null references categories(id),
  brand text not null default '', colour text not null default '',
  description text not null default '' check (length(description) <= 500),
  place text not null, lost_date date not null,
  status lost_status not null default 'open',
  request_id uuid not null unique,
  expires_at timestamptz not null default now() + interval '60 days',
  created_at timestamptz not null default now());
create table lost_secrets (lost_post_id uuid primary key references lost_posts(id), hidden_detail text not null default '');

create table found_items (
  id uuid primary key default gen_random_uuid(),
  item_name text not null check (length(item_name) between 2 and 80),
  category_id int not null references categories(id),
  brand text not null default '', colour text not null default '',
  description text not null default '' check (length(description) <= 500),
  place text not null, found_date date not null,
  desk_id int not null references desks(id),
  status found_status not null default 'open',
  created_at timestamptz not null default now());
create sequence receipt_seq;
create table found_private (
  found_item_id uuid primary key references found_items(id),
  hidden_detail text not null default '', shelf text not null default '',
  receipt_no bigint not null unique default nextval('receipt_seq'),
  posted_by uuid not null references profiles(id),
  request_id uuid not null unique,
  transfer_to int references desks(id), transfer_by uuid references profiles(id));

create table post_images (
  id uuid primary key default gen_random_uuid(),
  lost_post_id uuid references lost_posts(id), found_item_id uuid references found_items(id),
  path text not null unique,
  check (num_nonnulls(lost_post_id, found_item_id) = 1));

create table matches (
  id uuid primary key default gen_random_uuid(),
  lost_post_id uuid not null references lost_posts(id),
  found_item_id uuid not null references found_items(id),
  score int not null, state text not null default 'suggested' check (state in ('suggested','confirmed','rejected')),
  decided_by uuid references profiles(id),
  unique (lost_post_id, found_item_id));

create table returns (
  id uuid primary key default gen_random_uuid(),
  found_item_id uuid not null references found_items(id),
  lost_post_id uuid references lost_posts(id),
  receiver_name text not null, college_id text not null, department text not null,
  phone text not null check (phone ~ '^[0-9]{10}$'), email text not null,
  photo_path text, verification_note text not null check (length(trim(verification_note)) >= 10),
  consent boolean not null check (consent), owner_confirmed boolean not null check (owner_confirmed),
  staff_id uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz, cancel_reason text, cancelled_by uuid references profiles(id));
create unique index one_active_return on returns(found_item_id) where cancelled_at is null;

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id), match_id uuid references matches(id),
  message text not null, read boolean not null default false,
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed')),
  created_at timestamptz not null default now());

create table audit_log (
  id bigserial primary key, actor uuid, action text not null, target text,
  reason text, at timestamptz not null default now());

create index on lost_posts(status, category_id, created_at desc);
create index on found_items(status, category_id, created_at desc);

-- ===== helpers =====
-- Admin powers need a two-step (aal2) session; without it an admin acts as staff.
create function my_rank() returns int language sql stable security definer set search_path = public as $$
  select coalesce((select case
    when role in ('admin','super_admin') and coalesce(auth.jwt()->>'aal','') <> 'aal2' then 2
    when role='super_admin' then 4 when role='admin' then 3 when role='staff' then 2 else 1 end
  from profiles where id = auth.uid() and active), 0) $$;

create function need(min_rank int) returns void language plpgsql security definer set search_path = public as $$
begin if my_rank() < min_rank then raise exception 'not allowed'; end if; end $$;

create function log_it(a text, t text, r text default null) returns void language sql security definer set search_path = public as
$$ insert into audit_log(actor,action,target,reason) values (auth.uid(),a,t,r) $$;

create function block_change() returns trigger language plpgsql as $$ begin raise exception 'records are permanent'; end $$;
create trigger audit_fixed before update or delete on audit_log for each row execute function block_change();
create trigger returns_fixed before delete on returns for each row execute function block_change();

-- ===== sign up =====
create function role_for(p_email text) returns app_role language plpgsql stable security definer set search_path = public as $$
declare a allowed_users; v_domain text;
begin
  select * into a from allowed_users where email = lower(p_email);
  if found then return case when a.active then a.role end; end if;
  select lower(value) into v_domain from settings where key='student_domain';
  if v_domain = '*' or split_part(lower(p_email),'@',2) = v_domain then return 'student'; end if;
  return null;
end $$;

create function guard_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and role_for(new.email) is null then raise exception 'email not allowed'; end if;
  if tg_op = 'UPDATE' and lower(new.email) is distinct from lower(old.email) then raise exception 'email change not allowed'; end if;
  return new;
end $$;
create trigger guard_signup before insert or update of email on auth.users for each row execute function guard_signup();

create function make_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and role_for(new.email) is not null then
    insert into profiles(id,email,name,role) values (new.id, lower(new.email),
      coalesce((select name from allowed_users where email=lower(new.email)), split_part(new.email,'@',1)), role_for(new.email))
    on conflict (id) do nothing;
  end if;
  return new;
end $$;
create trigger make_profile after insert or update of email_confirmed_at on auth.users for each row execute function make_profile();

-- ===== matching =====
create function refresh_matches(p_lost uuid, p_found uuid) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from matches m where state='suggested' and (m.lost_post_id = p_lost or m.found_item_id = p_found);
  insert into matches(lost_post_id, found_item_id, score)
  select l.id, f.id, s.score from lost_posts l
  join found_items f on f.category_id = l.category_id
  cross join lateral (select (
      round(40 * greatest(similarity(l.item_name,f.item_name), similarity(l.item_name||' '||l.description, f.item_name||' '||f.description)))
    + case when (l.brand<>'' and lower(l.brand)=lower(f.brand)) or (l.colour<>'' and lower(l.colour)=lower(f.colour)) then 20 else 0 end
    + case when similarity(l.place,f.place) > 0.4 then 20 else 0 end
    + case when f.found_date between l.lost_date - 1 and l.lost_date + 30 then 20 else 0 end)::int as score) s
  where l.status='open' and f.status in ('open','pending','expired')
    and (l.id = p_lost or f.id = p_found)
    and s.score >= (select value::int from settings where key='match_min_score')
  on conflict (lost_post_id, found_item_id) do nothing;
end $$;

-- ===== lost side =====
create function create_lost_post(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform need(1);
  select id into v from lost_posts where request_id=(p->>'request_id')::uuid and owner_id=auth.uid();
  if v is not null then return v; end if;
  if (select count(*) from lost_posts where owner_id=auth.uid() and created_at > now()-interval '1 day') >= 5 then raise exception 'daily limit reached'; end if;
  if (p->>'lost_date')::date > current_date then raise exception 'date is in the future'; end if;
  insert into lost_posts(owner_id,poster_name,item_name,category_id,brand,colour,description,place,lost_date,request_id)
  values (auth.uid(), (select split_part(name,' ',1) from profiles where id=auth.uid()), trim(p->>'item_name'), (p->>'category_id')::int,
    coalesce(p->>'brand',''), coalesce(p->>'colour',''), coalesce(p->>'description',''), p->>'place', (p->>'lost_date')::date, (p->>'request_id')::uuid)
  returning id into v;
  insert into lost_secrets values (v, coalesce(p->>'hidden_detail',''));
  perform refresh_matches(v, null); perform log_it('lost_created', v::text);
  return v;
end $$;

create function set_lost_status(p_id uuid, p_action text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(1);
  if p_action='close' then update lost_posts set status='closed' where id=p_id and owner_id=auth.uid() and status in ('open','expired');
  elsif p_action='renew' then update lost_posts set status='open', expires_at=now()+interval '60 days' where id=p_id and owner_id=auth.uid() and status in ('open','expired');
  else raise exception 'unknown action'; end if;
  if not found then raise exception 'post not available'; end if;
  perform refresh_matches(p_id, null); perform log_it('lost_'||p_action, p_id::text);
end $$;

-- ===== found side =====
create function create_found_item(p jsonb) returns table(item_id uuid, receipt bigint) language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform need(2);
  select found_item_id into v from found_private where request_id=(p->>'request_id')::uuid;
  if v is null then
    if (p->>'found_date')::date > current_date then raise exception 'date is in the future'; end if;
    insert into found_items(item_name,category_id,brand,colour,description,place,found_date,desk_id)
    values (trim(p->>'item_name'), (p->>'category_id')::int, coalesce(p->>'brand',''), coalesce(p->>'colour',''),
      coalesce(p->>'description',''), p->>'place', (p->>'found_date')::date, (p->>'desk_id')::int) returning id into v;
    insert into found_private(found_item_id,hidden_detail,shelf,posted_by,request_id)
    values (v, coalesce(p->>'hidden_detail',''), coalesce(p->>'shelf',''), auth.uid(), (p->>'request_id')::uuid);
    perform refresh_matches(null, v); perform log_it('found_created', v::text);
  end if;
  return query select v, fp.receipt_no from found_private fp where fp.found_item_id=v;
end $$;

create function add_post_image(p_kind text, p_id uuid, p_path text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(1);
  if split_part(p_path,'/',1) <> auth.uid()::text then raise exception 'bad path'; end if;
  if not exists (select 1 from storage.objects where bucket_id='post-images' and name=p_path) then raise exception 'upload missing'; end if;
  if p_kind='lost' then
    if not exists (select 1 from lost_posts where id=p_id and owner_id=auth.uid()) then raise exception 'not allowed'; end if;
    insert into post_images(lost_post_id,path) values (p_id,p_path);
  elsif p_kind='found' then
    perform need(2);
    if not (select c.show_photo from found_items f join categories c on c.id=f.category_id where f.id=p_id) then raise exception 'no public photo for this category'; end if;
    insert into post_images(found_item_id,path) values (p_id,p_path);
  else raise exception 'unknown kind'; end if;
end $$;

create function hide_post(p_kind text, p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(2);
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'reason required'; end if;
  if p_kind='lost' then update lost_posts set status='hidden' where id=p_id and status in ('open','expired','closed');
  elsif p_kind='found' then update found_items set status='hidden' where id=p_id and status in ('open','pending','expired');
  else raise exception 'unknown kind'; end if;
  if not found then raise exception 'post not available'; end if;
  delete from matches where state='suggested' and (lost_post_id=p_id or found_item_id=p_id);
  perform log_it('hidden', p_id::text, p_reason);
end $$;

create function request_transfer(p_item uuid, p_desk int) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(2);
  update found_private set transfer_to=p_desk, transfer_by=auth.uid() where found_item_id=p_item
    and exists (select 1 from found_items where id=p_item and status in ('open','pending','expired'));
  if not found then raise exception 'item not available'; end if;
  perform log_it('transfer_requested', p_item::text);
end $$;

create function confirm_transfer(p_item uuid, p_shelf text) returns void language plpgsql security definer set search_path = public as $$
declare d int;
begin
  perform need(2);
  select transfer_to into d from found_private where found_item_id=p_item and transfer_by <> auth.uid() for update;
  if d is null then raise exception 'another staff member must confirm a requested transfer'; end if;
  update found_items set desk_id=d where id=p_item;
  update found_private set shelf=p_shelf, transfer_to=null, transfer_by=null where found_item_id=p_item;
  perform log_it('transfer_confirmed', p_item::text);
end $$;

create function decide_match(p_match uuid, p_confirm boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(2);
  update matches set state = case when p_confirm then 'confirmed' else 'rejected' end, decided_by=auth.uid() where id=p_match;
  if not found then raise exception 'match not found'; end if;
  perform log_it(case when p_confirm then 'match_confirmed' else 'match_rejected' end, p_match::text);
end $$;

create function notify_owner(p_match uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; o uuid; d text; i text;
begin
  perform need(2);
  select l.owner_id, ds.name||', '||ds.location, f.item_name into o, d, i from matches m
    join lost_posts l on l.id=m.lost_post_id join found_items f on f.id=m.found_item_id join desks ds on ds.id=f.desk_id
    where m.id=p_match and m.state='confirmed' and l.status='open' and f.status in ('open','pending','expired') for update of m;
  if o is null then raise exception 'confirm an active match first'; end if;
  if exists (select 1 from notifications where match_id=p_match and created_at > now()-interval '24 hours') then raise exception 'already notified today'; end if;
  insert into notifications(user_id,match_id,message) values (o,p_match, 'A possible match for your item ('||i||') is at '||d||'. Please bring your ID.') returning id into v;
  perform log_it('owner_notified', p_match::text);
  return v;
end $$;

-- ===== return =====
create function complete_return(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; f found_items; lp uuid := nullif(p->>'lost_post_id','')::uuid; path text := p->>'photo_path';
begin
  perform need(2);
  select * into f from found_items where id=(p->>'found_item_id')::uuid for update;
  if f.id is null or f.status not in ('open','pending','expired') then raise exception 'item not available'; end if;
  if split_part(coalesce(path,''),'/',1) <> auth.uid()::text
     or not exists (select 1 from storage.objects where bucket_id='return-photos' and name=path) then raise exception 'photo required'; end if;
  if exists (select 1 from returns where photo_path=path) then raise exception 'take a new photo'; end if;
  if trim(coalesce(p->>'receiver_name',''))='' or trim(coalesce(p->>'college_id',''))='' or trim(coalesce(p->>'department',''))=''
     or coalesce(p->>'email','') !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then raise exception 'fill every field'; end if;
  if lp is not null then
    perform 1 from lost_posts where id=lp and status in ('open','expired') for update;
    if not found then raise exception 'lost post not available'; end if;
  end if;
  insert into returns(found_item_id,lost_post_id,receiver_name,college_id,department,phone,email,photo_path,verification_note,consent,owner_confirmed,staff_id)
  values (f.id, lp, p->>'receiver_name', p->>'college_id', p->>'department', p->>'phone', p->>'email', path,
    p->>'verification_note', (p->>'consent')::boolean, (p->>'owner_confirmed')::boolean, auth.uid()) returning id into v;
  update found_items set status='returned' where id=f.id;
  update lost_posts set status='returned' where id=lp;
  delete from matches where state='suggested' and (found_item_id=f.id or lost_post_id=lp);
  perform log_it('returned', f.id::text);
  return v;
end $$;

create function reopen_return(p_return uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare r returns;
begin
  perform need(3);
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'reason required'; end if;
  update returns set cancelled_at=now(), cancel_reason=p_reason, cancelled_by=auth.uid() where id=p_return and cancelled_at is null returning * into r;
  if r.id is null then raise exception 'return not found'; end if;
  update found_items set status='open', created_at=now() where id=r.found_item_id;
  update lost_posts set status='open', expires_at=now()+interval '60 days' where id=r.lost_post_id;
  perform refresh_matches(r.lost_post_id, r.found_item_id); perform log_it('return_reopened', p_return::text, p_reason);
end $$;

create function dispose_item(p_item uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform need(3);
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'reason required'; end if;
  update found_items set status='disposed' where id=p_item and status='expired';
  if not found then raise exception 'only expired items'; end if;
  perform log_it('disposed', p_item::text, p_reason);
end $$;

-- ===== people =====
create function upload_staff(p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform need(3);
  insert into allowed_users(email,name,role)
  select distinct on (lower(trim(x->>'email'))) lower(trim(x->>'email')), trim(x->>'name'), 'staff'::app_role from jsonb_array_elements(p_rows) x
  where trim(x->>'email') ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' and trim(coalesce(x->>'name',''))<>''
  on conflict (email) do nothing;
  get diagnostics n = row_count;
  update profiles p set role='staff' from allowed_users a where a.email=p.email and a.role='staff' and a.active and p.role='student';
  perform log_it('staff_uploaded', n::text);
  return n;
end $$;

create function set_user_active(p_email text, p_active boolean) returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(p_email); r app_role;
begin
  perform need(3);
  r := coalesce((select role from allowed_users where email=e), (select role from profiles where email=e));
  if r is null then raise exception 'user not found'; end if;
  if e = (select email from profiles where id=auth.uid()) then raise exception 'cannot change yourself'; end if;
  if r in ('admin','super_admin') then perform need(4); end if;
  update allowed_users set active=p_active where email=e;
  update profiles set active=p_active where email=e;
  perform log_it(case when p_active then 'enabled' else 'disabled' end, e);
end $$;

-- super admins only; changing yourself is blocked, so one super admin always remains
create function set_role(p_email text, p_role app_role) returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(p_email);
begin
  perform need(4);
  if e = (select email from profiles where id=auth.uid()) then raise exception 'cannot change yourself'; end if;
  if p_role = 'student' then raise exception 'use disable instead'; end if;
  update allowed_users set role=p_role where email=e;
  if not found then raise exception 'add to staff list first'; end if;
  update profiles set role=p_role where email=e;
  perform log_it('role_'||p_role, e);
end $$;

create function mark_read(p_id uuid) returns void language sql security definer set search_path = public as
$$ update notifications set read=true where id=p_id and user_id=auth.uid() $$;

-- daily job
create function age_posts() returns void language sql security definer set search_path = public as $$
  update found_items set status='expired' where status in ('open','pending') and created_at < now()-interval '60 days';
  update found_items set status='pending' where status='open' and created_at < now()-interval '30 days';
  update lost_posts set status='expired' where status='open' and expires_at < now();
$$;

-- ===== access =====
do $$ declare t text; begin
  foreach t in array array['settings','allowed_users','profiles','categories','desks','lost_posts','lost_secrets','found_items','found_private','post_images','matches','returns','notifications','audit_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
  end loop; end $$;

create policy r on settings for select using (my_rank() >= 3);
create policy r on allowed_users for select using (my_rank() >= 3);
create policy r on profiles for select using (id=auth.uid() or my_rank() >= 2);
create policy r on categories for select using (my_rank() >= 1);
create policy r on desks for select using (my_rank() >= 1);
create policy r on lost_posts for select using (my_rank() >= 2 or (my_rank() = 1 and (status='open' or owner_id=auth.uid())));
create policy r on lost_secrets for select using (my_rank() >= 2 or (my_rank() = 1 and exists (select 1 from lost_posts l where l.id=lost_post_id and l.owner_id=auth.uid())));
create policy r on found_items for select using (my_rank() >= 2 or (my_rank() = 1 and status in ('open','pending')));
create policy r on found_private for select using (my_rank() >= 2);
create policy r on post_images for select using (exists (select 1 from lost_posts l where l.id=lost_post_id) or exists (select 1 from found_items f where f.id=found_item_id));
create policy r on matches for select using (my_rank() >= 2);
create policy r on returns for select using (my_rank() >= 3 or (my_rank() = 2 and staff_id=auth.uid()));
create policy r on notifications for select using (my_rank() >= 1 and user_id=auth.uid());
create policy r on audit_log for select using (my_rank() >= 3);

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function my_rank(), create_lost_post(jsonb), set_lost_status(uuid,text), create_found_item(jsonb),
  add_post_image(text,uuid,text), hide_post(text,uuid,text), request_transfer(uuid,int), confirm_transfer(uuid,text),
  decide_match(uuid,boolean), notify_owner(uuid), complete_return(jsonb), reopen_return(uuid,text), dispose_item(uuid,text),
  upload_staff(jsonb), set_user_active(text,boolean), set_role(text,app_role), mark_read(uuid) to authenticated;

-- ===== storage =====
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('post-images','post-images',false,307200,array['image/jpeg']),
 ('return-photos','return-photos',false,307200,array['image/jpeg']);
create policy post_up on storage.objects for insert to authenticated
  with check (bucket_id='post-images' and public.my_rank() >= 1 and (storage.foldername(name))[1]=auth.uid()::text);
create policy post_see on storage.objects for select to authenticated
  using (bucket_id='post-images' and public.my_rank() >= 1 and ((storage.foldername(name))[1]=auth.uid()::text
    or exists (select 1 from public.post_images i where i.path = storage.objects.name)));
create policy ret_up on storage.objects for insert to authenticated
  with check (bucket_id='return-photos' and public.my_rank() >= 2 and (storage.foldername(name))[1]=auth.uid()::text);
create policy ret_see on storage.objects for select to authenticated
  using (bucket_id='return-photos' and (public.my_rank() >= 3 or (public.my_rank() = 2 and (storage.foldername(name))[1]=auth.uid()::text)));
