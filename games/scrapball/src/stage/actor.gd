## One cardboard ballplayer: a body picture, a head picture and a shadow, all cut from the same sheet.
class_name Actor extends Node2D

const FULL := 250.0 ## picture pixels for someone standing up straight

static var _shirts: ShaderMaterial

var club := ""
var face := 0
var build := 1.0 ## how wide they are
var pose := ""
var facing := 1.0
var stride := 0.0

var _body := Sprite2D.new()
var _head := Sprite2D.new()
var _shadow := Sprite2D.new()
var _wear := {} ## name -> Sprite2D
var _wears: Array = []


func _init() -> void:
	for part: Sprite2D in [_shadow, _body, _head]:
		part.texture = Look.sheet
		part.region_enabled = true
		add_child(part)
	if _shirts == null:
		_shirts = ShaderMaterial.new()
		_shirts.shader = load("res://src/stage/jersey.gdshader")
	_body.material = _shirts
	_head.material = _shirts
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
			add_child(_wear[what])
	face = look
	build = 0.96 + 0.2 * (who.get("power", 0.5) - 0.4)
	pose = ""


## Stand somewhere on the screen, this tall.
func place(at: Vector2, height: float) -> void:
	position = at
	scale = Vector2.ONE * (height / FULL)


func strike(new_pose: String, new_facing := facing) -> void:
	if new_pose == pose and new_facing == facing:
		return
	pose = new_pose
	facing = new_facing
	var name_of := "people/" + pose
	var frame: Dictionary = Look.frames[name_of]
	_body.region_rect = Look.region(name_of)
	_body.offset = Vector2(-frame.r[2] * 0.5, 16.0 - frame.r[3])
	_body.scale = Vector2(facing * build, 1)
	var head := "people/head%d/%s" % [face, frame.view]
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


## Legs keep time with the ground covered, so nobody skates.
func run(distance: float, new_facing: float) -> void:
	stride += distance
	strike("run1" if fmod(stride, 11.0) < 5.5 else "run2", new_facing)
