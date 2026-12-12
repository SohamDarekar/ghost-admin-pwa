import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Filter, Link2, Plus, Search, Tag as TagIcon, Trash2, Users, X } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import { useLabels, useMember, useMemberEvents, useMemberList, useNewsletters } from '../api/hooks';
import type { Label, Member, Newsletter } from '../api/types';
import { Header, PullToRefresh } from '../components/layout';
import { Sheet } from '../components/Sheet';
import { useConfirm, useToast } from '../components/feedback';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Fab,
  Group,
  Pill,
  Row,
  SaveBar,
  SelectField,
  Skeleton,
  Spinner,
  TextAreaField,
  TextField,
  Toggle,
} from '../components/ui';
import { formatDate, formatNumber, formatPercent, formatRelative } from '../lib/format';
import { copyText } from '../lib/share';
import { useBeforeUnload, useDebounced, useInView } from '../lib/hooks';

// ---------- List ----------

interface Filters {
  status: '' | 'free' | 'paid' | 'comped';
  label: string;
  newsletter: string; // '' | 'subscribed' | 'unsubscribed' | slug
}
const ORDERS = [
  { value: 'created_at desc', label: 'Newest first' },
  { value: 'created_at asc', label: 'Oldest first' },
  { value: 'email_open_rate desc', label: 'Highest open rate' },
  { value: 'name asc', label: 'Name A–Z' },
];

function buildFilter(f: Filters) {
  const parts: string[] = [];
  if (f.status) parts.push(`status:${f.status}`);
  if (f.label) parts.push(`label:'${f.label}'`);
  if (f.newsletter === 'subscribed') parts.push('subscribed:true');
  else if (f.newsletter === 'unsubscribed') parts.push('subscribed:false');
  else if (f.newsletter) parts.push(`newsletters.slug:${f.newsletter}`);
  return parts.join('+');
}

export function MemberList() {
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const [filters, setFilters] = useState<Filters>({ status: '', label: '', newsletter: '' });
  const [order, setOrder] = useState('created_at desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();
  const q = useMemberList(buildFilter(filters), debounced, order);
  const members = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.meta.pagination.total;
  const sentinel = useInView<HTMLDivElement>(() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage(), !!q.hasNextPage);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['members', 'list'] }), [qc]);
  const activeFilters = Object.values(filters).filter(Boolean).length;

  return (
    <PullToRefresh onRefresh={refresh}>
      <Header title="Members" large />
      <div className="list-toolbar">
        <div className="toolbar-row">
          <div className="search">
            <Search size={20} aria-hidden />
            <input
              type="search"
              className="search-input"
              placeholder="Search name or email"
              aria-label="Search members"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoCapitalize="off"
              enterKeyHint="search"
            />
            {search && (
              <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={18} aria-hidden />
              </button>
            )}
          </div>
          <button type="button" className={`icon-btn bordered${activeFilters ? ' active' : ''}`} onClick={() => setFilterOpen(true)} aria-label={`Filter and sort${activeFilters ? `, ${activeFilters} active` : ''}`}>
            <Filter size={22} aria-hidden />
            {activeFilters > 0 && <span className="badge-count" aria-hidden />}
          </button>
        </div>
        {total != null && (
          <p className="muted list-count" aria-live="polite">
            {formatNumber(total)} {total === 1 ? 'member' : 'members'}
          </p>
        )}
      </div>
      <div className="content">
        {q.isLoading ? (
          <Skeleton rows={8} />
        ) : q.isError && !members.length ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : !members.length ? (
          <EmptyState
            icon={<Users size={36} />}
            title={search || activeFilters ? 'No members match' : 'No members yet'}
            body={search || activeFilters ? 'Try another search or clear the filters.' : 'Add your first member, or share your signup page.'}
            action={
              search || activeFilters ? (
                <Button onClick={() => (setSearch(''), setFilters({ status: '', label: '', newsletter: '' }))}>Clear filters</Button>
              ) : (
                <Button tone="primary" icon={<Plus size={20} />} onClick={() => setAdding(true)}>
                  Add member
                </Button>
              )
            }
          />
        ) : (
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.id}>
                <Link to={`/members/${m.id}`} className="member-row">
                  <Avatar name={m.name} email={m.email} src={m.avatar_image} />
                  <div className="member-row-main">
                    <span className="member-name">{m.name || m.email}</span>
                    {m.name && <span className="member-email">{m.email}</span>}
                  </div>
                  <div className="member-row-side">
                    <Pill status={m.status} />
                    <span className="muted">{formatDate(m.created_at, { day: 'numeric', month: 'short' })}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div ref={sentinel} className="sentinel" />
        {q.isFetchingNextPage && <Skeleton rows={2} />}
      </div>
      <Fab label="Add member" icon={<Plus size={24} aria-hidden />} onClick={() => setAdding(true)} />
      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} setFilters={setFilters} order={order} setOrder={setOrder} />
      <AddMemberSheet open={adding} onClose={() => setAdding(false)} />
    </PullToRefresh>
  );
}

function FilterSheet({
  open,
  onClose,
  filters,
  setFilters,
  order,
  setOrder,
}: {
  open: boolean;
  onClose: () => void;
  filters: Filters;
  setFilters: (f: Filters) => void;
  order: string;
  setOrder: (o: string) => void;
}) {
  const { data: labels = [] } = useLabels();
  const { data: newsletters = [] } = useNewsletters();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filter & sort"
      footer={
        <div className="row-buttons">
          <Button tone="ghost" onClick={() => setFilters({ status: '', label: '', newsletter: '' })}>
            Clear
          </Button>
          <Button tone="primary" onClick={onClose}>
            Show results
          </Button>
        </div>
      }
    >
      <div className="form">
        <SelectField
          label="Status"
          value={filters.status}
          onChange={(v) => setFilters({ ...filters, status: v as Filters['status'] })}
          options={[
            { value: '', label: 'Any status' },
            { value: 'free', label: 'Free' },
            { value: 'paid', label: 'Paid' },
            { value: 'comped', label: 'Complimentary' },
          ]}
        />
        <SelectField
          label="Label"
          value={filters.label}
          onChange={(v) => setFilters({ ...filters, label: v })}
          options={[{ value: '', label: 'Any label' }, ...labels.map((l) => ({ value: l.slug, label: l.name }))]}
        />
        <SelectField
          label="Newsletter"
          value={filters.newsletter}
          onChange={(v) => setFilters({ ...filters, newsletter: v })}
          options={[
            { value: '', label: 'Any' },
            { value: 'subscribed', label: 'Subscribed to any newsletter' },
            { value: 'unsubscribed', label: 'Not subscribed' },
            ...newsletters.filter((n) => n.status === 'active').map((n) => ({ value: n.slug, label: `Subscribed to ${n.name}` })),
          ]}
        />
        <SelectField label="Sort by" value={order} onChange={setOrder} options={ORDERS} />
      </div>
    </Sheet>
  );
}

function AddMemberSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  // Clear on close (not on open) so the reset can never race the first keystrokes.
  useEffect(() => {
    if (!open) {
      setName('');
      setEmail('');
      setError(null);
    }
  }, [open]);

  const add = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const { members } = await ghost<{ members: Member[] }>('/members/', { method: 'POST', body: { members: [{ name: name.trim() || null, email: email.trim() }] } });
      qc.invalidateQueries({ queryKey: ['members'] });
      toast.success('Member added');
      onClose();
      navigate(`/members/${members[0].id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add member" locked={busy}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextField label="Name" value={name} onChange={setName} autoComplete="off" data-autofocus />
        <TextField label="Email" type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" value={email} onChange={(v) => (setEmail(v), setError(null))} error={error} />
        <p className="field-hint">They'll be subscribed to your default newsletters. No welcome email is sent.</p>
        <Button tone="primary" block type="submit" loading={busy}>
          Add member
        </Button>
      </form>
    </Sheet>
  );
}

// ---------- Detail ----------

export function MemberDetail() {
  const { id } = useParams();
  const q = useMember(id);
  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data)
    return (
      <>
        <Header title="Member" back="/members" backLabel="Members" />
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      </>
    );
  return <MemberForm key={q.data.id} member={q.data} />;
}

function MemberForm({ member }: { member: Member }) {
  const [name, setName] = useState(member.name ?? '');
  const [email, setEmail] = useState(member.email);
  const [note, setNote] = useState(member.note ?? '');
  const [labels, setLabels] = useState<Array<Pick<Label, 'name'> & Partial<Label>>>(member.labels);
  const [saving, setSaving] = useState(false);
  const [labelText, setLabelText] = useState('');
  const { data: allLabels = [] } = useLabels();
  const { data: newsletters = [] } = useNewsletters();
  const events = useMemberEvents(member.id);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();

  const labelsKey = (l: Array<{ name: string }>) => l.map((x) => x.name).sort().join('|');
  const dirty = name !== (member.name ?? '') || email !== member.email || note !== (member.note ?? '') || labelsKey(labels) !== labelsKey(member.labels);
  useBeforeUnload(dirty);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state === 'blocked')
      confirm({ title: 'Discard changes?', body: "You haven't saved this member.", confirmLabel: 'Discard', danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);

  const put = async (body: Partial<Member> & Record<string, unknown>) => {
    const { members } = await ghost<{ members: Member[] }>(`/members/${member.id}/`, {
      method: 'PUT',
      body: { members: [body] },
      query: { include: 'labels,newsletters,email_recipients,subscriptions,tiers' },
    });
    qc.setQueryData(['members', 'one', member.id], members[0]);
    qc.invalidateQueries({ queryKey: ['members', 'list'] });
    return members[0];
  };

  const save = async () => {
    setSaving(true);
    try {
      await put({ name: name.trim() || null, email: email.trim(), note: note || null, labels: labels.map((l) => (l.id ? { id: l.id, name: l.name } : { name: l.name })) as Label[] });
      qc.invalidateQueries({ queryKey: ['labels'] });
      toast.success('Member saved');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Optimistic newsletter toggle
  const [subs, setSubs] = useState<Newsletter[]>(member.newsletters);
  const toggleNewsletter = async (n: Newsletter, on: boolean) => {
    const prev = subs;
    const next = on ? [...subs, n] : subs.filter((x) => x.id !== n.id);
    setSubs(next);
    try {
      await put({ newsletters: next.map((x) => ({ id: x.id })) as Newsletter[] });
    } catch (err) {
      setSubs(prev);
      toast.error(`Couldn't update subscription. ${errorMessage(err)}`);
    }
  };

  // Optimistic comp toggle
  const [comped, setComped] = useState(member.status === 'comped');
  const toggleComp = async (on: boolean) => {
    setComped(on);
    try {
      await put({ comped: on });
    } catch (err) {
      setComped(!on);
      toast.error(`Couldn't change complimentary access. ${errorMessage(err)}`);
    }
  };

  const impersonate = async () => {
    try {
      const { member_signin_urls } = await ghost<{ member_signin_urls: Array<{ url: string }> }>(`/members/${member.id}/signin_urls/`);
      await copyText(member_signin_urls[0].url);
      toast.success('Sign-in link copied. It works once and expires in 24 hours.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this member?',
      body: `${member.email} will be permanently deleted, along with their subscriptions to your newsletters. Stripe subscriptions are not cancelled.`,
      confirmLabel: 'Delete member',
      danger: true,
    });
    if (!ok) return;
    try {
      await ghost(`/members/${member.id}/`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['members'] });
      toast.success('Member deleted');
      navigate('/members', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const suggestions = useMemo(() => {
    const t = labelText.trim().toLowerCase();
    const have = new Set(labels.map((l) => l.name.toLowerCase()));
    return allLabels.filter((l) => !have.has(l.name.toLowerCase()) && (!t || l.name.toLowerCase().includes(t))).slice(0, 6);
  }, [allLabels, labels, labelText]);

  const activeNewsletters = newsletters.filter((n) => n.status === 'active');
  const suppressed = member.email_suppression?.suppressed;

  return (
    <>
      <Header title={member.name || member.email} back="/members" backLabel="Members" />
      <div className="content stack">
        <div className="member-hero">
          <Avatar name={member.name} email={member.email} src={member.avatar_image} size={72} />
          <div>
            <Pill status={comped ? 'comped' : member.status} />
            <p className="muted">Joined {formatDate(member.created_at)}{member.geolocation ? '' : ''}</p>
            {member.last_seen_at && <p className="muted">Last seen {formatRelative(member.last_seen_at)}</p>}
          </div>
        </div>

        <dl className="stat-grid">
          <div>
            <dt>Emails received</dt>
            <dd>{formatNumber(member.email_count)}</dd>
          </div>
          <div>
            <dt>Opened</dt>
            <dd>{formatNumber(member.email_opened_count)}</dd>
          </div>
          <div>
            <dt>Open rate</dt>
            <dd>{member.email_open_rate == null ? '—' : formatPercent(member.email_open_rate / 100)}</dd>
          </div>
        </dl>
        {suppressed && (
          <p className="warning-inline" role="note">
            Emails to this address are suppressed ({member.email_suppression?.info?.reason ?? 'bounced or marked as spam'}). Newsletters won't reach them.
          </p>
        )}

        <div className="form">
          <TextField label="Name" value={name} onChange={setName} />
          <TextField label="Email" type="email" inputMode="email" autoCapitalize="off" value={email} onChange={setEmail} />
          <div className="field">
            <label className="field-label" htmlFor="member-labels">
              Labels
            </label>
            <div className="tag-input">
              {labels.map((l) => (
                <span key={l.name} className="tag-token">
                  {l.name}
                  <button type="button" onClick={() => setLabels(labels.filter((x) => x.name !== l.name))} aria-label={`Remove label ${l.name}`}>
                    <X size={16} aria-hidden />
                  </button>
                </span>
              ))}
              <input
                id="member-labels"
                className="tag-input-field"
                value={labelText}
                onChange={(e) => setLabelText(e.target.value)}
                placeholder={labels.length ? '' : 'Add labels'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && labelText.trim()) {
                    e.preventDefault();
                    const match = allLabels.find((l) => l.name.toLowerCase() === labelText.trim().toLowerCase());
                    setLabels([...labels, match ?? { name: labelText.trim() }]);
                    setLabelText('');
                  }
                }}
              />
            </div>
            {(labelText || suggestions.length > 0) && (
              <div className="suggestions">
                {suggestions.map((l) => (
                  <button key={l.id} type="button" className="chip" onClick={() => (setLabels([...labels, l]), setLabelText(''))}>
                    {l.name}
                  </button>
                ))}
                {labelText.trim() && !allLabels.some((l) => l.name.toLowerCase() === labelText.trim().toLowerCase()) && (
                  <button type="button" className="chip chip-new" onClick={() => (setLabels([...labels, { name: labelText.trim() }]), setLabelText(''))}>
                    <Plus size={16} aria-hidden /> Create “{labelText.trim()}”
                  </button>
                )}
              </div>
            )}
          </div>
          <TextAreaField label="Note" value={note} onChange={setNote} counter={500} hint="Not visible to the member." />
        </div>

        {activeNewsletters.length > 0 && (
          <Group title="Newsletters">
            <div className="group-pad">
              {activeNewsletters.map((n) => (
                <Toggle key={n.id} label={n.name} checked={subs.some((s) => s.id === n.id)} onChange={(on) => toggleNewsletter(n, on)} />
              ))}
            </div>
          </Group>
        )}

        <Group title="Access" footer="Complimentary access gives this member paid content for free.">
          <div className="group-pad">
            <Toggle label="Complimentary access" checked={comped} onChange={toggleComp} disabled={member.status === 'paid'} />
          </div>
        </Group>

        <Group title="Activity">
          {events.isLoading ? (
            <Skeleton rows={3} thumb={false} />
          ) : events.isError || !events.data?.length ? (
            <p className="group-pad muted">{events.isError ? 'Activity isn’t available.' : 'No activity yet.'}</p>
          ) : (
            <ul className="activity">
              {events.data.map((e, i) => (
                <li key={i}>
                  <span>{describeEvent(e.type, e.data)}</span>
                  <time className="muted" dateTime={e.data.created_at}>
                    {formatRelative(e.data.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Group>

        <Group>
          <Row label="Copy sign-in link (impersonate)" icon={<Link2 size={20} />} onClick={impersonate} chevron={false} />
          <Row label="Delete member" icon={<Trash2 size={20} />} onClick={remove} danger chevron={false} />
        </Group>
      </div>
      <SaveBar
        visible={dirty}
        saving={saving}
        onSave={save}
        onDiscard={() => {
          setName(member.name ?? '');
          setEmail(member.email);
          setNote(member.note ?? '');
          setLabels(member.labels);
        }}
      />
    </>
  );
}

function describeEvent(type: string, data: Record<string, unknown>): string {
  const title = (data.post as { title?: string } | undefined)?.title || (data.email as { subject?: string } | undefined)?.subject;
  switch (type) {
    case 'signup_event':
      return 'Signed up';
    case 'login_event':
      return 'Logged in';
    case 'email_opened_event':
      return `Opened email${title ? ` “${title}”` : ''}`;
    case 'email_delivered_event':
      return `Received email${title ? ` “${title}”` : ''}`;
    case 'email_failed_event':
      return `Email failed${title ? ` “${title}”` : ''}`;
    case 'email_sent_event':
      return `Sent email${title ? ` “${title}”` : ''}`;
    case 'newsletter_event':
      return `${data.subscribed ? 'Subscribed to' : 'Unsubscribed from'} ${(data.newsletter as { name?: string })?.name ?? 'a newsletter'}`;
    case 'subscription_event':
      return `Subscription ${String(data.type ?? 'changed')}`;
    case 'comment_event':
      return `Commented${title ? ` on “${title}”` : ''}`;
    case 'click_event':
      return `Clicked a link${title ? ` in “${title}”` : ''}`;
    case 'feedback_event':
      return `Gave feedback${title ? ` on “${title}”` : ''}`;
    case 'email_change_event':
      return 'Changed email address';
    case 'aggregated_click_event':
      return 'Clicked links';
    default:
      return type.replace(/_/g, ' ').replace(/ event$/, '');
  }
}

// ---------- Labels management ----------

export function LabelsScreen() {
  const { data: labels, isLoading, isError, error, refetch } = useLabels();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Label | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const openEdit = (l: Label | null) => {
    setEditing(l);
    setCreating(!l);
    setName(l?.name ?? '');
  };
  const close = () => {
    setEditing(null);
    setCreating(false);
  };
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (editing) await ghost(`/labels/${editing.id}/`, { method: 'PUT', body: { labels: [{ name: name.trim() }] } });
      else await ghost('/labels/', { method: 'POST', body: { labels: [{ name: name.trim() }] } });
      qc.invalidateQueries({ queryKey: ['labels'] });
      toast.success(editing ? 'Label renamed' : 'Label created');
      close();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!editing) return;
    const ok = await confirm({
      title: `Delete “${editing.name}”?`,
      body: `It will be removed from ${editing.count?.members ?? 0} members. The members stay.`,
      confirmLabel: 'Delete label',
      danger: true,
    });
    if (!ok) return;
    try {
      await ghost(`/labels/${editing.id}/`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['labels'] });
      toast.success('Label deleted');
      close();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Header title="Member labels" back="/more" backLabel="More" />
      <div className="content">
        {isLoading ? (
          <Skeleton rows={5} thumb={false} />
        ) : isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : !labels?.length ? (
          <EmptyState icon={<TagIcon size={36} />} title="No labels yet" body="Labels help you group members." action={<Button tone="primary" onClick={() => openEdit(null)}>New label</Button>} />
        ) : (
          <Group>
            {labels.map((l) => (
              <Row key={l.id} label={l.name} detail={`${formatNumber(l.count?.members ?? 0)} members`} onClick={() => openEdit(l)} />
            ))}
          </Group>
        )}
      </div>
      <Fab label="New label" icon={<Plus size={24} aria-hidden />} onClick={() => openEdit(null)} />
      <Sheet open={!!editing || creating} onClose={close} title={editing ? 'Edit label' : 'New label'} locked={busy}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextField label="Name" value={name} onChange={setName} data-autofocus />
          <Button tone="primary" block type="submit" loading={busy} disabled={!name.trim()}>
            {editing ? 'Save' : 'Create label'}
          </Button>
          {editing && (
            <Button tone="ghost" block type="button" onClick={remove}>
              Delete label
            </Button>
          )}
        </form>
      </Sheet>
    </>
  );
}
