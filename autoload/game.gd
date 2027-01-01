extends Node
## App state: settings, scene flow, saves.

const SETTINGS_PATH := "user://settings.json"
const CAMPAIGN_PATH := "user://campaign.json"
const SAVE_DIR := "user://saves/"

var settings := {"locale": "en", "master": 0.8, "music": 0.6, "sfx": 0.8, "difficulty": "normal", "fullscreen": false, "reduced_motion": false}
var pending_load: Dictionary = {}   # snapshot for the next battle scene, empty means new game
var town := "rizhon"            # town of the current or next battle
var tale := ""                  # story pictures to show next (intro/intro.gd)
var campaign := {"taken": {}, "progress": {}}   # taken: town -> what DYSON carries on; progress: town -> districts
var battle: Node = null             # the running battle scene (view/battle.gd) or null


func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	var d: Variant = _read(SETTINGS_PATH)
	if d is Dictionary:
		for k: String in settings:
			if d.has(k) and typeof(d[k]) == typeof(settings[k]):
				settings[k] = d[k]
	TranslationServer.set_locale(settings.locale)
	var c: Variant = _read(CAMPAIGN_PATH)
	if c is Dictionary and c.get("taken") is Dictionary and c.get("progress") is Dictionary:
		campaign = c


const PACK2 := "/battle.pck"         # pictures of the first two cities
const PACK3 := "/later.pck"          # and of the third


func set_setting(key: String, value: Variant) -> void:
	settings[key] = value
	_write(SETTINGS_PATH, settings)
	if key == "locale":
		TranslationServer.set_locale(value)
		Bus.locale_changed.emit()
	elif key == "fullscreen":
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN if value else DisplayServer.WINDOW_MODE_WINDOWED)
	Bus.settings_changed.emit()


func new_game() -> void:
	pending_load = {}
	town = "rizhon"
	campaign = {"taken": {}, "progress": {}, "since": Time.get_datetime_string_from_system(false, true)}
	_write(CAMPAIGN_PATH, campaign)
	tale = "intro"
	goto("res://intro/intro.tscn")


## Through a short loading screen, which opens the pictures of the town (ui/pack_wait.gd).
func start_battle() -> void:
	goto("res://ui/pack_wait.tscn")


## On the web the battle pictures come in a second file, which the page fetches while the menu already runs (web/index.html).
func pack_ready() -> bool:
	return _pack_in(PACK2, "res://assets/hd/terrain/snow.pic") and (town != "bomboklat" or _pack_in(PACK3, "res://assets/hd/units/ilam.pic"))


## The prologue is in the first download, the parts after BOMBOKLAT's woods in the third.
func tale_ready(tale: String) -> bool:
	return tale == "intro" or (_pack_in(PACK3, "res://assets/hd/story/lapa_1.pic") if tale in ["horse", "lapa"] else pack_ready())


func _pack_in(pack: String, probe: String) -> bool:
	return FileAccess.file_exists(probe) or FileAccess.file_exists(pack) and ProjectSettings.load_resource_pack(pack, false) and FileAccess.file_exists(probe)


# ---------------------------------------------------------------- campaign

func conquered(sim: Sim) -> void:
	var got: Array = sim.taken.duplicate()
	if not got.has(sim.town):
		got.append(sim.town)
	campaign.taken[sim.town] = {"level": sim.level, "xp": sim.xp, "points": sim.points, "tree": sim.tree, "gear": sim.gear, "items": sim.items, "taken": got}
	note_progress(sim)
	_save_as.call_deferred("town_" + sim.town)


func _save_as(slot: String) -> void:
	save_game(slot)


func note_progress(sim: Sim) -> void:
	campaign.progress[sim.town] = sim.captured.duplicate()
	_write(CAMPAIGN_PATH, campaign)


## What DYSON brings into a town: everything from the last town taken before it.
func carry(t: String) -> Dictionary:
	var out := {}
	for q: String in Defs.CAMPAIGN:
		if q == t:
			break
		if campaign.taken.has(q):
			out = (campaign.taken[q] as Dictionary).duplicate(true)
	for k: String in ["level", "xp", "points"]:
		if out.has(k):
			out[k] = int(out[k])            # JSON gives floats
	return out


## For IslandMap.setup().
func map_state() -> Dictionary:
	var out := {}
	for t: String in Defs.CAMPAIGN:
		var def: Dictionary = Defs.TOWNS[t]
		var got: Array = campaign.progress.get(t, [])
		if battle != null and battle.sim.town == t:
			got = battle.sim.captured
		var ds: Array = []
		for d: String in def.order:
			ds.append(["d_" + d, got.has(d)])
		out[t] = {"status": "taken" if campaign.taken.has(t) else "open", "done": got.size(), "total": def.order.size(), "districts": ds, "income": def.tribute}
	return {"towns": out, "here": town if battle != null else ""}


## Go to a town: back to the saved town if there is one, else a fresh battle.
func march(t: String) -> void:
	var slot := ""
	var when := str(campaign.get("since", ""))     # saves of an older campaign do not count
	for s: String in ["town_" + t, "auto", "quick", "1", "2", "3"]:
		var i := save_info(s)
		if not i.is_empty() and i.town == t and str(i.when) >= when:
			when = i.when
			slot = s
	if slot != "" and load_game(slot):
		return
	town = t
	pending_load = {}
	if t == "rizhon":
		tale = "intro"
		goto("res://intro/intro.tscn")
	else:
		tale = "road" if t == "amsterdam" else ""
		start_battle()


func to_menu() -> void:
	tale = ""
	goto("res://ui/main_menu.tscn")


func goto(path: String) -> void:
	get_tree().paused = false
	get_tree().change_scene_to_file.call_deferred(path)


## Slots: "auto", "quick", "1", "2", "3".
func save_game(slot: String) -> bool:
	if battle == null or battle.sim.state != "play" and battle.sim.state != "won":
		return false
	var snap: Dictionary = battle.sim.snapshot()
	snap["when"] = Time.get_datetime_string_from_system(false, true)
	return _write(SAVE_DIR + slot + ".json", snap)


func load_game(slot: String) -> bool:
	var d: Variant = _read(SAVE_DIR + slot + ".json")
	if not d is Dictionary or int(d.get("version", 0)) != 1 or not d.has("raw") or _stale(d):
		return false
	pending_load = d
	tale = ""
	town = d.get("town", "rizhon")
	start_battle()
	return true


## A battle saved before the city was built anew does not fit its ground any more.
func _stale(d: Dictionary) -> bool:
	return int(d.get("rev", 1)) != int(Defs.TOWNS.get(d.get("town", "rizhon"), {}).get("rev", 1))


## {} when the slot is empty, else {when, time, captured}.
func save_info(slot: String) -> Dictionary:
	var d: Variant = _read(SAVE_DIR + slot + ".json")
	if not d is Dictionary or not d.has("version") or _stale(d):
		return {}
	return {"when": d.get("when", ""), "town": d.get("town", "rizhon"), "time": float(d.tick) * Defs.TICK, "captured": d.captured}


func latest_slot() -> String:
	var best := ""
	var when := ""
	for s: String in ["auto", "quick", "1", "2", "3"]:
		var i := save_info(s)
		if not i.is_empty() and str(i.when) >= when:
			when = i.when
			best = s
	return best


func _read(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))


func _write(path: String, data: Variant) -> bool:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	f.close()
	return true


## The story parts the Lore button of the menu offers; none hides the button.
## For now all of them, and only in ilia's own build (web/package.sh with LORE=1). Later: the parts this player has seen.
func lore() -> Array:
	return ["intro", "rizhon", "road", "amsterdam", "horse", "lapa"] if "lore" in OS.get_cmdline_user_args() else []
