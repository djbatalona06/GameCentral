## Headless rule checks. Run: npm test
extends SceneTree

const Auto := preload("res://tests/auto.gd")
var failed := 0
var passed := 0


## Not _init: by now the autoloads (Sound) exist, so screens can be tested too.
func _initialize() -> void:
	# Suites and season shards can run side by side: -- season_test 0  /  -- season_test 1 …
	var args := OS.get_cmdline_user_args()
	for file: String in [args[0]] if args else ["rules_test", "live_test", "app_test", "career_test", "season_test"]:
		var suite: Object = load("res://tests/%s.gd" % file).new()
		suite.t = self
		if file == "season_test" and args.size() > 1:
			suite.shard = int(args[1])
		for m in suite.get_method_list():
			if m.name.begins_with("test_"):
				suite.call(m.name)
	print("%d checks passed, %d failed" % [passed, failed])
	quit(1 if failed else 0)


func ok(condition: bool, what: String) -> void:
	if condition:
		passed += 1
	else:
		failed += 1
		printerr("FAILED: ", what)


func eq(got: Variant, want: Variant, what: String) -> void:
	ok(got == want, "%s: got %s, wanted %s" % [what, got, want])
