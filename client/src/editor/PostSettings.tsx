import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Copy, Eye, ExternalLink, Trash2 } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import { usePublicSite } from '../lib/siteUrl';
import { copyPost, deletePost, useAuthors, useSettings, useSite, useTiers, type ContentType } from '../api/hooks';
import type { Post, User } from '../api/types';
import { Sheet } from '../components/Sheet';
import { ImageField } from '../components/ImageField';
import { TagPicker } from '../components/TagPicker';
import { useConfirm, useToast } from '../components/feedback';
import { Button, Group, Row, SelectField, TextAreaField, TextField, Toggle } from '../components/ui';
import { formatDateTime, fromLocalInput, slugify, toLocalInput } from '../lib/format';
import type { PostPatch } from './Editor';

type View = 'main' | 'meta' | 'x' | 'facebook' | 'code' | 'preview';

interface Props {
  open: boolean;
  onClose: () => void;
  type: ContentType;
  post: Post;
  patch: PostPatch;
  setPatch: Dispatch<SetStateAction<PostPatch>>;
  onSaveNow: () => Promise<unknown>;
  onDeleted: () => void;
}

export function PostSettings({ open, onClose, type, post, patch, setPatch, onSaveNow, onDeleted }: Props) {
  const [view, setView] = useState<View>('main');
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: site } = useSite();
  const publicSite = usePublicSite();
  const { data: settings } = useSettings();
  const { data: tiers = [] } = useTiers();
  const { data: authors = [] } = useAuthors();
  const templates = useQuery({
    queryKey: ['themes', 'active'],
    queryFn: async () =>
      (await ghost<{ themes: Array<{ templates?: Array<{ filename: string; name: string; for: string[] }> }> }>('/themes/active/')).themes[0]?.templates ?? [],
    staleTime: 10 * 60_000,
  });
  const noun = type === 'posts' ? 'post' : 'page';
  const isPage = type === 'pages';

  /** Current value = local patch over server post. */
  const v = <K extends keyof Post>(k: K): Post[K] => (k in patch ? (patch as Post)[k] : post[k]);
  const set = <K extends keyof PostPatch>(k: K, value: PostPatch[K]) =>
    setPatch((p) => {
      const next = { ...p, [k]: value };
      if (JSON.stringify(value) === JSON.stringify(post[k as keyof Post])) delete next[k];
      return next;
    });
  const str = (k: keyof Post) => ((v(k) as string | null) ?? '') as string;

  const siteUrl = publicSite.url || (site?.url || '').replace(/\/$/, '');
  const publicLink = publicSite.linkFor({ slug: str('slug') }, isPage ? 'page' : 'post');
  const metaTitle = str('meta_title') || v('title') || '';
  const metaDesc = str('meta_description') || str('custom_excerpt') || '';
  const visibility = v('visibility');
  const paidEnabled = settings?.paid_members_enabled === true;
  const membersOn = settings?.members_signup_access !== 'none';
  const templateOptions = useMemo(
    () => [
      { value: '', label: 'Default' },
      ...(templates.data ?? [])
        .filter((t) => t.for?.includes(isPage ? 'page' : 'post') || (!t.for && t.filename.startsWith('custom-')))
        .map((t) => ({ value: t.filename, label: t.name })),
    ],
    [templates.data, isPage],
  );

  const dirtyNote = post.status === 'draft' ? 'Changes save automatically.' : `Tap Update to apply these changes to the live ${noun}.`;

  const duplicate = async () => {
    try {
      await onSaveNow().catch(() => null);
      const copy = await copyPost(type, post.id);
      qc.invalidateQueries({ queryKey: [type, 'list'] });
      onClose();
      toast.success(`${noun[0].toUpperCase() + noun.slice(1)} duplicated`);
      navigate(`/editor/${type}/${copy.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async () => {
    const ok = await confirm({
      title: `Delete this ${noun}?`,
      body: `“${post.title || 'Untitled'}” will be permanently deleted${post.status === 'published' ? ' and removed from your site' : ''}. This can't be undone.`,
      confirmLabel: `Delete ${noun}`,
      danger: true,
    });
    if (!ok) return;
    try {
      await deletePost(type, post.id);
      qc.invalidateQueries({ queryKey: [type, 'list'] });
      onClose();
      toast.success(`${noun[0].toUpperCase() + noun.slice(1)} deleted`);
      onDeleted();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const back = (
    <button type="button" className="back-btn" onClick={() => setView('main')}>
      <ChevronLeft size={24} aria-hidden />
      <span>Settings</span>
    </button>
  );
  const titles: Record<View, string> = {
    main: `${noun[0].toUpperCase() + noun.slice(1)} settings`,
    meta: 'Meta data',
    x: 'X card',
    facebook: 'Facebook card',
    code: 'Code injection',
    preview: 'Preview',
  };

  return (
    <Sheet
      open={open}
      onClose={() => {
        setView('main');
        onClose();
      }}
      title={titles[view]}
      tall
      leading={view !== 'main' ? back : undefined}
      footer={view !== 'preview' && Object.keys(patch).length > 0 ? <p className="sheet-note">{dirtyNote}</p> : undefined}
    >
      {view === 'main' && (
        <div className="form">
          <TextField
            label={`${noun[0].toUpperCase() + noun.slice(1)} URL`}
            value={str('slug')}
            onChange={(s) => set('slug', s)}
            onBlur={(e) => set('slug', slugify(e.target.value) || post.slug)}
            autoCapitalize="off"
            autoCorrect="off"
            hint={publicLink || `${siteUrl}/${str('slug')}/`}
          />
          <TextField
            label="Publish date"
            type="datetime-local"
            value={toLocalInput(v('published_at') || undefined)}
            onChange={(s) => s && set('published_at', fromLocalInput(s))}
            hint={v('published_at') ? formatDateTime(v('published_at')) : 'Set when you publish'}
          />
          <TagPicker value={v('tags') ?? []} onChange={(tags) => set('tags', tags as Post['tags'])} />
          <TextAreaField label="Excerpt" value={str('custom_excerpt')} onChange={(s) => set('custom_excerpt', s || null)} counter={300} />

          <ImageField label="Feature image" value={v('feature_image')} onChange={(url) => set('feature_image', url)} />
          {v('feature_image') && (
            <>
              <TextField label="Image alt text" value={str('feature_image_alt')} onChange={(s) => set('feature_image_alt', s || null)} hint="Describe the image for screen readers." />
              <TextField label="Image caption" value={str('feature_image_caption')} onChange={(s) => set('feature_image_caption', s || null)} />
            </>
          )}

          {membersOn && (
            <SelectField
              label={`${noun[0].toUpperCase() + noun.slice(1)} access`}
              value={visibility}
              onChange={(s) => set('visibility', s as Post['visibility'])}
              options={[
                { value: 'public', label: 'Public' },
                { value: 'members', label: 'Members only' },
                ...(paidEnabled
                  ? [
                      { value: 'paid', label: 'Paid-members only' },
                      { value: 'tiers', label: 'Specific tiers' },
                    ]
                  : []),
              ]}
            />
          )}
          {visibility === 'tiers' && (
            <fieldset className="field">
              <legend className="field-label">Tiers</legend>
              {tiers
                .filter((t) => t.type === 'paid')
                .map((t) => {
                  const selected = (v('tiers') ?? []).some((x) => x.id === t.id);
                  return (
                    <Toggle
                      key={t.id}
                      label={t.name}
                      checked={selected}
                      onChange={(on) => set('tiers', on ? [...(v('tiers') ?? []), t] : (v('tiers') ?? []).filter((x) => x.id !== t.id))}
                    />
                  );
                })}
            </fieldset>
          )}

          {!isPage && <Toggle label={`Feature this ${noun}`} checked={!!v('featured')} onChange={(b) => set('featured', b)} />}

          <AuthorsField value={v('authors') ?? []} all={authors} onChange={(a) => set('authors', a)} />

          {templateOptions.length > 1 && (
            <SelectField label="Template" value={str('custom_template')} onChange={(s) => set('custom_template', s || null)} options={templateOptions} />
          )}

          <Group>
            <Row label="Preview" icon={<Eye size={20} />} onClick={() => setView('preview')} />
            {post.status !== 'draft' && post.url && <Row label="View on site" icon={<ExternalLink size={20} />} to={publicSite.linkFor(post, isPage ? 'page' : 'post') || post.url} external />}
            <Row label="Meta data" detail={str('meta_title') || str('meta_description') ? 'Set' : 'Default'} onClick={() => setView('meta')} />
            <Row label="X card" detail={str('twitter_title') || str('twitter_image') ? 'Set' : 'Default'} onClick={() => setView('x')} />
            <Row label="Facebook card" detail={str('og_title') || str('og_image') ? 'Set' : 'Default'} onClick={() => setView('facebook')} />
            <Row label="Code injection" detail={str('codeinjection_head') || str('codeinjection_foot') ? 'Set' : undefined} onClick={() => setView('code')} />
          </Group>

          <Group>
            <Row label={`Duplicate ${noun}`} icon={<Copy size={20} />} onClick={duplicate} chevron={false} />
            <Row label={`Delete ${noun}`} icon={<Trash2 size={20} />} onClick={remove} danger chevron={false} />
          </Group>
        </div>
      )}

      {view === 'meta' && (
        <div className="form">
          <div className="google-preview" aria-label="Search result preview">
            <span className="gp-url">{(publicLink || siteUrl).replace(/^https?:\/\//, '').split('/').filter(Boolean).join(' › ')}</span>
            <span className="gp-title">{metaTitle}</span>
            <span className="gp-desc">{metaDesc || 'No description yet. Search engines will use an excerpt of the text.'}</span>
          </div>
          <TextField label="Meta title" value={str('meta_title')} onChange={(s) => set('meta_title', s || null)} placeholder={v('title')} hint={`Recommended: 60 characters. You've used ${metaTitle.length}.`} />
          <TextAreaField label="Meta description" value={str('meta_description')} onChange={(s) => set('meta_description', s || null)} counter={145} placeholder={str('custom_excerpt')} />
          <TextField label="Canonical URL" type="url" inputMode="url" autoCapitalize="off" value={str('canonical_url')} onChange={(s) => set('canonical_url', s || null)} />
        </div>
      )}

      {view === 'x' && (
        <SocialCard prefix="twitter" v={v} str={str} set={set} fallbackTitle={metaTitle} fallbackDesc={metaDesc} />
      )}
      {view === 'facebook' && <SocialCard prefix="og" v={v} str={str} set={set} fallbackTitle={metaTitle} fallbackDesc={metaDesc} />}

      {view === 'code' && (
        <div className="form">
          <TextAreaField label={`${noun[0].toUpperCase() + noun.slice(1)} header`} mono value={str('codeinjection_head')} onChange={(s) => set('codeinjection_head', s || null)} hint="Code here is injected into the {{ghost_head}} tag of this page." />
          <TextAreaField label={`${noun[0].toUpperCase() + noun.slice(1)} footer`} mono value={str('codeinjection_foot')} onChange={(s) => set('codeinjection_foot', s || null)} hint="Code here is injected into the {{ghost_foot}} tag of this page." />
        </div>
      )}

      {view === 'preview' && <Preview type={type} id={post.id} title={v('title')} />}
    </Sheet>
  );
}

function SocialCard({
  prefix,
  str,
  set,
  v,
  fallbackTitle,
  fallbackDesc,
}: {
  prefix: 'twitter' | 'og';
  str: (k: keyof Post) => string;
  set: <K extends keyof PostPatch>(k: K, value: PostPatch[K]) => void;
  v: <K extends keyof Post>(k: K) => Post[K];
  fallbackTitle: string;
  fallbackDesc: string;
}) {
  const img = `${prefix}_image` as const;
  const title = `${prefix}_title` as const;
  const desc = `${prefix}_description` as const;
  return (
    <div className="form">
      <div className="social-preview">
        {(str(img) || v('feature_image')) && <img src={str(img) || v('feature_image')!} alt="" />}
        <div className="social-preview-text">
          <strong>{str(title) || fallbackTitle}</strong>
          <span>{str(desc) || fallbackDesc}</span>
        </div>
      </div>
      <ImageField label="Image" value={v(img)} onChange={(url) => set(img, url)} />
      <TextField label="Title" value={str(title)} onChange={(s) => set(title, s || null)} placeholder={fallbackTitle} />
      <TextAreaField label="Description" value={str(desc)} onChange={(s) => set(desc, s || null)} placeholder={fallbackDesc} />
    </div>
  );
}

function AuthorsField({ value, all, onChange }: { value: User[]; all: User[]; onChange: (a: User[]) => void }) {
  const ids = new Set(value.map((a) => a.id));
  return (
    <fieldset className="field">
      <legend className="field-label">Authors</legend>
      <div className="chips">
        {all.map((u) => (
          <button
            key={u.id}
            type="button"
            className={`chip${ids.has(u.id) ? ' chip-on' : ''}`}
            aria-pressed={ids.has(u.id)}
            onClick={() => {
              if (ids.has(u.id)) {
                if (value.length > 1) onChange(value.filter((a) => a.id !== u.id));
              } else onChange([...value, u]);
            }}
          >
            {u.name}
          </button>
        ))}
      </div>
      <p className="field-hint">A post needs at least one author.</p>
    </fieldset>
  );
}

/** Renders the last saved HTML in a sandboxed frame. */
function Preview({ type, id, title }: { type: ContentType; id: string; title: string }) {
  const q = useQuery({
    queryKey: [type, 'preview', id],
    queryFn: async () => (await ghost<Record<string, Post[]>>(`/${type}/${id}/`, { query: { formats: 'html', fields: 'html,title,feature_image' } }))[type][0],
    staleTime: 0,
  });
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const doc = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    body{font:18px/1.6 Georgia,serif;margin:0;padding:20px;color:${dark ? '#FAFAFA' : '#09090B'};background:${dark ? '#0A0A0B' : '#fff'};}
    h1{font:700 30px/1.2 Inter,system-ui,sans-serif;margin:0 0 16px}img,video,iframe{max-width:100%;height:auto}figure{margin:24px 0}
    a{color:inherit}pre{overflow:auto}.kg-width-wide,.kg-width-full{margin-left:0;margin-right:0}
  </style></head><body><h1>${escapeHtml(q.data?.title ?? title)}</h1>${q.data?.feature_image ? `<img src="${q.data.feature_image}" alt="">` : ''}${q.data?.html ?? ''}</body></html>`;
  return (
    <div className="preview">
      <p className="field-hint">Shows the last saved version.</p>
      {q.isLoading ? <p className="muted">Loading preview…</p> : <iframe title="Post preview" sandbox="allow-popups" srcDoc={doc} className="preview-frame" />}
      <Button tone="ghost" onClick={() => q.refetch()}>
        Refresh preview
      </Button>
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
