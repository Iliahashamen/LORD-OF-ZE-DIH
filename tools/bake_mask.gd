extends SceneTree
## Bakes the ground mask (R road, G field, B ice, A rock) and the minimap.  godot --headless --path . -s tools/bake_mask.gd
const S := 8.0

func _initialize() -> void:
	for t: String in Defs.CAMPAIGN:
		Defs.use_town(t)
		_bake("" if t == "rizhon" else "_" + t)
	quit()


func _bake(end: String) -> void:
	var w := int(Defs.MAP.x / S)
	var h := int(Defs.MAP.y / S)
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	var mini_img := Image.create(w, h, false, Image.FORMAT_RGB8)
	var n := MapRizhon.noise()
	var yards: Array = [[Defs.CAMP_POS + Vector2(0, -30), 250.0], [Defs.HALL_POS + Vector2(0, 180), 330.0]]
	for d: String in Defs.DISTRICT_ORDER.slice(0, -1):
		yards.append([Defs.DISTRICTS[d].pos + Vector2(0, -110 if d == "farms" else -70), 190.0 if d.begins_with("farms") else 270.0])
	for y in h:
		for x in w:
			var p := Vector2(x + 0.5, y + 0.5) * S
			var road := 1.0 - smoothstep(26.0, 62.0, MapRizhon.road_dist(p))
			for c: Array in yards:
				road = maxf(road, 0.85 * (1.0 - smoothstep(c[1] * 0.35, c[1], p.distance_to(c[0]))))
			var ice := 1.0 - smoothstep(Defs.RIVER_H * 0.5 - 8.0, Defs.RIVER_H * 0.5 + 14.0, MapRizhon.river_dist(p))
			var field := 0.0
			for f: Rect2 in MapRizhon.FIELDS:
				var q := Vector2(maxf(maxf(f.position.x - p.x, p.x - f.end.x), 0.0), maxf(maxf(f.position.y - p.y, p.y - f.end.y), 0.0)).length()
				field = maxf(field, 1.0 - smoothstep(0.0, 14.0, q))
			var rock := 1.0 - smoothstep(-40.0, 70.0, MapRizhon.edge(p, n))
			img.set_pixel(x, y, Color(road, field, ice, rock))
	img.save_png("res://assets/terrain/mask%s.png" % end)
	var decor: Array = MapRizhon.build().decor
	for y in h:
		for x in w:
			var m := img.get_pixel(x, y)
			var c := (Color(0.80, 0.83, 0.87).lerp(Color(0.52, 0.58, 0.47), 0.7 * float(Defs.TOWNS[Defs.TOWN].thaw)) if float(Defs.TOWNS[Defs.TOWN].get("ash", 0.0)) == 0.0 else Color(0.44, 0.38, 0.36)).lerp(Color(0.47, 0.45, 0.44), m.a * 0.8).lerp(Color(0.55, 0.49, 0.42), m.r * 0.75).lerp(Color(0.66, 0.58, 0.36), m.g).lerp(Color(0.24, 0.38, 0.45), m.b)
			mini_img.set_pixel(x, y, c)
	for d: Array in decor:
		if str(d[0]).begins_with("pine") or str(d[0]).begins_with("rock_"):
			var q := Vector2i(d[1] / S)
			for o: Vector2i in [Vector2i(0, -3), Vector2i(0, -2), Vector2i(-1, -1), Vector2i(0, -1), Vector2i(1, -1), Vector2i(-1, 0), Vector2i.ZERO, Vector2i(1, 0)]:
				if Rect2i(0, 0, w, h).has_point(q + o):
					mini_img.set_pixelv(q + o, Color(0.20, 0.28, 0.25) if str(d[0]).begins_with("pine") else Color(0.36, 0.37, 0.39))
	for x in range(int(Defs.WALL_X0 / S), int(Defs.WALL_X1 / S)):
		for k in 5:
			mini_img.set_pixel(x, int(Defs.WALL_Y / S) + k - 3, Color(0.25, 0.25, 0.29))
	mini_img.save_png("res://assets/terrain/minimap%s.png" % end)
