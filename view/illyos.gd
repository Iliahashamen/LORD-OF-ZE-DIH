class_name IllyosView
extends Node2D
## ILLYOS at the camp. Nobody can order him: he stands there, sways, and lifts his bottle whenever his blessing starts a new building.

const LINES := 5
var _man: Sprite2D
var _shade := 0.0
var _sheet: Dictionary
var _bottle: Texture2D
var _t := 0.0
var _cheer := 0.0
var _line := -1
var _font: Font

var _words := Node2D.new()


func _ready() -> void:
	position = Iso.to(Defs.CAMP_POS + Vector2(-96, 92))
	_sheet = Sprites.unit("illyos")
	_bottle = UiTheme.icon("bo_bottle")
	_font = UiTheme.font_bold()
	_man = Sprite2D.new()
	_man.texture = _sheet.tex
	_man.centered = false
	_man.region_enabled = true
	_man.scale = Vector2.ONE / _sheet.res * 1.15
	add_child(_man)
	_words.z_index = 60                 # no roof may cover what he says
	_words.draw.connect(_draw_words)
	add_child(_words)
	Bus.fx.connect(_on_fx)
	_pose()


func _on_fx(kind: String, _p: Vector2, _d: Dictionary) -> void:
	if kind == "bless" and _cheer <= 0.0:
		_cheer = 3.2
		_line = (_line + 1) % LINES


func _pose() -> void:
	var a: Dictionary = _sheet.anims.idle
	var at: Array = _sheet.at.get((int(a.row) + 3) * 64, UnitView.NONE)
	_man.region_rect = at[0]
	_man.offset = at[1]


func _process(dt: float) -> void:
	_t += dt
	_cheer = maxf(0.0, _cheer - dt)
	_man.rotation = 0.0 if Game.settings.reduced_motion else 0.05 * sin(_t * 1.4) + (0.06 * sin(_t * 9.0) if _cheer > 0.0 else 0.0)
	queue_redraw()
	_words.queue_redraw()


func _draw() -> void:
	draw_set_transform(Vector2.ZERO, 0.0, Vector2(1.0, 0.5))
	draw_circle(Vector2.ZERO, 13.0, Color(0, 0, 0, 0.25))
	draw_set_transform(Vector2.ZERO)
	if _cheer <= 0.0:
		return
	var up := minf(1.0, (3.2 - _cheer) * 4.0) * minf(1.0, _cheer * 3.0)
	draw_set_transform(Vector2(13, -38 - 22.0 * up), 0.3 * sin(_t * 8.0))
	draw_texture_rect(_bottle, Rect2(-15, -15, 30, 30), false, Color(1, 1, 1, up))
	draw_set_transform(Vector2.ZERO)


func _draw_words() -> void:
	if _cheer <= 0.0:
		return
	var up := minf(1.0, (3.2 - _cheer) * 4.0) * minf(1.0, _cheer * 3.0)
	var s := tr("ill_%d" % _line)
	var w := _font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
	_words.draw_string_outline(_font, Vector2(-w * 0.5, -92), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, 6, Color(0.04, 0.03, 0.02, up))
	_words.draw_string(_font, Vector2(-w * 0.5, -92), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color(1.0, 0.88, 0.55, up))
