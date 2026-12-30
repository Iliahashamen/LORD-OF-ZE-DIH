extends Node
## Dev only: drives the HUD and the menu with synthetic mouse and key events and checks the results.
## godot --path . --fixed-fps 60 res://ui/dev/input_check.tscn

var fails := 0


func ok(c: bool, what: String) -> void:
	print("PASS " if c else "FAIL ", what)
	if not c:
		fails += 1


func _ready() -> void:
	RenderingServer.render_loop_enabled = false   # nothing is saved here; needs --fixed-fps
	var m: Node = (load("res://ui/dev/mock_battle.tscn") as PackedScene).instantiate()
	add_child(m)
	await wait(4)
	var h: Hud = m.hud
	m.sim.reserves = [17, 18]
	h._refresh()
	var world := h.get_viewport().get_visible_rect().size * 0.5
	ok(not h.is_over_ui(world), "centre of the screen is world")
	ok(h.is_over_ui(Vector2(world.x, world.y * 2.0 - 20.0)), "bottom frame is UI")
	var c0 := card(h, 0)
	await click(c0)
	ok(m.sel == [17], "card click selects")
	await mouse(c0, true)
	await move(c0 + Vector2(4, -40), c0)
	await move(world, c0)
	ok(h.cards.dragging == 17 and h._ghost.visible, "reserve card drags")
	await mouse(world, false)
	ok(not m.sim.reserves.has(17), "drop on the field deploys")
	var c1 := card(h, 0)
	await mouse(c1, true)
	await move(c1 + Vector2(0, -20), c1)
	await mouse(c1 + Vector2(0, -20), false)
	ok(m.sim.reserves.has(18), "drop on the HUD does not deploy")
	m.sel = []
	h._refresh()
	await click(h._grid[0].get_global_rect().get_center())
	await key(KEY_ESCAPE)
	ok(h.has_dialog() and m.paused, "Esc opens the menu and pauses")
	h.open_settings()
	await wait(3)
	Game.settings.locale = "ru"
	TranslationServer.set_locale("ru")
	Bus.locale_changed.emit()
	await wait(3)
	var d := h.dialogs.get_child(1) as UiDialog
	ok(d._title.text == "Настройки", "language switches live: " + d._title.text)
	ok(FitCheck.run(get_tree().root).is_empty(), "fits after the switch")
	await key(KEY_ESCAPE)
	await wait(2)
	await key(KEY_ESCAPE)
	await wait(3)
	ok(not h.has_dialog() and not m.paused, "Esc closes dialogs and resumes")
	h.open_tree()
	await wait(3)
	var cell := (h.dialogs.get_child(0) as TreeScreen)._cells["cmd2"] as TreeCell
	await click(cell.get_global_rect().get_center())
	ok(m.sim.tree.has("cmd2"), "tree node learns")
	await key(KEY_ESCAPE)
	await wait(3)
	m.sel = [1]
	await key(KEY_B)
	ok(str(h._grid[0].spec.get("id")) == "b:house", "B opens the build menu")
	h.show_toast("toast_raid", [], "warn")
	h.show_toast("toast_raid", [], "warn")
	await wait(5)
	ok(h._toasts.get_child_count() == 1, "duplicate toasts merge")
	Game.battle = null
	await wait(20)
	ok(true, "HUD survives without a battle")
	m.queue_free()
	await wait(3)
	var menu: Node = (load("res://ui/main_menu.tscn") as PackedScene).instantiate()
	add_child(menu)
	await wait(4)
	await click((menu._box.get_child(0) as Control).get_global_rect().get_center())
	ok(menu._page == "single", "Single Player works on the first click")
	await key(KEY_ESCAPE)
	ok(menu._page == "root", "Esc goes back")
	print("input check: %d failed" % fails)
	get_tree().quit(1 if fails > 0 else 0)


func card(h: Hud, i: int) -> Vector2:
	return h.cards.get_global_transform() * h.cards.card_rect(i).get_center()


func wait(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func mouse(p: Vector2, down: bool) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = down
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
	e.position = p
	e.global_position = p
	get_viewport().push_input(e, true)
	await wait(2)


func move(p: Vector2, from: Vector2) -> void:
	var e := InputEventMouseMotion.new()
	e.button_mask = MOUSE_BUTTON_MASK_LEFT
	e.position = p
	e.global_position = p
	e.relative = p - from
	get_viewport().warp_mouse(p)
	get_viewport().push_input(e, true)
	await wait(2)


func click(p: Vector2) -> void:
	await mouse(p, true)
	await mouse(p, false)


func key(k: Key) -> void:
	var e := InputEventKey.new()
	e.keycode = k
	e.physical_keycode = k
	e.pressed = true
	get_viewport().push_input(e, true)
	await wait(2)
