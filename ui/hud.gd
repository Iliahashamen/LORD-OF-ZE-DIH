class_name Hud
extends CanvasLayer
## In-game interface. Reads Game.battle and its sim ten times a second and calls battle actions; it never changes the sim.
##
## Public API for the battle scene:
##   is_over_ui(screen_pos) -> bool   true when a click at this viewport position belongs to the HUD
##   handle_escape() -> bool          closes the top dialog, cancels a mode or opens the menu (the HUD already calls it on Esc)
##   toggle_build_menu()              also on B: the pictures of all buildings
##   low() -> float                   interface px covered at the bottom right now
##   open_menu() / open_tree() / open_save() / open_load() / open_settings()
##   has_dialog() -> bool             a modal is open: world input should be ignored
##   show_toast(key, args, kind)      same as Bus.toast

const TOP := 44.0
const BOT := 154.0
const MINI_W := {"rizhon": 222.0, "amsterdam": 236.0, "bomboklat": 248.0}     # every city has its own size of map
const INFO_W := 264.0
const COL_W := 160.0
const RES_ORDER := ["gold", "food", "wood", "stone"]
const TOAST_SHOW := 3.4

var root: Control
var dialogs: Control
var _s := 1.0
var _top: StoneBar
var _bottom: StoneBar
var _res: Dictionary = {}
var _pop: Dictionary = {}
var _obj: FitLabel
var _tree_btn: FitButton
var _tree_glow: Panel
var _pause_btn: FitButton
var _speed_btn: FitButton
var _speed_big: FitLabel
var _speed_tw: Tween
var _mini_box: Control
var _city_btn: FitButton
var _tale: CanvasLayer          # story pictures over the battle
var _city_glow: Panel
var _city: CityMap
var mini: MiniMap
var _info: Control
var _portrait: TextureRect
var _portrait_slot: Panel
var _name: FitLabel
var _sub: FitLabel
var _hp: Gauge
var _stats: HBoxContainer
var _stats_sig := ""
var _stars: HBoxContainer
var cards: SquadCards
var _cards_at := Vector2.ZERO
var _army_btn: FitButton
var _build_btn: FitButton
var _build_glow: Panel
var _army_glow: Panel
var _menu: BuildMenu
var _track: PanelContainer
var _track_rows: Dictionary = {}
var _track_body: VBoxContainer
var _hold: Gauge
var _grace: FitLabel
var _odds: FitLabel
var _bars: VBoxContainer
var _boss: Gauge
var _gate: Gauge
var _hall: Gauge
var _toasts: VBoxContainer
var _toast_q: Array = []
var _toast_last: Dictionary = {}
var _hint: PanelContainer
var _hint_l: FitLabel
var _hint_ok: FitButton
var _hint_no: FitButton
var _arrow: NextArrow
var _ins := Vector4.ZERO        # safe area of phones, interface units: left, top, right, bottom
var _tip_age := 0.0
var _in_window := true
var _tip_mute: Object
var _paused_l: FitLabel
var _tip: PanelContainer
var _tip_v: VBoxContainer
var _tip_sig := ""
var _tip_owner: Object
var _tip_delay := 0.0
var _tut: Tutorial
var _map: IslandMap
var _ring: RingMenu
var _gains: Dictionary = {}      # resource -> green label under its chip
var _last_income: Dictionary = {}
var _boosts: HBoxContainer
var _acc := 0.0
var _t := 0.0
var _we_paused := false
var _attack_mute := 0.0
var _ended := false


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	root = Control.new()
	root.name = "Root"
	root.theme = UiTheme.get_theme()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	dialogs = Control.new()
	dialogs.name = "Dialogs"
	dialogs.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(dialogs)
	_build_top()
	_build_bottom()
	_build_overlays()
	get_viewport().size_changed.connect(_layout)
	Bus.toast.connect(show_toast)
	Bus.selection_changed.connect(_refresh)
	Bus.under_attack.connect(_on_attack)
	Bus.boss_awake.connect(func() -> void: mini.ping(Defs.HALL_POS))
	Bus.town_captured.connect(_on_won)
	Bus.defeat.connect(_on_lost)
	Bus.locale_changed.connect(func() -> void:
		_stats_sig = ""
		_tip_sig = ""
		_refresh())
	_layout()
	_refresh()


# ---------------------------------------------------------------- public API

func is_over_ui(p: Vector2) -> bool:
	if has_dialog():
		return true
	if _ring.covers(p):
		return true
	for c: Control in [_top, _bottom, _mini_box, _city_btn, _track, _tut, _arrow, _hint, _army_btn, _build_btn, _menu]:
		if c != null and c.mouse_filter != Control.MOUSE_FILTER_IGNORE and c.is_visible_in_tree() and c.get_global_rect().has_point(p):
			return true
	return false


func low() -> float:
	return (BOT if _bottom.visible else 4.0) + _ins.w


## Screen px covered by the top bar (x) and the bottom bar (y).
func margins() -> Vector2:
	return Vector2(TOP, BOT + _ins.w) * _s


func has_dialog() -> bool:
	for c in dialogs.get_children():
		if not c.is_queued_for_deletion():
			return true
	return false


func handle_escape() -> bool:
	for i in range(dialogs.get_child_count() - 1, -1, -1):
		var d := dialogs.get_child(i) as UiDialog
		if d != null and not d.is_queued_for_deletion():
			if d.closable:
				d.close()
			return true
	if str(_b("mode", "")) != "":
		_act("cancel_mode")
		return true
	if _ring.key != "" or bool(_b("build_open", false)) or not _selected().is_empty():
		_act("select_squads", [[]])
		return true
	open_menu()
	return true


func toggle_build_menu() -> void:
	_act("toggle_build")
	_tip_off(_build_btn)             # its text would lie on the pictures


func open(d: UiDialog) -> void:
	if not has_dialog() and Game.battle != null and not _b("paused", false):
		_we_paused = true
		_act("toggle_pause")
	dialogs.add_child(d)
	d.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	d.tree_exited.connect(_dialog_gone, CONNECT_DEFERRED)
	_hide_tip()


func _dialog_gone() -> void:
	if not is_inside_tree() or has_dialog():
		return
	if _we_paused:
		_we_paused = false
		if _b("paused", false):
			_act("toggle_pause")


func open_menu() -> void:
	var d := UiDialog.new("gm_title", 380)
	var bs := [["gm_resume", d.close], ["gm_save", open_save], ["gm_load", open_load], ["menu_settings", open_settings], ["menu_map", open_map],
		["gm_howto", func() -> void: open(Dialogs.howto(_touch()))],
		["gm_restart", func() -> void: open(Dialogs.confirm("gm_restart_ask", _restart, "gm_restart"))],
		["gm_main", func() -> void: open(Dialogs.confirm("gm_main_ask", Game.to_menu, "gm_main"))]]
	var g := GridContainer.new()
	var small := dialogs.size.y < 520.0
	g.columns = 2 if small else 1
	d.want_w = 560.0 if small else 380.0
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 8)
	for b: Array in bs:
		var q := UiTheme.button(b[0], b[1], 25, Vector2(200, 50))
		q.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(q)
	d.body.add_child(g)
	open(d)


func open_save() -> void:
	open(Dialogs.slots("save", func(ok: bool) -> void: if ok: Bus.toast.emit("toast_saved", [], "good")))


func open_load() -> void: open(Dialogs.slots("load", Callable()))
func open_settings() -> void: open(Dialogs.settings(open))
## The island over the battle. The whole tree waits, so nothing happens behind the map.
func open_map() -> void:
	if _map != null:
		return
	while dialogs.get_child_count() > 0 and is_instance_valid(dialogs.get_child(-1)) and dialogs.get_child(-1) is UiDialog and not dialogs.get_child(-1).is_queued_for_deletion():
		(dialogs.get_child(-1) as UiDialog).close()
	_map = IslandMap.new()
	add_child(_map)
	var won := str(_sv("state", "")) == "won"
	_map.setup(Game.map_state(), not won)
	get_tree().paused = true
	_map.closed.connect(func() -> void:
		get_tree().paused = false
		_map.queue_free()
		_map = null)
	_map.march.connect(func(t: String) -> void:
		if won or str(_sv("state", "")) == "play":
			Game.save_game("town_" + Defs.TOWN)       # so the way back is open
		Game.march(t))


## The big map of this city. The battle waits behind it.
func open_city() -> void:
	if _city != null or _map != null or has_dialog() or str(_sv("state", "")) == "finale":
		return
	_hide_tip()
	Game.battle.did["map"] = true
	_city = CityMap.new()
	_city.hud = self
	var l := CanvasLayer.new()
	l.layer = 12
	add_child(l)
	l.add_child(_city)
	get_tree().paused = true
	UiTheme.sfx("click")
	_city.closed.connect(func() -> void:
		get_tree().paused = false
		l.queue_free()
		_city = null)


func open_tree() -> void: open(TreeScreen.new())


func _restart() -> void:
	Game.pending_load = {}
	Game.start_battle()


func show_toast(key: String, args: Array, kind: String) -> void:
	var id := key + str(args)
	if _t - float(_toast_last.get(id, -9.0)) < 1.6:
		return
	_toast_last[id] = _t
	_toast_q.append([key, args, kind])
	if _toast_q.size() > 5:
		_toast_q.pop_front()


# ---------------------------------------------------------------- guarded access

func _b(prop: String, def: Variant) -> Variant:
	if Game.battle == null or not is_instance_valid(Game.battle):
		return def
	var v: Variant = Game.battle.get(prop)
	return def if v == null else v


func _sim() -> Object:
	return _b("sim", null) as Object


func _sv(prop: String, def: Variant) -> Variant:
	var s := _sim()
	if s == null:
		return def
	var v: Variant = s.get(prop)
	return def if v == null else v


func _act(m: String, args: Array = []) -> void:
	if Game.battle != null and is_instance_valid(Game.battle) and Game.battle.has_method(m):
		Game.battle.callv(m, args)


func _ask(m: String, args: Array, def: Variant) -> Variant:
	var s := _sim()
	if s == null or not s.has_method(m):
		return def
	var v: Variant = s.callv(m, args)
	return def if v == null else v


# ---------------------------------------------------------------- construction

func _build_top() -> void:
	_top = StoneBar.new(true)
	root.add_child(_top)
	for k: String in RES_ORDER + ["pop"]:
		var c := Control.new()
		c.mouse_filter = Control.MOUSE_FILTER_STOP
		var im := UiTheme.image(UiTheme.icon("res_" + k), 28)
		im.position = Vector2(4, 4)
		im.size = Vector2(28, 28)
		c.add_child(im)
		var v := UiTheme.label("", 18, UiTheme.TEXT)
		v.add_theme_font_override("font", UiTheme.font_bold())
		c.add_child(v)
		var inc := UiTheme.label("", 13, UiTheme.GOOD)
		c.add_child(inc)
		var d := {"box": c, "v": v, "inc": inc}
		if k == "pop":
			_pop = d
		else:
			_res[k] = d
		c.mouse_entered.connect(func() -> void: _tip_for(c, func() -> Dictionary: return _res_tip(k)))
		c.mouse_exited.connect(func() -> void: _tip_off(c))
		_top.add_child(c)
	_obj = UiTheme.label("", 19, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	_top.add_child(_obj)
	_tree_btn = _icon_btn("star", open_tree, "hud_tree")
	_tree_btn.max_font = 17
	_tree_btn.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT
	UiDialog._thin(_tree_btn, 11.0)
	_tree_glow = _glow_panel()
	_tree_btn.add_child(_tree_glow)
	_icon_btn("map", open_map, "menu_map")
	_pause_btn = _icon_btn("pause", func() -> void: _act("toggle_pause"), "hud_pause")
	_speed_btn = _icon_btn("fast", _next_speed, "hud_speed")
	_icon_btn("menu", open_menu, "hud_menu")


## 1x, 1.5x, 2x and round again; the new speed stands on the screen for a second.
func _next_speed() -> void:
	var v: float = {1.0: 1.5, 1.5: 2.0}.get(float(_b("speed", 1.0)), 1.0)
	_act("set_speed", [v])
	if _speed_big == null:
		_speed_big = UiTheme.label("", 54, UiTheme.GOLD_HI, HORIZONTAL_ALIGNMENT_CENTER)
		_speed_big.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_speed_big.add_theme_font_override("font", UiTheme.font_display())
		_speed_big.add_theme_color_override("font_outline_color", Color(0.05, 0.04, 0.03, 0.9))
		_speed_big.add_theme_constant_override("outline_size", 12)
		root.add_child(_speed_big)
	_speed_big.raw("%sx" % String.num(v, 1).trim_suffix(".0"))
	_speed_big.size = Vector2(220, 76)
	_speed_big.position = Vector2((root.size.x - 220.0) * 0.5, TOP + 74.0)
	_speed_big.modulate.a = 1.0
	if _speed_tw != null:
		_speed_tw.kill()
	_speed_tw = create_tween()
	_speed_tw.tween_interval(1.0)
	_speed_tw.tween_property(_speed_big, "modulate:a", 0.0, 0.2)


func _icon_btn(ic: String, act: Callable, tip_key: String) -> FitButton:
	var b := UiTheme.button("", act, 16, Vector2(44, 44))
	b.icon = UiTheme.small_icon(ic, 22)
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.focus_mode = Control.FOCUS_NONE
	UiDialog._thin(b)
	b.mouse_entered.connect(func() -> void: _tip_for(b, func() -> Dictionary: return {"title": tip_key, "key": {"hud_menu": "Esc", "menu_map": "M", "hud_pause": "@ctl_pause_k"}.get(tip_key, "")}))
	b.mouse_exited.connect(func() -> void: _tip_off(b))
	b.set_meta("top", true)
	_top.add_child(b)
	return b


func _glow_panel() -> Panel:
	var p := Panel.new()
	p.add_theme_stylebox_override("panel", UiTheme.glow_box(Color.WHITE, 6.0))
	p.set_anchors_preset(Control.PRESET_FULL_RECT)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.visible = false
	return p


func _build_bottom() -> void:
	_bottom = StoneBar.new(false)
	root.add_child(_bottom)
	_mini_box = Control.new()
	_mini_box.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_mini_box)
	mini = MiniMap.new()
	mini.big_wanted.connect(open_city)
	_mini_box.add_child(mini)
	_city_btn = UiTheme.button("", open_city, 20, Vector2(84, 44))
	_city_btn.icon = UiTheme.small_icon("map", 28)
	_city_btn.alignment = HORIZONTAL_ALIGNMENT_CENTER
	_city_btn.focus_mode = Control.FOCUS_NONE
	UiDialog._thin(_city_btn, 14.0)
	_city_btn.add_theme_font_override("font", UiTheme.font_bold())
	_city_btn.mouse_entered.connect(func() -> void: _tip_for(_city_btn, func() -> Dictionary: return {"title": "cm_title", "desc": "cm_title_d", "key": "N"}))
	_city_btn.mouse_exited.connect(func() -> void: _tip_off(_city_btn))
	root.add_child(_city_btn)
	_city_glow = _glow_panel()
	_city_btn.add_child(_city_glow)
	# selection info
	_info = Control.new()
	_info.mouse_filter = Control.MOUSE_FILTER_STOP
	_info.mouse_entered.connect(func() -> void: _tip_for(_info, _info_tip))
	_info.mouse_exited.connect(func() -> void: _tip_off(_info))
	_bottom.add_child(_info)
	_portrait_slot = Panel.new()
	_portrait_slot.add_theme_stylebox_override("panel", StoneBox.make(UiTheme.tex("frame_slim"), 20.0, 0.0, UiTheme.tex("stone"), Color(0.34, 0.38, 0.45)))
	_portrait_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_put(_portrait_slot, Rect2(0, 0, 92, 104))
	_info.add_child(_portrait_slot)
	_portrait = UiTheme.image(null, 76)
	_put(_portrait, Rect2(7, 7, 78, 90))
	_portrait_slot.add_child(_portrait)
	_stars = HBoxContainer.new()
	_stars.alignment = BoxContainer.ALIGNMENT_CENTER
	_stars.add_theme_constant_override("separation", 1)
	_stars.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_put(_stars, Rect2(0, 107, 92, 24))
	_info.add_child(_stars)
	for i in 3:
		_stars.add_child(UiTheme.image(UiTheme.icon("star_empty"), 22))
	var x := 101.0
	var w := INFO_W - x
	_name = UiTheme.label("", 21, UiTheme.GOLD)
	_name.add_theme_font_override("font", UiTheme.font_display())
	_put(_name, Rect2(x, -2, w, 27))
	_info.add_child(_name)
	_sub = UiTheme.label("", 14, UiTheme.MUTED)
	_put(_sub, Rect2(x, 24, w, 18))
	_info.add_child(_sub)
	_hp = Gauge.new(16.0, 13)
	_put(_hp, Rect2(x, 46, w, 16))
	_info.add_child(_hp)
	_stats = HBoxContainer.new()
	_stats.add_theme_constant_override("separation", 9)
	_stats.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_put(_stats, Rect2(x, 68, w, 24))
	_info.add_child(_stats)
	cards = SquadCards.new()
	cards.hud = self
	_bottom.add_child(cards)
	_army_btn = _side_btn("hud_army", "army", func() -> void: _act("select_army"))
	_army_glow = _glow_panel()
	_army_btn.add_child(_army_glow)
	_build_btn = _side_btn("cmd_build", "build", toggle_build_menu, "B")
	_build_btn.add_theme_color_override("font_color", UiTheme.GOLD_HI)
	_build_glow = _glow_panel()
	_build_btn.add_child(_build_glow)


func _side_btn(key: String, ic: String, act: Callable, hot := "") -> FitButton:
	var b := UiTheme.button(key, act, 21, Vector2(COL_W, 50), ic)
	b.focus_mode = Control.FOCUS_NONE
	b.sides = true
	UiDialog._thin(b)
	b.mouse_entered.connect(func() -> void:
		if b != _build_btn or not bool(_b("build_open", false)):
			_tip_for(b, func() -> Dictionary: return {"title": key, "desc": key + "_d", "key": hot}))
	b.mouse_exited.connect(func() -> void: _tip_off(b))
	root.add_child(b)
	return b


func _build_overlays() -> void:
	# objective tracker
	_track = PanelContainer.new()
	_track.add_theme_stylebox_override("panel", UiTheme.slim_box(11.0, 0.50))
	_track.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_track)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 1)
	_track.add_child(v)
	var head := UiTheme.label("obj_title", 18, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_CENTER)
	head.add_theme_font_override("font", UiTheme.font_display())
	head.mouse_filter = Control.MOUSE_FILTER_STOP
	head.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	head.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and (e as InputEventMouseButton).pressed and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
			_track_body.visible = not _track_body.visible
			UiTheme.sfx("click")
			_layout())
	v.add_child(head)
	_track_body = VBoxContainer.new()
	_track_body.visible = false              # one line until somebody wants to know more
	_track_body.add_theme_constant_override("separation", 1)
	v.add_child(_track_body)
	for d: String in Defs.DISTRICT_ORDER:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 6)
		var im := UiTheme.image(UiTheme.icon("lock"), 20)
		h.add_child(im)
		var n := UiTheme.label("d_" + d, 16)
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		n.size_flags_stretch_ratio = 0.62
		h.add_child(n)
		var st := UiTheme.label("", 14, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_RIGHT)
		st.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(st)
		_track_body.add_child(h)
		_track_rows[d] = [im, n, st]
	_hold = Gauge.new(20.0, 14)
	_track_body.add_child(_hold)
	_odds = UiTheme.label("", 14, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_CENTER)
	_track_body.add_child(_odds)
	_grace = UiTheme.label("", 14, UiTheme.BLUE, HORIZONTAL_ALIGNMENT_CENTER)
	_track_body.add_child(_grace)
	# big enemy bars
	_bars = VBoxContainer.new()
	_bars.add_theme_constant_override("separation", 14)
	_bars.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_bars)
	_boss = Gauge.new(26.0, 19, UiTheme.icon("skull"))
	_boss.label.say("bar_boss")
	_gate = Gauge.new(20.0, 16, UiTheme.icon("gate"))
	_gate.label.say("bar_gate")
	_hall = Gauge.new(20.0, 16, UiTheme.icon("hall"))
	_hall.label.say("bar_hall")
	for g: Gauge in [_boss, _gate, _hall]:
		_bars.add_child(g)
	_toasts = VBoxContainer.new()
	_toasts.add_theme_constant_override("separation", 5)
	_toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_toasts)
	_hint = PanelContainer.new()
	_hint.add_theme_stylebox_override("panel", UiTheme.tip_box(9.0))
	_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hint.visible = false
	root.add_child(_hint)
	var hh := HBoxContainer.new()
	hh.add_theme_constant_override("separation", 8)
	hh.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hint.add_child(hh)
	_hint_l = UiTheme.label("", 17, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_CENTER)
	_hint_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hh.add_child(_hint_l)
	# fingers have no right button: build and cancel get their own keys
	_hint_ok = UiTheme.button("", func() -> void: _act("confirm_place"), 16, Vector2(64, 46))
	_hint_no = UiTheme.button("", func() -> void: _act("cancel_mode"), 16, Vector2(64, 46))
	for q: Array in [[_hint_ok, "check"], [_hint_no, "cancel"]]:
		q[0].icon = UiTheme.small_icon(q[1], 24)
		q[0].icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		q[0].focus_mode = Control.FOCUS_NONE
		UiDialog._thin(q[0])
		hh.add_child(q[0])
	for k: String in RES_ORDER:
		var g := UiTheme.label("", 18, UiTheme.GOOD)
		g.add_theme_font_override("font", UiTheme.font_bold())
		g.visible = false
		root.add_child(g)
		_gains[k] = g
	_boosts = HBoxContainer.new()
	_boosts.add_theme_constant_override("separation", 6)
	_boosts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_boosts)
	_arrow = NextArrow.new()
	root.add_child(_arrow)
	root.move_child(_arrow, 0)
	_paused_l = UiTheme.title("hud_paused", 44)
	_paused_l.visible = false
	root.add_child(_paused_l)
	_tut = Tutorial.new()
	_tut.hud = self
	root.add_child(_tut)
	_menu = BuildMenu.new()
	_menu.hud = self
	root.add_child(_menu)
	_ring = RingMenu.new()
	_ring.hud = self
	root.add_child(_ring)
	_tip = PanelContainer.new()
	_tip.add_theme_stylebox_override("panel", UiTheme.tip_box(12.0))
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.visible = false
	root.add_child(_tip)
	_tip_v = VBoxContainer.new()
	_tip_v.add_theme_constant_override("separation", 3)
	_tip.add_child(_tip_v)
	_name_box = PanelContainer.new()
	_name_box.add_theme_stylebox_override("panel", UiTheme.tip_box(8.0))
	_name_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_name_box.visible = false
	root.add_child(_name_box)
	var nv := VBoxContainer.new()
	nv.add_theme_constant_override("separation", -2)
	nv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_name_box.add_child(nv)
	_name_l = UiTheme.label("", 17, UiTheme.GOLD_HI)
	_name_s = UiTheme.label("", 14, UiTheme.TEXT)
	nv.add_child(_name_l)
	nv.add_child(_name_s)


static func _put(c: Control, r: Rect2) -> void:
	c.position = r.position
	c.size = r.size


# ---------------------------------------------------------------- layout

func _layout() -> void:
	if root == null:
		return
	var vp := get_viewport().get_visible_rect().size
	_s = UiTheme.scale_for(get_viewport(), 1.3)
	var ds := UiTheme.scale_for(get_viewport(), 1.85)
	root.scale = Vector2(_s, _s)
	root.size = vp / _s
	dialogs.scale = Vector2(ds, ds)
	dialogs.size = vp / ds
	var u := root.size
	_ins = WebBridge.insets() * vp.x / _s
	_put(_top, Rect2(0, 0, u.x, TOP))
	var mw: float = MINI_W.get(Defs.TOWN, 222.0)
	_put(_mini_box, Rect2(_ins.x + 4.0, u.y - mw - _ins.w - 4.0, mw, mw))
	_put(mini, Rect2(0, 0, mw, mw))
	_put(_city_btn, Rect2(_ins.x + 4.0, u.y - mw - _ins.w - 50.0, 118, 44))
	# top bar
	var x := 6.0 + _ins.x
	var chip := 88.0 if u.x >= 1240.0 else 78.0
	for k: String in RES_ORDER + ["pop"]:
		var d: Dictionary = _pop if k == "pop" else _res[k]
		_put(d.box, Rect2(x, 0, chip, 34))
		_put(d.v, Rect2(35, 1, chip - 37, 21))
		_put(d.inc, Rect2(35, 18, chip - 37, 15))
		if k != "pop":
			_put(_gains[k], Rect2(x + 4.0, TOP + 1.0, chip, 24))
		x += chip
	var rx := u.x - 4.0 - _ins.z
	var tops: Array = []
	for c in _top.get_children():
		if c.has_meta("top"):
			tops.append(c)
	tops.reverse()
	for c: Control in tops:
		var w := 112.0 if c == _tree_btn else 46.0
		rx -= w
		_put(c, Rect2(rx, 0, w, 44))
		rx -= 2.0
	_put(_obj, Rect2(x + 8, 2, rx - x - 16, 30))
	# bottom frame
	var y := 14.0
	x = _ins.x + mw + 14.0
	_put(_info, Rect2(x, y, INFO_W, 132))
	x += INFO_W + 12.0
	var bx := u.x - _ins.z - COL_W - 8.0
	_put(_army_btn, Rect2(bx, u.y - _ins.w - 58.0, COL_W, 50))
	_put(_build_btn, Rect2(bx, u.y - _ins.w - 112.0, COL_W, 50))
	_cards_at = Vector2(x, bx)
	_put(cards, Rect2(x, y, 10, 132))
	_fit_bar()
	# overlays
	_track.size = Vector2(250, 0)
	_track.reset_size()
	_track.custom_minimum_size.x = 250
	_track.position = Vector2(u.x - _ins.z - 258.0, TOP + 8.0)
	var bw := minf(420.0, u.x - 2.0 * 280.0)
	_put(_bars, Rect2((u.x - bw) * 0.5, TOP + 14.0, bw, 0))
	_put(_paused_l, Rect2(u.x * 0.5 - 200, u.y - BOT - _ins.w - 150.0, 400, 60))
	var hw := minf(620.0, u.x - 320.0)
	_hint.size = Vector2(hw, 40)
	_hint.position = Vector2((u.x - hw) * 0.5, u.y - BOT - _ins.w - 50.0)
	_tut.place(_ins.x, TOP + 20.0)
	_place_toasts()


## The bar is only as long as the army needs.
func _fit_bar() -> void:
	var step := SquadCards.CARD.x + SquadCards.GAP
	var most := int((_cards_at.y - _cards_at.x - 14.0 + SquadCards.GAP) / step)
	var n := clampi(ceili(cards.items.size() / 2.0), 2, most)
	cards.size.x = n * step - SquadCards.GAP
	var w := _cards_at.x + n * step + 10.0
	_put(_bottom, Rect2(0, root.size.y - BOT - _ins.w, w if w < _cards_at.y - 30.0 else root.size.x, BOT + _ins.w))


func _place_toasts() -> void:
	var u := root.size
	var y := TOP + 12.0
	for g: Gauge in [_boss, _gate, _hall]:
		if g.visible:
			y += g.custom_minimum_size.y + 14.0
	if _arrow.at_top(_free()):
		y += 62.0
	var w := minf(460.0, u.x - 2.0 * 270.0)
	_put(_toasts, Rect2((u.x - w) * 0.5, y, w, 0))


## Field area without bars and panels, in interface units.
func _free() -> Rect2:
	var top := TOP + 6.0
	for g: Gauge in [_boss, _gate, _hall]:
		if g.visible:
			top += g.custom_minimum_size.y + 14.0
	var side := 262.0
	var u := root.size
	return Rect2(_ins.x + side, top, u.x - _ins.x - _ins.z - side * 2.0, u.y - top - BOT - _ins.w - 56.0)


# ---------------------------------------------------------------- input

func _input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		var k := (e as InputEventKey).physical_keycode
		if k == KEY_ESCAPE:
			handle_escape()
			get_viewport().set_input_as_handled()
		elif k == KEY_M and not has_dialog():
			open_map()
			get_viewport().set_input_as_handled()
		elif k in [KEY_N, KEY_TAB] and _city == null and not has_dialog():
			open_city()
			get_viewport().set_input_as_handled()
		elif k == KEY_B and not has_dialog():
			toggle_build_menu()
			get_viewport().set_input_as_handled()


# ---------------------------------------------------------------- refresh

func _process(dt: float) -> void:
	_t += dt
	_attack_mute -= dt
	_acc += dt
	if _acc >= 0.1:
		_acc = 0.0
		_refresh()
	_run_toasts(dt)
	if _tip_delay > 0.0:
		_tip_delay -= dt
		if _tip_delay <= 0.0:
			_show_tip()
	_check_tip()
	_refresh_name_box()
	if _tip.visible and _touch():
		_tip_age += dt
		if _tip_age > 3.0 or str(_b("mode", "")) != "":
			_tip_mute = _tip_owner
			_hide_tip()
	if Game.battle != null:
		var was := _arrow.visible
		_arrow.aim(Game.battle, _free(), _s, _next_name())
		if was != _arrow.visible:
			_place_toasts()
	if _tip_owner is Control and not (_tip_owner as Control).is_visible_in_tree():
		_hide_tip()
	var pulse := 0.8 if Game.settings.reduced_motion else 0.60 + 0.40 * sin(_t * 4.0)
	_tree_glow.modulate.a = pulse
	_build_glow.modulate.a = pulse
	_army_glow.modulate.a = pulse
	_city_glow.modulate.a = pulse


func _touch() -> bool:
	return bool(_b("touch_ui", false))


func _next_name() -> String:
	var d := str(_ask("goal_district", [], ""))
	return "d_" + d if d != "" else ""


func _refresh() -> void:
	if _top == null or _tip == null:
		return
	_refresh_top()
	_bottom.visible = not _selected().is_empty()
	_refresh_info()
	_refresh_menu()
	_refresh_ring()
	_refresh_boosts()
	_refresh_cards()
	_refresh_track()
	var mode := str(_b("mode", ""))
	_hint.visible = mode != "" and not _tip.visible
	if mode != "":
		_hint_l.say((("hud_flat_hint" if str(_b("place_kind", "")) == "flatten" else "hud_place_hint") if mode == "place" else "hud_amove_hint") + ("_t" if _touch() else ""))
	var btns := _touch()
	_hint_ok.visible = btns and mode == "place"
	_hint_no.visible = btns
	_hint.mouse_filter = Control.MOUSE_FILTER_STOP if btns else Control.MOUSE_FILTER_IGNORE
	if _hint.visible:
		_hint.size.y = _hint.get_combined_minimum_size().y
		_hint.position.y = root.size.y - low() - _hint.size.y - 8.0
	_paused_l.visible = bool(_b("paused", false)) and not has_dialog()
	_tut.refresh()


func _refresh_top() -> void:
	var res: Dictionary = _sv("res", {})
	var income: Dictionary = _sv("income", {})
	for k: String in RES_ORDER:
		var d: Dictionary = _res[k]
		(d.v as FitLabel).raw(UiTheme.short_num(float(res.get(k, 0))))
		var inc := float(income.get(k, 0))
		(d.inc as FitLabel).raw("" if inc == 0.0 else UiTheme.t("per_s", [UiTheme.per_s(inc)]))
		(d.v as FitLabel).position.y = 6.0 if inc == 0.0 else 1.0
		var more := inc - float(_last_income.get(k, inc))
		if more >= 0.5 and _t > 1.0:                  # an upgrade: say for two seconds what it brings
			(_gains[k] as FitLabel).say("gain_s", [UiTheme.per_s(more)])
			(_gains[k] as FitLabel).visible = true
			(_gains[k] as FitLabel).set_meta("until", _t + 2.2)
		elif (_gains[k] as FitLabel).visible and _t > float((_gains[k] as FitLabel).get_meta("until")):
			(_gains[k] as FitLabel).visible = false
		_last_income[k] = inc
	var pop := int(_sv("pop", 0))
	var cap := int(_sv("pop_cap", 0))
	(_pop.v as FitLabel).raw("%d/%d" % [pop, cap])
	(_pop.v as FitLabel).add_theme_color_override("font_color", UiTheme.WARN if cap > 0 and pop >= cap - 5 else UiTheme.TEXT)
	(_pop.inc as FitLabel).raw("")
	(_pop.v as FitLabel).position.y = 6
	var o: Array = _ask("objective", [], [])
	if o.size() >= 1 and not _tut.visible:          # one teacher at a time
		_obj.say(str(o[0]), o[1] if o.size() > 1 else [])
	else:
		_obj.raw("")
	var pts := int(_sv("points", 0))
	_tree_btn.raw(UiTheme.t("hud_level_s", [int(_sv("level", 1))]))
	_tree_glow.visible = pts > 0
	if _sim() != null:
		_city_btn.raw("%d%%" % roundi(float(_ask("seen_part", [], 0.0)) * 100.0))
	_city_glow.visible = _tut.wants("map")
	var paused: bool = _b("paused", false)
	_pause_btn.icon = UiTheme.small_icon("play" if paused else "pause", 22)
	_speed_btn.choose_thin(float(_b("speed", 1.0)) > 1.2)


## What works for us right now, with the time it has left.
func _refresh_boosts() -> void:
	var on: Dictionary = _sv("boosts", {})
	for c in _boosts.get_children():
		if not on.has(c.name):
			_boosts.remove_child(c)
			c.queue_free()
	for n: String in on:
		var c: Control = _boosts.get_node_or_null(n)
		if c == null:
			c = PanelContainer.new()
			c.name = n
			c.add_theme_stylebox_override("panel", UiTheme.tip_box(5.0))
			c.mouse_filter = Control.MOUSE_FILTER_STOP
			var chip := StatChip.new(UiTheme.icon("bo_" + n), "", 34, 18, UiTheme.GOLD_HI)
			c.add_child(chip)
			c.mouse_entered.connect(func() -> void: _tip_for(c, func() -> Dictionary: return {"title": "bo_" + n, "desc": "bo_%s_d" % n}))
			c.mouse_exited.connect(func() -> void: _tip_off(c))
			_boosts.add_child(c)
		var l: Label = (c.get_child(0) as StatChip).val
		l.text = UiTheme.clock(float(on[n]))
		l.add_theme_color_override("font_color", UiTheme.WARN if float(on[n]) < 20.0 else UiTheme.GOLD_HI)
	_boosts.position = Vector2(_ins.x + 8.0, _tut.position.y + (_tut.size.y + 8.0 if _tut.visible else 0.0))


func _selected() -> Array:
	var sq: Dictionary = _sv("squads", {})
	var out: Array = []
	for id: Variant in _b("sel", []):
		if sq.has(id):
			out.append(sq[id])
	return out


func _sel_building() -> Object:
	var id := int(_b("sel_building", -1))
	var bl: Dictionary = _sv("buildings", {})
	return bl[id] if id >= 0 and bl.has(id) else null


## The enemy squad that was clicked while nothing of ours is selected.
func _looked_at() -> Object:
	return _sv("squads", {}).get(int(_b("focus_sq", -1))) if _selected().is_empty() and _sel_building() == null else null


static func _unit_name(s: Object) -> String:
	return "u_" + str(s.kind)


func _refresh_info() -> void:
	var sel := _selected()
	var sig := ""
	var chips: Array = []
	_stars.visible = false
	if not sel.is_empty():
		var q: Object = sel[0]
		var d: Dictionary = Defs.UNITS.get(q.kind, {})
		_portrait.texture = UiTheme.unit_tex(q.kind, 78.0 / 90.0)
		var n := 0
		var n0 := 0
		var hp := 0.0
		for s: Object in sel:
			n += (s.units as Array).size()
			n0 += int(s.size0)
			hp += float(_ask("squad_hp", [s.id], 1.0))
		hp /= sel.size()
		if sel.size() == 1:
			_name.say(_unit_name(q))
			_sub.say("rank_%d" % clampi(int(q.rank), 0, 3))
			_stars.visible = true
			for i in 3:
				(_stars.get_child(i) as TextureRect).texture = UiTheme.icon("star" if i < int(q.rank) else "star_empty")
			if q.from >= 0:
				_sub.say("hud_scout")
			if n0 > 1:
				chips.append(["res_pop", "%d/%d" % [n, n0]])
			if int(d.get("heal", 0)) > 0:
				chips.append(["cross", str(d.heal)])
			elif int(d.get("atk", 0)) > 0:
				chips.append(["sword", str(d.atk)])
			chips.append(["hold", str(d.get("armor", 0))])
			if int(d.get("range", 0)) > 0:
				chips.append(["bow", str(d.range)])
		else:
			_name.say("hud_squads_n", [sel.size()])
			_sub.say("u_" + str(q.kind))
			chips.append(["res_pop", "%d/%d" % [n, n0]])
		_hp.put(hp, UiTheme.GOOD if hp > 0.55 else (UiTheme.WARN if hp > 0.28 else UiTheme.BAD))
		_hp.label.raw("%d%%" % ceili(hp * 100.0))
	sig += str(chips)
	if sig != _stats_sig:
		_stats_sig = sig
		for c in _stats.get_children():
			c.queue_free()
		_stats.add_theme_constant_override("separation", 9 if chips.size() < 4 else 5)
		for c: Array in chips:
			_stats.add_child(StatChip.new(UiTheme.icon(c[0]), c[1], 20 if chips.size() < 4 else 15, 16 if chips.size() < 4 else 13))



## The building as it will stand on the map.
func _photo(kind: String) -> Texture2D:
	return Sprites.building(str(Defs.BUILDINGS[kind].sprite)).tex


# ---------------------------------------------------------------- what can be built

func _refresh_menu() -> void:
	var on := bool(_b("build_open", false)) and not has_dialog() and str(_sv("state", "")) != "finale"
	_menu.visible = on
	_army_glow.visible = _tut.wants("army")
	_build_glow.visible = _tut.wants("build") and not on
	if on:
		_menu.put(_cmds_build())
		_menu.position = Vector2(_build_btn.position.x + COL_W - _menu.size.x, _build_btn.position.y - _menu.size.y - 8.0).round()


# ---------------------------------------------------------------- the circle around what is selected

func _refresh_ring() -> void:
	var b := Game.battle
	var k := ""
	var box := Rect2()
	var list: Array = []
	var about := {}
	var men := _selected()
	var bl := _sel_building()
	var foe := _looked_at()
	if b == null or str(_b("mode", "")) != "" or has_dialog() or str(_sv("state", "")) == "finale":
		pass
	elif not men.is_empty() and bool(_b("ring_on", false)):
		k = "s%s" % str(_b("sel", []))
		for s: Object in men:
			if (s.units as Array).is_empty():
				continue
			var at := Iso.to(s.center)
			var r := Rect2(at + Vector2(-30, -56), Vector2(60, 70)) if int(s.size0) > 1 else _unit_box(s.units[0])
			box = r if not box.has_area() else box.merge(r)
		if box.size.x > 420.0 or box.size.y > 300.0:                # spread out: around the first of them
			box = _unit_box((men[0].units as Array)[0])
		list = _cmds_army(men)
		about = {"walks": true}
	elif bl != null:
		k = "b%d" % bl.id
		var i := Sprites.building(Defs.sprite_of(bl.kind))
		var up: float = minf(i.f.y * 0.8, 170.0)
		var d: Dictionary = Defs.BUILDINGS[bl.kind]
		var o := Iso.to(bl.pos)
		var w := Iso.half(bl.kind)
		box = Rect2(o.x - w, o.y - up, w * 2.0, up + w * 0.55)
		if bl.team == 0:
			list = _cmds_building(bl)
		about = _about(bl, d)
	elif foe != null and not (foe.units as Array).is_empty():
		k = "f%d" % foe.id
		box = _unit_box(foe.units[0])
		var u: Dictionary = Defs.UNITS[foe.kind]
		about = {"title": UiTheme.t(_unit_name(foe)), "sub": UiTheme.t("hud_foe"), "col": Color(1.0, 0.55, 0.42), "walks": true, "bar": float(_ask("squad_hp", [foe.id], 1.0)), "bar_col": UiTheme.BAD,
			"chips": [["res_pop", str((foe.units as Array).size())], ["sword", str(u.atk)], ["hold", str(u.armor)]]}
	_ring.put(k, box, list, about)


func _unit_box(u: Object) -> Rect2:
	var p := Iso.to(u.prev.lerp(u.pos, float(_b("alpha", 1.0))))
	var g: float = Defs.UNITS[u.kind].get("scale", 1.0)
	return Rect2(p + Vector2(-16, -46) * g, Vector2(32, 56) * g)


## The plate under a building: name, what it is doing, what it brings.
func _about(bl: Object, d: Dictionary) -> Dictionary:
	var a := {"title": UiTheme.t("b_" + str(bl.kind)), "sub": "", "chips": []}
	var f := clampf(float(bl.hp) / maxf(float(bl.max_hp), 1.0), 0.0, 1.0)
	if bl.team != 0:
		a.col = Color(1.0, 0.55, 0.42)
		a.sub = UiTheme.t("hud_enemy")
		a.bar = f
		a.bar_col = UiTheme.BAD
		return a
	if float(bl.progress) < 1.0:
		a.sub = UiTheme.t("hud_building", ["%d%%" % int(float(bl.progress) * 100.0)])
		a.bar = float(bl.progress)
		a.bar_col = UiTheme.GOLD_HI
		return a
	a.sub = UiTheme.t("hud_rich" if bl.rich else "hud_tier", [int(bl.tier) + 1])
	var qu: Array = bl.queue
	if not qu.is_empty():
		a.sub = UiTheme.t("hud_trains", ["@u_" + str(qu[0]), qu.size()])
		a.bar = float(bl.train_t)
		var id: int = bl.id
		a.off = {"id": "ct", "tex": UiTheme.icon("cancel"), "act": func() -> void: _act("cancel_train", [id]), "tip": {"title": "cmd_cancel_train", "desc": "cmd_cancel_train_d"}}
	elif not (bl.paid_up as Dictionary).is_empty():
		a.sub = UiTheme.t("hud_upgrading", ["%d%%" % int(float(bl.work) * 100.0)])
		a.bar = float(bl.work)
		a.bar_col = UiTheme.GOLD_HI
		var id: int = bl.id
		a.off = {"id": "cu", "tex": UiTheme.icon("cancel"), "act": func() -> void: _act("cancel_upgrade", [id]), "tip": {"title": "cap_cancel", "desc": "cmd_cancel_upgrade_d"}}
	elif bl.mend:
		a.sub = UiTheme.t("hud_repairs", ["%d%%" % ceili(f * 100.0)])
		a.bar = f
		a.bar_col = UiTheme.GOLD_HI
	elif f < 0.995:
		a.sub = UiTheme.t("hover_one", [ceili(f * 100.0)])
		a.bar = f
		a.bar_col = UiTheme.GOOD if f > 0.55 else (UiTheme.WARN if f > 0.28 else UiTheme.BAD)
	var pr: Dictionary = _ask("prod", [bl.id], {})
	for k: String in pr:
		if float(pr[k]) != 0.0:
			a.chips.append(["res_" + k, UiTheme.t("per_s", [UiTheme.per_s(float(pr[k]))])])
	if int(d.get("pop", 0)) > 0:
		a.chips.append(["res_pop", str(int(d.pop))])
	return a


## The price as the arc shows it: what is missing is red.
func _price(cost: Dictionary) -> Array:
	var res: Dictionary = _sv("res", {})
	var a: Array = []
	for k: String in RES_ORDER:
		if int(cost.get(k, 0)) > 0:
			a.append(["res_" + k, str(roundi(float(cost[k]))), Color(1.0, 0.45, 0.36) if float(res.get(k, 0)) < float(cost[k]) else UiTheme.TEXT])
	return a


## A blocked button says in a word why. Money needs none: the price is red.
func _why(s: Dictionary) -> Dictionary:
	var e := str(s.get("block", ""))
	if e != "" and not e in ["err_gold", "err_food", "err_wood", "err_stone"]:
		s.cap = UiTheme.t("why_" + ("err_locked" if e.begins_with("err_locked") else e).substr(4))
		s.cap_col = Color(1.0, 0.62, 0.42)
	return s


func _cmds_build() -> Array:
	var a: Array = []
	for k: String in Defs.build_list():
		var d: Dictionary = Defs.BUILDINGS[k]
		var block := str(_ask("build_block", [k], ""))
		a.append(_why({"id": "b:" + k, "tex": _photo(k), "bright": true, "price": _price(d.get("cost", {})), "block": _lock(block, d), "active": str(_b("mode", "")) == "place" and str(_b("place_kind", "")) == k,
			"act": func() -> void: _act("start_placement", [k]), "glow": _tut.wants("build:" + k), "fresh": int(d.get("from", 0)) > 0 and int(d.from) == Defs.stage_no() and not _has_building(k),
			"tip": {"title": "b_" + k, "desc": "b_%s_d" % k, "cost": d.get("cost", {}), "time": d.get("time", 0.0), "prod": d.get("prod", {}), "warn": _lock(block, d)}}))
	var poor := str(_ask("build_block", ["flatten"], ""))
	a.append(_why({"id": "b:flatten", "tex": UiTheme.icon("flatten"), "bright": true, "price": _price(Defs.FLAT.cost), "block": poor, "active": str(_b("mode", "")) == "place" and str(_b("place_kind", "")) == "flatten",
		"act": func() -> void: _act("start_placement", ["flatten"]), "tip": {"title": "b_flatten", "desc": "b_flatten_d", "cost": Defs.FLAT.cost, "warn": poor}}))
	return a


func _has_building(k: String) -> bool:
	for x: Object in (_sv("buildings", {}) as Dictionary).values():
		if x.kind == k and x.team == 0:
			return true
	return false


func _lock(block: String, d: Dictionary) -> String:
	if block == "err_locked" and d.has("unlock"):
		return "err_locked_" + str(d.unlock)
	return block


## Five choices at most. DYSON has his own gifts, squads have theirs, and a mixed army gets what both can do.
func _cmds_army(men: Array) -> Array:
	var a: Array = [
		{"id": "amove", "tex": UiTheme.icon("amove"), "key": "F", "active": str(_b("mode", "")) == "attack_move", "act": func() -> void: _act("set_attack_move"),
			"tip": {"title": "cmd_amove", "desc": "cmd_amove_d", "key": "F"}},
		{"id": "hold", "tex": UiTheme.icon("hold"), "key": "H", "active": _all_order("hold"), "act": func() -> void: _act("hold"), "tip": {"title": "cmd_hold", "desc": "cmd_hold_d", "key": "H"}}]
	var kings := men.filter(func(s: Object) -> bool: return s.kind == "dyson").size()
	if kings == men.size():
		var cd := float(_sv("roar_cd", 0.0))
		var full := float(Defs.ROAR.cd) + (float(Defs.TREE.cmd3.fx.roar_cd) if (_sv("tree", {}) as Dictionary).has("cmd3") else 0.0)
		var ch := int((_sv("items", {}) as Dictionary).get("yablaka", 0))
		var none := "" if ch > 0 else ("err_yab" if (_sv("captured", []) as Array).has("townhall") else "cmd_yab_none")
		var pts := int(_sv("points", 0))
		a.append_array([
			{"id": "roar", "tex": UiTheme.icon("roar"), "key": "R", "cd": cd / maxf(full, 1.0), "count": str(ceili(cd)) if cd > 0.0 else "", "act": func() -> void: _act("roar"), "tip": {"title": "cmd_roar", "desc": "cmd_roar_d", "key": "R"}},
			{"id": "yab", "tex": UiTheme.icon("yablaka"), "key": "Y", "count": str(ch) if ch > 0 else "", "block": none, "act": func() -> void: _act("use_item", ["yablaka"]), "tip": {"title": "cmd_yab", "desc": "cmd_yab_d", "key": "Y", "warn": none}},
			{"id": "tree", "tex": UiTheme.icon("star"), "count": str(pts) if pts > 0 else "", "glow": pts > 0, "act": open_tree, "tip": {"title": "tree_title", "desc": "hud_level_s_d"}}])
		return a
	a.append({"id": "stop", "tex": UiTheme.icon("stop"), "key": "X", "act": func() -> void: _act("stop"), "tip": {"title": "cmd_stop", "desc": "cmd_stop_d", "key": "X"}})
	if kings == 0:
		if men.any(func(s: Object) -> bool: return s.from < 0 and (s.units as Array).size() > 1):
			a.append({"id": "scout", "tex": UiTheme.icon("scout"), "key": "G", "act": func() -> void: _act("send_one"), "glow": _tut.wants("scout"), "tip": {"title": "cmd_scout", "desc": "cmd_scout_d", "key": "G"}})
		if men.any(func(s: Object) -> bool: return s.from >= 0):
			a.append({"id": "rejoin", "tex": UiTheme.icon("rejoin"), "key": "J", "act": func() -> void: _act("rejoin"), "tip": {"title": "cmd_rejoin", "desc": "cmd_rejoin_d", "key": "J"}})
	return a


func _all_order(o: String) -> bool:
	var sel := _selected()
	for s: Object in sel:
		var v: Variant = s.get("order")
		var name := str(v.get("type", v.get("kind", ""))) if v is Dictionary else str(v)
		if name != o:
			return false
	return not sel.is_empty()


func _cmds_building(bl: Object) -> Array:
	var d: Dictionary = Defs.BUILDINGS.get(bl.kind, {})
	var a: Array = []
	var id: int = bl.id
	var back := _price(_ask("refund", [id], {}))
	for c: Array in back:
		c[1] = "+" + str(c[1])
		c[2] = UiTheme.GOOD
	var dem := {"id": "dem", "tex": UiTheme.icon("demolish"), "price": back, "act": func() -> void: open(Dialogs.confirm("cmd_demolish_ask", func() -> void: _act("demolish", [id]), "cmd_demolish")),
		"tip": {"title": "cmd_demolish", "desc": "cmd_demolish_d"}}
	if float(bl.progress) < 1.0:
		return [dem]
	var qu: Array = bl.queue
	for k: String in Defs.trains(bl.kind):
		var block := str(_ask("train_block", [id, k], ""))
		var n := qu.count(k)
		a.append(_why({"id": "t:" + k, "tex": UiTheme.unit_tex(k), "photo": UiTheme.has_portrait(k), "price": _price(_ask("unit_cost", [k], Defs.UNITS[k].get("cost", {}))), "block": block, "count": str(n) if n > 0 else "",
			"progress": float(bl.train_t) if not qu.is_empty() and qu[0] == k else 0.0, "act": func() -> void: _act("train", [id, k]), "glow": _tut.wants("train:" + k),
			"tip": {"title": "u_" + k, "desc": "u_%s_d" % k, "cost": _ask("unit_cost", [k], Defs.UNITS[k].get("cost", {})), "time": Defs.UNITS[k].get("time", 0.0), "pop": Defs.UNITS[k].get("pop", 0),
				"unit": k, "warn": block}}))
	if d.get("smith", false):
		var todo := Defs.GEAR.keys().filter(func(g: String) -> bool: return Defs.open(Defs.GEAR[g]) and not (_sv("gear", {}) as Dictionary).has(g))
		var shut := todo.filter(func(g: String) -> bool: return str(_ask("gear_block", [g], "")) == "err_locked")
		for g: String in (todo.filter(func(q: String) -> bool: return not q in shut) + shut).slice(0, 3):        # what is forged makes room for the next
			var block := str(_ask("gear_block", [g], ""))
			a.append(_why({"id": "g:" + g, "price": _price(Defs.GEAR[g].cost), "tex": UiTheme.icon(UiTheme.GEAR_ICON.get(g, "gear")), "block": _lock(block, Defs.GEAR[g]), "act": func() -> void: _act("buy_gear", [g]),
				"tip": {"title": "g_" + g, "desc": "g_%s_d" % g, "cost": Defs.GEAR[g].cost, "warn": _lock(block, Defs.GEAR[g])}}))
	var up: Dictionary = _ask("upgrade_cost", [id], {})
	var bad := str(_ask("upgrade_block", [id], ""))
	if d.has("cost") and not d.get("smith", false):
		a.append(_why({"id": "up", "tex": UiTheme.icon("upgrade"), "price": _price(up), "block": bad, "progress": float(bl.work), "act": func() -> void: _act("upgrade", [id]),
			"tip": {"title": "cmd_upgrade", "desc": "cmd_upgrade_max" if bad == "err_max" else "cmd_upgrade_d", "dargs": [] if bad == "err_max" else [int(bl.tier) + 2], "cost": up, "warn": "" if bad == "err_max" else bad}}))
	var fix: Dictionary = _ask("repair_cost", [id], {})
	if not fix.is_empty() and not bl.mend:                     # damaged: mending comes before moving
		a.append({"id": "fix", "tex": UiTheme.icon("build"), "price": _price(fix), "block": _first_missing(fix), "act": func() -> void: _act("repair", [id]), "tip": {"title": "cmd_repair", "desc": "cmd_repair_d", "cost": fix}})
	elif _ask("can_move", [bl], false):
		a.append({"id": "move", "tex": UiTheme.icon("move"), "cap": UiTheme.t("cap_move"), "act": func() -> void: _act("start_move", [id]), "tip": {"title": "cmd_move", "desc": "cmd_move_d"}})
	if not bl.kind in ["camp", "humanhall"]:
		a.append(dem)
	return a


func _first_missing(cost: Dictionary) -> String:
	var res: Dictionary = _sv("res", {})
	for k: String in cost:
		if float(res.get(k, 0)) < float(cost[k]):
			return "err_" + k
	return ""


# ---------------------------------------------------------------- squad cards

func _refresh_cards() -> void:
	var sq: Dictionary = _sv("squads", {})
	var sel: Array = _b("sel", [])
	var groups: Dictionary = _b("groups", {}) if _b("groups", {}) is Dictionary else {}
	var a: Array = []
	for id: Variant in sq:
		var s: Object = sq[id]
		if s.team != 0:
			continue
		if (s.units as Array).is_empty() and s.kind != "dyson":
			continue
		var g := 0
		for k: Variant in groups:
			if (groups[k] as Array).has(id):
				g = int(k)
		a.append({"id": int(id), "kind": str(s.kind), "n": (s.units as Array).size(), "n0": int(s.size0), "hp": snappedf(float(_ask("squad_hp", [id], 1.0)), 0.02),
			"rank": int(s.rank), "sel": sel.has(id), "group": g, "lone": s.from >= 0})
	a.sort_custom(func(p: Dictionary, q: Dictionary) -> bool:
		if (p.kind == "dyson") != (q.kind == "dyson"): return p.kind == "dyson"
		if (p.n0 > 1) != (q.n0 > 1): return p.n0 > 1
		return p.id < q.id)
	cards.set_items(a)
	_fit_bar()
	_army_btn.visible = not a.is_empty()


func card_clicked(id: int, twice: bool, add: bool) -> void:
	var ids: Array = [id]
	if add:
		ids = (_b("sel", []) as Array).duplicate()
		if ids.has(id):
			ids.erase(id)
		else:
			ids.append(id)
	_act("select_squads", [ids])
	if twice:
		_act("focus_squad", [id])


func card_tip(d: Dictionary) -> void:
	if d.is_empty():
		_tip_off(cards)
	else:
		_tip_for(cards, func() -> Dictionary: return {"title": "u_" + str(d.kind), "desc": "u_%s_d" % d.kind, "unit": d.kind, "note": "rank_%d" % clampi(int(d.rank), 0, 3)}, true)


# ---------------------------------------------------------------- objectives and bars

func _refresh_track() -> void:
	var cap: Array = _sv("captured", [])
	var stage: Dictionary = _sv("stage", {})
	var gate := float(_sv("gate_hp", 1.0))
	var boss := float(_sv("boss_hp", -1.0))
	var hall := float(_sv("hall_hp", 1.0))
	var hold := float(_sv("hold_left", 0.0))
	var next := ""
	for d: String in Defs.DISTRICT_ORDER:
		var r: Array = _track_rows[d]
		var im := r[0] as TextureRect
		var n := r[1] as FitLabel
		var st := r[2] as FitLabel
		var known := bool(_ask("district_seen", [d], true))
		n.say("d_" + d if known else "obj_unknown")
		if not known:
			im.texture = UiTheme.icon("lock")
			_tint(n, UiTheme.MUTED)
			st.raw("")
			if next == "":
				next = d
		elif cap.has(d):
			im.texture = UiTheme.icon("check")
			_tint(n, UiTheme.GOOD)
			st.say("obj_done")
		elif next == "":
			next = d
			im.texture = UiTheme.icon("amove")
			_tint(n, UiTheme.GOLD_HI)
			if d == "townhall":
				st.say("stage_th_0" if gate > 0.0 else ("stage_th_1" if boss != 0.0 else "stage_th_2"))
			else:
				st.say("stage_%d" % clampi(int(stage.get(d, 0)), 0, 1))
		else:
			im.texture = UiTheme.icon("lock")
			_tint(n, UiTheme.MUTED)
			st.say("obj_locked")
	mini.target = NextArrow.target(_sim())
	_hold.visible = hold > 0.0 and next != ""
	if _hold.visible:
		var full := float(Defs.DISTRICTS[next].hold)
		_hold.put(hold / maxf(full, 1.0), UiTheme.BLUE)
		_hold.label.say("bar_hold", [UiTheme.clock(hold)])
	_odds.visible = next != "" and bool(_ask("district_seen", [next], true)) and str(_sv("state", "")) == "play" and hold <= 0.0 and _sim() != null and _sim().has_method("power_hint")
	if _odds.visible:
		var key := str(_ask("power_hint", [next], ""))
		_odds.visible = key != ""
		_odds.say(key)
		_tint(_odds, {"hint_weak": UiTheme.BAD, "hint_even": UiTheme.WARN, "hint_strong": UiTheme.GOOD}.get(key, UiTheme.MUTED))
	var gr := float(_sv("grace", 0.0))
	_grace.visible = gr > 0.0 and hold <= 0.0 and str(_sv("state", "")) != "won"
	if gr > 0.0:
		_grace.say("hud_grace", [UiTheme.clock(gr)])
	var siege := next == "townhall"
	var before := [_boss.visible, _gate.visible, _hall.visible]
	_boss.visible = siege and boss > 0.0
	_boss.put(maxf(boss, 0.0), Color(0.80, 0.20, 0.14))
	_gate.visible = siege and gate > 0.0 and gate < 1.0
	_gate.put(gate, Color(0.62, 0.55, 0.44))
	_hall.visible = siege and hall > 0.0 and hall < 1.0
	_hall.put(hall, Color(0.80, 0.42, 0.16))
	if before != [_boss.visible, _gate.visible, _hall.visible]:
		_place_toasts()
	var need := _track.get_combined_minimum_size().y
	if absf(_track.size.y - need) > 0.5:
		_track.size = Vector2(250, need)


func _tint(l: Label, c: Color) -> void:
	if l.get_theme_color("font_color") != c:
		l.add_theme_color_override("font_color", c)


# ---------------------------------------------------------------- toasts

func _on_attack(pos: Vector2) -> void:
	mini.ping(pos)
	if _attack_mute <= 0.0:
		_attack_mute = 14.0
		show_toast("toast_attack", [], "warn")


func _run_toasts(dt: float) -> void:
	for c in _toasts.get_children():
		var left := float(c.get_meta("left")) - dt
		c.set_meta("left", left)
		c.modulate.a = clampf(left / 0.35, 0.0, 1.0) * clampf((TOAST_SHOW - left) / 0.15, 0.0, 1.0)
		if left <= 0.0:
			c.queue_free()
	if _toast_q.is_empty() or _toasts.get_child_count() >= 3:
		return
	var q: Array = _toast_q.pop_front()
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UiTheme.tip_box(7.0))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.set_meta("left", TOAST_SHOW)
	p.modulate.a = 0.0
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 8)
	p.add_child(h)
	h.add_child(UiTheme.image(UiTheme.icon({"good": "star", "warn": "horn"}.get(q[2], "army")), 24))
	var l := UiTheme.label(q[0], 18, {"good": UiTheme.GOLD_HI, "warn": UiTheme.WARN}.get(q[2], UiTheme.TEXT), HORIZONTAL_ALIGNMENT_CENTER, q[1])
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(l)
	var pad := Control.new()
	pad.custom_minimum_size.x = 24
	h.add_child(pad)
	_toasts.add_child(p)


# ---------------------------------------------------------------- tooltips

var _tip_get: Callable
var _name_box: PanelContainer
var _name_l: FitLabel
var _name_s: FitLabel


## Exit events get lost when a button changes under the pointer or the pointer leaves the window, so the rule is simple:
## a tooltip lives only while the pointer is over the thing it describes.
func _check_tip() -> void:
	if _touch() or not _tip_owner is Control:
		return
	var o := _tip_owner as Control
	var on := _in_window and o.is_visible_in_tree() and not has_dialog() and o.get_global_rect().has_point(o.get_global_mouse_position())
	if on and o == cards:
		on = cards.at(cards.get_local_mouse_position()) >= 0
	if on and o is CmdButton:
		on = not (o as CmdButton).spec.is_empty()
	if not on:
		_hide_tip()


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_MOUSE_EXIT or what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_in_window = false
	elif what == NOTIFICATION_WM_MOUSE_ENTER:
		_in_window = true


## Small box beside the pointer: what stands under it.
func _refresh_name_box() -> void:
	var b := Game.battle
	var on := false
	if b != null and _in_window and not _touch() and str(b.mode) == "" and not has_dialog():
		var sq: Object = b.sim.squads.get(b.hover_sq)
		var bl: Object = b.sim.buildings.get(b.hover_b)
		if bl != null and bl.id == b.sel_building or sq != null and sq.id == b.focus_sq:
			pass                          # its plate is open already
		elif sq != null:
			on = true
			_name_l.say(_unit_name(sq))
			var hp := ceili(b.sim.squad_hp(sq.id) * 100.0)
			var iron: bool = Defs.UNITS[sq.kind].get("iron", false)
			var gob: bool = Defs.UNITS[sq.kind].get("folk", "") == "goblin"
			if int(sq.size0) > 1:
				_name_s.say("hover_squad" if sq.team == 0 else "hover_irons" if iron else "hover_goblins" if gob else "hover_foes", [(sq.units as Array).size(), hp])
			else:
				_name_s.say("hover_one" if sq.team == 0 else "hover_iron" if iron else "hover_goblin" if gob else "hover_foe", [hp])
			_tint(_name_l, UiTheme.GOLD_HI if sq.team == 0 else Color(1.0, 0.55, 0.42))
		elif bl != null:
			on = true
			_name_l.say("b_" + str(bl.kind))
			if float(bl.progress) < 1.0:
				_name_s.say("hud_building", ["%d%%" % int(float(bl.progress) * 100.0)])
			else:
				_name_s.say("hover_one" if bl.team == 0 or Defs.sprite_of(bl.kind).begins_with("cy_") else "hover_goblin" if Defs.sprite_of(bl.kind).begins_with("g_") else "hover_foe", [ceili(100.0 * float(bl.hp) / maxf(1.0, float(bl.max_hp)))])
			_tint(_name_l, UiTheme.GOLD_HI if bl.team == 0 else Color(1.0, 0.55, 0.42))
	_name_box.visible = on
	if not on:
		return
	var f := UiTheme.font_bold()
	var w := maxf(f.get_string_size(_name_l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x, f.get_string_size(_name_s.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x) + 34.0
	_name_box.size = Vector2(w, 0)
	var m := root.get_local_mouse_position()
	var p := m + Vector2(20, 18)
	if p.x + w > root.size.x - 6.0:
		p.x = m.x - w - 12.0
	p.y = minf(p.y, root.size.y - low() - _name_box.size.y - 4.0)
	_name_box.position = p.round()


func _tip_for(o: Control, get_tip: Callable, now := false) -> void:
	if _touch() and _tip_mute == o:
		return
	_tip_mute = null
	var same := _tip_owner == o
	_tip_owner = o
	_tip_get = get_tip
	if _tip.visible and (same or now):
		_show_tip()
	elif not same or _tip_delay <= 0.0 and not _tip.visible:
		_tip_delay = 0.22


func _tip_off(o: Control) -> void:
	if _tip_mute == o:
		_tip_mute = null
	if _tip_owner == o:
		_hide_tip()


func _hide_tip() -> void:
	_tip_owner = null
	_tip_delay = 0.0
	_tip_sig = ""
	_tip_age = 0.0
	_tip.visible = false


func _show_tip() -> void:
	if not _tip_owner is Control or not _tip_get.is_valid() or has_dialog():
		_hide_tip()
		return
	var d: Dictionary = _tip_get.call()
	if d.is_empty():
		_tip.visible = false
		return
	var res: Dictionary = _sv("res", {})
	var lack := ""
	for k: String in d.get("cost", {}):
		lack += "1" if float(res.get(k, 0)) < float(d.cost[k]) else "0"
	var sig := str(d) + lack
	if sig != _tip_sig:
		_tip_sig = sig
		_fill_tip(d, res)
	var o := _tip_owner as Control
	var r := Rect2(o.global_position / _s, o.size)
	if o == cards:
		r.position.x = clampf(get_viewport().get_mouse_position().x / _s - 25.0, r.position.x, r.end.x)
		r.size.x = 50.0
	var sz := Vector2(288, _tip.get_combined_minimum_size().y)
	_tip.size = sz
	var y := r.end.y + 10.0 if r.position.y < 60.0 else minf(r.position.y, root.size.y - low()) - sz.y - 6.0
	var at := Vector2(clampf(r.get_center().x - sz.x * 0.5, 6.0, root.size.x - sz.x - 6.0), maxf(y, TOP + 6.0))
	if _tut.visible and Rect2(at, sz).intersects(_tut.get_rect()):          # the teacher stays readable, and so does the picture itself
		at.x = _tut.get_rect().end.x + 6.0
		if Rect2(at, sz).grow(2.0).intersects(r):
			at = Vector2(minf(r.end.x + 8.0, root.size.x - sz.x - 6.0), r.end.y + 34.0)
	_tip.position = at.round()
	_tip.visible = true


func _fill_tip(d: Dictionary, res: Dictionary) -> void:
	for c in _tip_v.get_children():
		_tip_v.remove_child(c)
		c.queue_free()
	var head := HBoxContainer.new()
	var tl := UiTheme.label(str(d.title), 20, UiTheme.GOLD, HORIZONTAL_ALIGNMENT_LEFT, d.get("targs", []))
	tl.add_theme_font_override("font", UiTheme.font_display())
	tl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(tl)
	var key := str(d.get("key", ""))
	if key != "":
		var kl := UiTheme.label("", 14, UiTheme.GOLD_DIM, HORIZONTAL_ALIGNMENT_RIGHT)
		kl.custom_minimum_size.x = 60
		kl.raw(UiTheme.t(key.substr(1)) if key.begins_with("@") else "[%s]" % key)
		head.add_child(kl)
	_tip_v.add_child(head)
	if d.has("unit"):
		var u: Dictionary = Defs.UNITS[d.unit]
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 10)
		if int(u.size) > 1:
			h.add_child(StatChip.new(UiTheme.icon("res_pop"), str(u.size), 18, 15))
		h.add_child(StatChip.new(UiTheme.icon("heart"), str(u.hp), 18, 15))
		if int(u.atk) > 0:
			h.add_child(StatChip.new(UiTheme.icon("sword"), str(u.atk), 18, 15))
		h.add_child(StatChip.new(UiTheme.icon("hold"), str(u.armor), 18, 15))
		if int(u.range) > 0:
			h.add_child(StatChip.new(UiTheme.icon("bow"), str(u.range), 18, 15))
		_tip_v.add_child(h)
	if str(d.get("desc", "")) != "":
		var p := UiTheme.para("", 15, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
		p.text = UiTheme.t(str(d.desc), d.get("dargs", []))
		p.custom_minimum_size.x = 260
		p.size.x = 260
		_tip_v.add_child(p)
	if d.has("prod") and not (d.prod as Dictionary).is_empty():
		var h := HBoxContainer.new()
		for k: String in d.prod:
			h.add_child(StatChip.new(UiTheme.icon("res_" + k), UiTheme.t("per_s", [UiTheme.per_s(float(d.prod[k][0]))]), 18, 15, UiTheme.GOOD))
		_tip_v.add_child(h)
	var cost: Dictionary = d.get("cost", {})
	if not cost.is_empty():
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 9)
		for k: String in cost:
			var short := float(res.get(k, 0)) < float(cost[k])
			h.add_child(StatChip.new(UiTheme.icon("res_" + k), str(roundi(float(cost[k]))), 20, 16, UiTheme.BAD if short else UiTheme.TEXT))
		if int(d.get("pop", 0)) > 0:
			h.add_child(StatChip.new(UiTheme.icon("res_pop"), str(d.pop), 20, 16))
		if float(d.get("time", 0.0)) > 0.0:
			h.add_child(StatChip.new(UiTheme.icon("hourglass"), UiTheme.t("hud_seconds", [int(d.time)]), 18, 15, UiTheme.MUTED))
		_tip_v.add_child(h)
	if str(d.get("note", "")) != "":
		_tip_v.add_child(UiTheme.label(str(d.note), 14, UiTheme.GOLD_HI))
	if str(d.get("warn", "")) != "":
		_tip_v.add_child(UiTheme.label(str(d.warn), 15, UiTheme.BAD))


func _res_tip(k: String) -> Dictionary:
	var d := {"title": "res_" + k, "desc": "res_%s_d" % k}
	var inc := float((_sv("income", {}) as Dictionary).get(k, 0))
	if k != "pop" and inc != 0.0:
		d["prod"] = {k: [inc]}
	return d


func _info_tip() -> Dictionary:
	var sel := _selected()
	if sel.size() == 1:
		return {"title": _unit_name(sel[0]), "desc": _unit_name(sel[0]) + "_d", "unit": sel[0].kind}
	return {}


# ---------------------------------------------------------------- end of the battle

func _on_won() -> void:
	if not _ended:
		_ended = true
		await get_tree().create_timer(2.4).timeout      # let the new hall stand in full view first
		if is_inside_tree() and ["rizhon", "amsterdam"].has(Defs.TOWN):
			await _tell(Defs.TOWN)
		if is_inside_tree():
			open(EndScreen.victory(self))


## Story pictures over the won battle, which waits behind them.
func _tell(tale: String) -> void:
	while _map != null or _city != null:
		await get_tree().process_frame
	var s: Control = load("res://intro/intro.tscn").instantiate()
	s.over = true
	s.tale = tale
	s.process_mode = Node.PROCESS_MODE_ALWAYS
	var l := CanvasLayer.new()
	l.layer = 13
	add_child(l)
	l.add_child(s)
	_tale = l
	get_tree().paused = true
	await s.ended
	get_tree().paused = false
	_tale = null
	l.queue_free()


func _on_lost() -> void:
	if not _ended:
		_ended = true
		open(EndScreen.defeated(self))
