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
	draw_texture_rect(_ring_fat if fat else _ring, Rect2(p.x - r, p.y - r * 0.62, r * 2.0, r * 1.24), false, c)


func _draw() -> void:
	var sim: Sim = battle.sim
	var view: Rect2 = battle.cam.rect().grow(80.0)
	for u in sim.units:
		if not view.has_point(u.pos) or battle.unseen(u):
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
			ring(b.pos + Vector2(0, 6), Defs.BUILDINGS[b.kind].w * 0.62, Color(0.35, 0.68, 1.0, 0.9) if b.team == 0 else Color(1.0, 0.25, 0.18, 0.9), true)
	for m: Dictionary in battle.markers:
		var k: float = 1.0 - m.t / 0.6
		ring(m.pos, 10.0 + 18.0 * (1.0 - k), Color(m.col, k))
	var d := sim.current_district()
	if d != "" and d != "townhall" and sim.state == "play":
		var def: Dictionary = Defs.DISTRICTS[d]
		var c := Color(0.95, 0.80, 0.42, 0.5) if sim.stage[d] == 0 else Color(0.35, 0.68, 1.0, 0.6)
		ring(def.pos, def.capture_r + 60.0, c, true)
		var part: float = sim.capture_t / 6.0 if sim.stage[d] == 0 else 1.0 - sim.hold_left / def.hold
		if part > 0.0:
			var r: float = def.capture_r + 44.0
			var pts := PackedVector2Array()
			for i in int(48 * part) + 2:
				var a := -PI / 2.0 + TAU * part * float(i) / (int(48 * part) + 1)
				pts.append(def.pos + Vector2(cos(a) * r, sin(a) * r * 0.62))
			draw_polyline(pts, Color(0.45, 0.72, 1.0, 0.9), 5.0, true)
	if battle.mode != "place" and battle.hud.cards.dragging >= 0:
		_territory(sim)
	if battle.mode == "place":
		var need: String = Defs.BUILDINGS[battle.place_kind].get("works", "")
		for id: String in Defs.PLACES:                    # rich ground for this very building
			var o: Dictionary = Defs.PLACES[id]
			if need != "" and o.get("res", "") == need and sim.found.has(id):
				ring(o.pos, Defs.RICH_R, Color(1.0, 0.84, 0.35, 0.9), true)
		for b: Sim.Bld in sim.buildings.values():
			if b.team == 0:
				draw_rect(b.rect(8.0), Color(0.9, 0.4, 0.3, 0.14))
		_territory(sim)
		var kd: Dictionary = Defs.BUILDINGS[battle.place_kind]
		if kd.radius > 0:
			ring(battle.ghost_pos, kd.radius, Color(1.0, 0.86, 0.45, 0.55), true)


## Where building and deployment are allowed.
func _territory(sim: Sim) -> void:
	for b: Sim.Bld in sim.buildings.values():
		if b.team == 0 and b.kind in ["camp", "humanhall", "tower"] and b.progress >= 1.0:
			_area(b.pos, Defs.BUILDINGS[b.kind].radius)
	for q: String in sim.captured:
		_area(Defs.DISTRICTS[q].pos, Defs.DISTRICTS[q].radius)


func _area(p: Vector2, r: float) -> void:
	draw_arc(p, r, 0.0, TAU, 96, Color(0.40, 0.70, 1.0, 0.55), 3.0, true)
