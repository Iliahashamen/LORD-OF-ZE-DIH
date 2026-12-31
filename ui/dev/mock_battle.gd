extends Node2D
## Dev only: a fake battle with fake sim data so the HUD can be tested without the world.

class U:
	var pos := Vector2.ZERO
	var team := 0
class Sq:
	var id := 0
	var kind := ""
	var team := 0
	var units: Array = []
	var size0 := 1
	var xp := 0
	var rank := 0
	var order := "idle"
	var nick := ""
class Bl:
	var id := 0
	var kind := ""
	var team := 0
	var pos := Vector2.ZERO
	var tier := 0
	var hp := 700.0
	var max_hp := 900.0
	var progress := 1.0
	var queue: Array = []
	var train_t := 0.0
	var worker_name := ""
class Sim:
	var res := {"gold": 1284, "food": 320, "wood": 86, "stone": 45, "gems": 12}
	var pop := 62
	var pop_cap := 82
	var income := {"gold": 46, "food": 28, "wood": 13, "stone": 10, "gems": 0}
	var tick := 14820
	var state := "play"
	var xp := 310
	var level := 3
	var points := 1
	var tree := {"cmd1": true}
	var gear := {"blades": true}
	var items := {}
	var captured: Array = []
	var stage := {"farms": 0, "market": 0, "townhall": 0}
	var hold_left := 0.0
	var reserves: Array = []
	var grace := 0.0
	var roar_cd := 14.0
	var boss_hp := -1.0
	var gate_hp := 1.0
	var hall_hp := 1.0
	var squads := {}
	var buildings := {}
	var units: Array = []
	func squad_hp(id: int) -> float: return clampf(1.0 - (id % 5) * 0.19, 0.0, 1.0)
	func builders() -> int: return 1
	func can_afford(c: Dictionary) -> bool:
		for k: String in c:
			if res.get(k, 0) < c[k]: return false
		return true
	func _miss(c: Dictionary) -> String:
		for k: String in c:
			if res.get(k, 0) < c[k]: return "err_" + k
		return ""
	func build_block(k: String) -> String:
		var d: Dictionary = Defs.BUILDINGS[k]
		if d.has("unlock") and not captured.has(d.unlock): return "err_locked"
		return _miss(d.cost)
	func train_block(_b: int, k: String) -> String: return _miss(Defs.UNITS[k].cost)
	func unit_cost(k: String) -> Dictionary: return Defs.UNITS[k].cost
	func upgrade_cost(b: int) -> Dictionary: return {"gold": 126, "wood": 84} if buildings[b].tier < 2 else {}
	func tree_block(n: String) -> String:
		if tree.has(n): return "err_owned"
		if n in ["cmd2", "war1", "rul1"]: return "" if points > 0 else "err_points"
		return "err_tier"
	func gear_block(g: String) -> String: return "err_owned" if gear.has(g) else ("err_locked" if g.begins_with("orc") else _miss(Defs.GEAR[g].cost))
	func prod(b: int) -> Dictionary: return {"gold": 26} if buildings[b].kind == "goldmine" else {}
	func objective() -> Array:
		if hold_left > 0.0: return ["obj_hold", [int(hold_left)]]
		return [["obj_farms", []], ["obj_market", []], ["obj_gate", []], ["obj_won", []]][captured.size()]
	func power_hint(_d: String) -> String: return "hint_even"

var sim := Sim.new()
var sel: Array = []
var sel_building := -1
var mode := ""
var paused := false
var speed := 1.0
var minimap_tex: Texture2D
var hud: Hud


func _ready() -> void:
	Game.battle = self
	var id := 1
	for k: String in ["dyson", "v_builder"] + ["footmen", "archers", "pikemen", "knights", "catapult", "footmen", "archers"]:
		var s := Sq.new()
		s.id = id
		s.kind = k
		s.size0 = Defs.UNITS[k].size
		s.rank = id % 4
		for i in maxi(1, s.size0 - id % 3):
			var u := U.new()
			u.pos = Vector2(1500 + (id % 6) * 60 + i * 9, 3700 + (id / 6) * 60 + (i % 3) * 14)
			s.units.append(u)
			sim.units.append(u)
		sim.squads[id] = s
		id += 1
	for i in 60:
		var u := U.new()
		u.team = 1
		u.pos = Vector2(1300 + (i * 97) % 600, 400 + (i % 3) * 1250 + (i * 31) % 200)
		sim.units.append(u)
	id = 100
	for b: Array in [["camp", 1600, 4060, 0], ["goldmine", 1300, 3950, 0], ["barracks", 1900, 3950, 0], ["smithy", 1850, 4200, 0], ["humanhall", 1600, 520, 0], ["orc_market", 1600, 2060, 1], ["gate", 1600, 1240, 1], ["house", 1400, 4200, 0]]:
		var o := Bl.new()
		o.id = id
		o.kind = b[0]
		o.pos = Vector2(b[1], b[2])
		o.team = b[3]
		sim.buildings[id] = o
		id += 1
	sim.buildings[101].worker_name = "SCHMULIK"
	sim.buildings[101].tier = 1
	sim.buildings[102].queue = ["footmen", "footmen", "pikemen"]
	sim.buildings[102].train_t = 0.6
	hud = (load("res://ui/hud.tscn") as PackedScene).instantiate()
	add_child(hud)


func _draw() -> void:
	var t := load("res://assets/terrain/snow.png") as Texture2D if ResourceLoader.exists("res://assets/terrain/snow.png") else null
	var v := get_viewport_rect()
	if t != null:
		draw_texture_rect(t, v, true, Color(0.8, 0.8, 0.8))


func dev_state(n: String) -> void:
	hud._tut.visible = n == "hud_nothing"
	match n:
		"hud_army":
			sel = [1]
			sim.reserves = [17, 18]
			for i: String in ["toast_trained", "toast_counter", "toast_dyson_down"]:
				Bus.toast.emit(i, ["@u_footmen"] if i == "toast_trained" else [], {"toast_trained": "good", "toast_counter": "warn"}.get(i, "info"))
		"hud_multi":
			sel = [1, 3, 4, 12, 13]
			sim.captured = ["farms"]
			sim.hold_left = 38.0
			sim.stage.market = 1
		"hud_mine": sel_building = 101
		"hud_barracks":
			sel_building = 102
			await get_tree().process_frame
			hud._refresh()
			hud._tip_for(hud._grid[1], func() -> Dictionary: return hud._grid[1].spec.tip)
			hud._show_tip()
		"hud_hall": sel_building = 104
		"hud_smithy":
			sel_building = 103
			sim.captured = ["farms", "market"]
			sim.boss_hp = 0.63
			sim.gate_hp = 0.4
			sim.hall_hp = 0.8
			for i: String in ["toast_boss", "err_pop", "err_locked"]:
				Bus.toast.emit(i, [], "warn")
		"hud_tree": hud.open_tree()
		"hud_menu": hud.open_menu()
		"hud_save": hud.open_save()
		"hud_won":
			sim.captured = ["farms", "market", "townhall"]
			Bus.town_captured.emit()
		"hud_lost": Bus.defeat.emit()
		"hud_place":
			mode = "place"
			hud._refresh()
			hud._tip_for(hud._grid[7], func() -> Dictionary: return hud._grid[7].spec.tip)
			hud._show_tip()
	hud._refresh()


func _exit_tree() -> void:
	Game.battle = null


func view_rect() -> Rect2: return Rect2(1000, 3600, 1280, 720)
func focus(p: Vector2) -> void: print("focus ", p)
func toggle_pause() -> void: paused = not paused
func learn(n: String) -> void: sim.tree[n] = true
func select_squads(a: Array) -> void:
	sel = a
	sel_building = -1
	Bus.selection_changed.emit()
func deploy(id: int, p: Vector2) -> void:
	print("deploy ", id, " ", p)
	sim.reserves.erase(id)
