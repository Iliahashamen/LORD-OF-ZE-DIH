// Island map, second town and the way between them. Needs a tests/qa_build.sh build. env LOC=ru for Russian.
export default async (t) => {
  if (process.env.LOC === 'ru') await t.qa('Game.set_setting("locale","ru")');
  const big = '"last_child"', map = 'var m = null\nvar st := [q.get_tree().root]\nwhile not st.is_empty():\n\tvar c = st.pop_back()\n\tif c is IslandMap and not c.is_queued_for_deletion(): m = c\n\tst.append_array(c.get_children())\n';
  const town = async (id) => { await t.click(...await t.qa(map + `return q.css(m.get_global_transform() * m.to_screen(m.spot("${id}")))`)); await t.wait(900); t.ok(await t.qa(map + 'return m.picked') === id, 'card of ' + id); };
  const press = async (n) => { await t.click(...await t.qa(map + 'var v = m._card_v.get_children()\nreturn q.mid(v[-1])')); await t.wait(n); };
  const tale = async (name) => {                       // the story is on screen: press Next through it
    const at = name === 'road' ? 'q.get_tree().current_scene' : 'hud._tale.get_child(0)';
    for (let i = 0; i < 20 && name !== 'road' && !await t.qa('return hud._tale != null'); i++) await t.wait(500);
    t.ok(await t.qa(`return ${at}.tale`) === name, 'story ' + name); await t.wait(1500); await t.shot('tale_' + name);
    for (let i = 0; i < 18; i++) { if (!await t.qa(name === 'road' ? 'return q.get_tree().current_scene.get("tale") != null' : 'return hud._tale != null')) break; await t.key('Enter'); await t.wait(700); }
    await t.wait(2500);
  };
  await t.qa('Game.new_game()'); await t.wait(500); await t.qa('Game.to_menu()'); await t.wait(1500);
  await t.qa('q.get_tree().current_scene._show("single")'); await t.wait(500); await t.shot('menu');
  await t.qa('q.get_tree().current_scene._open_map()'); await t.wait(1200); await t.shot('map');
  await town('telka'); await t.shot('locked'); await town('amsterdam'); await t.shot('card'); await press(4500); await tale('road');
  t.ok(await t.qa('return sim.town') === 'amsterdam', 'marched on NEW AMSTERDAM'); await t.shot('amsterdam');
  await t.key('m'); await t.wait(1000); t.ok(await t.qa('return q.get_tree().paused'), 'battle waits behind the map'); await t.shot('over');
  const k = await t.qa('return sim.tick'); await t.wait(600); t.ok(await t.qa('return sim.tick') === k, 'no ticks');
  await t.key('Escape'); await t.wait(500); t.ok(!await t.qa('return q.get_tree().paused'), 'Esc returns'); t.ok(await t.qa(map + 'return m == null'), 'map gone');
  await t.qa('sim.res.gold = 777\nhud.open_map()'); await t.wait(900); await town('rizhon'); await press(2500);
  t.ok(await t.qa('return q.get_tree().current_scene.scene_file_path') === 'res://intro/intro.tscn', 'RIZHON starts with its intro');
  await t.key('Escape'); await t.wait(5500); t.ok(await t.qa('return sim.town') === 'rizhon', 'in RIZHON');
  await t.qa('sim._gain_xp(500) if sim.has_method("_gain_xp") else null\nsim.level = 4\nsim.captured = ["farms","market"]\nsim.state = "finale"\nsim.finish_town()'); await t.wait(4500); await tale('rizhon'); t.ok(!await t.qa('return q.get_tree().paused'), 'battle goes on after the story'); await t.shot('won');
  t.ok(await t.qa('return Game.campaign.taken.has("rizhon")'), 'RIZHON written down as taken');
  await t.qa('hud.open_map()'); await t.wait(1500); await t.shot('map2'); await town('amsterdam'); await press(4500);
  t.ok(await t.qa('return [sim.town, sim.res.gold >= 777]').then(r => r[0] === 'amsterdam' && r[1]), 'back in the NEW AMSTERDAM left before');
  await t.qa('hud.open_map()'); await t.wait(900); await town('rizhon'); await t.shot('visit'); await press(4000);
  t.ok(await t.qa('return [sim.town, sim.state]').then(r => r.join() === 'rizhon,won'), 'visit to the taken town'); await t.shot('visited');
  // With no save of it, NEW AMSTERDAM starts with the hero of RIZHON.
  await t.qa('Game.town = "amsterdam"\nGame.pending_load = {}\nGame.start_battle()'); await t.wait(4000);
  t.ok(await t.qa('return [sim.level, sim.squads.size(), sim.taken.size()]').then(r => r[0] >= 4 && r[1] >= 2 && r[2] === 1), 'hero carried over'); await t.shot('carried');
  await t.qa('sim._wake_boss()\nb.speed = 2.0\nb.focus(Defs.HALL_POS + Vector2(0,200))'); await t.wait(1500); await t.qa('b.cam.zoom_goal = 1.3\nfor u in sim.units:\n\tif u.kind == "john": b.focus(u.pos)'); await t.wait(900); await t.shot('john');
  await t.qa('sim.captured = ["farms","farms2","market","armybase"]\nsim.state = "finale"\nsim.finish_town()'); await t.wait(4500); await tale('amsterdam'); await t.shot('won2');
  t.ok(await t.qa('return sim.items.has("ring")'), 'RING OF JU'); await t.qa('hud.open_map()'); await t.wait(1200); await t.shot('map3');
  await town('bomboklat'); await t.shot('card3'); await press(6000);
  t.ok(await t.qa('return [sim.town, sim.level, sim.taken.size()]').then(r => r[0] === 'bomboklat' && r[1] >= 4 && r[2] === 2), 'marched on BOMBOKLAT with the same hero');
  t.ok(await t.qa('return FileAccess.file_exists("res://assets/hd/units/ilam.pic")'), 'cyborg file is there');
  await t.qa('b.cam.zoom_goal = 1.0\nb.focus(Defs.DISTRICTS.workshop.pos)'); await t.wait(2500); await t.shot('workshop');
  await t.qa('sim._wake_boss()\nb.focus(Defs.HALL_POS + Vector2(0,120))'); await t.wait(2500); await t.shot('ilam');
  await t.qa('sim.captured = ["farms","market","armybase","workshop"]\nsim.state = "finale"\nsim.finish_town()'); await t.wait(6000); await t.shot('won3');
  t.ok(await t.qa('return sim.items.has("koka")'), 'KOKAYINA'); await t.qa('hud.open_map()'); await t.wait(1200); await t.shot('map4');
};
