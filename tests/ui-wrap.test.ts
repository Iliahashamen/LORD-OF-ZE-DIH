import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';

const PORT = 4177;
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
  throw new Error('Vite did not start for the wrap check');
}

async function clickSel(page: Page, sel: string): Promise<void> {
  const ok = await page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }, sel);
  if (!ok) throw new Error(`missing ${sel}`);
}

async function wrappedLabels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('button:not(.cmd):not(.power-node), .title, .panel-head, .cmd span, .cmd small, .pick b, .power-node b, .power-node small')];
    const wrapped: string[] = [];
    for (const el of nodes) {
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const tops = new Set<number>();
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent?.trim()) continue;
        if (node.parentElement?.closest('small') && el.matches('button.choice, button.pick')) continue;
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.width > 0 && rect.height > 0) tops.add(Math.round(rect.top));
        }
      }
      const label = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (tops.size > 1) wrapped.push(label);
      if (el.scrollWidth > el.clientWidth + 1) wrapped.push(`${label} overflow`);
    }
    return wrapped;
  });
}

async function openGame(page: Page, lang: 'en' | 'ru'): Promise<void> {
  await page.addInitScript((language) => {
    localStorage.clear();
    localStorage.setItem('lozd-settings-v1', JSON.stringify({ master: 0.8, music: 0.55, sfx: 0.8, mute: true, brightness: 1, quality: 'low', lang: language }));
    localStorage.setItem('lozd-hints-v1', 'done');
  }, lang);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('button[data-act="play"], button[data-act="continue"]', { timeout: 8000 });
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

describe('button labels stay on one line', () => {
  for (const [width, height] of [[1366, 768], [1440, 900]] as const) {
    for (const lang of ['ru', 'en'] as const) {
      it(`${lang} at ${width}x${height}`, async () => {
        const page = await browser!.newPage({ viewport: { width, height } });
        await openGame(page, lang);
        const screens: string[] = [];
        const check = async (name: string) => {
          const wrapped = await wrappedLabels(page);
          if (wrapped.length) screens.push(`${name}: ${wrapped.join(' | ')}`);
        };
        await check('menu');
        await clickSel(page, 'button[data-act="play"], button[data-act="continue"]');
        await page.waitForTimeout(200);
        await check('modes');
        await clickSel(page, 'button[data-act="skirmish"]');
        await page.waitForTimeout(200);
        await check('setup');
        await clickSel(page, 'button[data-act="back"]');
        await page.waitForTimeout(150);
        await clickSel(page, 'button[data-act="back"]');
        await page.waitForTimeout(150);
        await clickSel(page, 'button[data-act="settings"]');
        await page.waitForTimeout(200);
        await check('settings');
        await clickSel(page, 'button[data-act="close-settings"]');
        await page.waitForTimeout(150);
        await clickSel(page, 'button[data-act="play"], button[data-act="continue"]');
        await page.waitForTimeout(150);
        await clickSel(page, 'button[data-act="skirmish"]');
        await page.waitForTimeout(150);
        await clickSel(page, 'button[data-act="begin"]');
        await page.waitForTimeout(1100);
        await check('hud');
        await clickSel(page, 'button[data-act="powers"]');
        await page.waitForTimeout(200);
        await check('powers');
        await clickSel(page, 'button[data-act="close-powers"]');
        await page.waitForTimeout(150);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        await check('pause');
        await page.close();
        expect(screens).toEqual([]);
      }, 30000);
    }
  }
});
