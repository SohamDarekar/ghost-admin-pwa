import { useCallback, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FileText, PenSquare, Plus, Search, X } from 'lucide-react';
import { usePostList, type ContentType } from '../api/hooks';
import { errorMessage } from '../api/client';
import type { Post } from '../api/types';
import { Header, PullToRefresh } from '../components/layout';
import { EmptyState, ErrorState, Fab, Pill, Segmented, Skeleton, Thumb } from '../components/ui';
import { formatDate, formatRelative } from '../lib/format';
import { useDebounced, useInView } from '../lib/hooks';

const FILTERS = {
  all: '',
  draft: 'status:draft',
  scheduled: 'status:scheduled',
  published: 'status:[published,sent]',
} as const;
type FilterKey = keyof typeof FILTERS;

export function PostList({ type }: { type: ContentType }) {
  const [params, setParams] = useSearchParams();
  const filter = (params.get('filter') as FilterKey) || 'all';
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = usePostList(type, FILTERS[filter] ?? '', debounced);
  const posts = q.data?.pages.flatMap((p) => p.items) ?? [];
  const sentinel = useInView<HTMLDivElement>(() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage(), !!q.hasNextPage);
  const noun = type === 'posts' ? 'post' : 'page';
  const title = type === 'posts' ? 'Posts' : 'Pages';

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: [type, 'list'] }), [qc, type]);
  const create = () => navigate(`/editor/${type}/new`);

  return (
    <PullToRefresh onRefresh={refresh}>
      <Header title={title} large />
      <div className="list-toolbar">
        <div className="search">
          <Search size={20} aria-hidden />
          <input
            type="search"
            className="search-input"
            placeholder={`Search ${title.toLowerCase()}`}
            aria-label={`Search ${title.toLowerCase()}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            enterKeyHint="search"
          />
          {search && (
            <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear search">
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
        <Segmented<FilterKey>
          label="Filter by status"
          value={filter}
          onChange={(v) => setParams(v === 'all' ? {} : { filter: v }, { replace: true })}
          options={[
            { value: 'all', label: 'All' },
            { value: 'draft', label: 'Drafts' },
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'published', label: 'Published' },
          ]}
        />
      </div>

      <div className="content">
        {q.isLoading ? (
          <Skeleton rows={8} />
        ) : q.isError && !posts.length ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : !posts.length ? (
          <EmptyState
            icon={type === 'posts' ? <PenSquare size={36} /> : <FileText size={36} />}
            title={search ? `No ${noun}s match “${search}”` : `No ${filter === 'all' ? '' : filter + ' '}${noun}s yet`}
            body={search ? 'Try a different word.' : `Start writing and your ${noun}s will show up here.`}
            action={
              !search && (
                <button type="button" className="btn btn-primary" onClick={create}>
                  <Plus size={20} aria-hidden /> <span>New {noun}</span>
                </button>
              )
            }
          />
        ) : (
          <ul className="post-list" aria-busy={q.isFetching || undefined}>
            {posts.map((p) => (
              <PostRow key={p.id} post={p} type={type} />
            ))}
          </ul>
        )}
        <div ref={sentinel} className="sentinel" />
        {q.isFetchingNextPage && <Skeleton rows={2} />}
      </div>
      <Fab label={`New ${noun}`} icon={<Plus size={24} aria-hidden />} onClick={create} />
    </PullToRefresh>
  );
}

function PostRow({ post, type }: { post: Post; type: ContentType }) {
  const date =
    post.status === 'scheduled'
      ? `Scheduled ${formatDate(post.published_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
      : post.status === 'draft'
        ? `Edited ${formatRelative(post.updated_at)}`
        : formatDate(post.published_at);
  const status = post.email_only ? 'sent' : post.status;
  return (
    <li>
      <Link to={`/editor/${type}/${post.id}`} className="post-row">
        <Thumb src={post.feature_image} />
        <div className="post-row-main">
          <span className="post-row-title">{post.title || '(Untitled)'}</span>
          <span className="post-row-meta">
            <Pill status={status} />
            <span>{date}</span>
          </span>
          {/* Single-author site: show tags only, no author line. */}
          {post.tags?.length ? <span className="post-row-sub">{post.tags.map((t) => t.name).join(', ')}</span> : null}
        </div>
      </Link>
    </li>
  );
}
