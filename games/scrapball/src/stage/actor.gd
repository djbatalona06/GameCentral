## One cardboard ballplayer: a jointed body and a shadow, all cut from the same sheet.
class_name Actor extends Node2D

const FULL := 250.0 ## picture pixels for someone standing up straight
const STILL := ["ready", "stand", "set", "set_back", "stance", "crouch", "mitt"] ## poses that breathe
const RUN_FRAMES := 8

static var jersey: ShaderMaterial

var club := ""
var build := 1.0 ## how wide they are
var pose := ""
var facing := 1.0
var stride := 0.0
var rig := Rig.new()

var _shadow := Sprite2D.new()
var _next: Array = [] ## poses still to come
var _each := 0.05 ## seconds per pose
var _left := 0.0
var _clock := randf() * TAU


## What turns the pink in a picture into the club's colour.
static func vest() -> ShaderMaterial:
	if jersey == null:
		jersey = ShaderMaterial.new()
		jersey.shader = load("res://src/stage/jersey.gdshader")
	return jersey


func _init() -> void:
	add_child(_shadow)
	add_child(rig)
	rig.material = vest()
	_shadow.texture = Look.sheet
	_shadow.region_enabled = true
	_shadow.region_rect = Look.region("fx/shadow")
	_shadow.scale = Vector2(1.5, 0.9)
	_shadow.z_index = -1


func dress(new_club: String, who: Dictionary) -> void:
	var look := absi(hash(who.get("name", ""))) % 6
	var shirt := Look.colour(new_club)
	var wears: Array = Look.kits.get(new_club, {}).get("wear", [])
	if new_club == club and look == rig.face and pose and shirt == rig.self_modulate and wears == rig.wears:
		return
	club = new_club
	rig.self_modulate = shirt
	rig.wears = wears
	rig.face = look
	build = 0.96 + 0.2 * (clampf(who.get("power", 0.5), 0.3, 1.0) - 0.4)
	rig.scale = Vector2(build, 1)
	pose = "" # somebody new: they arrive already in position


## Clothes that belong to no club, for the umpire.
func paint(colour: Color) -> void:
	rig.self_modulate = colour


func hat_off() -> void:
	rig.bare = true
	rig.queue_redraw()


## Stand somewhere on the screen, this tall.
func place(at: Vector2, height: float) -> void:
	position = at
	scale = Vector2.ONE * (height / FULL)


## Move into one pose now.
func strike(new_pose: String, new_facing := facing) -> void:
	if new_pose == pose and new_facing == facing:
		return
	_next = []
	_show(new_pose, new_facing)


## Move through several poses and hold the last one.
func act(poses: Array, each: float, new_facing := facing) -> void:
	_next = poses.slice(1)
	_each = each
	_left = each
	_show(poses[0], new_facing)


## Legs keep time with the ground covered, so nobody skates.
func run(distance: float, new_facing: float) -> void:
	stride = fmod(stride + distance, 11.0)
	_next = []
	var step := stride / 11.0 * RUN_FRAMES
	var now := int(step) % RUN_FRAMES
	pose = "run%d" % now
	facing = new_facing
	rig.take(pose, facing, "run%d" % ((now + 1) % RUN_FRAMES), step - int(step))


func _show(new_pose: String, new_facing: float) -> void:
	if new_pose == pose and new_facing == facing:
		return
	var fresh := pose == ""
	pose = new_pose
	facing = new_facing
	rig.take(pose, facing)
	if fresh:
		rig.snap()


func _process(delta: float) -> void:
	if _next:
		_left -= delta
		if _left <= 0.0:
			_left += _each
			_show(_next.pop_front(), facing)
	if Settings.calm():
		return
	rig.advance(delta)
	_clock += delta
	var tall := 1.0 + (sin(_clock * 2.6) * 0.013 if pose in STILL else 0.0)
	rig.scale = Vector2((2.0 - tall) * build, tall)
