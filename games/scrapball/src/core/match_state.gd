## Everything needed to resume a game. Plain values only, so it saves as JSON.
class_name MatchState extends RefCounted

const SCHEMA := 3
const PITCHING := "PRE_PITCH_PITCHING" ## top half: the home side pitches
const BATTING := "PRE_PITCH_BATTING" ## bottom half: the home side bats
const BREAK := "HALF_INNING_BREAK"
const SIGN_LIFT := "SIGN_LIFT"
const SCRAP := "SCRAP"
const OVER := "GAME_OVER"
const PHASES: Array[String] = [PITCHING, BATTING, BREAK, SIGN_LIFT, SCRAP, OVER]

var schema := SCHEMA
var phase := PITCHING
var rng := 1
var full_scrap := true
var clubs: Array = ["haymakers", "grifters"] ## [away, home]
var humans: Array = [false, true] ## who has a person playing [away, home]
var inning := 1
var half := 0 ## 0 top (away bats), 1 bottom (home bats)
var outs := 0
var balls := 0
var strikes := 0
var score: Array = [0, 0]
var line: Array = [[0], []] ## runs by inning [away, home]
var hits: Array = [0, 0]
var errors: Array = [0, 0]
var bat_index: Array = [0, 0]
var bases: Array = [-1, -1, -1] ## lineup slot standing on 1st, 2nd, 3rd
var selected := -1 ## fielding spot the player picked, -1 = let the game choose
var grudge := 0
var loaded := 0 ## Load It Up pitches left
var fired_side := -1
var fired_until := -1 ## half-inning key at whose end Fired Up expires
var sign_reward := false
var tough: Array = [0, 0] ## points of Toughness won by beating the computer in a scrap [away, home]
var after_scrap := false ## the scrap followed a third out
var scrap_seed := 0
var last_play := ""
var highlights: Array = []
# Added in schema 2. Older saves get these starting values.
var difficulty := 1 ## 0 rookie, 1 veteran, 2 legend
var mods: Array = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] ## career upgrade levels: power, contact, speed, fielding, pitching
var buffs: Array = [[0, 0, 0, 0], [0, 0, 0, 0]] ## dugout stars: power, contact, vision, speed
var drills: Array = [[0, 0, 0, 0], [0, 0, 0, 0]] ## dugout games already played since last at bat
var benched: Array = [false, false] ## that side's person is in the dugout, so the computer fields
var pitcher_index: Array = [0, 0] ## 0 the starter, then the bullpen
var stamina: Array = [100, 100]
var slugs: Array = [[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]] ## home runs by lineup slot
var ks: Array = [[0, 0, 0], [0, 0, 0]] ## strikeouts by pitcher
var career := -1 ## which career game this is, -1 = a friendly
# Added in schema 3.
var lineup: Array = [range(9), range(9)] ## who is in each batting slot: 0-8 the starters, 9-11 the bench
var used: Array = [[], []] ## players already taken out. They cannot come back

const FIELDS: Array[String] = ["schema", "phase", "rng", "full_scrap", "clubs", "humans", "inning", "half", "outs",
	"balls", "strikes", "score", "line", "hits", "errors", "bat_index", "bases", "selected", "grudge", "loaded",
	"fired_side", "fired_until", "sign_reward", "after_scrap", "scrap_seed", "last_play", "highlights"]
const SINCE_2: Array[String] = ["difficulty", "mods", "buffs", "drills", "benched", "pitcher_index", "stamina", "slugs", "ks", "career", "tough"]
const SINCE_3: Array[String] = ["lineup", "used"]


func to_dict() -> Dictionary:
	var d := {}
	for f in FIELDS + SINCE_2 + SINCE_3:
		var v: Variant = get(f)
		d[f] = v.duplicate(true) if v is Array else v
	return d


## Returns null when the saved data is not a legal game.
static func from_dict(d: Dictionary) -> MatchState:
	var s := MatchState.new()
	var from: Variant = _whole(d.get("schema"))
	var was: int = from if from is int and from in [1, 2] else SCHEMA
	for f in FIELDS + SINCE_2 + SINCE_3:
		if was < SCHEMA and f == "schema":
			continue
		if not d.has(f):
			if f == "tough" or was < 2 and f in SINCE_2 or was < 3 and f in SINCE_3: # not in older saves: keep the fresh-game value
				continue
			return null
		var v: Variant = _whole(d[f])
		if typeof(v) != typeof(s.get(f)):
			return null
		s.set(f, v)
	return s if s.legal() else null


## JSON has no whole numbers, so every number comes back as a float.
static func _whole(v: Variant) -> Variant:
	if v is float:
		return int(v)
	if v is Array:
		return v.map(_whole)
	return v


func legal() -> bool:
	if schema != SCHEMA or phase not in PHASES or inning < 1 or half not in [0, 1]:
		return false
	if outs < 0 or outs > (3 if phase == OVER else 2) or balls < 0 or balls > 3 or strikes < 0 or strikes > 2:
		return false
	for pair: Array in [clubs, humans, score, line, hits, errors, bat_index, tough]:
		if pair.size() != 2:
			return false
	for club: Variant in clubs:
		if not Data.clubs.has(club):
			return false
	for n: Variant in tough:
		if n not in range(Data.tuning.scrap.tough_max + 1):
			return false
	for i: Variant in bat_index:
		if i not in range(9):
			return false
	if bases.size() != 3 or selected < -1 or selected > 8 or grudge < 0:
		return false
	for b: Variant in bases:
		if b not in range(-1, 9):
			return false
	if difficulty not in range(3) or career < -1:
		return false
	for grid: Array in [[mods, 5, 5], [buffs, 4, 3], [drills, 4, 1], [slugs, 9, 99], [ks, 3, 99]]:
		if grid[0].size() != 2:
			return false
		for row: Variant in grid[0]:
			if not row is Array or row.size() != grid[1] or not row.all(func(n: Variant) -> bool: return n is int and n >= 0 and n <= grid[2]):
				return false
	if benched.size() != 2 or pitcher_index.size() != 2 or stamina.size() != 2:
		return false
	for side in 2:
		if not benched[side] is bool or pitcher_index[side] not in range(3) or stamina[side] not in range(101):
			return false
	if lineup.size() != 2 or used.size() != 2:
		return false
	for side in 2:
		if not lineup[side] is Array or not used[side] is Array or lineup[side].size() != 9:
			return false
		var seen: Array = lineup[side] + used[side]
		for i in seen.size():
			if seen[i] not in range(12) or seen.count(seen[i]) > 1 or i < 9 and seen[i] < 9 and seen[i] != i:
				return false
	for side in 2:
		if line[side].reduce(func(a: int, b: int) -> int: return a + b, 0) != score[side]:
			return false
	return true


func half_key() -> int:
	return (inning - 1) * 2 + half


func fielding_side() -> int:
	return 1 - half


func batter() -> Dictionary:
	return Data.batter(self, half, bat_index[half])


func pitcher() -> Dictionary:
	return Data.staff(clubs[1 - half])[pitcher_index[1 - half]]


func behind() -> bool:
	return score[half] < score[1 - half]


func fired_up() -> bool:
	return fired_side == half and half_key() <= fired_until


## +1 for a right-handed batter, -1 for a left-handed one.
func side_sign() -> float:
	return 1.0 if batter().bats == "R" else -1.0
