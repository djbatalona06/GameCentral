## VISION. Spit sunflower seeds into the cup. Drag to aim, let go to spit.
class_name SeedSpit extends DugoutGame

const MOUTH := Vector2(158, 176)
const PULL := 2.2 ## finger distance to seed speed
const GRAVITY := 900.0
const RIM := 330.0
const CUPS: Array[float] = [470, 390, 560, 340, 510]

var _shot := 0
var _aim: Variant = null
var _seed: Variant = null
var _speed := Vector2.ZERO
var _rest := 0.0
var _landed: Array[Vector2] = []


func _init(club: String) -> void:
	super()
	how = "Drag to aim, let go to spit. Get it in the cup"
	player(club, 5, Vector2(110, 408), 290, "stand")


func _cup() -> float:
	return CUPS[mini(_shot, CUPS.size() - 1)]


func _spit(at: Vector2) -> Vector2:
	return ((at - MOUTH) * PULL).limit_length(900.0)


func step(delta: float) -> void:
	if _rest > 0.0:
		_rest -= delta
		if _rest <= 0.0:
			_seed = null
			_shot += 1
			if _shot == CUPS.size():
				finish()
		return
	if _seed == null:
		return
	var before: Vector2 = _seed
	_speed.y += GRAVITY * delta
	_seed += _speed * delta
	if before.y < RIM and _seed.y >= RIM and absf(_seed.x - _cup()) < 38.0:
		score += 1
		say("PLINK!")
		Sound.play("good")
		_rest = 0.5
		_seed = null
	elif _seed.y > 396.0 or _seed.x > SIZE.x + 20 or _seed.x < -20:
		_landed.append(Vector2(_seed.x, 400))
		say("SHORT" if _seed.x < _cup() else "LONG")
		Sound.play("off")
		_rest = 0.5


func press(at: Vector2) -> void:
	drag(at)


func drag(at: Vector2) -> void:
	if _seed == null and _rest <= 0.0:
		_aim = at


func release(at: Vector2) -> void:
	if _aim != null and _seed == null and _rest <= 0.0:
		_seed = MOUTH
		_speed = _spit(at)
		Sound.play("tick", 1.6)
	_aim = null


func hint() -> Vector2:
	if _seed != null or _rest > 0.0:
		return -Vector2.ONE
	var up := 300.0
	var air := (up + sqrt(up * up + 2.0 * GRAVITY * (RIM - MOUTH.y))) / GRAVITY
	return MOUTH + Vector2((_cup() - MOUTH.x) / air, -up) / PULL


func paint() -> void:
	draw_rect(Rect2(0, 398, SIZE.x, 22), Color("8a6b47"))
	for at in _landed:
		_draw_seed(at)
	var x := _cup()
	for pair: Array in [[6.0, Look.INK], [0.0, Look.STAMP]]:
		var g: float = pair[0]
		draw_colored_polygon(PackedVector2Array([Vector2(x - 40 - g, RIM - g), Vector2(x + 40 + g, RIM - g), Vector2(x + 28 + g, 398), Vector2(x - 28 - g, 398)]), pair[1])
	draw_rect(Rect2(x - 38, RIM + 14, 76, 12), Look.PAPER)
	if _aim != null:
		var v := _spit(_aim)
		for i in range(1, 8):
			var t := i * 0.055
			draw_circle(MOUTH + v * t + Vector2(0, GRAVITY * t * t / 2), 7.0 - i * 0.5, Look.INK)
	if _seed != null:
		_draw_seed(_seed)


func _draw_seed(at: Vector2) -> void:
	draw_set_transform(at, clock * 9.0 if _seed == at else at.x, Vector2(1.6, 1.0))
	draw_circle(Vector2.ZERO, 9, Look.INK)
	draw_circle(Vector2.ZERO, 5, Look.PAPER)
	draw_set_transform(Vector2.ZERO)
