extends Node
## Pictures of the story. env TALE=intro|rizhon|road|amsterdam, TAG, LOC=ru
func _ready() -> void:
	Game.settings.master = 0.0
	if OS.has_environment("LOC"): TranslationServer.set_locale("ru")
	Game.tale = OS.get_environment("TALE") if OS.has_environment("TALE") else "intro"
	var i: Node = load("res://intro/intro.tscn").instantiate()
	add_child(i)
	for k in i.shots.size():
		RenderingServer.render_loop_enabled = false
		await get_tree().create_timer(4.5).timeout
		RenderingServer.render_loop_enabled = true
		for f in 4: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg("/tmp/iso/in_%s%s%d.jpg" % [OS.get_environment("TAG"), i.tale, k + 1], 0.9)
		if k < i.shots.size() - 1:
			i._advance(); i._advance()
	get_tree().quit()
