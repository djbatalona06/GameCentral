// People are printed with pure magenta shirts and caps. This finds how much magenta is in each
// pixel and swaps exactly that much for the club's colour, which arrives as the sprite's self_modulate.
shader_type canvas_item;

varying vec4 shirt;

void vertex() {
	shirt = COLOR;
	COLOR = vec4(1.0);
}

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	float amount = max(0.0, min(c.r, c.b) - c.g);
	c.rgb += amount * (shirt.rgb - vec3(1.0, 0.0, 1.0));
	COLOR = c;
}
