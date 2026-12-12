import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useBlocker, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Code2, Compass, Globe, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import { useInvites, useMe, useRoles, useSaveSettings, useSettings, useUsers, type SettingsMap } from '../api/hooks';
import type { Invite, User } from '../api/types';
import { Header } from '../components/layout';
import { ImageField } from '../components/ImageField';
import { Sheet } from '../components/Sheet';
import { useConfirm, useToast } from '../components/feedback';
import { Avatar, Button, ErrorState, Group, Row, SaveBar, SelectField, Spinner, TextAreaField, TextField, Toggle } from '../components/ui';
import { formatRelative } from '../lib/format';
import { useBeforeUnload } from '../lib/hooks';

export function SettingsHome() {
  return (
    <>
      <Header title="Settings" back="/more" backLabel="More" />
      <div className="content stack">
        <Group title="Site">
          <Row to="/settings/general" icon={<Globe size={22} />} label="General" />
          <Row to="/settings/navigation" icon={<Compass size={22} />} label="Navigation" />
          <Row to="/settings/code-injection" icon={<Code2 size={22} />} label="Code injection" />
        </Group>
        <Group title="People">
          <Row to="/settings/staff" icon={<Users size={22} />} label="Staff" />
        </Group>
        <p className="muted center small-print">More settings arrive in the next update.</p>
      </div>
    </>
  );
}

// ---------- Shared dirty-tracking for settings forms ----------

function useLeaveGuard(dirty: boolean, saving: boolean) {
  const confirm = useConfirm();
  useBeforeUnload(dirty);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state === 'blocked')
      confirm({ title: 'Discard changes?', body: "Your changes haven't been saved.", confirmLabel: 'Discard', danger: true }).then((ok) =>
        ok ? blocker.proceed() : blocker.reset(),
      );
  }, [blocker, confirm]);
}

function useSettingsForm(keys: string[]) {
  const { data: settings, isLoading, isError, error, refetch } = useSettings();
  const saveMut = useSaveSettings();
  const toast = useToast();
  const [draft, setDraft] = useState<SettingsMap>({});
  const changed = useMemo(() => Object.fromEntries(Object.entries(draft).filter(([k, v]) => settings && v !== settings[k])), [draft, settings]);
  const dirty = Object.keys(changed).length > 0;
  useLeaveGuard(dirty, saveMut.isPending);

  const get = (k: string) => (k in draft ? draft[k] : settings?.[k]);
  const set = (k: string, v: SettingsMap[string]) => setDraft((d) => ({ ...d, [k]: v }));
  const save = async () => {
    try {
      await saveMut.mutateAsync(changed);
      setDraft({});
      toast.success('Settings saved');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  void keys;
  return { settings, isLoading, isError, error, refetch, get, set, dirty, save, saving: saveMut.isPending, discard: () => setDraft({}) };
}

function SettingsPage({ title, form, children }: { title: string; form: ReturnType<typeof useSettingsForm>; children: ReactNode }) {
  return (
    <>
      <Header
        title={title}
        back="/settings"
        backLabel="Settings"
        actions={
          <Button tone="primary" className="btn-sm" onClick={form.save} loading={form.saving} disabled={!form.dirty}>
            Save
          </Button>
        }
      />
      <div className="content form">
        {form.isLoading ? <Spinner /> : form.isError ? <ErrorState message={errorMessage(form.error)} onRetry={() => form.refetch()} /> : children}
      </div>
      <SaveBar visible={form.dirty} saving={form.saving} onSave={form.save} onDiscard={form.discard} />
    </>
  );
}

// ---------- General ----------

const SOCIAL: Array<[string, string, string]> = [
  ['facebook', 'Facebook', 'https://www.facebook.com/ghost'],
  ['twitter', 'X', 'https://x.com/ghost'],
  ['threads', 'Threads', 'https://www.threads.net/@ghost'],
  ['bluesky', 'Bluesky', 'https://bsky.app/profile/ghost.org'],
  ['mastodon', 'Mastodon', 'https://mastodon.social/@ghost'],
  ['instagram', 'Instagram', 'https://www.instagram.com/ghost'],
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/company/ghost'],
  ['youtube', 'YouTube', 'https://www.youtube.com/@ghost'],
  ['tiktok', 'TikTok', 'https://www.tiktok.com/@ghost'],
];

export function GeneralSettings() {
  const f = useSettingsForm([]);
  const s = (k: string) => (f.get(k) as string | null) ?? '';
  const timezones = useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
    } catch {
      return ['Etc/UTC'];
    }
  }, []);
  const tz = s('timezone') || 'Etc/UTC';

  return (
    <SettingsPage title="General" form={f}>
      <h2 className="section-title">Title & description</h2>
      <TextField label="Site title" value={s('title')} onChange={(v) => f.set('title', v)} />
      <TextAreaField label="Site description" value={s('description')} onChange={(v) => f.set('description', v)} counter={200} hint="Used in your theme, meta data and search results." />

      <h2 className="section-title">Time zone & language</h2>
      <SelectField label="Site timezone" value={tz} onChange={(v) => f.set('timezone', v)} options={(timezones.includes(tz) ? timezones : [tz, ...timezones]).map((t) => ({ value: t, label: t.replace(/_/g, ' ') }))} />
      <TextField label="Site language" value={s('locale')} onChange={(v) => f.set('locale', v)} autoCapitalize="off" hint="Language code, e.g. en, en-GB, de." />

      <h2 className="section-title">Site visibility</h2>
      <Toggle
        label="Make this site private"
        checked={f.get('is_private') === true}
        onChange={(b) => f.set('is_private', b)}
        hint="Only people with the password can see the site. Search engines are blocked. Your headless frontend uses the Content API, which keeps working."
      />
      {f.get('is_private') === true && (
        <TextField label="Site password" value={s('password')} onChange={(v) => f.set('password', v)} autoCapitalize="off" autoCorrect="off" hint="Visitors enter this to see the site." />
      )}

      <h2 className="section-title">Branding</h2>
      <ImageField label="Publication icon" value={s('icon') || null} onChange={(u) => f.set('icon', u)} round hint="Square, at least 60×60 px." />
      <ImageField label="Publication logo" value={s('logo') || null} onChange={(u) => f.set('logo', u)} aspect="3 / 1" />
      <ImageField label="Publication cover" value={s('cover_image') || null} onChange={(u) => f.set('cover_image', u)} />

      <h2 className="section-title">Meta data</h2>
      <TextField label="Meta title" value={s('meta_title')} onChange={(v) => f.set('meta_title', v || null)} placeholder={s('title')} />
      <TextAreaField label="Meta description" value={s('meta_description')} onChange={(v) => f.set('meta_description', v || null)} counter={145} placeholder={s('description')} />

      <h2 className="section-title">X card</h2>
      <ImageField label="X image" value={s('twitter_image') || null} onChange={(u) => f.set('twitter_image', u)} />
      <TextField label="X title" value={s('twitter_title')} onChange={(v) => f.set('twitter_title', v || null)} placeholder={s('title')} />
      <TextAreaField label="X description" value={s('twitter_description')} onChange={(v) => f.set('twitter_description', v || null)} placeholder={s('description')} />

      <h2 className="section-title">Facebook card</h2>
      <ImageField label="Facebook image" value={s('og_image') || null} onChange={(u) => f.set('og_image', u)} />
      <TextField label="Facebook title" value={s('og_title')} onChange={(v) => f.set('og_title', v || null)} placeholder={s('title')} />
      <TextAreaField label="Facebook description" value={s('og_description')} onChange={(v) => f.set('og_description', v || null)} placeholder={s('description')} />

      <h2 className="section-title">Social accounts</h2>
      {SOCIAL.map(([key, label, ph]) => (
        <TextField key={key} label={label} type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" value={s(key)} onChange={(v) => f.set(key, v || null)} placeholder={ph} />
      ))}
    </SettingsPage>
  );
}

// ---------- Navigation ----------

interface NavItem {
  label: string;
  url: string;
}
function parseNav(v: unknown): NavItem[] {
  try {
    const arr = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function NavigationSettings() {
  const f = useSettingsForm([]);
  const siteUrl = '';
  return (
    <SettingsPage title="Navigation" form={f}>
      <NavEditor title="Primary navigation" value={parseNav(f.get('navigation'))} onChange={(items) => f.set('navigation', JSON.stringify(items))} siteUrl={siteUrl} />
      <NavEditor
        title="Secondary navigation"
        value={parseNav(f.get('secondary_navigation'))}
        onChange={(items) => f.set('secondary_navigation', JSON.stringify(items))}
        siteUrl={siteUrl}
      />
    </SettingsPage>
  );
}

function NavEditor({ title, value, onChange }: { title: string; value: NavItem[]; onChange: (v: NavItem[]) => void; siteUrl: string }) {
  const update = (i: number, patch: Partial<NavItem>) => onChange(value.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    const [it] = next.splice(i, 1);
    next.splice(i + d, 0, it);
    onChange(next);
  };
  return (
    <section className="nav-editor" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {value.length === 0 && <p className="muted">No items yet.</p>}
      <ol className="nav-items">
        {value.map((it, i) => (
          <li key={i} className="nav-item">
            <div className="nav-item-fields">
              <input className="input" aria-label={`Item ${i + 1} label`} value={it.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="Label" />
              <input
                className="input"
                aria-label={`Item ${i + 1} URL`}
                value={it.url}
                onChange={(e) => update(i, { url: e.target.value })}
                placeholder="/about/ or https://…"
                autoCapitalize="off"
                autoCorrect="off"
                inputMode="url"
              />
            </div>
            <div className="nav-item-actions">
              <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.label || 'item'} up`}>
                <ArrowUp size={20} aria-hidden />
              </button>
              <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`Move ${it.label || 'item'} down`}>
                <ArrowDown size={20} aria-hidden />
              </button>
              <button type="button" className="icon-btn danger" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${it.label || 'item'}`}>
                <Trash2 size={20} aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <Button tone="secondary" icon={<Plus size={20} />} onClick={() => onChange([...value, { label: '', url: '/' }])}>
        Add item
      </Button>
    </section>
  );
}

// ---------- Code injection ----------

export function CodeInjectionSettings() {
  const f = useSettingsForm([]);
  const s = (k: string) => (f.get(k) as string | null) ?? '';
  return (
    <SettingsPage title="Code injection" form={f}>
      <TextAreaField label="Site header" mono value={s('codeinjection_head')} onChange={(v) => f.set('codeinjection_head', v)} hint="Injected into {{ghost_head}} on every page." />
      <TextAreaField label="Site footer" mono value={s('codeinjection_foot')} onChange={(v) => f.set('codeinjection_foot', v)} hint="Injected into {{ghost_foot}} on every page." />
    </SettingsPage>
  );
}

// ---------- Staff ----------

export function StaffSettings() {
  const users = useUsers();
  const invites = useInvites();
  const { data: roles = [] } = useRoles();
  const [inviting, setInviting] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const revoke = async (inv: Invite) => {
    const ok = await confirm({ title: 'Revoke invitation?', body: `${inv.email} won't be able to use their invite link.`, confirmLabel: 'Revoke', danger: true });
    if (!ok) return;
    try {
      await ghost(`/invites/${inv.id}/`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['invites'] });
      toast.success('Invitation revoked');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Header
        title="Staff"
        back="/settings"
        backLabel="Settings"
        actions={
          <button type="button" className="icon-btn" aria-label="Invite people" onClick={() => setInviting(true)}>
            <UserPlus size={22} aria-hidden />
          </button>
        }
      />
      <div className="content stack">
        {users.isLoading ? (
          <Spinner />
        ) : users.isError ? (
          <ErrorState message={errorMessage(users.error)} onRetry={() => users.refetch()} />
        ) : (
          <Group title="Users">
            {users.data!.map((u) => (
              <Row key={u.id} to={`/settings/staff/${u.slug}`} icon={<Avatar name={u.name} email={u.email} src={u.profile_image} size={32} />} label={u.name} detail={u.roles?.[0]?.name} />
            ))}
          </Group>
        )}
        {!!invites.data?.length && (
          <Group title="Invited">
            {invites.data.map((inv) => (
              <Row
                key={inv.id}
                label={inv.email}
                detail={`${roles.find((r) => r.id === inv.role_id)?.name ?? ''} · ${inv.status === 'sent' ? `sent ${formatRelative(inv.created_at)}` : 'not sent'}`}
                onClick={() => revoke(inv)}
                chevron={false}
              />
            ))}
          </Group>
        )}
        <Button tone="primary" block icon={<UserPlus size={20} />} onClick={() => setInviting(true)}>
          Invite people
        </Button>
      </div>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
    </>
  );
}

function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: roles = [] } = useRoles();
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  useEffect(() => {
    if (!roleId && roles.length) setRoleId(roles.find((r) => r.name === 'Contributor')?.id ?? roles[0].id);
  }, [roles, roleId]);
  useEffect(() => {
    if (open) {
      setEmail('');
      setError(null);
    }
  }, [open]);

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await ghost('/invites/', { method: 'POST', body: { invites: [{ email: email.trim(), role_id: roleId, expires: null, status: null, token: null }] } });
      qc.invalidateQueries({ queryKey: ['invites'] });
      toast.success(`Invitation sent to ${email.trim()}`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Invite people" locked={busy}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <TextField label="Email address" type="email" inputMode="email" autoCapitalize="off" value={email} onChange={(v) => (setEmail(v), setError(null))} error={error} data-autofocus />
        <SelectField label="Role" value={roleId} onChange={setRoleId} options={roles.map((r) => ({ value: r.id, label: r.name }))} />
        <Button tone="primary" block type="submit" loading={busy}>
          Send invitation
        </Button>
      </form>
    </Sheet>
  );
}

const USER_FIELDS: Array<keyof User> = ['name', 'slug', 'email', 'bio', 'website', 'location', 'profile_image', 'cover_image', 'facebook', 'twitter', 'threads', 'bluesky', 'mastodon', 'instagram', 'linkedin', 'youtube', 'tiktok'];

export function StaffUser() {
  const { slug } = useParams();
  const { data: me } = useMe();
  const users = useUsers();
  const user = users.data?.find((u) => u.slug === slug);
  if (users.isLoading) return <Spinner />;
  if (!user)
    return (
      <>
        <Header title="Staff" back="/settings/staff" backLabel="Staff" />
        <ErrorState message="That staff user wasn't found." />
      </>
    );
  return <UserForm key={user.id} user={user} isMe={me?.id === user.id} />;
}

function UserForm({ user, isMe }: { user: User; isMe: boolean }) {
  const [u, setU] = useState<User>(user);
  const [saving, setSaving] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const dirty = USER_FIELDS.some((k) => (u[k] ?? '') !== (user[k] ?? ''));
  useLeaveGuard(dirty, saving);
  const s = (k: keyof User) => (u[k] as string | null) ?? '';
  const set = (k: keyof User, v: string | null) => setU((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const body = Object.fromEntries(USER_FIELDS.map((k) => [k, u[k] === '' ? null : u[k]]));
      const { users } = await ghost<{ users: User[] }>(`/users/${user.id}/`, { method: 'PUT', body: { users: [body] }, query: { include: 'roles' } });
      qc.setQueryData(['users'], (old: User[] | undefined) => old?.map((x) => (x.id === user.id ? users[0] : x)));
      if (isMe) qc.setQueryData(['me'], users[0]);
      setU(users[0]);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Header
        title={isMe ? 'Your profile' : user.name}
        back="/settings/staff"
        backLabel="Staff"
        actions={
          <Button tone="primary" className="btn-sm" onClick={save} loading={saving} disabled={!dirty}>
            Save
          </Button>
        }
      />
      <div className="content form">
        <ImageField label="Cover image" value={u.cover_image} onChange={(x) => set('cover_image', x)} aspect="3 / 1" />
        <ImageField label="Profile picture" value={u.profile_image} onChange={(x) => set('profile_image', x)} round />
        <TextField label="Full name" value={s('name')} onChange={(v) => set('name', v)} autoComplete="name" />
        <TextField label="Slug" value={s('slug')} onChange={(v) => set('slug', v)} autoCapitalize="off" hint={user.url} />
        <TextField label="Email" type="email" inputMode="email" autoCapitalize="off" value={s('email')} onChange={(v) => set('email', v)} autoComplete="email" />
        <TextField label="Location" value={s('location')} onChange={(v) => set('location', v)} />
        <TextField label="Website" type="url" inputMode="url" autoCapitalize="off" value={s('website')} onChange={(v) => set('website', v)} />
        <TextAreaField label="Bio" value={s('bio')} onChange={(v) => set('bio', v)} counter={250} />
        <h2 className="section-title">Social accounts</h2>
        {SOCIAL.map(([key, label, ph]) => (
          <TextField key={key} label={label} type="url" inputMode="url" autoCapitalize="off" value={s(key as keyof User)} onChange={(v) => set(key as keyof User, v)} placeholder={ph} />
        ))}
        {isMe && (
          <Button tone="secondary" block onClick={() => setPwOpen(true)}>
            Change password
          </Button>
        )}
      </div>
      <SaveBar visible={dirty} saving={saving} onSave={save} onDiscard={() => setU(user)} />
      {isMe && <PasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} userId={user.id} />}
    </>
  );
}

function PasswordSheet({ open, onClose, userId }: { open: boolean; onClose: () => void; userId: string }) {
  const [oldPw, setOld] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (open) {
      setOld('');
      setPw('');
      setPw2('');
      setError(null);
    }
  }, [open]);
  const submit = async () => {
    if (pw.length < 10) return setError('Use at least 10 characters.');
    if (pw !== pw2) return setError("The new passwords don't match.");
    setBusy(true);
    try {
      await ghost('/users/password/', { method: 'PUT', body: { password: [{ user_id: userId, oldPassword: oldPw, newPassword: pw, ne2Password: pw2 }] } });
      toast.success('Password changed');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Change password" locked={busy}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField label="Current password" type="password" autoComplete="current-password" value={oldPw} onChange={setOld} data-autofocus />
        <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(v) => (setPw(v), setError(null))} hint="At least 10 characters." />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" value={pw2} onChange={(v) => (setPw2(v), setError(null))} error={error} />
        <Button tone="primary" block type="submit" loading={busy} disabled={!oldPw || !pw || !pw2}>
          Change password
        </Button>
      </form>
    </Sheet>
  );
}
