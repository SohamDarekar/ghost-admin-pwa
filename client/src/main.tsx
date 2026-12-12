import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { GhostError } from './api/client';
import { FeedbackProvider } from './components/feedback';
import { registerServiceWorker } from './lib/sw';
import '../../design-system/ghost-admin-pwa/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => {
        const status = (err as GhostError)?.status;
        if (status && status >= 400 && status < 500) return false;
        return count < 2;
      },
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    },
    mutations: { retry: false },
  },
});

// A data router is needed for useBlocker (unsaved-changes guards).
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <FeedbackProvider>
        <App />
      </FeedbackProvider>
    ),
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

registerServiceWorker();
