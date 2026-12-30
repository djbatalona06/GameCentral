## Every full-screen card: title, setup, break, result, pause, help and settings.
## Each function clears the last card and builds a new one; the choices come back through signals.
class_name Screens extends Control

signal chose(what: String, value: Variant)

const HELP := [
	["PLAY BALL", "fx/ball", "Three innings, three outs each. Most runs wins. If it is tied, keep playing until someone is ahead.\n\nYou are the home team: you pitch first and bat last. All eight clubs have their own stats and one special trick."],
	["PITCHING", "fx/target", "Pick a pitch and drag to aim. Then tap three times: WIND UP, SET POWER, and once more when the bar hits the line.\n\nMore power is faster but harder to control. Arms get tired: tap BULLPEN for a fresh one."],
	["FIELDING", "fx/feet", "Tap a position to be that player. Once the ball is hit, SWITCH makes you the player with the arrow: the one who can reach it soonest. Tap again for the next one.\n\nDrag to run. Tap a base to throw there. Tap early and the throw goes as soon as you have the ball."],
	["THE BENCH", "fx/hat", "Every club has three spare players. Tap BENCH before a pitch, pick who comes out, then who goes in: a new hitter, a new runner, or a new fielder. You play as them straight away.\n\nAnyone who comes out stays out."],
	["BATTING", "fx/reticle", "Drag the yellow sight. Once the ball is thrown, a red mark slides to where it is really going. A thin ring rides on the ball: tap SWING when it turns yellow. Let bad pitches go by.\n\nThe CONTACT meter shows how well you hit it. A PERFECT swing cannot be caught or thrown out, unless you tap GO and send a runner too far."],
	["RUNNING", "ui/base_on", "Tap a runner's name, then GO or BACK. Before a pitch you can also tap STEAL.\n\nCAMERA changes where you watch from. Pick a favourite in SETTINGS."],
	["THE DUGOUT", "fx/cap", "Tap SPECTATE any time, batting or fielding. The computer plays for you while you watch and play four little games. Each star makes your bats better:\n\nTEE TOSS power  ·  PINE TAR contact\nSEED SPIT vision  ·  CAP SHUFFLE speed"],
	["FULL SCRAP", "icon/jar", "LOAD UP: three slippery pitches that bend more and miss more.\nLEAN IN: take one on the elbow to reach first.\nTAKE-OUT SLIDE: break up a double play.\n\nEach one fills the GRUDGE bar."],
	["SIGNS & SCRAPS", "icon/sign1", "SIGN LIFT: remember the catcher's signs and you will know the first pitch.\n\nWhen GRUDGE is full, benches clear! Tap as the ring meets the band. First to three wins, and their bats get FIRED UP. Beat the computer and you also get TOUGHNESS: +1 hitting and +1 throwing all game."],
	["BOWEY & DOLLY", "dog/bowey/sit0", "Every club has the same two bat dogs. BOWEY wears a cap and stripes. DOLLY wears a bow and dots. Both wear their name and the club's badge all game.\n\nWhen somebody gets a hit, Bowey runs out and brings back the bat."],
	["CAREER", "ui/check", "Pick a club and play 14 games. The top four go to the playoffs.\n\nWins, runs and home runs fill your progress meter. Every level gives you one upgrade, and some unlock new things to wear."],
	["BUSH CONNECT", "icon/phones", "Two phones near each other can play the same game. One hosts and pitches first. The other joins with a code or by scanning a square.\n\nNo internet? Share one phone's hotspot and pick LINK BY CAMERA."],
	["OFFLINE", "icon/turn", "After one visit online, Scrapball plays without internet.\n\nYour career lives on this phone only. Tap SAVE A COPY on the TROPHIES page to keep a spare."],
]
const CREDITS := "Pictures, music and sounds were made for Scrapball.\n\nAlfa Slab One, by JM Solé, and Barlow Condensed, by Jeremy Tribby: SIL Open Font License 1.1.\nGodot Engine: MIT License. QR squares: qrcode-generator (MIT) and jsQR (Apache 2.0).\nFull licences: licences.txt on this site."

var frame := MarginContainer.new()
var showing := ""
var opened := 0 ## the frame this card went up; its buttons are only in place a moment later

var _shade := ColorRect.new()
var _setup := {}


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	mouse_filter = MOUSE_FILTER_IGNORE
	_shade.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_shade.color = Color(Look.INK, 0.62)
	add_child(_shade)
	frame.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	frame.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(frame)
	clear()


func clear() -> void:
	showing = ""
	_shade.visible = false
	for c in frame.get_children():
		frame.remove_child(c)
		c.queue_free()


func _open(what: String, content: Control, dark := true) -> void:
	clear()
	showing = what
	opened = Engine.get_process_frames()
	_shade.visible = dark
	content.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	frame.add_child(content)


func _pick(button: PrintButton, what: String, value: Variant = null) -> PrintButton:
	button.pressed.connect(func() -> void: chose.emit(what, value))
	return button


func _middle(card: Control) -> CenterContainer:
	var c := CenterContainer.new()
	c.add_child(card)
	return c


# ---------------------------------------------------------------- S-01 title

func title(saved: MatchState, note: String) -> void:
	var page := Control.new()
	for pair: Array in [[Vector2(6, 8), Look.INK], [Vector2.ZERO, Look.STAMP]]:
		var logo := Look.label("SCRAPBALL", 142, pair[1], Look.slab)
		logo.add_theme_color_override("font_outline_color", Look.INK if pair[1] == Look.INK else Look.PAPER)
		logo.add_theme_constant_override("outline_size", 30 if pair[1] == Look.INK else 14)
		logo.position = Vector2(40, 14) + pair[0]
		logo.rotation = -0.02
		page.add_child(logo)
	var tag := PanelContainer.new()
	tag.add_theme_stylebox_override("panel", Look.box("tag", 14, 16))
	tag.add_child(Look.label("Bush-league baseball. Major-league grudges.", 32))
	tag.position = Vector2(54, 184)
	page.add_child(tag)
	var menu := Look.stack(12)
	menu.position = Vector2(46, 262)
	menu.custom_minimum_size.x = 612
	page.add_child(menu)
	if saved:
		var go := _pick(Look.button("CONTINUE", "mustard", 50), "continue")
		go.custom_minimum_size.y = 104
		go.alignment = HORIZONTAL_ALIGNMENT_LEFT
		var where := "FINAL" if saved.phase == MatchState.OVER else "%s OF %d" % ["TOP" if saved.half == 0 else "BOTTOM", saved.inning]
		var info := Look.label("%s %d  ·  %s %d\n%s" % [Data.clubs[saved.clubs[0]].abbr, saved.score[0], Data.clubs[saved.clubs[1]].abbr, saved.score[1], where], 28)
		info.position = Vector2(296, 20)
		go.add_child(info)
		menu.add_child(go)
	for line: Array in [[["PLAY BALL", "play", 46], ["CAREER", "career", 46]], [["PRACTICE", "practice", 36], ["BUSH CONNECT", "bush", 36]], [["HOW TO PLAY", "help", 34], ["SETTINGS", "settings", 34]]]:
		var row := Look.stack(12, true)
		for item: Array in line:
			var big: bool = item[1] in ["play", "career"]
			var b := _pick(Look.button(item[0], "mustard" if item[1] == "play" and not saved else "paper", item[2], "phones" if item[1] == "bush" else ""), item[1])
			b.custom_minimum_size = Vector2(300, 108 if big else 92)
			row.add_child(b)
		menu.add_child(row)
	var foot := Look.label(note if note else "Plays offline after one visit", 28, Look.PAPER, Look.bold)
	foot.add_theme_color_override("font_outline_color", Look.INK)
	foot.add_theme_constant_override("outline_size", 10)
	foot.set_anchors_and_offsets_preset(PRESET_BOTTOM_RIGHT)
	foot.grow_horizontal = GROW_DIRECTION_BEGIN
	foot.grow_vertical = GROW_DIRECTION_BEGIN
	foot.offset_right = -24
	foot.offset_bottom = -14
	page.add_child(foot)
	_open("title", page, false)


## Practice: nothing here is saved and no boosts are kept.
func practice() -> void:
	var card := Look.card()
	var page := Look.stack(14)
	page.custom_minimum_size.x = 760
	card.add_child(page)
	page.add_child(Look.label("PRACTICE", 54, Look.INK, Look.slab))
	page.add_child(Look.label("No score. No saves. Stay as long as you like.", 32))
	var grid := GridContainer.new()
	grid.columns = 2
	for gap in ["h_separation", "v_separation"]:
		grid.add_theme_constant_override(gap, 14)
	for item: Array in [["PITCHING", "practice_half", 0], ["HITTING", "practice_half", 1], ["DUGOUT GAMES", "practice_dugout", null], ["SIGN LIFT", "practice_signs", null]]:
		var b := _pick(Look.button(item[0], "paper", 42), item[1], item[2])
		b.custom_minimum_size = Vector2(373, 130)
		grid.add_child(b)
	page.add_child(grid)
	page.add_child(_wide(_pick(Look.button("BACK"), "title"), 200))
	_open("practice", _middle(card))


# ---------------------------------------------------------------- S-02 setup

func setup(linked: bool) -> void:
	_setup = {"club": Settings.values.club, "foe": Settings.values.foe, "full": Settings.values.full_scrap, "hard": int(Settings.values.difficulty), "slot": "club"}
	_draw_setup(linked)


## Puts a club in the slot being picked. Picking the other side's club swaps the two.
func _pick_club(id: String) -> void:
	var other := "foe" if _setup.slot == "club" else "club"
	if _setup[other] == id:
		_setup[other] = _setup[_setup.slot]
	_setup[_setup.slot] = id


func _draw_setup(linked: bool) -> void:
	var page := Look.stack(12)
	var again := func() -> void: _draw_setup.call_deferred(linked)
	var match_up := Look.stack(16, true)
	for slot: String in ["club", "foe"]:
		if slot == "foe":
			var versus := _heading("VS")
			versus.size_flags_vertical = SIZE_SHRINK_CENTER
			match_up.add_child(versus)
		var club: Dictionary = Data.clubs[_setup[slot]]
		var b := Look.button("", "mustard" if _setup.slot == slot else "paper")
		b.custom_minimum_size.y = 104
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		b.tooltip_text = "Your club" if slot == "club" else "Their club"
		b.pressed.connect(func() -> void: _setup.slot = slot; again.call())
		var row := Look.stack(16, true)
		row.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 8)
		row.add_child(Look.picture(_setup[slot] + "/crest", Vector2(84, 84)))
		var words := Look.stack(-4)
		words.alignment = BoxContainer.ALIGNMENT_CENTER
		words.add_child(Look.label("YOU" if slot == "club" else ("YOUR FRIEND" if linked else "CPU"), 30, Look.INK, Look.bold))
		words.add_child(Look.label(club.name, 31, Look.INK, Look.slab))
		row.add_child(words)
		b.add_child(row)
		match_up.add_child(b)
	page.add_child(match_up)
	page.add_child(_club_facts(Data.clubs[_setup[_setup.slot]]))
	page.add_child(_crests(_setup.club, _setup.foe, func(id: String) -> void: _pick_club(id); again.call()))
	page.add_child(_choices([[true, "FULL SCRAP", "Dirty tricks on. No umpires."], [false, "CLEAN", "No dirty tricks. Just baseball."]], _setup.full,
		func(to: Variant) -> void: _setup.full = to; again.call(), "stamp" if _setup.full else "mustard"))
	page.add_child(_choices([[0, "ROOKIE", "Slow and kind"], [1, "VETERAN", "A fair fight"], [2, "LEGEND", "Fast and mean"]], _setup.hard,
		func(to: Variant) -> void: _setup.hard = to; again.call()))
	page.add_child(Look.space())
	var foot := Look.stack(20, true)
	foot.add_child(_wide(_pick(Look.button("BACK"), "title"), 200))
	foot.add_child(Look.space())
	var start := Look.button("START GAME", "mustard", 46)
	start.pressed.connect(func() -> void: chose.emit("start", _setup))
	foot.add_child(_wide(start, 380))
	page.add_child(foot)
	_open("setup", _inset(page))


## All eight crests in a row. A club already in a slot is painted.
func _crests(mine: String, theirs: String, chosen: Callable) -> BoxContainer:
	var row := Look.stack(8, true)
	for id: String in Data.clubs:
		var b := Look.button("", "mustard" if id == mine else ("stamp" if id == theirs else "paper"))
		b.custom_minimum_size = Vector2(100, 108)
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		b.tooltip_text = Data.clubs[id].name
		b.pressed.connect(chosen.bind(id))
		var crest := Look.picture(id + "/crest", Vector2(88, 88))
		crest.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 9)
		b.add_child(crest)
		row.add_child(b)
	return row


## One question with a few big answers: [[value, name, words], ...]
func _choices(answers: Array, now: Variant, chosen: Callable, kind := "mustard") -> BoxContainer:
	var row := Look.stack(14, true)
	for a: Array in answers:
		var on: bool = a[0] == now
		var b := Look.button("%s\n%s" % [a[1], a[2]], kind if on else "paper", 28, "ui/check" if on else "")
		b.custom_minimum_size.y = 84
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		b.pressed.connect(chosen.bind(a[0]))
		row.add_child(b)
	return row


## What the picked club is good at: its special trick and its four stats out of ten.
func _club_facts(club: Dictionary) -> PanelContainer:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", Look.box("paper", 20, 10))
	var row := Look.stack(24, true)
	card.add_child(row)
	row.add_child(Control.new()) # keeps the words off the paper's edge
	var words := Look.stack(0)
	words.size_flags_horizontal = SIZE_EXPAND_FILL
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.add_child(Look.label(club.style, 34, Look.INK, Look.slab))
	words.add_child(Look.label(club.perk.text, 31, Look.STAMP, Look.bold))
	row.add_child(words)
	var bars := Control.new()
	bars.custom_minimum_size = Vector2(500, 78)
	bars.draw.connect(func() -> void:
		var at := Vector2.ZERO
		for stat: String in club.stats:
			bars.draw_string(Look.bold, at + Vector2(0, 28), stat.to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Look.INK)
			for i in 10:
				bars.draw_rect(Rect2(at + Vector2(82 + i * 16, 8), Vector2(13, 20)), Color(club.color) if i < club.stats[stat] else Color(Look.INK, 0.15))
			at = Vector2(at.x + 258, at.y) if at.x == 0.0 else Vector2(0, at.y + 42))
	row.add_child(bars)
	return card


func _heading(text: String) -> Label:
	return Look.label(text, 48, Look.PAPER, Look.slab)


func _inset(content: Control) -> MarginContainer:
	var m := MarginContainer.new()
	for side in ["left", "right"]:
		m.add_theme_constant_override("margin_" + side, 40)
	for side in ["top", "bottom"]:
		m.add_theme_constant_override("margin_" + side, 18)
	m.mouse_filter = MOUSE_FILTER_IGNORE
	m.add_child(content)
	return m


# ---------------------------------------------------------------- S-04 break and S-07 result

func _line_score(s: Dictionary) -> GridContainer:
	var innings := maxi(Data.tuning.innings, maxi(s.line[0].size(), s.line[1].size()))
	var from := maxi(0, innings - 9)
	var grid := GridContainer.new()
	grid.columns = innings - from + 4
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	var cell := func(text: String, head: bool, wide := 70) -> void:
		var p := PanelContainer.new()
		p.custom_minimum_size = Vector2(wide, 48 if head else 72)
		p.add_theme_stylebox_override("panel", StyleBoxEmpty.new() if head else Look.box("slot", 12, 4))
		var l := Look.label(text, 30 if head else 42, Look.INK, Look.bold)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		p.add_child(l)
		grid.add_child(p)
	cell.call("", true, 270)
	for i in range(from, innings):
		cell.call(str(i + 1), true)
	for h in ["R", "H", "E"]:
		cell.call(h, true, 78)
	for side in 2:
		cell.call(Data.clubs[s.clubs[side]].short, false, 270)
		for i in range(from, innings):
			cell.call(str(int(s.line[side][i])) if i < s.line[side].size() else "", false)
		for n: int in [s.score[side], s.hits[side], s.errors[side]]:
			cell.call(str(n), false, 78)
	return grid


func half_break(s: Dictionary, my_side: int) -> void:
	var card := Look.card()
	var page := Look.stack(20)
	card.add_child(page)
	page.add_child(Look.label("%s %d" % ["TOP" if s.half == 0 else "BOTTOM", s.inning], 58, Look.INK, Look.slab))
	page.add_child(_line_score(s))
	var up: String = Data.batter(s, s.half, s.bat_index[s.half]).name
	var next := "You're up. %s leads off." % up if int(s.half) == my_side else "You're pitching. %s leads off for %s." % [up, Data.clubs[s.clubs[s.half]].short.capitalize()]
	var foot := Look.stack(20, true)
	var note := Look.wrapped(next, 34)
	note.size_flags_horizontal = SIZE_EXPAND_FILL
	note.size_flags_vertical = SIZE_SHRINK_CENTER
	foot.add_child(note)
	var go := _pick(Look.button("CONTINUE", "mustard", 46), "next")
	go.custom_minimum_size.x = 300
	foot.add_child(go)
	page.add_child(foot)
	_open("break", _middle(card))
	_corner_pause()


## earned: what a career game added to the progress meter (see Season.record).
func result(s: Dictionary, my_side: int, earned := {}) -> void:
	var won := 0 if s.score[0] > s.score[1] else 1
	var card := Look.card()
	var page := Look.stack(12)
	card.add_child(page)
	var top := Look.stack(24, true)
	top.add_child(Look.picture(s.clubs[won] + "/crest", Vector2(130, 130)))
	var words := Look.stack(0)
	words.add_child(Look.label("%s WIN" % Data.clubs[s.clubs[won]].short, 50, Look.STAMP, Look.slab))
	words.add_child(Look.label("%d – %d" % [s.score[won], s.score[1 - won]], 98, Look.INK, Look.slab))
	top.add_child(words)
	top.add_child(Look.space())
	var stamp := Look.label("YOU WIN!" if won == my_side else "NEXT TIME!", 44, Look.PAPER, Look.slab)
	var seal := PanelContainer.new()
	seal.add_theme_stylebox_override("panel", Look.box("stamp", 20, 18))
	seal.add_child(stamp)
	seal.size_flags_vertical = SIZE_SHRINK_CENTER
	top.add_child(seal)
	page.add_child(top)
	page.add_child(_line_score(s))
	if earned:
		var sum := "%s %d  ·  RUNS %d  ·  HOME RUNS %d%s" % ["WIN" if earned.won else "LOSS", earned.base, earned.runs, earned.homers, "  ·  RIVALS %d" % earned.rival if earned.rival else ""]
		page.add_child(Look.label("PROGRESS +%d%s" % [earned.gained, "   LEVEL UP!" if earned.levels else ""], 40, Look.STAMP, Look.slab))
		page.add_child(Look.label(sum, 30, Look.INK, Look.bold))
	for line: String in s.highlights if not earned else []:
		var l := Look.label("·  " + line, 30)
		l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		l.custom_minimum_size.x = 700
		page.add_child(l)
	var foot := Look.stack(20, true)
	var home := _pick(Look.button("TITLE"), "quit")
	home.custom_minimum_size.x = 200
	foot.add_child(home)
	foot.add_child(Look.space())
	var again := _pick(Look.button("CAREER" if s.career >= 0 else "PLAY AGAIN", "mustard", 46), "career" if s.career >= 0 else "again")
	again.custom_minimum_size.x = 360
	foot.add_child(again)
	page.add_child(foot)
	_open("result", _middle(card))


func _corner_pause() -> void:
	var holder := Control.new()
	holder.mouse_filter = MOUSE_FILTER_IGNORE
	var b := _pick(Look.button("II", "paper", 46), "pause")
	b.set_anchors_and_offsets_preset(PRESET_TOP_RIGHT)
	b.position = Vector2(-116, 10)
	holder.add_child(b)
	frame.add_child(holder)


# ---------------------------------------------------------------- S-08 pause and small questions

## waiting: what to say instead of RESUME when only the other phone can carry on.
func pause(s: Dictionary, waiting: String, linked: bool) -> void:
	var card := Look.card()
	var page := Look.stack(12)
	page.custom_minimum_size.x = 560
	card.add_child(page)
	page.add_child(Look.label("PAUSED", 58, Look.INK, Look.slab))
	page.add_child(Look.label("%s %d  ·  %s %d   %s %d" % [Data.clubs[s.clubs[0]].abbr, s.score[0], Data.clubs[s.clubs[1]].abbr, s.score[1],
		"TOP" if s.half == 0 else "BOTTOM", s.inning], 36, Look.INK, Look.bold))
	page.add_child(Look.label("%s RULES" % ("FULL SCRAP" if s.full_scrap else "CLEAN"), 30, Look.STAMP if s.full_scrap else Look.BLUE, Look.bold))
	if s.last_play:
		var last := Look.wrapped("Last play: %s" % s.last_play, 30)
		page.add_child(last)
	if waiting:
		page.add_child(Look.wrapped(waiting, 34))
	else:
		page.add_child(_pick(Look.button("RESUME", "mustard", 46), "resume"))
	var row := Look.stack(12, true)
	for pair: Array in [["HOW TO PLAY", "help"], ["SETTINGS", "settings"]]:
		var b := _pick(Look.button(pair[0], "paper", 34), pair[1])
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		row.add_child(b)
	page.add_child(row)
	page.add_child(_pick(Look.button("LEAVE THE GAME" if linked else "QUIT TO TITLE", "paper", 36), "quit"))
	_open("pause", _middle(card))


## A small paper slip with one question and a few answers: [[label, choice, kind], ...]
func ask_slip(name_of: String, text: String, answers: Array) -> void:
	var card := Look.card()
	var page := Look.stack(22)
	page.custom_minimum_size.x = 700
	card.add_child(page)
	page.add_child(Look.wrapped(text, 38))
	var row := Look.stack(16, true)
	for a: Array in answers:
		var b := _pick(Look.button(a[0], a[2], 36), a[1])
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		row.add_child(b)
	page.add_child(row)
	_open(name_of, _middle(card))


# ---------------------------------------------------------------- S-09 help and S-10 settings

func help(page_no := 0) -> void:
	var card := Look.card()
	var page := Look.stack(16)
	page.custom_minimum_size = Vector2(1000, 520)
	card.add_child(page)
	var top := Look.stack(20, true)
	top.add_child(Look.label(HELP[page_no][0], 54, Look.INK, Look.slab))
	top.add_child(Look.space())
	top.add_child(Look.label("%d of %d" % [page_no + 1, HELP.size()], 32))
	page.add_child(top)
	var body := Look.stack(34, true)
	body.size_flags_vertical = SIZE_EXPAND_FILL
	var picture := Look.picture(HELP[page_no][1], Vector2(240, 240))
	if HELP[page_no][1] in ["dog/bowey/sit0", "fx/hat"]:
		picture.material = Actor.vest()
		picture.self_modulate = Look.colour(Settings.values.club)
	body.add_child(picture)
	var text := Look.wrapped(HELP[page_no][2], 35)
	text.size_flags_horizontal = SIZE_EXPAND_FILL
	text.size_flags_vertical = SIZE_SHRINK_CENTER
	body.add_child(text)
	page.add_child(body)
	var foot := Look.stack(16, true)
	foot.add_child(_wide(_pick(Look.button("DONE"), "back"), 200))
	foot.add_child(Look.space())
	if page_no > 0:
		var before := Look.button("BACK")
		before.pressed.connect(func() -> void: help.call_deferred(page_no - 1))
		foot.add_child(_wide(before, 200))
	if page_no < HELP.size() - 1:
		var after := Look.button("NEXT", "mustard", 44)
		after.pressed.connect(func() -> void: help.call_deferred(page_no + 1))
		foot.add_child(_wide(after, 240))
	page.add_child(foot)
	_open("help", _middle(card))


func _wide(b: Control, x: float) -> Control:
	b.custom_minimum_size.x = x
	return b


func settings() -> void:
	var card := Look.card()
	var page := Look.stack(12)
	card.add_child(page)
	page.add_child(Look.label("SETTINGS", 54, Look.INK, Look.slab))
	var sides := Look.stack(44, true)
	page.add_child(sides)
	var left := Look.stack(12)
	var right := Look.stack(12)
	for side: BoxContainer in [left, right]:
		side.custom_minimum_size.x = 540
		sides.add_child(side)
	for pair: Array in [["MUSIC", "music"], ["EFFECTS", "effects"]]:
		var row := Look.stack(10, true)
		var value := Look.label("%d" % roundi(Settings.values[pair[1]] * 10), 44, Look.INK, Look.bold)
		value.custom_minimum_size.x = 60
		value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		value.size_flags_vertical = SIZE_SHRINK_CENTER
		var turn := func(by: float) -> void:
			Settings.put(pair[1], clampf(snappedf(Settings.values[pair[1]] + by, 0.1), 0.0, 1.0))
			value.text = "%d" % roundi(Settings.values[pair[1]] * 10)
			Sound.set_levels()
			Sound.play("tick")
		row.add_child(_row_name(pair[0]))
		for step: Array in [["–", -0.1], [null, 0.0], ["+", 0.1]]:
			if step[0] == null:
				row.add_child(value)
				continue
			var b := Look.button(step[0], "paper", 48)
			b.pressed.connect(func() -> void: turn.call(step[1]))
			row.add_child(b)
		left.add_child(row)
	for pair: Array in [["REDUCE MOTION", "reduce_motion", left], ["VIBRATION", "vibration", left], ["SHOW WHERE PITCHES GO", "ball_marker", right]]:
		var on: bool = Settings.values[pair[1]]
		_setting(pair[2], pair[0], "ON" if on else "OFF", on, func() -> void: Settings.put(pair[1], not on))
	for pair: Array in [["PITCHING CAMERA", "pitch_view", Cam.PITCHING], ["BATTING CAMERA", "bat_view", Cam.BATTING]]:
		var now: String = Settings.values[pair[1]]
		_setting(right, pair[0], Data.field.views[now].label, false, func() -> void: Settings.put(pair[1], pair[2][(pair[2].find(now) + 1) % pair[2].size()]))
	var cities: Array = Stage.CITIES.keys()
	_setting(right, "CITY BEHIND THE PARK", Stage.CITIES[Settings.values.city], false, func() -> void: Settings.put("city", cities[(cities.find(Settings.values.city) + 1) % cities.size()]))
	var foot := Look.stack(16, true)
	foot.add_child(_wide(_pick(Look.button("DONE", "mustard", 42), "back"), 240))
	foot.add_child(Look.space())
	var credits := Look.button("CREDITS & LICENCES", "paper", 34)
	credits.pressed.connect(func() -> void: _credits.call_deferred())
	foot.add_child(credits)
	page.add_child(foot)
	_open("settings", _middle(card))


## One line of the settings: a name, and a button that changes it.
func _setting(into: Control, name_of: String, value: String, on: bool, change: Callable) -> void:
	var row := Look.stack(10, true)
	row.add_child(_row_name(name_of))
	var b := Look.button(value, "mustard" if on else "paper", 40 if value.length() < 5 else 28, "ui/check" if on else "")
	b.custom_minimum_size.x = 262
	b.pressed.connect(func() -> void: change.call(); settings.call_deferred())
	row.add_child(b)
	into.add_child(row)


func _row_name(text: String) -> Label:
	var l := Look.label(text, 34, Look.INK, Look.bold)
	l.size_flags_horizontal = SIZE_EXPAND_FILL
	l.size_flags_vertical = SIZE_SHRINK_CENTER
	return l


func _credits() -> void:
	var card := Look.card()
	var page := Look.stack(20)
	page.custom_minimum_size.x = 960
	card.add_child(page)
	page.add_child(Look.label("CREDITS", 54, Look.INK, Look.slab))
	page.add_child(Look.wrapped(CREDITS, 32))
	var done := Look.button("DONE", "mustard", 42)
	done.pressed.connect(func() -> void: settings.call_deferred())
	page.add_child(done)
	_open("settings", _middle(card))


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and showing in ["help", "settings"]:
		chose.emit("back", null)
