class_name Defs
## All balance and content data for RIZHON. Later towns add data here, not code.

const TICK := 0.05
const RES := ["gold", "food", "wood", "stone", "gems"]
const START_RES := {"gold": 320, "food": 120, "wood": 190, "stone": 90, "gems": 5}

## size: soldiers per squad. r: body radius. siege: multiplier against buildings.
## kb: knockback strength. pop: population used by the squad.
const UNITS := {
	# DYSON and the ten role humans (each is a squad of one veteran)
	"dyson": {"team": 0, "sprite": "dyson", "size": 1, "hp": 900, "atk": 46, "armor": 9, "range": 0, "speed": 96, "cd": 1.1, "r": 13, "kb": 30, "siege": 0.8, "hero": true, "scale": 1.18},
	"v_builder": {"team": 0, "sprite": "builder", "size": 1, "hp": 220, "atk": 6, "armor": 2, "range": 0, "speed": 84, "cd": 1.4, "r": 9, "worker": true},
	"v_archer": {"team": 0, "sprite": "archer", "size": 1, "hp": 210, "atk": 26, "armor": 2, "range": 320, "speed": 88, "cd": 1.5, "r": 9, "vet": true},
	"v_tank": {"team": 0, "sprite": "shieldman", "size": 1, "hp": 520, "atk": 20, "armor": 9, "range": 0, "speed": 78, "cd": 1.3, "r": 10, "vet": true},
	"v_sword": {"team": 0, "sprite": "swordsman", "size": 1, "hp": 330, "atk": 28, "armor": 5, "range": 0, "speed": 88, "cd": 1.1, "r": 9, "vet": true},
	"v_spear": {"team": 0, "sprite": "footman", "size": 1, "hp": 300, "atk": 25, "armor": 4, "range": 110, "speed": 86, "cd": 1.3, "r": 9, "vet": true},
	"v_axe": {"team": 0, "sprite": "axeman", "size": 1, "hp": 340, "atk": 34, "armor": 4, "range": 0, "speed": 84, "cd": 1.4, "r": 10, "vet": true, "siege": 1.6},
	"v_healer": {"team": 0, "sprite": "healer", "size": 1, "hp": 200, "atk": 0, "armor": 2, "range": 170, "speed": 84, "cd": 1.6, "r": 9, "heal": 16},
	"v_farmer": {"team": 0, "sprite": "farmer", "size": 1, "hp": 120, "atk": 0, "armor": 0, "range": 0, "speed": 60, "cd": 2.0, "r": 8, "worker": true, "citizen": true},
	"v_lumber": {"team": 0, "sprite": "lumberjack", "size": 1, "hp": 120, "atk": 0, "armor": 0, "range": 0, "speed": 60, "cd": 2.0, "r": 8, "worker": true, "citizen": true},
	"v_miner": {"team": 0, "sprite": "miner", "size": 1, "hp": 120, "atk": 0, "armor": 0, "range": 0, "speed": 60, "cd": 2.0, "r": 8, "worker": true, "citizen": true},
	# Human squads
	"footmen": {"team": 0, "sprite": "swordsman", "size": 12, "hp": 95, "atk": 13, "armor": 3, "range": 0, "speed": 82, "cd": 1.1, "r": 9, "cost": {"gold": 80, "food": 45}, "time": 13.0, "pop": 12},
	"archers": {"team": 0, "sprite": "archer", "size": 10, "hp": 62, "atk": 14, "armor": 1, "range": 330, "speed": 82, "cd": 1.7, "r": 9, "cost": {"gold": 100, "food": 40, "wood": 25}, "time": 15.0, "pop": 10},
	"pikemen": {"team": 0, "sprite": "shieldman", "size": 10, "hp": 125, "atk": 15, "armor": 6, "range": 0, "speed": 74, "cd": 1.3, "r": 10, "cost": {"gold": 120, "food": 55, "stone": 20}, "time": 17.0, "pop": 10},
	"knights": {"team": 0, "sprite": "knight", "size": 6, "hp": 250, "atk": 32, "armor": 9, "range": 0, "speed": 98, "cd": 1.3, "r": 12, "kb": 34, "cost": {"gold": 210, "food": 90, "gems": 2}, "time": 24.0, "pop": 12},
	"catapult": {"team": 0, "sprite": "catapult", "size": 1, "hp": 420, "atk": 58, "armor": 4, "range": 430, "speed": 46, "cd": 4.0, "r": 20, "kb": 46, "siege": 5.4, "splash": 58, "min": 110, "cost": {"gold": 180, "wood": 120, "stone": 40}, "time": 26.0, "pop": 6},
	# Orcs
	"grunts": {"team": 1, "sprite": "orc", "size": 10, "hp": 80, "atk": 11, "armor": 2, "range": 0, "speed": 88, "cd": 1.2, "r": 10, "cost": {"gold": 75}, "time": 10.0},
	"bone_archers": {"team": 1, "sprite": "orc_archer", "size": 8, "hp": 52, "atk": 11, "armor": 1, "range": 300, "speed": 84, "cd": 1.9, "r": 9, "cost": {"gold": 95}, "time": 12.0},
	"brutes": {"team": 1, "sprite": "ogre", "size": 5, "hp": 210, "atk": 26, "armor": 4, "range": 0, "speed": 74, "cd": 1.6, "r": 13, "kb": 26, "cost": {"gold": 145}, "time": 15.0},
	"wargs": {"team": 1, "sprite": "warg", "size": 6, "hp": 110, "atk": 18, "armor": 2, "range": 0, "speed": 135, "cd": 1.1, "r": 11, "kb": 12, "cost": {"gold": 130}, "time": 13.0},
	"troll": {"team": 1, "sprite": "troll", "size": 1, "hp": 950, "atk": 62, "armor": 6, "range": 0, "speed": 60, "cd": 2.0, "r": 18, "kb": 70, "siege": 2.0, "splash": 40, "cost": {"gold": 260}, "time": 22.0, "scale": 1.5},
	"zazi": {"team": 1, "sprite": "zazi", "size": 1, "hp": 5400, "atk": 54, "armor": 8, "range": 0, "speed": 92, "cd": 1.3, "r": 20, "kb": 70, "siege": 1.5, "splash": 54, "hero": true, "scale": 1.7},
}

const VETERANS := ["v_builder", "v_archer", "v_tank", "v_sword", "v_spear", "v_axe", "v_healer", "v_farmer", "v_lumber", "v_miner"]

## w,h: footprint in px (centered on the building's base point). Production is per 10 s by tier.
## unlock: district that must be captured first.
const BUILDINGS := {
	"camp": {"sprite": "camp", "w": 170, "h": 90, "hp": 3000, "radius": 620, "pop": 40, "prod": {"gold": [8, 12, 16]}, "trains": [], "cost": {"gold": 200, "wood": 150, "stone": 100}, "shoot": {"atk": 18, "range": 340, "cd": 1.0}},
	"house": {"sprite": "house", "w": 96, "h": 64, "hp": 700, "radius": 0, "cost": {"gold": 60, "wood": 40}, "time": 7.0, "pop": 14},
	"goldmine": {"sprite": "goldmine", "w": 116, "h": 70, "hp": 900, "radius": 150, "cost": {"gold": 90, "wood": 60}, "time": 9.0, "prod": {"gold": [13, 22, 34]}},
	"farm": {"sprite": "farm", "w": 190, "h": 110, "hp": 700, "radius": 160, "cost": {"gold": 70, "wood": 30}, "time": 7.0, "prod": {"food": [14, 23, 34]}},
	"lumberyard": {"sprite": "lumberyard", "w": 120, "h": 74, "hp": 700, "radius": 160, "cost": {"gold": 65, "wood": 20}, "time": 7.0, "prod": {"wood": [13, 21, 30]}},
	"quarry": {"sprite": "quarry", "w": 110, "h": 74, "hp": 900, "radius": 160, "cost": {"gold": 80, "wood": 40}, "time": 8.0, "prod": {"stone": [10, 17, 25]}},
	"barracks": {"sprite": "barracks", "w": 150, "h": 84, "hp": 1400, "radius": 0, "cost": {"gold": 120, "wood": 70, "stone": 30}, "time": 11.0, "trains": ["footmen", "pikemen"]},
	"archery": {"sprite": "archery", "w": 130, "h": 78, "hp": 1100, "radius": 0, "cost": {"gold": 120, "wood": 90}, "time": 11.0, "trains": ["archers"]},
	"tower": {"sprite": "tower", "w": 62, "h": 46, "hp": 1300, "radius": 330, "cost": {"gold": 90, "wood": 30, "stone": 60}, "time": 9.0, "unlock": "farms", "shoot": {"atk": 26, "range": 330, "cd": 1.1}},
	"siegeyard": {"sprite": "siegeyard", "w": 150, "h": 84, "hp": 1300, "radius": 0, "cost": {"gold": 180, "wood": 110, "stone": 70}, "time": 13.0, "unlock": "farms", "trains": ["knights", "catapult"]},
	"smithy": {"sprite": "smithy", "w": 124, "h": 76, "hp": 1100, "radius": 0, "cost": {"gold": 160, "wood": 60, "stone": 60}, "time": 11.0, "unlock": "market", "smith": true},
	"humanhall": {"sprite": "humanhall", "w": 250, "h": 130, "hp": 6000, "radius": 700, "pop": 100, "prod": {"gold": [20, 30, 42]}, "trains": ["footmen", "archers", "pikemen", "knights", "catapult"], "cost": {"gold": 350, "wood": 200, "stone": 200}, "shoot": {"atk": 30, "range": 380, "cd": 0.8}},
	"market": {"sprite": "orc_market", "w": 180, "h": 100, "hp": 2000, "radius": 0, "cost": {"gold": 220, "wood": 80, "stone": 60}, "prod": {"gold": [10, 18, 28]}, "pop": 20},
	# Orc-held buildings (never placeable)
	"orc_farmhouse": {"sprite": "orc_farmhouse", "w": 150, "h": 86, "hp": 1500, "radius": 0, "enemy": true, "becomes": "farm"},
	"orc_market": {"sprite": "orc_market", "w": 180, "h": 100, "hp": 2000, "radius": 0, "enemy": true},
	"orc_hut": {"sprite": "orc_hut", "w": 92, "h": 60, "hp": 600, "radius": 0, "enemy": true},
	"orc_tower": {"sprite": "orc_tower", "w": 62, "h": 46, "hp": 1000, "radius": 0, "enemy": true, "shoot": {"atk": 16, "range": 300, "cd": 1.6}},
	"gate": {"sprite": "gate", "w": 192, "h": 60, "hp": 5000, "radius": 0, "enemy": true},
	"orchall": {"sprite": "orchall", "w": 250, "h": 130, "hp": 13000, "radius": 0, "enemy": true},
}
const BUILD_ORDER := ["house", "goldmine", "farm", "lumberyard", "quarry", "barracks", "archery", "tower", "siegeyard", "smithy"]
const MAX_TIER := 3
const UPGRADE_MULT := [1.0, 1.4, 2.2]  # upgrade cost = cost * mult[tier]

## Conquest order with stages. Captured rewards are paid once; income is per 10 s forever.
const DISTRICTS := {
	"farms": {"order": 0, "pos": Vector2(1600, 3120), "radius": 520, "capture_r": 150, "hold": 60.0,
		"xp": 120, "gold": 140, "gems": 3, "income": {"food": 10, "gold": 5},
		"garrison": [["grunts", -230, -40], ["grunts", 240, 20], ["bone_archers", 0, -170]],
		"counter": [["grunts", 6.0], ["wargs", 20.0]]},
	"market": {"order": 1, "pos": Vector2(1600, 2060), "radius": 540, "capture_r": 160, "hold": 90.0,
		"xp": 220, "gold": 260, "gems": 5, "income": {"gold": 18},
		"garrison": [["grunts", -280, 90], ["grunts", 280, 90], ["bone_archers", -120, -120], ["bone_archers", 160, -130], ["brutes", 0, 40]],
		"counter": [["grunts", 5.0], ["brutes", 25.0], ["troll", 50.0]]},
	"townhall": {"order": 2, "pos": Vector2(1600, 620), "radius": 700, "capture_r": 0, "hold": 0.0,
		"xp": 600, "gold": 700, "gems": 15, "income": {"gold": 10},
		"garrison": [["grunts", -330, 330], ["grunts", 330, 330], ["bone_archers", -200, 420], ["bone_archers", 200, 420], ["brutes", -120, 240], ["brutes", 120, 240], ["troll", 0, 330], ["grunts", 0, 440], ["bone_archers", 0, 200]],
		"counter": []},
}
const DISTRICT_ORDER := ["farms", "market", "townhall"]

const XP_LEVELS := [100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200]

## Leveling tree: 1 point per level. Each node needs the previous tier in its branch.
const TREE := {
	"cmd1": {"branch": "commander", "tier": 0, "fx": {"aura": 0.10}},
	"cmd2": {"branch": "commander", "tier": 1, "fx": {"pop": 30}},
	"cmd3": {"branch": "commander", "tier": 2, "fx": {"roar_cd": -8.0, "aura": 0.10}},
	"war1": {"branch": "warrior", "tier": 0, "fx": {"army_hp": 0.12}},
	"war2": {"branch": "warrior", "tier": 1, "fx": {"army_atk": 0.12}},
	"war3": {"branch": "warrior", "tier": 2, "fx": {"hero": 0.35}},
	"rul1": {"branch": "ruler", "tier": 0, "fx": {"income": 0.20}},
	"rul2": {"branch": "ruler", "tier": 1, "fx": {"train_cost": -0.15}},
	"rul3": {"branch": "ruler", "tier": 2, "fx": {"train_time": -0.35}},
}
const TREE_BRANCHES := ["commander", "warrior", "ruler"]

## Smithy upgrades and captured orc gear (gear needs RIZHON captured).
const GEAR := {
	"blades": {"cost": {"gold": 150, "stone": 60}, "fx": {"army_atk": 0.10}},
	"mail": {"cost": {"gold": 150, "stone": 80}, "fx": {"army_armor": 2}},
	"orc_cleaver": {"cost": {"gold": 200, "gems": 3}, "fx": {"army_atk": 0.20, "army_armor": -1}, "unlock": "townhall"},
	"orc_hide": {"cost": {"gold": 200, "gems": 3}, "fx": {"army_armor": 3}, "unlock": "townhall"},
}

## Difficulty scales orc hp/attack, orc income and raid delay, and caps what the orcs may buy.
const DIFFICULTY := {
	"casual": {"hp": 0.8, "atk": 0.75, "income": 0.7, "raid": 1.5, "raid_max": 2, "arms": 0, "guards": 0, "patrol": 0, "calls": 2, "refills": 1},
	"normal": {"hp": 1.0, "atk": 1.0, "income": 1.0, "raid": 1.0, "raid_max": 3, "arms": 2, "guards": 4, "patrol": 1, "calls": 8, "refills": 3},
	"hard": {"hp": 1.2, "atk": 1.2, "income": 1.4, "raid": 0.7, "raid_max": 4, "arms": 4, "guards": 5, "patrol": 2, "calls": 10, "refills": 5},
}

## Orc war chest: income per second by district held, and what the gold buys.
## arms: steps of +6% health and attack; guards, calls, refills: extra town hall squads (see DIFFICULTY).
const ORC_AI := {
	"income": {"farms": 0.9, "market": 1.6, "townhall": 1.5},
	"raid_every": 150.0, "fill": 30.0, "invest": 45.0, "arms_cost": 300.0, "call_every": 13.0,
	"guards": [["grunts", 0, 250], ["bone_archers", 0, 400], ["brutes", -260, 200], ["grunts", 260, 200], ["troll", 0, 170]],
	"patrol": [["grunts", -60, 200], ["brutes", 120, 180]],
	"last_stand": ["grunts", "wargs", "brutes", "grunts", "bone_archers", "brutes", "troll"],
	"raid_roster": [["grunts"], ["grunts", "wargs"], ["wargs", "grunts", "brutes"]],
	"raid_from": {
		"farms": [Vector2(1600, 2680), Vector2(880, 2600), Vector2(2340, 2600)],
		"market": [Vector2(1600, 1700), Vector2(860, 2300), Vector2(2330, 2300)],
		"townhall": [Vector2(1600, 1420), Vector2(700, 1500), Vector2(2500, 1500)]},
}

const ROAR := {"cd": 25.0, "dur": 10.0, "radius": 300.0, "atk": 0.30}
const YABLAKA := {"charges": 2, "heal": 0.45, "radius": 240.0}
const CITIZEN_NAMES := ["BORIS", "MOTYA", "ZHORIK", "LYOVA", "SCHMULIK", "GENA", "TOLIK", "FIMA", "YASHA", "KUZYA", "VITALIK", "SEMYON"]


## --- Map of RIZHON ---
const MAP := Vector2(3200, 4600)
const CAMP_POS := Vector2(1600, 4060)
const WALL_Y := 1240.0
const WALL_X0 := 560.0
const WALL_X1 := 2640.0
const GATE_POS := Vector2(1600, 1240)
const HALL_POS := Vector2(1600, 520)
## Frozen river between the camp and the Farms, crossed by three fords.
const RIVER_Y := 3640.0
const RIVER_H := 100.0
const FORDS := [700.0, 1600.0, 2500.0]
const FORD_W := 240.0
