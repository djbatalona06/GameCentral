## Where we are watching from. Every painted park uses the same numbers, so a base drawn in the
## picture and the base the rules know about land on the same pixel.
class_name Cam

const PITCHING: Array[String] = ["behind", "wide", "eyes", "zone", "high"]
const BATTING: Array[String] = ["eyes", "zone", "high", "wide", "behind"]

static var now := "wide"
static var c: Dictionary = Data.field.views.wide


static func use(view: String) -> void:
	now = view
	c = Data.field.views[view]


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


static func tall(at: Vector2) -> float:
	return 150.0 * pow(size_at(at.y) / 7.7, 0.75)


static func in_front(at: Vector2) -> bool:
	return depth(at.y) > 26.0


static func zone() -> Vector2:
	return Vector2(c.zone[0], c.zone[1])


static func half() -> Vector2:
	return Vector2(c.half[0], c.half[1])


## The rules' strike-zone space to the screen. From behind the pitcher, left and right swap.
static func zone_point(x: float, y: float) -> Vector2:
	return zone() + Vector2(c.toward * x, -y) * half()
