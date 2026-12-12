import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, WifiOff } from 'lucide-react';
import { Sheet } from './Sheet';
import { Button } from './ui';
import { useOnline } from '../lib/hooks';

// ---------- Toasts ----------

type ToastTone = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
}
interface ToastApi {
  show: (message: string, opts?: { tone?: ToastTone; action?: ToastItem['action']; duration?: number }) => void;
  success: (message: string) => void;
  error: (message: string) => void;
}
const ToastCtx = createContext<ToastApi | null>(null);

// ---------- Confirm ----------

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Require typing this word before confirming (irreversible actions). */
  typeToConfirm?: string;
}
const ConfirmCtx = createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const show = useCallback<ToastApi['show']>((message, opts = {}) => {
    const id = ++seq.current;
    const tone = opts.tone ?? 'info';
    setToasts((t) => [...t.slice(-2), { id, message, tone, action: opts.action }]);
    // errors stay longer; they are also announced via role=alert
    const duration = opts.duration ?? (tone === 'error' ? 6000 : 3000);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration);
  }, []);
  const api = useRef<ToastApi>({
    show,
    success: (m) => show(m, { tone: 'success' }),
    error: (m) => show(m, { tone: 'error' }),
  }).current;

  const [confirm, setConfirm] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const ask = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setTyped('');
        setConfirm({ ...o, resolve });
      }),
    [],
  );
  const close = (v: boolean) => {
    confirm?.resolve(v);
    setConfirm(null);
  };
  const canConfirm = !confirm?.typeToConfirm || typed.trim().toLowerCase() === confirm.typeToConfirm.toLowerCase();

  return (
    <ToastCtx.Provider value={api}>
      <ConfirmCtx.Provider value={ask}>
        {children}
        <Sheet open={!!confirm} onClose={() => close(false)} title={confirm?.title ?? ''}>
          {confirm && (
            <div className="confirm">
              {confirm.body && <div className="confirm-body">{confirm.body}</div>}
              {confirm.typeToConfirm && (
                <label className="field">
                  <span className="field-label">
                    Type <strong>{confirm.typeToConfirm}</strong> to confirm
                  </span>
                  <input
                    className="input"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    autoCapitalize="off"
                    autoCorrect="off"
                    data-autofocus
                  />
                </label>
              )}
              <div className="confirm-actions">
                <Button tone={confirm.danger ? 'danger' : 'primary'} block onClick={() => close(true)} disabled={!canConfirm}>
                  {confirm.confirmLabel}
                </Button>
                <Button tone="ghost" block onClick={() => close(false)} data-autofocus={!confirm.typeToConfirm || undefined}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Sheet>
        {createPortal(
          <div className="toasts" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
                {t.tone === 'success' ? <CheckCircle2 size={20} aria-hidden /> : t.tone === 'error' ? <AlertTriangle size={20} aria-hidden /> : <Info size={20} aria-hidden />}
                <span className="toast-msg">{t.message}</span>
                {t.action && (
                  <button
                    type="button"
                    className="toast-action"
                    onClick={() => {
                      t.action!.onClick();
                      setToasts((all) => all.filter((x) => x.id !== t.id));
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
            ))}
          </div>,
          document.body,
        )}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const t = useContext(ToastCtx);
  if (!t) throw new Error('useToast outside FeedbackProvider');
  return t;
}
export function useConfirm() {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error('useConfirm outside FeedbackProvider');
  return c;
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="offline-banner" role="status">
      <WifiOff size={18} aria-hidden />
      <span>You're offline. Changes to drafts are kept on this phone.</span>
    </div>
  );
}
