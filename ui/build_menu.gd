class_name BuildMenu
extends PanelContainer
## All buildings at once, above the Build button. A click on a picture takes the building in hand.

const B := 66.0
const COLS := 5

var hud: Hud
var _box: Control
var _btns: Array[CmdButton] = []
var _title: FitLabel


func _init() -> void:
	add_theme_stylebox_override("panel", UiTheme.slim_box(12.0, 0.50))
	mouse_filter = Control.MOUSE_FILTER_STOP
	visible = false
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	add_child(v)
	_title = UiTheme.label("hud_pick", 18, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	_title.add_theme_font_override("font", UiTheme.font_display())
	v.add_child(_title)
	_box = Control.new()
	v.add_child(_box)


func put(list: Array) -> void:
	while _btns.size() < list.size():
		var b := CmdButton.new()
		b.size = Vector2(B, B)
		b.tip_wanted.connect(func(q: CmdButton, on: bool) -> void:
			if on:
				hud._tip_for(q, func() -> Dictionary: return q.spec.get("tip", {}))
			else:
				hud._tip_off(q))
		_box.add_child(b)
		_btns.append(b)
	for i in _btns.size():
		_btns[i].visible = i < list.size()
		_btns[i].put(list[i] if i < list.size() else {})
		_btns[i].position = Vector2((i % COLS) * (B + 14.0) + 4.0, (i / COLS) * (B + 42.0))
	_box.custom_minimum_size = Vector2(COLS * (B + 14.0) - 6.0, ceili(list.size() / float(COLS)) * (B + 42.0) - 4.0)
	reset_size()
