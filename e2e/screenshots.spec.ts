import { test, type Page } from '@playwright/test';

// Not part of the regular suite: `SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts`
test.skip(!process.env.SCREENSHOTS, 'screenshots only on demand');

const OUT = 'docs/screenshots';
const shots: Array<[string, (p: Page) => Promise<void>]> = [
  ['analytics', async (p) => { await p.goto('/analytics'); }],
  ['posts', async (p) => { await p.goto('/posts'); }],
  ['pages', async (p) => { await p.goto('/pages'); }],
  ['editor', async (p) => { await p.goto('/posts'); await p.locator('.post-row').first().click(); await p.waitForSelector('.koenig-lexical [contenteditable]'); }],
  ['post-settings', async (p) => { await p.getByRole('button', { name: /post settings/i }).click(); }],
  ['publish', async (p) => { await p.goto('/posts?filter=draft'); await p.locator('.post-row').first().click(); await p.waitForSelector('.koenig-lexical [contenteditable]'); await p.getByRole('button', { name: 'Publish' }).click(); }],
  ['members', async (p) => { await p.goto('/members'); }],
  ['member-detail', async (p) => { await p.locator('.member-row').first().click(); }],
  ['tags', async (p) => { await p.goto('/tags'); }],
  ['tag-edit', async (p) => { await p.locator('.row').first().click(); }],
  ['more', async (p) => { await p.goto('/more'); }],
  ['settings', async (p) => { await p.goto('/settings'); }],
  ['settings-general', async (p) => { await p.goto('/settings/general'); }],
  ['settings-navigation', async (p) => { await p.goto('/settings/navigation'); }],
  ['settings-staff', async (p) => { await p.goto('/settings/staff'); }],
];

for (const scheme of ['dark', 'light'] as const) {
  test(`screens ${scheme}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext({ ...test.info().project.use, colorScheme: scheme, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto('/login');
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${scheme}-login.png` });
    await p.getByLabel('Email').fill(process.env.DEV_EMAIL || 'owner@example.com');
    await p.getByLabel('Password').fill(process.env.DEV_PASSWORD || 'Tr41n-Wr1ting-Desk-77');
    await p.getByRole('button', { name: 'Sign in' }).click();
    await p.waitForURL(/analytics/);
    for (const [name, go] of shots) {
      await go(p);
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${OUT}/${scheme}-${name}.png` });
    }
    await ctx.close();
  });
}
