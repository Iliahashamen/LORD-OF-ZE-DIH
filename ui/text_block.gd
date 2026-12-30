class_name TextBlock
extends Label
## Wrapping paragraph bound to a translation key.

var key := "":
	set(v):
		key = v
		text = UiTheme.t(v)


func _init() -> void:
	autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _notification(what: int) -> void:
	if what == NOTIFICATION_TRANSLATION_CHANGED and key != "":
		text = UiTheme.t(key)
