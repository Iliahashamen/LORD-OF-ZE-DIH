import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';

const PORT = 4194;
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
  throw new Error('Vite did not start for the battle control check');
}

async function openFarms(page: Page): Promise<void> {
  await page.goto(`${BASE}/?battle=farms&lang=en`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.bt-bottom', { timeout: 20000, state: 'attached' });
  await page.waitForFunction(() => !!(window as unknown as { __battle?: unknown }).__battle);
  await page.waitForTimeout(400);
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

describe('battle controls', () => {
  it('selects a squad from its card and shows the selection', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    await page.locator('[data-squad="p1"]').click();
    const selected = await page.evaluate(() => (window as unknown as { __battle: { selected: string } }).__battle.selected);
    expect(selected).toBe('p1');
    expect(await page.locator('[data-squad="p1"].pick').count()).toBe(1);
    await page.close();
  }, 30000);

  it('moves a deployed squad more than 100px within 3 seconds', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    const card = page.locator('[data-squad="p1"]');
    const box = await card.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(720, 620, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(1600);
    const before = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { fighters: { squadId: string; alive: boolean; x: number; y: number }[] } }).__battle;
      const squad = sim.fighters.filter((unit) => unit.squadId === 'p1' && unit.alive);
      const screen = (window as unknown as { __battleScreen: (x: number, y: number) => { x: number; y: number } }).__battleScreen;
      const x = squad.reduce((sum, unit) => sum + unit.x, 0) / squad.length;
      const y = squad.reduce((sum, unit) => sum + unit.y, 0) / squad.length;
      return { x, y, screen: screen(x, y), count: squad.length };
    });
    expect(before.count).toBeGreaterThan(0);
    await page.mouse.click(before.screen.x, before.screen.y);
    await page.mouse.click(before.screen.x, Math.max(160, before.screen.y - 260));
    const started = await page.evaluate(() => (window as unknown as { __battle: { time: number } }).__battle.time);
    const deadline = Date.now() + 8000;
    let moved = 0;
    while (Date.now() < deadline) {
      const sample = await page.evaluate((startTime) => {
        const sim = (window as unknown as { __battle: { time: number; fighters: { squadId: string; alive: boolean; x: number; y: number }[] } }).__battle;
        const squad = sim.fighters.filter((unit) => unit.squadId === 'p1' && unit.alive);
        const screen = (window as unknown as { __battleScreen: (x: number, y: number) => { x: number; y: number } }).__battleScreen;
        const x = squad.reduce((sum, unit) => sum + unit.x, 0) / squad.length;
        const y = squad.reduce((sum, unit) => sum + unit.y, 0) / squad.length;
        return { screen: screen(x, y), elapsed: sim.time - startTime };
      }, started);
      moved = Math.hypot(sample.screen.x - before.screen.x, sample.screen.y - before.screen.y);
      if (moved > 100 && sample.elapsed <= 3.05) break;
      if (sample.elapsed > 3.05) break;
      await page.waitForTimeout(100);
    }
    expect(moved).toBeGreaterThan(100);
    await page.close();
  }, 30000);

  it('attacks when the selected squad clicks an enemy', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { deploy: (id: string, x: number, y: number) => void; fighters: { side: string; x: number; y: number; squadId: string }[] } }).__battle;
      sim.deploy('p1', 15.6, 19);
      const foe = sim.fighters.find((unit) => unit.side === 'enemy')!;
      foe.x = 15.6;
      foe.y = 16.4;
    });
    await page.waitForTimeout(250);
    const points = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { fighters: { side: string; alive: boolean; squadId: string; x: number; y: number }[] } }).__battle;
      const screen = (window as unknown as { __battleScreen: (x: number, y: number) => { x: number; y: number } }).__battleScreen;
      const squad = sim.fighters.filter((unit) => unit.squadId === 'p1' && unit.alive);
      const foe = sim.fighters.find((unit) => unit.side === 'enemy' && unit.alive)!;
      const x = squad.reduce((sum, unit) => sum + unit.x, 0) / squad.length;
      const y = squad.reduce((sum, unit) => sum + unit.y, 0) / squad.length;
      return { self: screen(x, y), foe: screen(foe.x, foe.y), foeId: foe.squadId };
    });
    await page.mouse.click(points.self.x, points.self.y);
    await page.mouse.click(points.foe.x, points.foe.y);
    const order = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { orders: Map<string, { target: string | null }> } }).__battle;
      return sim.orders.get('p1')?.target ?? null;
    });
    expect(order).toBe(points.foeId);
    await page.close();
  }, 30000);

  it('holds the enemy and offers deploy all before the first squad lands', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    expect(await page.locator('[data-deploy-all]').count()).toBe(1);
    expect(await page.locator('.bt-advance').innerText()).toMatch(/Enemy advances in \d+s/);
    const before = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { fighters: { side: string; y: number }[]; time: number } }).__battle;
      const enemies = sim.fighters.filter((unit) => unit.side === 'enemy');
      return enemies.reduce((sum, unit) => sum + unit.y, 0) / enemies.length;
    });
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { fighters: { side: string; y: number }[] } }).__battle;
      const enemies = sim.fighters.filter((unit) => unit.side === 'enemy');
      return enemies.reduce((sum, unit) => sum + unit.y, 0) / enemies.length;
    });
    expect(Math.abs(after - before)).toBeLessThan(0.2);
    await page.locator('[data-deploy-all]').click();
    const live = await page.evaluate(() => (window as unknown as { __battle: { fighters: { side: string }[] } }).__battle.fighters.filter((unit) => unit.side === 'player').length);
    expect(live).toBeGreaterThan(0);
    await page.close();
  }, 30000);

  it('deploys a squad by dragging its card onto the field', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    const before = await page.evaluate(() => (window as unknown as { __battle: { fighters: { side: string }[] } }).__battle.fighters.filter((unit) => unit.side === 'player').length);
    expect(before).toBe(0);
    const card = page.locator('[data-squad="p2"]');
    const box = await card.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(700, 600, { steps: 10 });
    const ghost = await page.evaluate(() => (window as unknown as { __battle: { deployGhost: { squadId: string } | null } }).__battle.deployGhost);
    expect(ghost?.squadId).toBe('p2');
    expect(await page.locator('.bt-ghost').count()).toBe(0);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => {
      const sim = (window as unknown as { __battle: { fighters: { side: string; squadId: string }[]; reserveCount: (id: string) => number } }).__battle;
      return {
        live: sim.fighters.filter((unit) => unit.squadId === 'p2').length,
        reserve: sim.reserveCount('p2'),
      };
    });
    expect(after.live).toBeGreaterThan(0);
    expect(after.reserve).toBe(0);
    await page.close();
  }, 30000);

  it('does not drift the camera while the mouse rests mid-screen', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    await page.mouse.move(720, 420);
    const before = await page.evaluate(() => (window as unknown as { __battleCam: () => { x: number; y: number; zoom: number } }).__battleCam());
    await page.waitForTimeout(5000);
    const after = await page.evaluate(() => (window as unknown as { __battleCam: () => { x: number; y: number; zoom: number } }).__battleCam());
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    await page.close();
  }, 30000);

  it('keeps zoom stable when the wheel is idle', async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    await openFarms(page);
    const before = await page.evaluate(() => (window as unknown as { __battleZoom: () => number }).__battleZoom());
    await page.mouse.move(720, 420);
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => (window as unknown as { __battleZoom: () => number }).__battleZoom());
    expect(after).toBeCloseTo(before, 3);
    await page.close();
  }, 30000);
});
