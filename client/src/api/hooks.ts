import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { ghost, setGhostVersion, type Query } from './client';
import type {
  Invite,
  Label,
  Member,
  Meta,
  Newsletter,
  Post,
  Role,
  Setting,
  Site,
  Snippet,
  Tag,
  Tier,
  User,
} from './types';

// ---------- Site / session ----------

export function useSite() {
  return useQuery({
    queryKey: ['site'],
    queryFn: async () => {
      const { site } = await ghost<{ site: Site }>('/site/', { silent401: true });
      setGhostVersion(site.version);
      return site;
    },
    staleTime: 10 * 60_000,
  });
}

export function useMe(enabled = true) {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => (await ghost<{ users: User[] }>('/users/me/', { query: { include: 'roles' }, silent401: true })).users[0],
    retry: false,
    staleTime: 5 * 60_000,
    enabled,
  });
}

// ---------- Settings ----------

export type SettingsMap = Record<string, Setting['value']>;
export function toMap(settings: Setting[]): SettingsMap {
  return Object.fromEntries(settings.map((s) => [s.key, s.value]));
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => toMap((await ghost<{ settings: Setting[] }>('/settings/', { query: { group: undefined } })).settings),
    staleTime: 60_000,
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (changes: SettingsMap) =>
      toMap(
        (
          await ghost<{ settings: Setting[] }>('/settings/', {
            method: 'PUT',
            body: { settings: Object.entries(changes).map(([key, value]) => ({ key, value })) },
          })
        ).settings,
      ),
    onSuccess: (map) => {
      qc.setQueryData(['settings'], map);
      qc.invalidateQueries({ queryKey: ['site'] });
    },
  });
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: async () => (await ghost<{ config: Record<string, unknown> }>('/config/')).config,
    staleTime: 10 * 60_000,
  });
}

// ---------- Infinite list helper ----------

export interface PageOf<T> {
  items: T[];
  meta: Meta;
}

export function useInfiniteList<T>(key: QueryKey, path: string, resource: string, query: Query, enabled = true) {
  return useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    enabled,
    queryFn: async ({ pageParam, signal }) => {
      const data = await ghost<Record<string, unknown> & { meta: Meta }>(path, {
        query: { ...query, page: pageParam },
        signal,
      });
      return { items: data[resource] as T[], meta: data.meta } satisfies PageOf<T>;
    },
    getNextPageParam: (last) => last.meta?.pagination?.next ?? undefined,
    placeholderData: keepPreviousData,
  });
}

// ---------- Posts / pages ----------

export type ContentType = 'posts' | 'pages';
export const POST_INCLUDES = 'tags,authors,authors.roles,email,tiers,newsletter,count.clicks';
export const POST_FORMATS = 'mobiledoc,lexical';

export function usePostList(type: ContentType, filter: string, search: string) {
  const filters = [filter];
  if (search.trim()) filters.push(`title:~'${search.trim().replace(/'/g, "\\'")}'`);
  return useInfiniteList<Post>([type, 'list', filter, search], `/${type}/`, type, {
    limit: 20,
    fields: 'id,uuid,title,slug,status,feature_image,published_at,updated_at,created_at,visibility,featured,email_only,url',
    include: 'tags,authors',
    filter: filters.filter(Boolean).join('+') || undefined,
    order: filter.includes('scheduled') ? 'published_at asc' : filter.includes('draft') ? 'updated_at desc' : 'published_at desc',
  });
}

export function usePost(type: ContentType, id: string | undefined) {
  return useQuery({
    queryKey: [type, 'one', id],
    enabled: !!id,
    queryFn: async () =>
      (await ghost<Record<string, Post[]>>(`/${type}/${id}/`, { query: { formats: POST_FORMATS, include: POST_INCLUDES } }))[type][0],
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export interface PostWriteParams {
  newsletter?: string;
  email_segment?: string;
  save_revision?: boolean;
}

export async function savePost(
  type: ContentType,
  post: Partial<Post> & { id?: string },
  params: PostWriteParams = {},
): Promise<Post> {
  const query: Query = { formats: POST_FORMATS, include: POST_INCLUDES };
  if (params.newsletter) {
    query.newsletter = params.newsletter;
    if (params.email_segment) query.email_segment = params.email_segment;
  }
  if (params.save_revision) query.save_revision = 'true';
  const body = { [type]: [serializePost(post)] };
  const res = post.id
    ? await ghost<Record<string, Post[]>>(`/${type}/${post.id}/`, { method: 'PUT', query, body })
    : await ghost<Record<string, Post[]>>(`/${type}/`, { method: 'POST', query, body });
  return res[type][0];
}

/** Relations are sent as minimal objects, like Ghost Admin does. */
function serializePost(post: Partial<Post>) {
  const out: Record<string, unknown> = { ...post };
  if (post.tags) out.tags = post.tags.map((t) => (t.id ? { id: t.id, name: t.name, slug: t.slug } : { name: t.name }));
  if (post.authors) out.authors = post.authors.map((a) => ({ id: a.id }));
  if (post.tiers) out.tiers = post.tiers.map((t) => ({ id: t.id }));
  delete out.newsletter;
  delete out.email;
  delete out.count;
  delete out.url;
  delete out.uuid;
  delete out.excerpt;
  delete out.reading_time;
  delete out.html;
  return out;
}

export async function copyPost(type: ContentType, id: string): Promise<Post> {
  return (await ghost<Record<string, Post[]>>(`/${type}/${id}/copy/`, { method: 'POST', query: { formats: POST_FORMATS } }))[type][0];
}

export async function deletePost(type: ContentType, id: string) {
  await ghost(`/${type}/${id}/`, { method: 'DELETE' });
}

// ---------- Tags ----------

export function useTagList(visibility: 'public' | 'internal') {
  return useInfiniteList<Tag>(['tags', 'list', visibility], '/tags/', 'tags', {
    limit: 30,
    filter: `visibility:${visibility}`,
    include: 'count.posts',
    order: 'name asc',
  });
}

export function useAllTags() {
  return useQuery({
    queryKey: ['tags', 'all'],
    queryFn: async () => (await ghost<{ tags: Tag[] }>('/tags/', { query: { limit: 'all', fields: 'id,name,slug,visibility' } })).tags,
    staleTime: 60_000,
  });
}

export function useTag(id: string | undefined) {
  return useQuery({
    queryKey: ['tags', 'one', id],
    enabled: !!id,
    queryFn: async () => (await ghost<{ tags: Tag[] }>(`/tags/${id}/`, { query: { include: 'count.posts' } })).tags[0],
  });
}

// ---------- Members ----------

export function useMemberList(filter: string, search: string, order: string) {
  return useInfiniteList<Member>(['members', 'list', filter, search, order], '/members/', 'members', {
    limit: 30,
    include: 'labels,newsletters',
    filter: filter || undefined,
    search: search.trim() || undefined,
    order,
  });
}

export function useMember(id: string | undefined) {
  return useQuery({
    queryKey: ['members', 'one', id],
    enabled: !!id,
    queryFn: async () =>
      (await ghost<{ members: Member[] }>(`/members/${id}/`, { query: { include: 'labels,newsletters,email_recipients,subscriptions,tiers' } })).members[0],
  });
}

export function useMemberEvents(id: string | undefined) {
  return useQuery({
    queryKey: ['members', 'events', id],
    enabled: !!id,
    retry: false,
    queryFn: async () =>
      (
        await ghost<{ events: Array<{ type: string; data: Record<string, unknown> & { created_at: string } }> }>(
          '/members/events/',
          { query: { limit: 20, filter: `data.member_id:'${id}'` } },
        )
      ).events,
  });
}

export function useLabels() {
  return useQuery({
    queryKey: ['labels'],
    queryFn: async () => (await ghost<{ labels: Label[] }>('/labels/', { query: { limit: 'all', include: 'count.members' } })).labels,
    staleTime: 30_000,
  });
}

export function useNewsletters() {
  return useQuery({
    queryKey: ['newsletters'],
    queryFn: async () =>
      (await ghost<{ newsletters: Newsletter[] }>('/newsletters/', { query: { limit: 'all', include: 'count.active_members' } })).newsletters,
    staleTime: 60_000,
  });
}

export function useTiers() {
  return useQuery({
    queryKey: ['tiers'],
    queryFn: async () => (await ghost<{ tiers: Tier[] }>('/tiers/', { query: { limit: 'all', filter: 'active:true' } })).tiers,
    staleTime: 5 * 60_000,
  });
}

// ---------- Staff ----------

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => (await ghost<{ users: User[] }>('/users/', { query: { limit: 'all', include: 'roles' } })).users,
  });
}

export function useInvites() {
  return useQuery({
    queryKey: ['invites'],
    queryFn: async () => (await ghost<{ invites: Invite[] }>('/invites/', { query: { limit: 'all' } })).invites,
  });
}

export function useRoles() {
  return useQuery({
    queryKey: ['roles', 'assign'],
    queryFn: async () => (await ghost<{ roles: Role[] }>('/roles/', { query: { permissions: 'assign' } })).roles,
  });
}

export function useAuthors() {
  return useQuery({
    queryKey: ['users', 'authors'],
    queryFn: async () =>
      (await ghost<{ users: User[] }>('/users/', { query: { limit: 'all', fields: 'id,name,slug,profile_image', filter: 'status:-inactive' } })).users,
    staleTime: 5 * 60_000,
  });
}

// ---------- Snippets ----------

export function useSnippets() {
  return useQuery({
    queryKey: ['snippets'],
    queryFn: async () => (await ghost<{ snippets: Snippet[] }>('/snippets/', { query: { limit: 'all', formats: 'mobiledoc,lexical' } })).snippets,
    staleTime: 60_000,
  });
}
