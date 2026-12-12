import { createPortal } from 'react-dom';
import {
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Loader2 } from 'lucide-react';
import { initials } from '../lib/format';

// ---------- Buttons ----------

type Tone = 'primary' | 'secondary' | 'ghost' | 'danger';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  block?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { tone = 'secondary', block, loading, icon, children, className = '', disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={`btn btn-${tone}${block ? ' btn-block' : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className="spin" aria-hidden size={20} /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, children, className = '', ...rest },
  ref,
) {
  return (
    <button ref={ref} type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
});

export function Fab({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) {
  // Portal to <body>: animated/transformed page wrappers would otherwise become the
  // containing block for position:fixed and the button would float mid-list.
  return createPortal(
    <button type="button" className="fab" onClick={onClick} aria-label={label}>
      {icon}
      <span className="fab-label">{label}</span>
    </button>,
    document.body,
  );
}

// ---------- Form fields ----------

interface FieldShellProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  aside?: ReactNode;
}
export function FieldShell({ label, hint, error, children, aside }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <div className="field-label-row">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {aside}
      </div>
      {children(id, describedBy)}
      {error && (
        <p id={errId} className="field-error" role="alert">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  value: string;
  onChange: (v: string) => void;
  aside?: ReactNode;
}
export function TextField({ label, hint, error, value, onChange, aside, ...rest }: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} aside={aside}>
      {(id, describedBy) => (
        <input
          id={id}
          className="input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

/** Textarea that grows with its content. */
export const AutoTextarea = forwardRef<
  HTMLTextAreaElement,
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { value: string; onChange: (v: string) => void }
>(function AutoTextarea({ value, onChange, className = '', ...rest }, outerRef) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={(el) => {
        inner.current = el;
        if (typeof outerRef === 'function') outerRef(el);
        else if (outerRef) outerRef.current = el;
      }}
      rows={1}
      className={`input textarea ${className}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      {...rest}
    />
  );
});

interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  value: string;
  onChange: (v: string) => void;
  counter?: number;
  mono?: boolean;
}
export function TextAreaField({ label, hint, error, value, onChange, counter, mono, ...rest }: TextAreaFieldProps) {
  const len = (value || '').length;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      aside={counter ? <span className={`field-count${len > counter ? ' over' : ''}`}>{len}/{counter}</span> : undefined}
    >
      {(id, describedBy) => (
        <AutoTextarea
          id={id}
          value={value}
          onChange={onChange}
          className={mono ? 'mono' : ''}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          spellCheck={mono ? false : undefined}
          autoCapitalize={mono ? 'off' : undefined}
          autoCorrect={mono ? 'off' : undefined}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  hint?: ReactNode;
}) {
  return (
    <FieldShell label={label} hint={hint}>
      {(id, describedBy) => (
        <select id={id} className="input select" value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="toggle-row">
      <div className="toggle-text">
        <label htmlFor={id} className="toggle-label">
          {label}
        </label>
        {hint && <p className="field-hint">{hint}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className="switch"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  label: string;
}) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Lists ----------

export function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="group">
      {title && <h2 className="group-title">{title}</h2>}
      <div className="group-body">{children}</div>
      {footer && <p className="group-footer">{footer}</p>}
    </section>
  );
}

export function Row({
  to,
  onClick,
  icon,
  label,
  detail,
  danger,
  chevron = true,
  external,
}: {
  to?: string;
  onClick?: () => void;
  icon?: ReactNode;
  label: ReactNode;
  detail?: ReactNode;
  danger?: boolean;
  chevron?: boolean;
  external?: boolean;
}) {
  const inner = (
    <>
      {icon && <span className="row-icon" aria-hidden>{icon}</span>}
      <span className="row-label">{label}</span>
      {detail != null && <span className="row-detail">{detail}</span>}
      {chevron && (to || onClick) && <ChevronRight className="row-chevron" aria-hidden size={20} />}
    </>
  );
  const cls = `row${danger ? ' row-danger' : ''}`;
  if (to && external)
    return (
      <a className={cls} href={to} target="_blank" rel="noreferrer">
        {inner}
      </a>
    );
  if (to)
    return (
      <Link className={cls} to={to}>
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

// ---------- Feedback ----------

export function Skeleton({ rows = 6, thumb = true }: { rows?: number; thumb?: boolean }) {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-row">
          {thumb && <div className="sk sk-thumb" />}
          <div className="sk-lines">
            <div className="sk sk-line" style={{ width: `${70 - (i % 3) * 12}%` }} />
            <div className="sk sk-line short" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden>
        {icon}
      </div>
      <h2 className="empty-title">{title}</h2>
      {body && <p className="empty-body">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <h2 className="empty-title">Couldn't load this</h2>
      <p className="empty-body">{message}</p>
      {onRetry && (
        <Button tone="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="center-spinner" role="status" aria-label={label}>
      <Loader2 className="spin" size={28} aria-hidden />
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  published: 'Published',
  scheduled: 'Scheduled',
  sent: 'Sent',
  free: 'Free',
  paid: 'Paid',
  comped: 'Complimentary',
};
export function Pill({ status, children }: { status: string; children?: ReactNode }) {
  return <span className={`pill pill-${status}`}>{children ?? STATUS_LABEL[status] ?? status}</span>;
}

export function Avatar({ name, email, src, size = 40 }: { name?: string | null; email?: string; src?: string | null; size?: number }) {
  // Initials always render; a (possibly blank Gravatar) image sits on top and hides itself on error.
  return (
    <span className="avatar avatar-initials" style={{ width: size, height: size }} aria-hidden>
      {initials(name, email)}
      {src && <img src={src} alt="" width={size} height={size} loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />}
    </span>
  );
}

export function Thumb({ src, alt = '' }: { src?: string | null; alt?: string }) {
  return src ? <img className="thumb" src={src} alt={alt} loading="lazy" decoding="async" /> : <span className="thumb thumb-empty" aria-hidden />;
}

/** Sticky bottom bar used for dirty forms. */
export function SaveBar({
  visible,
  saving,
  onSave,
  onDiscard,
  label = 'Save',
}: {
  visible: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  label?: string;
}) {
  return (
    <div className={`savebar${visible ? ' visible' : ''}`} aria-hidden={!visible}>
      <span className="savebar-text">Unsaved changes</span>
      <Button tone="ghost" onClick={onDiscard} disabled={saving} tabIndex={visible ? 0 : -1}>
        Discard
      </Button>
      <Button tone="primary" onClick={onSave} loading={saving} tabIndex={visible ? 0 : -1}>
        {label}
      </Button>
    </div>
  );
}

export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (enabled) ref.current?.focus();
  }, [enabled]);
  return ref;
}

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
