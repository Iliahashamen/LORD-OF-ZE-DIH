class_name MapRizhon
## Deterministic layout of RIZHON: blocked cells and decoration, shared by the simulation and the view.

const CELL := 32
const W := 100
const H := 144
## Static winter wheat around the Farms.
const FIELDS := [Rect2(1110, 3215, 350, 190), Rect2(1745, 3215, 350, 190), Rect2(1010, 2925, 200, 150), Rect2(2010, 2925, 200, 150)]


## {"solid": PackedByteArray W*H, "decor": Array of [name, Vector2, flip]}
static func build() -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = 36
	var solid := PackedByteArray()
	solid.resize(W * H)
	var decor: Array = []
	var n := FastNoiseLite.new()
	n.seed = 7
	n.frequency = 0.0022
	# River with three fords, and the wall line closed by cliffs on both sides.
	for y in H:
		for x in W:
			var p := Vector2(x + 0.5, y + 0.5) * CELL
			if absf(p.y - river_y(p.x)) < Defs.RIVER_H * 0.5 + 4.0 and not on_ford(p.x):
				solid[y * W + x] = 1
			if absf(p.y - Defs.WALL_Y + 14.0) < 26.0:
				solid[y * W + x] = 1
			if edge(p, n) < 0.0:
				solid[y * W + x] = 1
	# Mountains along the edges: big rocks just inside the blocked rim.
	var y := 40.0
	while y < Defs.MAP.y + 60.0:
		for side in 2:
			for k in 3:
				var bx := margin(y, n) - 30.0 - k * 105.0 + rng.randf_range(-24, 24)
				var px := bx if side == 0 else Defs.MAP.x - bx
				if absf(y - river_y(px)) > 110.0:
					decor.append([["rock_a", "rock_b", "rock_c", "rock_d"][rng.randi() % 4], Vector2(px, y + rng.randf_range(-20, 20)), rng.randf() < 0.5])
		y += 74.0
	# The wall is tied into the mountains.
	for side in 2:
		var x0 := margin(Defs.WALL_Y, n)
		while x0 < Defs.WALL_X0 + 40.0:
			for r in 2:
				decor.append([["rock_a", "rock_b", "rock_d"][rng.randi() % 3], Vector2(x0 if side == 0 else Defs.MAP.x - x0, Defs.WALL_Y - 30.0 + r * 42.0), rng.randf() < 0.5])
			x0 += 88.0
	# Forests: clusters away from roads, districts and the camp.
	var taken: Array[Vector2] = []
	for i in 1500:
		var p := Vector2(rng.randf_range(60, Defs.MAP.x - 60), rng.randf_range(60, Defs.MAP.y - 60))
		var dense := n.get_noise_2d(p.x * 1.6 + 900.0, p.y * 1.6)
		if dense < 0.05 or edge(p, n) < -60.0 or not clear_spot(p):
			continue
		var ok := true
		for t in taken:
			if t.distance_squared_to(p) < 46.0 * 46.0:
				ok = false
				break
		if not ok:
			continue
		taken.append(p)
		decor.append([["pine_a", "pine_b", "pine_c", "pine_d", "pine_e", "pine_a", "pine_b", "bare_a", "bare_b", "bare_c", "bare_d"][rng.randi() % 11], p, rng.randf() < 0.5])
		var c := Vector2i(p / CELL)
		solid[c.y * W + c.x] = 1
	# Loose stones, bushes and stumps never block.
	for i in 230:
		var p := Vector2(rng.randf_range(300, Defs.MAP.x - 300), rng.randf_range(100, Defs.MAP.y - 60))
		if FIELDS.any(func(f: Rect2) -> bool: return f.has_point(p)):
			continue
		if road_dist(p) < 70.0 or absf(p.y - river_y(p.x)) < 80.0 or absf(p.y - Defs.WALL_Y) < 90.0 or absf(p.y - Defs.HALL_POS.y) < 120.0 and absf(p.x - 1600.0) < 220.0:
			continue
		decor.append([["bush_a", "bush_b", "bush_c", "bush_d", "stones", "stones_b", "stump", "rock_f", "stones"][rng.randi() % 9], p, rng.randf() < 0.5])
	for q: Array in [["logs", 1330, 4180], ["cart", 1800, 4150], ["crates", 1755, 4010], ["hay", 1400, 4120], ["wagon", 1240, 3020], ["hay", 1395, 3240], ["hay", 1430, 3265], ["sack", 1780, 3170], ["crates", 1440, 2110], ["sack", 1470, 2135], ["cart", 1790, 2150], ["blocks", 1370, 1960], ["crate", 1840, 1980], ["spikes", 1420, 1420], ["spikes", 1780, 1420], ["spikes", 1330, 1400], ["spikes", 1870, 1400], ["logs_b", 1930, 900], ["blocks", 1260, 860]]:
		decor.append([q[0], Vector2(q[1], q[2]), false])
	return {"solid": solid, "decor": decor}


static func river_y(x: float) -> float:
	return Defs.RIVER_Y + sin(x * 0.0032) * 46.0


static func on_ford(x: float) -> bool:
	for f: float in Defs.FORDS:
		if absf(x - f) < Defs.FORD_W * 0.5:
			return true
	return false


static func margin(y: float, n: FastNoiseLite) -> float:
	return 190.0 + n.get_noise_2d(0.0, y * 1.3) * 170.0


## Signed distance to the mountain rim, negative outside the playable area.
static func edge(p: Vector2, n: FastNoiseLite) -> float:
	return minf(minf(p.x, Defs.MAP.x - p.x) - margin(p.y, n), minf(p.y - 70.0, Defs.MAP.y - 50.0 - p.y))


## The main road and the two side roads over the outer fords.
static func roads() -> Array:
	return [
		PackedVector2Array([Vector2(1600, 4120), Vector2(1600, 3640), Vector2(1585, 3380), Vector2(1600, 3120), Vector2(1630, 2700), Vector2(1600, 2400), Vector2(1600, 2060), Vector2(1575, 1700), Vector2(1600, 1240), Vector2(1600, 640)]),
		PackedVector2Array([Vector2(1500, 4060), Vector2(1050, 3930), Vector2(720, 3700), Vector2(690, 3540), Vector2(900, 3260), Vector2(1300, 3140), Vector2(1600, 3120)]),
		PackedVector2Array([Vector2(1700, 4060), Vector2(2150, 3930), Vector2(2480, 3700), Vector2(2520, 3540), Vector2(2300, 3260), Vector2(1900, 3140), Vector2(1600, 3120)]),
		PackedVector2Array([Vector2(1000, 3240), Vector2(820, 2800), Vector2(900, 2350), Vector2(1250, 2100), Vector2(1600, 2060)]),
		PackedVector2Array([Vector2(2200, 3240), Vector2(2390, 2800), Vector2(2300, 2350), Vector2(1950, 2100), Vector2(1600, 2060)]),
	]


static func road_dist(p: Vector2) -> float:
	var best := 9999.0
	for r: PackedVector2Array in roads():
		for i in r.size() - 1:
			best = minf(best, Geometry2D.get_closest_point_to_segment(p, r[i], r[i + 1]).distance_to(p))
	return best


static func clear_spot(p: Vector2) -> bool:
	for f: Rect2 in FIELDS:
		if f.grow(40.0).has_point(p):
			return false
	if p.distance_to(Defs.CAMP_POS) < 520.0 or road_dist(p) < 105.0:
		return false
	for d: String in Defs.DISTRICT_ORDER:
		if p.distance_to(Defs.DISTRICTS[d].pos) < Defs.DISTRICTS[d].radius * 0.94:
			return false
	return absf(p.y - river_y(p.x)) > 90.0 and absf(p.y - Defs.WALL_Y) > 170.0


## Orc-held buildings at the start: [kind, x, y, district]
static func orc_buildings() -> Array:
	return [
		["orc_farmhouse", 1600, 2960, "farms"], ["orc_hut", 1290, 2930, "farms"], ["orc_hut", 1930, 2920, "farms"],
		["orc_market", 1600, 1900, "market"], ["orc_hut", 1250, 1880, "market"], ["orc_hut", 1960, 1870, "market"], ["orc_tower", 1390, 2240, "market"], ["orc_tower", 1810, 2240, "market"],
		["gate", 1600, 1240, "townhall"], ["orchall", 1600, 520, "townhall"], ["orc_hut", 1130, 760, "townhall"], ["orc_hut", 2070, 760, "townhall"], ["orc_hut", 1010, 560, "townhall"], ["orc_hut", 2190, 560, "townhall"], ["orc_tower", 1380, 1140, "townhall"], ["orc_tower", 1820, 1140, "townhall"],
	]
