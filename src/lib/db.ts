import { PAGE_SIZE } from './constants';
import { supabase } from './supabase';
import type {
  Category,
  Desk,
  FeedFilters,
  FeedItem,
  FoundItem,
  LostPost,
  NotificationItem,
} from '../types';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Strips PostgREST `.or()` logic-tree and ILIKE wildcard metacharacters so user
 * search text cannot break query parsing or inject extra filter predicates.
 */
export function sanitizeSearchTerm(raw: string): string {
  return raw
    .replace(/[,()*\\"'%_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function clearSignedPostImageCache(): void {
  signedUrlCache.clear();
}

export async function getSignedPostImageUrl(path: string | null | undefined): Promise<string> {
  if (!path) return '';
  if (path.startsWith('/') || path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }
  const { data, error } = await supabase.storage
    .from('post-images')
    .createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    return '';
  }
  signedUrlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + 3600_000 });
  return data.signedUrl;
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, show_photo, active')
    .eq('active', true)
    .order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
}

export async function fetchDesks(): Promise<Desk[]> {
  const { data, error } = await supabase
    .from('desks')
    .select('id, name, location, active')
    .eq('active', true)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Desk[];
}

export async function fetchFeedItems(
  filters: FeedFilters,
  page: number
): Promise<{ items: FeedItem[]; total: number }> {
  const from = Math.max(0, (page - 1) * PAGE_SIZE);
  const to = from + PAGE_SIZE - 1;
  const search = sanitizeSearchTerm(filters.search);
  const placeFilter = sanitizeSearchTerm(filters.place);

  if (filters.tab === 'found') {
    let query = supabase
      .from('found_items')
      .select(
        'id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at, categories(id, name, show_photo), desks(id, name, location), post_images(path)',
        { count: 'exact' }
      )
      .in('status', ['open', 'pending'])
      .order('created_at', { ascending: false })
      .range(from, to);

    if (filters.categoryId) query = query.eq('category_id', Number(filters.categoryId));
    if (placeFilter) query = query.ilike('place', `%${placeFilter}%`);
    if (filters.date) query = query.eq('found_date', filters.date);
    if (search) {
      query = query.or(
        `item_name.ilike.%${search}%,description.ilike.%${search}%,brand.ilike.%${search}%,colour.ilike.%${search}%,place.ilike.%${search}%`
      );
    }

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as FoundItem[];
    return {
      total: count ?? rows.length,
      items: rows.map((row) => ({
        id: row.id,
        kind: 'found',
        item_name: row.item_name,
        category_id: row.category_id,
        category_name: row.categories?.name ?? 'Other',
        show_photo: row.categories?.show_photo ?? true,
        brand: row.brand,
        colour: row.colour,
        description: row.description,
        place: row.place,
        event_date: row.found_date,
        status: row.status,
        created_at: row.created_at,
        desk_name: row.desks?.name,
        desk_location: row.desks?.location,
        image_path: row.post_images?.[0]?.path ?? null,
      })),
    };
  }

  let query = supabase
    .from('lost_posts')
    .select(
      'id, owner_id, poster_name, item_name, category_id, brand, colour, description, place, lost_date, status, request_id, expires_at, created_at, categories(id, name, show_photo), post_images(path)',
      { count: 'exact' }
    )
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .range(from, to);

  if (filters.categoryId) query = query.eq('category_id', Number(filters.categoryId));
  if (placeFilter) query = query.ilike('place', `%${placeFilter}%`);
  if (filters.date) query = query.eq('lost_date', filters.date);
  if (search) {
    query = query.or(
      `item_name.ilike.%${search}%,description.ilike.%${search}%,brand.ilike.%${search}%,colour.ilike.%${search}%,place.ilike.%${search}%`
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as LostPost[];
  return {
    total: count ?? rows.length,
    items: rows.map((row) => ({
      id: row.id,
      kind: 'lost',
      item_name: row.item_name,
      category_id: row.category_id,
      category_name: row.categories?.name ?? 'Other',
      show_photo: row.categories?.show_photo ?? true,
      brand: row.brand,
      colour: row.colour,
      description: row.description,
      place: row.place,
      event_date: row.lost_date,
      status: row.status,
      created_at: row.created_at,
      poster_name: row.poster_name,
      image_path: row.post_images?.[0]?.path ?? null,
    })),
  };
}

export async function fetchPostById(id: string): Promise<FeedItem | null> {
  const { data: foundData, error: foundError } = await supabase
    .from('found_items')
    .select(
      'id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at, categories(id, name, show_photo), desks(id, name, location), post_images(path)'
    )
    .eq('id', id)
    .maybeSingle();

  if (foundError) throw new Error(foundError.message);
  if (foundData) {
    const row = foundData as unknown as FoundItem;
    return {
      id: row.id,
      kind: 'found',
      item_name: row.item_name,
      category_id: row.category_id,
      category_name: row.categories?.name ?? 'Other',
      show_photo: row.categories?.show_photo ?? true,
      brand: row.brand,
      colour: row.colour,
      description: row.description,
      place: row.place,
      event_date: row.found_date,
      status: row.status,
      created_at: row.created_at,
      desk_name: row.desks?.name,
      desk_location: row.desks?.location,
      image_path: row.post_images?.[0]?.path ?? null,
    };
  }

  const { data: lostData, error: lostError } = await supabase
    .from('lost_posts')
    .select(
      'id, owner_id, poster_name, item_name, category_id, brand, colour, description, place, lost_date, status, request_id, expires_at, created_at, categories(id, name, show_photo), post_images(path)'
    )
    .eq('id', id)
    .maybeSingle();

  if (lostError) throw new Error(lostError.message);
  if (!lostData) return null;

  const row = lostData as unknown as LostPost;
  return {
    id: row.id,
    kind: 'lost',
    item_name: row.item_name,
    category_id: row.category_id,
    category_name: row.categories?.name ?? 'Other',
    show_photo: row.categories?.show_photo ?? true,
    brand: row.brand,
    colour: row.colour,
    description: row.description,
    place: row.place,
    event_date: row.lost_date,
    status: row.status,
    created_at: row.created_at,
    poster_name: row.poster_name,
    image_path: row.post_images?.[0]?.path ?? null,
  };
}

export async function createLostPost(input: {
  userId: string;
  requestId: string;
  poster_name: string;
  college_id: string;
  phone: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  lost_date: string;
  hidden_detail: string;
  photoBlob?: Blob | null;
}): Promise<string> {
  let uploadedPath: string | null = null;
  if (input.photoBlob) {
    const path = `${input.userId}/${crypto.randomUUID()}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from('post-images')
      .upload(path, input.photoBlob, { contentType: 'image/jpeg', upsert: false });
    if (uploadError) throw new Error(uploadError.message);
    uploadedPath = path;
  }

  const { data, error } = await supabase.rpc('create_lost_post', {
    p: {
      request_id: input.requestId,
      poster_name: input.poster_name.trim(),
      college_id: input.college_id.trim(),
      phone: input.phone.trim(),
      item_name: input.item_name.trim(),
      category_id: input.category_id,
      brand: input.brand.trim(),
      colour: input.colour.trim(),
      description: input.description.trim(),
      place: input.place.trim(),
      lost_date: input.lost_date,
      hidden_detail: input.hidden_detail.trim(),
    },
  });

  if (error) throw new Error(error.message);
  const postId = String(data);

  if (uploadedPath) {
    const { error: imgErr } = await supabase.rpc('add_post_image', {
      p_kind: 'lost',
      p_id: postId,
      p_path: uploadedPath,
    });
    if (imgErr) throw new Error(imgErr.message);
  }

  return postId;
}

export async function fetchMyLostPosts(userId: string): Promise<LostPost[]> {
  const { data, error } = await supabase
    .from('lost_posts')
    .select(
      'id, owner_id, poster_name, item_name, category_id, brand, colour, description, place, lost_date, status, request_id, expires_at, created_at, categories(id, name, show_photo), post_images(path), lost_secrets(hidden_detail)'
    )
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as LostPost[];
}

export async function setLostPostStatus(
  postId: string,
  action: 'close' | 'renew'
): Promise<void> {
  const { error } = await supabase.rpc('set_lost_status', {
    p_id: postId,
    p_action: action,
  });
  if (error) throw new Error(error.message);
}

export async function updateLostPost(input: {
  id: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  lost_date: string;
  hidden_detail?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    item_name: input.item_name.trim(),
    category_id: input.category_id,
    brand: input.brand.trim(),
    colour: input.colour.trim(),
    description: input.description.trim(),
    place: input.place.trim(),
    lost_date: input.lost_date,
  };
  if (input.hidden_detail !== undefined) {
    payload.hidden_detail = input.hidden_detail.trim();
  }
  const { error } = await supabase.rpc('update_lost_post', {
    p_id: input.id,
    p: payload,
  });
  if (error) {
    if (error.message.includes('update_lost_post')) {
      throw new Error('Editing posts requires migration 002_edits_and_settings.sql to be applied.');
    }
    throw new Error(error.message);
  }
}

export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, user_id, match_id, message, read, email_status, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as NotificationItem[];
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase.rpc('mark_read', { p_id: id });
  if (error) throw new Error(error.message);
}
