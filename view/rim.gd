class_name Rim
extends Node2D
## What holds the land: a cliff along its edge and, around it, the country that fits the city. Snowy mountains for RIZHON, water and rocks for
## NEW AMSTERDAM, black stone with fire in it for BOMBOKLAT.

const WIDE := 3400.0             # so far it reaches past the land, in measures of the map
const KIND := {"rizhon": 0, "amsterdam": 1, "bomboklat": 2}
const TINT := [Color(0.40, 0.45, 0.53), Color(0.10, 0.20, 0.26), Color(0.15, 0.12, 0.11)]
var _rocks: Node2D
var _cells := {}
var _shown := {}
var names: Array = []


static func tint() -> Color:
	return TINT[KIND[Defs.TOWN]]


func setup(b: Node2D) -> void:
	var g := Sprite2D.new()
	g.centered = false
	g.texture = ImageTexture.create_from_image(Image.create(4, 4, false, Image.FORMAT_RGB8))
	g.position = -Vector2.ONE * WIDE
	g.scale = (Defs.MAP + Vector2.ONE * WIDE * 2.0) / 4.0
	var m := ShaderMaterial.new()
	m.shader = load("res://view/rim.gdshader")
	for k: String in ["snow", "dirt", "rock", "ice"]:
		m.set_shader_parameter(k, Sprites.pic("terrain/" + k))
	m.set_shader_parameter("land", Defs.MAP)
	m.set_shader_parameter("wide", WIDE)
	m.set_shader_parameter("kind", KIND[b.sim.town])
	g.material = m
	var flat := Node2D.new()
	flat.transform = Iso.T
	flat.add_child(g)
	add_child(flat)
	_rocks = Node2D.new()
	_rocks.y_sort_enabled = true
	add_child(_rocks)
	_fill(b.sim.town)


## Peaks in rows along all four sides. Those in front stand further off, so that they never cover the land.
func _fill(town: String) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	names = [["peak_a", "peak_b", "peak_c"], ["isle_a", "isle_b", "isle_c"], ["ash_a", "ash_b", "ash_c"]][KIND[town]]
	var step: float = [235.0, 620.0, 330.0][KIND[town]]
	for side in 4:                                # 0 top right, 1 top left, 2 bottom left, 3 bottom right
		var back := side < 2
		var long := Defs.MAP.x if side in [0, 2] else Defs.MAP.y
		for row in 4:
			var far := (70.0 + row * 330.0) if back else (470.0 + row * 360.0)
			if town == "amsterdam":
				far += 260.0
			var t := -far - 300.0
			while t < long + far + 300.0:
				t += step * rng.randf_range(0.75, 1.3) * (1.0 + row * 0.12)
				var off := far + rng.randf_range(-70, 90)
				var p: Vector2 = [Vector2(t, -off), Vector2(-off, t), Vector2(t, Defs.MAP.y + off), Vector2(Defs.MAP.x + off, t)][side]
				var size := rng.randf_range(0.8, 1.15) * (0.75 + 0.17 * row if back else 0.9 + 0.12 * row)
				if not back and (p.x < 0.0 or p.y < 0.0) or back and (p.x > Defs.MAP.x + 250.0 or p.y > Defs.MAP.y + 250.0):
					continue
				_put(names[rng.randi() % names.size()], Iso.to(p), size, rng.randf() < 0.5)


func _put(n: String, p: Vector2, size: float, flip: bool) -> void:
	var s := Sprite2D.new()
	Sprites.put(s, Sprites.building(n), size)
	s.position = p
	if flip:
		s.scale.x = -s.scale.x
	s.visible = false
	_rocks.add_child(s)
	var h := Vector2i((p / 800.0).floor())
	if not _cells.has(h):
		_cells[h] = []
	_cells[h].append(s)


## Only what is near the screen is switched on.
func look(view: Rect2) -> void:
	var v := view.grow(520.0)
	var a := Vector2i((v.position / 800.0).floor())
	var z := Vector2i((v.end / 800.0).floor())
	var want := {}
	for y in range(a.y, z.y + 1):
		for x in range(a.x, z.x + 1):
			var h := Vector2i(x, y)
			if _cells.has(h):
				want[h] = true
				if not _shown.has(h):
					for s: Sprite2D in _cells[h]:
						s.visible = true
	for h: Vector2i in _shown:
		if not want.has(h):
			for s: Sprite2D in _cells[h]:
				s.visible = false
	_shown = want
