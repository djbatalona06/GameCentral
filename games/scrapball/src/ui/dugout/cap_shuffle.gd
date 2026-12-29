## SPEED. A ball goes under one of three caps and the caps get shuffled. Tap the right cap.
class_name CapShuffle extends DugoutGame

const PLACES: Array[float] = [120, 320, 520]
const SWAPS: Array[int] = [4, 6, 8]
const PACE: Array[float] = [0.44, 0.33, 0.25] ## seconds for one swap
enum Now { LOOK, MIX, PICK, SHOW }

var _round := 0
var _now := Now.LOOK
var _t := 0.0
var _where: Array[int] = [0, 1, 2] ## which place each cap is in
var _ball := 1 ## which cap has it
var _swap: Array[int] = [0, 1]
var _swaps := 0
var _picked := -1


func _init(_club: String) -> void:
	super()
	rounds = 3
	how = "Keep your eye on the ball. Tap its cap"
	_ball = randi() % 3


func step(delta: float) -> void:
	_t += delta
	match _now:
		Now.LOOK when _t > 1.1:
			_now = Now.MIX
			_t = 0.0
			_swaps = 0
			_choose()
		Now.MIX when _t > PACE[_round]:
			var a := _where[_swap[0]]
			_where[_swap[0]] = _where[_swap[1]]
			_where[_swap[1]] = a
			_t = 0.0
			_swaps += 1
			if _swaps == SWAPS[_round]:
				_now = Now.PICK
			else:
				_choose()
		Now.SHOW when _t > 1.1:
			_round += 1
			_t = 0.0
			_picked = -1
			_now = Now.LOOK
			if _round == rounds:
				_round -= 1
				finish()


func _choose() -> void:
	var still := randi() % 3
	_swap = [(still + 1) % 3, (still + 2) % 3]
	Sound.play("tick", 0.9 + _round * 0.2)


func press(at: Vector2) -> void:
	if _now != Now.PICK:
		return
	for cap in 3:
		if absf(at.x - PLACES[_where[cap]]) < 95.0:
			_picked = cap
			_now = Now.SHOW
			_t = 0.0
			if cap == _ball:
				score += 1
			say("FOUND IT!" if cap == _ball else "NOPE")
			Sound.play("good" if cap == _ball else "off")


func hint() -> Vector2:
	return Vector2(PLACES[_where[_ball]], 280) if _now == Now.PICK else -Vector2.ONE


func paint() -> void:
	draw_rect(Rect2(0, 330, SIZE.x, 90), Color("8a6b47"))
	draw_rect(Rect2(0, 330, SIZE.x, 6), Look.INK)
	var lift := 0.0
	if _now == Now.LOOK:
		lift = smoothstep(0.0, 0.2, _t) * (1.0 - smoothstep(0.75, 1.0, _t))
	elif _now == Now.SHOW:
		lift = smoothstep(0.0, 0.2, _t)
	if lift > 0.0 or over:
		picture("fx/ball", Vector2(PLACES[_where[_ball]], 326), 50)
	for cap in 3:
		var at := Vector2(PLACES[_where[cap]], 300)
		if _now == Now.MIX and cap in _swap:
			var k := smoothstep(0.0, 1.0, _t / PACE[_round])
			var other := _swap[1] if cap == _swap[0] else _swap[0]
			at.x = lerpf(at.x, PLACES[_where[other]], k)
			at.y += sin(k * PI) * (42.0 if cap == _swap[0] else -42.0)
		if cap == _ball or cap == _picked:
			at.y -= lift * 100.0
		picture("fx/bigcap", at, 190)
