## The rulebook. Every function takes a MatchState, changes it, and reports what happened.
## No drawing, no clocks, no input: the same state and the same input always give the same answer.
class_name Rules


static func new_match(seed_value: int, full_scrap: bool, home: String, away: String, humans: Array) -> MatchState:
	var s := MatchState.new()
	s.rng = seed_value & Rng.MASK
	s.full_scrap = full_scrap
	s.clubs = [away, home]
	s.humans = humans.duplicate()
	if full_scrap:
		s.grudge = int(maxf(Data.perk(home, "grudge_start", 0), Data.perk(away, "grudge_start", 0)))
	return s


# ---------------------------------------------------------------- ratings

const MOD := {"power": 0, "contact": 1, "speed": 2, "glove": 3, "arm": 3, "control": 4, "stuff": 4}
const BUFF := {"power": 0, "contact": 1, "speed": 3}


## How good someone is right now: born with it + career upgrades + Toughness + dugout stars.
## Every rule reads ratings through here, so an upgrade can never be forgotten somewhere.
static func rating(s: MatchState, side: int, who: Dictionary, stat: String) -> float:
	var t: Dictionary = Data.tuning.ratings
	var n: float = who[stat] + t.upgrade * s.mods[side][MOD[stat]]
	if stat in Data.RAISES.hit or stat in Data.RAISES.throw:
		n += Data.tuning.stat_point * s.tough[side]
	if side == s.half and BUFF.has(stat):
		n += t.star * s.buffs[side][BUFF[stat]]
	return clampf(n, 0.0, t.top)


## The dugout games, in the same order as MatchState.buffs.
const DRILLS: Array[Dictionary] = [
	{"name": "TEE TOSS", "stat": "POWER"}, {"name": "PINE TAR", "stat": "CONTACT"},
	{"name": "SEED SPIT", "stat": "VISION"}, {"name": "CAP SHUFFLE", "stat": "SPEED"},
]


static func level(s: MatchState) -> Dictionary:
	return Data.tuning.difficulty[s.difficulty]


## How sharp the computer is. Computer against computer is always the middle setting.
static func cpu_skill(s: MatchState) -> float:
	return level(s).cpu if s.humans[0] or s.humans[1] else 1.0


## A dugout game pays off the next time that side bats. Each one counts once per trip.
static func finish_drill(s: MatchState, side: int, which: int, stars: int) -> bool:
	var allowed: bool = s.benched[side] or s.phase == MatchState.BREAK and side == s.half
	if not allowed or which not in range(4) or s.drills[side][which]:
		return false
	s.drills[side][which] = 1
	s.buffs[side][which] = clampi(stars, 0, 3)
	return true


## A practice half that never ends. After every play the runs, outs, runners and tired arm are wiped away.
static func practice(from: MatchState, half: int) -> MatchState:
	var s := new_match(from.rng, false, from.clubs[1], from.clubs[0], from.humans)
	s.half = half
	s.line = [[0], [0]] if half == 1 else [[0], []]
	s.phase = pre_pitch(s)
	s.difficulty = from.difficulty
	s.selected = from.selected
	s.bat_index = from.bat_index
	if from.half == half:
		s.balls = from.balls
		s.strikes = from.strikes
	return s


# ---------------------------------------------------------------- pitching

## 1 = fresh arm, 0 = nothing left.
static func freshness(s: MatchState) -> float:
	return clampf(s.stamina[s.fielding_side()] / float(Data.tuning.stamina.tired), 0.0, 1.0)


static func can_change_pitcher(s: MatchState) -> bool:
	return s.balls == 0 and s.strikes == 0 and s.pitcher_index[s.fielding_side()] < 2


static func change_pitcher(s: MatchState) -> void:
	if can_change_pitcher(s):
		s.pitcher_index[s.fielding_side()] += 1
		s.stamina[s.fielding_side()] = 100
		s.loaded = 0



## Can this bench player come in for whoever is in that batting slot? At bat that means the batter or a runner,
## in the field anyone but the DH. Nobody comes back once they are out.
static func can_sub(s: MatchState, side: int, slot: int, with: int) -> bool:
	if slot not in range(9) or with not in range(9, 12) or with in s.lineup[side] or with in s.used[side]:
		return false
	if side == s.half:
		return slot == s.bat_index[side] or slot in s.bases
	return Data.clubs[s.clubs[side]].lineup[slot].pos != "DH"


static func sub(s: MatchState, side: int, slot: int, with: int) -> bool:
	if not can_sub(s, side, slot, with):
		return false
	s.used[side].append(s.lineup[side][slot])
	s.lineup[side][slot] = with
	if side != s.half:
		s.selected = Data.SPOTS.find(Data.clubs[s.clubs[side]].lineup[slot].pos) # you play as whoever you sent in
	return true


static func can_load(s: MatchState) -> bool:
	return s.full_scrap and s.loaded == 0


static func load_up(s: MatchState) -> void:
	if can_load(s):
		s.loaded = int(Data.tuning.pitching.loaded_pitches + Data.perk(s.clubs[1 - s.half], "loaded_pitches", 0))
		add_grudge(s, Data.tuning.grudge.attempt)


## Half-width of the release sweet spot, as a share of the whole ring.
## A harder throw leaves less room for error, and so does a tired arm.
static func sweet_band(s: MatchState, power := 0.5) -> float:
	var t: Dictionary = Data.tuning.pitching
	var band: float = t.sweet_band * (t.loaded_band if s.loaded > 0 else 1.0) * lerpf(t.easy_band, t.hard_band, power)
	if s.humans[s.fielding_side()] and not s.benched[s.fielding_side()]:
		band *= level(s).band
	return band * lerpf(Data.tuning.stamina.band, 1.0, freshness(s))


## Turns a chosen pitch, target and release error (-1 early .. 1 late) into a ball in flight.
## Strike-zone space: the zone runs from -1 to 1 both ways, y is up.
## power runs from 0 (soft and safe) to 1 (all out).
static func deliver(s: MatchState, type: String, target: Vector2, error: float, power := 0.5) -> Dictionary:
	var t: Dictionary = Data.tuning.pitching
	var kind: Dictionary = Data.tuning.pitches[type]
	var rng := Rng.new(s.rng)
	var loaded := s.loaded > 0
	var side := s.fielding_side()
	var fresh := freshness(s)
	var band := sweet_band(s, power)
	var miss := clampf((absf(error) - band) / (1.0 - band), 0.0, 1.0)
	var control := rating(s, side, s.pitcher(), "control")
	var scatter: float = (t.sweet_scatter + t.miss_scatter * miss) * (1.3 - 0.5 * control) * lerpf(Data.tuning.stamina.scatter, 1.0, fresh)
	if loaded:
		scatter *= t.loaded_scatter
	var angle := rng.unit() * TAU
	var spread := scatter * sqrt(rng.unit())
	var at := target.limit_length(2.2) + Vector2(cos(angle), sin(angle)) * spread
	var wild: bool = loaded and absf(error) >= t.wild_error and rng.chance(t.wild_chance)
	if wild:
		at = Vector2(1.7 * s.side_sign(), -1.7)
	var bend: float = (0.85 + 0.3 * rating(s, side, s.pitcher(), "stuff")) * (t.loaded_break if loaded else 1.0)
	var time: float = kind.time * lerpf(t.soft_time, t.hard_time, power) * lerpf(Data.tuning.stamina.slow, 1.0, fresh)
	if type == "heat":
		time *= Data.perk(s.clubs[side], "heat", 1.0)
	var tiring: float = Data.tuning.stamina.per_pitch * lerpf(0.7, 1.3, power) * (1.0 if s.pitcher_index[side] == 0 else Data.tuning.stamina.relief)
	s.stamina[side] = maxi(0, s.stamina[side] - roundi(tiring))
	s.rng = rng.state
	return {
		"type": type, "x": at.x, "y": at.y, "time": time, "loaded": loaded, "wild": wild,
		"break_x": -kind.break_x * bend, "break_y": kind.break_y * bend,
	}


static func is_strike(flight: Dictionary) -> bool:
	return absf(flight.x) <= Data.tuning.pitching.zone and absf(flight.y) <= Data.tuning.pitching.zone


## How far a pitch runs in on the batter. 1 is the edge of the zone on their side.
static func inside(s: MatchState, flight: Dictionary) -> float:
	return -flight.x * s.side_sign()


static func can_lean(s: MatchState, flight: Dictionary) -> bool:
	return s.full_scrap and not flight.wild and inside(s, flight) >= Data.tuning.batting.lean_inside


# ---------------------------------------------------------------- at the plate

static func swing_window(s: MatchState) -> float:
	var easy: float = level(s).window if s.humans[s.half] else 1.0
	var rally := Data.perk(s.clubs[s.half], "rally", 1.0) if s.behind() else 1.0
	return Data.tuning.batting.swing_window * easy * rally * (Data.tuning.batting.fired_up if s.fired_up() else 1.0)


## How far from the middle of the hit area a ball can be and still be touched, in strike-zone units.
static func reach(s: MatchState, kind := 0) -> float:
	var b: Dictionary = Data.tuning.batting
	return b.reach * b.swings[kind].reach * Data.perk(s.clubs[s.half], "reach", 1.0) * (1.0 + b.reach_contact * (rating(s, s.half, s.batter(), "contact") - 0.55))


## How well a swing met the ball, 0 a miss to 1 dead centre. t and d are how far off the timing and the aim
## were, as a share of what could still touch the ball. The meter on screen shows exactly this number.
static func quality(t: float, d: float) -> float:
	return (1.0 - pow(t, 1.6)) * (1.0 - pow(d, 1.6)) if t < 1.0 and d < 1.0 else 0.0


## A perfect swing is never a foul, and nobody is out on it unless they are sent too far (see LivePlay.safe).
static func perfect(t: float, d: float) -> bool:
	return t < Data.tuning.batting.perfect and d < Data.tuning.batting.perfect


## Settles one pitch. action: {do: "take" | "swing" | "lean", t, x, y, kind}
##   t is the timing error (-1 early .. 1 late), x/y is where the bat was aimed, kind is 0 normal, 1 contact, 2 power.
## Returns {call, events, contact?}. When call is "in_play" a LivePlay must finish the job.
static func plate(s: MatchState, flight: Dictionary, action: Dictionary, steal_from := 0) -> Dictionary:
	var rng := Rng.new(s.rng)
	var out := {"call": "ball", "events": []}
	var b: Dictionary = Data.tuning.batting
	s.sign_reward = false
	if s.loaded > 0:
		s.loaded -= 1
	match action.do:
		"swing":
			out.call = "whiff"
			var aim := Vector2((flight.x - action.x) / b.oval, (flight.y - action.y) * b.oval)
			var kind: int = action.get("kind", 0)
			var t: float = absf(action.t) / b.swings[kind].window
			var d := aim.length() / reach(s, kind)
			if t < 1.0 and d < 1.0:
				var met := quality(t, d)
				var best := perfect(t, d)
				if met < b.foul_quality or t > b.foul_timing or rng.chance(b.foul_chance) and not best:
					out.call = "foul"
				else:
					out.call = "in_play"
					out.contact = _contact(s, rng, action.t, aim.y, met, b.swings[kind].exit + (b.perfect_exit if best else 0.0))
					out.contact.perfect = best
		"lean":
			if can_lean(s, flight) and absf(action.t) <= 1.0:
				out.call = "hit_by_pitch"
				out.events.append({"e": "lean", "ok": true})
				add_grudge(s, Data.tuning.grudge.attempt + Data.tuning.grudge.success)
			else:
				out.call = "strike"
				out.events.append({"e": "lean", "ok": false})
				add_grudge(s, Data.tuning.grudge.attempt)
		_:
			if is_strike(flight):
				out.call = "strike"
			elif inside(s, flight) >= Data.tuning.pitching.hit_batter and absf(flight.y) < 1.4:
				out.call = "hit_by_pitch"
				add_grudge(s, Data.tuning.grudge.hit_batter)
	if out.call != "in_play":
		_settle_count(s, rng, out, flight, steal_from)
	s.rng = rng.state
	return out


static func _contact(s: MatchState, rng: Rng, t: float, under: float, met: float, extra: float) -> Dictionary:
	var b: Dictionary = Data.tuning.batting
	var speed: float = b.exit_base + b.exit_quality * met + b.exit_power * (rating(s, s.half, s.batter(), "power") - 0.5) + extra + b.exit_noise * rng.bell()
	speed += Data.perk(s.clubs[s.half], "exit", 0.0)
	speed = clampf(speed, 38.0, 114.0)
	var hard: bool = speed >= b.hard_hit
	if hard:
		add_grudge(s, Data.tuning.grudge.hard_hit)
	return {
		"speed": speed, "hard": hard,
		"launch": clampf(b.launch_base + b.launch_aim * under + b.launch_noise * rng.bell(), -14.0, 68.0),
		"spray": clampf(s.side_sign() * b.spray_timing * t + b.spray_noise * rng.bell(), -43.0, 43.0),
	}


const RAGES := 10 ## how many ways a hitter can lose it after swinging through strike three (src/stage/tantrum.gd)


static func _settle_count(s: MatchState, rng: Rng, out: Dictionary, flight: Dictionary, steal_from: int) -> void:
	var events: Array = out.events
	match out.call:
		"ball":
			s.balls += 1
			events.append({"e": "ball"})
			if s.balls == 4:
				events.append({"e": "walk", "who": s.batter().name})
				_take_first(s, events)
				return
		"hit_by_pitch":
			events.append({"e": "hbp", "who": s.batter().name})
			_take_first(s, events)
			return
		"foul":
			s.strikes = mini(s.strikes + 1, 2)
			events.append({"e": "foul"})
			return
		_:
			s.strikes += 1
			events.append({"e": "strike", "swinging": out.call == "whiff"})
	if s.strikes == 3:
		# rage picks which tantrum both phones show. The dice are only read here, not rolled.
		events.append({"e": "strikeout", "who": s.batter().name, "rage": rng.state % RAGES if out.call == "whiff" else -1})
		s.outs += 1
		s.ks[s.fielding_side()][s.pitcher_index[s.fielding_side()]] += 1
		next_batter(s)
	if s.outs == 3:
		return
	if flight.wild:
		events.append({"e": "wild_pitch"})
		for i in [2, 1, 0]:
			if s.bases[i] >= 0:
				if i == 2:
					_score_runs(s, 1, events)
				else:
					s.bases[i + 1] = s.bases[i]
				s.bases[i] = -1
	elif can_steal(s, steal_from):
		_steal(s, rng, steal_from, flight, events)


## A runner can steal when the next base is open. 1 = steal second, 2 = steal third.
static func can_steal(s: MatchState, from: int) -> bool:
	return from in [1, 2] and s.bases[from - 1] >= 0 and s.bases[from] < 0


static func _steal(s: MatchState, rng: Rng, from: int, flight: Dictionary, events: Array) -> void:
	var t: Dictionary = Data.tuning.steal
	var runner := Data.batter(s, s.half, s.bases[from - 1])
	var p: float = t.base + t.speed * (rating(s, s.half, runner, "speed") - 0.5) - t.arm * (rating(s, 1 - s.half, Data.fielder(s, 1 - s.half, 1), "arm") - 0.5)
	p += Data.perk(s.clubs[s.half], "steal", 0.0)
	p += t.heat if flight.type == "heat" else t.slow
	p += t.third if from == 2 else 0.0
	var safe := rng.chance(p)
	events.append({"e": "steal", "ok": safe, "from": from, "who": runner.name})
	if safe:
		s.bases[from] = s.bases[from - 1]
	else:
		s.outs += 1
	s.bases[from - 1] = -1


## Walk or hit batter: only runners with nowhere to go are pushed along.
static func _take_first(s: MatchState, events: Array) -> void:
	var carry: int = s.bat_index[s.half]
	for i in 3:
		var bumped: int = s.bases[i]
		s.bases[i] = carry
		carry = bumped
		if carry < 0:
			break
	next_batter(s)
	if carry >= 0:
		_score_runs(s, 1, events)


static func next_batter(s: MatchState) -> void:
	s.bat_index[s.half] = (s.bat_index[s.half] + 1) % 9
	s.balls = 0
	s.strikes = 0


static func _score_runs(s: MatchState, n: int, events: Array) -> void:
	if n <= 0:
		return
	s.score[s.half] += n
	s.line[s.half][-1] += n
	events.append({"e": "runs", "n": n, "side": s.half})


static func add_grudge(s: MatchState, n: int) -> void:
	if s.full_scrap:
		s.grudge = mini(s.grudge + n, Data.tuning.grudge.max)


# ---------------------------------------------------------------- after a ball in play

## Writes a finished LivePlay into the book.
static func finish_live(s: MatchState, live: LivePlay) -> Array:
	var events: Array = live.events.duplicate(true)
	var side := s.half
	s.outs = mini(s.outs + live.outs, 3)
	s.errors[1 - side] += live.errors
	if live.is_hit():
		s.hits[side] += 1
	if events.any(func(e: Dictionary) -> bool: return e.e == "home_run"):
		s.slugs[side][s.bat_index[side]] += 1 # ponytail: a pinch hitter's homer counts for their batting slot; widen to 12 if careers ever list the bench
	s.bases = live.final_bases()
	for d in live.dirty:
		add_grudge(s, Data.tuning.grudge.attempt + (Data.tuning.grudge.success if d else 0))
	next_batter(s)
	_score_runs(s, live.runs(), events)
	s.rng = live.rng.state
	return events


static func home_has_won(s: MatchState) -> bool:
	return s.half == 1 and s.inning >= Data.tuning.innings and s.score[1] > s.score[0]


## Picks the next saved phase. Order matters: game over, then third out, then a scrap.
static func after_play(s: MatchState, events: Array) -> void:
	s.last_play = Words.sentence(events)
	_remember(s, events)
	if home_has_won(s):
		s.phase = MatchState.OVER
		return
	var third_out := s.outs >= 3
	if third_out and _close_half(s):
		return
	if s.full_scrap and s.grudge >= Data.tuning.grudge.max:
		s.phase = MatchState.SCRAP
		s.after_scrap = third_out
		var rng := Rng.new(s.rng)
		s.scrap_seed = rng.next()
		s.rng = rng.state
	else:
		s.phase = MatchState.BREAK if third_out else pre_pitch(s)


static func pre_pitch(s: MatchState) -> String:
	return MatchState.PITCHING if s.half == 0 else MatchState.BATTING


## Returns true when the game is finished.
static func _close_half(s: MatchState) -> bool:
	var last: bool = s.inning >= Data.tuning.innings
	if last and (s.half == 0 and s.score[1] > s.score[0] or s.half == 1 and s.score[0] != s.score[1]):
		s.phase = MatchState.OVER
		return true
	if s.fired_side >= 0 and s.half_key() >= s.fired_until:
		s.fired_side = -1
		s.fired_until = -1
	s.buffs[s.half] = [0, 0, 0, 0]
	s.drills[s.half] = [0, 0, 0, 0]
	s.benched = [false, false]
	s.inning += s.half
	s.half = 1 - s.half
	s.line[s.half].append(0)
	s.outs = 0
	s.balls = 0
	s.strikes = 0
	s.bases = [-1, -1, -1]
	s.loaded = 0
	s.selected = -1
	return false


static func _remember(s: MatchState, events: Array) -> void:
	for e: Dictionary in events:
		var worth: bool = e.e in ["home_run", "runs", "takeout"] or e.e == "lean" and e.ok
		if worth and (e.e != "takeout" or e.ok):
			var text := "%s %d: %s" % ["Top" if s.half == 0 else "Bottom", s.inning, s.last_play]
			if s.highlights.is_empty() or s.highlights[-1] != text:
				s.highlights.append(text)
	s.highlights = s.highlights.slice(-3)


static func leave_break(s: MatchState) -> void:
	s.phase = MatchState.SIGN_LIFT if s.full_scrap and s.humans[s.half] else pre_pitch(s)


# ---------------------------------------------------------------- dugout and scrap

## The symbols (0-3) to remember. Comes from the saved stream, so a restart shows the same signs.
static func sign_sequence(s: MatchState) -> Array:
	var rng := Rng.new(s.rng)
	var t: Dictionary = Data.tuning.sign_lift
	var out := []
	for i in t.length_min + rng.pick(t.length_max - t.length_min + 1):
		out.append(rng.pick(4))
	return out


static func leave_sign_lift(s: MatchState, ok: bool) -> void:
	s.sign_reward = ok
	s.phase = pre_pitch(s)


## How the CPU does in each exchange of the saved scrap: a timing error per round.
static func scrap_cpu(s: MatchState) -> Array:
	var rng := Rng.new(s.scrap_seed)
	var out := []
	for i in Data.tuning.scrap.exchanges:
		var good := rng.chance(Data.tuning.cpu.scrap_success)
		out.append(rng.between(0.0, 0.9) if good else rng.between(1.1, 3.0))
	return out


## Scores a scrap from both sides' timing errors (1 = edge of the sweet spot).
## Returns {pips, winner}; winner is -1 while it is still going.
static func scrap_score(away: Array, home: Array) -> Dictionary:
	var pips := [0, 0]
	var total := [0.0, 0.0]
	var rounds := mini(away.size(), home.size())
	for i in rounds:
		for side in 2:
			var error := absf([away, home][side][i])
			total[side] += error
			pips[side] += int(error <= 1.0)
		var done: bool = maxi(pips[0], pips[1]) >= Data.tuning.scrap.wins or i + 1 >= Data.tuning.scrap.exchanges
		if done:
			# Level on pips: the side with the steadier timing takes it, so a scrap always has a winner.
			var winner := 0 if pips[0] > pips[1] or pips[0] == pips[1] and total[0] < total[1] else 1
			return {"pips": pips, "winner": winner}
	return {"pips": pips, "winner": -1}


## A person who beats the computer in a scrap gets +1 throwing and +1 hitting for the rest of the game.
static func beat_the_cpu(s: MatchState, winner: int) -> bool:
	return s.humans[winner] and not s.humans[1 - winner]


static func finish_scrap(s: MatchState, winner: int) -> void:
	s.grudge = 0
	s.fired_side = winner
	s.fired_until = s.half_key() + (0 if winner == s.half else 1)
	if beat_the_cpu(s, winner):
		s.tough[winner] = mini(s.tough[winner] + 1, Data.tuning.scrap.tough_max)
	s.highlights = (s.highlights + ["%s won the scrap" % Data.clubs[s.clubs[winner]].short]).slice(-3)
	s.phase = MatchState.BREAK if s.after_scrap else pre_pitch(s)
	s.after_scrap = false


# ---------------------------------------------------------------- the computer player

static func cpu_pitch(s: MatchState) -> Dictionary:
	if s.stamina[s.fielding_side()] < Data.tuning.stamina.cpu_change:
		change_pitcher(s)
	var rng := Rng.new(s.rng)
	var behind := s.balls - s.strikes
	var type: String = Data.PITCHES[0] if rng.chance(0.4 + 0.1 * behind) else Data.PITCHES[1 + rng.pick(2)]
	var size := 1.28 if behind > 0 else (1.55 if s.strikes == 2 else 1.42)
	var pick := {
		"type": type, "x": rng.between(-size, size), "y": rng.between(-size, size),
		"error": clampf(rng.bell() * Data.tuning.cpu.release_sd / cpu_skill(s), -1.0, 1.0),
		"power": rng.between(0.3, 0.7),
		"load": can_load(s) and rng.chance(Data.tuning.cpu.load_chance),
	}
	s.rng = rng.state
	return pick


static func cpu_bat(s: MatchState, flight: Dictionary) -> Dictionary:
	var rng := Rng.new(s.rng)
	var c: Dictionary = Data.tuning.cpu
	var out := {"do": "take", "t": 0.0, "x": 0.0, "y": 0.0}
	var reach := maxf(absf(flight.x), absf(flight.y))
	var bend := Vector2(flight.break_x, flight.break_y).length()
	var swing_at: float = c.swing_zone if reach <= 1.0 else lerpf(c.swing_edge, c.swing_far, clampf((reach - 1.0) / 0.6, 0.0, 1.0))
	swing_at += 0.12 if s.strikes == 2 else (-0.15 if s.balls == 3 else 0.0)
	if can_lean(s, flight) and not is_strike(flight) and rng.chance(c.lean_chance):
		out.do = "lean"
		out.t = 0.0 if rng.chance(c.lean_success) else 2.0
	elif not flight.wild and rng.chance(swing_at):
		var hard: float = c.corner_penalty * reach + c.break_penalty * bend - 0.35 * (rating(s, s.half, s.batter(), "contact") - 0.5)
		hard += c.speed_penalty * (Data.tuning.pitches[flight.type].time / flight.time - 1.0)
		var ease := swing_window(s) / float(Data.tuning.batting.swing_window) * cpu_skill(s)
		out.do = "swing"
		out.t = rng.bell() * (c.timing_sd + hard) / ease
		out.x = flight.x + rng.bell() * (c.aim_sd + hard * 0.5) * 0.7 / cpu_skill(s)
		out.y = flight.y + rng.bell() * (c.aim_sd + hard * 0.5) * 0.7 / cpu_skill(s)
	s.rng = rng.state
	return out


static func cpu_steal(s: MatchState) -> int:
	var rng := Rng.new(s.rng)
	var go := 0
	for from in [2, 1]:
		if can_steal(s, from) and s.outs < 2 and rating(s, s.half, Data.batter(s, s.half, s.bases[from - 1]), "speed") > 0.6:
			if rng.chance(Data.tuning.cpu.steal_chance):
				go = from
				break
	s.rng = rng.state
	return go
