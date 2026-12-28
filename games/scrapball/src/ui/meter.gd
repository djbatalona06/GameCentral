## The pitching meter: one bar, three taps. The first starts it, the second sets the power on the way
## up, and the third stops it at the line on the way back down.
class_name Meter extends Control

enum Step { OFF, POWER, ACCURACY }

var step := Step.OFF
var power := 0.0
var speed := 1.0 ## harder difficulties run faster
var band := 0.16 ## how much error still counts as good; Rules.sweet_band decides
var _clock := 0.0


func _init() -> void:
	custom_minimum_size = Vector2(440, 112)
	mouse_filter = MOUSE_FILTER_IGNORE


func start() -> void:
	step = Step.POWER
	power = 0.0
	_clock = 0.0


func stop() -> void:
	step = Step.OFF


## Seconds after the bar turns round at the top.
func _falling() -> float:
	return _clock * speed - Data.tuning.meter.rise


## How full the bar is, from 1 at the top to a little under 0 once it has run past the line.
func level() -> float:
	var m: Dictionary = Data.tuning.meter
	if _falling() < 0.0:
		return _clock * speed / m.rise
	return 1.0 - (1.0 - m.line) * _falling() / m.fall


## -1 far too soon, 0 right on the line, 1 far too late.
func error() -> float:
	return clampf((_falling() - Data.tuning.meter.fall) / Data.tuning.meter.miss, -1.0, 1.0)


func set_power() -> void:
	power = clampf(level(), 0.0, 1.0)
	step = Step.ACCURACY


## Moves the bar. Returns true when it has run out and the pitch must go.
func tick(delta: float) -> bool:
	_clock += delta
	if step == Step.POWER and _falling() >= 0.0:
		power = 1.0 # nobody tapped, so everything goes into it
		step = Step.ACCURACY
	queue_redraw()
	return step == Step.ACCURACY and level() < -0.1


func _x(at: float) -> float:
	return 34.0 + (size.x - 62.0) * (at + 0.1) / 1.1


func _draw() -> void:
	var m: Dictionary = Data.tuning.meter
	draw_style_box(Look.box("paper", 20), Rect2(Vector2.ZERO, size))
	var top := 52.0
	var tall := 34.0
	draw_rect(Rect2(_x(-0.1), top, _x(1.0) - _x(-0.1), tall), Look.INK)
	var good: float = band * m.miss / m.fall * (1.0 - m.line)
	draw_rect(Rect2(_x(m.line - good), top + 4, _x(m.line + good) - _x(m.line - good), tall - 8), Look.BLUE)
	draw_rect(Rect2(_x(0.8), top + 4, _x(1.0) - _x(0.8) - 4, tall - 8), Look.STAMP)
	draw_rect(Rect2(_x(m.line) - 3, top - 8, 6, tall + 16), Look.PAPER)
	draw_rect(Rect2(_x(m.line) - 1, top - 8, 2, tall + 16), Look.INK)
	if step == Step.ACCURACY:
		draw_rect(Rect2(_x(power) - 4, top - 5, 8, tall + 10), Color("e8b23a"))
	var now := _x(level())
	draw_colored_polygon(PackedVector2Array([Vector2(now, top + 2), Vector2(now - 15, top - 20), Vector2(now + 15, top - 20)]), Look.INK)
	draw_rect(Rect2(now - 4, top - 4, 8, tall + 8), Color.WHITE)
	for word: Array in [["LINE", m.line], ["HARD", 0.9]]:
		draw_string(Look.bold, Vector2(_x(word[1]) - 40, 30), word[0], HORIZONTAL_ALIGNMENT_CENTER, 80, 22, Look.INK)
