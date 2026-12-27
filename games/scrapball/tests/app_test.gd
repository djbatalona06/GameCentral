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
