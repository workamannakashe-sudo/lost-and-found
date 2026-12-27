-- 004_admin_delete_and_edit.sql
-- Allows:
--   1. Post owner (student/staff/admin) OR admin (aal2) to edit lost posts via update_lost_post
--   2. Admin (aal2) to delete lost posts and found items (with reason + audit log, preserving return records)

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
  update lost_secrets
    set hidden_detail = coalesce(p->>'hidden_detail','')
    where lost_post_id = p_id;
  perform refresh_matches(p_id, null);
  perform log_it('lost_updated', p_id::text);
end $$;

create or replace function public.delete_lost_post(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(3);
  if length(trim(coalesce(p_reason,''))) < 5 then
    raise exception 'reason required';
  end if;
  if exists (select 1 from returns where lost_post_id = p_id) then
    raise exception 'cannot delete a lost post linked to a return record';
  end if;

  delete from notifications where match_id in (select id from matches where lost_post_id = p_id);
  delete from matches where lost_post_id = p_id;
  delete from post_images where lost_post_id = p_id;
  delete from lost_secrets where lost_post_id = p_id;
  delete from lost_posts where id = p_id;
  if not found then
    raise exception 'lost post not found';
  end if;

  perform log_it('lost_deleted', p_id::text, trim(p_reason));
end $$;

create or replace function public.delete_found_item(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform need(3);
  if length(trim(coalesce(p_reason,''))) < 5 then
    raise exception 'reason required';
  end if;
  if exists (select 1 from returns where found_item_id = p_id) then
    raise exception 'cannot delete a found item that has a return record';
  end if;

  delete from notifications where match_id in (select id from matches where found_item_id = p_id);
  delete from matches where found_item_id = p_id;
  delete from post_images where found_item_id = p_id;
  delete from found_private where found_item_id = p_id;
  delete from found_items where id = p_id;
  if not found then
    raise exception 'found item not found';
  end if;

  perform log_it('found_deleted', p_id::text, trim(p_reason));
end $$;

revoke execute on function
  public.update_lost_post(uuid, jsonb),
  public.delete_lost_post(uuid, text),
  public.delete_found_item(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.update_lost_post(uuid, jsonb),
  public.delete_lost_post(uuid, text),
  public.delete_found_item(uuid, text)
to authenticated;
