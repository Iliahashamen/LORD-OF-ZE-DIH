class_name CmdButton
extends BaseButton
## Square command button: icon in a carved slot with lock, cooldown, count, hot key and progress overlays.
## The HUD feeds it a spec each refresh: {id, tex, key, block, count, cd, progress, active, act, tip, glow}

signal tip_wanted(b: CmdButton, on: bool)

var spec: Dictionary = {}
var _hover := false
var _down := false
var _sig := ""


func _init() -> void:
	custom_minimum_size = Vector2(60, 60)
	focus_mode = Control.FOCUS_NONE
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	mouse_entered.connect(func() -> void:
		_hover = true
		queue_redraw()
		if not spec.is_empty():
			UiTheme.sfx("hover")
			tip_wanted.emit(self, true))
	mouse_exited.connect(func() -> void:
		_hover = false
		queue_redraw()
		tip_wanted.emit(self, false))
	button_down.connect(func() -> void:
		_down = true
		queue_redraw())
	button_up.connect(func() -> void:
		_down = false
		queue_redraw())
	pressed.connect(_press)


func put(s: Dictionary) -> void:
	spec = s
	mouse_filter = Control.MOUSE_FILTER_PASS if s.is_empty() else Control.MOUSE_FILTER_STOP
	disabled = s.is_empty()
	var g := "%s|%s|%s|%d|%d|%s|%s|%s" % [s.get("id", ""), s.get("block", ""), s.get("count", ""), int(float(s.get("cd", 0.0)) * 60.0),
		int(float(s.get("progress", 0.0)) * 60.0), s.get("active", false), s.get("glow", false), s.get("fresh", false)]
	g += str(s.get("price", "")) + str(s.get("cap", ""))
	if g != _sig:
		_sig = g
		queue_redraw()
	if _hover and not get_global_rect().has_point(get_global_mouse_position()):
		_hover = false
		queue_redraw()
	if _hover and not s.is_empty():
		tip_wanted.emit(self, true)


func _press() -> void:
	if spec.is_empty():
		return
	var block := str(spec.get("block", ""))
	if block != "":
		UiTheme.sfx("error")
		Bus.toast.emit(block, [], "warn")
		return
	UiTheme.sfx("click")
	var act: Callable = spec.get("act", Callable())
	if act.is_valid():
		act.call()


func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	var ci := get_canvas_item()
	if spec.is_empty():
		StoneBox.nine(ci, UiTheme.tex("slot"), r.grow(-1.0), 16.0, 0.5, Color(1, 1, 1, 0.42))
		return
	var block := str(spec.get("block", ""))
	var on: bool = spec.get("active", false)
	var plate := "btn_down" if _down else ("btn_gold" if on else ("btn_hover" if _hover and block == "" else ("btn_off" if block != "" else "btn")))
	StoneBox.nine(ci, UiTheme.tex(plate), r, 30.0, 0.5, Color.WHITE)
	var t: Texture2D = spec.get("tex")
	var ir := r.grow(-7.0)
	if _down:
		ir.position.y += 1.0
	if t != null:
		var dim := Color.WHITE if block == "" else Color(0.46, 0.47, 0.50, 0.95)
		if spec.get("photo", false):
			ir = r.grow(-5.0)
			draw_rect(ir, Color(0.10, 0.12, 0.15))
		elif spec.get("bright", false):              # a building on snow, as it will stand on the map
			draw_rect(r.grow(-6.0), Color(0.62, 0.68, 0.76) if block == "" else Color(0.30, 0.33, 0.37))
			ir = r.grow(-3.0)
		draw_texture_rect(t, fit_rect(t, ir), false, dim)
	var cd := clampf(float(spec.get("cd", 0.0)), 0.0, 1.0)
	if cd > 0.0:
		_pie(r.get_center(), size.x * 0.72, cd, r.grow(-5.0))
	var pr := float(spec.get("progress", 0.0))
	if pr > 0.0:
		var br := Rect2(6, size.y - 12, size.x - 12, 6)
		draw_rect(br.grow(1.0), Color(0.03, 0.03, 0.03, 0.9))
		draw_texture_rect(UiTheme.tex("bar"), Rect2(br.position, Vector2(br.size.x * clampf(pr, 0.0, 1.0), br.size.y)), false, UiTheme.GOLD)
	if block.begins_with("err_locked"):
		var l := size.x * 0.40
		draw_texture_rect(UiTheme.icon("lock"), Rect2(size - Vector2(l + 5, l + 5), Vector2(l, l)), false)
	var key := str(spec.get("key", ""))
	if key != "":
		_txt(key, Vector2(8, 19), 13, UiTheme.GOLD if block == "" else UiTheme.GOLD_DIM)
	var cnt := str(spec.get("count", ""))
	if cnt != "":
		var w := UiTheme.font_bold().get_string_size(cnt, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
		_txt(cnt, Vector2(size.x - w - 8, size.y - (16 if pr > 0.0 else 9)), 17, UiTheme.GOLD_HI)
	if spec.get("fresh", false):
		var s := tr("tag_new")
		var fw := UiTheme.font_bold().get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
		var b := Rect2(size.x - fw - 9.0, 2.0, fw + 8.0, 15.0)
		draw_rect(b.grow(1.0), Color(0.05, 0.03, 0.02))
		draw_rect(b, Color(0.72, 0.16, 0.10))
		draw_string(UiTheme.font_bold(), Vector2(b.position.x + 4.0, 14.0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, UiTheme.GOLD_HI)
	_price()
	if spec.get("glow", false):
		StoneBox.nine(ci, UiTheme.tex("glow"), r.grow(5.0), 36.0, 0.5, Color.WHITE)


## Under the button of the ring. price: [[icon, text, colour] ...], or cap: a word, cap_col: its colour.
func _price() -> void:
	var f := UiTheme.font_bold()
	var rows: Array = []
	var cap := str(spec.get("cap", ""))
	if cap != "":
		rows = [[["", cap, spec.get("cap_col", UiTheme.TEXT)]]]
	elif spec.has("price"):
		var p: Array = spec.price
		rows = [p] if p.size() < 3 else [p.slice(0, 2), p.slice(2)]
	var y := size.y - 1.0
	for row: Array in rows:
		var w := 0.0
		for c: Array in row:
			w += f.get_string_size(c[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x + (15.0 if c[0] != "" else 0.0) + 4.0
		w -= 4.0
		var x := (size.x - w) * 0.5
		var box := Rect2(x - 5.0, y, w + 10.0, 17.0)
		draw_rect(box.grow(1.0), Color(0.40, 0.31, 0.17, 0.9))
		draw_rect(box, Color(0.05, 0.05, 0.06, 0.94))
		for c: Array in row:
			if c[0] != "":
				draw_texture_rect(UiTheme.icon(c[0]), Rect2(x, y + 1.0, 15.0, 15.0), false)
				x += 15.0
			draw_string(f, Vector2(x, y + 13.0), c[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, c[2])
			x += f.get_string_size(c[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x + 4.0
		y += 18.0


static func fit_rect(t: Texture2D, r: Rect2) -> Rect2:
	var ts := t.get_size()
	var s := minf(r.size.x / ts.x, r.size.y / ts.y)
	return Rect2(r.get_center() - ts * s * 0.5, ts * s)


func _txt(s: String, p: Vector2, fs: int, c: Color) -> void:
	var f := UiTheme.font_bold()
	draw_string_outline(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 5, UiTheme.OUTLINE)
	draw_string(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, c)


## Clock-style cooldown shade, clipped to the button face.
func _pie(c: Vector2, _rad: float, frac: float, face: Rect2) -> void:
	var pts := PackedVector2Array([c])
	var h := face.size * 0.5
	var n := 40
	for i in n + 1:
		var a := -PI * 0.5 + TAU * (1.0 - frac) + TAU * frac * i / n
		var d := Vector2(cos(a), sin(a))
		pts.append(c + d * minf(h.x / maxf(absf(d.x), 0.001), h.y / maxf(absf(d.y), 0.001)))
	draw_colored_polygon(pts, Color(0.01, 0.02, 0.04, 0.66))
