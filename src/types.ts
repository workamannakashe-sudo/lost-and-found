export type AppRole = 'student' | 'staff' | 'admin' | 'super_admin';

export type FoundStatus =
  | 'open'
  | 'pending'
  | 'expired'
  | 'returned'
  | 'disposed'
  | 'hidden';

export type LostStatus =
  | 'open'
  | 'closed'
  | 'returned'
  | 'expired'
  | 'hidden';

export type FeedTab = 'found' | 'lost';

export interface Profile {
  id: string;
  email: string;
  name: string;
  college_id: string | null;
  department: string | null;
  phone: string | null;
  role: AppRole;
  active: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  show_photo: boolean;
  active: boolean;
}

export interface Desk {
  id: number;
  name: string;
  location: string;
  active: boolean;
}

export interface PostImage {
  id: string;
  lost_post_id: string | null;
  found_item_id: string | null;
  path: string;
}

export interface LostPost {
  id: string;
  owner_id: string;
  poster_name: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  lost_date: string;
  status: LostStatus;
  request_id: string;
  expires_at: string;
  created_at: string;
  categories?: Pick<Category, 'id' | 'name' | 'show_photo'> | null;
  post_images?: Array<{ path: string }>;
  lost_secrets?: { hidden_detail: string } | Array<{ hidden_detail: string }> | null;
}

export interface FoundItem {
  id: string;
  item_name: string;
  category_id: number;
  brand: string;
  colour: string;
  description: string;
  place: string;
  found_date: string;
  desk_id: number;
  status: FoundStatus;
  created_at: string;
  categories?: Pick<Category, 'id' | 'name' | 'show_photo'> | null;
  desks?: Pick<Desk, 'id' | 'name' | 'location'> | null;
  post_images?: Array<{ path: string }>;
}

export interface FeedItem {
  id: string;
  kind: FeedTab;
  item_name: string;
  category_id: number;
  category_name: string;
  show_photo: boolean;
  brand: string;
  colour: string;
  description: string;
  place: string;
  event_date: string;
  status: FoundStatus | LostStatus;
  created_at: string;
  poster_name?: string;
  desk_name?: string;
  desk_location?: string;
  image_path: string | null;
}

export interface FeedFilters {
  tab: FeedTab;
  search: string;
  categoryId: string;
  place: string;
  date: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  match_id: string | null;
  message: string;
  read: boolean;
  email_status: 'pending' | 'sent' | 'failed';
  created_at: string;
}
