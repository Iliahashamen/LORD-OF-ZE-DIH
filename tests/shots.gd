extends Node
## Real battle scene with fast-forward, for screenshots.  xvfb-run -a godot --rendering-driver opengl3 --resolution 1280x720 --path . res://tests/shots.tscn -- <outdir> <set>
var b: Node
var out := "/tmp/shots"

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	DirAccess.make_dir_recursive_absolute(out)
	Game.settings.master = 0.0
	if OS.has_environment("TOWN"):
		Game.town = OS.get_environment("TOWN")
	b = load("res://view/battle.tscn").instantiate()
	add_child(b)
	await _wait(0.6)
	b.hud._tut.visible = false
	match a[1]:
		"crowd":                               # 350 against 350: what the drawing side costs
			for i in 32:
				var q: Variant = b.sim._spawn_squad("footmen", 0, Defs.CAMP_POS + Vector2(250 + i % 8 * 70, -200 + i / 8 * 70))
				q.order = "attack_move"
				q.goal = Defs.CAMP_POS + Vector2(800, 0)
				q = b.sim._spawn_squad("grunts", 1, Defs.CAMP_POS + Vector2(850 + i % 8 * 70, -200 + i / 8 * 70))
				q.raid = true
				q.order = "attack_move"
				q.goal = Defs.CAMP_POS
			for u: Variant in b.sim.units:
				u.max_hp = 9000.0
				u.hp = 9000.0
			b.focus(Defs.CAMP_POS + Vector2(550, 0))
			await _wait(4.0)
			var cost := {}
			for i in 30:
				for f: String in ["_sync_units", "_sync_flat", "_sync_buildings", "_hover"]:
					var t0 := Time.get_ticks_usec()
					b.call(f)
					cost[f] = cost.get(f, 0) + Time.get_ticks_usec() - t0
				var t1 := Time.get_ticks_usec()
				b.sim.step()
				cost.step = cost.get("step", 0) + Time.get_ticks_usec() - t1
				await get_tree().process_frame
			for f: String in cost:
				print(f, " ", cost[f] / 30000.0, " ms")
			print("nodes ", Performance.get_monitor(Performance.OBJECT_NODE_COUNT), " draws ", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " process ", Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0, " men ", b.sim.units.size())
			await shot("crowd")
		"siege":                               # ten squads at the closed gate, then through it
			b.sim.seen.fill(255)
			for i in 10:
				var q: Variant = b.sim._spawn_squad("archers" if i > 6 else "footmen", 0, Defs.GATE_POS + Vector2(-300 + 150 * (i % 5), 420 + 120 * (i / 5)))
				b.sim.cmd({"t": "attack_move", "ids": [q.id], "pos": Defs.GATE_POS + Vector2(0, -500)})
			b.cam.zoom_goal = 0.9
			b.focus(Defs.GATE_POS + Vector2(0, 60))
			for i in 6:
				run(4.0)
				await _wait(0.8)
				await shot("siege%d" % i)
		"words":                               # every caption in both languages: shrunk a lot, cut off or outside the screen
			b.sim.res.gold = 50000; b.sim.res.food = 30000; b.sim.res.wood = 30000; b.sim.res.stone = 30000
			for q: Array in [["goldmine", -330, -60], ["barracks", 300, -40], ["farm", -400, 120], ["quarry", 330, 160], ["lumberyard", -230, -220], ["archery", 480, 60], ["smithy", 60, 330]]:
				b.sim.cmd({"t": "place", "kind": q[0], "pos": Defs.CAMP_POS + Vector2(q[1], q[2])})
			run(1.0)
			for x: Object in b.sim.buildings.values():
				x.progress = 1.0
			b.sim._recount()
			run(3.0)
			for l: String in ["en", "ru"]:
				Game.set_setting("locale", l)
				await _wait(0.4)
				words(l + " play")
				b.toggle_build()
				await _wait(0.5)
				words(l + " build")
				b.toggle_build()
				for x: Object in b.sim.buildings.values():
					if x.team == 0:
						b.select_building(x.id)
						await _wait(0.4)
						words(l + " " + x.kind)
				b.select_army()
				await _wait(0.4)
				words(l + " army")
				b.select_squads([])
				for f: String in ["open_menu", "open_save", "open_load", "open_settings", "open_tree", "open_city", "open_map"]:
					b.hud.call(f)
					await _wait(0.7)
					words(l + " " + f)
					await shot(l + "_" + f)
					for m: Variant in [b.hud._city, b.hud._map]:
						if m != null:
							words(l + " " + f, m)
							m.closed.emit()
							await _wait(0.3)
					for i in 3:
						if b.hud.has_dialog():
							b.hud.handle_escape()
							await _wait(0.3)
			Game.set_setting("locale", "en")
		"maps":                                # only the framed map and the big one
			await shot("small")
			b.hud.open_city()
			await _wait(0.5)
			await shot("big")
		"new":                                 # the dark map, the works, the framed map and the big one
			await shot("start")
			b.sim.res.gold = 5000; b.sim.res.food = 3000; b.sim.res.wood = 3000; b.sim.res.stone = 3000
			for q: Array in [["goldmine", -330, -60], ["barracks", 300, -40], ["farm", -400, 120], ["quarry", 330, 160], ["lumberyard", -230, -220]]:
				b.sim.cmd({"t": "place", "kind": q[0], "pos": Defs.CAMP_POS + Vector2(q[1], q[2])})
			run(1.0)
			for x: Object in b.sim.buildings.values():
				x.progress = 1.0
				x.hp = x.max_hp
			b.sim._recount()
			b.focus(Defs.CAMP_POS + Vector2(-40, -10))
			for i in 4:
				run(4.7)
				await _wait(0.8)
				await shot("works%d" % i)
			b.select_army()
			await shot("army")
			b.scout_to(Vector2(1500, 6700))
			run(20.0)
			b.select_army()
			b.send_to(Vector2(5450, 6800))
			run(8.0)
			await shot("march")
			run(14.0)
			b.focus(b.sim._dyson.pos)
			await shot("dark")
			var gob: bool = Defs.TOWN == "amsterdam"
			var show: Array = ["goldbog", "powderhouse", "scrapyard", "deepquarry", "darkgrove", "boarpen"] if gob else ["goldhill", "wolfden", "quarryhill"]
			for id: String in show:
				b.sim._light(b.sim.seen, Defs.PLACES[id].pos, 700.0)
				b.sim._light(b.sim.vis, Defs.PLACES[id].pos, 700.0)
				b.focus(Defs.PLACES[id].pos)
				await _wait(0.9)
				await shot("p_" + id)
			b.hud.open_city()
			b.hud._city.pin = Vector2(3000, 5000)
			for id: String in show:
				b.sim.found[id] = true
			b.hud._city._fill()
			await _wait(0.5)
			await shot("city")
		"flat":                                # Flatten land: the circle, the magic, the cleared ground with a house on it
			b.sim.res.gold = 5000; b.sim.res.wood = 3000; b.sim.res.stone = 3000
			b.sim.seen.fill(255)
			b.sim.vis.fill(255)
			var wood := Vector2.INF
			for d: Array in b.sim.decor:
				if str(d[0]).begins_with("pine") and d[1].distance_to(Defs.CAMP_POS) < wood.distance_to(Defs.CAMP_POS):
					wood = d[1]
			for p: Vector2 in [wood, Vector2(260, Defs.CAMP_POS.y - 300)]:
				var n := "wood" if p == wood else "slope"
				b.focus(p)
				b.start_placement("flatten")
				b.touch_ui = true
				b.ghost_pos = p
				await _wait(0.5)
				await shot(n + "1")
				b.confirm_place()
				await _wait(0.5)
				await shot(n + "2")
				await _wait(1.6)
				b.sim.cmd({"t": "place", "kind": "barracks", "pos": p})
				await _wait(1.5)
				await shot(n + "3")
			b.toggle_build()
			await _wait(0.5)
			await shot("menu")
		"ring":                                # the Build button, magic, the circles around men and buildings, hiding workers, treasures
			await shot("start")
			b.toggle_build()
			await _wait(0.5)
			await shot("menu")
			b.start_placement("goldmine")
			b.ghost_pos = Defs.CAMP_POS + Vector2(-330, -60)
			await _wait(0.2)
			await shot("ghost")
			b.cancel_mode()
			b.sim.res.gold = 500; b.sim.res.food = 60; b.sim.res.wood = 3000; b.sim.res.stone = 3000
			for q: Array in [["goldmine", -330, -60], ["barracks", 300, -40], ["farm", -400, 120], ["quarry", 330, 160], ["lumberyard", -230, -220]]:
				b.sim.cmd({"t": "place", "kind": q[0], "pos": Defs.CAMP_POS + Vector2(q[1], q[2])})
			run(4.0)
			await _wait(1.5)
			await shot("magic")
			for x: Object in b.sim.buildings.values():
				x.progress = 1.0
				x.hp = x.max_hp
			b.sim._recount()
			for id: int in b.sim.squads:
				if b.sim.squads[id].team == 0:
					b.select_squads([id])
					await _wait(0.4)
					await shot("s_" + b.sim.squads[id].kind)
			b._order(b.sim._dyson.pos + Vector2(140, 120))
			await _wait(0.35)
			await shot("mark")
			var by := {}
			for x: Object in b.sim.buildings.values():
				if x.team == 0:
					by[x.kind] = x
			for n: String in ["camp", "barracks", "goldmine", "farm"]:
				b.select_building(by[n].id)
				await _wait(0.5)
				await shot("r_" + n)
			b.sim.res.gold = 5000
			b.upgrade(by.goldmine.id)
			run(0.2)
			await _wait(0.3)
			await shot("gain")
			b.start_move(by.barracks.id)
			await _wait(0.2)
			await shot("move")
			b.cancel_mode()
			b.select_army()
			await _wait(0.3)
			await shot("army")
			b.select_squads([])
			for i in 5:
				run(3.0)
				await _wait(0.1)
			by.lumberyard.hp -= 40; by.farm.hp -= 40
			await _wait(0.6)
			await shot("hide0")
			await _wait(1.0)
			await shot("hide1")
			for i in Defs.BOOSTS.size():
				b.sim.loot.append([9000 + i, Defs.BOOSTS.keys()[i], Defs.CAMP_POS + Vector2(-250 + 160 * i, 330)])
			await shot("loot")
			for n: String in ["magnet", "drum"]:
				b.sim._take_loot(n, Defs.CAMP_POS)
			b.cam.zoom_goal = 0.5
			await _wait(1.6)
			b.select_building(by.camp.id)
			await _wait(0.5)
			await shot("far")
			b.cam.zoom_goal = 1.65
			b.focus(Defs.CAMP_POS + Vector2(-400, 300))
			await _wait(1.6)
			b.select_building(by.farm.id)
			await _wait(0.5)
			await shot("near")
		"land":                                # the frame of the land, the wall, a bridge, near and far
			for i in b.sim.seen.size():
				b.sim.seen[i] = 255
			var m := Defs.MAP
			for q: Array in [["south", m, 0.8], ["west", Vector2(0, m.y), 0.8], ["north", Vector2.ZERO, 0.8], ["east", Vector2(m.x, 0), 0.8], ["left", Vector2(m.x * 0.5, m.y), 0.8], ["right", Vector2(m.x, m.y * 0.5), 0.8], ["gate", Defs.GATE_POS, 1.0],
				["bridge", Vector2(Defs.RIVERS[0].fords[0], MapRizhon.river_y(Defs.RIVERS[0].fords[0], 0)), 1.0], ["hall", Defs.HALL_POS, 1.0], ["farms", Defs.DISTRICTS.farms.pos, 1.0], ["far", m * 0.5, 0.28]]:
				b.cam.zoom_goal = q[2]
				b.focus(q[1])
				await _wait(1.2)
				await shot(q[0])
		"town":                                # every district of the chosen town, then the whole of it
			for i in b.sim.seen.size():
				b.sim.seen[i] = 255
			await shot("camp")
			b.cam.zoom_goal = 0.75
			for d: String in Defs.DISTRICT_ORDER:
				b.focus(Defs.DISTRICTS[d].pos)
				await _wait(0.6)
				await shot(d)
			b.focus(Defs.GATE_POS)
			await shot("gate")
			b.focus(Defs.HALL_POS + Vector2(0, -90))
			await _wait(5.0)
			await shot("smoke")
			b.cam.zoom_goal = 0.28
			b.focus(Defs.MAP / 2.0)
			await _wait(0.8)
			await shot("all")
			b.hud.open_map()
			await _wait(1.5)
			await shot("island")
		"fight":
			b.sim.res.gold = 9000; b.sim.res.food = 5000; b.sim.res.wood = 5000; b.sim.res.stone = 5000
			for q: Array in [["goldmine", -330, -60], ["barracks", 300, -40], ["archery", 330, 130], ["house", -190, 150], ["farm", -400, 120], ["house", 130, 170], ["quarry", 480, -30], ["lumberyard", -480, -190]]:
				b.sim.cmd({"t": "place", "kind": q[0], "pos": Defs.CAMP_POS + Vector2(q[1], q[2])})
			run(1.0)
			await shot("build")
			for x: Object in b.sim.buildings.values():
				x.progress = 1.0
			b.sim._recount()
			for k: String in ["footmen", "footmen", "archers", "archers", "pikemen", "knights", "catapult"]:
				b.sim._spawn_squad(k, 0, Defs.CAMP_POS + Vector2(-300 + 110 * b.sim.squads.size() % 7, -300))
			run(6.0)
			b.select_army()
			await shot("army")
			b.sim.cmd({"t": "attack_move", "ids": b.sel.duplicate(), "pos": Vector2(1600, 3120)})
			run(17.0)
			for i in 5:
				run(2.5)
				b.focus(b.sim._dyson.pos + Vector2(0, -60))
				await _wait(0.4)
				await shot("fight%d" % i)
		"wind":                                # trees at three moments (the shader only ages on drawn frames), the framed map and the big one
			for i in b.sim.seen.size():
				b.sim.seen[i] = 255
			var near: Array = b.sim.decor.filter(func(d: Array) -> bool: return str(d[0]).begins_with("shroom" if Defs.TOWN == "amsterdam" else "pine"))
			b.cam.zoom_goal = 1.3
			b.focus(near[near.size() / 3][1])
			await _wait(1.5)
			for i in 3:
				await shot("wind%d" % i)
				for q in 70:
					await get_tree().process_frame
			b.hud._speed_btn.pressed.emit()
			await _wait(0.3)
			await shot("speed")
			await _wait(1.2)
			await shot("speed_gone")
			b.hud.open_city()
			await _wait(0.6)
			await shot("big")
		"poster":                              # a battle in the middle of the market, everything uncovered
			for i in b.sim.seen.size():
				b.sim.seen[i] = 255
			var c: Vector2 = Defs.DISTRICTS.market.pos + Vector2(0, 190)
			for q: Array in [["knights", -170, 150], ["footmen", 0, 170], ["pikemen", 170, 160], ["archers", -80, 270], ["catapult", 110, 290]]:
				b.sim._spawn_squad(q[0], 0, c + Vector2(q[1], q[2]))
			b.cam.zoom_goal = 0.95
			b.focus(c + Vector2(0, -20))
			await _wait(1.0)
			for j in 5:
				run([1.0, 1.5, 1.5, 1.5, 2.0][j])
				await _wait(0.4)
				await shot("poster%d" % j)
		"foes":                                # everybody who fights in this town, side by side with our own men, up close
			b.sim.res.gold = 0
			for s: Object in b.sim.squads.values().duplicate():
				for u: Object in s.units.duplicate():
					b.sim._die(u, null)
			run(9.0)
			var at: Vector2 = Defs.DISTRICTS.market.pos + Vector2(0, 330)
			var i := 0
			for k: String in ["g_cutter", "g_spear", "g_bomber", "g_boar", "g_beast", "g_junk"] if Defs.TOWN == "amsterdam" else ["c_levy", "c_coil", "c_charger", "c_walker", "grunts", "troll"] if Defs.TOWN == "bomboklat" else ["grunts", "bone_archers", "brutes", "wargs", "troll"]:
				b.sim._spawn_squad(k, 1, at + Vector2(-420 + 165 * i, -70))
				i += 1
			b.sim._spawn_squad(Defs.BOSS, 1, at + Vector2(-20, -330))
			i = 0
			for k: String in ["footmen", "archers", "pikemen", "knights", "catapult"]:
				b.sim._spawn_squad(k, 0, at + Vector2(-380 + 180 * i, 170))
				i += 1
			b.sim.step(); b.cam.zoom_goal = 1.3
			b.focus(at + Vector2(0, 20))
			await _wait(1.0)
			for j in 5:
				run([0.1, 1.2, 1.5, 2.0, 3.0][j])
				await _wait(0.3)
				await shot("foes%d" % j)
			b.cam.zoom_goal = 1.65
			for j in 5:
				var boss: Object = b.sim.squads.values().filter(func(q: Object) -> bool: return q.kind == Defs.BOSS)[0]
				b.focus(boss.units[0].pos + Vector2(0, -40))
				run([1.0, 1.0, 1.3, 1.3, 4.0][j])
				await _wait(0.8 if j == 0 else 0.25)
				await shot("boss%d" % j)
		"end":
			b.sim.captured = Defs.DISTRICT_ORDER.slice(0, -1)
			for s: Object in b.sim.squads.values().duplicate():
				if s.team == 1:
					for u: Object in s.units.duplicate():
						b.sim._die(u, null)
			for x: Object in b.sim.buildings.values().duplicate():
				if x.kind == "gate":
					b.sim._hurt_building(x, 9999, x.pos)
			b.focus(Defs.HALL_POS + Vector2(0, 180))
			b.sim._wake_boss()
			b.sim.boss_hp = 1.0
			for k: String in ["footmen", "archers", "knights"]:
				b.sim._spawn_squad(k, 0, Defs.HALL_POS + Vector2(0, 380))
			run(4.0)
			await shot("boss")
			for k in 6:
				run(1.2)
				await _wait(0.45)
				await shot("rage%d" % k)
			for s: Object in b.sim.squads.values().duplicate():
				if s.kind == Defs.BOSS:
					b.sim._die(s.units[0], null)
			run(1.5)
			for x: Object in b.sim.buildings.values().duplicate():
				if x.kind == "orchall":
					b.sim._hurt_building(x, 99999, x.pos)
			for i in 7:
				await _wait(1.5)
				await shot("finale%d" % i)
			await _wait(4.5)
			await shot("won")
	get_tree().quit()

func words(place: String, n: Node = null) -> void:
	n = b.hud if n == null else n
	if n is CanvasItem and not n.visible:
		return
	if (n is Label or n is Button) and n.text != "" and n.is_visible_in_tree():
		var fs: int = n.get_theme_font_size("font_size")
		var need: float = n.get_theme_font("font").get_string_size(n.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		var room: float = n.text_width() if n is FitButton else n.size.x
		var r: Rect2 = n.get_global_rect()
		var why := ""
		if "max_font" in n and fs < n.max_font * 0.72: why += " small %d of %d" % [fs, n.max_font]
		if need > room + 2.0 and not (n is Label and n.autowrap_mode != 0) and n.clip_text: why += " cut %d > %d" % [need, room]
		if not get_viewport().get_visible_rect().grow(1).encloses(r) and n.modulate.a > 0.1: why += " outside %s" % r
		if "_" in n.text: why += " no words for this key"
		if why != "": print("WORD ", place, " | ", n.text.left(60), " |", why)
	for c in n.get_children():
		words(place, c)

func run(t: float) -> void:
	for i in int(t / Defs.TICK):
		b.sim.step()

func _wait(t: float) -> void:
	RenderingServer.render_loop_enabled = false      # frames nobody saves need no drawing. Needs --fixed-fps 60; remove if the game gets GPU particles
	await get_tree().create_timer(t).timeout
	RenderingServer.render_loop_enabled = true

func shot(n: String) -> void:
	for i in 4:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg(out + "/" + n + ".jpg", 0.88)
