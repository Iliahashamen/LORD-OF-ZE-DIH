class_name Gauge
extends Control
## Carved bar with an icon and an optional centred caption (health, hold timer, gate and boss bars).

var value := 1.0
var color := UiTheme.GOOD
var icon: Texture2D
var label: FitLabel


func _init(h := 14.0, font := 0, p_icon: Texture2D = null) -> void:
	custom_minimum_size = Vector2(40, h)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon = p_icon
	if font > 0:
		label = UiTheme.label("", font, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_CENTER)
		label.add_theme_constant_override("outline_size", 6)
		add_child(label)
		resized.connect(_fit)
		ready.connect(_fit)


func _fit() -> void:
	label.position = Vector2(size.y, -3)
	label.size = Vector2(size.x - size.y * 2.0, size.y + 7)


func put(v: float, c: Color) -> void:
	if absf(v - value) > 0.002 or c != color:
		value = v
		color = c
		queue_redraw()


func _draw() -> void:
	var ci := get_canvas_item()
	StoneBox.nine(ci, UiTheme.tex("slot"), Rect2(Vector2.ZERO, size), 16.0, 0.5, Color.WHITE)
	var r := Rect2(3, 3, (size.x - 6) * clampf(value, 0.0, 1.0), size.y - 6)
	if r.size.x > 0.5:
		draw_texture_rect(UiTheme.tex("bar"), r, false, color)
	if size.y >= 18.0:
		StoneBox.nine(ci, UiTheme.tex("frame_card"), Rect2(Vector2.ZERO, size).grow(2.0), 14.0, 0.4, Color.WHITE)
	if icon != null:
		var s := size.y + 14.0
		draw_texture_rect(icon, Rect2(-s * 0.5, (size.y - s) * 0.5, s, s), false)
