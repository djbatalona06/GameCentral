## Where we are watching from. A view is a handful of numbers, and the park, the players and the strike zone are all
## drawn from them, so gliding is only blending one set of numbers into another.
## field.json says where things sit on the screen in each view. Here that becomes where they stand on the field, in
## feet, so they stay put while the camera moves.
class_name Cam

const PITCHING: Array[String] = ["behind", "wide", "eyes", "zone", "high"]
const BATTING: Array[String] = ["eyes", "zone", "high", "wide", "behind"]

static var views := _survey()
static var now := "wide"
static var c: Dictionary = views.wide.duplicate() ## the camera as it is
static var goal: Dictionary = views.wide ## and where it is heading


static func _survey() -> Dictionary:
	var all := {}
	for name_of: String in Data.field.views:
		var v: Dictionary = Data.field.views[name_of]
		var lens := {}
		for key in ["toward", "horizon", "back", "focal", "height", "center_x", "across"]:
			lens[key] = float(v[key])
		# A spot on the ground from a spot on the screen: x and y in feet, and pixels per foot there.
		var ground := func(x: float, y: float) -> Vector3:
			var k: float = (y - v.horizon) / v.height
			return Vector3(v.across + v.toward * (x - v.center_x) / k, v.toward * (v.focal / k - v.back), k)
		var plate: float = v.focal / v.back
		lens.zone_up = v.height - (v.zone[1] - v.horizon) / plate
		lens.half = Vector2(v.half[0], v.half[1]) / plate
		var box: Vector3 = ground.call(v.zone[0], v.batter[1])
		lens.batter = Vector4(box.x, box.y, v.batter[0] / box.z, v.batter[2] / box.z) # middle, y, out to the side, height
		for i in 4:
			var seat: Vector3 = ground.call(v.dogs[i][0], v.dogs[i][1])
			lens["dog%d" % i] = Vector3(seat.x, seat.y, v.dogs[4] / seat.z)
		lens.has_deck = v.has("deck")
		if lens.has_deck:
			for i in 2:
				var circle: Vector3 = ground.call(v.deck[i], v.deck[2])
				lens["deck%d" % i] = Vector3(circle.x, circle.y, v.deck[3] / circle.z)
		lens.ball = Vector2(v.ball[0], v.ball[1])
		lens.mitt_drop = 0.0 if v.has("mitt") else 300.0
		all[name_of] = lens
	for lens: Dictionary in all.values(): # the close views leave the next hitter out, but they still have a place to be
		lens.merge({"deck0": all.wide.deck0, "deck1": all.wide.deck1})
	return all


## Be somewhere at once.
static func use(view: String) -> void:
	now = view
	goal = views[view]
	c = goal.duplicate()


## Set off for somewhere. changes nudge the view, to follow a ball or lean in.
static func head_for(view: String, changes := {}) -> void:
	now = view
	goal = views[view].merged(changes, true)


static func arrived() -> bool:
	return ["horizon", "back", "height", "across"].all(func(key: String) -> bool: return absf(c[key] - goal[key]) < 0.02)


static func glide(k: float) -> void:
	if k >= 1.0 or arrived():
		c = goal.duplicate()
		return
	for key: String in goal:
		c[key] = lerp(c[key], goal[key], k) if c.has(key) and goal[key] is not bool else goal[key]


## Feet from the lens. Small or negative means it is behind us.
static func depth(y: float) -> float:
	return c.back + c.toward * y


## Pixels per foot at that distance.
static func size_at(y: float) -> float:
	return c.focal / maxf(20.0, depth(y))


## Field feet to screen pixels.
static func to_screen(at: Vector2, up := 0.0) -> Vector2:
	var k := size_at(at.y)
	return Vector2(c.center_x + c.toward * (at.x - c.across) * k, c.horizon + (c.height - up) * k)


## How tall to draw a player, in pixels. Far ones are drawn bigger than they would really look, to be easy to see.
static func tall(at: Vector2) -> float:
	return 150.0 * pow(size_at(at.y) / 7.7, 0.75)


static func in_front(at: Vector2) -> bool:
	return depth(at.y) > 26.0


static func zone() -> Vector2:
	return to_screen(Vector2.ZERO, c.zone_up)


static func half() -> Vector2:
	return c.half * size_at(0.0)


## The rules' strike-zone space to the screen. From behind the pitcher, left and right swap.
static func zone_point(x: float, y: float) -> Vector2:
	return zone() + Vector2(c.toward * x, -y) * half()
