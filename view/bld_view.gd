class_name BldView
extends Sprite2D
## A building. While under construction it rises out of the ground behind a scaffold.

var b: Sim.Bld
var info: Dictionary
var scaffold: Sprite2D
var _name := ""
var _tier := -1
var _prog := -1.0


func setup(bld: Sim.Bld) -> void:
	b = bld
	centered = false
	region_enabled = true
	position = b.pos
	sync()


func sync() -> void:
	if b.tier == _tier and b.progress == _prog:
		return
	_tier = b.tier
	_prog = b.progress
	var n: String = Defs.sprite_of(b.kind)
	if b.tier > 0 and Sprites.has_building("%s_%d" % [n, b.tier + 1]):
		n = "%s_%d" % [n, b.tier + 1]
	if n != _name:
		_name = n
		info = Sprites.building(n)
		texture = info.tex
		offset = -info.f
		region_rect = Rect2(Vector2.ZERO, info.tex.get_size())
	rise(b.progress)
	if b.progress < 1.0 and scaffold == null:
		scaffold = Sprite2D.new()
		var s := Sprites.building("scaffold")
		scaffold.texture = s.tex
		scaffold.centered = false
		scaffold.offset = -s.f
		scaffold.scale = Vector2.ONE * (Defs.BUILDINGS[b.kind].w / 110.0)
		add_child(scaffold)
	elif b.progress >= 1.0 and scaffold != null:
		scaffold.queue_free()
		scaffold = null
	if b.kind == "market":
		self_modulate = Color(1.18, 1.18, 1.2)


var _puff := randf()


## Chimneys of the cyborgs smoke all the time.
func _process(dt: float) -> void:
	if not info.has("smoke") or b.progress < 1.0:
		return
	_puff -= dt
	if _puff <= 0.0:
		_puff = randf_range(0.30, 0.55) / info.smoke.size()
		var s: Array = info.smoke[randi() % info.smoke.size()]
		Bus.fx.emit("chimney", position + Vector2(s[0], s[1]), {"size": 34.0 if info.smoke.size() > 2 else 20.0})


func rise(p: float) -> void:
	var sz: Vector2 = info.tex.get_size()
	if p >= 1.0:
		if region_rect.size.y != sz.y:
			region_rect = Rect2(Vector2.ZERO, sz)
			offset = -info.f
		return
	var h: float = sz.y * (0.16 + 0.84 * p)
	region_rect = Rect2(0, 0, sz.x, h)
	offset = Vector2(-info.f.x, sz.y - h - info.f.y)
