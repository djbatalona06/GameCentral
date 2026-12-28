## The match as one player sees and touches it. Hears the controller's messages (from this phone or the
## linked one), shows them on the Stage, and sends back what the thumbs did.
class_name MatchView extends Control

signal ask(message: Dictionary)
signal pause_pressed

enum Mode { WAIT, READY, HOLDING, FLIGHT, LIVE, DONE }

var stage: Stage
var side := 1 ## 0 away, 1 home
var rival := "CPU"
var s := {}
var mode := Mode.WAIT
var frame := MarginContainer.new() ## keeps controls out from under notches

var _aim := Vector2.ZERO
var _type := "heat"
var _held_for := 0.0
var _reveal := ""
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
var _throw := Look.button("HOLD TO\nTHROW", "mustard", 40)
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
	_mound.add_child(_load)
	_mound.add_child(_throw)
	_load.pressed.connect(func() -> void: ask.emit({"m": "load"}))
	_throw.on_down = true
	_throw.button_down.connect(_start_throw)
	_throw.button_up.connect(_finish_throw)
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
	_slide.on_down = true
	_slide.pressed.connect(_do_slide)
	_deck.alignment = BoxContainer.ALIGNMENT_END
	for c: Control in [_cards, _mound, _steals, _lean, _swing, _slide, _run, _bases]:
		_deck.add_child(c)
		c.size_flags_horizontal = SIZE_SHRINK_END if c in [_swing, _steals] else SIZE_FILL
	_deck.set_anchors_and_offsets_preset(PRESET_BOTTOM_RIGHT)
	_deck.grow_horizontal = GROW_DIRECTION_BEGIN
	_deck.grow_vertical = GROW_DIRECTION_BEGIN
	_deck.offset_right = -18
	_deck.offset_bottom = -16
	_deck.offset_left = -18
	_deck.offset_top = -16
	sheet.add_child(_deck)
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
	_refresh()


# ---------------------------------------------------------------- hearing the game

func batting() -> bool:
	return not s.is_empty() and side == int(s.half)


func hear(msg: Dictionary) -> void:
	if msg.has("s"):
		s = msg.s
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
			stage.hide_ring()
			stage.set_up(s)
			if msg.m == "go" and s.phase in [MatchState.PITCHING, MatchState.BATTING]:
				mode = Mode.READY
				if not batting() or not _mouse:
					_aim = Vector2.ZERO
				_give_hint()
			elif msg.get("live", false):
				mode = Mode.LIVE
		"update":
			_steal = msg.steal
			if msg.why == "load":
				show_banner("LOADED!", "dirty")
				Sound.play("jar")
		"windup":
			_reveal = msg.get("reveal", _reveal)
			stage.wind_up()
			if mode == Mode.READY:
				mode = Mode.WAIT
		"pitch":
			mode = Mode.FLIGHT
			_acted = false
			_window = msg.window
			stage.swing_window = _window if batting() else 0.0
			_lean.set_meta("on", msg.lean and batting())
			stage.pitch(msg.f, int(msg.steal))
		"bat":
			if not batting():
				stage.bat(msg.do)
		"contact":
			mode = Mode.LIVE
			stage.contact(msg.hard)
			stage.hide_ring()
			_thumb_from = _thumb_at # a finger already down starts steering from where it is
			if _thumb >= 0 and not batting():
				_show_ghost()
			_hint.text = "RUN! GO and BACK steer your runners" if batting() else "Drag to run. Tap a base any time to throw there"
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
	stage.hide_ring()
	stage.flight = {}
	if stage.snapshot.is_empty():
		var kind: String = events[0].e if events else ""
		if kind == "ball" or kind == "strike" and not events[0].swinging:
			Sound.play("pop")
		elif kind == "foul":
			Sound.play("tink")
			stage.burst(stage._ball.position, 0.5)
		if batting() and _acted and absf(_swing_off) < 9.0 and kind in ["strike", "strikeout", "foul"]:
			var early := "TOO EARLY" if _swing_off < 0 else "TOO LATE"
			_say(early if kind == "foul" or absf(_swing_off) >= 1.0 else "OFF THE BALL", stage.target.position - Vector2(0, 96))
	var words := Words.banner(events)
	if events.any(func(e: Dictionary) -> bool: return e.e == "takeout" and e.ok):
		words = ["TAKE-OUT!", "dirty"]
	show_banner(words[0], words[1])
	stage.celebrate(events)
	var mine := 0
	for e: Dictionary in events:
		if e.e in ["home_run", "runs", "single", "double", "triple", "walk"]:
			mine = 1 if batting() else -1
		elif e.e in ["strikeout", "force", "tag", "catch", "double_play"] and mine == 0:
			mine = -1 if batting() else 1
	if mine != 0 and events.any(func(e: Dictionary) -> bool: return e.e in ["runs", "home_run", "double_play", "strikeout", "double", "triple"]):
		Sound.play("cheer" if mine > 0 else "groan")
	if words[1] == "dirty":
		Sound.play("stamp")
		Sound.buzz(40)


func _give_hint() -> void:
	if batting():
		_hint.text = "Point at the ball. Click when the ring is yellow" if _mouse else "Drag to the ball. SWING when the ring is yellow"
	elif not Settings.values.hinted:
		_hint.text = "Tap a name to take that fielder. Drag to aim"
	else:
		_hint.text = "Drag to aim. Let go when the ring meets the band"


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
	_bug.show_state(s, notes)
	var throwing: bool = not batting() and mode in [Mode.READY, Mode.HOLDING]
	var hitting: bool = batting() and mode in [Mode.READY, Mode.WAIT, Mode.FLIGHT] and s.phase in [MatchState.PITCHING, MatchState.BATTING]
	_cards.visible = throwing
	_throw.visible = throwing
	_load.visible = throwing and s.full_scrap
	_load.disabled = s.loaded > 0
	_load.text = "LOADED · %d" % s.loaded if s.loaded > 0 else "LOAD UP"
	_mound.visible = throwing
	for type: String in _pitch_buttons:
		_pitch_buttons[type].paint("mustard" if type == _type else "paper")
	_swing.visible = hitting
	_swing.disabled = mode != Mode.FLIGHT or _acted
	_lean.visible = hitting and mode == Mode.FLIGHT and _lean.get_meta("on", false) and not _acted
	_fill_steals(batting() and mode == Mode.READY)
	stage.target.visible = throwing or hitting
	stage.target.region_rect = Look.region("fx/target" if throwing else "fx/reticle")
	# The sight is exactly as big as the bat's reach: ball inside it, good timing, contact.
	stage.target.scale = Vector2.ONE * 0.8 if throwing or not hitting else Rules.reach(MatchState.from_dict(s)) * Stage.ZONE_HALF / 60.0
	stage.close_up = hitting
	stage.show_tags(not batting() and s.phase in [MatchState.PITCHING, MatchState.BATTING])
	_refresh_live()


func _can_slide() -> bool:
	return batting() and mode == Mode.LIVE and _slide_left > -0.2 and not _slide_done and s.full_scrap


func _refresh_live() -> void:
	var live := mode == Mode.LIVE and not stage.snapshot.is_empty()
	_bases.visible = live and not batting()
	if _bases.visible:
		var glow := int(stage.snapshot.next if stage.snapshot.get("next", 0) > 0 else stage.snapshot.best)
		for b: int in _base_buttons:
			_base_buttons[b].paint("mustard" if b == glow else "paper")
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
			var who: String = Data.batter(s.clubs[s.half], s.bases[from - 1]).name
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
			var at: Vector2 = (stage.transform.affine_inverse() * event.position - Stage.ZONE) / Stage.ZONE_HALF
			_aim = Vector2.ZERO
			_nudge(at * Vector2(1, -1))
		elif _thumb == 0:
			_drag(event.position, event.relative)


func _press(finger: int, at: Vector2, down: bool) -> void:
	if not down:
		if finger == _thumb:
			_drop_thumb()
		return
	var spot := stage.transform.affine_inverse() * at
	if mode == Mode.READY and not batting():
		var hit := _tag_at(stage.tags, spot)
		if hit > 0:
			Sound.play("tick")
			ask.emit({"m": "select", "spot": hit})
			if not Settings.values.hinted:
				Settings.put("hinted", true)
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
	if mode == Mode.LIVE and not batting():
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
		if not batting():
			var pull := (at - _thumb_from) / 64.0
			_steer = Vector2(pull.x, -pull.y).limit_length(1.0)
	else:
		_nudge(moved * Vector2(1, -1) / Stage.ZONE_HALF / stage.scale * 1.5)


func _nudge(by: Vector2) -> void:
	_aim = (_aim + by).clamp(Vector2(-1.7, -1.6), Vector2(1.7, 1.6))


func _drop_thumb() -> void:
	_thumb = -1
	_ghost.visible = false
	_steer = Vector2.ZERO


## A pause swallows the finger being lifted, so a held pitch goes back to being unthrown.
func paused_now() -> void:
	_drop_thumb()
	if mode == Mode.HOLDING:
		mode = Mode.READY
		stage.hide_ring()


func _start_throw() -> void:
	if mode == Mode.READY and not batting():
		mode = Mode.HOLDING
		_held_for = 0.0
		ask.emit({"m": "windup", "type": _type})
		Sound.play("tick", 0.8)


func _finish_throw() -> void:
	if mode != Mode.HOLDING:
		return
	mode = Mode.WAIT
	var error := throw_error()
	var good: bool = absf(error) <= Data.tuning.pitching.sweet_band * (Data.tuning.pitching.loaded_band if s.loaded > 0 else 1.0)
	stage.hide_ring()
	_say("GOOD" if good else ("TOO SOON" if error < 0 else "TOO LATE"), Stage.zone_point(_aim.x, _aim.y) - Vector2(0, 100))
	Sound.play("good" if good else "off")
	ask.emit({"m": "throw", "type": _type, "x": _aim.x, "y": _aim.y, "e": error})
	_refresh()


## -1 far too soon, 0 perfect, 1 far too late.
func throw_error() -> float:
	var perfect: float = Data.tuning.pitching.ring_time
	return clampf((_held_for - perfect) / (perfect * 0.6), -1.0, 1.0)


func swing() -> void:
	if mode == Mode.FLIGHT and batting() and not _acted:
		_swing_off = (stage.flight_time - stage.flight.time) / _window
		_act({"m": "swing", "t": _swing_off, "x": _aim.x, "y": _aim.y})
		stage.bat("swing")


func _do_lean() -> void:
	if mode == Mode.FLIGHT and batting() and not _acted:
		_swing_off = 9.0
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
	# On a computer: space or enter throws and swings.
	if event.is_action("ui_accept") and not event.is_echo():
		if event.is_pressed():
			swing() if batting() else _start_throw()
		else:
			_finish_throw()


func _process(delta: float) -> void:
	if s.is_empty():
		return
	stage.target.position = Stage.zone_point(_aim.x, _aim.y)
	if mode in [Mode.READY, Mode.HOLDING, Mode.FLIGHT]:
		var keys := Input.get_vector("ui_left", "ui_right", "ui_down", "ui_up")
		if keys:
			_nudge(keys * delta * 2.4)
	match mode:
		Mode.HOLDING:
			_held_for += delta
			var perfect: float = Data.tuning.pitching.ring_time
			stage.ring_at(stage.target.position, 78.0, maxf(0.1, 1.0 + (perfect - _held_for) / perfect * 1.2))
			if _held_for >= perfect * 1.6:
				_finish_throw()
		Mode.FLIGHT:
			if batting() and not _acted and stage.flight_time > stage.flight.time + _window * 1.05:
				_swing_off = 9.0
				_act({"m": "take"})
		Mode.LIVE:
			_since_steer += delta
			if not batting() and _steer != _steer_sent and _since_steer > 0.04:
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
