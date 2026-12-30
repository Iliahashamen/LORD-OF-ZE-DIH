class_name MiniMap
extends Control
## Terrain picture with squads, buildings, attack pings and the camera frame. Click or drag moves the camera.

var _drag := false
var _pings: Array = []     # [pos, time]
var _t := 0.0
var target := Vector2.INF     # current district, pulses


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true


func ping(p: Vector2) -> void:
	_pings.append([p, _t])
	if _pings.size() > 4:
		_pings.pop_front()


func to_map(p: Vector2) -> Vector2:
	return p / Defs.MAP * size


func _process(dt: float) -> void:
	_t += dt
	if Engine.get_process_frames() % 4 == 0 and is_visible_in_tree():
		queue_redraw()


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		_drag = (e as InputEventMouseButton).pressed
		if _drag:
			_go((e as InputEventMouseButton).position)
		accept_event()
	elif e is InputEventMouseMotion and _drag:
		_go((e as InputEventMouseMotion).position)
		accept_event()


func _go(p: Vector2) -> void:
	if Game.battle != null and Game.battle.has_method("focus"):
		Game.battle.focus((p / size).clamp(Vector2.ZERO, Vector2.ONE) * Defs.MAP)


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.62, 0.66, 0.70))
	var b := Game.battle
	if b == null:
		return
	var tx: Variant = b.get("minimap_tex")
	if tx is Texture2D:
		draw_texture_rect(tx, Rect2(Vector2.ZERO, size), false, Color(0.86, 0.88, 0.92))
	var sim: Variant = b.get("sim")
	if sim == null:
		return
	var sc := size / Defs.MAP
	var bl: Variant = sim.get("buildings")
	if bl is Dictionary:
		for id: Variant in bl:
			var o: Object = bl[id]
			var d: Dictionary = Defs.BUILDINGS.get(o.kind, {})
			var s := (Vector2(float(d.get("w", 90)), float(d.get("h", 60))) * sc).max(Vector2(5, 4))
			var r := Rect2(o.pos * sc - s * 0.5, s)
			draw_rect(r.grow(1.0), Color(0.04, 0.04, 0.05, 0.9))
			draw_rect(r, Color(0.36, 0.60, 0.95) if o.team == 0 else Color(0.86, 0.30, 0.22))
	var us: Variant = sim.get("units")
	if us != null:
		for u: Variant in (us.values() if us is Dictionary else us):
			if u == null:
				continue
			var p: Vector2 = u.pos * sc
			draw_rect(Rect2(p - Vector2(1.5, 1.5), Vector2(3, 3)), Color(0.55, 0.80, 1.0) if u.team == 0 else Color(1.0, 0.36, 0.26))
	if target != Vector2.INF:
		var k := 0.4 if Game.settings.reduced_motion else fposmod(_t * 0.7, 1.0)
		draw_arc(target * sc, 7.0 + k * 9.0, 0.0, TAU, 24, Color(0.05, 0.04, 0.02, 0.8 * (1.0 - k)), 4.0)
		draw_arc(target * sc, 7.0 + k * 9.0, 0.0, TAU, 24, Color(1.0, 0.82, 0.36, 1.0 - k * 0.7), 2.0)
	for q: Array in _pings.duplicate():
		var a: float = _t - float(q[1])
		if a > 3.0:
			_pings.erase(q)
			continue
		draw_arc((q[0] as Vector2) * sc, 4.0 + fposmod(a, 1.0) * 12.0, 0.0, TAU, 20, Color(1.0, 0.35, 0.2, 1.0 - fposmod(a, 1.0)), 2.0)
	if b.has_method("view_rect"):
		var v: Rect2 = b.view_rect()
		var w := Rect2(v.position * sc, v.size * sc)
		draw_rect(w.grow(1.0), Color(0, 0, 0, 0.6), false, 1.0)
		draw_rect(w, Color(1.0, 0.95, 0.8), false, 1.5)
