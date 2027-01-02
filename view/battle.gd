extends Node2D
## The RIZHON field: runs the simulation, draws it, and turns mouse, touch and keys into commands.

const CLICK_SLOP := 7.0
const DOUBLE := 0.35
const MARK := 1.5              # seconds that the place of an order stays marked

var sim: Sim
var cam: CameraRig
var hud: CanvasLayer
var fx: FxLayer
var minimap_tex: Texture2D
var sel: Array[int] = []
var sel_building := -1
var build_open := false       # the pictures of all buildings are on the screen
var ring_on := false          # the circle of choices around the selected squads is open
var move_id := -1             # the building that looks for a new place
var mode := ""
var place_kind := ""
var paused := false
var speed := 1.0
var groups := {}
var alpha := 0.0
var hover_sq := -1
var hover_b := -1
var focus_sq := -1           # enemy squad just ordered to be attacked
var ghost_pos := Vector2.ZERO
var ghost_err := ""
var box := Rect2()
var markers: Array = []

var _acc := 0.0
var _world: Node2D
var _flat: Node2D
var _rim: Rim
var _bridges: Node2D
var _seen_rect := Rect2()
var _marks: Node2D
var _overlay: Node2D
var _views := {}
var _pool: Array[UnitView] = []
var _blds := {}
var _works := {}               # building id -> the people at work there
var _mask: Image               # road, field, water, stone: changed where the land is made flat
var _mask_tex: ImageTexture
var _born := 0
var _flat_n := 0               # so many flat places are drawn
var _chunks := {}              # trees and rocks by squares of 512, only those in view are switched on
var _on := {}
var fog: FogLayer
var _flags := {}
var _loot := {}
var _wall: Array[Sprite2D] = []
var _press := Vector2.INF     # left button went down here (screen)
var _rpress := Vector2.INF
var _rdrag := false
var _mdrag := false
var _boxing := false
var _last_click := -1.0
var _last_pick := -1
var _touch := {}
var touch_ui := false         # the last pointer was a finger
var did := {}                 # first-time actions, for the tutorial: select, box, move, attack
var _burning := {}
var _shape := Input.CURSOR_ARROW
var _hidden_save := -99999
var _touch_moved := false
var _touch_time := 0.0
var _two := false
var _fight := 0.0
var _after_win := 0.0
var _music := ""
var _save_t := 60.0
var _hall_rise: Sprite2D
var _rise_t := -1.0
var _scout_to := Vector2.INF


func _ready() -> void:
	Game.battle = self
	sim = Sim.new(Game.settings.difficulty, Game.pending_load, Game.town, Game.carry(Game.town))
	Game.pending_load = {}
	Game.town = sim.town
	minimap_tex = load("res://assets/terrain/minimap%s.png" % _suffix())
	cam = CameraRig.new()
	_build_world()
	add_child(cam)
	cam.make_current()
	RenderingServer.set_default_clear_color(Color(0.045, 0.055, 0.075))      # past the edge of the map it is night
	WebBridge.install()
	touch_ui = WebBridge.coarse()
	hud = (load("res://ui/hud.tscn") as PackedScene).instantiate()
	add_child(hud)
	_margins()
	_open_view()
	if sim.tick == 0:                       # what this town adds to the lower bar
		for k: String in Defs.build_list():
			if int(Defs.BUILDINGS[k].get("from", 0)) == Defs.stage_no() and Defs.stage_no() > 0:
				Bus.toast.emit("toast_war_yard", [], "good")
	Bus.finale_started.connect(_finale)
	Bus.district_captured.connect(func(_d: String) -> void:
		_save_t = 1.0
		Game.note_progress(sim))
	Bus.town_captured.connect(func() -> void: Game.conquered(sim))
	Bus.squad_split.connect(_on_split)
	_play("calm")
	_make_cursors()


func _exit_tree() -> void:
	WebBridge.set_field(false)
	Input.set_default_cursor_shape(Input.CURSOR_ARROW)
	if Game.battle == self:
		Game.battle = null


## DYSON, his people and the camp house together in the part of the screen above the HUD.
## A loaded game opens on DYSON, wherever he stands.
func _open_view() -> void:
	var p := Defs.CAMP_POS + Vector2(0, -5)
	if sim.tick > 0:
		for s: Sim.Squad in sim.squads.values():
			if s.kind == "dyson" and not s.units.is_empty() and s.units[0].pos.distance_to(Defs.CAMP_POS) > 260.0:
				p = s.units[0].pos + Vector2(0, -30)
	focus(p)


func _margins() -> void:
	var m: Vector2 = hud.margins()
	cam.margin_top = m.x
	cam.margin_bottom = m.y


func _make_cursors() -> void:
	if touch_ui:
		return
	var img := UiTheme.icon("sword").get_image()
	if img.is_compressed():
		img.decompress()
	img.resize(30, 30, Image.INTERPOLATE_LANCZOS)
	img.flip_x()
	Input.set_custom_mouse_cursor(ImageTexture.create_from_image(img), Input.CURSOR_CROSS, Vector2(2, 2))


# ---------------------------------------------------------------- world

func _build_world() -> void:
	var g := Sprite2D.new()
	g.centered = false
	var px := Image.create(4, 4, false, Image.FORMAT_RGB8)
	g.texture = ImageTexture.create_from_image(px)
	g.scale = Defs.MAP / 4.0
	var m := ShaderMaterial.new()
	m.shader = load("res://view/ground.gdshader")
	for k: String in Sprites.land(sim.town):
		m.set_shader_parameter(k, Sprites.pic("terrain/" + k))
	_mask = (load("res://assets/terrain/mask%s.png" % _suffix()) as Texture2D).get_image()
	_mask_tex = ImageTexture.create_from_image(_mask)
	m.set_shader_parameter("mask", _mask_tex)
	m.set_shader_parameter("map_size", Defs.MAP)
	m.set_shader_parameter("ash", float(Defs.TOWNS[sim.town].get("ash", 0.0)))
	m.set_shader_parameter("thaw", float(Defs.TOWNS[sim.town].thaw))
	g.material = m
	_flat = _ground_node()
	_flat.add_child(g)
	var under := Node2D.new()
	add_child(under)
	_bridges = under
	_rim = Rim.new()
	_rim.setup(self)
	add_child(_rim)
	move_child(_rim, 0)
	for i in Defs.RIVERS.size():
		for x: float in Defs.RIVERS[i].fords:
			_bridge(Vector2(x, MapRizhon.river_y(x, i)))
	_marks = preload("res://view/marks.gd").new()
	_marks.battle = self
	_ground_node().add_child(_marks)
	_world = Node2D.new()
	_world.y_sort_enabled = true
	add_child(_world)
	add_child(Smooth.new())
	fx = FxLayer.new()
	add_child(fx)
	fx.ground.reparent(under)
	fx.shake.connect(cam.shake)
	fog = FogLayer.new()
	fog.setup(sim)
	_ground_node().add_child(fog)
	_overlay = preload("res://view/overlay.gd").new()
	_overlay.battle = self
	add_child(_overlay)
	var dec := Sprites.decor()
	var hills: Array[Vector2] = []
	var wind := {}
	for w: Array in [["tree", 0.028, 1.3], ["bush", 0.050, 1.0], ["shroom", 0.022, 0.0]]:
		wind[w[0]] = ShaderMaterial.new()
		wind[w[0]].shader = preload("res://view/wind.gdshader")
		wind[w[0]].set_shader_parameter("lean", w[1])
		wind[w[0]].set_shader_parameter("leaves", w[2])
	for d: Array in sim.decor:
		if d[0] in ["rock_a", "rock_b", "rock_c", "rock_d"]:          # the mountains inside the land are of the same kind as those around it
			if hills.all(func(h: Vector2) -> bool: return h.distance_to(d[1]) > 105.0):
				hills.append(d[1])
			continue
		var it: Dictionary = dec.items[d[0]]
		var s := Sprite2D.new()
		s.texture = dec.tex
		s.region_enabled = true
		s.region_rect = Rect2(Vector2(it.rect[0], it.rect[1]) * Sprites.small, Vector2(it.rect[2], it.rect[3]) * Sprites.small)
		s.centered = false
		s.offset = Vector2(-it.foot[0], -it.foot[1]) * dec.k
		s.scale = Vector2.ONE / dec.k
		s.position = Iso.to(d[1])
		if d[2] and it.kind != "prop":
			s.scale.x = -s.scale.x
		s.material = wind.get("shroom" if d[0].begins_with("shroom") else it.kind)
		s.set_meta("at", d[1])
		_later(s)
	for i in hills.size():
		var s := Sprite2D.new()
		Sprites.put(s, Sprites.building(_rim.names[(i * 7) % 3]), [0.40, 0.52, 0.34, 0.46][i % 4] * (1.0 if sim.town != "amsterdam" else 1.5))
		s.position = Iso.to(hills[i])
		if i % 2 == 1:
			s.scale.x = -s.scale.x
		s.set_meta("at", hills[i])
		_later(s)
	_born = sim.tick
	_build_wall()
	for d: String in Defs.DISTRICT_ORDER:
		var f := Sprite2D.new()
		f.centered = false
		f.position = Iso.to(Defs.DISTRICTS[d].pos if d != "townhall" else Defs.HALL_POS + Vector2(20, 170))
		_flags[d] = f
		_world.add_child(f)


## Something that stands still: it is only drawn when it is near the screen.
func _later(s: Sprite2D) -> void:
	s.visible = false
	_world.add_child(s)
	var h := Vector2i((s.position / 512.0).floor())
	if not _chunks.has(h):
		_chunks[h] = []
	_chunks[h].append(s)


func _show_chunks() -> void:
	var v := cam.rect().grow(190.0)
	var a := Vector2i((v.position / 512.0).floor())
	var z := Vector2i((v.end / 512.0).floor())
	var want := {}
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			var h := Vector2i(x, y)
			if _chunks.has(h):
				want[h] = true
				if not _on.has(h):
					for s: Sprite2D in _chunks[h]:
						s.visible = true
	for h: Vector2i in _on:
		if not want.has(h):
			for s: Sprite2D in _chunks[h]:
				s.visible = false
	_on = want


## Land that has been made flat: trees and rocks sink into the ground in gold dust, trodden earth is left.
func _sync_flat() -> void:
	if sim.flat.size() <= _flat_n:
		return
	var fresh := _flat_n > 0 or sim.tick > _born + 2
	while _flat_n < sim.flat.size():
		var p: Vector2 = sim.flat[_flat_n]
		_flat_n += 1
		var k := Defs.MAP.x / _mask.get_width()
		var r := int(Defs.FLAT.r * 1.15 / k)
		var c := Vector2i(p / k)
		for y in range(maxi(0, c.y - r), mini(_mask.get_height(), c.y + r + 1)):
			for x in range(maxi(0, c.x - r), mini(_mask.get_width(), c.x + r + 1)):
				var q := _mask.get_pixel(x, y)
				var f := smoothstep(1.0, 0.72, Vector2(x - c.x, y - c.y).length() / r)
				q.a = lerpf(q.a, 0.0, f)
				q.r = maxf(q.r, 0.62 * f) if q.g < 0.3 else q.r
				_mask.set_pixel(x, y, q)
		for list: Array in _chunks.values():
			for s: Sprite2D in list.duplicate():
				if not s.has_meta("at") or (s.get_meta("at") as Vector2).distance_to(p) >= Defs.FLAT.r:
					continue
				list.erase(s)
				if not fresh or Game.settings.reduced_motion:
					s.queue_free()
					continue
				fx.show_at("flat_dust", s.position)
				var t := s.create_tween().set_parallel()
				t.tween_property(s, "scale:y", 0.0, 0.7).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
				t.tween_property(s, "modulate:a", 0.0, 0.25).set_delay(0.45)
				t.chain().tween_callback(s.queue_free)
	_mask_tex.update(_mask)


## Enemies show only while one of our men looks at their place.
func unseen(u: Sim.Unit) -> bool:
	return u.team == 1 and not sim.is_visible(u.pos) and sim.state != "finale"


func _suffix() -> String:
	return "" if sim.town == "rizhon" else "_" + sim.town


## Everything inside is laid flat on the ground, in the measures of the map.
func _ground_node() -> Node2D:
	var n := Node2D.new()
	n.transform = Iso.T
	add_child(n)
	return n


## Is this point of the map on the screen?
## Is this man drawn at the moment?
func shown(u: Sim.Unit) -> bool:
	var v: UnitView = _views.get(u.id)
	return v != null and v.visible


func sees(p: Vector2, more := 80.0) -> bool:
	return _seen_rect.grow(more).has_point(Iso.to(p))


func _static(parent: Node2D, info: Dictionary, p: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	Sprites.put(s, info)
	s.position = Iso.to(p)
	parent.add_child(s)
	return s


## A long thing that soldiers can stand before and behind: cut into upright strips, each with its own place in the row.
## run: the direction on the map in which it lies.
func _strips(info: Dictionary, p: Vector2, run := Vector2.RIGHT, parent: Node2D = _world) -> Node2D:
	var all := Node2D.new()
	all.y_sort_enabled = true
	parent.add_child(all)
	strips(all, info, p, run)
	return all


static func strips(all: Node2D, info: Dictionary, p: Vector2, run := Vector2.RIGHT) -> void:
	var o := Iso.to(p)
	var d := Iso.to(run)
	var x := 0.0
	while x < info.sz.x:
		var w := minf(24.0, info.sz.x - x)
		var s := Sprite2D.new()
		s.texture = info.tex
		s.centered = false
		s.region_enabled = true
		s.region_rect = Rect2(x * info.k, 0, w * info.k, info.tex.get_height())
		s.scale = Vector2.ONE / info.k
		var sx: float = x + w * 0.5 - info.f.x
		var sy := sx * d.y / d.x
		s.position = o + Vector2(x - info.f.x, sy)
		s.offset = Vector2(0, (-info.f.y - sy) * info.k)
		all.add_child(s)
		x += w


func _bridge(p: Vector2) -> void:
	_static(_bridges, Sprites.building("bridge"), p)


func _build_wall() -> void:
	var info := Sprites.building(Defs.skin("wall"))
	var tw: float = info.tile_w
	for side in 2:
		var n := int(ceilf(((Defs.GATE_POS.x - 92.0 - Defs.WALL_X0) if side == 0 else (Defs.WALL_X1 - Defs.GATE_POS.x - 92.0)) / tw))
		for i in n:                       # from the gate outwards, the last piece ends in the rocks
			_static(_world, info, Vector2(Defs.GATE_POS.x - 92.0 - tw * (i + 0.5) if side == 0 else Defs.GATE_POS.x + 92.0 + tw * (i + 0.5), Defs.WALL_Y))
	var t := Sprites.building(Defs.skin("walltower"))
	for side in 2:
		var x := Defs.WALL_X0 if side == 0 else Defs.WALL_X1
		for i in int(round((absf(x - Defs.GATE_POS.x) - 440.0) / 300.0)) + 1:
			_static(_world, t, Vector2(x + (300.0 if side == 0 else -300.0) * i, Defs.WALL_Y + 6.0))
	if sim.gate_hp <= 0.0:
		_strips(Sprites.building(Defs.skin("gate_broken")), Defs.GATE_POS)


# ---------------------------------------------------------------- frame

func _process(dt: float) -> void:
	_margins()
	for q: Array in WebBridge.take():
		_web_input(int(q[0]), float(q[1]), float(q[2]))
	if not paused and sim.state != "lost" and not _upright():
		_acc = minf(_acc + dt * speed, 0.25)
		var t0 := Time.get_ticks_usec()
		while _acc >= Defs.TICK:
			_acc -= Defs.TICK
			sim.step()
			if Time.get_ticks_usec() - t0 > 22000:             # a huge battle on a slow computer: time goes slower instead of the picture standing still
				_acc = minf(_acc, Defs.TICK * 0.99)
	elif sim.state != "lost":
		sim.flush()         # orders given while paused show at once
	alpha = clampf(_acc / Defs.TICK, 0.0, 1.0)
	_seen_rect = cam.rect()
	_rim.look(_seen_rect)
	_show_chunks()
	_sync_flat()
	_sync_units()
	_sync_buildings()
	_sync_loot()
	for i in range(markers.size() - 1, -1, -1):
		markers[i].t += dt
		if markers[i].t > MARK:
			markers.remove_at(i)
	for i in range(sel.size() - 1, -1, -1):
		if not sim.squads.has(sel[i]):
			sel.remove_at(i)
			Bus.selection_changed.emit()
	if mode == "place" and move_id >= 0 and not sim.buildings.has(move_id):
		cancel_mode()
	if sel_building >= 0 and not sim.buildings.has(sel_building):
		sel_building = -1
		Bus.selection_changed.emit()
	if focus_sq >= 0 and not sim.squads.has(focus_sq):
		focus_sq = -1
		Bus.selection_changed.emit()
	_hover()
	_marks.queue_redraw()
	Audio.set_listener(Iso.from(cam.position), _seen_rect.size * Vector2(0.5 / Iso.X, 0.5 / Iso.Y) * 0.7)
	_update_music(dt)
	if not paused:
		_save_t -= dt
		if _save_t <= 0.0:
			_save_t = 60.0
			Game.save_game("auto")
	if _rise_t >= 0.0:
		_rise_t += dt
		var k := clampf((_rise_t - 6.4) / 2.6, 0.0, 1.0)
		if _hall_rise != null:
			_hall_rise.visible = k > 0.0
			var info := Sprites.building("humanhall")
			var sz: Vector2 = info.tex.get_size()
			_hall_rise.region_rect = Rect2(0, 0, sz.x, sz.y * k)
			_hall_rise.offset = Vector2(-info.f.x * info.k, sz.y * (1.0 - k) - info.f.y * info.k)


func _sync_units() -> void:
	var extra := alpha * Defs.TICK
	for u in sim.units:
		if not _views.has(u.id):
			var v: UnitView
			if _pool.is_empty():
				v = UnitView.new()
				_world.add_child(v)
			else:
				v = _pool.pop_back()
			v.setup(u)
			_views[u.id] = v
	var around := _seen_rect.grow(120.0)
	var all: bool = sim.state == "finale"
	for id: int in _views.keys():
		var v: UnitView = _views[id]
		if not v.u.alive and v.u.anim_t >= 12.0 or v.u.alive and not sim.squads.has(v.u.sq.id):
			v.hide()
			_pool.append(v)
			_views.erase(id)
			continue
		var p := v.u.pos
		var on := around.has_point(Vector2((p.x - p.y) * Iso.X, (p.x + p.y) * Iso.Y)) and (v.u.team == 0 or all or sim.is_visible(p))
		if on != v.visible:
			v.visible = on
		if on:
			v.sync(alpha, extra)


## A phone held upright shows the "turn your phone" card of the page, so the game waits.
func _upright() -> bool:
	var v := get_viewport_rect().size
	return touch_ui and v.y > v.x * 1.1


func _web_input(k: int, x: float, y: float) -> void:
	if k == 3:
		_drop_input()
		return
	if k == 4:
		# the tab goes away: phones may kill it, so keep the progress
		if sim.state in ["play", "won"] and Time.get_ticks_msec() - _hidden_save > 5000:
			_hidden_save = Time.get_ticks_msec()
			Game.save_game("auto")
		return
	if input_blocked() or sim.state == "finale":
		return
	if k == 0:
		cam.wheel(x, 1.0)
	elif k == 1:
		cam.drag(-Vector2(x, y) * get_viewport_rect().size.x)
	elif k == 2:
		cam.pinch(x)


func _drop_input() -> void:
	cam.release()
	_press = Vector2.INF
	_rpress = Vector2.INF
	_mdrag = false
	_boxing = false
	box = Rect2()
	_touch.clear()


func _notification(what: int) -> void:
	if (what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT) and cam != null:
		_drop_input()


## Treasures in the wild.
func _sync_loot() -> void:
	for l: Array in sim.loot:
		if not _loot.has(l[0]):
			_loot[l[0]] = _static(_world, Sprites.building("loot_" + str(l[1])), l[2])
		_loot[l[0]].visible = sim.is_seen(l[2])
	for id: int in _loot.keys():
		if not sim.loot.any(func(l: Array) -> bool: return l[0] == id):
			_loot[id].queue_free()
			_loot.erase(id)


func _sync_buildings() -> void:
	for id: int in sim.buildings:
		var o: Sim.Bld = sim.buildings[id]
		var hot := o.hp < o.max_hp * 0.5 and o.progress >= 1.0 and sim.state != "finale"
		if hot != _burning.has(id):
			# repaired houses stop burning, damaged ones burn again after loading
			if hot:
				_burning[id] = true
				fx.spawn("burn_start", o.pos, {"id": id, "w": Iso.half(o.kind) * 1.7, "h": 60.0})
			else:
				_burning.erase(id)
				fx.spawn("burn_stop", o.pos, {"id": id})
		if not _blds.has(id):
			var v := BldView.new()
			_world.add_child(v)
			v.setup(sim.buildings[id])
			_blds[id] = v
			if Defs.BUILDINGS[o.kind].has("works"):
				var w := WorkerView.new()
				_world.add_child(w)
				w.setup(o)
				_works[id] = w
		else:
			_blds[id].sync()
		if o.team == 1:
			_blds[id].visible = sim.is_seen(o.pos) or o.kind in ["gate", "orchall"] and sim.state == "finale"
		if _works.has(id):
			_works[id].visible = sees(o.pos, 200.0) and (o.team == 0 or sim.is_visible(o.pos))
	for id: int in _blds.keys():
		if not sim.buildings.has(id):
			var v: BldView = _blds[id]
			if v.b.kind == "gate":
				_strips(Sprites.building(Defs.skin("gate_broken")), Defs.GATE_POS)
			_blds.erase(id)
			_burning.erase(id)
			if _works.has(id):
				_works[id].queue_free()
				_works.erase(id)
			v.queue_free()
	for d: String in _flags:
		var i := Sprites.building("flag_human" if sim.captured.has(d) or sim.stage[d] == 1 and d != "townhall" else Defs.foe_flag())
		var f: Sprite2D = _flags[d]
		if f.texture != i.tex:
			Sprites.put(f, i, 1.5)


func _update_music(dt: float) -> void:
	if sim.state == "finale":
		return
	if sim.state == "won":
		# the victory theme plays until its panel is closed; no orcs, no battle music
		_after_win = maxf(0.0, _after_win - dt)
		if _after_win <= 0.0 and not input_blocked():
			_play("calm")
		return
	_fight = maxf(0.0, _fight - dt)
	for s: Sim.Squad in sim.squads.values():
		if s.team == 0 and s.combat > 3.0:
			_fight = 9.0
			break
	if sim.boss_hp > 0.0 and _fight > 0.0:
		_play("boss")
	elif _fight > 0.0:
		if _music != "boss":
			_play("battle")
	else:
		_play("calm")


func _play(n: String) -> void:
	if _music != n:
		_music = n
		Audio.music(n)


func _finale() -> void:
	speed = 1.0
	_fight = 0.0
	cancel_mode()
	paused = false
	_drop_input()
	cam.goal = cam.clamped(Iso.to(Defs.HALL_POS) + Vector2(0, -90) - cam.free_offset())
	for i in 12:
		Bus.fx.emit("dust", Defs.HALL_POS + Vector2(-200 + 36 * i, 90), {})
	_play("victory")
	_rise_t = 0.0
	fx.finale(Iso.to(Defs.HALL_POS), _hall_down, func() -> void:
		_rise_t = -1.0
		if _hall_rise != null:
			_hall_rise.queue_free()
			_hall_rise = null
		sim.finish_town()
		_after_win = 4.0
		_sync_buildings()
		_save_t = 1.0)


func _hall_down() -> void:
	for id: int in _blds.keys():
		if _blds[id].b.kind == "orchall":
			_blds[id].hide()
	var r := _static(_world, Sprites.building("rubble"), Defs.HALL_POS)
	_hall_rise = _static(_world, Sprites.building("humanhall"), Defs.HALL_POS + Vector2(1, 1))
	_hall_rise.region_enabled = true
	_hall_rise.visible = false
	get_tree().create_timer(5.8).timeout.connect(r.queue_free)


# ---------------------------------------------------------------- input

func input_blocked() -> bool:
	return hud != null and hud.has_method("has_dialog") and hud.has_dialog()


func to_pic(p: Vector2) -> Vector2:
	return get_canvas_transform().affine_inverse() * p


func to_world(p: Vector2) -> Vector2:
	return Iso.from(to_pic(p))


## Where a point of the map is on the screen.
func to_screen(p: Vector2) -> Vector2:
	return get_canvas_transform() * Iso.to(p)


func _over_ui(p: Vector2) -> bool:
	return hud.is_over_ui(p)


func _unhandled_input(e: InputEvent) -> void:
	if input_blocked() or sim.state == "finale":
		_press = Vector2.INF
		box = Rect2()
		return
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		touch_ui = true
		_on_touch(e)
	elif e is InputEventMouse and e.device == InputEvent.DEVICE_ID_EMULATION:
		return
	elif e is InputEventMouseButton:
		touch_ui = false
		_on_button(e)
	elif e is InputEventMouseMotion:
		if e.relative != Vector2.ZERO:
			touch_ui = false
		_on_motion(e)
	elif e is InputEventMagnifyGesture:
		cam.pinch(e.factor)
	elif e is InputEventPanGesture:
		cam.drag(-e.delta * 12.0)
	elif e is InputEventKey and e.pressed and not e.echo:
		_on_key(e)


func _on_button(e: InputEventMouseButton) -> void:
	# Ctrl+click is the right click of a Mac; its release counts as right even when Ctrl went up first
	var right := e.button_index == MOUSE_BUTTON_RIGHT or e.button_index == MOUSE_BUTTON_LEFT and (e.ctrl_pressed and e.pressed or not e.pressed and _rpress != Vector2.INF)
	if e.button_index == MOUSE_BUTTON_WHEEL_UP or e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
		if e.pressed and not _over_ui(e.position):
			cam.wheel(1.0 if e.button_index == MOUSE_BUTTON_WHEEL_UP else -1.0, e.factor if e.factor > 0.0 else 1.0)
	elif e.button_index == MOUSE_BUTTON_MIDDLE:
		_mdrag = e.pressed
	elif right:
		if e.pressed and not _over_ui(e.position):
			_rpress = e.position
			_rdrag = false
		elif not e.pressed and _rpress != Vector2.INF:
			if not _rdrag:
				if mode != "":
					cancel_mode()
				else:
					_order(to_world(e.position))
			_rpress = Vector2.INF
	elif e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			if _over_ui(e.position):
				return
			if mode == "place":
				_place(to_world(e.position), e.shift_pressed)
				return
			if mode == "attack_move":
				_attack_move(to_world(e.position))
				return
			_press = e.position
			_boxing = false
		elif _press != Vector2.INF:
			if _boxing:
				_box_select(box.abs(), e.shift_pressed)
			else:
				_click(to_world(e.position), e.shift_pressed, false)
			_press = Vector2.INF
			_boxing = false
			box = Rect2()


func _on_motion(e: InputEventMouseMotion) -> void:
	if _mdrag:
		cam.drag(e.relative)
	elif _rpress != Vector2.INF:
		if _rdrag or e.position.distance_to(_rpress) > CLICK_SLOP * 1.6:
			_rdrag = true
			cam.drag(e.relative)
	elif _press != Vector2.INF and mode == "":
		if _boxing or e.position.distance_to(_press) > CLICK_SLOP:
			_boxing = true
			box = Rect2(to_pic(_press), to_pic(e.position) - to_pic(_press))


func _on_touch(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			if _over_ui(e.position):
				return
			_touch[e.index] = e.position
			if _touch.size() == 1:
				_touch_moved = false
				_two = false
				_touch_time = Time.get_ticks_msec()
			else:
				_two = true
		else:
			if _touch.has(e.index) and _touch.size() == 1 and not _touch_moved and not _two:
				var w := to_world(e.position)
				if mode == "place":
					# the first tap moves the ghost, a tap on the ghost builds
					if ghost_pos.distance_to(w) < 90.0:
						_place(ghost_pos, false)
					else:
						ghost_pos = _snap(w)
				elif mode == "attack_move":
					_attack_move(w)
				else:
					_click(w, false, true)
			_touch.erase(e.index)
	elif _touch.has(e.index):
		if _touch.size() == 1:
			if _touch_moved or e.position.distance_to(_touch[e.index]) > 14.0:
				_touch_moved = true
				if mode == "place":
					ghost_pos = _snap(to_world(e.position))
				else:
					cam.drag(e.relative)
		else:
			var ids: Array = _touch.keys()
			var other: Vector2 = _touch[ids[0] if ids[1] == e.index else ids[1]]
			var before: float = other.distance_to(_touch[e.index])
			if before > 10.0:
				cam.pinch(other.distance_to(e.position) / before)
			cam.drag(e.relative * 0.5)
			_touch[e.index] = e.position


func _on_key(e: InputEventKey) -> void:
	var k := e.physical_keycode if e.physical_keycode != KEY_NONE else e.keycode
	if k >= KEY_1 and k <= KEY_5:
		var n := k - KEY_0
		if e.ctrl_pressed or e.meta_pressed or e.shift_pressed or e.alt_pressed:
			if sel.is_empty():
				return
			for g: int in groups:
				groups[g] = groups[g].filter(func(id: int) -> bool: return not sel.has(id))
			groups[n] = sel.duplicate()
			Bus.sfx.emit("click", Vector2.INF)
		elif groups.has(n):
			var ids: Array = groups[n].filter(func(id: int) -> bool: return sim.squads.has(id))
			if ids == sel and not ids.is_empty():
				focus_squad(ids[0])
			select_squads(ids)
		return
	if e.ctrl_pressed or e.meta_pressed or e.alt_pressed:
		return              # browser and system shortcuts are never orders
	match k:
		KEY_F: set_attack_move()
		KEY_H: hold()
		KEY_X: stop()
		KEY_R: roar()
		KEY_G: send_one()
		KEY_J: rejoin()
		KEY_Y: use_item("yablaka")
		KEY_SPACE: toggle_pause()
		KEY_EQUAL, KEY_KP_ADD: cam.wheel(1.0, 1.0)
		KEY_MINUS, KEY_KP_SUBTRACT: cam.wheel(-1.0, 1.0)
		KEY_F5:
			if Game.save_game("quick"):
				Bus.toast.emit("toast_saved", [], "good")
		KEY_F9:
			if Game.load_game("quick"):
				Bus.toast.emit("toast_loaded", [], "good")


func _hover() -> void:
	var s := get_viewport().get_mouse_position()
	var over := _over_ui(s)
	WebBridge.set_field(not over and not input_blocked() and sim.state != "finale")
	if mode != "place" and sim.units.size() > 300 and Engine.get_process_frames() % 4 != 0:       # in a crowd every fourth picture is enough
		return
	hover_sq = -1
	hover_b = -1
	var shape := Input.CURSOR_ARROW
	if sim.state != "finale" and mode == "place":
		if not touch_ui and not over:
			ghost_pos = _snap(to_world(s))
		ghost_err = sim.place_error(place_kind, ghost_pos, move_id)
	elif sim.state != "finale" and not touch_ui and not _boxing and not over:
		var p := to_world(s)
		var u := _unit_at(p, -1)
		var b: Sim.Bld = null
		if u != null:
			hover_sq = u.sq.id
		else:
			b = _building_at(p)
			if b != null:
				hover_b = b.id
		var foe := u != null and u.team == 1 or b != null and b.team == 1
		if mode == "attack_move" or foe and not sel.is_empty():
			shape = Input.CURSOR_CROSS
		elif u != null and u.team == 0 or b != null:
			shape = Input.CURSOR_POINTING_HAND
	if shape != _shape:
		_shape = shape
		Input.set_default_cursor_shape(shape)


func _snap(p: Vector2) -> Vector2:
	return (p / 8.0).round() * 8.0


func _unit_at(p: Vector2, team: int, reach := 1.0) -> Sim.Unit:
	var best: Sim.Unit = null
	var bd := 1e9
	var at := Iso.to(p)
	for u in sim.units:
		if team >= 0 and u.team != team or unseen(u):
			continue
		var big: float = Defs.UNITS[u.kind].get("scale", 1.0)
		var v := at - Iso.to(u.pos) + Vector2(0, 20.0 * big)
		var d := Vector2(v.x / (17.0 * big * reach), v.y / (28.0 * big * reach)).length_squared()
		if d < 1.0 and d < bd:
			bd = d
			best = u
	return best


func _building_at(p: Vector2) -> Sim.Bld:
	var best: Sim.Bld = null
	var at := Iso.to(p)
	for b: Sim.Bld in sim.buildings.values():
		if b.team == 1 and not sim.is_seen(b.pos):
			continue
		var i := Sprites.building(Defs.sprite_of(b.kind))
		if Iso.hits(at, b.pos, b.kind, minf(i.f.y * 0.8, 190.0)) and (best == null or b.pos.x + b.pos.y > best.pos.x + best.pos.y):
			best = b
	return best


## touch: a tap on the ground is also the move order.
func _click(p: Vector2, add: bool, touch: bool) -> void:
	var reach := 1.7 if touch else 1.0
	var own := _unit_at(p, 0, reach)
	var foe := _unit_at(p, 1, reach)
	var now := Time.get_ticks_msec() / 1000.0
	if own != null and (foe == null or sel.is_empty()):
		var id: int = own.sq.id
		if id == _last_pick and now - _last_click < DOUBLE:
			var same: Array = []
			for s: Sim.Squad in sim.squads.values():
				if s.team == 0 and s.kind == own.kind and sees(s.center, 0.0):
					same.append(s.id)
			select_squads(same)
		elif add:
			var ids := sel.duplicate()
			if ids.has(id):
				ids.erase(id)
			else:
				ids.append(id)
			select_squads(ids)
		else:
			select_squads([id])
		_last_pick = id
		_last_click = now
		return
	if foe != null:
		if not sel.is_empty():
			_order(p, touch)
		else:                                   # nobody to send: just have a look at them
			select_squads([])
			focus_sq = foe.sq.id
			Bus.sfx.emit("select", Vector2.INF)
			Bus.selection_changed.emit()
		return
	var b := _building_at(p)
	if b != null and (b.team == 0 or sel.is_empty()):
		select_building(b.id)
		return
	if not sel.is_empty() and (touch or b != null):
		_order(p, touch)
		return
	if not add:
		select_squads([])


func _box_select(q: Rect2, add: bool) -> void:
	var ids: Array = sel.duplicate() if add else []
	for u in sim.units:
		if u.team == 0 and q.has_point(Iso.to(u.pos) + Vector2(0, -14)) and not ids.has(u.sq.id):
			ids.append(u.sq.id)
	select_squads(ids)


func _order(p: Vector2, touch := false) -> void:
	if sel.is_empty():
		return
	did["move"] = true
	var foe := _unit_at(p, 1, 1.7 if touch else 1.15)
	if foe != null:
		did["attack"] = true
		sim.cmd({"t": "attack", "ids": sel.duplicate(), "sq": foe.sq.id})
		focus_sq = foe.sq.id
		_mark(foe.pos, Color(1.0, 0.3, 0.2))
		Bus.sfx.emit("attack_order", Vector2.INF)
		return
	var b := _building_at(p)
	if b != null and b.team == 1:
		sim.cmd({"t": "attack", "ids": sel.duplicate(), "b": b.id})
		_mark(b.near_point(p), Color(1.0, 0.3, 0.2))
		Bus.sfx.emit("attack_order", Vector2.INF)
		return
	sim.cmd({"t": "move", "ids": sel.duplicate(), "pos": p})
	focus_sq = -1
	_mark(p, Color(0.45, 0.75, 1.0))
	Bus.sfx.emit("order", Vector2.INF)


func _attack_move(p: Vector2) -> void:
	mode = ""
	if sel.is_empty():
		return
	did["move"] = true
	did["amove"] = true
	sim.cmd({"t": "attack_move", "ids": sel.duplicate(), "pos": p})
	_mark(p, Color(1.0, 0.55, 0.25))
	Bus.sfx.emit("attack_order", Vector2.INF)


func _place(p: Vector2, keep: bool) -> void:
	p = _snap(p)
	var err := sim.place_error(place_kind, p, move_id)
	if err == "" and move_id < 0:
		err = sim.build_block(place_kind)
	if err != "":
		Bus.toast.emit(err, [], "warn")
		Bus.sfx.emit("error", Vector2.INF)
		return
	if move_id >= 0:
		sim.cmd({"t": "relocate", "b": move_id, "pos": p})
		sel_building = -1
		did["relocate"] = true
	else:
		sim.cmd({"t": "place", "kind": place_kind, "pos": p})
	if move_id >= 0 or not keep:
		cancel_mode()
		Bus.selection_changed.emit()


## Buttons of the placement hint on a touch screen.
func confirm_place() -> void:
	if mode == "place":
		_place(ghost_pos, false)


## Shows where an order goes. The circle of choices has done its work then.
func _mark(p: Vector2, c: Color) -> void:
	ring_on = false
	markers.append({"pos": p, "col": c, "t": 0.0})


# ---------------------------------------------------------------- actions for the HUD

func start_placement(kind: String) -> void:
	var err := sim.build_block(kind)
	if err != "":
		Bus.toast.emit(err, [], "warn")
		Bus.sfx.emit("error", Vector2.INF)
		return
	_open_place(kind)


## The same ghost, for a building that stands already.
func start_move(id: int) -> void:
	var b: Sim.Bld = sim.buildings.get(id)
	if sim.can_move(b):
		_open_place(b.kind)
		move_id = id


func _open_place(kind: String) -> void:
	mode = "place"
	build_open = false
	place_kind = kind
	move_id = -1
	ghost_pos = _snap(to_world(get_viewport_rect().size * Vector2(0.5, 0.4)))


func cancel_mode() -> void:
	mode = ""
	place_kind = ""
	move_id = -1


func set_attack_move() -> void:
	if not sel.is_empty():
		mode = "attack_move"
		Bus.sfx.emit("click", Vector2.INF)


func hold() -> void:
	_stand("hold", Color(0.95, 0.80, 0.42))


func stop() -> void:
	_stand("stop", Color(0.85, 0.88, 0.92))


func _stand(t: String, c: Color) -> void:
	mode = ""
	focus_sq = -1
	if sel.is_empty():
		return
	sim.cmd({"t": t, "ids": sel.duplicate()})
	for id: int in sel:
		_mark(sim.squads[id].center, c)
	Bus.sfx.emit("order", Vector2.INF)


## One man out of the first squad that can spare him. He is selected at once, ready to be sent.
func send_one() -> void:
	for id: int in sel:
		var s: Sim.Squad = sim.squads.get(id)
		if s != null and s.kind != "dyson" and s.from < 0 and s.units.size() > 1:
			did["scout"] = true
			sim.cmd({"t": "split", "id": id})
			return
	Bus.toast.emit("err_split", [], "warn")
	Bus.sfx.emit("error", Vector2.INF)


## The squad that would give a man: a selected one first, else the biggest.
func sparable() -> int:
	var best := -1
	var n := 1
	for s: Sim.Squad in sim.squads.values():
		if s.team == 0 and s.from < 0:
			var k := s.units.size() + (100 if sel.has(s.id) and s.units.size() > 1 else 0)
			if k > n:
				n = k
				best = s.id
	return best


## Orders from the maps. Squads fight what they meet; a lone scout just walks.
func send_to(p: Vector2) -> void:
	p = p.clamp(Vector2(40, 40), Defs.MAP - Vector2(40, 40))
	var walk: Array = []
	var fight: Array = []
	for id: int in sel:
		var s: Sim.Squad = sim.squads.get(id)
		if s != null:
			(walk if s.from >= 0 else fight).append(id)
	if not walk.is_empty():
		sim.cmd({"t": "move", "ids": walk, "pos": p})
	if not fight.is_empty():
		sim.cmd({"t": "attack_move", "ids": fight, "pos": p})
	if not sel.is_empty():
		did["move"] = true
		did["sent"] = true
		_mark(p, Color(0.45, 0.75, 1.0))
		Bus.sfx.emit("order", Vector2.INF)


## Takes one man out of a squad and sends him there.
func scout_to(p: Vector2) -> void:
	var id := sparable()
	if id < 0:
		return
	did["scout"] = true
	_scout_to = p
	sim.cmd({"t": "split", "id": id})


func _on_split(id: int) -> void:
	select_squads([id])
	if _scout_to != Vector2.INF:
		var p := _scout_to
		_scout_to = Vector2.INF
		send_to(p)


func rejoin() -> void:
	sim.cmd({"t": "join", "ids": sel.duplicate()})
	Bus.sfx.emit("order", Vector2.INF)


## DYSON's own gifts need DYSON.
func hero() -> bool:
	return sel.any(func(id: int) -> bool: return sim.squads.has(id) and sim.squads[id].kind == "dyson")


func roar() -> void:
	if not hero():
		Bus.toast.emit("err_hero", [], "warn")
		return
	if sim.roar_cd > 0.0:
		Bus.sfx.emit("error", Vector2.INF)
	sim.cmd({"t": "roar"})


func use_item(n: String) -> void:
	if not hero():
		Bus.toast.emit("err_hero", [], "warn")
		return
	sim.cmd({"t": n.to_lower()})


func select_squads(ids: Array) -> void:
	sel.clear()
	for id: int in ids:
		if sim.squads.has(id):
			sel.append(id)
	sel_building = -1
	build_open = false
	focus_sq = -1
	ring_on = not sel.is_empty()
	if ring_on:
		did["select"] = true
		Bus.sfx.emit("select", Vector2.INF)
	Bus.selection_changed.emit()


func select_army() -> void:
	did["army"] = true
	var ids: Array = []
	for s: Sim.Squad in sim.squads.values():
		if s.team == 0 and s.from < 0:
			ids.append(s.id)
	select_squads(ids)


func select_building(id: int) -> void:
	sel.clear()
	sel_building = id
	build_open = false
	focus_sq = -1
	Bus.sfx.emit("select", Vector2.INF)
	Bus.selection_changed.emit()


## The Build button and the B key.
func toggle_build() -> void:
	var on := not build_open
	cancel_mode()
	select_squads([])
	build_open = on
	if on:
		did["build"] = true
	Bus.sfx.emit("select", Vector2.INF)
	Bus.selection_changed.emit()


func train(b: int, kind: String) -> void:
	sim.cmd({"t": "train", "b": b, "kind": kind})


func cancel_train(b: int) -> void:
	sim.cmd({"t": "cancel_train", "b": b})


func upgrade(b: int) -> void:
	did["upgrade"] = true
	sim.cmd({"t": "upgrade", "b": b})


func cancel_upgrade(b: int) -> void:
	sim.cmd({"t": "cancel_upgrade", "b": b})


func repair(b: int) -> void:
	sim.cmd({"t": "repair", "b": b})


func demolish(b: int) -> void:
	sim.cmd({"t": "demolish", "b": b})


func learn(node: String) -> void:
	sim.cmd({"t": "learn", "node": node})


func buy_gear(id: String) -> void:
	sim.cmd({"t": "gear", "id": id})


func focus(p: Vector2) -> void:
	cam.goal = Vector2.INF
	cam.position = cam.clamped(Iso.to(p) - cam.free_offset())    # centre of the area above the HUD


func focus_squad(id: int) -> void:
	var s: Sim.Squad = sim.squads.get(id)
	if s != null:
		focus(s.center)


func toggle_pause() -> void:
	paused = not paused


func set_speed(v: float) -> void:
	speed = v


func view_rect() -> Rect2:
	return cam.rect()
