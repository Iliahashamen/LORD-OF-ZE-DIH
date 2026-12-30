extends Node
## App state: settings, scene flow, saves.

const SETTINGS_PATH := "user://settings.json"
const SAVE_DIR := "user://saves/"

var settings := {"locale": "en", "master": 0.8, "music": 0.6, "sfx": 0.8, "difficulty": "normal", "fullscreen": false, "reduced_motion": false}
var pending_load: Dictionary = {}   # snapshot for the next battle scene, empty means new game
var battle: Node = null             # the running battle scene (view/battle.gd) or null


func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	var d: Variant = _read(SETTINGS_PATH)
	if d is Dictionary:
		for k: String in settings:
			if d.has(k) and typeof(d[k]) == typeof(settings[k]):
				settings[k] = d[k]
	TranslationServer.set_locale(settings.locale)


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
	goto("res://intro/intro.tscn")


func start_battle() -> void:
	goto("res://view/battle.tscn")


func to_menu() -> void:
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
	if not d is Dictionary or int(d.get("version", 0)) != 1 or not d.has("raw"):
		return false
	pending_load = d
	start_battle()
	return true


## {} when the slot is empty, else {when, time, captured}.
func save_info(slot: String) -> Dictionary:
	var d: Variant = _read(SAVE_DIR + slot + ".json")
	if not d is Dictionary or not d.has("version"):
		return {}
	return {"when": d.get("when", ""), "time": float(d.tick) * Defs.TICK, "captured": d.captured}


func latest_slot() -> String:
	var best := ""
	var when := ""
	for s: String in ["auto", "quick", "1", "2", "3"]:
		var i := save_info(s)
		if not i.is_empty() and str(i.when) > when:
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
