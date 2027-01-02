extends SceneTree
## How long one tick of a big battle takes, part by part. godot --headless --path . --script tests/crowd.gd -- <our men> <enemies>
func _initialize() -> void:
	_main.call_deferred()


func _main() -> void:
	var a := OS.get_cmdline_user_args()
	var ours := int(a[0]) if a.size() > 0 else 350
	var foes := int(a[1]) if a.size() > 1 else 350
	var s: Variant = load("res://sim/sim.gd").new("normal", {}, "rizhon")
	var c: Vector2 = load("res://sim/defs.gd").CAMP_POS + Vector2(250, 0)
	var n := 0
	while n < ours:
		var q: Variant = s._spawn_squad(["footmen", "archers", "footmen"][n % 3], 0, c + Vector2(n % 60 * 5, -n))
		n += q.units.size()
		q.order = "attack_move"
		q.goal = c + Vector2(700, -200)
	n = 0
	while n < foes:
		var q: Variant = s._spawn_squad(["grunts", "bone_archers", "grunts"][n % 3], 1, c + Vector2(700 + n % 60 * 5, -n))
		n += q.units.size()
		q.raid = true
		q.order = "attack_move"
		q.goal = c
	for u: Variant in s.units:
		u.max_hp = 9000.0
		u.hp = 9000.0
	s._recount()
	for i in 40:
		s.step()
	var t := {}
	var worst := 0
	for i in 160:
		var t0 := Time.get_ticks_usec()
		s.step()
		var d := Time.get_ticks_usec() - t0
		t.step = t.get("step", 0) + d
		worst = maxi(worst, d)
		for f: String in ["_separate", "_look"]:
			t0 = Time.get_ticks_usec()
			s.call(f)
			t[f] = t.get(f, 0) + Time.get_ticks_usec() - t0
		t0 = Time.get_ticks_usec()
		for q: Variant in s.squads.values():
			q.think = 0.0 if (q.id + i) % 7 == 0 else 1.0
			s._think_squad(q)
		t.think = t.get("think", 0) + Time.get_ticks_usec() - t0
	for k: String in t:
		print(k, " ", snappedf(t[k] / 160000.0, 0.01), " ms")
	print("worst ", worst / 1000.0, " ms, men ", s.units.size())
	var t1 := Time.get_ticks_usec()
	var snap: Variant = s.snapshot()
	print("snapshot ", (Time.get_ticks_usec() - t1) / 1000.0, " ms, ", JSON.stringify(snap).length() / 1000, " KB")
	quit()
