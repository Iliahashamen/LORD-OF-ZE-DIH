extends Node
## Dev only: `-- <locale> <dir> <prefix>` saves all seven panels. Needs --fixed-fps 60 (frames are skipped while waiting).


func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	TranslationServer.set_locale(a[0])
	var intro: Control = load("res://intro/intro.tscn").instantiate()
	get_tree().root.add_child.call_deferred(intro)
	await get_tree().process_frame
	for i in 7:
		RenderingServer.render_loop_enabled = false
		for k in 330:
			await get_tree().process_frame
		RenderingServer.render_loop_enabled = true
		for k in 4:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/%s_%d.png" % [a[1], a[2], i + 1])
		if i < 6:
			intro._advance()
	get_tree().quit()
