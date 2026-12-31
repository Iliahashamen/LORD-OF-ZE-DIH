class_name UnitView
extends Sprite2D
## One soldier on the field. Reads its simulation unit and never writes to it.

var u: Sim.Unit
var sheet: Dictionary
var _key := -1
var _base := 1.0


func setup(unit: Sim.Unit) -> void:
	u = unit
	sheet = Sprites.unit(Defs.UNITS[u.kind].sprite)
	texture = sheet.tex
	centered = false
	region_enabled = true
	_base = Defs.UNITS[u.kind].get("scale", 1.0) / sheet.res
	offset = -sheet.foot
	scale = Vector2.ONE * _base
	modulate = Color.WHITE
	rotation = 0.0
	_key = -1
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
	position = p
	offset = -sheet.foot - Vector2(0, z / _base)
	var a: Dictionary = sheet.anims.get(u.anim, sheet.anims.idle)
	var n: int = a.n
	var t := u.anim_t + extra
	var f := int(t * float(a.fps) + (0 if u.anim != "walk" else u.id % 8))
	f = f % n if a.loop else mini(f, n - 1)
	var key := (int(a.row) + u.dir) * 64 + f
	if key != _key:
		_key = key
		region_rect = Rect2(Vector2(f, int(a.row) + u.dir) * sheet.cell, sheet.cell)
	if not u.alive:
		modulate.a = clampf((12.0 - u.anim_t) * 0.6, 0.0, 1.0)
