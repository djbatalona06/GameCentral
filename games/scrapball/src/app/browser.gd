## The only place that talks to the web page. Everywhere else, Scrapball is just a Godot game.
class_name Browser extends Node

signal hidden_away ## the tab or app went to the background
signal turned(portrait: bool)
signal edges_changed(edges: Vector4) ## notch-safe margins in game units: left, top, right, bottom
signal linked(host: bool, name_of: String)
signal heard(message: Dictionary)
signal dropped
signal dialog_closed
signal file_opened(text: String)
signal asked_to_join ## the page was opened from a join link

const LIVE_EVERY := 3 ## send one live picture in three: 20 a second

var there := OS.has_feature("web")
var testing := false

var _shell: JavaScriptObject
var _bush: JavaScriptObject
var _keep: Array = [] ## callbacks are dropped by the browser unless something holds on to them
var _skip := 0


func start() -> void:
	if not there:
		return
	_shell = JavaScriptBridge.get_interface("scrapball")
	_bush = JavaScriptBridge.get_interface("bush")
	testing = bool(_shell.testing)
	_on(_shell, "onhide", func(_a: Array) -> void: hidden_away.emit())
	_on(_shell, "onturn", func(a: Array) -> void: turned.emit(bool(a[0])))
	_on(_shell, "onedges", func(a: Array) -> void: edges_changed.emit(Vector4(a[0], a[1], a[2], a[3])))
	_on(_shell, "onfile", func(a: Array) -> void: file_opened.emit(str(a[0])))
	_on(_bush, "onopen", func(a: Array) -> void: linked.emit(bool(a[0]), str(a[1])))
	_on(_bush, "onmessage", _hear)
	_on(_bush, "onclose", func(_a: Array) -> void: dropped.emit())
	_on(_bush, "oncancel", func(_a: Array) -> void: dialog_closed.emit())
	_on(_bush, "onjoinlink", func(_a: Array) -> void: asked_to_join.emit())


func _on(thing: JavaScriptObject, event: String, what: Callable) -> void:
	var callback := JavaScriptBridge.create_callback(what)
	_keep.append(callback)
	thing[event] = callback


func ready_to_play() -> void:
	if there:
		_shell.ready()


## Hands the player a file to keep. It stays on this device.
func save_file(name_of: String, text: String) -> void:
	if there:
		_shell.saveFile(name_of, text)


## Lets the player choose a file. What is in it arrives through file_opened.
func pick_file() -> void:
	if there:
		_shell.pickFile()


func calm() -> bool:
	return there and bool(_shell.calm)


func open_bush() -> void:
	if there:
		_bush.show()


func rejoin() -> void:
	if there:
		_bush.again()


func hang_up() -> void:
	if there:
		_bush.hangUp()


func send(message: Dictionary) -> void:
	if not there:
		return
	if message.m == "live":
		_skip = (_skip + 1) % LIVE_EVERY
		if _skip:
			return
	_bush.send(JSON.stringify(message))


func _hear(args: Array) -> void:
	var json := JSON.new()
	if json.parse(str(args[0])) == OK and json.data is Dictionary and json.data.get("m") is String:
		heard.emit(json.data)


## Lets the automatic tests read the screen. Only wired up when the page is opened with ?test=1.
func offer_test_tools(tools: Dictionary) -> void:
	if testing:
		for key: String in tools:
			_on(_shell, key, func(a: Array) -> void: _shell.answer = str(tools[key].callv(a)))
