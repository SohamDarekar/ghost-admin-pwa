import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Full height (post settings) vs content height (confirmations). */
  tall?: boolean;
  /** Back button / extra header action on the left. */
  leading?: ReactNode;
  /** Prevent swipe/backdrop dismissal (e.g. while saving). */
  locked?: boolean;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

/** iOS-style bottom sheet: slides up, swipe down on the header to dismiss, traps focus. */
export function Sheet({ open, onClose, title, children, footer, tall, leading, locked }: SheetProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<{ startY: number; dy: number; t: number } | null>(null);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement;
      setMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    } else if (mounted) {
      setVisible(false);
      const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-exit')) || 0;
      const t = setTimeout(() => {
        setMounted(false);
        returnFocus.current?.focus?.();
      }, ms);
      return () => clearTimeout(t);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus the first control as soon as the panel exists: synchronously, still inside the
  // tap that opened it, which is what lets iOS Safari raise the keyboard.
  useLayoutEffect(() => {
    if (!mounted) return;
    const el = panel.current;
    const target = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el;
    target?.focus({ preventScroll: true });
  }, [mounted]);

  // lock background scroll
  useEffect(() => {
    if (!visible) return;
    document.documentElement.classList.add('sheet-open');
    return () => document.documentElement.classList.remove('sheet-open');
  }, [visible]);

  const requestClose = useCallback(() => {
    if (!locked) onClose();
  }, [locked, onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      requestClose();
    }
    if (e.key === 'Tab' && panel.current) {
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (locked) return;
    drag.current = { startY: e.touches[0].clientY, dy: 0, t: Date.now() };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current || !panel.current) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.startY);
    drag.current.dy = dy;
    panel.current.style.transition = 'none';
    panel.current.style.transform = `translateY(${dy}px)`;
  };
  const onTouchEnd = () => {
    if (!drag.current || !panel.current) return;
    const { dy, t } = drag.current;
    const velocity = dy / Math.max(1, Date.now() - t);
    panel.current.style.transition = '';
    panel.current.style.transform = '';
    drag.current = null;
    if (dy > 120 || velocity > 0.6) requestClose();
  };

  if (!mounted) return null;
  return createPortal(
    <div className={`sheet-root${visible ? ' visible' : ''}`}>
      <div className="sheet-backdrop" onClick={requestClose} aria-hidden />
      <div
        ref={panel}
        className={`sheet${tall ? ' sheet-tall' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-header" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-header-row">
            <div className="sheet-leading">{leading}</div>
            <h2 className="sheet-title">{title}</h2>
            <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close" disabled={locked}>
              <X size={22} aria-hidden />
            </button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
