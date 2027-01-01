class_name StoneBar
extends Control
## Full-width stone strip with a riveted iron lip on the side that faces the world.

var lip_bottom := true
var shade := 0.60


func _init(p_lip_bottom := true) -> void:
	lip_bottom = p_lip_bottom
	mouse_filter = Control.MOUSE_FILTER_STOP


func _draw() -> void:
	var ci := get_canvas_item()
	var b := StoneBox.new()
	b.fill = UiTheme.tex("stone")
	b.fill_tint = Color(shade, shade, shade)
	b.fill_offset = Vector2(90, 380)
	b._draw(ci, Rect2(Vector2(-2, -2), size + Vector2(4, 4)))
	var t := UiTheme.tex("lip")
	var h := 10.0
	var y := size.y - h if lip_bottom else 0.0
	var x := 0.0
	while x < size.x:
		var w := minf(128.0, size.x - x)
		draw_texture_rect_region(t, Rect2(x, y, w, h), Rect2(0, 0, t.get_width() * w / 128.0, t.get_height()))
		x += 128.0
	# soft shadow under the lip, on the stone and on the world
	for i in 5:
		var a := 0.30 * (1.0 - i / 5.0)
		if lip_bottom:
			draw_rect(Rect2(0, y - 1 - i, size.x, 1), Color(0, 0, 0, a))
			draw_rect(Rect2(0, size.y + i, size.x, 1), Color(0, 0, 0, a))
		else:
			draw_rect(Rect2(0, h + i, size.x, 1), Color(0, 0, 0, a))
			draw_rect(Rect2(0, -1 - i, size.x, 1), Color(0, 0, 0, a))
