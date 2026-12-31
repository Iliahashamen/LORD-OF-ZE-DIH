class_name Sprites
## Loads sheets and their json once.

static var _u := {}
static var _b := {}
static var _d := {}


static func unit(name: String) -> Dictionary:
	if not _u.has(name):
		var d: Dictionary = _json("res://assets/units/%s.json" % name)
		_u[name] = {"tex": load("res://assets/units/%s.png" % name), "cell": Vector2(d.cell[0], d.cell[1]), "foot": Vector2(d.foot[0], d.foot[1]), "anims": d.anims, "res": float(d.get("res", 1.0))}
	return _u[name]


static func building(name: String) -> Dictionary:
	if _b.is_empty():
		_b = _json("res://assets/buildings/buildings.json")
	var d: Dictionary = _b[name]
	if not d.has("tex"):
		d["tex"] = load("res://assets/buildings/%s.png" % name)
		d["f"] = Vector2(d.foot[0], d.foot[1])
	return d


static func has_building(name: String) -> bool:
	building("house")
	return _b.has(name)


static func decor() -> Dictionary:
	if _d.is_empty():
		_d = {"tex": load("res://assets/terrain/decor.png"), "items": _json("res://assets/terrain/decor.json")}
	return _d


static func _json(p: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(p))
