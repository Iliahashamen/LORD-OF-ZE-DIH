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
const _FIELDS := {"rizhon": [Rect2(1793, 5191, 350, 190), Rect2(2463, 5191, 350, 190), Rect2(1713, 4881, 200, 150), Rect2(2733, 4881, 200, 150), Rect2(843, 4469, 320, 160)],
	"amsterdam": [Rect2(1760, 6120, 340, 190), Rect2(2500, 6120, 340, 190), Rect2(1740, 5760, 230, 150), Rect2(2660, 5760, 230, 150),
		Rect2(6440, 6150, 340, 190), Rect2(7230, 6150, 340, 190), Rect2(6440, 5790, 230, 150), Rect2(7350, 5790, 230, 150), Rect2(740, 6360, 320, 160)],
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
	# Rivers with their fords, and the wall line closed by cliffs on both sides.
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
	var taken := {}
	for i in int(Defs.MAP.x * Defs.MAP.y / 11000.0):
		var p := Vector2(rng.randf_range(60, Defs.MAP.x - 60), rng.randf_range(60, Defs.MAP.y - 60))
		var dense := n.get_noise_2d(p.x * 1.6 + 900.0, p.y * 1.6)
		if dense < 0.05 or edge(p, n) < -60.0 or not clear_spot(p):
			continue
		var ok := true
		var h := Vector2i(p / 46.0)
		for q in 9:
			var t: Vector2 = taken.get(h + Vector2i(q % 3 - 1, q / 3 - 1), Vector2.INF)
			ok = ok and (t == Vector2.INF or t.distance_squared_to(p) >= 46.0 * 46.0)
		if not ok:
			continue
		taken[h] = p
		decor.append([["pine_a", "pine_b", "pine_c", "pine_d", "pine_e", "pine_a", "pine_b", "bare_a", "bare_b", "bare_c", "bare_d"][rng.randi() % 11], p, rng.randf() < 0.5])
		var c := Vector2i(p / CELL)
		solid[c.y * W + c.x] = 1
	# Loose stones, bushes and stumps never block.
	for i in int(Defs.MAP.x * Defs.MAP.y / 72000.0):
		var p := Vector2(rng.randf_range(300, Defs.MAP.x - 300), rng.randf_range(100, Defs.MAP.y - 60))
		if FIELDS.any(func(f: Rect2) -> bool: return f.has_point(p)):
			continue
		if near_place(p, 150.0) or road_dist(p) < 70.0 or river_dist(p) < 80.0 or absf(p.y - Defs.WALL_Y) < 90.0 or absf(p.y - Defs.HALL_POS.y) < 120.0 and absf(p.x - Defs.HALL_POS.x) < 220.0:
			continue
		decor.append([["bush_a", "bush_b", "bush_c", "bush_d", "stones", "stones_b", "stump", "rock_f", "stones"][rng.randi() % 9], p, rng.randf() < 0.5])
		if Defs.TOWNS[Defs.TOWN].get("folk", "") == "goblin":            # mushrooms everywhere, more of them near the goblins
			var q := p + Vector2(rng.randf_range(-190, 190), rng.randf_range(-120, 120))
			if road_dist(q) > 60.0 and river_dist(q) > 80.0 and absf(q.y - Defs.WALL_Y) > 90.0 and not near_place(q, 110.0) and not FIELDS.any(func(f: Rect2) -> bool: return f.has_point(q)):
				decor.append([["shroom_a", "shroom_b", "shroom_c", "shroom_d", "shroom_b"][rng.randi() % 5], q, false])
	for id: String in Defs.PLACES:
		var o: Dictionary = Defs.PLACES[id]
		for q: Array in PLACE_PROPS.get(o.kind + ("_" + str(o.res) if o.has("res") else ""), []):
			decor.append([q[0], o.pos + Vector2(q[1], q[2]), false])
	for q: Array in PROPS[Defs.TOWN]:
		decor.append([q[0], Vector2(q[1], q[2]), false])
	return {"solid": solid, "decor": decor}


## Blocked ground that can be made flat: woods and the stony slopes at the sides. Never water, the wall or the very edge of the land.
static func can_level(p: Vector2, n: FastNoiseLite) -> bool:
	if river_dist(p) < Defs.RIVER_H * 0.5 + 4.0 and not on_ford(p) or absf(p.y - Defs.WALL_Y + 14.0) < 26.0:
		return false
	return Rect2(Vector2.ZERO, Defs.MAP).grow(-90.0).has_point(p) or edge(p, n) >= 0.0


## What makes a place off the road look like one.
const PLACE_PROPS := {
	"rich_gold": [["rock_f", -150, 30], ["stones", 120, 60], ["stones_b", 150, 10], ["cart", -120, 90]],
	"rich_stone": [["blocks", -130, 50], ["blocks", 135, 40], ["stones", 60, 100], ["stones_b", -60, 110]],
	"rich_wood": [["logs", -140, 50], ["logs_b", 140, 60], ["stump", -70, 110], ["stump", 40, 120], ["stump", 110, -10]],
	"rich_food": [["hay", 130, 40], ["hay", 160, 65], ["sack", -120, 40]],
	"camp": [["spikes", -270, 170], ["spikes", 270, 170], ["spikes", -190, 210], ["spikes", 190, 210], ["crates", 50, 40], ["logs", -60, 130]],
	"lost": [["wagon", -60, -20], ["sack", 50, 30], ["crate", 80, 10]],
	"tower": [["blocks", -50, 20], ["blocks", 60, 10], ["stones", 0, 50]],
}


static func near_place(p: Vector2, r: float) -> bool:
	for id: String in Defs.PLACES:
		if Defs.PLACES[id].pos.distance_squared_to(p) < r * r:
			return true
	return false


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
	return ROADS_RIZHON


## From the camp over the middle bridge to a fork: the farms lie in the west, the market in the east, the hall behind the wall in the north.
static var ROADS_RIZHON: Array = [
	PackedVector2Array([Vector2(4000, 7498), Vector2(4000, 6154), Vector2(3964, 5833), Vector2(4012, 5352), Vector2(4000, 4870), Vector2(3976, 4469), Vector2(4000, 4052), Vector2(4036, 3747), Vector2(3964, 3185), Vector2(4000, 2463), Vector2(4010, 2100), Vector2(4000, 1500), Vector2(4000, 760)]),
	PackedVector2Array([Vector2(3964, 5672), Vector2(3394, 5432), Vector2(2753, 5161), Vector2(2303, 5111), Vector2(1853, 5191), Vector2(1283, 4929), Vector2(1043, 4509)]),
	PackedVector2Array([Vector2(4012, 3787), Vector2(4545, 3586), Vector2(5104, 3345), Vector2(5454, 3265), Vector2(5904, 3125), Vector2(6485, 2824), Vector2(6848, 2559)]),
	PackedVector2Array([Vector2(3880, 7398), Vector2(3350, 7158), Vector2(2582, 7101), Vector2(2061, 6916), Vector2(1612, 6780), Vector2(1734, 6435), Vector2(1818, 6154), Vector2(1758, 5873), Vector2(2053, 5561), Vector2(2303, 5111)]),
	PackedVector2Array([Vector2(4120, 7398), Vector2(4848, 7117), Vector2(5527, 6916), Vector2(6157, 6780), Vector2(6485, 6684), Vector2(6279, 6395), Vector2(6182, 6154), Vector2(6279, 5833), Vector2(6460, 5576), Vector2(6642, 5111), Vector2(6569, 4629), Vector2(6521, 4308), Vector2(6485, 4052), Vector2(6242, 3666), Vector2(5754, 3415), Vector2(5454, 3265)]),
	PackedVector2Array([Vector2(1283, 4929), Vector2(1383, 4279), Vector2(1433, 3959), Vector2(1394, 3707), Vector2(1164, 3410), Vector2(1515, 3025), Vector2(2061, 2768), Vector2(2606, 2704), Vector2(3273, 2543), Vector2(4000, 2463)]),
	PackedVector2Array([Vector2(3964, 3265), Vector2(3455, 3466), Vector2(2994, 3610)]),
	PackedVector2Array([Vector2(5454, 3265), Vector2(5404, 2665), Vector2(5212, 2302), Vector2(4606, 2102), Vector2(4010, 2100)]),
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
	if near_place(p, 300.0):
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
			["orc_farmhouse", 2300, 5850, "farms"], ["orc_mill", 2020, 5830, "farms"], ["orc_hut", 2600, 5810, "farms"], ["orc_hut", 2060, 6390, "farms"],
			["orc_mill", 7000, 5880, "farms2"], ["orc_farmhouse", 7290, 5860, "farms2"], ["orc_hut", 6720, 5840, "farms2"], ["orc_tower", 6820, 6330, "farms2"], ["orc_hut", 7280, 6420, "farms2"],
			["orc_market", 4700, 3850, "market"], ["orc_hut", 4320, 3830, "market"], ["orc_hut", 5090, 3810, "market"], ["orc_hut", 4220, 4100, "market"], ["orc_hut", 5190, 4110, "market"], ["orc_lumber", 5130, 4380, "market"], ["orc_tower", 4470, 4240, "market"], ["orc_tower", 4930, 4240, "market"],
			["orc_barracks", 7400, 2150, "armybase"], ["orc_hut", 7060, 2180, "armybase"], ["orc_hut", 7750, 2170, "armybase"], ["orc_quarry", 7000, 2500, "armybase"], ["orc_tower", 7180, 2620, "armybase"], ["orc_tower", 7640, 2590, "armybase"],
			["gate", 5600, 1560, "townhall"], ["orchall", 5600, 700, "townhall"], ["orc_hut", 5060, 940, "townhall"], ["orc_hut", 6140, 940, "townhall"], ["orc_hut", 4900, 700, "townhall"], ["orc_hut", 6310, 700, "townhall"], ["orc_barracks", 4560, 960, "townhall"], ["orc_mill", 6640, 950, "townhall"], ["orc_hut", 4200, 1140, "townhall"], ["orc_hut", 7000, 1150, "townhall"], ["orc_mine", 4080, 800, "townhall"], ["orc_tower", 5370, 1450, "townhall"], ["orc_tower", 5830, 1450, "townhall"],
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
		["orc_farmhouse", 2303, 4941, "farms"], ["orc_hut", 1963, 4901, "farms"], ["orc_hut", 2653, 4911, "farms"], ["orc_mill", 2043, 5441, "farms"],
		["orc_market", 5454, 3105, "market"], ["orc_hut", 5074, 3085, "market"], ["orc_hut", 5834, 2955, "market"], ["orc_hut", 5014, 3495, "market"], ["orc_hut", 5914, 3395, "market"], ["orc_tower", 5224, 3445, "market"], ["orc_tower", 5674, 3475, "market"],
		["gate", 4000, 1500, "townhall"], ["orchall", 4000, 640, "townhall"], ["orc_hut", 3500, 880, "townhall"], ["orc_hut", 4500, 880, "townhall"], ["orc_hut", 3360, 660, "townhall"], ["orc_hut", 4640, 660, "townhall"], ["orc_barracks", 3050, 900, "townhall"], ["orc_hut", 4950, 900, "townhall"], ["orc_hut", 2750, 1100, "townhall"], ["orc_hut", 5240, 1120, "townhall"], ["orc_tower", 3780, 1400, "townhall"], ["orc_tower", 4220, 1400, "townhall"],
	]


## Both farms, the market square, the army base in the east and the long street to the gate.
static func _roads_amsterdam() -> Array:
	return [
		PackedVector2Array([Vector2(2600, 8620), Vector2(3100, 8420), Vector2(3800, 8250), Vector2(4350, 7800), Vector2(4500, 7400), Vector2(4500, 7050), Vector2(4520, 6600), Vector2(4640, 6100), Vector2(4560, 5500), Vector2(4600, 5000), Vector2(4650, 4500), Vector2(4700, 4020), Vector2(4950, 3560), Vector2(5380, 3280), Vector2(5400, 3080), Vector2(5420, 2700), Vector2(5620, 2200), Vector2(5600, 1560), Vector2(5600, 820)]),
		PackedVector2Array([Vector2(2500, 8500), Vector2(2100, 8050), Vector2(1750, 7500), Vector2(1700, 7050), Vector2(1760, 6650), Vector2(2300, 6020), Vector2(2900, 6020), Vector2(3500, 6230), Vector2(4050, 6130), Vector2(4640, 6100)]),
		PackedVector2Array([Vector2(1800, 7650), Vector2(1450, 7780), Vector2(1150, 7790)]),
		PackedVector2Array([Vector2(3300, 8380), Vector2(3850, 8620), Vector2(4350, 8720), Vector2(5150, 8520), Vector2(6050, 8330), Vector2(6900, 8200), Vector2(7600, 8180), Vector2(7950, 8110), Vector2(7560, 7500), Vector2(7500, 7050), Vector2(7420, 6600), Vector2(7000, 6050)]),
		PackedVector2Array([Vector2(4450, 7600), Vector2(4950, 7680), Vector2(5450, 7640)]),
		PackedVector2Array([Vector2(4560, 5700), Vector2(5300, 5820), Vector2(6200, 5950), Vector2(7000, 6050), Vector2(7650, 6450), Vector2(8100, 6590), Vector2(8450, 6560)]),
		PackedVector2Array([Vector2(1760, 6650), Vector2(1300, 6420), Vector2(900, 6340)]),
		PackedVector2Array([Vector2(2300, 6020), Vector2(1700, 5450), Vector2(1500, 5000), Vector2(1420, 4600), Vector2(1150, 4320), Vector2(1250, 3900), Vector2(1330, 3520), Vector2(1800, 3400), Vector2(2180, 3250), Vector2(2200, 3080), Vector2(2260, 2800), Vector2(2550, 2370), Vector2(1800, 2250), Vector2(1050, 2220)]),
		PackedVector2Array([Vector2(1420, 4600), Vector2(2200, 4420), Vector2(2950, 4350), Vector2(3800, 4180), Vector2(4700, 4020)]),
		PackedVector2Array([Vector2(7000, 6050), Vector2(7600, 5450), Vector2(7700, 5000), Vector2(7800, 4650), Vector2(8200, 4420), Vector2(8450, 3900), Vector2(8480, 3420), Vector2(7900, 3400), Vector2(7520, 3280), Vector2(7500, 3080), Vector2(7440, 2750), Vector2(7400, 2330)]),
		PackedVector2Array([Vector2(4700, 4020), Vector2(5500, 3980), Vector2(6200, 3900), Vector2(6750, 3780), Vector2(7400, 4100), Vector2(7800, 4650)]),
		PackedVector2Array([Vector2(7400, 2330), Vector2(6700, 2080), Vector2(6100, 1950), Vector2(5610, 1950), Vector2(5000, 2150), Vector2(4450, 2420), Vector2(3500, 2480), Vector2(2550, 2370)]),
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
	"rizhon": [["logs", 3730, 7558], ["cart", 4200, 7528], ["crates", 4155, 7388], ["hay", 3800, 7498], ["wagon", 1943, 5011], ["hay", 2098, 5221], ["hay", 2133, 5246], ["sack", 2483, 5161], ["crates", 5294, 3315], ["sack", 5324, 3340], ["cart", 5644, 3355], ["blocks", 5224, 3165], ["crate", 5694, 3185],
		["spikes", 3820, 1680], ["spikes", 4180, 1680], ["spikes", 3730, 1660], ["spikes", 4270, 1660], ["spikes", 3400, 1660], ["spikes", 4600, 1660], ["logs_b", 4330, 1020], ["blocks", 3660, 980], ["crates", 3200, 1000], ["wagon", 5080, 1010], ["cart", 4085, 5873], ["wagon", 3867, 4429]],
	"amsterdam": [["logs", 2320, 8680], ["cart", 2810, 8650], ["crates", 2760, 8510], ["hay", 2400, 8620], ["wagon", 1930, 6010], ["hay", 2110, 6120], ["hay", 2140, 6145], ["sack", 2470, 6070], ["wagon", 7380, 6080], ["hay", 6870, 6190], ["hay", 7180, 6200], ["sack", 7150, 6110],
		["crates", 4540, 4070], ["sack", 4570, 4095], ["cart", 4890, 4110], ["blocks", 4450, 3930], ["crate", 4950, 3950], ["crates", 4430, 4130], ["wagon", 5000, 4180],
		["target", 7260, 2340], ["target", 7320, 2315], ["target", 7540, 2320], ["spikes", 7220, 2680], ["spikes", 7310, 2700], ["spikes", 7490, 2700], ["spikes", 7580, 2670], ["logs_b", 7760, 2360], ["blocks", 7070, 2330],
		["spikes", 5420, 1750], ["spikes", 5780, 1750], ["spikes", 5330, 1730], ["spikes", 5870, 1730], ["logs_b", 5930, 1080], ["blocks", 5260, 1040], ["crates", 5330, 900], ["cart", 5880, 920], ["cart", 4560, 5230], ["wagon", 4400, 7260]],
	"bomboklat": [["logs", 880, 5330], ["cart", 1350, 5300], ["crates", 1310, 5160], ["hay", 940, 5270], ["wagon", 2370, 4860], ["hay", 2560, 4870], ["hay", 2850, 4860], ["sack", 2860, 4760],
		["crates", 990, 3450], ["sack", 1020, 3475], ["cart", 1340, 3490], ["blocks", 920, 3300], ["crate", 1390, 3320], ["wagon", 1440, 3560],
		["target", 2560, 3410], ["target", 2620, 3385], ["target", 2840, 3390], ["spikes", 2520, 3640], ["spikes", 2610, 3660], ["spikes", 2790, 3660], ["spikes", 2880, 3640], ["logs_b", 3040, 3420],
		["blocks", 980, 2060], ["blocks", 1310, 2090], ["logs_b", 1400, 2020], ["crates", 1000, 2140], ["stones", 1250, 2180], ["stones_b", 900, 2020], ["spikes", 1040, 2290], ["spikes", 1260, 2290],
		["spikes", 2170, 1630], ["spikes", 2530, 1630], ["spikes", 2080, 1610], ["spikes", 2620, 1610], ["logs_b", 2680, 1080], ["blocks", 2010, 1040], ["crates", 2080, 900], ["cart", 2630, 920]]}
