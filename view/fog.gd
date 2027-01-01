class_name FogLayer
extends Sprite2D
## Lays the dark map of the simulation over the field.

var sim: Sim
var _was: ImageTexture
var _now: ImageTexture
var _t := 1.0
var _wait := 0.0


func setup(s: Sim) -> void:
	sim = s
	centered = false
	texture = ImageTexture.create_from_image(Image.create(4, 4, false, Image.FORMAT_RGB8))
	var land := Vector2(sim.fog_w, sim.fog_h) * Defs.FOG
	position = -Vector2.ONE * Rim.WIDE
	scale = (land + Vector2.ONE * Rim.WIDE * 2.0) / 4.0           # the dark reaches out over the frame of the land
	_now = ImageTexture.create_from_image(picture(sim))
	_was = ImageTexture.create_from_image(picture(sim))
	var m := ShaderMaterial.new()
	m.shader = load("res://view/fog.gdshader")
	m.set_shader_parameter("cloud", Sprites.pic("terrain/snow"))
	m.set_shader_parameter("cells", Vector2(sim.fog_w, sim.fog_h))
	m.set_shader_parameter("map_size", land)
	m.set_shader_parameter("land", Defs.MAP)
	m.set_shader_parameter("wide", Rim.WIDE)
	m.set_shader_parameter("was", _was)
	m.set_shader_parameter("now", _now)
	material = m


## One dot per square: red seen, green in sight.
static func picture(s: Sim) -> Image:
	var a := PackedByteArray()
	a.resize(s.seen.size() * 2)
	for i in s.seen.size():
		if s.seen[i] > 0:
			a[i * 2] = 255
			a[i * 2 + 1] = s.vis[i]
	return Image.create_from_data(s.fog_w, s.fog_h, false, Image.FORMAT_RG8, a)


func _process(dt: float) -> void:
	_t = minf(1.0, _t + dt / 0.45)
	_wait -= dt
	if _wait <= 0.0:
		_wait = 0.5
		_t = 0.0
		var old := _was                  # two pictures take turns, nothing new in the graphics memory
		_was = _now
		_now = old
		_now.update(picture(sim))
		material.set_shader_parameter("was", _was)
		material.set_shader_parameter("now", _now)
	material.set_shader_parameter("mix_t", _t)
