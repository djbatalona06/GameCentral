## The pop-up-book ballpark. Shows what it is told and decides nothing about the game.
class_name Stage extends Node2D

const ZONE := Vector2(640, 512) ## middle of the strike zone on screen
const ZONE_HALF := Vector2(62, 66) ## one unit of the rules' strike-zone space
const CATCHER_DROP := 10.0
const SWINGING := ["cut", "swing", "sweep", "follow"]

var state := {} ## the last saved state we were shown
var tags: Array[Tag] = [] ## one per fielding spot; 0 (the pitcher) stays empty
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
var close_up := false ## lean in on the plate while the player is batting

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
var _crowd: Array[Sprite2D] = []
var _excited := 0.0
var _clock := 0.0
var _shake := 0.0
var _puffs: Array[Sprite2D] = []
var _held := -1
var _steal := 0
var _leads := {} ## slot -> where a runner waits for the pitch
var _park := Rect2() ## the painted area the camera must stay inside
var _zoom := 1.0
var _focus := Vector2(640, 360)


## Field feet to screen pixels. The painted park uses the same numbers.
static func to_screen(at: Vector2, up := 0.0) -> Vector2:
	var c: Dictionary = Data.field.camera
	var k: float = c.focal / maxf(20.0, at.y + c.back)
	return Vector2(c.center_x + at.x * k, c.horizon + (c.height - up) * k)


static func tall(at: Vector2) -> float:
	var c: Dictionary = Data.field.camera
	return 150.0 * pow(c.focal / maxf(20.0, at.y + c.back) / 7.7, 0.75)


func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var park := _picture("park", Vector2(-240, -120))
	_park = Rect2(park.position, park.texture.get_size() * park.scale)
	for n in ["crowd_a", "crowd_b"]:
		_crowd.append(_picture(n, Vector2(-240, 60)))
	_cut(_feet, "fx/feet", self)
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
	_zone.draw.connect(_draw_zone)
	add_child(_zone)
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
	_cut(band, "fx/band", self)
	_cut(ring, "fx/ring", self)
	_cut(target, "fx/target", self)


func _picture(file: String, at: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = load("res://assets/%s.webp" % file)
	s.centered = false
	s.position = at
	s.scale = Vector2.ONE * 1760.0 / s.texture.get_width()
	s.z_index = -2 # under the players' shadows, which sit at -1
	add_child(s)
	return s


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
	var r := Rect2(ZONE - ZONE_HALF, ZONE_HALF * 2)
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
	var around := ball + 4.0 + 46.0 * clampf(left / flight.time, 0.0, 1.0)
	var now := absf(left) < swing_window * 0.5
	_halo.draw_arc(_ball.position, around, 0, TAU, 40, Color(Look.INK, 0.8), 6.0 if now else 4.0, true)
	_halo.draw_arc(_ball.position, around, 0, TAU, 40, Look.MUSTARD if now else Look.PAPER, 3.5 if now else 2.0, true)


static func zone_point(x: float, y: float) -> Vector2:
	return ZONE + Vector2(x * ZONE_HALF.x, -y * ZONE_HALF.y)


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
		_fielders[i].dress(fielding, Data.fielder(fielding, i))
		_busy[i] = 0.0
		if not same or Settings.calm():
			_spots[i] = Data.spot(i)
		if _spots[i] == Data.spot(i):
			_rest(i)
	var batting: String = s.clubs[s.half]
	var up := Data.batter(batting, s.bat_index[s.half])
	_runners[0].visible = true
	_runners[0].dress(batting, up)
	var side := 1.0 if up.bats == "R" else -1.0
	var box := Vector2(ZONE.x - side * 118, 640)
	_runners[0].place(box, 196)
	if new_batter and same and not Settings.calm():
		_runners[0].position.x -= side * 170
		_runners[0].create_tween().tween_property(_runners[0], "position", box, 0.5).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_SINE)
		_runners[0].act(["run0", "run1", "run2", "run3", "run4", "run5", "run6", "run7", "stance"], 0.056, side)
	else:
		_runners[0].strike("stance", side)
	var was := _runner_at if same else {}
	_runner_at = {}
	_leads = {}
	for i in 3:
		var a := _runners[i + 1]
		a.visible = s.bases[i] >= 0
		if a.visible:
			a.dress(batting, Data.batter(batting, s.bases[i]))
			var p := i + 1.0 + (0.1 if i < 2 else 0.06)
			var slot := int(s.bases[i])
			_leads[slot] = p
			_runner_at[slot] = minf(p, was.get(slot, 0.0)) if same and not Settings.calm() else p
			_put_runner(a, _runner_at[slot])
			a.strike("stand", 1.0)
	_zone.visible = true
	show_tags(tags_wanted)


## The empty-ish park behind the title screen.
func loiter() -> void:
	set_up(MatchState.new().to_dict())
	_zone.visible = false
	for i in 9:
		_fielders[i].visible = i in [3, 5, 6, 8]
	_runners[0].visible = false
	show_tags(false)


func everyone_visible() -> void:
	for a in _fielders:
		a.visible = true


func _rest(i: int) -> void:
	var a := _fielders[i]
	var at := to_screen(_spots[i])
	if i == 1 and _spots[1].distance_to(Data.spot(1)) < 2.0:
		a.place(at + Vector2(0, CATCHER_DROP), 165)
		a.strike("crouch", 1.0)
		return
	a.place(at, tall(_spots[i]))
	a.strike("set" if i == 0 and snapshot.is_empty() else "ready", 1.0)


## Between pitches: fielders jog home and runners take their leads.
func _settle_in(delta: float) -> void:
	for i in 9:
		var home := Data.spot(i)
		var far := _spots[i].distance_to(home)
		if far == 0.0:
			continue
		var was := _spots[i]
		_spots[i] = was.move_toward(home, delta * maxf(12.0, far * 2.8))
		_fielders[i].place(to_screen(_spots[i]), tall(_spots[i]))
		_fielders[i].run(minf(was.distance_to(_spots[i]), delta * 30.0), 1.0 if home.x >= was.x else -1.0)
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
			_runners[i + 1].run((_runner_at[slot] - was) * 72.0, 1.0 if was < 1.0 else -1.0)


func _put_runner(a: Actor, p: float) -> void:
	var at := LivePlay.runner_at(p)
	a.place(to_screen(at), tall(at))


func show_tags(on: bool) -> void:
	tags_wanted = on
	var live := not snapshot.is_empty()
	var chosen: int = snapshot.sel if live else state.get("selected", -1)
	for i in range(1, 9):
		var on_now := i == chosen or not live and chosen < 1 and i == 5
		tags[i].visible = on and (on_now or not live) # mid-play, only the fielder you are steering wears a name
		if tags[i].visible:
			tags[i].write("%s · %s" % [Data.SPOTS[i], Data.fielder(state.clubs[1 - state.half], i).name], Tag.ON if on_now else Tag.REST)
	_feet.visible = on


func _move_tags() -> void:
	if not tags_wanted:
		return
	for i in range(1, 9):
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
	_fielders[0].act(["wind", "kick"], 0.14)
	_runners[0].act(["stance", "coil"], 0.3)


func pitch(f: Dictionary, steal: int) -> void:
	flight = f
	flight_time = 0.0
	_steal = steal
	_fielders[0].act(["stride", "release", "release", "finish"], 0.06)
	Sound.play("throw", 1.15 if f.type == "heat" else 0.9)


## Where the ball is on its way in. k runs from 0 (the hand) to 1 (the plate).
func flight_point(k: float) -> Vector2:
	var from := _fielders[0].position + Vector2(-22, -92)
	var to := zone_point(flight.x, flight.y)
	var near := k * 130.0 / (130.0 + 60.5 * (1.0 - k)) # far things look slow, near things look fast
	var bend := Vector2(-flight.break_x * ZONE_HALF.x, -flight.break_y * ZONE_HALF.y) * sin(PI * near) * 1.15
	return from.lerp(to, near) + bend


func bat(what: String) -> void:
	if what != "swing":
		_runners[0].strike("lean")
	else:
		_runners[0].act(["cut", "swing", "swing", "sweep", "follow"], 0.045)
		Sound.play("whoosh")


func contact(hard: bool) -> void:
	_zone.visible = false
	burst(_ball.position, 1.25 if hard else 0.7)
	Sound.play("crack" if hard else "tink", 1.0 if hard else 0.85)
	Sound.buzz(35 if hard else 15)
	if hard and not Settings.calm():
		_shake = 1.0
	_excited = 1.0
	flight = {}
	# Start the hit exactly where the pitch was drawn, so the ball never jumps.
	var c: Dictionary = Data.field.camera
	var k: float = c.focal / c.back
	_ball_at = Vector3((_ball.position.x - c.center_x) / k, 0, c.height - (_ball.position.y - c.horizon) / k)
	if _runners[0].pose not in SWINGING:
		_runners[0].act(["swing", "sweep", "follow"], 0.05)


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
		if _busy[i] > 0.0:
			a.place(to_screen(_spots[i]), tall(_spots[i]))
		elif moved > delta * 3.0:
			a.place(to_screen(_spots[i]), tall(_spots[i]))
			a.run(moved, 1.0 if want.x >= was.x else -1.0)
		elif i == _held:
			a.place(to_screen(_spots[i]), tall(_spots[i]))
			a.strike("stand", 1.0)
		else:
			_rest(i)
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
		if index == 0 and r[1] < 0.02:
			continue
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
		puff(to_screen(Vector2(b.x, b.y)), 1)
		Sound.play("thump", 1.2)
	_show_ball()


func _show_ball() -> void:
	var flat := Vector2(_ball_at.x, _ball_at.y)
	var size := (9.0 + 0.055 * tall(flat)) / 52.0 * (1.25 if _held < 0 else 0.9)
	var at := to_screen(flat, _ball_at.z)
	_leave_trail(at, size, _held < 0)
	_ball.visible = true
	_ball.scale = Vector2.ONE * size
	_ball.rotation += 0.2 if _held < 0 else 0.0
	_ball_shadow.visible = _held < 0
	_ball_shadow.position = to_screen(flat)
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
		runner_tags[i].write(Data.batter(state.clubs[state.half], slot).name, Tag.ON if slot == picked_runner else Tag.REST)
		runner_tags[i].set_meta("slot", slot)
		i += 1


func runner_point(from: int) -> Vector2:
	for a in _runners:
		if a.visible and from > 0 and a == _runners[from]:
			return a.position - Vector2(0, a.scale.y * 120)
	return to_screen(Data.base(2))


# ---------------------------------------------------------------- after the play

func celebrate(events: Array) -> void:
	var good := false
	for e: Dictionary in events:
		match e.e:
			"home_run", "runs", "triple", "double": good = true
			"strikeout", "whiff":
				_runners[0].strike("stand")
			"steal":
				var at := to_screen(Data.base(e.from + 1))
				puff(at, 3)
				Sound.play("skid")
			"takeout":
				puff(to_screen(Data.base(2)), 5)
				Sound.play("skid")
			"walk", "hbp", "single", "error": _excited = maxf(_excited, 0.6)
	if good:
		_excited = 1.6
		if events.any(func(e: Dictionary) -> bool: return e.e == "home_run"):
			for a in _runners:
				if a.visible:
					a.strike("cheer")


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


## Follows the play: close on the batter, wide for the infield, in tight on a ball to the outfield.
func _aim_camera(delta: float) -> void:
	var zoom := 1.0
	var focus := Vector2(640, 360)
	if close_up:
		zoom = 1.18
		focus = Vector2(640, 420)
	elif not snapshot.is_empty() and not Settings.calm():
		var deep := clampf((Vector2(_ball_at.x, _ball_at.y).length() - 130.0) / 130.0, 0.0, 1.0)
		if _held >= 0:
			deep *= 0.45 # show the bases again, so there is somewhere to throw
		zoom = 1.0 + 0.42 * deep
		focus = focus.lerp(to_screen(Vector2(_ball_at.x, _ball_at.y), _ball_at.z * 0.5), deep)
	var k := 1.0 if Settings.calm() else 1.0 - exp(-delta * 3.6)
	_zoom = lerpf(_zoom, zoom, k)
	_focus = _focus.lerp(focus, k)
	var half := screen / _zoom / 2.0
	var at := _focus.clamp(_park.position + half, (_park.end - half).max(_park.position + half))
	scale = Vector2.ONE * _zoom
	position = screen / 2.0 - at * _zoom


func _process(delta: float) -> void:
	_clock += delta
	if not Settings.calm():
		_excited = maxf(0.0, _excited - delta * 0.5)
		for i in 2:
			_crowd[i].position.y = 60 - absf(sin(_clock * (3.0 + _excited * 6.0) + i * 1.6)) * (1.5 + _excited * 9.0)
		_shake = maxf(0.0, _shake - delta * 6.0)
		_bodies.position = Vector2(sin(_clock * 90) * 6, cos(_clock * 70) * 5) * _shake
	if not flight.is_empty():
		flight_time += delta
		var k := flight_time / float(flight.time)
		if k < 1.12:
			var size := lerpf(0.26, 0.72, clampf(k, 0, 1) * clampf(k, 0, 1))
			_leave_trail(flight_point(minf(k, 1.0)), size, true)
			_ball.visible = true
			_ball.scale = Vector2.ONE * size
			_ball.rotation += delta * 17.0
		if _steal > 0:
			var p := _steal + minf(0.96, 0.1 + flight_time * 0.42)
			_runner_at[int(state.bases[_steal - 1])] = p
			_put_runner(_runners[_steal], p)
			_runners[_steal].run(delta * 26.0, -1.0)
	elif not snapshot.is_empty():
		_follow_live(delta)
	if snapshot.is_empty() and not state.is_empty():
		_settle_in(delta)
	_halo.queue_redraw()
	_aim_camera(delta)
	_move_tags()
