// Usage: node tests/web_shot.mjs <outdir> <script.json|scenario.mjs|-> [w h] [touch] [site=<dir>]   Serves build/site and drives it in Chrome.
// JSON steps: ["click",x,y] ["rclick",x,y] ["dbl",x,y] ["sclick",x,y] ["drag",x1,y1,x2,y2] ["rdrag",...] ["key",k] ["wait",ms] ["shot",name] ["move",x,y] ["wheel",dy]
//   ["tap",x,y] ["swipe",x1,y1,x2,y2] ["pinch",cx,cy,from,to] ["size",w,h] ["qa","return Game.battle.sel"]   (qa needs a build from tests/qa_build.sh)
// scenario.mjs: export default async (t) => { await t.click(1,2); t.ok(await t.qa('return b.sel.size()') === 1, 'selected'); }
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const require = createRequire('/opt/node22/lib/node_modules/'); const { chromium } = require('playwright');
const args = process.argv.slice(2), touch = args.includes('touch'), siteArg = args.find(a => a.startsWith('site='));
const [out, script, w = 1280, h = 720] = args.filter(a => a !== 'touch' && !a.startsWith('site=')); fs.mkdirSync(out, { recursive: true });
const root = siteArg ? siteArg.slice(5) + '/' : new URL('../build/site/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--mute-audio'] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); let bad = 0, loads = 0;
p.on('console', m => { if (m.type() === 'error' || /ERROR|TEST/.test(m.text())) console.log('[page]', m.text().slice(0, 600)); }); p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e).slice(0, 400)); });
p.on('load', () => loads++);
await p.addInitScript(() => { const f = WebAssembly.instantiate; WebAssembly.instantiate = async (...a) => { const r = await f(...a); const e = (r.instance || r).exports; window.__mem = Object.values(e).find(x => x instanceof WebAssembly.Memory); return r; }; const g = WebAssembly.instantiateStreaming; WebAssembly.instantiateStreaming = async (...a) => { const r = await g(...a); window.__mem = Object.values(r.instance.exports).find(x => x instanceof WebAssembly.Memory); return r; }; });
const url = `http://127.0.0.1:${srv.address().port}/`;
const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const t = {
  p, cdp, url, w: +w, h: +h, loads: () => loads, wait: ms => p.waitForTimeout(ms),
  start: async () => { await p.goto(url); await p.waitForSelector('#play:enabled', { timeout: 60000 }); if (touch) await p.tap('#play'); else await p.click('#play'); await p.waitForSelector('#gate', { state: 'detached', timeout: 60000 }); await t.wait(1500); },
  ok: (v, name, info = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, info); },
  qa: async s => { const r = await p.evaluate(x => window.qa(x), s); if (r === 'COMPILE ERROR') throw new Error('qa: ' + s); return r; },
  click: (x, y, o = {}) => p.mouse.click(x, y, { delay: 60, ...o }), rclick: (x, y) => p.mouse.click(x, y, { button: 'right', delay: 60 }),
  dbl: async (x, y) => { await p.mouse.click(x, y, { delay: 30 }); await t.wait(60); await p.mouse.click(x, y, { delay: 30 }); },
  sclick: async (x, y) => { await p.keyboard.down('Shift'); await t.click(x, y); await p.keyboard.up('Shift'); },
  drag: async (x1, y1, x2, y2, button = 'left', steps = 10) => { await p.mouse.move(x1, y1); await p.mouse.down({ button }); for (let i = 1; i <= steps; i++) { await p.mouse.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps); await t.wait(16); } await t.wait(150); await p.mouse.up({ button }); },
  rdrag: (...a) => t.drag(...a, 'right'), move: (x, y) => p.mouse.move(x, y), wheel: (dy, dx = 0) => p.mouse.wheel(dx, dy), key: k => p.keyboard.press(k, { delay: 60 }),
  tap: async (x, y) => { await tp('touchStart', [[x, y]]); await t.wait(70); await tp('touchEnd', []); },
  swipe: async (x1, y1, x2, y2, n = 10) => { await tp('touchStart', [[x1, y1]]); for (let i = 1; i <= n; i++) { await t.wait(25); await tp('touchMove', [[x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]]); } await t.wait(80); await tp('touchEnd', []); },
  pinch: async (cx, cy, from, to, n = 12) => { await tp('touchStart', [[cx - from / 2, cy]]); await tp('touchStart', [[cx - from / 2, cy], [cx + from / 2, cy]]); for (let i = 1; i <= n; i++) { const d = (from + (to - from) * i / n) / 2; await t.wait(25); await tp('touchMove', [[cx - d, cy], [cx + d, cy]]); } await t.wait(60); await tp('touchEnd', []); },
  size: (nw, nh) => { t.w = nw; t.h = nh; return p.setViewportSize({ width: nw, height: nh }); },
  shot: n => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, scale: 'css' }),
};
try {
  await t.start();
  if (script?.endsWith('.mjs')) await (await import(pathToFileURL(path.resolve(script)))).default(t);
  else for (const [k, ...a] of script && script !== '-' ? JSON.parse(fs.readFileSync(script)) : [['wait', 3000], ['shot', 'menu']]) { const r = await t[k](...a); if (k === 'qa') console.log('[qa]', JSON.stringify(r)); }
} catch (e) { bad++; console.log('[driver]', e.stack.slice(0, 800)); await t.shot('crash').catch(() => 0); }
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
