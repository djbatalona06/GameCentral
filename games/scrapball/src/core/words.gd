## Plain-English lines for what just happened. Every call is readable, never sound-only.
class_name Words

const BASE := ["home", "first", "second", "third", "home"]


## The big banner for a list of events: [text, kind]. kind is "good", "plain" or "dirty".
static func banner(events: Array) -> Array:
	var best := ["", "plain"]
	for e: Dictionary in events:
		match e.e:
			"ball": best = ["BALL", "plain"]
			"strike": best = ["STRIKE", "plain"]
			"foul": best = ["FOUL", "plain"]
			"walk": best = ["WALK", "plain"]
			"hbp": best = ["HIT BATTER", "plain"] if best[1] != "dirty" else best
			"strikeout": best = ["STRIKE THREE", "plain"]
			"wild_pitch": best = ["WILD PITCH", "dirty"]
			"lean": best = ["LEANED IN!" if e.ok else "NO DICE: STRIKE", "dirty"]
			"steal": best = ["STOLEN BASE" if e.ok else "CAUGHT STEALING", "plain"]
			"single": best = ["BASE HIT", "good"]
			"double": best = ["DOUBLE", "good"]
			"triple": best = ["TRIPLE", "good"]
			"home_run": best = ["HOME RUN", "good"]
			"error": best = ["ERROR", "plain"]
			"catch", "force", "tag": best = ["OUT!", "plain"]
			"double_play": best = ["DOUBLE PLAY", "plain"]
			"takeout": best = ["TAKE-OUT!", "dirty"] if e.ok else best
	return best


## One sentence for the "Last play" line and the highlights.
static func sentence(events: Array) -> String:
	var parts: Array[String] = []
	for e: Dictionary in events:
		match e.e:
			"walk": parts.append("%s walks" % e.who)
			"hbp": parts.append("%s wears one and takes first" % e.who)
			"strikeout": parts.append("%s strikes out" % e.who)
			"wild_pitch": parts.append("wild pitch")
			"steal": parts.append("%s %s %s" % [e.who, "steals" if e.ok else "is caught stealing", BASE[e.from + 1]])
			"single", "double", "triple": parts.append("%s hits a %s" % [e.who, e.e])
			"home_run": parts.append("%s hits a home run" % e.who)
			"catch": parts.append("%s catches it" % e.by)
			"force", "tag": parts.append("%s is out at %s" % [e.who, BASE[e.base]])
			"error": parts.append("%s makes an error" % e.by)
			"takeout": parts.append("the slide breaks it up" if e.ok else "the slide misses")
			"runs": parts.append("%d in" % e.n if e.n > 1 else "a run scores")
			"ball": parts.append("ball")
			"strike": parts.append("strike")
			"foul": parts.append("foul")
	if parts.size() > 1 and parts[0] in ["ball", "strike"]:
		parts.pop_front()
	var text := ", ".join(parts)
	return text.left(1).to_upper() + text.substr(1)
