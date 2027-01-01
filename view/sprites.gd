class_name Sprites
## Loads sheets and their json once.

static var _u := {}
static var _b := {}
static var _d := {}
static var _t := {}
static var small := 1.0             # phones get smaller pictures, so that they fit into their memory


## A battle picture: WebP in assets/hd, opened here and not by the importer, which makes files twice as big.
static func pic(name: String) -> Texture2D:
	if not _t.has(name):
		var im := Image.new()
		var data := FileAccess.get_file_as_bytes("res://assets/hd/%s.pic" % name)
		if data.is_empty() or im.load_webp_from_buffer(data) != OK:
			push_error("no picture " + name)
			im = Image.create(4, 4, false, Image.FORMAT_RGBA8)
		elif small < 1.0:
			im.resize(int(im.get_width() * small), int(im.get_height() * small), Image.INTERPOLATE_BILINEAR)
		im.generate_mipmaps()
		_t[name] = ImageTexture.create_from_image(im)
	return _t[name]


## Forgets pictures whose name begins like this. They live on while somebody shows them.
static func drop(start: String) -> void:
	for k: String in _t.keys():
		if k.begins_with(start):
			_t.erase(k)


## All pictures that a battle in this town can need, big ones first.
static func wanted(town: String) -> Array:
	var out: Array = []
	var foes := Defs.foes(town)
	for k: String in Defs.UNITS:
		var d: Dictionary = Defs.UNITS[k]
		var n := "units/" + str(d.sprite)
		if not out.has(n) and (d.get("team", 0) == 0 and Defs.open(d) or foes.has(k)):
			out.append(n)
	for f: String in ["human", str(Defs.TOWNS[town].get("folk", "orc"))]:
		for n: String in WorkerView.LOOK[f].values():
			if not out.has("units/" + n):
				out.append("units/" + n)
	return out + land(town).map(func(k: String) -> String: return "terrain/" + k) + ["terrain/" + decor_name(town)]


## Trees and stones: under snow, or green where it has melted.
static func decor_name(town: String) -> String:
	return "decor" if float(Defs.TOWNS[town].thaw) == 0.0 or Defs.TOWNS[town].has("ash") else "decor_thaw"


## Ground pictures of a town: no grass where snow lies deep or the ground is burnt, no ice where it has melted.
static func land(town: String) -> Array:
	return ["snow", "dirt", "rock", "field"] + (["ice"] if float(Defs.TOWNS[town].thaw) == 0.0 else (["grass"] if float(Defs.TOWNS[town].get("ash", 0.0)) == 0.0 else []))


## Lets go of the soldiers that this town does not need.
static func forget(keep: Array) -> void:
	for n: String in _t.keys():
		if n.begins_with("units/") and not keep.has(n):
			_t.erase(n)
			_u.erase(n.trim_prefix("units/"))


static func unit(name: String) -> Dictionary:
	if not _u.has(name):
		var d: Dictionary = _json("res://assets/units/%s.json" % name)
		var at := {}           # row * 64 + column: [where it is on the sheet, its corner seen from the feet]
		for k: String in d.frames:
			var f: Array = d.frames[k]
			at[int(k)] = [Rect2(f[0] * small, f[1] * small, f[2] * small, f[3] * small), Vector2(f[4], f[5]) * small]
		_u[name] = {"tex": pic("units/" + name), "at": at, "anims": d.anims, "res": float(d.res) * small}
	return _u[name]


static func building(name: String) -> Dictionary:
	if _b.is_empty():
		_b = _json("res://assets/buildings/buildings.json")
	var d: Dictionary = _b[name]
	if not d.has("tex"):
		d["tex"] = pic("buildings/" + name)
		d["k"] = float(d.get("res", 1.0)) * small                   # picture pixels per point of the map
		d["f"] = Vector2(d.foot[0], d.foot[1])              # foot and size in points of the map
		d["sz"] = d.tex.get_size() / d.k
	return d


## Puts the picture of a building on a sprite, at its true size on the map.
static func put(s: Sprite2D, info: Dictionary, size := 1.0) -> void:
	s.texture = info.tex
	s.centered = false
	s.offset = -info.f * info.k
	s.scale = Vector2.ONE * size / info.k


static func has_building(name: String) -> bool:
	building("house")
	return _b.has(name)


static func decor() -> Dictionary:
	var n := decor_name(Defs.TOWN)
	if _d.get("name", "") != n:
		_d = {"name": n, "tex": pic("terrain/" + n), "items": _json("res://assets/terrain/%s.json" % n)}
		_d["k"] = 3.0 * small
	return _d


static func _json(p: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(p))
