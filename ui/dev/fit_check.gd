class_name FitCheck
extends RefCounted
## Walks every visible Label and Button and reports captions wider than their box, wrapped captions,
## text shrunk below a readable size and controls that stick out of the screen.

const SMALLEST := 11


static func run(root: Node) -> PackedStringArray:
	var bad := PackedStringArray()
	_walk(root, bad)
	return bad


static func _walk(n: Node, bad: PackedStringArray) -> void:
	if n is CanvasItem and not (n as CanvasItem).visible or n is CanvasLayer and not (n as CanvasLayer).visible:
		return
	if n is Label or n is Button:
		_check(n as Control, bad)
	for c in n.get_children():
		_walk(c, bad)


static func _check(c: Control, bad: PackedStringArray) -> void:
	var text := str(c.get("text"))
	if text == "":
		return
	var fs := c.get_theme_font_size("font_size")
	var where := "%s '%s' fs=%d box=%s" % [c.get_path().get_concatenated_names().right(60), text.left(40), fs, c.size]
	var para := c is Label and (c as Label).autowrap_mode != TextServer.AUTOWRAP_OFF
	if not para:
		var w := c.get_theme_font("font").get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		var room := (c as FitButton).text_width() if c is FitButton else c.size.x
		if w > room + 0.5:
			bad.append("WIDE %.0f > %.0f %s" % [w, room, where])
		if fs < SMALLEST:
			bad.append("TINY " + where)
		if text.contains("\n"):
			bad.append("WRAP " + where)
	elif (c as Label).get_line_count() * (c as Label).get_line_height() > c.size.y + 4.0:
		bad.append("CLIP " + where)
	if TranslationServer.get_locale().begins_with("ru") and text.contains("_") and not text.contains("\n") or text.contains("%s"):
		bad.append("KEY " + where)
	var p: Node = c.get_parent()
	while p != null:
		if p is ScrollContainer:
			return
		p = p.get_parent()
	var r := c.get_global_rect()
	var v := c.get_viewport_rect()
	if c.is_visible_in_tree() and not v.grow(1.0).encloses(r):
		bad.append("OFFSCREEN %s %s" % [r, where])
