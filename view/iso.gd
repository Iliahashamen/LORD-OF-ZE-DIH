class_name Iso
## From the square map of the simulation to the picture: the map is turned by 45 degrees and seen from above, slightly from the side.
## "map" points are those of the simulation, "picture" points are those of the camera and of every sprite.

const X := 0.83
const Y := 0.60
const T := Transform2D(Vector2(X, Y), Vector2(-X, Y), Vector2.ZERO)


static func to(p: Vector2) -> Vector2:
	return Vector2((p.x - p.y) * X, (p.x + p.y) * Y)


static func from(s: Vector2) -> Vector2:
	var a := s.x / X
	var b := s.y / Y
	return Vector2((a + b) * 0.5, (b - a) * 0.5)


## The whole map in the picture.
static func bounds() -> Rect2:
	return Rect2(-Defs.MAP.y * X, 0.0, (Defs.MAP.x + Defs.MAP.y) * X, (Defs.MAP.x + Defs.MAP.y) * Y)


## Half the width of a building in the picture.
static func half(kind: String) -> float:
	var d: Dictionary = Defs.BUILDINGS[kind]
	return (d.w + d.h) * 0.5 * X


## The ground that a building covers, as a figure with four corners in the picture.
static func plot(p: Vector2, w: float, h: float) -> PackedVector2Array:
	return PackedVector2Array([to(p + Vector2(-w, -h) * 0.5), to(p + Vector2(w, -h) * 0.5), to(p + Vector2(w, h) * 0.5), to(p + Vector2(-w, h) * 0.5)])


## Does this point of the picture touch the building? up: how high it stands.
static func hits(s: Vector2, p: Vector2, kind: String, up: float) -> bool:
	var h := half(kind)
	var v := s - to(p)
	var low := (1.0 - absf(v.x) / h) * h * Y / X
	return absf(v.x) < h and v.y < low and v.y > -maxf(up, low)
