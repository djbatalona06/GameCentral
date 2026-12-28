## The paper strip along the top. Drawn once per change, never per frame.
class_name Scorebug extends Control

var s := {}
var chips: Array = [] ## small notes under the strip: [text, kind]


func show_state(state: Dictionary, notes: Array) -> void:
	if state == s and notes == chips:
		return
	s = state
	chips = notes
	queue_redraw()


func _draw() -> void:
	if s.is_empty():
		return
	var wide := 940.0
	draw_style_box(Look.box("paper", 20), Rect2(0, 0, wide, 76))
	_club(0, 14)
	_text(Look.slab, "%d" % s.score[0], 214, 42, 60)
	draw_texture_rect_region(Look.sheet, Rect2(304, 24, 26, 24), Look.region("ui/arrow")) if s.half == 0 else draw_set_transform(Vector2(317, 36), PI)
	if s.half == 1:
		draw_texture_rect_region(Look.sheet, Rect2(-13, -12, 26, 24), Look.region("ui/arrow"))
		draw_set_transform(Vector2.ZERO)
	_text(Look.bold, "%d" % s.inning, 330, 40, 34)
	for i in 3:
		draw_texture_rect_region(Look.sheet, Rect2(384 + i * 34, 19, 34, 34), Look.region("ui/dot_on" if i < s.outs else "ui/dot"))
	_text(Look.bold, "B %d · S %d" % [s.balls, s.strikes], 496, 36, 130)
	for i in 3:
		var at: Vector2 = [Vector2(700, 30), Vector2(676, 6), Vector2(652, 30)][i]
		draw_texture_rect_region(Look.sheet, Rect2(at, Vector2(38, 38)), Look.region("ui/base_on" if s.bases[i] >= 0 else "ui/base"))
	_club(1, 752)
	_text(Look.slab, "%d" % s.score[1], 862, 42, 60)
	var x := 0.0
	if s.full_scrap:
		var full: bool = s.grudge >= Data.tuning.grudge.max
		draw_style_box(Look.box("chip", 12), Rect2(0, 84, 340, 36))
		_text(Look.bold, "GRUDGE", 10, 28, 90, Look.PAPER, 111)
		draw_rect(Rect2(106, 91, 224, 22), Color("4a4f45"))
		if s.grudge > 0:
			var share: float = 224.0 * s.grudge / Data.tuning.grudge.max
			draw_texture_rect_region(Look.sheet, Rect2(106, 91, share, 22), Rect2(Look.region("ui/hatch").position, Vector2(64.0 * minf(1.0, share / 64.0), 22)))
		if full:
			_text(Look.bold, "SCRAP READY!", 106, 25, 224, Look.PAPER, 111)
		x = 352
	for chip: Array in chips:
		var w: float = Look.bold.get_string_size(chip[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 28).x + 28
		draw_style_box(Look.box("tag_on" if chip[1] == "good" else ("stamp" if chip[1] == "dirty" else "tag"), 14), Rect2(x, 82, w, 42))
		_text(Look.bold, chip[0], x, 28, w - 4, Look.PAPER if chip[1] == "dirty" else Look.INK, 111)
		x += w + 8


func _club(side: int, x: float) -> void:
	var club: Dictionary = Data.clubs[s.clubs[side]]
	draw_rect(Rect2(x, 12, 14, 46), Look.colour(s.clubs[side]))
	_text(Look.slab, club.abbr, x + 22, 34, 86)


func _text(font: Font, text: String, x: float, size: int, room: float, colour := Look.INK, base := 0.0) -> void:
	draw_string(font, Vector2(x, base if base else 35 + size * 0.36), text, HORIZONTAL_ALIGNMENT_CENTER, room, size, colour)
