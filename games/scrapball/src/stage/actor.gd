## One cardboard ballplayer: a body picture, a head picture and a shadow, all cut from the same sheet.
class_name Actor extends Node2D

const FULL := 250.0 ## picture pixels for someone standing up straight
const STILL := ["ready", "stand", "set", "set_back", "stance", "crouch", "mitt"] ## poses that breathe
const RUN_FRAMES := 8

static var jersey: ShaderMaterial

var bare := false ## the cap has come off
var club := ""
var face := 0
var build := 1.0 ## how wide they are
var pose := ""
var facing := 1.0
var stride := 0.0
var rig := Node2D.new() ## body and head together, for squash, lean and wobble

var _body := Sprite2D.new()
var _head := Sprite2D.new()
var _shadow := Sprite2D.new()
var _wear := {} ## name -> Sprite2D
var _wears: Array = []
var _next: Array = [] ## poses still to come
var _each := 0.05 ## seconds per pose
var _left := 0.0
var _squash := 0.0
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
	for part: Sprite2D in [_shadow, _body, _head]:
		part.texture = Look.sheet
		part.region_enabled = true
		if part != _shadow:
			part.material = vest()
			rig.add_child(part)
	_shadow.region_rect = Look.region("fx/shadow")
	_shadow.scale = Vector2(1.5, 0.9)
	_shadow.z_index = -1
	_body.centered = false
	_head.centered = true


func dress(new_club: String, who: Dictionary) -> void:
	var look := absi(hash(who.get("name", ""))) % 6
	var shirt := Look.colour(new_club)
	var wears: Array = Look.kits.get(new_club, {}).get("wear", [])
	if new_club == club and look == face and pose and shirt == _body.self_modulate and wears == _wears:
		return
	club = new_club
	_wears = wears
	_body.self_modulate = shirt
	_head.self_modulate = shirt
	for what: String in ["chain", "eyeblack", "shades"]:
		if what in wears and what not in _wear:
			_wear[what] = Sprite2D.new()
			_wear[what].texture = Look.sheet
			_wear[what].region_enabled = true
			rig.add_child(_wear[what])
	face = look
	build = 0.96 + 0.2 * (clampf(who.get("power", 0.5), 0.3, 1.0) - 0.4)
	pose = ""


## Clothes that belong to no club, for the umpire.
func paint(colour: Color) -> void:
	_body.self_modulate = colour
	_head.self_modulate = colour


func hat_off() -> void:
	bare = true
	var was := pose
	pose = ""
	_show(was, facing)


## Stand somewhere on the screen, this tall.
func place(at: Vector2, height: float) -> void:
	position = at
	scale = Vector2.ONE * (height / FULL)


## Take up one pose now.
func strike(new_pose: String, new_facing := facing) -> void:
	if new_pose == pose and new_facing == facing:
		return
	_next = []
	_squash = 1.0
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
	_show("run%d" % (int(stride / 11.0 * RUN_FRAMES) % RUN_FRAMES), new_facing)


func _show(new_pose: String, new_facing: float) -> void:
	if new_pose == pose and new_facing == facing:
		return
	pose = new_pose
	facing = new_facing
	var name_of := "body/" + pose
	var frame: Dictionary = Look.frames[name_of]
	_body.region_rect = Look.region(name_of)
	_body.offset = Vector2(-frame.r[2] * 0.5, 16.0 - frame.r[3])
	_body.scale = Vector2(facing * build, 1)
	var head := "%s%d/%s" % ["bare" if bare and frame.view != "back" else "head", face, frame.view]
	_head.region_rect = Look.region(head)
	_head.offset = Vector2(Look.frames[head].dx, -6)
	_head.position = Vector2(frame.head[0] * facing * build, frame.head[1])
	_head.scale = Vector2(facing, 1)
	for what: String in _wear:
		var part: Sprite2D = _wear[what]
		part.visible = frame.view != "back" and what in _wears
		if part.visible:
			var cut: String = "wear/%s/%s" % [what, frame.view]
			part.region_rect = Look.region(cut)
			part.offset = Vector2(Look.frames[cut].dx, Look.frames[cut].dy - 6)
			part.position = _head.position
			part.scale = _head.scale


func _process(delta: float) -> void:
	if _next:
		_left -= delta
		if _left <= 0.0:
			_left += _each
			_show(_next.pop_front(), facing)
	if Settings.calm():
		rig.scale = Vector2.ONE
		return
	_clock += delta
	_squash = maxf(0.0, _squash - delta * 6.0)
	var tall := 1.0 - 0.07 * _squash * _squash
	if pose in STILL:
		tall += sin(_clock * 2.6) * 0.013
	rig.scale = Vector2(2.0 - tall, tall)
