extends SceneTree
## Plays a town (TOWN=amsterdam; FRESH=1 without the hero of RIZHON) headless through the public command API, at a human pace: one decision every few seconds.
## godot --headless --path . -s tests/bot.gd -- <good|poor|idle> <difficulty> [max minutes] [seed] [log]
##   good  steady economy, mixed army, waits until the odds look right, pulls back to regroup, defends the camp
##   poor  slow, few mines, footmen mostly, attacks too early, notices trouble late, never upgrades
##   idle  builds one mine and one squad, then does nothing
const DT := 0.05
var sim: Object
var mode := "good"
var act_every := 3.0
var next_act := 6.0
var turn := 0
var plan: Array = []
var pushing := false
var push_size := 0
var rest_until := 0.0
var order_at := 0.0
var defended := -99.0
var retreats := {"farms": 0, "farms2": 0, "market": 0, "armybase": 0, "workshop": 0, "townhall": 0}
var taken := {}
var low_camp := 1.0
var extra := {"wood": 0, "stone": 0}
var more := 0
var push_t := 0.0
var last_d := "farms"


func _initialize() -> void:
	_run.call_deferred()


func _place(kind: String) -> bool:
	if sim.build_block(kind) != "":
		return false
	for ring in range(3, 14):
		for i in 16:
			var p: Vector2 = Defs.CAMP_POS + Vector2.from_angle(i * TAU / 16.0 + ring) * ring * 45.0
			if sim.place_error(kind, p) == "":
				sim.cmd({"t": "place", "kind": kind, "pos": p})
				return true
	return false


func _army() -> Array:
	var ids: Array = []
	for s: Object in sim.squads.values():
		if s.team == 0 and not sim.reserves.has(s.id) and not Defs.UNITS[s.kind].get("worker", false):
			ids.append(s.id)
	return ids


func _count(ids: Array) -> int:
	var n := 0
	for id: int in ids:
		n += sim.squads[id].units.size()
	return n


func _center(ids: Array) -> Vector2:
	var c := Vector2.ZERO
	var n := 0
	for id: int in ids:
		for u: Object in sim.squads[id].units:
			c += u.pos
			n += 1
	return c / maxi(1, n)


func _rally() -> Vector2:
	for d: String in ["workshop", "armybase", "market", "farms2", "farms"]:
		if sim.captured.has(d) and (sim.stage.get("armybase", 0) == 2 or d != "farms2"):
			return Defs.DISTRICTS[d].pos + Vector2(0, 60)
	return Defs.CAMP_POS + Vector2(0, -230)


func _threat() -> Object:
	for u: Object in sim.units:
		if u.team == 1 and (u.pos.distance_to(Defs.CAMP_POS) < 700.0 or sim.captured.any(func(d: String) -> bool: return u.pos.distance_to(Defs.DISTRICTS[d].pos) < 300.0)):
			return u
	return null


## One thing a player does with the economy; true when something was done.
func _economy() -> bool:
	if not plan.is_empty():
		if _place(plan[0]):
			plan.pop_front()
			return true
		if not Defs.open(Defs.BUILDINGS[plan[0]]):
			plan.pop_front()
			return false
		if sim.build_block(plan[0]) == "err_locked":
			plan.append(plan.pop_front())
		# Short of wood or stone with gold in the chest: a good player fixes the shortage first.
		for q: Array in [["wood", "lumberyard"], ["stone", "quarry"]]:
			if mode == "good" and sim.res.gold > 130 and sim.build_block(plan[0]) == "err_" + q[0] and plan[0] != q[1] and extra[q[0]] < 2 and _place(q[1]):
				extra[q[0]] += 1
				return true
	if mode == "good":
		for g: String in ["blades", "mail"]:
			if sim.gear_block(g) == "":
				sim.cmd({"t": "gear", "id": g})
				return true
	if sim.points > 0 and (mode == "good" or turn % 5 == 0):
		for node: String in ["war1", "rul1", "war2", "cmd1", "rul2", "cmd2", "war3"]:
			if sim.tree_block(node) == "":
				sim.cmd({"t": "learn", "node": node})
				return true
	if plan.is_empty() and sim.res.gold > 900 and more < 3:
		more += 1
		plan = [["barracks", "house"], ["archery", "house"], ["barracks", "house", "house"]][more - 1]
	var full: bool = sim.pop > sim.pop_cap - 12
	for b: Object in sim.buildings.values():
		if b.team != 0 or b.progress < 1.0:
			continue
		if mode == "good" and (plan.size() < 9 or full) and b.tier < (1 if plan.size() > 3 else 2) and b.kind in ["goldmine", "house", "farm"] and (b.kind != "house" or full) and sim.can_afford(sim.upgrade_cost(b.id)):
			sim.cmd({"t": "upgrade", "b": b.id})
			return true
	if full and plan.is_empty() and _place("house"):
		return true
	# Save up for the building that is next, unless the army is still tiny.
	var saving: bool = not plan.is_empty() and sim.build_block(plan[0]) != "err_locked" and mode == "good" and _count(_army()) > 22 and turn % 3 != 0
	if saving:
		return false
	for b: Object in sim.buildings.values():
		if b.team != 0 or b.progress < 1.0 or b.queue.size() >= 2:
			continue
		if b.kind in ["camp", "humanhall"] and turn > 12 and sim.train_block(b.id, "v_builder") == "" and (mode == "good" or sim.builders() == 0):
			sim.cmd({"t": "train", "b": b.id, "kind": "v_builder"})
			return true
		var opts: Array = Defs.trains(b.kind).filter(func(q: String) -> bool: return q != "v_builder")
		if opts.is_empty():
			continue
		var k: String = opts[sim.stats.trained % opts.size()] if mode == "good" or turn % 4 == 0 else opts[0]
		if sim.train_block(b.id, k) == "":
			sim.cmd({"t": "train", "b": b.id, "kind": k})
			return true
	return false


func _war(t: float) -> void:
	var ids := _army()
	if ids.is_empty():
		return
	var n := _count(ids)
	var foe := _threat()
	if foe != null and t - defended > (8.0 if mode == "good" else 25.0) and (not pushing or mode == "good" and _center(ids).distance_to(foe.pos) < 4500.0):
		defended = t
		sim.cmd({"t": "attack_move", "ids": ids, "pos": foe.pos})
		return
	if sim.current_district() != last_d:
		last_d = sim.current_district()
		if sim.stage.townhall == 0:
			pushing = false        # a district fell: gather again
			rest_until = t + (10.0 if mode == "good" else 25.0)
	if not sim.reserves.is_empty() and (not pushing or sim.reserves.size() >= 3 or n < 15):
		var at := _rally() if mode == "good" else Defs.CAMP_POS + Vector2(0, -210)
		sim.cmd({"t": "deploy", "ids": sim.reserves.duplicate(), "pos": at})
		return
	var d: String = sim.current_district()
	if d == "":
		return
	if not pushing and mode == "good" and _explore(ids, n, t):
		return
	var need: Dictionary = {"farms": 30, "farms2": 40, "market": 58, "armybase": 75, "workshop": 85, "townhall": 105} if mode == "good" else {"farms": 28, "farms2": 34, "market": 40, "armybase": 50, "workshop": 60, "townhall": 60 + 20 * mini(4, retreats.townhall)}
	if not pushing:
		var ready: bool = n >= need[d] or n >= sim.pop_cap - 14 and plan.is_empty()
		if mode == "good" and d != "farms" and sim.power_hint(d) == "hint_weak" and n < sim.pop_cap - 14:
			ready = false
		if t > rest_until and ready:
			pushing = true
			push_size = n
			push_t = t
			order_at = 0.0
		elif _center(ids).distance_to(_rally()) > 260.0 and t > order_at:
			order_at = t + 12.0
			sim.cmd({"t": "move" if foe == null else "attack_move", "ids": ids, "pos": _rally()})
		return
	var tired: bool = mode != "good" and t - push_t > 200.0 and n < push_size * 0.7      # feeding men in one by one does not work
	if (n < push_size * (0.4 if mode == "good" else 0.22) or tired) and (d == "townhall" or sim.stage[d] != 1) or n < 6:
		pushing = false
		retreats[d] += 1
		rest_until = t + (20.0 if mode == "good" else 45.0)
		sim.cmd({"t": "move", "ids": ids, "pos": _rally()})
		return
	if sim.roar_cd <= 0.0 and ids.any(func(i: int) -> bool: return sim.squads[i].combat > 0.0) and (mode == "good" or turn % 3 == 0):
		sim.cmd({"t": "roar"})
		return
	if t < order_at:
		return
	order_at = t + (7.0 if mode == "good" else 14.0)
	if d != "townhall":
		sim.cmd({"t": "attack_move", "ids": ids, "pos": Defs.DISTRICTS[d].pos})
	elif sim.stage.townhall == 1:
		sim.cmd({"t": "attack_move", "ids": ids, "pos": Defs.HALL_POS + Vector2(0, 260)})
	else:
		for b: Object in sim.buildings.values():
			if b.kind == ("gate" if sim.stage.townhall == 0 else "orchall"):
				sim.cmd({"t": "attack", "ids": ids, "b": b.id})


## A good player looks for places off the road while the army grows: the nearest one that the men at hand can take.
var trip := ""
var trip_t := 0.0
func _explore(ids: Array, n: int, t: float) -> bool:
	if trip != "" and (sim.found.has(trip) or t - trip_t > 150.0 or n < 8):
		trip = ""
		rest_until = t + 8.0
		order_at = 0.0
	if trip == "" and t > rest_until and n >= 12 and _threat() == null:
		var bd := 3300.0
		for id: String in Defs.PLACES:
			var o: Dictionary = Defs.PLACES[id]
			if not sim.found.has(id) and n >= 12 + o.get("guard", []).size() * 11:
				var q: float = o.pos.distance_to(_rally())
				if q < bd:
					bd = q
					trip = id
		trip_t = t
		order_at = 0.0
	if trip == "":
		return false
	if t > order_at:
		order_at = t + 9.0
		sim.cmd({"t": "attack_move", "ids": ids, "pos": Defs.PLACES[trip].pos})
	return true


func _run() -> void:
	var args := OS.get_cmdline_user_args()
	mode = args[0] if args.size() > 0 else "good"
	var diff := args[1] if args.size() > 1 else "normal"
	var limit := (float(args[2]) if args.size() > 2 else 45.0) * 60.0
	var talk := args.size() > 4
	var town := OS.get_environment("TOWN") if OS.has_environment("TOWN") else "rizhon"
	var carry := {} if town == "rizhon" or OS.has_environment("FRESH") else {"level": 8, "xp": 2000, "points": 1, "tree": {"war1": true, "rul1": true, "war2": true, "cmd1": true, "rul2": true, "cmd2": true}, "gear": {"blades": true, "mail": true}, "items": {"yablaka": 1, "ring": 1}, "taken": ["rizhon", "amsterdam"]} if town == "bomboklat" else {"level": 6, "xp": 0, "points": 1, "tree": {"war1": true, "rul1": true, "war2": true, "cmd1": true}, "gear": {"blades": true, "mail": true}, "items": {"yablaka": 1}, "taken": ["rizhon"]}
	sim = load("res://sim/sim.gd").new(diff, {}, town, carry)
	if args.size() > 3:
		sim.rng.seed = int(args[3])
	plan = {"good": ["goldmine", "barracks", "lumberyard", "farm", "house", "goldmine", "quarry", "archery", "house", "goldmine", "house", "house", "goldmine", "siegeyard", "house", "smithy", "house"],
		"poor": ["goldmine", "barracks", "house", "goldmine", "house", "farm", "house"],
		"idle": ["goldmine", "barracks"]}[mode]
	act_every = 4.0 if mode == "good" else 6.5
	var worst := 0
	var log_t := 0
	var real := Time.get_ticks_msec()
	while sim.tick * DT < limit and sim.state != "lost" and sim.state != "won":
		var t0 := Time.get_ticks_usec()
		sim.step()
		worst = maxi(worst, Time.get_ticks_usec() - t0)
		if sim.state == "finale":
			taken["townhall"] = snappedf(sim.tick * DT / 60.0, 0.1)
			sim.finish_town()
			break
		var t: float = sim.tick * DT
		for d: String in sim.captured:
			if not taken.has(d):
				taken[d] = snappedf(t / 60.0, 0.1)
		if sim.tick % 20 == 0:
			var hp := 0.0
			for b: Object in sim.buildings.values():
				if b.kind == "camp":
					hp = b.hp / b.max_hp
			low_camp = minf(low_camp, hp)
		if t >= next_act:
			next_act = t + act_every
			turn += 1
			if mode == "idle":
				if not plan.is_empty():
					_economy()
				elif sim.stats.trained < 1 and turn % 2 == 0:
					_economy()
				elif not sim.reserves.is_empty():
					sim.cmd({"t": "deploy", "ids": sim.reserves.duplicate(), "pos": _rally()})
			elif turn % 2 == 0 or not _economy():
				_war(t)
		if talk and int(t) / 60 != log_t:
			log_t = int(t) / 60
			print("TEST %2d min  army %3d orcs %3d  gold %4d(+%d) food %d wood %d stone %d pop %d/%d %s gate %.2f boss %.2f hall %.2f  killed %d lost %d lvl %d ai gold %d raids %d up %d extra %d calls %d ref %d push %s camp %.2f" % [log_t, _count(_army()), sim.units.filter(func(u: Object) -> bool: return u.team == 1).size(), sim.res.gold, sim.income.gold, sim.res.food, sim.res.wood, sim.res.stone, sim.pop, sim.pop_cap, str(sim.stage.values()), sim.gate_hp, sim.boss_hp, sim.hall_hp, sim.stats.killed, sim.stats.lost, sim.level, int(sim.ai.gold), sim.ai.raids, sim.ai.up, sim.ai.extra, sim.ai.calls, sim.ai.refills, pushing, low_camp])
	print("TEST RESULT %-5s %-6s %-5s %5.1f min  taken %s  killed %d lost %d  retreats %s  raids %d spent %d/%d  found %d camp low %.2f  worst tick %.1f ms avg %.2f" % [mode, diff, sim.state, sim.tick * DT / 60.0, str(taken).replace("\"", ""), sim.stats.killed, sim.stats.lost, str(retreats.values()), sim.ai.raids, sim.ai.spent, sim.ai.earned, sim.found.size(), low_camp, worst / 1000.0, float(Time.get_ticks_msec() - real) / sim.tick])
	quit()
