## Marks drawn over the strike zone for whoever is batting: the hit area, and where the ball is going.
class_name Marks extends Node2D

var landing: Variant = null ## Vector2 when showing
var bat: Variant = null
var reach := Vector2.ZERO
var kind := 0


func clear() -> void:
	landing = null
	bat = null
	queue_redraw()


func _draw() -> void:
	if bat != null:
		_oval(bat, reach, 5.0)
		_oval(bat, reach * (0.2 + 0.15 * float(kind == 1)), 3.0)
		draw_circle(bat, 5.0, Look.INK)
		draw_circle(bat, 3.0, Color("efb63c"))
	if landing != null:
		draw_circle(landing, 19.0, Color(Look.STAMP, 0.35))
		draw_arc(landing, 19.0, 0.0, TAU, 28, Look.INK, 9.0, true)
		draw_arc(landing, 19.0, 0.0, TAU, 28, Look.STAMP, 5.0, true)
		for turn in 4:
			var out := Vector2.from_angle(turn * PI / 2)
			draw_line(landing + out * 14.0, landing + out * 30.0, Look.INK, 7.0)
			draw_line(landing + out * 14.0, landing + out * 29.0, Look.PAPER, 3.0)


func _oval(at: Vector2, size: Vector2, width: float) -> void:
	var points := PackedVector2Array()
	for i in 37:
		points.append(at + Vector2.from_angle(TAU * i / 36.0) * size)
	draw_polyline(points, Look.INK, width + 5.0, true)
	draw_polyline(points, [Color("efb63c"), Color("8fc6cc"), Color("e2674a")][kind], width, true)
