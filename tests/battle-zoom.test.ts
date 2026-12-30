import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';

const PORT = 4188;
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
  throw new Error('Vite did not start for the zoom check');
}

beforeAll(async () => {
  server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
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

describe('battle zoom stays smooth', () => {
  it('keeps linear filtering and continuous zoom on Farms', async () => {
    const page = await browser!.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await page.goto(`${BASE}/?battle=farms`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.bt-bottom', { timeout: 20000, state: 'attached' });
    await page.waitForTimeout(500);
    const zooms = [0.62, 1, 1.37];
    for (const zoom of zooms) {
      await page.evaluate((target) => {
        (window as unknown as { __battleSetZoom: (zoom: number) => void }).__battleSetZoom(target);
      }, zoom);
      await page.waitForTimeout(200);
      const current = await page.evaluate(() => (window as unknown as { __battleZoom: () => number }).__battleZoom());
      expect(current).toBeCloseTo(zoom, 2);
      const smooth = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const ctx = canvas?.getContext('2d');
        return ctx ? ctx.imageSmoothingEnabled : false;
      });
      expect(smooth).toBe(true);
    }
    await page.close();
  }, 30000);
});
