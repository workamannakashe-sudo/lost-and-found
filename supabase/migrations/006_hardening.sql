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
