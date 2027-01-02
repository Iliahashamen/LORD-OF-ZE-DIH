class_name Sim
extends RefCounted
## Simulation of one town. Fixed 20 ticks per second, seeded, changed only through cmd().
## It knows nothing about nodes: the view interpolates it and Bus carries events out.

class Unit:
	var id: int
	var kind: String
	var team: int
	var sq: Squad
	var pos: Vector2
	var prev: Vector2
	var hp: float
	var max_hp: float
	var atk: float
	var armor: float
	var reach: float      # 0 = melee
	var speed: float
	var r: float
	var cd: float = 0.0
	var tgt: Unit = null
	var tgt_b: Bld = null
	var slot := Vector2.ZERO
	var goal := Vector2.INF
	var path: PackedVector2Array
	var pi := 0
	var repath := 0.0
	var los := false
	var stuck := 0.0      # seconds spent trying to reach the slot without getting closer
	var near_d := 1e9     # closest the unit has been to its slot
	var rest := -1.0      # distance to the slot when it settled, -1 while under way
	var dir := 6          # 0 e, 1 se, 2 s, 3 sw, 4 w, 5 nw, 6 n, 7 ne
	var anim := "idle"
	var anim_t := 0.0
	var wind := -1.0      # time until the started blow lands
	var kick := Vector2.ZERO
	var air := 0.0        # seconds left thrown in the air
	var air0 := 1.0
	var alive := true
	var job := 0.0

class Squad:
	var id: int
	var kind: String
	var team: int
	var units: Array[Unit] = []
	var size0: int
	var xp := 0
	var rank := 0
	var order := "idle"   # idle, move, attack_move, attack, hold, build
	var goal := Vector2.ZERO
	var tgt_sq := -1
	var tgt_b := -1
	var home := ""        # orc garrison district
	var raid := false
	var alarm := false            # raiders are near: leave the post and meet them
	var think := 0.0
	var near: Array[Squad] = []
	var center := Vector2.ZERO
	var combat := 0.0
	var foe := -1         # squad that last hurt us
	var foe_t := 0.0
	var post := Vector2.INF   # where an orc garrison squad returns to
	var after := Vector2.INF  # goal beyond the wall, resumed once the gate falls
	var after_b := -1
	var asleep := false   # a guard with nobody near: only his breathing is counted
	var from := -1        # squad this lone man was taken from

class Bld:
	var id: int
	var kind: String
	var team: int
	var pos: Vector2
	var tier := 0
	var hp: float
	var max_hp: float
	var progress := 1.0
	var queue: Array = []
	var train_t := 0.0
	var worker_name := ""
	var district := ""
	var cd := 0.0
	var acc := 0.0
	var paid: Dictionary = {}
	var costs: Array = []     # price paid for each queued squad
	var rich := false         # stands on a rich spot
	var work := 0.0           # how far the upgrade is
	var paid_up: Dictionary = {}     # price of the upgrade under way
	var mend := false         # being repaired
	func rect(grow := 0.0) -> Rect2:
		var d: Dictionary = Defs.BUILDINGS[kind]
		return Rect2(pos.x - d.w * 0.5, pos.y - d.h * 0.5, d.w, d.h).grow(grow)
	func near_point(p: Vector2) -> Vector2:
		var q := rect()
		return Vector2(clampf(p.x, q.position.x, q.end.x), clampf(p.y, q.position.y, q.end.y))

const DT := Defs.TICK
const RAIDER_CAP := 45
const DYSON_WAIT := 40.0

var rng := RandomNumberGenerator.new()
var tick := 0
var state := "play"
var difficulty := "normal"
var res := {}
var income := {}
var pop := 0
var pop_cap := 0
var xp := 0
var level := 1
var points := 0
var tree := {}
var gear := {}
var items := {}
var captured: Array = []
var stage := {}
var capture_t := 0.0
var hold_left := 0.0
var lost_t := 0.0
var counter_i := 0
var grace := 100.0
var roar_cd := 0.0
var roar_t := 0.0
var boss_hp := -1.0
var gate_hp := 1.0
var hall_hp := 1.0
var frenzy := false
var units: Array[Unit] = []
var squads := {}
var buildings := {}
var shots: Array = []        # {a, b, t, dur, atk, team, tgt, bld, kind, splash, kb, src}
var boosts := {}             # name: seconds left
var loot: Array = []         # treasures in the wild: [id, name, place]
var loot_t := 90.0           # the first steps are enough to learn before that
var loot_bag: Array = []
var respawn: Array = []      # [kind, seconds]
var ai := {"gold": 120.0, "raid": 210.0, "think": 0.0, "raids": 0, "earned": 0.0, "spent": 0.0, "fill": 0.0, "invest": 60.0, "extra": 0, "up": 0, "call": 12.0, "calls": 0, "refills": 0, "patrol": 0}
var stats := {"killed": 0, "lost": 0, "built": 0, "trained": 0}
var dead: Array[Unit] = []   # bodies for the view, dropped after 12 s
var grid := AStarGrid2D.new()
var decor: Array = []
var flat: Array = []             # places the player has made flat, in order
var _next := 1
var _cmds: Array = []
const NEAR := 40.0               # side of a square in which men look for neighbours
var _paths := 0
var _shared := {}               # path searches of this tick
var _fx := {"aura": 0.05, "pop": 0.0, "roar_cd": 0.0, "army_hp": 0.0, "army_atk": 0.0, "army_armor": 0.0, "hero": 0.0, "income": 0.0, "train_cost": 0.0, "train_time": 0.0, "speed": 0.0, "build": 0.0, "blast": 0.0}
var _alarm := 0.0
var _dyson: Unit = null
var _base: PackedByteArray      # natural obstacles only
var _solid: PackedByteArray     # what the grid holds now
var _ready := false
var _wall := 1232.0             # troops above this line are behind the wall
var town := "rizhon"
var taken: Array = []           # towns conquered earlier, they pay tribute
var _zone := "farms"            # district being captured
var found := {}                 # places off the road that are done: id -> true
var seen: PackedByteArray       # dark map: 255 where somebody of ours has been near
var vis: PackedByteArray        # 255 where somebody of ours looks right now
var fog_w := 0
var fog_h := 0
var seen_n := 0                 # squares uncovered, for the percentage
var _fixed: PackedByteArray     # what the buildings see
var _fixed_key := 0
var _noise: FastNoiseLite
var _seal_key := ""
var _seal := false


## carry: what DYSON brings from the last town {level, xp, points, tree, gear, items, taken}.
func _init(diff := "normal", snap := {}, p_town := "rizhon", carry := {}) -> void:
	town = snap.get("town", p_town)
	Defs.use_town(town)
	_wall = Defs.WALL_Y - 8.0
	for d: String in Defs.DISTRICT_ORDER:
		stage[d] = 0
	var m := MapRizhon.build()
	decor = m.decor
	grid.region = Rect2i(0, 0, MapRizhon.W, MapRizhon.H)
	grid.cell_size = Vector2(MapRizhon.CELL, MapRizhon.CELL)
	grid.offset = grid.cell_size * 0.5
	grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	grid.update()
	_base = m.solid
	_solid.resize(_base.size())
	fog_w = int(ceilf(Defs.MAP.x / Defs.FOG))
	fog_h = int(ceilf(Defs.MAP.y / Defs.FOG))
	seen.resize(fog_w * fog_h)
	vis.resize(fog_w * fog_h)
	if snap.has("raw"):
		_restore(snap)
	else:
		difficulty = diff
		rng.seed = 1789
		_new_game(carry)
		_refresh_fx()
	for k: String in ["speed", "build"]:
		_fx[k] = _fx.get(k, 0.0)           # saves from before the relics
	_recount()
	_look()


func _new_game(carry: Dictionary) -> void:
	res = Defs.START_RES.duplicate()
	for k: String in ["level", "xp", "points", "tree", "gear", "items", "taken"]:
		if carry.has(k):
			set(k, carry[k].duplicate() if carry[k] is Dictionary or carry[k] is Array else carry[k])
	if not carry.is_empty():
		for k: String in res:
			res[k] *= 2
	_add_building("camp", Defs.CAMP_POS, 0)
	for b: Array in MapRizhon.orc_buildings():
		var o := _add_building(b[0], Vector2(b[1], b[2]), 1)
		o.district = b[3]
	for id: String in Defs.PLACES:
		for b: Array in Defs.PLACES[id].get("bld", []):
			_add_building(b[0], Defs.PLACES[id].pos + Vector2(b[1], b[2]), 1).district = "p:" + id
	_ready = true
	_rebuild_grid()
	_dyson = _spawn_squad("dyson", 0, Defs.CAMP_POS + Vector2(25, 195)).units[0]
	var i := 0
	for k: String in Defs.TOWNS[town].start:
		_spawn_squad(k, 0, Defs.CAMP_POS + [Vector2(185, 115), Vector2(-100, 190), Vector2(215, 0), Vector2(60, 250), Vector2(-240, 120), Vector2(240, 230)][i])
		i += 1
	for u in units:
		u.dir = 2                    # they look at the player
	for d: String in Defs.DISTRICT_ORDER:
		for g: Array in Defs.DISTRICTS[d].garrison:
			var s := _spawn_squad(g[0], 1, Defs.DISTRICTS[d].pos + Vector2(g[1], g[2]))
			s.home = d
			s.post = s.goal
	for id: String in Defs.PLACES:
		for g: Array in Defs.PLACES[id].get("guard", []):
			var s := _spawn_squad(g[0], 1, Defs.PLACES[id].pos + Vector2(g[1], g[2]))
			s.home = "p:" + id
			s.post = s.goal


# ---------------------------------------------------------------- queries

func can_afford(cost: Dictionary) -> bool:
	return _missing(cost) == ""


func _missing(cost: Dictionary) -> String:
	for k: String in cost:
		if res[k] < cost[k]:
			return "err_" + k
	return ""


func build_block(kind: String) -> String:
	if kind == "flatten":
		return _missing(Defs.FLAT.cost)
	var d: Dictionary = Defs.BUILDINGS[kind]
	if d.has("unlock") and not captured.has(d.unlock) or not Defs.open(d):
		return "err_locked"
	return _missing(d.cost)


func unit_cost(kind: String) -> Dictionary:
	var c: Dictionary = Defs.UNITS[kind].cost.duplicate()
	c.gold = int(round(c.gold * (1.0 + _fx.train_cost)))
	return c


func train_block(bid: int, kind: String) -> String:
	var b: Bld = buildings.get(bid)
	if b == null or b.progress < 1.0 or not kind in Defs.trains(b.kind):
		return "err_locked"
	if b.queue.size() >= 5:
		return "err_queue"
	if pop + int(Defs.UNITS[kind].pop) > pop_cap:
		return "err_most" if pop_cap >= Defs.MOST else "err_pop"
	return _missing(unit_cost(kind))


func upgrade_cost(bid: int) -> Dictionary:
	var b: Bld = buildings.get(bid)
	if b == null or b.team != 0 or b.progress < 1.0 or b.tier >= Defs.MAX_TIER - 1 or not Defs.BUILDINGS[b.kind].has("cost"):
		return {}
	var out := {}
	var c: Dictionary = Defs.BUILDINGS[b.kind].cost
	for k: String in c:
		out[k] = int(round(c[k] * Defs.UPGRADE_MULT[b.tier + 1]))
	return out


func upgrade_block(bid: int) -> String:
	if buildings.has(bid) and not buildings[bid].paid_up.is_empty():
		return "err_busy"
	var c := upgrade_cost(bid)
	return "err_max" if c.is_empty() else _missing(c)


## Gold only, and the less is broken the less it costs.
func repair_cost(bid: int) -> Dictionary:
	var b: Bld = buildings.get(bid)
	if b == null or b.team != 0 or b.progress < 1.0 or b.hp > b.max_hp * 0.98:
		return {}
	return {"gold": maxi(5, int(round(Defs.BUILDINGS[b.kind].get("cost", {}).get("gold", 100) * 0.4 * (1.0 - b.hp / b.max_hp) / 5.0)) * 5)}


func tree_block(node: String) -> String:
	if tree.has(node):
		return "err_owned"
	var d: Dictionary = Defs.TREE[node]
	for o: String in Defs.TREE:
		if Defs.TREE[o].branch == d.branch and Defs.TREE[o].tier == d.tier - 1 and not tree.has(o):
			return "err_tier"
	return "" if points > 0 else "err_points"


func gear_block(id: String) -> String:
	if gear.has(id):
		return "err_owned"
	var d: Dictionary = Defs.GEAR[id]
	if not Defs.open(d) or d.has("unlock") and not captured.has(d.unlock) and not (d.has("of") and Defs.stage_no() > int(d.of)):
		return "err_locked"
	var smith := false
	for b: Bld in buildings.values():
		smith = smith or b.kind == "smithy" and b.progress >= 1.0
	return _missing(d.cost) if smith else "err_smithy"


func prod(bid: int) -> Dictionary:
	var b: Bld = buildings.get(bid)
	var out := {}
	if b == null or b.progress < 1.0 or b.team != 0:      # attacked or not, it brings its share: the workers hide inside
		return out
	var p: Dictionary = Defs.BUILDINGS[b.kind].get("prod", {})
	for k: String in p:
		out[k] = int(round(p[k][b.tier] * (1.0 + _fx.income) * (Defs.RICH if b.rich else 1.0)))
	return out


func squad_hp(id: int) -> float:
	var s: Squad = squads.get(id)
	if s == null:
		return 0.0
	var h := 0.0
	for u in s.units:
		h += u.hp / u.max_hp
	return h / s.size0


## The district the player is busy with: the one held or entered now, else the next in order.
func current_district() -> String:
	if stage.townhall > 0 and hold_left <= 0.0 and not captured.has("townhall"):
		return "townhall"
	return _zone_now()


## Nobody tells where the enemy lives: it has to be found.
func district_seen(d: String) -> bool:
	if captured.has(d):
		return true
	if d == "townhall":
		return is_seen(Defs.HALL_POS) or is_seen(Defs.GATE_POS)
	return Defs.DISTRICTS.has(d) and is_seen(Defs.DISTRICTS[d].pos)


## What to go for: the current one, or any other that was found before it.
func goal_district() -> String:
	var d := current_district()
	if not district_seen(d):
		for o: String in Defs.DISTRICT_ORDER:
			if o != "townhall" and not captured.has(o) and district_seen(o):
				return o
	return d


func _zone_now() -> String:
	if _zone != "" and not captured.has(_zone) and (stage[_zone] == 1 or capture_t > 0.0):
		return _zone
	for d: String in Defs.DISTRICT_ORDER:
		if not captured.has(d):
			return d
	return ""


func objective() -> Array:
	if state != "play":
		return ["obj_won", []]
	if hold_left > 0.0:
		return ["obj_hold", [int(ceil(hold_left))]]
	var d := goal_district()
	if stats.trained > 0 and not district_seen(d):
		return ["obj_find", []]
	match d:
		"farms":
			if stage.farms > 0 or captured.size() > 0:
				return ["obj_farms", []]
			var works := false
			var school := false
			for b: Bld in buildings.values():
				if b.team == 0:
					works = works or b.kind != "camp" and Defs.BUILDINGS[b.kind].has("works")
					school = school or not Defs.trains(b.kind).is_empty()
			if not works:
				return ["obj_build", []]
			return ["obj_farms", []] if stats.trained > 0 else (["obj_army", []] if school else ["obj_school", []])
		"market":
			return ["obj_market", []]
		"farms2", "armybase":
			return ["obj_" + d, []]
		"townhall":
			return [["obj_gate", "obj_boss", "obj_hall"][mini(2, stage.townhall)], []]
	return ["obj_won", []]


func power(team: int, home := "") -> float:
	var p := 0.0
	for u in units:
		if u.team == team and (home == "" or u.sq.home == home):
			p += sqrt(u.hp * u.atk * (1.0 + u.armor * 0.1)) * (1.15 if u.reach > 0.0 else 1.0)
	return p


func power_hint(d: String) -> String:
	var foe := power(1, d) + (260.0 if d == "townhall" else 0.0)
	var r := power(0) / maxf(1.0, foe)
	return "hint_strong" if r > 1.35 else ("hint_even" if r > 0.85 else "hint_weak")


func in_territory(p: Vector2) -> bool:
	for d: String in captured:
		if p.distance_to(Defs.DISTRICTS[d].pos) < Defs.DISTRICTS[d].radius:
			return true
	for b: Bld in buildings.values():
		if b.team == 0 and b.progress >= 1.0 and b.kind in ["camp", "humanhall", "tower"] and p.distance_to(b.pos) < Defs.BUILDINGS[b.kind].radius:
			return true
	return false


## Nothing can be put up this close to the enemy: p is too near to a house of his, or to men of his that are in sight.
func near_foe(p: Vector2) -> bool:
	for b: Bld in buildings.values():
		if b.team == 1 and b.pos.distance_to(p) < Defs.FOE_NEAR and is_seen(b.pos):
			return true
	for s: Squad in squads.values():
		if s.team == 1 and not s.units.is_empty() and s.center.distance_to(p) < Defs.FOE_NEAR - 80.0 and is_visible(s.center):
			return true
	return false


## Anywhere our men have been, except next to the enemy. skip: a building that is about to move and does not stand in its own way.
func place_error(kind: String, p: Vector2, skip := -1) -> String:
	if kind == "flatten":
		return flat_error(p)
	var d: Dictionary = Defs.BUILDINGS[kind]
	var q := Rect2(p.x - d.w * 0.5, p.y - d.h * 0.5, d.w, d.h)
	if not is_seen(p):
		return "err_dark"
	if p.y < _wall + 80.0 and not captured.has("townhall") or near_foe(p):
		return "err_foe"
	var own := {}
	for b: Bld in buildings.values():
		if b.id == skip:
			for c in _cells(b.rect(-4.0)):
				own[c] = true
		elif b.rect(22.0).intersects(q):
			return "err_place"
	var a := Vector2i(q.position / 32.0)
	var z := Vector2i(q.end / 32.0)
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			if solid(Vector2i(x, y)) and not own.has(Vector2i(x, y)):
				return "err_rough" if _rough(Vector2i(x, y)) else "err_place"
	if absf(p.x - Defs.CAMP_POS.x) < 50.0 + d.w * 0.5 and p.y < Defs.CAMP_POS.y - 60.0:
		return "err_place"   # the main road stays open
	return "err_place" if _seals(q.grow(-4.0)) else ""


## Woods or stony ground, which could be made flat.
func _rough(c: Vector2i) -> bool:
	if _noise == null:
		_noise = MapRizhon.noise()
	return grid.region.has_point(c) and _base[c.y * MapRizhon.W + c.x] == 1 and MapRizhon.can_level((Vector2(c) + Vector2(0.5, 0.5)) * MapRizhon.CELL, _noise)


## Squares in a circle that are blocked now and would be free.
func _rough_in(p: Vector2) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	var r: float = Defs.FLAT.r
	var a := cell(p - Vector2(r, r))
	var z := cell(p + Vector2(r, r))
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			if (Vector2(x + 0.5, y + 0.5) * MapRizhon.CELL).distance_to(p) < r and _rough(Vector2i(x, y)):
				out.append(Vector2i(x, y))
	return out


func flat_error(p: Vector2) -> String:
	if not is_seen(p):
		return "err_dark"
	if p.y < _wall + 80.0 and not captured.has("townhall") or near_foe(p):
		return "err_foe"
	return "err_flat" if _rough_in(p).is_empty() else ""


## The ground itself: squares become free, and what stood there is gone.
func _level(p: Vector2) -> void:
	for c in _rough_in(p):
		_base[c.y * MapRizhon.W + c.x] = 0
	decor = decor.filter(func(d: Array) -> bool: return (d[1] as Vector2).distance_to(p) >= Defs.FLAT.r)


## The rich spot, already cleared, on which this building would bring double. "" when there is none.
func rich_at(kind: String, p: Vector2) -> String:
	for id: String in Defs.PLACES:
		var o: Dictionary = Defs.PLACES[id]
		if o.kind == "rich" and found.has(id) and o.res == Defs.BUILDINGS[kind].get("works", "") and p.distance_to(o.pos) < Defs.RICH_R:
			return id
	return ""


## Would a building here cut a real piece of the map off? Small pockets are fine: they get filled.
func _seals(q: Rect2) -> bool:
	var a := cell(q.position) - Vector2i.ONE
	var z := cell(q.end) + Vector2i.ONE
	var key := "%s %s %d" % [a, z, buildings.size()]
	if key == _seal_key:
		return _seal
	_seal_key = key
	_seal = false
	if _ring_open(q):
		return false
	# Look at the pieces around the footprint: pockets are fine, bigger pieces must still find a way to each other.
	var mine := _cells(q)
	var were: Array[bool] = []
	for c in mine:
		were.append(solid(c))
		if grid.region.has_point(c):
			grid.set_point_solid(c)
	var first := Vector2i(-1, -1)
	for piece: Array in _pieces(q, 15):
		if piece.size() < 15:
			continue
		if first.x < 0:
			first = piece[0]
		elif grid.get_id_path(first, piece[0]).is_empty():
			_seal = true
			break
	for i in mine.size():
		if grid.region.has_point(mine[i]):
			grid.set_point_solid(mine[i], were[i])
	return _seal


## Free ground touching a footprint, in connected pieces of at most n cells.
func _pieces(q: Rect2, n: int) -> Array:
	var a := cell(q.position) - Vector2i.ONE
	var z := cell(q.end) + Vector2i.ONE
	var done := {}
	var out: Array = []
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			var c := Vector2i(x, y)
			if done.has(c) or solid(c):
				continue
			var got: Array = [c]
			var i := 0
			done[c] = true
			while i < got.size() and got.size() < n:
				for m: Vector2i in [got[i] + Vector2i.LEFT, got[i] + Vector2i.RIGHT, got[i] + Vector2i.UP, got[i] + Vector2i.DOWN]:
					if not done.has(m) and not solid(m):
						done[m] = true
						got.append(m)
				i += 1
			out.append(got)
	return out


## Cells covered by a footprint: those whose centre lies inside it.
func _cells(q: Rect2) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	var a := cell(q.position)
	var z := cell(q.end)
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			if x >= 0 and y >= 0 and x < MapRizhon.W and y < MapRizhon.H and q.has_point((Vector2(x, y) + Vector2(0.5, 0.5)) * 32.0):
				out.append(Vector2i(x, y))
	return out


## True when the free cells around a footprint still touch each other, so nothing is cut off.
func _ring_open(q: Rect2) -> bool:
	var a := cell(q.position) - Vector2i(2, 2)
	var z := cell(q.end) + Vector2i(2, 2)
	var mine := {}
	for c in _cells(q):
		mine[c] = true
	var free := {}
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			var c := Vector2i(x, y)
			if not mine.has(c) and not solid(c):
				free[c] = true
	if free.is_empty():
		return false
	var todo: Array = [free.keys()[0]]
	var seen := {todo[0]: true}
	while not todo.is_empty():
		var c: Vector2i = todo.pop_back()
		for n: Vector2i in [c + Vector2i.LEFT, c + Vector2i.RIGHT, c + Vector2i.UP, c + Vector2i.DOWN]:
			if free.has(n) and not seen.has(n):
				seen[n] = true
				todo.append(n)
	return seen.size() == free.size()


## The ground of a building that is gone opens again, and with it the pockets it had closed off.
func _free_cells(b: Bld) -> void:
	var under := {}
	for o: Bld in buildings.values():
		if o.kind != "gate" and absf(o.pos.x - b.pos.x) < 700.0 and absf(o.pos.y - b.pos.y) < 600.0:
			for c in _cells(o.rect(-4.0)):
				under[c] = true
	var w := MapRizhon.W
	var got: Array[Vector2i] = []
	var done := {}
	for c in _cells(b.rect(-4.0)):
		if _base[c.y * w + c.x] == 0 and not under.has(c):
			got.append(c)
			done[c] = true
	var i := 0
	while i < got.size() and i < 400:
		for n: Vector2i in [got[i] + Vector2i.LEFT, got[i] + Vector2i.RIGHT, got[i] + Vector2i.UP, got[i] + Vector2i.DOWN]:
			if not done.has(n) and grid.region.has_point(n) and solid(n) and _base[n.y * w + n.x] == 0 and not under.has(n):
				done[n] = true
				got.append(n)
		i += 1
	for c in got:
		_solid[c.y * w + c.x] = 0
		grid.set_point_solid(c, false)
	if not got.is_empty():
		for piece: Array in _pieces(b.rect(-4.0), 15):
			if piece.size() < 15:
				for c: Vector2i in piece:
					_solid[c.y * w + c.x] = 1
					grid.set_point_solid(c)
		if grid.get_id_path(cell(Defs.CAMP_POS + Vector2(0, -220)), got[0]).is_empty() and gate_hp <= 0.0:
			_rebuild_grid()
	_clear_men()


func _in_gate(i: int) -> bool:
	return absf((i % MapRizhon.W + 0.5) * 32.0 - Defs.GATE_POS.x) < 62.0 and absi(i / MapRizhon.W - int(_wall / 32.0)) <= 1


## 1 for every cell that can be walked to from the camp, the gate counting as open.
func _flood(g: PackedByteArray) -> PackedByteArray:
	var w := MapRizhon.W
	var out := PackedByteArray()
	out.resize(g.size())
	var todo := PackedInt32Array()
	todo.resize(g.size() + 4)
	todo[0] = cell(Defs.CAMP_POS + Vector2(0, -220)).y * w + int(Defs.CAMP_POS.x / 32.0)
	out[todo[0]] = 1
	var n := 1
	while n > 0:
		n -= 1
		var i := todo[n]
		for j: int in [i - 1, i + 1, i - w, i + w]:
			if j >= 0 and j < g.size() and out[j] == 0 and (g[j] == 0 or _in_gate(j)):
				out[j] = 1
				todo[n] = j
				n += 1
	return out


## The grid is a pure function of the map, the buildings and the gate, so a loaded game matches exactly.
func _rebuild_grid() -> void:
	if not _ready:
		return
	var w := MapRizhon.W
	var g := _base.duplicate()
	for b: Bld in buildings.values():
		if b.kind == "gate":
			continue
		for c in _cells(b.rect(-4.0)):
			g[c.y * w + c.x] = 1
	# The gate towers stay; the opening between them is free once the gate is down.
	var gc := cell(Vector2(Defs.GATE_POS.x, _wall))
	for y in range(gc.y - 1, gc.y + 2):
		for x in range(gc.x - 3, gc.x + 3):
			g[y * w + x] = 0 if gate_hp <= 0.0 and _in_gate(y * w + x) else 1
	var open := _flood(g)
	for i in g.size():
		var v := 1 if g[i] == 1 or open[i] == 0 else 0
		if v != _solid[i]:
			_solid[i] = v
			grid.set_point_solid(Vector2i(i % w, i / w), v == 1)
	_clear_men()


func _clear_men() -> void:
	for u in units:
		if solid(cell(u.pos)):
			_eject(u)


## Whoever stands where a building rises steps out over its nearest edge.
func _eject(u: Unit) -> void:
	var p := u.pos
	for b: Bld in buildings.values():
		var q := b.rect(14.0)
		if q.has_point(p):
			var l := p.x - q.position.x
			var r := q.end.x - p.x
			var t := p.y - q.position.y
			var d := q.end.y - p.y
			var m := minf(minf(l, r), minf(t, d))
			p = Vector2(q.position.x, p.y) if m == l else (Vector2(q.end.x, p.y) if m == r else (Vector2(p.x, q.position.y) if m == t else Vector2(p.x, q.end.y)))
			break
	u.pos = free_near(p)
	u.goal = Vector2.INF
	u.rest = -1.0


## The closed wall parts the field: nobody aims or walks across it.
func _blocked(a: Vector2, b: Vector2) -> bool:
	return gate_hp > 0.0 and (a.y < _wall) != (b.y < _wall)


func _home_pos() -> Vector2:
	for b: Bld in buildings.values():
		if b.kind == "camp":
			return Defs.CAMP_POS + Vector2(0, 118)
	return Defs.HALL_POS + Vector2(0, 150)


func solid(c: Vector2i) -> bool:
	return not grid.region.has_point(c) or grid.is_point_solid(c)


func cell(p: Vector2) -> Vector2i:
	return Vector2i(p / 32.0)


func free_near(p: Vector2) -> Vector2:
	p = p.clamp(Vector2(40, 40), Defs.MAP - Vector2(40, 40))
	var c := cell(p)
	if not solid(c):
		return p
	for r in range(1, 26):
		var best := Vector2.INF
		for y in range(-r, r + 1):
			for x in range(-r, r + 1):
				if maxi(absi(x), absi(y)) != r or solid(c + Vector2i(x, y)):
					continue
				var q := (Vector2(c + Vector2i(x, y)) + Vector2(0.5, 0.5)) * 32.0
				if best == Vector2.INF or q.distance_squared_to(p) < best.distance_squared_to(p):
					best = q
		if best != Vector2.INF:
			return best
	return Defs.CAMP_POS + Vector2(0, -120)


# ---------------------------------------------------------------- commands

func cmd(c: Dictionary) -> void:
	_cmds.append(c)


func _apply(c: Dictionary) -> void:
	match str(c.t):
		"move", "attack_move":
			_order_group(c.ids, c.t, c.pos)
		"attack":
			var foe: Squad = squads.get(int(c.get("sq", -1)))
			var tb: Bld = buildings.get(int(c.get("b", -1)))
			if foe != null and foe.team == 0 or tb != null and tb.team == 0 or foe == null and tb == null:
				return
			if tb != null and tb.kind in ["orc_farmhouse", "orc_market"]:
				# these become ours, so the men clear the place instead of burning it
				_order_group(c.ids, "attack_move", tb.pos + Vector2(0, 120))
				return
			for s in _mine(c.ids):
				s.order = "attack"
				s.tgt_sq = foe.id if foe != null else -1
				s.tgt_b = tb.id if tb != null else -1
				s.after = Vector2.INF
				s.after_b = -1
				var at := foe.center if foe != null else tb.pos
				if _blocked(s.center, at) and not (tb != null and tb.kind == "orc_tower" and Defs.UNITS[s.kind].range > 0):
					s.after = at
					s.after_b = s.tgt_b
					_siege(s)
				_reset_units(s)
		"hold", "stop":
			for s in _mine(c.ids):
				s.order = "hold" if c.t == "hold" else "idle"
				s.goal = free_near(s.center)
				s.after = Vector2.INF
				s.after_b = -1
				_reset_units(s)
				for u in s.units:
					u.slot = u.pos - s.goal
		"place":
			var e := build_block(c.kind)
			if e == "":
				e = place_error(c.kind, c.pos)
			if e != "":
				Bus.toast.emit(e, [], "warn")
				return
			if c.kind == "flatten":
				_pay(Defs.FLAT.cost)
				_level(c.pos)
				flat.append(c.pos)
				_seal_key = ""
				_rebuild_grid()
				Bus.fx.emit("flatten", c.pos, {})
				Bus.fx.emit("bless", c.pos, {})
				Bus.sfx.emit("build", c.pos)
				return
			_pay(Defs.BUILDINGS[c.kind].cost)
			var b := _add_building(c.kind, c.pos, 0)
			b.progress = 0.0
			b.hp = b.max_hp * 0.25
			b.paid = Defs.BUILDINGS[c.kind].cost
			b.rich = rich_at(c.kind, c.pos) != ""
			Bus.fx.emit("bless", b.pos, {})
			Bus.fx.emit("build_dust", c.pos, {})
			Bus.sfx.emit("build", c.pos)
		"relocate":
			var b: Bld = buildings.get(c.b)
			if b == null or not can_move(b):
				return
			var e := place_error(b.kind, c.pos, b.id)
			if e != "":
				Bus.toast.emit(e, [], "warn")
				return
			_relocate(b, c.pos)
		"split":
			_split(squads.get(int(c.id)))
		"join":
			for s in _mine(c.ids):
				if s.from >= 0 and _join_to(s) != null:
					s.order = "join"
					_reset_units(s)
		"train":
			var e := train_block(c.b, c.kind)
			if e != "":
				Bus.toast.emit(e, [], "warn")
				return
			var cost := unit_cost(c.kind)
			_pay(cost)
			(buildings[c.b] as Bld).queue.append(c.kind)
			(buildings[c.b] as Bld).costs.append(cost)
			_recount()
		"cancel_train":
			var b: Bld = buildings.get(c.b)
			if b != null and not b.queue.is_empty():
				b.queue.pop_back()
				_refund(b.costs.pop_back(), 1.0)
				if b.queue.is_empty():
					b.train_t = 0.0
				_recount()
		"upgrade":
			var e := upgrade_block(c.b)
			if e != "":
				Bus.toast.emit(e, [], "warn")
				return
			var b: Bld = buildings[c.b]
			b.paid_up = upgrade_cost(c.b)
			b.work = 0.0
			_pay(b.paid_up)
			Bus.fx.emit("bless", b.pos, {})
			Bus.sfx.emit("build", b.pos)
		"cancel_upgrade":
			var b: Bld = buildings.get(c.b)
			if b != null and not b.paid_up.is_empty():
				_refund(b.paid_up, 1.0)
				b.paid_up = {}
				b.work = 0.0
		"repair":
			var cost := repair_cost(c.b)
			if cost.is_empty() or buildings[c.b].mend:
				return
			if _missing(cost) != "":
				Bus.toast.emit(_missing(cost), [], "warn")
				return
			_pay(cost)
			buildings[c.b].mend = true
			Bus.fx.emit("bless", buildings[c.b].pos, {})
			Bus.sfx.emit("build", buildings[c.b].pos)
		"demolish":
			var b: Bld = buildings.get(c.b)
			if b != null and b.team == 0 and not b.kind in ["camp", "humanhall"]:
				_refund(Defs.BUILDINGS[b.kind].get("cost", {}), 0.5 if b.paid or b.progress >= 1.0 else 1.0)
				for k: Dictionary in b.costs + [b.paid_up]:
					_refund(k, 1.0)
				_remove_building(b)
		"learn":
			if tree_block(c.node) == "":
				points -= 1
				tree[c.node] = true
				_refresh_fx()
				Bus.sfx.emit("level_up", Vector2.INF)
		"gear":
			var e := gear_block(c.id)
			if e != "":
				Bus.toast.emit(e, [], "warn")
				return
			_pay(Defs.GEAR[c.id].cost)
			gear[c.id] = true
			_refresh_fx()
			Bus.sfx.emit("build_done", Vector2.INF)
		"roar":
			if roar_cd <= 0.0 and _dyson != null and _dyson.alive:
				roar_cd = Defs.ROAR.cd + _fx.roar_cd
				roar_t = Defs.ROAR.dur
				Bus.fx.emit("roar", _dyson.pos, {})
				Bus.sfx.emit("roar", _dyson.pos)
		"yablaka":
			if items.get("yablaka", 0) <= 0 or _dyson == null or not _dyson.alive:
				Bus.toast.emit("err_yab", [], "warn")
				return
			items.yablaka -= 1
			for u in units:
				if u.team == 0 and u.pos.distance_to(_dyson.pos) < Defs.YABLAKA.radius:
					u.hp = minf(u.max_hp, u.hp + u.max_hp * Defs.YABLAKA.heal)
					Bus.fx.emit("heal", u.pos, {})
			Bus.sfx.emit("heal", _dyson.pos)


## One man leaves his squad and goes his own way.
func _split(s: Squad) -> void:
	if s == null or s.team != 0 or s.units.size() < 2 or s.kind == "dyson" or s.from >= 0:
		return
	var u: Unit = s.units[-1]
	s.units.erase(u)
	var n := Squad.new()
	n.id = _next
	_next += 1
	n.kind = s.kind
	n.team = 0
	n.size0 = 1
	n.rank = s.rank
	n.xp = s.xp
	n.from = s.id
	n.units.append(u)
	n.center = u.pos
	n.goal = free_near(u.pos + Vector2(0, 34))
	u.sq = n
	u.slot = Vector2.ZERO
	squads[n.id] = n
	_reset_units(n)
	Bus.squad_split.emit(n.id)


## The squad a lone man can go back to: his own, or the nearest of his kind with an empty place.
func _join_to(s: Squad) -> Squad:
	var best: Squad = null
	var bd := 1e12
	for o: Squad in squads.values():
		if o.team == 0 and o.kind == s.kind and o.from < 0 and o.units.size() < o.size0:
			var q := 0.0 if o.id == s.from else 1.0 + o.center.distance_squared_to(s.center)
			if q < bd:
				bd = q
				best = o
	return best


func _step_join(s: Squad) -> void:
	var o := _join_to(s)
	if o == null:
		s.order = "idle"
		s.goal = free_near(s.center)
		return
	s.goal = o.center
	if s.center.distance_to(o.center) < 110.0:
		for u in s.units:
			u.sq = o
			o.units.append(u)
		s.units.clear()
		squads.erase(s.id)
		_form(o, Vector2.UP)
		_reset_units(o)
		_recount()


func _mine(ids: Array) -> Array[Squad]:
	var out: Array[Squad] = []
	for id: int in ids:
		var s: Squad = squads.get(id)
		if s != null and s.team == 0:
			out.append(s)
	return out


## Squads keep their relative places in a compact block: heavy melee in front, archers behind.
func _order_group(ids: Array, order: String, p: Vector2) -> void:
	var list := _mine(ids)
	if list.is_empty():
		return
	var c := Vector2.ZERO
	for s in list:
		c += s.center
	c /= list.size()
	var face := (p - c).normalized() if p.distance_to(c) > 20.0 else Vector2.UP
	list.sort_custom(func(a: Squad, b: Squad) -> bool:
		var ra: float = Defs.UNITS[a.kind].range
		var rb: float = Defs.UNITS[b.kind].range
		return ra < rb if ra != rb else a.id < b.id)
	var small: Array[Squad] = []
	var big: Array[Squad] = []
	for s in list:
		(big if s.size0 > 1 or s.kind == "catapult" else small).append(s)
	if order == "move" and _blocked(c, p):
		order = "attack_move"
	var side := face.orthogonal()
	var cols := mini(3, maxi(1, big.size()))
	for i in big.size():
		var row := i / cols
		var in_row := mini(cols, big.size() - row * cols)
		_order_one(big[i], order, p + side * ((i % cols) - (in_row - 1) * 0.5) * 125.0 - face * row * 95.0, face)
	# Lone veterans: fighters lead the block, the archer and the healer stay behind it.
	var rear := small.filter(func(s: Squad) -> bool: return not big.is_empty() and Defs.UNITS[s.kind].range > 150)
	for i in rear.size():
		_order_one(rear[i], order, p + side * (i - (rear.size() - 1) * 0.5) * 60.0 - face * (((big.size() - 1) / cols) * 95.0 + 62.0), face)
	small = small.filter(func(s: Squad) -> bool: return not rear.has(s))
	for i in small.size():
		var row := i / 6
		var in_row := mini(6, small.size() - row * 6)
		_order_one(small[i], order, p + side * ((i % 6) - (in_row - 1) * 0.5) * 38.0 + face * (55.0 if not big.is_empty() else 0.0) - face * row * 38.0, face)


func _order_one(s: Squad, order: String, p: Vector2, face: Vector2) -> void:
	s.order = order
	s.goal = free_near(p)
	s.tgt_sq = -1
	s.tgt_b = -1
	s.after = Vector2.INF
	s.after_b = -1
	_form(s, face)
	if _blocked(s.center, s.goal):
		s.after = s.goal
		_siege(s)
	_reset_units(s)


## The way north is shut: break the gate first, then go on.
func _siege(s: Squad) -> void:
	s.order = "attack"
	s.tgt_sq = -1
	for b: Bld in buildings.values():
		if b.kind == "gate":
			s.tgt_b = b.id


func _reset_units(s: Squad) -> void:
	for u in s.units:
		u.tgt = null
		u.tgt_b = null
		u.goal = Vector2.INF
		u.rest = -1.0
		u.stuck = 0.0
		u.near_d = 1e9


## Assign formation slots so that soldiers cross as little as possible.
func _form(s: Squad, face: Vector2) -> void:
	var n := s.units.size()
	if n <= 1:
		for u in s.units:
			u.slot = Vector2.ZERO
		return
	var side := face.orthogonal()
	var cols := int(ceil(sqrt(n * 1.8)))
	var gap: float = s.units[0].r * 2.5
	var order := s.units.duplicate()
	order.sort_custom(func(a: Unit, b: Unit) -> bool: return a.pos.dot(face) > b.pos.dot(face))
	for row in range(0, int(ceil(n / float(cols)))):
		var line := order.slice(row * cols, (row + 1) * cols)
		line.sort_custom(func(a: Unit, b: Unit) -> bool: return a.pos.dot(side) < b.pos.dot(side))
		for i in line.size():
			var v := side * (i - (line.size() - 1) * 0.5) * gap - face * (row - 0.5) * gap
			# A slot behind a tree or inside a house moves in towards the squad's goal.
			while v.length() > 4.0 and not _walkable(s.goal, s.goal + v):
				v *= 0.75
			line[i].slot = v


func _pay(cost: Dictionary) -> void:
	for k: String in cost:
		res[k] -= cost[k]


func _refund(cost: Dictionary, f: float) -> void:
	for k: String in cost:
		res[k] += int(cost[k] * f)


# ---------------------------------------------------------------- creation

func _add_building(kind: String, p: Vector2, team: int) -> Bld:
	var b := Bld.new()
	b.id = _next
	_next += 1
	b.kind = kind
	b.pos = p
	b.team = team
	b.max_hp = Defs.BUILDINGS[kind].hp
	b.hp = b.max_hp
	if Defs.BUILDINGS[kind].has("works"):
		b.worker_name = Defs.CITIZEN_NAMES[rng.randi() % Defs.CITIZEN_NAMES.size()]
	buildings[b.id] = b
	if _ready and kind != "gate" and _ring_open(b.rect(-4.0)):
		for c in _cells(b.rect(-4.0)):       # the common case needs no look at the whole map
			_solid[c.y * MapRizhon.W + c.x] = 1
			grid.set_point_solid(c)
		_clear_men()
	elif _ready and kind != "gate":
		var q := b.rect(-4.0)
		for c in _cells(q):
			_solid[c.y * MapRizhon.W + c.x] = 1
			grid.set_point_solid(c)
		for piece: Array in _pieces(q, 15):
			if piece.size() < 15:                 # a pocket nobody can get out of
				for c: Vector2i in piece:
					_solid[c.y * MapRizhon.W + c.x] = 1
					grid.set_point_solid(c)
		_clear_men()
	else:
		_rebuild_grid()
	return b


func _remove_building(b: Bld) -> void:
	buildings.erase(b.id)
	b.hp = 0.0
	if b.kind != "gate" and _ready:
		_free_cells(b)
	else:
		_rebuild_grid()
	Bus.fx.emit("burn_stop", b.pos, {"id": b.id})
	Bus.fx.emit("stone_debris", b.pos, {})
	Bus.fx.emit("dust", b.pos, {"scale": 2.0})
	Bus.sfx.emit("collapse", b.pos)
	_recount()


func _make_squad(kind: String, team: int) -> Squad:
	var d: Dictionary = Defs.UNITS[kind]
	var s := Squad.new()
	s.id = _next
	_next += 1
	s.kind = kind
	s.team = team
	s.size0 = d.size
	for i in d.size:
		var u := Unit.new()
		u.id = _next
		_next += 1
		u.kind = kind
		u.team = team
		u.sq = s
		u.r = d.r
		u.reach = d.range
		_stats(u)
		u.hp = u.max_hp
		u.dir = 6 if team == 0 else 2
		u.cd = rng.randf()
		s.units.append(u)
	squads[s.id] = s
	return s


func _stats(u: Unit) -> void:
	var d: Dictionary = Defs.UNITS[u.kind]
	var frac := u.hp / u.max_hp if u.max_hp > 0.0 else 1.0
	var h := 1.0
	var a := 1.0
	u.armor = d.armor
	u.speed = d.speed * (0.94 + 0.12 * float(u.id % 7) / 6.0 if d.size > 1 else 1.0)
	if u.team == 0:
		h += _fx.army_hp + u.sq.rank * 0.06
		a += _fx.army_atk + u.sq.rank * 0.08
		if u.kind == "dyson":
			h += _fx.hero + level * 0.05
			a += _fx.hero + level * 0.05
		u.armor = maxf(0.0, u.armor + _fx.army_armor)
		u.speed *= 1.0 + _fx.speed
	else:
		h = Defs.DIFFICULTY[difficulty].hp * (1.0 + 0.06 * ai.up)
		a = Defs.DIFFICULTY[difficulty].atk * (1.0 + 0.06 * ai.up)
		if tech("stew"):
			u.speed *= 1.10
		if tech("scrap"):
			u.armor += 2.0
		if tech("springs"):
			a *= 1.08
		if u.kind == Defs.BOSS and frenzy:
			a *= 1.3
			u.speed *= 1.25
	u.max_hp = d.hp * h
	u.hp = u.max_hp * frac
	u.atk = d.atk * a


func _spawn_squad(kind: String, team: int, p: Vector2) -> Squad:
	var s := _make_squad(kind, team)
	_enter(s, p)
	return s


func _enter(s: Squad, p: Vector2) -> void:
	s.goal = free_near(p)
	s.center = s.goal
	s.order = "idle"
	for i in s.units.size():
		s.units[i].pos = s.goal + Vector2(i % 4, i / 4) * 6.0
	_form(s, Vector2.UP if s.team == 0 else Vector2.DOWN)
	for u in s.units:
		u.pos = free_near(s.goal + u.slot)
		u.prev = u.pos
		units.append(u)


func _refresh_fx() -> void:
	_fx = {"aura": 0.05, "pop": 0.0, "roar_cd": 0.0, "army_hp": 0.0, "army_atk": 0.0, "army_armor": 0.0, "hero": 0.0, "income": 0.0, "train_cost": 0.0, "train_time": 0.0, "speed": 0.0, "build": 0.0, "blast": 0.0}
	for n: String in tree:
		for k: String in Defs.TREE[n].fx:
			_fx[k] += Defs.TREE[n].fx[k]
	for n: String in gear:
		for k: String in Defs.GEAR[n].fx:
			_fx[k] += Defs.GEAR[n].fx[k]
	for n: String in Defs.RELICS:
		if items.has(n):
			for k: String in Defs.RELICS[n].fx:
				_fx[k] += Defs.RELICS[n].fx[k]
	for n: String in boosts:
		for k: String in Defs.BOOSTS[n].fx:
			_fx[k] += Defs.BOOSTS[n].fx[k]
	if items.has("ring"):
		_fx.income += Defs.RING.income
		_fx.hero += Defs.RING.hero
	for s: Squad in squads.values():
		for u in s.units:
			_stats(u)
	_recount()


func _recount() -> void:
	var p := 0.0
	for s: Squad in squads.values():
		if s.team == 0:
			p += float(Defs.UNITS[s.kind].get("pop", 0)) * s.units.size() / Defs.UNITS[s.kind].size
	var cap: float = _fx.pop
	income = {"gold": 0, "food": 0, "wood": 0, "stone": 0}
	for b: Bld in buildings.values():
		if b.team != 0:
			continue
		for k: String in b.queue:
			p += Defs.UNITS[k].pop
		if b.progress >= 1.0:
			cap += float(Defs.BUILDINGS[b.kind].get("pop", 0)) * (1.0 + 0.5 * b.tier)
			var o := prod(b.id)
			for k: String in o:
				income[k] += o[k]
	for d: String in captured:
		for k: String in Defs.DISTRICTS[d].income:
			income[k] += int(round(Defs.DISTRICTS[d].income[k] * (1.0 + _fx.income)))
	for t: String in taken:
		income.gold += int(Defs.TOWNS[t].tribute)
	for n: String in boosts:
		income.gold = int(income.gold * float(Defs.BOOSTS[n].get("gold", 1.0)))
	pop = int(ceil(p))
	pop_cap = mini(int(cap), Defs.MOST)


# ---------------------------------------------------------------- tick

## Orders given while the game is paused take effect at once, still on a tick boundary.
func flush() -> void:
	var list := _cmds
	_cmds = []
	for c: Dictionary in list:
		_apply(c)


func step() -> void:
	tick += 1
	flush()
	if state == "lost":
		return
	_paths = 0
	_shared.clear()
	for u in units:
		u.prev = u.pos
	grace = maxf(0.0, grace - DT)
	roar_cd = maxf(0.0, roar_cd - DT)
	roar_t = maxf(0.0, roar_t - DT)
	_alarm = maxf(0.0, _alarm - DT)
	for s: Squad in squads.values():
		_think_squad(s)
	for u in units:
		_step_unit(u)
	_separate()
	_step_shots()
	_step_buildings()
	_step_magic()
	if tick % 10 == 5:
		_look()
	if tick % 20 == 0:
		_second()
	_bury()


func _second() -> void:
	_recount()                    # burning houses stop, repaired ones go on
	# Whole-second economy: income is stated per 10 seconds.
	for k: String in income:
		var f: float = income[k] / 10.0 + float(res.get("_" + k, 0.0))
		res[k] += int(f)
		res["_" + k] = f - int(f)
	for b: Bld in buildings.values():
		if b.team != 0 or b.progress < 1.0:
			continue
		b.acc += 1.0
		if b.acc >= 5.0:
			b.acc = 0.0
			if boosts.has("magnet") and prod(b.id).has("gold"):          # the coins come flying
				Bus.fx.emit("goldflash", b.pos, {"up": 30})
	for i in range(respawn.size() - 1, -1, -1):
		respawn[i][1] -= 1.0
		if respawn[i][1] <= 0.0:
			var k: String = respawn[i][0]
			respawn.remove_at(i)
			var s := _spawn_squad(k, 0, _home_pos())
			if k == "dyson":
				_dyson = s.units[0]
				Bus.toast.emit("toast_dyson_up", [], "good")
			_recount()
	# Rest near home heals.
	for s: Squad in squads.values():
		if s.team == 0 and s.combat <= 0.0 and in_territory(s.center):
			for u in s.units:
				u.hp = minf(u.max_hp, u.hp + u.max_hp * 0.02)
		elif s.team == 1 and s.home != "" and s.combat <= 0.0:
			# Behind a broken gate wounds stay open, so every assault leaves its mark.
			var heal := 0.0006 if s.kind == Defs.BOSS else (0.0015 if s.home == "townhall" and stage.townhall >= 1 else 0.02)
			for u in s.units:
				u.hp = minf(u.max_hp, u.hp + u.max_hp * heal)
	if state == "play" or state == "won":
		_step_places()
		_step_loot()
	if state == "play":
		_step_district()
		_step_ai()


# ---------------------------------------------------------------- the dark map

func is_seen(p: Vector2) -> bool:
	var c := Vector2i(p / Defs.FOG)
	return c.x >= 0 and c.y >= 0 and c.x < fog_w and c.y < fog_h and seen[c.y * fog_w + c.x] > 0


func is_visible(p: Vector2) -> bool:
	var c := Vector2i(p / Defs.FOG)
	return c.x >= 0 and c.y >= 0 and c.x < fog_w and c.y < fog_h and vis[c.y * fog_w + c.x] > 0


func seen_part() -> float:
	return float(seen_n) / maxf(1.0, seen.size())


## Uncovers what our men and houses can see from where they are.
func _look() -> void:
	var key := captured.size() * 1000
	for b: Bld in buildings.values():
		if b.team == 0 and b.progress >= 1.0:
			key += b.id * 7 + 1
	if key != _fixed_key or _fixed.is_empty():
		_fixed_key = key
		_fixed = PackedByteArray()
		_fixed.resize(fog_w * fog_h)
		for b: Bld in buildings.values():
			if b.team == 0 and b.progress >= 1.0:
				_light(_fixed, b.pos, 760.0 if b.kind in ["camp", "humanhall"] else (680.0 if b.kind == "tower" else 380.0))
		for d: String in captured:
			_light(_fixed, Defs.DISTRICTS[d].pos, Defs.DISTRICTS[d].radius)
	vis = _fixed.duplicate()
	for s: Squad in squads.values():
		if s.team == 0 and not s.units.is_empty():
			_light(vis, s.center, Defs.SIGHT)
	var n := 0
	for i in vis.size():
		if vis[i] > 0:
			seen[i] = 255
		if seen[i] > 0:
			n += 1
	seen_n = n


func _light(a: PackedByteArray, p: Vector2, r: float) -> void:
	var c := p / Defs.FOG - Vector2(0.5, 0.5)
	var k := r / Defs.FOG
	for y in range(maxi(0, ceili(c.y - k)), mini(fog_h - 1, floori(c.y + k)) + 1):
		var w := sqrt(maxf(0.0, k * k - (y - c.y) * (y - c.y)))
		for i in range(y * fog_w + maxi(0, ceili(c.x - w)), y * fog_w + mini(fog_w - 1, floori(c.x + w)) + 1):
			a[i] = 255


# ---------------------------------------------------------------- places off the road

## A place is done when one of our men stands there and no enemy is left around it.
func _step_places() -> void:
	for id: String in Defs.PLACES:
		if found.has(id):
			continue
		var o: Dictionary = Defs.PLACES[id]
		if _count_near(0, o.pos, 190.0 if o.kind in ["camp", "rich"] else 130.0) > 0 and _count_near(1, o.pos, 380.0) == 0:
			_find(id, o)


## Treasures: one more turns up now and then, somewhere nobody looks. Whoever walks over one opens it.
func _step_loot() -> void:
	for n: String in boosts.keys():
		boosts[n] -= 1.0
		if boosts[n] <= 0.0:
			boosts.erase(n)
			_refresh_fx()
			Bus.toast.emit("boost_over", ["@bo_" + n], "info")
	for i in range(loot.size() - 1, -1, -1):
		if _count_near(0, loot[i][2], Defs.LOOT_R) > 0:
			var l: Array = loot[i]
			loot.remove_at(i)
			_take_loot(l[1], l[2])
	if state != "play" or loot.size() >= Defs.LOOT_MAX or Defs.PLACES.is_empty():
		return
	loot_t -= 1.0
	if loot_t <= 0.0:
		var p := _loot_place()
		loot_t = Defs.LOOT_WAIT if p != Vector2.INF else 10.0
		if p != Vector2.INF:
			if loot_bag.is_empty():
				loot_bag = Defs.BOOSTS.keys()
			loot.append([_next, loot_bag.pop_at(rng.randi() % loot_bag.size()), p])
			_next += 1
			Bus.sfx.emit("capture", Vector2.INF)


## Free ground out of sight, off the roads of the war, not further than an army has any business.
func _loot_place() -> Vector2:
	var front := Defs.CAMP_POS.y
	for d: String in captured:
		front = minf(front, Defs.DISTRICTS[d].pos.y)
	for i in 40:
		var p := Vector2(rng.randf_range(260.0, Defs.MAP.x - 260.0), rng.randf_range(maxf(_wall + 300.0, front - 2400.0), Defs.MAP.y - 260.0))
		if is_visible(p) or solid(cell(p)) or p.distance_to(Defs.CAMP_POS) < 850.0 or _count_near(1, p, 420.0) > 0:
			continue
		if loot.any(func(l: Array) -> bool: return p.distance_to(l[2]) < 1300.0):
			continue
		var box := Rect2(p - Vector2(40, 40), Vector2(80, 80))
		if _cells(box).any(func(c: Vector2i) -> bool: return solid(c)) or grid.get_id_path(cell(free_near(_home_pos())), cell(p)).is_empty():
			continue
		return p
	return Vector2.INF


func _take_loot(n: String, p: Vector2) -> void:
	var b: Dictionary = Defs.BOOSTS[n]
	boosts[n] = b.time
	stats["boosts"] = int(stats.get("boosts", 0)) + 1
	_refresh_fx()
	_gain_xp(10)
	Bus.toast.emit("boost_got", ["@bo_" + n, "@bo_%s_s" % n], "good")
	Bus.sfx.emit("level_up", p)
	Bus.fx.emit("levelup", p, {})
	Bus.fx.emit("goldflash", p, {})
	if b.get("raid", false):
		ai.raid = minf(ai.raid, 8.0)
		grace = 0.0
		ai.gold += 160.0
		Bus.toast.emit("boost_cursed", [], "warn")
		Bus.sfx.emit("horn", Vector2.INF)


func _find(id: String, o: Dictionary) -> void:
	found[id] = true
	for b: Bld in buildings.values():
		if b.district == "p:" + id:
			_remove_building(b)
	var give: Dictionary = o.get("give", {})
	for k: String in give:
		res[k] += int(give[k])
		Bus.fx.emit("income", o.pos, {"up": 40, "res": k, "n": int(give[k])})
	_gain_xp({"camp": 60, "rich": 25, "lost": 30, "tower": 20, "relic": 40}.get(o.kind, 15))
	if o.has("item"):
		items[o.item] = 1
		_refresh_fx()
	if o.kind == "lost":
		_spawn_squad(o.men, 0, o.pos + Vector2(0, 60))
		_recount()
	elif o.kind == "tower":
		_light(seen, o.pos, o.sight)
	Bus.toast.emit("found_" + str(o.kind), ["@pl_" + id], "good")
	if o.has("item"):
		Bus.toast.emit("found_item", ["@it_" + str(o.item), "@it_%s_d" % o.item], "good")
	Bus.sfx.emit("capture", o.pos)
	Bus.fx.emit("levelup", o.pos, {})
	Bus.place_found.emit(id)


# ---------------------------------------------------------------- squads and soldiers

func _think_squad(s: Squad) -> void:
	s.combat = maxf(0.0, s.combat - DT)
	s.foe_t = maxf(0.0, s.foe_t - DT)
	s.think -= DT
	if s.think > 0.0 or s.units.is_empty():
		return
	s.think = 0.3 + 0.01 * (s.id % 9)
	var c := Vector2.ZERO
	for u in s.units:
		c += u.pos
	s.center = c / s.units.size()
	var d: Dictionary = Defs.UNITS[s.kind]
	var ours := s.team == 0 and s.from < 0
	var aggro := maxf(Defs.WATCH if ours else 230.0, d.range + 70.0) + (90.0 if s.order == "attack_move" else 0.0)
	s.near.clear()
	for o: Squad in squads.values():
		if o.team != s.team and not o.units.is_empty() and o.center.distance_to(s.center) < aggro + 150.0 and not _blocked(o.center, s.center):
			s.near.append(o)
	# Whoever shoots at us from further away is answered too.
	var foe: Squad = squads.get(s.foe) if s.foe_t > 0.0 else null
	if foe != null and not foe.units.is_empty() and not _blocked(foe.center, s.center):
		var q := foe.center.distance_to(s.center)
		if q < 700.0:
			aggro = maxf(aggro, q + 80.0)
			if not s.near.has(foe):
				s.near.append(foe)
		if s.home != "" and s.foe_t > 4.0:
			for o: Squad in squads.values():
				if o.home == s.home and o != s and o.foe_t <= 0.0 and o.center.distance_to(s.center) < 480.0:
					o.foe = s.foe
					o.foe_t = 3.9
					o.asleep = false
	# Our idle squads help a friend beside them, and go to meet raiders. Afterwards they walk back to their post by themselves.
	s.alarm = false
	if ours and s.order == "idle":
		var far := Defs.ALARM if hold_left <= 0.0 else 430.0         # while a place is being held nobody runs off from it
		if s.foe_t > 4.0:
			for o: Squad in squads.values():
				if o.team == 0 and o != s and o.from < 0 and o.order == "idle" and o.foe_t <= 0.0 and o.center.distance_to(s.center) < 520.0:
					o.foe = s.foe
					o.foe_t = 3.9
		for o: Squad in squads.values():
			if o.team == 1 and o.raid and not o.units.is_empty() and is_visible(o.center) and o.center.distance_to(s.goal) < far and not _blocked(o.center, s.center):
				s.alarm = true
				aggro = maxf(aggro, o.center.distance_to(s.center) + 120.0)
				if not s.near.has(o):
					s.near.append(o)
	if s.order == "attack":
		var ok := s.tgt_sq >= 0 and squads.has(s.tgt_sq) or s.tgt_b >= 0 and buildings.has(s.tgt_b)
		if not ok:
			s.order = "idle"
			s.goal = free_near(s.center) if s.post == Vector2.INF else s.post
			s.tgt_sq = -1
			s.tgt_b = -1
			_form(s, Vector2.UP if s.team == 0 else Vector2.DOWN)
			_reset_units(s)
	elif s.order in ["move", "attack_move"]:
		if s.center.distance_to(s.goal) < 30.0 + 3.5 * s.units.size() or s.units.all(func(u: Unit) -> bool: return u.rest >= 0.0):
			s.order = "idle"
	elif s.order == "join":
		_step_join(s)
		return
	elif s.raid and s.order == "idle" and s.near.is_empty() and hold_left <= 0.0:
		_next_raid_goal(s)
	s.asleep = s.team == 1 and s.order == "idle" and not s.raid and s.near.is_empty() and s.combat <= 0.0 and s.foe_t <= 0.0 and s.units.all(func(u: Unit) -> bool: return u.rest >= 0.0)
	if s.asleep:
		for u in s.units:
			_anim(u, "idle")
			u.tgt = null
			u.tgt_b = null
		return
	for u in s.units:
		if s.order == "move":
			u.tgt = null
			u.tgt_b = null
			continue
		u.tgt = _pick(u, s, aggro)
		u.tgt_b = null
		if u.tgt == null:
			if s.order == "attack" and s.tgt_b >= 0:
				u.tgt_b = buildings.get(s.tgt_b)
			elif s.order == "attack_move" or s.team == 1 and s.raid:
				u.tgt_b = _pick_building(u, 300.0)


## Raiders with nothing left to fight look for the next building instead of camping.
func _next_raid_goal(s: Squad) -> void:
	var best: Bld = null
	var bd := 1e12
	for b: Bld in buildings.values():
		if b.team == 0 and not _blocked(s.center, b.pos):
			var q := b.pos.distance_to(s.center)
			if q < bd:
				bd = q
				best = b
	if best != null and bd > 240.0:
		s.order = "attack_move"
		s.goal = free_near(best.pos + Vector2(0, Defs.BUILDINGS[best.kind].h * 0.5 + 40.0))
		_form(s, (s.goal - s.center).normalized())
		_reset_units(s)


func _pick(u: Unit, s: Squad, aggro: float) -> Unit:
	var best: Unit = null
	var bd := 1e12
	var least: float = Defs.UNITS[u.kind].get("min", 0.0)
	if s.order == "attack" and s.tgt_sq >= 0 and squads.has(s.tgt_sq):
		for o in (squads[s.tgt_sq] as Squad).units:
			var q := o.pos.distance_squared_to(u.pos)
			if q < bd and q > least * least:
				bd = q
				best = o
		return best
	if s.order == "attack" and s.tgt_b >= 0:
		# stay on the building unless pressed
		aggro = maxf(90.0, u.reach * 0.6) if s.foe_t <= 0.0 or d_engine(u.kind) else 230.0
	if s.order == "hold":
		aggro = maxf(46.0, u.reach + 10.0)
	bd = aggro * aggro
	if u.tgt != null and u.tgt.alive:
		var q := u.tgt.pos.distance_squared_to(u.pos)
		if q < bd:
			var hand := (u.reach if u.reach > 0.0 else 9.0) + u.r + u.tgt.r
			if q <= hand * hand and q >= least * least:      # he can already hit this one: no need to look at everybody
				return u.tgt
			best = u.tgt
			bd = q * 0.6
	var ox: float = u.slot.x
	for o in s.near:
		for e in o.units:
			if least > 0.0 and e.pos.distance_to(u.pos) < least:
				continue
			var q := e.pos.distance_squared_to(u.pos) + absf(e.slot.x - ox) * 30.0
			if q < bd:
				bd = q
				best = e
	return best


func _pick_building(u: Unit, reach: float) -> Bld:
	var best: Bld = null
	var bd := reach
	for b: Bld in buildings.values():
		if b.team != u.team and not (u.team == 0 and Defs.BUILDINGS[b.kind].has("becomes")):   # those become ours
			var q := b.near_point(u.pos).distance_to(u.pos)
			if b.kind != "gate" and _blocked(u.pos, b.pos) and (u.reach <= 0.0 or q > u.reach):
				continue
			if q < bd:
				bd = q
				best = b
	return best


func _step_unit(u: Unit) -> void:
	if not u.alive:
		return
	u.anim_t += DT
	if u.sq.asleep and u.kick == Vector2.ZERO and u.air <= 0.0:
		return
	u.cd = maxf(0.0, u.cd - DT)
	u.job = maxf(0.0, u.job - DT)
	if u.air > 0.0 or u.kick != Vector2.ZERO:
		u.air = maxf(0.0, u.air - DT)
		var q := u.pos + u.kick * DT
		if not solid(cell(q)):
			u.pos = q
		u.kick = u.kick * 0.86 if u.kick.length() > 12.0 else Vector2.ZERO
		if u.air > 0.0:
			u.wind = -1.0
			return
	var d: Dictionary = Defs.UNITS[u.kind]
	if u.wind >= 0.0:
		u.wind -= DT
		if u.wind < 0.0:
			_strike(u)
		return
	if u.anim == "attack" and u.anim_t < 0.55:
		return
	var s := u.sq
	if u.tgt != null and not u.tgt.alive:
		u.tgt = null
	if u.tgt_b != null and u.tgt_b.hp <= 0.0:
		u.tgt_b = null
	if u.tgt != null:
		var gap := u.pos.distance_to(u.tgt.pos) - u.r - u.tgt.r
		var reach := u.reach if u.reach > 0.0 else 9.0
		if gap <= reach:
			_face(u, u.tgt.pos)
			if u.cd <= 0.0:
				_begin_attack(u, d)
			else:
				_anim(u, "idle")
			return
		if s.order != "hold":
			var leash := s.order == "idle" and s.goal.distance_to(u.tgt.pos) > _leash(s)
			if not leash:
				_go(u, u.tgt.pos, maxf(4.0, reach * 0.8))
				return
	if u.tgt_b != null and s.order != "hold":
		var p := u.tgt_b.near_point(u.pos)
		if u.pos.distance_to(p) - u.r <= maxf(28.0, u.reach):
			_face(u, p)
			if u.cd <= 0.0:
				_begin_attack(u, d)
			else:
				_anim(u, "idle")
			return
		# No room at the wall: wait behind the others instead of pushing into them, and look again now and then.
		var far := u.pos.distance_to(p)
		if u.reach <= 0.0 and far < 130.0:
			if far < u.near_d - 3.0:
				u.near_d = far
				u.stuck = 0.0
			else:
				u.stuck += DT
				if u.stuck > 3.0:
					u.near_d = 1e9
					u.stuck = 0.0
				elif u.stuck > 0.25:
					_face(u, p)
					_anim(u, "idle")
					return
		_go(u, p, 6.0)
		return
	if s.order in ["hold", "attack"]:
		_anim(u, "idle")
		return
	_settle(u, s.goal + u.slot)


## Walk to the slot and stay there. Being nudged by a neighbour or finding the slot
## taken does not make a soldier dance around it.
func _settle(u: Unit, to: Vector2) -> void:
	var q := u.pos.distance_to(to)
	if u.rest >= 0.0:
		if q <= 46.0:
			_anim(u, "idle")
			return
		u.rest = -1.0
		u.near_d = 1e9
		u.stuck = 0.0
	if q <= 7.0:
		u.rest = q
		_anim(u, "idle")
		return
	if q < u.near_d - 3.0:
		u.near_d = q
		u.stuck = 0.0
	elif q < 120.0:
		u.stuck += DT
		if u.stuck > 1.2:
			u.rest = 0.0
			if u.sq.units.size() > 1:
				u.slot = u.pos - u.sq.goal     # somebody else has the place: this one is ours now
			else:
				u.sq.goal = u.pos
			_anim(u, "idle")
			return
	_go(u, to, 5.0)


func _leash(s: Squad) -> float:
	if s.alarm:
		return Defs.ALARM + 120.0
	if s.kind == Defs.BOSS:
		return 950.0 if s.foe_t > 0.0 else 520.0
	if s.foe_t > 0.0:
		return 640.0 if s.team == 1 else 700.0
	return 430.0 if s.team == 1 else 520.0


static func d_engine(kind: String) -> bool:
	return Defs.UNITS[kind].get("engine", false)


## What the enemy of this town has invented so far (see TOWNS "tech").
func tech(id: String) -> bool:
	var i: int = (Defs.TOWNS[town].get("tech", []) as Array).find(id)
	return i >= 0 and int(ai.up) > i


func _begin_attack(u: Unit, d: Dictionary) -> void:
	u.cd = d.cd * rng.randf_range(0.92, 1.12)
	if u.team == 0 and roar_t > 0.0 and items.has("koka"):
		u.cd /= 1.0 + Defs.KOKA.haste
	if u.team == 0 and boosts.has("drum"):
		u.cd /= 1.0 + float(Defs.BOOSTS.drum.haste)
	u.wind = 0.5 if d_engine(u.kind) else 0.3
	u.anim = "attack"
	u.anim_t = 0.0
	u.sq.combat = 5.0


func _strike(u: Unit) -> void:
	var d: Dictionary = Defs.UNITS[u.kind]
	var a := u.atk * rng.randf_range(0.85, 1.15) * _buff(u)
	var at := Vector2.ZERO
	if u.tgt != null and not u.tgt.alive:
		u.tgt = null
	if u.tgt != null:
		at = u.tgt.pos
	elif u.tgt_b != null and u.tgt_b.hp > 0.0:
		at = u.tgt_b.near_point(u.pos)
	else:
		return
	if u.reach > 0.0:
		var dist := u.pos.distance_to(at)
		var spread := 0.0 if u.tgt_b != null and u.tgt == null else dist * 0.03
		at += Vector2(rng.randf_range(-spread, spread), rng.randf_range(-spread, spread))
		shots.append({"a": u.pos, "b": at, "t": 0.0, "dur": maxf(0.25, dist / (300.0 if d.get("engine", false) else 340.0 if d.has("splash") else 420.0)), "atk": a, "team": u.team, "tgt": u.tgt, "bld": u.tgt_b if u.tgt == null else null, "kind": d.get("shot", "arrow"), "splash": d.get("splash", 0) * (1.0 + (_fx.get("blast", 0.0) if u.team == 0 else 0.3 if tech("powder") else 0.0)), "kb": d.get("kb", 0), "siege": d.get("siege", 0.35), "src": u, "tower": null})
		Bus.sfx.emit("catapult" if d.get("engine", false) else "arrow", u.pos)
		return
	Bus.sfx.emit("club" if u.kind in ["brutes", "troll", "zazi", "john", "c_walker", "ilam", "g_beast"] else "sword", u.pos)
	if u.tgt != null:
		if u.pos.distance_to(u.tgt.pos) > u.r + u.tgt.r + 34.0:
			return
		if d.has("splash"):
			_splash(at, d.splash, a, u.team, d.get("kb", 0), u)
		else:
			_hurt(u.tgt, a, u, d.get("kb", 0), u.pos)
	else:
		_hurt_building(u.tgt_b, a * d.get("siege", 0.35), at)


func _buff(u: Unit) -> float:
	if u.team == 1:
		return 1.0
	var f := 1.0
	if _dyson != null and _dyson.alive:
		var q := _dyson.pos.distance_to(u.pos)
		if q < 240.0:
			f += _fx.aura
		if roar_t > 0.0 and q < Defs.ROAR.radius + 120.0:
			f += Defs.ROAR.atk
	return f


func _splash(p: Vector2, radius: float, a: float, team: int, kb: float, src: Unit) -> void:
	Bus.fx.emit("splash", p, {})
	for u in units:
		if u.team != team and u.alive:
			var q := u.pos.distance_to(p)
			if q < radius + u.r:
				# only those close to the blow are thrown, the rest are shoved
				_hurt(u, a * (1.0 - 0.5 * q / (radius + u.r)), src, kb * (1.0 - 0.75 * q / (radius + u.r)), p)


func _hurt(v: Unit, a: float, src: Unit, kb: float, from: Vector2, tower: Bld = null) -> void:
	if not v.alive:
		return
	v.hp -= maxf(1.0, a * 10.0 / (10.0 + v.armor))
	v.sq.combat = 5.0
	v.sq.asleep = false
	if v.team == 0:
		_alert(v.pos)
	Bus.fx.emit("hit", v.pos, {})
	if kb > 0.0 and v.r < 14.0:
		var push := (v.pos - from).normalized()
		v.kick = push * kb * 4.2
		if kb >= 40.0:
			v.air = 0.5
			v.air0 = 0.5
			Bus.fx.emit("dust", v.pos, {})
	# A squad that is shot at answers, whoever does it.
	var s := v.sq
	if src != null and src.alive and src.team != v.team:
		if s.foe_t < 1.0:
			s.think = minf(s.think, 0.1)
		s.foe = src.sq.id
		s.foe_t = 5.0
	elif tower != null and tower.hp > 0.0 and s.order == "idle" and v.atk > 0.0 and s.near.is_empty() and v.pos.distance_to(tower.pos) < 420.0 and not _blocked(v.pos, tower.pos):
		s.order = "attack"
		s.tgt_b = tower.id
		_reset_units(s)
	if v.hp <= 0.0:
		_die(v, src)


func _die(v: Unit, src: Unit) -> void:
	v.alive = false
	v.anim = "death"
	v.anim_t = 0.0
	v.sq.units.erase(v)
	dead.append(v)
	Bus.sfx.emit("body_fall", v.pos)
	if Defs.UNITS[v.kind].has("boom"):          # a boiler goes up with a bang
		Bus.fx.emit("explosion", v.pos, {"up": 20, "scale": Defs.UNITS[v.kind].boom})
		Bus.sfx.emit("explosion", v.pos)
	if v.team == 1:
		stats.killed += 1
		_gain_xp(1 if v.sq.size0 > 1 else 12)
		res.gold += 2 if v.sq.size0 > 1 else 25
		if src != null and src.alive and src.team == 0:
			var s := src.sq
			s.xp += 1
			var want := 3 if s.xp >= 45 else (2 if s.xp >= 22 else (1 if s.xp >= 8 else 0))
			if want > s.rank:
				s.rank = want
				for u in s.units:
					_stats(u)
				Bus.fx.emit("levelup", s.center, {})
	elif v.sq.size0 > 1:
		stats.lost += 1
	if v.kind == "dyson":
		respawn.append(["dyson", DYSON_WAIT])
		Bus.toast.emit("toast_dyson_down", [int(DYSON_WAIT)], "warn")
	if v.sq.units.is_empty():
		squads.erase(v.sq.id)
	_recount()


func _bury() -> void:
	var any := false
	for u in units:
		if not u.alive:
			any = true
			break
	if any:
		units = units.filter(func(u: Unit) -> bool: return u.alive)
	while not dead.is_empty() and dead[0].anim_t > 12.0:
		dead.pop_front()
	for u in dead:
		u.anim_t += DT


func _gain_xp(n: int) -> void:
	xp += n
	while level - 1 < Defs.XP_LEVELS.size() and xp >= Defs.XP_LEVELS[level - 1]:
		level += 1
		points += 1
		Bus.level_up.emit(level)
		Bus.toast.emit("toast_level", [level], "good")
		Bus.sfx.emit("level_up", Vector2.INF)
		if _dyson != null and _dyson.alive:
			_stats(_dyson)
			Bus.fx.emit("levelup", _dyson.pos, {})


func _alert(p: Vector2, building := false) -> void:
	if _alarm <= 0.0 and (building or p.distance_to(Defs.CAMP_POS) < 700.0):
		_alarm = 25.0
		Bus.under_attack.emit(p)
		Bus.toast.emit("toast_attack", [], "warn")
		Bus.sfx.emit("horn", Vector2.INF)


func refund(bid: int) -> Dictionary:
	var b: Bld = buildings.get(bid)
	var out := {}
	if b != null:
		var c: Dictionary = Defs.BUILDINGS[b.kind].get("cost", {})
		for k: String in c:
			out[k] = int(c[k] * (0.5 if b.paid or b.progress >= 1.0 else 1.0))
	return out


## Everything the player put up himself can move. Camp, town hall and captured places stay where they are.
func can_move(b: Bld) -> bool:
	return b != null and b.team == 0 and b.kind in Defs.BUILD_ORDER and b.district == ""


## Taken apart and carried over: it has to be put together again, which goes faster than from nothing.
func _relocate(b: Bld, p: Vector2) -> void:
	var hp := b.hp                               # taking it down sets this to nothing
	_remove_building(b)
	var n := _add_building(b.kind, p, 0)
	for k: String in ["tier", "queue", "costs", "train_t", "paid"]:
		n.set(k, b.get(k))
	n.max_hp = b.max_hp
	n.progress = minf(b.progress, 0.4)
	n.hp = minf(hp, n.max_hp * 0.55)            # moving is no way to mend a wall
	n.rich = rich_at(b.kind, p) != ""
	n.work = b.work
	n.paid_up = b.paid_up
	for s: Squad in squads.values():
		if s.tgt_b == b.id:
			s.tgt_b = n.id
	_recount()
	Bus.fx.emit("build_dust", p, {})
	Bus.sfx.emit("build", p)


## Is the builder potion at work here?
func busy(b: Bld) -> bool:
	return b.team == 0 and (b.progress < 1.0 or b.mend or not b.paid_up.is_empty())


## Since DYSON drank the builder potion everything builds, upgrades and repairs itself, all at the same time.
func _step_magic() -> void:
	for b: Bld in buildings.values():
		if not busy(b):
			continue
		var k: float = DT * (1.0 + _fx.build) / float(Defs.BUILDINGS[b.kind].get("time", 20.0))
		if b.progress < 1.0:
			_hammer(b, b.progress, b.progress + k)
			b.progress = minf(1.0, b.progress + k)
			b.hp = minf(b.max_hp, b.hp + b.max_hp * 0.75 * k)
			if b.progress >= 1.0:
				stats.built += 1
				Bus.building_done.emit(b.id)
				Bus.toast.emit("toast_built", ["@b_" + b.kind], "good")
				Bus.sfx.emit("build_done", b.pos)
				_recount()
			continue
		if b.mend:
			b.hp = minf(b.max_hp, b.hp + b.max_hp * 0.06 * DT * (1.0 + _fx.build))
			b.mend = b.hp < b.max_hp
		if not b.paid_up.is_empty():
			k /= 0.8 + 0.5 * b.tier
			_hammer(b, b.work, b.work + k)
			b.work += k
			if b.work >= 1.0:
				b.work = 0.0
				b.paid_up = {}
				b.tier += 1
				b.max_hp *= 1.3
				b.hp *= 1.3
				Bus.toast.emit("toast_upgraded", ["@b_" + b.kind, b.tier + 1], "good")
				Bus.sfx.emit("build_done", b.pos)
				_recount()


func _hammer(b: Bld, was: float, now: float) -> void:
	if int(was * 6.0) != int(now * 6.0):
		Bus.fx.emit("build_dust", b.pos, {})
		Bus.sfx.emit("build", b.pos)


# ---------------------------------------------------------------- movement

func _anim(u: Unit, a: String) -> void:
	if u.anim != a:
		if u.anim == "attack" and u.anim_t < 0.55:
			return
		u.anim = a
		u.anim_t = 0.0


func _face(u: Unit, p: Vector2) -> void:
	if p != u.pos:
		u.dir = posmod(int(round((p - u.pos).angle() / (PI / 4.0))), 8)


func _walkable(a: Vector2, b: Vector2) -> bool:
	var n := int(a.distance_to(b) / 16.0) + 1
	for i in range(1, n + 1):
		if solid(cell(a.lerp(b, float(i) / n))):
			return false
	return true


## Neighbours with the same errand share one search within a tick.
func _find_path(from: Vector2, to: Vector2) -> PackedVector2Array:
	var a := cell(free_near(from))
	var b := cell(free_near(to))
	var key := Vector4i(a.x / 4, a.y / 4, b.x / 4, b.y / 4)
	if _shared.has(key):
		var p: PackedVector2Array = _shared[key]
		if p.size() > 12 and _walkable(from, p[1]):
			return p
	_paths += 1
	var out := grid.get_point_path(a, b, true)
	_shared[key] = out
	return out


func _go(u: Unit, to: Vector2, stop: float) -> void:
	u.repath -= DT
	if u.goal == Vector2.INF or u.goal.distance_squared_to(to) > 1600.0 or u.repath <= 0.0:
		if _paths < 5 or u.goal == Vector2.INF and _paths < 12:
			u.goal = to
			u.repath = 1.1 + 0.05 * (u.id % 10)
			u.los = u.pos.distance_to(to) < 500.0 and _walkable(u.pos, to)
			if not u.los:
				u.path = _find_path(u.pos, to)
				u.pi = 1
				if u.path.size() > 16:
					u.repath += 1.6
	var next := to
	if not u.los and u.pi < u.path.size():
		next = u.path[u.pi]
		# Cut corners when the point after next is visible.
		if u.pi + 1 < u.path.size() and (tick + u.id) % 5 == 0 and _walkable(u.pos, u.path[u.pi + 1]):
			u.pi += 1
			next = u.path[u.pi]
		elif u.pos.distance_squared_to(next) < 196.0:
			u.pi += 1
	var v := next - u.pos
	var dist := v.length()
	if dist < stop and next == to or dist < 0.01:
		_anim(u, "idle")
		return
	var spd := u.speed * (1.25 if u.sq.raid else 1.0)
	if roar_t > 0.0 and u.team == 0:
		spd *= 1.0 + (Defs.KOKA.speed if items.has("koka") else 0.1)
	var dirv := v / dist
	var q := u.pos + dirv * minf(dist, spd * DT)
	if solid(cell(q)) and not solid(cell(u.pos)):
		# slide along the obstacle
		var qx := Vector2(q.x, u.pos.y)
		var qy := Vector2(u.pos.x, q.y)
		if not solid(cell(qx)) and absf(dirv.x) > 0.15:
			q = qx
		elif not solid(cell(qy)) and absf(dirv.y) > 0.15:
			q = qy
		else:
			q = u.pos
			u.repath = minf(u.repath, 0.3)
			u.los = false
	elif solid(cell(u.pos)):
		q = u.pos.move_toward(free_near(u.pos), spd * DT * 1.5)
	u.pos = q
	if (tick + u.id) % 3 == 0:
		_face(u, u.pos + dirv * 10.0)
	_anim(u, "walk")


## Men push each other apart. Plain numbers in flat lists: with a thousand men this was the most expensive part of a tick.
func _separate() -> void:
	var n := units.size()
	var px := PackedFloat32Array()
	var py := PackedFloat32Array()
	var pr := PackedFloat32Array()
	var at := PackedInt32Array()
	var next := PackedInt32Array()
	for a: Variant in [px, py, pr, at, next]:
		a.resize(n)
	var wide := int(Defs.MAP.x / NEAR) + 3
	var head := PackedInt32Array()
	head.resize(wide * (int(Defs.MAP.y / NEAR) + 3))
	head.fill(-1)
	var top := head.size() - wide - 2
	var turn := PackedInt32Array()                             # whose turn it is: every second man
	for i in n:
		var u: Unit = units[i]
		if not u.alive:
			continue
		var p := u.pos
		px[i] = p.x
		py[i] = p.y
		pr[i] = u.r
		var h := clampi((int(p.y / NEAR) + 1) * wide + int(p.x / NEAR) + 1, wide + 1, top)
		at[i] = h
		next[i] = head[h]
		head[h] = i
		if (tick + u.id) % 2 == 0 and not u.sq.asleep:
			turn.append(i)
	for i in turn:
		var x := px[i]
		var y := py[i]
		var r := pr[i]
		var sx := 0.0
		var sy := 0.0
		var h := at[i]
		for row: int in [h - wide, h, h + wide]:
			for c in range(row - 1, row + 2):
				var j := head[c]
				while j >= 0:
					var dx := x - px[j]
					var dy := y - py[j]
					var need := (r + pr[j]) * 0.92
					var q := dx * dx + dy * dy
					if q < need * need and j != i:
						if q < 0.01:
							var v := Vector2.from_angle(units[i].id * 2.4)
							dx = v.x
							dy = v.y
							q = 1.0
						var l := sqrt(q)
						var k := (need - l) / l * pr[j] / (r + pr[j])
						sx += dx * k
						sy += dy * k
					j = next[j]
		if sx != 0.0 or sy != 0.0:
			var p := Vector2(x, y) + Vector2(sx, sy).limit_length(7.0)
			if not solid(cell(p)):
				units[i].pos = p


func _step_shots() -> void:
	for i in range(shots.size() - 1, -1, -1):
		var s: Dictionary = shots[i]
		s.t += DT
		if s.t < s.dur:
			continue
		shots.remove_at(i)
		var hit := false
		if s.splash > 0:
			_splash(s.b, s.splash, s.atk, s.team, s.kb, s.src)
			Bus.sfx.emit("impact", s.b)
			if s.kind == "bomb":
				Bus.fx.emit("bomb", s.b, {})
			hit = true
		if s.bld != null:
			if s.bld.hp > 0.0:
				_hurt_building(s.bld, s.atk * s.siege, s.b)
			hit = true
		elif s.splash <= 0 and s.tgt != null and s.tgt.alive and s.tgt.pos.distance_to(s.b) < 30.0:
			_hurt(s.tgt, s.atk, s.src, 0.0, s.a, s.tower)
			Bus.sfx.emit("arrow_hit", s.b)
			hit = true
		if not hit:
			Bus.fx.emit("stuck", s.b, {"from": s.a, "kind": s.kind})


# ---------------------------------------------------------------- buildings

## A free piece of ground in front of a building, where a new squad lines up.
func _yard(b: Bld) -> Vector2:
	var d: Dictionary = Defs.BUILDINGS[b.kind]
	var r: float = maxf(d.w, d.h) * 0.5 + 75.0
	for far: float in [0.0, 105.0, 210.0]:
		for a: float in [90.0, 45.0, 0.0, 135.0, -45.0, 180.0, -90.0, -135.0]:
			var p := b.pos + Vector2.from_angle(deg_to_rad(a)) * (r + far)
			var ok := not solid(cell(p)) and _walkable(p, p + Vector2(40, 0)) and _walkable(p, p - Vector2(40, 0))
			for s: Squad in squads.values():
				ok = ok and (s.units.is_empty() or s.center.distance_to(p) > 85.0 and s.goal.distance_to(p) > 85.0)
			if ok:
				return p
	return b.pos + Vector2(0, r)


func _step_buildings() -> void:
	for b: Bld in buildings.values():
		if b.progress < 1.0:
			continue
		if not b.queue.is_empty():
			var k: String = b.queue[0]
			b.train_t += DT / (Defs.UNITS[k].time * (1.0 + _fx.train_time) / (1.0 + 0.25 * b.tier))
			if b.train_t >= 1.0:
				b.train_t = 0.0
				b.queue.pop_front()
				b.costs.pop_front()
				var s := _make_squad(k, 0)
				s.rank = mini(b.tier, 2)
				for u in s.units:
					_stats(u)
					u.hp = u.max_hp
				_enter(s, _yard(b))
				Bus.fx.emit("dust", s.goal, {})
				stats.trained += 1
				_recount()
				Bus.squad_trained.emit(s.id)
				Bus.toast.emit("toast_trained", ["@u_" + k], "good")
				Bus.sfx.emit("trained", b.pos)
		var g: Dictionary = Defs.BUILDINGS[b.kind].get("shoot", {})
		if g.is_empty() or b.team == 1 and state != "play":
			continue
		b.cd -= DT
		if b.cd > 0.0:
			continue
		b.cd = 0.4
		var best: Unit = null
		var bd: float = g.range
		for u in units:
			if u.team != b.team:
				var q := u.pos.distance_to(b.pos)
				if q < bd:
					bd = q
					best = u
		if best != null:
			b.cd = g.cd / (1.0 + 0.3 * b.tier)
			var a: float = g.atk * (Defs.DIFFICULTY[difficulty].atk if b.team == 1 else 1.0)
			shots.append({"a": b.pos, "h": 90.0, "b": best.pos, "t": 0.0, "dur": maxf(0.25, bd / 420.0), "atk": a, "team": b.team, "tgt": best, "bld": null, "kind": "arrow", "splash": 0, "kb": 0, "siege": 0.0, "src": null, "tower": b})
			Bus.sfx.emit("arrow", b.pos)


func _hurt_building(b: Bld, a: float, at: Vector2) -> void:
	if b.hp <= 0.0 or state == "finale":
		return
	if b.kind == "orchall":
		if stage.townhall < 2:
			a *= 0.25
			_wake_boss()
		if stage.townhall < 2:
			b.hp = maxf(b.hp - a, b.max_hp * 0.3)
			hall_hp = b.hp / b.max_hp
			return
	var before := b.hp / b.max_hp
	b.hp -= a
	var now := b.hp / b.max_hp
	Bus.fx.emit("hit", at, {"stone": true})
	Bus.sfx.emit("impact", at)
	if b.team == 0:
		_alert(b.pos, true)
	if before > 0.5 and now <= 0.5:
		Bus.fx.emit("burn_start", b.pos, {"id": b.id, "w": Iso.half(b.kind) * 1.7, "h": 60.0})
	if b.kind == "gate":
		gate_hp = maxf(0.0, now) if b.hp > 0.0 else 0.0
	elif b.kind == "orchall":
		hall_hp = maxf(0.0, now)
	if b.hp > 0.0:
		return
	if b.kind == "orchall":
		b.hp = 0.0
		state = "finale"
		Bus.finale_started.emit()
		for u in units.duplicate():
			if u.team == 1:
				_die(u, null)
		ai.raid = 1e9
		return
	Bus.fx.emit("explosion", b.pos, {"scale": 1.2})
	_remove_building(b)
	if b.kind == "gate":
		stage.townhall = maxi(1, stage.townhall)
		for s: Squad in squads.values():
			if s.after != Vector2.INF:
				s.order = "attack" if buildings.has(s.after_b) else "attack_move"
				s.tgt_b = s.after_b
				s.goal = free_near(s.after)
				s.after = Vector2.INF
				s.after_b = -1
				_form(s, Vector2.UP)
				_reset_units(s)
		Bus.toast.emit("toast_gate", [], "good")
		Bus.stage_changed.emit("townhall", 1)
	elif b.kind == "camp":
		var hall := false
		for o: Bld in buildings.values():
			hall = hall or o.kind == "humanhall"
		if not hall:
			state = "lost"
			Bus.defeat.emit()


## The view calls this when the finale ends: the human hall stands and RIZHON is ours.
func finish_town() -> void:
	if state != "finale":
		return
	for b: Bld in buildings.values():
		if b.team == 1:
			_remove_building(b)
	var h := _add_building("humanhall", Defs.HALL_POS, 0)
	h.district = "townhall"
	state = "won"
	items["yablaka"] = Defs.YABLAKA.charges
	if town == "amsterdam":
		items["ring"] = 1
		_refresh_fx()
	elif town == "bomboklat":
		items["koka"] = 1
	hold_left = 0.0
	for d: String in Defs.DISTRICT_ORDER:
		if not captured.has(d):
			_reward(d)         # whatever was skipped on the way falls with the hall
	Bus.town_captured.emit()


# ---------------------------------------------------------------- conquest

func _count_near(team: int, p: Vector2, r: float) -> int:
	var n := 0
	for u in units:
		if u.team == team and u.pos.distance_to(p) < r:
			n += 1
	return n


func _step_townhall() -> void:
	if stage.townhall >= 1 and boss_hp < 0.0:
		var guard := false
		for s: Squad in squads.values():
			guard = guard or s.home == "townhall"
		for u in units:
			if u.team == 0 and u.pos.y < Defs.WALL_Y - (160.0 if guard else 20.0):
				_wake_boss()
				break
	if boss_hp < 0.0:
		return
	boss_hp = 0.0
	for u in units:
		if u.kind == Defs.BOSS:
			boss_hp = u.hp / u.max_hp
			if boss_hp < 0.5 and not frenzy:
				frenzy = true
				_stats(u)
				Bus.fx.emit("roar", u.pos, {})
				Bus.sfx.emit("roar", u.pos)
	if town == "bomboklat" and boss_hp > 0.0:
		_overpressure()
	if boss_hp <= 0.0 and stage.townhall == 1:
		stage.townhall = 2
		Bus.stage_changed.emit("townhall", 2)


## ILAM DVESTI lets off steam: everybody close to him is scalded and thrown back.
func _overpressure() -> void:
	ai["steam"] = float(ai.get("steam", 12.0)) - DT
	if ai.steam > 0.0:
		return
	ai.steam = 1.0
	for u in units:
		if u.kind == Defs.BOSS and u.sq.combat > 0.0 and _count_near(0, u.pos, 130.0) >= 3:
			ai.steam = 9.0 if frenzy else 14.0
			Bus.fx.emit("steam", u.pos, {})
			Bus.sfx.emit("roar", u.pos)
			for v in units.duplicate():
				if v.team == 0 and v.alive and v.pos.distance_to(u.pos) < 140.0:
					_hurt(v, 28.0, u, 60.0, u.pos)
			return


func _step_district() -> void:
	_step_townhall()
	var d := _zone_now()
	# The Market may be taken before the Farms: go by where the soldiers stand.
	if capture_t <= 0.0 and hold_left <= 0.0:
		for o: String in Defs.DISTRICT_ORDER.slice(0, -1):
			if not captured.has(o) and o != d and _count_near(0, Defs.DISTRICTS[o].pos, Defs.DISTRICTS[o].capture_r + 60.0) > 0 and _count_near(1, Defs.DISTRICTS[o].pos, 360.0) == 0:
				d = o
				break
	if d == "" or d == "townhall":
		return
	_zone = d
	var def: Dictionary = Defs.DISTRICTS[d]
	var mine := _count_near(0, def.pos, def.capture_r + 60.0)
	var orcs := _count_near(1, def.pos, 360.0)
	if stage[d] == 0:
		capture_t = clampf(capture_t + (1.0 if mine > 0 and orcs == 0 else -1.0), 0.0, 6.0)
		if capture_t >= 6.0:
			stage[d] = 1
			capture_t = 0.0
			hold_left = def.hold
			counter_i = 0
			lost_t = 0.0
			Bus.stage_changed.emit(d, 1)
			Bus.toast.emit("toast_counter", [], "warn")
			Bus.sfx.emit("horn", Vector2.INF)
		return
	hold_left = maxf(0.0, hold_left - 1.0)
	var past: float = def.hold - hold_left
	while counter_i < def.counter.size() and past >= def.counter[counter_i][1]:
		var s := _spawn_squad(def.counter[counter_i][0], 1, def.pos + Vector2(-260 + 260 * counter_i, -560))
		s.order = "attack_move"
		s.goal = def.pos
		s.raid = true
		counter_i += 1
	lost_t = lost_t + 1.0 if mine == 0 and orcs > 0 else 0.0
	if lost_t >= 8.0:
		stage[d] = 0
		hold_left = 0.0
		for s: Squad in squads.values():
			if s.raid and s.goal.distance_to(def.pos) < 40.0:
				s.raid = false     # the counter-attack stays as the new garrison
				s.home = d
				s.post = s.goal
		Bus.stage_changed.emit(d, 0)
	elif hold_left <= 0.0:
		_reward(d)


func _reward(d: String) -> void:
	var def: Dictionary = Defs.DISTRICTS[d]
	captured.append(d)
	stage[d] = 2 if d != "townhall" else 3
	res.gold += def.gold
	for b: Bld in buildings.values():
		if b.district != d or b.team == 0:
			continue
		var into: String = Defs.BUILDINGS[b.kind].get("becomes", "")
		_remove_building(b)
		if into != "":
			_add_building(into, b.pos, 0).district = d
	for s: Squad in squads.values():
		if s.home == d:
			s.raid = true          # stragglers charge instead of idling
			s.order = "attack_move"
			s.goal = def.pos
	_gain_xp(def.xp)
	_recount()
	Bus.toast.emit("toast_captured", ["@d_" + d], "good")
	Bus.sfx.emit("capture", Vector2.INF)
	Bus.district_captured.emit(d)
	for i in 5:
		Bus.fx.emit("firework", def.pos + Vector2(-80 + 40 * i, 80 - 40 * i), {"up": 60 + 40 * (i % 2), "color": [Color(1, 0.8, 0.35), Color(0.45, 0.65, 1.0), Color(1, 0.95, 0.85)][i % 3]})


func _wake_boss() -> void:
	if boss_hp >= 0.0:
		return
	boss_hp = 1.0
	var s := _spawn_squad(Defs.BOSS, 1, Defs.HALL_POS + Vector2(0, 130))
	s.home = "townhall"
	s.goal = Defs.HALL_POS + Vector2(0, 260)
	s.post = s.goal
	Bus.boss_awake.emit()
	Bus.toast.emit("toast_boss", [], "warn")
	Bus.fx.emit("roar", s.center, {})
	Bus.sfx.emit("roar", s.center)


# ---------------------------------------------------------------- orc economy

## Orcs earn from the districts they still hold. They pay for raids and lost garrisons first,
## then for a stronger town hall. Everything has a ceiling, so the war always ends.
func _step_ai() -> void:
	var dif: Dictionary = Defs.DIFFICULTY[difficulty]
	var inc: float = Defs.ORC_AI.income.townhall
	for d: String in Defs.DISTRICT_ORDER.slice(0, -1):
		if not captured.has(d):
			inc += Defs.ORC_AI.income[d]
	ai.gold += inc * dif.income * Defs.TOWNS[town].might
	ai.earned += inc * dif.income * Defs.TOWNS[town].might
	if stage.townhall >= 1:
		_ai_last_stand(dif)
		return
	if grace > 0.0 or hold_left > 0.0:
		return
	ai.raid -= 1.0
	ai.fill -= 1.0
	ai.invest -= 1.0
	ai.think -= 1.0
	if ai.think > 0.0:
		return
	ai.think = 5.0
	var raiders := 0
	var by_home := {}
	for s: Squad in squads.values():
		if s.team == 1:
			by_home[s.home] = by_home.get(s.home, 0) + 1
			if s.raid:
				raiders += s.units.size()
	# The masons work while nobody stands at the gate.
	if gate_hp < 1.0 and _count_near(0, Defs.GATE_POS, 700.0) == 0:
		for b: Bld in buildings.values():
			if b.kind == "gate" and ai.gold >= 10.0:
				b.hp = minf(b.max_hp, b.hp + b.max_hp * 0.03)
				gate_hp = b.hp / b.max_hp
				ai.gold -= 10.0
				ai.spent += 10.0
	# Raids.
	var d := _zone_now()
	if ai.raid <= 0.0 and raiders < RAIDER_CAP and d != "":
		if _ai_raid(d, dif):
			return
	# Missing garrison squads come back one at a time, never while the player is around.
	if ai.fill <= 0.0:
		for h: String in Defs.DISTRICT_ORDER:
			if captured.has(h) or _count_near(0, Defs.DISTRICTS[h].pos, 700.0) > 0:
				continue
			var def: Dictionary = Defs.DISTRICTS[h]
			var have: int = by_home.get(h, 0)
			if have < def.garrison.size():
				var g: Array = def.garrison[have]
				if _ai_buy(g[0]):
					_ai_guard(g[0], h, Vector2(g[1], g[2]))
					ai.fill = Defs.ORC_AI.fill
				return
	# Spare gold makes the town hall harder: better arms, more guards.
	if ai.invest <= 0.0 and ai.gold >= Defs.ORC_AI.arms_cost:
		ai.invest = Defs.ORC_AI.invest
		var ideas: Array = Defs.TOWNS[town].get("tech", [])
		if ai.up < maxi(dif.arms, mini(1, ideas.size())) and ai.up <= ai.extra:
			ai.up += 1
			if int(ai.up) <= ideas.size():
				Bus.toast.emit("toast_tech_" + str(ideas[int(ai.up) - 1]), [], "warn")
			ai.gold -= Defs.ORC_AI.arms_cost
			ai.spent += Defs.ORC_AI.arms_cost
			for u in units:
				if u.team == 1:
					_stats(u)
		elif ai.extra < dif.guards:
			var g: Array = Defs.ai("guards")[ai.extra % Defs.ai("guards").size()]
			if _ai_buy(g[0]):
				_ai_guard(g[0], "townhall", Vector2(g[1], g[2]))
				ai.extra += 1
		elif ai.patrol < dif.patrol and not captured.has("market") and _count_near(0, Defs.DISTRICTS.market.pos, 800.0) == 0:
			var g: Array = Defs.ai("patrol")[ai.patrol]
			if _ai_buy(g[0]):
				_ai_guard(g[0], "market", Vector2(g[1], g[2]))
				ai.patrol += 1


func _ai_guard(kind: String, d: String, at: Vector2) -> void:
	var s := _spawn_squad(kind, 1, Defs.DISTRICTS[d].pos + at)
	s.home = d
	s.post = s.goal


func _ai_raid(d: String, dif: Dictionary) -> bool:
	var from := Vector2.INF
	for p: Vector2 in Defs.RAID_FROM[d]:
		if _count_near(0, p, 520.0) == 0:
			from = p
			break
	if from == Vector2.INF:
		ai.raid = 20.0      # the player's men are everywhere: try again later
		return false
	var roster: Array = Defs.ai("raid_roster")[mini(2, captured.size())]
	var n: int = mini(1 + captured.size(), 1 + int(ai.raids) / 2)
	if ai.raids >= 2:
		n += int(ai.gold > 700.0) + int(ai.gold > 1500.0)
	n = mini(n, dif.raid_max)
	var sent := 0
	for i in n:
		var k: String = roster[(int(ai.raids) + i) % roster.size()]
		if _ai_buy(k):
			var s := _spawn_squad(k, 1, from + Vector2(-140 + 140 * i, 0))
			s.raid = true
			s.order = "attack_move"
			s.goal = free_near(Defs.CAMP_POS + Vector2(-60 + 60 * i, -140))
			sent += 1
	if sent == 0:
		return false
	ai.raids += 1
	ai.raid = Defs.ORC_AI.raid_every * dif.raid * float(Defs.TOWNS[town].get("far", 1.0)) / Defs.TOWNS[town].might      # long roads: raids come less often
	Bus.toast.emit("toast_raid", [], "warn")
	Bus.sfx.emit("horn", Vector2.INF)
	return true


## The gate is down: whatever gold is left calls the last orcs to the hall, a limited number of times.
func _ai_last_stand(dif: Dictionary) -> void:
	ai.call -= 1.0
	if ai.call > 0.0:
		return
	ai.call = 5.0
	var here := _count_near(0, Defs.HALL_POS + Vector2(0, 200), 800.0) > 0
	var kinds: Array = Defs.ai("last_stand")
	if here:
		if ai.calls < dif.calls and _ai_buy(kinds[ai.calls % kinds.size()]):
			_ai_guard(kinds[ai.calls % kinds.size()], "townhall", Vector2(-260 if ai.calls % 2 else 260, 90))
			ai.calls += 1
			ai.call = Defs.ORC_AI.call_every
			Bus.sfx.emit("horn", Defs.HALL_POS)
	elif boss_hp != 0.0 and ai.refills < dif.refills:
		var have := 0
		for s: Squad in squads.values():
			have += 1 if s.home == "townhall" and s.kind != Defs.BOSS else 0
		var g: Array = Defs.DISTRICTS.townhall.garrison[mini(have, Defs.DISTRICTS.townhall.garrison.size() - 1)]
		if have < Defs.DISTRICTS.townhall.garrison.size() and _ai_buy(g[0]):
			_ai_guard(g[0], "townhall", Vector2(g[1], g[2]))
			ai.refills += 1
			ai.call = Defs.ORC_AI.fill


func _ai_buy(kind: String) -> bool:
	var c: int = Defs.UNITS[kind].cost.gold
	if ai.gold < c:
		return false
	ai.gold -= c
	ai.spent += c
	return true


# ---------------------------------------------------------------- saves

## Everything that steers the simulation goes into "raw" with full precision, so a loaded game
## continues tick for tick like the one that was saved. The other keys are for the save list.
const SAVE_VARS := ["tick", "state", "difficulty", "res", "xp", "level", "points", "tree", "gear", "items", "captured", "stage", "capture_t", "hold_left", "lost_t", "counter_i", "grace", "roar_cd", "roar_t", "boss_hp", "gate_hp", "hall_hp", "frenzy", "respawn", "ai", "stats", "_next", "_cmds", "_fx", "_alarm", "_zone", "taken", "found", "seen", "boosts", "loot", "loot_t", "loot_bag", "flat"]
const U_VARS := ["id", "kind", "team", "pos", "prev", "hp", "max_hp", "atk", "armor", "reach", "speed", "r", "cd", "slot", "goal", "path", "pi", "repath", "los", "stuck", "near_d", "rest", "dir", "anim", "anim_t", "wind", "kick", "air", "air0", "job"]
const S_VARS := ["id", "kind", "team", "size0", "xp", "rank", "order", "goal", "tgt_sq", "tgt_b", "home", "raid", "think", "center", "combat", "foe", "foe_t", "post", "after", "after_b", "from", "asleep", "alarm"]
const B_VARS := ["id", "kind", "team", "pos", "tier", "hp", "max_hp", "progress", "queue", "train_t", "worker_name", "district", "cd", "acc", "paid", "costs", "rich", "work", "paid_up", "mend"]


func _pack(o: Object, vars: Array) -> Array:
	var out: Array = []
	for k: String in vars:
		out.append(o.get(k))
	return out


func _unpack(o: Object, vars: Array, a: Array) -> void:
	for i in mini(vars.size(), a.size()):      # older saves know fewer fields
		o.set(vars[i], a[i])


func _id(o: Variant) -> int:
	return o.id if o != null and (not o is Unit or o.alive) and (not o is Bld or buildings.has(o.id)) else -1


func snapshot() -> Dictionary:
	var sl: Array = []
	for s: Squad in squads.values():
		var ul: Array = []
		for u in s.units:
			ul.append(_pack(u, U_VARS) + [_id(u.tgt), _id(u.tgt_b)])
		sl.append([_pack(s, S_VARS), ul, s.near.filter(func(o: Squad) -> bool: return squads.has(o.id)).map(func(o: Squad) -> int: return o.id)])
	var hl: Array = []
	for q: Dictionary in shots:
		var h := q.duplicate()
		for k: String in ["tgt", "src", "bld", "tower"]:
			h[k] = _id(q[k])
		hl.append(h)
	var raw := {"vars": _pack(self, SAVE_VARS), "rng": rng.state, "squads": sl, "shots": hl,
		"units": units.filter(func(u: Unit) -> bool: return u.alive).map(func(u: Unit) -> int: return u.id),
		"buildings": buildings.values().map(func(b: Bld) -> Array: return _pack(b, B_VARS))}
	return {"version": 1, "rev": int(Defs.TOWNS[town].get("rev", 1)), "town": town, "tick": tick, "state": state, "difficulty": difficulty, "captured": captured.duplicate(), "raw": Marshalls.variant_to_base64(raw)}


func _restore(d: Dictionary) -> void:
	var raw: Dictionary = Marshalls.base64_to_variant(d.raw)
	_unpack(self, SAVE_VARS, raw.vars)
	for a: Array in raw.buildings:
		var b := Bld.new()
		_unpack(b, B_VARS, a)
		buildings[b.id] = b
	var by_id := {}
	for a: Array in raw.squads:
		var s := Squad.new()
		_unpack(s, S_VARS, a[0])
		squads[s.id] = s
		for q: Array in a[1]:
			var u := Unit.new()
			_unpack(u, U_VARS, q)
			u.sq = s
			s.units.append(u)
			by_id[u.id] = u
		if s.kind == "dyson" and not s.units.is_empty():
			_dyson = s.units[0]
	for a: Array in raw.squads:
		var s: Squad = squads[a[0][0]]
		for i in s.units.size():
			s.units[i].tgt = by_id.get(a[1][i][U_VARS.size()])
			s.units[i].tgt_b = buildings.get(a[1][i][U_VARS.size() + 1])
		for id: int in a[2]:
			s.near.append(squads[id])
	for id: int in raw.units:
		units.append(by_id[id])
	for q: Dictionary in raw.shots:
		q.tgt = by_id.get(q.tgt)
		q.src = by_id.get(q.src)
		q.bld = buildings.get(q.bld)
		q.tower = buildings.get(q.tower)
		shots.append(q)
	if seen.size() != fog_w * fog_h:
		seen = PackedByteArray()
		seen.resize(fog_w * fog_h)
	for p: Vector2 in flat:
		_level(p)
	_ready = true
	_rebuild_grid()
	rng.state = raw.rng


## Compact state hash for determinism tests and later lockstep checks.
func state_hash() -> int:
	var a: Array = [tick, res.gold, res.food, xp, units.size()]
	for u in units:
		a.append(int(u.pos.x * 8.0))
		a.append(int(u.pos.y * 8.0))
		a.append(int(u.hp * 4.0))
	return a.hash()
