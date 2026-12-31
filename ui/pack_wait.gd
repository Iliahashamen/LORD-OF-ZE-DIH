extends Control
## Shown only on the web, when a player reaches BOMBOKLAT before its second file has arrived.
var _next := 0.0
var _dots := 0.0
var _l: Label


func _ready() -> void:
	theme = UiTheme.get_theme()
	var bg := ColorRect.new()
	bg.color = Color(0.05, 0.06, 0.075)
	bg.set_anchors_preset(PRESET_FULL_RECT)
	add_child(bg)
	var box := VBoxContainer.new()
	box.set_anchors_and_offsets_preset(PRESET_CENTER)
	box.grow_horizontal = GROW_DIRECTION_BOTH
	box.grow_vertical = GROW_DIRECTION_BOTH
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", 18)
	add_child(box)
	box.add_child(UiTheme.image(UiTheme.unit_tex("ilam"), 220))
	_l = Label.new()
	_l.add_theme_font_size_override("font_size", 26)
	_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_l)
	box.add_child(UiTheme.button("back", Game.to_menu))


func _process(dt: float) -> void:
	_dots += dt
	_l.text = UiTheme.t("pack_wait") + ".".repeat(1 + int(_dots * 2.0) % 3)
	_next -= dt
	if _next <= 0.0:
		_next = 0.5
		if Game.pack_ready():
			set_process(false)
			Game.start_battle()
