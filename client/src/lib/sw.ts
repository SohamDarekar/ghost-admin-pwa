import { registerSW } from 'virtual:pwa-register';

/** Registers the service worker; a new version activates on the next launch. */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Apply the update when the app is next hidden, so we never reload mid-edit.
      const apply = () => {
        if (document.visibilityState === 'hidden' && !window.location.pathname.startsWith('/editor')) {
          document.removeEventListener('visibilitychange', apply);
          void update(true);
        }
      };
      document.addEventListener('visibilitychange', apply);
    },
  });
}
