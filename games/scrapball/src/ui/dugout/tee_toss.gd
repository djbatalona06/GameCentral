## POWER. A teammate drops balls past the batter. Tap as each one falls through the painted band.
class_name TeeToss extends DugoutGame

const FALLS: Array[float] = [1.15, 0.95, 1.05, 0.8, 0.7] ## seconds from hand to floor
const BAND := 248.0
const CLOSE := 0.075 ## how many seconds early or late still counts

var _toss := 0
var _t := -0.9
var _swung := false
var _hit_at := -1.0
var _batter: Actor


func _init(club: String) -> void:
	super()
	how = "Tap as the ball drops through the band"
	_batter = player(club, 3, Vector2(210, 402), 300, "stance")


func _fall() -> float:
	return FALLS[_toss]


func _y(t: float) -> float:
	return 450.0 * pow(clampf(t / _fall(), 0.0, 1.0), 2.0)


func _right_time() -> float:
	return _fall() * sqrt(BAND / 450.0)


func step(delta: float) -> void:
	_t += delta
	if _t > _fall() + 0.35:
		_toss += 1
		_swung = false
		_hit_at = -1.0
		_t = -0.55
		_batter.strike("stance", 1.0)
		if _toss == FALLS.size():
			_toss -= 1
			finish()


func press(_at: Vector2) -> void:
	if _swung or _t < 0.0:
		return
	_swung = true
	_batter.strike("swing", 1.0)
	var off := _t - _right_time()
	if absf(off) <= CLOSE:
		score += 1
		_hit_at = _t
		say("CRACK!")
		Sound.play("crack")
	else:
		say("EARLY" if off < 0 else "LATE")
		Sound.play("off")


func hint() -> Vector2:
	return SIZE / 2 if not _swung and _t > _right_time() - 0.03 and _t < _right_time() + CLOSE else -Vector2.ONE


func paint() -> void:
	var speed := 2.0 * BAND / _right_time() # pixels a second as it crosses the band
	draw_rect(Rect2(300, BAND - speed * CLOSE, 170, speed * CLOSE * 2), Color(Look.BLUE, 0.55))
	draw_line(Vector2(300, BAND), Vector2(470, BAND), Look.PAPER, 5)
	picture("icon/sign3", Vector2(385, 14), 74, PI)
	draw_rect(Rect2(0, 398, SIZE.x, 22), Color("8a6b47"))
	if _t < 0.0:
		picture("fx/ball", Vector2(385, 30), 40)
	elif _hit_at >= 0.0:
		var gone := _t - _hit_at
		if gone < 0.12:
			picture("fx/burst", Vector2(385, BAND), 150)
		picture("fx/ball", Vector2(385 + gone * 1500, BAND - gone * 700), 40)
	else:
		picture("fx/ball", Vector2(385, _y(_t)), 40)
