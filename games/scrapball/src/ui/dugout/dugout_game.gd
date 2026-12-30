## What every dugout game shares: a paper table to draw on, one finger to play with, and a score out of
## `rounds`. A game counts its good tries in `score` and calls finish(); this turns them into 0 to 3 stars.
class_name DugoutGame extends Control

signal finished(stars: int)

const SIZE := Vector2(640, 420)

var how := "" ## one line telling you what to do
var rounds := 5
var score := 0
var over := false
var clock := 0.0
var word := ""
var _word_left := 0.0
var _finger := -1


func _init() -> void:
	custom_minimum_size = SIZE
	clip_contents = true


## Good tries to stars. All of them earns three.
func stars() -> int:
	return clampi(score - rounds + 3, int(score * 2 >= rounds), 3)


func finish() -> void:
	if over:
		return
	over = true
	var won := stars()
	say(["NO LUCK", "NOT BAD", "NICE!", "PERFECT!"][won], 9.0)
	Sound.play("rally" if won == 3 else ("good" if won else "off"))
	await get_tree().create_timer(1.1, false).timeout
	finished.emit(won)


func say(text: String, seconds := 0.7) -> void:
	word = text
	_word_left = seconds


## For the automatic tests: the spot to press right now, or (-1, -1) to wait.
func hint() -> Vector2:
	return -Vector2.ONE


func press(_at: Vector2) -> void: pass
func drag(_at: Vector2) -> void: pass
func release(_at: Vector2) -> void: pass
func step(_delta: float) -> void: pass
func paint() -> void: pass


func _process(delta: float) -> void:
	clock += delta
	_word_left -= delta
	if not over:
		step(delta)
	queue_redraw()


func _gui_input(event: InputEvent) -> void:
	if over or event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return
	var touch := event is InputEventScreenTouch
	if touch or event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		var id: int = event.index if touch else 0
		if event.pressed and _finger < 0:
			_finger = id
			press(event.position)
		elif not event.pressed and id == _finger:
			_finger = -1
			release(event.position)
	elif _finger >= 0 and (event is InputEventScreenDrag and event.index == _finger or event is InputEventMouseMotion):
		drag(event.position)


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, SIZE), Color("dccda6"))
	paint()
	draw_rect(Rect2(Vector2.ZERO, SIZE).grow(-3), Look.INK, false, 6)
	for i in rounds:
		var at := Vector2(SIZE.x - 34 - (rounds - 1 - i) * 34, 34)
		draw_circle(at, 13, Look.INK)
		draw_circle(at, 9, Color("efb63c") if i < score else Look.PAPER)
	if _word_left > 0.0:
		draw_string_outline(Look.slab, Vector2(0, 110), word, HORIZONTAL_ALIGNMENT_CENTER, SIZE.x, 62, 16, Look.PAPER)
		draw_string(Look.slab, Vector2(0, 110), word, HORIZONTAL_ALIGNMENT_CENTER, SIZE.x, 62, Look.STAMP)


func picture(name_of: String, at: Vector2, wide: float, turn := 0.0) -> void:
	var r := Look.region(name_of)
	var size_px := r.size * wide / r.size.x
	draw_set_transform(at, turn)
	draw_texture_rect_region(Look.sheet, Rect2(-size_px / 2, size_px), r)
	draw_set_transform(Vector2.ZERO)


## A thick printed line: ink first, then colour.
func stroke(from: Vector2, to: Vector2, width: float, colour: Color) -> void:
	for pair: Array in [[width + 10, Look.INK], [width, colour]]:
		draw_line(from, to, pair[1], pair[0])
		draw_circle(from, pair[0] / 2, pair[1])
		draw_circle(to, pair[0] / 2, pair[1])


## Puts one of your club's players on the table.
func player(club: String, who: int, feet: Vector2, tall: float, pose: String) -> Actor:
	var a := Actor.new()
	a.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	add_child(a)
	a.dress(club, Data.clubs[club].lineup[who])
	a.place(feet, tall)
	a.strike(pose, 1.0)
	return a
