## Every noise in the game. Autoloaded as Sound.
extends Node

const NAMES: Array[String] = ["tick", "press", "pop", "crack", "tink", "thump", "whoosh", "throw", "stamp", "jar", "skid", "good", "off",
	"punch", "ouch", "cheer", "groan", "bell", "sign0", "sign1", "sign2", "sign3", "rally", "win", "lose"]

var _streams := {}
var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _song := AudioStreamPlayer.new()
var _crowd := AudioStreamPlayer.new()


func _ready() -> void:
	for n in NAMES:
		_streams[n] = load("res://assets/audio/%s.ogg" % n)
	for i in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)
	for pair: Array in [[_song, "song"], [_crowd, "crowd"]]:
		var stream: AudioStreamOggVorbis = load("res://assets/audio/%s.ogg" % pair[1])
		stream.loop = true
		pair[0].stream = stream
		add_child(pair[0])
	# The title tune plays on over menus; the ballpark stops dead on pause.
	_song.process_mode = Node.PROCESS_MODE_ALWAYS
	set_levels()


func set_levels() -> void:
	_song.volume_db = linear_to_db(Settings.values.music * 0.7)
	_crowd.volume_db = linear_to_db(Settings.values.effects * 0.32)


func play(what: String, pitch := 1.0) -> void:
	if Settings.values.effects <= 0.0:
		return
	var p := _players[_next]
	_next = (_next + 1) % _players.size()
	p.stream = _streams[what]
	p.pitch_scale = pitch
	p.volume_db = linear_to_db(Settings.values.effects)
	p.play()


## "title", "park" or "" for silence.
func scene(which: String) -> void:
	for pair: Array in [[_song, "title"], [_crowd, "park"]]:
		if pair[1] != which:
			pair[0].stop()
		elif not pair[0].playing:
			pair[0].play()


func buzz(ms: int) -> void:
	if Settings.values.vibration:
		Input.vibrate_handheld(ms)
