class_name BldView
extends Sprite2D
## A building. It rises out of the ground by magic, in a cloud of gold sparks.

var b: Sim.Bld
var info: Dictionary
var dust: GoldDust
var _name := ""
var _tier := -1
var _prog := -1.0


func setup(bld: Sim.Bld) -> void:
	b = bld
	centered = false
	position = Iso.to(b.pos)
	sync()


func sync() -> void:
	var magic: bool = Game.battle.sim.busy(b) if Game.battle != null else false
	if magic and dust == null:
		dust = GoldDust.new()
		dust.scale = Vector2.ONE / scale
		dust.wide = Iso.half(b.kind) * 0.95
		dust.tall = minf(150.0, info.f.y if info.has("f") else 100.0)
		add_child(dust)
	if dust != null:
		dust.on = magic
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
		Sprites.put(self, info)
	rise(b.progress)


var _puff := randf()


## Chimneys of the cyborgs smoke all the time.
func _process(dt: float) -> void:
	if not info.has("smoke") or b.progress < 1.0:
		return
	_puff -= dt
	if _puff <= 0.0:
		_puff = randf_range(0.30, 0.55) / info.smoke.size()
		var s: Array = info.smoke[randi() % info.smoke.size()]
		Game.battle.fx.show_at("chimney", position + Vector2(s[0], s[1]), {"size": 34.0 if info.smoke.size() > 2 else 20.0})


func rise(p: float) -> void:
	if p >= 1.0:
		material = null
		return
	if material == null:
		var m := ShaderMaterial.new()
		m.shader = load("res://view/rise.gdshader")
		m.set_shader_parameter("half_w", Iso.half(b.kind) * 1.06)
		m.set_shader_parameter("zoom", scale)
		material = m
	(material as ShaderMaterial).set_shader_parameter("sunk", (1.0 - p) * (info.f.y * 0.92))
