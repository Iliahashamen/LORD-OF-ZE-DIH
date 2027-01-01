extends Control
## Main menu: painted mountains, a carved stone slab with the logo and stacked stone buttons.

const SNOW := 70
var _bg: TextureRect
var _slab: TextureRect
var _logo: TextureRect
var _sub: FitLabel
var _ver: FitLabel
var _box: VBoxContainer
var _snow: Control
var _flakes: PackedVector3Array = []
var _page := "root"
var _layer: Control
var _t := 0.0


func _ready() -> void:
	theme = UiTheme.get_theme()
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bg = TextureRect.new()
	_bg.texture = load("res://assets/ui/menu_mountains.jpg")
	_bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	_bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_bg)
	_snow = Control.new()
	_snow.set_anchors_preset(Control.PRESET_FULL_RECT)
	_snow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_snow.draw.connect(_draw_snow)
	add_child(_snow)
	var r := RandomNumberGenerator.new()
	r.seed = 4
	for i in SNOW:
		_flakes.append(Vector3(r.randf(), r.randf(), r.randf_range(0.35, 1.0)))
	_slab = TextureRect.new()
	_slab.texture = load("res://assets/ui/slab.png")
	_slab.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_slab.stretch_mode = TextureRect.STRETCH_SCALE
	_slab.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_slab)
	_logo = TextureRect.new()
	_logo.texture = load("res://assets/ui/logo.png")
	_logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_logo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_logo)
	_sub = UiTheme.label("game_sub", 18, Color(0.70, 0.71, 0.70), HORIZONTAL_ALIGNMENT_CENTER)
	add_child(_sub)
	_box = VBoxContainer.new()
	add_child(_box)
	_ver = UiTheme.label("version", 14, Color(0.80, 0.84, 0.92, 0.75), HORIZONTAL_ALIGNMENT_RIGHT, [ProjectSettings.get_setting("application/config/version", "")])
	add_child(_ver)
	_layer = Control.new()
	_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_layer)
	resized.connect(_layout)
	_show("root")
	_layout()
	var au := get_node_or_null("/root/Audio")
	if au != null and au.has_method("music"):
		au.call("music", "menu")


func _show(page: String) -> void:
	_page = page
	for c in _box.get_children():
		_box.remove_child(c)
		c.queue_free()
	var rows: Array = []
	if page == "root":
		rows = [["menu_single", _show.bind("single")]]
		if not Game.lore().is_empty():
			rows.append(["menu_lore", _show.bind("lore")])
		rows += [["menu_sandbox", func() -> void: open(Dialogs.sandbox())], ["menu_settings", func() -> void: open(Dialogs.settings(open))], ["menu_quit", _quit]]
	elif page == "lore":
		for tale: String in Game.lore():
			rows.append(["lore_" + tale, _tell.bind(tale)])
		rows.append(["back", _show.bind("root")])
	else:
		var slot := Game.latest_slot()
		if slot != "":
			rows.append(["menu_continue", _continue.bind(slot)])
		rows.append(["menu_new", func() -> void: open(Dialogs.new_game(Game.new_game))])
		rows.append(["menu_tutorial", func() -> void:
			Tutorial.reset()
			Game.town = "rizhon"
			Game.pending_load = {}
			Game.start_battle()])
		rows.append(["menu_map", _open_map])
		rows.append(["menu_load", func() -> void: open(Dialogs.slots("load", Callable()))])
		rows.append(["back", _show.bind("root")])
	for i: Array in rows:
		_box.add_child(UiTheme.button(i[0], i[1], 30, Vector2(200, 60)))
	_layout()
	if page != "root" or is_inside_tree() and _t > 0.5:
		(_box.get_child(0) as Control).grab_focus.call_deferred(true)


## A story part over the menu. All but the prologue lie in the second download.
func _tell(tale: String) -> void:
	if tale != "intro" and not Game.pack_ready():
		open(Dialogs.info("menu_lore", "lore_wait"))
		return
	var s: Control = load("res://intro/intro.tscn").instantiate()
	s.over = true
	s.tale = tale
	s.ended.connect(func() -> void:
		s.queue_free()
		_box.show()
		_show("lore"))
	_box.hide()
	add_child(s)
	s.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _open_map() -> void:
	var m := IslandMap.new()
	add_child(m)
	m.setup(Game.map_state(), false)
	m.closed.connect(m.queue_free)
	m.march.connect(Game.march)


func _continue(slot: String) -> void:
	if not Game.load_game(slot):
		open(Dialogs.info("menu_load", "load_failed"))


func _quit() -> void:
	if OS.has_feature("web"):
		open(Dialogs.info("quit_title", "quit_text"))
	else:
		open(Dialogs.confirm("quit_ask", func() -> void: get_tree().quit()))


func open(d: UiDialog) -> void:
	_layer.add_child(d)
	d.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _layout() -> void:
	if _box == null or _layer == null:
		return
	var s := UiTheme.scale_for(get_viewport(), 1.85)
	var u := size / s
	_layer.scale = Vector2(s, s)
	_layer.size = u
	_layer.position = Vector2.ZERO
	var n := float(maxi(_box.get_child_count(), 5))
	var hh := minf(u.y, 760.0)
	var small := hh < 560.0
	var bh := clampf((hh - (150.0 if small else 330.0)) / n - 8.0, 44.0, 64.0)
	var gap := 5.0 if small else 13.0
	var logo_h := clampf(hh * 0.25, 84.0, 186.0)
	var sub_h := 0.0 if small else 30.0
	var inner := logo_h + sub_h + (6.0 if small else 16.0) + n * bh + (n - 1.0) * gap
	var slab_h := inner + (28.0 if small else 72.0)
	var slab_w := maxf(440.0, slab_h * 0.76)
	var c := u * 0.5
	var top := c.y - inner * 0.5 + (0.0 if small else 4.0)
	# The slab art has a 60 px shadow border around 1040 x 1360 px of stone.
	var m := Vector2(slab_w * 60.0 / 1040.0, slab_h * 60.0 / 1360.0)
	_put(_slab, Rect2(c - Vector2(slab_w, slab_h) * 0.5 - m, Vector2(slab_w, slab_h) + m * 2.0), s)
	_put(_logo, Rect2(c.x - slab_w * 0.45, top, slab_w * 0.9, logo_h), s)
	_sub.visible = not small
	_put(_sub, Rect2(c.x - slab_w * 0.4, top + logo_h, slab_w * 0.8, sub_h), s)
	var bw := minf(slab_w * 0.68, 360.0)
	_box.add_theme_constant_override("separation", int(gap))
	for b: FitButton in _box.get_children():
		b.max_font = 24 if small else 29
		b.custom_minimum_size = Vector2(bw, bh)
		b.fit()
	_put(_box, Rect2(c.x - bw * 0.5, top + logo_h + sub_h + (6.0 if small else 16.0), bw, n * bh + (n - 1.0) * gap), s)
	_put(_ver, Rect2(u.x - 176.0, u.y - 30.0, 164.0, 22.0), s)


func _put(c: Control, r: Rect2, s: float) -> void:
	c.scale = Vector2(s, s)
	c.position = r.position * s
	c.size = r.size


func _process(dt: float) -> void:
	_t += dt
	if not Game.settings.reduced_motion:
		_snow.queue_redraw()


func _draw_snow() -> void:
	var sp := UiTheme.tex("spark")
	for f: Vector3 in _flakes:
		var y := fposmod(f.y + _t * 0.022 * f.z, 1.0)
		var x := fposmod(f.x + sin(_t * 0.25 + f.y * 20.0) * 0.012 + _t * 0.004, 1.0)
		var r := 1.6 + 3.4 * f.z
		_snow.draw_texture_rect(sp, Rect2(x * size.x - r, y * size.y - r, r * 2.0, r * 2.0), false, Color(0.92, 0.95, 1.0, 0.55 * f.z))


func _unhandled_key_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel"):
		if _layer.get_child_count() > 0:
			(_layer.get_child(-1) as UiDialog).close()
		elif _page != "root":
			_show("root")
		get_viewport().set_input_as_handled()
