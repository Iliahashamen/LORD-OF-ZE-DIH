extends Node2D
## Above the soldiers: arrows, health bars, squad pennants, floating numbers, drag box, ghost building.

var battle: Node2D
var stuck: Array = []       # {p, a, t}
var floats: Array = []      # {p, text, col, icon, t}
var _bolt: Dictionary
var _font: Font
var _pen := {}


func _ready() -> void:
	_bolt = Sprites.unit("projectile")
	_font = load("res://assets/fonts/text_bold.ttf")
	for t in 2:
		_pen[t] = Sprites.building(["flag_human", Defs.foe_flag()][t])
	Bus.fx.connect(_on_fx)


func _on_fx(kind: String, p: Vector2, d: Dictionary) -> void:
	if kind == "income" and floats.size() < 40:         # what a treasure held
		var c: Color = {"gold": Color(1, 0.84, 0.36), "food": Color(0.93, 0.72, 0.45), "wood": Color(0.80, 0.62, 0.42), "stone": Color(0.85, 0.88, 0.92)}[d.res]
		floats.append({"p": Iso.to(p) + Vector2(0, -float(d.get("up", 0.0)) + 16 * floats.size() % 3), "text": "+%d" % d.n, "col": c, "t": 0.0})
	elif kind == "stuck":
		p = Iso.to(p)
		if stuck.size() > 90:
			stuck.pop_front()
		stuck.append({"p": p, "a": (p - Iso.to(d.from)).angle(), "t": 0.0})


func _process(dt: float) -> void:
	for f: Dictionary in floats:
		f.t += dt
	for s: Dictionary in stuck:
		s.t += dt
	while not floats.is_empty() and floats[0].t > 1.6:
		floats.pop_front()
	while not stuck.is_empty() and stuck[0].t > 6.0:
		stuck.pop_front()
	queue_redraw()


func _arrow(p: Vector2, ang: float, len: float, a: float) -> void:
	var d := Vector2.from_angle(ang)
	draw_line(p - d * len, p, Color(0.27, 0.20, 0.14, a), 1.6, true)
	draw_line(p - d * len, p - d * (len - 4.0), Color(0.80, 0.78, 0.72, a), 2.6, true)


func _draw() -> void:
	var sim: Sim = battle.sim
	for s: Dictionary in stuck:
		_arrow(s.p, s.a * 0.35 + (PI / 2.0) * 0.65, 13.0, clampf((6.0 - s.t), 0.0, 1.0))
	for s: Dictionary in sim.shots:
		var k: float = clampf((s.t + battle.alpha * Defs.TICK) / s.dur, 0.0, 1.0)
		var a: Vector2 = Iso.to(s.a) - Vector2(0, s.get("h", 24.0))
		var b: Vector2 = Iso.to(s.b) - Vector2(0, 26.0 if s.bld != null else 0.0)
		var dist := a.distance_to(b)
		var arc := dist * (0.17 if s.kind != "bolt" else 0.32)
		var p: Vector2 = a.lerp(b, k) - Vector2(0, sin(k * PI) * arc)
		var v: Vector2 = (b - a) - Vector2(0, cos(k * PI) * PI * arc)
		if s.kind == "bolt":
			draw_set_transform(p, v.angle())
			var at: Array = _bolt.at[0]
			draw_texture_rect_region(_bolt.tex, Rect2(at[1] / _bolt.res, at[0].size / _bolt.res), at[0])
			draw_set_transform(Vector2.ZERO)
		elif s.kind == "bomb":
			draw_circle(p, 5.5, Color(0.05, 0.05, 0.06), true, -1.0, true)
			draw_circle(p + Vector2(-1.6, -1.8), 1.7, Color(0.42, 0.44, 0.50), true, -1.0, true)
			var w := p + Vector2(3, -6).rotated(k * 9.0)
			draw_line(p, w, Color(0.55, 0.42, 0.28), 1.6, true)
			draw_circle(w, 2.4, Color(1.0, 0.78, 0.30), true, -1.0, true)
		elif s.kind == "scrap":
			for q: Array in [[Vector2(-7, 2), 4.0, Color(0.42, 0.44, 0.47)], [Vector2(3, -4), 5.0, Color(0.34, 0.27, 0.21)], [Vector2(7, 4), 3.4, Color(0.56, 0.57, 0.60)], [Vector2(-1, 7), 3.0, Color(0.30, 0.31, 0.34)]]:
				draw_circle(p + (q[0] as Vector2).rotated(k * 7.0), q[1] + 1.0, Color(0.05, 0.05, 0.05, 0.8), true, -1.0, true)
				draw_circle(p + (q[0] as Vector2).rotated(k * 7.0), q[1], q[2], true, -1.0, true)
		else:
			_arrow(p, v.angle(), 15.0 if s.kind == "arrow" else 26.0, 1.0)
	for id: int in sim.squads:
		var s: Sim.Squad = sim.squads[id]
		if s.units.is_empty() or s.team == 1 and battle.unseen(s.units[0]):
			continue
		var on: bool = battle.sel.has(id) or battle.hover_sq == id or battle.focus_sq == id
		if s.size0 > 1:
			var u := s.units[0]
			var p := Iso.to(u.prev.lerp(u.pos, battle.alpha))
			if battle.sees(u.pos):
				var sz: Vector2 = _pen[s.team].sz * 0.62
				draw_texture_rect(_pen[s.team].tex, Rect2(p + Vector2(4, -30 - sz.y), sz), false, Color(1, 1, 1, 0.95))
		for u in s.units:
			var f := u.hp / u.max_hp
			if (on and (f < 0.995 or s.size0 == 1) or f < 0.995 and s.combat > 0.0) and battle.sees(u.pos):
				var p := Iso.to(u.prev.lerp(u.pos, battle.alpha))
				var big: float = Defs.UNITS[u.kind].get("scale", 1.0)
				_bar(p + Vector2(0, (-50.0 if big < 1.5 else -72.0) * big), 22.0 * big, f, u.team)
	for b: Sim.Bld in sim.buildings.values():
		if not battle.sees(b.pos, 160.0) or b.hp <= 0.0 or b.team == 1 and not sim.is_seen(b.pos):
			continue
		var w := Iso.half(b.kind) * 1.3
		var top := Iso.to(b.pos) + Vector2(0, -minf(150.0, Sprites.building(Defs.sprite_of(b.kind)).f.y) - 8.0)
		if b.progress < 1.0:
			_bar(top, w * 0.6, b.progress, 2)
		elif not b.paid_up.is_empty():
			_bar(top, w * 0.6, b.work, 2)
		elif b.hp < b.max_hp * 0.995 or battle.hover_b == b.id:
			_bar(top, w * 0.6, b.hp / b.max_hp, b.team)
		if not b.queue.is_empty():
			_bar(top + Vector2(0, -9), w * 0.5, b.train_t, 2)
	for id: String in Defs.PLACES:                       # what can still be found, once it has been seen
		var o: Dictionary = Defs.PLACES[id]
		if battle.sees(o.pos) and sim.is_seen(o.pos) and (not sim.found.has(id) or o.kind == "rich" and not _built_on(o)):
			_sign(Iso.to(o.pos) + Vector2(0, -78 + (0.0 if Game.settings.reduced_motion else 4.0 * sin(Time.get_ticks_msec() * 0.003 + o.pos.x))), UiTheme.place_icon(o))
	for f: Dictionary in floats:
		var p: Vector2 = f.p - Vector2(0, f.t * 26.0)
		var a := clampf((1.6 - f.t) * 2.0, 0.0, 1.0)
		draw_string_outline(_font, p - Vector2(30, 0), f.text, HORIZONTAL_ALIGNMENT_CENTER, 60, 18, 5, Color(0.05, 0.05, 0.05, a * 0.8))
		draw_string(_font, p - Vector2(30, 0), f.text, HORIZONTAL_ALIGNMENT_CENTER, 60, 18, Color(f.col, a))
	if battle.box.size != Vector2.ZERO:
		draw_rect(battle.box.abs(), Color(0.35, 0.65, 1.0, 0.13))
		draw_rect(battle.box.abs(), Color(0.55, 0.80, 1.0, 0.9), false, 1.6)
	if battle.mode == "place" and battle.place_kind == "flatten":
		pass                              # the circle on the ground says it all (marks.gd)
	elif battle.mode == "place":
		var i := Sprites.building(Defs.BUILDINGS[battle.place_kind].sprite)
		var ok: bool = battle.ghost_err == ""
		draw_texture_rect(i.tex, Rect2(Iso.to(battle.ghost_pos) - i.f, i.sz), false, Color(0.65, 1.0, 0.65, 0.72) if ok else Color(1.0, 0.45, 0.40, 0.72))
		var d: Dictionary = Defs.BUILDINGS[battle.place_kind]
		var q := Iso.plot(battle.ghost_pos, d.w, d.h)
		q.append(q[0])
		draw_polyline(q, Color(0.4, 1.0, 0.4, 0.8) if ok else Color(1.0, 0.3, 0.25, 0.8), 2.5, true)


func _built_on(o: Dictionary) -> bool:
	for b: Sim.Bld in battle.sim.buildings.values():
		if b.rich and b.pos.distance_to(o.pos) < Defs.RICH_R:
			return true
	return false


## A round sign on a short pointer.
func _sign(p: Vector2, t: Texture2D) -> void:
	draw_colored_polygon(PackedVector2Array([p + Vector2(-8, 14), p + Vector2(8, 14), p + Vector2(0, 27)]), Color(0.07, 0.06, 0.05, 0.92))
	draw_circle(p, 19.0, Color(0.07, 0.06, 0.05, 0.92), true, -1.0, true)
	draw_circle(p, 17.0, UiTheme.GOLD, false, 1.8, true)
	draw_texture_rect(t, Rect2(p - Vector2(13, 13), Vector2(26, 26)), false)


func _bar(p: Vector2, w: float, f: float, team: int) -> void:
	var q := Rect2(p.x - w * 0.5, p.y, w, 4.0)
	draw_rect(q.grow(1.0), Color(0.04, 0.04, 0.05, 0.8))
	q.size.x *= clampf(f, 0.0, 1.0)
	draw_rect(q, [Color(0.36, 0.74, 0.38) if f > 0.4 else Color(0.90, 0.66, 0.22), Color(0.82, 0.22, 0.16), Color(0.92, 0.76, 0.40)][team])
