class_name MiniMap
extends Control
## The small square map in its frame. Click or drag looks there, the right button sends the selected men, a double click opens the big map.

const EDGE := 0.112              # width of the frame as a part of the whole
signal big_wanted

var _drag := false
var _pings: Array = []     # [pos, time]
var _t := 0.0
var _frame: Texture2D
var target := Vector2.INF     # current district, pulses


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_frame = frame_of(Defs.TOWN)


static func frame_of(town: String) -> Texture2D:
	var p := "res://assets/ui/map_%s.png" % town
	return load(p if ResourceLoader.exists(p) else "res://assets/ui/map_rizhon.png")


func ping(p: Vector2) -> void:
	_pings.append([p, _t])
	if _pings.size() > 4:
		_pings.pop_front()


## Where the map itself lies inside the frame.
func field() -> Rect2:
	return MapDraw.fit(_hole())


func _hole() -> Rect2:
	return Rect2(size * EDGE, size * (1.0 - 2.0 * EDGE))


func to_world(p: Vector2) -> Vector2:
	var f := field()
	return ((p - f.position) / f.size).clamp(Vector2.ZERO, Vector2.ONE) * Defs.MAP


func _process(dt: float) -> void:
	_t += dt
	if Engine.get_process_frames() % 4 == 0 and is_visible_in_tree():
		queue_redraw()


func _gui_input(e: InputEvent) -> void:
	if Game.battle == null or not Game.battle.has_method("focus"):
		return
	if e is InputEventMouseButton:
		var m := e as InputEventMouseButton
		if m.button_index == MOUSE_BUTTON_LEFT:
			if m.pressed and m.double_click:
				_drag = false
				big_wanted.emit()
			else:
				_drag = m.pressed
				if _drag:
					Game.battle.focus(to_world(m.position))
		elif m.button_index == MOUSE_BUTTON_RIGHT and m.pressed:
			if not Game.battle.sel.is_empty():
				Game.battle.send_to(to_world(m.position))
		accept_event()
	elif e is InputEventMouseMotion and _drag:
		Game.battle.focus(to_world((e as InputEventMouseMotion).position))
		accept_event()


func _draw() -> void:
	var f := field()
	draw_rect(_hole().grow(2.0), Color(0.06, 0.055, 0.05))
	MapDraw.draw(self, f, false, _t, target)
	for q: Array in _pings.duplicate():
		var a: float = _t - float(q[1])
		if a > 3.0:
			_pings.erase(q)
			continue
		draw_arc(f.position + (q[0] as Vector2) * f.size / Defs.MAP, 4.0 + fposmod(a, 1.0) * 12.0, 0.0, TAU, 20, Color(1.0, 0.35, 0.2, 1.0 - fposmod(a, 1.0)), 2.0)
	draw_texture_rect(_frame, Rect2(Vector2.ZERO, size), false)
