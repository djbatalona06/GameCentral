shader_type canvas_item;
// Everything that stands up around the field, as one mesh measured in feet. The chip works out where each corner lands.
// CUSTOM0: height, then how far right and down of that spot this corner is (for things that always face us), then which
// half of the crowd it bobs with.

uniform vec4 lens; // back, height, horizon, focal
uniform vec4 aim; // center x, across, toward, scenery slide
uniform vec2 bob; // pixels each half of the crowd is off its seat

void vertex() {
	float k = lens.w / max(5.0, lens.x + aim.z * VERTEX.y);
	VERTEX = vec2(aim.x + aim.z * (VERTEX.x - aim.y) * k, lens.z + (lens.y - CUSTOM0.x) * k) + CUSTOM0.yz * k;
	VERTEX.y -= CUSTOM0.w == 1.0 ? bob.x : CUSTOM0.w == 2.0 ? bob.y : 0.0;
}
