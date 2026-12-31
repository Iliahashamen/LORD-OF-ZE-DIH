class_name SquadCards
extends Control
## Scrollable strip of squad cards in two rows. Click selects, double click focuses, reserves can be dragged onto the field.

const CARD := Vector2(50, 64)
const GAP := 4.0

var hud: Node
var items: Array = []        # [{id, kind, n, n0, hp, rank, res, sel, group}]
var dragging := -1
var _scroll := 0.0
var _press_at := Vector2.INF
var _press_id := -1
var _scrolling := false
var _hover := -1
var _last_click := 0
var _last_id := -1
var _t := 0.0


func _init() -> void:
	clip_contents = true
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_exited.connect(func() -> void:
		_hover = -1
		hud.card_tip({})
		queue_redraw())


func rows() -> int:
	return maxi(1, int((size.y + GAP) / (CARD.y + GAP)))


func _max_scroll() -> float:
	return maxf(0.0, ceilf(items.size() / float(rows())) * (CARD.x + GAP) - GAP - size.x)


func set_items(a: Array) -> void:
	if a.hash() == items.hash():
		return
	items = a
	_scroll = clampf(_scroll, 0.0, _max_scroll())
	queue_redraw()


func _process(dt: float) -> void:
	_t += dt
	for i: Dictionary in items:
		if i.res:
			queue_redraw()
			return


func card_rect(i: int) -> Rect2:
	var rw := rows()
	return Rect2(Vector2((i / rw) * (CARD.x + GAP) - _scroll, (i % rw) * (CARD.y + GAP)), CARD)


func at(p: Vector2) -> int:
	for i in items.size():
		if card_rect(i).has_point(p):
			return i
	return -1


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton:
		var m := e as InputEventMouseButton
		if m.pressed and (m.button_index == MOUSE_BUTTON_WHEEL_DOWN or m.button_index == MOUSE_BUTTON_WHEEL_UP):
			_scroll = clampf(_scroll + (54.0 if m.button_index == MOUSE_BUTTON_WHEEL_DOWN else -54.0), 0.0, _max_scroll())
			queue_redraw()
			accept_event()
		elif m.button_index == MOUSE_BUTTON_LEFT:
			accept_event()
			if m.pressed:
				_press_at = m.position
				_press_id = at(m.position)
				_scrolling = false
			else:
				_release(m)
	elif e is InputEventMouseMotion:
		var h := at((e as InputEventMouseMotion).position)
		if h != _hover:
			_hover = h
			queue_redraw()
			hud.card_tip(items[h] if h >= 0 else {})
		if _press_at != Vector2.INF:
			var mv := (e as InputEventMouseMotion).position - _press_at
			if dragging < 0 and not _scrolling and mv.length() > 9.0:
				if _press_id >= 0 and _press_id < items.size() and items[_press_id].res and (mv.y < -absf(mv.x) * 0.6 or _max_scroll() <= 0.0):
					dragging = items[_press_id].id
					UiTheme.sfx("select")
				else:
					_scrolling = true
			if _scrolling:
				_scroll = clampf(_scroll - (e as InputEventMouseMotion).relative.x, 0.0, _max_scroll())
				queue_redraw()
			hud.drag_moved()


func _release(m: InputEventMouseButton) -> void:
	var i := _press_id
	var was := dragging
	dragging = -1
	_press_at = Vector2.INF
	_press_id = -1
	queue_redraw()
	if was >= 0:
		hud.drop_card(was)
		return
	if _scrolling or i < 0 or i >= items.size() or at(m.position) != i:
		return
	var id: int = items[i].id
	var now := Time.get_ticks_msec()
	hud.card_clicked(id, now - _last_click < 380 and _last_id == id, m.shift_pressed)
	_last_click = now
	_last_id = id


func _draw() -> void:
	var ci := get_canvas_item()
	var f := UiTheme.font_bold()
	for i in items.size():
		var r := card_rect(i)
		if r.end.x < 0.0 or r.position.x > size.x:
			continue
		var d: Dictionary = items[i]
		var t := UiTheme.unit_tex(d.kind, 44.0 / 51.0)
		var face := r.grow(-3.0)
		draw_rect(r.grow(-1.0), Color(0.09, 0.11, 0.14))
		draw_rect(Rect2(face.position, Vector2(face.size.x, face.size.y * 0.5)), Color(0.16, 0.20, 0.26, 0.8))
		var img := Rect2(face.position, Vector2(face.size.x, face.size.y - 7.0))
		var portrait := UiTheme.has_portrait(d.kind)
		draw_texture_rect(t, CmdButton.fit_rect(t, img if portrait else img.grow(-6.0)), false, Color.WHITE if d.hp > 0.0 else Color(0.4, 0.4, 0.45))
		var bar := Rect2(face.position.x, face.end.y - 7.0, face.size.x, 7.0)
		draw_rect(bar, Color(0.05, 0.05, 0.05))
		var hc := UiTheme.GOOD if d.hp > 0.55 else (UiTheme.WARN if d.hp > 0.28 else UiTheme.BAD)
		draw_texture_rect(UiTheme.tex("bar"), Rect2(bar.position + Vector2(1, 1), Vector2((bar.size.x - 2.0) * clampf(d.hp, 0.0, 1.0), 5.0)), false, hc)
		var lit := Color(1.9, 1.5, 0.8) if d.sel else (Color(1.35, 1.35, 1.3) if i == _hover else Color.WHITE)
		StoneBox.nine(ci, UiTheme.tex("frame_card"), r, 14.0, 0.5, lit)
		if d.get("lone", false):
			draw_texture_rect(UiTheme.icon("scout"), Rect2(r.position + Vector2(3, 4), Vector2(20, 20)), false)
		if d.n0 > 1:
			var s := str(d.n)
			var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
			var p := Vector2(r.end.x - w - 6.0, r.end.y - 12.0)
			draw_string_outline(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, 5, UiTheme.OUTLINE)
			draw_string(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, UiTheme.TEXT)
		for k in int(d.rank):
			draw_texture_rect(UiTheme.icon("star"), Rect2(r.position + Vector2(5.0 + k * 10.0, 5.0), Vector2(11, 11)), false)
		if int(d.group) > 0:
			var gp := Vector2(r.end.x - 14.0, r.position.y + 17.0)
			draw_string_outline(f, gp, str(d.group), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, 5, UiTheme.OUTLINE)
			draw_string(f, gp, str(d.group), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, UiTheme.GOLD)
		if d.res:
			var a := 0.75 if Game.settings.reduced_motion else 0.62 + 0.38 * sin(_t * 4.0)
			StoneBox.nine(ci, UiTheme.tex("glow"), r.grow(1.0), 36.0, 0.36, Color(1, 1, 1, a))
	var ms := _max_scroll()
	if ms > 0.0:
		for side in 2:
			if side == 0 and _scroll > 2.0 or side == 1 and _scroll < ms - 2.0:
				var x := 0.0 if side == 0 else size.x
				var q := -1.0 if side == 1 else 1.0
				var cy := size.y * 0.5
				draw_colored_polygon(PackedVector2Array([Vector2(x + q * 3.0, cy), Vector2(x + q * 13.0, cy - 12.0), Vector2(x + q * 13.0, cy + 12.0)]), Color(0.03, 0.03, 0.03, 0.85))
				draw_colored_polygon(PackedVector2Array([Vector2(x + q * 5.0, cy), Vector2(x + q * 11.5, cy - 8.0), Vector2(x + q * 11.5, cy + 8.0)]), UiTheme.GOLD)
