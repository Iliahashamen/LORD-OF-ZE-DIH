extends Node
## Dev tool: godot --path . res://ui/dev/shots.tscn -- <out_dir> <WxH> <locale> <name,name,...>
## Renders the menu, every dialog and the HUD states to PNG, and runs the fit check on each.

var out := "/tmp/ui/shots"
var bad := 0


func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	if a.size() < 4:
		printerr("usage: -- out WxH locale names")
		get_tree().quit(1)
		return
	out = a[0]
	DirAccess.make_dir_recursive_absolute(out)
	var wh := a[1].split("x")
	DisplayServer.window_set_size(Vector2i(int(wh[0]), int(wh[1])))
	get_window().size = Vector2i(int(wh[0]), int(wh[1]))
	Game.settings.locale = a[2]
	TranslationServer.set_locale(a[2])
	await _frames(4)
	for n: String in a[3].split(","):
		var s := _make(n)
		add_child(s)
		await _frames(3)
		if s.has_method("dev_state"):
			s.dev_state(n)
		# Drawing is off while we wait: software rendering is slow. Needs --fixed-fps 60 so waits stay short.
		RenderingServer.render_loop_enabled = false
		await _frames(40)
		RenderingServer.render_loop_enabled = true
		await _frames(3)
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/%s_%s_%s.png" % [out, n, a[1], a[2]])
		for line: String in FitCheck.run(get_tree().root):
			bad += 1
			print("FIT %s %s %s: %s" % [n, a[1], a[2], line])
		s.queue_free()
		await _frames(3)
	print("done, fit problems: ", bad)
	get_tree().quit(0)


func _make(n: String) -> Node:
	if n.begins_with("hud"):
		return (load("res://ui/dev/mock_battle.tscn") as PackedScene).instantiate()
	var m: Node = (load("res://ui/main_menu.tscn") as PackedScene).instantiate()
	m.ready.connect(_menu_page.bind(m, n), CONNECT_DEFERRED)
	return m


func _menu_page(m: Node, n: String) -> void:
	match n:
		"m_single": m._show("single")
		"m_multi": m.open(Dialogs.info("multi_title", "multi_text"))
		"m_sandbox": m.open(Dialogs.sandbox())
		"m_settings": m.open(Dialogs.settings(m.open))
		"m_quit": m.open(Dialogs.info("quit_title", "quit_text"))
		"m_new": m.open(Dialogs.new_game(Callable()))
		"m_load": m.open(Dialogs.slots("load", Callable()))
		"m_controls": m.open(Dialogs.controls())
		"m_credits": m.open(Dialogs.credits())


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
