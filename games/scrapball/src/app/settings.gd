## The player's choices. Anything missing or odd in the file falls back to its default.
class_name Settings

const PATH := "user://settings.json"

static var values := {
	"music": 0.6, "effects": 0.9, "reduce_motion": false, "vibration": true, "full_scrap": true, "club": "grifters", "foe": "haymakers", "hinted": false,
	"pitch_view": "behind", "bat_view": "eyes", "ball_marker": true, "difficulty": 1.0, "city": "home",
}


static func read(phone_prefers_less_motion: bool) -> void:
	values.reduce_motion = phone_prefers_less_motion
	if not FileAccess.file_exists(PATH):
		return
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(PATH)) == OK and json.data is Dictionary:
		for key: String in values:
			if typeof(json.data.get(key)) == typeof(values[key]):
				values[key] = json.data[key]
	if not Data.clubs.has(values.club) or not Data.clubs.has(values.foe) or values.club == values.foe:
		values.club = "grifters"
		values.foe = "haymakers"
	values.difficulty = clampf(roundf(values.difficulty), 0, 2)
	if not Stage.CITIES.has(values.city):
		values.city = "home"
	for key in ["pitch_view", "bat_view"]:
		if not Data.field.views.has(values[key]):
			values[key] = "wide"


static func put(key: String, value: Variant) -> void:
	values[key] = value
	var file := FileAccess.open(PATH, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(values))


static func calm() -> bool:
	return values.reduce_motion
