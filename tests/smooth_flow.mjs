// The battle on a slow computer: fewer pixels are drawn, the interface keeps its size and the buttons keep their places. Needs a tests/qa_build.sh build.
export default async (t) => {
  const q = t.qa; await q('Tutorial.reset()\nGame.town = "rizhon"\nGame.pending_load = {}\nGame.start_battle()');
  for (let i = 0; i < 80; i++) { await t.wait(500); if (await q('return Game.battle != null and is_instance_valid(Game.battle) and Game.battle.is_node_ready()').catch(() => false)) break; }
  await q('hud._tut.finish()\nSmooth._use(0)\nSmooth._done = true\nfor s in b.find_children("*", "", false, false): if s is Smooth: s.set_process(false)'); await t.wait(800);
  const at = () => q('var c = hud._tree_btn\nreturn q.css(c.get_global_transform_with_canvas() * (c.size * 0.5))'), fps = async () => { const a = await q('return Engine.get_process_frames()'); await t.wait(4000); return ((await q('return Engine.get_process_frames()')) - a) / 4; };
  const a = await at(); await t.shot('full'); const f0 = await fps(); const size = () => t.p.evaluate(() => { const c = document.querySelector('canvas'); return [c.width, c.height, Math.round(c.getBoundingClientRect().width)]; }); const s0 = await size();
  await q('Smooth._use(2)'); await t.wait(1500); const s1 = await size(), c = await at(), f1 = await fps(); await t.shot('light'); console.log(JSON.stringify({ s0, s1, a, c, f0, f1 }));
  t.ok(Math.abs(s1[0] / s0[0] - 0.65) < 0.02 && Math.abs(s1[2] - s0[2]) < 4, 'fewer pixels, same size on the page'); t.ok(Math.abs(a[0] - c[0]) < 3 && Math.abs(a[1] - c[1]) < 3, 'button stays in its place');
  await t.click(...c); await t.wait(700); t.ok(await q('return hud.has_dialog()'), 'a click still hits it'); await t.p.keyboard.press('Escape'); await q('Smooth._use(0)'); await t.wait(900); t.ok((await size())[0] === s0[0], 'sharp again');
};
