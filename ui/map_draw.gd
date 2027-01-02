class_name MapDraw
extends RefCounted
## Draws the map of the city, small in the frame or big on its own page: ground, dark, roads, houses, men, places, the target and the ways of those who march.

const OWN := Color(0.42, 0.72, 1.0)
const FOE := Color(1.0, 0.36, 0.26)
static var _dark: ImageTexture
static var _dark_tick := -99
static var _dark_sim: Object
static var _around: Texture2D
static var _around_of := ""


## The dark as a small picture, made anew twice a second at most.
static func dark(sim: Object) -> Texture2D:
	if _dark == null or _dark_sim != sim or absi(sim.tick - _dark_tick) >= 10:
		_dark_sim = sim
		_dark_tick = sim.tick
		var n: int = sim.seen.size()
		var a := PackedByteArray()
		a.resize(n * 2)
		var seen: PackedByteArray = sim.seen
		var vis: PackedByteArray = sim.vis
		for i in n:
			a[i * 2] = 255
			a[i * 2 + 1] = 0 if vis[i] > 0 else (84 if seen[i] > 0 else 246)
		var im := Image.create_from_data(sim.fog_w, sim.fog_h, false, Image.FORMAT_LA8, a)
		im.resize(sim.fog_w / 2, sim.fog_h / 2, Image.INTERPOLATE_BILINEAR)       # round edges instead of steps
		im.resize(sim.fog_w * 2, sim.fog_h * 2, Image.INTERPOLATE_CUBIC)
		if _dark != null and _dark.get_size() == Vector2(im.get_size()):
			_dark.update(im)                     # the same picture again, no new one in the graphics memory
		else:
			_dark = ImageTexture.create_from_image(im)
	return _dark


## The map lies in the square as it does on the field: turned, its corners in the middle of the sides.
static func lay(r: Rect2) -> Transform2D:
	var k := minf(r.size.x, r.size.y) * 0.985 / ((Defs.MAP.x + Defs.MAP.y) * sqrt(0.5))
	var t := Transform2D(PI / 4.0, Vector2(k, k), 0.0, Vector2.ZERO)
	t.origin = r.get_center() - t * (Defs.MAP * 0.5)
	return t


static func draw(c: CanvasItem, r: Rect2, big: bool, t: float, target := Vector2.INF) -> void:
	c.draw_rect(r, Color(0.05, 0.055, 0.07))
	var b: Node = Game.battle
	if b == null or b.get("sim") == null:
		return
	var sim: Object = b.sim
	var xf := lay(r)
	var sc := xf.get_scale()
	c.draw_rect(r, Rim.tint())                                 # what holds the land
	if _around == null or _around_of != Defs.TOWN:             # kept: a drawn picture must live on
		_around_of = Defs.TOWN
		_around = load("res://assets/ui/corners_%s.webp" % Defs.TOWN)
	c.draw_texture_rect(_around, r, false)
	c.draw_set_transform_matrix(xf)
	c.draw_rect(Rect2(Vector2.ZERO, Defs.MAP).grow(3.0 / sc.x), Color(0.10, 0.09, 0.08))
	if b.minimap_tex != null:
		c.draw_texture_rect(b.minimap_tex, Rect2(Vector2.ZERO, Defs.MAP), false, Color(0.88, 0.90, 0.94))
	c.draw_texture_rect_region(dark(sim), Rect2(Vector2.ZERO, Defs.MAP), Rect2(Vector2.ZERO, Defs.MAP / (Vector2(sim.fog_w, sim.fog_h) * Defs.FOG) * Vector2(dark(sim).get_size())), Color(0.050, 0.062, 0.088))
	var ink := Color(0.93, 0.78, 0.48, 0.075 if big else 0.05)
	for i in range(1, 8):                                      # squares of an old map
		c.draw_line(Vector2(Defs.MAP.x * i / 8.0, 0), Vector2(Defs.MAP.x * i / 8.0, Defs.MAP.y), ink, 1.0 / sc.x)
		c.draw_line(Vector2(0, Defs.MAP.y * i / 8.0), Vector2(Defs.MAP.x, Defs.MAP.y * i / 8.0), ink, 1.0 / sc.x)
	c.draw_rect(Rect2(Vector2.ZERO, Defs.MAP), Color(0.80, 0.64, 0.36, 0.9), false, (2.5 if big else 1.5) / sc.x)
	c.draw_set_transform_matrix(Transform2D.IDENTITY)
	if big:
		_rose(c, r.position + Vector2(66, 66), 38.0)
	var k := 2.2 if big else 1.0
	for bl: Object in sim.buildings.values():
		if bl.team == 1 and not sim.is_seen(bl.pos) or bl.kind == "gate" and bl.hp <= 0.0:
			continue
		var d: Dictionary = Defs.BUILDINGS[bl.kind]
		var s := (Vector2.ONE * (float(d.w) + float(d.h)) * 0.5 * sc.x * 1.25).max(Vector2(4.5, 4.0) * k)
		var q := Rect2(xf * bl.pos - s * 0.5, s)
		c.draw_rect(q.grow(1.0), Color(0.03, 0.03, 0.04, 0.9))
		var col := Color(0.33, 0.56, 0.92) if bl.team == 0 else Color(0.80, 0.26, 0.18)
		if bl.team == 0 and bl.hp < bl.max_hp * 0.5 and bl.progress >= 1.0 and fposmod(t * 2.0, 1.0) < 0.5:
			col = Color(1.0, 0.62, 0.2)                        # it burns
		c.draw_rect(q, col)
		if d.has("works") and bl.team == 0:                    # what it brings
			c.draw_circle(q.get_center(), 1.3 * k, {"gold": Color(1.0, 0.85, 0.3), "wood": Color(0.75, 0.5, 0.28), "stone": Color(0.85, 0.87, 0.9), "food": Color(0.95, 0.8, 0.45)}[d.works])
	# the ways of those who march
	for s: Object in sim.squads.values():
		if s.team != 0 or s.units.is_empty() or not s.order in ["move", "attack_move", "join"]:
			continue
		var u: Object = s.units[0]
		var pts := PackedVector2Array([xf * s.center])
		if not u.los:
			for i in range(u.pi, u.path.size(), 5):
				pts.append(xf * u.path[i])
		pts.append(xf * s.goal)
		var col := Color(1.0, 0.92, 0.62, 0.95 if b.sel.has(s.id) else 0.55)
		for i in pts.size() - 1:
			c.draw_dashed_line(pts[i], pts[i + 1], col, 1.0 * k if not big else 2.0, 3.0 * k)
		c.draw_circle(pts[-1], 1.6 * k, col)
	for u: Object in sim.units:
		if u.team == 1 and not sim.is_visible(u.pos):
			continue
		var p: Vector2 = xf * u.pos
		var z := (1.3 if u.team == 0 else 1.4) * (k * 0.8 if big else 1.0)
		c.draw_rect(Rect2(p - Vector2(z, z), Vector2(z, z) * 2.0), OWN if u.team == 0 else FOE)
	for s: Object in sim.squads.values():
		if s.team == 0 and not s.units.is_empty():
			var p: Vector2 = xf * s.center
			if s.kind == "dyson":
				_badge(c, p, 6.0 * k * 0.9, UiTheme.icon("crown"), OWN)
			elif b.sel.has(s.id):
				c.draw_arc(p, 4.5 * k, 0.0, TAU, 16, Color.WHITE, 1.2, true)
	# districts and places
	for id: String in Defs.DISTRICT_ORDER:
		var at: Vector2 = Defs.DISTRICTS[id].pos if id != "townhall" else Defs.HALL_POS
		if sim.is_seen(at):
			_badge(c, xf * at, 5.5 * k, UiTheme.icon("check" if sim.captured.has(id) else "skull"), Color(0.45, 0.75, 1.0) if sim.captured.has(id) else FOE)
	for id: String in Defs.PLACES:
		var q: Dictionary = Defs.PLACES[id]
		if sim.is_seen(q.pos) and not sim.found.has(id):
			_badge(c, xf * q.pos, 5.6 * k, UiTheme.place_icon(q), FOE if q.kind == "camp" else UiTheme.GOLD)
	for l: Array in sim.loot:
		if sim.is_seen(l[2]):
			_badge(c, xf * l[2], 5.6 * k, UiTheme.icon("bo_" + str(l[1])), UiTheme.GOLD_HI)
	if target != Vector2.INF:
		var a := 0.4 if Game.settings.reduced_motion else fposmod(t * 0.7, 1.0)
		var p := xf * target
		c.draw_arc(p, (6.0 + a * 8.0) * k, 0.0, TAU, 28, Color(0.05, 0.04, 0.02, 0.8 * (1.0 - a)), 4.0)
		c.draw_arc(p, (6.0 + a * 8.0) * k, 0.0, TAU, 28, Color(1.0, 0.82, 0.36, 1.0 - a * 0.7), 2.0)
	var v: Rect2 = b.view_rect()
	var w := Rect2(xf * Iso.from(v.position), Vector2.ZERO).expand(xf * Iso.from(v.end)).intersection(r.grow(-3.0))
	c.draw_rect(w.grow(1.0), Color(0, 0, 0, 0.6), false, 1.0)
	c.draw_rect(w, Color(1.0, 0.95, 0.8), false, 1.5)


static func _badge(c: CanvasItem, p: Vector2, r: float, ic: Texture2D, col: Color) -> void:
	c.draw_circle(p, r + 1.2, Color(0.05, 0.045, 0.04, 0.95), true, -1.0, true)
	c.draw_circle(p, r, col, false, 1.1, true)
	c.draw_texture_rect(ic, Rect2(p - Vector2(r, r) * 0.82, Vector2(r, r) * 1.64), false)


## A compass rose in the corner.
static func _rose(c: CanvasItem, p: Vector2, r: float) -> void:
	var a := Color(0.93, 0.78, 0.48, 0.55)
	c.draw_arc(p, r * 0.62, 0.0, TAU, 40, Color(a, 0.35), 1.2, true)
	c.draw_arc(p, r * 0.54, 0.0, TAU, 40, Color(a, 0.2), 1.0, true)
	for i in 8:
		var d := Vector2.UP.rotated((i + 1) * PI / 4.0)
		var l := r if i % 2 == 0 else r * 0.58
		var w := r * (0.17 if i % 2 == 0 else 0.12)
		var n := d.rotated(PI / 4.0) * w
		var m := d.rotated(-PI / 4.0) * w
		c.draw_colored_polygon(PackedVector2Array([p, p + n, p + d * l]), a)
		c.draw_colored_polygon(PackedVector2Array([p, p + m, p + d * l]), Color(0.42, 0.31, 0.17, 0.75))
	var f := UiTheme.font_display()
	c.draw_string(f, p + Vector2(r * 0.72 + 1.0, -r * 0.72 - 1.0), "N", HORIZONTAL_ALIGNMENT_CENTER, 14, 15, a)
