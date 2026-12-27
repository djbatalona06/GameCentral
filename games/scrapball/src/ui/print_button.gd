## A chunky paper button that works with two thumbs at once.
## Godot's own buttons only follow the first finger, so touches are handled here instead.
class_name PrintButton extends Button

var on_down := false ## act the instant it is touched, for swings and throws
var kind := ""

var _finger := -1


func setup(new_kind: String, size_px := 38, icon_name := "") -> void:
	custom_minimum_size = Vector2(96, 96)
	add_theme_font_override("font", Look.bold)
	add_theme_font_size_override("font_size", size_px)
	add_theme_constant_override("icon_max_width", 60)
	add_theme_stylebox_override("disabled", Look.box("off", 14, 14))
	var ring := StyleBoxFlat.new()
	ring.draw_center = false
	ring.set_border_width_all(5)
	ring.border_color = Look.BLUE
	ring.set_expand_margin_all(3)
	add_theme_stylebox_override("focus", ring)
	if icon_name:
		icon = Look.art(icon_name if "/" in icon_name else "icon/" + icon_name)
	paint(new_kind)


func paint(new_kind: String) -> void:
	if new_kind == kind:
		return
	kind = new_kind
	var words := Look.PAPER if kind == "stamp" else Look.INK
	for state in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		add_theme_color_override(state, words)
	add_theme_color_override("font_disabled_color", Color(Look.INK, 0.62))
	add_theme_stylebox_override("hover", Look.box(kind))
	add_theme_stylebox_override("pressed", Look.box(kind + "_down"))
	_sink(false)


func _sink(down: bool) -> void:
	add_theme_stylebox_override("normal", Look.box(kind + ("_down" if down else "")))


func _ready() -> void:
	if on_down:
		action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS
	focus_mode = Control.FOCUS_NONE if on_down else Control.FOCUS_ALL
	button_down.connect(func() -> void: Sound.play("press"))
	# A button hidden or switched off under a finger must not stay pushed in.
	visibility_changed.connect(_let_go)


func _let_go() -> void:
	if _finger >= 0 and not is_visible_in_tree():
		_finger = -1
		_sink(false)


func _gui_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		accept_event()
		if event.pressed and not disabled and _finger < 0:
			_finger = event.index
			_sink(true)
			button_down.emit()
			if on_down:
				pressed.emit()
		elif not event.pressed and event.index == _finger:
			_finger = -1
			_sink(false)
			button_up.emit()
			if not on_down and not disabled and Rect2(Vector2.ZERO, size).grow(24).has_point(event.position):
				pressed.emit()
	elif event is InputEventScreenDrag or event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		accept_event()
