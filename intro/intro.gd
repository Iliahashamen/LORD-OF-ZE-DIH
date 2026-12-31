extends Control
## Prologue: seven painted panels with slow parallax, weather and a caption. No voices.
## Click, tap, Space or Enter goes on, Esc or the Skip button ends it.

const ART := "res://intro/art/p%d_%s.webp"
const PANEL := Vector2(1600, 900)
const COUNT := 7
const FADE := 1.1
const DRIFT := 16.0              # seconds of camera movement in one panel
const ATLAS := preload("res://fx/atlas.png")
## focus: the point that stays visible on narrow or wide screens. pan: camera move, zoom: from, to.
## weather: [kind, count]. glow: [x, y, radius, strength] of a flickering fire, in panel pixels.
const SHOTS := [
	{"focus": Vector2(850, 500), "pan": Vector2(1, 0.2), "zoom": [1.08, 1.02], "weather": ["dust", 26]},
	{"focus": Vector2(790, 455), "pan": Vector2(-1, 0), "zoom": [1.02, 1.08], "weather": ["ember", 34], "sfx": "horn"},
	{"focus": Vector2(850, 640), "pan": Vector2(1, 0.3), "zoom": [1.03, 1.10], "weather": ["ember", 70], "glow": [620, 400, 620, 0.22], "sfx": "collapse"},
	{"focus": Vector2(760, 560), "pan": Vector2(-1, -0.4), "zoom": [1.15, 1.06], "weather": ["snow", 190]},
	{"focus": Vector2(800, 560), "pan": Vector2(0.4, 0), "zoom": [1.07, 1.02], "weather": ["spark", 34], "glow": [800, 590, 430, 0.26]},
	{"focus": Vector2(860, 420), "pan": Vector2(1, 0), "zoom": [1.0, 1.05], "weather": ["snow", 60]},
	{"focus": Vector2(780, 505), "pan": Vector2(1, -0.5), "zoom": [1.06, 1.12], "weather": ["snow", 70], "sfx": "capture"},
]

var index := -1
var _t := 0.0
var _since := 0.0                        # time since the panel changed
var _done := false
var _now: Panel6
var _old: Panel6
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


class Panel6 extends Control:
	## One picture: back and front layer, fire glow and weather.
	var shot := {}
	var back: Texture2D
	var front: Texture2D
	var t := 0.0
	var still := false
	var bits: Array[PackedFloat32Array] = []      # x, y, depth, phase

	func setup(i: int) -> void:
		shot = SHOTS[i]
		back = load(ART % [i + 1, "back"])
		front = load(ART % [i + 1, "front"])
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
		draw_texture_rect(front, near, false)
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
					var o := l.position + Vector2(800, 585) * l.size.x / PANEL.x
					w = lerpf(4.0, 8.0, d) * u * (1.0 - k * 0.6)
					p = (o + Vector2((b[0] - 0.5) * 70.0 + sin(t * 2.0 + b[3]) * 26.0 * k, -k * 330.0) * u) / size
					c = Color(1.0, 0.66, 0.28, (1.0 - k) * 0.95)
			var at := p * (size + Vector2(w, w) * 2.0) - Vector2(w, w)
			draw_texture_rect_region(ATLAS, Rect2(at - Vector2(w, w) * 0.5, Vector2(w, w)), FxLayer.R_MOTE, c)


func _ready() -> void:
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
	_title.text = "RIZHON"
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
	_text = UiTheme.para("intro_1", 21, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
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
	_text.add_theme_font_size_override("font_size", 23 if box.y > 480.0 else 17)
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
	var fs := int(minf(size.y * 0.17, size.x * 0.12))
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
	_now = Panel6.new()
	_now.setup(i)
	_now.modulate.a = 0.0 if i > 0 else 1.0
	_stage.add_child(_now)
	_text.key = "intro_%d" % (i + 1)
	_text.visible_ratio = 0.0
	_layout()
	_dots.queue_redraw()
	if SHOTS[i].has("sfx"):
		Bus.sfx.emit(SHOTS[i].sfx, Vector2.INF)


func _process(delta: float) -> void:
	_t += delta
	_since += delta
	_veil.color.a = move_toward(_veil.color.a, 1.0 if _done else 0.0, delta / (0.45 if _done else 0.9))
	_veil.visible = _veil.color.a > 0.0
	if _done and _veil.color.a >= 1.0:
		set_process(false)
		Game.start_battle()
		return
	if _now.modulate.a < 1.0:
		_now.modulate.a = minf(1.0, _now.modulate.a + delta / FADE)
	elif _old != null:
		_old.queue_free()
		_old = null
	var chars := maxi(1, _text.get_total_character_count())
	_text.visible_ratio = clampf((_since - 0.35) * 62.0 / chars, 0.0, 1.0)
	_title.modulate.a = smoothstep(0.8, 2.4, _since) if index == COUNT - 1 else 0.0


## First press completes the caption, the next one turns the page.
func _advance() -> void:
	if _done or _since < 0.3:
		return
	if _text.visible_ratio < 1.0:
		_since = 1000.0
	elif index < COUNT - 1:
		_show_panel(index + 1)
	else:
		_finish()


func _finish() -> void:
	_done = true


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		_advance()
		accept_event()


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
	var gap := 18.0
	var x := (_dots.size.x - gap * (COUNT - 1)) * 0.5
	for i in COUNT:
		var c := UiTheme.GOLD if i == index else (UiTheme.GOLD_DIM if i < index else Color(0.35, 0.35, 0.36))
		_dots.draw_circle(Vector2(x + i * gap, 6.0), 4.5 if i == index else 3.5, c, true, -1.0, true)
