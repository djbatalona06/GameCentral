## Careers: the calendar is fair, each game counts once, and damaged backups are turned away.
extends RefCounted

var t: Object


## A finished match with this score, as if it had been played.
func result(s: Season, us: int, them: int, homers := 0) -> MatchState:
	var m := s.next_match(5)
	m.phase = MatchState.OVER
	m.score = [them, us]
	m.line = [[them], [us]]
	m.slugs[1][3] = homers
	m.ks[1][0] = 2
	return m


func play_year(s: Season, dice: Rng, luck := 0.6) -> void:
	while not s.over():
		var won := dice.chance(luck)
		var got := s.record(result(s, 5 if won else 1, 2 if won else 4, 1))
		if got.is_empty():
			t.ok(false, "a career game was not counted")
			return


func test_calendar() -> void:
	for id: String in Data.clubs:
		var s := Season.start(id.length() * 77, id, true, 1)
		var games := s.schedule()
		t.eq(games.size(), 14, "%s has 14 games" % id)
		t.ok(Data.clubs.keys().all(func(foe: String) -> bool: return games.count(foe) == (0 if foe == id else 2)), "%s meets every rival twice" % id)
	var s := Season.start(1, "strays", true, 1)
	for r: Array in s.rounds():
		var seen: Array = []
		for g: Array in r:
			seen += g
		seen.sort()
		var all: Array = Data.clubs.keys()
		all.sort()
		t.eq(seen, all, "every club plays once a round")
	var first := s.schedule()
	s.year = 2
	t.ok(first != s.schedule(), "each year has its own order")


func test_progress_meter() -> void:
	t.eq(Season.points(true, 4, 2), 100 + 40 + 50, "win, runs and home runs")
	t.eq(Season.points(false, 0, 0), 25, "turning up counts for something")
	t.eq(Season.points(true, 30, 0), 200, "runs stop counting at ten")
	var s := Season.start(4, "banditos", true, 1)
	var m := result(s, 6, 2, 3)
	var got := s.record(m)
	t.eq(s.progress, got.gained, "the points go in the meter")
	t.eq(s.level(), s.progress / 250, "250 points to a level")
	t.eq(s.record(m), {}, "the same game never counts twice")
	t.eq(s.played, 1, "and the calendar only moves once")
	var wrong := result(s, 3, 1)
	wrong.career += 1
	t.eq(s.record(wrong), {}, "nor does a game from another day")
	t.eq(s.table.reduce(func(n: int, row: Array) -> int: return n + row[0], 0), 4, "four games, four winners")


func test_upgrades_and_apparel() -> void:
	var s := Season.start(4, "jackrabbits", true, 1)
	t.ok(not s.upgrade(0) and not s.paint(2) and not s.dress("shades"), "nothing is free")
	s.progress = 250 * 6
	for i in 5:
		t.ok(s.upgrade(0), "power %d" % (i + 1))
	t.ok(not s.upgrade(0), "five is the most")
	t.eq(s.tokens(), 1, "one token left")
	t.ok(s.upgrade(4) and not s.upgrade(1), "and then none")
	t.ok(s.paint(5) and s.dress("chain") and s.dress("shades"), "level 6 opens the wardrobe")
	t.ok(s.dress("shades") and s.kit().jackrabbits.wear == ["chain"], "a second tap takes it off")
	var m := s.next_match(9)
	t.eq(m.mods[1], [5, 0, 0, 0, 1], "upgrades go into the match")
	var who := Data.batter("jackrabbits", 6)
	t.ok(Rules.rating(m, 1, who, "power") > who.power + 0.15, "and make the bats better")
	t.ok(Season.from_dict(JSON.parse_string(JSON.stringify(s.to_dict()))) != null, "and the career still saves")


func test_rivalry() -> void:
	var s := Season.start(4, "strays", true, 1)
	while s.opponent() != "banditos":
		t.eq(s.next_match(1).grudge, 0, "no bad blood here")
		s.record(result(s, 3, 1))
	t.eq(s.next_match(1).grudge, 50, "rivals start half angry")
	t.eq(s.record(result(s, 3, 1)).gained, 100 + 30 + 50, "and beating them is worth more")
	var clean := Season.start(4, "strays", false, 1)
	while clean.opponent() != "banditos":
		clean.record(result(clean, 3, 1))
	t.eq(clean.next_match(1).grudge, 0, "clean rules have no grudge")


func test_whole_careers() -> void:
	var champions := 0
	var missed := 0
	for n in 30:
		var id: String = Data.clubs.keys()[n % 8]
		var s := Season.start(n * 991 + 1, id, true, n % 3)
		var dice := Rng.new(n + 50)
		for y in 3:
			play_year(s, dice, [0.45, 0.6, 0.95][y])
			t.ok(s.bracket.size() == 7 and s.trophies.size() == y + 1, "year %d ends with a champion" % (y + 1))
			t.ok(s.table.all(func(row: Array) -> bool: return row[0] + row[1] == 14), "everyone played 14")
			champions += int(s.bracket[6] == id)
			missed += int(id not in s.bracket)
			var back := Season.from_text(s.to_text())
			t.ok(back != null and back.to_dict() == s.to_dict(), "a backup comes back the same")
			t.eq(s.record(s.next_match(1) if not s.over() else MatchState.new()), {}, "no games after the final")
			s.next_year()
			t.ok(Season.from_text(s.to_text()) != null, "a new year saves too")
	print("  30 careers: %d titles, playoffs missed %d times in 90 years" % [champions, missed])
	t.ok(champions > 25 and missed > 5, "titles can be won and playoffs can be missed")


func test_awards() -> void:
	var s := Season.start(8, "owls", true, 1)
	while not s.over():
		s.record(result(s, 9, 0, 3))
	var got: Array = s.trophies[0].awards
	for want in ["CHAMPIONS", "BEST RECORD", "MOST RUNS", "HOME RUN KINGS", "RIVAL BEATERS"]:
		t.ok(want in got, "a perfect year wins %s" % want)
	t.ok(got.any(func(a: String) -> bool: return a.begins_with("SLUGGER: DUSK")), "the slugger is named: %s" % [got])


func test_bad_backups() -> void:
	var s := Season.start(3, "snappers", true, 1)
	play_year(s, Rng.new(2))
	var text := s.to_text()
	for bad: String in ["", "hello", "[]", "{}", text.left(200), text.replace("snappers", "yankees")]:
		t.ok(Season.from_text(bad) == null, "not a backup: %s" % bad.left(20))
	var cheat := func(change: Callable) -> bool:
		var d: Dictionary = JSON.parse_string(JSON.stringify(s.to_dict()))
		change.call(d)
		return Season.from_dict(d) == null
	t.ok(cheat.call(func(d: Dictionary) -> void: d.upgrades = [5, 5, 5, 5, 5]), "upgrades nobody paid for")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.wear = ["cape"]), "clothes that do not exist")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.table[0][0] = 99), "impossible standings")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.club = 7), "a club that is a number")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.trophies = [3]), "a trophy that is a number")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.erase("year")), "a missing part")
	t.ok(cheat.call(func(d: Dictionary) -> void: d.bracket = ["strays"]), "half a bracket")


func test_two_kinds_of_save() -> void:
	for path: String in SaveStore.SLOTS + SaveStore.CAREER + SaveStore.CAREER_MATCH:
		if FileAccess.file_exists(path):
			DirAccess.remove_absolute(path)
	var s := Season.start(3, "snappers", true, 1)
	t.ok(SaveStore.write_career(s) and SaveStore.load_career().club == "snappers", "a career saves")
	t.ok(SaveStore.write(Rules.new_match(1, true, "strays", "owls", [false, true])), "a friendly saves")
	t.ok(SaveStore.write(s.next_match(6)), "a career match saves")
	t.eq(SaveStore.load_game().clubs[1], "strays", "the friendly is still there")
	t.eq(SaveStore.load_game(SaveStore.CAREER_MATCH).clubs[1], "snappers", "and so is the career match")
	SaveStore.forget_career_match()
	t.ok(SaveStore.load_game(SaveStore.CAREER_MATCH) == null and SaveStore.load_game() != null, "only the career match is forgotten")
	for path: String in SaveStore.SLOTS + SaveStore.CAREER:
		if FileAccess.file_exists(path):
			DirAccess.remove_absolute(path)
