class_name StatChip
extends HBoxContainer
## Small icon with a number.

var val: Label


func _init(tex2: Texture2D, text := "", icon_size := 20.0, font := 16, col := UiTheme.TEXT) -> void:
	add_theme_constant_override("separation", 3)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UiTheme.image(tex2, icon_size))
	val = Label.new()
	val.text = text
	val.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	val.add_theme_font_override("font", UiTheme.font_bold())
	val.add_theme_font_size_override("font_size", font)
	val.add_theme_color_override("font_color", col)
	val.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	val.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(val)
