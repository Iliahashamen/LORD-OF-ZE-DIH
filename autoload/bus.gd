extends Node
## Global signals. Simulation events reach the view, HUD and audio only through here.
@warning_ignore_start("unused_signal")
signal toast(key: String, args: Array, kind: String)      # kind: info, good, warn
signal selection_changed()
signal squad_trained(squad_id: int)
signal building_done(building_id: int)
signal district_captured(id: String)
signal stage_changed(district: String, stage: int)
signal under_attack(pos: Vector2)
signal level_up(level: int)
signal boss_awake()
signal finale_started()                                  # orc hall reached 0 hp
signal town_captured()                                   # rebuild finished: show the victory panel
signal defeat()
signal fx(kind: String, pos: Vector2, data: Dictionary)  # see docs/CONTRACT.md
signal sfx(name: String, pos: Vector2)                   # pos == Vector2.INF means UI sound
signal locale_changed()
signal settings_changed()
signal place_found(id: String)
signal squad_split(id: int)          # one man left his squad
@warning_ignore_restore("unused_signal")
