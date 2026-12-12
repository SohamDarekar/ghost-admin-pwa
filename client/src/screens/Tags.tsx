import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, useBlocker } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Tags as TagsIcon } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import { useTag, useTagList } from '../api/hooks';
import type { Tag } from '../api/types';
import { Header, PullToRefresh } from '../components/layout';
import { ImageField } from '../components/ImageField';
import { useConfirm, useToast } from '../components/feedback';
import { Button, EmptyState, ErrorState, Fab, Group, Row, SaveBar, Segmented, Skeleton, Spinner, TextAreaField, TextField } from '../components/ui';
import { formatNumber, slugify } from '../lib/format';
import { useBeforeUnload, useInView } from '../lib/hooks';

export function TagList() {
  const [params, setParams] = useSearchParams();
  const vis = (params.get('type') as 'public' | 'internal') || 'public';
  const q = useTagList(vis);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tags = q.data?.pages.flatMap((p) => p.items) ?? [];
  const sentinel = useInView<HTMLDivElement>(() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage(), !!q.hasNextPage);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['tags'] }), [qc]);

  return (
    <PullToRefresh onRefresh={refresh}>
      <Header title="Tags" back="/more" backLabel="More" />
      <div className="list-toolbar">
        <Segmented
          label="Tag type"
          value={vis}
          onChange={(v) => setParams(v === 'public' ? {} : { type: v }, { replace: true })}
          options={[
            { value: 'public', label: 'Public tags' },
            { value: 'internal', label: 'Internal tags' },
          ]}
        />
      </div>
      <div className="content">
        {q.isLoading ? (
          <Skeleton rows={8} thumb={false} />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : !tags.length ? (
          <EmptyState
            icon={<TagsIcon size={36} />}
            title={vis === 'public' ? 'No public tags yet' : 'No internal tags yet'}
            body={vis === 'internal' ? 'Internal tags start with # and are never shown on your site.' : 'Tags help readers find related posts.'}
            action={
              <Button tone="primary" onClick={() => navigate('/tags/new')} icon={<Plus size={20} />}>
                New tag
              </Button>
            }
          />
        ) : (
          <Group>
            {tags.map((t) => (
              <Row key={t.id} to={`/tags/${t.id}`} icon={<span className="tag-swatch" style={{ background: t.accent_color || 'var(--color-border-strong)' }} />} label={t.name} detail={`${formatNumber(t.count?.posts ?? 0)} ${t.count?.posts === 1 ? 'post' : 'posts'}`} />
            ))}
          </Group>
        )}
        <div ref={sentinel} className="sentinel" />
      </div>
      <Fab label="New tag" icon={<Plus size={24} aria-hidden />} onClick={() => navigate('/tags/new')} />
    </PullToRefresh>
  );
}

const EMPTY_TAG: Partial<Tag> = { name: '', slug: '', description: '', accent_color: '', feature_image: null };
const FIELDS: Array<keyof Tag> = [
  'name', 'slug', 'description', 'accent_color', 'feature_image', 'meta_title', 'meta_description', 'canonical_url',
  'og_image', 'og_title', 'og_description', 'twitter_image', 'twitter_title', 'twitter_description', 'codeinjection_head', 'codeinjection_foot',
];

export function TagEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const q = useTag(isNew ? undefined : id);
  if (!isNew && q.isLoading) return <Spinner />;
  if (!isNew && q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return <TagForm key={id} initial={isNew ? EMPTY_TAG : q.data!} isNew={isNew} />;
}

function TagForm({ initial, isNew }: { initial: Partial<Tag>; isNew: boolean }) {
  const [tag, setTag] = useState<Partial<Tag>>(initial);
  const [section, setSection] = useState<'basic' | 'meta' | 'social' | 'code'>('basic');
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const dirty = FIELDS.some((k) => (tag[k] ?? '') !== (initial[k] ?? ''));
  useBeforeUnload(dirty);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state === 'blocked')
      confirm({ title: 'Discard changes?', body: "You haven't saved this tag.", confirmLabel: 'Discard', danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);

  const set = (k: keyof Tag, v: unknown) => setTag((t) => ({ ...t, [k]: v }));
  const s = (k: keyof Tag) => (tag[k] as string | null) ?? '';

  const save = async () => {
    if (!tag.name?.trim()) {
      setNameError('Give the tag a name.');
      setSection('basic');
      return;
    }
    setSaving(true);
    try {
      const body = Object.fromEntries(FIELDS.map((k) => [k, tag[k] === '' ? null : tag[k]]));
      if (!body.slug) delete body.slug;
      const res = isNew
        ? await ghost<{ tags: Tag[] }>('/tags/', { method: 'POST', body: { tags: [body] } })
        : await ghost<{ tags: Tag[] }>(`/tags/${initial.id}/`, { method: 'PUT', body: { tags: [{ ...body, updated_at: initial.updated_at }] } });
      qc.invalidateQueries({ queryKey: ['tags'] });
      toast.success(isNew ? 'Tag created' : 'Tag saved');
      setTag(res.tags[0]);
      navigate(isNew ? `/tags/${res.tags[0].id}` : '/tags', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const posts = initial.count?.posts ?? 0;
    const ok = await confirm({
      title: `Delete “${initial.name}”?`,
      body: posts ? `It will be removed from ${posts} ${posts === 1 ? 'post' : 'posts'}. The posts themselves stay.` : 'This tag isn’t used by any posts.',
      confirmLabel: 'Delete tag',
      danger: true,
    });
    if (!ok) return;
    try {
      await ghost(`/tags/${initial.id}/`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['tags'] });
      toast.success('Tag deleted');
      setTag(initial); // not dirty
      navigate('/tags', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Header
        title={isNew ? 'New tag' : initial.name || 'Tag'}
        back="/tags"
        backLabel="Tags"
        actions={
          <Button tone="primary" className="btn-sm" onClick={save} loading={saving} disabled={!dirty && !isNew}>
            Save
          </Button>
        }
      />
      <div className="list-toolbar">
        <Segmented
          label="Section"
          value={section}
          onChange={setSection}
          options={[
            { value: 'basic', label: 'Basics' },
            { value: 'meta', label: 'Meta' },
            { value: 'social', label: 'Social' },
            { value: 'code', label: 'Code' },
          ]}
        />
      </div>
      <div className="content form">
        {section === 'basic' && (
          <>
            <TextField
              label="Name"
              value={s('name')}
              onChange={(v) => {
                setNameError(null);
                set('name', v);
                if (isNew || !initial.slug) set('slug', slugify(v.replace(/^#/, 'hash-')));
              }}
              error={nameError}
              hint="Start with # to make an internal tag."
              autoFocus={isNew}
            />
            <TextField label="Slug" value={s('slug')} onChange={(v) => set('slug', v)} autoCapitalize="off" autoCorrect="off" />
            <div className="field">
              <label className="field-label" htmlFor="tag-color">
                Colour
              </label>
              <div className="color-row">
                <input id="tag-color" type="color" className="color-input" value={s('accent_color') || '#888888'} onChange={(e) => set('accent_color', e.target.value)} />
                <input className="input" value={s('accent_color')} onChange={(e) => set('accent_color', e.target.value)} placeholder="#15171A" aria-label="Colour hex value" autoCapitalize="off" />
              </div>
            </div>
            <TextAreaField label="Description" value={s('description')} onChange={(v) => set('description', v)} counter={500} />
            <ImageField label="Feature image" value={tag.feature_image} onChange={(url) => set('feature_image', url)} />
            {!isNew && initial.count && <p className="muted">Used by {formatNumber(initial.count.posts)} {initial.count.posts === 1 ? 'post' : 'posts'}.</p>}
          </>
        )}
        {section === 'meta' && (
          <>
            <TextField label="Meta title" value={s('meta_title')} onChange={(v) => set('meta_title', v)} placeholder={s('name')} />
            <TextAreaField label="Meta description" value={s('meta_description')} onChange={(v) => set('meta_description', v)} counter={145} />
            <TextField label="Canonical URL" type="url" inputMode="url" value={s('canonical_url')} onChange={(v) => set('canonical_url', v)} autoCapitalize="off" />
          </>
        )}
        {section === 'social' && (
          <>
            <h2 className="section-title">X card</h2>
            <ImageField label="X image" value={tag.twitter_image} onChange={(u) => set('twitter_image', u)} />
            <TextField label="X title" value={s('twitter_title')} onChange={(v) => set('twitter_title', v)} />
            <TextAreaField label="X description" value={s('twitter_description')} onChange={(v) => set('twitter_description', v)} />
            <h2 className="section-title">Facebook card</h2>
            <ImageField label="Facebook image" value={tag.og_image} onChange={(u) => set('og_image', u)} />
            <TextField label="Facebook title" value={s('og_title')} onChange={(v) => set('og_title', v)} />
            <TextAreaField label="Facebook description" value={s('og_description')} onChange={(v) => set('og_description', v)} />
          </>
        )}
        {section === 'code' && (
          <>
            <TextAreaField label="Tag header" mono value={s('codeinjection_head')} onChange={(v) => set('codeinjection_head', v)} />
            <TextAreaField label="Tag footer" mono value={s('codeinjection_foot')} onChange={(v) => set('codeinjection_foot', v)} />
          </>
        )}
        {!isNew && (
          <Group>
            {initial.url && initial.visibility === 'public' && <Row label="View tag on site" to={initial.url} external />}
            <Row label="Delete tag" onClick={remove} danger chevron={false} />
          </Group>
        )}
      </div>
      <SaveBar visible={dirty} saving={saving} onSave={save} onDiscard={() => setTag(initial)} />
    </>
  );
}
