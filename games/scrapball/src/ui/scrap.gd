## S-06: benches clear. A ring closes; tap as it meets the band. First to three good ones.
class_name Scrap extends Control

signal tapped(n: int, error: float)

const PEOPLE := 7

var _side := 1
var _names: Array = []
var _round := 0
var _wait := 1.25 ## seconds before the next ring starts
var _ring_time := 0.0
var _tapped := true
var _over := false
var _clock := 0.0
var _actors: Array[Actor] = []
var _panel := Control.new()
var _band := Look.picture("fx/band", Vector2(210, 210))
var _ring := Look.picture("fx/ring", Vector2(210, 210))
var _word := Look.label("", 48, Look.PAPER, Look.slab)
var _title := Look.label("BENCHES CLEAR!", 84, Look.PAPER, Look.slab)
var _tap := Look.button("TAP!", "mustard", 60)
var _pips: Array = [[], []]
var _shove := [0.0, 0.0]
var _prize := false ## beating the computer is worth a point of Toughness


func _init(clubs: Array, my_side: int, rival: String, against_cpu: bool) -> void:
	_prize = against_cpu
	_side = my_side
	_names = ["YOU", rival]
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	_panel.set_anchors_and_offsets_preset(PRESET_CENTER)
	add_child(_panel)
	var back := Panel.new()
	back.add_theme_stylebox_override("panel", Look.box("stamp", 24))
	back.position = Vector2(-505, -330)
	back.size = Vector2(1010, 650)
	_panel.add_child(back)
	var ground := ColorRect.new()
	ground.color = Color(Look.INK, 0.28)
	ground.position = Vector2(-497, -20)
	ground.size = Vector2(986, 76)
	_panel.add_child(ground)
	_title.position = Vector2(-560, -330)
	_title.size = Vector2(1120, 110)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_panel.add_child(_title)
	var crowd := Node2D.new()
	crowd.y_sort_enabled = true
	crowd.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_panel.add_child(crowd)
	for i in PEOPLE * 2:
		var left := i % 2 == 0
		var a := Actor.new()
		crowd.add_child(a)
		var club: String = clubs[my_side if left else 1 - my_side]
		a.dress(club, Data.clubs[club].lineup[i / 2])
		var deep := i / 2
		a.place(Vector2((-1 if left else 1) * (58 + (deep / 2) * 104 + (deep % 2) * 44), -28 + (deep % 3) * 32), 205 + (deep % 3) * 14)
		a.strike(["shove", "throw", "shove", "cheer", "run1", "cheer", "stand"][deep], 1.0 if left else -1.0)
		_actors.append(a)
	for who in 2:
		var row := Look.stack(6, true)
		row.position = Vector2(-372 if who == 0 else 162, 128)
		var column := Look.stack(4)
		column.position = row.position
		var tag := Look.label(_names[who], 46, Look.PAPER, Look.slab)
		column.add_child(tag)
		for i in 3:
			var pip := Look.picture("ui/pip", Vector2(66, 66))
			row.add_child(pip)
			_pips[who].append(pip)
		column.add_child(row)
		_panel.add_child(column)
	for p: Control in [_band, _ring]:
		p.position = Vector2(-105, 72)
		p.pivot_offset = Vector2(105, 105)
		_panel.add_child(p)
	_ring.visible = false
	_word.position = Vector2(-400, 150)
	_word.size = Vector2(800, 60)
	_word.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_word.add_theme_color_override("font_outline_color", Look.INK)
	_word.add_theme_constant_override("outline_size", 14)
	_panel.add_child(_word)
	_tap.on_down = true
	_tap.set_anchors_and_offsets_preset(PRESET_BOTTOM_RIGHT)
	_tap.custom_minimum_size = Vector2(250, 150)
	_tap.grow_horizontal = GROW_DIRECTION_BEGIN
	_tap.grow_vertical = GROW_DIRECTION_BEGIN
	_tap.offset_right = -18
	_tap.offset_bottom = -16
	_tap.pressed.connect(punch)
	add_child(_tap)


func _ready() -> void:
	Sound.play("bell")
	Sound.play("cheer")
	if not Settings.calm():
		_panel.scale = Vector2.ONE * 1.25
		create_tween().tween_property(_panel, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


## How long this ring takes to reach the band. Each one is a little quicker.
func _length() -> float:
	return Data.tuning.scrap.ring_time - Data.tuning.scrap.ring_faster * _round


func _process(delta: float) -> void:
	_clock += delta
	if not Settings.calm():
		for i in _actors.size():
			var a := _actors[i]
			var who := i % 2
			a.rotation = sin(_clock * 9.0 + i * 1.7) * 0.05
			a.rig.position.x = sin(_clock * 13.0 + i) * 3.0 + _shove[who] * 34.0
	for who in 2:
		_shove[who] = maxf(0.0, _shove[who] - delta * 4.0)
	if _over:
		return
	if _wait > 0.0:
		_wait -= delta
		if _wait <= 0.0:
			_ring_time = 0.0
			_tapped = false
			_ring.visible = true
			_word.text = ""
		return
	if not _tapped:
		_ring_time += delta
		_ring.scale = Vector2.ONE * maxf(0.12, 1.0 + (_length() - _ring_time) / _length() * 1.1) * 100.0 / 116.0
		if _ring_time > _length() * 1.45:
			_send(3.0)


func punch() -> void:
	if not _tapped and not _over and _wait <= 0.0:
		_send((_ring_time - _length()) / float(Data.tuning.scrap.good))


func _send(error: float) -> void:
	_tapped = true
	_ring.visible = false
	_word.text = "GOOD" if absf(error) <= 1.0 else ("TOO SOON" if error < 0 else "TOO LATE")
	tapped.emit(_round, clampf(error, -3.0, 3.0))


## Both sides have tapped: show who landed what.
func show_hits(msg: Dictionary) -> void:
	var rows := [msg.away, msg.home]
	for who in 2:
		var good := 0
		for e: float in rows[_side if who == 0 else 1 - _side]:
			if absf(e) <= 1.0 and good < 3:
				_pips[who][good].texture = Look.art("ui/pip_you" if who == 0 else "ui/pip_them")
				good += 1
		if absf(rows[_side if who == 0 else 1 - _side][-1]) <= 1.0:
			_shove[who] = 1.0
			Sound.play("punch" if who == 0 else "ouch")
			Sound.buzz(30)
	_round = msg.n
	_wait = 0.75
	_tapped = true
	_ring.visible = false
	if msg.winner >= 0:
		_over = true
		_band.visible = false
		_tap.visible = false
		_word.position.y = 62
		_word.add_theme_font_size_override("font_size", 40)
		_word.text = "TOUGHNESS +1: HIT & THROW" if _prize and msg.winner == _side else ""
		_title.text = "YOU'RE FIRED UP!" if msg.winner == _side else "%s FIRED UP!" % _names[1]
		Sound.play("win" if msg.winner == _side else "lose")
