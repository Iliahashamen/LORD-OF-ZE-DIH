class_name EndScreen
extends RefCounted
## Victory and defeat panels.


static func victory(hud: Hud) -> UiDialog:
	var d := UiDialog.new("win_title", 680, false)
	d.body.add_theme_constant_override("separation", 12)
	d.body.add_child(UiTheme.para("win_text", 18))
	var rw := PanelContainer.new()
	rw.add_theme_stylebox_override("panel", UiTheme.slim_box(12.0, 0.42))
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	rw.add_child(h)
	h.add_child(UiTheme.image(UiTheme.icon("yablaka" if Defs.TOWN == "rizhon" else "star"), 72))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var t := UiTheme.title("win_reward", 24)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	v.add_child(t)
	v.add_child(UiTheme.para("cmd_yab_d" if Defs.TOWN == "rizhon" else "win_ring_d", 16, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT))
	v.add_child(UiTheme.para("win_gear", 15, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_LEFT))
	h.add_child(v)
	d.body.add_child(rw)
	var inc := HBoxContainer.new()
	inc.alignment = BoxContainer.ALIGNMENT_CENTER
	inc.add_theme_constant_override("separation", 16)
	var il := UiTheme.label("win_income", 18, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_RIGHT)
	il.custom_minimum_size.x = 190
	inc.add_child(il)
	var income: Dictionary = hud._sv("income", {})
	for k: String in Hud.RES_ORDER:
		if float(income.get(k, 0)) > 0.0:
			inc.add_child(StatChip.new(UiTheme.icon("res_" + k), "+%d" % roundi(float(income[k])), 26, 19, UiTheme.GOOD))
	d.body.add_child(inc)
	d.body.add_child(_stats(hud))
	d.footer.add_child(UiTheme.button("win_keep", d.close, 24, Vector2(200, 54)))
	d.footer.add_child(UiTheme.button("menu_map", func() -> void:
		d.close()
		hud.open_map(), 24, Vector2(220, 54), "army"))
	d.footer.add_child(UiTheme.button("gm_main", Game.to_menu, 24, Vector2(200, 54)))
	return d


static func defeated(hud: Hud) -> UiDialog:
	var d := UiDialog.new("lose_title", 640, false)
	d.body.add_theme_constant_override("separation", 12)
	var c := CenterContainer.new()
	c.add_child(UiTheme.image(UiTheme.icon("skull"), 84))
	d.body.add_child(c)
	d.body.add_child(UiTheme.para("lose_text", 19))
	d.body.add_child(_stats(hud))
	var auto := UiTheme.button("lose_retry", func() -> void: Game.load_game("auto"), 22, Vector2(200, 54))
	auto.disabled = Game.save_info("auto").is_empty()
	d.footer.add_child(auto)
	d.footer.add_child(UiTheme.button("lose_restart", hud._restart, 22, Vector2(170, 54)))
	d.footer.add_child(UiTheme.button("gm_main", Game.to_menu, 22, Vector2(200, 54)))
	return d


static func _stats(hud: Hud) -> GridContainer:
	var soldiers := 0
	var sq: Dictionary = hud._sv("squads", {})
	for id: Variant in sq:
		if sq[id].team == 0:
			soldiers += (sq[id].units as Array).size()
	var houses := 0
	var bl: Dictionary = hud._sv("buildings", {})
	for id: Variant in bl:
		if bl[id].team == 0:
			houses += 1
	var g := GridContainer.new()
	g.columns = 5
	g.add_theme_constant_override("h_separation", 8)
	for i: Array in [["hourglass", UiTheme.clock(float(hud._sv("tick", 0)) * Defs.TICK), "win_time"], ["star", str(hud._sv("level", 1)), "win_level"],
			["army", "%d/%d" % [(hud._sv("captured", []) as Array).size(), Defs.DISTRICT_ORDER.size()], "win_districts"], ["res_pop", str(soldiers), "win_soldiers"], ["b_house", str(houses), "win_buildings"]]:
		var p := PanelContainer.new()
		p.add_theme_stylebox_override("panel", UiTheme.slot_box(8.0))
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 0)
		p.add_child(v)
		var im := CenterContainer.new()
		im.add_child(UiTheme.image(UiTheme.icon(i[0]), 30))
		v.add_child(im)
		var n := UiTheme.label("", 21, UiTheme.GOLD_HI, HORIZONTAL_ALIGNMENT_CENTER)
		n.add_theme_font_override("font", UiTheme.font_bold())
		n.raw(i[1])
		v.add_child(n)
		v.add_child(UiTheme.label(i[2], 13, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_CENTER))
		g.add_child(p)
	return g
