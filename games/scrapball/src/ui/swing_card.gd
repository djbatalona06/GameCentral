## A small report after every swing: how well it met the ball, early or late, and where the bat was.
class_name SwingCard extends Control

var _swing := {}
var _left := 0.0


## t is in swing windows: 0 is right on time, -1 is as early as you can be and still touch it.
## PERFECT is only for a swing that is also on the ball, because nobody is out on one of those.
static func word(t: float, perfect: bool) -> String:
	if perfect:
		return "PERFECT"
	if absf(t) < Data.tuning.batting.perfect:
		return "ON TIME"
	if absf(t) < 0.45:
		return "GOOD"
	return "EARLY" if t < 0 else "LATE"


func _init() -> void:
	custom_minimum_size = Vector2(210, 300)
	size = custom_minimum_size
	mouse_filter = MOUSE_FILTER_IGNORE


## swing: t, off (ball minus bat, in strike-zone units), reach (the oval), met (0 to 1), perfect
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
	draw_string(Look.slab, Vector2(8, 44), word(_swing.t, _swing.perfect), HORIZONTAL_ALIGNMENT_CENTER, size.x - 22, 32, Look.BLUE if good else Look.STAMP)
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
	# The contact meter: what the rules use to decide how hard the ball is hit.
	draw_string(Look.bold, Vector2(20, 246), "CONTACT", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Look.INK)
	draw_string(Look.slab, Vector2(20, 248), "%d%%" % roundi(_swing.met * 100), HORIZONTAL_ALIGNMENT_RIGHT, size.x - 48, 28, Look.INK)
	var bar := Rect2(20, 256, size.x - 48, 20)
	draw_rect(bar.grow(3), Look.INK)
	draw_rect(bar, Color("dccda6"))
	draw_rect(Rect2(bar.position, Vector2(bar.size.x * _swing.met, bar.size.y)), Look.MUSTARD if _swing.perfect else (Look.BLUE if _swing.met >= 0.5 else Look.STAMP))
	for i in range(1, 4):
		draw_rect(Rect2(bar.position.x + bar.size.x * i / 4.0 - 1, bar.position.y, 2, bar.size.y), Color(Look.INK, 0.5))
