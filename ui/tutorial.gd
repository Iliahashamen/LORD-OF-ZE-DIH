class_name Tutorial
extends PanelContainer
## The guided first town: seventeen short steps with a picture of the mouse button to use, a pointer on the field and glowing
## buttons. A step ends when the player has done it, whatever the order. Progress is kept between visits.

const PATH := "user://tutorial.json"
const STEPS := 17
## Picture beside the text: a mouse gesture ("m:...") or an interface icon.
const PICS := ["m:left", "m:right", "m:wheel", "build", "res_gold", "map", "scout", "star", "b_barracks", "sword", "deploy", "upgrade", "chest", "amove", "crown", "b_archery", "skull"]
## Steps that take minutes. "Got it" folds the card away until the goal is reached.
const LONG := [8, 14, 16, 17]
const FINGER := [1, 2, 3, 4, 7, 8, 14]
const WORKS := ["goldmine", "farm", "lumberyard", "quarry"]
static var SPOT: Vector2:
	get: return Defs.CAMP_POS + Vector2(330, 150)

var hud: Hud
var step := 1
var _text: TextBlock
var _title: FitLabel
var _pic: TextureRect
var _mouse: MouseHint
var _ptr: Control
var _shown_at := 0
var _done := false
var _folded := false
var _ok_at := -1              # ms when the current step was completed
var _cam := Vector2.INF
var _zoom := 1.0
var _spots := {}


## A mouse with the button to press lit up.
class MouseHint:
	extends Control
	var what := "left"

	func _init() -> void:
		custom_minimum_size = Vector2(46, 62)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _process(_dt: float) -> void:
		if is_visible_in_tree():
			queue_redraw()

	func _draw() -> void:
		var t := Time.get_ticks_msec() * 0.001
		var still: bool = Game.settings.reduced_motion
		var slide := 0.0 if what != "drag" or still else 5.0 * sin(t * 2.6)
		var on := 1.0 if still else 0.55 + 0.45 * sin(t * 5.0)
		var r := Rect2(9.0 + slide, 8, 28, 44)
		var b := StyleBoxFlat.new()
		b.set_corner_radius_all(13)
		b.bg_color = Color(0.13, 0.13, 0.14, 0.95)
		b.border_color = UiTheme.TEXT
		b.set_border_width_all(2)
		draw_style_box(b, r)
		var lit := StyleBoxFlat.new()
		lit.bg_color = Color(UiTheme.GOLD_HI, on)
		if what == "right":
			lit.corner_radius_top_right = 10
			draw_style_box(lit, Rect2(r.position + Vector2(15, 3), Vector2(10, 15)))
		elif what != "wheel":
			lit.corner_radius_top_left = 10
			draw_style_box(lit, Rect2(r.position + Vector2(3, 3), Vector2(10, 15)))
		var c := r.position + Vector2(14, 0)
		draw_line(c + Vector2(0, 2), c + Vector2(0, 19), UiTheme.TEXT, 1.5)
		draw_line(c + Vector2(-12, 19), c + Vector2(12, 19), UiTheme.TEXT, 1.5)
		if what == "wheel":
			draw_line(c + Vector2(0, 7), c + Vector2(0, 15), Color(UiTheme.GOLD_HI, on), 6.0)
			for s: float in [-1.0, 1.0]:
				var y := 30.0 + s * 26.0
				draw_colored_polygon(PackedVector2Array([Vector2(c.x - 5, y), Vector2(c.x + 5, y), Vector2(c.x, y + s * 5.0)]), Color(UiTheme.GOLD, on))
		elif what == "drag":
			draw_polyline(PackedVector2Array([Vector2(34, 54), Vector2(41, 58), Vector2(34, 62)]), UiTheme.GOLD, 2.0)
			draw_line(Vector2(8, 58), Vector2(41, 58), UiTheme.GOLD, 2.0)


func _init() -> void:
	add_theme_stylebox_override("panel", UiTheme.slim_box(12.0, 0.50))
	mouse_filter = Control.MOUSE_FILTER_STOP
	var d: Variant = Game._read(PATH)
	if d is Dictionary:
		_done = bool(d.get("done", false))
		step = clampi(int(d.get("step", 1)), 1, STEPS)
	if Defs.TOWN != "rizhon":
		_done = true                    # one town is enough school
	visible = not _done
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 5)
	add_child(v)
	_title = UiTheme.label("", 17, UiTheme.GOLD)
	_title.add_theme_font_override("font", UiTheme.font_display())
	v.add_child(_title)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	v.add_child(row)
	_mouse = MouseHint.new()
	row.add_child(_mouse)
	_pic = UiTheme.image(null, 46)
	_pic.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	row.add_child(_pic)
	_text = UiTheme.para("tut_1", 16, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
	_text.custom_minimum_size = Vector2(210, 62)
	_text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_text.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	row.add_child(_text)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 6)
	v.add_child(h)
	for b: Array in [["tut_next", _got_it], ["tut_skip", finish]]:
		var q := UiTheme.button(b[0], b[1], 18, Vector2(90, 44))
		q.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		q.focus_mode = Control.FOCUS_NONE
		h.add_child(q)


## Forget the progress: the next battle starts with step 1.
static func reset() -> void:
	Game._write(PATH, {"done": false, "step": 1})


func place(left: float, top: float) -> void:
	custom_minimum_size.x = 300
	size = Vector2(300, 0)
	position = Vector2(left + 8, top + 8)


func _ready() -> void:
	_ptr = Control.new()
	_ptr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ptr.draw.connect(_draw_pointer)
	get_parent().add_child.call_deferred(_ptr)
	get_parent().move_child.call_deferred(_ptr, 0)
	_show()


func _process(_dt: float) -> void:
	_ptr.queue_redraw()
	if visible and str(hud._sv("state", "")) == "won":
		visible = false                  # nothing left to teach in a taken town


func _show() -> void:
	_shown_at = Time.get_ticks_msec()
	_title.say("tut_title", [step, STEPS])
	_ok_at = -1
	_cam = Vector2.INF
	_folded = false
	visible = not _done
	_title.add_theme_color_override("font_color", UiTheme.GOLD)
	_say()


func _say() -> void:
	var finger := hud != null and hud._touch()
	var open: bool = step == 4 and Game.battle != null and (Game.battle.sel_builder >= 0 or Game.battle.mode == "place")
	var k := "tut_%d%s%s" % [step, "b" if open else "", "_t" if finger and step in FINGER else ""]
	if _text.key != k:
		_text.key = k
	var pic: String = PICS[step - 1]
	_mouse.visible = pic.begins_with("m:") and not finger
	_pic.visible = not pic.begins_with("m:")
	if _mouse.visible:
		_mouse.what = pic.substr(2)
	elif _pic.visible:
		_pic.texture = UiTheme.icon(pic)


func _got_it() -> void:
	if step in LONG:
		_folded = true
		visible = false
	else:
		next()


func next() -> void:
	step += 1
	if step > STEPS:
		finish()
		return
	Game._write(PATH, {"done": false, "step": step})
	_show()


func finish() -> void:
	_done = true
	visible = false
	Game._write(PATH, {"done": true, "step": 1})


## The HUD asks which buttons should glow.
func wants(id: String) -> bool:
	if _done or not visible:
		return false
	match step:
		4: return id == "build" or id.begins_with("build:") and id.substr(6) in WORKS
		6: return id == "map"
		7: return id == "scout"
		9: return id in ["build:barracks", "build"]
		10: return id == "train:footmen"
	return false


func refresh() -> void:
	if _done or Game.battle == null:
		return
	size = Vector2(300, get_combined_minimum_size().y)
	_say()
	var now := Time.get_ticks_msec()
	if _ok_at >= 0:
		if now - _ok_at > 900:
			next()
	elif now - _shown_at > 300 and (achieved(step) or _behind()):
		_ok_at = now
		_title.add_theme_color_override("font_color", UiTheme.GOOD)
		if visible:
			UiTheme.sfx("trained")


## True when the player is already past this step.
func _behind() -> bool:
	var cap: Array = hud._sv("captured", [])
	return step < 4 and achieved(4) or step in [6, 7] and (achieved(8) or achieved(10)) or step == 8 and achieved(10) and not visible \
		or step < 14 and cap.has("farms") or step < 17 and cap.has("market")


## What the player has done, looked up in the state of the game, so the order does not matter.
func achieved(s: int) -> bool:
	var did: Dictionary = hud._b("did", {})
	var cap: Array = hud._sv("captured", [])
	match s:
		1: return did.has("select")
		2: return did.has("move")
		3:
			var cam: CameraRig = Game.battle.cam
			if _cam == Vector2.INF:
				_cam = cam.position
				_zoom = cam.zoom_goal
			return cam.position.distance_to(_cam) > 140.0 or absf(cam.zoom_goal - _zoom) > 0.1
		4: return WORKS.any(_has_building)
		5, 12, 13:                     # these only tell something: long enough to read, or done
			return Time.get_ticks_msec() - _shown_at > 25000 and not Game.battle.paused or s == 12 and did.has("upgrade") or s == 13 and int((hud._sv("stats", {}) as Dictionary).get("boosts", 0)) > 0
		6: return did.has("map")
		7: return did.has("scout")
		8: return not (hud._sv("found", {}) as Dictionary).is_empty()
		9: return _has_building("barracks")
		10: return _trained()
		11: return _trained() and (hud._sv("reserves", []) as Array).is_empty()
		14: return cap.has("farms")
		15: return int(hud._sv("level", 1)) > 1 and int(hud._sv("points", 0)) == 0
		16: return cap.has("market")
		17: return cap.has("townhall")
	return false


func _has_building(kind: String) -> bool:
	var bl: Dictionary = hud._sv("buildings", {})
	for id: Variant in bl:
		if bl[id].kind == kind and bl[id].team == 0:
			return true
	return false


func _trained() -> bool:
	return int((hud._sv("stats", {}) as Dictionary).get("trained", 0)) > 0


# ---------------------------------------------------------------- pointer on the field

func _target() -> Vector2:
	var sim: Sim = Game.battle.sim
	match step:
		1:
			for s: Sim.Squad in sim.squads.values():
				if s.kind == "dyson" and not s.units.is_empty():
					return s.units[0].pos + Vector2(0, -78)
		2:
			return SPOT
		4, 9:
			if Game.battle.mode == "place":
				return _spot(Game.battle.place_kind)
			if Game.battle.sel_builder < 0:
				for s: Sim.Squad in sim.squads.values():
					if s.kind == "v_builder" and not s.units.is_empty():
						return s.units[0].pos + Vector2(0, -78)
		10:
			for b: Sim.Bld in sim.buildings.values():
				if b.kind == "barracks" and b.team == 0 and b.progress >= 1.0 and Game.battle.sel_building != b.id:
					return b.pos + Vector2(0, -110)
	return Vector2.INF


## A good free place for a building near the camp.
func _spot(kind: String) -> Vector2:
	if not _spots.has(kind):
		_spots[kind] = Vector2.INF
		for q: Vector2 in [Vector2(300, 20), Vector2(-290, 50), Vector2(330, 190), Vector2(-420, 170), Vector2(320, -170), Vector2(-320, -170), Vector2(460, 20), Vector2(-460, 20)]:
			var p: Vector2 = Game.battle._snap(Defs.CAMP_POS + q)
			if Game.battle.sim.place_error(kind, p) == "":
				_spots[kind] = p
				break
	return _spots[kind]


func _edge(p: Vector2, free: Rect2) -> void:
	var c := free.get_center()
	var v := p - c
	var h := free.size * 0.5 - Vector2(34, 34)
	c += v * minf(1.0, minf(h.x / maxf(absf(v.x), 0.01), h.y / maxf(absf(v.y), 0.01)))
	var d := v.normalized() * (1.0 if Game.settings.reduced_motion else 1.0 + 0.2 * sin(Time.get_ticks_msec() * 0.006))
	var n := d.orthogonal()
	for k: Array in [[5.0, Color(0.03, 0.03, 0.03, 0.85)], [0.0, UiTheme.GOLD_HI]]:
		var g: float = k[0]
		_ptr.draw_colored_polygon(PackedVector2Array([c + d * (26.0 + g), c - d * (14.0 + g) + n * (20.0 + g), c - d * 4.0, c - d * (14.0 + g) - n * (20.0 + g)]), k[1])


func _draw_pointer() -> void:
	if _done or not visible or _ok_at >= 0 or Game.battle == null or hud.has_dialog():
		return
	var w := _target()
	if w == Vector2.INF:
		return
	var xf: Transform2D = Game.battle.get_canvas_transform()
	var s: float = hud.root.scale.x
	var p := xf * w / s
	var free := hud._free().grow(20.0)
	if not free.has_point(p) and not (step == 2 or Game.battle.mode == "place") and not get_rect().has_point(p) and (p.y > free.end.y or p.y < free.position.y - 30.0 or p.x < 0.0 or p.x > hud.root.size.x):
		_edge(p, free)                    # out of sight: which way to look
		return
	if step == 2 or step in [4, 9] and Game.battle.mode == "place":
		_ptr.draw_set_transform(p, 0.0, Vector2(1.0, 0.55))
		_ptr.draw_arc(Vector2.ZERO, 30.0, 0.0, TAU, 40, Color(0, 0, 0, 0.5), 6.0, true)
		_ptr.draw_arc(Vector2.ZERO, 30.0, 0.0, TAU, 40, UiTheme.GOLD, 3.0, true)
		_ptr.draw_set_transform(Vector2.ZERO)
	var y := 0.0 if Game.settings.reduced_motion else 5.0 * sin(Time.get_ticks_msec() * 0.006)
	p += Vector2(0, y - 12.0)
	for k: Array in [[4.0, Color(0.03, 0.03, 0.03, 0.85)], [0.0, UiTheme.GOLD_HI]]:
		var g: float = k[0]
		_ptr.draw_colored_polygon(PackedVector2Array([p + Vector2(0, g * 1.4), p + Vector2(-15 - g * 1.4, -20 - g * 0.6), p + Vector2(-6 - g, -20 - g * 0.6), p + Vector2(-6 - g, -36 - g),
			p + Vector2(6 + g, -36 - g), p + Vector2(6 + g, -20 - g * 0.6), p + Vector2(15 + g * 1.4, -20 - g * 0.6)]), k[1])
