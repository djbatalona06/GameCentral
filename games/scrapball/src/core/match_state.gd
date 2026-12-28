## Everything needed to resume a game. Plain values only, so it saves as JSON.
class_name MatchState extends RefCounted

const SCHEMA := 1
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

const FIELDS: Array[String] = ["schema", "phase", "rng", "full_scrap", "clubs", "humans", "inning", "half", "outs",
	"balls", "strikes", "score", "line", "hits", "errors", "bat_index", "bases", "selected", "grudge", "loaded",
	"fired_side", "fired_until", "tough", "sign_reward", "after_scrap", "scrap_seed", "last_play", "highlights"]

const NEWER: Array[String] = ["tough"] ## not in saves from version 1.0, so these may be missing


func to_dict() -> Dictionary:
	var d := {}
	for f in FIELDS:
		var v: Variant = get(f)
		d[f] = v.duplicate(true) if v is Array else v
	return d


## Returns null when the saved data is not a legal game.
static func from_dict(d: Dictionary) -> MatchState:
	var s := MatchState.new()
	for f in FIELDS:
		if not d.has(f):
			if f in NEWER:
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
	if bases.size() != 3 or selected < -1 or selected == 0 or selected > 8 or grudge < 0:
		return false
	for b: Variant in bases:
		if b not in range(-1, 9):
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
	return Data.boost(Data.batter(clubs[half], bat_index[half]), "hit", tough[half])


func pitcher() -> Dictionary:
	return Data.boost(Data.clubs[clubs[1 - half]].pitcher, "throw", tough[1 - half])


func behind() -> bool:
	return score[half] < score[1 - half]


func fired_up() -> bool:
	return fired_side == half and half_key() <= fired_until


## +1 for a right-handed batter, -1 for a left-handed one.
func side_sign() -> float:
	return 1.0 if batter().bats == "R" else -1.0
