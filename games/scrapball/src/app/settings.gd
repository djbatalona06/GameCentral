## The player's choices. Anything missing or odd in the file falls back to its default.
class_name Settings

const PATH := "user://settings.json"

static var values := {
	"music": 0.6, "effects": 0.9, "reduce_motion": false, "vibration": true, "full_scrap": true, "club": "grifters", "hinted": false,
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
	if not Data.clubs.has(values.club):
		values.club = "grifters"


static func put(key: String, value: Variant) -> void:
	values[key] = value
	var file := FileAccess.open(PATH, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(values))


static func calm() -> bool:
	return values.reduce_motion
