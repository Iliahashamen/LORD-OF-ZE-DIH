// Plays the first eight tutorial steps with the mouse. Needs a tests/qa_build.sh build. env LOC=ru for Russian.
export default async (t) => {
  const ru = process.env.LOC === 'ru';
  if (ru) await t.qa('Game.set_setting("locale","ru")');
  await t.qa('Tutorial.reset()\nGame.start_battle()'); await t.wait(3500);
  const step = () => t.qa('return hud._tut.step'), w = async (x, y) => t.qa(`return q.world(Vector2(${x},${y}))`);
  const until = async (n, ms = 20000) => { for (let i = 0; i < ms / 300; i++) { if (await step() >= n) break; await t.wait(300); } t.ok(await step() >= n, 'reached step ' + n, await step()); };
  const btn = async (txt) => t.qa(`var st := [hud.root]\nwhile not st.is_empty():\n\tvar c = st.pop_back()\n\tif c is CmdButton and c.is_visible_in_tree() and str(c.get("id") if c.get("id") != null else "") == "${txt}":\n\t\treturn q.mid(c)\n\tst.append_array(c.get_children())`);
  await t.shot('s1'); let p = await t.qa('return q.world(q.squad("dyson").units[0].pos+Vector2(0,-15))'); await t.click(...p); await until(2);
  await t.wait(300); await t.shot('s2'); await t.rclick(...await w(1930, 4210)); await until(3); await t.wait(300); await t.shot('s3');
  await t.p.keyboard.down('KeyW'); await t.wait(500); await t.p.keyboard.up('KeyW'); await until(4);
  await t.wait(300); await t.shot('s4');
  const place = async (kind, n) => { await t.qa(`Game.battle.focus(Defs.CAMP_POS)\nhud._pick_builder()`); await t.wait(400); await t.shot('b' + n); await t.qa(`Game.battle.start_placement("${kind}")`); await t.wait(400);
    const s = await t.qa(`return q.world(hud._tut._spot("${kind}"))`); await t.move(...s); await t.wait(500); await t.shot('p' + n); await t.click(...s); await until(n + 1); };
  await place('goldmine', 4); await place('barracks', 5);
  await t.qa('Game.battle.speed = 6.0'); for (let i = 0; i < 60; i++) { if (await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks" and x.progress >= 1.0: return true\nreturn false')) break; await t.wait(500); }
  await t.qa('Game.battle.speed = 1.0'); await t.wait(400); await t.shot('s6'); await t.qa('for x in sim.buildings.values():\n\tif x.kind == "barracks":\n\t\tb.select_building(x.id)\n\t\tb.train(x.id,"footmen")'); await t.wait(600); await t.shot('s6b');
  await t.qa('Game.battle.speed = 4.0'); await until(7, 40000); await t.shot('s7'); await t.qa('b.speed=1.0\nb.deploy_all()'); await until(8); await t.wait(300); await t.shot('s8');
  await t.qa('sim.res.gold=500'); await place('farm', 8); await t.shot('s9');
  await t.qa('b.select_army()\nb.set_attack_move()'); await t.wait(200); await t.click(640, 250); await until(10); await t.wait(300); await t.shot('s10');
  for (const n of [11, 12, 13, 14]) { await t.qa(`hud._tut.step=${n}\nhud._tut._show()`); await t.wait(250); await t.shot('s' + n); }
  await t.qa('hud.open(Dialogs.howto())'); await t.wait(500); await t.shot('howto');
  await t.qa('Game.to_menu()'); await t.wait(1500); await t.qa('q.get_tree().current_scene._show("single")'); await t.wait(400); await t.shot('menu');
};
