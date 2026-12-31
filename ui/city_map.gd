class_name CityMap
extends Control
## The whole city on one page: what was seen, what is still dark, names, places and how much is uncovered.
## A click sets a pin; the buttons beside the map look there or send people there. The battle waits.

signal closed

const SIDE := 268.0
var hud: Hud
var pin := Vector2.INF
var _t := 0.0
var _s := 1.0
var _map: Control
var _side: PanelContainer
var _list: VBoxContainer
var _bar: Gauge
var _look: FitButton
var _send: FitButton
var _one: FitButton
var _hint: TextBlock
var _frame: Texture2D
var _over := Vector2.INF


func _init() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	mouse_filter = Control.MOUSE_FILTER_STOP


func _ready() -> void:
	theme = UiTheme.get_theme()
	_frame = MiniMap.frame_of(Defs.TOWN)
	var bg := ColorRect.new()
	bg.color = Color(0.02, 0.025, 0.035, 0.86)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	_map = Control.new()
	_map.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_map.draw.connect(_draw_map)
	_map.gui_input.connect(_on_map)
	_map.mouse_exited.connect(func() -> void: _over = Vector2.INF)
	add_child(_map)
	_side = PanelContainer.new()
	_side.add_theme_stylebox_override("panel", UiTheme.panel_box(18.0, 0.55))
	add_child(_side)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 7)
	_side.add_child(v)
	var name_l := UiTheme.label("", 26, UiTheme.GOLD_HI, HORIZONTAL_ALIGNMENT_CENTER)
	name_l.add_theme_font_override("font", UiTheme.font_display())
	name_l.raw(IslandMap.NAMES[Defs.TOWN])
	v.add_child(name_l)
	_bar = Gauge.new(18.0, 14)
	v.add_child(_bar)
	_list = VBoxContainer.new()
	_list.add_theme_constant_override("separation", 1)
	_list.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(_list)
	_hint = UiTheme.para("cm_hint", 15, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_LEFT)
	v.add_child(_hint)
	_look = UiTheme.button("cm_look", _go_look, 19, Vector2(200, 44))
	_send = UiTheme.button("cm_send", _go_send, 19, Vector2(200, 44))
	_one = UiTheme.button("cm_one", _go_one, 19, Vector2(200, 44))
	for b: FitButton in [_look, _send, _one]:
		v.add_child(b)
	v.add_child(UiTheme.button("cm_back", func() -> void: closed.emit(), 19, Vector2(200, 44)))
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	resized.connect(_layout)
	_fill()
	_layout()


func _layout() -> void:
	_s = UiTheme.scale_for(get_viewport(), 1.5)
	var u := size / _s
	var h := minf(u.y - 16.0, u.x - SIDE - 40.0)
	var x := maxf(8.0, (u.x - h - SIDE - 12.0) * 0.5)
	_map.scale = Vector2(_s, _s)
	_map.position = Vector2(x, (u.y - h) * 0.5) * _s
	_map.size = Vector2(h, h)
	_side.scale = Vector2(_s, _s)
	_side.position = Vector2(x + h + 12.0, (u.y - h) * 0.5) * _s
	_side.custom_minimum_size = Vector2(SIDE, h)
	_side.size = Vector2(SIDE, h)
	_list.visible = h > 430.0


func _process(dt: float) -> void:
	_t += dt
	if _side.size.y > _side.custom_minimum_size.y + 1.0:
		_side.size = _side.custom_minimum_size
	_map.queue_redraw()


func _input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		if (e as InputEventKey).physical_keycode in [KEY_ESCAPE, KEY_N, KEY_TAB]:
			closed.emit()
		get_viewport().set_input_as_handled()


func _field() -> Rect2:
	return MapDraw.fit(_hole())


func _hole() -> Rect2:
	return Rect2(_map.size * MiniMap.EDGE * 0.62, _map.size * (1.0 - 1.24 * MiniMap.EDGE))


func _fill() -> void:
	var sim: Sim = Game.battle.sim
	var part := sim.seen_part()
	_bar.put(part, UiTheme.GOLD)
	_bar.label.say("cm_seen", ["%d%%" % roundi(part * 100.0)])
	for q in _list.get_children():
		q.queue_free()
	var rows: Array = []
	for id: String in Defs.DISTRICT_ORDER:
		rows.append(["check" if sim.captured.has(id) else "skull", "d_" + id, sim.captured.has(id)])
	var dark_n := 0
	for id: String in Defs.PLACES:
		if sim.found.has(id) or sim.is_seen(Defs.PLACES[id].pos):
			rows.append(["check" if sim.found.has(id) else Defs.PLACES[id], "pl_" + id, sim.found.has(id)])
		else:
			dark_n += 1
	for r: Array in rows.slice(0, 18):
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 7)
		h.add_child(UiTheme.image(UiTheme.icon(r[0]) if r[0] is String else UiTheme.place_icon(r[0]), 19))
		var l := UiTheme.label(r[1], 15, UiTheme.MUTED if r[2] else UiTheme.TEXT)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(l)
		_list.add_child(h)
	for id: String in sim.found:
		var it := str(Defs.PLACES.get(id, {}).get("item", ""))
		if it != "":
			var h := HBoxContainer.new()
			h.add_theme_constant_override("separation", 7)
			h.add_child(UiTheme.image(UiTheme.icon(Defs.RELICS[it].icon), 22))
			var l := UiTheme.label("found_item", 15, UiTheme.GOOD, HORIZONTAL_ALIGNMENT_LEFT, ["@it_" + it, "@it_%s_d" % it])
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			h.add_child(l)
			_list.add_child(h)
	if dark_n > 0:
		_list.add_child(UiTheme.label("cm_left", 15, UiTheme.WARN, HORIZONTAL_ALIGNMENT_LEFT, [dark_n]))
	_buttons()


func _buttons() -> void:
	var men: bool = not Game.battle.sel.is_empty()
	_look.visible = pin != Vector2.INF
	_send.visible = pin != Vector2.INF and men
	_one.visible = pin != Vector2.INF and Game.battle.sparable() >= 0
	_hint.visible = pin == Vector2.INF


func _on_map(e: InputEvent) -> void:
	if e is InputEventMouseMotion:
		_over = (e as InputEventMouseMotion).position
	if e is InputEventMouseButton and e.pressed:
		var f := _field()
		var p := ((e as InputEventMouseButton).position - f.position) / f.size
		if not Rect2(0, 0, 1, 1).has_point(p):
			return
		if e.button_index == MOUSE_BUTTON_LEFT:
			pin = p * Defs.MAP
			UiTheme.sfx("click")
			_buttons()
			if e.double_click:
				_go_look()
		elif e.button_index == MOUSE_BUTTON_RIGHT and not Game.battle.sel.is_empty():
			pin = p * Defs.MAP
			_go_send()


func _go_look() -> void:
	Game.battle.focus(pin)
	closed.emit()


func _go_send() -> void:
	Game.battle.send_to(pin)
	closed.emit()


func _go_one() -> void:
	Game.battle.scout_to(pin)
	closed.emit()


func _draw_map() -> void:
	if Game.battle == null:
		return
	var f := _field()
	_map.draw_rect(_hole().grow(3.0), Color(0.06, 0.055, 0.05))
	MapDraw.draw(_map, f, true, _t, NextArrow.target(Game.battle.sim))
	var sim: Sim = Game.battle.sim
	var font := UiTheme.font_bold()
	var sc := f.size / Defs.MAP
	for id: String in Defs.DISTRICT_ORDER:
		var at: Vector2 = Defs.DISTRICTS[id].pos if id != "townhall" else Defs.HALL_POS
		_word(font, f, f.position + at * sc + Vector2(0, 27), UiTheme.t("d_" + id), 16, UiTheme.GOLD_HI)
	for id: String in Defs.PLACES:
		var q: Dictionary = Defs.PLACES[id]
		if sim.is_seen(q.pos) and not sim.found.has(id):
			_word(font, f, f.position + q.pos * sc + Vector2(0, 27), UiTheme.t("pl_" + id), 13, UiTheme.TEXT)
	if pin != Vector2.INF:
		var p := f.position + pin * sc
		_map.draw_line(p, p + Vector2(0, -24), Color(0.1, 0.08, 0.06), 4.0, true)
		_map.draw_line(p, p + Vector2(0, -24), UiTheme.GOLD_HI, 2.0, true)
		_map.draw_circle(p + Vector2(0, -26), 7.0, Color(0.1, 0.08, 0.06), true, -1.0, true)
		_map.draw_circle(p + Vector2(0, -26), 5.4, Color(0.92, 0.30, 0.20), true, -1.0, true)
	_draw_frame()


## The frame of the small map, thinner here: the border is cut from the picture in nine pieces.
func _draw_frame() -> void:
	var b := 0.235                      # corner of the picture
	var t := _frame.get_size()
	var c := _map.size.x * b * 0.62
	var s := _map.size
	var xs := [0.0, c, s.x - c, s.x]
	var us := [0.0, t.x * b, t.x * (1.0 - b), t.x]
	for j in 3:
		for i in 3:
			if i == 1 and j == 1:
				continue
			_map.draw_texture_rect_region(_frame, Rect2(xs[i], xs[j], xs[i + 1] - xs[i], xs[j + 1] - xs[j]), Rect2(us[i], us[j], us[i + 1] - us[i], us[j + 1] - us[j]))


func _word(font: Font, f: Rect2, p: Vector2, s: String, fs: int, col: Color) -> void:
	var w := font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	p.x = clampf(p.x - w * 0.5, f.position.x + 6.0, f.end.x - w - 6.0)
	p.y = minf(p.y, f.end.y - 6.0)
	_map.draw_string_outline(font, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 6, UiTheme.OUTLINE)
	_map.draw_string(font, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
