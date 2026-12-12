import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

const EMAIL = process.env.DEV_EMAIL || 'owner@example.com';
const PASSWORD = process.env.DEV_PASSWORD || 'Tr41n-Wr1ting-Desk-77';
const stamp = Date.now().toString(36);

async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/analytics/);
}

const body = (page: Page) => page.locator('.koenig-lexical [contenteditable="true"]').first();

test.describe.serial('Ghost Admin PWA', () => {
  let page: Page;
  let postUrl = '';

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ ...test.info().project.use });
  });
  test.afterAll(async () => page.close());

  test('log in', async () => {
    await login(page);
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible();
  });

  test('create a draft, type in Koenig, autosave', async () => {
    await page.getByRole('link', { name: 'Posts' }).click();
    await page.getByRole('button', { name: 'New post' }).click();
    await expect(page).toHaveURL(/\/editor\/posts\/new/);
    await page.getByLabel('Title').fill(`E2E draft ${stamp}`);
    await page.getByLabel('Title').press('Enter');
    await body(page).pressSequentially('Typed on a train with Koenig.', { delay: 10 });
    // autosave fires ~3s after typing stops and swaps the URL to the real id
    await expect(page.locator('.editor-status')).toContainText('Saved', { timeout: 15_000 });
    await expect.poll(() => page.url(), { timeout: 10_000 }).toMatch(/\/editor\/posts\/[0-9a-f]{24}$/);
    postUrl = new URL(page.url()).pathname;
  });

  test('upload an image into Koenig', async () => {
    await body(page).press('End');
    await body(page).press('Enter');
    await body(page).pressSequentially('/image', { delay: 20 });
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    await (await chooser).setFiles(path.join(import.meta.dirname, 'fixture.png'));
    await expect(page.locator('.koenig-lexical img[src*="/content/images/"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.editor-status')).toContainText('Saved', { timeout: 15_000 });
  });

  test('publish', async () => {
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: /Publish post, right now/ }).click();
    await expect(page.getByText(/Your post is live/)).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).first().click();
    await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();
  });

  test('edit a published post and update it', async () => {
    await page.goto(postUrl);
    await body(page).click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' Edited after publishing.');
    const update = page.getByRole('button', { name: 'Update' });
    await expect(update).toBeEnabled();
    // published posts must NOT autosave
    await page.waitForTimeout(4000);
    await expect(page.locator('.editor-status')).toContainText('Unsaved changes');
    await update.click();
    await expect(page.getByText('Post updated')).toBeVisible();
  });

  test('create a tag', async () => {
    await page.goto('/tags/new');
    await page.getByLabel('Name').fill(`E2E tag ${stamp}`);
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.getByText('Tag created')).toBeVisible();
    await page.goto('/tags');
    await expect(page.getByText(`E2E tag ${stamp}`)).toBeVisible();
  });

  test('add a member', async () => {
    await page.goto('/members');
    await expect(page.locator('.member-row').first()).toBeVisible();
    await page.getByRole('button', { name: 'Add member' }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Add member' });
    await expect(sheet).toBeVisible();
    await sheet.getByLabel('Name').fill('E2E Member');
    await sheet.getByLabel('Email', { exact: true }).fill(`e2e-${stamp}@example.com`);
    await expect(sheet.getByLabel('Email', { exact: true })).toHaveValue(`e2e-${stamp}@example.com`);
    await page.getByRole('button', { name: 'Add member' }).last().click();
    await expect(page.getByText('Member added')).toBeVisible();
    await expect(page).toHaveURL(/\/members\/[0-9a-f]{24}$/);
  });

  test('change the site title and revert it', async () => {
    await page.goto('/settings/general');
    const title = page.getByLabel('Site title');
    const original = await title.inputValue();
    await title.fill(`${original} (e2e)`);
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Site title')).toHaveValue(`${original} (e2e)`);
    await page.getByLabel('Site title').fill(original);
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.getByText('Settings saved').first()).toBeVisible();
  });

  test('log out', async () => {
    await page.goto('/more');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('button', { name: 'Sign out' }).last().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/posts');
    await expect(page).toHaveURL(/\/login/);
  });
});
