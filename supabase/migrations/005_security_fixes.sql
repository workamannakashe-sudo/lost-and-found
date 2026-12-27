-- 005_security_fixes.sql
-- Phase 1 security hardening. Do NOT edit applied migrations (001-004).
--
-- BEFORE RUNNING ON SUPABASE:
--   v_domain is set to 'sipnaengg.ac.in' (exact match; no subdomains, no wildcard).
--   The guard block prevents accidental wildcard, placeholder, or malformed values.

do $$
declare
  v_domain text := 'sipnaengg.ac.in';
begin
  if v_domain = '' or v_domain = 'REPLACE_WITH_STUDENT_DOMAIN' or v_domain = '*' or position('@' in v_domain) > 0 or position(' ' in v_domain) > 0 or position('.' in v_domain) = 0 then
    raise exception 'Set v_domain in 005_security_fixes.sql to your real student email domain (e.g. college.edu) before running.';
  end if;

  insert into public.settings (key, value)
  values ('student_domain', lower(trim(v_domain)))
  on conflict (key) do update set value = excluded.value;
end $$;

-- 1. Remove '*' wildcard from role_for().
--    allowed_users is checked FIRST, so existing staff/admin/super_admin emails
--    continue to work even if they use a different email domain.
create or replace function public.role_for(p_email text)
returns public.app_role
language plpgsql stable security definer set search_path = public as $$
declare
  a public.allowed_users;
  v_domain text;
begin
  select * into a from public.allowed_users where email = lower(p_email);
  if found then
    return case when a.active then a.role end;
  end if;

  select lower(trim(value)) into v_domain
  from public.settings
  where key = 'student_domain';

  if v_domain is null or v_domain = '' or v_domain = '*' then
    return null;
  end if;

  if split_part(lower(p_email), '@', 2) = v_domain then
    return 'student';
  end if;

  return null;
end $$;

-- 2. Reject '*' (and invalid domains) in update_setting().
create or replace function public.update_setting(p_key text, p_value text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  k text := trim(coalesce(p_key, ''));
  v text := trim(coalesce(p_value, ''));
begin
  perform need(3);
  if k = '' or v = '' then
    raise exception 'key and value required';
  end if;
  if k = 'student_domain' then
    v := lower(v);
    if v = '*' or position('@' in v) > 0 or position(' ' in v) > 0 or position('.' in v) = 0 then
      raise exception 'invalid student_domain; wildcard "*" is not allowed';
    end if;
  end if;
  insert into settings(key, value) values (k, v)
  on conflict (key) do update set value = excluded.value;
  perform log_it('setting_updated', k, v);
end $$;

-- 3. Harden set_user_active(): require super_admin (need(4)) if EITHER
--    allowed_users or profiles classifies the target as admin/super_admin.
create or replace function public.set_user_active(p_email text, p_active boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(p_email));
  r_allow app_role;
  r_prof app_role;
begin
  perform need(3);
  select role into r_allow from public.allowed_users where email = e;
  select role into r_prof from public.profiles where email = e;

  if r_allow is null and r_prof is null then
    raise exception 'user not found';
  end if;
  if e = (select email from public.profiles where id = auth.uid()) then
    raise exception 'cannot change yourself';
  end if;
  if coalesce(r_allow, 'student'::app_role) in ('admin', 'super_admin')
     or coalesce(r_prof, 'student'::app_role) in ('admin', 'super_admin') then
    perform need(4);
  end if;

  update public.allowed_users set active = p_active where email = e;
  update public.profiles set active = p_active where email = e;
  perform log_it(case when p_active then 'enabled' else 'disabled' end, e);
end $$;

-- 4. Remove hard-delete RPCs; use hide_post with a reason instead.
revoke all on function public.delete_lost_post(uuid, text) from public, anon, authenticated;
revoke all on function public.delete_found_item(uuid, text) from public, anon, authenticated;
drop function if exists public.delete_lost_post(uuid, text);
drop function if exists public.delete_found_item(uuid, text);

-- 5. Track email send attempts so send-notice can enforce a retry cap.
alter table public.notifications
  add column if not exists email_attempts int not null default 0;

-- 6. Fix update_lost_post() so omitted or null hidden_detail does NOT erase the existing secret.
create or replace function public.update_lost_post(p_id uuid, p jsonb)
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
    and (owner_id = auth.uid() or my_rank() >= 3)
    and status in ('open','expired');
  if not found then
    raise exception 'post not available';
  end if;

  if p ? 'hidden_detail' and p->>'hidden_detail' is not null then
    update lost_secrets
      set hidden_detail = p->>'hidden_detail'
      where lost_post_id = p_id;
  end if;

  perform refresh_matches(p_id, null);
  perform log_it('lost_updated', p_id::text);
end $$;

-- Re-affirm execute grants on modified functions
revoke execute on function
  public.update_setting(text, text),
  public.set_user_active(text, boolean),
  public.update_lost_post(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.update_setting(text, text),
  public.set_user_active(text, boolean),
  public.update_lost_post(uuid, jsonb)
to authenticated;

-- READ-ONLY AUDIT QUERY (run separately AFTER setting student_domain; does NOT disable anyone):
-- Lists existing accounts outside student_domain and not on allowed_users.
/*
select p.id, p.email, p.name, p.role, p.active, p.created_at
from public.profiles p
left join public.allowed_users a on a.email = lower(p.email)
cross join (select lower(trim(value)) as domain from public.settings where key = 'student_domain') s
where a.email is null
  and split_part(lower(p.email), '@', 2) <> s.domain
order by p.created_at asc;
*/
