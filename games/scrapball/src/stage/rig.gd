## The bendy part of a player. Every limb is a picture that turns about its joint, so a player is posed by joints
## (src/data/poses.json) and moves between poses instead of being swapped for another picture.
## Bodies ease into a pose. Arms and bats are springs: they arrive a little late and swing a little past.
class_name Rig extends Node2D

const UNIT := 2.5 ## picture pixels for one step of the pose table
const FASTEST := 5.5 ## the furthest any joint may go in a sixtieth of a second, in pose steps
const REACH := {"arm": Vector2(16, 15), "leg": Vector2(20, 21)} ## upper and lower half of each limb
const SPRING := 27.0 ## how hard a joint is pulled to its place

# What each row of a posture holds. Rows of angles turn the short way round.
enum { HIP, NECK, HEAD, WIDTHS, TOES, BAT, ARM0, ARM0_LONG, ARM1, ARM1_LONG, LEG0, LEG0_LONG, LEG1, LEG1_LONG, ROWS }
const ANGLES := [BAT, ARM0, ARM1, LEG0, LEG1]
const LOOSE := [BAT, ARM0, ARM1]

static var poses: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://src/data/poses.json"))
static var _postures := {} ## [pose, facing] -> rows

var bare := false ## the cap has come off
var face := 0
var wears: Array = []
var look := {} ## the pose being taken: it says which side of the shirt shows and what is in the hands
var facing := 1.0
var awake := false

var _at := PackedVector2Array() ## the rows as they are
var _goal := PackedVector2Array() ## and as they should be
var _speed := PackedVector2Array()
var _joints := PackedVector2Array()
var _hurry := 1.0


## Where every joint should be for this pose. facing -1 is the mirror image.
static func posture(pose: String, side: float) -> PackedVector2Array:
	var key := [pose, side]
	if _postures.has(key):
		return _postures[key]
	var p: Dictionary = poses[pose]
	var flip := func(v: Array) -> Vector2: return Vector2(v[0] * side, v[1])
	var sideways: bool = p.view == "side"
	var rows := PackedVector2Array()
	rows.resize(ROWS)
	rows[HIP] = flip.call(p.hip)
	rows[NECK] = flip.call(p.neck)
	rows[HEAD] = flip.call(p.head)
	rows[WIDTHS] = Vector2(p.get("shoulders", 13.0), 3.0 if sideways else 7.5) * side
	rows[TOES] = (Vector2.ONE if sideways else Vector2(-0.6, 0.6)) * side
	var bat: float = p.get("bat", 0.8)
	rows[BAT].x = bat if side > 0 else PI - bat
	for i in 2:
		for limb: Array in [[ARM0, _shoulder(rows, i), p.hands[i], p.elbows[i], REACH.arm], [LEG0, _hip(rows, i), p.feet[i], p.knees[i], REACH.leg]]:
			var from: Vector2 = limb[1]
			var to: Vector2 = flip.call(limb[2])
			var middle := _bend(from, to, limb[4], limb[3] * side)
			rows[limb[0] + i * 2] = Vector2((middle - from).angle(), (to - middle).angle())
			rows[limb[0] + i * 2 + 1] = Vector2(from.distance_to(middle), middle.distance_to(to))
	_postures[key] = rows
	return rows


## The elbow or knee of a limb from a to b. way is +1 or -1: which side it points.
static func _bend(a: Vector2, b: Vector2, long: Vector2, way: float) -> Vector2:
	var far := clampf(a.distance_to(b), 0.01, long.x + long.y - 0.1)
	var along := (long.x * long.x - long.y * long.y + far * far) / (2.0 * far)
	var off := sqrt(maxf(0.0, long.x * long.x - along * along)) * way
	var line := (b - a).normalized()
	return a + line * along + line.orthogonal() * -off


static func _shoulder(rows: PackedVector2Array, i: int) -> Vector2:
	var spine := rows[NECK] - rows[HIP]
	return rows[NECK] + Vector2(-spine.y, spine.x).normalized() * rows[WIDTHS].x * (i * 2 - 1) + Vector2(0, 5)


static func _hip(rows: PackedVector2Array, i: int) -> Vector2:
	return rows[HIP] + Vector2(rows[WIDTHS].y * (i * 2 - 1), 0)


## Hip, neck, head, then shoulder, elbow and hand for each arm, then hip, knee and foot for each leg.
static func joints_of(rows: PackedVector2Array) -> PackedVector2Array:
	var all := rows.slice(0, 3)
	for limb: int in [ARM0, ARM1, LEG0, LEG1]:
		var i := (limb - ARM0) / 2 % 2
		var from := _shoulder(rows, i) if limb < LEG0 else _hip(rows, i)
		var middle := from + Vector2.from_angle(rows[limb].x) * rows[limb + 1].x
		all.append_array([from, middle, middle + Vector2.from_angle(rows[limb].y) * rows[limb + 1].y])
	return all


func joints() -> PackedVector2Array:
	return _joints


## Head for a pose. next and k ask for one part of the way to another, which is how running stays smooth.
func take(pose: String, side: float, next := "", k := 0.0) -> void:
	look = poses[pose]
	facing = side
	_hurry = 1.6 if next else 1.0
	_goal = posture(pose, side).duplicate()
	if next:
		var then := posture(next, side)
		for i in ROWS:
			_goal[i] += (_short(then[i] - _goal[i]) if i in ANGLES else then[i] - _goal[i]) * k
	if _at.is_empty() or Settings.calm():
		snap()
		return
	for i: int in ANGLES:
		_goal[i] = _at[i] + _short(_goal[i] - _at[i])
	awake = true
	queue_redraw()


static func _short(turn: Vector2) -> Vector2:
	return Vector2(wrapf(turn.x, -PI, PI), wrapf(turn.y, -PI, PI))


## Be there already, for somebody who has just come into view.
func snap() -> void:
	_at = _goal.duplicate()
	_speed.resize(ROWS)
	_speed.fill(Vector2.ZERO)
	_joints = joints_of(_at)
	awake = false
	queue_redraw()


func advance(delta: float) -> void:
	if not awake:
		return
	delta = minf(delta, 0.1)
	var steps := ceili(delta * 60.0 - 0.01)
	var dt := delta / steps
	for n in steps:
		var next := _at.duplicate()
		var left := 0.0
		for i in ROWS:
			var pull := SPRING * _hurry * (1.5 if i == BAT else 1.0)
			var gap := _goal[i] - _at[i]
			_speed[i] += (gap * pull - _speed[i] * (1.3 if i in LOOSE else 2.0)) * pull * dt
			next[i] += _speed[i] * dt
			left = maxf(left, maxf(gap.length_squared(), _speed[i].length_squared() * 0.002))
		if left < 0.0004:
			snap()
			return
		# If any joint would jump, the whole body slows down together, so the limbs stay in step.
		# Joints swing on arcs, so one correction is not always enough.
		var most := FASTEST * dt * 60.0
		var there := joints_of(next)
		for correction in 5:
			var jump := 0.0
			for i in there.size():
				jump = maxf(jump, there[i].distance_to(_joints[i]))
			if jump <= most:
				break
			for i in ROWS:
				next[i] = _at[i].lerp(next[i], most / jump)
				_speed[i] *= most / jump
			there = joints_of(next)
		_at = next
		_joints = there
	queue_redraw()


func _draw() -> void:
	if _at.is_empty():
		return
	var sideways: bool = look.view == "side"
	var under: bool = look.has("under")
	if sideways or under:
		_arm(0)
	if under:
		_arm(1)
	if look.has("bat") and not look.bat_front:
		_stamp("fx/bat", _joints[8], _at[BAT].x, 1.0, Vector2(16, 20))
	for i in 2:
		var hip := 9 + i * 3
		_bone("part/shin", _joints[hip + 1], _joints[hip + 2])
		_bone("part/thigh", _joints[hip], _joints[hip + 1])
		_stamp("part/shoe", _joints[hip + 2] + Vector2(_at[TOES][i] * 4.0, 1.5))
	var spine := _at[NECK] - _at[HIP]
	var shirt: String = "part/torso_%s%s" % [look.view, "_gear" if look.has("gear") else ""]
	_stamp(shirt, _at[HIP], spine.angle() + PI / 2, facing, Vector2.INF, spine.length() * UNIT / Look.frames[shirt].length)
	if not sideways and not under:
		_arm(0)
	if look.has("bat") and look.bat_front:
		_stamp("fx/bat", _joints[8], _at[BAT].x, 1.0, Vector2(16, 20))
	if not under:
		_arm(1)
	if look.has("pad"):
		_stamp("part/pad", _joints[7])
	var back: bool = look.view == "back"
	var head := "%s%d/%s" % ["bare" if bare and not back else "head", face, look.view]
	_stamp(head, _at[HEAD], 0.0, facing, Vector2(58 - Look.frames[head].dx, 64))
	if not back:
		for what: String in wears:
			var cut := "wear/%s/%s" % [what, look.view]
			_stamp(cut, _at[HEAD], 0.0, facing, Vector2(58 - Look.frames[cut].dx, 64 - Look.frames[cut].dy))


func _arm(i: int) -> void:
	var from := 3 + i * 3
	for part: Array in [["part/upper_ink", 0], ["part/fore_ink", 1], ["part/fore", 1], ["part/upper", 0]]:
		_bone(part[0], _joints[from + part[1]], _joints[from + part[1] + 1])
	_stamp("part/glove" if look.get("glove", -1) == i else "part/hand", _joints[from + 2], 0.0, facing)


## A limb picture, stretched to run from one joint to the next.
func _bone(name_of: String, from: Vector2, to: Vector2) -> void:
	var frame: Dictionary = Look.frames[name_of]
	draw_set_transform(from * UNIT, (to - from).angle(), Vector2(from.distance_to(to) * UNIT / frame.length, 1.0))
	draw_texture_rect_region(Look.sheet, Rect2(-frame.o[0], -frame.o[1], frame.r[2], frame.r[3]), Look.region(name_of))


## Any other picture, held at the point `pin` inside it.
func _stamp(name_of: String, at: Vector2, turn := 0.0, wide := 1.0, pin := Vector2.INF, tall := 1.0) -> void:
	var r := Look.region(name_of)
	if pin == Vector2.INF:
		pin = Vector2(Look.frames[name_of].o[0], Look.frames[name_of].o[1])
	draw_set_transform(at * UNIT, turn, Vector2(wide, tall))
	draw_texture_rect_region(Look.sheet, Rect2(-pin, r.size), r)
