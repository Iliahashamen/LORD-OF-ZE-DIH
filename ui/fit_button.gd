class_name FitButton
extends Button
## Stone button. The caption stays on one line, shrinks to fit and stays centred.

const MIN_FONT := 9
var max_font := 24
var key := ""
var args: Array = []


func _init() -> void:
	clip_text = true
	auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	alignment = HORIZONTAL_ALIGNMENT_CENTER
	focus_mode = Control.FOCUS_ALL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	mouse_entered.connect(func() -> void: if not disabled: UiTheme.sfx("hover"))
	pressed.connect(func() -> void: UiTheme.sfx("click"))


func say(p_key: String, p_args: Array = []) -> void:
	key = p_key
	args = p_args
	_put(UiTheme.t(key, args) if key != "" else "")


func raw(s: String) -> void:
	key = ""
	_put(s)


## Marks the current choice in a row of options.
func choose(on: bool) -> void:
	if on:
		add_theme_stylebox_override("normal", UiTheme.btn_box("btn_gold"))
		add_theme_color_override("font_color", UiTheme.GOLD_HI)
	else:
		remove_theme_stylebox_override("normal")
		remove_theme_color_override("font_color")


func text_width() -> float:
	var box := get_theme_stylebox("normal")
	var w := size.x - box.get_margin(SIDE_LEFT) - box.get_margin(SIDE_RIGHT) - 2.0
	if icon != null:
		w -= icon.get_size().x + get_theme_constant("h_separation")
	return w


func _put(s: String) -> void:
	if s != text:
		text = s
		fit()


func fit() -> void:
	var f := get_theme_font("font")
	var w := text_width()
	var fs := max_font
	if w > 4.0 and text != "":
		while fs > MIN_FONT and f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > w:
			fs -= 1
	if get_theme_font_size("font_size") != fs or not has_theme_font_size_override("font_size"):
		add_theme_font_size_override("font_size", fs)


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED or what == NOTIFICATION_ENTER_TREE:
		fit()
	elif what == NOTIFICATION_TRANSLATION_CHANGED and key != "":
		_put(UiTheme.t(key, args))


## Same as choose() for the small square buttons.
func choose_thin(on: bool) -> void:
	if on != bool(get_meta("chosen", false)):
		set_meta("chosen", on)
		var b := UiTheme.btn_box("btn_gold" if on else "btn")
		b.set_content_margin_all(5.0)
		add_theme_stylebox_override("normal", b)
