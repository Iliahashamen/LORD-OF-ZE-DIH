class_name Dialogs
extends RefCounted
## Every ready-made dialog of the game. Each call returns a UiDialog to add to a layer.


static func info(title_key: String, text_key: String, button_key := "ok") -> UiDialog:
	var d := UiDialog.new(title_key, 520)
	d.body.add_child(UiTheme.para(text_key, 20))
	d.footer.add_child(UiTheme.button(button_key, d.close, 24, Vector2(180, 50)))
	return d


static func confirm(text_key: String, yes: Callable, title_key := "game_title") -> UiDialog:
	var d := UiDialog.new(title_key, 500)
	d.body.add_child(UiTheme.para(text_key, 20))
	d.footer.add_child(UiTheme.button("yes", func() -> void:
		d.close()
		yes.call(), 24, Vector2(150, 50)))
	d.footer.add_child(UiTheme.button("no", d.close, 24, Vector2(150, 50)))
	return d


static func new_game(start: Callable) -> UiDialog:
	var d := UiDialog.new("menu_choose_diff", 620)
	var note := UiTheme.para("diff_%s_d" % Game.settings.difficulty, 18, UiTheme.MUTED)
	note.custom_minimum_size.y = 50
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	var bs: Array = []
	for k: String in ["casual", "normal", "hard"]:
		var b := UiTheme.button("diff_" + k, Callable(), 24, Vector2(100, 54))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.choose(k == Game.settings.difficulty)
		b.pressed.connect(func() -> void:
			for q: FitButton in bs:
				q.choose(q == b)
			Game.set_setting("difficulty", k)
			note.key = "diff_%s_d" % k)
		bs.append(b)
		h.add_child(b)
	d.body.add_child(h)
	d.body.add_child(note)
	d.footer.add_child(UiTheme.button("menu_start", func() -> void:
		d.close()
		start.call(), 28, Vector2(220, 56), "army"))
	return d


## mode: "save" or "load". done(ok) is called after the action.
static func slots(mode: String, done: Callable) -> UiDialog:
	var d := UiDialog.new(mode + "_title", 600)
	var names: Array = [["1", "slot_n", ["1"]], ["2", "slot_n", ["2"]], ["3", "slot_n", ["3"]]]
	if mode == "load":
		names = [["auto", "slot_auto", []], ["quick", "slot_quick", []]] + names
	for n: Array in names:
		var i := Game.save_info(n[0])
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 10)
		var b := UiTheme.button("", Callable(), 22, Vector2(190, 50))
		b.say(n[1], n[2])
		var l := UiTheme.label("slot_empty", 17, UiTheme.MUTED)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if not i.is_empty():
			l.add_theme_color_override("font_color", UiTheme.TEXT)
			l.say("slot_info", [IslandMap.NAMES[i.town], str(i.when).substr(5, 11), (i.captured as Array).size(), Defs.TOWNS[i.town].order.size()])
		elif mode == "load":
			b.disabled = true
		b.pressed.connect(func() -> void:
			var ok := Game.save_game(n[0]) if mode == "save" else Game.load_game(n[0])
			if ok:
				d.close()
			else:
				l.say("save_failed" if mode == "save" else "load_failed")
				l.add_theme_color_override("font_color", UiTheme.BAD)
				UiTheme.sfx("error")
			if done.is_valid():
				done.call(ok))
		h.add_child(b)
		h.add_child(l)
		d.body.add_child(h)
	return d


static func settings(host: Callable) -> UiDialog:
	var d := UiDialog.new("menu_settings", 700)
	d.choice("set_language", [["en", ""], ["ru", ""]], Game.settings.locale, func(v: String) -> void: Game.set_setting("locale", v))
	var lang := d.body.get_child(0).get_child(1)
	(lang.get_child(0) as FitButton).raw("English")
	(lang.get_child(1) as FitButton).raw("Русский")
	for k: String in ["master", "music", "sfx"]:
		var s := HSlider.new()
		s.min_value = 0.0
		s.max_value = 1.0
		s.step = 0.05
		s.value = Game.settings[k]
		s.custom_minimum_size = Vector2(160, 44)
		s.focus_mode = Control.FOCUS_ALL
		var v := UiTheme.label("", 18, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_RIGHT)
		v.custom_minimum_size.x = 52
		v.raw("%d%%" % roundi(s.value * 100.0))
		s.value_changed.connect(func(x: float) -> void:
			v.raw("%d%%" % roundi(x * 100.0))
			Game.set_setting(k, x)
			if k != "music" and not s.has_meta("t") or k != "music" and Time.get_ticks_msec() - int(s.get_meta("t", 0)) > 140:
				s.set_meta("t", Time.get_ticks_msec())
				UiTheme.sfx("click"))
		var r := d.row("set_" + k, [s, v])
		v.size_flags_horizontal = Control.SIZE_FILL
		(r.get_child(1) as HBoxContainer).queue_sort()
	d.choice("set_difficulty", [["casual", "diff_casual"], ["normal", "diff_normal"], ["hard", "diff_hard"]], Game.settings.difficulty,
		func(v: String) -> void: Game.set_setting("difficulty", v), "set_diff_note")
	d.choice("set_fullscreen", [[true, "on"], [false, "off"]], Game.settings.fullscreen, func(v: bool) -> void: Game.set_setting("fullscreen", v))
	d.choice("set_motion", [[true, "on"], [false, "off"]], Game.settings.reduced_motion, func(v: bool) -> void: Game.set_setting("reduced_motion", v))
	d.footer.add_child(UiTheme.button("set_controls", func() -> void: host.call(controls()), 22, Vector2(200, 50)))
	d.footer.add_child(UiTheme.button("menu_credits", func() -> void: host.call(credits()), 22, Vector2(200, 50)))
	d.footer.add_child(UiTheme.button("back", d.close, 22, Vector2(140, 50)))
	return d


static func controls() -> UiDialog:
	var d := UiDialog.new("set_controls", 700)
	d.body.add_theme_constant_override("separation", 1)
	for c: Array in [["ctl_pan", "@ctl_pan_k"], ["ctl_zoom", "@ctl_zoom_k"], ["ctl_select", "@ctl_select_k"], ["ctl_order", "@ctl_order_k"],
			["ctl_amove", "F"], ["ctl_hold", "H"], ["ctl_stop", "X"], ["ctl_roar", "R"], ["ctl_yab", "Y"], ["ctl_build", "B"], ["menu_map", "M"],
			["ctl_groups", "@ctl_groups_k"], ["ctl_pause", "@ctl_pause_k"], ["ctl_save", "F5, F9"], ["ctl_menu", "Esc"]]:
		var v := UiTheme.label("", 18, UiTheme.GOLD)
		if String(c[1]).begins_with("@"):
			v.say(String(c[1]).substr(1))
		else:
			v.raw(c[1])
		var r := d.row(c[0], [v])
		r.custom_minimum_size.y = 30
	return d


## The whole tutorial as one page, to read again at any time.
static func howto(finger := false) -> UiDialog:
	var d := UiDialog.new("gm_howto", 760)
	d.body.add_theme_constant_override("separation", 8)
	for i in range(1, Tutorial.STEPS + 1):
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		var pic: String = Tutorial.PICS[i - 1]
		if pic.begins_with("m:") and finger:
			pass                                       # no mouse on a phone
		elif pic.begins_with("m:"):
			var m := Tutorial.MouseHint.new()
			m.what = pic.substr(2)
			h.add_child(m)
		else:
			h.add_child(UiTheme.image(UiTheme.icon(pic), 46))
		var l := UiTheme.para("tut_%d%s" % [i, "_t" if finger and i in Tutorial.FINGER else ""], 18, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		h.add_child(l)
		d.body.add_child(h)
	d.footer.add_child(UiTheme.button("back", d.close, 22, Vector2(140, 50)))
	return d


static func credits() -> UiDialog:
	var d := UiDialog.new("credits_title", 780)
	var l := UiTheme.para("", 16, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
	l.text = FileAccess.get_file_as_string("res://ui/credits.txt")
	d.body.add_child(l)
	return d


static func sandbox() -> UiDialog:
	var d := UiDialog.new("menu_sandbox", 820)
	d.body.add_child(UiTheme.para("sandbox_text", 17, UiTheme.MUTED))
	d.section("sandbox_factions")
	d.body.add_child(_lock_grid([["helm", "fac_humans", "lock_after_demo"], ["skull", "fac_orcs", "lock_after_demo"],
		["gear", "fac_cyborgs", "lock_town3"], ["star", "fac_aliens", "lock_town5"]], 4))
	d.section("sandbox_towns")
	d.body.add_child(_lock_grid([["hall", "RIZHON", "lock_after_demo"], ["gate", "NEW AMSTERDAM", "lock_town2"], ["b_smithy", "town_3", "lock_town3"],
		["gear", "town_4", "lock_town4"], ["crown", "town_5", "lock_town5"]], 5))
	d.footer.add_child(UiTheme.button("back", d.close, 24, Vector2(180, 50)))
	return d


static func _lock_grid(items: Array, cols: int) -> GridContainer:
	var g := GridContainer.new()
	g.columns = cols
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 8)
	for i: Array in items:
		var p := PanelContainer.new()
		p.add_theme_stylebox_override("panel", UiTheme.slim_box(10.0, 0.42))
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 1)
		p.add_child(v)
		var im := UiTheme.image(UiTheme.icon(i[0]), 52)
		im.modulate = Color(0.55, 0.57, 0.62)
		v.add_child(im)
		var lk := UiTheme.image(UiTheme.icon("lock"), 24)
		lk.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
		lk.offset_left = -10
		lk.offset_top = -24
		lk.offset_right = 14
		lk.offset_bottom = 0
		var holder := CenterContainer.new()
		v.remove_child(im)
		holder.add_child(im)
		im.add_child(lk)
		v.add_child(holder)
		var nm := UiTheme.label(i[1], 17, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
		v.add_child(nm)
		v.add_child(UiTheme.label(i[2], 13, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_CENTER))
		g.add_child(p)
	return g
