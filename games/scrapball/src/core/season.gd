## A career: one club, season after season. Only rules and numbers here; src/ui/career.gd draws it.
## Everything that can be worked out (the schedule, the level, the tokens left) is worked out, not saved,
## so a saved career has very little in it that could go wrong.
class_name Season extends RefCounted

const SCHEMA := 1
const FIELDS: Array[String] = ["schema", "seed_value", "club", "year", "full_scrap", "difficulty", "played", "table", "bracket",
	"progress", "upgrades", "color", "wear", "slugs", "ks", "results", "trophies"]
enum { WON, LOST, RUNS, AGAINST, HOMERS, POINTS } ## the columns of a table row

var schema := SCHEMA
var seed_value := 1
var club := "grifters"
var year := 1
var full_scrap := true
var difficulty := 1
var played := 0 ## games finished this year: 0-13 the season, 14 the semi-final, 15 the final
var table: Array = [] ## one row for each club, in Data.clubs order
var bracket: Array = [] ## the top four, then the two finalists, then the champion
var progress := 0 ## every point ever earned
var upgrades: Array = [0, 0, 0, 0, 0]
var color := 0
var wear: Array = []
var slugs: Array = [0, 0, 0, 0, 0, 0, 0, 0, 0] ## this year's home runs by lineup slot
var ks: Array = [0, 0, 0] ## this year's strikeouts by pitcher
var results: Array = [] ## [club, our runs, their runs, our home runs] for each game this year
var trophies: Array = [] ## one entry for each finished year


static func start(from: int, my_club: String, scrap: bool, hard: int) -> Season:
	var s := Season.new()
	s.seed_value = from & Rng.MASK
	s.club = my_club
	s.full_scrap = scrap
	s.difficulty = hard
	s._clean_table()
	return s


func _clean_table() -> void:
	table = Data.clubs.keys().map(func(_id: String) -> Array: return [0, 0, 0, 0, 0, 0])


static func row_of(id: String) -> int:
	return Data.clubs.keys().find(id)


# ---------------------------------------------------------------- the calendar

## Four games for every round. All eight clubs meet each other twice, in an order that changes each year.
func rounds() -> Array:
	var dice := Rng.new(seed_value + year * 7919)
	var ring: Array = _shuffled(Data.clubs.keys(), dice)
	var once: Array = []
	for r in 7: # the first club stays put and the rest walk round the table
		once.append(range(4).map(func(i: int) -> Array: return [ring[i], ring[7 - i]]))
		ring.insert(1, ring.pop_back())
	return _shuffled(once, dice) + _shuffled(once, dice)


static func _shuffled(from: Array, dice: Rng) -> Array:
	var all := from.duplicate()
	for i in range(all.size() - 1, 0, -1):
		var j := dice.pick(i + 1)
		var kept: Variant = all[i]
		all[i] = all[j]
		all[j] = kept
	return all


## Who we play in each round of the season.
func schedule() -> Array:
	return rounds().map(func(games: Array) -> String:
		for g: Array in games:
			if club in g:
				return g[1] if g[0] == club else g[0]
		return "")


func over() -> bool:
	return bracket.size() == 7


## "season", "semi", "final" or "over"
func stage() -> String:
	return "over" if over() else ("season" if played < Data.career.games else ("semi" if bracket.size() == 4 else "final"))


func opponent() -> String:
	match stage():
		"season": return schedule()[played]
		"semi":
			var at := bracket.find(club)
			return bracket[3 - at]
		"final": return bracket[5] if bracket[4] == club else bracket[4]
	return ""


## Each game has its own number, so one finished game can never be counted twice.
func game_id() -> int:
	return (year - 1) * 16 + played


## The next match, ready to play. We are always the home side.
func next_match(dice: int) -> MatchState:
	var foe := opponent()
	var s := Rules.new_match(dice, full_scrap, club, foe, [false, true])
	s.career = game_id()
	s.difficulty = difficulty
	s.mods[1] = upgrades.duplicate()
	var rise := mini(year - 1 + int(played >= Data.career.games), Data.career.upgrade_max) # the league gets better too
	s.mods[0] = [rise, rise, rise, rise, rise]
	if full_scrap and is_rival(foe):
		s.grudge = maxi(s.grudge, Data.career.rival_grudge)
	return s


func is_rival(id: String) -> bool:
	return Data.clubs[club].rival == id


# ---------------------------------------------------------------- after a game

static func points(won: bool, runs: int, homers: int) -> int:
	var c: Dictionary = Data.career
	return int((c.win if won else c.loss) + mini(runs, c.max_runs) * c.run + homers * c.homer)


## Counts a finished match. Returns what it earned, or {} when this is not the game we were waiting for.
func record(s: MatchState) -> Dictionary:
	if over() or s.phase != MatchState.OVER or s.career != game_id() or s.clubs != [opponent(), club]:
		return {}
	var foe := opponent()
	var homers: Array = s.slugs.map(func(side: Array) -> int: return side.reduce(func(a: int, b: int) -> int: return a + b, 0))
	var won: bool = s.score[1] > s.score[0]
	var level_before := level()
	var bonus: int = Data.career.rival_win if won and is_rival(foe) else 0
	var gained := points(won, s.score[1], homers[1]) + bonus
	progress += gained
	results.append([foe, s.score[1], s.score[0], homers[1]])
	for i in 9:
		slugs[i] += s.slugs[1][i]
	for i in 3:
		ks[i] += s.ks[1][i]
	var dice := Rng.new(seed_value * 31 + game_id() * 2654435)
	match stage():
		"season":
			_tally(club, s.score[1], s.score[0], homers[1])
			_tally(foe, s.score[0], s.score[1], homers[0])
			for g: Array in rounds()[played]:
				if club not in g:
					var r := _guess(g[0], g[1], dice)
					_tally(g[0], r[0], r[1], r[2])
					_tally(g[1], r[1], r[0], r[3])
			played += 1
			if played == int(Data.career.games):
				bracket = ranking().slice(0, 4)
				if club not in bracket:
					_finish_bracket(dice)
		"semi":
			var other: Array = [bracket[1], bracket[2]] if club in [bracket[0], bracket[3]] else [bracket[0], bracket[3]]
			var through := [club if won else foe, _winner(other[0], other[1], dice)]
			bracket += through
			played += 1
			if not won:
				_finish_bracket(dice)
		"final":
			bracket.append(club if won else foe)
			played += 1
	if over():
		trophies.append({"year": year, "won": table[row_of(club)][WON], "lost": table[row_of(club)][LOST], "place": ranking().find(club) + 1, "champion": bracket[6], "awards": awards()})
	return {"won": won, "gained": gained, "rival": bonus, "runs": mini(s.score[1], Data.career.max_runs) * int(Data.career.run), "homers": homers[1] * int(Data.career.homer),
		"base": int(Data.career.win if won else Data.career.loss), "levels": level() - level_before, "over": over()}


func _tally(id: String, us: int, them: int, homers: int) -> void:
	var row: Array = table[row_of(id)]
	row[WON if us > them else LOST] += 1
	row[RUNS] += us
	row[AGAINST] += them
	row[HOMERS] += homers
	row[POINTS] += points(us > them, us, homers)


func _finish_bracket(dice: Rng) -> void:
	if bracket.size() == 4:
		bracket += [_winner(bracket[0], bracket[3], dice), _winner(bracket[1], bracket[2], dice)]
	bracket.append(_winner(bracket[4], bracket[5], dice))


static func _winner(a: String, b: String, dice: Rng) -> String:
	var r := _guess(a, b, dice)
	return a if r[0] > r[1] else b


static func _mean(id: String, stats: Array) -> float:
	var total := 0.0
	for p: Dictionary in Data.clubs[id].lineup:
		for stat: String in stats:
			total += p[stat]
	return total / 9.0 / stats.size()


## A quick made-up score for a game nobody is watching: [runs a, runs b, homers a, homers b]
static func _guess(a: String, b: String, dice: Rng) -> Array:
	var out := []
	for pair: Array in [[a, b], [b, a]]:
		var bats := _mean(pair[0], ["power", "contact", "speed"])
		var gloves := _mean(pair[1], ["glove", "arm"])
		var expected: float = Data.career.sim_runs * (1.0 + 1.5 * (bats - gloves + 0.06))
		var runs := 0
		var chance := exp(-expected)
		var so_far := chance
		var roll := dice.unit()
		while roll > so_far and runs < 15:
			runs += 1
			chance *= expected / runs
			so_far += chance
		out.append(runs)
	if out[0] == out[1]:
		out[dice.pick(2)] += 1
	for i in 2:
		var homers := 0
		for run in out[i]:
			homers += int(dice.chance(0.3))
		out.append(homers)
	return out


# ---------------------------------------------------------------- standings, levels and prizes

## Clubs from best to worst: most wins, then most points.
func ranking() -> Array:
	var ids: Array = Data.clubs.keys()
	ids.sort_custom(func(a: String, b: String) -> bool:
		var x: Array = table[row_of(a)]
		var y: Array = table[row_of(b)]
		return [x[WON], x[POINTS], -row_of(a)] > [y[WON], y[POINTS], -row_of(b)])
	return ids


func level() -> int:
	return progress / int(Data.career.level)


## Upgrade tokens not spent yet: one for each level.
func tokens() -> int:
	return level() - upgrades.reduce(func(a: int, b: int) -> int: return a + b, 0)


func upgrade(stat: int) -> bool:
	if stat not in range(5) or tokens() < 1 or upgrades[stat] >= Data.career.upgrade_max:
		return false
	upgrades[stat] += 1
	return true


func paint(to: int) -> bool:
	if to not in range(Data.career.colors.size()) or level() < Data.career.colors[to][2]:
		return false
	color = to
	return true


## Puts something on, or takes it off again.
func dress(what: String) -> bool:
	for item: Array in Data.career.wear:
		if item[0] == what and level() >= item[2]:
			if what in wear:
				wear.erase(what)
			else:
				wear.append(what)
			return true
	return false


## What Look needs to draw our players.
func kit() -> Dictionary:
	return {club: {"color": Data.career.colors[color][1] if color else Data.clubs[club].color, "wear": wear.duplicate()}}


func awards() -> Array:
	var got: Array = []
	var mine: Array = table[row_of(club)]
	var most := func(column: int) -> bool: return table.all(func(row: Array) -> bool: return row[column] <= mine[column])
	if over() and bracket[6] == club:
		got.append("CHAMPIONS")
	if ranking()[0] == club:
		got.append("BEST RECORD")
	if most.call(RUNS):
		got.append("MOST RUNS")
	if most.call(HOMERS):
		got.append("HOME RUN KINGS")
	var slugger: int = slugs.find(slugs.max())
	if slugs[slugger] >= Data.career.slugger:
		got.append("SLUGGER: %s, %d HR" % [Data.batter(club, slugger).name, slugs[slugger]])
	var ace: int = ks.find(ks.max())
	if ks[ace] >= Data.career.ace:
		got.append("ACE: %s, %d K" % [Data.staff(club)[ace].name, ks[ace]])
	var grudge := results.slice(0, Data.career.games).filter(func(r: Array) -> bool: return is_rival(r[0]) and r[1] > r[2])
	if grudge.size() == 2:
		got.append("RIVAL BEATERS")
	return got


func next_year() -> void:
	if not over():
		return
	year += 1
	played = 0
	bracket = []
	results = []
	slugs = [0, 0, 0, 0, 0, 0, 0, 0, 0]
	ks = [0, 0, 0]
	_clean_table()


# ---------------------------------------------------------------- saving, and checking what comes back

func to_dict() -> Dictionary:
	var d := {}
	for f in FIELDS:
		var v: Variant = get(f)
		d[f] = v.duplicate(true) if v is Array else v
	return d


## Null unless every part of it makes sense. Backups come from files, so nothing is taken on trust.
static func from_dict(d: Dictionary) -> Season:
	var s := Season.new()
	for f in FIELDS:
		var v: Variant = MatchState._whole(d.get(f))
		if typeof(v) != typeof(s.get(f)):
			return null
		s.set(f, v)
	return s if s._legal() else null


static func _counts(row: Variant, size: int, top := 9999) -> bool:
	return row is Array and row.size() == size and row.all(func(n: Variant) -> bool: return n is int and n >= 0 and n <= top)


func _legal() -> bool:
	var known := func(id: Variant) -> bool: return id is String and Data.clubs.has(id)
	if schema != SCHEMA or not known.call(club) or year < 1 or year > 999 or difficulty not in range(3) or progress < 0 or progress > 9999999:
		return false
	if played not in range(17) or results.size() != played or bracket.size() not in [0, 4, 6, 7] or not bracket.all(known):
		return false
	if (played < Data.career.games) != bracket.is_empty() or played == 15 and bracket.size() == 4 or played == 16 and bracket.size() != 7:
		return false
	if not over() and not bracket.is_empty() and club not in bracket.slice(0 if bracket.size() == 4 else 4):
		return false
	if table.size() != Data.clubs.size() or not table.all(func(row: Variant) -> bool: return _counts(row, 6)):
		return false
	if not table.all(func(row: Array) -> bool: return row[WON] + row[LOST] == mini(played, Data.career.games)):
		return false
	if not _counts(upgrades, 5, Data.career.upgrade_max) or tokens() < 0 or not _counts(slugs, 9) or not _counts(ks, 3):
		return false
	if color not in range(Data.career.colors.size()) or level() < Data.career.colors[color][2]:
		return false
	for what: Variant in wear:
		if wear.count(what) != 1 or not Data.career.wear.any(func(item: Array) -> bool: return item[0] == what and level() >= item[2]):
			return false
	for r: Variant in results:
		if not r is Array or r.size() != 4 or not known.call(r[0]) or not _counts(r.slice(1), 3):
			return false
	if trophies.size() != year - 1 + int(over()):
		return false
	for i in trophies.size():
		var t: Variant = trophies[i]
		if not t is Dictionary or t.keys().size() != 6 or not known.call(t.get("champion")) or not t.get("awards") is Array:
			return false
		for key in ["year", "won", "lost", "place"]:
			if not (t.get(key) is int or t.get(key) is float) or t[key] < 0 or t[key] > 999:
				return false
			t[key] = int(t[key])
		if t.awards.size() > 9 or not t.awards.all(func(a: Variant) -> bool: return a is String and a.length() < 40):
			return false
	return true


## A career as one piece of text for a backup file. The checksum spots a file that got damaged.
func to_text() -> String:
	var state := JSON.stringify(to_dict())
	return JSON.stringify({"game": "scrapball career", "checksum": state.sha256_text(), "state": state})


static func from_text(text: String) -> Season:
	var json := JSON.new()
	if text.length() > 200000 or json.parse(text) != OK or not json.data is Dictionary:
		return null
	var d: Dictionary = json.data
	if not d.get("state") is String or not d.get("checksum") is String or d.state.sha256_text() != d.checksum:
		return null
	return from_dict(json.data) if json.parse(d.state) == OK and json.data is Dictionary else null
