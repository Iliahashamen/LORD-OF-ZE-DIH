extends SceneTree
## How an army gets through the broken gate.  TOWN=amsterdam godot --headless --path . -s tests/gate.gd -- <squads>
func _initialize() -> void: _go.call_deferred()

func _go() -> void:
	var D: Variant = load("res://sim/defs.gd")
	var s: Variant = load("res://sim/sim.gd").new("normal", {}, OS.get_environment("TOWN") if OS.has_environment("TOWN") else "rizhon")
	for q: Variant in s.squads.values().duplicate():
		for u: Variant in q.units.duplicate(): s._die(u, null)
	var shut := OS.get_cmdline_user_args().size() > 1           # a second word: the gate is still closed
	for x: Variant in s.buildings.values().duplicate():
		if x.team == 1 and not (shut and x.kind == "gate"): s._hurt_building(x, 99999, x.pos)
	var n := int(OS.get_cmdline_user_args()[0])
	var men: Array = []
	var goal: Vector2 = D.GATE_POS + Vector2(0, -420)
	for i in n:
		var q: Variant = s._spawn_squad("footmen", 0, D.GATE_POS + Vector2(-300 + 150 * (i % 5), 500 + 130 * (i / 5)))
		q.order = "move"
		q.goal = goal + Vector2(-240 + 120 * (i % 5), -110 * (i / 5))
		s._form(q, Vector2.UP)
		men.append_array(q.units)
	if shut:
		for q: Variant in s.squads.values():
			if q.team == 0: s.cmd({"t": "attack_move", "ids": [q.id], "pos": goal})
	for t in 60:
		for k in int(1.0 / D.TICK): s.step()
		var past := 0
		var still := 0
		for u: Variant in men:
			if u.pos.y < D.GATE_POS.y - 120: past += 1
			elif u.pos.distance_to(u.prev) < 0.05: still += 1
		if shut and s.gate_hp > 0.0 and t % 2 == 1:           # how deep men stand in each other, 0 = side by side
			var deep := 0.0
			for u: Variant in men:
				var worst := 0.0
				for v: Variant in men:
					if v != u: worst = maxf(worst, 1.0 - u.pos.distance_to(v.pos) / (u.r + v.r))
				deep += worst / men.size()
			print(t + 1, " s  gate ", snappedf(s.gate_hp, 0.01), "  overlap ", snappedf(deep, 0.01))
		if t % 4 == 3: print(t + 1, " s  through ", past, " of ", men.size(), "  waiting before it ", still)
		if past == men.size(): print("all through after ", t + 1); break
	quit()
