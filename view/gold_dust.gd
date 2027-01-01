class_name GoldDust
extends Node2D
## The blessing of ILLYOS at work: gold sparks that circle a building and rise, as long as it grows, is upgraded or repaired.

const N := 34
static var _glow: Texture2D
var wide := 60.0                 # half the building
var tall := 120.0
var on := false
var _t := 0.0
var _a := 0.0


func _init() -> void:
	if _glow == null:
		var g := GradientTexture2D.new()
		g.width = 64
		g.height = 64
		g.fill = GradientTexture2D.FILL_RADIAL
		g.fill_from = Vector2(0.5, 0.5)
		g.fill_to = Vector2(1.0, 0.5)
		g.gradient = Gradient.new()
		g.gradient.offsets = PackedFloat32Array([0.0, 0.18, 0.45, 1.0])
		g.gradient.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.80), Color(1, 1, 1, 0.24), Color(1, 1, 1, 0)])
		_glow = g


func _process(dt: float) -> void:
	_a = move_toward(_a, 1.0 if on else 0.0, dt * 2.0)
	visible = _a > 0.0
	if visible:
		_t += dt
		queue_redraw()


func _draw() -> void:
	var calm: bool = Game.settings.reduced_motion
	draw_texture_rect(_glow, Rect2(-wide * 1.7, -wide * 1.15, wide * 3.4, wide * 2.3), false, Color(1.0, 0.66, 0.12, 0.55 * _a * (1.0 if calm else 0.85 + 0.15 * sin(_t * 3.0))))
	for i in N:
		var s := fposmod(sin(i * 12.9898) * 43758.5453, 1.0)
		var q := fposmod(i * 0.618034, 1.0)
		var k := q if calm else fposmod(_t * (0.16 + 0.12 * s) + q, 1.0)         # its way from the ground to above the roof
		var ang := TAU * s + (0.0 if calm else _t * (0.9 + 0.7 * q)) + k * 2.5
		var r := wide * (1.12 - 0.35 * k + 0.12 * s)
		var back := sin(ang) < 0.0
		var p := Vector2(cos(ang) * r, sin(ang) * r * 0.62 - k * tall)
		var f := minf(1.0, k * 6.0) * minf(1.0, (1.0 - k) * 3.0) * _a * (0.35 if back else 1.0)
		var z := (9.0 + 9.0 * s) * (0.75 + 0.25 * sin(_t * 7.0 + i * 2.0))
		draw_texture_rect(_glow, Rect2(p - Vector2(z, z), Vector2(z, z) * 2.0), false, Color(1.0, 0.70, 0.10, f))
		draw_circle(p, z * 0.24, Color(1.0, 0.93, 0.55, f), true, -1.0, true)
