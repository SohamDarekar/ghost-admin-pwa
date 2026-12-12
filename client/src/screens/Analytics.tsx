import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, BarChart3, Share } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import type { Post } from '../api/types';
import { AreaChart } from '../components/AreaChart';
import { Header, PullToRefresh, SiteBadge } from '../components/layout';
import { useToast } from '../components/feedback';
import { EmptyState, ErrorState, Pill, Segmented, Skeleton, Thumb } from '../components/ui';
import { formatDate, formatNumber, formatPercent } from '../lib/format';
import { shareUrl } from '../lib/share';
import { usePublicSite } from '../lib/siteUrl';

// Endpoints are the ones Ghost 6 Admin's analytics overview calls
// (clients/admin-x-framework/src/api/stats.ts, clients/admin/src/analytics/hooks/*).
// Web-traffic stats need Tinybird, which isn't configured, so those cards are omitted.

type Range = '7' | '30' | '90' | 'all';
const RANGES: Array<{ value: Range; label: string }> = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'all', label: 'All time' },
];

interface MemberCountRow {
  date: string;
  paid: number;
  free: number;
  comped: number;
}
interface TopPostRow {
  post_id: string | null;
  title: string;
  free_members: number;
  paid_members: number;
  mrr: number;
  published_at: string | null;
  post_type: string | null;
  url_exists: boolean;
}
interface PostStatsRow {
  id: string;
  recipient_count: number | null;
  opened_count: number | null;
  open_rate: number | null;
  member_delta: number;
  free_members: number;
  paid_members: number;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
function rangeStart(range: Range) {
  if (range === 'all') return new Date('2013-01-01');
  const d = new Date();
  d.setDate(d.getDate() - Number(range));
  return d;
}

export function Analytics() {
  const [range, setRange] = useState<Range>('30');
  const qc = useQueryClient();
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['stats'] }), [qc]);
  return (
    <PullToRefresh onRefresh={refresh}>
      <Header title="Analytics" large />
      <div className="content stack">
        <SiteBadge />
        <Segmented<Range> label="Date range" value={range} onChange={setRange} options={RANGES} />
        <MembersCard range={range} />
        <LatestPost />
        <TopPosts range={range} />
      </div>
    </PullToRefresh>
  );
}

function MembersCard({ range }: { range: Range }) {
  const start = rangeStart(range);
  const q = useQuery({
    queryKey: ['stats', 'member_count', range],
    queryFn: async () => {
      const opening = new Date(start);
      opening.setDate(opening.getDate() - 1);
      return ghost<{ stats: MemberCountRow[]; meta: { totals: { paid: number; free: number; comped: number } } }>('/stats/member_count/', {
        query: { date_from: ymd(opening) },
      });
    },
  });

  const { series, total, delta } = useMemo(() => {
    const rows = q.data?.stats ?? [];
    const totals = q.data?.meta.totals;
    const total = totals ? totals.paid + totals.free + totals.comped : 0;
    // History rows are closing balances per changed day; fill forward to a daily series.
    const byDate = new Map(rows.map((r) => [r.date.slice(0, 10), r.paid + r.free + r.comped]));
    const series: Array<{ date: string; value: number }> = [];
    const first = range === 'all' && rows[0] ? new Date(rows[0].date) : start;
    let last = rows.length ? rows[0].paid + rows[0].free + rows[0].comped : total;
    for (const [d, v] of byDate) if (d <= ymd(first)) last = v;
    for (let d = new Date(first); d <= new Date(); d.setDate(d.getDate() + 1)) {
      const key = ymd(d);
      if (byDate.has(key)) last = byDate.get(key)!;
      series.push({ date: key, value: last });
    }
    if (series.length) series[series.length - 1].value = total || series[series.length - 1].value;
    const startVal = series[0]?.value ?? 0;
    const delta = startVal > 0 ? (total - startVal) / startVal : null;
    return { series, total, delta };
  }, [q.data, range]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="card" aria-labelledby="members-card-title">
      <div className="card-head">
        <h2 id="members-card-title" className="card-title">
          Members
        </h2>
        <Link to="/members" className="card-link">
          View all
        </Link>
      </div>
      {q.isLoading ? (
        <div className="sk sk-chart" />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="kpi">
            <span className="kpi-value">{formatNumber(total)}</span>
            {delta !== null && range !== 'all' && <Delta value={delta} />}
          </div>
          <AreaChart data={series} label="Total members" />
        </>
      )}
    </section>
  );
}

function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      {up ? <ArrowUpRight size={18} aria-hidden /> : <ArrowDownRight size={18} aria-hidden />}
      <span>
        <span className="sr-only">{up ? 'Up' : 'Down'} </span>
        {formatPercent(Math.abs(value), 1)}
      </span>
    </span>
  );
}

function LatestPost() {
  const toast = useToast();
  const publicSite = usePublicSite();
  const q = useQuery({
    queryKey: ['stats', 'latest'],
    queryFn: async () => {
      const { posts } = await ghost<{ posts: Post[] }>('/posts/', {
        query: { filter: 'status:[published,sent]', order: 'published_at DESC', limit: 1, include: 'authors,email,count.clicks' },
      });
      const post = posts[0];
      if (!post) return null;
      let stats: PostStatsRow | null = null;
      try {
        stats = (await ghost<{ stats: PostStatsRow[] }>(`/stats/posts/${post.id}/stats/`)).stats[0] ?? null;
      } catch {
        stats = null; // older Ghost or stats disabled
      }
      return { post, stats };
    },
  });

  if (q.isLoading)
    return (
      <section className="card">
        <Skeleton rows={1} />
      </section>
    );
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return null;
  const { post, stats } = q.data;
  const emailed = !!post.email && (post.email.email_count ?? 0) > 0;
  const openRate = stats?.open_rate != null ? stats.open_rate / 100 : emailed && post.email!.email_count ? post.email!.opened_count / post.email!.email_count : null;
  const signups = stats ? stats.free_members + stats.paid_members : null;

  return (
    <section className="card" aria-labelledby="latest-title">
      <div className="card-head">
        <h2 id="latest-title" className="card-title">
          Latest post
        </h2>
      </div>
      <Link to={`/editor/posts/${post.id}`} className="latest">
        <Thumb src={post.feature_image} />
        <div className="latest-main">
          <span className="latest-title">{post.title}</span>
          <span className="post-row-meta">
            <Pill status={post.email_only ? 'sent' : post.status} />
            <span>
              {post.authors?.[0]?.name} · {formatDate(post.published_at)}
            </span>
          </span>
        </div>
      </Link>
      <dl className="stat-grid">
        <div>
          <dt>Signups</dt>
          <dd>{signups == null ? '—' : formatNumber(signups)}</dd>
        </div>
        {emailed && (
          <>
            <div>
              <dt>Sent</dt>
              <dd>{formatNumber(post.email!.email_count)}</dd>
            </div>
            <div>
              <dt>Open rate</dt>
              <dd>{formatPercent(openRate)}</dd>
            </div>
          </>
        )}
      </dl>
      <div className="card-actions">
        {!post.email_only && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              const r = await shareUrl(publicSite.linkFor(post, 'post') || post.url, post.title);
              if (r === 'copied') toast.success('Link copied');
            }}
          >
            <Share size={20} aria-hidden /> <span>Share post</span>
          </button>
        )}
        <Link to={`/editor/posts/${post.id}`} className="btn btn-ghost">
          <BarChart3 size={20} aria-hidden /> <span>Open post</span>
        </Link>
      </div>
    </section>
  );
}

function TopPosts({ range }: { range: Range }) {
  const q = useQuery({
    queryKey: ['stats', 'top-posts', range],
    queryFn: async () =>
      (
        await ghost<{ stats: TopPostRow[] }>('/stats/top-posts/', {
          query: { date_from: ymd(rangeStart(range)), date_to: ymd(new Date()), order: 'free_members desc', limit: 5 },
        })
      ).stats,
  });
  const rows = (q.data ?? []).filter((r) => r.title).slice(0, 5);
  return (
    <section className="card" aria-labelledby="top-title">
      <div className="card-head">
        <h2 id="top-title" className="card-title">
          Top posts
        </h2>
        <span className="muted">by signups</span>
      </div>
      {q.isLoading ? (
        <Skeleton rows={3} thumb={false} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : !rows.length ? (
        <EmptyState icon={<BarChart3 size={32} />} title="No signups in this range" body="Posts that bring in members will show up here." />
      ) : (
        <ol className="top-list">
          {rows.map((r, i) => (
            <li key={r.post_id ?? r.title + i}>
              {r.post_id ? (
                <Link to={`/editor/${r.post_type === 'page' ? 'pages' : 'posts'}/${r.post_id}`} className="top-row">
                  <span className="top-rank">{i + 1}</span>
                  <span className="top-title">{r.title}</span>
                  <span className="top-value">{formatNumber(r.free_members + r.paid_members)}</span>
                </Link>
              ) : (
                <div className="top-row">
                  <span className="top-rank">{i + 1}</span>
                  <span className="top-title">{r.title}</span>
                  <span className="top-value">{formatNumber(r.free_members + r.paid_members)}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
