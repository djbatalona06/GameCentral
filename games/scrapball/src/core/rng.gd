## Small seeded random stream (mulberry32). Its whole state is one 32-bit number,
## so it survives a trip through a JSON save without losing digits.
class_name Rng extends RefCounted

const MASK := 0xFFFFFFFF
var state := 0


func _init(from: int = 1) -> void:
	state = from & MASK


func next() -> int:
	state = (state + 0x6D2B79F5) & MASK
	var t := state
	t = ((t ^ (t >> 15)) * (t | 1)) & MASK
	t = (t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & MASK)) & MASK)) & MASK
	return (t ^ (t >> 14)) & MASK


func unit() -> float:
	return next() / 4294967296.0


func between(a: float, b: float) -> float:
	return a + (b - a) * unit()


func chance(p: float) -> bool:
	return unit() < p


func pick(n: int) -> int:
	return int(unit() * n)


## Bell curve around 0 with spread 1.
func bell() -> float:
	return sqrt(-2.0 * log(maxf(unit(), 1e-9))) * cos(TAU * unit())
