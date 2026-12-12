import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KoenigComposer, KoenigEditor, WordCountPlugin } from '@tryghost/koenig-lexical';
import '@tryghost/koenig-lexical/style.css';
import '../styles/koenig-min16.css';
import { ghost } from '../api/client';
import { useConfig, useSettings, useSite, useSnippets, type ContentType, type SettingsMap } from '../api/hooks';
import type { Label, Post, Snippet } from '../api/types';
import { fileTypes, uploadFile, validateExtension, type UploadType } from '../api/upload';
import { useQueryClient } from '@tanstack/react-query';

// ---------- File uploader (same contract as Ghost Admin's useKoenigFileUpload) ----------

interface UploadError {
  fileName: string;
  message: string;
}

function useFileUpload(type: UploadType = 'image') {
  const [progress, setProgress] = useState(0);
  const [isLoading, setLoading] = useState(false);
  const [errors, setErrors] = useState<UploadError[]>([]);
  const [filesNumber, setFilesNumber] = useState(0);
  const tracker = useRef(new Map<File, number>());

  const upload = useCallback(
    async (files: FileList | ReadonlyArray<File> = [], options: { formData?: Record<string, string | Blob> } = {}) => {
      const list = Array.from(files);
      setFilesNumber(list.length);
      setLoading(true);
      setErrors([]);
      const invalid = list
        .map((f) => ({ fileName: f.name, message: validateExtension(type, f.name) }))
        .filter((e): e is UploadError => !!e.message);
      if (invalid.length) {
        setErrors(invalid);
        setLoading(false);
        setProgress(100);
        return null;
      }
      const update = () => {
        let total = 0;
        tracker.current.forEach((v) => (total += v));
        setProgress(tracker.current.size ? Math.round(total / tracker.current.size) : 0);
      };
      try {
        const results = await Promise.all(
          list.map(async (file) => {
            tracker.current.set(file, 0);
            const url = await uploadFile(type, file, {
              formData: options.formData,
              onProgress: (p) => {
                tracker.current.set(file, p);
                update();
              },
            });
            tracker.current.set(file, 100);
            update();
            return { url, fileName: file.name };
          }),
        );
        setProgress(100);
        setLoading(false);
        tracker.current.clear();
        return results;
      } catch (err) {
        setErrors([{ fileName: '', message: (err as Error).message }]);
        setLoading(false);
        setProgress(100);
        tracker.current.clear();
        return null;
      }
    },
    [type],
  );

  return { progress, isLoading, upload, errors, filesNumber };
}

const fileUploader = { useFileUpload, fileTypes };

// ---------- Card config (mirrors clients/admin/src/editor/card-config.ts) ----------

function snippetValue(s: Snippet): string | null {
  if (!s.lexical) return null;
  try {
    const parsed = JSON.parse(s.lexical);
    if (typeof parsed === 'string') return parsed; // double-encoded
    return s.lexical;
  } catch {
    return null;
  }
}

interface SearchItem {
  id: string;
  title: string;
  url: string | null;
  status?: string;
  visibility?: string;
  published_at?: string | null;
}

function useCardConfig(type: ContentType, post: Pick<Post, 'visibility'> | null, settings: SettingsMap | undefined) {
  const { data: site } = useSite();
  const { data: config } = useConfig();
  const { data: snippets } = useSnippets();
  const qc = useQueryClient();
  const labelsReq = useRef<Promise<string[]> | null>(null);

  return useMemo(() => {
    if (!site || !settings) return null;
    const siteUrl = site.url.replace(/\/$/, '');
    const s = (k: string) => settings[k];
    const membersSignupAccess = (s('members_signup_access') as string) ?? 'all';
    const stripeEnabled = !!(s('stripe_connect_account_id') || (s('stripe_secret_key') && s('stripe_publishable_key')) || s('paid_members_enabled'));

    const fetchEmbed = async (url: string, { type: embedType }: { type?: string } = {}) =>
      ghost('/oembed/', { query: { url, type: embedType } });

    const latest = async () =>
      (
        await ghost<{ posts: SearchItem[] }>('/posts/', {
          query: { filter: 'status:published', fields: 'id,url,title,visibility,published_at', order: 'published_at desc', limit: 5 },
        })
      ).posts;

    const searchIndex = async (kind: 'posts' | 'pages', term: string) =>
      (
        await ghost<Record<string, SearchItem[]>>(`/search-index/${kind}/`, {
          query: { filter: `title:~'${term.replace(/'/g, "\\'")}'`, limit: 25 },
        })
      )[kind] ?? [];

    const searchLinks = async (term?: string) => {
      if (!term) {
        const items = await latest();
        return [{ label: 'Latest posts', items: items.map((p) => ({ id: p.id, title: p.title, url: p.url, visibility: p.visibility, publishedAt: p.published_at })) }];
      }
      const [posts, pages, tags] = await Promise.all([
        searchIndex('posts', term),
        searchIndex('pages', term),
        ghost<{ tags: Array<{ id: string; name: string; url: string }> }>('/tags/', {
          query: { filter: `name:~'${term.replace(/'/g, "\\'")}'+visibility:public`, fields: 'id,name,url', limit: 10 },
        }).then((r) => r.tags).catch(() => []),
      ]);
      const map = (items: SearchItem[]) =>
        items
          .filter((i) => i.url && i.status === 'published')
          .map((i) => ({ id: i.id, title: i.title, url: i.url, visibility: i.visibility, publishedAt: i.published_at }));
      return [
        { label: 'Posts', items: map(posts) },
        { label: 'Pages', items: map(pages) },
        { label: 'Tags', items: tags.filter((t) => t.url).map((t) => ({ id: t.id, title: t.name, url: t.url })) },
      ].filter((g) => g.items.length > 0);
    };

    const fetchAutocompleteLinks = async () => {
      const links = [
        { label: 'Homepage', value: `${siteUrl}/` },
        { label: 'Free signup', value: '#/portal/signup/free' },
      ];
      if (membersSignupAccess === 'all') {
        links.push({ label: 'Paid signup', value: '#/portal/signup' }, { label: 'Upgrade or change plan', value: '#/portal/account/plans' });
      }
      if (s('donations_enabled')) links.push({ label: 'Tips and donations', value: '#/portal/support' });
      if (s('recommendations_enabled')) links.push({ label: 'Recommendations', value: '#/portal/recommendations' });
      return links;
    };

    const fetchLabels = () => {
      labelsReq.current ??= ghost<{ labels: Label[] }>('/labels/', { query: { limit: 'all', fields: 'name' } })
        .then((r) => r.labels.map((l) => l.name))
        .catch((e) => {
          labelsReq.current = null;
          throw e;
        });
      return labelsReq.current;
    };

    const createSnippet = async ({ name, value }: { name: string; value: string }) => {
      await ghost('/snippets/', { method: 'POST', body: { snippets: [{ name, lexical: value, mobiledoc: '{}' }] }, query: { formats: 'mobiledoc,lexical' } });
      qc.invalidateQueries({ queryKey: ['snippets'] });
    };
    const deleteSnippet = async ({ name }: { name: string }) => {
      const found = snippets?.find((sn) => sn.name === name);
      if (!found) return;
      await ghost(`/snippets/${found.id}/`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['snippets'] });
    };

    const cardVisibility = Array.isArray((config as { cardVisibility?: unknown })?.cardVisibility)
      ? ((config as { cardVisibility: string[] }).cardVisibility)
      : ['html', 'call-to-action', 'transistor'];
    const labs = ((config as { labs?: Record<string, boolean> })?.labs) ?? {};

    return {
      // Integrations left off for now; add keys here later.
      unsplash: null,
      klipy: null,
      pinturaConfig: null,
      embedPreviewUrl: undefined,
      fetchEmbed,
      fetchAutocompleteLinks,
      searchLinks,
      fetchLabels,
      renderLabels: true,
      feature: { transistor: s('transistor') === true, paywallImprovements: labs.paywallImprovements === true },
      deprecated: { headerV1: true },
      membersEnabled: membersSignupAccess === 'all',
      siteTitle: (s('title') as string) ?? '',
      siteDescription: (s('description') as string) ?? '',
      siteOgImage: (s('og_image') as string) || null,
      siteTwitterImage: (s('twitter_image') as string) || null,
      siteCoverImage: (s('cover_image') as string) || null,
      siteUrl,
      siteUuid: (site as unknown as { site_uuid?: string }).site_uuid ?? '',
      stripeEnabled,
      post: {
        displayName: type === 'pages' ? 'page' : 'post',
        isPage: type === 'pages',
        showTitleAndFeatureImage: true,
        visibility: post?.visibility || (s('default_content_visibility') as string) || 'public',
      },
      snippets: (snippets ?? [])
        .map((sn) => ({ id: sn.id, name: sn.name, value: snippetValue(sn) }))
        .filter((sn) => sn.value),
      createSnippet,
      deleteSnippet,
      visibilitySettings: type === 'pages' ? 'web only' : 'web and email',
      visibilityCardTypes: cardVisibility,
    };
  }, [site, settings, config, snippets, type, post?.visibility, qc]);
}

// ---------- Editor body ----------

export interface KoenigAPI {
  /** The underlying Lexical editor (Lexical is bundled inside Koenig, so typed loosely). */
  editorInstance?: { update: (fn: () => void, opts?: { discrete?: boolean }) => void; getRootElement: () => HTMLElement | null };
  focusEditor: (opts?: { position?: 'top' | 'bottom' }) => void;
  blurEditor: () => void;
  serialize: () => string;
  editorIsEmpty: () => boolean;
  insertParagraphAtTop: (opts?: { focus?: boolean }) => void;
}

interface Props {
  type: ContentType;
  initialLexical: string | null;
  post: Pick<Post, 'visibility'> | null;
  darkMode: boolean;
  onChange: (lexical: string) => void;
  onWordCount: (n: number) => void;
  registerAPI: (api: KoenigAPI | null) => void;
  cursorDidExitAtTop: () => void;
  onError: (err: unknown) => void;
}

export const KoenigBody = memo(function KoenigBody({
  type,
  initialLexical,
  post,
  darkMode,
  onChange,
  onWordCount,
  registerAPI,
  cursorDidExitAtTop,
  onError,
}: Props) {
  const { data: settings } = useSettings();
  const cardConfig = useCardConfig(type, post, settings);
  const handleChange = useCallback((state: unknown) => onChange(JSON.stringify(state)), [onChange]);
  const editorRef = useRef<KoenigAPI['editorInstance']>(undefined);
  const onRegisterAPI = useCallback(
    (api: KoenigAPI | null) => {
      editorRef.current = api?.editorInstance;
      registerAPI(api);
    },
    [registerAPI],
  );
  usePlusButtonOnIOS(editorRef);

  if (!cardConfig) return <div className="editor-loading" aria-busy="true" />;
  return (
    <div className={`koenig-wrap${darkMode ? ' dark' : ''}`}>
      <div className="koenig-lexical koenig-react-editor">
        <KoenigComposer
          cardConfig={cardConfig}
          darkMode={darkMode}
          fileUploader={fileUploader}
          initialEditorState={initialLexical ?? undefined}
          isTKEnabled
          onError={onError}
        >
          <KoenigEditor
            darkMode={darkMode}
            placeholderText={type === 'pages' ? 'Begin writing your page...' : 'Begin writing your post...'}
            onChange={handleChange}
            registerAPI={onRegisterAPI}
            cursorDidExitAtTop={cursorDidExitAtTop}
          />
          <WordCountPlugin onChange={onWordCount} />
        </KoenigComposer>
      </div>
    </div>
  );
});

/**
 * Koenig shows its "+" card button only when, right after a Lexical update, the DOM caret's
 * anchorNode is the empty <p> itself. iOS Safari often leaves the caret on the <br> inside
 * that <p>, or settles the selection after Koenig's check, so "+" only showed on the first
 * line. On each selectionchange: if the caret is in an empty paragraph and no "+" is shown,
 * put the caret on (p, 0) and run an empty update so Koenig checks again.
 */
function usePlusButtonOnIOS(editorRef: { current: KoenigAPI['editorInstance'] }) {
  useEffect(() => {
    let frame = 0;
    let nudged: Element | null = null;
    const check = () => {
      frame = 0;
      const editor = editorRef.current;
      const root = editor?.getRootElement();
      const sel = window.getSelection();
      if (!editor || !root || !sel || sel.rangeCount === 0 || !sel.isCollapsed || !sel.anchorNode) return;
      const anchor = sel.anchorNode;
      const el = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement;
      const p = el?.closest('p');
      if (!p || p.parentElement !== root || p.textContent !== '') return;
      if (document.querySelector('[data-kg-plus-container]')) {
        nudged = null;
        return;
      }
      if (nudged === p) return; // tried once for this paragraph; don't loop
      nudged = p;
      if (anchor !== p || sel.anchorOffset !== 0) sel.collapse(p, 0);
      // An update with no changes doesn't commit, so Koenig's update listener wouldn't run.
      // Mark the pending selection dirty (Lexical internal, bundled in Koenig) to force a commit.
      editor.update(
        () => {
          const pending = (editor as unknown as { _pendingEditorState?: { _selection?: { dirty: boolean } | null } })._pendingEditorState;
          if (pending?._selection) pending._selection.dirty = true;
        },
        { discrete: true },
      );
    };
    const onSelectionChange = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [editorRef]);
}
