extends Node
## Dev only. Look at the map: godot --path . res://world/dev/island_shots.tscn
## Shots:  ... -- <out dir> <WxH> <en|ru> <name,name>   names: whole, card_<town>, zoom_<town>, won, empty, battle, tip
## Input test:  ... --headless --fixed-fps 60 res://world/dev/island_shots.tscn -- test

const SAMPLE := {"here": "rizhon", "towns": {
	"rizhon": {"status": "taken", "done": 3, "total": 3, "districts": [["d_farms", true], ["d_market", true], ["d_townhall", true]], "income": 10},
	"amsterdam": {"status": "open", "done": 2, "total": 5, "districts": [["d_farms", true], ["d_farms2", true], ["d_market", false], ["d_armybase", false], ["d_townhall", false]], "income": 16},
	"bomboklat": {"status": "locked", "done": 0, "total": 5}, "telka": {"status": "locked"}, "yorkinshtak": {"status": "locked"}, "batyah": {"status": "locked"}}}

var map: IslandMap
var fails := 0
var got: Array = []


func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	for l: String in ["en", "ru"]:                 # until the lines are merged into data/tr.csv
		var t := Translation.new()
		t.locale = l
		var f := FileAccess.open("res://world/dev/tr_lines.csv", FileAccess.READ)
		while f != null and not f.eof_reached():
			var r := f.get_csv_line()
			if r.size() == 3:
				t.add_message(r[0], r[1 if l == "en" else 2])
		TranslationServer.add_translation(t)
	if a.size() > 0 and a[0] == "test":
		await test()
	elif a.size() > 3:
		await shots(a)
	else:
		open(SAMPLE, false)


func open(state: Dictionary, battle: bool) -> void:
	if map != null:
		map.queue_free()
	map = IslandMap.new()
	add_child(map)
	map.setup(state, battle)
	map.march.connect(func(t: String) -> void: got.append(t))
	map.closed.connect(func() -> void: got.append("closed"))


func shots(a: PackedStringArray) -> void:
	var wh := a[1].split("x")
	get_window().size = Vector2i(int(wh[0]), int(wh[1]))
	TranslationServer.set_locale(a[2])
	await wait(4)
	for n: String in a[3].split(","):
		var st := SAMPLE.duplicate(true)
		if n == "won":
			for k: String in IslandMap.ORDER:
				st.towns[k] = {"status": "taken", "total": 3, "income": 20}
		elif n == "empty":
			st = {}
		elif n == "battle":
			st.towns.rizhon = {"status": "open", "total": 3, "districts": [["d_farms", true], ["d_market", true], ["d_townhall", false]]}
			st.towns.amsterdam.status = "locked"
		open(st, n == "battle")
		await wait(3)
		var id := n.get_slice("_", 1)
		if n == "battle":
			map.open_card("rizhon")
		elif n.begins_with("card_"):
			map.open_card(id)
		elif n.begins_with("zoom_"):
			map.centre = map.spot(id)
			map.zoom_by(99.0, map.size * 0.5, true)
		map._t = 40.0
		await wait(30)
		if n == "tip":
			get_viewport().warp_mouse(map.to_screen(map.spot("telka")))
			await wait(6)
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/%s_%s_%s.png" % [a[0], n, a[1], a[2]])
		for l: Node in map.find_children("*", "Label", true, false) + map.find_children("*", "Button", true, false):
			if l.is_visible_in_tree() and (l is FitLabel or l is FitButton) and l.text != "" and l.get_theme_font_size("font_size") < 12:
				print("SMALL ", n, " ", l.text, " ", l.get_theme_font_size("font_size"))
	get_tree().quit()


# --- input test ---
func ok(c: bool, what: String) -> void:
	print("PASS " if c else "FAIL ", what)
	fails += 0 if c else 1


func wait(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func send(e: InputEvent) -> void:
	Input.parse_input_event(e)
	await wait(2)


func scr(p: Vector2) -> Vector2:                   # map units -> window pixels, which is what real events carry
	return get_viewport().get_screen_transform() * p


func move(p: Vector2, mask := 0, rel := Vector2.ZERO) -> void:
	var e := InputEventMouseMotion.new()
	e.position = scr(p)
	e.global_position = e.position
	e.button_mask = mask
	e.relative = scr(rel) - scr(Vector2.ZERO)
	await send(e)


func button(p: Vector2, down: bool, i := MOUSE_BUTTON_LEFT) -> void:
	var e := InputEventMouseButton.new()
	e.position = scr(p)
	e.global_position = e.position
	e.button_index = i
	e.pressed = down
	e.button_mask = (1 << (i - 1)) if down and i <= 3 else 0
	await send(e)


func click(p: Vector2) -> void:
	await move(p)
	await button(p, true)
	await button(p, false)


func key(k: Key, down: bool) -> void:
	var e := InputEventKey.new()
	e.keycode = k
	e.physical_keycode = k
	e.pressed = down
	await send(e)


func touch(i: int, p: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = i
	e.position = scr(p)
	e.pressed = down
	await send(e)


func slide(i: int, p: Vector2, rel: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = i
	e.position = scr(p)
	e.relative = scr(rel) - scr(Vector2.ZERO)
	await send(e)


func inside() -> bool:
	return Rect2(Vector2.ZERO, IslandMap.PIC).grow(0.6).encloses(Rect2(map.to_pic(Vector2.ZERO), map.size / map.zoom))


func test() -> void:
	get_window().size = Vector2i(1280, 720)
	open(SAMPLE, false)
	await wait(6)
	var c := map.size * 0.5
	ok(is_equal_approx(map.zoom, map.min_zoom()) and inside(), "starts with the whole island")
	var before := map.centre
	await wait(60)
	ok(map.centre == before and map._goal_z == map.zoom, "no drift")
	var sea := Vector2(map.size.x * 0.5, map.size.y - 60.0)
	await move(sea)
	var under := map.to_pic(sea)
	for i in 6:
		await button(sea, true, MOUSE_BUTTON_WHEEL_UP)
		await button(sea, false, MOUSE_BUTTON_WHEEL_UP)
	await wait(60)
	ok(map.zoom > map.min_zoom() * 1.8 and map.to_pic(sea).distance_to(under) < 6.0, "wheel zooms where the pointer is")
	ok(inside(), "stays inside the picture")
	for i in 40:
		await button(c, true, MOUSE_BUTTON_WHEEL_UP)
		await button(c, false, MOUSE_BUTTON_WHEEL_UP)
	await wait(60)
	ok(is_equal_approx(map.zoom, map.max_zoom()), "zoom has a top: %.2f" % map.zoom)
	map.centre = IslandMap.PIC * 0.5
	before = map.centre
	await button(c, true)
	await move(c + Vector2(60, 30), 1, Vector2(60, 30))
	await move(c + Vector2(120, 60), 1, Vector2(60, 30))
	await button(c + Vector2(120, 60), false)
	ok((before - map.centre).distance_to(Vector2(120, 60) / map.zoom) < 2.0 and map.picked == "", "drag moves the picture with the pointer and is no click")
	before = map.centre
	await key(KEY_D, true)
	await wait(20)
	await key(KEY_D, false)
	var stop := map.centre
	await wait(20)
	ok(stop.x > before.x + 50.0 and map.centre == stop, "D pans and stops on release")
	for k: Key in [KEY_LEFT, KEY_UP]:
		await key(k, true)
		await wait(300)
		await key(k, false)
	ok(inside() and map.to_pic(Vector2.ZERO).length() < 1.0, "keys stop at the edge of the picture")
	map.zoom_by(0.01, c, true)
	await wait(4)
	ok(inside() and is_equal_approx(map.zoom, map.min_zoom()), "zoom out ends at the whole island")
	# hover box
	await move(map.to_screen(map.spot("telka")))
	await wait(3)
	ok(map._tip.visible and map._tip_a.text == "TELKA BIB", "hover shows the name")
	await move(Vector2(map.size.x * 0.5, map.size.y - 40.0))
	await wait(2)
	ok(not map._tip.visible, "it goes away over the sea")
	await move(map.to_screen(map.spot("telka")))
	map.notification(NOTIFICATION_WM_MOUSE_EXIT)
	await wait(2)
	ok(not map._tip.visible, "it goes away when the pointer leaves the window")
	# towns
	for id: String in IslandMap.NAMES:
		await click(map.to_screen(map.spot(id)))
		await wait(40)
		ok(map.picked == id and map._card.visible, "click opens " + id)
		var cr := Rect2(map._card.position * map._s, map._card.size * map._s)
		ok(not cr.has_point(map.to_screen(map.spot(id))) and Rect2(Vector2.ZERO, map.size).encloses(cr), "its card fits and does not cover it")
		var b := map._card_v.get_child(-1) as FitButton
		ok(b.disabled == (id not in ["rizhon", "amsterdam"]), "button: " + b.text)
		if not b.disabled:
			got.clear()
			await click(b.get_global_rect().get_center())
			ok(got == [id], "it emits march " + str(got))
	await click(map._plates["rizhon"].get_center())
	ok(map.picked == "rizhon", "click on the sign works too")
	before = map.centre
	await click(Vector2(map.size.x * 0.5, map.size.y - 40.0))
	ok(map.picked == "", "click on the sea closes the card")
	# fingers
	var z := map.zoom
	await touch(0, c - Vector2(80, 0), true)
	await touch(1, c + Vector2(80, 0), true)
	await slide(1, c + Vector2(180, 0), Vector2(100, 0))
	await slide(0, c - Vector2(180, 0), Vector2(-100, 0))
	ok(absf(map.zoom / z - 2.25) < 0.1, "pinch follows the fingers: %.2f" % (map.zoom / z))
	await touch(1, c + Vector2(180, 0), false)
	await touch(0, c - Vector2(180, 0), false)
	ok(map.picked == "" and map._touch.is_empty(), "a pinch is no click")
	before = map.centre
	await touch(0, c, true)
	await slide(0, c + Vector2(50, 0), Vector2(50, 0))
	await slide(0, c + Vector2(100, 0), Vector2(50, 0))
	await touch(0, c + Vector2(100, 0), false)
	ok(absf((before.x - map.centre.x) * map.zoom - 100.0) < 3.0, "one finger pans: %.1f" % ((before.x - map.centre.x) * map.zoom))
	await touch(0, map.to_screen(map.spot("bomboklat")), true)
	await touch(0, map.to_screen(map.spot("bomboklat")), false)
	await wait(3)
	ok(map.picked == "bomboklat" and not map._tip.visible, "tap opens a town, without a name box")
	got.clear()
	await key(KEY_ESCAPE, true)
	await click(map._back.get_global_rect().get_center())
	ok(got == ["closed", "closed"], "Esc and Back close")
	open(SAMPLE, true)
	await wait(4)
	map.open_card("rizhon")
	got.clear()
	await wait(3)
	await click((map._card_v.get_child(-1) as Control).get_global_rect().get_center())
	ok(got == ["closed"], "Return goes back to the battle")
	map.open_card("amsterdam")
	ok((map._card_v.get_child(-1) as FitButton).disabled, "no march while a battle runs")
	for bad: Dictionary in [{}, {"towns": {}}, {"towns": {"rizhon": {}, "amsterdam": {"districts": null}}, "here": "rizhon"}, {"here": "nowhere", "towns": {"telka": {"status": "odd", "districts": [["d_market"]]}}}]:
		open(bad, true)
		await wait(2)
		for id: String in IslandMap.NAMES:
			map.open_card(id)
		await wait(2)
	ok(true, "missing keys are fine")
	print("island test: %d failed" % fails)
	get_tree().quit(1 if fails else 0)
