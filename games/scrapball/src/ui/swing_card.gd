## A small report after every swing: was it early or late, and where was the bat against the ball?
class_name SwingCard extends Control

var _swing := {}
var _left := 0.0


## t is in swing windows: 0 is perfect, -1 is as early as you can be and still touch it.
static func word(t: float) -> String:
	if absf(t) < Data.tuning.batting.perfect:
		return "PERFECT"
	if absf(t) < 0.45:
		return "GOOD"
	return "EARLY" if t < 0 else "LATE"


func _init() -> void:
	custom_minimum_size = Vector2(210, 236)
	size = custom_minimum_size
	mouse_filter = MOUSE_FILTER_IGNORE


## swing: t, off (ball minus bat, in strike-zone units), reach (the oval), kind
func show_swing(swing: Dictionary) -> void:
	_swing = swing
	_left = 2.2
	visible = true
	queue_redraw()


func _process(delta: float) -> void:
	_left -= delta
	if visible and _left <= 0.0:
		visible = false


func _draw() -> void:
	if _swing.is_empty():
		return
	draw_style_box(Look.box("paper", 20), Rect2(Vector2.ZERO, size))
	var good: bool = absf(_swing.t) < 0.45
	draw_string(Look.slab, Vector2(8, 44), word(_swing.t), HORIZONTAL_ALIGNMENT_CENTER, size.x - 22, 32, Look.BLUE if good else Look.STAMP)
	var middle := Vector2(size.x / 2 - 4, 118)
	var points := PackedVector2Array()
	for i in 36:
		points.append(middle + Vector2.from_angle(TAU * i / 36.0) * _swing.reach * 52.0)
	draw_colored_polygon(points, Color("dccda6"))
	points.append(points[0])
	draw_polyline(points, Look.INK, 5.0, true)
	draw_line(middle - Vector2(9, 0), middle + Vector2(9, 0), Look.INK, 4.0)
	draw_line(middle - Vector2(0, 9), middle + Vector2(0, 9), Look.INK, 4.0)
	var off: Vector2 = (_swing.off * Vector2(1, -1) * 52.0).clamp(Vector2(-84, -58), Vector2(84, 58))
	draw_texture_rect_region(Look.sheet, Rect2(middle + off - Vector2(13, 13), Vector2(26, 26)), Look.region("fx/ball"))
	var x := size.x / 2 - 4 + clampf(_swing.t, -1.3, 1.3) * 62.0
	draw_rect(Rect2(22, 200, size.x - 52, 8), Look.INK)
	draw_rect(Rect2(size.x / 2 - 4 - 28, 197, 56, 14), Look.BLUE)
	draw_rect(Rect2(x - 4, 190, 8, 28), Look.STAMP)
