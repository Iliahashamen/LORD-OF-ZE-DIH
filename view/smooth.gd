class_name Smooth
extends Node
## Keeps the battle fluid on slow computers: when the pictures per second stay low, the browser draws fewer pixels and stretches them.
## If that does not help, the computer is busy elsewhere and the sharp picture comes back.

const STEPS := [1.0, 0.8, 0.65]
const LOW := 38.0                # below this it is not smooth
const SPAN := 4.0                # seconds of one measurement
static var level := 0
static var _done := false
var _t := -3.0                   # the first seconds of a battle do not count
var _n := 0
var _before := 0.0


func _ready() -> void:
	set_process(OS.has_feature("web") and not _done)


func _process(dt: float) -> void:
	if dt > 0.5:                    # the page was hidden or something loaded
		_t = -1.0
		_n = 0
		return
	_t += dt
	if _t < 0.0:
		return
	_n += 1
	if _t < SPAN:
		return
	_judge(_n / _t)
	_t = -0.6
	_n = 0


func _judge(fps: float) -> void:
	if _before > 0.0 and fps < _before * 1.08:
		_use(level - 1)
		_done = true
		set_process(false)
		return
	_before = 0.0
	if fps < LOW and level < STEPS.size() - 1:
		_before = fps
		_use(level + 1)


static func factor() -> float:
	return STEPS[level]


static func _use(n: int) -> void:
	level = n
	WebBridge.set_sharpness(STEPS[n])
