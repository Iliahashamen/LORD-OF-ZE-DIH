class_name IslandMap
extends Control
## The campaign map: the whole island DIH. Look around by drag, keys, wheel, pinch or two fingers and pick a town.
## Usage: add_child(map); map.setup(state, in_battle). The view never drifts and never shows more than the picture.
## The tree may be paused while it is open (it keeps running), which also keeps the battle away from the wheel events.

signal march(town: String)     # the button of a town: go and fight, or visit a taken one
signal closed                  # back button, Esc, or "Return" to the battle that is running

const ORDER: Array[String] = ["rizhon", "amsterdam", "bomboklat", "telka", "yorkinshtak"]
const SIDE := "batyah"
const NAMES := {"rizhon": "RIZHON", "amsterdam": "NEW AMSTERDAM", "bomboklat": "BOMBOKLAT", "telka": "TELKA BIB", "yorkinshtak": "YORKINSHTAK", "batyah": "BAT YAH"}
const HOLDER := {"rizhon": "isl_orcs", "amsterdam": "isl_goblins", "bomboklat": "isl_orcs_cyborgs", "telka": "isl_cyborgs", "yorkinshtak": "isl_aliens", "batyah": "isl_unknown"}
const PIC := Vector2(2800, 1800)
const ZOOM_MAX := 1.6
const PAN_SPEED := 900.0
const CLICK := 7.0             # a press that moves less than this is a click
const WHEEL := 1.17
const MIST := 150              # width of the fog mask in pixels

static var _data: Dictionary = {}

var state: Dictionary = {}
var in_battle := false
var here := ""
var picked := ""               # town whose card is open
var hovered := ""              # town, "camp" or ""
var centre := PIC * 0.5        # picture point in the middle of the screen
var zoom := 0.0
var _goal_z := 0.0
var _anchor := Vector2.ZERO    # screen point that stays put while zooming
var _goal := Vector2.INF
var _s := 1.0                  # interface scale
var _t := 0.0
var _held := {}
var _press := Vector2.INF
var _moved := false
var _touch := {}
var _span := 0.0
var _mid := Vector2.ZERO
var _multi := false
var _over := false
var _finger := false
var _wheel_t := 0.0
var _plates := {}              # town -> Rect2 of its sign on the screen
var _used := false             # the player knows how to move: the hint fades out
var _drawn := []
var _pic: TextureRect
var _mat: ShaderMaterial
var _signs: Control
var _ui: Control
var _top: PanelContainer
var _count: FitLabel
var _left: FitLabel
var _pips: HBoxContainer
var _back: FitButton
var _hint: FitLabel
var _card: PanelContainer
var _card_v: VBoxContainer
var _tip: PanelContainer
var _tip_a: FitLabel
var _tip_b: FitLabel


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true
	process_mode = Node.PROCESS_MODE_ALWAYS
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	focus_mode = Control.FOCUS_NONE
	if _data.is_empty():
		_data = JSON.parse_string(FileAccess.get_file_as_string("res://world/island.json"))


func _ready() -> void:
	theme = UiTheme.get_theme()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_pic = TextureRect.new()
	_pic.texture = load("res://world/island.webp")
	_pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_pic.stretch_mode = TextureRect.STRETCH_SCALE
	_pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_mat = ShaderMaterial.new()
	_mat.shader = load("res://world/island.gdshader")
	_mat.set_shader_parameter("cloud", load("res://world/cloud.webp"))
	_pic.material = _mat
	add_child(_pic)
	_signs = Control.new()
	_signs.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_signs.set_anchors_preset(Control.PRESET_FULL_RECT)
	_signs.draw.connect(_draw_signs)
	add_child(_signs)
	_ui = Control.new()
	_ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_ui)
	_build_ui()
	_card_v.minimum_size_changed.connect(_place_card, CONNECT_DEFERRED)
	resized.connect(_layout)
	mouse_entered.connect(func() -> void: _over = true)
	mouse_exited.connect(func() -> void: _over = false)
	Bus.locale_changed.connect(_relabel)
	WebBridge.install()
	setup(state, in_battle)
	_layout()


func _exit_tree() -> void:
	WebBridge.set_field(false)


## state: {"towns": {id: {"status","done","total","districts": [[key, taken], ...],"income"}}, "here": id}. Anything may be missing.
func setup(p_state: Dictionary, p_in_battle: bool) -> void:
	state = p_state
	in_battle = p_in_battle
	here = str(state.get("here", ""))
	if not NAMES.has(here):
		here = ""
	if _pic == null:
		return
	_mat.set_shader_parameter("fog", _fog())
	if not _used:
		zoom = 0.0                           # still the first look: choose it for this state
	_relabel()


# --- what is known about a town ---
func info(id: String) -> Dictionary:
	var all: Variant = state.get("towns", {})
	var d: Variant = (all as Dictionary).get(id, {}) if all is Dictionary else {}
	return d if d is Dictionary else {}


func status(id: String) -> String:
	var s := str(info(id).get("status", ""))
	return s if s in ["taken", "open", "locked"] else ("open" if id == here or id == ORDER[0] else "locked")


func taken_count() -> int:
	return ORDER.filter(func(id: String) -> bool: return status(id) == "taken").size()


## The town to conquer next, "" when none is open.
func next_town() -> String:
	if in_battle and status(here) == "open":
		return here
	for id: String in ORDER:
		if status(id) == "open":
			return id
	return ""


## [[key, taken], ...] in the order of the conquest.
func districts(id: String) -> Array:
	var out: Array = []
	var l: Variant = info(id).get("districts", [])
	if l is Array:
		for q: Variant in l:
			if q is Array and (q as Array).size() > 0:
				out.append([str(q[0]), status(id) == "taken" or (q as Array).size() > 1 and bool(q[1])])
	return out


## Why the player can not go there, or [] when the way is free.
func block(id: String) -> Array:
	if status(id) != "locked":
		return []
	if id == SIDE:
		return ["isl_later", []]
	var i := ORDER.find(id)
	return ["isl_after", []] if i <= 0 or status(ORDER[i - 1]) == "taken" else ["isl_first", [NAMES[ORDER[i - 1]]]]


func spot(id: String) -> Vector2:
	return _v(_data.camp if id == "camp" else _data.towns[id])


static func _v(a: Array) -> Vector2:
	return Vector2(a[0], a[1])


## Low resolution mask: 1 over locked towns, 0 over free ones and over the open sea.
func _fog() -> ImageTexture:
	var h := int(MIST * PIC.y / PIC.x)
	var im := Image.create(MIST, h, false, Image.FORMAT_L8)
	var at: Array = []
	for id: String in NAMES:
		at.append([spot(id), 1.0 if status(id) == "locked" else 0.0])
	at.append([_v(_data.camp), 0.0])
	for y in h:
		for x in MIST:
			var p := Vector2(x + 0.5, y + 0.5) * PIC.x / MIST
			var sum := 0.0
			var lock := 0.0
			var open := 9e9
			var thin := 1.0
			for q: Array in at:
				var d := p.distance_squared_to(q[0])
				var w := exp(-d / 52000.0)
				sum += w
				lock += w * float(q[1])
				if q[1] == 0.0:
					open = minf(open, d)
				else:
					thin = minf(thin, 0.55 + 0.45 * smoothstep(60.0, 230.0, sqrt(d)))    # the town itself stays visible
			var v := lock / (sum + 0.035) * smoothstep(150.0, 330.0, sqrt(open)) * thin
			im.set_pixel(x, y, Color(v, v, v))
	return ImageTexture.create_from_image(im)


# --- the view ---
func min_zoom() -> float:
	return maxf(size.x / PIC.x, size.y / PIC.y)


func max_zoom() -> float:
	var sharp := maxf(DisplayServer.window_get_size().y / maxf(get_viewport_rect().size.y, 1.0), 0.01)   # screen pixels per unit
	return maxf(minf(ZOOM_MAX, 1.85 / sharp), min_zoom() * 2.0)


func to_screen(p: Vector2) -> Vector2:
	return size * 0.5 + (p - centre) * zoom


func to_pic(q: Vector2) -> Vector2:
	return centre + (q - size * 0.5) / zoom


func _clamped(c: Vector2, z: float) -> Vector2:
	var half := size * 0.5 / z
	return c.clamp(half, (PIC - half).max(half))


func pan(d: Vector2) -> void:
	_goal = Vector2.INF
	_used = true
	centre = _clamped(centre - d / zoom, zoom)


## Zoom by a factor around a screen point. Pinches follow the fingers at once, wheel steps glide.
func zoom_by(f: float, at: Vector2, now := false) -> void:
	_goal = Vector2.INF
	_used = true
	_anchor = at
	_goal_z = clampf((zoom if now else _goal_z) * f, min_zoom(), max_zoom())
	if now:
		_set_zoom(_goal_z)


func _set_zoom(z: float) -> void:
	var p := to_pic(_anchor)
	zoom = z
	centre = _clamped(p - (_anchor - size * 0.5) / z, z)


## Brings a town out from under its card, only when it is hidden.
func _reveal(id: String) -> void:
	var r := Rect2(Vector2(20, 70) * _s, size - Vector2(40, 150) * _s)
	if _card.visible:
		var w := (_card.size.x + 24.0) * _s
		if _card_left(id):
			r.position.x += w
		r.size.x -= w
	var half := Vector2(150, 90) * zoom
	r = r.grow_individual(-minf(half.x, r.size.x * 0.4), -minf(half.y * 1.9, r.size.y * 0.4), -minf(half.x, r.size.x * 0.4), -minf(half.y, r.size.y * 0.3))
	var q := to_screen(spot(id))
	var to := q.clamp(r.position, r.end)
	if q.distance_to(to) > 2.0:
		_goal = _clamped(centre - (to - q) / zoom, zoom)


func _process(dt: float) -> void:
	if not is_visible_in_tree() or size.x < 10.0:
		_held.clear()
		return
	dt = minf(dt, 0.1)
	_wheel_t = maxf(0.0, _wheel_t - dt)
	_bridge()
	var v := Vector2.ZERO
	for k: int in _held:
		v += CameraRig.PAN_KEYS[k]
	if v != Vector2.ZERO:
		pan(-v.normalized() * PAN_SPEED * _s * dt)
	if zoom != _goal_z:
		var z := lerpf(zoom, _goal_z, 1.0 - exp(-13.0 * dt))
		_set_zoom(_goal_z if absf(z - _goal_z) < 0.0015 * _goal_z else z)
	elif _goal != Vector2.INF:
		centre = centre.lerp(_goal, 1.0 - exp(-7.0 * dt))
		if centre.distance_to(_goal) * zoom < 0.7:
			centre = _goal
			_goal = Vector2.INF
	var calm: bool = Game.settings.reduced_motion
	if not calm:
		_t += dt
		_mat.set_shader_parameter("t", _t)
	_pic.position = -centre * zoom + size * 0.5
	_pic.size = PIC * zoom
	_hint.modulate.a = move_toward(_hint.modulate.a, 0.0 if _used or _card.visible else 1.0, dt * 2.5)
	_hover()
	var now := [centre, zoom, size, hovered, picked, calm]
	if not calm or now != _drawn:
		_drawn = now
		_signs.queue_redraw()


func _bridge() -> void:
	WebBridge.set_field(_over)
	for q: Array in WebBridge.take():
		var m := get_local_mouse_position()
		match int(q[0]):
			0: _wheel(signf(float(q[1])), m)
			1: pan(-Vector2(float(q[1]), float(q[2])) * size.x)
			2: zoom_by(float(q[1]), m, true)
			3, 4: _held.clear()


func _wheel(dir: float, at: Vector2) -> void:
	if _wheel_t > 0.0 or dir == 0.0:
		return
	_wheel_t = 0.03
	zoom_by(pow(WHEEL, dir), at)


# --- input ---
func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton:
		var b := e as InputEventMouseButton
		if b.button_index == MOUSE_BUTTON_WHEEL_UP or b.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			if b.pressed and b.factor > 0.15:
				_wheel(1.0 if b.button_index == MOUSE_BUTTON_WHEEL_UP else -1.0, b.position)
		elif b.button_index <= MOUSE_BUTTON_MIDDLE:
			if b.pressed:
				_press = b.position
				_moved = false
			elif _press != Vector2.INF:
				_press = Vector2.INF
				if not _moved and not _multi and b.button_index == MOUSE_BUTTON_LEFT:
					_click(b.position)
		accept_event()
	elif e is InputEventMouseMotion:
		var m := e as InputEventMouseMotion
		_finger = m.device == InputEvent.DEVICE_ID_EMULATION
		if _press != Vector2.INF and m.button_mask != 0 and not _multi:
			if not _moved and m.position.distance_to(_press) > CLICK * _s:
				_moved = true
				pan(m.position - _press)
			elif _moved:
				pan(m.relative)
		elif m.button_mask == 0:
			_press = Vector2.INF
	elif e is InputEventPanGesture:
		pan(-(e as InputEventPanGesture).delta * 24.0 * _s)
		accept_event()
	elif e is InputEventMagnifyGesture:
		zoom_by((e as InputEventMagnifyGesture).factor, (e as InputEventMagnifyGesture).position, true)
		accept_event()


func _input(e: InputEvent) -> void:
	if not is_visible_in_tree():
		return
	if e is InputEventKey:
		_key(e)
	elif e is InputEventScreenTouch:
		var q := e as InputEventScreenTouch
		_finger = true
		if q.pressed:
			var p := (make_input_local(q) as InputEventScreenTouch).position
			if _touch.is_empty():
				_multi = false
			if not _on_ui(p):
				_touch[q.index] = p
		else:
			_touch.erase(q.index)
		_multi = _multi or _touch.size() > 1
		_measure()
	elif e is InputEventScreenDrag and _touch.has((e as InputEventScreenDrag).index):
		_touch[(e as InputEventScreenDrag).index] = (make_input_local(e) as InputEventScreenDrag).position
		if _touch.size() > 1:
			var s0 := _span
			var m0 := _mid
			_measure()
			pan(_mid - m0)
			if s0 > 8.0 and _span > 8.0:
				zoom_by(_span / s0, _mid, true)
		elif _multi:                     # one finger is left after a pinch: it goes on panning
			pan((e as InputEventScreenDrag).relative)


func _measure() -> void:
	if _touch.size() > 1:
		var v := _touch.values()
		_mid = (v[0] + v[1]) * 0.5
		_span = (v[0] as Vector2).distance_to(v[1])


func _key(e: InputEventKey) -> void:
	if e.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		UiTheme.sfx("click")
		closed.emit()
		return
	var k := e.physical_keycode if e.physical_keycode != KEY_NONE else e.keycode
	if k == KEY_META or k == KEY_CTRL or e.meta_pressed or e.ctrl_pressed:
		_held.clear()
	elif CameraRig.PAN_KEYS.has(k):
		if e.pressed:
			_held[k] = true
		else:
			_held.erase(k)
		get_viewport().set_input_as_handled()
	elif e.pressed and (k == KEY_EQUAL or k == KEY_KP_ADD):
		zoom_by(WHEEL, size * 0.5)
	elif e.pressed and (k == KEY_MINUS or k == KEY_KP_SUBTRACT):
		zoom_by(1.0 / WHEEL, size * 0.5)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_held.clear()
		_touch.clear()
		_press = Vector2.INF
	elif what == NOTIFICATION_WM_MOUSE_EXIT:
		_over = false


func _on_ui(p: Vector2) -> bool:
	for c: Control in [_top, _back, _card]:
		if c.visible and Rect2(c.position * _s, c.size * _s).has_point(p):
			return true
	return false


## Town (or the camp) under a screen point.
func town_at(q: Vector2) -> String:
	for id: String in _plates:
		if (_plates[id] as Rect2).grow(4.0 * _s).has_point(q):
			return id
	var best := ""
	var near := 1.0
	for id: String in NAMES:
		var d := (q - to_screen(spot(id) - Vector2(0, 14))) / (Vector2(150, 105) * zoom)
		if d.length() < near:
			near = d.length()
			best = id
	if best == "" and ((q - to_screen(spot("camp") - Vector2(0, 12))) / (Vector2(60, 42) * zoom)).length() < 1.0:
		return "camp"
	return best


func _click(q: Vector2) -> void:
	var id := town_at(q)
	if id == "" or id == "camp":
		close_card()
	else:
		open_card(id)


## The name box is worked out again every frame from where the pointer is now, so it can never stay behind.
func _hover() -> void:
	var m := get_local_mouse_position()
	var on := _over and not _finger and not _moved and Rect2(Vector2.ZERO, size).has_point(m) and get_viewport().gui_get_hovered_control() == self
	if _press == Vector2.INF:
		_moved = false
	var id := town_at(m) if on else ""
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if id != "" and id != "camp" else Control.CURSOR_ARROW
	if id != hovered:
		hovered = id
		if id != "":
			_fill_tip(id)
	_tip.visible = id != "" and id != picked
	if _tip.visible:
		_tip.size = _tip.get_combined_minimum_size()
		var u := size / _s
		var p := m / _s + Vector2(18, 20)
		if p.x + _tip.size.x > u.x - 6.0:
			p.x = m.x / _s - _tip.size.x - 10.0
		if p.y + _tip.size.y > u.y - 6.0:
			p.y = m.y / _s - _tip.size.y - 10.0
		_tip.position = p.max(Vector2(6, 6)).round()


func _fill_tip(id: String) -> void:
	if id == "camp":
		_tip_a.say("isl_camp")
		_tip_b.visible = false
	else:
		_tip_a.raw(NAMES[id])
		_tip_b.visible = true
		if status(id) == "taken":
			_tip_b.say("isl_yours")
		else:
			_tip_b.say("isl_held", ["@" + HOLDER[id]])
		_tip_b.add_theme_color_override("font_color", UiTheme.BLUE if status(id) == "taken" else UiTheme.MUTED)
	for l: FitLabel in [_tip_a, _tip_b]:
		l.custom_minimum_size.x = 0.0
		l.custom_minimum_size.x = ceilf(l.get_theme_font("font").get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, l.max_font).x) + 6.0


# --- panels ---
func _build_ui() -> void:
	_top = PanelContainer.new()
	_top.add_theme_stylebox_override("panel", UiTheme.slim_box(9.0))
	_ui.add_child(_top)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	_top.add_child(h)
	_pips = HBoxContainer.new()
	_pips.add_theme_constant_override("separation", 3)
	h.add_child(_pips)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", -2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(v)
	_count = UiTheme.label("", 20, UiTheme.GOLD)
	_count.add_theme_font_override("font", UiTheme.font_display())
	v.add_child(_count)
	_left = UiTheme.label("", 16, UiTheme.TEXT)
	v.add_child(_left)
	_back = UiTheme.button("back", func() -> void: closed.emit(), 22, Vector2(120, 48))
	_ui.add_child(_back)
	_hint = UiTheme.label("", 15, Color(0.86, 0.88, 0.90, 0.85), HORIZONTAL_ALIGNMENT_CENTER)
	_ui.add_child(_hint)
	_card = PanelContainer.new()
	_card.mouse_filter = Control.MOUSE_FILTER_STOP
	_card.visible = false
	_ui.add_child(_card)
	_card_v = VBoxContainer.new()
	_card_v.add_theme_constant_override("separation", 6)
	_card.add_child(_card_v)
	_tip = PanelContainer.new()
	_tip.add_theme_stylebox_override("panel", UiTheme.tip_box(9.0))
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.visible = false
	_ui.add_child(_tip)
	var q := VBoxContainer.new()
	q.mouse_filter = Control.MOUSE_FILTER_IGNORE
	q.add_theme_constant_override("separation", -1)
	_tip.add_child(q)
	_tip_a = UiTheme.label("", 18, UiTheme.GOLD)
	_tip_a.add_theme_font_override("font", UiTheme.font_display())
	_tip_b = UiTheme.label("", 15, UiTheme.MUTED)
	q.add_child(_tip_a)
	q.add_child(_tip_b)


func _relabel() -> void:
	if _count == null:
		return
	_count.say("isl_progress", [taken_count(), ORDER.size()])
	var n := next_town()
	var rest: PackedStringArray = []
	var some := false
	for q: Array in districts(n):
		some = some or q[1]
		if not q[1]:
			rest.append(UiTheme.t(q[0]))
	if n == "":
		var free := ORDER.filter(func(id: String) -> bool: return status(id) != "taken")
		if free.is_empty():
			_left.say("isl_all_done")
		else:
			_left.raw(UiTheme.t("isl_next", [NAMES[free[0]]]) + " (" + UiTheme.t("isl_after").to_lower() + ")")
	elif some and rest.size() > 0:
		_left.say("isl_left", [NAMES[n], ", ".join(rest)])
	else:
		_left.say("isl_next", [NAMES[n]])
	for c in _pips.get_children():
		_pips.remove_child(c)
		c.queue_free()
	for id: String in ORDER:
		var p := Control.new()
		p.custom_minimum_size = Vector2(24, 38)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.draw.connect(func() -> void: _shield(p, Vector2(12, p.size.y * 0.5), 0.78, status(id)))
		_pips.add_child(p)
	_hint.say("isl_hint_t" if WebBridge.coarse() or DisplayServer.is_touchscreen_available() else "isl_hint")
	if picked != "":
		open_card(picked)
	hovered = ""
	_drawn = []
	_layout()


func _layout() -> void:
	if _ui == null or size.x < 10.0:
		return
	_s = UiTheme.scale_for(get_viewport(), 1.85)
	var u := size / _s
	_ui.scale = Vector2(_s, _s)
	_ui.size = u
	var ins := WebBridge.insets() * u.x
	_back.position = Vector2(8.0 + ins.x, 8.0 + ins.y)
	_back.size = Vector2(minf(130.0, u.x * 0.2), 50)
	var f := _left.get_theme_font("font")
	var need := maxf(_count.get_theme_font("font").get_string_size(_count.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x, f.get_string_size(_left.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x)
	var room := u.x - 2.0 * (_back.position.x + _back.size.x + 8.0)
	_pips.visible = room > 420.0
	_top.size = Vector2(minf(need + 40.0 + (_pips.get_combined_minimum_size().x + 12.0 if _pips.visible else 0.0), room), 0)
	_top.position = Vector2((u.x - _top.size.x) * 0.5, 8.0 + ins.y).round()
	_hint.visible = u.y >= 520.0
	_hint.size = Vector2(minf(u.x - 24.0, 620.0), 22)
	_hint.position = Vector2((u.x - _hint.size.x) * 0.5, u.y - 28.0 - ins.w)
	if zoom <= 0.0:
		zoom = min_zoom()
		_goal_z = zoom
		centre = _clamped(Vector2(PIC.x * 0.5, 925.0), zoom)
		if next_town() != "":                # low screens cut the island: begin where the next town is in view
			_reveal(next_town())
			centre = _goal if _goal != Vector2.INF else centre
	_goal_z = clampf(_goal_z, min_zoom(), max_zoom())
	zoom = clampf(zoom, min_zoom(), max_zoom())
	centre = _clamped(centre, zoom)
	_goal = Vector2.INF
	_place_card()


func _card_left(id: String) -> bool:
	return spot(id).x > PIC.x * 0.54


func _place_card() -> void:
	if not _card.visible:
		return
	var u := size / _s
	var ins := WebBridge.insets() * u.x
	var top := _top.position.y + _top.size.y + 6.0
	var w := minf(340.0, u.x * 0.46)
	var small := u.y < 520.0
	(_card.get_theme_stylebox("panel") as StoneBox).set_content_margin_all(14.0 if small else 22.0)
	for c: Control in _card_v.get_children():
		if c.has_meta("extra"):
			c.visible = not small
			c.custom_minimum_size.x = w - 44.0
			c.size.x = w - 44.0
	_card.custom_minimum_size.x = w
	_card.size = Vector2(w, 0)
	var h := _card.get_combined_minimum_size().y
	_card.position = Vector2(8.0 + ins.x if _card_left(picked) else u.x - w - 8.0 - ins.z, top + (0.0 if small else clampf((u.y - top - h) * 0.28, 0.0, 120.0))).round()


func close_card() -> void:
	if picked != "":
		picked = ""
		_card.visible = false
		UiTheme.sfx("click")


func open_card(id: String) -> void:
	if not NAMES.has(id):
		return
	var fresh := id != picked
	picked = id
	for c in _card_v.get_children():
		_card_v.remove_child(c)
		c.queue_free()
	_card.add_theme_stylebox_override("panel", UiTheme.panel_box(22.0))
	var st := status(id)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 8)
	var em := Control.new()
	em.custom_minimum_size = Vector2(34, 42)
	em.mouse_filter = Control.MOUSE_FILTER_IGNORE
	em.draw.connect(func() -> void: _shield(em, Vector2(17, 21), 1.05, st))
	head.add_child(em)
	var tl := UiTheme.label("", 27, UiTheme.GOLD)
	tl.add_theme_font_override("font", UiTheme.font_display())
	tl.add_theme_constant_override("outline_size", 6)
	tl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tl.raw(NAMES[id])
	head.add_child(tl)
	var x := UiTheme.button("", close_card, 20, Vector2(42, 42))
	x.icon = UiTheme.small_icon("cancel", 20)
	x.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiDialog._thin(x)
	head.add_child(x)
	_card_v.add_child(head)
	if st == "taken":
		_card_v.add_child(UiTheme.label("isl_yours", 18, UiTheme.BLUE))
	else:
		_card_v.add_child(UiTheme.label("isl_held", 18, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT, ["@" + HOLDER[id]]))
	var note := UiTheme.para("isl_%s_d" % id, 16, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_LEFT)
	note.set_meta("extra", true)
	_card_v.add_child(note)
	var ds := districts(id)
	var total := maxi(int(info(id).get("total", ds.size())), ds.size())
	if total > 0:
		var done := ds.filter(func(q: Array) -> bool: return q[1]).size() if ds.size() > 0 else int(info(id).get("done", total if st == "taken" else 0))
		_card_v.add_child(UiTheme.label("isl_districts", 17, UiTheme.GOLD_DIM if st == "locked" else UiTheme.GOLD, HORIZONTAL_ALIGNMENT_LEFT, [done, total]))
		var box := VBoxContainer.new()
		box.add_theme_constant_override("separation", 1)
		_card_v.add_child(box)
		var first := true
		for q: Array in ds:
			var r := HBoxContainer.new()
			r.add_theme_constant_override("separation", 8)
			var tick := Control.new()
			tick.custom_minimum_size = Vector2(24, 24)
			tick.mouse_filter = Control.MOUSE_FILTER_IGNORE
			var next: bool = not q[1] and first and st == "open"
			first = first and q[1]
			tick.draw.connect(func() -> void:
				tick.draw_style_box(UiTheme.slot_box(0.0), Rect2(1, 1, 22, 22))
				if q[1]:
					tick.draw_texture_rect(UiTheme.icon("check"), Rect2(3, 3, 18, 18), false)
				elif next:
					tick.draw_texture_rect(UiTheme.icon("sword"), Rect2(4, 4, 16, 16), false))
			r.add_child(tick)
			var l := UiTheme.label(q[0], 17, UiTheme.GOOD if q[1] else UiTheme.GOLD_HI if next else UiTheme.TEXT if st == "open" else UiTheme.MUTED)
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			r.add_child(l)
			box.add_child(r)
	if st == "taken" and float(info(id).get("income", 0)) > 0.0:
		var g := HBoxContainer.new()
		g.add_theme_constant_override("separation", 8)
		g.add_child(UiTheme.image(UiTheme.icon("res_gold"), 24))
		var il := UiTheme.label("isl_income", 17, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_LEFT, [UiTheme.per_s(float(info(id).income))])
		il.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(il)
		_card_v.add_child(g)
	var why := block(id)
	var b := UiTheme.button("", Callable(), 24 if why.is_empty() else 19, Vector2(100, 50))
	if not why.is_empty():
		b.say(why[0], why[1])
		b.disabled = true
		b.mouse_default_cursor_shape = Control.CURSOR_ARROW
	elif in_battle and id == here:
		b.say("isl_return")
		b.pressed.connect(func() -> void: closed.emit())
	else:
		b.say("isl_visit" if st == "taken" else "isl_march")
		b.pressed.connect(func() -> void: march.emit(id))
	_card_v.add_child(b)
	_card.visible = true
	_place_card()
	if fresh:
		_reveal(id)
		UiTheme.sfx("panel")


# --- drawing over the picture ---
func _draw_signs() -> void:
	if zoom <= 0.0 or size.x < 10.0:
		return
	var calm: bool = Game.settings.reduced_motion
	for id: String in _data.roads:
		_road(id, calm)
	var nx := next_town()
	if nx != "":
		_pulse(nx, calm)
	if not calm:
		_smoke()
		_birds()
	_plates.clear()
	var ids := NAMES.keys()
	ids.sort_custom(func(a: String, b: String) -> bool: return spot(a).y < spot(b).y)
	for id: String in ids:
		_sign(id, nx)
	_signs.draw_set_transform(Vector2.ZERO)


func _road(id: String, calm: bool) -> void:
	var pts := PackedVector2Array()
	for a: Array in _data.roads[id]:
		pts.append(to_screen(_v(a)))
	var w := clampf(zoom * 5.0, 1.7 * _s, 3.6 * _s)
	if id == "camp" or status(id) == "taken":
		_signs.draw_polyline(pts, Color(0.10, 0.07, 0.03, 0.75), w * 2.1, true)
		_signs.draw_polyline(pts, Color(0.93, 0.74, 0.36), w * 1.15, true)
		_signs.draw_polyline(pts, Color(1.0, 0.92, 0.66, 0.8), w * 0.35, true)
		return
	var open := status(id) == "open"
	var col := Color(1.0, 0.90, 0.66, 0.95) if open else Color(0.93, 0.92, 0.88, 0.42 if id == SIDE else 0.62)
	var dash := (9.0 if open else 7.0) * _s
	var step := dash * 1.85
	var at := (fposmod(_t * 11.0 * _s, step) if open and not calm else 0.0) - step
	var run := 0.0
	var lines := PackedVector2Array()
	for i in pts.size() - 1:                    # cut the line into dashes of the same length at every zoom
		var a := pts[i]
		var b := pts[i + 1]
		var len := a.distance_to(b)
		while at < run + len:
			var p := clampf(at - run, 0.0, len)
			var q := clampf(at + dash - run, 0.0, len)
			if q > p:
				lines.append(a.lerp(b, p / len))
				lines.append(a.lerp(b, q / len))
			if at + dash > run + len:
				break
			at += step
		run += len
	for i in range(0, lines.size(), 2):
		_signs.draw_line(lines[i], lines[i + 1], Color(0.06, 0.05, 0.04, col.a * 0.7), w * 1.9, true)
	for i in range(0, lines.size(), 2):
		_signs.draw_line(lines[i], lines[i + 1], col, w, true)


func _pulse(id: String, calm: bool) -> void:
	var c := to_screen(spot(id) - Vector2(0, 8))
	_signs.draw_set_transform(c, 0.0, Vector2(1.0, 0.66))
	var r := maxf(150.0 * zoom, 46.0 * _s)
	for i in (1 if calm else 2):
		var k := 0.25 if calm else fposmod(_t * 0.42 + i * 0.5, 1.0)
		var a := (1.0 - k) * smoothstep(0.0, 0.2, k)
		_signs.draw_arc(Vector2.ZERO, r * (0.86 + 0.42 * k), 0.0, TAU, 72, Color(0.12, 0.07, 0.02, a * 0.5), 6.0 * _s, true)
		_signs.draw_arc(Vector2.ZERO, r * (0.86 + 0.42 * k), 0.0, TAU, 72, Color(1.0, 0.80, 0.36, a * 0.95), 2.6 * _s, true)
	_signs.draw_set_transform(Vector2.ZERO)


func _smoke() -> void:
	var tex := UiTheme.tex("spark")
	var i := 0
	for q: Array in _data.smoke:
		var p := to_screen(Vector2(q[0], q[1]))
		i += 1
		for n in 7:
			var k := fposmod(_t * 0.085 + n / 7.0 + i * 0.37, 1.0)
			var r := (4.0 + 17.0 * k) * float(q[2]) * zoom
			var o := Vector2(34.0 * k * k + sin(k * 5.0 + i) * 3.0, -52.0 * k) * float(q[2]) * zoom
			var g := 0.24 if q[3] else 0.80
			_signs.draw_texture_rect(tex, Rect2(p + o - Vector2(r, r), Vector2(r, r) * 2.0), false, Color(g, g, g * 1.04, 0.30 * smoothstep(0.0, 0.12, k) * (1.0 - k)))


func _birds() -> void:
	for f in 3:
		var k := fposmod(_t * (0.011 + 0.002 * f) + 0.31 * f + 0.12, 1.0)
		var a := _v(_data.birds[f][0])
		var c := a.lerp(_v(_data.birds[f][1]), k) + Vector2(0, sin(k * 9.0 + f) * 60.0)
		for i in 5:
			var p := to_screen(c + Vector2(-(i + 1) / 2 * 17.0, (i + 1) / 2 * (12.0 if i % 2 else -9.0)))
			var w := (5.0 + i % 2) * maxf(zoom, 0.55 * _s)
			var y := sin(_t * 6.5 + i * 1.7 + f) * 0.55 * smoothstep(-0.5, 0.4, sin(_t * 0.7 + f * 2.0 + i * 0.2))
			var al := 0.75 * smoothstep(0.0, 0.05, k) * smoothstep(1.0, 0.95, k)
			_signs.draw_polyline([p + Vector2(-w, -w * y), p + Vector2(-w * 0.45, -w * 0.28 - w * y * 0.5), p, p + Vector2(w * 0.45, -w * 0.28 - w * y * 0.5), p + Vector2(w, -w * y)], Color(0.10, 0.11, 0.13, al), 1.3 * maxf(zoom, 0.7 * _s), true)


## The sign of a town: a shield with the holder and a stone plate with the name, always the same size on the screen.
func _sign(id: String, nx: String) -> void:
	var st := status(id)
	var f := UiTheme.font_display()
	var fs := 17
	var w := f.get_string_size(NAMES[id], HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var p := to_screen(spot(id) + Vector2(0, float(_data.front.get(id, 90))))
	var k := _s * (1.08 if id == hovered or id == picked else 1.0)
	var r := Rect2(-(w + 44.0) * 0.5 + 6.0, 0.0, w + 44.0 - 6.0, 27.0)
	p.x = roundf(p.x)
	p.y = roundf(p.y)
	_plates[id] = Rect2(p + (r.position + Vector2(-10, -6)) * k, (r.size + Vector2(10, 12)) * k)
	_signs.draw_set_transform(p, 0.0, Vector2(k, k))
	if id == nx or id == picked:
		_signs.draw_style_box(UiTheme.glow_box(Color(1, 0.9, 0.6, 0.9 if id == picked else 0.6), 5.0), r)
	_signs.draw_style_box(UiTheme.slim_box(0.0, 0.50 if st != "locked" else 0.36), r)
	var col := UiTheme.GOLD_HI if st == "taken" or id == picked else UiTheme.TEXT if st == "open" else Color(0.72, 0.73, 0.75)
	var base := Vector2(r.position.x + 25.0, 13.5 + (f.get_ascent(fs) - f.get_descent(fs)) * 0.5)
	_signs.draw_string_outline(f, base, NAMES[id], HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 5, UiTheme.OUTLINE)
	_signs.draw_string(f, base, NAMES[id], HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
	_signs.draw_set_transform(Vector2.ZERO)
	_shield(_signs, p + Vector2(r.position.x + 5.0, 13.0) * k, k, st)


## Blue with the human diamond, red with the orc claws, or grey with a lock.
static func _shield(c: CanvasItem, at: Vector2, k: float, st: String) -> void:
	c.draw_set_transform(at, 0.0, Vector2(k, k))
	var pts := PackedVector2Array([Vector2(-13, -17), Vector2(0, -14.5), Vector2(13, -17)])
	for i in range(0, 9):
		var a := i / 8.0
		pts.append(Vector2(13.0 * cos(a * PI * 0.5) ** 0.75, -4.0 + 22.0 * a))
	for i in range(7, -1, -1):
		var a := i / 8.0
		pts.append(Vector2(-13.0 * cos(a * PI * 0.5) ** 0.75, -4.0 + 22.0 * a))
	var hi := {"taken": Color(0.27, 0.44, 0.78), "open": Color(0.80, 0.22, 0.16)}.get(st, Color(0.46, 0.47, 0.50)) as Color
	var cols := PackedColorArray()
	for p: Vector2 in pts:
		cols.append(hi.darkened(clampf(0.10 + (p.y + 17.0) / 60.0 + p.x / 90.0, 0.0, 0.7)))
	var line := pts.duplicate()
	line.append(pts[0])
	line.append(pts[1])
	c.draw_polyline(line, Color(0.04, 0.03, 0.02, 0.85), 5.5, true)
	c.draw_polygon(pts, cols)
	c.draw_polyline(line, Color(0.90, 0.73, 0.40) if st != "locked" else Color(0.62, 0.62, 0.62), 2.2, true)
	if st == "taken":
		c.draw_polyline([Vector2(0, -9), Vector2(7, 0), Vector2(0, 9), Vector2(-7, 0), Vector2(0, -9), Vector2(7, 0)], Color(0.95, 0.95, 0.92), 2.4, true)
		c.draw_circle(Vector2.ZERO, 2.0, Color(0.95, 0.95, 0.92), true, -1.0, true)
	elif st == "open":
		for i in 3:
			var x := (i - 1) * 5.6
			c.draw_line(Vector2(x + 1.8, -9), Vector2(x - 1.8, 8 - absf(i - 1) * 3.0), Color(0.10, 0.02, 0.02, 0.92), 3.0, true)
	else:
		c.draw_texture_rect(UiTheme.icon("lock"), Rect2(-8.5, -9.5, 17, 17), false, Color(0.95, 0.95, 0.95))
	c.draw_set_transform(Vector2.ZERO)
