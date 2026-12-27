## The name hanging over a player. Drawn once, then only moved, until its words or state change.
class_name Tag extends Node2D

enum { REST, ON, DIM }

var text := ""
var state := REST
var rect := Rect2()


func write(new_text: String, new_state := REST) -> void:
	if new_text == text and new_state == state:
		return
	var lifted := new_state == ON and state != ON
	text = new_text
	state = new_state
	var size := 40 if state == ON else 29
	var width := Look.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x + (34 if state == ON else 22)
	var height := size + (16.0 if state == ON else 9.0)
	rect = Rect2(-width / 2, -height - (22 if state == ON else 12), width, height)
	modulate.a = 0.55 if state == DIM else 1.0
	queue_redraw()
	if lifted and is_inside_tree() and not Settings.calm():
		scale = Vector2.ONE * 0.8
		create_tween().tween_property(self, "scale", Vector2.ONE, 0.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _draw() -> void:
	var on := state == ON
	if on:
		draw_texture_rect_region(Look.sheet, Rect2(-20, -26, 40, 30), Look.region("ui/chevron"))
	else:
		draw_rect(Rect2(-1.5, -14, 3, 14), Look.INK)
	draw_set_transform(Vector2.ZERO, -0.02)
	draw_style_box(Look.box("tag_on" if on else "tag", 14, 4), rect.grow_individual(3, 3, 6, 6))
	var size := 40 if on else 29
	draw_string(Look.bold, Vector2(rect.position.x, rect.position.y + size * 0.95 + (3 if on else 1)), text, HORIZONTAL_ALIGNMENT_CENTER, rect.size.x, size, Look.INK)


## Fingers are wide, so the touch area is never smaller than 96 x 96.
func touch_area() -> Rect2:
	var r := Rect2(position + rect.position, rect.size)
	var grow := (Vector2(96, 96) - r.size).max(Vector2.ZERO) / 2
	return r.grow_individual(grow.x, grow.y, grow.x, grow.y)
