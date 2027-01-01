class_name WorkerView
extends Node2D
## The people (or orcs, or goblins) who keep a resource building busy. Only for the eye: the building earns by itself.
## When soldiers of the other side come near or strike the house, they run inside and hide; when it is quiet again they come out.
## wood: chops at a log.  stone: climbs out of the shaft, breaks rock, goes down again.  food: walks the field.  gold: a yellow flash from the door.

const R := 0.5                       # men at work are seen from the same height as soldiers
const LOOK := {
	"human": {"wood": "lumberjack", "stone": "digger", "food": "farmer"},
	"orc": {"wood": "orc", "stone": "orc", "food": "orc"},
	"goblin": {"wood": "g_worker", "stone": "g_worker", "food": "g_worker"},
}
var b: Sim.Bld
var res := ""
var folk := "human"
var _man: Sprite2D
var _sheet: Dictionary
var _t := 0.0
var _phase := 0
var _from := Vector2.ZERO
var _to := Vector2.ZERO
var _len := 1.0
var _hit := -1
var _hp := -1.0
var _scare := 0.0                    # s until he dares to come out
var _look := 0.0
var _hide := 0                       # 0 at work, 1 runs to the door, 2 inside, 3 comes back
var _run := 0.0
var _rng := RandomNumberGenerator.new()


func setup(bld: Sim.Bld) -> void:
	b = bld
	res = Defs.BUILDINGS[b.kind].works
	folk = "human" if b.team == 0 else str(Defs.TOWNS[Defs.TOWN].get("folk", "orc"))
	_rng.seed = b.id
	position = Iso.to(b.pos) + spot()
	_t = _rng.randf() * 3.0
	if res == "gold":
		_t = _rng.randf_range(4.0, 12.0)
		return
	_sheet = Sprites.unit(LOOK[folk][res])
	_man = Sprite2D.new()
	_man.texture = _sheet.tex
	_man.centered = false
	_man.region_enabled = true
	_man.scale = Vector2.ONE / _sheet.res * (0.9 if folk == "goblin" else 1.0)
	add_child(_man)
	queue_redraw()


## Where the work is done, seen from the middle of the building: before its left front, where the door is.
func spot() -> Vector2:
	var h := Iso.half(b.kind)
	match res:
		"wood": return Vector2(-h * 0.5 - 66.0, h * 0.36 + 16.0)
		"stone": return Vector2(-h * 0.5 - 34.0, h * 0.36 + 30.0)
		"gold": return Vector2(-h * 0.5, h * 0.36)
	return Vector2(-h * 0.25, h * 0.55 + 14.0)


func _draw() -> void:
	if res == "stone":                       # the shaft with its wooden frame
		draw_set_transform(Vector2(0, 0), 0.0, Vector2(1.0, 0.55))
		draw_circle(Vector2.ZERO, 23.0, Color(0.20, 0.16, 0.12))
		draw_circle(Vector2.ZERO, 19.0, Color(0.03, 0.03, 0.04))
		draw_set_transform(Vector2.ZERO)
		for q: Array in [[Vector2(-23, 3), Vector2(-23, -30)], [Vector2(23, 3), Vector2(23, -30)], [Vector2(-28, -30), Vector2(28, -30)]]:
			draw_line(q[0], q[1], Color(0.16, 0.11, 0.07), 6.0, true)
			draw_line(q[0] + Vector2(-0.6, -0.6), q[1] + Vector2(-0.6, -0.6), Color(0.45, 0.32, 0.20), 3.4, true)
	elif res == "wood":                      # the log on two blocks
		var p := Vector2(24, 3)
		draw_line(p + Vector2(-2, 5), p + Vector2(34, 5), Color(0, 0, 0, 0.25), 9.0, true)
		draw_line(p, p + Vector2(32, -4), Color(0.25, 0.17, 0.11), 11.0, true)
		draw_line(p + Vector2(0, -1.5), p + Vector2(32, -5.5), Color(0.48, 0.34, 0.22), 6.5, true)
		draw_circle(p, 5.2, Color(0.72, 0.56, 0.38))
		draw_circle(p, 2.6, Color(0.58, 0.42, 0.27))


func _process(dt: float) -> void:
	if not is_visible_in_tree():
		return
	if b.progress < 1.0:
		if _man != null:
			_man.visible = false
		return
	if _man != null and _alarm(dt):
		return
	_t += dt if res != "gold" else -dt
	match res:
		"gold":
			if _t <= 0.0:
				_t = _rng.randf_range(10.0, 20.0)
				Game.battle.fx.show_at("goldflash", position + Vector2(0, -22), {"green": folk == "goblin"})
		"wood": _chop()
		"stone": _dig()
		"food": _tend()


## The door is in the middle of the left front.
func _door() -> Vector2:
	return Vector2(-0.5, 0.36) * Iso.half(b.kind) - spot()


## Danger: true while he is not at work.
func _alarm(dt: float) -> bool:
	_look -= dt
	if _hp < 0.0:
		_hp = b.hp
	if _look <= 0.0:
		_look = 0.25
		if b.hp < _hp - 0.01 or Game.battle != null and Game.battle.sim._count_near(1 - b.team, b.pos, 270.0) > 0:
			_scare = 3.5
		_hp = b.hp
	_scare -= dt
	if _scare > 0.0 and _hide in [0, 3]:
		_hide = 1
		_from = _man.position
		_run = 0.0
		if not _man.visible:                  # down in the shaft he is safe already
			_hide = 2
	elif _scare <= 0.0 and _hide == 2:
		_hide = 3
		_run = 0.0
	if _hide == 0:
		return false
	_man.visible = _hide != 2
	if _hide == 2:
		return true
	var a := _from if _hide == 1 else _door()
	var z := _door() if _hide == 1 else _home()
	var len := maxf(0.25, a.distance_to(z) / 95.0)
	_run += dt
	var k := clampf(_run / len, 0.0, 1.0)
	_man.position = a.lerp(z, k)
	_man.modulate.a = clampf((1.0 - k if _hide == 1 else k) * 5.0, 0.0, 1.0)
	_show("walk", posmod(int(round((z - a).angle() / (PI / 4.0))), 8), _run * 1.7)
	if k >= 1.0:
		_man.modulate.a = 1.0
		_man.visible = _hide == 3
		_hide = 2 if _hide == 1 else 0
		if _hide == 0:                        # back at work, from the start of the round
			_t = 6.6 if res == "stone" else 0.0
			_phase = 0
			_len = 5.0
	return true


## Where he goes on working.
func _home() -> Vector2:
	return Vector2(46, 26) if res == "stone" else Vector2.ZERO


func _show(anim: String, dir: int, t: float, up := 1.0) -> int:
	_man.visible = true
	var a: Dictionary = _sheet.anims.get(anim, _sheet.anims.get("attack"))
	var f := int(t * float(a.fps))
	f = f % int(a.n)
	var at: Array = _sheet.at.get((int(a.row) + dir) * 64 + f, UnitView.NONE)
	var r: Rect2 = at[0]
	if up < 1.0:                             # only what already stands above the ground
		r.size.y *= up
		_man.offset = at[1] + Vector2(0, at[0].size.y * (1.0 - up))
	else:
		_man.offset = at[1]
	_man.region_rect = r
	return f


func _chop() -> void:
	var a: Dictionary = _sheet.anims.get("work", _sheet.anims.get("attack"))
	var round_t: float = float(a.n) / float(a.fps)
	var k := fposmod(_t, round_t * 5.0 + 1.6)
	if k > round_t * 5.0:
		_show("idle", 0, _t)
		return
	var f := _show("work", 0, k)
	if f == int(a.n * 0.62) and _hit != int(k / round_t):
		_hit = int(k / round_t)
		Game.battle.fx.show_at("chips", position + Vector2(30, -6), {"col": Color(0.78, 0.60, 0.40)})


func _dig() -> void:
	const OUT := Vector2(46, 26)
	var k := fposmod(_t, 17.0)
	if k < 4.0:
		_man.visible = false
	elif k < 5.4:                             # up the ladder
		_man.position = Vector2(0, 4)
		_show("walk", 2, _t, clampf((k - 4.0) / 1.4, 0.05, 1.0))
	elif k < 6.6:
		_man.position = Vector2(0, 4).lerp(OUT, (k - 5.4) / 1.2)
		_show("walk", 1, _t)
	elif k < 14.2:
		_man.position = OUT
		var a: Dictionary = _sheet.anims.get("work", _sheet.anims.get("attack"))
		var f := _show("work", 0, k - 6.6)
		var n := int((k - 6.6) * float(a.fps) / float(a.n))
		if f == int(a.n * 0.62) and _hit != n:
			_hit = n
			if folk == "goblin":
				Game.battle.fx.show_at("pop", position + OUT + Vector2(34, -4), {})
			else:
				Game.battle.fx.show_at("chips", position + OUT + Vector2(28, -4), {"col": Color(0.66, 0.68, 0.72)})
	elif k < 15.4:
		_man.position = OUT.lerp(Vector2(0, 4), (k - 14.2) / 1.2)
		_show("walk", 5, _t)
	else:
		_man.position = Vector2(0, 4)
		_show("walk", 2, _t, clampf(1.0 - (k - 15.4) / 1.4, 0.05, 1.0))


func _tend() -> void:
	if _phase == 0 and _t > _len:              # done here: to the next row
		_phase = 1
		_t = 0.0
		_from = _man.position
		_to = Vector2(_rng.randf_range(-70, 78), _rng.randf_range(-6, 26))
		_len = maxf(0.4, _from.distance_to(_to) / 34.0)
	elif _phase == 1 and _t > _len:
		_phase = 0
		_t = 0.0
		_len = _rng.randf_range(4.0, 7.0)
	if _phase == 1:
		_man.position = _from.lerp(_to, clampf(_t / _len, 0.0, 1.0))
		_show("walk", posmod(int(round((_to - _from).angle() / (PI / 4.0))), 8), _t)
	else:
		_show("work", 2, _t)
