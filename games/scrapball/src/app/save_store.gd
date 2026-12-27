## Keeps one game safe on this device, using two files written in turns.
## If the phone dies halfway through a write, the other file still holds the previous play.
class_name SaveStore

const SLOTS: Array[String] = ["user://save_a.json", "user://save_b.json"]
enum { EMPTY, READY, DAMAGED }

static var status := EMPTY ## what the last load() found


## Returns false when the game could not be written and read back.
static func write(s: MatchState) -> bool:
	var newest := -1
	var revision := 0
	for i in 2:
		var kept := _read(SLOTS[i])
		if kept and kept.revision > revision:
			newest = i
			revision = kept.revision
	var state := JSON.stringify(s.to_dict())
	var path := SLOTS[1 - newest] if newest >= 0 else SLOTS[0]
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify({
		"schema": MatchState.SCHEMA, "revision": revision + 1, "build": ProjectSettings.get_setting("application/config/version"),
		"written_at": Time.get_datetime_string_from_system(true), "checksum": state.sha256_text(), "state": state,
	}))
	file.close()
	var back := _read(path)
	return not back.is_empty() and back.revision == revision + 1 and OS.is_userfs_persistent()


## The newest good save, or null. A damaged file is left alone and the other one is used.
static func load_game() -> MatchState:
	var best: MatchState = null
	var revision := 0
	status = EMPTY
	for path in SLOTS:
		var kept := _read(path)
		if kept and kept.revision > revision:
			best = kept.game
			revision = kept.revision
		elif not kept and FileAccess.file_exists(path):
			status = DAMAGED
	if best:
		status = READY
	return best


static func _read(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(path)) != OK or not json.data is Dictionary:
		return {}
	var kept: Dictionary = json.data
	if not kept.get("state") is String or not kept.get("revision") is float or kept.state.sha256_text() != kept.get("checksum"):
		return {}
	if json.parse(kept.state) != OK or not json.data is Dictionary:
		return {}
	var game := MatchState.from_dict(json.data)
	return {"game": game, "revision": int(kept.revision)} if game else {}
