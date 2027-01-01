class_name FxLayer
extends Node2D
## All battle effects. Listens to Bus.fx, draws pooled particles from one atlas in a single pass.
## `ground` holds scorch marks and rings: the battle scene may reparent it under the units.

signal shake(amount: float)      # 0..1, the camera decides what to do with it

const ATLAS := preload("res://fx/atlas.png")
const MAX_LIVE := 620            # hard cap, small effects are refused well before it
const SMALL_CAP := 300
const MAX_DECALS := 40
const SCORCH := [35.0, 15.0]        # a mark stays so long, then the snow covers it slowly (s)
const MAX_FIRES := 90
const ADD := 2.0                 # added to the alpha of a colour: the shader draws it as light
const SHADER := "shader_type canvas_item;
render_mode blend_premul_alpha;
varying vec4 tint;
void vertex() { tint = COLOR; COLOR = vec4(1.0); }
void fragment() {
	vec4 t = texture(TEXTURE, UV);
	float lit = step(1.5, tint.a);
	float a = t.a * (tint.a - lit * 2.0);
	COLOR = vec4(t.rgb * tint.rgb * a, a * (1.0 - lit * 0.88));
}"

const R_GLOW := Rect2(0, 928, 64, 64)
const R_STREAK := Rect2(64, 928, 64, 64)
const R_MOTE := Rect2(128, 928, 64, 64)
const R_STAR := Rect2(704, 928, 64, 64)
const R_RING := Rect2(0, 1000, 480, 480)
const R_SHAFT := Rect2(490, 1000, 128, 480)
const R_DISC := Rect2(640, 1000, 256, 256)
const R_SCORCH := Rect2(768, 0, 256, 192)

const DUST := Color(0.80, 0.78, 0.75)
const SNOW := Color(0.95, 0.97, 1.0)
const SMOKE := Color(0.34, 0.32, 0.31)
const GOLD := Color(1.0, 0.80, 0.36)
const WORKS := [Color(1.0, 0.33, 0.24), Color(1.0, 0.76, 0.26), Color(0.36, 0.66, 1.0), Color(0.42, 0.95, 0.52), Color(0.86, 0.48, 1.0), Color(1.0, 0.94, 0.80)]

enum { SPRITE, STREAK, BLAST, DEBRIS, ROCKET }

class P:
	var kind := 0
	var rect := Rect2()
	var pos := Vector2.ZERO
	var vel := Vector2.ZERO
	var grav := 0.0
	var drag := 0.0
	var t := 0.0
	var life := 1.0
	var s0 := 1.0                # size at birth and at the end, px
	var s1 := 1.0
	var squash := 1.0            # height / width
	var rot := 0.0
	var spin := 0.0
	var col := Color.WHITE
	var a := 1.0
	var add := 0.0
	var fade_in := 0.0           # share of the life
	var floor_y := INF           # debris lands here
	var twinkle := 0.0

class Fire:
	var id := 0
	var pos := Vector2.ZERO      # base of the flame
	var size := 40.0
	var phase := 0.0
	var speed := 1.0
	var grow := 0.0              # 0..1
	var dying := false
	var smoke := 0.0
	var until := INF

var ground: Node2D
var _live: Array[P] = []
var _free: Array[P] = []
var _fires: Array[Fire] = []
var _decals: Array[Dictionary] = []      # {pos, size, a, flip}
var _rings: Array[Dictionary] = []       # {pos, r, t, life, col, follow}
var _queue: Array[Dictionary] = []       # {t, f}: scheduled steps
var _time := 0.0
var _dusk := 0.0                         # 0..1: darkens the sky behind the finale fireworks
var _dusk_goal := 0.0
var _dusk_pos := Vector2.ZERO
var _view := Rect2()
var _ground_dirty := false
var _fade_t := 0.0
var _was_live := false
var _calm := false                       # reduced motion


func _init() -> void:
	ground = Node2D.new()
	ground.name = "FxGround"


func _ready() -> void:
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = SHADER
	material = m
	ground.material = m
	if ground.get_parent() == null:
		add_child(ground)
		ground.show_behind_parent = true
	ground.draw.connect(_draw_ground)
	_calm = Game.settings.reduced_motion
	Bus.settings_changed.connect(func() -> void: _calm = Game.settings.reduced_motion)
	Bus.fx.connect(spawn)


func _exit_tree() -> void:
	if is_instance_valid(ground) and ground.get_parent() != self and not ground.is_queued_for_deletion():
		ground.queue_free()


## Every Bus.fx kind, at a point of the map. up: how high above the ground.
func spawn(kind: String, pos: Vector2, data: Dictionary = {}) -> void:
	show_at(kind, Iso.to(pos) - Vector2(0, float(data.get("up", 0.0))), data)


## The same at a point of the picture. Unknown kinds are ignored.
func show_at(kind: String, pos: Vector2, data: Dictionary = {}) -> void:
	_update_view()
	match kind:
		"burn_start":
			_burn_start(int(data.get("id", 0)), pos, float(data.get("w", 100.0)), float(data.get("h", 60.0)))
			return
		"burn_stop":
			_burn_stop(int(data.get("id", 0)))
			return
		"explosion":
			explosion(pos, float(data.get("scale", 1.0)))
			return
	if not _view.grow(260.0).has_point(pos):
		return
	match kind:
		"hit": _hit(pos)
		"chimney": _smoke(pos, float(data.get("size", 9.0)), 1.0, 3.2, Color(0.80, 0.78, 0.78))
		"steam":
			for i in 22:
				var a := i * TAU / 22.0
				var q := _new(SPRITE, _smoke_rect(), pos + Vector2(cos(a) * 26.0, sin(a) * 14.0 - 26.0), randf_range(0.7, 1.2))
				q.vel = Vector2(cos(a) * 190.0, sin(a) * 100.0 - 16.0)
				q.drag = 2.2
				q.s0 = 26.0
				q.s1 = 88.0
				q.col = Color(0.95, 0.96, 1.0)
				q.a = 0.75
				q.rot = randf() * TAU
		"dust": _puff(pos, 2, 15.0, DUST, 0.5)
		"flat_dust":
			_puff(pos, 2, 24.0, DUST, 0.5)
			for i in 5:
				_rise(pos, 26.0, GOLD)
		"flatten":
			_puff(pos, 9, 90.0, DUST, 0.6)
			for i in 34:
				_rise(pos, 110.0, GOLD)
			_ring(pos, Defs.FLAT.r * 0.8, 0.9, Color(1.0, 0.84, 0.42, 0.8))
		"build_dust": _puff(pos, 5, 30.0, DUST, 0.65)
		"stone_debris":
			_debris(pos, 7, 0.8, 0.15)
			_puff(pos, 3, 24.0, Color(0.68, 0.67, 0.66), 0.6)
		"splash": _splash(pos, float(data.get("scale", 1.0)))
		"firework":
			var c: Variant = data.get("color")
			firework(pos, c if c is Color else WORKS.pick_random())
		"heal": _heal(pos)
		"roar": _roar(pos, float(data.get("radius", 300.0)))
		"levelup": _levelup(pos)
		"goldflash":
			var tint := Color(1.0, 0.84, 0.30) if not data.get("green", false) else Color(0.86, 0.95, 0.34)
			for i in 3:
				var f := _new(SPRITE, R_GLOW, pos + Vector2(0, -4 * i), 1.0 + 0.3 * i)
				f.s0 = 26.0 + 20.0 * i
				f.s1 = 96.0 + 50.0 * i
				f.col = tint
				f.a = 0.85 - 0.2 * i
				f.add = ADD
				f.fade_in = 0.18
			for i in 12:
				var q := _new(STREAK, R_STREAK, pos + Vector2(randf_range(-8, 8), randf_range(-8, 8)), randf_range(0.5, 1.0))
				q.vel = Vector2.from_angle(randf_range(-2.7, -0.4)) * randf_range(50, 130)
				q.grav = 190.0
				q.s0 = randf_range(7, 12)
				q.s1 = 2.0
				q.col = tint
				q.add = ADD
		"chips":
			for i in 5:
				var q := _new(STREAK, R_STREAK, pos + Vector2(randf_range(-3, 3), randf_range(-3, 3)), randf_range(0.25, 0.45))
				q.vel = Vector2.from_angle(randf_range(-2.8, -0.3)) * randf_range(45, 110)
				q.grav = 340.0
				q.s0 = randf_range(5, 9)
				q.s1 = 3.0
				q.col = data.get("col", Color(0.8, 0.7, 0.5))
		"bomb":
			_puff(pos, 4, 24.0, Color(0.46, 0.46, 0.42), 0.7)
			for i in 2:
				var f := _new(SPRITE, R_GLOW, pos + Vector2(0, -8), 0.22 + 0.1 * i)
				f.s0 = 80.0 - 20.0 * i
				f.s1 = 30.0
				f.col = Color(1.0, 0.72, 0.30)
				f.add = ADD
			for i in 8:
				var q := _new(STREAK, R_STREAK, pos + Vector2(0, -6), randf_range(0.3, 0.55))
				q.vel = Vector2.from_angle(randf_range(-2.9, -0.2)) * randf_range(90, 190)
				q.grav = 420.0
				q.s0 = randf_range(6, 11)
				q.s1 = 3.0
				q.col = Color(1.0, 0.74, 0.35)
				q.add = ADD
		"pop":
			_puff(pos, 3, 13.0, Color(0.60, 0.72, 0.45), 0.6)
			var f := _new(SPRITE, R_GLOW, pos, 0.16)
			f.s0 = 34.0
			f.s1 = 14.0
			f.col = Color(1.0, 0.80, 0.40)
			f.add = ADD


## --- effects ---

func _hit(pos: Vector2) -> void:
	if _live.size() > SMALL_CAP:
		return
	var p := pos + Vector2(randf_range(-5, 5), -20 + randf_range(-6, 6))
	for i in randi_range(2, 3):
		var a := randf_range(-2.9, -0.25)
		var q := _new(STREAK, R_STREAK, p, randf_range(0.16, 0.30))
		q.vel = Vector2.from_angle(a) * randf_range(70, 170)
		q.grav = 420.0
		q.s0 = randf_range(9, 15)
		q.s1 = 3.0
		q.col = Color(1.0, 0.74, 0.40)
	if randf() < 0.35:
		var f := _new(SPRITE, R_GLOW, p, 0.09)
		f.s0 = 20.0
		f.s1 = 11.0
		f.col = Color(1.0, 0.86, 0.62)
		f.a = 0.65
		f.add = ADD


func _puff(pos: Vector2, n: int, size: float, col: Color, alpha: float) -> void:
	if _live.size() > SMALL_CAP:
		return
	for i in n:
		var q := _new(SPRITE, _smoke_rect(), pos + Vector2(randf_range(-1, 1) * size * 0.7, randf_range(-0.6, 0.2) * size * 0.5), randf_range(0.5, 0.95))
		q.vel = Vector2(randf_range(-20, 20), randf_range(-22, -6)) * (size / 20.0)
		q.drag = 1.8
		q.s0 = size * 0.7
		q.s1 = size * randf_range(1.7, 2.4)
		q.col = col
		q.a = alpha
		q.fade_in = 0.12
		q.rot = randf() * TAU
		q.spin = randf_range(-0.6, 0.6)


## Heavy stone landing: snow and earth thrown up in a crown, stones, a dent in the snow.
func _splash(pos: Vector2, k: float) -> void:
	var n := 6 if _calm else 10
	for i in n:
		var a := TAU * i / n + randf() * 0.4
		var q := _new(SPRITE, _smoke_rect(), pos + Vector2(cos(a) * 12, sin(a) * 6) * k, randf_range(0.6, 1.0))
		q.vel = Vector2(cos(a) * 95, sin(a) * 42 - 34) * k
		q.drag = 3.0
		q.s0 = 18.0 * k
		q.s1 = randf_range(44, 62) * k
		q.col = SNOW if i % 3 else Color(0.62, 0.57, 0.52)
		q.a = 0.75
		q.rot = randf() * TAU
	for i in 5:
		var j := _new(SPRITE, _smoke_rect(), pos, randf_range(0.45, 0.7))
		j.vel = Vector2(randf_range(-26, 26), randf_range(-190, -110)) * k
		j.grav = 330.0
		j.s0 = 14.0 * k
		j.s1 = 40.0 * k
		j.col = SNOW
		j.a = 0.8
		j.rot = randf() * TAU
	_debris(pos, 6, 0.75 * k, 0.1)
	_decal(pos, 74.0 * k, 0.5)
	shake.emit(0.0 if _calm else 0.18 * k)


## Flash, fire ball in stages, flying debris, smoke column, scorch mark. scale 1 = a hut, 2 = a hall.
func explosion(pos: Vector2, k: float = 1.0) -> void:
	k = clampf(k, 0.3, 3.0)
	_update_view()
	_decal(pos, 112.0 * k, 0.6)
	if not _view.grow(300.0 * k).has_point(pos):
		return
	if not _calm:
		var fl := _new(SPRITE, R_DISC, pos + Vector2(0, -30 * k), 0.26)
		fl.s0 = 300.0 * k
		fl.s1 = 190.0 * k
		fl.col = Color(1.0, 0.72, 0.38)
		fl.a = 0.75
		fl.add = ADD
	_blast(pos + Vector2(0, -34 * k), 150.0 * k, 0.95)
	var c := k
	_later(0.09, func() -> void: _blast(pos + Vector2(randf_range(-44, -20), -20) * c, 105.0 * c, 0.85))
	_later(0.17, func() -> void: _blast(pos + Vector2(randf_range(20, 46), -46) * c, 115.0 * c, 0.9))
	if k > 0.9:
		_later(0.27, func() -> void: _blast(pos + Vector2(randf_range(-14, 14), -84) * c, 95.0 * c, 0.95))
	_debris(pos + Vector2(0, -18 * k), int(9 * minf(k, 1.6)) if _calm else int(15 * minf(k, 1.7)), 1.15 * k, 0.5)
	# ground wave of dust
	for i in 8:
		var a := TAU * i / 8.0 + randf() * 0.5
		var q := _new(SPRITE, _smoke_rect(), pos + Vector2(cos(a) * 24, sin(a) * 11) * k, randf_range(0.9, 1.4))
		q.vel = Vector2(cos(a) * 125, sin(a) * 52 - 8) * k
		q.drag = 2.4
		q.s0 = 30.0 * k
		q.s1 = randf_range(74, 100) * k
		q.col = DUST
		q.a = 0.55
		q.rot = randf() * TAU
	# smoke column
	for i in 7:
		_later(0.25 + i * 0.13, func() -> void: _smoke(pos + Vector2(randf_range(-16, 16) * c, -46 * c), 44.0 * c, 0.62, 2.3))
	for i in 9:
		var s := _new(STREAK, R_STREAK, pos + Vector2(0, -26 * k), randf_range(0.35, 0.7))
		s.vel = Vector2.from_angle(randf_range(-2.8, -0.35)) * randf_range(190, 400) * k
		s.grav = 460.0
		s.drag = 0.8
		s.s0 = 26.0 * k
		s.s1 = 6.0
		s.col = Color(1.0, 0.64, 0.22)
	shake.emit(0.0 if _calm else clampf(0.42 * k, 0.0, 1.0))


func _blast(pos: Vector2, size: float, life: float) -> void:
	var q := _new(BLAST, Rect2(), pos, life)
	q.s0 = size
	q.s1 = size * 1.3
	q.vel = Vector2(0, -26)
	q.rot = randf_range(-0.5, 0.5) + (PI if randf() < 0.5 else 0.0)


func _smoke(pos: Vector2, size: float, alpha: float, life: float, col: Color = SMOKE) -> void:
	var q := _new(SPRITE, _smoke_rect(), pos, life * randf_range(0.85, 1.2))
	q.vel = Vector2(randf_range(4, 20), randf_range(-62, -42))
	q.drag = 0.35
	q.s0 = size
	q.s1 = size * 2.7
	q.col = col
	q.a = alpha
	q.fade_in = 0.16
	q.rot = randf() * TAU
	q.spin = randf_range(-0.35, 0.35)


func _debris(pos: Vector2, n: int, k: float, wood: float) -> void:
	for i in n:
		var r := Rect2(192 + 64 * (randi_range(4, 7) if randf() < wood else randi_range(0, 3)), 928, 64, 64)
		var q := _new(DEBRIS, r, pos + Vector2(randf_range(-14, 14), randf_range(-14, 4)) * k, randf_range(1.5, 2.3))
		q.vel = Vector2(randf_range(-150, 150), randf_range(-330, -130)) * sqrt(k)
		q.grav = 620.0
		q.s0 = randf_range(9, 21) * sqrt(k)
		q.s1 = q.s0
		q.rot = randf() * TAU
		q.spin = randf_range(-11, 11)
		q.floor_y = pos.y + randf_range(-10, 44) * k


## Rocket, then a two-colour burst with falling embers.
func firework(pos: Vector2, col: Color, k: float = 1.0) -> void:
	var top := pos + Vector2(randf_range(-30, 30), -randf_range(210, 330) * k)
	var q := _new(ROCKET, R_STREAK, pos, 0.62)
	q.vel = top - pos
	q.s0 = 30.0
	q.s1 = 14.0
	q.col = Color(1.0, 0.86, 0.6)
	_later(0.60, func() -> void: _burst(top, col, k))


func _burst(at: Vector2, col: Color, k: float) -> void:
	var room := clampf(float(MAX_LIVE - _live.size()) / 160.0, 0.25, 1.0)
	if _calm:
		room *= 0.6
	var glow := _new(SPRITE, R_DISC, at, 0.7)
	glow.s0 = 330.0 * k
	glow.s1 = 420.0 * k
	glow.col = col
	glow.a = 0.20 if _calm else 0.42
	glow.add = ADD
	var inner: Color = WORKS[(WORKS.find(col) + 1 + randi() % 5) % 6]
	var layers := [[int(34 * room), 268.0, col, 1.75, 30.0], [int(20 * room), 158.0, inner, 1.45, 23.0], [int(10 * room), 70.0, Color(1.0, 0.95, 0.84), 1.0, 18.0]]
	for l: Array in layers:
		var off := randf() * TAU
		for i in int(l[0]):
			var a: float = off + TAU * i / l[0]
			var s := _new(STREAK, R_STREAK, at, l[3] * randf_range(0.75, 1.1))
			s.vel = Vector2.from_angle(a) * l[1] * k * (randf_range(0.93, 1.07) if randf() < 0.6 else randf_range(0.55, 0.95))
			s.drag = 1.9
			s.grav = 62.0
			s.s0 = l[4] * k
			s.s1 = l[4] * 0.62 * k
			s.col = l[2]
			s.add = 0.0
			s.twinkle = 0.45


func _heal(pos: Vector2) -> void:
	_ring(pos, 34.0, 0.7, Color(0.72, 0.92, 0.66))
	var g := _new(SPRITE, R_DISC, pos + Vector2(0, -22), 0.75)
	g.s0 = 74.0
	g.s1 = 96.0
	g.col = Color(0.62, 0.86, 0.52)
	g.a = 0.42
	g.fade_in = 0.25
	for i in 6:
		_rise(pos, 20.0, Color(0.90, 1.0, 0.80))


func _roar(pos: Vector2, radius: float) -> void:
	_ring(pos, radius, 0.85, GOLD)
	_later(0.13, func() -> void: _ring(pos, radius * 0.8, 0.8, GOLD))
	for i in 12:
		var a := TAU * i / 12.0
		var q := _new(SPRITE, _smoke_rect(), pos + Vector2(cos(a) * 22, sin(a) * 11), 0.9)
		q.vel = Vector2(cos(a) * 300, sin(a) * 150)
		q.drag = 2.2
		q.s0 = 20.0
		q.s1 = 58.0
		q.col = Color(0.96, 0.90, 0.78)
		q.a = 0.5
		q.rot = randf() * TAU
	for i in 8:
		_rise(pos, 34.0, GOLD)
	shake.emit(0.0 if _calm else 0.22)


func _levelup(pos: Vector2) -> void:
	_ring(pos, 62.0, 0.8, GOLD)
	var s := _new(SPRITE, R_SHAFT, pos + Vector2(0, -78), 1.15)
	s.s0 = 66.0
	s.s1 = 40.0
	s.squash = 2.7
	s.col = Color(1.0, 0.84, 0.46)
	s.a = 0.85
	s.fade_in = 0.12
	for i in 14:
		_rise(pos, 32.0, GOLD)


func _rise(pos: Vector2, spread: float, col: Color) -> void:
	var a := randf() * TAU
	var q := _new(SPRITE, R_MOTE, pos + Vector2(cos(a) * spread, sin(a) * spread * 0.45 - randf() * 22.0), randf_range(0.6, 1.2))
	q.vel = Vector2(randf_range(-6, 6), randf_range(-75, -35))
	q.s0 = randf_range(8, 13)
	q.s1 = 4.0
	q.col = col
	q.fade_in = 0.15
	q.twinkle = 0.3


func _ring(pos: Vector2, radius: float, life: float, col: Color) -> void:
	_rings.append({"pos": pos, "r": radius, "t": 0.0, "life": life, "col": col})


func _decal(pos: Vector2, size: float, alpha: float) -> void:
	if _decals.size() >= MAX_DECALS:
		_decals.pop_front()
	_decals.append({"pos": pos, "size": size, "a": alpha, "flip": randf() < 0.5, "t": _time})
	_ground_dirty = true


## Removes all scorch marks and fires near a point (a new building stands there).
func clear_area(pos: Vector2, radius: float) -> void:
	_decals = _decals.filter(func(d: Dictionary) -> bool: return d.pos.distance_to(pos) > radius)
	_ground_dirty = true
	for f in _fires:
		if f.pos.distance_to(pos) < radius * 1.4:
			f.dying = true


## --- fires ---

func _burn_start(id: int, pos: Vector2, w: float, h: float, spots: int = 0) -> void:
	for f in _fires:
		if f.id == id and not f.dying:
			return
	var n := spots if spots > 0 else clampi(int(w / 24.0), 3, 8)
	for i in n:
		if _fires.size() >= MAX_FIRES:
			return
		var f := Fire.new()
		f.id = id
		var side := (i + 0.5) / n * 2.0 - 1.0
		# Middle flames sit high on the roof, side flames near the foot of the walls.
		var lift := (1.0 - absf(side)) * w * 0.42 + h * (0.12 if i % 2 else 0.42)
		f.pos = pos + Vector2(side * w * 0.40 + randf_range(-5, 5), h * 0.18 - lift)
		f.size = clampf(w * randf_range(0.22, 0.42), 26.0, 80.0)
		f.phase = randf() * 20.0
		f.speed = randf_range(0.85, 1.2)
		f.smoke = randf() * 0.6
		_fires.append(f)


func _burn_stop(id: int) -> void:
	for f in _fires:
		if f.id == id:
			f.dying = true


## --- the fall of the orc town hall, about 9 seconds ---

## on_collapse: swap the sprite to rubble. on_done: the human hall stands, show the victory.
func finale(center: Vector2, on_collapse: Callable, on_done: Callable) -> void:
	const FIRE_ID := -7001
	_dusk_pos = center
	var blasts := [[0.0, -70, 8, 0.8], [0.42, 66, -120, 0.95], [0.80, -50, -230, 1.0], [1.15, 84, 10, 0.95], [1.42, -76, -90, 1.1]]
	for b: Array in blasts:
		_later(b[0], func() -> void:
			explosion(center + Vector2(b[1], b[2]), b[3])
			Bus.sfx.emit("explosion", Iso.from(center)))
	_later(1.85, func() -> void:
		explosion(center + Vector2(0, -20), 2.1)
		_blast(center + Vector2(-40, -210), 300.0, 1.1)
		_blast(center + Vector2(45, -300), 230.0, 1.0)
		_debris(center + Vector2(0, -60), 22, 1.9, 0.6)
		_debris(center + Vector2(0, -220), 12, 1.6, 0.6)
		Bus.sfx.emit("collapse", Iso.from(center))
		shake.emit(0.0 if _calm else 1.0)
		for i in 22:
			var x := randf_range(-150, 150)
			var q := _new(SPRITE, _smoke_rect(), center + Vector2(x, randf_range(-230, 30)), randf_range(1.6, 2.6))
			q.vel = Vector2(x * 0.9, randf_range(-46, -8))
			q.drag = 1.3
			q.s0 = 90.0
			q.s1 = randf_range(180, 250)
			q.col = Color(0.60, 0.57, 0.54)
			q.a = 0.8
			q.fade_in = 0.08
			q.rot = randf() * TAU)
	_later(2.05, func() -> void:
		if on_collapse.is_valid():
			on_collapse.call()
		_burn_start(FIRE_ID, center + Vector2(0, 28), 230.0, 70.0, 9))
	_later(2.3, func() -> void: _dusk_goal = 1.0)
	var t := 2.7
	for i in 15:
		var c: Color = WORKS[i % WORKS.size()]
		var from := center + Vector2([-250, 160, -60, 280, -170, 40][i % 6] + randf_range(-30, 30), randf_range(10, 70))
		_later(t, func() -> void:
			firework(from, c, randf_range(0.95, 1.3))
			_later(0.6, func() -> void: Bus.sfx.emit("firework", Iso.from(from))))
		t += 0.16 if i % 4 == 1 else 0.33
	_later(5.9, func() -> void: _burn_stop(FIRE_ID))
	_later(6.9, func() -> void: _dusk_goal = 0.0)
	# The human hall goes up behind a curtain of dust.
	for i in 16:
		_later(6.4 + i * 0.15, func() -> void:
			var x := randf_range(-135, 135)
			var q := _new(SPRITE, _smoke_rect(), center + Vector2(x, randf_range(0, 50)), randf_range(1.2, 1.9))
			q.vel = Vector2(x * 0.25, randf_range(-55, -18))
			q.drag = 0.8
			q.s0 = 70.0
			q.s1 = randf_range(150, 200)
			q.col = Color(0.86, 0.84, 0.81)
			q.a = 0.72
			q.fade_in = 0.2
			q.rot = randf() * TAU
			if i % 3 == 0:
				Bus.sfx.emit("build", Iso.from(center)))
	_later(9.0, func() -> void:
		clear_area(center, 200.0)
		for i in 26:
			_rise(center + Vector2(randf_range(-120, 120), randf_range(-90, 30)), 20.0, GOLD)
		if on_done.is_valid():
			on_done.call())


func _later(delay: float, f: Callable) -> void:
	_queue.append({"t": _time + delay, "f": f})


## --- engine ---

func _new(kind: int, rect: Rect2, pos: Vector2, life: float) -> P:
	var p: P
	if _live.size() >= MAX_LIVE:
		p = _live[randi() % 40]                # recycle one of the old ones
	else:
		p = _free.pop_back() if not _free.is_empty() else P.new()
		_live.append(p)
	p.kind = kind
	p.rect = rect
	p.pos = pos
	p.vel = Vector2.ZERO
	p.grav = 0.0
	p.drag = 0.0
	p.t = 0.0
	p.life = life
	p.s0 = 10.0
	p.s1 = 10.0
	p.squash = 1.0
	p.rot = 0.0
	p.spin = 0.0
	p.col = Color.WHITE
	p.a = 1.0
	p.add = 0.0
	p.fade_in = 0.0
	p.floor_y = INF
	p.twinkle = 0.0
	return p


func _smoke_rect() -> Rect2:
	return Rect2(192 * (randi() % 4), 0, 192, 192)


func _update_view() -> void:
	_view = get_global_transform_with_canvas().affine_inverse() * get_viewport_rect()


func _process(delta: float) -> void:
	delta = minf(delta, 0.1)
	_time += delta
	if not _queue.is_empty():
		var due: Array[Dictionary] = []
		for i in range(_queue.size() - 1, -1, -1):
			if _queue[i].t <= _time:
				due.append(_queue[i])
				_queue.remove_at(i)
		due.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.t < b.t)
		for d in due:
			d.f.call()
	_fade_t -= delta
	if _fade_t <= 0.0 and not _decals.is_empty():
		_fade_t = 0.5
		if _time - _decals[0].t > SCORCH[0]:
			_decals = _decals.filter(func(d: Dictionary) -> bool: return _time - d.t < SCORCH[0] + SCORCH[1])
			_ground_dirty = true
	_dusk = move_toward(_dusk, _dusk_goal, delta * 0.9)
	if _live.is_empty() and _fires.is_empty() and _rings.is_empty() and _dusk == 0.0:
		if _ground_dirty:
			ground.queue_redraw()
			_ground_dirty = false
		if _was_live:
			queue_redraw()
			_was_live = false
		return
	_was_live = true
	_update_view()
	_step_fires(delta)
	var keep := 0
	for p in _live:
		p.t += delta
		if p.t >= p.life:
			_free.append(p)
			continue
		if p.kind != ROCKET:
			if p.drag > 0.0:
				p.vel *= 1.0 / (1.0 + p.drag * delta)
			p.vel.y += p.grav * delta
			p.pos += p.vel * delta
			p.rot += p.spin * delta
			if p.pos.y > p.floor_y and p.vel.y > 0.0:
				p.pos.y = p.floor_y
				if p.vel.y > 130.0:
					p.vel = Vector2(p.vel.x * 0.45, -p.vel.y * 0.28)
					p.spin *= 0.4
				else:
					p.vel = Vector2.ZERO
					p.grav = 0.0
					p.spin = 0.0
		_live[keep] = p
		keep += 1
	_live.resize(keep)
	if not _rings.is_empty():
		for r in _rings:
			r.t += delta
		_rings = _rings.filter(func(r: Dictionary) -> bool: return r.t < r.life)
		_ground_dirty = true
	if _ground_dirty or not _rings.is_empty():
		ground.queue_redraw()
		_ground_dirty = not _rings.is_empty()
	queue_redraw()



func _step_fires(delta: float) -> void:
	for i in range(_fires.size() - 1, -1, -1):
		var f := _fires[i]
		f.phase += delta * 17.0 * f.speed
		f.grow = move_toward(f.grow, 0.0 if f.dying else 1.0, delta * 1.4)
		if f.dying and f.grow <= 0.0:
			_fires.remove_at(i)
			continue
		f.smoke -= delta
		if f.smoke <= 0.0 and _live.size() < SMALL_CAP and _view.grow(150.0).has_point(f.pos):
			f.smoke = randf_range(0.42, 0.75) * (1.0 + _fires.size() / 30.0)
			_smoke(f.pos + Vector2(0, -f.size * 0.9), f.size * 0.75, 0.40 * f.grow, 2.4)
			if randf() < 0.5:
				_rise(f.pos + Vector2(0, -f.size * 0.6), f.size * 0.3, Color(1.0, 0.56, 0.18))


func _draw() -> void:
	if _dusk > 0.0:
		var d := Vector2(2600, 2000)
		draw_texture_rect_region(ATLAS, Rect2(_dusk_pos + Vector2(0, -180) - d * 0.5, d), R_DISC, Color(0.03, 0.05, 0.12, 0.66 * _dusk))
	for f in _fires:
		if not _view.grow(100.0).has_point(f.pos):
			continue
		var s := f.size * (0.35 + 0.65 * f.grow)
		var g := s * (3.0 + 0.25 * sin(f.phase * 0.7))
		draw_texture_rect_region(ATLAS, Rect2(f.pos - Vector2(g, g * 1.1) * 0.5 - Vector2(0, s * 0.4), Vector2(g, g)), R_DISC, Color(1.0, 0.46, 0.14, ADD + 0.17 * f.grow))
		var fr := int(f.phase) % 20
		draw_texture_rect_region(ATLAS, Rect2(f.pos - Vector2(s * 0.68, s * 1.24), Vector2(s * 1.36, s * 1.30)), Rect2(fr % 10 * 96, 192 + fr / 10 * 128, 96, 128), Color(1, 1, 1, f.grow))
	var area := _view.grow(130.0)
	for p in _live:
		if not area.has_point(p.pos):
			continue
		var k := p.t / p.life
		var s := lerpf(p.s0, p.s1, 1.0 - (1.0 - k) * (1.0 - k))
		var a := p.a
		if p.fade_in > 0.0 and k < p.fade_in:
			a *= k / p.fade_in
		if p.twinkle > 0.0 and k > 0.5:
			a *= 1.0 - p.twinkle * (0.5 + 0.5 * sin(p.t * 34.0 + p.rot * 9.0 + p.s0 + p.vel.x))
		match p.kind:
			SPRITE:
				a *= 1.0 - k * k
				var size := Vector2(s, s * p.squash)
				if p.rot != 0.0:
					draw_set_transform(p.pos, p.rot)
					draw_texture_rect_region(ATLAS, Rect2(size * -0.5, size), p.rect, Color(p.col, a + p.add))
					draw_set_transform(Vector2.ZERO)
				else:
					draw_texture_rect_region(ATLAS, Rect2(p.pos - size * 0.5, size), p.rect, Color(p.col, a + p.add))
			STREAK:
				var sp := p.vel.length()
				var l := s * clampf(0.9 + sp / 120.0, 0.9, 2.6)
				a *= 1.0 - k * k * k
				draw_set_transform(p.pos, p.vel.angle())
				# coloured body, then a hot core on top of it
				draw_texture_rect_region(ATLAS, Rect2(-l * 0.5, -s * 0.42, l, s * 0.84), p.rect, Color(p.col, a))
				draw_texture_rect_region(ATLAS, Rect2(-l * 0.32, -s * 0.24, l * 0.64, s * 0.48), p.rect, Color(p.col.lerp(Color.WHITE, 0.6), a * 0.9 + ADD))
				draw_set_transform(Vector2.ZERO)
			BLAST:
				var fr := mini(int(k * 18.0), 17)
				draw_set_transform(p.pos, p.rot * (1.0 + k * 0.15))
				draw_texture_rect_region(ATLAS, Rect2(-s * 0.5, -s * 0.5, s, s), Rect2(fr % 6 * 160, 448 + fr / 6 * 160, 160, 160), Color(1, 1, 1, 1))
				draw_set_transform(Vector2.ZERO)
			DEBRIS:
				var h := p.floor_y - p.pos.y
				a = 1.0 - smoothstep(0.75, 1.0, k)
				draw_texture_rect_region(ATLAS, Rect2(p.pos.x - s * 0.6 + h * 0.12, p.floor_y - s * 0.12, s * 1.2, s * 0.55), R_DISC, Color(0.05, 0.06, 0.09, 0.45 * a * clampf(1.0 - h / 260.0, 0.2, 1.0)))
				draw_set_transform(p.pos, p.rot)
				draw_texture_rect_region(ATLAS, Rect2(-s * 0.5, -s * 0.5, s, s), p.rect, Color(1, 1, 1, a))
				draw_set_transform(Vector2.ZERO)
			ROCKET:
				var e := 1.0 - (1.0 - k) * (1.0 - k)
				for j in 5:
					var q := p.pos + p.vel * maxf(e - j * 0.035, 0.0)
					var w := s * (1.0 - j * 0.16)
					draw_texture_rect_region(ATLAS, Rect2(q - Vector2(w, w) * 0.5, Vector2(w, w)), R_GLOW if j else R_STAR, Color(p.col, (1.0 - j * 0.18)))


func _draw_ground() -> void:
	for d in _decals:
		var s := Vector2(d.size, d.size * 0.6)
		var r := Rect2(d.pos - s * 0.5, s)
		if d.flip:
			r = Rect2(r.position + Vector2(s.x, 0), Vector2(-s.x, s.y))
		ground.draw_texture_rect_region(ATLAS, r, R_SCORCH, Color(1, 1, 1, d.a * clampf((SCORCH[0] + SCORCH[1] - _time + d.t) / SCORCH[1], 0.0, 1.0)))
	for r in _rings:
		var k: float = r.t / r.life
		var rad: float = r.r * (1.0 - pow(1.0 - k, 2.6)) / 0.88
		var c: Color = r.col
		var a := (1.0 - k * k)
		var box := Rect2(r.pos - Vector2(rad, rad * Iso.Y / Iso.X), Vector2(rad * 2.0, rad * 2.0 * Iso.Y / Iso.X))
		ground.draw_texture_rect_region(ATLAS, box, R_RING, Color(c.darkened(0.22), a * 0.7))
		ground.draw_texture_rect_region(ATLAS, box, R_RING, Color(c, a * 0.4 + ADD))
