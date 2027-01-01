class_name NextArrow
extends Control
## Gold arrow at the edge of the screen toward the current district, once it has been found. A click moves the camera there.

const R := 24.0
var _name := ""
var _dir := Vector2.UP
var _hover := false


func _init() -> void:
	size = Vector2(R, R) * 2.0
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	visible = false
	mouse_entered.connect(func() -> void: _hover = true)
	mouse_exited.connect(func() -> void: _hover = false)


## Where to go next in world px, or INF while the player still has to build up.
static func target(sim: Object) -> Vector2:
	if sim == null or sim.state != "play" or sim.objective()[0] in ["obj_build", "obj_school", "obj_army", "obj_find"]:
		return Vector2.INF
	var d: String = sim.goal_district()
	if not sim.district_seen(d):
		return Vector2.INF
	if d == "townhall":
		return Defs.GATE_POS if sim.gate_hp > 0.0 else Defs.HALL_POS
	return Defs.DISTRICTS[d].pos if d != "" else Vector2.INF


## free: the part of the interface with nothing on it, in interface units.  s: interface scale.
func aim(b: Node, free: Rect2, s: float, name_key: String) -> void:
	var t := target(b.sim)
	var on: bool = t != Vector2.INF and not b.cam.free_rect().grow(-30.0).has_point(Iso.to(t))
	visible = on
	if not on:
		return
	var p: Vector2 = b.to_screen(t) / s
	var c := free.get_center()
	var v := p - c
	var h := free.size * 0.5 - Vector2(R, R)
	var k := minf(h.x / maxf(absf(v.x), 0.01), h.y / maxf(absf(v.y), 0.01))
	position = (c + v * minf(k, 1.0) - Vector2(R, R)).round()
	_dir = v.normalized()
	_name = name_key


func at_top(free: Rect2) -> bool:
	return visible and position.y < free.position.y + 30.0


func _process(_dt: float) -> void:
	if visible:
		queue_redraw()


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		UiTheme.sfx("click")
		var t := target(Game.battle.sim)
		if t != Vector2.INF:
			Game.battle.focus(t)
		accept_event()


func _draw() -> void:
	var beat := 0.0 if Game.settings.reduced_motion else 3.0 * sin(Time.get_ticks_msec() * 0.004)
	var c := size * 0.5 + _dir * beat
	var n := _dir.orthogonal()
	var pts := PackedVector2Array([c + _dir * 18.0, c + n * 14.0 - _dir * 10.0, c - _dir * 4.0, c - n * 14.0 - _dir * 10.0])
	var big := PackedVector2Array([c + _dir * 23.0, c + n * 19.0 - _dir * 15.0, c - _dir * 7.0, c - n * 19.0 - _dir * 15.0])
	draw_colored_polygon(big, Color(0.03, 0.03, 0.03, 0.8))
	draw_colored_polygon(pts, UiTheme.GOLD_HI if _hover else UiTheme.GOLD)
	var f := UiTheme.font_bold()
	var s := UiTheme.t(_name)
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
	var q := size * 0.5 + Vector2(-w * 0.5, 5.0) - _dir * Vector2(w * 0.5 + 26.0, 32.0)
	draw_string_outline(f, q, s, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, 6, UiTheme.OUTLINE)
	draw_string(f, q, s, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, UiTheme.GOLD_HI)
