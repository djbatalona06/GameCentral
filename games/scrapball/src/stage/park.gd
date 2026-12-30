## The ballpark, drawn fresh from the camera's numbers every frame so the camera can go anywhere.
## The ground is one shader. The walls, seats, crowd and lights are one mesh, built once in feet. The computer's only
## work while the camera moves is to hand over the new numbers.
class_name Park extends Node2D

const SHEET := Rect2(-240, -120, 1760, 960) ## the part of the stage that can ever be on screen
const RAKE := [[2, 13], [14, 21], [26, 29], [38, 37], [50, 45]] ## rows of seats: feet back from the wall, and up
const PLANK := Color("8a6b47")
const STEP := Color("5e4630")
const PAD := [Color("4b6e4b"), Color("3f5f42")]
const STAMP := Color("b43c22")
const WALL := [Color("4b6e4b"), Color("b43c22"), Color("2c5e4a"), Color("efb63c"), Color("4b6e4b"), Color("b55a36"), Color("2c5e4a"), Color("b43c22"), Color("4b6e4b")]
const FANS := 24 ## different people in the crowd (tools/ballpark.js)

var slide := 0.0 ## how far down the screen the scenery sits, so it peeps over the seats from any height

var _ground := ColorRect.new()
var _paint := ShaderMaterial.new()
var _wood := ShaderMaterial.new()
var _sides := {} ## 1.0 looking out from home, -1.0 looking back in: the mesh for each
var _dice := RandomNumberGenerator.new()
# The mesh being built.
var _at := PackedVector2Array()
var _more := PackedFloat32Array()
var _tint := PackedColorArray()
var _uv := PackedVector2Array()
var _order := PackedInt32Array()


func _init() -> void:
	_paint.shader = load("res://src/stage/ground.gdshader")
	_wood.shader = load("res://src/stage/stands.gdshader")
	_ground.position = SHEET.position
	_ground.size = SHEET.size
	_ground.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ground.material = _paint
	add_child(_ground)
	for toward: float in [1.0, -1.0]:
		_dice.seed = 11
		if toward > 0.0:
			_build_outfield()
		else:
			_build_backstop()
		_sides[toward] = _finish()
		add_child(_sides[toward])


## Look from where Cam is now.
func aim() -> void:
	var c := Cam.c
	slide = Cam.to_screen(Vector2(0, 405), 52.0).y - 92.0 if c.toward > 0 else 0.0
	for m: ShaderMaterial in [_paint, _wood]:
		m.set_shader_parameter("lens", Vector4(c.back, c.height, c.horizon, c.focal))
		m.set_shader_parameter("aim", Vector4(c.center_x, c.across, c.toward, slide))
	for toward: float in _sides:
		_sides[toward].visible = toward == c.toward


func bob(up: Vector2) -> void:
	_wood.set_shader_parameter("bob", up)


# ---------------------------------------------------------------- the mesh

## Four corners, going round: each is x, y, height. offsets move them across the screen instead, in feet.
func _face(corners: Array, colour: Color, picture := "fx/pixel", offsets: Array = [], crowd := 0.0) -> void:
	var r := Look.region(picture)
	if picture == "fx/pixel":
		r = Rect2(r.get_center(), Vector2.ZERO)
	var first := _at.size()
	for i in 4:
		var p: Vector3 = corners[i]
		var off: Vector2 = offsets[i] if offsets else Vector2.ZERO
		_at.append(Vector2(p.x, p.y))
		_more.append_array([p.z, off.x, off.y, crowd])
		_tint.append(colour)
		_uv.append((r.position + r.size * [Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0)][i]) / Look.sheet.get_size())
	for i: int in [0, 1, 2, 0, 2, 3]:
		_order.append(first + i)


## A wall between two lines, bottom and top.
func _strip(low: Array, high: Array, colour: Color) -> void:
	for i in low.size() - 1:
		_face([low[i], low[i + 1], high[i + 1], high[i]], colour)


## An ink line, soft at the edges so it never looks jagged. thick is in feet.
func _edge(line: Array, thick: float, colour := Look.INK) -> void:
	var half := Vector3(0, 0, thick)
	for i in line.size() - 1:
		_face([line[i] - half, line[i + 1] - half, line[i + 1] + half, line[i] + half], colour, "park/line")


func _post(foot: Vector3, top: float, thick: float, colour := Look.INK) -> void:
	var up := Vector3(foot.x, foot.y, top)
	_face([foot, up, up, foot], colour, "park/line", [Vector2(-thick, 0), Vector2(-thick, 0), Vector2(thick, 0), Vector2(thick, 0)])


## A flat picture that always faces us. `box` is where it goes around the spot, in feet, down the screen being positive.
func _card(spot: Vector3, box: Rect2, picture: String, crowd := 0.0) -> void:
	_face([spot, spot, spot, spot], Color.WHITE, picture, [Vector2(box.position.x, box.end.y), box.end, Vector2(box.end.x, box.position.y), box.position], crowd)


func _fan(spot: Vector3, size: float) -> void:
	if _dice.randf() < 0.2:
		return
	spot.x += (_dice.randf() - 0.5) * 4.0 * size
	_card(spot, Rect2(Vector2(-10, -33) * size, Vector2(27, 38) * size), "park/fan%d" % _dice.randi_range(0, FANS - 1), 1.0 + _dice.randi_range(0, 1))


func _finish() -> MeshInstance2D:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = _at
	arrays[Mesh.ARRAY_CUSTOM0] = _more
	arrays[Mesh.ARRAY_COLOR] = _tint
	arrays[Mesh.ARRAY_TEX_UV] = _uv
	arrays[Mesh.ARRAY_INDEX] = _order
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	var it := MeshInstance2D.new()
	it.mesh = mesh
	it.texture = Look.sheet
	it.material = _wood
	RenderingServer.canvas_item_set_custom_rect(it.get_canvas_item(), true, SHEET) # its corners are in feet, so say where it really shows
	for part: Variant in [_at, _more, _tint, _uv, _order]:
		part.clear()
	return it


# ---------------------------------------------------------------- looking out from home

## Along the outfield wall. a runs from -1 (left corner) to 1 (right).
static func _wall(a: float, back := 0.0, up := 0.0) -> Vector3:
	var out := Vector2(sin(a * PI / 4), cos(a * PI / 4))
	out *= Data.fence(out) + back
	return Vector3(out.x, out.y, up)


func _arc(from: float, to: float, pieces: int, back := 0.0, up := 0.0) -> Array:
	return range(pieces + 1).map(func(i: int) -> Vector3: return _wall(lerpf(from, to, float(i) / pieces), back, up))


## The seats along each foul line, in short pieces so the near end can pass behind the lens.
func _wing(s: float, back := 0.0, up := 0.0) -> Array:
	return range(22).map(func(i: int) -> Vector3:
		var y := 212.0 - i * 11.5
		return Vector3(s * (212.0 + 50.0 * clampf((212.0 - y) / 92.0, 0.0, 1.0) + back), y + back * 0.2, up))


func _build_outfield() -> void:
	var tall: float = Data.field.fence.height
	for x: float in [-390, -150, 150, 390]: # light towers
		_post(Vector3(x, 430, 0), 126, 3.2)
		_post(Vector3(x, 430, 0), 126, 1.3, PLANK)
		_card(Vector3(x, 430, 124), Rect2(-21, -20, 42, 22), "park/lights")
	for s: float in [-1.0, 1.0]:
		_strip(_wing(s), _wing(s, 55, 52), PLANK)
		_edge(_wing(s, 55, 52), 0.6)
	_strip(_arc(-1, 1, 48), _arc(-1, 1, 48, 55, 52), PLANK)
	_edge(_arc(-1, 1, 48, 55, 52), 1.2)
	for row: Array in RAKE:
		_edge(_arc(-1, 1, 48, row[0], row[1]), 1.1, STEP)
		for s: float in [-1.0, 1.0]:
			_edge(_wing(s, row[0], row[1]), 0.5, STEP)
	for i in 9:
		var top := _wall(-1.0 + i * 0.25, 56, 54)
		_post(top, top.z + 12, 0.9)
		_card(top + Vector3(0, 0, 12), Rect2(0, -1, 11, 8), "park/flag%d" % (i % 3))
	for n in range(4, -1, -1):
		var row: Array = RAKE[n]
		for i in 91:
			_fan(_wall(-1.0 + i / 45.0, row[0], row[1]), 1 / 2.6)
		for s: float in [-1.0, 1.0]:
			for i in range(1, 32):
				var y := 212.0 - 7.4 * i
				_fan(Vector3(s * (212.0 + 50.0 * minf(1.0, (212.0 - y) / 92.0) + row[0]), y + row[0] * 0.2, row[1]), 1 / 2.6)
	for i in 9: # the wall and its hand-painted ads
		var from := -1.0 + i * 2.0 / 9.0
		var to := from + 2.0 / 9.0
		_strip(_arc(from, to, 6), _arc(from, to, 6, 0, tall), WALL[i])
		var middle := _wall((from + to) / 2.0)
		var along := (_wall(to) - _wall(from)).normalized() * 25.0
		_face([middle - along + Vector3(0, 0, 1), middle + along + Vector3(0, 0, 1), middle + along + Vector3(0, 0, 10.1), middle - along + Vector3(0, 0, 10.1)], Color.WHITE, "park/ad%d" % i)
	for up: float in [0.0, tall]:
		_edge(_arc(-1, 1, 54, 0, up), 1.0)
	for i in 10:
		_post(_wall(-1.0 + i * 2.0 / 9.0), tall, 0.9)
	for s: float in [-1.0, 1.0]:
		var low := _wing(s)
		var high := _wing(s, 0, tall * 0.62)
		for i in low.size() - 1:
			_strip(low.slice(i, i + 2), high.slice(i, i + 2), PAD[i / 3 % 2])
		_edge(low, 0.3)
		_edge(high, 0.3)
		for i in range(3, low.size(), 3):
			_post(low[i], tall * 0.62, 0.3)
		_post(_wall(s), 46, 2.0)
		_post(_wall(s), 46, 0.9, Look.MUSTARD)


# ---------------------------------------------------------------- looking back in at home

## The wall behind the plate, in short pieces for the same reason.
func _home(back := 0.0, up := 0.0) -> Array:
	var corners := [Vector2(-262, 130), Vector2(-150, 10), Vector2(-70, -44), Vector2(70, -44), Vector2(150, 10), Vector2(262, 130)]
	return range(41).map(func(i: int) -> Vector3:
		var p: Vector2 = corners[mini(i / 8, 4)].lerp(corners[mini(i / 8, 4) + 1], i / 8.0 - mini(i / 8, 4))
		return Vector3(p.x * (1.0 + back / 190.0), p.y - back, up))


func _build_backstop() -> void:
	var tall: float = Data.field.fence.height * 0.62
	_strip(_home(), _home(58, 50), PLANK)
	_edge(_home(58, 50), 0.5)
	for row: Array in RAKE:
		_edge(_home(row[0], row[1]), 0.45, STEP)
	var slab := func(x: float, wide: float, low: float, high: float, colour: Color) -> void:
		for grow: float in [0.5, 0.0]: # ink first, a little bigger
			var a := Vector3(x + wide / 2 + grow, -102, low - grow)
			var b := Vector3(x - wide / 2 - grow, -102, high + grow)
			_face([a, Vector3(b.x, -102, a.z), b, Vector3(a.x, -102, b.z)], colour if grow == 0.0 else Look.INK)
	slab.call(0.0, 128.0, 50.0, 82.0, Look.PAPER) # the press box
	slab.call(0.0, 134.0, 81.0, 85.0, STAMP)
	for i in 5:
		slab.call(-49.0 + i * 24.5, 22.0, 63.0, 77.5, Color("2c5e4a"))
	_face([Vector3(30, -102, 50.6), Vector3(-30, -102, 50.6), Vector3(-30, -102, 61.5), Vector3(30, -102, 61.5)], Color.WHITE, "park/sign")
	for n in range(4, -1, -1):
		var seats := _home(RAKE[n][0], RAKE[n][1])
		for i in range(3, 117): # three to a piece of wall, but not right beside the lens
			_fan(seats[i / 3].lerp(seats[i / 3 + 1], i % 3 / 3.0), 1 / 3.4)
	var low := _home()
	var high := _home(0, tall)
	for i in 5:
		_strip(low.slice(i * 8, i * 8 + 9), high.slice(i * 8, i * 8 + 9), PAD[i % 2])
	_edge(low, 0.35)
	_edge(high, 0.35)
	var thread := Color(Look.INK, 0.3)
	for i in range(8, 33):
		_post(high[i] if i % 8 else low[i], 44, 0.16, thread)
	for up in range(11, 45, 6):
		_edge(_home(0, up).slice(8, 33), 0.13, thread)
	for i: int in [8, 16, 24, 32]:
		_post(low[i], 44, 0.8)
		_post(low[i], 44, 0.36, Look.MUSTARD)
	for ad: Array in [[46.0, 0], [-46.0, 2]]:
		var x: float = ad[0]
		_face([Vector3(x + 18, -44, 0.7), Vector3(x - 18, -44, 0.7), Vector3(x - 18, -44, 6.6), Vector3(x + 18, -44, 6.6)], Color.WHITE, "park/ad%d" % ad[1])
