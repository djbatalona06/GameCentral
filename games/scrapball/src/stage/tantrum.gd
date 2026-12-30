## Ten ways to take strike three badly. Rules picks which one, so two linked phones see the same.
## A tantrum is a list of beats: [when, what to do]. With reduce motion on, it jumps to the last picture.
class_name Tantrum extends Node2D

const NAMES: Array[String] = ["SNAPS IT OVER THE KNEE", "BEATS THE PLATE WITH IT", "WHAT GOES UP...", "PUNCHES THE COOLER", "BOOTS THE BAT RACK",
	"KICKS THE BUCKET", "STOMPS THE HELMET", "HAS A MELTDOWN", "TELLS THE UMP", "KICKS DIRT AT THE UMP"]
const FLOOR := 640.0

var indoors := false ## in the dugout, a picture of its own

var _hero := Actor.new()
var _ump := Actor.new()
var _side := 1.0 ## the way the hitter faces
var _home := Vector2.ZERO
var _beats: Array = []
var _clock := 0.0
var _still := Settings.calm()


## at, height and facing: where the hitter already is, so nobody jumps.
func _init(which: int, club: String, who: Dictionary, at: Vector2, height: float, facing: float) -> void:
	indoors = which in [3, 4, 5]
	_home = at
	_side = facing
	if indoors:
		_home = Vector2(300, FLOOR)
		_side = 1.0
		for i in 2:
			var dog := Dog.new(["bowey", "dolly"][i])
			dog.dress(club)
			dog.place(Vector2(96 + i * 118, 566), 150)
			add_child(dog)
	else:
		_ump.dress(club, {"name": "UMP"})
		_ump.paint(Color("38424d"))
		_ump.place(Vector2(640 + _side * 92, at.y - 6), height * 0.96)
		_ump.strike("stand", -_side)
		add_child(_ump)
	add_child(_hero)
	_hero.dress(club, who)
	_hero.place(_home, 330.0 if indoors else height)
	_hero.strike("run0" if indoors else "follow", _side)
	[_knee, _plate, _sky, _cooler, _rack, _bucket, _helmet, _meltdown, _argue, _dirt][which].call()
	_beats.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	if _still:
		while _beats:
			_beats.pop_front()[1].call()


func _process(delta: float) -> void:
	_clock += delta
	while _beats and _beats[0][0] <= _clock:
		_beats.pop_front()[1].call()


# ---------------------------------------------------------------- the ten

func _knee() -> void:
	_pose(0.45, "rage_lift")
	var whole := _prop("fx/bat", Vector2(30 * _side, -125), 1.0, _hero)
	whole.scale.x = _side
	whole.offset.x = -20
	whole.visible = false
	_at(0.95, func() -> void: _hero.strike("rage_knee"); whole.visible = true)
	_at(1.25, func() -> void: whole.visible = false; _snap(_hand(12, 50)); _hero.strike("rage_yell"))
	_stamp_feet(1.8, 3)
	_pose(2.8, "rage_sulk")


func _plate() -> void:
	for i in 3:
		_pose(0.4 + i * 0.5, "rage_lift")
		_pose(0.62 + i * 0.5, "rage_slam")
		_at(0.66 + i * 0.5, func() -> void: _sound("thump"); _poof("fx/dust", _hand(60, 4), 0.5))
	_at(1.72, func() -> void: _snap(_hand(60, 8)); _hero.strike("rage_yell"))
	_stamp_feet(2.2, 2)
	_pose(2.9, "rage_sulk")


func _sky() -> void:
	var b := _prop("fx/bat", _hand(0, 100), _hero.scale.x)
	b.visible = false
	_pose(0.4, "rage_lift")
	_at(0.75, func() -> void:
		_hero.strike("cheer")
		_sound("whoosh")
		b.visible = true
		_fling(b, _hand(4, 92), 520.0, 1.35, 21.0))
	_pose(1.5, "rage_sulk")
	_at(2.1, func() -> void:
		_sound("crack")
		_poof("fx/burst", _hand(2, 92), 1.0)
		_fling(b, _home + Vector2(-_side * 120, 6), 40.0, 0.4, 9.0)
		_hero.hat_off()
		_hero.strike("rage_down0"))
	_at(2.2, func() -> void: _sound("thump"); _poof("fx/dust", _home, 0.8))


func _cooler() -> void:
	var cooler := _stand("prop/cooler", 850)
	_charge(700)
	for i in 4:
		_pose(1.15 + i * 0.3, "punch")
		_pose(1.3 + i * 0.3, "rage_yell")
		_at(1.18 + i * 0.3, func() -> void: _sound("punch"); _wobble(cooler); _splash(cooler.position + Vector2(-20, -190), 3))
	_pose(2.4, "rage_kick")
	_at(2.48, func() -> void: _sound("punch"); _topple(cooler); _splash(cooler.position + Vector2(90, -60), 14))
	_stamp_feet(2.8, 2)


func _rack() -> void:
	var rack := _stand("prop/rack", 880)
	_charge(700)
	for i in 2:
		_pose(1.15 + i * 0.55, "rage_kick")
		_at(1.22 + i * 0.55, func() -> void: _sound("thump"); _wobble(rack))
		_pose(1.42 + i * 0.55, "rage_yell")
	_pose(2.2, "rage_kick")
	_at(2.28, func() -> void:
		_sound("crack")
		_topple(rack)
		for i in 6:
			_fling(_prop("fx/bat", rack.position + Vector2(-60 + i * 22, -150), 1.3), Vector2(560 + i * 122, FLOOR + 14 + (i % 3) * 22), 150.0 + i * 24, 0.55 + i * 0.05, 9.0 + i))
	_pose(2.9, "rage_sulk")


func _bucket() -> void:
	var bucket := _stand("prop/bucket", 840)
	_charge(715)
	_pose(1.2, "rage_kick")
	_at(1.27, func() -> void:
		_sound("punch")
		_fling(bucket, Vector2(1190, FLOOR), 300.0, 0.8, 14.0)
		for i in 12:
			_fling(_prop("fx/ball", bucket.position - Vector2(0, 70), 0.62), Vector2(420 + i * 72, FLOOR - 4 + (i % 4) * 14), 120.0 + (i * 53) % 230, 0.6 + (i % 5) * 0.1, 8.0))
	_pose(1.7, "rage_yell")
	_at(2.1, func() -> void: _hero.strike("slide"); _sound("skid"); _go(_hero, _home + Vector2(500, 0), 0.4)) # slips on one
	_at(2.5, func() -> void: _sound("ouch"); _poof("fx/dust", _hero.position, 0.9); _hero.hat_off(); _hero.strike("rage_down0"))


func _helmet() -> void:
	var hat := _prop("fx/hat", _hand(8, 80), _hero.scale.x)
	hat.material = Actor.vest()
	hat.self_modulate = Look.colour(_hero.club)
	hat.visible = false
	var spot := _home + Vector2(26 * _side * _hero.scale.x * 2.5, 4)
	_at(0.5, func() -> void: _hero.hat_off(); _hero.strike("rage_lift"))
	_at(0.75, func() -> void: _hero.strike("rage_yell"); hat.visible = true; _sound("thump"); _fling(hat, spot, 26.0, 0.25, 6.0))
	_at(1.1, func() -> void: _go(_hero, spot, 0.15))
	for i in 5:
		_pose(1.2 + i * 0.3, "rage_stomp")
		_at(1.35 + i * 0.3, func() -> void:
			_hero.strike("rage_sulk")
			_sound("thump")
			hat.rotation = 0.0
			hat.scale.y = _hero.scale.x * (0.8 - i * 0.12)
			_poof("fx/dust", spot, 0.5))


func _meltdown() -> void:
	_at(0.5, func() -> void: _hero.hat_off(); _hero.strike("rage_down0"); _sound("thump"); _poof("fx/dust", _home, 0.9))
	for i in 9:
		_at(0.8 + i * 0.26, func() -> void:
			_hero.strike("rage_down%d" % ((i + 1) % 2))
			_poof("fx/dust", _home + Vector2(80 * _side * _hero.scale.x, 0), 0.4)
			if i % 3 == 0:
				_sound("thump"))
	_shout(1.0, _hero)
	_shout(2.1, _hero)


func _argue() -> void:
	_at(0.4, func() -> void: _go(_hero, _home + Vector2(_side * 100, 0), 0.4))
	for i in 5:
		_pose(0.8 + i * 0.36, "rage_yell" if i % 2 else "rage_point")
	_shout(0.9, _hero)
	_shout(1.7, _hero)
	_at(1.3, func() -> void: _ump.strike("rage_sulk"))
	_tossed(2.5)


func _dirt() -> void:
	for i in 3:
		_pose(0.55 + i * 0.55, "rage_kick")
		_at(0.62 + i * 0.55, func() -> void:
			_sound("skid")
			for n in 4:
				_poof("fx/dust", _hand(50 + n * 14, 12 + n * 12), 0.6)
			_ump.strike("rage_stomp"))
		_pose(0.85 + i * 0.55, "rage_yell")
	_shout(1.4, _hero)
	_tossed(2.4)


# ---------------------------------------------------------------- what they are made of

func _at(when: float, what: Callable) -> void:
	_beats.append([when, what])


func _pose(when: float, pose: String) -> void:
	_at(when, func() -> void: _hero.strike(pose))


func _stamp_feet(from: float, times: int) -> void:
	for i in times:
		_pose(from + i * 0.3, "rage_stomp")
		_at(from + 0.15 + i * 0.3, func() -> void: _hero.strike("rage_sulk"); _sound("thump"); _poof("fx/dust", _hero.position, 0.45))


## Into the dugout at a run, pulling up at x.
func _charge(x: float) -> void:
	for i in 10:
		_at(0.3 + i * 0.075, func() -> void: _hero.strike("run%d" % (i % 8)))
	_at(0.3, func() -> void: _go(_hero, Vector2(x, FLOOR), 0.75))


func _tossed(when: float) -> void:
	_at(when, func() -> void:
		_ump.strike("eject")
		_sound("stamp")
		_hero.hat_off()
		_hero.strike("rage_stomp"))


func _shout(when: float, who: Actor) -> void:
	_at(when, func() -> void:
		var b := _prop("fx/bubble", who.position + Vector2(70, -290) * who.scale, 0.0 if not _still else 0.8)
		_sound("off")
		if not _still:
			var t := b.create_tween()
			t.tween_property(b, "scale", Vector2.ONE * 0.8, 0.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
			t.tween_interval(0.55)
			t.tween_callback(b.hide))


## x and up are in the drawing units of people.js, from the hitter's feet.
func _hand(x: float, up: float) -> Vector2:
	return _hero.position + Vector2(x * _side, -up) * 2.5 * _hero.scale


func _prop(frame: String, at: Vector2, size: float, parent: Node = self) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = Look.sheet
	s.region_enabled = true
	s.region_rect = Look.region(frame)
	s.position = at
	s.scale = Vector2.ONE * size
	parent.add_child(s)
	return s


## Something standing on the dugout floor. It turns about its foot.
func _stand(frame: String, x: float) -> Sprite2D:
	var s := _prop(frame, Vector2(x, FLOOR + 4), 1.35)
	s.offset.y = -s.region_rect.size.y / 2 + 8
	return s


func _snap(at: Vector2) -> void:
	var size := _hero.scale.x
	_sound("crack")
	_poof("fx/burst", at, 0.8)
	for i in 2:
		_fling(_prop("fx/bat%d" % i, at, size), at + Vector2((230 if i else -190) * _side * size, 110 * size + _home.y - at.y - 90 * size), 170.0 * size, 0.7, 13.0)
	for i in 7:
		_fling(_prop("fx/splinter", at, size), Vector2(at.x + (i - 3) * 52 * size, _home.y + (i % 3) * 9), (90.0 + i * 22) * size, 0.45 + i * 0.05, 11.0)


func _splash(at: Vector2, n: int) -> void:
	for i in n:
		_fling(_prop("fx/drop", at, 0.9), at + Vector2((i - n / 2.0) * 34 + 20, FLOOR - at.y + (i % 3) * 14), 70.0 + (i * 37) % 90, 0.4 + (i % 4) * 0.06, 0.0)


func _wobble(s: Sprite2D) -> void:
	if not _still:
		var t := s.create_tween()
		for turn: float in [0.16, -0.1, 0.05, 0.0]:
			t.tween_property(s, "rotation", turn, 0.06)


func _topple(s: Sprite2D) -> void:
	if _still:
		s.rotation = PI / 2
	else:
		s.create_tween().tween_property(s, "rotation", PI / 2, 0.4).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)


## Through the air and down where it lands. Drops soak in, everything else stays.
func _fling(s: Sprite2D, to: Vector2, up: float, seconds: float, spin: float) -> void:
	if _still:
		s.position = to
		s.rotation = 0.2 * spin
		return
	var from := s.position
	var t := s.create_tween()
	t.tween_method(func(k: float) -> void:
		s.position = from.lerp(to, k) - Vector2(0, up * 4.0 * k * (1.0 - k))
		s.rotation = spin * k * signf(to.x - from.x + 0.01), 0.0, 1.0, seconds)
	if spin == 0.0:
		t.tween_property(s, "modulate:a", 0.0, 0.3)


func _go(who: Actor, to: Vector2, seconds: float) -> void:
	if _still:
		who.position = to
	else:
		who.create_tween().tween_property(who, "position", to, seconds).set_trans(Tween.TRANS_SINE)


func _poof(frame: String, at: Vector2, size: float) -> void:
	if _still:
		return
	var s := _prop(frame, at, size * 0.3)
	var t := s.create_tween().set_parallel()
	t.tween_property(s, "scale", Vector2.ONE * size, 0.3).set_ease(Tween.EASE_OUT)
	t.tween_property(s, "modulate:a", 0.0, 0.4)
	t.chain().tween_callback(s.queue_free)


func _sound(what: String) -> void:
	if not _still:
		Sound.play(what)


## The dugout itself: planks, a rail, the bench the dogs sit on, and a concrete floor.
func _draw() -> void:
	if not indoors:
		return
	draw_rect(Rect2(-400, -300, 2100, 1300), Color("6f5238"))
	for x in range(-400, 1700, 92):
		draw_line(Vector2(x, -300), Vector2(x, 600), Color(Look.INK, 0.35), 4)
	draw_rect(Rect2(-400, -300, 2100, 356), Color("2f4a3a"))
	draw_rect(Rect2(-400, 52, 2100, 8), Look.INK)
	draw_rect(Rect2(-400, 576, 2100, 500), Color("a9a08c"))
	draw_rect(Rect2(-400, 572, 2100, 7), Look.INK)
	for r: Array in [[Rect2(20, 548, 420, 24), "8a6b47"], [Rect2(50, 572, 24, 48), "5b4630"], [Rect2(386, 572, 24, 48), "5b4630"]]:
		draw_rect(r[0].grow(4), Look.INK)
		draw_rect(r[0], Color(r[1]))
