import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { onUnauthorized } from './api/client';
import { useMe, useSite } from './api/hooks';
import { AppShell } from './components/layout';
import { OfflineBanner } from './components/feedback';
import { Spinner } from './components/ui';
import { Login } from './screens/Login';
import { Analytics } from './screens/Analytics';
import { PostList } from './screens/PostList';
import { More } from './screens/More';
import { TagList, TagEdit } from './screens/Tags';
import { MemberList, MemberDetail, LabelsScreen } from './screens/Members';
import { SettingsHome, GeneralSettings, NavigationSettings, CodeInjectionSettings, StaffSettings, StaffUser } from './screens/Settings';
import { useKeyboardInset } from './lib/hooks';

// Koenig is ~3.5 MB: keep it out of the list screens' bundle.
const Editor = lazy(() => import('./editor/Editor'));

function RequireAuth() {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useSite();
  const me = useMe();

  useEffect(
    () =>
      onUnauthorized(() => {
        qc.setQueryData(['me'], null);
        const next = window.location.pathname + window.location.search;
        sessionStorage.setItem('returnTo', next);
        navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
      }),
    [navigate, qc],
  );

  if (me.isLoading) return <Spinner label="Checking sign-in" />;
  if (!me.data) {
    // Offline with no session info: still let the cached shell render drafts.
    if (me.error && (me.error as { status?: number }).status === 0) return <Outlet />;
    // 401/403 "Authorization failed" both mean: not signed in.
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

function EditorLayout() {
  useKeyboardInset();
  return (
    <div className="editor-shell">
      <OfflineBanner />
      <Suspense fallback={<Spinner label="Loading editor" />}>
        <Outlet />
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route element={<EditorLayout />}>
          <Route path="/editor/:type/:id" element={<Editor />} />
        </Route>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/analytics" replace />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/posts" element={<PostList type="posts" />} />
          <Route path="/pages" element={<PostList type="pages" />} />
          <Route path="/members" element={<MemberList />} />
          <Route path="/members/labels" element={<LabelsScreen />} />
          <Route path="/members/:id" element={<MemberDetail />} />
          <Route path="/more" element={<More />} />
          <Route path="/tags" element={<TagList />} />
          <Route path="/tags/:id" element={<TagEdit />} />
          <Route path="/settings" element={<SettingsHome />} />
          <Route path="/settings/general" element={<GeneralSettings />} />
          <Route path="/settings/navigation" element={<NavigationSettings />} />
          <Route path="/settings/code-injection" element={<CodeInjectionSettings />} />
          <Route path="/settings/staff" element={<StaffSettings />} />
          <Route path="/settings/staff/:slug" element={<StaffUser />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
