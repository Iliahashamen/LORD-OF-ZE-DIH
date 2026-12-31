class_name CameraRig
extends Camera2D
## Fixed 3/4 camera. It moves only on keys, drag, pinch, minimap or an explicit focus, never by itself.

const ZOOM_MIN := 0.28
const ZOOM_MAX := 1.65
const STEP := 0.12
const PAN_SPEED := 900.0
const WHEEL_GAP := 0.08         # s between wheel steps (trackpads send dozens of events)
const WHEEL_DEAD := 0.15
const PINCH_DEAD := 0.04
const PAN_KEYS := {KEY_W: Vector2.UP, KEY_UP: Vector2.UP, KEY_S: Vector2.DOWN, KEY_DOWN: Vector2.DOWN, KEY_A: Vector2.LEFT, KEY_LEFT: Vector2.LEFT, KEY_D: Vector2.RIGHT, KEY_RIGHT: Vector2.RIGHT}

var bounds := Rect2(Vector2.ZERO, Defs.MAP)
var margin_bottom := 0.0         # screen px covered by the bottom HUD
var margin_top := 0.0
var goal := Vector2.INF          # set by focus()
var zoom_goal := 1.0
var _wheel_t := 0.0
var _pinch := 1.0
var _pinch_t := -9999          # ms of the last live pinch
var _pinch_e := -9999
var _held := {}                 # pan keys that are down
var _shake := 0.0


func _ready() -> void:
	position_smoothing_enabled = false
	zoom_goal = 1.0


func _process(dt: float) -> void:
	_wheel_t = maxf(0.0, _wheel_t - dt)
	var v := Vector2.ZERO
	if Game.battle != null and Game.battle.input_blocked():
		_held.clear()
	for k: int in _held:
		v += PAN_KEYS[k]
	if v != Vector2.ZERO:
		goal = Vector2.INF
		position += v.normalized() * PAN_SPEED * dt / zoom.x
	elif goal != Vector2.INF:
		position = position.lerp(goal, 1.0 - exp(-7.0 * dt))
		if position.distance_to(goal) < 2.0:
			goal = Vector2.INF
	zoom_goal = maxf(zoom_goal, zoom_min())
	if zoom.x != zoom_goal:
		zoom = Vector2.ONE * move_toward(zoom.x, zoom_goal, 1.4 * dt)
	position = clamped(position)
	_shake = move_toward(_shake, 0.0, dt * 1.6)
	# the shake stays inside the map too
	offset = clamped(position + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * _shake * _shake * 16.0) - position if _shake > 0.0 and not Game.settings.reduced_motion else Vector2.ZERO


## Keys are tracked by their own events: macOS never reports the release of a key pressed together with Cmd,
## and a window that loses focus misses releases, which would leave the camera running.
func _input(e: InputEvent) -> void:
	if not e is InputEventKey:
		return
	var k := (e as InputEventKey).physical_keycode if (e as InputEventKey).physical_keycode != KEY_NONE else (e as InputEventKey).keycode
	if k == KEY_META or k == KEY_CTRL or e.meta_pressed or e.ctrl_pressed:
		_held.clear()
	elif PAN_KEYS.has(k):
		if e.pressed:
			_held[k] = true
		else:
			_held.erase(k)


func release() -> void:
	_held.clear()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_held.clear()


## As far out as the whole width of the map, never past its edge.
func zoom_min() -> float:
	var v := get_viewport_rect().size
	return clampf(maxf(v.x / bounds.size.x, (v.y - margin_top - margin_bottom) / bounds.size.y), ZOOM_MIN, 1.0)


func clamped(p: Vector2) -> Vector2:
	var half := get_viewport_rect().size * 0.5 / zoom.x
	var lo := bounds.position + half - Vector2(0, margin_top / zoom.x)
	var hi := bounds.end - half + Vector2(0, margin_bottom / zoom.x)
	return Vector2(clampf(p.x, lo.x, hi.x) if lo.x < hi.x else bounds.get_center().x, clampf(p.y, lo.y, hi.y) if lo.y < hi.y else bounds.get_center().y)


func drag(screen_delta: Vector2) -> void:
	goal = Vector2.INF
	position = clamped(position - screen_delta / zoom.x)


func wheel(dir: float, factor: float) -> void:
	if absf(factor) < WHEEL_DEAD or _wheel_t > 0.0:
		return
	_wheel_t = WHEEL_GAP
	zoom_goal = clampf(zoom_goal * (1.0 + STEP * dir), zoom_min(), ZOOM_MAX)


## A finger resting on the pad must not zoom: the first 4 % are swallowed, after that the zoom follows the fingers.
func pinch(factor: float) -> void:
	var now := Time.get_ticks_msec()
	if now - _pinch_e > 400:
		_pinch = 1.0
	_pinch_e = now
	if now - _pinch_t > 250:
		_pinch *= factor
		if absf(_pinch - 1.0) <= PINCH_DEAD:
			return
		factor = 1.0 + (_pinch - 1.0) * 0.5
	_pinch = 1.0
	_pinch_t = now
	zoom_goal = clampf(zoom.x * factor, zoom_min(), ZOOM_MAX)
	zoom = Vector2.ONE * zoom_goal
	position = clamped(position)


## Centre of the part of the screen that the HUD leaves free, as an offset from the camera in world px.
func free_offset() -> Vector2:
	return Vector2(0, (margin_top - margin_bottom) * 0.5 / zoom.x)


## World rectangle not covered by the bars of the HUD.
func free_rect() -> Rect2:
	var r := rect()
	r.position.y += margin_top / zoom.x
	r.size.y -= (margin_top + margin_bottom) / zoom.x
	return r


func shake(a: float) -> void:
	_shake = clampf(maxf(_shake, a), 0.0, 1.0)


func rect() -> Rect2:
	var s := get_viewport_rect().size / zoom.x
	return Rect2(position - s * 0.5, s)
