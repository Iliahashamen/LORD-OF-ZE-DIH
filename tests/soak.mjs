// A computer player fights while random clicks, keys and drags hit the screen; prints memory use. env MIN, TOWN.
// node tests/soak_shot.mjs <out> tests/soak.mjs 1280 720 site=<qa build>/build/site
import fs from 'fs'; import { execSync } from 'child_process';
export default async (t) => {
  const min = +(process.env.MIN || 8), town = process.env.TOWN || 'rizhon', speed = +(process.env.SPEED || 1);
  let src = fs.readFileSync(new URL('./bot.gd', import.meta.url), 'utf8');
  src = src.replace('extends SceneTree', 'extends Node').replace(/func _initialize[\s\S]*?\n\n\n/, '').replace(/func _run\(\)[\s\S]*$/, '');
  src += `
var acc := 0.0
func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	sim = Game.battle.sim
	plan = ["goldmine", "barracks", "lumberyard", "farm", "house", "goldmine", "quarry", "archery", "house", "goldmine", "house", "house", "goldmine", "siegeyard", "house", "smithy", "house"]
	act_every = 4.0
func _process(_d: float) -> void:
	if not is_instance_valid(Game.battle) or Game.battle.sim != sim:
		return
	var tt: float = sim.tick * DT
	if tt < next_act or sim.state == "lost" or sim.state == "won" or sim.state == "finale":
		return
	next_act = tt + act_every
	turn += 1
	if not _economy():
		_war(tt)
	else:
		_war(tt)
	var ids := _army()
	if not ids.is_empty():
		Game.battle.focus(_center(ids))
	if turn % 7 == 0:
		Game.battle.select_army()
	if turn % 9 == 3:
		Game.battle.send_one()
	elif turn % 9 == 7:
		Game.battle.rejoin()
	if turn % 11 == 0:
		Game.battle.hud.open_city()
		get_tree().create_timer(1.0).timeout.connect(func() -> void: if Game.battle.hud._city != null: Game.battle.hud._city.closed.emit())
	if turn % 13 == 0:
		Game.battle.cam.zoom_goal = [0.5, 0.8, 1.2, 1.6][randi() % 4]
`;
  const b64 = Buffer.from(src).toString('base64');
  await t.qa(`Game.town = "${town}"\nTutorial.reset()\nGame.start_battle()`);
  for (let i = 0; i < 120; i++) { await t.wait(500); if (await t.qa('return Game.battle != null').catch(() => false)) break; }
  t.p.on('crash', () => console.log('PAGE CRASHED'));
  await t.p.evaluate(() => { const c = document.getElementById('canvas'); c.addEventListener('webglcontextlost', () => console.error('CONTEXT LOST')); });
  console.log(await t.qa(`var s := GDScript.new()\ns.source_code = Marshalls.base64_to_utf8("${b64}")\nprint(s.reload())\nvar n = s.new()\nn.name = "Bot"\nq.add_child(n)\nb.speed = ${speed}.0\nreturn str(n)`));
  const rss = () => { let o = {}; for (const l of execSync("ps -eo pid,rss,args | grep -- '--type=' | grep -v grep").toString().split('\n')) { const m = l.match(/^\s*\d+\s+(\d+).*--type=(\S+)/); if (m && +m[1] > 80000) o[m[2]] = Math.max(o[m[2]] || 0, Math.round(m[1] / 1024)); } return o; };
  const t0 = Date.now();
  while (Date.now() - t0 < min * 60000) { await t.qa('b.paused = false\nb.speed = 2.0');
    const r = !(await t.qa('return Game.battle != null')) ? [0,'none'] : await t.qa('return [sim.tick * 0.05, sim.state, Performance.get_monitor(Performance.OBJECT_COUNT), Performance.get_monitor(Performance.OBJECT_NODE_COUNT), Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT), Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT), Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED)/1e6, Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED)/1e6, sim.units.size(), sim.captured.size(), Engine.get_frames_per_second()]');
    const wasm = await t.p.evaluate(() => (window.__mem ? window.__mem.buffer.byteLength / 1e6 : -1));
    console.log(((Date.now() - t0) / 1000 | 0) + 's', r.map(x => typeof x === 'number' ? Math.round(x) : x).join(' '), 'wasm', wasm | 0, JSON.stringify(rss()));
    if (r[1] !== 'play') { await t.wait(9000); await t.shot('end'); }
    const R = (a, b) => a + Math.random() * (b - a), keys = ['KeyB','KeyF','KeyG','KeyJ','KeyH','KeyX','KeyR','KeyN','KeyM','KeyY','Escape','Escape','Space','Tab','Digit1','KeyT','KeyW','KeyD','Escape'];
    for (let i = 0; i < 60; i++) { await t.wait(120); const k = Math.random(), x = R(5, t.w - 5), y = Math.random() < 0.45 ? R(t.h * 0.78, t.h - 4) : R(5, t.h - 5);
      try { if (k < 0.4) await t.click(x, y); else if (k < 0.55) await t.rclick(x, y); else if (k < 0.7) await t.p.keyboard.press(keys[Math.random() * keys.length | 0]);
        else if (k < 0.8) { await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(R(5, t.w - 5), R(5, t.h - 5), { steps: 4 }); await t.p.mouse.up(); }
        else if (k < 0.88) await t.p.mouse.wheel(0, R(-500, 500)); else await t.move(x, y); } catch (e) { console.log('input', e.message); } }
    if (await t.qa('return Game.battle == null or Game.battle.sim != q.get_node("Bot").sim').catch(() => false)) { console.log('the monkey left the battle'); await t.shot('left'); await t.qa(`Game.town = "${town}"\nGame.start_battle()`); await t.wait(9000); await t.qa('var n = q.get_node("Bot")\nn.sim = Game.battle.sim\nn.next_act = 0.0'); }
  }
  await t.shot('soak');
};
