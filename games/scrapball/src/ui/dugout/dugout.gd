## The dugout: the computer plays for you in a small window, bat or field, while you play for batting boosts.
## The wall is painted over the whole screen with a hole in it, and the real field shows through the hole.
class_name Dugout extends Control

signal earned(which: int, stars: int)
signal left ## TAKE THE FIELD, or DONE in practice
signal pause_pressed
signal free ## a game that was running when the half ended is now finished

const SCALE := 0.375
const WINDOW := Vector2(1280, 720) * SCALE
static var games: Array = [TeeToss, PineTar, SeedSpit, CapShuffle]

var club := ""
var practice := false
var game: DugoutGame
var which := -1
var closing := false ## the half is over: finish this game, then come up to bat

var _s := {}
var _side := 1
var _card := Look.card(22)
var _page := Look.stack(12)
var _score := Look.label("", 34, Look.INK, Look.bold)
var _news := Look.wrapped("", 32, Look.PAPER)
var _leave := Look.button("TAKE THE FIELD", "mustard", 42)


func _init(my_club: String, side: int, only_practice: bool) -> void:
	club = my_club
	_side = side
	practice = only_practice
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_STOP
	_card.add_child(_page)
	_page.custom_minimum_size = Vector2(640, 560)
	add_child(_card)
	var sign_board := PanelContainer.new()
	sign_board.name = "Board"
	sign_board.add_theme_stylebox_override("panel", Look.box("tag", 14, 14))
	sign_board.add_child(_score)
	add_child(sign_board)
	add_child(_news)
	_leave.pressed.connect(func() -> void: left.emit())
	add_child(_leave)
	if practice:
		_leave.text = "DONE"
		_score.text = "PRACTICE: JUST FOR FUN"
	else:
		var hold := Look.button("II", "paper", 46)
		hold.name = "Hold"
		hold.tooltip_text = "Pause"
		hold.pressed.connect(func() -> void: pause_pressed.emit())
		add_child(hold)
	resized.connect(_lay_out)


func _ready() -> void:
	_lay_out()
	_menu()


## Where the field shows through the wall.
func window() -> Rect2:
	var wide := get_viewport_rect().size
	var left_edge := maxf(740.0, wide.x / 2 + 100.0)
	return Rect2(Vector2(left_edge + (wide.x - left_edge - WINDOW.x) / 2, wide.y / 2 - 190), WINDOW)


func _lay_out() -> void:
	if not is_inside_tree():
		return
	var w := window()
	_card.reset_size()
	_card.position = Vector2(maxf(16.0, w.position.x - 730.0), (size.y - _card.size.y) / 2)
	($Board as Control).position = w.position - Vector2(0, 76)
	_news.position = w.position + Vector2(4, WINDOW.y + 22)
	_news.size = Vector2(WINDOW.x, 90)
	_leave.position = Vector2(w.position.x, w.end.y + 130)
	_leave.size = Vector2(WINDOW.x, 104)
	if has_node("Hold"):
		($Hold as Control).position = Vector2(w.end.x - 96, w.position.y - 112)
	queue_redraw()


func _draw() -> void:
	var w := window()
	var wood := Color("6f5238")
	for r: Rect2 in [Rect2(0, 0, size.x, w.position.y), Rect2(0, w.end.y, size.x, size.y - w.end.y), Rect2(0, w.position.y, w.position.x, w.size.y), Rect2(w.end.x, w.position.y, size.x - w.end.x, w.size.y)]:
		draw_rect(r, wood)
	for x in range(0, int(size.x), 92):
		for piece: Array in ([[0.0, size.y]] if x < w.position.x or x > w.end.x else [[0.0, w.position.y], [w.end.y, size.y]]):
			draw_line(Vector2(x, piece[0]), Vector2(x, piece[1]), Color(Look.INK, 0.35), 4)
	draw_rect(w.grow(7), Look.INK, false, 14)
	draw_rect(w.grow(5), Look.PAPER, false, 4)


func show_state(s: Dictionary) -> void:
	_s = s
	_score.text = "%s %d  ·  %s %d   %s%d   %d OUT" % [Data.clubs[s.clubs[0]].abbr, s.score[0], Data.clubs[s.clubs[1]].abbr, s.score[1], "▲" if s.half == 0 else "▼", s.inning, s.outs]
	_score.text = _score.text.replace("▲", "TOP ").replace("▼", "BOT ")
	_news.text = s.last_play
	_leave.text = "GRAB A BAT" if int(s.half) == _side else "TAKE THE FIELD"
	if game == null:
		_menu()


func _clear() -> void:
	for c in _page.get_children():
		_page.remove_child(c)
		c.queue_free()


func _menu() -> void:
	_clear()
	_page.add_child(Look.label("THE DUGOUT", 50, Look.INK, Look.slab))
	_page.add_child(Look.label("Pick a game to practice." if practice else "Watch the game and win stars to boost your bats. One try each.", 30))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	for i in 4:
		var b := Look.button("%s\n%s" % [Rules.DRILLS[i].name, Rules.DRILLS[i].stat], "paper", 34)
		b.custom_minimum_size = Vector2(313, 176)
		b.pressed.connect(play.bind(i))
		if not practice and _s and _s.drills[_side][i]:
			b.disabled = true
			b.text += "  +%d" % _s.buffs[_side][i]
		grid.add_child(b)
	_page.add_child(grid)
	_lay_out.call_deferred()


func play(i: int) -> void:
	_clear()
	which = i
	game = games[i].new(club)
	_page.add_child(Look.label(Rules.DRILLS[i].name, 46, Look.INK, Look.slab))
	_page.add_child(game)
	_page.add_child(Look.label(game.how, 30))
	game.finished.connect(_on_finished)
	_lay_out.call_deferred()


func _on_finished(stars: int) -> void:
	game = null
	if not practice:
		earned.emit(which, stars)
	if closing:
		free.emit()
	else:
		_menu()
