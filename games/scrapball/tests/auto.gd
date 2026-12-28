## Plays whole games with the computer on both sides.
extends RefCounted


static func pitch(s: MatchState, on_live := Callable()) -> Dictionary:
	var pick := Rules.cpu_pitch(s)
	if pick.load:
		Rules.load_up(s)
	var steal := Rules.cpu_steal(s)
	var flight := Rules.deliver(s, pick.type, Vector2(pick.x, pick.y), pick.error, pick.power)
	var result := Rules.plate(s, flight, Rules.cpu_bat(s, flight), steal)
	var events: Array = result.events
	if result.call == "in_play":
		var live := LivePlay.new(s, result.contact, steal)
		while not live.over:
			live.step()
			if on_live.is_valid():
				on_live.call(live)
		live.close()
		events.append_array(Rules.finish_live(s, live))
		result.live = live
	Rules.after_play(s, events)
	return result


static func between_plays(s: MatchState) -> void:
	match s.phase:
		MatchState.BREAK: Rules.leave_break(s)
		MatchState.SIGN_LIFT: Rules.leave_sign_lift(s, false)
		MatchState.SCRAP:
			var other := MatchState.new()
			other.scrap_seed = s.scrap_seed ^ 0x5bd1e995
			Rules.finish_scrap(s, Rules.scrap_score(Rules.scrap_cpu(s), Rules.scrap_cpu(other)).winner)
