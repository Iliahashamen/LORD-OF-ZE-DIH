import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';

const PORT = 4181;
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
  throw new Error('Vite did not start for the town control check');
}

async function openTown(lang: 'en' | 'ru', coach = false): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(({ language, showCoach }) => {
    localStorage.clear();
    localStorage.setItem('lozd-settings-v1', JSON.stringify({ master: 0.8, music: 0.55, sfx: 0.8, mute: true, brightness: 1, quality: 'low', lang: language }));
    if (!showCoach) localStorage.setItem('lozd-town-coach-v1', 'done');
  }, { language: lang, showCoach: coach });
  await page.goto(`${BASE}/?campaign=1&town=1&faction=humans`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.camp-bar', { timeout: 8000 });
  await page.waitForTimeout(250);
  return page;
}

function cameraOf(page: Page) {
  return page.evaluate(() => (window as unknown as { __campaign: { getCamera: () => { x: number; y: number; zoom: number } } }).__campaign.getCamera());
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

describe('RIZHON town controls', () => {
  it('keeps the camera still and ignores edge-scroll outside 8px', async () => {
    const page = await openTown('en');
    await page.mouse.move(720, 450);
    const start = await cameraOf(page);
    await page.waitForTimeout(700);
    expect(await cameraOf(page)).toEqual(start);

    await page.mouse.move(20, 20);
    await page.waitForTimeout(400);
    expect(await cameraOf(page)).toEqual(start);

    await page.evaluate(() => (window as unknown as { __campaign: { setZoom: (zoom: number) => void } }).__campaign.setZoom(2));
    await page.mouse.move(720, 450);
    await page.waitForTimeout(80);
    const zoomed = await cameraOf(page);
    await page.mouse.move(3, 450);
    await page.waitForTimeout(350);
    const edged = await cameraOf(page);
    expect(edged.x).toBeLessThan(zoomed.x);
    await page.close();
  }, 20000);

  it('debounces trackpad wheel noise and does not zoom at random', async () => {
    const page = await openTown('en');
    await page.mouse.move(720, 450);
    const start = await cameraOf(page);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, i % 2 === 0 ? 4 : -3);
    }
    await page.waitForTimeout(300);
    expect((await cameraOf(page)).zoom).toBeCloseTo(start.zoom, 3);

    await page.mouse.wheel(0, -80);
    await page.waitForTimeout(250);
    expect((await cameraOf(page)).zoom).toBeGreaterThan(start.zoom);
    await page.close();
  }, 20000);

  it('shows a placement ghost, a Farms attack button, recruit feedback, and disabled reasons', async () => {
    const page = await openTown('en');
    await page.click('button[data-build="farm"]');
    await page.mouse.move(640, 480);
    await page.waitForTimeout(80);
    const placing = await page.evaluate(() => {
      const camp = (window as unknown as { __campaign: { getPlacing: () => string | null; getGhost: () => { x: number; y: number } } }).__campaign;
      return { placing: camp.getPlacing(), ghost: camp.getGhost() };
    });
    expect(placing.placing).toBe('farm');
    expect(placing.ghost.x).toBeGreaterThan(0);
    expect(await page.locator('.camp-hint').innerText()).toMatch(/ghost|places|Left click/i);

    await page.keyboard.press('Escape');
    const attack = page.locator('button[data-attack="farms"]');
    expect(await attack.innerText()).toBe('Attack Farms');
    const box = await attack.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    const before = await page.evaluate(() => (window as unknown as { __campaign: { getState: () => { roster: { squads: { count: number }[] } } } }).__campaign.getState().roster.squads.reduce((sum, squad) => sum + squad.count, 0));
    await page.click('button[data-recruit="infantry"]');
    await page.waitForSelector('.camp-toast');
    expect(await page.locator('.camp-toast').innerText()).toMatch(/Foot joined the squad/);
    const after = await page.evaluate(() => (window as unknown as { __campaign: { getState: () => { roster: { squads: { count: number }[] } } } }).__campaign.getState().roster.squads.reduce((sum, squad) => sum + squad.count, 0));
    expect(after).toBe(before + 1);

    await page.evaluate(() => {
      const state = (window as unknown as { __campaign: { getState: () => { resources: { gold: number } } } }).__campaign.getState();
      state.resources.gold = 0;
    });
    await page.evaluate(() => (window as unknown as { __campaign: { showTown: () => void } }).__campaign.showTown());
    const foot = page.locator('button[data-recruit="infantry"]');
    expect(await foot.isDisabled()).toBe(true);
    expect(await foot.innerText()).toBe('Not enough gold');
    await page.close();
  }, 25000);

  it('walks the first-time hint through three steps in English and Russian', async () => {
    const en = await openTown('en', true);
    expect(await en.locator('.camp-coach').getAttribute('data-coach')).toBe('1');
    expect(await en.locator('.camp-coach').innerText()).toMatch(/1\/3/);
    const coach = await en.locator('.camp-coach').boundingBox();
    const build = await en.locator('.camp-build').boundingBox();
    const hall = await en.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return canvas ? { w: canvas.clientWidth, h: canvas.clientHeight } : { w: 0, h: 0 };
    });
    expect(coach?.x ?? 99).toBeLessThan(24);
    expect((coach?.y ?? 0) + (coach?.height ?? 0)).toBeLessThanOrEqual((build?.y ?? 0) + 2);
    expect(coach?.y ?? 0).toBeGreaterThan(hall.h * 0.45);
    const coachFont = await en.locator('.camp-coach button[data-act="coach-next"]').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(coachFont).toMatch(/Lozd Text|Palatino|serif/i);
    expect(coachFont).not.toMatch(/Pixel|Press Start/i);
    await en.click('button[data-act="coach-next"]');
    expect(await en.locator('.camp-coach').innerText()).toMatch(/2\/3/);
    await en.click('button[data-act="coach-next"]');
    expect(await en.locator('.camp-coach').innerText()).toMatch(/3\/3/);
    await en.click('button[data-act="coach-next"]');
    expect(await en.locator('.camp-coach').count()).toBe(0);
    await en.close();

    const ru = await openTown('ru', true);
    expect(await ru.locator('.camp-coach').innerText()).toMatch(/1\/3/);
    expect(await ru.locator('.camp-coach').innerText()).toMatch(/Ферма|курсором/);
    await ru.click('button[data-act="coach-skip"]');
    expect(await ru.locator('.camp-coach').count()).toBe(0);
    await ru.close();
  }, 40000);

  it('keeps the Camp panel, toast, farm sprite, and town assets usable', async () => {
    const failed: string[] = [];
    const page = await browser!.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('response', (res) => {
      if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
    });
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('lozd-settings-v1', JSON.stringify({ master: 0.8, music: 0.55, sfx: 0.8, mute: true, brightness: 1, quality: 'low', lang: 'en' }));
      localStorage.setItem('lozd-town-coach-v1', 'done');
    });
    await page.goto(`${BASE}/?campaign=1&town=1&faction=humans`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.camp-bar', { timeout: 8000 });
    await page.waitForTimeout(400);
    const attack = page.locator('button[data-attack="farms"]');
    const attackBox = await attack.boundingBox();
    expect(attackBox).toBeTruthy();
    expect((attackBox?.y ?? 0) + (attackBox?.height ?? 0)).toBeLessThanOrEqual(720);
    expect(attackBox?.y ?? 0).toBeGreaterThan(72);

    const goldBefore = await page.evaluate(() => (window as unknown as { __campaign: { getState: () => { resources: { gold: number } } } }).__campaign.getState().resources.gold);
    await page.click('button[data-build="farm"]');
    const spots = [[540, 420], [500, 460], [580, 390], [470, 400], [610, 450]];
    let placed = false;
    for (const [x, y] of spots) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(40);
      const ghost = await page.evaluate(() => (window as unknown as { __campaign: { getGhost: () => { ok: boolean } } }).__campaign.getGhost());
      if (!ghost.ok) continue;
      await page.mouse.click(x, y);
      placed = true;
      break;
    }
    expect(placed).toBe(true);
    await page.waitForSelector('.camp-toast');
    expect(await page.locator('.camp-toast').innerText()).toMatch(/Built/);
    const goldAfter = await page.evaluate(() => (window as unknown as { __campaign: { getState: () => { resources: { gold: number }; buildings: { kind: string }[] } } }).__campaign.getState());
    expect(goldAfter.resources.gold).toBeLessThan(goldBefore);
    expect(goldAfter.buildings.some((building) => building.kind === 'farm')).toBe(true);
    const toast = await page.locator('.camp-toast').boundingBox();
    const bar = await page.locator('.camp-bar').boundingBox();
    expect((toast?.y ?? 0)).toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0) - 1);
    expect(failed).toEqual([]);
    await page.close();
  }, 25000);
});
