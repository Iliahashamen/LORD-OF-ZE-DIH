extends Node
## Test builds only (tests/qa_build.sh adds it as an autoload). window.qa("return Game.battle.sel") runs GDScript in the page and gives JSON back.
var _cb: JavaScriptObject
var fps: Array = []


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	if not OS.has_feature("web"):
		return
	_cb = JavaScriptBridge.create_callback(_run)
	JavaScriptBridge.get_interface("window").qa_call = _cb
	JavaScriptBridge.eval("window.qa=s=>{window.qa_call(s);return JSON.parse(window.qa_out)}", true)


func _process(dt: float) -> void:
	fps.append(dt)
	if fps.size() > 120:
		fps.pop_front()


func _run(a: Array) -> void:
	var s := GDScript.new()
	var body := str(a[0])
	s.source_code = "extends RefCounted\nfunc run(q: Node) -> Variant:\n\tvar b = Game.battle\n\tvar sim = b.sim if b != null else null\n\tvar hud = b.hud if b != null else null\n\t" + body.replace("\n", "\n\t") + "\n\treturn null\n"
	var out: Variant = "COMPILE ERROR"
	if s.reload() == OK:
		out = s.new().run(self)
	JavaScriptBridge.get_interface("window").qa_out = JSON.stringify(out if out != null else null)


func squad(kind: String) -> Object:
	for s: Object in Game.battle.sim.squads.values():
		if s.kind == kind and not s.units.is_empty():
			return s
	return null


func css(p: Vector2) -> Array:
	var v := get_viewport().get_visible_rect().size
	var w := Vector2(DisplayServer.window_get_size()) / DisplayServer.screen_get_scale()
	return [p.x * w.x / v.x, p.y * w.y / v.y]


func world(p: Vector2) -> Array:
	return css(Game.battle.get_canvas_transform() * Iso.to(p))


func mid(c: Control) -> Array:
	return css(c.get_global_rect().get_center())
