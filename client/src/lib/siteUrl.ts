import { useQuery } from '@tanstack/react-query';
import { useSite } from '../api/hooks';

/** Where readers see the site. Comes from the server's SITE_URL / SITE_*_PATH env. */
export interface PublicSite {
  url: string;
  postPath: string;
  pagePath: string;
}

export function usePublicSite() {
  const site = useSite();
  const cfg = useQuery({
    queryKey: ['app-config'],
    queryFn: async () => {
      const res = await fetch('/app-config.json', { cache: 'no-store' });
      if (!res.ok) return null;
      return ((await res.json()) as { site: PublicSite | null }).site;
    },
    staleTime: Infinity,
    retry: 1,
  });
  const fallback = site.data?.url?.replace(/\/$/, '');
  return {
    url: cfg.data?.url || fallback || '',
    /** Public URL of a post/page, or null if it has no slug yet. */
    linkFor: (item: { slug?: string; url?: string; type?: string }, type: 'post' | 'page' = item.type === 'page' ? 'page' : 'post') => {
      const c = cfg.data;
      if (!c || !item.slug) return item.url || null;
      const path = (type === 'page' ? c.pagePath : c.postPath).replace('{slug}', encodeURIComponent(item.slug));
      return c.url + path;
    },
  };
}
