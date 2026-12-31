class_name RingMenu
extends Control
## What the clicked builder or building can do, in an arc around it, and a small plate with its name below.
## More than fit are turned through with the arrows at the ends or the mouse wheel.
## The HUD feeds it ten times a second; it follows the thing on the field every frame.

const B := 66.0                  # button
const PILL := 18.0               # a line of the price under it
const FULL := 8                  # so many need no turning
const SHOWN := 7
const SPAN := 250.0              # degrees of the arc

var hud: Hud
var key := ""
var items: Array = []
var plate: Dictionary = {}
var _btns: Array[CmdButton] = []
var _turn: Array[FitButton] = []
var _x: CmdButton                # beside the plate: call the last recruit off. Not in the arc, or the pictures would move under the pointer
var _off := 0
var _slide := 0.0
var _grow := 0.0
var _box := Rect2()              # the thing in world px
var _c := Vector2.ZERO           # middle of the arc, interface px
var _plate_r := Rect2()
var _held := false


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false


func _ready() -> void:
	for i in FULL + 1:
		var b := CmdButton.new()
		b.size = Vector2(B, B) if i < FULL else Vector2(46, 46)
		b.pivot_offset = b.size * 0.5
		b.tip_wanted.connect(func(q: CmdButton, on: bool) -> void:
			if on:
				hud._tip_for(q, func() -> Dictionary: return q.spec.get("tip", {}))
			else:
				hud._tip_off(q))
		add_child(b)
		if i < FULL:
			_btns.append(b)
		else:
			_x = b
	for d: int in [-1, 1]:
		var t := UiTheme.button("", func() -> void: turn(d), 20, Vector2(40, 40))
		t.icon = UiTheme.small_icon("play", 20)
		t.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		t.focus_mode = Control.FOCUS_NONE
		UiDialog._thin(t)
		t.pivot_offset = Vector2(20, 20)
		t.size = Vector2(40, 40)
		add_child(t)
		_turn.append(t)


## k: which thing this is. A new one opens on its first page, or where the tutorial points.
func put(k: String, box: Rect2, list: Array, about: Dictionary) -> void:
	if k != key:
		key = k
		_off = 0
		_slide = 0.0
		_grow = 0.0 if not Game.settings.reduced_motion else 1.0
		_held = false
		for i in list.size():
			if list[i].get("glow", false) and list.size() > FULL and i >= SHOWN:
				_off = i - SHOWN + 1
				break
	_box = box
	items = list
	plate = about
	visible = k != ""
	if visible:
		_fill()
		_place()


func _fill() -> void:
	var n := items.size()
	var m := n if n <= FULL else SHOWN
	for i in FULL:
		var b := _btns[i]
		b.visible = i < m
		b.put(items[(i + _off) % n] if i < m else {})
	for t in _turn:
		t.visible = n > FULL
	_x.visible = plate.has("off")
	_x.put(plate.get("off", {}))


## One step along the arc: the first picture goes round to the end.
func turn(d: int) -> void:
	if items.size() <= FULL:
		return
	_off = posmod(_off + d, items.size())
	_slide = float(d) if not Game.settings.reduced_motion else 0.0
	hud._hide_tip()
	_fill()
	_place()


func _process(dt: float) -> void:
	if not visible or Game.battle == null:
		return
	_grow = minf(1.0, _grow + dt * 7.0)
	_slide = move_toward(_slide, 0.0, dt * 7.0)
	_place()


func _place() -> void:
	var s: float = hud.root.scale.x
	var xf: Transform2D = Game.battle.get_canvas_transform()
	var r := Rect2(xf * _box.position / s, _box.size * xf.get_scale() / s)
	var seen := Rect2(Vector2.ZERO, hud.root.size).grow(60.0).has_point(r.get_center())
	modulate.a = 1.0 if seen else 0.0
	var n := mini(items.size(), FULL if items.size() <= FULL else SHOWN)
	var slots := n if items.size() <= FULL else n + 2
	var step := deg_to_rad(minf(37.0, SPAN / maxf(1.0, slots - 1)))
	var need := (B + 2.0 * PILL + 1.0) / (2.0 * sin(step * 0.5)) if slots > 1 else 0.0
	var rad := clampf(maxf(need, r.size.length() * 0.42 + 40.0), 118.0, 186.0)
	# a walking builder must not carry the buttons away from under the pointer
	var want := r.get_center()
	var m := hud.root.get_local_mouse_position()
	var near := n > 0 and not hud._touch() and m.distance_to(_c) < rad + 50.0 and m.distance_to(_c) > rad - 50.0
	if _grow >= 1.0 and near and want.distance_to(_c) < 90.0 and plate.get("walks", false):
		want = _c
	var u := hud.root.size
	if n > 0:
		var low := hud.low() + B * 0.5 + 2.0 * PILL
		var side := rad * sin(minf(PI * 0.5, step * (slots - 1) * 0.5)) + B * 0.5 + 8.0
		want.x = clampf(want.x, hud._ins.x + side, u.x - hud._ins.z - side)
		var card := hud._tut.get_rect() if hud._tut.visible else Rect2()        # do not cover the teacher
		if card.has_area() and want.y - rad - B * 0.5 < card.end.y:
			want.x = maxf(want.x, card.end.x + side)
		var below := maxf(0.0, -rad * cos(step * (slots - 1) * 0.5))
		want.y = clampf(want.y, Hud.TOP + rad + B * 0.5 + 6.0, u.y - low - below)
	_c = want
	var a0 := -PI * 0.5 - step * (slots - 1) * 0.5
	var k := 1.0 - pow(1.0 - _grow, 3.0)
	for i in n:
		var a := a0 + step * (i + (1 if slots > n else 0) + _slide)
		var b := _btns[i]
		b.position = (_c + Vector2.from_angle(a) * rad * k - b.size * 0.5).round()
		b.modulate.a = k * (1.0 if absf(_slide) < 0.01 else 0.8)
	for i in 2:
		var a := a0 + (0.0 if i == 0 else step * (slots - 1))
		_turn[i].position = (_c + Vector2.from_angle(a) * rad * k - Vector2(20, 20)).round()
		_turn[i].rotation = a - PI * 0.5 if i == 0 else a + PI * 0.5
	_plate_at(r)
	queue_redraw()


func _plate_at(r: Rect2) -> void:
	var u := hud.root.size
	var f := UiTheme.font_bold()
	var w := maxf(UiTheme.font_display().get_string_size(str(plate.get("title", "")), HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x, f.get_string_size(str(plate.get("sub", "")), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x)
	var cw := 0.0
	for c: Array in plate.get("chips", []):
		cw += 22.0 + f.get_string_size(str(c[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + 10.0
	w = maxf(maxf(w, cw - 10.0), 96.0) + 26.0
	var h := 48.0 + (22.0 if cw > 0.0 else 0.0) + (9.0 if plate.has("bar") else 0.0)
	var p := Vector2(_c.x - w * 0.5, maxf(r.end.y, _c.y + 30.0) + 6.0)
	p.x = clampf(p.x, 4.0, u.x - w - 4.0)
	p.y = minf(p.y, u.y - hud.low() - h - 2.0)
	_plate_r = Rect2(p.round(), Vector2(w, h))
	_x.position = _plate_r.position + Vector2(w + 4.0, (h - 46.0) * 0.5).round()


func _draw() -> void:
	if plate.is_empty():
		return
	draw_style_box(UiTheme.tip_box(6.0), _plate_r)
	var x := _plate_r.position.x
	var w := _plate_r.size.x
	var y := _plate_r.position.y + 21.0
	_mid(UiTheme.font_display(), str(plate.title), x, y, w, 18, plate.get("col", UiTheme.GOLD_HI))
	_mid(UiTheme.font_bold(), str(plate.sub), x, y + 18.0, w, 14, plate.get("sub_col", UiTheme.TEXT))
	y += 25.0
	if plate.has("bar"):
		var q := Rect2(x + 13.0, y, w - 26.0, 6.0)
		draw_rect(q.grow(1.0), Color(0.03, 0.03, 0.03, 0.9))
		draw_rect(Rect2(q.position, Vector2(q.size.x * clampf(plate.bar, 0.0, 1.0), 6.0)), plate.get("bar_col", UiTheme.GOLD))
		y += 9.0
	var chips: Array = plate.get("chips", [])
	var f := UiTheme.font_bold()
	var cw := -10.0
	for c: Array in chips:
		cw += 32.0 + f.get_string_size(str(c[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
	var cx := x + (w - cw) * 0.5
	for c: Array in chips:
		draw_texture_rect(UiTheme.icon(c[0]), Rect2(cx, y, 20, 20), false)
		draw_string(f, Vector2(cx + 22.0, y + 15.0), str(c[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, UiTheme.TEXT)
		cx += 32.0 + f.get_string_size(str(c[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x


func _mid(f: Font, s: String, x: float, y: float, w: float, fs: int, c: Color) -> void:
	draw_string_outline(f, Vector2(x, y), s, HORIZONTAL_ALIGNMENT_CENTER, w, fs, 4, UiTheme.OUTLINE)
	draw_string(f, Vector2(x, y), s, HORIZONTAL_ALIGNMENT_CENTER, w, fs, c)


## Clicks on the buttons, their prices and the plate belong to the ring.
func covers(p: Vector2) -> bool:
	if not visible or modulate.a < 0.5:
		return false
	var q := hud.root.get_local_mouse_position() if p == Vector2.INF else p / hud.root.scale.x
	if _plate_r.has_point(q) and not items.is_empty():
		return true
	for c: Control in _btns + _turn + [_x]:
		if c.visible and Rect2(c.position, c.size + Vector2(0, PILL)).grow(3.0).has_point(q):
			return true
	return false


## The wheel over the arc turns it instead of zooming.
func wheel(p: Vector2, d: int) -> bool:
	if items.size() <= FULL or not visible or absf((p / hud.root.scale.x).distance_to(_c)) > 230.0:
		return false
	turn(d)
	return true
