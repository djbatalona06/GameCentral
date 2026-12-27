## S-05: watch the catcher's signs, then tap them back in order.
class_name SignLift extends CenterContainer

signal done(ok: bool)

var _signs: Array = []
var _at := -1
var _clock := 0.0
var _playing := false
var _answering := false
var _finished := false
var _title := Look.label("SIGN LIFT", 54, Look.INK, Look.slab)
var _line := Look.label("Read the signs. Name the first pitch.", 34)
var _window := Look.picture("icon/sign0", Vector2(230, 230))
var _pips := Look.stack(10, true)
var _pads := Look.stack(14, true)
var _start := Look.button("READ THE SIGNS", "mustard", 46)
var _skip := Look.button("SKIP", "paper", 40)


## mine = false shows the waiting card on the phone that is not batting.
func _init(signs: Array, mine: bool) -> void:
	_signs = signs
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	var card := Look.card()
	add_child(card)
	var page := Look.stack(16)
	page.custom_minimum_size.x = 780
	card.add_child(page)
	page.add_child(_title)
	page.add_child(_line)
	if not mine:
		_line.text = "The other dugout is trying to read your catcher's signs…"
		page.add_child(Look.picture("icon/sign3", Vector2(200, 200)))
		set_process(false)
		return
	_window.visible = false
	page.add_child(_window)
	for i in signs.size():
		_pips.add_child(Look.picture("ui/pip", Vector2(52, 52)))
	_pips.alignment = BoxContainer.ALIGNMENT_CENTER
	page.add_child(_pips)
	for i in 4:
		var b := Look.button("", "paper", 30, "sign%d" % i)
		b.add_theme_constant_override("icon_max_width", 130)
		b.custom_minimum_size = Vector2(182, 170)
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.expand_icon = true
		b.on_down = true
		b.tooltip_text = ["One finger", "Two fingers", "Fist", "Open hand"][i]
		b.pressed.connect(_answer.bind(i))
		_pads.add_child(b)
	_pads.visible = false
	page.add_child(_pads)
	var foot := Look.stack(16, true)
	_skip.custom_minimum_size.x = 180
	_skip.pressed.connect(_finish.bind(false, ""))
	foot.add_child(_skip)
	foot.add_child(Look.space())
	_start.custom_minimum_size.x = 380
	_start.pressed.connect(_begin)
	foot.add_child(_start)
	page.add_child(foot)


func _begin() -> void:
	_start.visible = false
	_window.visible = true
	_line.text = "Watch closely…"
	_playing = true
	_clock = 0.0
	_at = -1


func _process(delta: float) -> void:
	_clock += delta
	if _playing:
		var show_for: float = Data.tuning.sign_lift.show
		var now := floori((_clock - 0.35) / (show_for + 0.18))
		var within := fmod(maxf(0.0, _clock - 0.35), show_for + 0.18) < show_for
		if now >= _signs.size():
			_playing = false
			_answering = true
			_clock = 0.0
			_at = 0
			_window.visible = false
			_pads.visible = true
			_line.text = "Now tap them back in order."
			_paint(-1)
		elif now >= 0:
			if now != _at:
				_at = now
				_window.texture = Look.art("icon/sign%d" % _signs[now])
				Sound.play("sign%d" % _signs[now])
				_paint(now)
			_window.modulate.a = 1.0 if within else 0.0
		else:
			_window.modulate.a = 0.0
	elif _answering and _clock > Data.tuning.sign_lift.answer_seconds:
		_finish(false, "NO READ")


func _paint(now: int) -> void:
	for i in _pips.get_child_count():
		(_pips.get_child(i) as TextureRect).texture = Look.art("ui/pip_you" if (_answering and i < _at) or i == now else "ui/pip")


func _answer(i: int) -> void:
	if not _answering:
		return
	if i != _signs[_at]:
		_finish(false, "NO READ")
		return
	Sound.play("sign%d" % i)
	_at += 1
	_paint(-1)
	if _at == _signs.size():
		_finish(true, "GOT IT!")


func _finish(ok: bool, word: String) -> void:
	if _finished:
		return
	_finished = true
	_answering = false
	_playing = false
	if word:
		_title.text = word
		_line.text = "You'll know the first pitch." if ok else "Back to batting."
		_title.add_theme_color_override("font_color", Look.STAMP if ok else Look.INK)
		Sound.play("rally" if ok else "off")
		await get_tree().create_timer(0.9, false).timeout
	done.emit(ok)
