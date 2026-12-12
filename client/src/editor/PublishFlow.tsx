import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, Mail } from 'lucide-react';
import { ghost, errorMessage } from '../api/client';
import { useNewsletters, useSettings, type ContentType, type PostWriteParams } from '../api/hooks';
import type { Meta, Post } from '../api/types';
import { Sheet } from '../components/Sheet';
import { useConfirm, useToast } from '../components/feedback';
import { Button, Segmented, SelectField, TextField } from '../components/ui';
import { formatDateTime, formatNumber, fromLocalInput, toLocalInput } from '../lib/format';
import { shareUrl } from '../lib/share';
import { usePublicSite } from '../lib/siteUrl';

type PublishType = 'publish' | 'publish+send' | 'send';
type When = 'now' | 'later';
type Step = 'options' | 'confirm' | 'done';

const SEGMENTS = [
  { value: 'status:free,status:-free', label: 'All subscribers', api: 'all' },
  { value: 'status:free', label: 'Free subscribers', api: 'status:free' },
  { value: 'status:-free', label: 'Paid subscribers', api: 'status:-free' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  type: ContentType;
  post: Post;
  save: (extra: Partial<Post>, params?: PostWriteParams) => Promise<Post | null>;
}

/** Publish / schedule / email, modelled on Ghost Admin's publish flow. Also unpublish and unschedule. */
export function PublishFlow({ open, onClose, type, post, save }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const publicSite = usePublicSite();
  const { data: settings } = useSettings();
  const { data: newsletters = [] } = useNewsletters();
  const noun = type === 'posts' ? 'post' : 'page';
  const active = useMemo(() => newsletters.filter((n) => n.status === 'active').sort((a, b) => a.sort_order - b.sort_order), [newsletters]);
  const emailAvailable =
    type === 'posts' &&
    settings?.members_signup_access !== 'none' &&
    settings?.editor_default_email_recipients !== 'disabled' &&
    active.length > 0;

  const [step, setStep] = useState<Step>('options');
  const [kind, setKind] = useState<PublishType>('publish');
  const [newsletter, setNewsletter] = useState('');
  const [segment, setSegment] = useState(SEGMENTS[0].value);
  const [when, setWhen] = useState<When>('now');
  const [at, setAt] = useState(() => toLocalInput(new Date(Date.now() + 3600_000).toISOString()));
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Post | null>(null);

  useEffect(() => {
    if (open) {
      setStep('options');
      setAck(false);
      setResult(null);
      setKind('publish');
      setWhen('now');
    }
  }, [open]);
  useEffect(() => {
    if (!newsletter && active[0]) setNewsletter(active[0].slug);
  }, [active, newsletter]);

  const emailing = emailAvailable && kind !== 'publish';
  const segApi = SEGMENTS.find((s) => s.value === segment)!.api;

  // Recipient count = members subscribed to this newsletter, email enabled, in the segment.
  const recipients = useQuery({
    queryKey: ['recipients', newsletter, segment],
    enabled: open && emailing && !!newsletter,
    queryFn: async () => {
      const base = `newsletters.slug:${newsletter}+email_disabled:0`;
      const filter = segApi === 'all' ? base : `${base}+(${segment})`;
      const r = await ghost<{ meta: Meta }>('/members/', { query: { filter, limit: 1, fields: 'id' } });
      return r.meta.pagination.total;
    },
  });

  const scheduledAt = when === 'later' ? fromLocalInput(at) : null;
  const laterInvalid = when === 'later' && new Date(at).getTime() < Date.now() + 2 * 60_000;
  const newsletterName = active.find((n) => n.slug === newsletter)?.name ?? '';

  const summary = (() => {
    const whenText = when === 'now' ? 'right now' : formatDateTime(scheduledAt);
    const count = recipients.data != null ? `${formatNumber(recipients.data)} ${recipients.data === 1 ? 'subscriber' : 'subscribers'}` : 'subscribers';
    if (kind === 'publish' || !emailAvailable) return `Your ${noun} will be published on your site ${whenText}.`;
    if (kind === 'send') return `Your ${noun} will be sent by email to ${count} of “${newsletterName}” ${whenText}. It won't be published on your site.`;
    return `Your ${noun} will be published on your site and sent to ${count} of “${newsletterName}” ${whenText}.`;
  })();

  const go = async () => {
    setBusy(true);
    try {
      const extra: Partial<Post> = {
        status: when === 'now' ? 'published' : 'scheduled',
        published_at: when === 'now' ? post.published_at && post.status !== 'draft' ? post.published_at : null : scheduledAt,
        email_only: kind === 'send' && emailing,
      };
      if (when === 'now' && !extra.published_at) delete extra.published_at;
      const params: PostWriteParams = emailing ? { newsletter, email_segment: segApi } : {};
      const saved = await save(extra, params);
      if (!saved) {
        toast.error("You're offline. Nothing was published.");
        return;
      }
      setResult(saved);
      setStep('done');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Unpublish / unschedule
  const revert = async () => {
    const scheduled = post.status === 'scheduled';
    const ok = await confirm({
      title: scheduled ? `Unschedule this ${noun}?` : `Unpublish this ${noun}?`,
      body: scheduled
        ? `It goes back to being a draft. ${post.newsletter ? 'The scheduled email is cancelled too.' : ''}`
        : `It will be removed from your site and become a draft. Emails already sent can't be recalled.`,
      confirmLabel: scheduled ? 'Unschedule' : 'Unpublish',
      danger: true,
    });
    if (!ok) return;
    try {
      await save({ status: 'draft' });
      toast.success(scheduled ? 'Unscheduled. Back to draft.' : 'Unpublished. Back to draft.');
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // Already live/scheduled when opened: offer to revert. (Not mid-flow, or we'd hide the success step.)
  if (post.status !== 'draft' && step === 'options' && !busy) {
    return (
      <Sheet open={open} onClose={onClose} title={post.status === 'scheduled' ? 'Scheduled' : 'Published'}>
        <div className="confirm">
          <p className="confirm-body">
            {post.status === 'scheduled'
              ? `This ${noun} is scheduled for ${formatDateTime(post.published_at)}.`
              : `This ${noun} was published ${formatDateTime(post.published_at)}.`}
          </p>
          <div className="confirm-actions">
            <Button tone="danger" block onClick={revert}>
              {post.status === 'scheduled' ? 'Unschedule' : 'Unpublish'}
            </Button>
          </div>
        </div>
      </Sheet>
    );
  }

  const back =
    step === 'confirm' ? (
      <button type="button" className="back-btn" onClick={() => setStep('options')}>
        <ChevronLeft size={24} aria-hidden />
        <span>Back</span>
      </button>
    ) : undefined;

  return (
    <Sheet open={open} onClose={onClose} title={step === 'done' ? 'Done' : step === 'confirm' ? 'Ready?' : 'Publish'} leading={back} locked={busy}>
      {step === 'options' && (
        <div className="form">
          {emailAvailable && (
            <div className="field">
              <span className="field-label">What do you want to do?</span>
              <Segmented<PublishType>
                label="Publish type"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'publish', label: 'Publish' },
                  { value: 'publish+send', label: 'Publish & email' },
                  { value: 'send', label: 'Email only' },
                ]}
              />
            </div>
          )}
          {emailing && (
            <>
              <SelectField label="Newsletter" value={newsletter} onChange={setNewsletter} options={active.map((n) => ({ value: n.slug, label: n.name }))} />
              <SelectField
                label="Recipients"
                value={segment}
                onChange={setSegment}
                options={SEGMENTS.map((s) => ({ value: s.value, label: s.label }))}
                hint={recipients.isLoading ? 'Counting…' : recipients.data != null ? `${formatNumber(recipients.data)} will receive this email.` : undefined}
              />
            </>
          )}
          <div className="field">
            <span className="field-label">When</span>
            <Segmented<When>
              label="When"
              value={when}
              onChange={setWhen}
              options={[
                { value: 'now', label: 'Right now' },
                { value: 'later', label: 'Schedule' },
              ]}
            />
          </div>
          {when === 'later' && (
            <TextField label="Date and time" type="datetime-local" value={at} onChange={setAt} error={laterInvalid ? 'Pick a time at least a few minutes from now.' : null} />
          )}
          <Button tone="primary" block onClick={() => setStep('confirm')} disabled={laterInvalid || (emailing && !newsletter)}>
            Continue
          </Button>
        </div>
      )}

      {step === 'confirm' && (
        <div className="form">
          <p className="publish-summary">{summary}</p>
          {emailing && (
            <div className="warning-box" role="note">
              <AlertTriangle size={20} aria-hidden />
              <div>
                <strong>Emails can't be unsent.</strong>
                <label className="ack">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  <span>
                    I've checked this {noun} and want to email {recipients.data != null ? formatNumber(recipients.data) : 'these'} people.
                  </span>
                </label>
              </div>
            </div>
          )}
          <Button
            tone={emailing ? 'danger' : 'primary'}
            block
            onClick={go}
            loading={busy}
            disabled={emailing && (!ack || recipients.data === 0)}
            icon={emailing ? <Mail size={20} aria-hidden /> : undefined}
          >
            {when === 'later'
              ? kind === 'publish' || !emailing
                ? `Schedule ${noun}`
                : kind === 'send'
                  ? 'Schedule email'
                  : 'Schedule post & email'
              : kind === 'publish' || !emailing
                ? `Publish ${noun}, right now`
                : kind === 'send'
                  ? 'Send email, right now'
                  : 'Publish & send, right now'}
          </Button>
          {emailing && recipients.data === 0 && <p className="field-error">Nobody would receive this email. Choose different recipients.</p>}
        </div>
      )}

      {step === 'done' && result && (
        <div className="confirm">
          <p className="publish-summary">
            {result.status === 'scheduled'
              ? `Scheduled for ${formatDateTime(result.published_at)}.`
              : result.email_only
                ? 'Your email is on its way.'
                : `Your ${noun} is live${emailing ? ' and the email is on its way' : ''}.`}
          </p>
          <div className="confirm-actions">
            {result.status === 'published' && !result.email_only && (
              <Button tone="primary" block onClick={() => shareUrl(publicSite.linkFor(result, type === 'pages' ? 'page' : 'post') || result.url, result.title)}>
                Share {noun}
              </Button>
            )}
            <Button tone="ghost" block onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
