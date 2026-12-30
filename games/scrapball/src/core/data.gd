## Loads the numbers and names the rules use. Everything tunable lives in src/data/*.json.
class_name Data

static var tuning: Dictionary = _load("tuning")
static var clubs: Dictionary = _coach(_load("clubs"))
static var field: Dictionary = _load("field")
static var career: Dictionary = _load("career")

const RAISES := {"hit": ["power", "contact"], "throw": ["control", "stuff", "arm"], "field": ["glove"], "run": ["speed"]}
const PITCHES: Array[String] = ["heat", "hook", "change"]
const SPOTS: Array[String] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"]


static func _load(file: String) -> Dictionary:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://src/data/%s.json" % file))
	assert(parsed is Dictionary, "src/data/%s.json is damaged" % file)
	return parsed


## Club stats run from 1 to 10 and 5 is ordinary. Each point above or below moves every player on the club.
static func _coach(all: Dictionary) -> Dictionary:
	for club: Dictionary in all.values():
		for stat: String in RAISES:
			var points: float = club.stats[stat] - 5
			club.pitcher = boost(club.pitcher, stat, points)
			club.bullpen = club.bullpen.map(func(p: Dictionary) -> Dictionary: return boost(p, stat, points))
			for group: String in ["lineup", "bench"]:
				club[group] = club[group].map(func(p: Dictionary) -> Dictionary: return boost(p, stat, points))
	return all


## The same player with some points added to one stat: "hit", "throw", "field" or "run".
static func boost(who: Dictionary, stat: String, points: float) -> Dictionary:
	if points == 0:
		return who
	var better := who.duplicate()
	for rating: String in RAISES[stat]:
		if better.has(rating):
			better[rating] = clampf(better[rating] + points * tuning.stat_point, 0.05, 1.2)
	return better


## One of a club's special numbers from clubs.json, or `usual` for everybody else.
static func perk(club: String, key: String, usual: float) -> float:
	return clubs[club].perk.get(key, usual)


static func base(i: int) -> Vector2:
	return Vector2(field.bases[i][0], field.bases[i][1])


static func spot(i: int) -> Vector2:
	return Vector2(field.spots[i].at[0], field.spots[i].at[1])


## Distance from home plate to the fence in the direction of a point.
static func fence(at: Vector2) -> float:
	var angle := atan2(at.x, at.y)
	return lerpf(field.fence.corner, field.fence.center, maxf(0.0, cos(2.0 * angle)))


## Everyone who can pitch for a club: the starter, then the bullpen.
static func staff(club: String) -> Array:
	return [clubs[club].pitcher] + clubs[club].bullpen


## Someone on a club by number: 0-8 are the starters in batting order, 9-11 sit on the bench.
static func player(club: String, number: int) -> Dictionary:
	return clubs[club].lineup[number] if number < 9 else clubs[club].bench[number - 9]


## Which batting slot covers fielding spot i (1-8). A bench player takes over the slot and the spot together.
static func slot_at(club: String, i: int) -> int:
	return clubs[club].lineup.find_custom(func(p: Dictionary) -> bool: return p.pos == SPOTS[i])


## Who is standing at fielding spot i (0 = pitcher) right now. s is a MatchState or its to_dict().
static func fielder(s: Variant, side: int, i: int) -> Dictionary:
	if i == 0:
		return {"speed": 0.4, "glove": 0.5, "arm": 0.7}.merged(staff(s.clubs[side])[s.pitcher_index[side]])
	return batter(s, side, slot_at(s.clubs[side], i))


## Who is in a batting slot right now.
static func batter(s: Variant, side: int, slot: int) -> Dictionary:
	return player(s.clubs[side], s.lineup[side][slot])
