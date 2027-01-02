extends Control
## The story: painted pictures with slow parallax, weather and a caption. No voices.
## Game.tale says which one: "intro" before RIZHON, "rizhon" when MONACH falls, "road" on the way to NEW AMSTERDAM, "amsterdam" when YEEV REYS falls.
## "horse" and "lapa" belong to BOMBOKLAT, which is not built that far: only the menu shows them.
## Click, tap, Space or Enter goes on, Esc or the Skip button ends it.
signal ended                     # only when it runs over a battle (over = true)

const ART := "res://intro/art/%s.webp"       # in the first download
const ART2 := "story/%s"                     # in the second one, see Sprites.pic
const PANEL := Vector2(1600, 900)
const FADE := 1.1
const DRIFT := 16.0              # seconds of camera movement in one panel
const ATLAS := preload("res://fx/atlas.png")
## focus: the point that stays visible on narrow or wide screens. pan: camera move, zoom: from, to.
## weather: [kind, count]. glow: [x, y, radius, strength] of a flickering fire, in panel pixels.
const TITLE := {"intro": "RIZHON", "road": "NEW AMSTERDAM"}     # shown over the last picture
const TALES := {
	"intro": [
		{"art": "intro_01", "text": "intro_01", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 20]},
		{"art": "intro_02", "text": "intro_02", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 20]},
		{"art": "intro_03", "text": "intro_03", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 8]},
		{"art": "intro_04", "text": "intro_04", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["ember", 34], "sfx": "horn"},
		{"art": "intro_05", "text": "intro_05", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 60], "sfx": "collapse"},
		{"art": "intro_06", "text": "intro_06", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["ember", 60], "sfx": "club"},
		{"art": "intro_07", "text": "intro_07", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["snow", 170]},
		{"art": "intro_08", "text": "intro_08", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["snow", 60]},
		{"art": "intro_09", "text": "intro_09", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 16]},
		{"art": "intro_10", "text": "intro_10", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["ember", 24]},
		{"art": "intro_11", "text": "intro_11", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["snow", 60], "sfx": "capture"},
		{"art": "intro_12", "text": "intro_12", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["snow", 60]},
		{"art": "intro_13", "text": "intro_13", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 20]},
		{"art": "intro_14", "text": "intro_14", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["spark", 40], "sfx": "build"},
		{"art": "intro_15", "text": "intro_15", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["snow", 70], "sfx": "capture"},
	],
	"rizhon": [
		{"art": "rizhon_1", "text": "st_rizhon_1", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 50]},
		{"art": "rizhon_2", "text": "st_rizhon_2", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 16]},
		{"art": "rizhon_3", "text": "st_rizhon_3", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 60]},
		{"art": "rizhon_4", "text": "st_rizhon_4", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["ember", 30]},
		{"art": "rizhon_5", "text": "st_rizhon_5", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 20]},
		{"art": "rizhon_6", "text": "st_rizhon_6", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 20]},
	],
	"road": [
		{"art": "road_1", "text": "st_road_1", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["snow", 120]},
		{"art": "road_2", "text": "st_road_2", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["snow", 50]},
		{"art": "road_3", "text": "st_road_3", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 25]},
	],
	"amsterdam": [
		{"art": "amsterdam_1", "text": "st_amsterdam_1", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 20]},
		{"art": "amsterdam_2", "text": "st_amsterdam_2", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 30]},
		{"art": "amsterdam_2b", "text": "st_amsterdam_2b", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["spark", 30]},
		{"art": "amsterdam_3", "text": "st_amsterdam_3", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 30]},
		{"art": "amsterdam_4", "text": "st_amsterdam_4", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 30]},
	],
	"horse": [
		{"art": "horse_1", "text": "st_horse_1", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 25]},
		{"art": "horse_2", "text": "st_horse_2", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
		{"art": "horse_3", "text": "st_horse_3", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 25]},
		{"art": "horse_4", "text": "st_horse_4", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
	],
	"lapa": [
		{"art": "lapa_1", "text": "st_lapa_1", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 25]},
		{"art": "lapa_2", "text": "st_lapa_2", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
		{"art": "lapa_3", "text": "st_lapa_3", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["dust", 25]},
		{"art": "lapa_4", "text": "st_lapa_4", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
		{"art": "lapa_5", "text": "st_lapa_5", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 30]},
		{"art": "lapa_6", "text": "st_lapa_6", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
		{"art": "lapa_7", "text": "st_lapa_7", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 30]},
		{"art": "lapa_8", "text": "st_lapa_8", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["ember", 30]},
		{"art": "lapa_9", "text": "st_lapa_9", "focus": Vector2(800, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["ember", 30]},
		{"art": "lapa_10", "text": "st_lapa_10", "focus": Vector2(800, 420), "pan": Vector2(-1, 0), "zoom": [1.05, 1.0], "weather": ["dust", 25]},
	],
}

var over := false                        # it lies over a running battle, which waits
var tale := "intro"
var shots: Array = []
var index := -1
var _t := 0.0
var _since := 0.0                        # time since the panel changed
var _done := false
var _now: Shot
var _old: Shot
var _caption: PanelContainer
var _text: TextBlock
var _next: FitButton
var _skip: FitButton
var _title: Label
var _dots: Control
var _veil: ColorRect
var _shade: TextureRect
var _stage: Control
var _ui_scale := 1.0


class Shot extends Control:
	## One picture with fire glow and weather.
	var shot := {}
	var back: Texture2D
	var t := 0.0
	var still := false
	var bits: Array[PackedFloat32Array] = []      # x, y, depth, phase

	func setup(s: Dictionary) -> void:
		shot = s
		var far: bool = not str(s.art).begins_with("intro")
		back = Sprites.pic(ART2 % s.art) if far else load(ART % s.art)
		if far:
			Sprites.drop("story/")                 # big pictures: gone again when this one is
		set_anchors_preset(Control.PRESET_FULL_RECT)
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		still = Game.settings.reduced_motion
		var n: int = shot.weather[1]
		for k in (n / 3 if still else n) as int:
			bits.append(PackedFloat32Array([randf(), randf(), randf(), randf() * TAU]))

	## Rectangle of a layer. depth 0 = far, 1 = near: near layers move more.
	func _layer(depth: float) -> Rect2:
		var k := 0.5 if still else ease(clampf(t / DRIFT, 0.0, 1.0), -1.6)
		var z: float = lerpf(shot.zoom[0], shot.zoom[1], k) * (1.0 + 0.035 * depth)
		var s := maxf(size.x / PANEL.x, size.y / PANEL.y) * z
		var full := PANEL * s
		var move: Vector2 = shot.pan * (k - 0.5) * size.x * (0.018 + 0.030 * depth)
		var focus: Vector2 = shot.focus
		var at := Vector2(size.x * 0.5, size.y * 0.40) - focus * s + move
		return Rect2(at.clamp(size - full, Vector2.ZERO), full)

	func _process(delta: float) -> void:
		t += delta
		queue_redraw()

	func _draw() -> void:
		draw_texture_rect(back, _layer(0.0), false)
		var near := _layer(1.0)
		if shot.has("glow"):
			var g: Array = shot.glow
			var f := 1.0 if still else 0.80 + 0.12 * sin(t * 7.3) + 0.08 * sin(t * 12.9 + 1.0)
			var r: float = g[2] * near.size.x / PANEL.x
			var c := near.position + Vector2(g[0], g[1]) * near.size.x / PANEL.x
			draw_texture_rect_region(ATLAS, Rect2(c - Vector2(r, r), Vector2(r, r) * 2.0), FxLayer.R_DISC, Color(1.0, 0.52, 0.2, g[3] * f))
		_weather()

	func _weather() -> void:
		var u := size.y / 720.0
		for b in bits:
			var d := b[2]
			var p := Vector2.ZERO
			var c := Color.WHITE
			var w := 0.0
			match shot.weather[0]:
				"snow":
					w = lerpf(3.0, 13.0, d * d) * u
					p = Vector2(fposmod(b[0] + t * lerpf(0.03, 0.12, d) + 0.012 * sin(t * 1.3 + b[3]), 1.0), fposmod(b[1] + t * lerpf(0.05, 0.17, d), 1.0))
					c = Color(1, 1, 1, lerpf(0.55, 0.85, 1.0 - d))
				"dust":
					w = lerpf(4.0, 9.0, d) * u
					p = Vector2(fposmod(b[0] + t * 0.008, 1.0), fposmod(b[1] - t * 0.006 + 0.01 * sin(t * 0.7 + b[3]), 1.0))
					c = Color(1.0, 0.93, 0.75, 0.30 * (0.5 + 0.5 * sin(t * 0.9 + b[3])))
				"ember":
					w = lerpf(4.0, 10.0, d) * u
					p = Vector2(fposmod(b[0] + t * lerpf(0.02, 0.05, d) + 0.01 * sin(t * 1.7 + b[3]), 1.0), fposmod(b[1] - t * lerpf(0.03, 0.09, d), 1.0))
					c = Color(1.0, 0.56, 0.20, 0.8 * (0.55 + 0.45 * sin(t * 5.0 + b[3])) * smoothstep(0.0, 0.35, p.y))
				"spark":
					var k := fposmod(b[1] + t * lerpf(0.16, 0.34, d), 1.0)
					var l := _layer(1.0)
					var o := l.position + Vector2(800, 690) * l.size.x / PANEL.x
					w = lerpf(4.0, 8.0, d) * u * (1.0 - k * 0.6)
					p = (o + Vector2((b[0] - 0.5) * 70.0 + sin(t * 2.0 + b[3]) * 26.0 * k, -k * 330.0) * u) / size
					c = Color(1.0, 0.66, 0.28, (1.0 - k) * 0.95)
			var at := p * (size + Vector2(w, w) * 2.0) - Vector2(w, w)
			draw_texture_rect_region(ATLAS, Rect2(at - Vector2(w, w) * 0.5, Vector2(w, w)), FxLayer.R_MOTE, c)


func _ready() -> void:
	if not over and Game.tale != "":
		tale = Game.tale
	shots = TALES[tale]
	theme = UiTheme.get_theme()
	mouse_filter = Control.MOUSE_FILTER_STOP
	var bg := ColorRect.new()
	bg.color = Color(0.03, 0.03, 0.04)
	_full(bg, self)
	_stage = Control.new()
	_full(_stage, self)
	_shade = TextureRect.new()
	_shade.texture = preload("res://intro/art/vignette.png")
	_shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_shade.stretch_mode = TextureRect.STRETCH_SCALE
	_full(_shade, self)

	_title = Label.new()
	_title.text = TITLE.get(tale, "")
	_title.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.add_theme_font_override("font", UiTheme.font_display())
	_title.add_theme_color_override("font_color", Color(0.98, 0.86, 0.58))
	_title.add_theme_color_override("font_outline_color", Color(0.10, 0.08, 0.07, 0.85))
	_title.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.45))
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_title.modulate.a = 0.0
	add_child(_title)

	_caption = PanelContainer.new()
	_caption.add_theme_stylebox_override("panel", UiTheme.panel_box(16.0, 0.50))
	_caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_caption)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 20)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var pad := MarginContainer.new()
	pad.add_theme_constant_override("margin_left", 12)
	pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_caption.add_child(pad)
	pad.add_child(row)
	_text = UiTheme.para(shots[0].text, 21, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
	_text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_text.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(_text)
	var col := VBoxContainer.new()
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 8)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(col)
	_next = UiTheme.button("intro_next", _advance, 23, Vector2(158, 48))
	col.add_child(_next)
	_dots = Control.new()
	_dots.custom_minimum_size = Vector2(158, 12)
	_dots.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dots.draw.connect(_draw_dots)
	col.add_child(_dots)
	_skip = UiTheme.button("intro_skip", _finish, 20, Vector2(140, 44))
	add_child(_skip)

	_veil = ColorRect.new()
	_veil.color = Color.BLACK
	_full(_veil, self)
	resized.connect(_layout)
	Bus.locale_changed.connect(func() -> void: _layout.call_deferred())
	if not over:
		Audio.music("intro")
	_show_panel(0)
	_layout()
	_next.grab_focus.call_deferred()


func _full(c: Control, parent: Node) -> void:
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(c)


func _layout() -> void:
	var s := UiTheme.scale_for(get_viewport(), 2.0)
	var box := size / s
	_ui_scale = s
	var m := 14.0
	var w := minf(box.x - m * 2.0, 1020.0)
	_text.add_theme_font_size_override("font_size", 25 if box.y > 480.0 else 19)
	_caption.scale = Vector2(s, s)
	_caption.custom_minimum_size = Vector2(w, 0)
	_caption.reset_size()
	# The paragraph knows its height only after its width is set.
	await get_tree().process_frame
	if not is_inside_tree():
		return
	_caption.reset_size()
	_caption.size.x = w
	_caption.position = Vector2((size.x - w * s) * 0.5, size.y - (_caption.size.y + m) * s)
	_skip.scale = Vector2(s, s)
	_skip.reset_size()
	_skip.position = Vector2(size.x - (_skip.size.x + m) * s, m * s)
	var fs := int(minf(size.y * 0.17, size.x * (0.12 if _title.text.length() < 9 else 0.085)))
	_title.add_theme_font_size_override("font_size", fs)
	_title.add_theme_constant_override("outline_size", fs / 7)
	_title.add_theme_constant_override("shadow_offset_y", fs / 16)
	_title.reset_size()
	_title.position = Vector2((size.x - _title.size.x) * 0.5, size.y * 0.05)


func _show_panel(i: int) -> void:
	index = i
	_since = 0.0
	if _old != null:
		_old.queue_free()
	_old = _now
	_now = Shot.new()
	_now.setup(shots[i])
	_now.modulate.a = 0.0 if i > 0 else 1.0
	_stage.add_child(_now)
	_text.key = shots[i].text
	_text.visible_ratio = 0.0
	_layout()
	_dots.queue_redraw()
	if shots[i].has("sfx"):
		Bus.sfx.emit(shots[i].sfx, Vector2.INF)


func _process(delta: float) -> void:
	_t += delta
	_since += delta
	_veil.color.a = move_toward(_veil.color.a, 1.0 if _done else 0.0, delta / (0.45 if _done else 0.9))
	_veil.visible = _veil.color.a > 0.0
	if _done and _veil.color.a >= 1.0:
		set_process(false)
		if over:
			ended.emit()
			return
		Game.tale = ""
		if tale == "intro":
			Game.start_battle()
		else:
			Game.goto("res://view/battle.tscn")          # its pictures are open already
		return
	if _now.modulate.a < 1.0:
		_now.modulate.a = minf(1.0, _now.modulate.a + delta / FADE)
	elif _old != null:
		_old.queue_free()
		_old = null
	var chars := maxi(1, _text.get_total_character_count())
	_text.visible_ratio = clampf((_since - 0.35) * 62.0 / chars, 0.0, 1.0)
	_title.modulate.a = smoothstep(0.8, 2.4, _since) if index == shots.size() - 1 else 0.0


## First press completes the caption, the next one turns the page.
func _advance() -> void:
	if _done or _since < 0.3:
		return
	if _text.visible_ratio < 1.0:
		_since = 1000.0
	elif index < shots.size() - 1:
		_show_panel(index + 1)
	else:
		_finish()


func _finish() -> void:
	_done = true


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		_advance()
		accept_event()


## Left arrow: one picture back. Before the buttons see it, they would only move the focus.
func _input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_LEFT:
		if index > 0 and not _done:
			_show_panel(index - 1)
		get_viewport().set_input_as_handled()


func _unhandled_key_input(e: InputEvent) -> void:
	if not e.is_pressed() or e.is_echo():
		return
	match (e as InputEventKey).keycode:
		KEY_ESCAPE:
			_finish()
		KEY_SPACE, KEY_ENTER, KEY_KP_ENTER, KEY_RIGHT:
			_advance()
		_:
			return
	get_viewport().set_input_as_handled()


func _draw_dots() -> void:
	var gap := minf(18.0, 150.0 / shots.size())
	var x := (_dots.size.x - gap * (shots.size() - 1)) * 0.5
	if shots.size() < 2:
		return
	for i in shots.size():
		var c := UiTheme.GOLD if i == index else (UiTheme.GOLD_DIM if i < index else Color(0.35, 0.35, 0.36))
		_dots.draw_circle(Vector2(x + i * gap, 6.0), 4.5 if i == index else 3.5, c, true, -1.0, true)
