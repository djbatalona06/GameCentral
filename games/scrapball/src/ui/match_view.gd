## The match as one player sees and touches it. Hears the controller's messages (from this phone or the
## linked one), shows them on the Stage, and sends back what the thumbs did.
class_name MatchView extends Control

signal ask(message: Dictionary)
signal pause_pressed
signal dugout_pressed

enum Mode { WAIT, READY, METER, FLIGHT, LIVE, DONE }

var stage: Stage
var side := 1 ## 0 away, 1 home
var rival := "CPU"
var s := {}
var practising := false
var game: MatchState ## the same thing as s, for asking the rulebook questions
var mode := Mode.WAIT
var frame := MarginContainer.new() ## keeps controls out from under notches

var _aim := Vector2.ZERO
var _type := "heat"
var _aim_shown := false ## the pitcher's own marker, from the set until the ball is hit or caught
var _kind := 0 ## 0 normal, 1 contact, 2 power
var _swung := {} ## how the last swing went, for the report card
var _replaying := false
var _tapped_tag := -1
var _press_at := Vector2.ZERO
var _press_age := 0.0
var _reveal := ""
var _winding := false ## the pitcher has started but not let go
var _steal := 0
var _window := 0.17
var _acted := false
var _slide_left := -1.0
var _slide_done := false
var _thumb := -1
var _thumb_from := Vector2.ZERO
var _thumb_at := Vector2.ZERO
var _fingers := {} ## every finger on the screen right now, wherever it is
var _mouse := false ## playing with a real mouse, so the sight follows the pointer
var _swing_off := 0.0 ## how early (-) or late (+) the last swing was, 1 = the edge of the window
var _steer := Vector2.ZERO
var _steer_sent := Vector2.ZERO
var _since_steer := 0.0

var _pad := Control.new()
var _bug := Scorebug.new()
var _deck := Look.stack(12)
var _cards := Look.stack(12, true)
var _load := Look.button("LOAD UP", "stamp", 30, "jar")
var _mound := Look.stack(12, true)
var _bullpen := Look.button("BULLPEN", "paper", 28)
var _throw := Look.button("WIND UP", "mustard", 44)
var _meter := Meter.new()
var _kinds := Look.stack(10, true)
var _kind_buttons: Array[PrintButton] = []
var _spots := GridContainer.new()
var _spot_buttons: Array[PrintButton] = []
var _side_row := Look.stack(10)
var _camera := Look.button("CAMERA", "paper", 30)
var _dugout := Look.button("SPECTATE", "paper", 30)
var _bench := Look.button("BENCH", "paper", 30)
var _bench_card := BenchCard.new()
var _switch := Look.button("SWITCH", "mustard", 44)
var _report := SwingCard.new()
var _swing := Look.button("SWING", "mustard", 56)
var _lean := Look.button("LEAN IN", "stamp", 38, "elbow")
var _steals := Look.stack(12, true)
var _bases := GridContainer.new()
var _go := Look.button("GO", "mustard", 46)
var _back := Look.button("BACK", "paper", 46)
var _slide := Look.button("TAKE-OUT SLIDE", "stamp", 38, "spike")
var _run := Look.stack(12, true)
var _banner := PanelContainer.new()
var _banner_text := Look.label("", 64, Look.INK, Look.slab)
var _hint := Look.label("", 32, Look.PAPER, Look.bold)
var _word := Look.label("", 44, Look.PAPER, Look.slab)
var _ghost := Look.picture("fx/target", Vector2(120, 120))
var _pitch_buttons := {}
var _base_buttons := {}


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	_pad.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_pad.gui_input.connect(_on_pad)
	add_child(_pad)
	_ghost.modulate.a = 0.55
	_ghost.visible = false
	add_child(_ghost)
	frame.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	frame.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(frame)
	var sheet := Control.new()
	sheet.mouse_filter = MOUSE_FILTER_IGNORE
	frame.add_child(sheet)
	_bug.set_anchors_and_offsets_preset(PRESET_CENTER_TOP)
	_bug.position = Vector2(-524, 14)
	_bug.mouse_filter = MOUSE_FILTER_IGNORE
	sheet.add_child(_bug)
	var pause := Look.button("II", "paper", 46)
	pause.tooltip_text = "Pause"
	pause.set_anchors_and_offsets_preset(PRESET_TOP_RIGHT)
	pause.position = Vector2(-116, 10)
	pause.pressed.connect(func() -> void: pause_pressed.emit())
	sheet.add_child(pause)

	for type in Data.PITCHES:
		var b := Look.button(Data.tuning.pitches[type].label, "paper", 30, type)
		b.custom_minimum_size = Vector2(138, 112)
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		b.pressed.connect(func() -> void: _type = type; _refresh())
		_cards.add_child(b)
		_pitch_buttons[type] = b
	_load.custom_minimum_size = Vector2(150, 112)
	_load.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_load.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
	_load.expand_icon = true
	_throw.size_flags_horizontal = SIZE_EXPAND_FILL
	_bullpen.custom_minimum_size = Vector2(150, 112)
	_mound.add_child(_load)
	_mound.add_child(_bullpen)
	_mound.add_child(_throw)
	_bullpen.pressed.connect(func() -> void: ask.emit({"m": "bullpen"}))
	_load.pressed.connect(func() -> void: ask.emit({"m": "load"}))
	_throw.on_down = true
	_throw.pressed.connect(_tap_meter)
	for i in 3:
		var b := Look.button(Data.tuning.batting.swings[i].label, "paper", 28)
		b.custom_minimum_size = Vector2(118, 84)
		b.pressed.connect(func() -> void: _kind = i; _refresh())
		_kinds.add_child(b)
		_kind_buttons.append(b)
	_spots.columns = 3
	for i: int in [6, 7, 8, 5, 0, 3, 4, 1, 2]: # laid out roughly the way they stand
		var b := Look.button(Data.SPOTS[i], "paper", 28)
		b.custom_minimum_size = Vector2(84, 66)
		b.pressed.connect(_choose_fielder.bind(i))
		_spots.add_child(b)
		_spot_buttons.append(b)
		b.set_meta("spot", i)
	_swing.on_down = true
	_swing.custom_minimum_size = Vector2(300, 170)
	_swing.pressed.connect(swing)
	_lean.on_down = true
	_lean.pressed.connect(_do_lean)
	_bases.columns = 2
	_bases.add_theme_constant_override("h_separation", 12)
	_bases.add_theme_constant_override("v_separation", 12)
	for b: Array in [[2, "2ND"], [1, "1ST"], [3, "3RD"], [4, "HOME"]]:
		var button := Look.button(b[1], "paper", 44)
		button.custom_minimum_size = Vector2(172, 112)
		button.on_down = true
		button.pressed.connect(func() -> void: ask.emit({"m": "base", "b": b[0]}))
		_bases.add_child(button)
		_base_buttons[b[0]] = button
	for pair: Array in [[_go, true], [_back, false]]:
		pair[0].custom_minimum_size = Vector2(172, 120)
		pair[0].on_down = true
		pair[0].pressed.connect(func() -> void: ask.emit({"m": "go", "slot": stage.picked_runner, "go": pair[1]}))
		_run.add_child(pair[0])
	_switch.on_down = true
	_switch.custom_minimum_size.y = 96
	_switch.pressed.connect(func() -> void: _choose_fielder(stage.snapshot.get("alt", -1)))
	_slide.on_down = true
	_slide.pressed.connect(_do_slide)
	_deck.alignment = BoxContainer.ALIGNMENT_END
	for c: Control in [_cards, _meter, _mound, _steals, _lean, _kinds, _swing, _slide, _run, _switch, _bases]:
		_deck.add_child(c)
		c.size_flags_horizontal = SIZE_SHRINK_END if c in [_swing, _steals, _kinds] else SIZE_FILL
	_deck.set_anchors_and_offsets_preset(PRESET_BOTTOM_RIGHT)
	_deck.grow_horizontal = GROW_DIRECTION_BEGIN
	_deck.grow_vertical = GROW_DIRECTION_BEGIN
	_deck.offset_right = -18
	_deck.offset_bottom = -16
	_deck.offset_left = -18
	_deck.offset_top = -16
	sheet.add_child(_deck)
	_spots.set_anchors_and_offsets_preset(PRESET_BOTTOM_LEFT)
	_spots.grow_vertical = GROW_DIRECTION_BEGIN
	_spots.offset_left = 18
	_spots.offset_bottom = -66
	_spots.offset_top = -66
	sheet.add_child(_spots)
	_side_row.position = Vector2(18, 128)
	for b: PrintButton in [_camera, _dugout, _bench]:
		b.custom_minimum_size = Vector2(168, 76)
		_side_row.add_child(b)
	_camera.pressed.connect(_next_camera)
	_dugout.pressed.connect(func() -> void: dugout_pressed.emit())
	_bench.pressed.connect(func() -> void:
		ask.emit({"m": "time", "on": true})
		_bench_card.open(game, side))
	_bench_card.closed.connect(func() -> void:
		_bench_card.visible = false
		ask.emit({"m": "time", "on": false}))
	_bench_card.picked.connect(func(slot: int, with: int) -> void:
		_bench_card.visible = false
		ask.emit({"m": "sub", "slot": slot, "with": with}))
	sheet.add_child(_side_row)
	_report.set_anchors_and_offsets_preset(PRESET_BOTTOM_LEFT)
	_report.position = Vector2(20, -366)
	_report.visible = false
	sheet.add_child(_report)
	for dirty: PrintButton in [_load, _lean, _slide]:
		var ribbon := Look.label("DIRTY", 22, Look.PAPER, Look.bold)
		ribbon.position = Vector2(14, 4)
		dirty.add_child(ribbon)

	_banner.add_child(_banner_text)
	_banner.set_anchors_and_offsets_preset(PRESET_CENTER_TOP)
	_banner.grow_horizontal = GROW_DIRECTION_BOTH
	_banner.mouse_filter = MOUSE_FILTER_IGNORE
	_banner.visible = false
	sheet.add_child(_banner)
	_hint.add_theme_color_override("font_outline_color", Look.INK)
	_hint.add_theme_constant_override("outline_size", 12)
	_hint.set_anchors_and_offsets_preset(PRESET_BOTTOM_LEFT)
	_hint.position = Vector2(24, -58)
	sheet.add_child(_hint)
	_word.add_theme_color_override("font_outline_color", Look.INK)
	_word.add_theme_constant_override("outline_size", 14)
	_word.visible = false
	stage.add_child(_word)
	add_child(_bench_card)
	stage.replay_done.connect(_replay_over)
	_refresh()


# ---------------------------------------------------------------- hearing the game

func our_bats() -> bool:
	return not s.is_empty() and side == int(s.half)


## At the plate ourselves, not watching the computer hit.
func batting() -> bool:
	return our_bats() and not s.benched[side]


## Out on the field ourselves, not in the dugout while the computer plays.
func fielding() -> bool:
	return not s.is_empty() and not our_bats() and not s.benched[side]


func _pitch_time() -> bool:
	return s.phase in [MatchState.PITCHING, MatchState.BATTING]


## The angle this player likes for what they are doing now.
func _best_view() -> String:
	if not _pitch_time() or not batting() and not fielding():
		return "wide"
	return Settings.values.bat_view if batting() else Settings.values.pitch_view


func _next_camera() -> void:
	var list: Array[String] = Cam.BATTING if batting() else Cam.PITCHING
	var view: String = list[(list.find(_best_view()) + 1) % list.size()]
	Settings.put("bat_view" if batting() else "pitch_view", view)
	stage.look_from(view)
	show_banner(Data.field.views[view].label)
	_refresh()


func _choose_fielder(spot: int) -> void:
	Sound.play("tick")
	ask.emit({"m": "select", "spot": spot})
	if not Settings.values.hinted:
		Settings.put("hinted", true)


func hear(msg: Dictionary) -> void:
	var was := s
	_winding = _winding and msg.m == "update"
	if msg.m in ["sync", "windup", "pitch", "pause"]:
		_bench_card.visible = false # too late to change anyone now
	if msg.has("s"):
		s = msg.s
		game = MatchState.from_dict(s)
	match msg.m:
		"go", "sync":
			mode = Mode.WAIT
			_reveal = msg.get("reveal", "")
			_steal = 0
			_acted = false
			_slide_left = -1.0
			_slide_done = false
			_steer = Vector2.ZERO
			_ghost.visible = false
			_hint.text = ""
			_meter.stop()
			_aim_shown = false
			_replaying = false
			_bug.visible = true
			stage.hide_ring()
			stage.set_up(s)
			stage.look_from(_best_view())
			if msg.m == "go" and _pitch_time():
				mode = Mode.READY
				if not batting() or not _mouse:
					_aim = Vector2.ZERO
				_aim_shown = fielding()
				_give_hint()
			elif msg.get("live", false):
				mode = Mode.LIVE
		"update":
			_steal = msg.steal
			stage.state = s
			match msg.why:
				"load":
					show_banner("LOADED!", "dirty")
					Sound.play("jar")
				"bullpen":
					stage.set_up(s)
					show_banner("NOW PITCHING: %s" % game.pitcher().name)
				"sub":
					stage.set_up(s)
					for team in 2:
						for slot in 9:
							if s.lineup[team][slot] != was.lineup[team][slot]:
								show_banner("NOW IN: %s" % Data.batter(s, team, slot).name, "good")
					Sound.play("good")
				"bench":
					_drop_thumb()
					stage.hide_marks()
					stage.swing_window = 0.0
					_hint.text = ""
					if mode == Mode.METER: # the computer finishes this pitch
						_meter.stop()
						mode = Mode.WAIT
					_aim_shown = fielding() and mode == Mode.READY
					if mode not in [Mode.LIVE, Mode.FLIGHT]:
						stage.look_from(_best_view())
					if mode == Mode.READY:
						_give_hint()
		"windup":
			_reveal = msg.get("reveal", _reveal)
			stage.wind_up()
			_winding = true
			if mode == Mode.READY:
				mode = Mode.WAIT
		"pitch":
			mode = Mode.FLIGHT
			_acted = false
			_window = msg.window
			_swung = {}
			_swing_off = 9.0
			_lean.set_meta("on", msg.lean and batting())
			stage.pitch(msg.f, int(msg.steal))
		"bat":
			if not batting():
				stage.bat(msg.do)
		"contact":
			mode = Mode.LIVE
			_aim_shown = false
			_show_report()
			stage.contact(msg.hard)
			stage.hide_ring()
			_tapped_tag = -1
			_thumb_from = _thumb_at # a finger already down starts steering from where it is
			if _thumb >= 0 and fielding():
				_show_ghost()
			if msg.perfect:
				show_banner("PERFECT SWING!", "good")
				_hint.text = "PERFECT! Nobody can get them out unless you send someone too far" if batting() else ("A perfect hit. You can only get a runner who goes too far" if fielding() else "")
			else:
				_hint.text = "RUN! GO and BACK steer your runners" if batting() else ("Drag to run. SWITCH takes the player with the arrow. Tap a base to throw" if fielding() else "")
		"live":
			var first := stage.snapshot.is_empty()
			stage.follow(msg)
			_slide_left = msg.slide
			if first or not batting():
				_refresh_live()
			elif _slide.visible != _can_slide():
				_refresh_live()
			return
		"result":
			_result(msg.events)
	_refresh()


func _result(events: Array) -> void:
	mode = Mode.WAIT if stage.snapshot.is_empty() else Mode.DONE
	_hint.text = ""
	_aim_shown = false
	_show_report()
	stage.hide_ring()
	stage.hide_marks()
	stage.flight = {}
	if stage.snapshot.is_empty():
		var kind: String = events[0].e if events else ""
		if kind == "ball" or kind == "strike" and not events[0].swinging:
			Sound.play("pop")
		elif kind == "foul":
			Sound.play("tink")
			stage.burst(stage._ball.position, 0.5)
		if batting() and kind in ["strike", "strikeout"] and absf(_swing_off) < Data.tuning.batting.swings[_kind].window:
			_say("OFF THE BALL", stage.target.position - Vector2(0, 96)) # good timing, wrong place
	var words := Words.banner(events)
	if events.any(func(e: Dictionary) -> bool: return e.e == "takeout" and e.ok):
		words = ["TAKE-OUT!", "dirty"]
	show_banner(words[0], words[1])
	stage.celebrate(events)
	var mine := 0
	for e: Dictionary in events:
		if e.e in ["home_run", "runs", "single", "double", "triple", "walk"]:
			mine = 1 if our_bats() else -1
		elif e.e in ["strikeout", "force", "tag", "catch", "double_play"] and mine == 0:
			mine = -1 if our_bats() else 1
	if mine != 0 and events.any(func(e: Dictionary) -> bool: return e.e in ["runs", "home_run", "double_play", "strikeout", "double", "triple"]):
		Sound.play("cheer" if mine > 0 else "groan")
	if words[1] == "dirty":
		Sound.play("stamp")
		Sound.buzz(40)
	if events.any(func(e: Dictionary) -> bool: return e.e == "home_run"):
		_replay()


## Shows a home run again from down low. The controller waits until everyone has seen or skipped it.
func _replay() -> void:
	if Settings.calm() or not stage.can_replay() or not batting() and not fielding():
		ask.emit({"m": "seen"})
		return
	_replaying = true
	await get_tree().create_timer(1.2, false).timeout
	if _replaying:
		_bug.visible = false
		_hint.text = "REPLAY · Tap to skip"
		stage.show_tags(false)
		stage.tag_runners(false)
		stage.replay()


func _replay_over() -> void:
	if _replaying:
		_replaying = false
		_bug.visible = true
		_hint.text = ""
		ask.emit({"m": "seen"})


func _show_report() -> void:
	if not _swung.is_empty():
		_report.show_swing(_swung)
		_swung = {}


func _give_hint() -> void:
	if batting():
		_hint.text = "Point at the ball. Click when the ring is yellow" if _mouse else "Drag to aim. SWING when the ring is yellow"
	elif not fielding():
		_hint.text = ""
	elif not Settings.values.hinted:
		_hint.text = "Pick a fielder. Drag to aim, then WIND UP"
	else:
		_hint.text = "Drag to aim, then WIND UP. Your aim locks"


func show_banner(text: String, kind := "plain") -> void:
	if text.is_empty():
		return
	_banner_text.text = text
	_banner_text.add_theme_color_override("font_color", Look.PAPER if kind == "dirty" else Look.INK)
	_banner.add_theme_stylebox_override("panel", Look.box({"good": "mustard", "dirty": "stamp"}.get(kind, "paper"), 24, 22))
	_banner.reset_size()
	_banner.visible = true
	_banner.modulate.a = 1.0
	_banner.pivot_offset = _banner.size / 2
	_banner.rotation = -0.025
	_banner.position = Vector2((_banner.get_parent_control().size.x - _banner.size.x) / 2, 136)
	var t := _banner.create_tween()
	if not Settings.calm():
		_banner.scale = Vector2.ONE * 1.5
		t.tween_property(_banner, "scale", Vector2.ONE, 0.13).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	t.tween_interval(0.95)
	t.tween_property(_banner, "modulate:a", 0.0, 0.15)
	t.tween_callback(_banner.hide)


func _say(word: String, at: Vector2) -> void:
	_word.text = word
	_word.reset_size()
	_word.position = at - _word.size / 2
	_word.visible = true
	_word.modulate.a = 1.0
	var t := _word.create_tween()
	t.tween_interval(0.35)
	t.tween_property(_word, "modulate:a", 0.0, 0.2)
	t.tween_callback(_word.hide)


# ---------------------------------------------------------------- which controls are on show

func _refresh() -> void:
	if s.is_empty():
		return
	var notes := []
	if s.loaded > 0:
		notes.append(["LOADED · %d" % s.loaded, "dirty"])
	if s.fired_side >= 0:
		notes.append(["FIRED UP: %s" % Data.clubs[s.clubs[s.fired_side]].abbr, "good"])
	if s.tough[side] > 0:
		notes.append(["TOUGHNESS +%d" % s.tough[side], "good"])
	if _reveal and batting():
		notes.append(["FIRST PITCH: %s" % Data.tuning.pitches[_reveal].label, "good"])
	if batting():
		for i in 4:
			if s.buffs[side][i] > 0:
				notes.append(["%s +%d" % [Rules.DRILLS[i].stat, s.buffs[side][i]], "good"])
		if s.stamina[1 - side] < Data.tuning.stamina.tired:
			notes.append(["TIRED ARM", "good"])
	_bug.show_state(s, notes)
	var throwing := fielding() and mode in [Mode.READY, Mode.METER]
	var set_now := fielding() and mode == Mode.READY
	var hitting: bool = batting() and mode in [Mode.READY, Mode.WAIT, Mode.FLIGHT] and _pitch_time() and not stage.tantrum
	_cards.visible = set_now
	_meter.visible = throwing and mode == Mode.METER
	_throw.visible = throwing
	_throw.text = "WIND UP" if set_now else ("SET POWER" if _meter.step == Meter.Step.POWER else "HIT THE LINE")
	_load.visible = set_now and s.full_scrap
	_load.disabled = s.loaded > 0
	_load.text = "LOADED · %d" % s.loaded if s.loaded > 0 else "LOAD UP"
	_bullpen.visible = set_now
	_bullpen.disabled = not Rules.can_change_pitcher(game)
	_bullpen.text = "%s\nARM %d%%" % ["BULLPEN" if s.pitcher_index[side] < 2 else "LAST ARM", s.stamina[side]]
	_bullpen.paint("mustard" if set_now and s.stamina[side] < Data.tuning.stamina.tired else "paper")
	_mound.visible = throwing
	for type: String in _pitch_buttons:
		_pitch_buttons[type].paint("mustard" if type == _type else "paper")
	_spots.visible = set_now
	for b in _spot_buttons:
		b.paint("mustard" if b.get_meta("spot") == int(s.selected) or s.selected < 0 and b.get_meta("spot") == 5 else "paper")
	_kinds.visible = hitting
	for i in 3:
		_kind_buttons[i].paint("mustard" if i == _kind else "paper")
	_swing.visible = hitting
	_swing.disabled = mode != Mode.FLIGHT or _acted
	_lean.visible = hitting and mode == Mode.FLIGHT and _lean.get_meta("on", false) and not _acted
	_fill_steals(batting() and mode == Mode.READY)
	_camera.visible = mode == Mode.READY and (batting() or fielding())
	_dugout.visible = (fielding() or batting()) and _pitch_time() and mode not in [Mode.WAIT, Mode.DONE] and not practising
	_bench.visible = (_camera.visible or _winding and batting()) and not practising
	_side_row.visible = _camera.visible or _dugout.visible
	stage.target.visible = _aim_shown and fielding()
	stage.target.scale = Vector2.ONE * 0.8 * Cam.half().x / 62.0
	if not hitting:
		stage.hide_marks()
	stage.close_up = hitting
	stage.show_tags(fielding() and _pitch_time() and not stage.tantrum)
	_refresh_live()


func _can_slide() -> bool:
	return batting() and mode == Mode.LIVE and _slide_left > -0.2 and not _slide_done and s.full_scrap


func _refresh_live() -> void:
	var live := mode == Mode.LIVE and not stage.snapshot.is_empty()
	_bases.visible = live and fielding()
	if _bases.visible:
		var glow := int(stage.snapshot.next if stage.snapshot.get("next", 0) > 0 else stage.snapshot.best)
		for b: int in _base_buttons:
			_base_buttons[b].paint("mustard" if b == glow else "paper")
	_switch.visible = _bases.visible and stage.snapshot.get("alt", -1) >= 0
	_slide.visible = live and _can_slide()
	_run.visible = live and batting() and not _slide.visible
	stage.tag_runners(live and batting())


func _fill_steals(on: bool) -> void:
	for c in _steals.get_children():
		c.free()
	_steals.visible = false
	if not on:
		return
	for from: int in [2, 1]:
		if s.bases[from - 1] >= 0 and s.bases[from] < 0:
			var who: String = Data.batter(s, s.half, s.bases[from - 1]).name
			var b := Look.button("STEAL 2ND" if from == 1 else "STEAL 3RD", "mustard" if _steal == from else "paper", 32, "ui/check" if _steal == from else "")
			b.tooltip_text = who
			b.pressed.connect(func() -> void: ask.emit({"m": "steal", "from": from}))
			_steals.add_child(b)
			_steals.visible = true


# ---------------------------------------------------------------- thumbs

## Browsers also report a moving finger as a mouse, which would count every drag twice. So keep track of
## the fingers on the glass and only believe the mouse when there are none.
func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		_mouse = false
		if event.pressed:
			_fingers[event.index] = true
		else:
			_fingers.erase(event.index)


func _on_pad(event: InputEvent) -> void:
	if event is InputEventMouse and (_fingers or event.device == InputEvent.DEVICE_ID_EMULATION):
		return
	if event is InputEventScreenTouch:
		_press(event.index, event.position, event.pressed)
	elif event is InputEventScreenDrag and event.index == _thumb:
		_drag(event.position, event.relative)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		_press(0, event.position, event.pressed)
		if event.pressed:
			swing()
	elif event is InputEventMouseMotion:
		_mouse = true
		if batting() and mode != Mode.LIVE:
			var at: Vector2 = (stage.transform.affine_inverse() * event.position - Cam.zone()) / Cam.half()
			_aim = Vector2.ZERO
			_nudge(at * Vector2(1, -1))
		elif _thumb == 0:
			_drag(event.position, event.relative)


func _press(finger: int, at: Vector2, down: bool) -> void:
	if not down:
		if finger == _thumb:
			# In the middle of a play a quick tap on a name takes that player; a drag still steers.
			if mode == Mode.LIVE and fielding() and _tapped_tag >= 0 and _press_age < 0.35 and at.distance_to(_press_at) < 22.0:
				_choose_fielder(_tapped_tag)
			_drop_thumb()
		return
	if _replaying:
		stage.stop_replay()
		_replay_over()
		return
	if mode == Mode.METER:
		_tap_meter()
		return
	var spot := stage.transform.affine_inverse() * at
	if _bench.visible and batting() and stage.on_deck_at(spot):
		_bench.pressed.emit()
		return
	if mode == Mode.READY and fielding():
		var hit := _tag_at(stage.tags, spot)
		if hit >= 0:
			_choose_fielder(hit)
			return
	elif mode == Mode.LIVE and batting():
		var hit := _tag_at(stage.runner_tags, spot)
		if hit >= 0:
			Sound.play("tick")
			stage.picked_runner = stage.runner_tags[hit].get_meta("slot")
			_refresh_live()
			return
	# The newest finger always takes over, so a lift the phone never told us about cannot freeze the sight.
	_thumb = finger
	_thumb_from = at
	_thumb_at = at
	_steer = Vector2.ZERO
	if mode == Mode.LIVE and fielding():
		_tapped_tag = _tag_at(stage.tags, spot)
		_press_at = at
		_press_age = 0.0
		_show_ghost()


func _show_ghost() -> void:
	_ghost.visible = true
	_ghost.position = _thumb_from - _ghost.size / 2


func _tag_at(tags: Array[Tag], at: Vector2) -> int:
	var best := -1
	var nearest := INF
	for i in tags.size():
		if tags[i].visible and tags[i].touch_area().has_point(at):
			var d := tags[i].touch_area().get_center().distance_to(at)
			if d < nearest:
				best = i
				nearest = d
	return best


func _drag(at: Vector2, moved: Vector2) -> void:
	_thumb_at = at
	if mode == Mode.LIVE:
		if fielding():
			var pull := (at - _thumb_from) / 64.0
			_steer = Vector2(pull.x, -pull.y).limit_length(1.0)
	elif batting() or mode == Mode.READY:
		_nudge(moved * Vector2(1, -1) / Cam.half() / stage.scale * 1.5)


func _nudge(by: Vector2) -> void:
	_aim = (_aim + by * Vector2(Cam.c.toward, 1)).clamp(Vector2(-1.7, -1.6), Vector2(1.7, 1.6))


func _drop_thumb() -> void:
	_thumb = -1
	_tapped_tag = -1
	_ghost.visible = false
	_steer = Vector2.ZERO


## A pause in the middle of the meter puts the pitch back to being unthrown.
func paused_now() -> void:
	_drop_thumb()
	if mode == Mode.METER:
		mode = Mode.READY
		_meter.stop()
		_refresh()


## One button, three taps: start the windup, set the power, hit the line.
func _tap_meter() -> void:
	if mode == Mode.READY and fielding():
		mode = Mode.METER
		_meter.speed = Rules.level(game).meter
		_meter.band = Rules.sweet_band(game)
		_meter.start()
		_drop_thumb()
		ask.emit({"m": "windup", "type": _type})
		Sound.play("tick", 0.8)
		_refresh()
	elif mode == Mode.METER and _meter.step == Meter.Step.POWER:
		_meter.set_power()
		_power_set()
	elif mode == Mode.METER:
		_let_fly()


func _power_set() -> void:
	_meter.band = Rules.sweet_band(game, _meter.power)
	Sound.play("tick", 1.0 + _meter.power * 0.4)
	_refresh()


func _let_fly() -> void:
	mode = Mode.WAIT
	var error := _meter.error()
	var good := absf(error) <= _meter.band
	_say("GOOD" if good else ("TOO SOON" if error < 0 else "TOO LATE"), stage.target.position - Vector2(0, 100))
	Sound.play("good" if good else "off")
	ask.emit({"m": "throw", "type": _type, "x": _aim.x, "y": _aim.y, "e": error, "p": _meter.power})
	_meter.stop()
	_refresh()


func swing() -> void:
	if mode == Mode.FLIGHT and batting() and not _acted:
		_swing_off = (stage.flight_time - stage.flight.time) / _window
		var t: float = _swing_off / Data.tuning.batting.swings[_kind].window
		var off := Vector2(stage.flight.x, stage.flight.y) - _aim
		var d := (off / _reach()).length()
		_swung = {"t": t, "off": off, "reach": _reach(), "met": Rules.quality(absf(t), d), "perfect": Rules.perfect(absf(t), d)}
		_say(SwingCard.word(t, _swung.perfect), Cam.zone_point(_aim.x, _aim.y) - Vector2(0, 90))
		_act({"m": "swing", "t": _swing_off, "x": _aim.x, "y": _aim.y, "kind": _kind})
		stage.bat("swing")


## Half the width and height of the hit area, in strike-zone units.
func _reach() -> Vector2:
	var wide: float = Data.tuning.batting.oval
	return Vector2(wide, 1.0 / wide) * Rules.reach(game, _kind)


func _do_lean() -> void:
	if mode == Mode.FLIGHT and batting() and not _acted:
		_act({"m": "lean", "t": (stage.flight_time - stage.flight.time) / Data.tuning.batting.lean_window})
		stage.bat("lean")


func _act(message: Dictionary) -> void:
	_acted = true
	stage.swing_window = 0.0
	ask.emit(message)
	_refresh()


func _do_slide() -> void:
	if _can_slide():
		_slide_done = true
		var error := -_slide_left / float(Data.tuning.field.slide_window)
		_say("GOOD" if absf(error) <= Data.tuning.field.slide_good else ("TOO SOON" if error < 0 else "TOO LATE"), stage.runner_point(1) - Vector2(0, 80))
		stage.hide_ring()
		ask.emit({"m": "slide", "e": error})
		_refresh_live()


func _unhandled_key_input(event: InputEvent) -> void:
	# On a computer: space or enter works the meter and swings.
	if event.is_action("ui_accept") and event.is_pressed() and not event.is_echo():
		swing() if batting() else _tap_meter()


func _process(delta: float) -> void:
	if s.is_empty():
		return
	stage.target.position = Cam.zone_point(_aim.x, _aim.y)
	_press_age += delta
	if mode == Mode.READY or batting() and mode == Mode.FLIGHT:
		var keys := Input.get_vector("ui_left", "ui_right", "ui_down", "ui_up")
		if keys:
			_nudge(keys * delta * 2.4)
	if batting() and _swing.visible and not _acted:
		stage.show_bat(stage.target.position, _reach(), _kind)
	match mode:
		Mode.METER:
			var setting := _meter.step == Meter.Step.POWER
			if _meter.tick(delta):
				_let_fly()
			elif setting and _meter.step == Meter.Step.ACCURACY:
				_power_set()
		Mode.FLIGHT:
			if batting() and Settings.values.ball_marker:
				stage.show_landing(maxf(0.05, Rules.level(game).marker - Data.tuning.batting.marker_vision * s.buffs[side][2]))
			if batting() and not _acted:
				stage.swing_window = _window * Data.tuning.batting.swings[_kind].window
				if stage.flight_time > stage.flight.time + _window * 1.05:
					_act({"m": "take"})
		Mode.LIVE:
			_since_steer += delta
			if fielding() and _steer != _steer_sent and _since_steer > 0.04:
				_since_steer = 0.0
				_steer_sent = _steer
				ask.emit({"m": "steer", "x": _steer.x, "y": _steer.y})
			if batting() and not stage.snapshot.is_empty():
				stage.tag_runners(true)
				if _can_slide() and _slide_left >= -0.2:
					_slide_left -= delta
					stage.ring_at(stage.runner_point(1), 92.0, clampf(1.0 + _slide_left / 0.65 * 1.4, 0.1, 3.0))
				elif stage.band.visible:
					stage.hide_ring()
					_refresh_live()
