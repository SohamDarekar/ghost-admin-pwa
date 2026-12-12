import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Cloud, CloudOff, Loader2, Settings2 } from 'lucide-react';
import { GhostError, errorMessage, ghost } from '../api/client';
import { POST_FORMATS, POST_INCLUDES, savePost, usePost, type ContentType, type PostWriteParams } from '../api/hooks';
import type { Post } from '../api/types';
import { AutoTextarea, Button, ErrorState, Spinner } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { useConfirm, useToast } from '../components/feedback';
import { clearLocalDraft, draftKey, getLocalDraft, saveLocalDraft, type LocalDraft } from '../lib/drafts';
import { formatRelative } from '../lib/format';
import { useBeforeUnload, useDarkMode, useOnline } from '../lib/hooks';
import { KoenigBody, type KoenigAPI } from './koenig';
import { PostSettings } from './PostSettings';
import { PublishFlow } from './PublishFlow';

const AUTOSAVE_MS = 3000;
type SaveState = 'saved' | 'dirty' | 'saving' | 'offline' | 'error';

/** Fields the settings sheet can change; sent along with title + lexical. */
export type PostPatch = Partial<Omit<Post, 'id' | 'uuid' | 'lexical' | 'title' | 'updated_at'>>;

export default function Editor() {
  const { type: typeParam, id } = useParams();
  const type: ContentType = typeParam === 'pages' ? 'pages' : 'posts';
  const isNew = id === 'new';
  const q = usePost(type, isNew ? undefined : id);

  if (!isNew && q.isLoading) return <Spinner label="Loading post" />;
  if (!isNew && q.isError)
    return (
      <div className="editor-error">
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      </div>
    );
  return <EditorView key={isNew ? 'new' : q.data!.id} type={type} initial={isNew ? null : q.data!} />;
}

function EditorView({ type, initial }: { type: ContentType; initial: Post | null }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const online = useOnline();
  const darkMode = useDarkMode();
  const noun = type === 'posts' ? 'post' : 'page';

  // Server baseline
  const [post, setPost] = useState<Post | null>(initial);
  const postRef = useRef(post);
  postRef.current = post;

  // Local edits
  const [title, setTitle] = useState(initial?.title ?? '');
  const [patch, setPatch] = useState<PostPatch>({});
  const lexicalRef = useRef<string | null>(initial?.lexical ?? null);
  const baselineLexical = useRef<string | null>(initial?.lexical ?? null);
  const [lexicalDirty, setLexicalDirty] = useState(false);
  const interacted = useRef(false);
  const [contentKey, setContentKey] = useState(0);
  const [initialLexical, setInitialLexical] = useState<string | null>(initial?.lexical ?? null);

  const [wordCount, setWordCount] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [conflict, setConflict] = useState(false);
  const [restore, setRestore] = useState<LocalDraft | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [typing, setTyping] = useState(false);

  const api = useRef<KoenigAPI | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const saving = useRef<Promise<Post | null> | null>(null);
  const autosaveTimer = useRef<number>();
  const tempKey = useRef(draftKey(type, `new-${Date.now()}`));

  const status = post?.status ?? 'draft';
  const isDraft = status === 'draft';
  const patchDirty = Object.keys(patch).length > 0;
  const titleDirty = title !== (post?.title ?? '');
  const dirty = titleDirty || lexicalDirty || patchDirty;
  const localKey = post ? draftKey(type, post.id) : tempKey.current;

  // ---- local draft restore offer ----
  useEffect(() => {
    if (!initial) return;
    getLocalDraft(draftKey(type, initial.id)).then((d) => {
      if (!d) return;
      const newer = new Date(d.savedAt).getTime() > new Date(initial.updated_at).getTime();
      const differs = d.lexical !== initial.lexical || d.title !== initial.title;
      if (newer && differs) setRestore(d);
      else clearLocalDraft(d.key);
    });
  }, [initial, type]);

  // ---- write local copy on every change (cheap safety net) ----
  const persistLocal = useCallback(() => {
    if (!lexicalRef.current && !title) return;
    void saveLocalDraft({
      key: localKey,
      title,
      lexical: lexicalRef.current ?? '',
      savedAt: new Date().toISOString(),
      serverUpdatedAt: postRef.current?.updated_at ?? null,
    });
  }, [localKey, title]);

  // ---- save ----
  const doSave = useCallback(
    async (opts: { extra?: Partial<Post>; params?: PostWriteParams; force?: boolean } = {}): Promise<Post | null> => {
      if (saving.current) await saving.current.catch(() => null);
      const base = postRef.current;
      const sentTitle = title;
      const sentLexical = lexicalRef.current;
      const sentPatch = patch;
      const body: Partial<Post> = {
        ...(base ? { id: base.id, updated_at: base.updated_at } : { status: 'draft' }),
        title: sentTitle,
        lexical: sentLexical,
        ...sentPatch,
        ...opts.extra,
      };
      if (!navigator.onLine) {
        setSaveState('offline');
        persistLocal();
        return null;
      }
      setSaveState('saving');
      const run = (async () => {
        try {
          const saved = await savePost(type, body, opts.params);
          setPost(saved);
          postRef.current = saved;
          baselineLexical.current = sentLexical;
          // Only clear what was actually sent; keep edits made while saving.
          setPatch((p) => {
            const rest = { ...p };
            for (const k of Object.keys(sentPatch) as Array<keyof PostPatch>) {
              if (rest[k] === sentPatch[k]) delete rest[k];
            }
            return rest;
          });
          const stillDirty = lexicalRef.current !== sentLexical;
          setLexicalDirty(stillDirty);
          setSaveState(stillDirty ? 'dirty' : 'saved');
          if (!base) {
            await clearLocalDraft(tempKey.current);
            // Swap the URL without re-rendering the route, so the editor keeps its state.
            window.history.replaceState(window.history.state, '', `/editor/${type}/${saved.id}`);
          } else if (!stillDirty) {
            await clearLocalDraft(draftKey(type, saved.id));
          }
          qc.invalidateQueries({ queryKey: [type, 'list'] });
          return saved;
        } catch (err) {
          if (err instanceof GhostError && err.status === 409) {
            setConflict(true);
            setSaveState('error');
          } else if (err instanceof GhostError && err.status === 0) {
            setSaveState('offline');
            persistLocal();
          } else {
            setSaveState('error');
            toast.error(errorMessage(err));
          }
          throw err;
        }
      })();
      saving.current = run;
      try {
        return await run;
      } finally {
        if (saving.current === run) saving.current = null;
      }
    },
    [title, patch, type, navigate, qc, toast, persistLocal],
  );

  // ---- autosave (drafts only) ----
  useEffect(() => {
    if (!dirty) return;
    persistLocal();
    setSaveState((s) => (s === 'saving' ? s : online ? 'dirty' : 'offline'));
    if (!isDraft || conflict) return;
    // New posts are created only once there is something to save.
    if (!post && !title.trim() && !lexicalDirty) return;
    window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      doSave().catch(() => {});
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(autosaveTimer.current);
  }, [dirty, title, patch, lexicalDirty, isDraft, conflict, online, post, doSave, persistLocal]);

  // When we come back online, push pending draft changes.
  useEffect(() => {
    if (online && dirty && isDraft && !conflict && saveState === 'offline') doSave().catch(() => {});
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Koenig callbacks ----
  const onLexicalChange = useCallback((json: string) => {
    lexicalRef.current = json;
    if (!interacted.current) {
      // Koenig normalises the document on load; that isn't a user edit.
      baselineLexical.current = json;
      return;
    }
    setLexicalDirty(json !== baselineLexical.current);
  }, []);
  const markInteracted = () => {
    interacted.current = true;
  };
  const registerAPI = useCallback((a: KoenigAPI | null) => {
    api.current = a;
  }, []);
  const exitTop = useCallback(() => titleRef.current?.focus(), []);
  const onKoenigError = useCallback((err: unknown) => console.error('Koenig error', err), []);

  // ---- chrome hides while typing ----
  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(() => setTyping(false), 2500);
    const show = () => setTyping(false);
    window.addEventListener('scroll', show, { passive: true, once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', show);
    };
  }, [typing, wordCount, title]);

  // ---- leave guard ----
  const unsavedPublished = dirty && !isDraft;
  useBeforeUnload(dirty);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsavedPublished && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({
      title: 'Leave without updating?',
      body: `Your changes to this published ${noun} haven't been updated on the site. They stay on this phone so you can come back to them.`,
      confirmLabel: 'Leave',
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm, noun]);

  const leave = async () => {
    // Drafts: flush pending autosave before leaving.
    if (dirty && isDraft && online && (post || title.trim() || lexicalDirty)) {
      window.clearTimeout(autosaveTimer.current);
      try {
        await doSave();
      } catch {
        /* kept locally */
      }
    }
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(`/${type}`);
  };

  // ---- restore / conflict ----
  const applyRestore = () => {
    if (!restore) return;
    setTitle(restore.title);
    interacted.current = true;
    lexicalRef.current = restore.lexical;
    setInitialLexical(restore.lexical);
    setContentKey((k) => k + 1);
    setLexicalDirty(restore.lexical !== baselineLexical.current);
    setRestore(null);
    toast.success('Restored your local changes.');
  };
  const discardRestore = () => {
    if (restore) clearLocalDraft(restore.key);
    setRestore(null);
  };

  const fetchFresh = async () =>
    (await ghost<Record<string, Post[]>>(`/${type}/${postRef.current!.id}/`, { query: { formats: POST_FORMATS, include: POST_INCLUDES } }))[type][0];

  const keepMine = async () => {
    setConflict(false);
    try {
      const fresh = await fetchFresh();
      postRef.current = { ...postRef.current!, updated_at: fresh.updated_at };
      setPost(postRef.current);
      await doSave();
      toast.success('Saved your version.');
    } catch {
      /* error toast shown by doSave */
    }
  };
  const reloadTheirs = async () => {
    setConflict(false);
    let fresh: Post;
    try {
      fresh = await fetchFresh();
    } catch (err) {
      toast.error(errorMessage(err));
      return;
    }
    await clearLocalDraft(draftKey(type, fresh.id));
    setPost(fresh);
    postRef.current = fresh;
    setTitle(fresh.title);
    setPatch({});
    interacted.current = false;
    lexicalRef.current = fresh.lexical;
    baselineLexical.current = fresh.lexical;
    setInitialLexical(fresh.lexical);
    setLexicalDirty(false);
    setContentKey((k) => k + 1);
    setSaveState('saved');
  };

  // ---- explicit update for published/scheduled ----
  const update = async () => {
    try {
      await doSave({ params: { save_revision: true } });
      toast.success(`${noun[0].toUpperCase() + noun.slice(1)} updated`);
    } catch {
      /* toast shown */
    }
  };

  const statusLine = useMemo(() => {
    const words = `${wordCount.toLocaleString()} ${wordCount === 1 ? 'word' : 'words'}`;
    const map: Record<SaveState, string> = {
      saved: post ? (isDraft ? 'Saved' : `${status === 'scheduled' ? 'Scheduled' : 'Published'}`) : 'New',
      dirty: isDraft ? 'Unsaved' : 'Unsaved changes',
      saving: 'Saving…',
      offline: 'Offline, saved locally',
      error: conflict ? 'Conflict' : 'Not saved',
    };
    return { words, save: map[saveState] };
  }, [wordCount, saveState, post, isDraft, status, conflict]);

  const SaveIcon = saveState === 'saving' ? Loader2 : saveState === 'offline' || saveState === 'error' ? CloudOff : Cloud;

  return (
    <div className={`editor${typing ? ' is-typing' : ''}`}>
      <header className="editor-bar">
        <button type="button" className="back-btn" onClick={leave}>
          <ChevronLeft size={26} aria-hidden />
          <span>{type === 'posts' ? 'Posts' : 'Pages'}</span>
        </button>
        <div className="editor-status" aria-live="polite">
          <SaveIcon size={16} className={saveState === 'saving' ? 'spin' : ''} aria-hidden />
          <span>{statusLine.save}</span>
          <span className="dot" aria-hidden>·</span>
          <span>{statusLine.words}</span>
        </div>
        <div className="editor-actions">
          <button type="button" className="icon-btn" aria-label={`${noun} settings`} onClick={() => setSettingsOpen(true)} disabled={!post}>
            <Settings2 size={22} aria-hidden />
          </button>
          {isDraft || !post ? (
            <Button tone="primary" className="btn-sm" onClick={() => setPublishOpen(true)} disabled={!post || !online}>
              Publish
            </Button>
          ) : (
            <Button tone="primary" className="btn-sm" onClick={update} disabled={!dirty || !online} loading={saveState === 'saving'}>
              Update
            </Button>
          )}
        </div>
      </header>

      {restore && (
        <div className="editor-banner" role="status">
          <span>
            Unsaved changes from {formatRelative(restore.savedAt)} are on this phone.
          </span>
          <div className="editor-banner-actions">
            <Button tone="ghost" className="btn-sm" onClick={discardRestore}>
              Discard
            </Button>
            <Button tone="primary" className="btn-sm" onClick={applyRestore}>
              Restore
            </Button>
          </div>
        </div>
      )}

      <main className="editor-main" onKeyDownCapture={() => (markInteracted(), setTyping(true))} onPointerDownCapture={markInteracted} onPasteCapture={markInteracted} onDropCapture={markInteracted} onBeforeInputCapture={markInteracted}>
        <AutoTextarea
          ref={titleRef}
          className="editor-title"
          placeholder={`${noun[0].toUpperCase() + noun.slice(1)} title`}
          aria-label="Title"
          value={title}
          onChange={setTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || (e.key === 'ArrowDown' && !e.shiftKey)) {
              e.preventDefault();
              api.current?.focusEditor({ position: 'top' });
            }
          }}
          enterKeyHint="next"
        />
        <KoenigBody
          key={contentKey}
          type={type}
          initialLexical={initialLexical}
          post={post}
          darkMode={darkMode}
          onChange={onLexicalChange}
          onWordCount={setWordCount}
          registerAPI={registerAPI}
          cursorDidExitAtTop={exitTop}
          onError={onKoenigError}
        />
      </main>

      {post && (
        <>
          <PostSettings
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            type={type}
            post={post}
            patch={patch}
            setPatch={setPatch}
            onSaveNow={() => doSave()}
            onDeleted={() => {
              clearLocalDraft(draftKey(type, post.id));
              navigate(`/${type}`, { replace: true });
            }}
          />
          <PublishFlow
            open={publishOpen}
            onClose={() => setPublishOpen(false)}
            type={type}
            post={post}
            save={(extra, params) => doSave({ extra, params })}
          />
        </>
      )}

      <Sheet open={conflict} onClose={() => setConflict(false)} title="This was changed elsewhere">
        <div className="confirm">
          <p className="confirm-body">
            Someone (maybe you, on another device) saved this {noun} after you opened it. Choose which version to keep. Nothing has been overwritten yet.
          </p>
          <div className="confirm-actions">
            <Button tone="primary" block onClick={keepMine}>
              Keep mine and overwrite
            </Button>
            <Button tone="secondary" block onClick={reloadTheirs}>
              Reload their version
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
