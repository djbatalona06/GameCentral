## Balls in play: outs, double plays, the take-out slide, and what the player's thumb can do.
extends RefCounted

var t: Object


## Fumbles are switched off here so each test sees the play it asks for.
func _init() -> void:
	Data.tuning.field.merge({"error_base": 0.0, "error_hard": 0.0, "wild_throw": 0.0}, true)


func start(contact: Dictionary, bases := [-1, -1, -1], humans := [false, false], outs := 0, full := true) -> LivePlay:
	var s := Rules.new_match(7, full, "grifters", "haymakers", humans)
	s.bases = bases
	s.outs = outs
	return LivePlay.new(s, contact.merged({"hard": false}))


func finish(p: LivePlay, each := Callable()) -> LivePlay:
	while not p.over:
		if each.is_valid():
			each.call(p)
		p.step()
	p.close()
	return p


func has(p: LivePlay, kind: String) -> bool:
	return p.events.any(func(e: Dictionary) -> bool: return e.e == kind)


## Same contact, many seeds: how often did something happen?
func share(contact: Dictionary, bases: Array, check: Callable, setup := Callable()) -> float:
	var n := 0
	for i in 40:
		var s := Rules.new_match(i * 977 + 3, true, "grifters", "haymakers", [false, false])
		s.bases = bases
		s.bat_index[0] = 3 # a slow batter
		var p := LivePlay.new(s, contact.merged({"hard": false}))
		if setup.is_valid():
			setup.call(p)
		finish(p)
		n += int(check.call(p))
	return n / 40.0


const GROUNDER := {"speed": 82.0, "launch": -4.0, "spray": -14.0}
const DP_BALL := {"speed": 94.0, "launch": -4.0, "spray": -14.0}
const LINER := {"speed": 92.0, "launch": 14.0, "spray": 20.0}
const MOONSHOT := {"speed": 112.0, "launch": 29.0, "spray": 0.0}
const POPUP := {"speed": 80.0, "launch": 55.0, "spray": 5.0}


func test_match05_routine_outs() -> void:
	t.ok(share(GROUNDER, [-1, -1, -1], func(p: LivePlay) -> bool: return p.outs == 1) > 0.8, "a grounder to short is usually an out")
	t.ok(share(POPUP, [-1, -1, -1], func(p: LivePlay) -> bool: return has(p, "catch")) > 0.9, "a pop-up is caught")
	t.ok(share(LINER, [-1, -1, -1], func(p: LivePlay) -> bool: return p.is_hit()) > 0.6, "a liner in the gap is a hit")


func test_match05_home_run() -> void:
	var p := finish(start(MOONSHOT, [3, -1, 5]))
	t.ok(has(p, "home_run"), "a moonshot leaves the yard")
	t.eq([p.runs(), p.final_bases()], [3, [-1, -1, -1]], "everyone scores and the bases are empty")


func test_match04_caught_fly_holds_runners() -> void:
	var p := finish(start(POPUP, [3, -1, 5]))
	t.eq([p.outs, p.runs(), p.final_bases()], [1, 0, [3, -1, 5]], "no tag-ups on a caught fly")


func test_match04_double_play_and_dirty04_slide() -> void:
	var dp := func(p: LivePlay) -> bool: return p.outs == 2
	var routine := share(DP_BALL, [4, -1, -1], dp, func(p: LivePlay) -> void: p._full_scrap = false)
	t.ok(routine > 0.4, "a grounder with one on often turns two (%.2f)" % routine)
	var slid := [0, 0, 0]
	for i in 40:
		for good in 2:
			var s := Rules.new_match(i * 977 + 3, true, "grifters", "haymakers", [true, false])
			s.bases = [4, -1, -1]
			s.bat_index[0] = 3
			var p := finish(LivePlay.new(s, DP_BALL.merged({"hard": false})), func(q: LivePlay) -> void:
				if q.slide_due >= 0.0 and q.time >= q.slide_due:
					q.slide(0.0 if good else 1.0))
			slid[good] += int(p.outs == 2)
			slid[2] += int(p.dirty.size() == 1)
	t.ok(slid[2] >= 40, "the slide is offered on double-play balls (%d)" % slid[2])
	t.ok(slid[1] * 3 < slid[0], "a well-timed slide breaks it up (%d turned) and a bad one does not (%d turned)" % [slid[1], slid[0]])
	var p := finish(start(GROUNDER, [-1, -1, -1]), func(q: LivePlay) -> void: t.ok(q.slide_due < 0.0, "no slide without a double play"))
	t.eq(p.dirty, [], "nothing dirty on a plain grounder")


func test_field_player_moves_and_throws() -> void:
	var p := start(GROUNDER, [-1, -1, -1], [false, true])
	t.eq(p.selected, 5, "FIELD-01 the game picks the fielder nearest the play")
	var threw := [false]
	finish(p, func(q: LivePlay) -> void:
		if q.mode == LivePlay.HELD and not threw[0]:
			t.eq(q.best_throw(), 1, "first base is lit up")
			q.throw_to(1)
			threw[0] = true)
	t.eq(p.outs, 1, "FIELD-02 the player's throw gets the out")
	p = start(GROUNDER, [-1, -1, -1], [false, true])
	var from := p.fielders[7].at
	p.selected = 7
	p.steer = Vector2.RIGHT
	for i in 30:
		p.step()
	t.ok(p.fielders[7].at.x > from.x + 5.0, "the thumb moves the chosen fielder")
	p = start(GROUNDER, [-1, -1, -1], [false, true])
	p.throw_to(1)
	t.eq(p.queued, 1, "a base tapped early is remembered")
	finish(p)
	t.eq(p.outs, 1, "and the throw goes as soon as the ball arrives")
	p = start(GROUNDER, [-1, -1, -1], [false, true])
	p.selected = 7
	finish(p, func(q: LivePlay) -> void:
		if q.mode == LivePlay.HELD and q.holder > 0:
			t.ok(q.selected == q.holder, "whoever has the ball is the one you move"))
	p = finish(start(LINER, [-1, -1, -1], [false, true]))
	t.ok(p.over, "never throwing still ends the play")


func test_match04_player_sends_and_holds() -> void:
	var p := start(LINER, [-1, 4, -1], [true, false])
	p.command(4, false)
	finish(p)
	t.eq(p.final_bases()[1], 4, "BACK keeps the runner on second")
	p = start(LINER, [-1, 4, -1], [true, false])
	finish(p, func(q: LivePlay) -> void: q.command(4, true))
	t.ok(p.final_bases()[1] != 4, "GO sends them")


func test_match05_third_out_force_cancels_run() -> void:
	var seen := false
	for i in 30:
		var s := Rules.new_match(i, true, "grifters", "haymakers", [false, false])
		s.bases = [-1, -1, 5]
		s.outs = 2
		var p := finish(LivePlay.new(s, GROUNDER.merged({"hard": false})))
		if p.outs == 1 and has(p, "force"):
			seen = true
			t.eq(p.runs(), 0, "no run scores when the batter is the third out at first")
	t.ok(seen, "the third-out force happened")


## Every kind of ball, in front of every kind of runner, 60 sets of dice each.
func test_perfect_swing_nobody_out() -> void:
	var plain := 0
	for contact: Dictionary in [GROUNDER, DP_BALL, LINER, POPUP]:
		for bases: Array in [[-1, -1, -1], [4, -1, -1], [4, 5, 6], [-1, -1, 6]]:
			var worst := 0
			var hits := 0
			for i in 60:
				var s := Rules.new_match(i * 977 + 3, true, "grifters", "haymakers", [i % 2 == 0, i % 3 == 0])
				s.bases = bases.duplicate()
				var p := finish(LivePlay.new(s, contact.merged({"hard": false, "perfect": true})))
				worst = maxi(worst, p.outs)
				hits += int(p.is_hit())
				t.ok(p.time < Data.tuning.field.max_seconds, "a perfect hit still ends by itself")
				plain += finish(LivePlay.new(s, contact.merged({"hard": false}))).outs
			t.eq([worst, hits], [0, 60], "a perfect swing is always a hit with nobody out (launch %s, runners %s)" % [contact.launch, bases])
	t.ok(plain > 300, "the same balls hit less than perfectly make plenty of outs (%d)" % plain)


func test_perfect_swing_greedy_runner_can_be_out() -> void:
	var out := 0
	for i in 60:
		var s := Rules.new_match(i * 977 + 3, true, "grifters", "haymakers", [true, false])
		s.bat_index[0] = 3
		var p := finish(LivePlay.new(s, LINER.merged({"hard": false, "perfect": true})), func(q: LivePlay) -> void: q.command(3, true))
		out += p.outs
	t.ok(out > 20, "pressing GO again and again runs them into an out (%d of 60)" % out)


func test_switch_takes_the_soonest() -> void:
	var p := start(LINER, [-1, -1, -1], [false, true])
	p.selected = 1
	var first := p.next_best()
	for i in 9:
		t.ok(i == 1 or p._best[first][0] <= p._best[i][0], "SWITCH jumps to whoever reaches the ball soonest, not %s" % Data.SPOTS[i])
	p.take_over(first)
	var second := p.next_best()
	t.ok(second != first and second >= 0, "a second tap takes the next one")
	finish(p, func(q: LivePlay) -> void: t.ok(q.mode == LivePlay.LOOSE or q.next_best() < 0, "nobody to switch to once the ball is held"))


func test_same_seed_same_play() -> void:
	t.eq(finish(start(LINER, [2, 3, -1])).snapshot(), finish(start(LINER, [2, 3, -1])).snapshot(), "a play is repeatable")
