extends Node2D
## Flat marks under the soldiers: selection rings, order markers, capture circles, placement range.

var battle: Node2D
var _ring: Texture2D
var _ring_fat: Texture2D


func _ready() -> void:
	_ring = _make_ring(0.86, 0.075)
	_ring_fat = _make_ring(0.93, 0.028)


static func _make_ring(r: float, w: float) -> Texture2D:
	var img := Image.create(128, 128, true, Image.FORMAT_RGBA8)
	for y in 128:
		for x in 128:
			var d := Vector2(x - 63.5, y - 63.5).length() / 63.5
			var a := 1.0 - smoothstep(w * 0.5, w, absf(d - r))
			img.set_pixel(x, y, Color(1, 1, 1, maxf(a, 0.16 if d < r else 0.0)))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


func ring(p: Vector2, r: float, c: Color, fat := false) -> void:
	draw_texture_rect(_ring_fat if fat else _ring, Rect2(p.x - r, p.y - r, r * 2.0, r * 2.0), false, c)


func _draw() -> void:
	var sim: Sim = battle.sim
	for u in sim.units:
		if not battle.sees(u.pos) or battle.unseen(u):
			continue
		var p := u.prev.lerp(u.pos, battle.alpha)
		if u.team == 0 and battle.sel.has(u.sq.id):
			ring(p, u.r + 7.0, Color(0.35, 0.68, 1.0, 0.95))
		elif u.team == 1 and (battle.hover_sq == u.sq.id or battle.focus_sq == u.sq.id):
			ring(p, u.r + 7.0, Color(1.0, 0.25, 0.18, 0.95))
		elif u.team == 0:
			ring(p, u.r + 3.0, Color(0.30, 0.55, 0.95, 0.42))
		else:
			ring(p, u.r + 3.0, Color(0.90, 0.16, 0.08, 0.42))
	for id: int in [battle.sel_building, battle.hover_b]:
		var b: Sim.Bld = sim.buildings.get(id)
		if b != null:
			ring(b.pos, (Defs.BUILDINGS[b.kind].w + Defs.BUILDINGS[b.kind].h) * 0.36, Color(0.35, 0.68, 1.0, 0.9) if b.team == 0 else Color(1.0, 0.25, 0.18, 0.9), true)
	for m: Dictionary in battle.markers:
		_target(m)
	var d := sim.current_district()
	if d != "" and d != "townhall" and sim.district_seen(d) and sim.state == "play":
		var def: Dictionary = Defs.DISTRICTS[d]
		var c := Color(0.95, 0.80, 0.42, 0.5) if sim.stage[d] == 0 else Color(0.35, 0.68, 1.0, 0.6)
		ring(def.pos, def.capture_r + 60.0, c, true)
		var part: float = sim.capture_t / 6.0 if sim.stage[d] == 0 else 1.0 - sim.hold_left / def.hold
		if part > 0.0:
			var r: float = def.capture_r + 44.0
			var pts := PackedVector2Array()
			for i in int(48 * part) + 2:
				var a := -PI / 2.0 + TAU * part * float(i) / (int(48 * part) + 1)
				pts.append(def.pos + Vector2(cos(a) * r, sin(a) * r))
			draw_polyline(pts, Color(0.45, 0.72, 1.0, 0.9), 5.0, true)
	if battle.mode == "place" and battle.place_kind == "flatten":
		var good: bool = battle.ghost_err == ""
		var tone := Color(0.45, 1.0, 0.45) if good else Color(1.0, 0.35, 0.28)
		draw_circle(battle.ghost_pos, Defs.FLAT.r, Color(tone, 0.16))
		ring(battle.ghost_pos, Defs.FLAT.r, Color(tone, 0.9), true)
		for it: Array in sim.decor:                       # everything that will go
			if (it[1] as Vector2).distance_to(battle.ghost_pos) < Defs.FLAT.r:
				ring(it[1], 20.0, Color(1.0, 0.84, 0.35, 0.9), true)
	elif battle.mode == "place":
		var need: String = Defs.BUILDINGS[battle.place_kind].get("works", "")
		for id: String in Defs.PLACES:                    # rich ground for this very building
			var o: Dictionary = Defs.PLACES[id]
			if need != "" and o.get("res", "") == need and sim.found.has(id):
				ring(o.pos, Defs.RICH_R, Color(1.0, 0.84, 0.35, 0.9), true)
		for b: Sim.Bld in sim.buildings.values():
			if b.team == 0:
				draw_rect(b.rect(8.0), Color(0.9, 0.4, 0.3, 0.14))
		for b: Sim.Bld in sim.buildings.values():          # too close to the enemy
			if b.team == 1 and sim.is_seen(b.pos) and battle.sees(b.pos, 600.0):
				draw_circle(b.pos, Defs.FOE_NEAR, Color(0.95, 0.20, 0.12, 0.10))
				draw_arc(b.pos, Defs.FOE_NEAR, 0.0, TAU, 72, Color(0.95, 0.25, 0.15, 0.30), 3.0, true)
		var kd: Dictionary = Defs.BUILDINGS[battle.place_kind]
		if kd.radius > 0:
			ring(battle.ghost_pos, kd.radius, Color(1.0, 0.86, 0.45, 0.55), true)


## Where the men were sent: a bright disc, waves that run together on the point and four arrows that point at it.
func _target(m: Dictionary) -> void:
	var t: float = m.t
	var k := clampf((battle.MARK - t) / 0.45, 0.0, 1.0)
	var c: Color = m.col
	draw_circle(m.pos, 46.0, Color(c, 0.26 * k))
	ring(m.pos, 52.0, Color(0.02, 0.04, 0.08, 0.55 * k), true)
	ring(m.pos, 50.0, Color(c.lightened(0.25), k))
	var wave := 0.0 if Game.settings.reduced_motion else fmod(t * 1.6, 1.0)
	ring(m.pos, lerpf(92.0, 46.0, wave), Color(c.lightened(0.35), k * wave), true)
	for i in 4:
		var d := Vector2.from_angle(PI * 0.25 + i * PI * 0.5)
		var n := d.orthogonal()
		var at: Vector2 = m.pos + d * (34.0 + 12.0 * (1.0 - wave))
		draw_colored_polygon(PackedVector2Array([at - d * 21.0, at + n * 12.0, at - n * 12.0]), Color(1, 1, 1, 0.92 * k))
	draw_circle(m.pos, 6.0, Color(1, 1, 1, k))
