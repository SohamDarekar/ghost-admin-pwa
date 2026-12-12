#!/usr/bin/env node
// Seeds the throwaway local Ghost (dev/docker-compose.ghost.yml): owner user, tags, posts, members.
// These credentials are for the local dev container only.
const GHOST = process.env.GHOST_URL || 'http://localhost:2368';
export const DEV_USER = {
  name: 'Dev Owner',
  email: process.env.DEV_EMAIL || 'owner@example.com',
  password: process.env.DEV_PASSWORD || 'Tr41n-Wr1ting-Desk-77',
  blogTitle: 'Bits by Soh4m (dev)',
};

const api = `${GHOST}/ghost/api/admin`;
let cookie = '';

async function call(method, path, body) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: GHOST,
      'accept-version': 'v6.0',
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  if (setCookie.length) cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) {
    const msg = json?.errors?.[0]?.message || text;
    const err = new Error(`${method} ${path} → ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

async function waitForGhost() {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${api}/site/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('Ghost did not come up on ' + GHOST);
}

const para = (text) => ({
  children: [{ detail: 0, format: 0, mode: 'normal', style: '', text, type: 'extended-text', version: 1 }],
  direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1,
});
const lexical = (...paras) =>
  JSON.stringify({ root: { children: paras.map(para), direction: 'ltr', format: '', indent: 0, type: 'root', version: 1 } });

async function main() {
  await waitForGhost();
  const setup = await call('GET', '/authentication/setup/');
  if (!setup.setup[0].status) {
    await call('POST', '/authentication/setup/', { setup: [DEV_USER] });
    console.log('created owner', DEV_USER.email);
  } else {
    console.log('owner exists');
  }
  await call('POST', '/session/', { username: DEV_USER.email, password: DEV_USER.password });

  const existing = await call('GET', '/posts/?limit=all&fields=title');
  if (existing.posts.some((p) => p.title.startsWith('Seed:'))) {
    console.log('already seeded');
    return;
  }

  const tagNames = ['Homelab', 'Linux', 'Writing', '#internal-note'];
  const tags = [];
  for (const name of tagNames) {
    const { tags: [t] } = await call('POST', '/tags/', { tags: [{ name, description: `${name} posts` }] });
    tags.push(t);
  }

  const now = Date.now();
  const posts = [
    { title: 'Seed: Building a tailnet-only homelab', status: 'published', tags: [tags[0], tags[1]], published_at: new Date(now - 864e5 * 3).toISOString(), feature_image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200' },
    { title: 'Seed: Arch Linux on an old Pavilion', status: 'published', tags: [tags[1]], published_at: new Date(now - 864e5 * 10).toISOString() },
    { title: 'Seed: Drafting on the train', status: 'draft', tags: [tags[2]] },
    { title: 'Seed: Scheduled thoughts', status: 'scheduled', tags: [tags[2]], published_at: new Date(now + 864e5 * 5).toISOString() },
    ...Array.from({ length: 18 }, (_, i) => ({ title: `Seed: Archive post ${i + 1}`, status: 'published', tags: [tags[i % 3]], published_at: new Date(now - 864e5 * (20 + i * 4)).toISOString() })),
  ];
  for (const p of posts) {
    await call('POST', '/posts/', {
      posts: [{ ...p, lexical: lexical(`${p.title.replace('Seed: ', '')} — sample content.`, 'Second paragraph for word count.'), custom_excerpt: 'A seeded post for local testing.' }],
    });
  }
  await call('POST', '/pages/', { pages: [{ title: 'Seed: About', status: 'published', lexical: lexical('About this site.') }] });
  await call('POST', '/pages/', { pages: [{ title: 'Seed: Uses', status: 'draft', lexical: lexical('Tools I use.') }] });

  const members = [
    ['Ada Lovelace', 'ada@example.com', ['VIP']],
    ['Linus T', 'linus@example.com', []],
    ['Grace Hopper', 'grace@example.com', ['VIP', 'Beta']],
    ...Array.from({ length: 22 }, (_, i) => [`Reader ${i + 1}`, `reader${i + 1}@example.com`, i % 4 === 0 ? ['Beta'] : []]),
  ];
  for (const [name, email, labels] of members) {
    await call('POST', '/members/', { members: [{ name, email, labels: labels.map((l) => ({ name: l })), note: '' }] });
  }
  console.log(`seeded ${posts.length} posts, 2 pages, ${tags.length} tags, ${members.length} members`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
