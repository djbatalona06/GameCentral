## One ball in play, from the crack of the bat until everyone stops running.
## Runs at a fixed 60 steps a second in field feet (home plate is 0,0; y points to centre field).
## Never saved: closing the app mid-play goes back to the pitch before it.
class_name LivePlay extends RefCounted

const DT := 1.0 / 60.0
const GRAVITY := 32.2
const DRAG := 0.0017
const PATH_TICKS := 600
const REPLAN := 12 ## steps between fielder decisions

enum { LOOSE, HELD, THROWN }

class Fielder:
	var spot := 0
	var at := Vector2.ZERO
	var speed := 0.0
	var glove := 0.5
	var arm := 0.5
	var stun := 0.0
	var name := ""

class Runner:
	var slot := 0
	var name := ""
	var from := 0 ## base they started on, 0 = the batter
	var p := 0.0 ## how far round: 1.0 = first base, 4.0 = home
	var goal := 0
	var speed := 0.0
	var hold := false ## told to stay by the player
	var pushed := false ## told to go by the player
	var greedy := false ## sent for a base they did not have to run to: the only way to be out on a perfect hit
	var out := false
	var done := false ## crossed home

	func active() -> bool:
		return not out and not done

var rng: Rng
var events: Array = []
var dirty: Array = [] ## one bool per take-out slide tried
var outs := 0
var errors := 0
var over := false
var time := 0.0

var ball := Vector3(0, 0, 3)
var mode := LOOSE
var holder := -1 ## index into fielders while HELD
var held_for := 0.0
var fielders: Array[Fielder] = []
var runners: Array[Runner] = []
var selected := -1
var steer := Vector2.ZERO
var slide_due := -1.0 ## play time at which a take-out slide is perfect, -1 = no chance now
var slide_tried := false
var queued := 0 ## base the player asked for before the ball got there; it is thrown on arrival

var _path := PackedVector3Array()
var _step := 0
var _path_from := 0
var _landed_step := 0
var _rest := 0 ## step at which the ball stops rolling
var _best: Array = [] ## [ticks, Vector2] per fielder: soonest they can reach the ball
var _chaser := -1
var _cover := {}
var safe := false ## a perfect swing: it cannot be caught, and nobody is out unless a player gets greedy
var _hard := 0.0
var _outs_before := 0
var _runs_to_win := 99
var _human_field := false
var _auto_pick := false ## the player named nobody, so control moves to whoever is nearest
var _sure_hands := 1.0
var _human_bat := false
var _full_scrap := true
var _hit_bases := 0
var _caught := false
var _no_hit := false ## an out on a runner or an error means the batter gets no hit
var _force_ended := false ## third out was a force, so no run counts
var _homer := false
var _throw_from := Vector2.ZERO
var _throw_base := 0
var _throw_time := 0.0
var _throw_total := 1.0
var _carry := 0 ## base the holder is running to with the ball
var _relay_at := -1.0
var _broken_up := false
var _still := 0.0


func _init(s: MatchState, contact: Dictionary, steal_from := 0) -> void:
	rng = Rng.new(s.rng)
	_outs_before = s.outs
	_full_scrap = s.full_scrap
	_human_field = s.humans[1 - s.half] and not s.benched[1 - s.half]
	_human_bat = s.humans[s.half] and not s.benched[s.half]
	safe = contact.get("perfect", false)
	if s.half == 1 and s.inning >= Data.tuning.innings:
		_runs_to_win = s.score[0] - s.score[1] + 1
	_hard = clampf((contact.speed - 60.0) / 50.0, 0.0, 1.0)
	var t: Dictionary = Data.tuning.field
	for i in 9:
		var who := Data.fielder(s, 1 - s.half, i)
		var f := Fielder.new()
		f.spot = i
		f.at = Data.spot(i)
		f.speed = t.speed + t.speed_rating * Rules.rating(s, 1 - s.half, who, "speed")
		f.glove = Rules.rating(s, 1 - s.half, who, "glove")
		f.arm = Rules.rating(s, 1 - s.half, who, "arm")
		f.name = who.name
		fielders.append(f)
	_sure_hands = Data.perk(s.clubs[1 - s.half], "errors", 1.0)
	_add_runner(s, s.bat_index[s.half], 0)
	for i in 3:
		if s.bases[i] >= 0:
			_add_runner(s, s.bases[i], i + 1)
			if steal_from == i + 1:
				runners[-1].p += t.steal_lead
				runners[-1].goal = i + 2
	_launch(Vector3(0, 0, 3), contact.speed * 1.467, contact.launch, contact.spray)
	_plan()
	selected = s.selected
	if _human_field and selected < 0:
		_auto_pick = true
		selected = _nearest_to_play()


func _add_runner(s: MatchState, slot: int, from: int) -> void:
	var who := Data.batter(s, s.half, slot)
	var r := Runner.new()
	r.slot = slot
	r.name = who.name
	r.from = from
	r.p = from
	r.goal = maxi(from, 1)
	r.speed = (Data.tuning.field.runner_speed + Data.tuning.field.runner_rating * Rules.rating(s, s.half, who, "speed")) / 90.0
	runners.append(r)


# ---------------------------------------------------------------- the ball

func _launch(from: Vector3, speed: float, launch: float, spray: float) -> void:
	var up := deg_to_rad(launch)
	var side := deg_to_rad(spray)
	var flat := cos(up) * speed
	_fly(from, Vector3(sin(side) * flat, cos(side) * flat, sin(up) * speed))


## Works out the whole path of a loose ball ahead of time; fielders read it to run to the right place.
func _fly(from: Vector3, velocity: Vector3) -> void:
	_path = PackedVector3Array()
	_path.resize(PATH_TICKS)
	_path_from = _step
	_rest = PATH_TICKS
	_landed_step = -1
	mode = LOOSE
	holder = -1
	_homer = false
	var at := from
	var v := velocity
	for i in PATH_TICKS:
		if at.z > 0.0 or v.z > 0.0:
			v -= v * v.length() * DRAG * DT
			v.z -= GRAVITY * DT
		else:
			var slow := maxf(0.0, 1.0 - 17.0 * DT / maxf(0.01, Vector2(v.x, v.y).length()))
			v = Vector3(v.x * slow, v.y * slow, 0.0)
			if v.length_squared() < 0.01:
				_rest = i
				_path[i] = at
				break
		at += v * DT
		if at.z <= 0.0:
			at.z = 0.0
			if _landed_step < 0:
				_landed_step = _step + i
			if v.z < 0.0:
				v = Vector3(v.x * 0.78, v.y * 0.78, -v.z * 0.42 if v.z < -7.0 else 0.0)
		var flat := Vector2(at.x, at.y)
		var fence := Data.fence(flat)
		if not _homer and flat.length() >= fence:
			if at.z > Data.field.fence.height and _landed_step < 0:
				_homer = true
			elif not _homer:
				var n := flat.normalized()
				var v2 := Vector2(v.x, v.y)
				v2 = (v2 - 2.0 * v2.dot(n) * n) * 0.35
				v = Vector3(v2.x, v2.y, v.z * 0.5)
				flat = n * (fence - 1.0)
				at = Vector3(flat.x, flat.y, at.z)
				if _landed_step < 0:
					_landed_step = _step + i
		_path[i] = at
	_rest = mini(_rest, PATH_TICKS - 1)
	ball = from


func _on_path(step: int) -> Vector3:
	return _path[clampi(step - _path_from, 0, _rest)]


# ---------------------------------------------------------------- fielders

## Decides who chases the ball and who covers each base.
func _plan() -> void:
	_best.clear()
	for f in fielders:
		_best.append(_soonest(f))
	var steered := steer.length() > 0.1
	if _auto_pick and mode == LOOSE and not steered:
		var nearest := _nearest_to_play()
		if _best[nearest][0] + REPLAN < _best[selected][0]: # clearly closer, so the name tag does not flicker
			selected = nearest
	_chaser = -1
	if mode == LOOSE:
		for i in 9:
			if i == selected and steered:
				continue
			# When the player is running the best fielder at the ball, only outfielders back them up.
			if steered and selected >= 0 and i < 6 and _best[selected][0] <= _best[i][0]:
				continue
			if _chaser < 0 or _best[i][0] < _best[_chaser][0]:
				_chaser = i
	var busy := [_chaser, holder]
	if steered:
		busy.append(selected)
	_cover = {}
	var wide := ball.x
	for pair: Array in [[1, [2, 0, 3]], [2, [5, 3, 0] if wide > 0.0 else [3, 5, 0]], [3, [4, 5, 0]], [4, [1, 0]]]:
		for who: int in pair[1]:
			if who not in busy and who not in _cover.values():
				_cover[pair[0]] = who
				break


func _soonest(f: Fielder) -> Array:
	if mode != LOOSE:
		return [9999, Vector2(ball.x, ball.y)]
	var wait := ceili(f.stun / DT)
	var per_step := f.speed * DT
	for i in range(maxi(1, _step + 1 - _path_from), _rest, 4):
		var at := _path[i]
		if at.z <= 8.0:
			var flat := Vector2(at.x, at.y)
			var ticks := i + _path_from - _step
			if f.at.distance_to(flat) - 3.0 <= per_step * maxi(0, ticks - wait):
				return [ticks, flat]
	var last := Vector2(_path[_rest].x, _path[_rest].y)
	return [maxi(_rest + _path_from - _step, wait + ceili(f.at.distance_to(last) / per_step)), last]


func _nearest_to_play() -> int:
	var best := 0
	for i in 9:
		if _best[i][0] < _best[best][0]:
			best = i
	return best


## Who SWITCH jumps to: the fielder who gets to the ball soonest, or the next one if you already are them.
func next_best() -> int:
	if mode != LOOSE or _best.size() < 9:
		return -1
	var best := -1
	for i in 9:
		if i != selected and (best < 0 or _best[i][0] < _best[best][0]):
			best = i
	return best


func _move_fielders() -> void:
	for i in 9:
		var f := fielders[i]
		if f.stun > 0.0:
			f.stun -= DT
			continue
		var target := f.at
		var speed := f.speed
		if i == holder:
			if _carry > 0:
				target = Data.base(_carry)
			elif i == selected and steer.length() > 0.1:
				target = f.at + steer * 20.0
		elif i == selected and steer.length() > 0.1:
			target = f.at + steer * 20.0
			speed *= Data.tuning.field.manual_bonus * minf(1.0, steer.length())
		elif i == _chaser:
			target = _best[i][1]
		else:
			for b: int in _cover:
				if _cover[b] == i:
					target = Data.base(b)
		f.at = f.at.move_toward(target, speed * DT)
		f.at = f.at.limit_length(Data.fence(f.at) - 3.0)


func _try_pickup() -> void:
	if ball.z > 8.0 or time < 0.2 or safe and (_landed_step < 0 or _step < _landed_step):
		return
	var flat := Vector2(ball.x, ball.y)
	var pace := (_on_path(_step + 1) - _on_path(_step)).length() / DT
	var t: Dictionary = Data.tuning.field
	var reach: float = t.liner_reach if pace > 85.0 else t.reach
	for i in 9:
		var f := fielders[i]
		if f.stun > 0.0 or f.at.distance_to(flat) > reach * (1.3 if i == selected else 1.0):
			continue
		if rng.chance((t.error_base + t.error_hard * _hard * maxf(0.0, 1.0 - f.glove)) * _sure_hands):
			_error(f, Vector3(ball.x, ball.y, 0.5), Vector2.from_angle(rng.unit() * TAU) * rng.between(10, 22), 0.8)
			return
		if _landed_step < 0 or _step < _landed_step:
			_caught = true
			runners[0].out = true
			outs += 1
			events.append({"e": "catch", "by": f.name, "who": runners[0].name})
			_hold(i)
			over = true
			return
		_hold(i)
		return


func _error(f: Fielder, from: Vector3, kick: Vector2, stun: float) -> void:
	errors += 1
	_no_hit = true
	f.stun = stun
	events.append({"e": "error", "by": f.name})
	_fly(from, Vector3(kick.x, kick.y, 4.0))
	_plan()


func _hold(i: int) -> void:
	mode = HELD
	holder = i
	held_for = 0.0
	_carry = 0
	# Whoever has the ball is the one you move. A thumb still pushing for the last fielder must not drag them off.
	if _human_field and i != selected:
		selected = i
		steer = Vector2.ZERO
	_plan()


## Sends the ball to a base. A fielder already beside it just steps over and touches it.
func throw_to(b: int) -> void:
	if b < 1 or b > 4:
		return
	if mode != HELD:
		queued = b if _human_field else 0
		return
	queued = 0
	if _carry == b:
		return
	var f := fielders[holder]
	var target := Data.base(b)
	if f.at.distance_to(target) < 14.0:
		_carry = b
		if b == 2:
			_offer_slide(f.at.distance_to(target) / f.speed)
		return
	var t: Dictionary = Data.tuning.field
	_carry = 0
	_throw_from = f.at
	_throw_base = b
	_throw_time = 0.0
	_throw_total = maxf(0.25, f.at.distance_to(target) / (t.throw_speed + t.throw_rating * f.arm))
	mode = THROWN
	holder = -1
	if rng.chance(t.wild_throw * (1.6 - f.arm)):
		var past := (target - f.at).normalized()
		_error(f, Vector3(target.x, target.y, 3.0), past * rng.between(22, 40), 0.0)
		return
	_plan()
	if b == 2:
		_offer_slide(_throw_total)


func _offer_slide(arrives_in: float) -> void:
	if safe or not _full_scrap or slide_tried or outs + _outs_before >= 2 or not runners[0].active() or runners[0].p >= 1.0:
		return
	for r in runners:
		if r.from == 1 and r.active() and r.p < 2.0 and _forced(r):
			slide_due = time + maxf(Data.tuning.field.slide_warning, arrives_in + 0.15)


func _fly_throw() -> void:
	_throw_time += DT
	var k := minf(1.0, _throw_time / _throw_total)
	var target := Data.base(_throw_base)
	var flat := _throw_from.lerp(target, k)
	ball = Vector3(flat.x, flat.y, 4.0 + sin(k * PI) * _throw_from.distance_to(target) * 0.06)
	if k >= 1.0:
		for i in 9:
			if fielders[i].at.distance_to(target) < 6.0:
				_hold(i)
				return


## Which base to throw to. Leads the way for the CPU and lights up the best button for a player.
func best_throw() -> int:
	if mode != HELD:
		return 0
	var f := fielders[holder]
	var best := 0
	for r in runners:
		if not r.active() or r.p >= r.goal:
			continue
		var b := r.goal
		var spot := Data.base(b)
		var ball_in: float = f.at.distance_to(spot) / Data.tuning.field.throw_speed + 0.1
		var runner_in := (b - r.p) / r.speed
		if ball_in < runner_in:
			if b > best:
				best = b
	return best


## Jump to another fielder while the ball is live.
func take_over(spot: int) -> void:
	if spot in range(9) and spot != selected:
		_auto_pick = false
		selected = spot
		steer = Vector2.ZERO
		_plan()


## The person came out of the dugout (true) or went into it (false) mid-play.
func hand_over(to_person: bool) -> void:
	_human_field = to_person
	_auto_pick = to_person
	queued = 0
	steer = Vector2.ZERO
	selected = _nearest_to_play() if to_person and mode == LOOSE else maxi(holder, 0) if to_person else -1


# ---------------------------------------------------------------- runners

## A runner is forced when the bases behind them are filled all the way back to the batter.
func _forced(r: Runner) -> bool:
	if _caught or not r.active() or r.p >= r.from + 1.0:
		return false
	if r.from == 0:
		return true
	for other in runners:
		if other.from == r.from - 1:
			return other.active() and (_forced(other) or other.from == 0 and other.p >= 1.0)
	return false


func _ahead_of(r: Runner) -> Runner:
	var lead: Runner = null
	for other in runners:
		if other != r and other.active() and other.from > r.from and (lead == null or other.from < lead.from):
			lead = other
	return lead


func _catchable() -> bool:
	if safe or mode != LOOSE or _homer or _step >= _landed_step and _landed_step >= 0:
		return false
	for b: Array in _best:
		if _step + b[0] < _landed_step:
			return true
	return false


## Would this runner beat the ball to the next base?
func _should_go(r: Runner, b: int) -> bool:
	var spot := Data.base(b)
	var speed: float = Data.tuning.field.throw_speed + 14.0
	var ball_in := 0.0
	match mode:
		LOOSE:
			var soonest: Array = _best[0]
			for x: Array in _best:
				if x[0] < soonest[0]:
					soonest = x
			ball_in = soonest[0] * DT + Data.tuning.field.release + 0.15 + soonest[1].distance_to(spot) / speed
		HELD:
			ball_in = 0.35 + fielders[holder].at.distance_to(spot) / speed
		THROWN:
			ball_in = _throw_total - _throw_time + 0.45 + Data.base(_throw_base).distance_to(spot) / speed
	return (b - r.p) / r.speed + Data.tuning.field.go_margin < ball_in


func _choose_goals() -> void:
	var up_for_grabs := _catchable() and _outs_before + outs < 2
	var order := runners.duplicate()
	order.sort_custom(func(a: Runner, b: Runner) -> bool: return a.from > b.from)
	for r: Runner in order:
		if not r.active():
			continue
		var here := floori(r.p + 0.001)
		var moving := r.goal > r.p + 0.001
		if r.from == 0 and r.p < 1.0:
			r.goal = maxi(r.goal, 1)
		elif r.hold and not _forced(r):
			r.goal = here
			continue
		elif r.pushed:
			if r.p >= r.goal:
				r.pushed = false
			else:
				continue
		elif up_for_grabs and r.p < r.from + 1.0:
			r.goal = r.from
			continue
		elif _forced(r):
			r.goal = maxi(r.goal, r.from + 1)
		# Look one base further just before touching the bag, or when standing on it.
		if r.goal - r.p < 0.22 and r.goal < 4 and not r.hold:
			var next := r.goal + 1
			var lead := _ahead_of(r)
			var open := lead == null or lead.goal > next or lead.goal == 4 and next < 4
			if open and _should_go(r, next):
				r.goal = next
		elif moving and r.goal - 1 >= 1 and r.p - (r.goal - 1) < 0.3 and r.p > r.goal - 1 and not _forced(r) and r.from != 0:
			if not _should_go(r, r.goal):
				r.goal -= 1


## The player's GO / BACK buttons.
func command(slot: int, go: bool) -> void:
	for r in runners:
		if r.slot == slot and r.active():
			r.hold = not go
			r.pushed = false
			if go and r.goal < 4 and r.goal - r.p < 1.0:
				var next := floori(r.p + 0.001) + 1
				var lead := _ahead_of(r)
				if lead == null or lead.goal > next or lead.goal == 4 and next < 4:
					r.goal = next
					r.pushed = true
					r.greedy = not _forced(r)


func _move_runners() -> void:
	for r in runners:
		if not r.active() or r.from == 0 and time < Data.tuning.field.batter_start:
			continue
		var was := r.p
		r.p = move_toward(r.p, r.goal, r.speed * DT)
		var bag := roundi(r.p)
		if r.p == bag and was != r.p and bag >= 1:
			var beaten := mode == HELD and held_for > 0.04 and fielders[holder].at.distance_to(Data.base(bag)) < 4.0
			if beaten and not (r.from == 0 and bag == 1) and _can_be_out(r):
				_put_out(r, "tag", bag)
			r.greedy = false # made it, or got back: safe again
			if r.out:
				pass
			elif bag == 4:
				r.done = true
				if runs() >= _runs_to_win:
					over = true
			elif r.from == 0:
				_hit_bases = maxi(_hit_bases, bag)
		elif r.from == 0:
			_hit_bases = maxi(_hit_bases, floori(r.p))
		if r.active() and _can_be_out(r) and mode == HELD and r.p != roundf(r.p) and not (r.from == 0 and r.p < 1.0):
			if fielders[holder].at.distance_to(runner_at(r.p)) < 3.5:
				_put_out(r, "tag", clampi(r.goal, 1, 4))


func _check_forces() -> void:
	if mode != HELD:
		return
	var at := fielders[holder].at
	for r in runners:
		if _forced(r) and _can_be_out(r) and at.distance_to(Data.base(r.from + 1)) < 4.0:
			var b := r.from + 1
			var ends := _outs_before + outs == 2
			_put_out(r, "force", b)
			_force_ended = ends
			if b == 2 and not over and runners[0].active() and runners[0].p < 1.0:
				_relay_at = time + Data.tuning.field.pivot
			return


func _can_be_out(r: Runner) -> bool:
	return r.greedy or not safe


func _put_out(r: Runner, kind: String, b: int) -> void:
	r.out = true
	outs += 1
	if r.from == 0:
		_force_ended = _force_ended or r.p < 1.0
	else:
		_no_hit = _no_hit or kind == "force"
	events.append({"e": kind, "who": r.name, "base": b, "by": fielders[holder].name})
	if outs == 2:
		events.append({"e": "double_play"})
	if _outs_before + outs >= 3:
		over = true


static func runner_at(p: float) -> Vector2:
	var i := clampi(floori(p), 0, 3)
	return Data.base(i).lerp(Data.base(i + 1), p - i)


# ---------------------------------------------------------------- dirty play

## error: 0 is perfect, 1 is the edge of the window.
func slide(error: float) -> void:
	if slide_due < 0.0 or slide_tried:
		return
	slide_tried = true
	slide_due = -1.0
	_broken_up = absf(error) <= Data.tuning.field.slide_good
	dirty.append(_broken_up)
	events.append({"e": "takeout", "ok": _broken_up})


func _cpu_slide() -> void:
	if slide_due >= 0.0 and time >= slide_due and not slide_tried:
		if not _human_bat and rng.chance(Data.tuning.cpu.slide_chance):
			slide(0.0 if rng.chance(Data.tuning.cpu.slide_success) else 1.0)
		elif time >= slide_due + Data.tuning.field.slide_window:
			slide_due = -1.0


# ---------------------------------------------------------------- the step

func step() -> void:
	if over:
		return
	_step += 1
	time += DT
	match mode:
		LOOSE:
			ball = _on_path(_step)
			if _homer and Vector2(ball.x, ball.y).length() >= Data.fence(Vector2(ball.x, ball.y)):
				_clear_the_fence()
				return
			_try_pickup()
		THROWN:
			_fly_throw()
		HELD:
			held_for += DT
			ball = Vector3(fielders[holder].at.x, fielders[holder].at.y, 4.0)
	if over:
		return
	if _step % REPLAN == 0:
		_plan()
	_cpu_slide()
	_move_fielders()
	_choose_goals()
	_move_runners()
	if over:
		return
	_check_forces()
	if over:
		return
	_think_with_ball()
	_maybe_finish()


func _think_with_ball() -> void:
	if mode != HELD:
		return
	if queued > 0:
		if held_for >= Data.tuning.field.release * 0.5:
			_relay_at = -1.0
			throw_to(queued)
		return
	if _relay_at >= 0.0:
		# A slide still coming in can beat the pivot, so the turn waits for it.
		if time >= maxf(_relay_at, slide_due + Data.tuning.field.slide_window * 0.5 if slide_due >= 0.0 else 0.0):
			_relay_at = -1.0
			if not _broken_up and runners[0].active() and runners[0].p < 1.0:
				throw_to(1)
		return
	if not _human_field and _carry == 0 and held_for >= Data.tuning.field.release:
		var b := best_throw()
		if b > 0:
			throw_to(b)


func _clear_the_fence() -> void:
	for r in runners:
		if r.active():
			r.done = true
			r.p = 4.0
	_hit_bases = 4
	events.append({"e": "home_run", "who": runners[0].name})
	over = true


func _maybe_finish() -> void:
	var settled := mode == HELD and _relay_at < 0.0
	for r in runners:
		settled = settled and (not r.active() or r.p == r.goal)
	_still = _still + DT if settled else 0.0
	if _still >= 0.45 or runners.all(func(r: Runner) -> bool: return not r.active()):
		over = true
	elif time >= Data.tuning.field.max_seconds:
		# Safety net so no play can last for ever: everyone goes back to the last base they touched.
		for r in runners:
			if r.active():
				r.p = maxf(1.0 if r.from == 0 else r.from, floorf(r.p))
		over = true


# ---------------------------------------------------------------- the result

func runs() -> int:
	if _force_ended:
		return 0
	var n := runners.reduce(func(sum: int, r: Runner) -> int: return sum + int(r.done), 0) as int
	return n if _homer and _hit_bases == 4 else mini(n, _runs_to_win)


func is_hit() -> bool:
	if _no_hit or _caught or _hit_bases == 0:
		return false
	return not (runners[0].out and _hit_bases < 1)


## Call once when over: names the hit, if it was one.
func close() -> void:
	if is_hit() and _hit_bases < 4:
		var bases := clampi(_hit_bases, 1, 3)
		events.push_front({"e": ["single", "double", "triple"][bases - 1], "who": runners[0].name})


func final_bases() -> Array:
	var out := [-1, -1, -1]
	for r in runners:
		if r.active():
			# Everyone still off a base when the play is ruled over takes the last one they reached.
			var b := clampi(floori(r.p + 0.001), 1, 3)
			while b < 3 and out[b - 1] >= 0:
				b += 1
			out[b - 1] = r.slot
	return out


## A small picture of this moment for drawing and for the other phone.
func snapshot() -> Dictionary:
	var f := []
	for x in fielders:
		f.append_array([snappedf(x.at.x, 0.1), snappedf(x.at.y, 0.1)])
	var r := []
	for x in runners:
		if x.active():
			r.append([x.slot, snappedf(x.p, 0.001), x.goal])
	return {
		"ball": [snappedf(ball.x, 0.1), snappedf(ball.y, 0.1), snappedf(ball.z, 0.1)],
		"f": f, "r": r, "held": holder, "sel": selected, "best": best_throw() if _human_field else 0, "alt": next_best() if _human_field else -1, "next": queued,
		"slide": snappedf(slide_due - time, 0.001) if slide_due >= 0.0 else -1.0,
	}
