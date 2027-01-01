// Plays the first eleven tutorial steps with the mouse only, as somebody who does exactly what the card says. Needs a tests/qa_build.sh build. env LOC=ru for Russian.
export default async (t) => {
  if (process.env.LOC === 'ru') await t.qa('Game.set_setting("locale","ru")');
  await t.qa('Tutorial.reset()\nGame.start_battle()'); for (let i = 0; i < 60; i++) { await t.wait(500); if (await t.qa('return Game.battle != null').catch(() => false)) break; } await t.wait(1500);
  const step = () => t.qa('return hud._tut.step'), w = async (e) => t.qa(`return q.world(${e})`), xy = (m) => Array.isArray(m) ? m : [m.x, m.y];
  const until = async (n, ms = 20000) => { for (let i = 0; i < ms / 300; i++) { if (await step() >= n) break; await t.wait(300); } t.ok(await step() >= n, 'reached step ' + n, await step()); await t.wait(300); };
  const mid = (c) => t.qa(`var c = ${c}\nreturn q.css(c.get_global_transform_with_canvas() * (c.size * 0.5))`).then(xy);
  const pick = async (from, id) => { const at = await t.qa(`for x in ${from}._btns:\n\tif x.visible and x.spec.get("id","") == "${id}": return [q.css(x.get_global_transform_with_canvas() * (x.size * 0.5)), x.spec.get("glow", false)]\nreturn null`); t.ok(at, 'button ' + id); if (at) await t.click(...xy(at[0])); return at && at[1]; };
  const house = async (k) => { await t.click(...await w(`sim.buildings.values().filter(func(x): return x.kind == "${k}" and x.team == 0)[0].pos + Vector2(-10,-10)`)); await t.wait(500); };
  const five = async (n) => t.ok(await t.qa('return hud._ring._btns.filter(func(x): return x.visible).size()').then(c => c > 0 && c <= 5), 'one to five choices: ' + n);
  const place = async (kind, n) => { await t.qa('Game.battle.focus(Defs.CAMP_POS)'); await t.wait(300); await t.click(...await mid('hud._build_btn')); await t.wait(500); await t.shot('b' + n); t.ok(await pick('hud._menu', 'b:' + kind), kind + ' glows'); await t.wait(400);
    const s = await t.qa(`return q.world(hud._tut._spot("${kind}"))`); await t.move(...s); await t.wait(400); await t.shot('p' + n); await t.click(...s); await t.wait(1500); await t.shot('m' + n); await until(n + 1); };
  await t.shot('s1'); await t.click(...await w('q.squad("dyson").units[0].pos+Vector2(-12,-12)')); await until(2); await five('DYSON');
  await t.shot('s2'); await t.rclick(...await w('Tutorial.SPOT')); await t.wait(150); await t.shot('s2b'); await until(3); await t.shot('s3');
  await t.p.keyboard.down('KeyW'); await t.wait(500); await t.p.keyboard.up('KeyW'); await until(4); await t.shot('s4');
  await place('goldmine', 4); await t.shot('s5'); await t.click(...await mid('hud._tut.find_children("*","FitButton",true,false)[0]')); await until(6);
  await t.click(...await mid('hud._city_btn')); await t.wait(700); await t.shot('city0'); await t.p.keyboard.press('KeyN'); await t.wait(400); t.ok(await t.qa('return hud._city == null and not hud.get_tree().paused'), 'city map closes'); await until(7); await t.shot('s7');
  await t.click(...await w('q.squad("footmen").center+Vector2(-10,-10)')); await t.wait(500); await five('footmen'); await t.shot('s7b'); await pick('hud._ring', 'scout'); await t.wait(500); t.ok(await t.qa('return b.sel.size() == 1 and sim.squads[b.sel[0]].from >= 0'), 'one man stepped out and is selected');
  await until(8); const c0 = await t.qa('return sim.seen_part()'); await t.rclick(...await w('Defs.CAMP_POS + Vector2(520,-60)')); await t.wait(5000); await t.shot('s8'); t.ok(await t.qa('return sim.seen_part()') > c0, 'the dark opens');
  await t.p.keyboard.press('Escape'); await t.qa('sim.res.gold=900\nsim.res.wood=900\nsim.res.stone=500\nsim.res.food=500');
  await place('barracks', 8);
  await t.qa('b.speed = 6.0'); for (let i = 0; i < 90; i++) { if (await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks" and x.team == 0 and x.progress >= 1.0: return true\nreturn false')) break; await t.wait(500); }
  await t.qa('b.speed = 1.0'); await t.shot('s9'); await house('barracks'); await five('barracks'); await t.shot('s9b'); t.ok(await pick('hud._ring', 't:footmen'), 'footmen glow'); await t.wait(500);
  await t.qa('b.speed = 4.0'); await until(10, 60000); await t.qa('b.speed=1.0'); await t.wait(1500); await t.shot('s10');
  t.ok(await t.qa('var h = sim.buildings.values().filter(func(x): return x.kind == "barracks" and x.team == 0)[0]\nreturn sim.squads.values().any(func(s): return s.kind == "footmen" and s.units.size() == 12 and s.center.distance_to(h.pos) < 300.0)'), 'the new squad stands by its barracks');
  await t.click(...await mid('hud._army_btn')); await until(11); await t.shot('s11'); await t.p.keyboard.press('Escape');
  const g0 = await t.qa('return sim.income.gold'); await house('goldmine'); await pick('hud._ring', 'up'); await t.wait(700); await t.shot('s11b'); await until(12); await t.qa('b.speed = 6.0'); for (let i = 0; i < 60; i++) { if (await t.qa('return sim.buildings.values().any(func(x): return x.kind == "goldmine" and x.team == 0 and x.tier == 1)')) break; await t.wait(500); } await t.qa('b.speed = 1.0'); await t.shot('s12'); t.ok(await t.qa('return sim.income.gold') > g0, 'the upgraded mine brings more');
  // the speed button, by hand: 1.5x, 2x, 1x
  for (const v of [1.5, 2, 1]) { await t.click(...await mid('hud._speed_btn')); await t.wait(250); t.ok(await t.qa('return b.speed') === v, 'speed ' + v); if (v === 2) await t.shot('speed'); }
  // move the mine by hand, look at the refund, close with Escape
  await house('goldmine'); await pick('hud._ring', 'move'); await t.wait(300); const to = await t.qa('for q2 in [Vector2(-300,170),Vector2(-300,-180),Vector2(320,170),Vector2(-200,300)]:\n\tif sim.place_error("goldmine", b._snap(Defs.CAMP_POS+q2), b.move_id) == "": return q.world(Defs.CAMP_POS+q2)\nreturn null'); await t.move(...xy(to)); await t.wait(300); await t.shot('move'); await t.click(...xy(to)); await t.wait(700); await t.shot('moved');
  t.ok(await t.qa('return sim.buildings.values().filter(func(x): return x.kind == "goldmine" and x.team == 0)[0].tier == 1'), 'moved with its upgrade');
  await house('barracks'); await pick('hud._ring', 'dem'); await t.wait(500); await t.shot('ask'); await t.p.keyboard.press('Escape'); await t.wait(400); t.ok(await t.qa('return sim.buildings.values().any(func(x): return x.kind == "barracks" and x.team == 0)'), 'Escape keeps the house'); await t.p.keyboard.press('Escape'); await t.wait(400); t.ok(await t.qa('return b.sel_building == -1 and not hud.has_dialog()'), 'Escape closes the arc');
  for (const n of [12, 13, 14, 15]) { await t.qa(`hud._tut.step=${n}\nhud._tut._show()`); await t.wait(250); await t.shot('t' + n); }
};
