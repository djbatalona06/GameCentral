## Colours, fonts, pictures and ready-made controls, so every screen looks printed by the same press.
class_name Look

const INK := Color("1B211C")
const PAPER := Color("F5E6C4")
const MUSTARD := Color("F2B632")
const STAMP := Color("B43C22")
const BLUE := Color("2C7E8F")

static var sheet: Texture2D = load("res://assets/atlas.png")
static var frames: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/atlas.json"))
static var slab: Font = load("res://assets/fonts/alfa-slab-one.woff2")
static var semi: Font = load("res://assets/fonts/barlow-condensed-600.woff2")
static var bold: Font = load("res://assets/fonts/barlow-condensed-700.woff2")
static var kits := {} ## club -> {color, wear}: what a career club has changed about its uniform
static var _art := {}
static var _boxes := {}


static func colour(club: String) -> Color:
	return Color(kits.get(club, Data.clubs[club]).color)


static func region(name: String) -> Rect2:
	var r: Array = frames[name].r
	return Rect2(r[0], r[1], r[2], r[3])


static func art(name: String) -> AtlasTexture:
	if not _art.has(name):
		var a := AtlasTexture.new()
		a.atlas = sheet
		a.region = region(name)
		_art[name] = a
	return _art[name]


## A stretchy printed panel. edge = how much border to keep sharp, pad = space inside it.
static func box(name: String, edge := 20.0, pad := 14.0) -> StyleBoxTexture:
	var key := "%s %s %s" % [name, edge, pad]
	if not _boxes.has(key):
		var b := StyleBoxTexture.new()
		b.texture = sheet
		b.region_rect = region("ui/" + name)
		b.set_texture_margin_all(edge)
		b.set_content_margin_all(pad)
		if name in ["paper", "mustard", "stamp", "card"]: # the printed shadow eats into these two sides
			b.content_margin_right = pad + 9
			b.content_margin_bottom = pad + 7
		_boxes[key] = b
	return _boxes[key]


static func label(text: String, size := 32, colour := INK, font: Font = semi) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", font)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	l.add_theme_constant_override("line_spacing", -2)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func wrapped(text: String, size := 32, colour := INK) -> Label:
	var l := label(text, size, colour)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


static func picture(name: String, size := Vector2(64, 64)) -> TextureRect:
	var p := TextureRect.new()
	p.texture = art(name)
	p.custom_minimum_size = size
	p.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	p.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


static func button(text: String, kind := "paper", size := 38, icon := "") -> PrintButton:
	var b := PrintButton.new()
	b.text = text
	b.setup(kind, size, icon)
	return b


static func card(pad := 30.0) -> PanelContainer:
	var c := PanelContainer.new()
	c.add_theme_stylebox_override("panel", box("card", 30, pad))
	return c


static func stack(gap := 14, across := false) -> BoxContainer:
	var b: BoxContainer = HBoxContainer.new() if across else VBoxContainer.new()
	b.add_theme_constant_override("separation", gap)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


static func space() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c
