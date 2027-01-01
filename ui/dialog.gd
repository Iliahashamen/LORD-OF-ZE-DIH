class_name UiDialog
extends Control
## Modal stone panel: dimmed background, title, scrolling body and a fixed footer.
## Fits itself to any screen: the body scrolls when the screen is small.

signal closed()

var body: VBoxContainer
var footer: HBoxContainer
var panel: PanelContainer
var closable := true
var want_w := 560.0
var _scroll: ScrollContainer
var _title: FitLabel
var _head: HBoxContainer


func _init(title_key := "", width := 560.0, p_closable := true) -> void:
	want_w = width
	closable = p_closable
	theme = UiTheme.get_theme()
	mouse_filter = Control.MOUSE_FILTER_STOP
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color(0.02, 0.03, 0.05, 0.62)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	panel = PanelContainer.new()
	panel.add_theme_stylebox_override("panel", UiTheme.panel_box(22.0))
	add_child(panel)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	panel.add_child(v)
	_head = HBoxContainer.new()
	v.add_child(_head)
	var pad := Control.new()
	pad.custom_minimum_size = Vector2(44, 44)
	_head.add_child(pad)
	_title = UiTheme.title(title_key)
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_head.add_child(_title)
	if closable:
		var x := UiTheme.button("", close, 20, Vector2(44, 44))
		x.icon = UiTheme.small_icon("cancel", 22)
		x.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_thin(x)
		_head.add_child(x)
	else:
		var p2 := Control.new()
		p2.custom_minimum_size = Vector2(44, 44)
		_head.add_child(p2)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(_scroll)
	body = VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(body)
	footer = HBoxContainer.new()
	footer.alignment = BoxContainer.ALIGNMENT_CENTER
	footer.add_theme_constant_override("separation", 12)
	v.add_child(footer)
	resized.connect(refit)
	body.minimum_size_changed.connect(refit)


static func _thin(b: Button, side := 5.0) -> void:
	for s: String in ["normal", "hover", "pressed", "disabled"]:
		var q := UiTheme.btn_box({"normal": "btn", "hover": "btn_hover", "pressed": "btn_down", "disabled": "btn_off"}[s])
		q.set_content_margin_all(5.0)
		q.content_margin_left = side
		q.content_margin_right = side
		b.add_theme_stylebox_override(s, q)


func _ready() -> void:
	refit()
	UiTheme.sfx("panel")


func refit() -> void:
	if not is_inside_tree() or size.x < 10.0:
		return
	footer.visible = footer.get_child_count() > 0
	var w := minf(want_w, size.x - 16.0)
	var small := size.y < 520.0
	var box := panel.get_theme_stylebox("panel") as StoneBox
	box.set_content_margin_all(16.0 if small else 24.0)
	var pad := box.content_margin_top * 2.0
	var extra := pad + _head.get_combined_minimum_size().y + 10.0
	if footer.visible:
		extra += footer.get_combined_minimum_size().y + 10.0
	var need := body.get_combined_minimum_size().y
	var room := size.y - 12.0 - extra
	var bar := need > room
	_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO if bar else ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.custom_minimum_size = Vector2(0, minf(need, room))
	panel.custom_minimum_size = Vector2(w, 0)
	var h := extra + minf(need, room)
	panel.size = Vector2(w, h)
	panel.position = ((size - Vector2(w, h)) * 0.5).floor()


func close() -> void:
	if is_queued_for_deletion():
		return
	closed.emit()
	queue_free()


## Row: caption on the left, controls on the right.
func row(key: String, controls: Array, note := "", left := 0.42) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	h.custom_minimum_size.y = 46
	var l := UiTheme.label(key, 20)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.size_flags_stretch_ratio = left
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if note == "":
		h.add_child(l)
	else:
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", -3)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.size_flags_stretch_ratio = left
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_child(l)
		v.add_child(UiTheme.label(note, 13, UiTheme.MUTED))
		h.add_child(v)
	var r := HBoxContainer.new()
	r.add_theme_constant_override("separation", 6)
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.size_flags_stretch_ratio = 1.0 - left
	for c: Control in controls:
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if not c is FitButton:
			c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		r.add_child(c)
	h.add_child(r)
	body.add_child(h)
	return h


## Radio-style row of buttons.
func choice(key: String, options: Array, current: Variant, pick: Callable, note := "") -> void:
	var bs: Array = []
	for o: Array in options:
		var b := UiTheme.button(o[1], Callable(), 20, Vector2(60, 46))
		b.choose(o[0] == current)
		b.set_meta("v", o[0])
		bs.append(b)
	for b: FitButton in bs:
		b.pressed.connect(func() -> void:
			for q: FitButton in bs:
				q.choose(q == b)
			pick.call(b.get_meta("v")))
	row(key, bs, note)


func section(key: String) -> void:
	var s := UiTheme.title(key, 24)
	s.custom_minimum_size.y = 36
	body.add_child(s)
