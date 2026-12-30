## Keeps games safe on this device. Each kind of save has two files, written in turns:
## if the phone dies halfway through a write, the other file still holds the previous one.
class_name SaveStore

const SLOTS: Array[String] = ["user://save_a.json", "user://save_b.json"] ## a friendly match
const CAREER: Array[String] = ["user://career_a.json", "user://career_b.json"]
const CAREER_MATCH: Array[String] = ["user://career_match_a.json", "user://career_match_b.json"]
enum { EMPTY, READY, DAMAGED }

static var status := EMPTY ## what the last load found


## A match knows whether it belongs to a career, so neither kind can overwrite the other.
static func write(s: MatchState) -> bool:
	return _write(CAREER_MATCH if s.career >= 0 else SLOTS, JSON.stringify(s.to_dict()), _match)


static func load_game(slots := SLOTS) -> MatchState:
	return _load(slots, _match)


static func write_career(s: Season) -> bool:
	return _write(CAREER, JSON.stringify(s.to_dict()), _season)


static func load_career() -> Season:
	return _load(CAREER, _season)


## A new career must not find the last one's match still waiting. The files are blanked, never deleted:
## browsers copy saves to storage in the background, and a file that vanishes half way cancels the whole copy.
static func forget_career_match() -> void:
	for path in CAREER_MATCH:
		if FileAccess.file_exists(path):
			FileAccess.open(path, FileAccess.WRITE).close()


static func _match(d: Dictionary) -> Variant:
	return MatchState.from_dict(d)


static func _season(d: Dictionary) -> Variant:
	return Season.from_dict(d)


## Returns false when it could not be written and read back.
static func _write(slots: Array[String], state: String, make: Callable) -> bool:
	var newest := -1
	var revision := 0
	for i in 2:
		var kept := _read(slots[i], make)
		if kept and kept.revision > revision:
			newest = i
			revision = kept.revision
	var path := slots[1 - newest] if newest >= 0 else slots[0]
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify({
		"revision": revision + 1, "build": ProjectSettings.get_setting("application/config/version"),
		"written_at": Time.get_datetime_string_from_system(true), "checksum": state.sha256_text(), "state": state,
	}))
	file.close()
	var back := _read(path, make)
	return not back.is_empty() and back.revision == revision + 1 and OS.is_userfs_persistent()


## The newest good save, or null. A damaged file is left alone and the other one is used.
static func _load(slots: Array[String], make: Callable) -> Variant:
	var best: Variant = null
	var revision := 0
	status = EMPTY
	for path in slots:
		var kept := _read(path, make)
		if kept and kept.revision > revision:
			best = kept.saved
			revision = kept.revision
		elif not kept and FileAccess.file_exists(path):
			status = DAMAGED
	if best:
		status = READY
	return best


static func _read(path: String, make: Callable) -> Dictionary:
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
	var saved: Variant = make.call(json.data)
	return {"saved": saved, "revision": int(kept.revision)} if saved else {}
