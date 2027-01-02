extends SceneTree
## Simulation tests: godot --headless --path . -s tests/run_tests.gd   (exit code 1 on any failure)
## A single test: godot --headless --path . -s tests/run_tests.gd -- <part of its name>
class Watch extends Logger:
	## Script errors only end the test function: count them as failures.
	var n := 0
	func _log_error(_f: String, _file: String, _line: int, _code: String, _why: String, _notify: bool, type: int, _bt: Array[ScriptBacktrace]) -> void:
		if type != ERROR_TYPE_WARNING:
			n += 1

var watch := Watch.new()
var fails := 0
var checks := 0
var current := ""


func _initialize() -> void:
	_main.call_deferred()


func _main() -> void:
	OS.add_logger(watch)
	var t0 := Time.get_ticks_msec()
	var only := OS.get_cmdline_user_args()
	for m: Dictionary in get_script().get_script_method_list():
		var n: String = m.name
		if not n.begins_with("test_") or not only.is_empty() and not only[0] in n:
			continue
		current = n
		var before := fails
		var t := Time.get_ticks_msec()
		watch.n = 0
		call(n)
		ok(watch.n == 0, "%d engine or script errors" % watch.n)
		print("%s %s (%d ms)" % ["ok  " if fails == before else "FAIL", n, Time.get_ticks_msec() - t])
	print("TESTS %s: %d checks, %d failed, %.1f s" % ["PASSED" if fails == 0 else "FAILED", checks, fails, (Time.get_ticks_msec() - t0) / 1000.0])
	OS.remove_logger(watch)
	quit(1 if fails > 0 else 0)


func ok(c: bool, what: String) -> void:
	checks += 1
	if not c:
		fails += 1
		print("  FAILED %s: %s" % [current, what])


func eq(a: Variant, b: Variant, what: String) -> void:
	ok(a == b, "%s: got %s, expected %s" % [what, a, b])


# ---------------------------------------------------------------- helpers

func game(diff := "normal") -> Object:
	return load("res://sim/sim.gd").new(diff)


func rich(diff := "normal") -> Object:
	var s := game(diff)
	for k: String in Defs.RES:
		s.res[k] = 9000
	return s


func run(s: Object, seconds: float, until := Callable()) -> bool:
	for i in int(seconds * 20.0):
		s.step()
		if i % 40 == 0:
			_sane(s)
		if until.is_valid() and until.call():
			return true
	_sane(s)
	return false


## Things that must hold on every tick of every game.
func _sane(s: Object) -> void:
	var bad := ""
	for u: Object in s.units:
		if not u.pos.is_finite() or is_nan(u.hp) or is_inf(u.hp):
			bad = "NaN in %s" % u.kind
		elif s.solid(s.cell(u.pos)):
			bad = "%s inside a solid cell at %s" % [u.kind, u.pos]
		elif u.hp > u.max_hp + 0.01:
			bad = "%s has more than full health" % u.kind
		elif not s.squads.has(u.sq.id):
			bad = "%s on the field without a squad" % u.kind
	for k: String in Defs.RES:
		if s.res[k] < 0:
			bad = "negative " + k
	for b: Object in s.buildings.values():
		if b.queue.size() != b.costs.size():
			bad = "queue and prices differ"
	ok(bad == "", "tick %d: %s" % [s.tick, bad])


func bld(s: Object, kind: String) -> Object:
	for b: Object in s.buildings.values():
		if b.kind == kind:
			return b
	return null


func built(s: Object, kind: String, p: Vector2) -> Object:
	return s._add_building(kind, p, 0)


func squad(s: Object, kind: String) -> Object:
	for q: Object in s.squads.values():
		if q.kind == kind:
			return q
	return null


func kill(s: Object, pick: Callable) -> void:
	for u: Object in s.units.duplicate():
		if u.alive and pick.call(u):
			s._die(u, null)


func army(s: Object, kinds: Array, p: Vector2) -> Array:
	var ids: Array = []
	for i in kinds.size():
		ids.append(s._spawn_squad(kinds[i], 0, p + Vector2((i % 4 - 1.5) * 120.0, (i / 4) * 90.0)).id)
	s._recount()
	return ids


func peace(s: Object) -> void:
	kill(s, func(u: Object) -> bool: return u.team == 1)
	s.ai.raid = 1e9
	s.ai.fill = 1e9
	s.ai.invest = 1e9
	for b: Object in s.buildings.values():
		if b.kind == "orc_tower":
			s._remove_building(b)
	s.step()


# ---------------------------------------------------------------- building and economy

func test_flatten() -> void:
	for town: String in ["rizhon", "amsterdam"]:
		var s: Object = load("res://sim/sim.gd").new("normal", {}, town)
		s.res.gold = 1000
		peace(s)
		var n: int = s.decor.size()
		var wood := Vector2.INF                    # a tree in the way, near the camp, where a house does not fit
		for d: Array in s.decor:
			if str(d[0]).begins_with("pine") and (wood == Vector2.INF or d[1].distance_to(Defs.CAMP_POS) < wood.distance_to(Defs.CAMP_POS)):
				wood = d[1]
		eq(s.place_error("flatten", Defs.DISTRICTS.market.pos), "err_dark", town + ": not in the dark")
		s.seen.fill(255)
		eq(s.place_error("house", wood), "err_rough", town + ": a tree is in the way")
		eq(s.place_error("flatten", wood), "", town + ": can be made flat")
		var had: float = s.res.gold
		s.cmd({"t": "place", "kind": "flatten", "pos": wood})
		s.step()
		ok(absf(s.res.gold - had + 25.0) < 2.0, town + ": costs 25 gold, %s to %s" % [had, s.res.gold])
		eq(s.flat, [wood], town + ": remembered")
		ok(s.decor.size() < n and s.decor.all(func(d: Array) -> bool: return d[1].distance_to(wood) >= Defs.FLAT.r), town + ": trees are gone")
		eq(s.place_error("house", wood), "", town + ": a house fits now")
		eq(s.place_error("flatten", wood), "err_flat", town + ": nothing left to clear")
		var back: Object = load("res://sim/sim.gd").new("normal", s.snapshot(), town)
		eq(back._solid, s._solid, town + ": the same ground after loading")
		eq(back.decor.size(), s.decor.size(), town + ": the same trees after loading")
		# water and the wall stay
		var wet := Vector2(3000, MapRizhon.river_y(3000, 0))
		s.cmd({"t": "place", "kind": "flatten", "pos": wet})
		s.step()
		ok(s.solid(s.cell(wet)), town + ": a river can not be made flat")
		s.res.gold = 10
		eq(s.build_block("flatten"), "err_gold", town + ": not for nothing")
		# the stony slope at the side
		s.res.gold = 100
		var slope := Vector2(150, Defs.CAMP_POS.y)
		ok(s.solid(s.cell(slope)), town + ": slope is blocked")
		s.cmd({"t": "place", "kind": "flatten", "pos": slope})
		s.step()
		ok(s._base[s.cell(slope).y * MapRizhon.W + s.cell(slope).x] == 0, town + ": slope is free")


func test_place_rules() -> void:
	var s := rich()
	var c := Defs.CAMP_POS
	eq(s.place_error("house", c), "err_place", "on the camp")
	eq(s.place_error("house", Defs.DISTRICTS.farms.pos), "err_dark", "in the dark")
	s.seen.fill(255)
	eq(s.place_error("house", Defs.DISTRICTS.farms.pos), "err_foe", "in orc land")
	eq(s.place_error("house", c + Vector2(0, -250)), "err_place", "on the main road")
	eq(s.place_error("house", c + Vector2(-300, -100)), "", "free ground")
	eq(s.build_block("tower"), "err_locked", "tower before the Farms")
	s.cmd({"t": "place", "kind": "house", "pos": c + Vector2(-300, -100)})
	s.step()
	eq(s.res.gold, 8940, "price paid")
	eq(s.place_error("house", c + Vector2(-290, -90)), "err_place", "overlap")
	var n: int = s.buildings.size()
	s.cmd({"t": "place", "kind": "house", "pos": c + Vector2(-290, -90)})
	s.step()
	eq(s.buildings.size(), n, "overlapping house refused")
	eq(s.res.gold, 8940, "refused house costs nothing")
	s.captured = ["farms", "market"]
	eq(s.place_error("tower", Defs.GATE_POS + Vector2(100, -60)), "err_foe", "behind the closed wall")
	var foe: Object = s._spawn_squad("grunts", 1, c + Vector2(-300, 60))
	ok(s.place_error("house", foe.center) in ["err_foe", "err_place"], "on top of the enemy")


func test_no_money() -> void:
	var s := game()
	for k: String in Defs.RES:
		s.res[k] = 0
	built(s, "barracks", Defs.CAMP_POS + Vector2(-300, -100))
	s.cmd({"t": "place", "kind": "house", "pos": Defs.CAMP_POS + Vector2(300, -100)})
	s.cmd({"t": "train", "b": bld(s, "barracks").id, "kind": "footmen"})
	s.cmd({"t": "upgrade", "b": bld(s, "barracks").id})
	s.cmd({"t": "gear", "id": "mail"})
	s.step()
	eq(bld(s, "house"), null, "no house for free")
	eq(bld(s, "barracks").queue.size(), 0, "no squad for free")
	eq(bld(s, "barracks").tier, 0, "no upgrade for free")
	run(s, 200.0)
	ok(s.res.gold >= 90 and s.res.wood >= 60, "a broke player recovers enough for a mine, has %d gold %d wood" % [s.res.gold, s.res.wood])


## The builder potion: everything starts when it is ordered, all at the same time, and nobody has to be there.
func test_magic() -> void:
	var s := rich()
	peace(s)
	for i in 4:
		s.cmd({"t": "place", "kind": ["house", "goldmine", "farm", "house"][i], "pos": Defs.CAMP_POS + [Vector2(-300, -100), Vector2(300, -100), Vector2(-330, 130), Vector2(360, 130)][i]})
	run(s, 2.0)
	var mine: Array = s.buildings.values().filter(func(b: Object) -> bool: return b.team == 0 and b.kind != "camp")
	eq(mine.size(), 4, "four sites")
	ok(mine.all(func(b: Object) -> bool: return b.progress > 0.1 and s.busy(b)), "all of them grow at once")
	run(s, 20.0)
	ok(mine.all(func(b: Object) -> bool: return b.progress == 1.0 and not s.busy(b)), "and are finished")
	eq(s.pop_cap, 68, "houses give room")
	# upgrades take time, can be called off and do not stop the work
	var mine1 := bld(s, "goldmine")
	var income: int = s.income.gold
	var gold: int = s.res.gold
	var cost: Dictionary = s.upgrade_cost(mine1.id)
	s.cmd({"t": "upgrade", "b": mine1.id})
	s.step()
	eq([mine1.tier, s.res.gold], [0, gold - cost.gold], "paid at once, not there at once")
	eq(s.upgrade_block(mine1.id), "err_busy", "one after the other")
	eq(s.income.gold, income, "it goes on earning")
	s.cmd({"t": "cancel_upgrade", "b": mine1.id})
	s.step()
	eq(s.res.gold, gold, "called off: all money back")
	s.cmd({"t": "upgrade", "b": mine1.id})
	run(s, 3.0)
	round_trip(s, "half way through an upgrade")
	run(s, 30.0)
	eq(mine1.tier, 1, "upgraded")
	ok(s.income.gold > income, "and brings more")
	# repairs: only when asked, for a little gold
	var camp := bld(s, "camp")
	eq(s.repair_cost(camp.id), {}, "nothing to repair")
	camp.hp = camp.max_hp * 0.4
	run(s, 20.0)
	ok(camp.hp < camp.max_hp * 0.45, "nothing mends by itself")
	gold = s.res.gold
	var price: int = s.repair_cost(camp.id).gold
	s.cmd({"t": "repair", "b": camp.id})
	s.cmd({"t": "repair", "b": camp.id})
	s.step()
	eq(s.res.gold, gold - price, "paid once")
	run(s, 20.0)
	eq(camp.hp, camp.max_hp, "whole again")


## Build wherever our men have been, but not beside the enemy.
func test_build_anywhere() -> void:
	var s := rich()
	var far := Defs.CAMP_POS + Vector2(-1700, -500)
	var p := Vector2.INF
	for i in 200:
		var q: Vector2 = ((far + Vector2(i % 20, i / 20) * 40.0) / 8.0).round() * 8.0
		s._light(s.seen, q, 500.0)
		if s.place_error("house", q) == "":
			p = q
			break
	ok(p != Vector2.INF, "a house far from the camp")
	s.seen.fill(0)
	eq(s.place_error("house", p), "err_dark", "but not in the dark")
	s.seen.fill(255)
	var t: Object = s.buildings.values().filter(func(b: Object) -> bool: return b.team == 1 and b.kind == "orc_hut")[0]
	eq(s.place_error("tower", t.pos + Vector2(0, 200)), "err_foe", "nor beside an orc hut")
	eq(s.place_error("house", Defs.HALL_POS + Vector2(0, 250)), "err_foe", "nor behind the wall")


func test_train() -> void:
	var s := rich()
	var b := built(s, "barracks", Defs.CAMP_POS + Vector2(-300, -100))
	s.cmd({"t": "train", "b": b.id, "kind": "footmen"})
	s.cmd({"t": "train", "b": b.id, "kind": "pikemen"})
	s.cmd({"t": "train", "b": b.id, "kind": "archers"})
	s.step()
	eq(b.queue.size(), 1, "only footmen are trained in the barracks of RIZHON")
	eq(s.res.gold, 8920, "price: shield men are not known here yet")
	eq(s.pop, 24, "queue counts as population")
	s.cmd({"t": "cancel_train", "b": b.id})
	s.step()
	eq(s.res.gold, 9000, "cancel gives the price back")
	eq(s.pop, 12, "population is free again")
	var before: int = s.squads.size()
	s.cmd({"t": "train", "b": b.id, "kind": "footmen"})
	s.cmd({"t": "upgrade", "b": b.id})
	ok(run(s, 16.0, func() -> bool: return s.squads.size() > before), "trained while upgraded")
	var q: Object = s.squads.values()[-1]
	eq(s.units.filter(func(u: Object) -> bool: return u.sq == q).size(), 12, "the squad is on the field")
	ok(q.goal.distance_to(b.pos) < 260.0, "right beside its barracks, %d away" % int(q.goal.distance_to(b.pos)))
	s.cmd({"t": "cancel_upgrade", "b": b.id})
	s.cmd({"t": "train", "b": b.id, "kind": "footmen"})
	s.step()
	var gold: int = s.res.gold
	s.cmd({"t": "demolish", "b": b.id})
	s.step()
	eq(s.res.gold, gold + 60 + 80, "demolishing refunds half and the queue")
	eq(s.pop, 24, "population after demolishing")
	s.cmd({"t": "demolish", "b": bld(s, "camp").id})
	s.step()
	ok(bld(s, "camp") != null, "the camp cannot be demolished")


func test_population() -> void:
	var s := rich()
	var b := built(s, "barracks", Defs.CAMP_POS + Vector2(-300, -100))
	for i in 5:
		s.cmd({"t": "train", "b": b.id, "kind": "footmen"})
	s.step()
	eq(b.queue.size(), 2, "40 places hold three squads of twelve")
	eq(s.train_block(b.id, "footmen"), "err_pop", "full")
	var beds: Variant = s._fx.pop
	s._fx.pop = 900
	s._recount()
	eq(s.pop_cap, 350, "350 men at most")
	s.pop = 345
	eq(s.train_block(b.id, "footmen"), "err_most", "the most there can be")
	s._fx.pop = beds
	s._recount()
	run(s, 42.0)
	var at: Array = s.squads.values().filter(func(q: Object) -> bool: return q.kind == "footmen").map(func(q: Object) -> Vector2: return q.goal)
	eq(at.size(), 3, "three squads")
	for i in 3:
		for j in i:
			ok(at[i].distance_to(at[j]) > 70.0, "each has its own place")
	kill(s, func(u: Object) -> bool: return u.kind == "footmen")
	s.step()
	eq(s.pop, 0, "the dead free their places")


func test_build_on_men_and_seal() -> void:
	var s := rich()
	peace(s)
	var ids := army(s, ["footmen", "archers"], Defs.CAMP_POS + Vector2(-330, -140))
	run(s, 2.0)
	s.cmd({"t": "place", "kind": "farm", "pos": Defs.CAMP_POS + Vector2(-340, -140)})
	s.step()
	ok(bld(s, "farm") != null, "farm placed over own men")
	_sane(s)
	# Cover the camp with everything that fits: the way out must stay open.
	var n := 0
	for y in range(int(Defs.CAMP_POS.y) - 560, int(Defs.CAMP_POS.y) + 560, 24):
		for x in range(int(Defs.CAMP_POS.x) - 620, int(Defs.CAMP_POS.x) + 620, 24):
			if s.place_error("house", Vector2(x, y)) == "":
				s._add_building("house", Vector2(x, y), 0)
				n += 1
	ok(n > 20, "%d houses fit" % n)
	_sane(s)
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS.farms.pos})
	run(s, 100.0)
	for id: int in ids:
		ok(s.squads[id].center.distance_to(Defs.DISTRICTS.farms.pos) < 200.0, "squad left the packed camp, stands at %s" % s.squads[id].center)


## Up again somewhere else, with everything it was worth.
func test_move_building() -> void:
	var s := rich()
	peace(s)
	s.cmd({"t": "place", "kind": "goldmine", "pos": Defs.CAMP_POS + Vector2(-330, -60)})
	s.step()
	var m := bld(s, "goldmine")
	m.progress = 1.0
	m.hp = m.max_hp
	s.cmd({"t": "upgrade", "b": m.id})
	run(s, 12.0)
	eq(m.tier, 1, "second tier")
	var gold: int = s.prod(m.id).gold
	var old: Vector2 = m.pos
	var had: Dictionary = s.res.duplicate()
	ok(not s.can_move(bld(s, "camp")), "the camp stays")
	s.cmd({"t": "relocate", "b": bld(s, "camp").id, "pos": Defs.CAMP_POS + Vector2(300, 60)})
	s.cmd({"t": "relocate", "b": m.id, "pos": Defs.CAMP_POS})
	s.step()
	eq(bld(s, "camp").pos, Defs.CAMP_POS, "camp did not move")
	eq(m.pos, old, "nothing moves onto the camp")
	eq(s.place_error("goldmine", old + Vector2(24, 0)), "err_place", "a new one can not overlap")
	eq(s.place_error("goldmine", old + Vector2(24, 0), m.id), "", "the same one may shift a little")
	var ids := army(s, ["footmen"], Defs.CAMP_POS + Vector2(330, -60))
	run(s, 1.0)
	s.cmd({"t": "relocate", "b": m.id, "pos": Defs.CAMP_POS + Vector2(330, -60)})
	s.step()
	var n := bld(s, "goldmine")
	ok(n.pos.distance_to(Defs.CAMP_POS + Vector2(330, -60)) < 1.0, "it stands at the new place, men or not")
	_sane(s)
	eq([n.tier, n.max_hp], [1, m.max_hp], "tier and strength come along")
	ok(n.progress < 1.0 and s.prod(n.id).is_empty(), "it has to be put together first")
	ok(n.hp >= n.max_hp * 0.5, "taken down, not beaten down")
	ok(not s.solid(s.cell(old)), "the old place is free")
	ok(s.res.gold >= had.gold, "moving is free")
	round_trip(s, "moving house")
	ok(run(s, 60.0, func() -> bool: return n.progress >= 1.0), "it rises again")
	eq(s.prod(n.id).gold, gold, "and it earns as before")
	ok(n.hp >= n.max_hp * 0.98, "whole again, no flames")
	ok(s.squads.has(ids[0]) and s.squads[ids[0]].units.size() == 12, "nobody was buried")
	var g0: int = s.res.gold
	var back: Dictionary = s.refund(n.id)
	eq(back.gold, 45, "half of the price")
	s.cmd({"t": "demolish", "b": n.id})
	s.step()
	ok(bld(s, "goldmine") == null and absi(int(s.res.gold) - g0 - 45) <= 2, "demolished and paid back")


## Treasures: they lie where one can walk, out of sight; soldiers open them by walking there; they work for their time only.
func test_treasures() -> void:
	for t: String in ["rizhon", "amsterdam"]:
		var s: Object = load("res://sim/sim.gd").new("normal", {}, t)
		peace(s)
		run(s, 330.0)
		eq(s.loot.size(), Defs.LOOT_MAX, "three lie about in " + t)
		for l: Array in s.loot:
			ok(not s.solid(s.cell(l[2])) and not s.grid.get_id_path(s.cell(Defs.CAMP_POS + Vector2(0, 118)), s.cell(l[2])).is_empty(), "%s can be reached" % l[1])
			ok(l[2].distance_to(Defs.CAMP_POS) > 800.0, "not at the door")
		round_trip(s, "treasures in " + t)
	var s := rich()
	peace(s)
	run(s, 1.0)
	var gold: int = s.income.gold
	var p: Vector2 = s.free_near(Defs.CAMP_POS + Vector2(-1500, -300))
	s.loot = [[7001, "magnet", p]]
	var ids := army(s, ["footmen"], p + Vector2(300, 0))
	s.cmd({"t": "move", "ids": ids, "pos": p})
	ok(run(s, 15.0, func() -> bool: return s.boosts.has("magnet")), "soldiers pick it up by walking there")
	ok(s.loot.is_empty() or s.loot[0][0] != 7001, "it is gone from the ground")
	eq(s.income.gold, gold * 2, "gold doubles")
	round_trip(s, "with a magnet")
	s._take_loot("cursed", p)
	eq(s.income.gold, gold * 6, "both together")
	s.boosts.cursed = 1.0
	s.boosts.magnet = 1.0
	run(s, 2.5)
	eq([s.income.gold, s.boosts.size()], [gold, 0], "all over")
	var u: Object = s.squads[ids[0]].units[0]
	var v: float = u.speed
	s._take_loot("drum", p)
	ok(absf(u.speed / v - 1.25) < 0.01, "a quarter faster, got %.2f" % (u.speed / v))
	s.boosts.clear()
	s._refresh_fx()
	eq(u.speed, v, "and back")
	# the bottle: the same house in about half the time
	var took: Array = []
	for i in 2:
		if i == 1:
			s._take_loot("bottle", p)
		s.cmd({"t": "place", "kind": "house", "pos": Defs.CAMP_POS + Vector2(-300 + 600 * i, -100)})
		s.step()
		var h: Object = s.buildings.values().filter(func(b: Object) -> bool: return b.kind == "house" and b.progress < 1.0)[0]
		run(s, 40.0, func() -> bool: return h.progress > 0.0)
		var t0: int = s.tick
		run(s, 40.0, func() -> bool: return h.progress >= 1.0)
		took.append(s.tick - t0)
	ok(took[1] < took[0] * 0.7, "house in %s ticks" % [took])
	# the cursed one calls the enemy
	var q := rich()
	run(q, 5.0)
	var r: int = q.ai.raids
	q._take_loot("cursed", Defs.CAMP_POS)
	run(q, 30.0)
	ok(q.ai.raids > r, "the raid comes")


# ---------------------------------------------------------------- movement

func test_arrive_and_rest() -> void:
	var s := game()
	peace(s)
	var ids := army(s, ["footmen", "archers", "pikemen", "knights", "footmen", "catapult"], Defs.CAMP_POS + Vector2(0, -330))
	for q: Object in s.squads.values():
		if q.team == 0 and not ids.has(q.id):
			ids.append(q.id)
	for goal: Vector2 in [Vector2(4000, 5672), Vector2(2303, 5061), Vector2(2103, 5811), Vector2(3515, 4629)]:
		s.cmd({"t": "move", "ids": ids, "pos": goal})
		run(s, 75.0)
		var off := 0
		for id: int in ids:
			if s.squads[id].center.distance_to(s.squads[id].goal) > 60.0:
				off += 1
		eq(off, 0, "squads that did not arrive at %s" % goal)
		var at := {}
		for u: Object in s.units:
			at[u.id] = u.pos
		var walking := 0
		for i in 60:
			s.step()
			for u: Object in s.units:
				if ids.has(u.sq.id) and u.anim == "walk":
					walking += 1
		var moved := 0
		for u: Object in s.units:
			if ids.has(u.sq.id) and u.pos.distance_to(at[u.id]) > 12.0:
				moved += 1
		ok(moved <= 3 and walking < 60, "idle men stand still at %s: %d moved, %d walk ticks" % [goal, moved, walking])


func test_idle_answers_archers() -> void:
	var s := game()
	peace(s)
	var id: int = army(s, ["footmen"], Defs.CAMP_POS + Vector2(-60, -330))[0]
	kill(s, func(u: Object) -> bool: return u.team == 0 and u.sq.id != id)
	run(s, 1.0)
	var foe: Object = s._spawn_squad("bone_archers", 1, s.squads[id].center + Vector2(0, -330))
	run(s, 25.0, func() -> bool: return foe.units.is_empty())
	ok(foe.units.size() < 8, "idle footmen charge the archers that shoot them (%d left)" % foe.units.size())


func test_raid_is_met() -> void:
	var s := game()
	peace(s)
	var post := Defs.CAMP_POS + Vector2(-60, -330)
	var ids := army(s, ["footmen", "archers"], post)
	kill(s, func(u: Object) -> bool: return u.team == 0 and not ids.has(u.sq.id))
	var scout: Object = s._spawn_squad("footmen", 0, post + Vector2(-150, 0))
	scout.from = 999
	run(s, 1.0)
	var home: Vector2 = s.squads[ids[0]].center
	built(s, "goldmine", Defs.CAMP_POS + Vector2(380, 160))
	var raid: Object = s._spawn_squad("grunts", 1, Defs.CAMP_POS + Vector2(520, 160))
	raid.raid = true
	run(s, 2.0)
	ok(s.squads[ids[0]].alarm and not scout.alarm, "the squads see the raid, a man sent out does not care")
	ok(run(s, 40.0, func() -> bool: return raid.units.is_empty()), "the raid is beaten without an order (%d left)" % raid.units.size())
	run(s, 15.0)
	ok(s.squads[ids[0]].center.distance_to(home) < 60.0, "back at the post, %d away" % s.squads[ids[0]].center.distance_to(home))
	var mine: float = bld(s, "goldmine").hp / bld(s, "goldmine").max_hp
	ok(mine > 0.6, "the mine stands, %.2f" % mine)


func test_archers_keep_distance() -> void:
	var s := game()
	peace(s)
	var id: int = army(s, ["archers"], Vector2(4000, 4870))[0]
	kill(s, func(u: Object) -> bool: return u.team == 0 and u.sq.id != id)
	var foe: Object = s._spawn_squad("grunts", 1, Vector2(4000, 4357))
	foe.order = "hold"
	s.step()
	s.cmd({"t": "attack", "ids": [id], "sq": foe.id})
	var least := 1e9
	for i in 240:
		s.step()
		for u: Object in s.squads[id].units:
			for o: Object in foe.units:
				least = minf(least, u.pos.distance_to(o.pos))
	ok(least > 170.0, "archers stop at bow range, came to %d px" % least)
	ok(foe.units.size() < 10, "and they shoot")


func test_garrison_answers_catapult() -> void:
	var s := rich()
	var ids := army(s, ["catapult"], Defs.DISTRICTS.farms.pos + Vector2(-300, 330))
	kill(s, func(u: Object) -> bool: return u.team == 0 and u.kind != "catapult")
	var g: Object = null
	for q: Object in s.squads.values():
		if q.home == "farms" and (g == null or q.goal.x < g.goal.x):
			g = q
	s.step()
	s.cmd({"t": "attack", "ids": ids, "sq": g.id})
	run(s, 40.0)
	ok(squad(s, "catapult") == null, "a lone catapult is run down by the garrison")


# ---------------------------------------------------------------- conquest

func test_capture_and_hold() -> void:
	var s := game()
	kill(s, func(u: Object) -> bool: return u.sq.home == "farms")
	var ids := army(s, ["knights", "knights", "pikemen", "pikemen", "archers"], Defs.DISTRICTS.farms.pos + Vector2(0, 180))
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS.farms.pos})
	ok(run(s, 30.0, func() -> bool: return s.stage.farms == 1), "flag taken")
	ok(s.hold_left > 40.0, "hold begins")
	# Lost during the hold...
	kill(s, func(u: Object) -> bool: return u.team == 0 and u.pos.y < 6000.0)
	ok(run(s, 45.0, func() -> bool: return s.stage.farms == 0), "flag lost without men")
	eq(s.captured.size(), 0, "not captured")
	run(s, 60.0)
	ok(s.units.filter(func(u: Object) -> bool: return u.team == 1 and u.pos.distance_to(Defs.DISTRICTS.farms.pos) < 500.0).size() > 0, "the counter-attack stays as garrison")
	# ... and taken again.
	ids = army(s, ["knights", "knights", "knights", "pikemen", "pikemen", "archers", "archers"], Defs.DISTRICTS.farms.pos + Vector2(0, 180))
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS.farms.pos})
	ok(run(s, 150.0, func() -> bool: return s.captured.has("farms")), "retaken and held")
	ok(not s.buildings.values().any(func(b: Object) -> bool: return b.district == "farms" and b.team == 1) and bld(s, "farm") != null, "farmhouse becomes a farm")
	eq(s.current_district(), "market", "market is next")
	_sane(s)


func test_market_first() -> void:
	var s := game()
	kill(s, func(u: Object) -> bool: return u.sq.home == "market")
	var ids := army(s, ["knights", "knights", "knights", "pikemen", "pikemen", "archers"], Defs.DISTRICTS.market.pos + Vector2(0, 70))
	ok(run(s, 120.0, func() -> bool: return s.captured.has("market")), "the Market can be taken before the Farms")
	eq(s.current_district(), "farms", "Farms still open")
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS.farms.pos})
	ok(run(s, 150.0, func() -> bool: return s.captured.has("farms")), "then the Farms")
	eq(s.current_district(), "townhall", "then the wall")


func test_wall_closed() -> void:
	var s := game()
	s.captured = ["farms", "market"]
	kill(s, func(u: Object) -> bool: return u.sq.home != "townhall" and u.team == 1)
	var ids := army(s, ["archers", "footmen", "footmen"], Defs.GATE_POS + Vector2(0, 510))
	s.step()
	s.cmd({"t": "move", "ids": ids, "pos": Defs.HALL_POS + Vector2(-100, 280)})
	run(s, 12.0)
	ok(s.gate_hp < 1.0, "an order beyond the wall attacks the gate")
	ok(s.boss_hp < 0.0, "the boss sleeps while the gate stands")
	for q: Object in s.squads.values():
		ok(q.team == 0 or q.home != "townhall" or q.units.size() == q.size0, "nobody is shot over the closed wall: %s %d" % [q.kind, q.units.size()])
	for u: Object in s.units:
		ok((u.team == 1) == (u.pos.y < Defs.WALL_Y), "%s on its own side" % u.kind)
	s._hurt_building(bld(s, "gate"), 99999.0, Defs.GATE_POS)
	eq(s.stage.townhall, 1, "gate stage")
	kill(s, func(u: Object) -> bool: return u.team == 1)
	run(s, 20.0)
	ok(s.boss_hp > 0.0, "the army goes on through the gate and wakes the boss")


func test_town_hall_and_after() -> void:
	var s := rich()
	kill(s, func(u: Object) -> bool: return u.team == 1)
	var kinds: Array = []
	for i in 16:
		kinds.append(["knights", "archers", "pikemen"][i % 3])
	var ids := army(s, kinds, Defs.GATE_POS + Vector2(0, 260))
	s.ai.gold = 0.0
	# The hall cannot fall before its boss.
	s._hurt_building(bld(s, "orchall"), 99999.0, Defs.HALL_POS)
	ok(s.hall_hp > 0.2, "hall holds while the boss lives")
	ok(s.boss_hp > 0.0, "hitting the hall wakes him")
	s.cmd({"t": "attack", "ids": ids, "b": bld(s, "orchall").id})
	ok(run(s, 100.0, func() -> bool: return s.stage.townhall == 1), "gate falls")
	run(s, 40.0)
	ok(s.boss_hp < 0.95, "boss bleeds: %.2f" % s.boss_hp)
	kill(s, func(u: Object) -> bool: return u.kind == "zazi")
	ok(run(s, 3.0, func() -> bool: return s.stage.townhall == 2), "boss falls")
	army(s, ["knights", "knights", "knights", "pikemen", "pikemen"], Defs.HALL_POS + Vector2(0, 380))
	ids = s.squads.values().filter(func(q: Object) -> bool: return q.team == 0).map(func(q: Object) -> int: return q.id)
	s.cmd({"t": "attack", "ids": ids, "b": bld(s, "orchall").id})
	ok(run(s, 120.0, func() -> bool: return s.state == "finale"), "hall falls")
	run(s, 9.0)
	s.finish_town()
	eq(s.state, "won", "won")
	eq(s.captured.size(), 3, "skipped districts fall too")
	eq(s.current_district(), "", "nothing left")
	eq(s.objective()[0], "obj_won", "objective")
	_sane(s)
	var hall := bld(s, "humanhall")
	kill(s, func(u: Object) -> bool: return u.kind == "knights")      # room for new men
	s._recount()
	var had: Array = s.squads.keys()
	for k: String in ["footmen", "archers"]:
		s.cmd({"t": "train", "b": hall.id, "kind": k})
	kill(s, func(u: Object) -> bool: return u.kind == "dyson")
	s.cmd({"t": "place", "kind": "house", "pos": Defs.HALL_POS + Vector2(-330, 200)})
	run(s, 60.0)
	eq(s.squads.values().filter(func(q: Object) -> bool: return q.team == 0 and q.goal.distance_to(hall.pos) < 420.0 and q.units.size() >= 10 and not had.has(q.id)).size(), 2, "the human hall trains")
	s.cmd({"t": "yablaka"})
	s.cmd({"t": "roar"})
	run(s, 120.0)
	ok(squad(s, "dyson") != null, "Dyson is back")
	eq(bld(s, "house").progress, 1.0, "free play goes on building")
	eq(s.items.yablaka, 1, "yablaka used")
	ok(s.gear_block("orc_hide") != "err_locked", "orc gear unlocked")


func test_camp_lost() -> void:
	var s := game()
	s._hurt_building(bld(s, "camp"), 1e6, Defs.CAMP_POS)
	eq(s.state, "lost", "no camp, no war")
	var h: int = s.tick
	run(s, 2.0)
	eq(s.tick, h + 40, "stepping a lost game is safe")


func test_raid_seeks() -> void:
	var s := game()
	s.grace = 0.0
	s.ai.raid = 0.0
	run(s, 6.0)
	eq(s.ai.raids, 1, "raid sent")
	kill(s, func(u: Object) -> bool: return u.team == 0)
	s.respawn.clear()
	var camp := bld(s, "camp")
	run(s, 110.0)
	ok(camp.hp < camp.max_hp, "raiders reach and attack the camp")


func test_orcs_spend() -> void:
	var s := game()
	run(s, 450.0, func() -> bool:
		if s.tick % 400 == 0:
			for b: Object in s.buildings.values():
				b.hp = maxf(b.hp, b.max_hp)      # keep the camp standing
		return false)
	ok(s.ai.spent > s.ai.earned * 0.35, "orcs spend their gold: %d of %d" % [s.ai.spent, s.ai.earned])
	var orcs: int = s.units.filter(func(u: Object) -> bool: return u.team == 1).size()
	ok(orcs < 400, "but stay within their limits: %d orcs" % orcs)


# ---------------------------------------------------------------- the dark map, places and lone men

func test_start() -> void:
	var s := game()
	var mine: Array = s.squads.values().filter(func(q: Object) -> bool: return q.team == 0).map(func(q: Object) -> String: return q.kind)
	mine.sort()
	eq(mine, ["dyson", "footmen"], "DYSON and twelve footmen")
	eq(squad(s, "footmen").units.size(), 12, "twelve")
	eq(Defs.trains("humanhall"), ["footmen", "archers"], "only footmen and archers in RIZHON")
	ok(not Defs.build_list().has("siegeyard"), "no war yard yet")
	for k: String in ["goldmine", "lumberyard", "quarry"]:
		var c: Dictionary = Defs.BUILDINGS[k].cost
		for r: String in c:
			s.res[r] -= c[r]
	for r: String in Defs.RES:
		ok(s.res[r] >= 0, "the first %s lasts for three buildings" % r)


func test_fog() -> void:
	var s := game()
	ok(s.is_seen(Defs.CAMP_POS) and not s.is_seen(Defs.DISTRICTS.farms.pos), "dark at the start")
	var part: float = s.seen_part()
	ok(part < 0.05, "%.3f seen at the start" % part)
	var id: int = squad(s, "footmen").id
	s.cmd({"t": "split", "id": id})
	s.step()
	var man: Object = null
	for q: Object in s.squads.values():
		if q.from == id:
			man = q
	ok(man != null and man.units.size() == 1 and s.squads[id].units.size() == 11, "one man leaves his squad")
	eq(s.pop, 12, "population stays")
	s.cmd({"t": "move", "ids": [man.id], "pos": Vector2(2582, 7053)})
	run(s, 25.0)
	ok(s.is_seen(Vector2(2788, 6956)), "his way is uncovered")
	ok(s.found.has("wreck"), "and he finds the wreck")
	ok(s.seen_part() > part, "more is seen")
	s.cmd({"t": "join", "ids": [man.id]})
	run(s, 30.0)
	ok(not s.squads.has(man.id), "back in the ranks")
	eq(s.squads[id].units.size(), 12, "twelve again")
	ok(s.is_seen(Vector2(2788, 6956)) and not s.is_visible(Vector2(2303, 6956)), "seen ground stays, but nobody looks there now")
	round_trip(s, "dark map")


func test_places() -> void:
	var s := rich()
	for id: String in Defs.PLACES:
		var o: Dictionary = Defs.PLACES[id]
		ok(not s.solid(s.cell(s.free_near(o.pos))) and s.free_near(o.pos).distance_to(o.pos) < 60.0, id + " can be stood on")
		ok(not s.grid.get_id_path(s.cell(Defs.CAMP_POS + Vector2(0, -220)), s.cell(s.free_near(o.pos))).is_empty(), id + " can be reached")
	s.seen.fill(255)
	eq(s.place_error("goldmine", Defs.PLACES.goldhill.pos), "err_foe", "guarded")
	kill(s, func(u: Object) -> bool: return u.team == 1)
	var p: Vector2 = Defs.PLACES.goldhill.pos
	army(s, ["footmen"], p)
	run(s, 2.0)
	ok(s.found.has("goldhill"), "claimed")
	eq(s.place_error("goldmine", s.free_near(p)), "", "a mine may stand here")
	eq(s.place_error("house", s.free_near(p)), "", "and so may a house")
	s.cmd({"t": "place", "kind": "goldmine", "pos": p})
	s.step()
	var m := bld(s, "goldmine")
	m.progress = 1.0
	m.hp = m.max_hp
	eq(s.prod(m.id).gold, 26, "double")
	m.hp = m.max_hp * 0.3
	eq(s.prod(m.id).gold, 26, "the men hide inside, the gold keeps coming")
	for id: String in Defs.PLACES:
		army(s, ["footmen"], Defs.PLACES[id].pos + Vector2(180, 0))
	run(s, 3.0)
	eq(Defs.PLACES.keys().filter(func(q: String) -> bool: return not s.found.has(q)), [], "every place can be done")
	ok(s.items.has("boots") and s.items.has("vodka") and s.items.has("cloak") and s.items.has("horn"), "all relics")
	ok(s._fx.speed > 0.0 and s._fx.build > 0.0, "and they work")
	round_trip(s, "places")


# ---------------------------------------------------------------- determinism and saves

func script_step(s: Object, i: int) -> void:
	# The same commands for every run of the same length.
	match i:
		5: s.cmd({"t": "place", "kind": "barracks", "pos": Defs.CAMP_POS + Vector2(-300, -100)})
		6: s.cmd({"t": "place", "kind": "goldmine", "pos": Defs.CAMP_POS + Vector2(320, -60)})
	if i > 100 and i % 160 == 0:
		var b := bld(s, "barracks")
		if b != null:
			s.cmd({"t": "train", "b": b.id, "kind": "footmen"})
	if i % 700 == 600:
		var ids: Array = []
		for q: Object in s.squads.values():
			if q.team == 0:
				ids.append(q.id)
		s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS[s.current_district()].pos if s.current_district() != "" else Defs.HALL_POS})
		s.cmd({"t": "roar"})


func test_determinism() -> void:
	var a := rich()
	var b := rich()
	var same := true
	for i in 3600:
		script_step(a, i)
		script_step(b, i)
		a.step()
		b.step()
		same = same and (i % 100 != 0 or a.state_hash() == b.state_hash())
	ok(same and a.state_hash() == b.state_hash(), "same seed and commands give the same war")
	ok(a.stats.killed > 0, "and there was a war")


func round_trip(s: Object, what: String) -> void:
	# As the game does it: through JSON text and back.
	var d: Dictionary = JSON.parse_string(JSON.stringify(s.snapshot()))
	var r: Object = load("res://sim/sim.gd").new("casual", d)
	eq(r.state_hash(), s.state_hash(), what + ": same state after loading")
	eq([r.res, r.pop, r.pop_cap, r.income, r.difficulty], [s.res, s.pop, s.pop_cap, s.income, s.difficulty], what + ": books")
	var first := -1
	for i in 600:
		s.step()
		r.step()
		if first < 0 and r.state_hash() != s.state_hash():
			first = i
	eq(first, -1, what + ": first tick that differs after loading")


func test_save_load() -> void:
	var s := rich()
	for i in 700:
		script_step(s, i)
		s.step()
	s.cmd({"t": "train", "b": bld(s, "barracks").id, "kind": "footmen"})
	round_trip(s, "queue and march")
	for i in range(1300, 2300):
		script_step(s, i)
		s.step()
	round_trip(s, "battle at the Farms")
	kill(s, func(u: Object) -> bool: return u.sq.home == "farms")
	army(s, ["knights", "archers"], Defs.DISTRICTS.farms.pos)
	run(s, 20.0)
	round_trip(s, "hold")
	var ids := army(s, ["knights", "archers", "catapult", "footmen", "knights", "archers"], Defs.GATE_POS + Vector2(0, 660))
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.HALL_POS + Vector2(0, 230)})
	run(s, 1.0)
	round_trip(s, "siege of the gate")
	if bld(s, "gate") != null:
		s._hurt_building(bld(s, "gate"), 99999.0, Defs.GATE_POS)
	run(s, 1.0)
	round_trip(s, "gate broken")
	run(s, 6.0)
	s._wake_boss()
	round_trip(s, "boss")
	kill(s, func(u: Object) -> bool: return u.team == 1)
	run(s, 2.0)
	s._hurt_building(bld(s, "orchall"), 99999.0, Defs.HALL_POS)
	s.finish_town()
	s.cmd({"t": "train", "b": bld(s, "humanhall").id, "kind": "archers"})
	run(s, 3.0)
	round_trip(s, "after the victory")


## Random orders of every kind, valid or not, never break the rules or a saved game.
func test_random_orders() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 3
	var s := rich("casual")
	for i in 3000:
		if i % 25 == 0:
			var ids: Array = []
			for q: Object in s.squads.values():
				if r.randf() < 0.5:
					ids.append(q.id)     # enemy ids too
			var bs: Array = s.buildings.keys()
			var bid: int = bs[r.randi() % bs.size()] if r.randf() < 0.95 else 99999
			var p := Vector2(r.randf_range(-100, 8100), r.randf_range(-100, 8100))
			if r.randf() < 0.5:
				p = Defs.CAMP_POS + Vector2(r.randf_range(-600, 600), r.randf_range(-600, 400))
			var kind: String = Defs.BUILD_ORDER[r.randi() % Defs.BUILD_ORDER.size()]
			var b: Object = s.buildings.get(bid)
			match r.randi() % 18:
				16: s.cmd({"t": "split", "id": ids[0] if not ids.is_empty() else -1})
				17: s.cmd({"t": "join", "ids": ids})
				0: s.cmd({"t": "move", "ids": ids, "pos": p})
				1, 2: s.cmd({"t": "attack_move", "ids": ids, "pos": p})
				3: s.cmd({"t": "attack", "ids": ids, "b": bid})
				4: s.cmd({"t": "attack", "ids": ids, "sq": ids[0] if not ids.is_empty() else -1})
				5: s.cmd({"t": "hold", "ids": ids})
				6: s.cmd({"t": "stop", "ids": ids})
				7, 8: s.cmd({"t": "place", "kind": kind, "pos": p})
				9: s.cmd({"t": "assist", "ids": ids, "b": bid})
				10, 11:
					var tr: Array = Defs.BUILDINGS[b.kind].get("trains", []) if b != null else ["footmen"]
					s.cmd({"t": "train", "b": bid, "kind": tr[r.randi() % tr.size()] if not tr.is_empty() else "footmen"})
				12: s.cmd({"t": ["cancel_train", "upgrade", "demolish"][r.randi() % 3], "b": bid})
				13: s.cmd({"t": "learn", "node": Defs.TREE.keys()[r.randi() % 9]}); s.cmd({"t": "gear", "id": Defs.GEAR.keys()[r.randi() % 4]})
				14: s.cmd({"t": ["roar", "yablaka"][r.randi() % 2]})
				15: s.cmd({"t": ["repair", "cancel_upgrade"][r.randi() % 2], "b": bid})
		s.step()
		if i % 40 == 0:
			_sane(s)
	round_trip(s, "random orders")


# ---------------------------------------------------------------- the second town

func test_second_town() -> void:
	var c := {"level": 5, "xp": 720, "points": 2, "tree": {"war1": true}, "gear": {"blades": true}, "items": {"yablaka": 1}, "taken": ["rizhon"]}
	var s: Object = load("res://sim/sim.gd").new("normal", {}, "amsterdam", c)
	eq(s.town, "amsterdam", "town")
	eq(s.level, 5, "level carried")
	eq(s.squads.values().filter(func(q: Object) -> bool: return q.team == 0).size(), 5, "DYSON and four squads")
	ok(s.income.gold >= 10, "RIZHON pays tribute")
	eq(s.current_district(), "farms", "first district")
	# Every garrison and yard can be reached from the camp through the gate or the bridges.
	for d: String in Defs.DISTRICT_ORDER.slice(0, -1):
		var ids := army(s, ["knights", "knights", "knights"], Defs.CAMP_POS + Vector2(0, -230))
		kill(s, func(u: Object) -> bool: return u.team == 1)
		s.ai.gold = 0.0
		s.cmd({"t": "move", "ids": ids, "pos": Defs.DISTRICTS[d].pos + Vector2(0, 60)})
		ok(run(s, 280.0, func() -> bool: return s.stage[d] == 2), d + " falls")
	eq(s.objective()[0], "obj_gate", "gate next")
	round_trip(s, "second town")
	kill(s, func(u: Object) -> bool: return u.team == 1)
	var ids := army(s, ["knights", "knights", "pikemen", "pikemen", "knights", "knights", "pikemen", "pikemen"], Defs.GATE_POS + Vector2(0, 260))
	s.ai.gold = 0.0
	s.cmd({"t": "attack", "ids": ids, "b": bld(s, "orchall").id})
	ok(run(s, 120.0, func() -> bool: return s.stage.townhall == 1), "gate falls")
	s._wake_boss()
	ok(squad(s, "john") != null, "YEEV REYS fights here")
	kill(s, func(u: Object) -> bool: return u.kind == "john")
	ok(run(s, 3.0, func() -> bool: return s.stage.townhall == 2), "boss falls")
	s._hurt_building(bld(s, "orchall"), 99999.0, Defs.HALL_POS)
	run(s, 9.0)
	s.finish_town()
	eq(s.state, "won", "won")
	ok(s.items.has("ring"), "RING OF JU")
	round_trip(s, "second town won")
	load("res://sim/sim.gd").new()                       # back to RIZHON for the other tests


func test_goblins() -> void:
	var s: Object = load("res://sim/sim.gd").new("normal", {}, "amsterdam", {"taken": ["rizhon"]})
	ok(Defs.build_list().has("siegeyard"), "the war yard opens here")
	eq(Defs.trains("siegeyard"), ["knights", "catapult"], "it trains knights and catapults")
	for k: String in Defs.foes("amsterdam"):
		ok(k == "john" or Defs.UNITS[k].get("folk", "") == "goblin", k + " is a goblin")
	for u: Object in s.units:
		ok(u.team == 0 or Defs.UNITS[u.kind].get("folk", "") == "goblin", u.kind + " on the map is a goblin")
	for b: Object in s.buildings.values():
		if b.team == 1 and b.kind != "gate":
			ok(Defs.sprite_of(b.kind).begins_with("g_"), b.kind + " looks like a goblin building")
		if Defs.BUILDINGS[b.kind].get("enemy", false):
			ok(s.free_near(b.pos + Vector2(0, 90)).distance_to(b.pos) < 260.0, b.kind + " can be reached")
	for id: String in Defs.PLACES:
		var o: Dictionary = Defs.PLACES[id]
		ok(s.free_near(o.pos).distance_to(o.pos) < 60.0, id + " can be stood on")
		ok(not s.grid.get_id_path(s.cell(Defs.CAMP_POS + Vector2(0, -220)), s.cell(s.free_near(o.pos))).is_empty(), id + " can be reached")
	for d: String in Defs.RAID_FROM:
		for p: Vector2 in Defs.RAID_FROM[d]:
			ok(not s.grid.get_id_path(s.cell(p), s.cell(Defs.CAMP_POS + Vector2(0, -220))).is_empty(), "raids from %s find the camp" % d)
	# Inventions: one after another, and they change the goblins.
	ok(not s.tech("stew"), "no inventions at first")
	var g: Object = s.units.filter(func(u: Object) -> bool: return u.kind == "g_cutter")[0]
	var v: float = g.speed
	s.ai.up = 1
	s._stats(g)
	ok(s.tech("stew") and not s.tech("powder") and g.speed > v * 1.05, "stew makes them faster")
	s.ai.up = 3
	s._stats(g)
	ok(g.armor > Defs.UNITS.g_cutter.armor, "scrap armour protects")
	eq(s.gear_block("goblin_powder"), "err_locked", "goblin powder waits for the army base")
	ok(s.gear_block("orc_hide") != "err_locked", "orc gear is known since RIZHON")
	# A bomb hits a crowd.
	kill(s, func(u: Object) -> bool: return u.team == 1)
	var ids := army(s, ["footmen", "footmen"], Defs.CAMP_POS + Vector2(0, -500))
	s._spawn_squad("g_bomber", 1, Defs.CAMP_POS + Vector2(0, -690))
	s._spawn_squad("g_junk", 1, Defs.CAMP_POS + Vector2(60, -800))
	run(s, 5.0)
	var hurt := 0
	for id: int in ids:
		if s.squads.has(id):
			for u: Object in s.squads[id].units:
				hurt += 1 if u.hp < u.max_hp else 0
			hurt += 12 - s.squads[id].units.size()
	ok(hurt >= 4, "bombs and scrap hit several men (%d)" % hurt)
	round_trip(s, "goblins")
	load("res://sim/sim.gd").new()


# ---------------------------------------------------------------- the third town

func test_third_town() -> void:
	var c := {"level": 8, "xp": 2000, "points": 0, "tree": {"war1": true}, "gear": {}, "items": {"yablaka": 1, "ring": 1}, "taken": ["rizhon", "amsterdam"]}
	var s: Object = load("res://sim/sim.gd").new("normal", {}, "bomboklat", c)
	ok(s.income.gold >= 26, "two towns pay tribute")
	eq(s.squads.values().filter(func(q: Object) -> bool: return Defs.UNITS[q.kind].get("iron", false)).size() > 10, true, "cyborgs hold the town")
	for d: String in Defs.DISTRICT_ORDER.slice(0, -1):
		var ids := army(s, ["knights", "knights", "knights"], Defs.CAMP_POS + Vector2(0, -230))
		kill(s, func(u: Object) -> bool: return u.team == 1)
		s.ai.gold = 0.0
		s.cmd({"t": "move", "ids": ids, "pos": Defs.DISTRICTS[d].pos + Vector2(0, 60)})
		ok(run(s, 170.0, func() -> bool: return s.stage[d] == 2), d + " falls")
	round_trip(s, "third town")
	kill(s, func(u: Object) -> bool: return u.team == 1)
	var ids := army(s, ["knights", "knights", "pikemen", "pikemen", "knights", "knights", "pikemen", "pikemen"], Defs.GATE_POS + Vector2(0, 260))
	s.ai.gold = 0.0
	s.cmd({"t": "attack", "ids": ids, "b": bld(s, "orchall").id})
	ok(run(s, 120.0, func() -> bool: return s.stage.townhall == 1), "gate falls")
	s._wake_boss()
	ok(run(s, 60.0, func() -> bool: return float(s.ai.get("steam", 99.0)) > 8.0 and s.ai.has("steam") and s.boss_hp < 1.0), "ILAM DVESTI lets off steam")
	round_trip(s, "boss fight")
	kill(s, func(u: Object) -> bool: return u.kind == "ilam")
	ok(run(s, 3.0, func() -> bool: return s.stage.townhall == 2), "boss falls")
	s._hurt_building(bld(s, "orchall"), 99999.0, Defs.HALL_POS)
	run(s, 9.0)
	s.finish_town()
	eq(s.state, "won", "won")
	ok(s.items.has("koka"), "KOKAYINA")
	load("res://sim/sim.gd").new()


# ---------------------------------------------------------------- performance

func test_performance() -> void:
	var s := rich("hard")
	kill(s, func(u: Object) -> bool: return u.sq.home == "farms")
	var kinds: Array = []
	for i in 9:
		kinds.append(["footmen", "archers", "pikemen"][i % 3])
	var ids := army(s, kinds, Defs.DISTRICTS.market.pos + Vector2(-500, 500))
	s.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS.market.pos})
	ok(s.units.size() >= 200, "%d soldiers" % s.units.size())
	var worst := 0
	var t0 := Time.get_ticks_usec()
	for i in 800:
		var t := Time.get_ticks_usec()
		s.step()
		worst = maxi(worst, Time.get_ticks_usec() - t)
	var avg := (Time.get_ticks_usec() - t0) / 800.0 / 1000.0
	print("     average tick %.2f ms, worst %.1f ms, %d soldiers left" % [avg, worst / 1000.0, s.units.size()])
	ok(avg < 3.0, "average tick %.2f ms" % avg)


func test_smooth_lowers_and_returns() -> void:
	var s := Smooth.new()
	s._judge(60.0)
	eq(Smooth.level, 0, "a fast computer keeps every pixel")
	s._judge(20.0)
	eq(Smooth.level, 1, "a slow one draws fewer")
	s._judge(30.0)
	eq(Smooth.level, 2, "it helped and is still slow: fewer again")
	s._judge(45.0)
	eq(Smooth.level, 2, "fluid now: stays")
	Smooth.level = 0
	s._judge(20.0)
	s._judge(20.5)
	eq(Smooth.level, 0, "no gain: one step back")
	ok(Smooth._done, "and no more trying")
	Smooth.level = 0
	Smooth._done = false
	s.free()
