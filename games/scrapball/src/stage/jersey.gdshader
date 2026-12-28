shader_type canvas_item;
// Players are drawn once, in a pink that nothing else uses. This swaps the pink for the club colour,
// which arrives as the sprite's own modulate, so every club shares one set of pictures and one material.

varying vec4 club;

void vertex() {
	club = COLOR;
	COLOR = vec4(1.0);
}

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	float pink = max(0.0, min(c.r, c.b) - c.g);
	COLOR = vec4(c.rgb - vec3(pink, 0.0, pink) + club.rgb * pink, c.a * club.a);
}
