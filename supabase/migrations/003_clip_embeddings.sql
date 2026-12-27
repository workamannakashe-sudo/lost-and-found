-- 003_clip_embeddings.sql
-- Phase 7: Client-side CLIP image matching with pgvector (vector(512)).
-- Final score = 60% text + 40% image cosine similarity when both have embeddings;
-- falls back to 100% text score when either embedding is NULL.

create extension if not exists vector with schema extensions;

alter table public.lost_posts
  add column if not exists embedding extensions.vector(512);

alter table public.found_items
  add column if not exists embedding extensions.vector(512);

create or replace function public.set_item_embedding(
  p_kind text,
  p_id uuid,
  p_embedding float4[]
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_vec extensions.vector(512);
begin
  perform need(1);
  if array_length(p_embedding, 1) <> 512 then
    raise exception 'expected 512-dim embedding';
  end if;
  v_vec := p_embedding::extensions.vector(512);

  if p_kind = 'lost' then
    update lost_posts set embedding = v_vec
    where id = p_id and owner_id = auth.uid();
    if not found then raise exception 'lost post not found or not owned'; end if;
    perform refresh_matches(p_id, null);
  elsif p_kind = 'found' then
    perform need(2);
    update found_items set embedding = v_vec
    where id = p_id;
    if not found then raise exception 'found item not found'; end if;
    perform refresh_matches(null, p_id);
  else
    raise exception 'unknown kind';
  end if;
end $$;

create or replace function public.refresh_matches(p_lost uuid, p_found uuid)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from matches m
  where state = 'suggested'
    and (m.lost_post_id = p_lost or m.found_item_id = p_found);

  insert into matches(lost_post_id, found_item_id, score)
  select l.id, f.id, s.final_score
  from lost_posts l
  join found_items f on f.category_id = l.category_id
  cross join lateral (
    select
      (
        round(40 * greatest(similarity(l.item_name, f.item_name), similarity(l.item_name || ' ' || l.description, f.item_name || ' ' || f.description)))
        + case when (l.brand <> '' and lower(l.brand) = lower(f.brand)) or (l.colour <> '' and lower(l.colour) = lower(f.colour)) then 20 else 0 end
        + case when similarity(l.place, f.place) > 0.4 then 20 else 0 end
        + case when f.found_date between l.lost_date - 1 and l.lost_date + 30 then 20 else 0 end
      )::float as text_score,
      case
        when l.embedding is not null and f.embedding is not null
        then greatest(0.0, 1.0 - (l.embedding <=> f.embedding)) * 100.0
        else null
      end as img_score
  ) raw_scores
  cross join lateral (
    select round(
      case
        when raw_scores.img_score is not null
        then 0.6 * raw_scores.text_score + 0.4 * raw_scores.img_score
        else raw_scores.text_score
      end
    )::int as final_score
  ) s
  where l.status = 'open'
    and f.status in ('open', 'pending', 'expired')
    and (l.id = p_lost or f.id = p_found)
    and s.final_score >= (select value::int from settings where key = 'match_min_score')
  on conflict (lost_post_id, found_item_id) do nothing;
end $$;

revoke execute on function public.set_item_embedding(text, uuid, float4[]) from public, anon, authenticated;
grant execute on function public.set_item_embedding(text, uuid, float4[]) to authenticated;
