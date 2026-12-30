shader_type canvas_item;
// The field, worked out afresh for every pixel: find the spot on the ground this pixel looks at, then ask how far it is
// from each shape (in feet). Sharp from any height, and it never has to be painted again.

uniform vec4 lens; // back, height, horizon, focal
uniform vec4 aim; // center x, across, toward, how far the scenery has slid down

const vec3 INK = vec3(0.106, 0.129, 0.110);
const vec3 PAPER = vec3(0.961, 0.902, 0.769);
const vec3 CLAY = vec3(0.710, 0.353, 0.212);
const vec3 EDGE = vec3(0.561, 0.267, 0.153);

varying vec2 at;
varying vec4 tint;

void vertex() {
	VERTEX.y = max(VERTEX.y, 119.0 + min(lens.z, 148.0 + aim.w)); // no work for the sky
	at = VERTEX + vec2(-240.0, -120.0);
	tint = COLOR;
}

// Feet to pixels, for the outline of a shape. Negative is inside.
float px(float d, float one) {
	return d / max(length(vec2(dFdx(d), dFdy(d))), 0.0001) * one;
}

float cover(float d) {
	return clamp(0.5 - d, 0.0, 1.0);
}

// A filled shape with an outline `wide` pixels thick around it. p is pixels from its edge.
void paint(inout vec3 c, float p, float one, vec3 fill, vec3 line, float wide) {
	c = mix(c, line, cover((p - wide) / one));
	c = mix(c, fill, cover(p / one));
}

float diamond(vec2 p, vec2 size) {
	vec2 n = normalize(1.0 / size);
	return dot(abs(p), n) - size.x * n.x;
}

float slab(vec2 p, vec2 size) {
	vec2 d = abs(p) - size;
	return max(d.x, d.y);
}

// First and third together, since the field is the same on both sides, and second. foot is pixels per foot, across and deep.
float bases(vec2 p, vec2 foot, float drop) {
	vec2 size = vec2(2.6, 3.6) * foot;
	vec2 down = vec2(0.0, drop);
	return min(diamond(vec2(abs(p.x) - 63.6, p.y - 63.6) * foot + down, size), diamond((p - vec2(0.0, 127.3)) * foot + down, size));
}

float odd(float v) {
	return step(1.0, mod(floor(v), 2.0));
}

// Print dots, in rows that step sideways.
float dots(vec2 p, float gap, float size) {
	p /= gap;
	p.y *= 2.0;
	float row = floor(p.y);
	vec2 q = vec2(fract(p.x + mod(row, 2.0) * 0.5) - 0.5, (fract(p.y) - 0.5) * 0.5) * gap;
	return clamp(size - length(q) + 0.5, 0.0, 1.0) * step(0.25, size);
}

void fragment() {
	float one = fwidth(at.x); // stage pixels in one real pixel
	float k = max(at.y - lens.z, 0.01) / lens.y;
	vec2 p = vec2(aim.y + aim.z * (at.x - aim.x) / k, aim.z * (lens.w / k - lens.x));
	float side = abs(p.x);

	// Inside the walls? Past them the hill behind the seats shows, and above that nothing, so the city does.
	float r = max(length(p), 0.01);
	float wall = r - 300.0 - 50.0 * max(0.0, (p.y * p.y - p.x * p.x) / (r * r));
	float edge = p.y > side ? wall : side - 212.0 - 50.0 * clamp((212.0 - p.y) / 92.0, 0.0, 1.0);
	if (aim.z < 0.0) {
		edge = max(-44.0 - p.y, max((side - 70.0) * 0.56 - (p.y + 44.0) * 0.829, (side - 150.0) * 0.731 - (p.y - 10.0) * 0.682));
	}
	float above = at.y - lens.z;
	float grassy = above > 0.5 ? cover(px(edge, one) / one) : 0.0;
	float hill = clamp((at.y - 148.0 - aim.w) / one, 0.0, 1.0);

	const vec3 HILL = vec3(0.247, 0.373, 0.259);
	vec3 c = HILL;
	if (grassy > 0.0) { // the seats hide the rest
		c = mix(vec3(0.294, 0.431, 0.294), vec3(0.329, 0.478, 0.322), odd(p.x / 32.0 + 100.0));
		c = mix(c, INK, 0.05 * odd((p.y + 400.0) / 30.0));
		c = mix(c, INK, 0.10 * dots(at, 13.0, (at.y - 180.0) / 330.0));
		if (p.y > side) {
			c = mix(c, vec3(0.725, 0.541, 0.361), cover(px(-14.0 - wall, one) / one));
		}

		// The infield: a big round patch cut off along the foul lines, then the square of grass put back.
		vec2 q = p - vec2(0.0, 60.5);
		float patch = max(length(q) - 95.0, max((side - 12.0) * 0.622 - (p.y + 4.0) * 0.783, -4.0 - p.y));
		float dirt = px(min(patch, length(p) - 14.0), one);
		// Foul lines. They never get thinner than a pixel, however far away.
		float foul = abs(side - p.y - 0.2);
		float thick = max(0.5, fwidth(side - p.y) * 0.6);
		float line = clamp((thick - foul) / fwidth(side - p.y) + 0.5, 0.0, 1.0) * step(3.0, p.y);
		if (dirt < 12.0) { // most of the screen is outfield, and skips all this
			paint(c, dirt, one, CLAY, EDGE, 3.5);
			c = mix(c, EDGE, 0.35 * dots(at + 3.0, 10.0, 0.6 + (at.y - 240.0) / 240.0) * step(patch, 0.0) * step(240.0, at.y));
			float far = lens.w / k;
			vec2 foot = vec2(k, lens.y * lens.w / (far * far)); // small flat things are measured in pixels, or they smear when seen from low down
			vec3 mown = mix(vec3(0.361, 0.518, 0.345), vec3(0.400, 0.561, 0.376), odd(p.x / 14.0 + 100.0));
			paint(c, px(diamond(p - vec2(0.0, 64.0), vec2(56.0, 55.0)), one), one, mown, vec3(0.239, 0.361, 0.243), 3.0);
			paint(c, px(length(p) - 13.0, one), one, CLAY, EDGE, 2.5);
			paint(c, px(length(q) - 9.5, one), one, CLAY, EDGE, 2.5);
			paint(c, px(length(q - vec2(0.0, 1.0)) - 6.0, one), one, vec3(0.745, 0.435, 0.310), CLAY, 0.0);
			paint(c, slab((q - vec2(0.0, 0.1)) * foot, vec2(1.4, 0.4) * foot), one, PAPER, INK, 2.0);
			c = mix(c, PAPER, line);
			// Batter's boxes, bases and home.
			float box = px(slab(vec2(side - 4.0, p.y + 0.1), vec2(2.2, 3.5)), one);
			c = mix(c, PAPER, cover((abs(box) - 2.0) / one));
			paint(c, bases(p, foot, aim.z * min(4.0, foot.y * 2.0)), one, INK, INK, 3.0); // the side of the bag
			paint(c, bases(p, foot, 0.0), one, PAPER, INK, 2.5);
			paint(c, max(slab(p * foot, vec2(1.3, 1.5) * foot), (side - p.y - 1.5) / length(1.0 / foot)), one, PAPER, INK, 2.5);
		} else {
			c = mix(c, PAPER, line);
		}
		c = mix(HILL, c, grassy);
	}
	float grain = fract(52.983 * fract(dot(floor(at * 1.4), vec2(0.06711, 0.00584)))) - 0.5;
	COLOR = vec4(c + grain * 0.04, max(grassy, hill)) * tint;
}
