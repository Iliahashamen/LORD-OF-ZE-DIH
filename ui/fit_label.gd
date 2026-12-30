class_name FitLabel
extends Label
## One line of text that never wraps: the font shrinks until it fits the box.

const MIN_FONT := 9
var max_font := 17
var key := ""
var args: Array = []


func _init() -> void:
	autowrap_mode = TextServer.AUTOWRAP_OFF
	clip_text = true
	auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	mouse_filter = Control.MOUSE_FILTER_IGNORE


## Show a translated key.
func say(p_key: String, p_args: Array = []) -> void:
	if p_key == key and p_args == args and text != "":
		return
	key = p_key
	args = p_args
	_put(UiTheme.t(key, args) if key != "" else "")


## Show raw text (numbers, names).
func raw(s: String) -> void:
	key = ""
	args = []
	_put(s)


func _put(s: String) -> void:
	if s != text:
		text = s
		fit()


func fit() -> void:
	if max_font <= 0:
		return
	var f := get_theme_font("font")
	var w := size.x - 2.0
	var fs := max_font
	if w > 4.0 and text != "":
		while fs > MIN_FONT and f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > w:
			fs -= 1
	if get_theme_font_size("font_size") != fs or not has_theme_font_size_override("font_size"):
		add_theme_font_size_override("font_size", fs)
	custom_minimum_size.y = maxf(custom_minimum_size.y, ceilf(max_font * 1.22))


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED or what == NOTIFICATION_ENTER_TREE:
		fit()
	elif what == NOTIFICATION_TRANSLATION_CHANGED and key != "":
		_put(UiTheme.t(key, args))
