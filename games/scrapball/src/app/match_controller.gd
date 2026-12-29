## Runs one match and is the only thing that changes its MatchState.
## Each side is a seat: the computer, someone on this phone, or someone on a linked phone.
## Players send small requests in through hear(); everything that happens goes out through said.
class_name MatchController extends Node

signal said(message: Dictionary)
signal save_failed

enum { CPU, HERE, FAR }
enum Mode { READY, WINDUP, FLIGHT, LIVE, RESULT, PHASE }

var s: MatchState
var seats: Array = [CPU, HERE] ## [away, home]
var saving := true
var practice := -1 ## 0 or 1 plays that half for ever and keeps nothing
var mode := Mode.PHASE
var live: LivePlay
var frozen := false ## set while a linked phone is missing

var _clock := 0.0
var _hold := 0.0
var _pausers := [false, false]
var _pick := {} ## the computer's next pitch
var _flight := {}
var _action := {}
var _swung := false
var _steal := 0
var _taps: Array = [[], []]
var _wait := 0.0 ## time is called: somebody at bat has the bench open
var _replay := [false, false] ## who is still watching a home run again


func begin(game: MatchState, who: Array) -> void:
	s = game
	seats = who
	_pausers = [false, false]
	frozen = false
	_commit()
	_go()


func resume(game: MatchState) -> void:
	s = game
	seats = [CPU, HERE]
	_go()


func paused() -> bool:
	return frozen or _pausers[0] or _pausers[1]


## True when leaving now would replay part of the game from the last save.
func mid_play() -> bool:
	return mode in [Mode.WINDUP, Mode.FLIGHT, Mode.LIVE]


## A linked phone has come back: show it where things stand.
func catch_up() -> void:
	said.emit({"m": "sync", "s": s.to_dict(), "live": mode == Mode.LIVE})
	if mode in [Mode.READY, Mode.PHASE]:
		_go()
	_tell_pause()


## The other phone is gone for good, so the computer takes its seat.
func cpu_takes_over() -> void:
	for side in 2:
		if seats[side] == FAR:
			seats[side] = CPU
			s.humans[side] = false
			s.benched[side] = false
			_pausers[side] = false
	frozen = false
	if s.phase == MatchState.SIGN_LIFT and not s.humans[s.half]:
		Rules.leave_sign_lift(s, false)
	if mode in [Mode.READY, Mode.WINDUP, Mode.PHASE]:
		_go()
	_tell_pause()


# ---------------------------------------------------------------- requests from players

## Requests can come from another phone, so nothing in them is trusted.
func hear(side: int, ask: Dictionary) -> void:
	if s == null or seats[side] == CPU:
		return
	var what: Variant = ask.get("m")
	if what is String and what == "pause":
		_pausers[side] = ask.get("on") == true
		_tell_pause()
	if paused() or not what is String:
		return
	var pitching := side == s.fielding_side()
	match what:
		"bench":
			_bench(side, ask.get("on") == true)
			return
		"drill":
			if Rules.finish_drill(s, side, _int(ask, "game"), _int(ask, "stars")):
				_update("drill")
			return
		"seen":
			_replay[side] = false
			return
	if s.benched[side] and mode != Mode.PHASE:
		return # the computer is playing for them until they come back out
	match [what, mode, pitching]:
		["select", Mode.READY, true]:
			var spot := _int(ask, "spot")
			if spot >= 0 and spot <= 8:
				s.selected = spot
				_update()
		["select", Mode.LIVE, true]:
			live.take_over(_int(ask, "spot"))
		["time", Mode.WINDUP, false]: # a hitter can still step out while the computer winds up
			if ask.get("on") == true and _cpu_fields():
				_go()
				_wait = Data.tuning.pace.time_out
		["time", Mode.READY, _]:
			_wait = Data.tuning.pace.time_out if ask.get("on") == true else 0.0
		["sub", Mode.READY, _]:
			_wait = 0.0
			if practice < 0 and Rules.sub(s, side, _int(ask, "slot"), _int(ask, "with")):
				_commit()
				_update("sub")
		["bullpen", Mode.READY, true]:
			if Rules.can_change_pitcher(s):
				Rules.change_pitcher(s)
				_update("bullpen")
		["load", Mode.READY, true]:
			if Rules.can_load(s):
				Rules.load_up(s)
				_update("load")
		["windup", Mode.READY, true]:
			_wind_up(ask.get("type"))
		["throw", Mode.WINDUP, true]:
			if ask.get("type") in Data.PITCHES:
				_throw(ask.type, Vector2(_num(ask, "x", 2.2), _num(ask, "y", 2.2)), _num(ask, "e", 1.0), clampf(_num(ask, "p", 1.0), 0.0, 1.0))
		["steal", Mode.READY, false]:
			var from := _int(ask, "from")
			if Rules.can_steal(s, from):
				_steal = 0 if _steal == from else from
				_update()
		["swing", Mode.FLIGHT, false], ["lean", Mode.FLIGHT, false], ["take", Mode.FLIGHT, false]:
			if _action.is_empty():
				_action = {"do": what, "t": _num(ask, "t", 9.0), "x": _num(ask, "x", 3.0), "y": _num(ask, "y", 3.0), "kind": clampi(_int(ask, "kind"), 0, 2)}
				_show_action()
		["steer", Mode.LIVE, true]:
			live.steer = Vector2(_num(ask, "x", 1.0), _num(ask, "y", 1.0)).limit_length(1.0)
		["base", Mode.LIVE, true]:
			live.throw_to(_int(ask, "b"))
		["go", Mode.LIVE, false]:
			live.command(_int(ask, "slot"), ask.get("go") == true)
		["slide", Mode.LIVE, false]:
			live.slide(_num(ask, "e", 9.0))
		["next", Mode.PHASE, _]:
			if s.phase == MatchState.BREAK:
				Rules.leave_break(s)
				_commit()
				_go()
		["again", Mode.PHASE, _]:
			if s.phase == MatchState.OVER and s.career < 0:
				var hard := s.difficulty
				s = Rules.new_match(randi(), s.full_scrap, s.clubs[1], s.clubs[0], s.humans)
				s.difficulty = hard
				_commit()
				_go()
		["sign", Mode.PHASE, false]:
			if s.phase == MatchState.SIGN_LIFT:
				Rules.leave_sign_lift(s, ask.get("ok") == true)
				_commit()
				_go()
		["tap", Mode.PHASE, _]:
			if s.phase == MatchState.SCRAP and _int(ask, "n") == _taps[side].size():
				_taps[side].append(_num(ask, "e", 3.0))
				_clock = 0.0
				_settle_taps()


static func _num(ask: Dictionary, key: String, limit: float) -> float:
	var v: Variant = ask.get(key)
	return clampf(v, -limit, limit) if (v is float or v is int) and is_finite(v) else 0.0


static func _int(ask: Dictionary, key: String) -> int:
	return int(_num(ask, key, 99.0))


func _cpu_fields() -> bool:
	return seats[s.fielding_side()] == CPU or s.benched[s.fielding_side()]


func _cpu_bats() -> bool:
	return seats[s.half] == CPU or s.benched[s.half]


## Into the dugout, or back out of it, at any moment. The computer plays for them while they watch.
func _bench(side: int, on: bool) -> void:
	if s.benched[side] == on or s.phase not in [MatchState.PITCHING, MatchState.BATTING]:
		return
	s.benched[side] = on
	_wait = 0.0
	if side == s.half:
		if mode == Mode.FLIGHT and on and _action.is_empty():
			_action = Rules.cpu_bat(s, _flight)
		elif mode == Mode.LIVE:
			live._human_bat = not on
		_update("bench")
		return
	match mode:
		Mode.READY:
			_pick = Rules.cpu_pitch(s) if on else {}
			_clock = 0.0
		Mode.WINDUP:
			if on:
				_pick = Rules.cpu_pitch(s) # a pitch the person started, or the computer's own, still gets thrown
				_clock = 0.0
		Mode.LIVE:
			live.hand_over(not on)
	_update("bench")


# ---------------------------------------------------------------- the clock

func _physics_process(delta: float) -> void:
	if s == null or paused():
		return
	_clock += delta
	var pace: Dictionary = Data.tuning.pace
	match mode:
		Mode.READY:
			if _wait > 0.0:
				_wait -= delta
				_clock -= delta
			elif _pick and _clock >= pace.cpu_ready:
				if _pick.load:
					Rules.load_up(s)
					_update("load")
				_wind_up(_pick.type)
		Mode.WINDUP:
			if _pick and _clock >= pace.cpu_windup:
				_throw(_pick.type, Vector2(_pick.x, _pick.y), _pick.error, _pick.power)
		Mode.FLIGHT:
			_fly()
		Mode.LIVE:
			if _clock >= pace.hit_stop:
				live.step()
				said.emit({"m": "live"}.merged(live.snapshot()))
				if live.over:
					live.close()
					_settle(Rules.finish_live(s, live))
		Mode.RESULT:
			if _clock >= _hold and (not (_replay[0] or _replay[1]) or _clock >= _hold + pace.replay_limit):
				_go()
		Mode.PHASE:
			# A linked phone that never answers a scrap punch counts as a miss.
			if s.phase == MatchState.SCRAP and _taps[0].size() != _taps[1].size() and _clock > 4.0:
				_taps[0 if _taps[0].size() < _taps[1].size() else 1].append(3.0)
				_settle_taps()


## Opens whatever the saved phase says comes next.
func _go() -> void:
	_clock = 0.0
	_wait = 0.0
	_steal = 0
	_pick = {}
	_action = {}
	live = null
	mode = Mode.PHASE
	_replay = [false, false]
	var message := {"m": "go"}
	if s.phase in [MatchState.PITCHING, MatchState.BATTING]:
		mode = Mode.READY
		if _cpu_fields():
			_pick = Rules.cpu_pitch(s)
			if s.sign_reward:
				message.reveal = _pick.type
		if _cpu_bats():
			_steal = Rules.cpu_steal(s)
	elif s.phase == MatchState.SCRAP:
		_taps = [[], []]
		for side in 2:
			if seats[side] == CPU:
				_taps[side] = Rules.scrap_cpu(s)
	message.s = s.to_dict()
	said.emit(message)


func _wind_up(type: Variant) -> void:
	mode = Mode.WINDUP
	_clock = 0.0
	var message := {"m": "windup"}
	if s.sign_reward and type in Data.PITCHES:
		message.reveal = type
	said.emit(message)


func _throw(type: String, target: Vector2, error: float, power: float) -> void:
	_flight = Rules.deliver(s, type, target, error, power)
	_action = {}
	_swung = false
	_clock = 0.0
	mode = Mode.FLIGHT
	if _cpu_bats():
		_action = Rules.cpu_bat(s, _flight)
	said.emit({"m": "pitch", "f": _flight, "steal": _steal, "lean": Rules.can_lean(s, _flight), "window": Rules.swing_window(s)})


func _fly() -> void:
	var late := 0.0
	if _action.is_empty():
		if _clock > _flight.time + Data.tuning.pace.wait_for_phone:
			_action = {"do": "take"}
		else:
			return
	if _action.do == "swing" and _cpu_bats():
		late = clampf(_action.t, -1.5, 1.5) * Rules.swing_window(s)
	if _clock >= _flight.time + minf(late, 0.0) - 0.08:
		_show_action()
	if _clock >= _flight.time + maxf(late, 0.0):
		_resolve()


## Lets both screens see the batter move, once.
func _show_action() -> void:
	if not _swung and _action.do != "take":
		_swung = true
		said.emit({"m": "bat", "do": _action.do})


func _resolve() -> void:
	var result := Rules.plate(s, _flight, _action, _steal)
	if result.call == "in_play":
		live = LivePlay.new(s, result.contact, _steal)
		mode = Mode.LIVE
		_clock = 0.0
		said.emit({"m": "contact", "hard": result.contact.hard, "mph": roundi(result.contact.speed), "perfect": result.contact.perfect})
	else:
		_settle(result.events)


## The result is written to the save before anyone sees it.
func _settle(events: Array) -> void:
	Rules.after_play(s, events)
	if practice >= 0:
		s = Rules.practice(s, practice)
	_commit()
	mode = Mode.RESULT
	_clock = 0.0
	var quick := events.all(func(e: Dictionary) -> bool: return e.e in ["ball", "strike", "foul"])
	_hold = Data.tuning.pace.hold_pitch if quick else Data.tuning.pace.hold_play
	if events.any(func(e: Dictionary) -> bool: return e.get("rage", -1) >= 0):
		_hold = Data.tuning.pace.hold_rage
	if live and events.any(func(e: Dictionary) -> bool: return e.e == "home_run"):
		for side in 2:
			_replay[side] = seats[side] != CPU
	said.emit({"m": "result", "s": s.to_dict(), "events": events})


func _settle_taps() -> void:
	var n := mini(_taps[0].size(), _taps[1].size())
	if n == 0:
		return
	# The computer's punches are already decided, so only show as many as have been thrown.
	for side in 2:
		if seats[side] != CPU:
			n = mini(n, _taps[side].size())
	var score := Rules.scrap_score(_taps[0].slice(0, n), _taps[1].slice(0, n))
	if score.winner >= 0:
		Rules.finish_scrap(s, score.winner)
		_commit()
		mode = Mode.RESULT
		_clock = 0.0
		_hold = Data.tuning.pace.hold_scrap
	said.emit({"m": "hit", "n": n, "away": _taps[0].slice(0, n), "home": _taps[1].slice(0, n), "pips": score.pips, "winner": score.winner})


func _update(why := "") -> void:
	said.emit({"m": "update", "s": s.to_dict(), "steal": _steal, "why": why})


func _tell_pause() -> void:
	said.emit({"m": "pause", "on": _pausers[0] or _pausers[1], "by": _pausers.duplicate()})


func _commit() -> void:
	if saving and not SaveStore.write(s):
		save_failed.emit()
