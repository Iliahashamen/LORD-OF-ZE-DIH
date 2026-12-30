extends Node2D
## Dev scene: plays every battle effect in a loop, keys 1-9 or click for single ones.
## `-- shot <dir>` saves screenshots of a fixed schedule and quits.

const KINDS := ["hit", "dust", "stone_debris", "splash", "heal", "levelup", "build_dust", "roar", "firework"]
var layer: FxLayer
var hall: Sprite2D
var hut: Sprite2D
var farm: Sprite2D
var feet := {}
var clock := 0.0


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color(0.80, 0.83, 0.86))
	var snow := TextureRect.new()
	snow.texture = load("res://assets/terrain/snow.png")
	snow.stretch_mode = TextureRect.STRETCH_TILE
	snow.size = Vector2(2600, 1500)
	add_child(snow)
	feet = JSON.parse_string(FileAccess.get_file_as_string("res://assets/buildings/buildings.json"))
	hall = _building("orchall", Vector2(640, 500))
	hut = _building("orc_hut", Vector2(250, 560))
	farm = _building("orc_farmhouse", Vector2(1040, 560))
	layer = FxLayer.new()
	add_child(layer)
	layer.shake.connect(func(a: float) -> void: hall.rotation = a * 0.02)
	if "shot" in OS.get_cmdline_user_args():
		_shots(OS.get_cmdline_user_args()[-1])


func _building(kind: String, at: Vector2) -> Sprite2D:
	var b := Sprite2D.new()
	b.centered = false
	b.position = at
	_skin(b, kind)
	add_child(b)
	return b


func _skin(b: Sprite2D, kind: String) -> void:
	b.texture = load("res://assets/buildings/%s.png" % kind)
	b.offset = -Vector2(feet[kind].foot[0], feet[kind].foot[1])


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed:
		Bus.fx.emit("explosion", e.position, {"scale": 1.0})
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode == KEY_F:
			layer.finale(hall.position, func() -> void: _skin(hall, "rubble"), func() -> void: _skin(hall, "humanhall"))
		elif e.keycode >= KEY_1 and e.keycode <= KEY_9:
			Bus.fx.emit(KINDS[e.keycode - KEY_1], get_global_mouse_position(), {})


func _snap(dir: String, n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(dir + "/" + n + ".png")


func _wait(t: float) -> void:
	# Frames are not drawn while waiting: needs --fixed-fps 60.
	RenderingServer.render_loop_enabled = false
	var goal := clock + t
	while clock < goal - 0.05:
		await get_tree().process_frame
	RenderingServer.render_loop_enabled = true
	while clock < goal:
		await get_tree().process_frame


func _process(delta: float) -> void:
	clock += delta


func _shots(dir: String) -> void:
	for b: Sprite2D in [hall, hut, farm]:
		b.hide()
	await _wait(0.3)
	for t: float in [0.12, 0.35, 0.65]:
		for i in KINDS.size():
			Bus.fx.emit(KINDS[i], Vector2(140 + (i % 5) * 250, 260 + (i / 5) * 330), {})
		Bus.fx.emit("explosion", Vector2(1150, 590), {"scale": 1.0})
		await _wait(t)
		await _snap(dir, "all_%d" % int(t * 100))
		await _wait(2.6)
	for b: Sprite2D in [hall, hut, farm]:
		b.show()
	Bus.fx.emit("burn_start", Vector2(250, 560), {"id": 3, "w": 96.0, "h": 64.0})
	Bus.fx.emit("burn_start", Vector2(1040, 560), {"id": 4, "w": 180.0, "h": 100.0})
	await _wait(3.0)
	await _snap(dir, "burn")
	Bus.fx.emit("burn_stop", Vector2.ZERO, {"id": 3})
	Bus.fx.emit("burn_stop", Vector2.ZERO, {"id": 4})
	var t0 := clock
	layer.finale(hall.position, func() -> void: _skin(hall, "rubble"), func() -> void: _skin(hall, "humanhall"); print("done ", clock - t0))
	for at: float in [0.25, 0.7, 1.5, 2.0, 2.15, 3.9, 4.7, 5.6, 7.0, 8.2, 9.2]:
		await _wait(maxf(0.01, at - (clock - t0)))
		await _snap(dir, "fin_%02d" % int(at * 10))
		print(at, " live ", layer._live.size())
	get_tree().quit()
