## The bench: who comes out on top, who goes in below. Two taps and play goes on.
class_name BenchCard extends CenterContainer

signal picked(slot: int, with: int)
signal closed

const STATS := {"power": "HIT", "contact": "MEET", "speed": "RUN", "glove": "GLOVE", "arm": "ARM"}

var _game: MatchState
var _side := 1
var _slot := 0


func _init() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_STOP
	visible = false


func open(game: MatchState, side: int) -> void:
	_game = game
	_side = side
	_slot = game.bat_index[side] if side == game.half else Data.slot_at(game.clubs[side], maxi(1, game.selected))
	visible = true
	_fill()


func _fill() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	var card := Look.card(20)
	var page := Look.stack(12)
	page.custom_minimum_size.x = 980
	card.add_child(page)
	add_child(card)
	var batting := _side == _game.half
	var top := Look.stack(20, true)
	top.add_child(Look.label("THE BENCH", 46, Look.INK, Look.slab))
	top.add_child(Look.space())
	var close := Look.button("CLOSE", "paper", 34)
	close.pressed.connect(func() -> void: closed.emit())
	top.add_child(close)
	page.add_child(top)
	page.add_child(Look.label("1. Who comes out? They cannot come back this game.", 30, Look.INK, Look.bold))
	var out := GridContainer.new()
	out.columns = 4
	for gap in ["h_separation", "v_separation"]:
		out.add_theme_constant_override(gap, 10)
	page.add_child(out)
	for spot in 9:
		var slot := spot
		var job := ""
		if batting:
			slot = _game.bat_index[_side] if spot == 0 else (_game.bases[spot - 1] if spot < 4 else -1)
			job = "BATTER" if spot == 0 else "ON " + ["1ST", "2ND", "3RD"][mini(spot, 3) - 1]
		elif spot > 0:
			slot = Data.slot_at(_game.clubs[_side], spot)
			job = Data.SPOTS[spot]
		if slot < 0 or job.is_empty():
			continue
		var b := Look.button("%s · %s" % [job, Data.batter(_game, _side, slot).name], "mustard" if slot == _slot else "paper", 28)
		b.custom_minimum_size = Vector2(236, 70)
		b.pressed.connect(func() -> void: _slot = slot; _fill.call_deferred())
		out.add_child(b)
	var now := Data.batter(_game, _side, _slot)
	page.add_child(Look.label("2. Who goes in for %s?  %s" % [now.name, _line(now)], 30, Look.INK, Look.bold))
	for number in range(9, 12):
		var who := Data.player(_game.clubs[_side], number)
		var b := Look.button("%s    %s" % [who.name, _line(who)], "paper", 32)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size.y = 80
		b.disabled = not Rules.can_sub(_game, _side, _slot, number)
		if b.disabled:
			b.text = "%s    ALREADY PLAYED" % who.name
		b.pressed.connect(func() -> void: picked.emit(_slot, number))
		page.add_child(b)


## Stats out of ten, the way the club page shows them.
static func _line(who: Dictionary) -> String:
	return "   ".join(STATS.keys().map(func(k: String) -> String: return "%s %d" % [STATS[k], roundi(who[k] * 10)]))
