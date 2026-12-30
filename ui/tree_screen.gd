class_name TreeScreen
extends UiDialog
## DYSON's leveling tree: three branches with three tiers each.

const BRANCH_ICON := {"commander": "horn", "warrior": "sword", "ruler": "crown"}
var _pts: FitLabel
var _xp: Gauge
var _cells: Dictionary = {}
var _acc := 0.0


func _init() -> void:
	super("tree_title", 900.0)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 16)
	_xp = Gauge.new(20.0, 14, UiTheme.icon("star"))
	_xp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_xp.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var pad := Control.new()
	pad.custom_minimum_size.x = 4
	h.add_child(pad)
	h.add_child(_xp)
	_pts = UiTheme.label("", 19, UiTheme.GOLD_HI, HORIZONTAL_ALIGNMENT_RIGHT)
	_pts.custom_minimum_size.x = 210
	h.add_child(_pts)
	body.add_child(h)
	var cols := HBoxContainer.new()
	cols.add_theme_constant_override("separation", 12)
	body.add_child(cols)
	for b: String in Defs.TREE_BRANCHES:
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 0)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cols.add_child(v)
		var hd := HBoxContainer.new()
		hd.alignment = BoxContainer.ALIGNMENT_CENTER
		hd.add_child(UiTheme.image(UiTheme.icon(BRANCH_ICON[b]), 28))
		var t := UiTheme.title("branch_" + b, 23)
		t.custom_minimum_size.x = 150
		hd.add_child(t)
		var hp := Control.new()
		hp.custom_minimum_size.x = 28
		hd.add_child(hp)
		v.add_child(hd)
		var nodes: Array = []
		for n: String in Defs.TREE:
			if Defs.TREE[n].branch == b:
				nodes.append(n)
		nodes.sort_custom(func(p: String, q: String) -> bool: return Defs.TREE[p].tier < Defs.TREE[q].tier)
		for i in nodes.size():
			if i > 0:
				var link := Gauge.new(12.0)
				link.custom_minimum_size = Vector2(12, 14)
				link.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
				v.add_child(link)
				_cells["l:" + nodes[i]] = link
			var c := TreeCell.new(nodes[i])
			c.pressed.connect(_learn.bind(nodes[i], c))
			v.add_child(c)
			_cells[nodes[i]] = c
	_update()


func _learn(n: String, c: TreeCell) -> void:
	if c.state == 1:
		if Game.battle != null and Game.battle.has_method("learn"):
			Game.battle.learn(n)
			UiTheme.sfx("level_up")
	elif c.state == 0:
		UiTheme.sfx("error")
	_update()


func _process(dt: float) -> void:
	_acc += dt
	if _acc > 0.2:
		_acc = 0.0
		_update()


func _update() -> void:
	var sim: Object = Game.battle.get("sim") if Game.battle != null else null
	var tree: Dictionary = {}
	var pts := 0
	var xp := 0
	var lvl := 1
	if sim != null:
		tree = sim.get("tree") if sim.get("tree") != null else {}
		pts = int(sim.get("points"))
		xp = int(sim.get("xp"))
		lvl = int(sim.get("level"))
	_pts.say("tree_points", [pts])
	var next := -1
	for t: int in Defs.XP_LEVELS:
		if t > xp:
			next = t
			break
	if next < 0:
		_xp.put(1.0, UiTheme.GOLD)
		_xp.label.say("tree_xp_max")
	else:
		var i := Defs.XP_LEVELS.find(next)
		var from: int = Defs.XP_LEVELS[i - 1] if i > 0 else 0
		_xp.put(float(xp - from) / float(next - from), UiTheme.GOLD)
		_xp.label.raw("%s   %s" % [UiTheme.t("hud_level", [lvl]), UiTheme.t("tree_xp", [xp, next])])
	for n: String in Defs.TREE:
		var block := str(sim.tree_block(n)) if sim != null and sim.has_method("tree_block") else "err_points"
		(_cells[n] as TreeCell).put(2 if tree.has(n) else (1 if block == "" else 0), block)
		if _cells.has("l:" + n):
			(_cells["l:" + n] as Gauge).put(1.0 if tree.has(n) else 0.0, UiTheme.GOLD)
