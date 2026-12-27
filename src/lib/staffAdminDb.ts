import { supabase } from './supabase';
import type { AppRole, Category, Desk } from '../types';

export interface StaffFoundRow {
  id: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  found_date: string;
  desk_id: number;
  status: string;
  created_at: string;
  categories?: { id: number; name: string; show_photo: boolean } | null;
  desks?: { id: number; name: string; location: string } | null;
  found_private?: {
    hidden_detail: string;
    shelf: string;
    receipt_no: number;
    transfer_to: number | null;
    transfer_by: string | null;
  } | null;
  post_images?: Array<{ path: string }>;
}

export interface MatchRow {
  id: string;
  lost_post_id: string;
  found_item_id: string;
  score: number;
  state: 'suggested' | 'confirmed' | 'rejected';
  decided_by: string | null;
  lost_posts?: {
    id: string;
    item_name: string;
    brand: string;
    colour: string;
    description: string;
    place: string;
    lost_date: string;
    status: string;
    poster_name: string;
    categories?: { name: string } | null;
    lost_secrets?: { hidden_detail: string } | null;
    post_images?: Array<{ path: string }>;
  } | null;
  found_items?: {
    id: string;
    item_name: string;
    brand: string;
    colour: string;
    description: string;
    place: string;
    found_date: string;
    status: string;
    desks?: { name: string; location: string } | null;
    categories?: { name: string; show_photo: boolean } | null;
    found_private?: { hidden_detail: string; shelf: string; receipt_no: number } | null;
    post_images?: Array<{ path: string }>;
  } | null;
  notifications?: Array<{
    id: string;
    email_status: 'pending' | 'sent' | 'failed';
    created_at: string;
  }>;
}

export interface ReturnRow {
  id: string;
  found_item_id: string;
  lost_post_id: string | null;
  receiver_name: string;
  college_id: string;
  department: string;
  phone: string;
  email: string;
  photo_path: string | null;
  verification_note: string;
  created_at: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  found_items?: { item_name: string; place: string } | null;
}

export interface AdminLostRow {
  id: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  poster_name: string;
  place: string;
  lost_date: string;
  status: string;
  created_at: string;
  categories?: { id?: number; name: string; show_photo?: boolean } | null;
  lost_secrets?: { hidden_detail: string } | Array<{ hidden_detail: string }> | null;
  post_images?: Array<{ path: string }>;
}

export interface PersonRow {
  email: string;
  name: string;
  role: AppRole;
  active: boolean;
  registered: boolean;
}

export interface AuditLogRow {
  id: number;
  actor: string | null;
  action: string;
  target: string | null;
  reason: string | null;
  at: string;
}

export const STAFF_ADMIN_PAGE_SIZE = 50;

export interface PaginatedResult<T> {
  rows: T[];
  total: number;
}

/* ===== STAFF ===== */

export async function fetchSuggestedMatchesCount(): Promise<number> {
  const { count, error } = await supabase
    .from('matches')
    .select('id', { count: 'exact', head: true })
    .eq('state', 'suggested');
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function fetchStaffFoundItems(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE
): Promise<PaginatedResult<StaffFoundRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('found_items')
    .select(
      'id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at, categories(id, name, show_photo), desks(id, name, location), found_private(hidden_detail, shelf, receipt_no, transfer_to, transfer_by), post_images(path)',
      { count: 'exact' }
    )
    .in('status', ['open', 'pending', 'expired'])
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as StaffFoundRow[];
  return { rows, total: count ?? rows.length };
}

export async function createFoundItem(input: {
  userId: string;
  requestId: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  found_date: string;
  desk_id: number;
  shelf: string;
  hidden_detail: string;
  showPhoto: boolean;
  photoBlob?: Blob | null;
}): Promise<{ itemId: string; receipt: number }> {
  let uploadedPath: string | null = null;
  if (input.showPhoto && input.photoBlob) {
    const path = `${input.userId}/${crypto.randomUUID()}.jpg`;
    const { error: uploadErr } = await supabase.storage
      .from('post-images')
      .upload(path, input.photoBlob, { contentType: 'image/jpeg', upsert: false });
    if (uploadErr) throw new Error(uploadErr.message);
    uploadedPath = path;
  }

  const { data, error } = await supabase.rpc('create_found_item', {
    p: {
      request_id: input.requestId,
      item_name: input.item_name.trim(),
      category_id: input.category_id,
      brand: input.brand.trim(),
      colour: input.colour.trim(),
      description: input.description.trim(),
      place: input.place.trim(),
      found_date: input.found_date,
      desk_id: input.desk_id,
      shelf: input.shelf.trim(),
      hidden_detail: input.hidden_detail.trim(),
    },
  });

  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  const itemId = String(row?.item_id ?? '');
  const receipt = Number(row?.receipt ?? 0);

  if (uploadedPath && itemId) {
    const { error: imgErr } = await supabase.rpc('add_post_image', {
      p_kind: 'found',
      p_id: itemId,
      p_path: uploadedPath,
    });
    if (imgErr) throw new Error(imgErr.message);
  }

  return { itemId, receipt };
}

export async function fetchMatches(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE,
  state?: 'suggested' | 'confirmed' | 'rejected'
): Promise<PaginatedResult<MatchRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  let query = supabase
    .from('matches')
    .select(
      'id, lost_post_id, found_item_id, score, state, decided_by, lost_posts(id, item_name, brand, colour, description, place, lost_date, status, poster_name, categories(name), lost_secrets(hidden_detail), post_images(path)), found_items(id, item_name, brand, colour, description, place, found_date, status, desks(name, location), categories(name, show_photo), found_private(hidden_detail, shelf, receipt_no), post_images(path)), notifications(id, email_status, created_at)',
      { count: 'exact' }
    )
    .order('score', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (state) {
    query = query.eq('state', state);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as MatchRow[];
  return { rows, total: count ?? rows.length };
}

export async function decideMatch(matchId: string, confirm: boolean): Promise<void> {
  const { error } = await supabase.rpc('decide_match', {
    p_match: matchId,
    p_confirm: confirm,
  });
  if (error) throw new Error(error.message);
}

export async function setMatchState(
  matchId: string,
  state: 'suggested' | 'confirmed' | 'rejected'
): Promise<void> {
  const { error } = await supabase.rpc('set_match_state', {
    p_match: matchId,
    p_state: state,
  });
  if (error) {
    if (error.message.includes('set_match_state') && state !== 'suggested') {
      await decideMatch(matchId, state === 'confirmed');
      return;
    }
    throw new Error(error.message);
  }
}

export async function sendNoticeEmail(
  notificationId: string
): Promise<{ email_status: 'sent' | 'failed'; error?: string }> {
  const { data, error } = await supabase.functions.invoke('send-notice', {
    body: { notificationId },
  });
  if (error) {
    return { email_status: 'failed', error: error.message };
  }
  const status = (data as { email_status?: string } | null)?.email_status;
  return {
    email_status: status === 'sent' ? 'sent' : 'failed',
    error: (data as { error?: string } | null)?.error,
  };
}

export async function notifyMatchOwner(matchId: string): Promise<{
  notificationId: string;
  email_status: 'sent' | 'failed';
  error?: string;
}> {
  const { data: notificationId, error } = await supabase.rpc('notify_owner', {
    p_match: matchId,
  });
  if (error) throw new Error(error.message);
  const idStr = String(notificationId);
  const emailRes = await sendNoticeEmail(idStr);
  return { notificationId: idStr, ...emailRes };
}

export async function fetchReturnContext(foundItemId: string): Promise<{
  item: StaffFoundRow;
  openLostPosts: Array<{ id: string; item_name: string; poster_name: string; place: string; lost_date: string }>;
}> {
  const [{ data: item, error: itemErr }, { data: losts, error: lostErr }] = await Promise.all([
    supabase
      .from('found_items')
      .select(
        'id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at, categories(id, name, show_photo), desks(id, name, location), found_private(hidden_detail, shelf, receipt_no, transfer_to, transfer_by), post_images(path)'
      )
      .eq('id', foundItemId)
      .single(),
    supabase
      .from('lost_posts')
      .select('id, item_name, poster_name, place, lost_date')
      .in('status', ['open', 'expired'])
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (itemErr || !item) throw new Error(itemErr?.message ?? 'Found item not found');
  if (lostErr) throw new Error(lostErr.message);

  return {
    item: item as unknown as StaffFoundRow,
    openLostPosts: (losts ?? []) as Array<{
      id: string;
      item_name: string;
      poster_name: string;
      place: string;
      lost_date: string;
    }>,
  };
}

export async function completeItemReturn(input: {
  userId: string;
  found_item_id: string;
  lost_post_id: string | null;
  receiver_name: string;
  college_id: string;
  department: string;
  phone: string;
  email: string;
  verification_note: string;
  consent: boolean;
  owner_confirmed: boolean;
  photoBlob: Blob;
}): Promise<string> {
  const photoPath = `${input.userId}/${crypto.randomUUID()}.jpg`;
  const { error: uploadErr } = await supabase.storage
    .from('return-photos')
    .upload(photoPath, input.photoBlob, { contentType: 'image/jpeg', upsert: false });
  if (uploadErr) throw new Error(uploadErr.message);

  const { data, error } = await supabase.rpc('complete_return', {
    p: {
      found_item_id: input.found_item_id,
      lost_post_id: input.lost_post_id || '',
      receiver_name: input.receiver_name.trim(),
      college_id: input.college_id.trim(),
      department: input.department.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      photo_path: photoPath,
      verification_note: input.verification_note.trim(),
      consent: input.consent,
      owner_confirmed: input.owner_confirmed,
    },
  });

  if (error) throw new Error(error.message);
  return String(data);
}

export async function requestItemTransfer(itemId: string, deskId: number): Promise<void> {
  const { error } = await supabase.rpc('request_transfer', {
    p_item: itemId,
    p_desk: deskId,
  });
  if (error) throw new Error(error.message);
}

export async function confirmItemTransfer(itemId: string, shelf: string): Promise<void> {
  const { error } = await supabase.rpc('confirm_transfer', {
    p_item: itemId,
    p_shelf: shelf,
  });
  if (error) throw new Error(error.message);
}

export async function hidePostItem(
  kind: 'lost' | 'found',
  id: string,
  reason: string
): Promise<void> {
  const { error } = await supabase.rpc('hide_post', {
    p_kind: kind,
    p_id: id,
    p_reason: reason.trim(),
  });
  if (error) throw new Error(error.message);
}

/* ===== ADMIN ===== */

export async function fetchAdminDashboard() {
  const [lostOpen, foundOpen, foundPending, foundExpired, returnsAll, matchesSuggested] =
    await Promise.all([
      supabase.from('lost_posts').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('found_items').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('found_items').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('found_items').select('id', { count: 'exact', head: true }).eq('status', 'expired'),
      supabase.from('returns').select('id', { count: 'exact', head: true }).is('cancelled_at', null),
      supabase.from('matches').select('id', { count: 'exact', head: true }).eq('state', 'suggested'),
    ]);
  const firstError = [
    lostOpen.error,
    foundOpen.error,
    foundPending.error,
    foundExpired.error,
    returnsAll.error,
    matchesSuggested.error,
  ].find(Boolean);
  if (firstError) {
    throw new Error(firstError.message);
  }
  return {
    lostOpen: lostOpen.count ?? 0,
    foundOpen: foundOpen.count ?? 0,
    foundPending: foundPending.count ?? 0,
    foundExpired: foundExpired.count ?? 0,
    returnsActive: returnsAll.count ?? 0,
    matchesSuggested: matchesSuggested.count ?? 0,
  };
}

export async function fetchAdminLostPosts(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE
): Promise<PaginatedResult<AdminLostRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('lost_posts')
    .select(
      'id, item_name, category_id, brand, colour, description, poster_name, place, lost_date, status, created_at, categories(id, name, show_photo), lost_secrets(hidden_detail), post_images(path)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as AdminLostRow[];
  return { rows, total: count ?? rows.length };
}

export async function updateFoundItem(input: {
  id: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  found_date: string;
  shelf: string;
  hidden_detail: string;
}): Promise<void> {
  const { error } = await supabase.rpc('update_found_item', {
    p_id: input.id,
    p: {
      item_name: input.item_name.trim(),
      category_id: input.category_id,
      brand: input.brand.trim(),
      colour: input.colour.trim(),
      description: input.description.trim(),
      place: input.place.trim(),
      found_date: input.found_date,
      shelf: input.shelf.trim(),
      hidden_detail: input.hidden_detail.trim(),
    },
  });
  if (error) throw new Error(error.message);
}

export async function fetchAdminFoundItems(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE
): Promise<PaginatedResult<StaffFoundRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('found_items')
    .select(
      'id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at, categories(id, name, show_photo), desks(id, name, location), found_private(hidden_detail, shelf, receipt_no, transfer_to, transfer_by), post_images(path)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as StaffFoundRow[];
  return { rows, total: count ?? rows.length };
}

export async function fetchAdminReturns(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE
): Promise<PaginatedResult<ReturnRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('returns')
    .select(
      'id, found_item_id, lost_post_id, receiver_name, college_id, department, phone, email, photo_path, verification_note, created_at, cancelled_at, cancel_reason, found_items(item_name, place)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as ReturnRow[];
  return { rows, total: count ?? rows.length };
}

export async function reopenReturn(returnId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('reopen_return', {
    p_return: returnId,
    p_reason: reason.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function disposeFoundItem(itemId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('dispose_item', {
    p_item: itemId,
    p_reason: reason.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function fetchPeople(): Promise<PersonRow[]> {
  const [{ data: allowed, error: aErr }, { data: profs, error: pErr }] = await Promise.all([
    supabase.from('allowed_users').select('email, name, role, active').order('email'),
    supabase.from('profiles').select('email, name, role, active').order('email'),
  ]);
  if (aErr) throw new Error(aErr.message);
  if (pErr) throw new Error(pErr.message);

  const map = new Map<string, PersonRow>();
  for (const a of allowed ?? []) {
    map.set(a.email, { ...a, registered: false });
  }
  for (const p of profs ?? []) {
    map.set(p.email, { ...p, registered: true });
  }
  return Array.from(map.values()).sort((x, y) => x.email.localeCompare(y.email));
}

export async function uploadStaffCsvRows(
  rows: Array<{ name: string; email: string }>
): Promise<number> {
  const { data, error } = await supabase.rpc('upload_staff', { p_rows: rows });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export async function inviteStaffMember(input: {
  name: string;
  email: string;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke('create-staff', {
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      redirectTo: `${window.location.origin}/reset`,
    },
  });
  if (error) throw new Error(error.message);
  const errMsg = (data as { error?: string } | null)?.error;
  if (errMsg) throw new Error(errMsg);
}

export async function setUserActive(email: string, active: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_user_active', {
    p_email: email,
    p_active: active,
  });
  if (error) throw new Error(error.message);
}

export async function setUserRole(email: string, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc('set_role', {
    p_email: email,
    p_role: role,
  });
  if (error) throw new Error(error.message);
}

export async function fetchAllCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, show_photo, active')
    .order('id');
  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
}

export async function fetchAllDesks(): Promise<Desk[]> {
  const { data, error } = await supabase
    .from('desks')
    .select('id, name, location, active')
    .order('id');
  if (error) throw new Error(error.message);
  return (data ?? []) as Desk[];
}

export async function upsertCategory(input: {
  id: number | null;
  name: string;
  show_photo: boolean;
  active: boolean;
}): Promise<number> {
  const { data, error } = await supabase.rpc('upsert_category', {
    p_id: input.id,
    p_name: input.name.trim(),
    p_show_photo: input.show_photo,
    p_active: input.active,
  });
  if (error) throw new Error(error.message);
  return Number(data);
}

export async function upsertDesk(input: {
  id: number | null;
  name: string;
  location: string;
  active: boolean;
}): Promise<number> {
  const { data, error } = await supabase.rpc('upsert_desk', {
    p_id: input.id,
    p_name: input.name.trim(),
    p_location: input.location.trim(),
    p_active: input.active,
  });
  if (error) throw new Error(error.message);
  return Number(data);
}

export async function fetchAuditLog(
  page = 1,
  pageSize = STAFF_ADMIN_PAGE_SIZE
): Promise<PaginatedResult<AuditLogRow>> {
  const from = Math.max(0, (page - 1) * pageSize);
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('audit_log')
    .select('id, actor, action, target, reason, at', { count: 'exact' })
    .order('id', { ascending: false })
    .range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as AuditLogRow[];
  return { rows, total: count ?? rows.length };
}

export async function exportCsvViaEdge(
  kind: 'lost' | 'found' | 'returns' | 'audit'
): Promise<string> {
  const { data, error } = await supabase.functions.invoke('export', {
    body: { kind },
  });
  if (error) throw new Error(error.message);
  return typeof data === 'string' ? data : JSON.stringify(data);
}
