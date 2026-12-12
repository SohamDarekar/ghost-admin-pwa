export interface Pagination {
  page: number;
  limit: number | 'all';
  pages: number;
  total: number;
  next: number | null;
  prev: number | null;
}
export interface Meta {
  pagination: Pagination;
}

export interface Site {
  title: string;
  description: string;
  logo: string | null;
  icon: string | null;
  accent_color: string;
  locale: string;
  timezone?: string;
  url: string;
  version: string;
}

export interface Role {
  id: string;
  name: 'Owner' | 'Administrator' | 'Editor' | 'Author' | 'Contributor' | 'Super Editor' | string;
}

export interface User {
  id: string;
  name: string;
  slug: string;
  email: string;
  profile_image: string | null;
  cover_image: string | null;
  bio: string | null;
  website: string | null;
  location: string | null;
  facebook: string | null;
  twitter: string | null;
  threads?: string | null;
  bluesky?: string | null;
  mastodon?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
  instagram?: string | null;
  linkedin?: string | null;
  status: string;
  roles?: Role[];
  url?: string;
  updated_at?: string;
}

export interface Invite {
  id: string;
  email: string;
  role_id: string;
  status: string;
  expires: number;
  created_at: string;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  feature_image: string | null;
  visibility: 'public' | 'internal';
  accent_color: string | null;
  meta_title: string | null;
  meta_description: string | null;
  og_image: string | null;
  og_title: string | null;
  og_description: string | null;
  twitter_image: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  codeinjection_head: string | null;
  codeinjection_foot: string | null;
  canonical_url: string | null;
  url?: string;
  count?: { posts: number };
  updated_at?: string;
}

export interface Tier {
  id: string;
  name: string;
  slug: string;
  type: 'free' | 'paid';
  active: boolean;
}

export interface Newsletter {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'archived';
  sort_order: number;
  subscribe_on_signup?: boolean;
  count?: { members?: number; active_members?: number };
}

export type PostStatus = 'draft' | 'published' | 'scheduled' | 'sent';
export type Visibility = 'public' | 'members' | 'paid' | 'tiers';

export interface Post {
  id: string;
  uuid: string;
  title: string;
  slug: string;
  lexical: string | null;
  mobiledoc?: string | null;
  html?: string | null;
  status: PostStatus;
  visibility: Visibility;
  featured: boolean;
  feature_image: string | null;
  feature_image_alt: string | null;
  feature_image_caption: string | null;
  custom_excerpt: string | null;
  excerpt?: string | null;
  custom_template: string | null;
  canonical_url: string | null;
  codeinjection_head: string | null;
  codeinjection_foot: string | null;
  meta_title: string | null;
  meta_description: string | null;
  og_image: string | null;
  og_title: string | null;
  og_description: string | null;
  twitter_image: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  email_subject?: string | null;
  email_only?: boolean;
  email_segment?: string | null;
  newsletter?: Newsletter | null;
  email?: {
    status: string;
    email_count: number;
    delivered_count: number;
    opened_count: number;
    failed_count: number;
    track_opens: boolean;
    submitted_at: string;
  } | null;
  tags: Tag[];
  authors: User[];
  tiers?: Tier[];
  published_at: string | null;
  created_at: string;
  updated_at: string;
  url: string;
  reading_time?: number;
  count?: { clicks?: number; signups?: number; paid_conversions?: number };
}

export interface Label {
  id: string;
  name: string;
  slug: string;
  count?: { members: number };
}

export interface Member {
  id: string;
  uuid: string;
  email: string;
  name: string | null;
  note: string | null;
  status: 'free' | 'paid' | 'comped';
  labels: Label[];
  newsletters: Newsletter[];
  subscribed?: boolean;
  email_suppression?: { suppressed: boolean; info: { reason: string; timestamp: string } | null };
  email_count: number;
  email_opened_count: number;
  email_open_rate: number | null;
  avatar_image?: string | null;
  geolocation?: string | null;
  created_at: string;
  updated_at: string;
  last_seen_at?: string | null;
  comped?: boolean;
  tiers?: Tier[];
  subscriptions?: Array<{ id: string; status: string; tier?: Tier; plan?: { amount: number; currency: string; interval: string } }>;
}

export interface Setting {
  key: string;
  value: string | boolean | number | null;
}

export interface Snippet {
  id: string;
  name: string;
  lexical: string | null;
  mobiledoc: string | null;
}
