class_name Defs
## All balance and content data. The town that is being played is chosen with use_town(); a new town adds data here, not code.

const TICK := 0.05
const RES := ["gold", "food", "wood", "stone"]
const START_RES := {"gold": 320, "food": 120, "wood": 190, "stone": 90}

## size: soldiers per squad. r: body radius. siege: multiplier against buildings.
## kb: knockback strength. pop: population used by the squad.
const UNITS := {
	"dyson": {"team": 0, "sprite": "dyson", "size": 1, "hp": 900, "atk": 46, "armor": 9, "range": 0, "speed": 96, "cd": 1.1, "r": 13, "kb": 30, "siege": 0.8, "hero": true, "scale": 1.18},
	# Human squads
	"footmen": {"team": 0, "sprite": "swordsman", "size": 12, "hp": 95, "atk": 13, "armor": 3, "range": 0, "speed": 82, "cd": 1.1, "r": 9, "cost": {"gold": 80, "food": 45}, "time": 13.0, "pop": 12},
	"archers": {"team": 0, "sprite": "archer", "size": 10, "hp": 62, "atk": 14, "armor": 1, "range": 330, "speed": 82, "cd": 1.7, "r": 9, "cost": {"gold": 100, "food": 40, "wood": 25}, "time": 15.0, "pop": 10},
	"pikemen": {"from": 1, "team": 0, "sprite": "shieldman", "size": 10, "hp": 125, "atk": 15, "armor": 6, "range": 0, "speed": 74, "cd": 1.3, "r": 10, "cost": {"gold": 120, "food": 55, "stone": 20}, "time": 17.0, "pop": 10},
	"knights": {"from": 1, "team": 0, "sprite": "knight", "size": 6, "hp": 250, "atk": 32, "armor": 9, "range": 0, "speed": 98, "cd": 1.3, "r": 12, "kb": 34, "cost": {"gold": 240, "food": 90}, "time": 24.0, "pop": 12},
	"catapult": {"from": 1, "team": 0, "sprite": "catapult", "engine": true, "shot": "bolt", "size": 1, "hp": 420, "atk": 58, "armor": 4, "range": 430, "speed": 46, "cd": 4.0, "r": 20, "kb": 46, "siege": 5.4, "splash": 58, "min": 110, "cost": {"gold": 180, "wood": 120, "stone": 40}, "time": 26.0, "pop": 6},
	# Orcs
	"grunts": {"team": 1, "sprite": "orc", "size": 10, "hp": 80, "atk": 11, "armor": 2, "range": 0, "speed": 88, "cd": 1.2, "r": 10, "cost": {"gold": 75}, "time": 10.0},
	"bone_archers": {"team": 1, "sprite": "orc_archer", "size": 8, "hp": 52, "atk": 11, "armor": 1, "range": 300, "speed": 84, "cd": 1.9, "r": 9, "cost": {"gold": 95}, "time": 12.0},
	"brutes": {"team": 1, "sprite": "ogre", "size": 5, "hp": 210, "atk": 26, "armor": 4, "range": 0, "speed": 74, "cd": 1.6, "r": 13, "kb": 26, "cost": {"gold": 145}, "time": 15.0},
	"wargs": {"team": 1, "sprite": "warg", "size": 6, "hp": 110, "atk": 18, "armor": 2, "range": 0, "speed": 135, "cd": 1.1, "r": 11, "kb": 12, "cost": {"gold": 130}, "time": 13.0},
	"troll": {"team": 1, "sprite": "troll", "size": 1, "hp": 950, "atk": 62, "armor": 6, "range": 0, "speed": 60, "cd": 2.0, "r": 18, "kb": 70, "siege": 2.0, "splash": 40, "cost": {"gold": 260}, "time": 22.0, "scale": 1.5},
	"zazi": {"team": 1, "sprite": "monach", "size": 1, "hp": 6000, "atk": 54, "armor": 8, "range": 0, "speed": 92, "cd": 1.3, "r": 28, "kb": 70, "siege": 1.5, "splash": 54, "hero": true, "scale": 2.2},
	# Goblins: small, many and full of ideas. shot: what flies. engine: a machine, slow to wind up.
	"g_cutter": {"team": 1, "folk": "goblin", "sprite": "g_cutter", "size": 14, "hp": 54, "atk": 9, "armor": 1, "range": 0, "speed": 98, "cd": 1.0, "r": 8, "cost": {"gold": 75}, "time": 10.0},
	"g_spear": {"team": 1, "folk": "goblin", "sprite": "g_spear", "size": 9, "hp": 46, "atk": 12, "armor": 1, "range": 265, "speed": 92, "cd": 1.9, "r": 8, "shot": "spear", "cost": {"gold": 95}, "time": 12.0},
	"g_bomber": {"team": 1, "folk": "goblin", "sprite": "g_bomber", "size": 5, "hp": 70, "atk": 24, "armor": 1, "range": 225, "speed": 80, "cd": 3.4, "r": 9, "kb": 18, "siege": 1.6, "splash": 40, "shot": "bomb", "cost": {"gold": 145}, "time": 15.0},
	"g_boar": {"team": 1, "folk": "goblin", "sprite": "g_boar", "size": 5, "hp": 150, "atk": 21, "armor": 3, "range": 0, "speed": 138, "cd": 1.2, "r": 13, "kb": 18, "cost": {"gold": 140}, "time": 13.0},
	"g_beast": {"team": 1, "folk": "goblin", "sprite": "g_beast", "size": 1, "hp": 1100, "atk": 64, "armor": 6, "range": 0, "speed": 58, "cd": 2.0, "r": 20, "kb": 70, "siege": 2.0, "splash": 44, "cost": {"gold": 280}, "time": 22.0, "scale": 1.5},
	"g_junk": {"team": 1, "folk": "goblin", "sprite": "g_junk", "size": 1, "hp": 420, "atk": 40, "armor": 3, "range": 385, "speed": 48, "cd": 4.4, "r": 18, "kb": 40, "siege": 3.0, "splash": 50, "min": 110, "shot": "scrap", "engine": true, "cost": {"gold": 200}, "time": 20.0, "scale": 1.15},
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
	"camp": {"sprite": "camp", "w": 130, "h": 130, "hp": 8000, "radius": 680, "pop": 40, "prod": {"gold": [10, 15, 20], "food": [5, 7, 9], "wood": [5, 7, 9], "stone": [3, 5, 7]}, "cost": {"gold": 200, "wood": 150, "stone": 100}, "shoot": {"atk": 24, "range": 360, "cd": 0.9}},
	"house": {"sprite": "house", "w": 78, "h": 78, "hp": 700, "radius": 0, "cost": {"gold": 60, "wood": 40}, "time": 10.0, "pop": 14},
	"goldmine": {"works": "gold", "sprite": "goldmine", "w": 92, "h": 92, "hp": 900, "radius": 150, "cost": {"gold": 90, "wood": 60}, "time": 14.0, "prod": {"gold": [13, 22, 34]}},
	"farm": {"works": "food", "sprite": "farm", "w": 140, "h": 140, "hp": 700, "radius": 160, "cost": {"gold": 70, "wood": 30}, "time": 10.0, "prod": {"food": [14, 23, 34]}},
	"lumberyard": {"works": "wood", "sprite": "lumberyard", "w": 96, "h": 96, "hp": 700, "radius": 160, "cost": {"gold": 65, "wood": 20}, "time": 10.0, "prod": {"wood": [13, 21, 30]}},
	"quarry": {"works": "stone", "sprite": "quarry", "w": 92, "h": 92, "hp": 900, "radius": 160, "cost": {"gold": 80, "wood": 40}, "time": 12.0, "prod": {"stone": [10, 17, 25]}},
	"barracks": {"sprite": "barracks", "w": 116, "h": 116, "hp": 1400, "radius": 0, "cost": {"gold": 120, "wood": 70, "stone": 30}, "time": 16.0, "trains": ["footmen", "pikemen"]},
	"archery": {"sprite": "archery", "w": 104, "h": 104, "hp": 1100, "radius": 0, "cost": {"gold": 120, "wood": 90}, "time": 16.0, "trains": ["archers"]},
	"tower": {"sprite": "tower", "w": 54, "h": 54, "hp": 1300, "radius": 330, "cost": {"gold": 90, "wood": 30, "stone": 60}, "time": 14.0, "unlock": "farms", "shoot": {"atk": 26, "range": 330, "cd": 1.1}},
	"siegeyard": {"from": 1, "sprite": "siegeyard", "w": 118, "h": 118, "hp": 1300, "radius": 0, "cost": {"gold": 180, "wood": 110, "stone": 70}, "time": 20.0, "trains": ["knights", "catapult"]},
	"smithy": {"sprite": "smithy", "w": 100, "h": 100, "hp": 1100, "radius": 0, "cost": {"gold": 160, "wood": 60, "stone": 60}, "time": 16.0, "unlock": "market", "smith": true},
	"humanhall": {"sprite": "humanhall", "w": 190, "h": 190, "hp": 6000, "radius": 700, "pop": 100, "prod": {"gold": [20, 30, 42]}, "trains": ["footmen", "archers", "pikemen", "knights"], "cost": {"gold": 350, "wood": 200, "stone": 200}, "shoot": {"atk": 30, "range": 380, "cd": 0.8}},
	"market": {"sprite": "market", "w": 140, "h": 140, "hp": 2000, "radius": 0, "cost": {"gold": 220, "wood": 80, "stone": 60}, "prod": {"gold": [10, 18, 28]}, "pop": 20},
	# Orc-held buildings (never placeable)
	"orc_mine": {"sprite": "orc_mine", "w": 92, "h": 92, "hp": 900, "radius": 0, "enemy": true, "works": "gold"},
	"orc_lumber": {"sprite": "orc_lumber", "w": 96, "h": 96, "hp": 700, "radius": 0, "enemy": true, "works": "wood"},
	"orc_quarry": {"sprite": "orc_quarry", "w": 92, "h": 92, "hp": 900, "radius": 0, "enemy": true, "works": "stone"},
	"orc_farmhouse": {"works": "food", "sprite": "orc_farmhouse", "w": 118, "h": 118, "hp": 1500, "radius": 0, "enemy": true, "becomes": "farm"},
	"orc_mill": {"works": "food", "sprite": "orc_mill", "w": 104, "h": 104, "hp": 1300, "radius": 0, "enemy": true, "becomes": "farm"},
	"orc_barracks": {"sprite": "orc_barracks", "w": 116, "h": 116, "hp": 1800, "radius": 0, "enemy": true, "becomes": "barracks"},
	"cy_forge": {"sprite": "cy_forge", "w": 126, "h": 126, "hp": 2600, "radius": 0, "enemy": true, "becomes": "smithy"},
	"cy_hut": {"sprite": "cy_hut", "w": 76, "h": 76, "hp": 900, "radius": 0, "enemy": true},
	"orc_market": {"sprite": "orc_market", "w": 140, "h": 140, "hp": 2000, "radius": 0, "enemy": true, "becomes": "market"},
	"orc_hut": {"sprite": "orc_hut", "w": 76, "h": 76, "hp": 600, "radius": 0, "enemy": true},
	"orc_tower": {"sprite": "orc_tower", "w": 54, "h": 54, "hp": 1000, "radius": 0, "enemy": true, "shoot": {"atk": 16, "range": 300, "cd": 1.6}},
	"gate": {"sprite": "gate", "w": 192, "h": 60, "hp": 5000, "radius": 0, "enemy": true},
	"orchall": {"sprite": "orchall", "w": 190, "h": 190, "hp": 13000, "radius": 0, "enemy": true},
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

## Smithy upgrades and what is learned from the enemy. unlock: district to hold first. of: the town it came from, known in every later town.
const GEAR := {
	"blades": {"cost": {"gold": 150, "stone": 60}, "fx": {"army_atk": 0.10}},
	"mail": {"cost": {"gold": 150, "stone": 80}, "fx": {"army_armor": 2}},
	"orc_cleaver": {"cost": {"gold": 300, "stone": 100}, "fx": {"army_atk": 0.20, "army_armor": -1}, "unlock": "townhall", "of": 0},
	"orc_hide": {"cost": {"gold": 300, "stone": 100}, "fx": {"army_armor": 3}, "unlock": "townhall", "of": 0},
	"goblin_stew": {"from": 1, "cost": {"gold": 220, "food": 120}, "fx": {"speed": 0.12}, "unlock": "market", "of": 1},
	"goblin_powder": {"from": 1, "cost": {"gold": 280, "stone": 120}, "fx": {"blast": 0.35}, "unlock": "armybase", "of": 1},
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
## Special things lying about on the map. DYSON keeps them for good. build: the builder potion works that much faster.
const RELICS := {
	"vodka": {"icon": "heart", "fx": {"build": 1.0}},
	"boots": {"icon": "deploy", "fx": {"speed": 0.10}},
	"cloak": {"icon": "hold", "fx": {"hero": 0.15}},
	"horn": {"icon": "horn", "fx": {"roar_cd": -5.0}},
	"banner": {"icon": "army", "fx": {"army_atk": 0.08}},
	"coin": {"icon": "res_gold", "fx": {"income": 0.10}},
}
## Treasures that lie in the wild and work for a while. time: seconds. gold: that many times the gold income. raid: the enemy hears the lid.
const BOOSTS := {
	"magnet": {"time": 300.0, "gold": 2.0, "fx": {}},
	"drum": {"time": 240.0, "haste": 0.30, "fx": {"speed": 0.25}},
	"bottle": {"time": 300.0, "fx": {"build": 1.0}},
	"cursed": {"time": 180.0, "gold": 3.0, "raid": true, "fx": {}},
}
const LOOT_MAX := 3                # so many lie about at once
const LOOT_WAIT := 100.0           # s until the next one turns up
const LOOT_R := 58.0
const RICH := 2.0                  # a resource building on a rich spot brings this many times as much
const RICH_R := 150.0              # how far from the spot it may stand
const FOG := 64.0                  # size of one square of the dark map
const SIGHT := 590.0               # how far men see
const WATCH := 380.0               # how near an enemy must be before our idle men go for him
const ALARM := 1000.0              # raiders this near are met by every squad that stands idle
const CITIZEN_NAMES := ["BORIS", "MOTYA", "ZHORIK", "LYOVA", "SCHMULIK", "GENA", "TOLIK", "FIMA", "YASHA", "KUZYA", "VITALIK", "SEMYON"]


## --- Towns ---
## xp, gold, income: what a district pays once and per 10 s. raid_from: where raids gather while that district is the front.
## tribute: gold per 10 s that a taken town sends to every later battle.
const TOWNS := {
	"rizhon": {
		"rev": 3, "far": 1.5, "map": Vector2(8000, 8000), "camp": Vector2(4000, 7438), "hall": Vector2(4000, 640), "gate": Vector2(4000, 1500), "wall_x": [1090.0, 6910.0],
		"rivers": [{"y": 6150.0, "bend": 60.0, "fords": [1820.0, 4000.0, 6180.0]}, {"y": 4050.0, "bend": 70.0, "fords": [1515.0, 4000.0, 6485.0]}], "thaw": 0.0, "tribute": 10, "might": 1.0,
		"start": ["footmen"],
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
		"start": ["footmen", "archers", "footmen", "archers"], "folk": "goblin",
		"rev": 3, "far": 1.4, "map": Vector2(9200, 9200), "camp": Vector2(2600, 8560), "hall": Vector2(5600, 700), "gate": Vector2(5600, 1560), "wall_x": [1150.0, 8050.0],
		"rivers": [{"y": 7050.0, "bend": 55.0, "fords": [1700.0, 4500.0, 7500.0]}, {"y": 5000.0, "bend": 65.0, "fords": [1500.0, 4600.0, 7700.0]}, {"y": 3080.0, "bend": 50.0, "fords": [2200.0, 5400.0, 7500.0]}], "thaw": 1.0, "tribute": 16, "might": 1.4,
		"skins": {"gate": "g_gate", "gate_broken": "g_gate_broken", "wall": "g_wall", "walltower": "g_walltower", "orchall": "g_hall", "orc_tower": "g_tower", "orc_hut": "g_hut", "orc_farmhouse": "g_farm", "orc_mill": "g_mill", "orc_market": "g_market", "orc_barracks": "g_barracks", "orc_mine": "g_mine", "orc_lumber": "g_lumber", "orc_quarry": "g_quarry"},
		"boss": "john", "order": ["farms", "farms2", "market", "armybase", "townhall"],
		"districts": {
			"farms": {"order": 0, "pos": Vector2(2300, 6020), "radius": 620, "capture_r": 150, "hold": 45.0,
				"xp": 120, "gold": 160, "income": {"food": 10, "gold": 5},
				"garrison": [["g_cutter", -230, -40], ["g_cutter", 240, 20], ["g_spear", 0, -170], ["g_boar", 0, 120]],
				"counter": [["g_cutter", 5.0], ["g_boar", 18.0]]},
			"farms2": {"order": 1, "pos": Vector2(7000, 6050), "radius": 620, "capture_r": 150, "hold": 45.0,
				"xp": 140, "gold": 180, "income": {"food": 10, "gold": 5},
				"garrison": [["g_cutter", -240, 20], ["g_cutter", 230, -40], ["g_spear", 0, -170], ["g_spear", 120, -170], ["g_bomber", 0, 110]],
				"counter": [["g_cutter", 5.0], ["g_bomber", 18.0]]},
			"market": {"order": 2, "pos": Vector2(4700, 4020), "radius": 640, "capture_r": 160, "hold": 75.0,
				"xp": 240, "gold": 300, "income": {"gold": 20},
				"garrison": [["g_cutter", -280, 90], ["g_cutter", 280, 90], ["g_spear", -120, -120], ["g_spear", 160, -130], ["g_bomber", 0, 40], ["g_boar", -300, -60]],
				"counter": [["g_cutter", 5.0], ["g_bomber", 22.0], ["g_beast", 45.0]]},
			"armybase": {"order": 3, "pos": Vector2(7400, 2330), "radius": 600, "capture_r": 160, "hold": 75.0,
				"xp": 320, "gold": 350, "income": {"gold": 12, "stone": 8},
				"garrison": [["g_cutter", -260, 80], ["g_cutter", 0, 170], ["g_cutter", 240, 80], ["g_spear", -130, -100], ["g_spear", 150, -110], ["g_bomber", -60, 60], ["g_boar", 160, 60], ["g_beast", 0, 20], ["g_junk", 40, -60]],
				"counter": [["g_boar", 5.0], ["g_cutter", 18.0], ["g_beast", 40.0]]},
			"townhall": {"order": 4, "pos": Vector2(5600, 800), "radius": 780, "capture_r": 0, "hold": 0.0,
				"xp": 900, "gold": 1000, "income": {"gold": 16},
				"garrison": [["g_cutter", -330, 330], ["g_cutter", 330, 330], ["g_spear", -200, 420], ["g_spear", 200, 420], ["g_bomber", -120, 240], ["g_bomber", 120, 240], ["g_beast", 0, 330], ["g_cutter", 0, 440], ["g_spear", 0, 200], ["g_boar", -440, 260], ["g_boar", 440, 260], ["g_beast", -240, 330], ["g_junk", 260, 230]],
				"counter": []}},
		"places": {
			"boatyard": {"kind": "chest", "pos": Vector2(4350, 8650), "give": {"gold": 110, "wood": 90}},
			"birchwood": {"kind": "rich", "res": "wood", "pos": Vector2(1150, 7750), "guard": [["g_cutter", 60, -90]], "bld": [["orc_lumber", 0, -60]]},
			"lostpike": {"kind": "lost", "men": "pikemen", "pos": Vector2(6050, 8250), "guard": [["g_cutter", 60, -110], ["g_spear", -60, -120]]},
			"goldbog": {"kind": "rich", "res": "gold", "pos": Vector2(7950, 8050), "guard": [["g_cutter", -80, 120], ["g_spear", 80, 110]], "bld": [["orc_mine", 0, -60]]},
			"boarpen": {"kind": "camp", "pos": Vector2(5450, 7550), "guard": [["g_boar", -90, 60], ["g_boar", 110, -20]], "bld": [["orc_hut", -90, -110], ["orc_farmhouse", 150, -120]], "give": {"gold": 180, "food": 160}},
			"mushdell": {"kind": "rich", "res": "food", "pos": Vector2(900, 6300), "guard": [["g_cutter", 90, 60]], "bld": [["orc_farmhouse", 0, -70]]},
			"powderhouse": {"kind": "camp", "pos": Vector2(4050, 6050), "guard": [["g_bomber", -110, 60], ["g_cutter", 120, 80], ["g_spear", 0, -60]], "bld": [["orc_mill", -130, -120], ["orc_quarry", 130, -120], ["orc_tower", -230, 50]], "give": {"gold": 280, "stone": 160}, "item": "coin"},
			"smuggler": {"kind": "chest", "pos": Vector2(8450, 6500), "guard": [["g_spear", 0, -90]], "give": {"gold": 180, "stone": 90}},
			"millhill": {"kind": "tower", "pos": Vector2(2950, 4300), "guard": [["g_spear", 0, -80]], "sight": 1600.0},
			"deepquarry": {"kind": "rich", "res": "stone", "pos": Vector2(1100, 4250), "guard": [["g_bomber", 60, 80], ["g_cutter", -70, 90]], "bld": [["orc_quarry", 0, -60]]},
			"oldflag": {"kind": "relic", "item": "banner", "pos": Vector2(1300, 3450), "guard": [["g_boar", 60, 60], ["g_spear", -80, 30]]},
			"lostknights": {"kind": "lost", "men": "knights", "pos": Vector2(8200, 4350), "guard": [["g_cutter", -80, 90], ["g_boar", 80, 60]]},
			"dragongold": {"kind": "rich", "res": "gold", "pos": Vector2(6750, 3700), "guard": [["g_beast", -60, 90], ["g_cutter", 80, 110]], "bld": [["orc_mine", 0, -60]]},
			"scrapyard": {"kind": "camp", "pos": Vector2(2550, 2250), "guard": [["g_cutter", -130, 70], ["g_cutter", 130, 90], ["g_junk", 0, 0], ["g_bomber", -60, -60], ["g_beast", 40, 130]], "bld": [["orc_barracks", 0, -180], ["orc_hut", -240, -90], ["orc_lumber", 270, -110], ["orc_tower", -190, 130], ["orc_tower", 200, 150]], "give": {"gold": 420, "wood": 200}},
			"darkgrove": {"kind": "rich", "res": "wood", "pos": Vector2(1050, 2150), "guard": [["g_boar", 60, 80]], "bld": [["orc_lumber", 0, -60]]},
			"spire": {"kind": "tower", "pos": Vector2(4450, 2350), "guard": [["g_spear", 0, -80], ["g_cutter", 70, 60]], "sight": 1700.0},
			"lostarrows": {"kind": "lost", "men": "archers", "pos": Vector2(8500, 3350), "guard": [["g_cutter", -70, -90]]},
		},
		# What the goblins invent with spare gold, in this order
		"tech": ["stew", "powder", "scrap", "springs"],
		"ai": {"guards": [["g_cutter", 0, 250], ["g_spear", 0, 400], ["g_bomber", -260, 200], ["g_cutter", 260, 200], ["g_beast", 0, 170]],
			"patrol": [["g_cutter", -60, 200], ["g_boar", 120, 180]],
			"last_stand": ["g_cutter", "g_boar", "g_bomber", "g_cutter", "g_spear", "g_bomber", "g_beast"],
			"raid_roster": [["g_cutter"], ["g_cutter", "g_boar"], ["g_boar", "g_cutter", "g_bomber"]]},
		"raid_from": {
			"farms": [Vector2(2300, 5350), Vector2(4500, 5900), Vector2(1000, 5700)],
			"farms2": [Vector2(7000, 5380), Vector2(4600, 5500), Vector2(8300, 5600)],
			"market": [Vector2(4750, 3400), Vector2(2300, 3700), Vector2(7400, 3800)],
			"armybase": [Vector2(6300, 2000), Vector2(3600, 2700), Vector2(8300, 1950)],
			"townhall": [Vector2(5600, 1850), Vector2(3400, 1950), Vector2(7300, 1900)]}},
	"bomboklat": {
		"rev": 2,
		"start": ["footmen", "archers", "pikemen", "knights", "footmen", "archers"],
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


## Buildings that can be put up here.
static func build_list() -> Array:
	return BUILD_ORDER.filter(func(k: String) -> bool: return open(BUILDINGS[k]))


static func trains(kind: String) -> Array:
	return BUILDINGS[kind].get("trains", []).filter(func(k: String) -> bool: return open(UNITS[k]))


const FLAT := {"r": 150.0, "cost": {"gold": 25}}          # flatten land: trees, rocks and stony slopes in this circle go
const FOE_NEAR := 430.0          # no building closer than this to a house of the enemy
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
const MOST := 350                # so many men the player can have in the story, however many houses stand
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


## Flag of the people who hold this town.
static func foe_flag() -> String:
	return "flag_goblin" if TOWNS[TOWN].get("folk", "") == "goblin" else "flag_orc"


## Scenery that is no building of the rules (wall, wall tower, broken gate) has a look of its own per town too.
static func skin(name: String) -> String:
	return TOWNS[TOWN].get("skins", {}).get(name, name)


## What the enemy buys: cyborg towns have lists of their own.
static func ai(key: String) -> Array:
	return TOWNS[TOWN].get("ai", {}).get(key, ORC_AI[key])


## Every enemy that can show up in this town.
static func foes(t: String) -> Array:
	var d: Dictionary = TOWNS[t]
	var out: Array = [d.boss]
	var add := func(k: String) -> void:
		if not out.has(k):
			out.append(k)
	for h: String in d.districts:
		for g: Array in d.districts[h].garrison + d.districts[h].counter:
			add.call(g[0])
	for id: String in d.get("places", {}):
		for g: Array in d.places[id].get("guard", []):
			add.call(g[0])
	for key: String in ["guards", "patrol"]:
		for g: Array in d.get("ai", {}).get(key, ORC_AI[key]):
			add.call(g[0])
	for k: String in d.get("ai", {}).get("last_stand", ORC_AI.last_stand):
		add.call(k)
	for r: Array in d.get("ai", {}).get("raid_roster", ORC_AI.raid_roster):
		for k: String in r:
			add.call(k)
	return out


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
