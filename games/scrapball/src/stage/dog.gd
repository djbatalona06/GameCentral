## Bowey or Dolly, a bat dog. Every club has both, and they wear its vest all game: the club's colour and crest,
## with their own name on it. The crest and name are separate pictures so they never come out backwards.
class_name Dog extends Node2D

const FULL := 225.0 ## picture pixels for a dog sitting up

var who := ""
var pose := ""
var facing := 1.0
var bat := Sprite2D.new() ## in the mouth, on the way back

var _body := Sprite2D.new()
var _crest := Sprite2D.new()
var _name := Sprite2D.new()
var _shadow := Sprite2D.new()
var _stride := 0.0
var _clock := randf() * 9.0


func _init(new_who: String) -> void:
	who = new_who
	for part: Sprite2D in [_shadow, _body, _crest, _name, bat]:
		part.texture = Look.sheet
		part.region_enabled = true
		add_child(part)
	_shadow.region_rect = Look.region("fx/shadow")
	_shadow.scale = Vector2(1.7, 0.8)
	_shadow.z_index = -1
	_body.material = Actor.vest()
	_body.centered = false
	_name.region_rect = Look.region("dog/%s/tag" % who)
	_name.scale = Vector2.ONE * 0.74
	_crest.scale = Vector2.ONE * 0.22
	bat.region_rect = Look.region("fx/bat")
	bat.visible = false
	strike("sit0")


func dress(club: String) -> void:
	_body.self_modulate = Look.colour(club)
	_crest.region_rect = Look.region(club + "/crest")


func place(at: Vector2, height: float) -> void:
	position = at
	scale = Vector2.ONE * (height / FULL)


func strike(new_pose: String, new_facing := facing) -> void:
	if new_pose == pose and new_facing == facing:
		return
	pose = new_pose
	facing = new_facing
	var frame: Dictionary = Look.frames["dog/%s/%s" % [who, pose]]
	_body.region_rect = Look.region("dog/%s/%s" % [who, pose])
	_body.offset = Vector2(-frame.r[2] * 0.5, 10.0 - frame.r[3])
	_body.scale.x = facing
	for pair: Array in [[_crest, "crest"], [_name, "tag"], [bat, "mouth"]]:
		pair[0].position = Vector2(frame[pair[1]][0] * facing, frame[pair[1]][1])


func run(distance: float, new_facing: float) -> void:
	_stride = fmod(_stride + distance / 34.0 / scale.x, 4.0)
	strike("run%d" % int(_stride), new_facing)


## Sitting dogs wag.
func _process(delta: float) -> void:
	if pose.begins_with("sit") and not Settings.calm():
		_clock += delta
		strike("sit%d" % int(fmod(_clock, 2.4) < 1.2 and fmod(_clock, 0.3) < 0.15))
