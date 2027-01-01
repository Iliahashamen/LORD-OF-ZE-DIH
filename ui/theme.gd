class_name UiTheme
extends RefCounted
## Shared look: colours, fonts, stone and iron style boxes, icons, portraits and small builders.

const GOLD := Color(0.93, 0.76, 0.42)
const GOLD_HI := Color(1.0, 0.90, 0.62)
const GOLD_DIM := Color(0.62, 0.53, 0.36)
const TEXT := Color(0.90, 0.88, 0.82)
const MUTED := Color(0.66, 0.67, 0.67)
const GOOD := Color(0.62, 0.82, 0.45)
const BAD := Color(0.93, 0.42, 0.33)
const WARN := Color(0.96, 0.68, 0.30)
const BLUE := Color(0.42, 0.63, 0.90)
const OUTLINE := Color(0.03, 0.03, 0.03, 0.92)
const FACES := "res://assets/ui/portraits/%s.png"
const ICONS := "res://assets/ui/icons/"
const UNIT_ICON := {
	"dyson": "crown", "v_archer": "bow", "v_tank": "hold", "v_sword": "sword", "v_spear": "sword",
	"v_axe": "axe", "v_healer": "cross", "v_farmer": "b_farm", "v_lumber": "axe", "v_miner": "b_quarry",
	"footmen": "sword", "archers": "bow", "pikemen": "hold", "knights": "knight", "catapult": "catapult", "zazi": "skull", "john": "skull",
}
const NODE_ICON := {
	"cmd1": "horn", "cmd2": "camp", "cmd3": "roar", "war1": "heart", "war2": "sword", "war3": "crown",
	"rul1": "taxes", "rul2": "cheap", "rul3": "hourglass",
}
const GEAR_ICON := {"blades": "sword", "mail": "mail", "orc_cleaver": "axe", "orc_hide": "hide", "goblin_stew": "deploy", "goblin_powder": "catapult"}

static var _cache: Dictionary = {}
static var _theme: Theme


static func font_display() -> Font: return _res("res://assets/fonts/display.ttf") as Font
static func font_text() -> Font: return _res("res://assets/fonts/text.ttf") as Font
static func font_bold() -> Font: return _res("res://assets/fonts/text_bold.ttf") as Font
static func tex(name: String) -> Texture2D: return _res("res://assets/ui/%s.png" % name) as Texture2D


static func icon(name: String) -> Texture2D:
	var t := _res(ICONS + name + ".png") as Texture2D
	return t if t != null else _res(ICONS + "star_empty.png") as Texture2D


## Portrait cropped to the wanted width/height ratio, head first, or a drawn icon when there is no portrait.
static func unit_tex(kind: String, aspect := 1.0) -> Texture2D:
	var d: Dictionary = Defs.UNITS.get(kind, {})
	var t := _res(FACES % d.get("sprite", kind)) as Texture2D
	if t != null:
		var key := "face:%s:%.2f" % [kind, aspect]
		if not _cache.has(key):
			var a := AtlasTexture.new()
			var w := minf(t.get_width(), t.get_height() * aspect)
			var h := minf(t.get_height(), w / aspect)
			a.atlas = t
			a.region = Rect2((t.get_width() - w) * 0.5, 0.0, w, h)
			_cache[key] = a
		return _cache[key]
	return icon(UNIT_ICON.get(kind, "helm" if d.get("team", 0) == 0 else "skull"))


## Sign of a place off the road.
static func place_icon(o: Dictionary) -> Texture2D:
	match str(o.kind):
		"rich": return icon("res_" + str(o.res))
		"chest": return icon("chest")
		"relic": return icon("star")
		"lost": return icon("army")
		"tower": return icon("b_tower")
	return icon("skull")


static func has_portrait(kind: String) -> bool:
	return _res(FACES % Defs.UNITS.get(kind, {}).get("sprite", kind)) != null


static func _res(path: String) -> Resource:
	if not _cache.has(path):
		_cache[path] = load(path) if ResourceLoader.exists(path) else null
	return _cache[path]


static func sfx(name: String) -> void:
	Bus.sfx.emit(name, Vector2.INF)


## Translate with arguments. Arguments starting with "@" are keys too.
static func t(key: String, args: Array = []) -> String:
	var s := String(TranslationServer.translate(key))
	if Defs.TOWN != "rizhon" and Game.battle != null:          # some lines name the town or its boss
		var own := key + "_" + Defs.TOWN
		var q := String(TranslationServer.translate(own))
		if q != own:
			s = q
	if args.is_empty() or s.count("%s") != args.size():
		return s
	var a: Array = []
	for v: Variant in args:
		var q := str(v)
		a.append(String(TranslationServer.translate(q.substr(1))) if q.begins_with("@") else q)
	return s % a


static func clock(sec: float) -> String:
	var s := int(ceil(maxf(sec, 0.0)))
	return "%d:%02d" % [s / 60, s % 60]


## Income is counted per ten seconds; people think in seconds.
static func per_s(per10: float) -> String:
	var s := "%.1f" % (per10 / 10.0)
	return s.trim_suffix(".0")


static func short_num(v: float) -> String:
	return "%d" % int(v) if v < 10000.0 else "%.1fk" % (v / 1000.0)


## How many interface units fit one CSS pixel. Small screens get a larger interface.
static func scale_for(vp: Viewport, max_scale: float) -> float:
	var win := Vector2(DisplayServer.window_get_size())
	var size := vp.get_visible_rect().size
	if win.x < 1.0 or size.y < 1.0:
		return 1.0
	var dpr := maxf(DisplayServer.screen_get_scale() / Smooth.factor(), 1.0) * Smooth.factor() if OS.has_feature("web") else 1.0
	var stretch := win.y / size.y
	var s := clampf(dpr / stretch, 1.0, max_scale)
	# Glyphs are rasterised for the window stretch only; an enlarged interface needs sharper ones.
	var over := stretch * s if s > 1.01 else 0.0
	for f: Font in [font_display(), font_text(), font_bold()]:
		if f is FontFile and absf((f as FontFile).oversampling - over) > 0.01:
			(f as FontFile).oversampling = over
	return s


# --- style boxes ---
static func panel_box(pad := 20.0, shade := 0.62) -> StoneBox:
	return StoneBox.make(tex("frame_panel"), 46.0, pad, tex("stone"), Color(shade, shade, shade))


static func slim_box(pad := 9.0, shade := 0.55) -> StoneBox:
	return StoneBox.make(tex("frame_slim"), 20.0, pad, tex("stone"), Color(shade, shade, shade))


static func slot_box(pad := 4.0) -> StoneBox:
	return StoneBox.make(tex("slot"), 16.0, pad)


static func tip_box(pad := 10.0) -> StoneBox:
	return StoneBox.make(tex("tip"), 20.0, pad)


static func glow_box(col := Color.WHITE, grow := 6.0) -> StoneBox:
	var b := StoneBox.make(tex("glow"), 36.0, 0.0)
	b.tint = col
	b.grow = grow
	return b


static func btn_box(name: String) -> StoneBox:
	var b := StoneBox.make(tex(name), 30.0, 0.0)
	b.content_margin_left = 14.0
	b.content_margin_right = 14.0
	b.content_margin_top = 3.0 if name != "btn_down" else 6.0
	b.content_margin_bottom = 5.0 if name != "btn_down" else 2.0
	return b


static func small_icon(name: String, size: int) -> Texture2D:
	var key := "small:%s:%d" % [name, size]
	if not _cache.has(key):
		var src := icon(name)
		var it := ImageTexture.create_from_image(src.get_image())
		it.set_size_override(Vector2i(size, size))
		_cache[key] = it
	return _cache[key]


static func get_theme() -> Theme:
	if _theme != null:
		return _theme
	# smooth sprites and portraits at every zoom and pixel density
	(Engine.get_main_loop() as SceneTree).root.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var th := Theme.new()
	th.default_font = font_text()
	th.default_font_size = 17
	for c: String in ["Button"]:
		th.set_stylebox("normal", c, btn_box("btn"))
		th.set_stylebox("hover", c, btn_box("btn_hover"))
		th.set_stylebox("pressed", c, btn_box("btn_down"))
		th.set_stylebox("hover_pressed", c, btn_box("btn_down"))
		th.set_stylebox("disabled", c, btn_box("btn_off"))
		th.set_stylebox("focus", c, glow_box(Color(1, 1, 1, 0.85), 6.0))
		th.set_font("font", c, font_display())
		th.set_font_size("font_size", c, 24)
		th.set_color("font_color", c, GOLD)
		th.set_color("font_hover_color", c, GOLD_HI)
		th.set_color("font_focus_color", c, GOLD_HI)
		th.set_color("font_pressed_color", c, GOLD_DIM)
		th.set_color("font_hover_pressed_color", c, GOLD)
		th.set_color("font_disabled_color", c, Color(0.48, 0.47, 0.44))
		th.set_color("font_outline_color", c, OUTLINE)
		th.set_constant("outline_size", c, 5)
		th.set_constant("h_separation", c, 6)
	th.set_color("font_color", "Label", TEXT)
	th.set_color("font_outline_color", "Label", OUTLINE)
	th.set_constant("outline_size", "Label", 4)
	th.set_constant("line_spacing", "Label", 1)
	th.set_stylebox("panel", "PanelContainer", panel_box())
	th.set_stylebox("panel", "ScrollContainer", StyleBoxEmpty.new())
	var groove := slot_box(0.0)
	groove.content_margin_top = 7.0
	groove.content_margin_bottom = 7.0
	th.set_stylebox("slider", "HSlider", groove)
	var fill := StoneBox.make(tex("bar"), 8.0, 0.0)
	fill.tint = Color(0.80, 0.58, 0.24)
	fill.grow = -3.0
	th.set_stylebox("grabber_area", "HSlider", fill)
	th.set_stylebox("grabber_area_highlight", "HSlider", fill)
	for n: String in ["grabber", "grabber_highlight", "grabber_disabled"]:
		th.set_icon(n, "HSlider", small_icon("knob", 30))
	var sb := slot_box(0.0)
	sb.content_margin_left = 6.0
	sb.content_margin_right = 6.0
	th.set_stylebox("scroll", "VScrollBar", sb)
	for n: String in ["grabber", "grabber_highlight", "grabber_pressed"]:
		var g := StoneBox.make(tex("frame_card"), 14.0, 0.0, tex("stone"), Color(1.4, 1.25, 1.0))
		th.set_stylebox(n, "VScrollBar", g)
	_theme = th
	return th


# --- small builders ---
static func label(key: String, size := 17, col := TEXT, align := HORIZONTAL_ALIGNMENT_LEFT, args: Array = []) -> FitLabel:
	var l := FitLabel.new()
	l.max_font = size
	l.horizontal_alignment = align
	l.add_theme_color_override("font_color", col)
	l.say(key, args)
	return l


static func title(key: String, size := 34) -> FitLabel:
	var l := label(key, size, GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	l.add_theme_font_override("font", font_display())
	l.add_theme_constant_override("outline_size", 7)
	return l


## Wrapping paragraph for descriptions and stories. Buttons and labels never wrap.
static func para(key: String, size := 18, col := TEXT, align := HORIZONTAL_ALIGNMENT_CENTER) -> TextBlock:
	var l := TextBlock.new()
	l.key = key
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	l.horizontal_alignment = align
	return l


static func button(key: String, act: Callable, size := 24, min_size := Vector2(120, 48), icon_name := "") -> FitButton:
	var b := FitButton.new()
	b.max_font = size
	b.custom_minimum_size = min_size
	if icon_name != "":
		b.icon = small_icon(icon_name, int(min_size.y * 0.56))
	b.say(key)
	if act.is_valid():
		b.pressed.connect(act)
	return b


static func image(t2: Texture2D, size: float) -> TextureRect:
	var r := TextureRect.new()
	r.texture = t2
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.custom_minimum_size = Vector2(size, size)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r
