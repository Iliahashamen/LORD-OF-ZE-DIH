class_name UnitView
extends Sprite2D
## One soldier on the field. Reads its simulation unit and never writes to it.

var u: Sim.Unit
var sheet: Dictionary
var _key := -1
var _engine := false
var _base := 1.0
var _corner := Vector2.ZERO
const NONE := [Rect2(0, 0, 1, 1), Vector2.ZERO]


func setup(unit: Sim.Unit) -> void:
	u = unit
	sheet = Sprites.unit(Defs.UNITS[u.kind].sprite)
	texture = sheet.tex
	centered = false
	region_enabled = true
	_base = Defs.UNITS[u.kind].get("scale", 1.0) / sheet.res
	scale = Vector2.ONE * _base
	modulate = Color.WHITE
	rotation = 0.0
	_key = -1
	_engine = Sim.d_engine(u.kind)
	show()


func sync(alpha: float, extra: float) -> void:
	var p := u.prev.lerp(u.pos, alpha) if u.alive else u.pos
	var z := 0.0
	if u.air > 0.0 and u.alive:
		var k := 1.0 - u.air / u.air0
		z = sin(k * PI) * 34.0
		rotation = sin(k * PI) * (0.7 if u.kick.x > 0.0 else -0.7)
	elif rotation != 0.0:
		rotation = 0.0
	position = Iso.to(p)
	var a: Dictionary = sheet.anims.get(u.anim, sheet.anims.idle)
	var n: int = a.n
	var t := u.anim_t + extra
	var f := int(t * float(a.fps) + (0 if u.anim != "walk" else u.id % 8))
	f = f % n if a.loop else mini(f, n - 1)
	var key := (int(a.row) + (u.dir + 1) % 8) * 64 + f
	if key != _key:
		_key = key
		var at: Array = sheet.at.get(key, NONE)
		region_rect = at[0]
		_corner = at[1]
	if n == 1 and u.alive and not _engine and not Game.settings.reduced_motion:      # only one picture of him standing: he breathes, each at his own pace
		scale.y = _base * (1.0 + 0.016 * sin(t * (2.0 + 0.5 * fposmod(u.id * 0.37, 1.0)) + u.id))
	elif scale.y != _base:
		scale.y = _base
	offset = _corner - Vector2(0, z / _base)
	if not u.alive:
		modulate.a = clampf((12.0 - u.anim_t) * 0.6, 0.0, 1.0)
