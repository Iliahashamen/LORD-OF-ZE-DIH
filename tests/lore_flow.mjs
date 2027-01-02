// The button "Story of ZE DIH" in the menu. Needs LORE=1 tests/qa_build.sh, which also puts a page without the button next to it.
export default async (t) => {
  const M = 'q.get_tree().current_scene', open = `${M}.get_children().any(func(x): return x.get("shots") != null)`;
  const btn = async (key, shot) => { const at = await t.qa(`for c in ${M}._box.get_children():\n\tif c.key == "${key}": return q.mid(c)\nreturn null`); t.ok(at, 'button ' + key); if (shot) await t.shot(shot); if (at) await t.click(...at); await t.wait(900); };
  await btn('menu_lore', 'root');
  for (let i = 0; i < 60 && !await t.qa('return Game.pack_ready()'); i++) await t.wait(500);
  for (let i = 0; i < 120 && !await t.qa('return Game.tale_ready("lapa")'); i++) await t.wait(500);
  for (const [k, n] of [['intro', 15], ['rizhon', 6], ['road', 3], ['amsterdam', 5], ['horse', 4], ['lapa', 10]]) {
    await btn('lore_' + k, k === 'intro' ? 'lore' : ''); t.ok(await t.qa('return ' + open), 'plays ' + k); await t.wait(1500); await t.shot('p_' + k);
    const s = `var s = ${M}.get_child(-1)\n`; t.ok(await t.qa(s + 'return s.shots.size()') === n, n + ' pictures');
    if (k === 'intro') { await t.key('ArrowRight'); await t.wait(500); await t.key('ArrowRight'); await t.wait(600); t.ok(await t.qa(s + 'return s.index') === 1, 'next'); await t.key('ArrowLeft'); await t.wait(500); t.ok(await t.qa(s + 'return s.index') === 0, 'back'); await t.key('Escape'); }
    else for (let i = 0; i < 2 * n + 2 && await t.qa('return ' + open); i++) { await t.key('Enter'); await t.wait(500); }
    await t.wait(1500); t.ok(!await t.qa('return ' + open) && await t.qa(`return ${M}._page`) === 'lore', 'back in the list');
  }
  await t.key('Escape'); await t.wait(400); t.ok(await t.qa(`return ${M}._page`) === 'root', 'Escape leaves the list');
};
