class_name TreeCell
extends Button
## One node of the leveling tree. state: 0 locked, 1 available, 2 learned.

var node := ""
var state := -1
var _im: TextureRect
var _name: FitLabel
var _d: TextBlock
var _st: FitLabel
var _glow: Panel


func _init(p_node: String) -> void:
	node = p_node
	custom_minimum_size = Vector2(120, 96)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_im = UiTheme.image(UiTheme.icon(UiTheme.NODE_ICON.get(node, "star")), 50)
	add_child(_im)
	_name = UiTheme.label("t_" + node, 18, UiTheme.GOLD)
	_name.add_theme_font_override("font", UiTheme.font_display())
	add_child(_name)
	_d = UiTheme.para("t_%s_d" % node, 14, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
	_d.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	_d.add_theme_constant_override("line_spacing", -2)
	add_child(_d)
	_st = UiTheme.label("", 13, UiTheme.MUTED)
	add_child(_st)
	_glow = Panel.new()
	_glow.add_theme_stylebox_override("panel", UiTheme.glow_box(Color(1, 1, 1, 0.8), 5.0))
	_glow.set_anchors_preset(Control.PRESET_FULL_RECT)
	_glow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_glow)
	resized.connect(func() -> void:
		Hud._put(_im, Rect2(10, (size.y - 50) * 0.5, 50, 50))
		var w := size.x - 80.0
		Hud._put(_name, Rect2(68, 6, w, 23))
		Hud._put(_d, Rect2(68, 29, w, 40))
		Hud._put(_st, Rect2(68, 72, w, 17)))


func put(s: int, block: String) -> void:
	_st.say("tree_known" if s == 2 else ("tree_learn" if s == 1 else block))
	if s == state:
		return
	state = s
	_glow.visible = s == 1
	_im.modulate = Color.WHITE if s > 0 else Color(0.45, 0.46, 0.50)
	_d.modulate = Color.WHITE if s > 0 else Color(0.72, 0.72, 0.74)
	_st.add_theme_color_override("font_color", [UiTheme.WARN, UiTheme.GOLD_HI, UiTheme.GOOD][s])
	add_theme_stylebox_override("normal", UiTheme.btn_box(["btn_off", "btn", "btn_gold"][s]))
