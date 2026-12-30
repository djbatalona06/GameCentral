## Puts the pieces together: which screen is up, who is playing, and where messages go.
extends Node

enum { SOLO, HOST, GUEST }

var stage := Stage.new()
var view := MatchView.new()
var cards := Screens.new() ## break and result
var career := Career.new()
var menus := Screens.new() ## title, setup, pause, help and settings, on top of everything
var browser := Browser.new()
var game := MatchController.new()

var _role := SOLO
var _playing := false
var _saved: MatchState = null
var _warned := false
var _back := Callable() ## where help and settings return to
var _special: Control = null ## the Sign Lift or Scrap card
var _special_layer := CanvasLayer.new()
var _dugout: Dugout = null
var _edges := Vector4.ZERO
var _by := [false, false]


func _ready() -> void:
	browser.start()
	Settings.read(browser.calm())
	Sound.set_levels()
	add_child(browser)
	add_child(game)
	add_child(stage)
	view.stage = stage
	for pair: Array in [[1, view], [2, null], [3, cards], [4, career], [5, menus]]:
		var layer := _special_layer if pair[1] == null else CanvasLayer.new()
		layer.layer = pair[0]
		add_child(layer)
		if pair[1]:
			layer.add_child(pair[1])
	game.said.connect(_on_said)
	game.save_failed.connect(_on_save_failed)
	view.ask.connect(_ask)
	view.pause_pressed.connect(_pause)
	view.dugout_pressed.connect(func() -> void: _ask({"m": "bench", "on": true}))
	cards.chose.connect(_on_choice)
	career.browser = browser
	career.play.connect(_play_career)
	career.left.connect(_title)
	career.save_failed.connect(_on_save_failed)
	browser.file_opened.connect(career.restore)
	menus.chose.connect(_on_choice)
	browser.hidden_away.connect(func() -> void:
		if _playing:
			_pause())
	browser.turned.connect(func(portrait: bool) -> void:
		if portrait and _playing:
			_pause())
	browser.edges_changed.connect(func(e: Vector4) -> void: _edges = e; _fit())
	browser.linked.connect(_on_linked)
	browser.heard.connect(_on_far_message)
	browser.dropped.connect(_on_dropped)
	browser.dialog_closed.connect(func() -> void:
		if _role == SOLO:
			_title()
		else:
			_lost_phone())
	browser.asked_to_join.connect(func() -> void: browser.open_bush())
	get_viewport().size_changed.connect(_fit)
	browser.offer_test_tools({"peek": _peek, "jump": _jump, "point": _point, "rage": _rage})
	_fit()
	_title()
	browser.ready_to_play()


func _fit() -> void:
	var size := get_viewport().get_visible_rect().size
	stage.screen = size
	stage.window = Rect2() if _dugout == null else _dugout.window()
	var scale_down := 1280.0 / maxf(1.0, DisplayServer.window_get_size().x) if size.x <= 1280 else 720.0 / maxf(1.0, DisplayServer.window_get_size().y)
	for frame: MarginContainer in [view.frame, cards.frame, career.frame, menus.frame]:
		for i in 4:
			frame.add_theme_constant_override("margin_" + ["left", "top", "right", "bottom"][i], roundi(_edges[i] * scale_down))
	if _special:
		_special.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _my_side() -> int:
	return 0 if _role == GUEST else 1


# ---------------------------------------------------------------- screens

func _title(note := "") -> void:
	_playing = false
	get_tree().paused = false
	game.s = null
	game.practice = -1
	view.practising = false
	_role = SOLO
	view.visible = false
	Look.kits = {}
	cards.clear()
	career.clear()
	_close_special()
	_close_dugout()
	stage.loiter()
	stage.hide_ring()
	stage.target.visible = false
	stage.close_up = false
	_saved = SaveStore.load_game()
	if not note and SaveStore.status == SaveStore.DAMAGED and _saved == null:
		note = "Saved game couldn't be loaded"
	menus.title(_saved, note)
	Sound.scene("title")


func _enter_match() -> void:
	_playing = true
	menus.clear()
	career.clear()
	view.visible = true
	view.side = _my_side()
	view.rival = "CPU" if _role == SOLO else ("AWAY" if _role == HOST else "HOME")
	stage.far_away = _role == GUEST
	stage.everyone_visible()
	Sound.scene("park")


func _on_choice(what: String, value: Variant) -> void:
	match what:
		"continue":
			var saved := _saved
			_enter_match()
			game.saving = true
			game.resume(saved)
		"play":
			if _saved and _saved.phase != MatchState.OVER:
				menus.ask_slip("replace", "Start fresh? Your saved game will be replaced.", [["CANCEL", "title", "paper"], ["START FRESH", "setup", "mustard"]])
			else:
				menus.setup(false)
		"setup": menus.setup(false)
		"career":
			_title()
			menus.clear()
			career.enter()
		"practice": menus.practice()
		"practice_half": _practice(value)
		"practice_dugout": _open_dugout(true)
		"practice_signs":
			menus.clear()
			var lift := SignLift.new(range(4).map(func(_i: int) -> int: return randi() % 4), true)
			lift.done.connect(func(_ok: bool) -> void:
				_close_special()
				menus.practice())
			_open_special(lift)
		"bush": browser.open_bush() if browser.there else menus.ask_slip("nope", "Bush Connect needs the web version.", [["OK", "title", "mustard"]])
		"title":
			_leave()
			_title()
		"start": _start(value)
		"help", "settings":
			_back = _title if menus.showing == "title" else _show_pause
			menus.help() if what == "help" else menus.settings()
		"back": _back.call()
		"next", "again": _ask({"m": what})
		"pause": _pause()
		"resume": _ask({"m": "pause", "on": false})
		"quit":
			if _role != SOLO and _playing:
				menus.ask_slip("leave", "Leave the game? Linked games are not saved.", [["STAY", "stay", "mustard"], ["LEAVE", "title", "paper"]])
			elif _playing and game.s and game.mid_play() and game.practice < 0:
				menus.ask_slip("leave", "Quit now? This play will start again from the pitch when you come back.", [["STAY", "stay", "mustard"], ["QUIT", "title", "paper"]])
			else:
				_leave()
				_title()
		"stay":
			if get_tree().paused:
				_show_pause()
			else:
				menus.clear()
		"reconnect": browser.rejoin()
		"cpu":
			_role = SOLO
			view.rival = "CPU"
			browser.hang_up()
			menus.clear()
			game.saving = true
			game.cpu_takes_over()


func _start(picks: Dictionary) -> void:
	Settings.put("club", picks.club)
	Settings.put("foe", picks.foe)
	Settings.put("full_scrap", picks.full)
	Settings.put("difficulty", float(picks.hard))
	_enter_match()
	var friend := _role == HOST
	game.saving = not friend
	var s := Rules.new_match(randi(), picks.full, picks.club, picks.foe, [friend, true])
	s.difficulty = picks.hard
	game.begin(s, [MatchController.FAR if friend else MatchController.CPU, MatchController.HERE])


func _play_career(s: MatchState, fresh: bool) -> void:
	_enter_match()
	game.saving = true
	if fresh:
		game.begin(s, [MatchController.CPU, MatchController.HERE])
	else:
		game.resume(s)


## One half of baseball that never ends and is never saved.
func _practice(half: int) -> void:
	_enter_match()
	view.practising = true
	game.practice = half
	game.saving = false
	var s := Rules.new_match(randi(), false, Settings.values.club, Settings.values.foe, [false, true])
	s.difficulty = int(Settings.values.difficulty)
	game.begin(Rules.practice(s, half), [MatchController.CPU, MatchController.HERE])


# ---------------------------------------------------------------- the dugout

func _open_dugout(practice: bool) -> void:
	_close_dugout()
	menus.clear()
	_dugout = Dugout.new(Settings.values.club if practice else view.s.clubs[_my_side()], _my_side(), practice)
	_dugout.pause_pressed.connect(_pause)
	_dugout.left.connect(func() -> void:
		if practice:
			_close_dugout()
			menus.practice()
		else:
			_ask({"m": "bench", "on": false}))
	_dugout.earned.connect(func(which: int, stars: int) -> void: _ask({"m": "drill", "game": which, "stars": stars}))
	_dugout.free.connect(func() -> void:
		_close_dugout()
		_open_phase(view.s))
	_special_layer.add_child(_dugout)
	_fit()


func _close_dugout() -> void:
	if _dugout:
		_dugout.queue_free()
		_dugout = null
		_fit()


## Keeps the dugout screen in step with what the game says. A mini game still going when the half ends
## gets to finish first; the break card waits for it.
func _mind_dugout(s: Dictionary, moved_on: bool) -> void:
	var inside: bool = s.benched[_my_side()]
	if inside and _dugout == null:
		_open_dugout(false)
	elif not inside and _dugout and moved_on:
		if s.phase == MatchState.BREAK and _dugout.game:
			_dugout.closing = true
		else:
			_close_dugout()
	if _dugout:
		_dugout.show_state(s)


func _leave() -> void:
	if _role != SOLO:
		browser.send({"m": "bye"})
		browser.hang_up()
	_role = SOLO


func _pause() -> void:
	_ask({"m": "pause", "on": true})


func _show_pause() -> void:
	var waiting := "" if _by[_my_side()] or _role == SOLO else "The other phone is paused. The game waits for them."
	menus.pause(view.s, waiting, _role != SOLO)


func _on_save_failed() -> void:
	if not _warned:
		_warned = true
		view.show_banner("CAN'T SAVE HERE: KEEP THIS OPEN", "dirty")


# ---------------------------------------------------------------- messages

func _ask(message: Dictionary) -> void:
	if _role == GUEST:
		browser.send(message)
	else:
		game.hear(1, message)


func _on_said(message: Dictionary) -> void:
	if _role == HOST:
		browser.send(message)
	_show(message)


func _show(message: Dictionary) -> void:
	match message.m:
		"pause":
			_by = message.by
			get_tree().paused = message.on
			if message.on:
				view.paused_now()
				if menus.showing not in ["help", "settings", "leave"]:
					_show_pause()
			else:
				menus.clear()
			return
		"hit":
			if _special is Scrap:
				(_special as Scrap).show_hits(message)
			return
		"go":
			if not _playing:
				_enter_match()
			view.hear(message)
			_mind_dugout(message.s, true)
			_open_phase(message.s)
			return
	view.hear(message)
	if message.has("s"):
		_mind_dugout(message.s, message.m != "result")


func _open_phase(s: Dictionary) -> void:
	cards.clear()
	_close_special()
	if _dugout and _dugout.closing:
		return # opened again when the mini game is done
	var mine: bool = int(s.half) == _my_side()
	match s.phase:
		MatchState.BREAK:
			cards.half_break(s, _my_side())
		MatchState.OVER:
			cards.result(s, _my_side(), career.record(MatchState.from_dict(s)) if s.career >= 0 else {})
			Sound.play("win" if s.score[_my_side()] > s.score[1 - _my_side()] else "lose")
		MatchState.SIGN_LIFT:
			var lift := SignLift.new(Rules.sign_sequence(MatchState.from_dict(s)), mine)
			lift.done.connect(func(ok: bool) -> void: _ask({"m": "sign", "ok": ok}))
			_open_special(lift)
		MatchState.SCRAP:
			var scrap := Scrap.new(s.clubs, _my_side(), view.rival, not s.humans[1 - _my_side()])
			scrap.tapped.connect(func(n: int, error: float) -> void: _ask({"m": "tap", "n": n, "e": error}))
			_open_special(scrap)


func _open_special(what: Control) -> void:
	_special = what
	_special_layer.add_child(what)


func _close_special() -> void:
	if _special:
		_special.queue_free()
		_special = null


# ---------------------------------------------------------------- Bush Connect

func _on_linked(host: bool, _name: String) -> void:
	if host:
		_role = HOST
		if _playing:
			menus.clear()
			game.frozen = false
			game.catch_up()
		else:
			menus.setup(true)
	else:
		_role = GUEST
		if not _playing:
			menus.ask_slip("waiting", "Linked! You bat first. The host is picking clubs…", [["LEAVE", "quit", "paper"]])


func _on_far_message(message: Dictionary) -> void:
	if message.m == "bye":
		browser.hang_up()
		if _role == HOST and _playing:
			_friend_gone("Your friend left the game.", false)
		else:
			_title("The other player left")
	elif _role == HOST:
		game.hear(0, message)
	elif _role == GUEST:
		# The host's state is checked like a save file before it is shown.
		if message.has("s"):
			var s := MatchState.from_dict(message.s) if message.s is Dictionary else null
			if s == null:
				return
			message.s = s.to_dict()
		_show(message)


func _on_dropped() -> void:
	if _role == SOLO:
		return
	if not _playing:
		_title("The other phone went away")
	else:
		_lost_phone()


func _lost_phone() -> void:
	if _role == HOST:
		_friend_gone("We lost the other phone.", true)
	else:
		get_tree().paused = true
		menus.ask_slip("lost", "We lost the host's phone. Your game is safe there.", [["LEAVE", "title", "paper"], ["RECONNECT", "reconnect", "mustard"]])


func _friend_gone(text: String, can_return: bool) -> void:
	game.frozen = true
	get_tree().paused = true
	var answers := [["LEAVE", "title", "paper"], ["LET CPU PLAY", "cpu", "paper" if can_return else "mustard"]]
	if can_return:
		answers.append(["RECONNECT", "reconnect", "mustard"])
	menus.ask_slip("lost", text, answers)


# ---------------------------------------------------------------- for the automatic tests only

func _peek() -> String:
	return JSON.stringify({"menu": menus.showing, "card": cards.showing, "career": career.showing, "season": career.season.to_dict() if career.season else {}, "special": _special.get_script().get_global_name() if _special else &"", "playing": _playing, "role": _role,
		"paused": get_tree().paused, "mode": view.mode, "s": view.s, "flight": stage.flight, "t": stage.flight_time, "live": stage.snapshot,
		"draws": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), "fps": Performance.get_monitor(Performance.TIME_FPS),
		"cpu": Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0, "size": [get_viewport().get_visible_rect().size.x, get_viewport().get_visible_rect().size.y],
		"swung": view._acted and absf(view._swing_off) < 9.0, "aim": [view._aim.x, view._aim.y], "screen": [(stage.transform * stage._ball.position).x, (stage.transform * stage._ball.position).y],
		"tantrum": stage.tantrum != null, "meter": [view._meter.step, view._meter.level(), view._meter.error()], "cam": Cam.now, "lens": [Cam.c.toward, Cam.c.back, Cam.c.height, Cam.c.horizon, Cam.c.across], "replay": view._replaying, "drill": _peek_drill(), "stage": [stage.position.x, stage.position.y]})


func _peek_drill() -> Dictionary:
	if _dugout == null or _dugout.game == null:
		return {}
	var at := _dugout.game.hint()
	var on_screen := (_dugout.game.global_position + at) / get_viewport().get_visible_rect().size
	return {"which": _dugout.which, "score": _dugout.game.score, "over": _dugout.game.over, "at": [on_screen.x, on_screen.y] if at.x >= 0 else []}


func _jump(text: String) -> String:
	var s := MatchState.from_dict(JSON.parse_string(text))
	if s:
		_enter_match()
		game.resume(s)
	return str(s != null)


## Makes the hitter lose their temper in one chosen way.
func _rage(which: int) -> String:
	stage._lose_it(which)
	view._refresh()
	return Tantrum.NAMES[which]


## Where a button with this text is, in page fractions, or "" when it is not on show.
func _point(text: String) -> String:
	if Engine.get_process_frames() <= maxi(menus.opened, cards.opened) + 1:
		return ""
	var size := get_viewport().get_visible_rect().size
	for b: Node in find_children("*", "Button", true, false):
		if (b as Button).is_visible_in_tree() and not (b as Button).disabled and (b.text.begins_with(text) or b.tooltip_text == text):
			var at: Vector2 = (b as Button).get_global_rect().get_center()
			return JSON.stringify([at.x / size.x, at.y / size.y])
	return ""
