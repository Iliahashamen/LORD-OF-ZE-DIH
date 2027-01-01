extends Control
## The way into a battle: waits for the second file on the web, then opens the pictures one by one, so that nothing stutters later.
var _l: Label
var _bar: ColorRect
var _todo: Array = []
var _all := 1
var _open := false


func _ready() -> void:
	theme = UiTheme.get_theme()
	var bg := TextureRect.new()
	bg.texture = load("res://assets/ui/menu_mountains.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.modulate = Color(0.42, 0.44, 0.50)
	bg.set_anchors_preset(PRESET_FULL_RECT)
	add_child(bg)
	var box := VBoxContainer.new()
	box.set_anchors_and_offsets_preset(PRESET_CENTER)
	box.grow_horizontal = GROW_DIRECTION_BOTH
	box.grow_vertical = GROW_DIRECTION_BOTH
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", 16)
	add_child(box)
	var name_l := Label.new()
	name_l.text = IslandMap.NAMES[Game.town]
	name_l.add_theme_font_override("font", UiTheme.font_display())
	name_l.add_theme_font_size_override("font_size", 54)
	name_l.add_theme_color_override("font_color", UiTheme.GOLD_HI)
	name_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(name_l)
	var rail := ColorRect.new()
	rail.color = Color(0.02, 0.02, 0.03, 0.8)
	rail.custom_minimum_size = Vector2(340, 8)
	rail.size_flags_horizontal = SIZE_SHRINK_CENTER
	box.add_child(rail)
	_bar = ColorRect.new()
	_bar.color = UiTheme.GOLD
	_bar.size = Vector2(0, 8)
	rail.add_child(_bar)
	_l = Label.new()
	_l.add_theme_font_size_override("font_size", 20)
	_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_l)
	Sprites.small = 0.6 if OS.has_feature("web_android") or OS.has_feature("web_ios") or OS.has_feature("mobile") else 1.0


func _process(_dt: float) -> void:
	if not _open:
		_l.text = UiTheme.t("pack_wait")
		var pct := FileAccess.get_file_as_string("/battle.pct") if FileAccess.file_exists("/battle.pct") else "0"
		_bar.size.x = 170.0 * clampf(float(pct) / 100.0, 0.0, 1.0)
		if not Game.pack_ready():
			return
		_open = true
		_todo = Sprites.wanted(Game.town)
		Sprites.forget(_todo)
		_all = _todo.size()
		_l.text = UiTheme.t("pack_open")
		return
	var until := Time.get_ticks_msec() + 60
	while not _todo.is_empty() and Time.get_ticks_msec() < until:
		Sprites.pic(_todo.pop_front())
	_bar.size.x = 340.0 * (0.5 + 0.5 * (1.0 - float(_todo.size()) / _all))
	if _todo.is_empty():
		set_process(false)
		Game.goto("res://intro/intro.tscn" if Game.tale == "road" else "res://view/battle.tscn")
