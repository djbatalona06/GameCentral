## The career pages: pick a club, then TEAM, SCHEDULE, RANKINGS and TROPHIES.
## The rules live in src/core/season.gd. This file draws them and saves after every change.
class_name Career extends Screens

signal play(next: MatchState, fresh: bool)
signal left
signal save_failed

const TABS: Array[String] = ["TEAM", "SCHEDULE", "RANKINGS", "TROPHIES"]

var browser: Browser
var season: Season = null

var _tab := "TEAM"
var _waiting: MatchState = null ## a career match that was left half way


## Opens whichever page makes sense. A match that finished just as the app closed is counted here.
func enter() -> void:
	season = SaveStore.load_career()
	_waiting = SaveStore.load_game(SaveStore.CAREER_MATCH)
	if season == null:
		_new_page()
		return
	if _waiting and (_waiting.phase == MatchState.OVER or _waiting.career != season.game_id() or _waiting.clubs[1] != season.club):
		record(_waiting)
		_waiting = null
	home("TROPHIES" if season.over() else "TEAM")


## Counts a finished match and says what it earned, or {} if it was already counted.
func record(s: MatchState) -> Dictionary:
	if season == null:
		season = SaveStore.load_career()
	var got := season.record(s) if season else {}
	if got.is_empty() or _keep(): # a match is only thrown away once the career that counted it is safe
		SaveStore.forget_career_match()
	return got


func _keep() -> bool:
	Look.kits = season.kit()
	var safe := SaveStore.write_career(season)
	if not safe:
		save_failed.emit()
	return safe


# ---------------------------------------------------------------- a new career

func _new_page() -> void:
	Look.kits = {}
	_setup = {"club": Settings.values.club, "full": true, "hard": 1}
	_draw_new()


func _draw_new() -> void:
	var again := func() -> void: _draw_new.call_deferred()
	var club: Dictionary = Data.clubs[_setup.club]
	var page := Look.stack(8)
	page.add_child(_heading("PICK YOUR CLUB"))
	page.add_child(_crests(_setup.club, "", func(id: String) -> void: _setup.club = id; again.call()))
	var card := Look.card(16)
	var row := Look.stack(22, true)
	card.add_child(row)
	row.add_child(Look.picture(_setup.club + "/crest", Vector2(120, 120)))
	var words := Look.stack(2)
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.size_flags_horizontal = SIZE_EXPAND_FILL
	words.add_child(Look.label(club.name, 40, Look.INK, Look.slab))
	words.add_child(Look.label(club.perk.text, 30))
	words.add_child(Look.label("Rival: %s" % Data.clubs[club.rival].name, 30, Look.STAMP, Look.bold))
	row.add_child(words)
	var bars := Look.stack(8)
	bars.alignment = BoxContainer.ALIGNMENT_CENTER
	for pair: Array in [["BATS", ["power", "contact"]], ["LEGS", ["speed"]], ["GLOVES", ["glove", "arm"]]]:
		var line := Look.stack(12, true)
		var name_of := Look.label(pair[0], 28, Look.INK, Look.bold)
		name_of.custom_minimum_size.x = 100
		line.add_child(name_of)
		line.add_child(_bar(inverse_lerp(0.35, 0.8, Season._mean(_setup.club, pair[1])), Vector2(230, 30), Look.BLUE))
		bars.add_child(line)
	row.add_child(bars)
	page.add_child(card)
	page.add_child(_choices([[true, "FULL SCRAP", "Dirty tricks on. No umpires."], [false, "CLEAN", "No dirty tricks. Just baseball."]], _setup.full,
		func(to: Variant) -> void: _setup.full = to; again.call(), "stamp" if _setup.full else "mustard"))
	page.add_child(_choices([[0, "ROOKIE", "Slow and kind"], [1, "VETERAN", "A fair fight"], [2, "LEGEND", "Fast and mean"]], _setup.hard,
		func(to: Variant) -> void: _setup.hard = to; again.call()))
	var foot := Look.stack(20, true)
	foot.add_child(_wide(_tap(Look.button("BACK"), left.emit), 180))
	foot.add_child(_wide(_tap(Look.button("RESTORE A COPY", "paper", 34), browser.pick_file), 270))
	foot.add_child(Look.space())
	foot.add_child(_wide(_tap(Look.button("START CAREER", "mustard", 46), _begin), 380))
	page.add_child(foot)
	_open("new", _inset(page))


func _begin() -> void:
	SaveStore.forget_career_match()
	_waiting = null
	season = Season.start(randi(), _setup.club, _setup.full, _setup.hard)
	_keep()
	home("TEAM")


# ---------------------------------------------------------------- the home page

func home(tab := _tab) -> void:
	_tab = tab
	Look.kits = season.kit()
	var page := Look.stack(12)
	page.add_child(_top())
	var tabs := Look.stack(10, true)
	for name_of in TABS:
		var b := _tap(Look.button(name_of, "mustard" if name_of == tab else "paper", 34), func() -> void: home.call_deferred(name_of))
		b.custom_minimum_size.y = 76
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		tabs.add_child(b)
	page.add_child(tabs)
	var body: Control = [_team, _schedule, _rankings, _trophies][TABS.find(tab)].call()
	body.size_flags_vertical = SIZE_EXPAND_FILL
	page.add_child(body)
	var foot := Look.stack(20, true)
	foot.add_child(_wide(_tap(Look.button("TITLE"), left.emit), 180))
	foot.add_child(Look.space())
	var next := _heading("")
	next.add_theme_font_size_override("font_size", 34)
	next.size_flags_vertical = SIZE_SHRINK_CENTER
	foot.add_child(next)
	if season.over():
		foot.add_child(_wide(_tap(Look.button("START YEAR %d" % (season.year + 1), "mustard", 44), func() -> void:
			season.next_year()
			_keep()
			home.call_deferred("TEAM")), 400))
	else:
		var foe := season.opponent()
		next.text = "%s %s" % ["RIVALS!" if season.is_rival(foe) else "NEXT:", Data.clubs[foe].short]
		foot.add_child(_wide(_tap(Look.button("CONTINUE GAME" if _waiting else "PLAY NEXT GAME", "mustard", 44), func() -> void:
			play.emit(_waiting if _waiting else season.next_match(randi()), _waiting == null)), 400))
	page.add_child(foot)
	_open("career", _inset(page))


func _top() -> Control:
	var top := Look.stack(18, true)
	top.add_child(Look.picture(season.club + "/crest", Vector2(100, 100)))
	var words := Look.stack(0)
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.add_child(Look.label(Data.clubs[season.club].name, 40, Look.PAPER, Look.slab))
	var row: Array = season.table[Season.row_of(season.club)]
	var when: String = {"season": "GAME %d OF %d" % [season.played + 1, Data.career.games], "semi": "SEMI-FINAL", "final": "THE FINAL", "over": "SEASON OVER"}[season.stage()]
	words.add_child(_printed("YEAR %d  ·  %s  ·  WON %d LOST %d" % [season.year, when, row[Season.WON], row[Season.LOST]]))
	top.add_child(words)
	top.add_child(Look.space())
	var meter := Look.stack(4)
	meter.alignment = BoxContainer.ALIGNMENT_CENTER
	var into: int = season.progress % int(Data.career.level)
	meter.add_child(_printed("LEVEL %d  ·  %d TO GO" % [season.level(), int(Data.career.level) - into]))
	meter.add_child(_bar(into / float(Data.career.level), Vector2(330, 34), Look.STAMP))
	top.add_child(meter)
	return top


## Light words with an ink edge, readable over the ballpark.
static func _printed(text: String) -> Label:
	var l := Look.label(text, 30, Look.PAPER, Look.bold)
	l.add_theme_color_override("font_outline_color", Look.INK)
	l.add_theme_constant_override("outline_size", 10)
	return l


## A paper strip filled up to a share of its width.
static func _bar(share: float, size_of: Vector2, colour: Color) -> Control:
	var back := Panel.new()
	back.custom_minimum_size = size_of
	back.size_flags_vertical = SIZE_SHRINK_CENTER
	back.mouse_filter = MOUSE_FILTER_IGNORE
	back.add_theme_stylebox_override("panel", Look.box("slot", 12, 4))
	var fill := ColorRect.new()
	fill.color = colour
	fill.position = Vector2(5, 5)
	fill.size = Vector2((size_of.x - 10) * clampf(share, 0.0, 1.0), size_of.y - 10)
	fill.mouse_filter = MOUSE_FILTER_IGNORE
	back.add_child(fill)
	return back


func _tap(b: PrintButton, what: Callable) -> PrintButton:
	b.pressed.connect(what)
	return b


# ---------------------------------------------------------------- TEAM: upgrades and apparel

func _team() -> Control:
	var both := Look.stack(14, true)
	var left_card := Look.card(16)
	left_card.size_flags_horizontal = SIZE_EXPAND_FILL
	var ups := Look.stack(8)
	left_card.add_child(ups)
	var spare := season.tokens()
	ups.add_child(Look.label("UPGRADES  ·  %s" % ("%d TO SPEND" % spare if spare else "LEVEL UP TO EARN ONE"), 30, Look.STAMP if spare else Look.INK, Look.bold))
	for i in 5:
		var full: bool = season.upgrades[i] >= Data.career.upgrade_max
		var b := _tap(Look.button("", "mustard" if spare and not full else "paper"), func() -> void:
			if season.upgrade(i):
				Sound.play("win")
				_keep()
				home.call_deferred())
		b.tooltip_text = "Upgrade " + Data.career.upgrades[i].to_lower()
		b.disabled = full or not spare
		b.custom_minimum_size.y = 58
		b.size_flags_vertical = SIZE_EXPAND_FILL
		var row := Look.stack(12, true)
		row.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 12)
		row.offset_top = 0
		row.offset_bottom = -6
		row.offset_right = -20
		row.add_child(_row_name(Data.career.upgrades[i]))
		for n in int(Data.career.upgrade_max):
			row.add_child(_bar(1.0 if n < season.upgrades[i] else 0.0, Vector2(42, 28), Look.BLUE))
		var sign_of := Look.label("MAX" if full else "+1", 34, Look.INK, Look.bold)
		sign_of.custom_minimum_size.x = 64
		sign_of.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		sign_of.size_flags_vertical = SIZE_SHRINK_CENTER
		row.add_child(sign_of)
		b.add_child(row)
		ups.add_child(b)
	both.add_child(left_card)

	var right_card := Look.card(16)
	var kit := Look.stack(14, true)
	right_card.add_child(kit)
	var stand := Control.new()
	stand.custom_minimum_size = Vector2(170, 320)
	for i in 2: # a hitter from the side and one from the front, so every item shows
		var a := Actor.new()
		a.dress(season.club, Data.player(season.club, 3 + i))
		a.strike(["stance", "ready"][i], 1.0)
		a.place(Vector2(82, 162 + 164 * i), 142)
		stand.add_child(a)
	kit.add_child(stand)
	var choices := Look.stack(8)
	kit.add_child(choices)
	choices.add_child(Look.label("JERSEY", 30, Look.INK, Look.bold))
	var paints := GridContainer.new()
	paints.columns = 4
	for gap in ["h_separation", "v_separation"]:
		paints.add_theme_constant_override(gap, 8)
	for i in Data.career.colors.size():
		var c: Array = Data.career.colors[i]
		paints.add_child(_unlock("", c[0], c[2], season.color == i, func() -> bool: return season.paint(i), Color(c[1] if c[1] else Data.clubs[season.club].color)))
	choices.add_child(paints)
	choices.add_child(Look.label("EXTRAS", 30, Look.INK, Look.bold))
	var extras := Look.stack(8, true)
	for item: Array in Data.career.wear:
		extras.add_child(_unlock(item[1], item[1], item[2], item[0] in season.wear, func() -> bool: return season.dress(item[0])))
	choices.add_child(extras)
	both.add_child(right_card)
	return both


## Something to wear: a button when it is earned, the level it needs when it is not.
func _unlock(text: String, name_of: String, level: int, on: bool, change: Callable, swatch := Color.TRANSPARENT) -> PrintButton:
	var locked := season.level() < level
	var b := _tap(Look.button("LEVEL %d" % level if locked else text, "mustard" if on else "paper", 26), func() -> void:
		if change.call():
			_keep()
			home.call_deferred())
	b.tooltip_text = name_of
	b.disabled = locked
	b.custom_minimum_size = Vector2(112, 72) if swatch.a else Vector2(152, 72)
	if swatch.a and not locked:
		var patch := ColorRect.new()
		patch.color = swatch
		patch.mouse_filter = MOUSE_FILTER_IGNORE
		patch.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 13)
		patch.offset_right -= 7
		patch.offset_bottom -= 6
		b.add_child(patch)
	return b


# ---------------------------------------------------------------- SCHEDULE

func _schedule() -> Control:
	var grid := GridContainer.new()
	grid.columns = 8
	for gap in ["h_separation", "v_separation"]:
		grid.add_theme_constant_override(gap, 8)
	var foes := season.schedule()
	for i in 16:
		var known: bool = i < foes.size() or i < season.results.size() or i == season.played and not season.over()
		var foe: String = season.results[i][0] if i < season.results.size() else (foes[i] if i < foes.size() else (season.opponent() if known else ""))
		var rival := foe and season.is_rival(foe)
		var now := i == season.played and not season.over()
		var slip := PanelContainer.new()
		slip.size_flags_horizontal = SIZE_EXPAND_FILL
		slip.size_flags_vertical = SIZE_EXPAND_FILL
		slip.add_theme_stylebox_override("panel", Look.box("mustard" if now else "paper", 20, 8))
		var words := Look.stack(0)
		words.alignment = BoxContainer.ALIGNMENT_CENTER
		slip.add_child(words)
		var score := ""
		if i < season.results.size():
			var r: Array = season.results[i]
			score = "%s %d–%d" % ["WON" if r[1] > r[2] else "LOST", r[1], r[2]]
		for line: Array in [["GAME %d" % (i + 1) if i < 14 else ["SEMI", "FINAL"][i - 14], 24, Look.INK], [], [score if score else ("NEXT" if now else ("RIVALS" if rival else ("TOP 4" if i == 14 else ("" if known else "WINNERS")))), 28, Look.STAMP if score.begins_with("LOST") or rival and not score else Look.INK]]:
			if line.is_empty():
				words.add_child(Look.picture(foe + "/crest" if foe else "ui/base", Vector2(82, 82)))
				continue
			var l := Look.label(line[0], line[1], line[2], Look.bold)
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			words.add_child(l)
		grid.add_child(slip)
	return grid


# ---------------------------------------------------------------- RANKINGS

func _rankings() -> Control:
	var card := Look.card(12)
	var rows := Look.stack(1)
	card.add_child(rows)
	var order := season.ranking()
	var most := 1
	for row: Array in season.table:
		most = maxi(most, row[Season.POINTS])
	rows.add_child(_rank_row(["", "", "CLUB", "WON", "LOST", "RUNS", "HOMERS", "PROGRESS"], Look.INK))
	for i in order.size():
		var id: String = order[i]
		var row: Array = season.table[Season.row_of(id)]
		var line := _rank_row([str(i + 1), id, Data.clubs[id].short, row[Season.WON], row[Season.LOST], row[Season.RUNS], row[Season.HOMERS], row[Season.POINTS]],
			Look.STAMP if id == season.club else Look.INK)
		line.add_child(_bar(row[Season.POINTS] / float(most), Vector2(420, 24), Look.STAMP if id == season.club else Look.BLUE))
		rows.add_child(line)
		if i == 3:
			var cut := ColorRect.new() # the top four go to the playoffs
			cut.color = Look.INK
			cut.custom_minimum_size.y = 3
			rows.add_child(cut)
	var c: Dictionary = Data.career
	rows.add_child(Look.label("Win %d  ·  Loss %d  ·  Each run %d (up to %d runs)  ·  Each home run %d  ·  Beat your rival %d.  Top 4 go to the playoffs." % [c.win, c.loss, c.run, c.max_runs, c.homer, c.rival_win], 25))
	return card


func _rank_row(cells: Array, colour: Color) -> BoxContainer:
	var line := Look.stack(8, true)
	line.size_flags_vertical = SIZE_EXPAND_FILL
	for i in cells.size():
		var cell: Control = Look.picture(cells[i] + "/crest", Vector2(38, 28)) if i == 1 and cells[i] else Look.label(str(cells[i]), 24 if colour == Look.INK and str(cells[2]) == "CLUB" else 27, colour, Look.bold)
		cell.custom_minimum_size.x = [28, 40, 230, 78, 78, 84, 110, 120][i]
		cell.size_flags_vertical = SIZE_SHRINK_CENTER
		if cell is Label and i > 2:
			cell.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		line.add_child(cell)
	return line


# ---------------------------------------------------------------- TROPHIES and safe keeping

func _trophies() -> Control:
	var both := Look.stack(14, true)
	var shelf := Look.card(18)
	shelf.size_flags_horizontal = SIZE_EXPAND_FILL
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	shelf.add_child(scroll)
	var list := Look.stack(12)
	list.size_flags_horizontal = SIZE_EXPAND_FILL
	scroll.add_child(list)
	var years := season.trophies.duplicate()
	years.reverse()
	for t: Dictionary in years:
		list.add_child(Look.label("YEAR %d  ·  WON %d LOST %d  ·  %s" % [t.year, t.won, t.lost, ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH"][clampi(t.place - 1, 0, 7)]], 34, Look.INK, Look.bold))
		list.add_child(Look.label("Champions: %s" % Data.clubs[t.champion].name, 28))
		var won := HFlowContainer.new()
		won.mouse_filter = MOUSE_FILTER_IGNORE
		for a: String in t.awards:
			var badge := PanelContainer.new()
			badge.mouse_filter = MOUSE_FILTER_IGNORE
			badge.add_theme_stylebox_override("panel", Look.box("mustard" if a != "CHAMPIONS" else "stamp", 20, 10))
			badge.add_child(Look.label(a, 28, Look.PAPER if a == "CHAMPIONS" else Look.INK, Look.bold))
			won.add_child(badge)
		if t.awards.is_empty():
			won.add_child(Look.label("No trophies. There is always next year.", 28))
		list.add_child(won)
	if years.is_empty():
		list.add_child(Look.label("TROPHY SHELF", 34, Look.INK, Look.bold))
		list.add_child(Look.wrapped("Empty, for now. Finish a season to win trophies: champions, best record, most runs, most home runs, best slugger, best ace, and beating your rival twice.", 32))
	both.add_child(shelf)
	var side := Look.card(18)
	var page := Look.stack(8)
	page.custom_minimum_size.x = 400
	side.add_child(page)
	page.add_child(Look.label("THIS YEAR'S BEST", 32, Look.INK, Look.bold))
	var slugger := season.slugs.find(season.slugs.max())
	var ace := season.ks.find(season.ks.max())
	page.add_child(Look.label("%s: %d home runs\n%s: %d strikeouts" % [Data.player(season.club, slugger).name, season.slugs[slugger], Data.staff(season.club)[ace].name, season.ks[ace]], 30))
	page.add_child(Look.space())
	page.add_child(_tap(Look.button("SAVE A COPY", "paper", 32), func() -> void: browser.save_file("scrapball-%s-year-%d.json" % [season.club, season.year], season.to_text())))
	var pair := Look.stack(8, true)
	for item: Array in [["RESTORE", browser.pick_file], ["NEW CAREER", _ask_new]]:
		var b := _tap(Look.button(item[0], "paper", 32), item[1])
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		pair.add_child(b)
	page.add_child(pair)
	for b: Control in [page.get_child(3), pair.get_child(0), pair.get_child(1)]:
		b.custom_minimum_size.y = 84
	both.add_child(side)
	return both


func _ask_new() -> void:
	_question("Start over? This career and its trophies will be replaced. You can save a copy first.", "START OVER", _new_page)


## A backup file came back. Nothing changes until it has been checked and the player has said yes.
func restore(text: String) -> void:
	if showing not in ["career", "new"]:
		return
	var copy := Season.from_text(text)
	if copy == null:
		_question("That file is not a Scrapball career, or it is damaged. Nothing was changed.", "", Callable())
	else:
		_question("Restore %s, year %d, level %d?%s" % [Data.clubs[copy.club].name, copy.year, copy.level(), " It replaces the career on this phone." if season else ""], "RESTORE IT", func() -> void:
			season = copy
			SaveStore.forget_career_match()
			_waiting = null
			_keep()
			home("TEAM"))


func _question(text: String, yes: String, then: Callable) -> void:
	var back := func() -> void: home() if season else _new_page()
	var card := Look.card()
	var page := Look.stack(22)
	page.custom_minimum_size.x = 740
	card.add_child(page)
	page.add_child(Look.wrapped(text, 38))
	var row := Look.stack(16, true)
	for item: Array in [["CANCEL" if yes else "OK", back], [yes, then]]:
		if item[0]:
			var b := _tap(Look.button(item[0], "paper" if item[0] == "CANCEL" else "mustard", 38), func() -> void: item[1].call_deferred())
			b.size_flags_horizontal = SIZE_EXPAND_FILL
			row.add_child(b)
	page.add_child(row)
	_open("question", _middle(card))
