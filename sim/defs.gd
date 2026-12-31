class_name Defs
## All balance and content data. The town that is being played is chosen with use_town(); a new town adds data here, not code.

const TICK := 0.05
const RES := ["gold", "food", "wood", "stone"]
const START_RES := {"gold": 320, "food": 120, "wood": 190, "stone": 90}

## size: soldiers per squad. r: body radius. siege: multiplier against buildings.
## kb: knockback strength. pop: population used by the squad.
const UNITS := {
	# DYSON and ILLYOS, the builder (his kind is still called v_builder)
	"dyson": {"team": 0, "sprite": "dyson", "size": 1, "hp": 900, "atk": 46, "armor": 9, "range": 0, "speed": 96, "cd": 1.1, "r": 13, "kb": 30, "siege": 0.8, "hero": true, "scale": 1.18},
	"v_builder": {"team": 0, "sprite": "illyos", "size": 1, "hp": 300, "atk": 6, "armor": 2, "range": 0, "speed": 96, "cd": 1.4, "r": 9, "worker": true},
	# Human squads
	"footmen": {"team": 0, "sprite": "swordsman", "size": 12, "hp": 95, "atk": 13, "armor": 3, "range": 0, "speed": 82, "cd": 1.1, "r": 9, "cost": {"gold": 80, "food": 45}, "time": 13.0, "pop": 12},
	"archers": {"team": 0, "sprite": "archer", "size": 10, "hp": 62, "atk": 14, "armor": 1, "range": 330, "speed": 82, "cd": 1.7, "r": 9, "cost": {"gold": 100, "food": 40, "wood": 25}, "time": 15.0, "pop": 10},
	"pikemen": {"from": 1, "team": 0, "sprite": "shieldman", "size": 10, "hp": 125, "atk": 15, "armor": 6, "range": 0, "speed": 74, "cd": 1.3, "r": 10, "cost": {"gold": 120, "food": 55, "stone": 20}, "time": 17.0, "pop": 10},
	"knights": {"from": 1, "team": 0, "sprite": "knight", "size": 6, "hp": 250, "atk": 32, "armor": 9, "range": 0, "speed": 98, "cd": 1.3, "r": 12, "kb": 34, "cost": {"gold": 240, "food": 90}, "time": 24.0, "pop": 12},
	"catapult": {"from": 1, "team": 0, "sprite": "catapult", "size": 1, "hp": 420, "atk": 58, "armor": 4, "range": 430, "speed": 46, "cd": 4.0, "r": 20, "kb": 46, "siege": 5.4, "splash": 58, "min": 110, "cost": {"gold": 180, "wood": 120, "stone": 40}, "time": 26.0, "pop": 6},
	# Orcs
	"grunts": {"team": 1, "sprite": "orc", "size": 10, "hp": 80, "atk": 11, "armor": 2, "range": 0, "speed": 88, "cd": 1.2, "r": 10, "cost": {"gold": 75}, "time": 10.0},
	"bone_archers": {"team": 1, "sprite": "orc_archer", "size": 8, "hp": 52, "atk": 11, "armor": 1, "range": 300, "speed": 84, "cd": 1.9, "r": 9, "cost": {"gold": 95}, "time": 12.0},
	"brutes": {"team": 1, "sprite": "ogre", "size": 5, "hp": 210, "atk": 26, "armor": 4, "range": 0, "speed": 74, "cd": 1.6, "r": 13, "kb": 26, "cost": {"gold": 145}, "time": 15.0},
	"wargs": {"team": 1, "sprite": "warg", "size": 6, "hp": 110, "atk": 18, "armor": 2, "range": 0, "speed": 135, "cd": 1.1, "r": 11, "kb": 12, "cost": {"gold": 130}, "time": 13.0},
	"troll": {"team": 1, "sprite": "troll", "size": 1, "hp": 950, "atk": 62, "armor": 6, "range": 0, "speed": 60, "cd": 2.0, "r": 18, "kb": 70, "siege": 2.0, "splash": 40, "cost": {"gold": 260}, "time": 22.0, "scale": 1.5},
	"zazi": {"team": 1, "sprite": "monach", "size": 1, "hp": 6000, "atk": 54, "armor": 8, "range": 0, "speed": 92, "cd": 1.3, "r": 28, "kb": 70, "siege": 1.5, "splash": 54, "hero": true, "scale": 2.2},
	# Cyborgs: iron and steam
	"c_levy": {"team": 1, "sprite": "c_levy", "size": 8, "hp": 130, "atk": 14, "armor": 5, "range": 0, "speed": 76, "cd": 1.3, "r": 11, "iron": true, "cost": {"gold": 120}, "time": 12.0},
	"c_coil": {"team": 1, "sprite": "c_coil", "size": 7, "hp": 70, "atk": 14, "armor": 3, "range": 315, "speed": 78, "cd": 1.9, "r": 10, "iron": true, "cost": {"gold": 125}, "time": 13.0},
	"c_charger": {"team": 1, "sprite": "c_charger", "size": 4, "hp": 230, "atk": 29, "armor": 7, "range": 0, "speed": 126, "cd": 1.4, "r": 15, "kb": 26, "iron": true, "cost": {"gold": 190}, "time": 16.0},
	"c_walker": {"team": 1, "sprite": "c_walker", "size": 1, "hp": 1350, "atk": 68, "armor": 8, "range": 0, "speed": 58, "cd": 2.0, "r": 22, "kb": 70, "siege": 2.0, "splash": 46, "iron": true, "boom": 0.8, "cost": {"gold": 320}, "time": 24.0, "scale": 1.7},
	"ilam": {"team": 1, "sprite": "ilam", "size": 1, "hp": 6900, "atk": 62, "armor": 11, "range": 0, "speed": 82, "cd": 1.45, "r": 30, "kb": 80, "siege": 1.5, "splash": 72, "hero": true, "iron": true, "boom": 1.8, "scale": 2.6},
	"john": {"team": 1, "sprite": "john", "size": 1, "hp": 6600, "atk": 58, "armor": 10, "range": 0, "speed": 96, "cd": 1.25, "r": 20, "kb": 80, "siege": 1.5, "splash": 66, "hero": true, "scale": 1.75},
}


## w,h: footprint in px (centered on the building's base point). Production is per 10 s by tier.
## unlock: district that must be captured first.
const BUILDINGS := {
	"camp": {"sprite": "camp", "w": 170, "h": 90, "hp": 8000, "radius": 680, "pop": 40, "prod": {"gold": [10, 15, 20], "food": [5, 7, 9], "wood": [5, 7, 9], "stone": [3, 5, 7]}, "trains": [], "cost": {"gold": 200, "wood": 150, "stone": 100}, "shoot": {"atk": 24, "range": 360, "cd": 0.9}},
	"house": {"sprite": "house", "w": 96, "h": 64, "hp": 700, "radius": 0, "cost": {"gold": 60, "wood": 40}, "time": 7.0, "pop": 14},
	"goldmine": {"works": "gold", "sprite": "goldmine", "w": 116, "h": 70, "hp": 900, "radius": 150, "cost": {"gold": 90, "wood": 60}, "time": 9.0, "prod": {"gold": [13, 22, 34]}},
	"farm": {"works": "food", "sprite": "farm", "w": 190, "h": 110, "hp": 700, "radius": 160, "cost": {"gold": 70, "wood": 30}, "time": 7.0, "prod": {"food": [14, 23, 34]}},
	"lumberyard": {"works": "wood", "sprite": "lumberyard", "w": 120, "h": 74, "hp": 700, "radius": 160, "cost": {"gold": 65, "wood": 20}, "time": 7.0, "prod": {"wood": [13, 21, 30]}},
	"quarry": {"works": "stone", "sprite": "quarry", "w": 110, "h": 74, "hp": 900, "radius": 160, "cost": {"gold": 80, "wood": 40}, "time": 8.0, "prod": {"stone": [10, 17, 25]}},
	"barracks": {"sprite": "barracks", "w": 150, "h": 84, "hp": 1400, "radius": 0, "cost": {"gold": 120, "wood": 70, "stone": 30}, "time": 11.0, "trains": ["footmen", "pikemen"]},
	"archery": {"sprite": "archery", "w": 130, "h": 78, "hp": 1100, "radius": 0, "cost": {"gold": 120, "wood": 90}, "time": 11.0, "trains": ["archers"]},
	"tower": {"sprite": "tower", "w": 62, "h": 46, "hp": 1300, "radius": 330, "cost": {"gold": 90, "wood": 30, "stone": 60}, "time": 9.0, "unlock": "farms", "shoot": {"atk": 26, "range": 330, "cd": 1.1}},
	"siegeyard": {"from": 1, "sprite": "siegeyard", "w": 150, "h": 84, "hp": 1300, "radius": 0, "cost": {"gold": 180, "wood": 110, "stone": 70}, "time": 13.0, "trains": ["knights", "catapult"]},
	"smithy": {"sprite": "smithy", "w": 124, "h": 76, "hp": 1100, "radius": 0, "cost": {"gold": 160, "wood": 60, "stone": 60}, "time": 11.0, "unlock": "market", "smith": true},
	"humanhall": {"sprite": "humanhall", "w": 250, "h": 130, "hp": 6000, "radius": 700, "pop": 100, "prod": {"gold": [20, 30, 42]}, "trains": ["footmen", "archers", "pikemen", "knights", "catapult"], "cost": {"gold": 350, "wood": 200, "stone": 200}, "shoot": {"atk": 30, "range": 380, "cd": 0.8}},
	"market": {"sprite": "orc_market", "w": 180, "h": 100, "hp": 2000, "radius": 0, "cost": {"gold": 220, "wood": 80, "stone": 60}, "prod": {"gold": [10, 18, 28]}, "pop": 20},
	# Orc-held buildings (never placeable)
	"orc_mine": {"sprite": "orc_mine", "w": 116, "h": 70, "hp": 900, "radius": 0, "enemy": true, "works": "gold"},
	"orc_lumber": {"sprite": "orc_lumber", "w": 120, "h": 74, "hp": 700, "radius": 0, "enemy": true, "works": "wood"},
	"orc_quarry": {"sprite": "orc_quarry", "w": 110, "h": 74, "hp": 900, "radius": 0, "enemy": true, "works": "stone"},
	"orc_farmhouse": {"works": "food", "sprite": "orc_farmhouse", "w": 150, "h": 86, "hp": 1500, "radius": 0, "enemy": true, "becomes": "farm"},
	"orc_mill": {"works": "food", "sprite": "orc_mill", "w": 130, "h": 80, "hp": 1300, "radius": 0, "enemy": true, "becomes": "farm"},
	"orc_barracks": {"sprite": "orc_barracks", "w": 150, "h": 84, "hp": 1800, "radius": 0, "enemy": true, "becomes": "barracks"},
	"cy_forge": {"sprite": "cy_forge", "w": 160, "h": 90, "hp": 2600, "radius": 0, "enemy": true, "becomes": "smithy"},
	"cy_hut": {"sprite": "cy_hut", "w": 100, "h": 56, "hp": 900, "radius": 0, "enemy": true},
	"orc_market": {"sprite": "orc_market", "w": 180, "h": 100, "hp": 2000, "radius": 0, "enemy": true, "becomes": "market"},
	"orc_hut": {"sprite": "orc_hut", "w": 92, "h": 60, "hp": 600, "radius": 0, "enemy": true},
	"orc_tower": {"sprite": "orc_tower", "w": 62, "h": 46, "hp": 1000, "radius": 0, "enemy": true, "shoot": {"atk": 16, "range": 300, "cd": 1.6}},
	"gate": {"sprite": "gate", "w": 192, "h": 60, "hp": 5000, "radius": 0, "enemy": true},
	"orchall": {"sprite": "orchall", "w": 250, "h": 130, "hp": 13000, "radius": 0, "enemy": true},
}
const BUILD_ORDER := ["house", "goldmine", "farm", "lumberyard", "quarry", "barracks", "archery", "tower", "siegeyard", "smithy"]
const MAX_TIER := 3
const UPGRADE_MULT := [1.0, 1.4, 2.2]  # upgrade cost = cost * mult[tier]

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
	"orc_cleaver": {"cost": {"gold": 300, "stone": 100}, "fx": {"army_atk": 0.20, "army_armor": -1}, "unlock": "townhall"},
	"orc_hide": {"cost": {"gold": 300, "stone": 100}, "fx": {"army_armor": 3}, "unlock": "townhall"},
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
	"income": {"farms": 0.9, "farms2": 0.9, "market": 1.6, "armybase": 1.4, "workshop": 1.8, "townhall": 1.5},
	"raid_every": 150.0, "fill": 30.0, "invest": 45.0, "arms_cost": 300.0, "call_every": 13.0,
	"guards": [["grunts", 0, 250], ["bone_archers", 0, 400], ["brutes", -260, 200], ["grunts", 260, 200], ["troll", 0, 170]],
	"patrol": [["grunts", -60, 200], ["brutes", 120, 180]],
	"last_stand": ["grunts", "wargs", "brutes", "grunts", "bone_archers", "brutes", "troll"],
	"raid_roster": [["grunts"], ["grunts", "wargs"], ["wargs", "grunts", "brutes"]],
}

const ROAR := {"cd": 25.0, "dur": 10.0, "radius": 300.0, "atk": 0.30}
const YABLAKA := {"charges": 2, "heal": 0.45, "radius": 240.0}
## Special things lying about on the map. DYSON keeps them for good. build: ILLYOS works that much faster.
const RELICS := {
	"vodka": {"icon": "heart", "fx": {"build": 1.0}},
	"boots": {"icon": "deploy", "fx": {"speed": 0.10}},
	"cloak": {"icon": "hold", "fx": {"hero": 0.15}},
	"horn": {"icon": "horn", "fx": {"roar_cd": -5.0}},
	"banner": {"icon": "army", "fx": {"army_atk": 0.08}},
	"coin": {"icon": "res_gold", "fx": {"income": 0.10}},
}
const RICH := 2.0                  # a resource building on a rich spot brings this many times as much
const RICH_R := 150.0              # how far from the spot it may stand
const FOG := 64.0                  # size of one square of the dark map
const SIGHT := 470.0               # how far men see
const CITIZEN_NAMES := ["BORIS", "MOTYA", "ZHORIK", "LYOVA", "SCHMULIK", "GENA", "TOLIK", "FIMA", "YASHA", "KUZYA", "VITALIK", "SEMYON"]


## --- Towns ---
## xp, gold, income: what a district pays once and per 10 s. raid_from: where raids gather while that district is the front.
## tribute: gold per 10 s that a taken town sends to every later battle.
const TOWNS := {
	"rizhon": {
		"rev": 2, "far": 1.5, "map": Vector2(8000, 8000), "camp": Vector2(4000, 7438), "hall": Vector2(4000, 640), "gate": Vector2(4000, 1500), "wall_x": [1090.0, 6910.0],
		"rivers": [{"y": 6150.0, "bend": 60.0, "fords": [1820.0, 4000.0, 6180.0]}, {"y": 4050.0, "bend": 70.0, "fords": [1515.0, 4000.0, 6485.0]}], "thaw": 0.0, "tribute": 10, "might": 1.0,
		"start": ["footmen"], "march": [],
		"boss": "zazi", "order": ["farms", "market", "townhall"],
		"districts": {
			"farms": {"order": 0, "pos": Vector2(2303, 5111), "radius": 620, "capture_r": 150, "hold": 50.0,
				"xp": 120, "gold": 160, "income": {"food": 10, "gold": 5},
				"garrison": [["grunts", -230, -40], ["grunts", 240, 20], ["bone_archers", 0, -170]],
				"counter": [["grunts", 6.0], ["wargs", 20.0]]},
			"market": {"order": 1, "pos": Vector2(5454, 3265), "radius": 640, "capture_r": 160, "hold": 70.0,
				"xp": 220, "gold": 280, "income": {"gold": 18},
				"garrison": [["grunts", -280, 90], ["grunts", 280, 90], ["bone_archers", -120, -120], ["bone_archers", 160, -130], ["brutes", 0, 40]],
				"counter": [["grunts", 5.0], ["brutes", 25.0], ["troll", 50.0]]},
			"townhall": {"order": 2, "pos": Vector2(4000, 740), "radius": 760, "capture_r": 0, "hold": 0.0,
				"xp": 600, "gold": 700, "income": {"gold": 10},
				"garrison": [["grunts", -330, 330], ["grunts", 330, 330], ["bone_archers", -200, 420], ["bone_archers", 200, 420], ["brutes", -120, 240], ["brutes", 120, 240], ["troll", 0, 330], ["grunts", 0, 440], ["bone_archers", 0, 200]],
				"counter": []},
		},
		# What lies off the road. kind: rich (res: which building doubles there), chest (give), relic (item), lost (men who join),
		# tower (opens the map around), camp (a small base: guards, buildings, give and perhaps an item)
		"places": {
			"wreck": {"kind": "chest", "pos": Vector2(2582, 7053), "give": {"gold": 90, "wood": 70}},
			"oldwood": {"kind": "rich", "res": "wood", "pos": Vector2(1491, 6756), "guard": [["wargs", 40, -90]], "bld": [["orc_lumber", 0, -60]]},
			"lostbow": {"kind": "lost", "men": "archers", "pos": Vector2(5527, 6860), "guard": [["grunts", 60, -110]]},
			"goldhill": {"kind": "rich", "res": "gold", "pos": Vector2(6569, 6619), "guard": [["grunts", -80, 120]], "bld": [["orc_mine", 0, -60]]},
			"still": {"kind": "relic", "item": "vodka", "pos": Vector2(1067, 5833), "guard": [["bone_archers", 60, -100]]},
			"wolfden": {"kind": "camp", "pos": Vector2(6485, 5512), "guard": [["wargs", -90, 60], ["wargs", 110, -20]], "bld": [["orc_hut", -40, -110], ["orc_hut", 150, -80]], "give": {"gold": 160, "food": 120}},
			"cart": {"kind": "chest", "pos": Vector2(4145, 4694), "guard": [["grunts", 0, -90]], "give": {"gold": 120, "stone": 80}},
			"fatfield": {"kind": "rich", "res": "food", "pos": Vector2(1043, 4429), "guard": [["grunts", 90, 60]], "bld": [["orc_farmhouse", 0, -70]]},
			"raiders": {"kind": "camp", "pos": Vector2(6569, 4533), "guard": [["grunts", -110, 60], ["grunts", 120, 80], ["bone_archers", 0, -60]], "bld": [["orc_hut", -130, -110], ["orc_barracks", 90, -120], ["orc_tower", -210, 40]], "give": {"gold": 260, "wood": 120}, "item": "boots"},
			"watch": {"kind": "tower", "pos": Vector2(2970, 3570), "guard": [["bone_archers", 0, -80]], "sight": 1500.0},
			"quarryhill": {"kind": "rich", "res": "stone", "pos": Vector2(1091, 3329), "guard": [["brutes", 60, 80]], "bld": [["orc_quarry", 0, -60]]},
			"lostmen": {"kind": "lost", "men": "footmen", "pos": Vector2(1273, 2503), "guard": [["grunts", 70, -90], ["bone_archers", -60, -130]]},
			"warlord": {"kind": "camp", "pos": Vector2(2606, 2623), "guard": [["grunts", -130, 70], ["grunts", 130, 90], ["brutes", 0, 20], ["bone_archers", -60, -90]], "bld": [["orc_barracks", -10, -170], ["orc_hut", -220, -80], ["orc_hut", 210, -90], ["orc_tower", -170, 130], ["orc_tower", 190, 140]], "give": {"gold": 380, "stone": 150}, "item": "cloak"},
			"deepgold": {"kind": "rich", "res": "gold", "pos": Vector2(6909, 2463), "guard": [["troll", -60, 90], ["grunts", 70, 110]], "bld": [["orc_mine", 0, -60]]},
			"grave": {"kind": "relic", "item": "horn", "pos": Vector2(6121, 1885), "guard": [["bone_archers", -90, 40], ["wargs", 60, 60]]},
		},
		"raid_from": {
			"farms": [Vector2(2353, 4511), Vector2(4000, 5031), Vector2(1091, 5111)],
			"market": [Vector2(5404, 2815), Vector2(4000, 3747), Vector2(6666, 3586)],
			"townhall": [Vector2(4000, 1750), Vector2(2182, 1741), Vector2(5939, 1701)]}},
	"amsterdam": {
		"start": ["footmen", "archers"], "march": ["footmen", "archers"],
		"map": Vector2(3840, 5440), "camp": Vector2(1920, 4900), "hall": Vector2(1920, 680), "gate": Vector2(1920, 1400), "wall_x": [560.0, 3280.0],
		"rivers": [{"y": 4440.0, "bend": 14.0, "fords": [900.0, 1920.0, 2940.0]}, {"y": 3240.0, "bend": 14.0, "fords": [1120.0, 1920.0, 2720.0]}], "thaw": 1.0, "tribute": 16, "might": 1.4,
		"boss": "john", "order": ["farms", "farms2", "market", "armybase", "townhall"],
		"districts": {
			"farms": {"order": 0, "pos": Vector2(1120, 3860), "radius": 520, "capture_r": 150, "hold": 45.0,
				"xp": 120, "gold": 160, "income": {"food": 10, "gold": 5},
				"garrison": [["grunts", -230, -40], ["grunts", 240, 20], ["bone_archers", 0, -170], ["wargs", 0, 120]],
				"counter": [["grunts", 5.0], ["wargs", 18.0]]},
			"farms2": {"order": 1, "pos": Vector2(2720, 3860), "radius": 520, "capture_r": 150, "hold": 45.0,
				"xp": 140, "gold": 180, "income": {"food": 10, "gold": 5},
				"garrison": [["grunts", -240, 20], ["grunts", 230, -40], ["bone_archers", 0, -170], ["bone_archers", 120, -170], ["brutes", 0, 110]],
				"counter": [["grunts", 5.0], ["brutes", 18.0]]},
			"market": {"order": 2, "pos": Vector2(1920, 2720), "radius": 540, "capture_r": 160, "hold": 75.0,
				"xp": 240, "gold": 300, "income": {"gold": 20},
				"garrison": [["grunts", -280, 90], ["grunts", 280, 90], ["bone_archers", -120, -120], ["bone_archers", 160, -130], ["brutes", 0, 40], ["wargs", -300, -60]],
				"counter": [["grunts", 5.0], ["brutes", 22.0], ["troll", 45.0]]},
			"armybase": {"order": 3, "pos": Vector2(2740, 2000), "radius": 520, "capture_r": 160, "hold": 75.0,
				"xp": 320, "gold": 350, "income": {"gold": 12, "stone": 8},
				"garrison": [["grunts", -260, 80], ["grunts", 0, 170], ["grunts", 240, 80], ["bone_archers", -130, -100], ["bone_archers", 150, -110], ["brutes", -60, 60], ["brutes", 120, 60], ["troll", 0, 20]],
				"counter": [["brutes", 5.0], ["wargs", 20.0], ["troll", 40.0]]},
			"townhall": {"order": 4, "pos": Vector2(1920, 780), "radius": 720, "capture_r": 0, "hold": 0.0,
				"xp": 900, "gold": 1000, "income": {"gold": 16},
				"garrison": [["grunts", -330, 330], ["grunts", 330, 330], ["bone_archers", -200, 420], ["bone_archers", 200, 420], ["brutes", -120, 240], ["brutes", 120, 240], ["troll", 0, 330], ["grunts", 0, 440], ["bone_archers", 0, 200], ["wargs", -440, 260], ["wargs", 440, 260], ["troll", -240, 330], ["bone_archers", -80, 540]],
				"counter": []}},
		"raid_from": {
			"farms": [Vector2(1120, 3420), Vector2(1920, 3560), Vector2(560, 3700)],
			"farms2": [Vector2(2720, 3420), Vector2(1920, 3560), Vector2(3280, 3700)],
			"market": [Vector2(1920, 2280), Vector2(1080, 2500), Vector2(2720, 2620)],
			"armybase": [Vector2(1920, 1800), Vector2(1100, 1900), Vector2(3280, 1700)],
			"townhall": [Vector2(1920, 1600), Vector2(900, 1700), Vector2(3000, 1650)]}},
	"bomboklat": {
		"start": ["footmen", "archers", "pikemen", "knights"], "march": ["footmen", "archers"],
		"map": Vector2(3840, 5760), "camp": Vector2(1150, 5220), "hall": Vector2(2350, 700), "gate": Vector2(2350, 1440), "wall_x": [560.0, 3280.0],
		"rivers": [{"y": 4060.0, "bend": 40.0, "fords": [860.0, 1920.0, 2900.0]}, {"y": 2720.0, "bend": 30.0, "fords": [1000.0, 1920.0, 2840.0]}], "thaw": 1.0, "ash": 1.0, "tribute": 22, "might": 1.5,
		"skins": {"orchall": "cy_hall", "orc_tower": "cy_tower"},
		"boss": "ilam", "order": ["farms", "market", "armybase", "workshop", "townhall"],
		"districts": {
			"farms": {"order": 0, "pos": Vector2(2700, 4720), "radius": 520, "capture_r": 150, "hold": 45.0,
				"xp": 160, "gold": 200, "income": {"food": 14, "gold": 8},
				"garrison": [["grunts", -230, -40], ["grunts", 240, 20], ["bone_archers", 0, -150], ["wargs", 0, 120], ["c_levy", -60, 60]],
				"counter": [["grunts", 5.0], ["c_charger", 18.0]]},
			"market": {"order": 1, "pos": Vector2(1150, 3400), "radius": 540, "capture_r": 160, "hold": 60.0,
				"xp": 260, "gold": 320, "income": {"gold": 22},
				"garrison": [["grunts", -280, 90], ["c_levy", 270, 90], ["bone_archers", -120, -110], ["c_coil", 160, -110], ["brutes", 0, 60]],
				"counter": [["c_levy", 5.0], ["brutes", 20.0], ["c_charger", 38.0]]},
			"armybase": {"order": 2, "pos": Vector2(2700, 3400), "radius": 520, "capture_r": 160, "hold": 70.0,
				"xp": 340, "gold": 380, "income": {"gold": 14, "stone": 8},
				"garrison": [["grunts", -260, 80], ["brutes", 0, 170], ["c_levy", 240, 80], ["bone_archers", -130, -90], ["c_coil", 150, -90], ["c_charger", -60, 60], ["troll", 60, 40]],
				"counter": [["brutes", 5.0], ["c_charger", 20.0], ["troll", 40.0]]},
			"workshop": {"order": 3, "pos": Vector2(1150, 2040), "radius": 520, "capture_r": 160, "hold": 70.0,
				"xp": 420, "gold": 450, "income": {"gold": 14, "stone": 10, "wood": 10},
				"garrison": [["c_levy", -260, 80], ["c_levy", 250, 80], ["c_coil", -140, -90], ["c_coil", 150, -90], ["c_charger", 0, 170], ["c_walker", 0, 60]],
				"counter": [["c_levy", 5.0], ["c_charger", 20.0], ["c_walker", 40.0]]},
			"townhall": {"order": 4, "pos": Vector2(2350, 800), "radius": 720, "capture_r": 0, "hold": 0.0,
				"xp": 1100, "gold": 1200, "income": {"gold": 20},
				"garrison": [["c_levy", -330, 330], ["c_levy", 330, 330], ["c_coil", -200, 420], ["c_coil", 200, 420], ["brutes", -120, 240], ["brutes", 120, 240], ["c_walker", 0, 330], ["grunts", 0, 440], ["bone_archers", 0, 200], ["c_charger", -440, 260]],
				"counter": []}},
		"ai": {"guards": [["c_levy", 0, 250], ["c_coil", 0, 400], ["brutes", -260, 200], ["c_levy", 260, 200], ["c_walker", 0, 170]],
			"patrol": [["grunts", -60, 200], ["c_levy", 120, 180]],
			"last_stand": ["grunts", "c_levy", "c_charger", "brutes", "c_coil", "c_levy", "c_walker"],
			"raid_roster": [["grunts"], ["grunts", "wargs"], ["c_charger", "c_levy", "brutes"]]},
		"raid_from": {
			"farms": [Vector2(2700, 4240), Vector2(1920, 4260), Vector2(3260, 4400)],
			"market": [Vector2(1150, 2920), Vector2(1920, 3000), Vector2(620, 3000)],
			"armybase": [Vector2(2700, 2920), Vector2(1920, 3000), Vector2(3240, 3000)],
			"workshop": [Vector2(1150, 1640), Vector2(1920, 1900), Vector2(2800, 2200)],
			"townhall": [Vector2(2350, 1640), Vector2(1300, 1650), Vector2(3200, 1700)]}},
}
const CAMPAIGN := ["rizhon", "amsterdam", "bomboklat"]      # playable so far, in order
## Which town it is in the campaign: units and buildings with "from" appear there for the first time and stay.
static func stage_no() -> int:
	return CAMPAIGN.find(TOWN)


static func open(d: Dictionary) -> bool:
	return int(d.get("from", 0)) <= stage_no()


## Buildings ILLYOS can put up here.
static func build_list() -> Array:
	return BUILD_ORDER.filter(func(k: String) -> bool: return open(BUILDINGS[k]))


static func trains(kind: String) -> Array:
	return BUILDINGS[kind].get("trains", []).filter(func(k: String) -> bool: return open(UNITS[k]))


const RIVER_H := 100.0
const FORD_W := 240.0
const RING := {"income": 0.25, "hero": 0.10}   # RING OF JU, reward of NEW AMSTERDAM

const KOKA := {"speed": 0.40, "haste": 0.40}   # KOKAYINA, reward of BOMBOKLAT: works while the roar lasts

static var TOWN := ""
static var DISTRICTS := {}
static var DISTRICT_ORDER: Array = []
static var RAID_FROM := {}
static var RIVERS: Array = []
static var PLACES := {}
static var BOSS := "zazi"
static var MAP := Vector2(3200, 4600)
static var CAMP_POS := Vector2(1600, 4060)
static var GATE_POS := Vector2(1600, 1240)
static var HALL_POS := Vector2(1600, 520)
static var WALL_Y := 1240.0
static var WALL_X0 := 560.0
static var WALL_X1 := 2640.0


static func _static_init() -> void:
	use_town("rizhon")


## A building may look different in another town.
static func sprite_of(kind: String) -> String:
	return TOWNS[TOWN].get("skins", {}).get(kind, BUILDINGS[kind].sprite)


## What the enemy buys: cyborg towns have lists of their own.
static func ai(key: String) -> Array:
	return TOWNS[TOWN].get("ai", {}).get(key, ORC_AI[key])


static func use_town(t: String) -> void:
	if t == TOWN or not TOWNS.has(t):
		return
	TOWN = t
	var d: Dictionary = TOWNS[t]
	DISTRICTS = d.districts
	DISTRICT_ORDER = d.order
	RAID_FROM = d.raid_from
	RIVERS = d.rivers
	PLACES = d.get("places", {})
	BOSS = d.boss
	MAP = d.map
	CAMP_POS = d.camp
	GATE_POS = d.gate
	HALL_POS = d.hall
	WALL_Y = d.gate.y
	WALL_X0 = d.wall_x[0]
	WALL_X1 = d.wall_x[1]
