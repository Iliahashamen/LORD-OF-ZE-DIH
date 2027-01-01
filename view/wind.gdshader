shader_type canvas_item;
// Trees, bushes and wild mushrooms in the wind: the picture leans from its foot (which stays where it is) and the leaves tremble a little.
// One material for all of a kind, so they are still drawn together; the game itself does nothing per tree.
uniform float lean = 0.030;     // how far the top goes, as a part of the height
uniform float leaves = 1.3;     // trembling, in points of the picture
varying vec2 at;
varying float when;
varying vec4 tint;

void vertex() {
	vec2 p = MODEL_MATRIX[3].xy;
	float gust = sin(TIME * 0.9 - p.x * 0.0035 - p.y * 0.0021);                 // runs over the country
	float own = sin(TIME * (1.9 + 0.6 * fract(p.x * 0.137)) + p.x * 0.7 + p.y * 1.3);
	float side = MODEL_MATRIX[0][0] < 0.0 ? -1.0 : 1.0;
	VERTEX.x -= VERTEX.y * lean * side * (0.25 + 0.75 * gust + 0.45 * own);
	at = VERTEX;
	tint = COLOR;
	when = TIME * 3.1 + p.x;
}

void fragment() {
	float up = clamp(-at.y * 0.012, 0.0, 1.0);
	vec2 d = vec2(sin(when + at.y * 0.09), 0.6 * sin(when * 0.8 + at.x * 0.11)) * leaves * up * TEXTURE_PIXEL_SIZE;
	COLOR = texture(TEXTURE, UV + d) * tint;        // COLOR already holds the picture, so it must not be used here
}
