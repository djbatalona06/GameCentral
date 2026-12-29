## The rulebook: counts, walks, outs, extra innings, dirty play, the scrap. PRD ids are in the names.
extends RefCounted

var t: Object
const BALL := {"x": 0.0, "y": 1.7}
const STRIKE := {"x": 0.0, "y": 0.0}


func game(full := true) -> MatchState:
	return Rules.new_match(42, full, "grifters", "haymakers", [false, true])


func flight(at: Dictionary, more := {}) -> Dictionary:
	return {"type": "heat", "x": at.x, "y": at.y, "time": 0.8, "loaded": false, "wild": false, "break_x": 0.0, "break_y": 0.0}.merged(more, true)


func take(s: MatchState, at: Dictionary, more := {}, steal := 0) -> Dictionary:
	var r := Rules.plate(s, flight(at, more), {"do": "take"}, steal)
	Rules.after_play(s, r.events)
	return r


func has(events: Array, kind: String) -> bool:
	return events.any(func(e: Dictionary) -> bool: return e.e == kind)


func test_match02_walk_forces_only_who_it_must() -> void:
	var s := game()
	s.bases = [-1, 4, -1]
	for i in 4:
		take(s, BALL)
	t.eq(s.bases, [0, 4, -1], "walk with a runner on second leaves them there")
	for i in 4:
		take(s, BALL)
	t.eq(s.bases, [1, 0, 4], "walk with first and second fills the bases")
	for i in 4:
		take(s, BALL)
	t.eq([s.bases, s.score], [[2, 1, 0], [1, 0]], "bases-loaded walk scores one")
	t.eq(s.bat_index[0], 3, "each walk brings up the next batter")


func test_match02_strikeouts_and_fouls() -> void:
	var s := game()
	s.strikes = 2
	var r := Rules.plate(s, flight(STRIKE), {"do": "swing", "t": 0.95, "x": 0.0, "y": 0.0})
	t.eq([r.call, s.strikes, s.outs], ["foul", 2, 0], "a foul with two strikes stays alive")
	take(s, STRIKE)
	t.eq([s.outs, s.strikes, s.balls], [1, 0, 0], "strike three is an out and clears the count")
	r = Rules.plate(s, flight(BALL), {"do": "swing", "t": 1.4, "x": 0.0, "y": 0.0})
	t.eq([r.call, s.strikes], ["whiff", 1], "a missed swing at a ball is a strike")


func test_match01_halves_innings_and_line_score() -> void:
	var s := game()
	for i in 9:
		take(s, STRIKE)
	t.eq([s.phase, s.half, s.inning, s.outs], [MatchState.BREAK, 1, 1, 0], "three outs end the half")
	t.eq(s.line, [[0], [0]], "line score opens the next box")
	Rules.leave_break(s)
	t.eq(s.phase, MatchState.SIGN_LIFT, "DUGOUT-01 player due to bat gets Sign Lift")
	Rules.leave_sign_lift(s, true)
	t.eq([s.phase, s.sign_reward], [MatchState.BATTING, true], "success is remembered")
	take(s, STRIKE)
	t.eq(s.sign_reward, false, "the reveal is spent by the first pitch")
	for i in 8:
		take(s, STRIKE)
	Rules.leave_break(s)
	t.eq([s.phase, s.inning, s.half], [MatchState.PITCHING, 2, 0], "no Sign Lift when the player is about to pitch")


func test_match01_endings() -> void:
	var s := game()
	s.inning = 3
	s.line = [[0, 0, 0], [1, 0]]
	s.score = [0, 1]
	s.outs = 2
	s.strikes = 2
	take(s, STRIKE)
	t.eq(s.phase, MatchState.OVER, "home leads after the top of the last: no bottom half")
	s = game()
	s.inning = 3
	s.half = 1
	s.line = [[1, 0, 0], [1, 0, 0]]
	s.score = [1, 1]
	s.outs = 2
	s.strikes = 2
	take(s, STRIKE)
	t.eq([s.phase, s.inning, s.half], [MatchState.BREAK, 4, 0], "a tie goes to extra innings")
	s.half = 1
	s.line = [[1, 0, 0, 0], [1, 0, 0, 0]]
	s.bases = [1, 2, 3]
	s.balls = 3
	s.grudge = 100
	take(s, BALL)
	t.eq([s.phase, s.score], [MatchState.OVER, [1, 2]], "GRUDGE-01 a walk-off ends it at once and beats a full Grudge")


func test_dirty02_load_it_up() -> void:
	var s := game()
	s.clubs = ["haymakers", "strays"] # neither has the Grifters' longer LOAD UP
	var clean := Rules.sweet_band(s)
	Rules.load_up(s)
	t.ok(Rules.sweet_band(s) < clean, "loaded balls are harder to release well")
	t.ok(not Rules.can_load(s), "it cannot be stacked")
	var g := s.grudge
	Rules.load_up(s)
	t.eq([s.loaded, s.grudge], [3, g], "a second press does nothing")
	for i in 3:
		take(s, BALL)
	t.eq([s.loaded, Rules.sweet_band(s)], [0, clean], "it lasts exactly three pitches")
	Rules.load_up(s)
	s.outs = 2
	s.strikes = 2
	take(s, STRIKE)
	t.eq(s.loaded, 0, "it clears when the half ends")
	s = game()
	s.bases = [5, -1, 6]
	take(s, {"x": 1.7, "y": -1.7}, {"wild": true})
	t.eq([s.bases, s.score[0]], [[-1, 5, -1], 1], "a wild pitch moves everyone up")
	var wild := 0
	for i in 200:
		s = game()
		s.rng = i * 31
		s.loaded = 3
		wild += int(Rules.deliver(s, "hook", Vector2.ZERO, 0.95).wild)
	t.ok(wild > 60 and wild < 180, "badly missed loaded pitches are often wild (%d of 200)" % wild)


func test_dirty03_lean_in() -> void:
	var s := game()
	var side := s.side_sign()
	var tight := {"x": -0.9 * side, "y": 0.2}
	t.ok(Rules.can_lean(s, flight(tight)) and not Rules.can_lean(s, flight({"x": 0.9 * side, "y": 0.0})), "only inside pitches can be leaned into")
	var r := Rules.plate(s, flight(tight), {"do": "lean", "t": 0.3})
	t.eq([r.call, s.bases[0]], ["hit_by_pitch", 0], "good timing takes first")
	r = Rules.plate(s, flight(tight), {"do": "lean", "t": 1.2})
	t.eq([r.call, s.strikes], ["strike", 1], "bad timing is a strike")
	s = game(false)
	r = Rules.plate(s, flight(tight), {"do": "lean", "t": 0.0})
	t.eq([r.call, s.grudge], ["strike", 0], "DIRTY-01 Clean ignores leaning")
	Rules.load_up(s)
	t.eq([s.loaded, s.grudge], [0, 0], "DIRTY-01 Clean ignores loading")


func test_match04_steals() -> void:
	var results := {}
	for i in 60:
		var s := game()
		s.rng = i * 101
		s.bases = [4, -1, -1]
		take(s, BALL, {}, 1)
		var key := "safe" if s.bases == [-1, 4, -1] else ("out" if s.outs == 1 and s.bases == [-1, -1, -1] else "broken")
		results[key] = results.get(key, 0) + 1
	t.ok(results.get("safe", 0) > 15 and results.get("out", 0) > 5 and not results.has("broken"), "steals are safe or out, nothing else: %s" % results)
	var s := game()
	s.bases = [4, 5, -1]
	t.ok(not Rules.can_steal(s, 1) and Rules.can_steal(s, 2), "nobody steals an occupied base")


func test_grudge_scrap_and_fired_up() -> void:
	var s := game()
	s.grudge = 100
	take(s, BALL)
	t.eq([s.phase, s.after_scrap], [MatchState.SCRAP, false], "GRUDGE-01 a full meter starts a scrap after the play")
	t.eq(Rules.scrap_cpu(s), Rules.scrap_cpu(s), "a restarted scrap meets the same CPU")
	Rules.finish_scrap(s, 1)
	t.eq([s.phase, s.grudge, s.fired_up()], [MatchState.PITCHING, 0, false], "GRUDGE-03 home is fired up, but is not batting yet")
	for i in 9:
		take(s, STRIKE)
	t.ok(s.fired_up() and Rules.swing_window(s) > Data.tuning.batting.swing_window, "the boost arrives in their next batting half")
	Rules.leave_break(s)
	Rules.leave_sign_lift(s, false)
	for i in 9:
		take(s, STRIKE)
	t.eq([s.fired_side, s.fired_up()], [-1, false], "and is gone when it ends")
	s.grudge = 100
	s.phase = MatchState.PITCHING
	s.outs = 2
	s.strikes = 2
	take(s, STRIKE)
	t.eq([s.phase, s.after_scrap, s.half], [MatchState.SCRAP, true, 1], "on the third out the scrap comes first")
	Rules.finish_scrap(s, 1)
	t.eq([s.phase, s.fired_up()], [MatchState.BREAK, true], "then the break")


func test_clubs01_eight_ways_to_play() -> void:
	t.eq(Data.clubs.size(), 8, "eight clubs")
	var styles := {}
	var shapes := {}
	for id: String in Data.clubs:
		var club: Dictionary = Data.clubs[id]
		styles[club.style] = true
		shapes[club.stats] = true
		t.eq(club.stats.values().reduce(func(a: float, b: float) -> float: return a + b), 20.0, "%s spends the same 20 points as everyone" % id)
		t.eq([club.lineup.size(), club.bench.size(), club.perk.size()], [9, 3, 2], "%s has nine players, three on the bench and one special trick" % id)
		for i in 9:
			t.ok(Data.fielder({"clubs": [id], "pitcher_index": [0], "lineup": [range(9)]}, 0, i).has("name"), "%s has somebody at %s" % [id, Data.SPOTS[i]])
		t.eq([Data.staff(id).size(), Data.clubs[club.rival].rival], [3, id], "%s has two spare arms and a rival who feels the same" % id)
	t.eq([styles.size(), shapes.size()], [8, 8], "no two clubs are alike")
	t.eq(Rules.new_match(1, true, "banditos", "owls", [false, true]).grudge, 50, "Banditos start with GRUDGE half full")
	t.eq(Rules.new_match(1, false, "banditos", "owls", [false, true]).grudge, 0, "but not under Clean rules")
	var s := game()
	Rules.load_up(s)
	t.eq(s.loaded, 5, "Grifters load up for five pitches")


func test_scrap03_beating_the_computer_makes_you_tougher() -> void:
	var s := game()
	s.half = 1
	var now := func(stat: String) -> float: return Rules.rating(s, 1, s.batter() if s.half == 1 else s.pitcher(), stat)
	var bat := [now.call("power"), now.call("contact")]
	var reach := Rules.reach(s)
	s.half = 0
	var arm := [now.call("control"), now.call("stuff")]
	s.phase = MatchState.SCRAP
	Rules.finish_scrap(s, 1)
	t.eq(s.tough, [0, 1], "a person who beats the computer gets +1")
	t.ok(now.call("control") > arm[0] and now.call("stuff") > arm[1], "throwing goes up")
	s.half = 1
	t.ok(now.call("power") > bat[0] and now.call("contact") > bat[1] and Rules.reach(s) > reach, "hitting goes up")
	Rules.finish_scrap(s, 0)
	t.eq(s.tough, [0, 1], "the computer winning gets nothing")
	for i in 5:
		Rules.finish_scrap(s, 1)
	t.eq(s.tough, [0, 3], "it stops at three")
	s.humans = [true, true]
	s.tough = [0, 0]
	Rules.finish_scrap(s, 1)
	t.eq(s.tough, [0, 0], "two friends get no boost")
	var old := s.to_dict()
	old.erase("tough")
	t.ok(MatchState.from_dict(old) != null, "games saved before Toughness still load")


func test_grudge02_scrap_scoring() -> void:
	t.eq(Rules.scrap_score([0, 0, 0], [0, 2, 2]).winner, 0, "first to three wins")
	t.eq(Rules.scrap_score([0, 0], [0, 2]).winner, -1, "not over early")
	t.eq(Rules.scrap_score([2, 2, 2, 2, 0], [2, 2, 2, 2, 2]).winner, 0, "after five, most pips wins")
	t.eq(Rules.scrap_score([0.5, 0.5, 0.5], [0.1, 0.1, 0.1]).winner, 1, "level pips go to the steadier hand")


func test_save01_state_survives_json() -> void:
	var s := game()
	for phase in MatchState.PHASES:
		s.phase = phase
		s.rng = 4294967295
		s.bases = [1, -1, 3]
		var back := MatchState.from_dict(JSON.parse_string(JSON.stringify(s.to_dict())))
		t.ok(back != null and back.to_dict() == s.to_dict(), "round trip in %s" % phase)
	var bad := s.to_dict()
	bad.phase = MatchState.PITCHING
	bad.outs = 7
	t.ok(MatchState.from_dict(bad) == null, "an impossible state is refused")
	bad.erase("outs")
	t.ok(MatchState.from_dict(bad) == null, "a missing field is refused")


func test_old_saves_still_load() -> void:
	var s := game()
	s.strikes = 2
	var old := s.to_dict()
	old.schema = 1
	for key in MatchState.SINCE_2:
		old.erase(key)
	var back := MatchState.from_dict(JSON.parse_string(JSON.stringify(old)))
	t.ok(back != null and back.to_dict() == s.to_dict(), "a save from version 1 loads and gets the new fields")
	old.tough = [0, 2]
	t.eq(MatchState.from_dict(JSON.parse_string(JSON.stringify(old))).tough, [0, 2], "a version 1 save that had Toughness keeps it")
	old.schema = 2
	t.ok(MatchState.from_dict(old) == null, "a version 2 save must have the rest")
	old = s.to_dict()
	old.schema = 2
	for key in MatchState.SINCE_3:
		old.erase(key)
	back = MatchState.from_dict(JSON.parse_string(JSON.stringify(old)))
	t.ok(back != null and back.to_dict() == s.to_dict(), "a save from version 2 loads with its starters in and the bench full")
	var starters := range(9)
	for bad: Array in [["lineup", [starters, [0, 1, 2, 3, 4, 5, 6, 7]]], ["lineup", [starters, [1, 0, 2, 3, 4, 5, 6, 7, 8]]], ["lineup", [starters, [9, 9, 2, 3, 4, 5, 6, 7, 8]]],
			["used", [[], [4]]], ["used", [[12], []]], ["used", [[]]], ["lineup", [starters, 3]]]:
		var d := s.to_dict()
		d[bad[0]] = bad[1]
		t.ok(MatchState.from_dict(d) == null, "an impossible %s is refused: %s" % bad)
	for bad: Array in [["buffs", [[9, 0, 0, 0], [0, 0, 0, 0]]], ["mods", [[0], [0]]], ["benched", [1, 0]], ["stamina", [101, 0]], ["pitcher_index", [3, 0]], ["difficulty", 3]]:
		var d := s.to_dict()
		d[bad[0]] = bad[1]
		t.ok(MatchState.from_dict(d) == null, "an impossible %s is refused" % bad[0])


func test_bench() -> void:
	var s := game() # Haymakers bat, Grifters field
	s.bases = [-1, 5, -1]
	for no: Array in [[0, 1, 9, "not up and not on base"], [0, 0, 3, "a starter is not on the bench"], [0, 0, 12, "nobody has that number"], [0, -1, 9, "no such slot"], [1, 3, 9, "the DH does not field"]]:
		t.ok(not Rules.sub(s, no[0], no[1], no[2]), "refused: " + no[3])
	t.ok(Rules.sub(s, 0, 0, 9) and s.batter().name == "HAMMER", "a pinch hitter comes up")
	t.ok(Rules.sub(s, 0, 5, 10) and Data.batter(s, 0, 5).name == "STEAM", "and a pinch runner goes in on second")
	t.ok(not Rules.sub(s, 0, 0, 10), "nobody plays in two places")
	t.ok(Rules.sub(s, 0, 0, 11) and not Rules.sub(s, 0, 0, 9), "someone taken out cannot come back")
	t.eq(s.used[0], [0, 5, 9], "everyone who left is written down")
	var short := Data.slot_at("grifters", 5)
	t.ok(Rules.sub(s, 1, short, 11) and Data.fielder(s, 1, 5).name == "GLUE" and s.selected == 5, "a new shortstop, and you are them")
	t.ok(s.legal() and MatchState.from_dict(JSON.parse_string(JSON.stringify(s.to_dict()))).to_dict() == s.to_dict(), "it all survives a save")
	var live := LivePlay.new(s, {"speed": 80.0, "launch": 5.0, "spray": 0.0, "hard": false})
	t.eq([live.fielders[5].name, live.runners[0].name, live.runners[1].name], ["GLUE", "LATCH", "STEAM"], "the new people are the ones who play")


func test_meter_and_perfect_swing() -> void:
	t.eq([Rules.quality(0.0, 0.0), Rules.quality(1.0, 0.0), Rules.quality(0.0, 1.2)], [1.0, 0.0, 0.0], "the meter runs from a miss to dead centre")
	t.ok(Rules.quality(0.1, 0.1) > Rules.quality(0.4, 0.1) and Rules.quality(0.4, 0.1) > Rules.quality(0.4, 0.5), "worse timing or worse aim is a worse hit")
	var perfect := {"in_play": 0}
	for i in 200:
		var s := game()
		s.rng = i * 7919 + 1
		var r := Rules.plate(s, flight(STRIKE), {"do": "swing", "t": 0.1, "x": 0.05, "y": 0.0})
		perfect[r.call] = perfect.get(r.call, 0) + int(r.contact.perfect)
	t.eq(perfect, {"in_play": 200}, "a perfect swing is always in play, never a foul")
	var s := game()
	t.ok(not Rules.plate(s, flight(STRIKE), {"do": "swing", "t": 0.4, "x": 0.3, "y": 0.0}).get("contact", {}).get("perfect", false), "an ordinary one is not perfect")


func test_rage_only_after_swinging() -> void:
	var seen := {}
	for i in 200:
		var s := game()
		s.rng = i * 7919 + 1
		s.strikes = 2
		var r := Rules.plate(s, flight(STRIKE), {"do": "swing", "t": 1.4, "x": 0.0, "y": 0.0})
		seen[r.events[1].rage] = true
	t.eq(seen.size(), Rules.RAGES, "every tantrum gets its turn")
	var s := game()
	s.strikes = 2
	t.eq(take(s, STRIKE).events[1].rage, -1, "nobody blows up at a pitch they watched")


func test_ratings_stack() -> void:
	var s := game()
	var who := s.batter()
	var base := Rules.rating(s, 0, who, "power")
	t.eq(base, who.power, "no upgrades, no change")
	s.mods[0][0] = 2
	s.buffs[0][0] = 3
	var r: Dictionary = Data.tuning.ratings
	t.ok(is_equal_approx(Rules.rating(s, 0, who, "power"), base + 2 * r.upgrade + 3 * r.star), "upgrades and dugout stars add up")
	s.tough[0] = 1
	t.ok(is_equal_approx(Rules.rating(s, 0, who, "power"), base + 2 * r.upgrade + 3 * r.star + Data.tuning.stat_point), "and so does Toughness")
	s.tough[0] = 0
	t.eq(Rules.rating(s, 1, who, "power"), base, "but only for the side that earned them")
	var reach := Rules.reach(s)
	s.buffs[0][1] = 3
	t.ok(Rules.reach(s) > reach, "contact stars make the hit area bigger")
	t.ok(Rules.reach(s, 1) > Rules.reach(s, 0) and Rules.reach(s, 2) < Rules.reach(s, 0), "contact swings cover more, power swings less")


func test_dugout_games_count_once_and_wear_off() -> void:
	var s := game()
	t.ok(not Rules.finish_drill(s, 1, 0, 3), "nothing for someone who is out on the field")
	s.benched[1] = true
	t.ok(Rules.finish_drill(s, 1, 0, 3) and not Rules.finish_drill(s, 1, 0, 1), "each game counts once")
	t.ok(not Rules.finish_drill(s, 0, 1, 3), "the batting side is not in the dugout")
	for i in 9:
		take(s, STRIKE)
	t.eq([s.benched, s.buffs[1]], [[false, false], [3, 0, 0, 0]], "stars wait for the next at bat")
	Rules.leave_break(s)
	Rules.leave_sign_lift(s, false)
	for i in 9:
		take(s, STRIKE)
	t.eq([s.buffs[1], s.drills[1]], [[0, 0, 0, 0], [0, 0, 0, 0]], "and are gone afterwards")
	t.eq(s.ks[0][0], 3, "strikeouts are counted for the pitcher")


func test_power_stamina_and_the_bullpen() -> void:
	var s := game()
	t.ok(Rules.sweet_band(s, 1.0) < Rules.sweet_band(s, 0.5) and Rules.sweet_band(s, 0.5) < Rules.sweet_band(s, 0.0), "harder throws have a smaller band")
	var soft := Rules.deliver(s, "heat", Vector2.ZERO, 0.0, 0.0)
	var hard := Rules.deliver(s, "heat", Vector2.ZERO, 0.0, 1.0)
	t.ok(hard.time < soft.time, "and get there sooner")
	t.ok(s.stamina[1] < 100, "every pitch tires the arm")
	s.stamina[1] = 0
	t.ok(Rules.deliver(s, "heat", Vector2.ZERO, 0.0, 1.0).time > hard.time and Rules.sweet_band(s) < Rules.sweet_band(game()), "a tired arm is slower and wilder")
	s.balls = 1
	Rules.change_pitcher(s)
	t.eq(s.pitcher_index[1], 0, "no change in the middle of a batter")
	s.balls = 0
	Rules.change_pitcher(s)
	t.eq([s.pitcher_index[1], s.stamina[1], s.pitcher().name], [1, 100, Data.staff("grifters")[1].name], "a fresh arm comes in")
	Rules.change_pitcher(s)
	Rules.change_pitcher(s)
	t.eq(s.pitcher_index[1], 2, "and there are only two of them")


func test_difficulty_only_touches_people() -> void:
	var s := game()
	var band := Rules.sweet_band(s)
	var window := Rules.swing_window(s)
	s.difficulty = 0
	t.ok(Rules.sweet_band(s) > band, "rookie gives the person more room on the mound")
	t.eq(Rules.swing_window(s), window, "but not the computer at bat")
	s.half = 1
	t.ok(Rules.swing_window(s) > window, "and more time to swing")
