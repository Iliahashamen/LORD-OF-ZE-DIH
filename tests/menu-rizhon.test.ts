import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';

const PORT = 4178;
const BASE = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let browser: Browser | undefined;

async function waitForServer(): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 20000) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      /* vite is still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Vite did not start for the RIZHON menu check');
}

async function clickSel(page: Page, sel: string): Promise<void> {
  const ok = await page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }, sel);
  expect(ok).toBe(true);
}

beforeAll(async () => {
  server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: process.cwd(),
    stdio: 'ignore',
  });
  await waitForServer();
  browser = await chromium.launch({ headless: true });
}, 30000);

afterAll(async () => {
  await browser?.close();
  server?.kill('SIGTERM');
});

describe('Play faction RIZHON opens the campaign town', () => {
  it('opens army prep for Farms with the battle district id', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('lozd-settings-v1', JSON.stringify({ master: 0.8, music: 0.55, sfx: 0.8, mute: true, brightness: 1, quality: 'low', lang: 'en' }));
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button[data-act="play"]', { timeout: 8000 });
    await clickSel(page, 'button[data-act="play"]');
    await page.waitForSelector('button[data-act="humans"]', { timeout: 8000 });
    await clickSel(page, 'button[data-act="humans"]');
    await page.waitForTimeout(400);

    const hit = await page.evaluate(() => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const zoom = Math.min(width / 3200, Math.max(1, height - 120) / 2240);
      return {
        x: (1600 - 1600) * zoom + width / 2,
        y: (280 - 1120) * zoom + height / 2,
      };
    });
    await page.mouse.click(hit.x, hit.y);
    await page.waitForURL(/campaign=1/, { timeout: 8000 });
    await page.waitForSelector('.camp-bar', { timeout: 8000 });
    expect(await page.locator('.camp-bar').innerText()).toContain('RIZHON');
    expect(await page.locator('.td-town').count()).toBe(0);

    await page.evaluate(() => (window as unknown as { __campaign: { openArmyPrep: (id: string) => void } }).__campaign.openArmyPrep('farms'));
    await page.waitForSelector('.army-prep', { timeout: 8000 });
    const prep = await page.locator('.army-prep').innerText();
    expect(prep).toMatch(/Farms/i);
    expect(prep).not.toMatch(/snow/i);
    await page.close();
  }, 30000);
});
