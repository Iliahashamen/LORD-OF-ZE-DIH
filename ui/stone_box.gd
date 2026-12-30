class_name StoneBox
extends StyleBox
## Nine-patch drawn from 2x art at half size, so panels stay crisp up to 2560x1440.
## Edges and centre are cropped (not stretched) while the art is large enough. `fill` is a tiled stone texture.

var fill: Texture2D
var fill_tint := Color.WHITE
var fill_offset := Vector2.ZERO
var frame: Texture2D
var tint := Color.WHITE
var edge := 24.0      # corner size in texture pixels
var k := 0.5          # texture pixels -> interface units
var grow := 0.0


static func make(p_frame: Texture2D, p_edge: float, pad: float, p_fill: Texture2D = null, p_tint := Color.WHITE) -> StoneBox:
	var b := StoneBox.new()
	b.frame = p_frame
	b.edge = p_edge
	b.fill = p_fill
	b.fill_tint = p_tint
	b.set_content_margin_all(pad)
	return b


func _draw(ci: RID, rect: Rect2) -> void:
	var r := rect.grow(grow)
	if r.size.x < 1.0 or r.size.y < 1.0:
		return
	if fill != null:
		_tile(ci, r.grow(-2.0))
	if frame != null:
		nine(ci, frame, r, edge, k, tint)


func _tile(ci: RID, r: Rect2) -> void:
	var ts := fill.get_size()
	var y := 0.0
	while y < r.size.y:
		var sy := fposmod(fill_offset.y + y / k, ts.y)
		var h := minf(r.size.y - y, (ts.y - sy) * k)
		var x := 0.0
		while x < r.size.x:
			var sx := fposmod(fill_offset.x + x / k, ts.x)
			var w := minf(r.size.x - x, (ts.x - sx) * k)
			RenderingServer.canvas_item_add_texture_rect_region(ci, Rect2(r.position + Vector2(x, y), Vector2(w, h)),
				fill.get_rid(), Rect2(sx, sy, w / k, h / k), fill_tint)
			x += maxf(w, 1.0)
		y += maxf(h, 1.0)


static func nine(ci: RID, tex: Texture2D, r: Rect2, e: float, kk: float, col: Color) -> void:
	var ts := tex.get_size()
	var d := minf(e * kk, minf(r.size.x, r.size.y) * 0.5)
	var dx := [r.position.x, r.position.x + d, r.end.x - d]
	var dw := [d, r.size.x - 2.0 * d, d]
	var dy := [r.position.y, r.position.y + d, r.end.y - d]
	var dh := [d, r.size.y - 2.0 * d, d]
	var sx := [0.0, e, ts.x - e]
	var sw := [e, minf(ts.x - 2.0 * e, dw[1] / kk), e]
	var sy := [0.0, e, ts.y - e]
	var sh := [e, minf(ts.y - 2.0 * e, dh[1] / kk), e]
	for j in 3:
		for i in 3:
			if dw[i] > 0.0 and dh[j] > 0.0:
				RenderingServer.canvas_item_add_texture_rect_region(ci, Rect2(dx[i], dy[j], dw[i], dh[j]),
					tex.get_rid(), Rect2(sx[i], sy[j], sw[i], sh[j]), col)
