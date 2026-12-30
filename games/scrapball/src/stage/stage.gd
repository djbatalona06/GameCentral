## The pop-up-book ballpark. Shows what it is told and decides nothing about the game.
class_name Stage extends Node2D

signal replay_done

## The skylines, and what each is called. "home" means whichever one the home club plays under.
const CITIES := {"home": "HOME CLUB'S CITY", "new_york": "NEW YORK", "chicago": "CHICAGO", "san_francisco": "SAN FRANCISCO", "london": "LONDON", "tokyo": "TOKYO", "scrap": "SCRAP TOWN"}
const SWINGING := ["cut", "swing", "sweep", "follow"]

var state := {} ## the last saved state we were shown
var tags: Array[Tag] = [] ## one per fielding spot
var runner_tags: Array[Tag] = []
var tags_wanted := false
var picked_runner := -1 ## lineup slot
var snapshot := {}
var far_away := false ## following another phone, so smooth the gaps between its updates
var flight := {}
var flight_time := 0.0
var target := Sprite2D.new()
var band := Sprite2D.new()
var ring := Sprite2D.new()
var screen := Vector2(1280, 720) ## how much room the window has, in stage pixels at normal size
var swing_window := 0.0 ## more than 0 draws the timing ring on the pitch; seconds either side that still count
var window := Rect2() ## set while the field is shown small, through the dugout's window
var close_up := false ## lean in on the plate while the player is batting
var tantrum: Tantrum = null ## somebody is taking a strikeout badly
var alt := Sprite2D.new() ## the arrow over whoever SWITCH would take

var _bodies := Node2D.new()
var _fielders: Array[Actor] = []
var _runners: Array[Actor] = [] ## 0 is whoever is batting
var _runner_at := {} ## slot -> how far round the bases we are showing them
var _spots: Array[Vector2] = []
var _busy: Array[float] = [] ## how long each fielder holds a catch or throw pose
var _ball := Sprite2D.new()
var _ball_shadow := Sprite2D.new()
var _halo := Node2D.new() ## the timing ring: rides on the ball and closes onto it at the plate
var _trail: Array[Sprite2D] = []
var _ball_at := Vector3.ZERO
var _feet := Sprite2D.new()
var _zone := Node2D.new()
var _city := Sprite2D.new()
var _park := Park.new()
var _dogs: Array[Dog] = [] ## the away club's Bowey and Dolly, then the home club's
var _errand: Tween ## Bowey going to get the bat
var _dropped := Sprite2D.new()
var _dropped_at := Vector2.ZERO ## in feet
var _on_deck := Actor.new()
var _circle := Sprite2D.new()
var _nobody_home := false ## behind the title there is no next hitter
var _pictures := {} ## cities already loaded
var _mitt := Sprite2D.new()
var _marks := Marks.new()
var _film: Array = [] ## this play's snapshots, kept for a home run replay
var _film_at := -1.0
var _excited := 0.0
var _clock := 0.0
var _shake := 0.0
var _puffs: Array[Sprite2D] = []
var _held := -1
var _picked_up := false ## somebody has had the ball this play
var _steal := 0
var _leads := {} ## slot -> where a runner waits for the pitch
var _walk: Tween ## a new batter on the way to the plate
var _late := 0.0 ## how many feet they still have to go
var _ready_once := false ## the camera has been put somewhere
var _hurry := 0.0 ## how fast the camera is gliding. It sets off gently
var _zoom := 1.0
var _focus := Vector2(640, 360)


func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_city.centered = false
	for scenery: Node2D in [_city, _park]:
		scenery.z_index = -2 # under the players' shadows, which sit at -1
		add_child(scenery)
	_cut(_feet, "fx/feet", self)
	_cut(_circle, "fx/deck", self)
	_circle.z_index = -1
	_cut(_dropped, "fx/bat", self)
	_cut(_ball_shadow, "fx/shadow", self)
	_bodies.y_sort_enabled = true
	add_child(_bodies)
	for i in 13:
		var a := Actor.new()
		_bodies.add_child(a)
		if i < 9:
			_fielders.append(a)
			_spots.append(Data.spot(i))
			_busy.append(0.0)
		else:
			_runners.append(a)
	for i in 4:
		_dogs.append(Dog.new(["bowey", "dolly"][i % 2]))
		_bodies.add_child(_dogs[i])
	_on_deck.modulate.a = 0.0
	_bodies.add_child(_on_deck)
	_zone.draw.connect(_draw_zone)
	add_child(_zone)
	_cut(_mitt, "fx/mitt", self)
	for i in 5:
		var s := Sprite2D.new()
		_cut(s, "fx/ball", self)
		s.modulate.a = 0.34 - i * 0.06
		_trail.append(s)
	_cut(_ball, "fx/ball", self)
	_halo.draw.connect(_draw_halo)
	add_child(_halo)
	for i in 8:
		var s := Sprite2D.new()
		_cut(s, "fx/dust", self)
		_puffs.append(s)
	for i in 9:
		tags.append(_tag())
	for i in 4:
		runner_tags.append(_tag())
	_cut(alt, "ui/chevron", self)
	add_child(_marks)
	_cut(band, "fx/band", self)
	_cut(ring, "fx/ring", self)
	_cut(target, "fx/target", self)
	look_from("wide")


## Move the camera: a glide, unless the new place looks the other way, or cut asks for a jump.
func look_from(view: String, cut := false) -> void:
	_show_city()
	if view == Cam.now and not cut and _ready_once:
		return
	if cut or not _ready_once or Settings.calm() or Cam.views[view].toward != Cam.c.toward:
		Cam.use(view)
		_zoom = 1.0
		_focus = Vector2(640, 360)
		_ready_once = true
		_point_the_lens()
	else:
		Cam.head_for(view)
		_hurry = 0.0
	if not state.is_empty():
		_place_everyone()


## Everything that depends on the camera and nothing else.
func _point_the_lens() -> void:
	_park.aim()
	_city.position = Vector2(-240 - Cam.c.across * 0.3 * Cam.c.toward, -240 + _park.slide)
	_mitt.position = Vector2(640, 716 + Cam.c.mitt_drop)
	_mitt.visible = Cam.c.mitt_drop < 220.0
	_zone.queue_redraw()


## Glide towards wherever we should be watching from. Nobody walks because the camera does: they are put back down.
func _move_camera(delta: float) -> void:
	var change := {}
	var view: Dictionary = Cam.views[Cam.now]
	if Settings.calm() or view.toward < 0:
		pass
	elif not snapshot.is_empty():
		change = _follow_the_ball(view)
	elif close_up and Cam.now == "wide" and not tantrum:
		change = {"back": 110.0, "height": 60.0}
	elif _late > 0.0:
		change = {"back": view.back + 8.0, "height": view.height + 4.0} # step back to let the new batter in
	Cam.head_for(Cam.now, change)
	if Cam.arrived() and Cam.c.hash() == Cam.goal.hash():
		return
	_hurry = minf(4.5, _hurry + delta * 14.0)
	Cam.glide(1.0 if Settings.calm() else 1.0 - exp(-delta * _hurry))
	_point_the_lens()
	if not state.is_empty():
		_stay_put()


## Up the field after a deep ball, across with it, and tilted up for a high one.
func _follow_the_ball(view: Dictionary) -> Dictionary:
	var far := Vector2(_ball_at.x, _ball_at.y)
	var deep := clampf((far.length() - 110.0) / 190.0, 0.0, 1.0)
	if _picked_up:
		deep *= 0.2 # now it is about the bases, so show them all
	var change := {
		"back": view.back * (1.0 - 0.75 * deep), "height": view.height * (1.0 - 0.2 * deep),
		"across": clampf(far.x * (0.1 + 0.4 * deep), -110.0, 110.0),
	}
	var ball: float = view.horizon + (change.height - _ball_at.z) * view.focal / maxf(40.0, change.back + far.y)
	change.horizon = view.horizon + clampf(120.0 - ball, 0.0, 110.0)
	return change


func _show_city() -> void:
	var city: String = Settings.values.city
	if city == "home":
		city = Data.clubs[state.clubs[1] if state else Settings.values.club].city
	var file := "res://assets/city/%s.webp" % city
	if not _pictures.has(file):
		_pictures[file] = load(file)
	if _city.texture != _pictures[file]:
		_city.texture = _pictures[file]
		_city.scale = Vector2.ONE * 1760.0 / _city.texture.get_width()
		_park.self_modulate = Color("c9cbe6") if city == "tokyo" else Color.WHITE # the lights are on


func _cut(s: Sprite2D, frame: String, parent: Node) -> void:
	s.texture = Look.sheet
	s.region_enabled = true
	s.region_rect = Look.region(frame)
	s.visible = false
	parent.add_child(s)


func _tag() -> Tag:
	var t := Tag.new()
	t.visible = false
	add_child(t)
	return t


func _draw_zone() -> void:
	var r := Rect2(Cam.zone() - Cam.half(), Cam.half() * 2)
	_zone.draw_rect(r, Color(Look.PAPER, 0.16))
	for corner: Vector2 in [r.position, r.position + Vector2(r.size.x, 0), r.end, r.position + Vector2(0, r.size.y)]:
		var inward := (r.get_center() - corner).sign()
		for wide: Array in [[9.0, Look.INK], [4.0, Look.PAPER]]:
			var w: float = wide[0]
			_zone.draw_rect(Rect2(corner - Vector2(w, w) / 2, Vector2(w, w)).expand(corner + Vector2(inward.x * 24, 0)), wide[1])
			_zone.draw_rect(Rect2(corner - Vector2(w, w) / 2, Vector2(w, w)).expand(corner + Vector2(0, inward.y * 24)), wide[1])


func _draw_halo() -> void:
	if flight.is_empty() or swing_window <= 0.0 or flight_time > flight.time + swing_window:
		return
	var left: float = flight.time - flight_time
	var ball := _ball.scale.x * 27.0
	var around := ball + 4.0 + 46.0 * Cam.half().x / 62.0 * clampf(left / flight.time, 0.0, 1.0)
	var now := absf(left) < swing_window * 0.5
	_halo.draw_arc(_ball.position, around, 0, TAU, 40, Color(Look.INK, 0.8), 6.0 if now else 4.0, true)
	_halo.draw_arc(_ball.position, around, 0, TAU, 40, Look.MUSTARD if now else Look.PAPER, 3.5 if now else 2.0, true)


# ---------------------------------------------------------------- between pitches

## Everyone to their places for the next pitch.
func set_up(s: Dictionary) -> void:
	# In the same half-inning people walk back to their places. Otherwise it is a fresh scene.
	var same: bool = not state.is_empty() and state.clubs == s.clubs and state.half == s.half and state.inning == s.inning
	var new_batter: bool = not same or state.bat_index != s.bat_index
	state = s
	snapshot = {}
	flight = {}
	_held = -1
	_steal = 0
	_ball.visible = false
	_ball_shadow.visible = false
	for t in _trail:
		t.visible = false
	var fielding: String = s.clubs[1 - s.half]
	for i in 9:
		_fielders[i].dress(fielding, Data.fielder(s, 1 - s.half, i))
		_busy[i] = 0.0
		if not same or Settings.calm():
			_spots[i] = Data.spot(i)
	var batting: String = s.clubs[s.half]
	_runners[0].visible = true
	_runners[0].dress(batting, Data.batter(s, s.half, s.bat_index[s.half]))
	var was := _runner_at if same else {}
	_runner_at = {}
	_leads = {}
	for i in 3:
		var a := _runners[i + 1]
		a.visible = s.bases[i] >= 0
		if a.visible:
			a.dress(batting, Data.batter(s, s.half, s.bases[i]))
			var p := i + 1.0 + (0.1 if i < 2 else 0.06)
			var slot := int(s.bases[i])
			_leads[slot] = p
			_runner_at[slot] = minf(p, was.get(slot, 0.0)) if same and not Settings.calm() else p
	_calm_down()
	for i in 4:
		_dogs[i].dress(s.clubs[i / 2])
	_on_deck.dress(batting, Data.batter(s, s.half, (int(s.bat_index[s.half]) + 1) % 9))
	_zone.visible = true
	_marks.clear()
	_film = []
	_film_at = -1.0
	_place_everyone()
	if new_batter and same and not Settings.calm():
		_walk_up()
	show_tags(tags_wanted)


func _place_everyone() -> void:
	for i in 9:
		if _spots[i] == Data.spot(i):
			_rest(i)
		else:
			_put_fielder(i)
	_seat_the_dogs()
	if not snapshot.is_empty():
		return # the live play puts the runners down every frame
	var side := 1.0 if state_batter().bats == "R" else -1.0
	var facing: float = side * Cam.c.toward
	if _walk:
		_walk.kill()
		_late = 0.0
	_put_batter()
	_runners[0].strike("stance" if flight.is_empty() or _runners[0].pose == "stance" else _runners[0].pose, facing)
	for i in 3:
		if state.bases[i] >= 0:
			_put_runner(_runners[i + 1], _runner_at[int(state.bases[i])])
			_runners[i + 1].strike("stand", 1.0)


## The batter stands beside the plate, on the side they hit from.
func _put_batter() -> void:
	var box: Vector4 = Cam.c.batter
	var side := 1.0 if state_batter().bats == "R" else -1.0
	_runners[0].place(Cam.to_screen(Vector2(box.x - side * (box.z + _late), box.y)), box.w * Cam.size_at(box.y))


## The camera moved, so put everybody back down on their own spot. Poses are left alone.
func _stay_put() -> void:
	_put_dogs()
	if not snapshot.is_empty():
		return # the live play puts everyone down every frame
	for i in 9:
		_put_fielder(i)
	_put_batter()
	for i in 3:
		var slot := int(state.bases[i])
		if slot >= 0 and _runner_at.has(slot):
			_put_runner(_runners[i + 1], _runner_at[slot])


## The home club's dogs sit by first base, the visitors' by third. Whoever bats next waits near their own.
func _seat_the_dogs() -> void:
	if _errand:
		_errand.kill()
	_dropped.visible = false
	for i in 4:
		_dogs[i].bat.visible = false
		_dogs[i].set_meta("out", 0.0)
		_dogs[i].strike("sit0", -1.0 if _on_right(i) else 1.0)
	_on_deck.strike("stance", -1.0 if state.half == 1 else 1.0)
	_put_dogs()


func _on_right(i: int) -> bool:
	return (i > 1) == (Cam.c.toward > 0)


## Dogs in their seats, or part of the way to the bat. "out" is how far, from 0 to 1.
func _put_dogs() -> void:
	for i in 4:
		var seat: Vector3 = Cam.c["dog%d" % (i % 2 + (2 if _on_right(i) else 0))]
		var at := Vector2(seat.x, seat.y).lerp(_dropped_at, _dogs[i].get_meta("out", 0.0))
		_dogs[i].place(Cam.to_screen(at), seat.z * Cam.size_at(at.y))
	_dropped.position = Cam.to_screen(_dropped_at)
	_dropped.scale = Vector2.ONE * 0.09 * Cam.size_at(_dropped_at.y)
	var spot: Vector3 = Cam.c["deck%d" % int(state.half)]
	_on_deck.place(Cam.to_screen(Vector2(spot.x, spot.y)), spot.z * Cam.size_at(spot.y))
	_circle.position = _on_deck.position
	_circle.scale = Vector2.ONE * 0.087 * Cam.size_at(spot.y)


## The batting side's Bowey trots out for the bat once the hitter has run, and brings it back.
func _fetch_the_bat() -> void:
	if Settings.calm():
		return
	var i: int = int(state.half) * 2
	var dog := _dogs[i]
	var seated := dog.facing
	var seat: Vector3 = Cam.views.wide["dog%d" % (2 if _on_right(i) else 0)]
	var box: Vector4 = Cam.c.batter
	_dropped_at = Vector2(box.x - signf(_runners[0].facing) * (box.z - 3.0), box.y + 1.0)
	_dropped.rotation = 0.16
	var feet := Vector2(seat.x, seat.y).distance_to(_dropped_at)
	var trot := func(out: float) -> void:
		var ran: float = absf(out - dog.get_meta("out", 0.0)) * feet * Cam.size_at(_dropped_at.y)
		dog.run(ran, seated if out > dog.get_meta("out", 0.0) else -seated)
		dog.set_meta("out", out)
	_errand = create_tween()
	_errand.tween_interval(0.45)
	_errand.tween_callback(_dropped.show)
	_errand.tween_method(trot, 0.0, 0.94, feet / 55.0)
	_errand.tween_callback(func() -> void: _dropped.hide(); dog.bat.show())
	_errand.tween_method(trot, 0.94, 0.0, feet / 55.0)
	_errand.tween_callback(func() -> void: dog.strike("sit0", seated))


## A new batter comes in from the side of the plate they hit from.
func _walk_up() -> void:
	_late = 20.0
	_put_batter()
	_walk = create_tween()
	_walk.tween_method(func(left: float) -> void: _late = left; _put_batter(), _late, 0.0, 0.5).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_SINE)
	_runners[0].act(["run0", "run1", "run2", "run3", "run4", "run5", "run6", "run7", "stance"], 0.056)


## The empty-ish park behind the title screen.
func loiter() -> void:
	look_from("wide", true)
	set_up(MatchState.new().to_dict())
	_zone.visible = false
	for i in 9:
		_fielders[i].visible = i in [3, 5, 6, 8]
	_runners[0].visible = false
	_nobody_home = true
	_dogs[0].visible = false # their seats are under the menu
	_dogs[1].visible = false
	show_tags(false)


func everyone_visible() -> void:
	_nobody_home = false
	for a in _fielders:
		a.visible = true
	_dogs[0].visible = true
	_dogs[1].visible = true


## Put a fielder down where they are. The catcher squats, nearer than the rest, and the closest views look out through them.
func _put_fielder(i: int) -> void:
	var a := _fielders[i]
	a.visible = Cam.in_front(_spots[i])
	if i == 1 and a.pose in ["crouch", "mitt"]:
		var k := Cam.size_at(_spots[1].y)
		a.visible = Cam.c.toward < 0 or Cam.c.back > 75.0
		a.place(Cam.to_screen(_spots[1]) + Vector2(0, k), k * 18.3)
	else:
		a.place(Cam.to_screen(_spots[i]), Cam.tall(_spots[i]))


func _rest(i: int) -> void:
	var back: bool = Cam.c.toward < 0
	if i == 1 and _spots[1].distance_to(Data.spot(1)) < 2.0:
		_fielders[1].strike("mitt" if back else "crouch", 1.0)
	else:
		_fielders[i].strike(("set_back" if back else "set") if i == 0 and snapshot.is_empty() else "ready", 1.0)
	_put_fielder(i)


## Between pitches: fielders jog home and runners take their leads.
func _settle_in(delta: float) -> void:
	for i in 9:
		var home := Data.spot(i)
		var far := _spots[i].distance_to(home)
		if far == 0.0:
			continue
		var was := _spots[i]
		_spots[i] = was.move_toward(home, delta * maxf(12.0, far * 2.8))
		_fielders[i].run(minf(was.distance_to(_spots[i]), delta * 30.0), Cam.c.toward * (1.0 if home.x >= was.x else -1.0))
		_put_fielder(i)
		if _spots[i] == home:
			_rest(i)
	for i in 3:
		var slot := int(state.bases[i])
		if slot < 0 or i + 1 == _steal or not _leads.has(slot) or _runner_at[slot] == _leads[slot]:
			continue
		var was: float = _runner_at[slot]
		_runner_at[slot] = move_toward(was, _leads[slot], delta * maxf(0.18, (_leads[slot] - was) * 1.8))
		_put_runner(_runners[i + 1], _runner_at[slot])
		if _runner_at[slot] == _leads[slot]:
			_runners[i + 1].strike("stand", 1.0)
		else:
			_runners[i + 1].run((_runner_at[slot] - was) * 72.0, Cam.c.toward * (1.0 if was < 1.0 else -1.0))


func _put_runner(a: Actor, p: float) -> void:
	var at := LivePlay.runner_at(p)
	a.place(Cam.to_screen(at), Cam.tall(at))
	a.visible = Cam.in_front(at)


func show_tags(on: bool) -> void:
	tags_wanted = on
	var live := not snapshot.is_empty()
	var chosen: int = snapshot.sel if live else state.get("selected", -1)
	for i in 9:
		tags[i].visible = on and (live or Cam.now == "wide") # the close views keep the strike zone clear
		if on:
			var on_now := i == chosen or not live and chosen < 0 and i == 5
			tags[i].write("%s · %s" % [Data.SPOTS[i], Data.fielder(state, 1 - state.half, i).name], Tag.ON if on_now else (Tag.DIM if live else Tag.REST))
	_feet.visible = on and tags.any(func(t: Tag) -> bool: return t.visible and t.state == Tag.ON)


func _move_tags() -> void:
	var next: int = snapshot.get("alt", -1) if tags_wanted else -1
	alt.visible = next >= 0
	if alt.visible:
		alt.position = _fielders[next].position - Vector2(0, _fielders[next].scale.y * 252 + 62)
		alt.scale = Vector2.ONE * (1.0 if Settings.calm() else 1.0 + 0.12 * sin(_clock * 9.0))
	if not tags_wanted:
		return
	for i in 9:
		var a := _fielders[i]
		if i == 1 and a.pose == "crouch":
			tags[1].position = a.position + Vector2(-118 * signf(_runners[0].position.x - a.position.x), 4)
		else:
			tags[i].position = a.position - Vector2(0, a.scale.y * 252 + 2)
		if tags[i].visible and tags[i].state == Tag.ON:
			_feet.position = a.position
			_feet.scale = a.scale * 0.95


# ---------------------------------------------------------------- the pitch

func wind_up() -> void:
	_fielders[0].act(["kick_back"] if Cam.c.toward < 0 else ["wind", "kick"], 0.14)
	_runners[0].act(["stance", "coil"], 0.3)


func pitch(f: Dictionary, steal: int) -> void:
	flight = f
	flight_time = 0.0
	_steal = steal
	_fielders[0].act(["release_back"] if Cam.c.toward < 0 else ["stride", "release", "release", "finish"], 0.06)
	Sound.play("throw", 1.15 if f.type == "heat" else 0.9)


## Where the ball is on its way in. k runs from 0 (the hand) to 1 (the plate).
func flight_point(k: float) -> Vector2:
	var from := _fielders[0].position + Vector2(-22 * Cam.c.toward, -92) * _fielders[0].scale.x / 0.45
	var to := Cam.zone_point(flight.x, flight.y)
	var near := nearness(k)
	var bend := Vector2(-flight.break_x * Cam.c.toward, -flight.break_y) * Cam.half() * sin(PI * near) * 1.15
	return from.lerp(to, near) + bend


## How far across the screen the ball has come: far things look slow and near things look fast.
static func nearness(k: float) -> float:
	var mound := 1.0 / Cam.depth(60.5)
	return (1.0 / Cam.depth(60.5 * (1.0 - k)) - mound) / (1.0 / Cam.depth(0.0) - mound)


## The spot on the zone that shows the hitter where this pitch will cross. It appears where the ball
## would go if it flew straight, then slides to the truth as the pitch bends. null = not showing yet.
func show_landing(starts: float) -> void:
	var k: float = flight_time / flight.time
	if k < starts:
		_marks.landing = null
	else:
		var settled := smoothstep(starts, starts + Data.tuning.batting.marker_settle, k)
		_marks.landing = Cam.zone_point(flight.x - flight.break_x * (1.0 - settled), flight.y + flight.break_y * (1.0 - settled))
	_marks.queue_redraw()


## The hit area around the hitter's aim: an oval exactly as big as the rules' reach.
func show_bat(at: Vector2, reach: Vector2, kind: int) -> void:
	_marks.bat = at
	_marks.reach = reach * Cam.half()
	_marks.kind = kind
	_marks.queue_redraw()


func hide_marks() -> void:
	_marks.clear()


func bat(what: String) -> void:
	if what != "swing":
		_runners[0].strike("lean")
	else:
		_runners[0].act(["cut", "swing", "swing", "sweep", "follow"], 0.045)
		Sound.play("whoosh")


func contact(hard: bool) -> void:
	_zone.visible = false
	_marks.clear()
	var bat_at := _ball.position
	var turned: bool = Cam.c.toward < 0
	look_from("wide")
	if turned or Settings.calm(): # that was a cut, so find the ball again
		bat_at = Cam.zone_point(flight.x, flight.y) if flight else Cam.zone_point(0, 0)
		for ball: Sprite2D in [_ball] + _trail:
			ball.position = bat_at
	flight = {}
	_picked_up = false
	burst(bat_at, 1.25 if hard else 0.7)
	Sound.play("crack" if hard else "tink", 1.0 if hard else 0.85)
	Sound.buzz(35 if hard else 15)
	if hard and not Settings.calm():
		_shake = 1.0
	_excited = 1.0
	# Start the hit exactly where the pitch was drawn, so the ball never jumps.
	var k := Cam.size_at(0.0)
	_ball_at = Vector3(Cam.c.across + (bat_at.x - Cam.c.center_x) / k, 0, Cam.c.height - (bat_at.y - Cam.c.horizon) / k)
	if _runners[0].pose not in SWINGING:
		_runners[0].act(["swing", "sweep", "follow"], 0.05)
	_fetch_the_bat()
	_film = []


func ring_at(where: Vector2, size: float, k: float) -> void:
	band.visible = true
	ring.visible = true
	band.position = where
	ring.position = where
	band.scale = Vector2.ONE * size / 200.0 # the band's middle sits 100 px out in the picture
	ring.scale = Vector2.ONE * size * k / 232.0


func hide_ring() -> void:
	band.visible = false
	ring.visible = false


# ---------------------------------------------------------------- live play

func follow(snap: Dictionary) -> void:
	var first := snapshot.is_empty()
	snapshot = snap
	if _film_at < 0.0 and _film.size() < 240:
		_film.append(snap)
	if first:
		_runners[0].visible = true
		for r: Array in snap.r:
			_runner_at[int(r[0])] = _runner_at.get(int(r[0]), r[1])
	if first or tags_wanted:
		show_tags(tags_wanted)
	var held := int(snap.held)
	if held != _held:
		if held >= 0:
			_busy[held] = 0.28
			_fielders[held].strike("catch" if snap.ball[2] > 5.0 or _ball_at.z > 5.0 else "scoop", 1.0)
			Sound.play("pop")
		elif _held >= 0:
			_busy[_held] = 0.3
			_fielders[_held].act(["cock", "throw"], 0.06, 1.0 if snap.ball[0] >= _spots[_held].x else -1.0)
			Sound.play("throw")
		_held = held
		_picked_up = _picked_up or held >= 0


func _follow_live(delta: float) -> void:
	var k := 1.0 - exp(-delta * (16.0 if far_away else 45.0))
	var body := 1.0 - exp(-delta * 16.0) # people have weight: they ease into and out of a run
	for i in 9:
		var want := Vector2(snapshot.f[i * 2], snapshot.f[i * 2 + 1])
		var was := _spots[i]
		_spots[i] = was.lerp(want, body)
		var a := _fielders[i]
		var moved := was.distance_to(_spots[i])
		_busy[i] -= delta
		if _busy[i] <= 0.0:
			if moved > delta * 3.0:
				a.run(moved, 1.0 if want.x >= was.x else -1.0)
			elif i == _held:
				a.strike("stand", 1.0)
			else:
				_rest(i)
		_put_fielder(i)
	var up: int = state.bat_index[state.half]
	var seen := {}
	for r: Array in snapshot.r:
		var slot := int(r[0])
		var index: int = 0 if slot == up else state.bases.find(slot) + 1
		var a := _runners[index]
		seen[index] = true
		var was: float = _runner_at.get(slot, r[1])
		_runner_at[slot] = lerpf(was, r[1], body)
		var moved := absf(_runner_at[slot] - was) * 90.0
		if index == 0 and r[1] < 0.3: # out of the box and onto the line, a step at a time
			_put_batter()
			var box := [a.position, a.scale.x * Actor.FULL]
			var onto := smoothstep(0.02, 0.3, _runner_at[slot])
			_put_runner(a, _runner_at[slot])
			a.place(box[0].lerp(a.position, onto), lerpf(box[1], a.scale.x * Actor.FULL, onto))
			a.visible = true
			if r[1] < 0.02:
				continue
		else:
			_put_runner(a, _runner_at[slot])
		var ahead: float = signf(r[2] - r[1])
		var dir := LivePlay.runner_at(minf(4.0, r[1] + 0.05)).x - LivePlay.runner_at(r[1]).x
		if absf(r[2] - r[1]) < 0.09 and ahead != 0.0 and r[1] > 1.2:
			a.strike("slide", 1.0 if dir * ahead >= 0.0 else -1.0)
		elif moved > delta * 3.0:
			a.run(moved * 0.8, 1.0 if dir * ahead >= 0.0 else -1.0)
		else:
			a.strike("stand", 1.0)
	for i in 4:
		if _runners[i].visible and not seen.has(i):
			_runners[i].visible = false
			puff(_runners[i].position, 2)
	var b := Vector3(snapshot.ball[0], snapshot.ball[1], snapshot.ball[2])
	var bounced := _ball_at.z > 1.2 and b.z <= 0.6 and _held < 0
	_ball_at = _ball_at.lerp(b, k)
	if bounced:
		puff(Cam.to_screen(Vector2(b.x, b.y)), 1)
		Sound.play("thump", 1.2)
	_show_ball()


func _show_ball() -> void:
	var flat := Vector2(_ball_at.x, _ball_at.y)
	var size := (9.0 + 0.055 * Cam.tall(flat)) / 52.0 * (1.25 if _held < 0 else 0.9)
	var at := Cam.to_screen(flat, _ball_at.z)
	_leave_trail(at, size, _held < 0)
	_ball.visible = true
	_ball.scale = _ball.scale.lerp(Vector2.ONE * size, 0.3)
	_ball.rotation += 0.2 if _held < 0 else 0.0
	_ball_shadow.visible = _held < 0
	_ball_shadow.position = Cam.to_screen(flat)
	_ball_shadow.scale = Vector2.ONE * size * 0.55


func _leave_trail(at: Vector2, size: float, on: bool) -> void:
	for i in range(4, 0, -1):
		_trail[i].position = _trail[i - 1].position
		_trail[i].scale = _trail[i - 1].scale * 0.92
	_trail[0].position = _ball.position
	_trail[0].scale = Vector2.ONE * size * 0.9
	for t in _trail:
		t.visible = on and not Settings.calm()
	_ball.position = at


## Chips above the runners while the player's side is batting.
func tag_runners(on: bool) -> void:
	for t in runner_tags:
		t.visible = false
	if not on or snapshot.is_empty():
		return
	var i := 0
	var slots: Array = snapshot.r.map(func(r: Array) -> int: return int(r[0]))
	if picked_runner not in slots:
		picked_runner = slots[-1] if slots else -1
	for slot: int in slots:
		var a := _runners[0 if slot == state.bat_index[state.half] else state.bases.find(slot) + 1]
		runner_tags[i].visible = true
		runner_tags[i].position = a.position - Vector2(0, a.scale.y * 250 + 2)
		runner_tags[i].write(Data.batter(state, state.half, slot).name, Tag.ON if slot == picked_runner else Tag.REST)
		runner_tags[i].set_meta("slot", slot)
		i += 1


func runner_point(from: int) -> Vector2:
	for a in _runners:
		if a.visible and from > 0 and a == _runners[from]:
			return a.position - Vector2(0, a.scale.y * 120)
	return Cam.to_screen(Data.base(2))


# ---------------------------------------------------------------- after the play

func celebrate(events: Array) -> void:
	var good := false
	for e: Dictionary in events:
		match e.e:
			"home_run", "runs", "triple", "double": good = true
			"strikeout":
				if e.get("rage", -1) >= 0:
					_lose_it(int(e.rage))
				else:
					_runners[0].strike("stand")
			"steal":
				var at := Cam.to_screen(Data.base(e.from + 1))
				puff(at, 3)
				Sound.play("skid")
			"takeout":
				puff(Cam.to_screen(Data.base(2)), 5)
				Sound.play("skid")
			"walk", "hbp", "single", "error": _excited = maxf(_excited, 0.6)
	if good:
		_excited = 1.6
		if events.any(func(e: Dictionary) -> bool: return e.e == "home_run"):
			for a in _runners:
				if a.visible:
					a.strike("cheer")


func _lose_it(which: int) -> void:
	_calm_down()
	look_from("wide", true)
	_zone.visible = false
	var a := _runners[0]
	tantrum = Tantrum.new(which, state.clubs[state.half], state_batter(), a.position, a.scale.x * Actor.FULL, a.facing)
	a.visible = false
	add_child(tantrum)


## The next hitter comes and goes softly, because the close views leave them out.
func _show_next_hitter(delta: float) -> void:
	var on: bool = Cam.goal.has_deck and not _nobody_home
	_on_deck.modulate.a = move_toward(_on_deck.modulate.a, float(on), 1.0 if Settings.calm() else delta * 8.0)
	_circle.modulate.a = _on_deck.modulate.a
	_on_deck.visible = _on_deck.modulate.a > 0.0
	_circle.visible = _on_deck.visible


## Is this where the next hitter is waiting? Tapping them opens the bench.
func on_deck_at(at: Vector2) -> bool:
	return _on_deck.modulate.a > 0.5 and Rect2(_on_deck.position - Vector2(56, 130), Vector2(112, 146)).has_point(at)


func state_batter() -> Dictionary:
	return Data.batter(state, state.half, state.bat_index[state.half])


func _calm_down() -> void:
	if tantrum:
		tantrum.queue_free()
		tantrum = null


# ---------------------------------------------------------------- the home run, one more time

func can_replay() -> bool:
	return _film.size() > 20


func replay() -> void:
	look_from("zone", true)
	_film_at = 0.0
	snapshot = _film[0]
	_held = -1
	_runner_at = {}
	for r: Array in snapshot.r:
		_runner_at[int(r[0])] = r[1]
	for i in 9:
		_spots[i] = Vector2(snapshot.f[i * 2], snapshot.f[i * 2 + 1])
	_ball_at = Vector3(0, 0, 3)
	_runners[0].visible = true
	_put_batter()
	_runners[0].strike("follow")
	Sound.play("crack")


## Plays the kept snapshots back at a slower speed.
func _roll(delta: float) -> void:
	_film_at += delta * Data.tuning.pace.replay_speed / LivePlay.DT
	if _film_at >= _film.size():
		stop_replay()
	else:
		follow(_film[int(_film_at)])


func stop_replay() -> void:
	if _film_at >= 0.0:
		_film_at = -1.0
		_film = []
		look_from("wide")
		replay_done.emit()


func puff(at: Vector2, n: int) -> void:
	for i in n:
		var s := _puffs.pop_front() as Sprite2D
		_puffs.append(s)
		s.region_rect = Look.region("fx/dust")
		s.visible = true
		s.position = at + Vector2(randf_range(-20, 20), randf_range(-12, 4)) * (1 if n > 1 else 0)
		s.scale = Vector2.ONE * 0.22
		s.modulate.a = 0.95
		var t := s.create_tween().set_parallel()
		t.tween_property(s, "scale", Vector2.ONE * randf_range(0.4, 0.75), 0.45).set_ease(Tween.EASE_OUT)
		t.tween_property(s, "position", s.position + Vector2(randf_range(-26, 26), -18), 0.45)
		t.tween_property(s, "modulate:a", 0.0, 0.45)
		t.chain().tween_callback(s.hide)


func burst(at: Vector2, size: float) -> void:
	var s := _puffs.pop_front() as Sprite2D
	_puffs.append(s)
	s.region_rect = Look.region("fx/burst")
	s.visible = true
	s.position = at
	s.modulate.a = 1.0
	s.scale = Vector2.ONE * size * (0.9 if Settings.calm() else 0.4)
	var t := s.create_tween()
	t.tween_property(s, "scale", Vector2.ONE * size * 0.9, 0.08)
	t.tween_property(s, "modulate:a", 0.0, 0.16)
	t.tween_callback(s.hide)


## The stage itself only moves to fit the dugout's window, or to lean in on a tantrum. The rest is the camera's job.
func _frame(delta: float) -> void:
	if window.has_area():
		position = window.position
		scale = Vector2.ONE * window.size.x / 1280.0
		return
	var close := tantrum != null and not tantrum.indoors
	var k := 1.0 if Settings.calm() else 1.0 - exp(-delta * 3.6)
	_zoom = lerpf(_zoom, 1.6 if close else 1.0, k)
	_focus = _focus.lerp(Vector2(640, 555) if close else Vector2(640, 360), k)
	var half := screen / _zoom / 2.0
	var at := _focus.clamp(Park.SHEET.position + half, (Park.SHEET.end - half).max(Park.SHEET.position + half))
	scale = Vector2.ONE * _zoom
	position = screen / 2.0 - at * _zoom


func _process(delta: float) -> void:
	_clock += delta
	_move_camera(delta)
	if not Settings.calm():
		_excited = maxf(0.0, _excited - delta * 0.5)
		var hop := Vector2(sin(_clock * (3.0 + _excited * 6.0)), sin(_clock * (3.0 + _excited * 6.0) + 1.6)).abs()
		_park.bob(hop * (1.5 + _excited * 9.0))
		_shake = maxf(0.0, _shake - delta * 6.0)
		_bodies.position = Vector2(sin(_clock * 90) * 6, cos(_clock * 70) * 5) * _shake
	if not flight.is_empty():
		flight_time += delta
		var k := flight_time / float(flight.time)
		if k < 1.12:
			var size := lerpf(Cam.c.ball[0], Cam.c.ball[1], nearness(clampf(k, 0, 1)))
			_leave_trail(flight_point(minf(k, 1.0)), size, true)
			_ball.visible = true
			_ball.scale = Vector2.ONE * size
			_ball.rotation += delta * 17.0
		if _steal > 0:
			var p := _steal + minf(0.96, 0.1 + flight_time * 0.42)
			_runner_at[int(state.bases[_steal - 1])] = p
			_put_runner(_runners[_steal], p)
			_runners[_steal].run(delta * 26.0, -Cam.c.toward)
	elif not snapshot.is_empty():
		if _film_at >= 0.0:
			_roll(delta)
		_follow_live(delta)
	if snapshot.is_empty() and not state.is_empty():
		_settle_in(delta)
	_show_next_hitter(delta)
	_halo.queue_redraw()
	_frame(delta)
	_move_tags()
