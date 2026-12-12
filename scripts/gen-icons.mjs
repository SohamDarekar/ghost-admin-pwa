// Renders PWA icons from client/public/icons/ghost.svg with Playwright's Chromium.
// Run: node scripts/gen-icons.mjs
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const dir = new URL('../client/public/icons/', import.meta.url).pathname;
const svg = await readFile(dir + 'ghost.svg', 'utf8');
const glyph = svg.replace(/<rect[^>]*\/>/, ''); // glyph without the rounded tile
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(name, size, html) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:#0A0A0B">${html}</body></html>`);
  await page.screenshot({ path: dir + name, omitBackground: false });
}
const full = (s) => svg.replace('<svg ', `<svg width="${s}" height="${s}" `);
// iOS/Android "any" icons: full-bleed square (iOS rounds it itself).
const square = (s) => glyph.replace('<svg ', `<svg width="${s}" height="${s}" style="display:block;background:#0A0A0B" `);
// Maskable: glyph inside the 80% safe zone.
const maskable = (s) => `<div style="width:${s}px;height:${s}px;display:grid;place-items:center;background:#0A0A0B">${glyph.replace('<svg ', `<svg width="${Math.round(s * 0.8)}" height="${Math.round(s * 0.8)}" `)}</div>`;

await render('icon-192.png', 192, full(192));
await render('icon-512.png', 512, full(512));
await render('maskable-512.png', 512, maskable(512));
await render('apple-touch-icon.png', 180, square(180));
await browser.close();
console.log('icons written');
