## Hundreds of seeded games: every state on the way must be legal, and the numbers must feel like baseball.
extends RefCounted

const Auto := preload("res://tests/auto.gd")
var t: Object
var shard := 0


func test_season() -> void:
	var games := 40
	var n := {"runs": 0, "hits": 0, "errors": 0, "scraps": 0, "innings": 0, "pitches": 0, "dirty": 0, "homers": 0,
		"home_wins": 0, "k": 0, "bb": 0, "dp": 0, "takeouts": 0, "steals": 0, "lost": 0, "ab": 0, "longest": 0.0}
	var ids := Data.clubs.keys()
	for i in games:
		var g := shard * games + i
		var full := g % 3 != 0
		var s := Rules.new_match(g * 7919 + 13, full, ids[g % 8], ids[(g + 1 + g / 8 % 7) % 8], [false, false])
		var guard := 0
		while s.phase != MatchState.OVER and guard < 3000:
			guard += 1
			if s.phase in [MatchState.PITCHING, MatchState.BATTING]:
				var r := Auto.pitch(s)
				n.pitches += 1
				if r.has("live"):
					n.longest = maxf(n.longest, r.live.time)
					n.dirty += r.live.dirty.size() if not full else 0
				for e: Dictionary in r.events:
					match e.e:
						"home_run": n.homers += 1
						"strikeout": n.k += 1
						"walk": n.bb += 1
						"double_play": n.dp += 1
						"takeout": n.takeouts += 1
						"steal": n.steals += 1
						"lean": n.dirty += int(not full)
			else:
				n.scraps += int(s.phase == MatchState.SCRAP)
				t.ok(full or s.phase == MatchState.BREAK, "Clean never reaches %s" % s.phase)
				Auto.between_plays(s)
			if not s.legal():
				t.ok(false, "game %d: legal state after %s: %s" % [g, s.last_play, s.to_dict()])
				return
			t.ok(full or s.grudge == 0 and s.loaded == 0, "Clean keeps no dirty state")
		n.lost += int(s.phase != MatchState.OVER)
		n.runs += s.score[0] + s.score[1]
		n.hits += s.hits[0] + s.hits[1]
		n.errors += s.errors[0] + s.errors[1]
		n.innings += s.inning
		n.home_wins += int(s.score[1] > s.score[0])
	t.eq(n.lost, 0, "every game ends")
	t.eq(n.dirty, 0, "Clean games have no dirty plays")
	t.ok(n.longest < 20.0, "no play runs into the safety net (longest %.1f s)" % n.longest)
	var per := func(k: String) -> float: return float(n[k]) / games
	print("  per game: runs %.1f  hits %.1f  homers %.2f  K %.1f  BB %.1f  errors %.2f  DP %.2f  slides %.2f  steals %.2f  scraps %.2f  pitches %.0f  innings %.2f  home wins %d%%  longest play %.1fs" % [
		per.call("runs"), per.call("hits"), per.call("homers"), per.call("k"), per.call("bb"), per.call("errors"), per.call("dp"),
		per.call("takeouts"), per.call("steals"), n.scraps / (games * 2.0 / 3.0), per.call("pitches"), per.call("innings"), n.home_wins * 100 / games, n.longest])
	t.ok(per.call("runs") > 2.0 and per.call("runs") < 9.0, "a believable number of runs")
	print("  home won %d of %d" % [n.home_wins, games]) # 40 games is too few to judge fairness: scripts/test.mjs adds the batches up
	t.ok(n.scraps > games * 2.0 / 3.0 * 0.4, "most Full Scrap games boil over sometimes")
