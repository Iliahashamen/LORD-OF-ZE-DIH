// Plays the first thirteen tutorial steps with the mouse only, as somebody who does exactly what the card says. Needs a tests/qa_build.sh build. env LOC=ru for Russian.
export default async (t) => {
  if (process.env.LOC === 'ru') await t.qa('Game.set_setting("locale","ru")');
  await t.qa('Tutorial.reset()\nGame.start_battle()'); for (let i = 0; i < 60; i++) { await t.wait(500); if (await t.qa('return Game.battle != null').catch(() => false)) break; } await t.wait(1500);
  const step = () => t.qa('return hud._tut.step'), w = async (e) => t.qa(`return q.world(${e})`), xy = (m) => Array.isArray(m) ? m : [m.x, m.y];
  const until = async (n, ms = 20000) => { for (let i = 0; i < ms / 300; i++) { if (await step() >= n) break; await t.wait(300); } t.ok(await step() >= n, 'reached step ' + n, await step()); await t.wait(300); };
  const mid = (c) => t.qa(`var c = ${c}\nreturn q.css(c.get_global_transform_with_canvas() * (c.size * 0.5))`).then(xy);
  const ring = async (id) => { for (let i = 0; i < 9; i++) { const at = await t.qa(`for x in hud._ring._btns:\n\tif x.visible and x.spec.get("id","") == "${id}": return q.css(x.get_global_transform_with_canvas() * (x.size * 0.5))\nreturn null`); if (at) return t.click(...xy(at)); await t.click(...await mid('hud._ring._turn[1]')); await t.wait(300); } t.ok(false, 'no button ' + id); };
  const illyos = () => w('q.squad("v_builder").units[0].pos+Vector2(0,-15)');
  const glow = (n) => t.qa('return hud._ring._btns.any(func(x): return x.visible and x.spec.get("glow", false))').then((g) => t.ok(g, n + ' glows in the arc'));
  await t.shot('s1'); await t.click(...await w('q.squad("dyson").units[0].pos+Vector2(0,-15)')); await until(2);
  await t.shot('s2'); await t.rclick(...await w('Tutorial.SPOT')); await until(3); await t.shot('s3');
  await t.p.keyboard.down('KeyW'); await t.wait(500); await t.p.keyboard.up('KeyW'); await until(4); await t.shot('s4');
  const place = async (kind, n) => { await t.qa('Game.battle.focus(Defs.CAMP_POS)'); await t.wait(300); await t.click(...await illyos()); await t.wait(500); await t.shot('b' + n); await glow(kind); await ring('b:' + kind); await t.wait(400);
    const s = await t.qa(`return q.world(hud._tut._spot("${kind}"))`); await t.move(...s); await t.wait(400); await t.shot('p' + n); await t.click(...s); await until(n + 1); };
  await place('goldmine', 4); await t.shot('s5'); await t.click(...await mid('hud._tut.find_children("*","FitButton",true,false)[0]')); await until(6);
  await t.p.keyboard.press('KeyN'); await t.wait(700); await t.shot('city0'); await t.p.keyboard.press('KeyN'); await t.wait(400); t.ok(await t.qa('return hud._city == null and not hud.get_tree().paused'), 'city map closes'); await until(7);
  await t.qa('b.select_army()'); await t.wait(300); await t.shot('s7'); await t.p.keyboard.press('KeyG'); await t.wait(500); t.ok(await t.qa('return b.sel.size() == 1 and sim.squads[b.sel[0]].from >= 0'), 'one man stepped out and is selected'); await until(8);
  await t.rclick(...xy(await t.qa('var f: Rect2 = hud.mini.field()\nreturn q.css(hud.mini.get_global_transform_with_canvas() * (f.position + Defs.PLACES.wreck.pos * f.size / Defs.MAP))'))); await t.wait(300); await t.shot('s8'); await t.qa('b.speed = 6.0'); await until(9, 60000); await t.qa('b.speed = 1.0'); await t.shot('s9');
  t.ok(await t.qa('return sim.found.has("wreck")'), 'the scout found the wagon'); await t.p.keyboard.press('KeyJ'); await t.qa('sim.res.gold=900\nsim.res.wood=900\nsim.res.stone=500\nsim.res.food=500');
  await place('barracks', 9);
  await t.qa('b.speed = 6.0'); for (let i = 0; i < 90; i++) { if (await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks" and x.progress >= 1.0: return true\nreturn false')) break; await t.wait(500); }
  await t.qa('b.speed = 1.0'); await t.shot('s10'); await t.click(...await w('sim.buildings.values().filter(func(x): return x.kind == "barracks")[0].pos + Vector2(0,-20)')); await t.wait(500); await glow('footmen'); await t.shot('s10b'); await ring('t:footmen'); await t.wait(500); await t.shot('s10c');
  await t.qa('b.speed = 4.0'); await until(11, 60000); await t.qa('b.speed=1.0'); await t.shot('s11'); await t.click(...await mid('hud._deploy_btn')); await until(12); await t.shot('s12');
  await t.click(...await w('sim.buildings.values().filter(func(x): return x.kind == "goldmine")[0].pos + Vector2(0,-20)')); await t.wait(500); await ring('up'); await t.wait(500); await t.shot('s12b'); await until(13); await t.shot('s13');
  t.ok(await t.qa('return sim.income.gold > 10 + 13'), 'the upgraded mine brings more');
  // move the mine by hand, look at the refund, close with Escape
  await t.click(...await w('sim.buildings.values().filter(func(x): return x.kind == "goldmine")[0].pos + Vector2(0,-20)')); await t.wait(400); await ring('move'); await t.wait(300); const to = await t.qa('for q2 in [Vector2(-300,170),Vector2(-300,-180),Vector2(320,170)]:\n\tif sim.place_error("goldmine", b._snap(Defs.CAMP_POS+q2), b.move_id) == "": return q.world(Defs.CAMP_POS+q2)\nreturn null'); await t.move(...xy(to)); await t.wait(300); await t.shot('move'); await t.click(...xy(to)); await t.wait(700); await t.shot('moved');
  t.ok(await t.qa('return sim.buildings.values().filter(func(x): return x.kind == "goldmine")[0].tier == 1'), 'moved with its upgrade');
  await t.click(...await w('sim.buildings.values().filter(func(x): return x.kind == "barracks")[0].pos + Vector2(0,-20)')); await t.wait(400); await ring('dem'); await t.wait(500); await t.shot('ask'); await t.p.keyboard.press('Escape'); await t.wait(400); t.ok(await t.qa('return sim.buildings.values().any(func(x): return x.kind == "barracks")'), 'Escape keeps the house'); await t.p.keyboard.press('Escape'); await t.wait(400); t.ok(await t.qa('return b.sel_building == -1 and not hud.has_dialog()'), 'Escape closes the arc');
  for (const n of [14, 15, 16, 17]) { await t.qa(`hud._tut.step=${n}\nhud._tut._show()`); await t.wait(250); await t.shot('s' + n); }
};
