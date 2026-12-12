# Ghost Admin PWA

A mobile-first PWA that replaces Ghost Admin on iPhone. Ghost's own editor (Koenig), posts, pages, tags,
members, analytics and core settings. Runs on the homelab, reachable only over Tailscale, and talks to the
self-hosted Ghost over the internal Docker network.

- **Server:** Node 22 + Hono. Serves the built PWA and reverse-proxies `/ghost/api/admin/*` to `http://ghost:2368`
  (rewrites Host/Origin/forwarded headers, strips cookie `Domain`, streams uploads, never follows redirects).
- **Client:** React 18 + Vite + TanStack Query + `@tryghost/koenig-lexical`. Design tokens in
  `design-system/ghost-admin-pwa/tokens.css` (generated with ui-ux-pro-max, see `MASTER.md`).
- **Auth:** Ghost staff session login. The server stores no credentials and no API keys.

## 1. Coolify setup

1. In Coolify: **+ New → Resource → Private Repository (with deploy key)**.
2. Pick (or create) a deploy key, and add its public key to GitHub: *SohamDarekar/ghost-admin-pwa → Settings → Deploy keys* (read-only).
3. Repository `git@github.com:SohamDarekar/ghost-admin-pwa.git`, branch `main`, **Build pack: Docker Compose**, compose file `/docker-compose.yml`.
4. Environment variables (untick **Buildtime** on each):

   | Name | Value |
   |---|---|
   | `GHOST_INTERNAL_URL` | `http://ghost:2368` |
   | `GHOST_PUBLIC_URL` | `https://ghost.sohamdarekar.dev` |
   | `PORT` | `3000` |
   | `SITE_URL` | `https://blog.sohamdarekar.dev` (used for "View site" and share links) |
   | `SITE_POST_PATH` | `/blog/{slug}` |
   | `SITE_PAGE_PATH` | `/{slug}` |

5. Leave **Domains** empty (no Caddy labels: this must not be public). Deploy.
6. Check: `ssh nexus-vps 'curl -s http://127.0.0.1:3143/healthz'` → `{"ok":true,"ghost":true}`.

The container joins the external `coolify` network, where the Ghost container answers to the alias `ghost`.

## 2. One-time host command (Tailscale)

```sh
sudo tailscale serve --bg --https=3143 http://127.0.0.1:3143
tailscale serve status
```

The app is then at **https://homelab.tail2b2da0.ts.net:3143**.

## 3. Redeploying from the iPhone

- **Coolify web UI:** open Coolify → the resource → **Redeploy**.
- **iOS Shortcut:** in Coolify, resource → *Webhooks* → copy the **Deploy Webhook** URL, and create an API token
  (*Keys & Tokens → API tokens*, "deploy" permission). Shortcut: **Get Contents of URL** → the webhook URL, method `GET`,
  header `Authorization: Bearer <token>`. Keep the token only in the Shortcut.

## 4. Add to Home Screen

Open `https://homelab.tail2b2da0.ts.net:3143` in **Safari** → Share → **Add to Home Screen**. It launches full-screen
with its own icon. Sign in with your Ghost email and password once; the session cookie lasts as long as Ghost's
staff session.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| **403 "Request made from incorrect origin"** at login | `GHOST_PUBLIC_URL` must exactly match Ghost's `url` (scheme + host, no trailing path). The proxy sends that as `Origin`. |
| **Redirect loop / 301 to https** | Ghost redirects unless it sees `X-Forwarded-Proto: https`. The proxy always sends it; check nothing in front strips it. |
| **Signed in, but every request says signed out** | Ghost's session cookie is `Secure; SameSite=None` because its `url` is https. Use `https://homelab.tail2b2da0.ts.net:3143` (via `tailscale serve`), never `http://100.113.39.24:3143`. |
| **`/healthz` says `"ghost": false`** / `getaddrinfo ENOTFOUND ghost` | The container must be on the `coolify` network. `docker inspect <ghost container> --format '{{json .NetworkSettings.Networks.coolify.Aliases}}'` should list `ghost`; otherwise set `GHOST_INTERNAL_URL=http://<ghost container name>:2368`. |
| Uploads fail at ~1 MB | Nothing in this app limits uploads (cap 1 GB, `MAX_BODY_MB`). Check Ghost's own limits. |
| App shows an old version | The service worker updates in the background and applies the new version the next time the app is closed (never mid-edit). Close and reopen it. |

## 6. Security note

Anyone on the tailnet can reach the login page, but they still need the Ghost password; the server holds no
secrets. Optionally restrict port 3143 to your own devices in the Tailscale ACL (admin console → Access controls):

```jsonc
{
  "hosts": {
    "homelab": "100.113.39.24",
    "iphone": "100.118.51.93",
    "nexus": "100.118.107.84"
  },
  "acls": [
    // Only my iPhone and laptop may reach the Ghost Admin PWA.
    { "action": "accept", "src": ["iphone", "nexus"], "dst": ["homelab:3143"] }
    // ...keep your existing rules for other ports/services; remove any broad "*:*" rule
    // or it will still allow everyone to reach 3143.
  ]
}
```

## Development

```sh
npm install
npm run ghost:up            # local Ghost 6 (SQLite) on :2368 + Mailpit on :8025
npm run seed                # owner owner@example.com / Tr41n-Wr1ting-Desk-77 + sample content
GHOST_INTERNAL_URL=http://localhost:2368 GHOST_PUBLIC_URL=http://localhost:2368 npm run dev:server   # :3000
npm run dev                 # Vite on :5173, proxies the API to :3000
```

Tests:

```sh
npm test                    # proxy header/cookie rewriting (vitest)
npm run build
# e2e on WebKit (iPhone 14). Playwright's WebKit doesn't run on Arch, so use its container.
# Serve the built app on :3998 first (docker image or `PORT=3998 node server/dist/index.js` with the env above).
docker run --rm --network host -v "$PWD":/work -w /work --ipc=host \
  mcr.microsoft.com/playwright:v1.66.0-noble npx playwright test -c e2e/playwright.config.ts
# screenshots of every screen, both themes → docs/screenshots
docker run --rm --network host -e SCREENSHOTS=1 -v "$PWD":/work -w /work --ipc=host \
  mcr.microsoft.com/playwright:v1.66.0-noble npx playwright test -c e2e/playwright.config.ts e2e/screenshots.spec.ts
```

Inter is self-hosted (`client/public/fonts`, SIL Open Font License).
