shader_type canvas_item;
// A building that comes out of the ground: what is still below its front edge is hidden, and the edge glows.
uniform float sunk = 0.0;      // how deep it still is, in points of the field
uniform float half_w = 60.0;   // half of its ground
uniform vec2 zoom = vec2(1.0);
varying vec2 at;
varying vec4 tint;

void vertex() {
	at = VERTEX * zoom;
	tint = COLOR;
	VERTEX.y += sunk / zoom.y;
	at.y += sunk;
}

void fragment() {
	float k = clamp(1.0 - abs(at.x) / half_w, 0.0, 1.0);
	float low = k * half_w * 0.723 + 5.0 - at.y;       // above the front edge of the ground
	vec4 c = texture(TEXTURE, UV);
	c.a *= smoothstep(0.0, 3.0, low);
	c.rgb = mix(c.rgb, vec3(1.0, 0.80, 0.30), 0.75 * (1.0 - smoothstep(0.0, 16.0, low)) * step(0.5, sunk));
	COLOR = c * tint;
}
