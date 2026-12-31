class_name MapRizhon
## Deterministic layout of the current town (Defs.TOWN): blocked cells and decoration, shared by the simulation and the view.

const CELL := 32
static var W: int:
	get: return int(Defs.MAP.x / CELL)
static var H: int:
	get: return int(ceilf(Defs.MAP.y / CELL))
## Static winter wheat around the Farms.
static var FIELDS: Array:
	get: return _FIELDS[Defs.TOWN]
const _FIELDS := {"rizhon": [Rect2(1110, 3215, 350, 190), Rect2(1745, 3215, 350, 190), Rect2(1010, 2925, 200, 150), Rect2(2010, 2925, 200, 150)],
	"amsterdam": [Rect2(560, 3930, 320, 190), Rect2(1290, 3960, 320, 180), Rect2(640, 3600, 230, 150), Rect2(1330, 3600, 230, 150),
		Rect2(2250, 3960, 320, 180), Rect2(2960, 3930, 320, 190), Rect2(2290, 3600, 230, 150), Rect2(2960, 3600, 230, 150)],
	"bomboklat": [Rect2(2190, 4810, 330, 190), Rect2(2870, 4830, 330, 190), Rect2(2230, 4470, 230, 150), Rect2(2990, 4440, 230, 150)]}


static func noise() -> FastNoiseLite:
	var n := FastNoiseLite.new()
	n.seed = {"rizhon": 7, "amsterdam": 19, "bomboklat": 41}[Defs.TOWN]
	n.frequency = 0.0022
	return n


## {"solid": PackedByteArray W*H, "decor": Array of [name, Vector2, flip]}
static func build() -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = 36
	var solid := PackedByteArray()
	solid.resize(W * H)
	var decor: Array = []
	var n := noise()
	# Rivers with three fords each, and the wall line closed by cliffs on both sides.
	for y in H:
		for x in W:
			var p := Vector2(x + 0.5, y + 0.5) * CELL
			if river_dist(p) < Defs.RIVER_H * 0.5 + 4.0 and not on_ford(p):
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
				if river_dist(Vector2(px, y)) > 110.0:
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
	for i in (1500 if Defs.TOWN == "rizhon" else 1700):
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
		if road_dist(p) < 70.0 or river_dist(p) < 80.0 or absf(p.y - Defs.WALL_Y) < 90.0 or absf(p.y - Defs.HALL_POS.y) < 120.0 and absf(p.x - Defs.HALL_POS.x) < 220.0:
			continue
		decor.append([["bush_a", "bush_b", "bush_c", "bush_d", "stones", "stones_b", "stump", "rock_f", "stones"][rng.randi() % 9], p, rng.randf() < 0.5])
	for q: Array in PROPS[Defs.TOWN]:
		decor.append([q[0], Vector2(q[1], q[2]), false])
	return {"solid": solid, "decor": decor}


static func river_y(x: float, i := 0) -> float:
	return Defs.RIVERS[i].y + sin(x * 0.0032) * Defs.RIVERS[i].bend


## Distance to the middle of the nearest river.
static func river_dist(p: Vector2) -> float:
	var best := 9999.0
	for i in Defs.RIVERS.size():
		best = minf(best, absf(p.y - river_y(p.x, i)))
	return best


static func on_ford(p: Vector2) -> bool:
	for i in Defs.RIVERS.size():
		if absf(p.y - river_y(p.x, i)) < 200.0:
			for f: float in Defs.RIVERS[i].fords:
				if absf(p.x - f) < Defs.FORD_W * 0.5:
					return true
	return false


static func margin(y: float, n: FastNoiseLite) -> float:
	return 190.0 + n.get_noise_2d(0.0, y * 1.3) * 170.0


## Signed distance to the mountain rim, negative outside the playable area.
static func edge(p: Vector2, n: FastNoiseLite) -> float:
	return minf(minf(p.x, Defs.MAP.x - p.x) - margin(p.y, n), minf(p.y - 70.0, Defs.MAP.y - 50.0 - p.y))


## The main road and the two side roads over the outer fords.
static func roads() -> Array:
	if Defs.TOWN == "amsterdam":
		return _roads_amsterdam()
	if Defs.TOWN == "bomboklat":
		return _roads_bomboklat()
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
	return river_dist(p) > 90.0 and absf(p.y - Defs.WALL_Y) > 170.0


## Orc-held buildings at the start: [kind, x, y, district]
static func orc_buildings() -> Array:
	if Defs.TOWN == "amsterdam":
		return [
			["orc_mill", 1120, 3700, "farms"], ["orc_farmhouse", 830, 3830, "farms"], ["orc_hut", 1430, 3830, "farms"],
			["orc_mill", 2720, 3700, "farms2"], ["orc_farmhouse", 3010, 3830, "farms2"], ["orc_hut", 2400, 3830, "farms2"], ["orc_tower", 2560, 4060, "farms2"],
			["orc_market", 1920, 2560, "market"], ["orc_hut", 1570, 2540, "market"], ["orc_hut", 2280, 2530, "market"], ["orc_hut", 1480, 2760, "market"], ["orc_hut", 2370, 2770, "market"], ["orc_tower", 1700, 2920, "market"], ["orc_tower", 2140, 2920, "market"],
			["orc_barracks", 2740, 1840, "armybase"], ["orc_hut", 2420, 1870, "armybase"], ["orc_hut", 3060, 1860, "armybase"], ["orc_tower", 2500, 2190, "armybase"], ["orc_tower", 2980, 2190, "armybase"],
			["gate", 1920, 1400, "townhall"], ["orchall", 1920, 680, "townhall"], ["orc_hut", 1440, 920, "townhall"], ["orc_hut", 2400, 920, "townhall"], ["orc_hut", 1320, 700, "townhall"], ["orc_hut", 2520, 700, "townhall"], ["orc_hut", 1180, 1000, "townhall"], ["orc_hut", 2660, 1000, "townhall"], ["orc_tower", 1700, 1300, "townhall"], ["orc_tower", 2140, 1300, "townhall"],
		]
	if Defs.TOWN == "bomboklat":
		return [
			["orc_mill", 2700, 4550, "farms"], ["orc_farmhouse", 3010, 4680, "farms"], ["cy_hut", 2400, 4690, "farms"],
			["orc_market", 1150, 3230, "market"], ["cy_hut", 790, 3200, "market"], ["orc_hut", 1510, 3190, "market"], ["orc_hut", 720, 3440, "market"], ["cy_hut", 1600, 3440, "market"], ["orc_tower", 930, 3600, "market"], ["orc_tower", 1370, 3600, "market"],
			["orc_barracks", 2700, 3230, "armybase"], ["cy_hut", 2370, 3260, "armybase"], ["orc_hut", 3030, 3240, "armybase"], ["orc_tower", 2460, 3590, "armybase"], ["orc_tower", 2940, 3590, "armybase"],
			["cy_forge", 1150, 1870, "workshop"], ["cy_hut", 810, 1890, "workshop"], ["cy_hut", 1500, 1880, "workshop"], ["cy_hut", 760, 2110, "workshop"], ["orc_tower", 910, 2230, "workshop"], ["orc_tower", 1390, 2230, "workshop"],
			["gate", 2350, 1440, "townhall"], ["orchall", 2350, 700, "townhall"], ["cy_hut", 1870, 940, "townhall"], ["cy_hut", 2830, 940, "townhall"], ["cy_hut", 1750, 720, "townhall"], ["cy_hut", 2950, 720, "townhall"], ["orc_hut", 1610, 1020, "townhall"], ["orc_hut", 3090, 1020, "townhall"], ["orc_tower", 2130, 1340, "townhall"], ["orc_tower", 2570, 1340, "townhall"],
		]
	return [
		["orc_farmhouse", 1600, 2960, "farms"], ["orc_hut", 1290, 2930, "farms"], ["orc_hut", 1930, 2920, "farms"],
		["orc_market", 1600, 1900, "market"], ["orc_hut", 1250, 1880, "market"], ["orc_hut", 1960, 1870, "market"], ["orc_tower", 1390, 2240, "market"], ["orc_tower", 1810, 2240, "market"],
		["gate", 1600, 1240, "townhall"], ["orchall", 1600, 520, "townhall"], ["orc_hut", 1130, 760, "townhall"], ["orc_hut", 2070, 760, "townhall"], ["orc_hut", 1010, 560, "townhall"], ["orc_hut", 2190, 560, "townhall"], ["orc_tower", 1380, 1140, "townhall"], ["orc_tower", 1820, 1140, "townhall"],
	]


## Both farms, the market square, the army base in the east and the long street to the gate.
static func _roads_amsterdam() -> Array:
	return [
		PackedVector2Array([Vector2(1920, 4960), Vector2(1920, 4440), Vector2(1910, 3900), Vector2(1920, 3240), Vector2(1920, 2720), Vector2(1900, 2200), Vector2(1920, 1400), Vector2(1920, 800)]),
		PackedVector2Array([Vector2(1820, 4900), Vector2(1250, 4780), Vector2(910, 4540), Vector2(895, 4340), Vector2(1000, 4060), Vector2(1120, 3860), Vector2(1500, 3780), Vector2(1910, 3760), Vector2(2340, 3780), Vector2(2720, 3860), Vector2(2840, 4060), Vector2(2945, 4340), Vector2(2930, 4540), Vector2(2590, 4780), Vector2(2020, 4900)]),
		PackedVector2Array([Vector2(1120, 3860), Vector2(1110, 3500), Vector2(1120, 3240), Vector2(1250, 2960), Vector2(1560, 2780), Vector2(1920, 2720)]),
		PackedVector2Array([Vector2(2720, 3860), Vector2(2730, 3500), Vector2(2720, 3240), Vector2(2590, 2960), Vector2(2280, 2780), Vector2(1920, 2720)]),
		PackedVector2Array([Vector2(2280, 2780), Vector2(2640, 2500), Vector2(2740, 2000), Vector2(2300, 1800), Vector2(1910, 1740)]),
		PackedVector2Array([Vector2(1560, 2780), Vector2(1080, 2500), Vector2(1060, 2050), Vector2(1400, 1800), Vector2(1910, 1740)]),
	]


## The camp lies in the south-west corner, the hall in the north-east: two bridges and four yards on the way.
static func _roads_bomboklat() -> Array:
	return [
		PackedVector2Array([Vector2(1150, 5280), Vector2(1500, 5130), Vector2(1920, 4930), Vector2(2300, 4760), Vector2(2700, 4720)]),
		PackedVector2Array([Vector2(1150, 5220), Vector2(1000, 4800), Vector2(880, 4420), Vector2(860, 4060), Vector2(900, 3720), Vector2(1150, 3400)]),
		PackedVector2Array([Vector2(1700, 5030), Vector2(1900, 4500), Vector2(1920, 4060), Vector2(1910, 3700), Vector2(1920, 3420), Vector2(1910, 3000), Vector2(1920, 2720), Vector2(1930, 2300), Vector2(2100, 1850), Vector2(2350, 1620), Vector2(2350, 1440), Vector2(2350, 820)]),
		PackedVector2Array([Vector2(2700, 4720), Vector2(2880, 4400), Vector2(2900, 4060), Vector2(2860, 3720), Vector2(2700, 3400)]),
		PackedVector2Array([Vector2(1150, 3400), Vector2(1500, 3330), Vector2(1920, 3420), Vector2(2340, 3340), Vector2(2700, 3400)]),
		PackedVector2Array([Vector2(1150, 3400), Vector2(1040, 3000), Vector2(1000, 2720), Vector2(1040, 2400), Vector2(1150, 2040), Vector2(1500, 1980), Vector2(1980, 2120)]),
		PackedVector2Array([Vector2(2700, 3400), Vector2(2820, 3000), Vector2(2840, 2720), Vector2(2800, 2300), Vector2(2600, 1900), Vector2(2350, 1640)]),
	]


const PROPS := {
	"rizhon": [["logs", 1330, 4180], ["cart", 1800, 4150], ["crates", 1755, 4010], ["hay", 1400, 4120], ["wagon", 1240, 3020], ["hay", 1395, 3240], ["hay", 1430, 3265], ["sack", 1780, 3170], ["crates", 1440, 2110], ["sack", 1470, 2135], ["cart", 1790, 2150], ["blocks", 1370, 1960], ["crate", 1840, 1980], ["spikes", 1420, 1420], ["spikes", 1780, 1420], ["spikes", 1330, 1400], ["spikes", 1870, 1400], ["logs_b", 1930, 900], ["blocks", 1260, 860]],
	"amsterdam": [["logs", 1650, 5020], ["cart", 2120, 4990], ["crates", 2075, 4850], ["hay", 1720, 4960], ["wagon", 760, 3870], ["hay", 960, 3990], ["hay", 1000, 4015], ["sack", 1270, 3900], ["wagon", 3080, 3890], ["hay", 2600, 3990], ["hay", 2900, 4020], ["sack", 2860, 3920],
		["crates", 1760, 2770], ["sack", 1790, 2795], ["cart", 2110, 2810], ["blocks", 1690, 2620], ["crate", 2160, 2640], ["crates", 1650, 2850], ["wagon", 2200, 2880],
		["target", 2600, 2010], ["target", 2660, 1985], ["target", 2880, 1990], ["spikes", 2560, 2230], ["spikes", 2650, 2250], ["spikes", 2830, 2250], ["spikes", 2920, 2230], ["logs_b", 3080, 2020], ["blocks", 2410, 2010],
		["spikes", 1740, 1590], ["spikes", 2100, 1590], ["spikes", 1650, 1570], ["spikes", 2190, 1570], ["logs_b", 2250, 1060], ["blocks", 1580, 1020], ["crates", 1650, 880], ["cart", 2200, 900]],
	"bomboklat": [["logs", 880, 5330], ["cart", 1350, 5300], ["crates", 1310, 5160], ["hay", 940, 5270], ["wagon", 2370, 4860], ["hay", 2560, 4870], ["hay", 2850, 4860], ["sack", 2860, 4760],
		["crates", 990, 3450], ["sack", 1020, 3475], ["cart", 1340, 3490], ["blocks", 920, 3300], ["crate", 1390, 3320], ["wagon", 1440, 3560],
		["target", 2560, 3410], ["target", 2620, 3385], ["target", 2840, 3390], ["spikes", 2520, 3640], ["spikes", 2610, 3660], ["spikes", 2790, 3660], ["spikes", 2880, 3640], ["logs_b", 3040, 3420],
		["blocks", 980, 2060], ["blocks", 1310, 2090], ["logs_b", 1400, 2020], ["crates", 1000, 2140], ["stones", 1250, 2180], ["stones_b", 900, 2020], ["spikes", 1040, 2290], ["spikes", 1260, 2290],
		["spikes", 2170, 1630], ["spikes", 2530, 1630], ["spikes", 2080, 1610], ["spikes", 2620, 1610], ["logs_b", 2680, 1080], ["blocks", 2010, 1040], ["crates", 2080, 900], ["cart", 2630, 920]]}
