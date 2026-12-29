## CONTACT. Rub the pine tar up and down the handle: keep the rag on the mark as it slides.
class_name PineTar extends DugoutGame

const SECONDS := 9.0
const NEAR := 52.0

var _rag := Vector2(320, 230)
var _held := false
var _on := 0.0
var _left := 0.0
var _next_rub := 0.0


func _init(_club: String) -> void:
	super()
	how = "Hold the rag and follow the mark, side to side"


func _mark() -> float:
	return 320.0 + 205.0 * sin(clock * 1.5 + clock * clock * 0.06)


func step(delta: float) -> void:
	if clock < 1.2:
		return # a moment to find the rag
	_left += delta
	if _held and absf(_rag.x - _mark()) < NEAR:
		_on += delta
		_next_rub -= delta
		if _next_rub <= 0.0:
			_next_rub = 0.3
			Sound.play("tick", 0.6)
	score = mini(rounds, floori(_on / SECONDS * rounds / 0.85))
	if _left >= SECONDS:
		finish()


func press(at: Vector2) -> void:
	_held = true
	_rag.x = clampf(at.x, 60, 580)


func drag(at: Vector2) -> void:
	_rag.x = clampf(at.x, 60, 580)


func release(_at: Vector2) -> void:
	_held = false


func hint() -> Vector2:
	return Vector2(_mark(), 230)


func paint() -> void:
	stroke(Vector2(20, 230), Vector2(700, 230), 62, Color("c98f4e"))
	stroke(Vector2(14, 230), Vector2(20, 230), 92, Color("c98f4e"))
	var tar := clampf(_on / SECONDS / 0.85, 0.0, 1.0)
	draw_rect(Rect2(70, 199, 500, 62), Color(Look.INK, tar * 0.72))
	var good := _held and absf(_rag.x - _mark()) < NEAR
	draw_rect(Rect2(_mark() - NEAR, 160, NEAR * 2, 140), Color("efb63c") if good else Look.PAPER, false, 7)
	draw_style_box(Look.box("stamp", 20), Rect2(_rag - Vector2(46, 52), Vector2(98, 108)))
	draw_rect(Rect2(40, 366, 560, 22), Look.INK)
	draw_rect(Rect2(44, 370, 552 * clampf(1.0 - _left / SECONDS, 0.0, 1.0), 14), Look.BLUE)
