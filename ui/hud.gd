class_name Hud
extends CanvasLayer
## In-game interface. Reads Game.battle and its sim ten times a second and calls battle actions; it never changes the sim.
##
## Public API for the battle scene:
##   is_over_ui(screen_pos) -> bool   true when a click at this viewport position belongs to the HUD
##   handle_escape() -> bool          closes the top dialog, cancels a mode or opens the menu (the HUD already calls it on Esc)
##   toggle_build_menu()              also on B
##   open_menu() / open_tree() / open_save() / open_load() / open_settings()
##   has_dialog() -> bool             a modal is open: world input should be ignored
##   show_toast(key, args, kind)      same as Bus.toast

const TOP := 44.0
const BOT := 154.0
const MINI_W := {"rizhon": 206.0, "amsterdam": 220.0, "bomboklat": 232.0}     # every city has its own size of map
const GRID := Vector2(62, 64)
const INFO_W := 264.0
const COL_W := 130.0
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
var _mini_box: Control
var _city_btn: FitButton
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
var _desc: TextBlock
var _stars: HBoxContainer
var _queue: HBoxContainer
var _queue_bar: Gauge
var _grid: Array[CmdButton] = []
var cards: SquadCards
var _empty: FitLabel
var _army_btn: FitButton
var _builder_btn: FitButton
var _deploy_btn: FitButton
var _deploy_glow: Panel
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
var _builder_glow: Panel
var _paused_l: FitLabel
var _tip: PanelContainer
var _tip_v: VBoxContainer
var _tip_sig := ""
var _tip_owner: Object
var _tip_delay := 0.0
var _ghost: Panel
var _tut: Tutorial
var _map: IslandMap
var _force_build := false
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
	Bus.selection_changed.connect(func() -> void:
		_force_build = false
		_refresh())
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
	for c: Control in [_top, _bottom, _mini_box, _city_btn, _track, _tut, _arrow, _hint]:
		if c != null and c.mouse_filter != Control.MOUSE_FILTER_IGNORE and c.is_visible_in_tree() and c.get_global_rect().has_point(p):
			return true
	return false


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
	if _force_build:
		_force_build = false
		_refresh()
		return true
	open_menu()
	return true


func toggle_build_menu() -> void:
	_force_build = not _force_build
	_refresh()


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
	_tree_glow = _glow_panel()
	_tree_btn.add_child(_tree_glow)
	_icon_btn("map", open_map, "menu_map")
	_pause_btn = _icon_btn("pause", func() -> void: _act("toggle_pause"), "hud_pause")
	_speed_btn = _icon_btn("fast", func() -> void: _act("set_speed", [2.0 if float(_b("speed", 1.0)) < 1.5 else 1.0]), "hud_speed")
	_icon_btn("menu", open_menu, "hud_menu")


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
	_city_btn = UiTheme.button("", open_city, 15, Vector2(84, 40))
	_city_btn.icon = UiTheme.small_icon("map", 22)
	_city_btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
	_city_btn.focus_mode = Control.FOCUS_NONE
	UiDialog._thin(_city_btn)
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
	_queue = HBoxContainer.new()
	_queue.add_theme_constant_override("separation", 3)
	_queue.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_put(_queue, Rect2(x, 95, w, 26))
	_info.add_child(_queue)
	_queue_bar = Gauge.new(9.0)
	_put(_queue_bar, Rect2(x, 123, w, 9))
	_info.add_child(_queue_bar)
	_desc = UiTheme.para("hud_nothing_d", 15, UiTheme.TEXT, HORIZONTAL_ALIGNMENT_LEFT)
	_desc.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	_put(_desc, Rect2(x, 28, w, 100))
	_info.add_child(_desc)
	# command grid
	for i in 10:
		var b := CmdButton.new()
		b.tip_wanted.connect(func(q: CmdButton, on: bool) -> void:
			if on:
				_tip_for(q, func() -> Dictionary: return q.spec.get("tip", {}))
			else:
				_tip_off(q))
		_bottom.add_child(b)
		_grid.append(b)
	cards = SquadCards.new()
	cards.hud = self
	_bottom.add_child(cards)
	_empty = UiTheme.label("hud_no_squads", 16, UiTheme.MUTED, HORIZONTAL_ALIGNMENT_CENTER)
	_bottom.add_child(_empty)
	_army_btn = _side_btn("hud_army", "army", func() -> void: _act("select_army"))
	_builder_btn = _side_btn("hud_builder", "build", _pick_builder)
	_deploy_btn = _side_btn("hud_deploy_all", "deploy", func() -> void: _act("deploy_all"))
	_deploy_glow = _glow_panel()
	_deploy_btn.add_child(_deploy_glow)
	_builder_glow = _glow_panel()
	_builder_btn.add_child(_builder_glow)


func _side_btn(key: String, ic: String, act: Callable) -> FitButton:
	var b := UiTheme.button(key, act, 17, Vector2(COL_W, 44), ic)
	b.focus_mode = Control.FOCUS_NONE
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	UiDialog._thin(b)
	b.mouse_entered.connect(func() -> void: _tip_for(b, func() -> Dictionary: return {"title": key, "desc": key + "_d"}))
	b.mouse_exited.connect(func() -> void: _tip_off(b))
	_bottom.add_child(b)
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
	_arrow = NextArrow.new()
	root.add_child(_arrow)
	root.move_child(_arrow, 0)
	_paused_l = UiTheme.title("hud_paused", 44)
	_paused_l.visible = false
	root.add_child(_paused_l)
	_tut = Tutorial.new()
	_tut.hud = self
	root.add_child(_tut)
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
	_ghost = Panel.new()
	_ghost.add_theme_stylebox_override("panel", UiTheme.glow_box())
	_ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ghost.visible = false
	_ghost.size = Vector2(56, 68)
	var gi := UiTheme.image(null, 48)
	gi.set_anchors_preset(Control.PRESET_FULL_RECT)
	_ghost.add_child(gi)
	root.add_child(_ghost)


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
	_put(_bottom, Rect2(0, u.y - BOT - _ins.w, u.x, BOT + _ins.w))
	var mw: float = MINI_W.get(Defs.TOWN, 206.0)
	_put(_mini_box, Rect2(_ins.x + 2.0, u.y - mw - _ins.w - 2.0, mw, mw))
	_put(mini, Rect2(0, 0, mw, mw))
	_put(_city_btn, Rect2(_ins.x + mw + 6.0, u.y - BOT - _ins.w - 42.0, 84, 40))
	# top bar
	var x := 6.0 + _ins.x
	var chip := 88.0 if u.x >= 1240.0 else 78.0
	for k: String in RES_ORDER + ["pop"]:
		var d: Dictionary = _pop if k == "pop" else _res[k]
		_put(d.box, Rect2(x, 0, chip, 34))
		_put(d.v, Rect2(35, 1, chip - 37, 21))
		_put(d.inc, Rect2(35, 18, chip - 37, 15))
		x += chip
	var rx := u.x - 4.0 - _ins.z
	var tops: Array = []
	for c in _top.get_children():
		if c.has_meta("top"):
			tops.append(c)
	tops.reverse()
	for c: Control in tops:
		var w := 92.0 if c == _tree_btn else 46.0
		rx -= w
		_put(c, Rect2(rx, 0, w, 44))
		rx -= 2.0
	_put(_obj, Rect2(x + 8, 2, rx - x - 16, 30))
	# bottom frame
	var y := 14.0
	x = _ins.x + mw + 14.0
	_put(_info, Rect2(x, y, INFO_W, 132))
	x += INFO_W + 12.0
	for i in _grid.size():
		_put(_grid[i], Rect2(x + (i % 5) * (GRID.x + 4.0), y + (i / 5) * (GRID.y + 4.0), GRID.x, GRID.y))
	x += 5.0 * (GRID.x + 4.0) + 8.0
	var bx := u.x - _ins.z - COL_W - 8.0
	_put(_army_btn, Rect2(bx, y, COL_W, 44))
	_put(_builder_btn, Rect2(bx, y + 44, COL_W, 44))
	_put(_deploy_btn, Rect2(bx, y + 88, COL_W, 44))
	var step := SquadCards.CARD.x + SquadCards.GAP
	var cw := floorf((bx - x - 14.0 + SquadCards.GAP) / step) * step - SquadCards.GAP
	_put(cards, Rect2(x + floorf((bx - x - 10.0 - cw) * 0.5), y, cw, 132))
	_put(_empty, Rect2(x + 8, y + 50, bx - x - 26.0, 30))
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
	_tut.place(_ins.x, TOP)
	_place_toasts()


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
	_deploy_glow.modulate.a = pulse
	_builder_glow.modulate.a = pulse
	_city_glow.modulate.a = pulse


func _touch() -> bool:
	return bool(_b("touch_ui", false))


func _next_name() -> String:
	var d := str(_ask("current_district", [], ""))
	return "d_" + d if d != "" else ""


func _refresh() -> void:
	if _top == null or _ghost == null:
		return
	_refresh_top()
	_refresh_info()
	_refresh_grid()
	_refresh_cards()
	_refresh_track()
	var mode := str(_b("mode", ""))
	_hint.visible = (mode != "" or cards.dragging >= 0) and not _tip.visible
	if cards.dragging >= 0:
		_hint_l.say("hud_deploy_hint")
	elif mode != "":
		_hint_l.say(("hud_place_hint" if mode == "place" else "hud_amove_hint") + ("_t" if _touch() else ""))
	var btns := _touch() and cards.dragging < 0
	_hint_ok.visible = btns and mode == "place"
	_hint_no.visible = btns
	_hint.mouse_filter = Control.MOUSE_FILTER_STOP if btns else Control.MOUSE_FILTER_IGNORE
	if _hint.visible:
		_hint.size.y = _hint.get_combined_minimum_size().y
		_hint.position.y = root.size.y - BOT - _ins.w - _hint.size.y - 8.0
	_builder_glow.visible = _tut.wants("builder") and _selected().all(func(s: Object) -> bool: return s.kind != "v_builder") and mode == ""
	_paused_l.visible = bool(_b("paused", false)) and not has_dialog()
	_tut.refresh()


func _refresh_top() -> void:
	var res: Dictionary = _sv("res", {})
	var income: Dictionary = _sv("income", {})
	for k: String in RES_ORDER:
		var d: Dictionary = _res[k]
		(d.v as FitLabel).raw(UiTheme.short_num(float(res.get(k, 0))))
		var inc := float(income.get(k, 0))
		(d.inc as FitLabel).raw("" if inc == 0.0 else "%+d" % roundi(inc))
		(d.v as FitLabel).position.y = 6.0 if inc == 0.0 else 1.0
	var pop := int(_sv("pop", 0))
	var cap := int(_sv("pop_cap", 0))
	(_pop.v as FitLabel).raw("%d/%d" % [pop, cap])
	(_pop.v as FitLabel).add_theme_color_override("font_color", UiTheme.WARN if cap > 0 and pop >= cap - 5 else UiTheme.TEXT)
	(_pop.inc as FitLabel).raw("")
	(_pop.v as FitLabel).position.y = 6
	var o: Array = _ask("objective", [], [])
	if o.size() >= 1:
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
	_speed_btn.choose_thin(float(_b("speed", 1.0)) > 1.5)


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


func _refresh_info() -> void:
	var sel := _selected()
	var bl := _sel_building()
	var foe := _looked_at()
	if foe != null:
		sel = [foe]
	var sig := ""
	var chips: Array = []
	_queue.visible = false
	_queue_bar.visible = false
	_desc.visible = false
	_stars.visible = false
	_hp.visible = true
	_sub.visible = true
	_stats.visible = true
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
			_name.say("u_" + str(q.kind))
			if foe != null:
				_sub.say("hud_foe")
			else:
				_sub.say("rank_%d" % clampi(int(q.rank), 0, 3))
			_stars.visible = foe == null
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
	elif bl != null:
		var d: Dictionary = Defs.BUILDINGS.get(bl.kind, {})
		_portrait.texture = _photo(bl.kind, int(bl.tier))
		_name.say("b_" + str(bl.kind))
		var f := clampf(float(bl.hp) / maxf(float(bl.max_hp), 1.0), 0.0, 1.0)
		_hp.put(f, UiTheme.GOOD if f > 0.55 else (UiTheme.WARN if f > 0.28 else UiTheme.BAD))
		_hp.label.raw("%d / %d" % [int(bl.hp), int(bl.max_hp)])
		if bl.team != 0:
			_sub.say("hud_enemy")
		elif float(bl.progress) < 1.0:
			_sub.say("hud_building", ["%d%%" % int(float(bl.progress) * 100.0)])
			_queue_bar.visible = true
			_queue_bar.put(float(bl.progress), UiTheme.GOLD)
		else:
			_sub.say("hud_rich" if bl.rich else "hud_tier", [int(bl.tier) + 1])
			_stars.visible = not d.get("enemy", false)
			for i in 3:
				(_stars.get_child(i) as TextureRect).texture = UiTheme.icon("star" if i <= int(bl.tier) else "star_empty")
			var pr: Dictionary = _ask("prod", [bl.id], {})
			for k: String in pr:
				if float(pr[k]) != 0.0:
					chips.append(["res_" + k, "%+d" % roundi(float(pr[k]))])
			if int(d.get("pop", 0)) > 0:
				chips.append(["res_pop", "+%d" % int(d.pop)])
			if d.has("shoot"):
				chips.append(["sword", str(d.shoot.atk)])
				chips.append(["bow", str(d.shoot.range)])
			var qu: Array = bl.queue
			if not qu.is_empty():
				_queue.visible = true
				_queue_bar.visible = true
				_queue_bar.put(clampf(float(bl.train_t), 0.0, 1.0), UiTheme.GOLD)
				sig = str(qu)
	else:
		_portrait.texture = UiTheme.unit_tex("dyson", 78.0 / 90.0)
		_name.say("hud_nothing")
		_desc.visible = true
		_hp.visible = false
		_sub.visible = false
		_stats.visible = false
	sig += str(chips)
	if sig != _stats_sig:
		_stats_sig = sig
		for c in _stats.get_children():
			c.queue_free()
		_stats.add_theme_constant_override("separation", 9 if chips.size() < 4 else 5)
		for c: Array in chips:
			_stats.add_child(StatChip.new(UiTheme.icon(c[0]), c[1], 20 if chips.size() < 4 else 15, 16 if chips.size() < 4 else 13))
		for c in _queue.get_children():
			c.queue_free()
		if bl != null and _queue.visible:
			for i in mini((bl.queue as Array).size(), 6):
				_queue.add_child(UiTheme.image(UiTheme.unit_tex(bl.queue[i]), 25))




## Building picture from the art folder, or the drawn icon.
func _photo(kind: String, tier := 0) -> Texture2D:
	var sp := str(Defs.BUILDINGS.get(kind, {}).get("sprite", kind))
	for n: String in ([sp + "_%d" % (tier + 1), sp] if tier > 0 else [sp]):
		if Sprites.has_building(n):
			return Sprites.building(n).tex
	return UiTheme.building_tex(kind)


# ---------------------------------------------------------------- command grid

func _refresh_grid() -> void:
	var a: Array = []
	var sel := _selected()
	var bl := _sel_building()
	var only_builder: bool = sel.size() == 1 and sel[0].kind == "v_builder"
	if _force_build or (sel.is_empty() and bl == null) or only_builder:
		a = _cmds_build()
	elif bl != null:
		a = _cmds_building(bl) if bl.team == 0 and float(bl.progress) >= 1.0 else []
	else:
		a = _cmds_army()
	for i in _grid.size():
		_grid[i].put(a[i] if i < a.size() else {})


func _cmds_build() -> Array:
	var a: Array = []
	for k: String in Defs.build_list():
		var d: Dictionary = Defs.BUILDINGS[k]
		var block := str(_ask("build_block", [k], ""))
		a.append({"id": "b:" + k, "tex": UiTheme.building_tex(k), "block": _lock(block, d), "active": str(_b("mode", "")) == "place" and str(_b("place_kind", "")) == k,
			"act": func() -> void: _act("start_placement", [k]), "glow": _tut.wants("build:" + k), "fresh": int(d.get("from", 0)) > 0 and int(d.from) == Defs.stage_no() and not _has_building(k),
			"tip": {"title": "b_" + k, "desc": "b_%s_d" % k, "cost": d.get("cost", {}), "time": d.get("time", 0.0), "prod": d.get("prod", {}), "warn": _lock(block, d)}})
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


func _cmds_army() -> Array:
	var has_dyson := false
	var sq: Dictionary = _sv("squads", {})
	for id: Variant in sq:
		if sq[id].kind == "dyson" and not (sq[id].units as Array).is_empty():
			has_dyson = true
	var can_split := _selected().any(func(s: Object) -> bool: return s.from < 0 and (s.units as Array).size() > 1)
	var lone := _selected().any(func(s: Object) -> bool: return s.from >= 0)
	var cd := float(_sv("roar_cd", 0.0))
	var full := float(Defs.ROAR.cd) + (float(Defs.TREE.cmd3.fx.roar_cd) if (_sv("tree", {}) as Dictionary).has("cmd3") else 0.0)
	var ch := int((_sv("items", {}) as Dictionary).get("yablaka", 0))
	var got := (_sv("captured", []) as Array).has("townhall")
	return [
		{"id": "amove", "tex": UiTheme.icon("amove"), "key": "F", "active": str(_b("mode", "")) == "attack_move", "act": func() -> void: _act("set_attack_move"),
			"tip": {"title": "cmd_amove", "desc": "cmd_amove_d", "key": "F"}},
		{"id": "hold", "tex": UiTheme.icon("hold"), "key": "H", "active": _all_order("hold"), "act": func() -> void: _act("hold"), "tip": {"title": "cmd_hold", "desc": "cmd_hold_d", "key": "H"}},
		{"id": "stop", "tex": UiTheme.icon("stop"), "key": "X", "act": func() -> void: _act("stop"), "tip": {"title": "cmd_stop", "desc": "cmd_stop_d", "key": "X"}},
		{"id": "roar", "tex": UiTheme.icon("roar"), "key": "R", "cd": cd / maxf(full, 1.0), "count": str(ceili(cd)) if cd > 0.0 else "", "block": "" if has_dyson else "toast_dyson_down",
			"act": func() -> void: _act("roar"), "tip": {"title": "cmd_roar", "desc": "cmd_roar_d", "key": "R"}},
		{"id": "yab", "tex": UiTheme.icon("yablaka"), "key": "Y", "count": str(ch) if ch > 0 else "", "block": "" if ch > 0 else ("cmd_yab_none" if not got else "err_yab"),
			"act": func() -> void: _act("use_item", ["yablaka"]), "tip": {"title": "cmd_yab", "desc": "cmd_yab_d", "key": "Y", "warn": "" if ch > 0 else ("cmd_yab_none" if not got else "err_yab")}},
		{"id": "build", "tex": UiTheme.icon("build"), "key": "B", "act": toggle_build_menu, "tip": {"title": "cmd_build", "desc": "cmd_build_d", "key": "B"}},
		{"id": "scout", "tex": UiTheme.icon("scout"), "key": "G", "block": "" if can_split else "err_split", "act": func() -> void: _act("send_one"), "glow": _tut.wants("scout"),
			"tip": {"title": "cmd_scout", "desc": "cmd_scout_d", "key": "G", "warn": "" if can_split else "err_split"}},
		{"id": "rejoin", "tex": UiTheme.icon("rejoin"), "key": "J", "block": "" if lone else "err_rejoin", "act": func() -> void: _act("rejoin"),
			"tip": {"title": "cmd_rejoin", "desc": "cmd_rejoin_d", "key": "J", "warn": "" if lone else "err_rejoin"}},
	]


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
	var qu: Array = bl.queue
	for k: String in Defs.trains(bl.kind):
		var block := str(_ask("train_block", [id, k], ""))
		var n := qu.count(k)
		a.append({"id": "t:" + k, "tex": UiTheme.unit_tex(k), "photo": UiTheme.has_portrait(k), "block": block, "count": str(n) if n > 0 else "",
			"progress": float(bl.train_t) if not qu.is_empty() and qu[0] == k else 0.0, "act": func() -> void: _act("train", [id, k]), "glow": _tut.wants("train:" + k),
			"tip": {"title": "u_" + k, "desc": "u_%s_d" % k, "cost": _ask("unit_cost", [k], Defs.UNITS[k].get("cost", {})), "time": Defs.UNITS[k].get("time", 0.0), "pop": Defs.UNITS[k].get("pop", 0),
				"unit": k, "warn": block}})
	if d.get("smith", false):
		for g: String in Defs.GEAR:
			if not Defs.open(Defs.GEAR[g]):
				continue
			var block := str(_ask("gear_block", [g], ""))
			var own := (_sv("gear", {}) as Dictionary).has(g)
			a.append({"id": "g:" + g, "tex": UiTheme.icon(UiTheme.GEAR_ICON.get(g, "gear")), "block": _lock(block, Defs.GEAR[g]), "active": own, "act": func() -> void: _act("buy_gear", [g]),
				"tip": {"title": "g_" + g, "desc": "g_%s_d" % g, "cost": Defs.GEAR[g].cost, "warn": _lock(block, Defs.GEAR[g])}})
	while a.size() < 7:
		a.append({})
	if not qu.is_empty():
		a.append({"id": "ct", "tex": UiTheme.icon("cancel"), "act": func() -> void: _act("cancel_train", [id]),
			"tip": {"title": "cmd_cancel_train", "desc": "cmd_cancel_train_d"}})
	else:
		a.append({})
	var up: Dictionary = _ask("upgrade_cost", [id], {})
	var top := int(bl.tier) >= Defs.MAX_TIER - 1 or up.is_empty()
	var poor := "" if top or _ask("can_afford", [up], true) else _first_missing(up)
	a.append({"id": "up", "tex": UiTheme.icon("upgrade"), "block": "err_max" if top else poor, "act": func() -> void: _act("upgrade", [id]),
		"tip": {"title": "cmd_upgrade", "desc": "cmd_upgrade_max" if top else "cmd_upgrade_d", "dargs": [] if top else [int(bl.tier) + 2], "cost": up, "warn": poor}})
	if not bl.kind in ["camp", "humanhall"]:
		a.append({"id": "dem", "tex": UiTheme.icon("demolish"), "act": func() -> void: open(Dialogs.confirm("cmd_demolish_ask", func() -> void: _act("demolish", [id]), "cmd_demolish")),
			"tip": {"title": "cmd_demolish", "desc": "cmd_demolish_d"}})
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
	var reserves: Array = _sv("reserves", [])
	var sel: Array = _b("sel", [])
	var groups: Dictionary = _b("groups", {}) if _b("groups", {}) is Dictionary else {}
	var a: Array = []
	var idle_builder := false
	for id: Variant in sq:
		var s: Object = sq[id]
		if s.team != 0:
			continue
		var d: Dictionary = Defs.UNITS.get(s.kind, {})
		if s.kind == "v_builder":
			idle_builder = not (s.units as Array).is_empty()
		if d.get("citizen", false) or (s.units as Array).is_empty() and s.kind != "dyson":
			continue
		var g := 0
		for k: Variant in groups:
			if (groups[k] as Array).has(id):
				g = int(k)
		a.append({"id": int(id), "kind": str(s.kind), "n": (s.units as Array).size(), "n0": int(s.size0), "hp": snappedf(float(_ask("squad_hp", [id], 1.0)), 0.02),
			"rank": int(s.rank), "res": reserves.has(id), "sel": sel.has(id), "group": g, "lone": s.from >= 0})
	a.sort_custom(func(p: Dictionary, q: Dictionary) -> bool:
		if p.res != q.res: return p.res
		if (p.kind == "dyson") != (q.kind == "dyson"): return p.kind == "dyson"
		if (p.n0 > 1) != (q.n0 > 1): return p.n0 > 1
		return p.id < q.id)
	cards.set_items(a)
	_empty.visible = a.is_empty()
	_deploy_btn.disabled = reserves.is_empty()
	_deploy_glow.visible = not reserves.is_empty()
	_builder_btn.disabled = not idle_builder


func _pick_builder() -> void:
	var sq: Dictionary = _sv("squads", {})
	for id: Variant in sq:
		if sq[id].kind == "v_builder":
			_act("select_squads", [[id]])
			var u: Array = sq[id].units
			if not u.is_empty() and not Game.battle.cam.free_rect().has_point(u[0].pos):
				_act("focus_squad", [id])


func card_clicked(id: int, twice: bool, add: bool) -> void:
	if (_sv("reserves", []) as Array).has(id):
		if twice:
			_act("deploy_home", [[id]])
		else:
			UiTheme.sfx("click")
			show_toast("toast_drag_card", [], "info")
		return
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
		_tip_for(cards, func() -> Dictionary: return {"title": "u_" + str(d.kind), "desc": "u_%s_d" % d.kind, "unit": d.kind, "note": "hud_reserve" if d.res else "rank_%d" % clampi(int(d.rank), 0, 3)}, true)


func drag_moved() -> void:
	var on := cards.dragging >= 0
	if on and not _ghost.visible:
		var sq: Dictionary = _sv("squads", {})
		if sq.has(cards.dragging):
			(_ghost.get_child(0) as TextureRect).texture = UiTheme.unit_tex(sq[cards.dragging].kind)
		_hide_tip()
		_refresh()
	_ghost.visible = on
	if on:
		var p := get_viewport().get_mouse_position()
		_ghost.position = p / _s - _ghost.size * 0.5
		_ghost.modulate = Color(1, 0.5, 0.45, 0.8) if is_over_ui(p) else Color.WHITE


func drop_card(id: int) -> void:
	_ghost.visible = false
	var p := get_viewport().get_mouse_position()
	if not is_over_ui(p):
		_act("deploy", [id, p])
	_refresh()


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
		if cap.has(d):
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
	_odds.visible = next != "" and str(_sv("state", "")) == "play" and hold <= 0.0 and _sim() != null and _sim().has_method("power_hint")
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
	if b != null and _in_window and not _touch() and str(b.mode) == "" and cards.dragging < 0 and not has_dialog():
		var sq: Object = b.sim.squads.get(b.hover_sq)
		var bl: Object = b.sim.buildings.get(b.hover_b)
		if sq != null:
			on = true
			_name_l.say("u_" + str(sq.kind))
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
	p.y = minf(p.y, root.size.y - BOT - _ins.w - _name_box.size.y - 4.0)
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
	if not _tip_owner is Control or not _tip_get.is_valid() or cards.dragging >= 0 or has_dialog():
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
	var y := r.end.y + 10.0 if r.position.y < 60.0 else minf(r.position.y, root.size.y - BOT - _ins.w) - sz.y - 6.0
	_tip.position = Vector2(clampf(r.get_center().x - sz.x * 0.5, 6.0, root.size.x - sz.x - 6.0), maxf(y, TOP + 6.0)).round()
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
			h.add_child(StatChip.new(UiTheme.icon("res_" + k), UiTheme.t("per10", ["+%d" % int(d.prod[k][0])]), 18, 15, UiTheme.GOOD))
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
	if _looked_at() != null:
		sel = [_looked_at()]
	if sel.size() == 1:
		return {"title": "u_" + str(sel[0].kind), "desc": "u_%s_d" % sel[0].kind, "unit": sel[0].kind}
	var bl := _sel_building()
	if sel.is_empty() and bl != null:
		return {"title": "b_" + str(bl.kind), "desc": "b_%s_d" % bl.kind}
	return {}


# ---------------------------------------------------------------- end of the battle

func _on_won() -> void:
	if not _ended:
		_ended = true
		await get_tree().create_timer(2.4).timeout      # let the new hall stand in full view first
		if is_inside_tree():
			open(EndScreen.victory(self))


func _on_lost() -> void:
	if not _ended:
		_ended = true
		open(EndScreen.defeated(self))
