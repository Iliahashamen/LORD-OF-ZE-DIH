// Plays the first ten tutorial steps with the mouse. Needs a tests/qa_build.sh build. env LOC=ru for Russian.
export default async (t) => {
  const ru = process.env.LOC === 'ru';
  if (ru) await t.qa('Game.set_setting("locale","ru")');
  await t.qa('Tutorial.reset()\nGame.start_battle()'); for (let i = 0; i < 60; i++) { await t.wait(500); if (await t.qa('return Game.battle != null').catch(() => false)) break; } await t.wait(1500);
  const step = () => t.qa('return hud._tut.step'), w = async (e) => t.qa(`return q.world(${e})`);
  const until = async (n, ms = 20000) => { for (let i = 0; i < ms / 300; i++) { if (await step() >= n) break; await t.wait(300); } t.ok(await step() >= n, 'reached step ' + n, await step()); };
  await t.shot('s1'); await t.click(...await w('q.squad("dyson").units[0].pos+Vector2(0,-15)')); await until(2);
  await t.wait(300); await t.shot('s2'); await t.rclick(...await w('Tutorial.SPOT')); await until(3); await t.wait(300); await t.shot('s3');
  await t.p.keyboard.down('KeyW'); await t.wait(500); await t.p.keyboard.up('KeyW'); await until(4); await t.wait(300);
  const place = async (kind, n) => { await t.qa(`Game.battle.focus(Defs.CAMP_POS)\nhud._pick_builder()`); await t.wait(400); await t.shot('b' + n); await t.qa(`Game.battle.start_placement("${kind}")`); await t.wait(400);
    const s = await t.qa(`return q.world(hud._tut._spot("${kind}"))`); await t.move(...s); await t.wait(500); await t.shot('p' + n); await t.click(...s); await until(n + 1); };
  await place('lumberyard', 4); await t.wait(300); await t.shot('s5');
  await t.p.keyboard.press('KeyN'); await t.wait(700); await t.shot('city0'); await t.p.keyboard.press('KeyN'); await t.wait(400); t.ok(await t.qa('return hud._city == null and not hud.get_tree().paused'), 'city map closes'); await until(6); await t.wait(300);
  await t.qa('b.select_army()'); await t.wait(300); await t.shot('s6'); await t.p.keyboard.press('KeyG'); await t.wait(500); t.ok(await t.qa('return b.sel.size() == 1 and sim.squads[b.sel[0]].from >= 0'), 'one man stepped out and is selected'); await until(7); await t.wait(300);
  const m = await t.qa('var f: Rect2 = hud.mini.field()\nreturn q.css(hud.mini.get_global_transform_with_canvas() * (f.position + Defs.PLACES.wreck.pos * f.size / Defs.MAP))'); t.log && t.log(m);
  await t.rclick(...(Array.isArray(m) ? m : [m.x, m.y])); await t.wait(300); await t.shot('s7'); await t.qa('b.speed = 6.0'); await until(8, 60000); await t.qa('b.speed = 1.0'); await t.wait(300); await t.shot('s8');
  t.ok(await t.qa('return sim.found.has("wreck")'), 'the scout found the wagon'); await t.p.keyboard.press('KeyJ'); await t.qa('sim.res.gold=900\nsim.res.wood=900\nsim.res.stone=500\nsim.res.food=500');
  await place('barracks', 8);
  await t.qa('b.speed = 6.0'); for (let i = 0; i < 90; i++) { if (await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks" and x.progress >= 1.0: return true\nreturn false')) break; await t.wait(500); }
  await t.qa('b.speed = 1.0'); await t.wait(400); await t.shot('s9'); await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks":\n\t\tb.select_building(x.id)\n\t\tb.train(x.id,"footmen")'); await t.wait(600); await t.shot('s9b');
  await t.qa('b.speed = 4.0'); await until(10, 60000); await t.shot('s10'); await t.qa('b.speed=1.0\nb.deploy_all()'); await until(11); await t.wait(300); await t.shot('s11');
  for (const n of [12, 13, 14]) { await t.qa(`hud._tut.step=${n}\nhud._tut._show()`); await t.wait(250); await t.shot('s' + n); }
  await t.p.keyboard.press('KeyN'); await t.wait(700); await t.shot('city');
};
