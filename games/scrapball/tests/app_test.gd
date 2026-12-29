## Saves survive accidents, and the controller plays whole games for every mix of seats.
extends RefCounted

var t: Object


func wipe() -> void:
	for path in SaveStore.SLOTS:
		if FileAccess.file_exists(path):
			DirAccess.remove_absolute(path)


func spoil(path: String, text: String) -> void:
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(text)
	file.close()


func test_save02_two_slots_and_fallback() -> void:
	wipe()
	t.ok(SaveStore.load_game() == null and SaveStore.status == SaveStore.EMPTY, "no save at first")
	var s := Rules.new_match(5, true, "grifters", "haymakers", [false, true])
	for n in 3:
		s.strikes = n
		t.ok(SaveStore.write(s), "write %d is read back" % n)
	t.eq(SaveStore.load_game().strikes, 2, "the newest save wins")
	spoil(SaveStore.SLOTS[0], "{half a fi")
	t.eq(SaveStore.load_game().strikes, 1, "a torn file falls back to the play before")
	var text := FileAccess.get_file_as_string(SaveStore.SLOTS[1])
	spoil(SaveStore.SLOTS[1], text.replace("\\\"strikes\\\":1", "\\\"strikes\\\":2"))
	t.ok(SaveStore.load_game() == null and SaveStore.status == SaveStore.DAMAGED, "an edited file fails its checksum")
	t.ok(FileAccess.file_exists(SaveStore.SLOTS[0]), "damaged files are kept")
	t.ok(SaveStore.write(s) and SaveStore.load_game() != null, "a new game can still be saved")
	wipe()


## A robot player: answers every message the way the screens do.
class Robot:
	var side := 1
	var c: MatchController
	var rng := Rng.new(9)
	var heard := {}
	var later: Array = []

	func hear(msg: Dictionary) -> void:
		heard[msg.m] = heard.get(msg.m, 0) + 1
		if msg.has("s"):
			JSON.parse_string(JSON.stringify(msg))
		match msg.m:
			"go":
				match msg.s.phase:
					MatchState.BREAK: later_say({"m": "next"})
					MatchState.SIGN_LIFT: later_say({"m": "sign", "ok": true})
					MatchState.SCRAP: later_say({"m": "tap", "n": 0, "e": rng.between(0, 1.6)})
					MatchState.OVER: pass
					_:
						if side == 1 - msg.s.half:
							later_say({"m": "load"})
							later_say({"m": "select", "spot": 5})
							later_say({"m": "windup", "type": "heat"})
							later_say({"m": "throw", "type": "heat", "x": rng.between(-1, 1), "y": rng.between(-1, 1), "e": rng.between(-0.4, 0.4)})
			"pitch":
				if side == c.s.half:
					later_say({"m": "swing", "t": rng.between(-1, 1), "x": msg.f.x + rng.between(-0.5, 0.5), "y": msg.f.y + rng.between(-0.5, 0.5)})
			"live":
				if msg.held >= 0 and side == 1 - c.s.half:
					later_say({"m": "base", "b": msg.best})
			"hit":
				if msg.winner < 0:
					later_say({"m": "tap", "n": msg.n, "e": rng.between(0, 1.6)})

	func later_say(msg: Dictionary) -> void:
		later.append(msg)

	func flush() -> void:
		var now := later
		later = []
		for msg: Dictionary in now:
			c.hear(side, msg)


func play(seats: Array, seed_value: int, leaves_at := -1) -> Array:
	var c := MatchController.new()
	c.saving = false
	var robots := []
	for side in 2:
		if seats[side] != MatchController.CPU:
			var r := Robot.new()
			r.side = side
			r.c = c
			robots.append(r)
	var queue: Array = []
	c.said.connect(func(msg: Dictionary) -> void: queue.append(msg))
	c.begin(Rules.new_match(seed_value, true, "grifters", "haymakers", seats.map(func(x: int) -> bool: return x != MatchController.CPU)), seats)
	var ticks := 0
	while c.s.phase != MatchState.OVER and ticks < 60 * 60 * 25:
		while queue:
			var msg: Dictionary = queue.pop_front()
			for r: Robot in robots:
				r.hear(msg)
		for r: Robot in robots:
			r.flush()
		c._physics_process(LivePlay.DT)
		if ticks == leaves_at:
			c.cpu_takes_over()
			robots = robots.filter(func(r: Robot) -> bool: return r.side == 1)
		ticks += 1
	var result := [c.s, ticks / 3600.0, robots]
	c.free()
	return result


func test_whole_games_through_the_controller() -> void:
	for mix: Array in [[MatchController.CPU, MatchController.HERE], [MatchController.FAR, MatchController.HERE]]:
		var got := play(mix, 77)
		t.ok(got[0].phase == MatchState.OVER, "a game with seats %s finishes (%.1f minutes, %s)" % [mix, got[1], got[0].score])
		print("  seats %s: %.1f minutes, score %s, innings %d, heard %s" % [mix, got[1], got[0].score, got[0].inning, got[2][0].heard if got[2] else ""])


func test_computer_finishes_for_a_lost_phone() -> void:
	for at: int in [200, 1500, 1733, 2600, 4000]:
		var got := play([MatchController.FAR, MatchController.HERE], 78, at)
		t.ok(got[0].phase == MatchState.OVER, "the game still finishes when a phone leaves at tick %d" % at)


func test_link_nonsense_is_ignored() -> void:
	var c := MatchController.new()
	c.saving = false
	c.begin(Rules.new_match(3, true, "grifters", "haymakers", [true, true]), [MatchController.FAR, MatchController.HERE])
	var before := c.s.to_dict()
	for junk: Dictionary in [{}, {"m": 4}, {"m": "throw"}, {"m": "windup"}, {"m": "steal", "from": 1e99}, {"m": "select", "spot": 5}, {"m": "load"},
			{"m": "sign", "ok": true}, {"m": "again"}, {"m": "next"}, {"m": "steal", "from": NAN}, {"m": "swing", "t": "x"}, {"m": ["go"]}]:
		c.hear(0, junk)
	t.eq(c.s.to_dict(), before, "the batting phone cannot pitch, skip or restart")
	c.hear(0, {"m": "pause", "on": true})
	c.hear(1, {"m": "load"})
	t.eq(c.s.loaded, 0, "nothing happens while either phone is paused")
	c.hear(1, {"m": "pause", "on": false})
	t.ok(c.paused(), "only the phone that paused can resume")
	c.hear(0, {"m": "pause", "on": false})
	c.cpu_takes_over()
	t.ok(not c.paused() and c.seats == [MatchController.CPU, MatchController.HERE] and c.s.humans == [false, true], "the computer can take an empty seat")
	c.free()


func test_meter_three_taps() -> void:
	var m := Meter.new()
	m.start()
	while m.level() < 0.5:
		m.tick(1.0 / 60)
	m.set_power()
	t.ok(absf(m.power - 0.5) < 0.05 and m.step == Meter.Step.ACCURACY, "the second tap keeps the power where the bar is")
	var last := -2.0
	while absf(m.error()) > 0.03:
		t.ok(m.error() >= last, "the error only ever moves from too soon to too late")
		last = m.error()
		m.tick(1.0 / 60)
	t.ok(absf(m.level() - Data.tuning.meter.line) < 0.05, "no error means the bar is on the line")
	m.start()
	var ran_out := false
	for i in 300:
		ran_out = ran_out or m.tick(1.0 / 60)
	t.ok(ran_out and m.power == 1.0 and m.error() > 0.0, "a meter nobody touches throws as hard as it can, and late")
	m.free()


func match_with(humans := [false, true], half := 0) -> MatchController:
	var c := MatchController.new()
	c.saving = false
	var s := Rules.new_match(12, true, "grifters", "haymakers", humans)
	c.seats = humans.map(func(h: bool) -> int: return MatchController.HERE if h else MatchController.CPU)
	c.begin(s, c.seats)
	if half == 1:
		c.practice = 1
		c.s = Rules.practice(s, 1)
		c._go()
	return c


func run_for(c: MatchController, seconds: float) -> void:
	for i in int(seconds * 60):
		c._physics_process(LivePlay.DT)


func test_dugout_through_the_controller() -> void:
	var c := match_with()
	c.hear(1, {"m": "drill", "game": 0, "stars": 3})
	t.eq(c.s.buffs[1][0], 0, "no dugout stars while you are out on the field")
	run_for(c, 5)
	t.eq(c.mode, MatchController.Mode.READY, "the pitch waits for you")
	c.hear(1, {"m": "bench", "on": true})
	t.ok(c.s.benched[1], "into the dugout")
	c.hear(1, {"m": "select", "spot": 3})
	t.ok(c.s.selected != 3, "nobody picks a fielder from the dugout")
	c.hear(1, {"m": "drill", "game": 0, "stars": 99})
	t.eq(c.s.buffs[1][0], 3, "stars stop at three")
	c.hear(1, {"m": "drill", "game": 0, "stars": 1})
	t.eq(c.s.buffs[1][0], 3, "one try for each game")
	run_for(c, 2.5)
	t.ok(c.mode != MatchController.Mode.READY, "the computer pitches for you")
	c.hear(1, {"m": "bench", "on": false})
	t.ok(not c.s.benched[1], "and back out again")
	run_for(c, 25)
	t.eq(c.mode, MatchController.Mode.READY, "the next pitch is yours")
	c.free()


func test_switching_in_the_middle_of_a_play() -> void:
	var c := match_with()
	c.live = LivePlay.new(c.s, {"speed": 80.0, "launch": 50.0, "spray": 5.0, "hard": false})
	c.mode = MatchController.Mode.LIVE
	for spot: int in [0, 7, 2]:
		c.hear(1, {"m": "select", "spot": spot})
		t.eq(c.live.selected, spot, "tapping a name mid-play takes fielder %d" % spot)
	c.hear(1, {"m": "select", "spot": 40})
	c.hear(0, {"m": "select", "spot": 4})
	t.eq(c.live.selected, 2, "a made-up fielder, or the other team, changes nothing")
	c.free()


func test_watching_your_own_side_bat() -> void:
	var c := match_with([false, true], 0)
	c.s.half = 1
	c.s.line = [[0], [0]]
	c.s.phase = MatchState.BATTING
	c._go()
	c.hear(1, {"m": "bench", "on": true})
	t.ok(c.s.benched[1], "the dugout is open while your side bats")
	c.hear(1, {"m": "drill", "game": 0, "stars": 2})
	t.eq(c.s.buffs[1][0], 2, "stars won now help the hitters straight away")
	var swings := [0]
	c.said.connect(func(m: Dictionary) -> void: swings[0] += int(m.m == "bat"))
	run_for(c, 40)
	t.ok(swings[0] > 0, "the computer swings for you")
	if c.s.half == 1:
		c.hear(1, {"m": "bench", "on": false})
		t.ok(not c.s.benched[1], "and you can take the bat back")
	c.free()


func test_bench_through_the_controller() -> void:
	var c := match_with([false, true], 0)
	c.s.half = 1
	c.s.line = [[0], [0]]
	c.s.phase = MatchState.BATTING
	c._go()
	c.hear(1, {"m": "time", "on": true})
	run_for(c, 10)
	t.eq(c.mode, MatchController.Mode.READY, "calling time holds the pitch")
	c.hear(0, {"m": "sub", "slot": 0, "with": 9})
	t.eq(c.s.lineup[1], range(9), "the other side cannot change your team")
	c.hear(1, {"m": "sub", "slot": 0, "with": 9})
	t.eq(c.s.lineup[1][0], 9, "a pinch hitter goes in")
	run_for(c, 2.2)
	t.ok(c.mode != MatchController.Mode.READY, "and play goes on")
	c.hear(1, {"m": "sub", "slot": 0, "with": 10})
	t.eq(c.s.lineup[1][0], 9, "nobody changes once the pitch is on its way")
	c._go()
	run_for(c, Data.tuning.pace.cpu_ready + 0.1)
	t.eq(c.mode, MatchController.Mode.WINDUP, "the computer is winding up")
	c.hear(1, {"m": "time", "on": true})
	t.eq(c.mode, MatchController.Mode.READY, "a hitter can still call time")
	run_for(c, Data.tuning.pace.time_out + 3)
	t.ok(c.mode != MatchController.Mode.READY, "time runs out by itself")
	c.free()


func test_practice_never_ends() -> void:
	for half in 2:
		var c := match_with([false, true], half)
		c.practice = half
		var robot := Robot.new()
		robot.c = c
		c.said.connect(robot.hear)
		c._go()
		for i in 60 * 90:
			robot.flush()
			c._physics_process(LivePlay.DT)
			if c.s.half != half or c.s.outs > 0 and c.mode == MatchController.Mode.READY or c.s.phase == MatchState.OVER:
				t.ok(false, "practice left its half")
				break
		t.ok(robot.heard.get("result", 0) > 5 and c.s.score == [0, 0], "practice half %d keeps going and keeps no score" % half)
		c.free()


func test_a_home_run_waits_to_be_seen() -> void:
	var c := match_with()
	c.mode = MatchController.Mode.RESULT
	c._hold = 1.0
	c._clock = 0.0
	c._replay = [false, true]
	run_for(c, 3)
	t.eq(c.mode, MatchController.Mode.RESULT, "the game waits for the replay")
	c.hear(1, {"m": "seen"})
	run_for(c, 0.1)
	t.ok(c.mode != MatchController.Mode.RESULT, "and moves on once it is watched or skipped")
	c.free()


func test_cameras_and_clubs() -> void:
	for view: String in Data.field.views:
		Cam.use(view)
		var plate := Cam.to_screen(Vector2.ZERO)
		t.ok(absf(plate.x - Cam.zone().x) < 6.0, "%s: the strike zone stands over the plate" % view)
		t.ok(plate.y > Cam.zone().y + Cam.half().y * 0.8, "%s: the zone is above the ground" % view)
		t.eq(Stage.nearness(0.0), 0.0, "%s: a pitch starts at the mound" % view)
		t.ok(absf(Stage.nearness(1.0) - 1.0) < 0.001, "%s: and ends at the plate" % view)
		t.ok(view in Cam.PITCHING and view in Cam.BATTING, "%s can be picked" % view)
		var inside := Cam.zone_point(0.5, 0.0).x - Cam.zone().x
		t.ok(signf(inside) == signf(Cam.to_screen(Vector2(1, 0)).x - plate.x), "%s: the zone's left and right match the field's" % view)
	Cam.use("wide")
	var talent: Array = []
	for id: String in Data.clubs:
		var club: Dictionary = Data.clubs[id]
		t.ok(club.lineup.size() == 9 and club.bullpen.size() == 2 and Look.frames.has(id + "/crest"), "%s is a whole club" % id)
		t.eq(Data.clubs[club.rival].rival, id, "%s and its rival agree" % id)
		# The players as written, before the club's own 20 points go on top (rules_test counts those).
		talent.append(Data._load("clubs")[id].lineup.reduce(func(n: float, p: Dictionary) -> float: return n + p.power + p.contact + p.speed + p.glove + p.arm, 0.0))
	t.ok(talent.max() / talent.min() < 1.06, "no club is far better than another")
