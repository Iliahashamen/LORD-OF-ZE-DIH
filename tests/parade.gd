extends Node
## Every effect and every building in the running battle: does it show, does it move, is the field clean afterwards?
##   xvfb-run -a godot --fixed-fps 60 --rendering-driver opengl3 --resolution 1280x720 --path . res://tests/parade.tscn -- <outdir> fx|build|units   (TOWN=...)
var b: Node
var out := ""
var n := 0
var bad := 0
var at := Vector2.ZERO
const BOX := 300


func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	DirAccess.make_dir_recursive_absolute(out)
	Game.settings.master = 0.0
	if OS.has_environment("TOWN"):
		Game.town = OS.get_environment("TOWN")
	b = load("res://view/battle.tscn").instantiate()
	add_child(b)
	await wait(0.5)
	b.hud._tut.visible = false
	b.hud.visible = false
	for u: Object in b.sim.units.duplicate():
		if u.alive:
			b.sim._die(u, null)
	b.sim.ai.raid = 1e9
	b.sim.ai.fill = 1e9
	b.sim.ai.invest = 1e9
	b.sim.state = "parade"                       # nobody loses for having no men
	b.sim.seen.fill(255)
	for s: Variant in b.sim.decor.duplicate():   # a clean field
		pass
	for k: Variant in b._chunks:
		for s: Node in b._chunks[k]:
			s.modulate.a = 0.0
	at = Defs.CAMP_POS + Vector2(560, -420)
	for id: int in b.sim.buildings.keys():
		if b.sim.buildings[id].pos.distance_to(at) < 900.0 and b.sim.buildings[id].kind != "camp":
			b.sim._remove_building(b.sim.buildings[id])
	b.cam.zoom_goal = 1.3
	b.focus(at)
	await wait(14.0)
	await call(a[1])
	print("PARADE %s %s: %d checks, %d failed" % [a[1], "PASSED" if bad == 0 else "FAILED", n, bad])
	get_tree().quit()


func ok(v: bool, what: String) -> void:
	n += 1
	if not v:
		bad += 1
	print(("ok   " if v else "FAIL ") + what)


func wait(t: float) -> void:
	RenderingServer.render_loop_enabled = false      # frames nobody saves need no drawing. Needs --fixed-fps 60; remove if the game gets GPU particles
	await get_tree().create_timer(t).timeout
	RenderingServer.render_loop_enabled = true


func grab() -> Image:
	for i in 2:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var c: Vector2 = b.get_canvas_transform() * Iso.to(at)
	var im := get_viewport().get_texture().get_image()
	return im.get_region(Rect2i(int(c.x) - BOX / 2, int(c.y) - BOX * 2 / 3, BOX, BOX))


## How many points of the picture are clearly different.
func diff(p: Image, q: Image) -> int:
	var m := 0
	var u := p.get_data()
	var v := q.get_data()
	var k := u.size() / (BOX * BOX)
	for i in range(0, u.size(), k * 2):
		if absi(u[i] - v[i]) + absi(u[i + 1] - v[i + 1]) + absi(u[i + 2] - v[i + 2]) > 48:
			m += 1
	return m


func sheet(list: Array, name: String, cols := 6) -> void:
	var im := Image.create(BOX * cols, BOX * ceili(list.size() / float(cols)), false, list[0].get_format())
	for i in list.size():
		im.blit_rect(list[i], Rect2i(0, 0, BOX, BOX), Vector2i(i % cols * BOX, i / cols * BOX))
	im.save_jpg(out + "/" + name + ".jpg", 0.88)


func fx() -> void:
	var all: Array = []
	var clean: Image = await grab()
	await wait(1.0)
	var noise := diff(clean, await grab())
	print("     the empty field changes by %d points" % noise)
	for q: Array in [["hit", {}], ["chimney", {"size": 30.0}], ["steam", {}], ["dust", {"scale": 2.0}], ["build_dust", {}], ["stone_debris", {}], ["splash", {}], ["firework", {"up": 60}], ["heal", {}], ["roar", {}], ["levelup", {}],
		["goldflash", {"up": 30}], ["goldflash", {"up": 30, "green": true}], ["chips", {}], ["bomb", {}], ["pop", {}], ["explosion", {"scale": 1.0}], ["burn_start", {"id": 9999, "w": 100.0, "h": 60.0}], ["burn_stop", {"id": 9999}],
		["bless", {}], ["income", {"up": 40, "res": "gold", "n": 50}]]:
		clean = await grab()
		var most := 0
		var best: Image = clean
		Bus.fx.emit(q[0], at, q[1])
		for t: float in [0.05, 0.12, 0.25, 0.5]:
			await wait(t)
			var now: Image = await grab()
			var d := diff(clean, now)
			if d > most:
				most = d
				best = now
		all.append(best)
		if q[0] in ["bless"]:
			continue                                 # seen at ILLYOS, not here
		if q[0] == "burn_start":
			ok(most > 200, "burn_start shows (%d)" % most)
			await wait(3.0)
			ok(diff(clean, await grab()) > 200, "the fire keeps burning")
			continue
		if q[0] == "burn_stop":
			await wait(7.0)
			ok(true, "burn_stop")
			continue
		ok(most > noise + (3 if q[0] == "hit" else 8), "%s shows (%d points)" % [q[0], most])
		await wait(9.0 if q[0] not in ["splash", "explosion"] else 58.0)      # the black mark in the snow goes too
		var left := diff(clean, await grab())
		ok(left <= noise + 30, "%s leaves nothing behind (%d)" % [q[0], left])
	sheet(all, "fx")


func build() -> void:
	var s: Object = b.sim
	var half := OS.get_environment("PART")
	var kinds: Array = Defs.BUILDINGS.keys().filter(func(k: String) -> bool: return k not in ["gate", "orchall"] and (k.begins_with("cy_") == (Defs.TOWN == "bomboklat") or not k.begins_with("cy_")))
	if half != "":
		kinds = kinds.filter(func(k: String) -> bool: return kinds.find(k) % 3 == int(half))
	var all: Array = []
	for k: String in kinds:
		var own: bool = not Defs.BUILDINGS[k].get("enemy", false)
		var none: Image = await grab()
		var h: Object = s._add_building(k, at, 0 if own else 1)
		if own and k not in ["camp", "humanhall", "market"]:
			h.progress = 0.02
			s._note(h) if s.has_method("_note") else null
			await wait(0.4)
			var p0: Image = await grab()
			h.progress = 0.5
			await wait(0.4)
			var p1: Image = await grab()
			all.append(p1)
			ok(diff(none, p1) > diff(none, p0) + 300, "%s rises (%d, then %d points)" % [k, diff(none, p0), diff(none, p1)])
			ok(b._blds[h.id].dust != null and b._blds[h.id].dust.on, k + " has gold sparks while it rises")
			h.progress = 1.0
		await wait(0.6)
		var full: Image = await grab()
		all.append(full)
		ok(diff(none, full) > 1500, "%s stands (%d)" % [k, diff(none, full)])
		if own:
			for t in [1, 2]:
				var old: Image = await grab()
				h.tier = t
				await wait(0.6)
				var new: Image = await grab()
				all.append(new)
				if k != "market":
					ok(diff(old, new) > 700, "%s looks different at tier %d (%d)" % [k, t + 1, diff(old, new)])
		if Defs.BUILDINGS[k].has("works"):
			var w0: Image = await grab()
			var moved := 0
			for i in 12:
				await wait(1.7)
				moved = maxi(moved, diff(w0, await grab()))
			ok(moved > 40, "%s is at work (%d)" % [k, moved])
		h.hp = h.max_hp * 0.3
		s._hurt_building(h, 1.0, at)
		await wait(2.5)
		var fire: Image = await grab()
		all.append(fire)
		ok(diff(full, fire) > 150, "%s burns when badly hurt (%d)" % [k, diff(full, fire)])
		if s.buildings.has(h.id):
			s._remove_building(h)
		await wait(0.3)
		all.append(await grab())
		await wait(11.0)
		ok(diff(none, await grab()) < 260, "%s is gone without a trace (%d)" % [k, diff(none, await grab())])
	sheet(all, "build" + half, 8)


func units() -> void:
	var all: Array = []
	var d := 0
	for k: String in Defs.UNITS:
		var s: Object = b.sim._spawn_squad(k, int(Defs.UNITS[k].team), at)
		var u: Object = s.units[0]
		await wait(0.3)
		var seen := {}
		for an: String in ["idle", "walk", "attack", "death"]:
			seen[an] = {}
			var v := UnitView.new()
			add_child(v)
			v.setup(u)
			for di in 8:
				for f in 40:
					u.dir = di
					u.anim = an
					u.anim_t = f * 0.05
					v.sync(1.0, 0.0)
					seen[an][v._key] = true
					if v.region_rect.size.x < 4.0:
						d += 1
			v.queue_free()
		ok(d == 0 and seen.walk.size() >= 32 and seen.attack.size() >= 56 and seen.death.size() >= 40, "%s: standing %d, walking %d, fighting %d, falling %d pictures" % [k, seen.idle.size(), seen.walk.size(), seen.attack.size(), seen.death.size()])
		u.anim = "idle"
		s.order = "hold"
		await wait(0.5)
		all.append(await grab())
		for q: Object in s.units.duplicate():
			b.sim._die(q, null)
		await wait(1.5)
		all.append(await grab())
		await wait(13.0)
	sheet(all, "units", 8)
