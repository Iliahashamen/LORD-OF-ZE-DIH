extends Node
## Music with crossfade and pooled sound effects. Everything plays through Bus.sfx and music().
## Files: res://assets/audio/music/<name>.ogg, res://assets/audio/sfx/<name>_<n>.ogg (n = 1..). Missing files are skipped.

const MUSIC_DIR := "res://assets/audio/music/"
const SFX_DIR := "res://assets/audio/sfx/"
const POOL := 16
const FADE := 1.6
const SILENT := -60.0
const ONCE := ["victory", "defeat"]       # stingers: played once, not looped
## Tracks decoded together with the key, so that the switch in the middle of a fight does not stall on the web.
const WARM := {"intro": ["calm"], "calm": ["battle", "boss"]}

## name -> [max voices, min gap (s), volume dB, pitch spread, priority]
const SFX := {
	"click": [2, 0.03, -8.0, 0.03, 9], "hover": [1, 0.05, -18.0, 0.04, 8], "panel": [1, 0.08, -10.0, 0.03, 9],
	"error": [1, 0.15, -8.0, 0.0, 9], "select": [1, 0.08, -11.0, 0.05, 8], "order": [1, 0.10, -10.0, 0.06, 8],
	"attack_order": [1, 0.12, -8.0, 0.05, 8],
	"sword": [4, 0.075, -10.0, 0.10, 2], "club": [3, 0.11, -9.0, 0.12, 2],
	"arrow": [3, 0.09, -13.0, 0.12, 1], "arrow_hit": [2, 0.11, -15.0, 0.15, 0], "body_fall": [2, 0.16, -11.0, 0.12, 1],
	"catapult": [2, 0.15, -5.0, 0.07, 4], "impact": [3, 0.12, -4.0, 0.08, 5], "explosion": [4, 0.09, -2.0, 0.10, 6],
	"collapse": [2, 0.30, -2.0, 0.05, 7], "firework": [4, 0.10, -6.0, 0.12, 5],
	"build": [2, 0.22, -13.0, 0.08, 2], "build_done": [1, 0.25, -6.0, 0.02, 7], "trained": [1, 0.30, -8.0, 0.02, 7],
	"gold": [1, 0.12, -11.0, 0.04, 6], "gem": [1, 0.15, -9.0, 0.03, 6],
	"horn": [1, 6.0, -6.0, 0.0, 9], "roar": [1, 0.5, -3.0, 0.03, 9], "level_up": [1, 0.5, -5.0, 0.0, 9],
	"capture": [1, 0.5, -4.0, 0.0, 9], "heal": [1, 0.25, -9.0, 0.04, 5],
}
const DEFAULT_RULE := [2, 0.1, -8.0, 0.05, 3]

var current := ""                          # name of the music now playing (or waiting for the first gesture)

var _unlocked := not OS.has_feature("web")
var _music: Array[AudioStreamPlayer] = []
var _mix: Array[float] = [0.0, 0.0]        # crossfade position of the two music players
var _active := 0
var _tracks := {}                          # name -> AudioStream or null
var _pool: Array[AudioStreamPlayer2D] = []
var _voice: Array[Dictionary] = []         # per pool slot: {name, prio, start}
var _variants := {}                        # name -> Array[AudioStream]
var _last_variant := {}
var _next_ok := {}                         # name -> earliest time of the next play
var _pos := Vector2.ZERO
var _half := Vector2.ZERO                  # zero until the camera reports: no distance fade


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for b: String in ["Music", "SFX"]:
		if AudioServer.get_bus_index(b) < 0:
			AudioServer.add_bus()
			var i := AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, b)
			AudioServer.set_bus_send(i, "Master")
	if not OS.has_feature("web"):
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	for i in 2:
		var p := AudioStreamPlayer.new()
		p.bus = "Music"
		p.volume_db = SILENT
		p.finished.connect(_on_music_finished.bind(i))
		add_child(p)
		_music.append(p)
	for i in POOL:
		var p := AudioStreamPlayer2D.new()
		p.bus = "SFX"
		p.max_distance = 1e6               # distance fade is computed here, only panning is left to the engine
		p.attenuation = 0.01
		p.panning_strength = 0.8
		add_child(p)
		_pool.append(p)
		_voice.append({"name": "", "prio": -1, "start": 0.0})
	_apply_volumes()
	Bus.settings_changed.connect(_apply_volumes)
	Bus.sfx.connect(play)


func _input(e: InputEvent) -> void:
	if _unlocked:
		set_process_input(false)
		return
	var gesture := (e is InputEventMouseButton or e is InputEventKey or e is InputEventScreenTouch) and e.is_pressed()
	if gesture:
		_unlocked = true
		if current != "":
			var n := current
			current = ""
			music(n)


func _process(delta: float) -> void:
	for i in 2:
		var p := _music[i]
		if not p.playing:
			continue
		var goal := 1.0 if i == _active and current != "" else 0.0
		if _mix[i] != goal:
			_mix[i] = move_toward(_mix[i], goal, delta / FADE)
			p.volume_db = linear_to_db(maxf(sin(_mix[i] * PI * 0.5), 0.001))   # equal power
		if goal == 0.0 and _mix[i] == 0.0:
			p.stop()


## Crossfades to a track. Asking for the current track does nothing. "" fades out.
func music(track: String) -> void:
	if track == current:
		return
	current = track
	if not _unlocked or track == "":
		return
	var s := _track(track)
	if s == null:
		return
	# Coming back to the track that is still fading out: just turn the fade around.
	if _music[_active].playing and _music[_active].stream == s:
		return
	_active = 1 - _active
	var p := _music[_active]
	if not (p.playing and p.stream == s):
		p.stop()
		p.stream = s
		_mix[_active] = 0.0
		p.volume_db = SILENT
		p.play()
	if OS.has_feature("web"):
		for n: String in WARM.get(track, []):
			var w := _track(n)
			if w != null and w.can_be_sampled() and not AudioServer.is_stream_registered_as_sample(w):
				AudioServer.register_stream_as_sample(w)


## The camera reports what is on screen, in world pixels.
func set_listener(pos: Vector2, half_size: Vector2) -> void:
	_pos = pos
	_half = half_size


## Plays one effect. pos == Vector2.INF is a UI sound: centered and never faded.
func play(sfx: String, pos: Vector2 = Vector2.INF) -> void:
	if not _unlocked or Game.settings.sfx <= 0.0 or Game.settings.master <= 0.0:
		return
	var now := Time.get_ticks_msec() * 0.001
	if now < _next_ok.get(sfx, 0.0):
		return
	var list := _streams(sfx)
	if list.is_empty():
		return
	var rule: Array = SFX.get(sfx, DEFAULT_RULE)
	var db: float = rule[2]
	var pan := 0.0
	if pos.is_finite() and _half.x > 0.0:
		var rel := (pos - _pos) / _half
		# Full volume in the middle, a little less at the screen edge, silent about one screen further.
		var d := rel.length()
		var gain := 1.0 - 0.25 * minf(d, 1.0)
		if d > 1.0:
			gain *= clampf(1.0 - (d - 1.0) / 1.3, 0.0, 1.0)
		gain *= clampf(1000.0 / _half.x, 0.55, 1.0)     # zoomed out: the battle is further away
		if gain < 0.04:
			return
		db += linear_to_db(gain)
		pan = clampf(rel.x * 0.5, -0.5, 0.5)
	var slot := _claim(sfx, rule)
	if slot < 0:
		return
	var same := 0
	for i in POOL:
		if i != slot and _pool[i].playing and _voice[i].name == sfx:
			same += 1
	db -= same * 1.5
	_next_ok[sfx] = now + float(rule[1]) * randf_range(0.7, 1.5)   # uneven gaps, no machine-gun rhythm
	var k := randi() % list.size()
	if list.size() > 1 and k == int(_last_variant.get(sfx, -1)):
		k = (k + 1) % list.size()
	_last_variant[sfx] = k
	var p := _pool[slot]
	p.stream = list[k]
	p.volume_db = db + randf_range(-1.5, 0.5)
	p.pitch_scale = 1.0 + randf_range(-1.0, 1.0) * float(rule[3])
	var size := get_viewport().get_visible_rect().size
	p.global_position = get_viewport().get_canvas_transform().affine_inverse() * (size * Vector2(0.5 + pan, 0.5))
	_voice[slot] = {"name": sfx, "prio": rule[4], "start": now}
	p.play()


## A free pool slot, or the slot of a less important sound, or -1.
func _claim(sfx: String, rule: Array) -> int:
	var free := -1
	var count := 0
	var worst := -1
	for i in POOL:
		if not _pool[i].playing:
			free = i
			continue
		if _voice[i].name == sfx:
			count += 1
		if _voice[i].prio < rule[4] and (worst < 0 or _voice[i].prio < _voice[worst].prio):
			worst = i
	if count >= int(rule[0]):
		return -1
	return free if free >= 0 else worst


func _on_music_finished(i: int) -> void:
	# Loops are set on the stream; this covers backends that ignore the loop flag.
	if i == _active and current != "" and not current in ONCE:
		_music[i].play()


func _apply_volumes() -> void:
	for pair: Array in [["Master", "master"], ["Music", "music"], ["SFX", "sfx"]]:
		var i := AudioServer.get_bus_index(pair[0])
		var v: float = Game.settings.get(pair[1], 0.8)
		AudioServer.set_bus_volume_db(i, linear_to_db(maxf(v * v, 0.0001)))   # squared: even steps to the ear
		AudioServer.set_bus_mute(i, v <= 0.001)


func _track(track: String) -> AudioStream:
	if not _tracks.has(track):
		var s: AudioStream = null
		var path := MUSIC_DIR + track + ".ogg"
		if ResourceLoader.exists(path):
			s = load(path) as AudioStream
			if s is AudioStreamOggVorbis:
				s.loop = not track in ONCE
		_tracks[track] = s
	return _tracks[track]


func _streams(sfx: String) -> Array:
	if not _variants.has(sfx):
		var list: Array[AudioStream] = []
		for n in range(1, 9):
			var path := "%s%s_%d.ogg" % [SFX_DIR, sfx, n]
			if not ResourceLoader.exists(path):
				break
			var s := load(path) as AudioStream
			if s != null:
				list.append(s)
		_variants[sfx] = list
	return _variants[sfx]
