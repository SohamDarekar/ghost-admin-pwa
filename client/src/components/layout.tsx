import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { BarChart3, ChevronLeft, FileText, Loader2, MoreHorizontal, PenSquare, Users } from 'lucide-react';
import { useSite, useSettings } from '../api/hooks';
import { OfflineBanner } from './feedback';

const TABS = [
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/posts', label: 'Posts', icon: PenSquare },
  { to: '/pages', label: 'Pages', icon: FileText },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/more', label: 'More', icon: MoreHorizontal },
];

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <Icon size={24} strokeWidth={1.75} aria-hidden />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/** Shell for tabbed screens: content + bottom tab bar. */
export function AppShell() {
  return (
    <div className="shell">
      <OfflineBanner />
      <AnimatedOutlet />
      <TabBar />
    </div>
  );
}

/** iOS-like push/pop transition keyed on the location, plus an edge swipe to go back. */
export function AnimatedOutlet() {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const [dir, setDir] = useState<'push' | 'pop' | 'none'>('none');
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setDir(navType === 'POP' ? 'pop' : navType === 'REPLACE' ? 'none' : 'push');
  }, [location.key, navType]);

  // Edge swipe back (standalone PWAs have no browser back gesture).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number } | null = null;
    let dx = 0;
    const canGoBack = () => (window.history.state?.idx ?? 0) > 0;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t.clientX > 24 || !canGoBack()) return;
      start = { x: t.clientX, y: t.clientY, t: Date.now() };
      dx = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      dx = t.clientX - start.x;
      if (Math.abs(t.clientY - start.y) > 40 && dx < 30) {
        start = null;
        el.style.transform = '';
        return;
      }
      if (dx > 0) {
        el.style.transition = 'none';
        el.style.transform = `translateX(${dx}px)`;
      }
    };
    const onEnd = () => {
      if (!start) return;
      const v = dx / Math.max(1, Date.now() - start.t);
      el.style.transition = '';
      el.style.transform = '';
      start = null;
      if (dx > window.innerWidth / 3 || v > 0.5) navigate(-1);
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
    };
  }, [navigate]);

  return (
    <div ref={ref} key={location.pathname} className={`page page-${dir}`}>
      <Outlet />
    </div>
  );
}

interface HeaderProps {
  title: string;
  /** Large iOS title for root tab screens. */
  large?: boolean;
  back?: string | boolean;
  backLabel?: string;
  actions?: ReactNode;
  children?: ReactNode;
}

export function Header({ title, large, back, backLabel = 'Back', actions, children }: HeaderProps) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > (large ? 44 : 4));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [large]);

  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(typeof back === 'string' ? back : '/');
  };

  return (
    <>
      <header className={`navbar${scrolled ? ' scrolled' : ''}${large ? ' has-large' : ''}`}>
        <div className="navbar-row">
          <div className="navbar-leading">
            {back && (
              <button type="button" className="back-btn" onClick={goBack}>
                <ChevronLeft size={26} aria-hidden />
                <span>{backLabel}</span>
              </button>
            )}
          </div>
          <h1 className={`navbar-title${large && !scrolled ? ' hidden-title' : ''}`} aria-hidden={large && !scrolled ? true : undefined}>
            {title}
          </h1>
          <div className="navbar-actions">{actions}</div>
        </div>
        {children}
      </header>
      {large && (
        <div className="large-title">
          <h1>{title}</h1>
        </div>
      )}
    </>
  );
}

/** Site title, icon and Private badge (shown on the Analytics/More screens). */
export function SiteBadge() {
  const { data: site } = useSite();
  const { data: settings } = useSettings();
  if (!site) return null;
  return (
    <div className="site-badge">
      {site.icon ? <img src={site.icon} alt="" width={28} height={28} /> : <span className="site-badge-fallback" aria-hidden>{site.title.slice(0, 1)}</span>}
      <span className="site-badge-title">{site.title}</span>
      {settings?.is_private === true && <span className="pill pill-private">Private</span>}
    </div>
  );
}

/** Pull-to-refresh using window scroll. */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const THRESHOLD = 72;

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (window.scrollY <= 0 && !refreshing && !document.documentElement.classList.contains('sheet-open')) start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current == null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        setPull(0);
        return;
      }
      setPull(Math.min(120, dy * 0.5));
    };
    const onEnd = async () => {
      if (start.current == null) return;
      start.current = null;
      setPull((p) => {
        if (p >= THRESHOLD) {
          setRefreshing(true);
          onRefresh().finally(() => setRefreshing(false));
        }
        return 0;
      });
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [onRefresh, refreshing]);

  const shown = refreshing ? THRESHOLD * 0.6 : pull * 0.6;
  return (
    <>
      <div className="ptr" style={{ height: shown }} aria-hidden={!refreshing}>
        {(pull > 8 || refreshing) && (
          <Loader2
            size={24}
            className={refreshing ? 'spin' : ''}
            style={{ transform: refreshing ? undefined : `rotate(${pull * 3}deg)`, opacity: Math.min(1, pull / THRESHOLD + (refreshing ? 1 : 0)) }}
            aria-label={refreshing ? 'Refreshing' : undefined}
          />
        )}
      </div>
      {children}
    </>
  );
}
