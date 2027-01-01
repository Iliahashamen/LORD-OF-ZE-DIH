shader_type canvas_item;
// The dark map. Red: seen some time, green: somebody of ours looks at it right now. Two states are blended, so nothing jumps.
uniform sampler2D was : filter_linear;
uniform sampler2D now : filter_linear;
uniform sampler2D cloud : filter_linear_mipmap, repeat_enable;
uniform float mix_t = 1.0;
uniform vec2 cells = vec2(104.0, 150.0);
uniform vec2 map_size = vec2(3200.0, 4600.0);
uniform vec2 land = vec2(3200.0, 4600.0);
uniform float wide = 0.0;              // it also covers the frame around the land

vec2 look(vec2 uv) {
	vec2 q = 0.62 / cells;
	vec2 a = vec2(0.0);
	vec2 b = vec2(0.0);
	a += texture(was, uv + vec2(q.x, q.y)).rg + texture(was, uv + vec2(-q.x, q.y)).rg + texture(was, uv + vec2(q.x, -q.y)).rg + texture(was, uv - q).rg;
	b += texture(now, uv + vec2(q.x, q.y)).rg + texture(now, uv + vec2(-q.x, q.y)).rg + texture(now, uv + vec2(q.x, -q.y)).rg + texture(now, uv - q).rg;
	return mix(a, b, mix_t) * 0.25;
}

void fragment() {
	vec2 p = UV * (map_size + 2.0 * wide) - wide;
	vec2 uv = clamp(p, vec2(40.0), land - 40.0) / map_size;      // the frame is as dark as the land next to it
	vec2 n = vec2(texture(cloud, p / 1500.0).a, texture(cloud, p.yx / 1300.0 + 0.4).a) - 0.62;
	vec2 v = look(uv + n * 0.9 / cells);
	float seen = smoothstep(0.25, 0.85, v.x + n.x * 0.25);
	float eye = smoothstep(0.15, 0.9, v.y);
	float puff = texture(cloud, p / 1400.0 + 0.3).a;
	vec3 dark = mix(vec3(0.035, 0.042, 0.060), vec3(0.075, 0.088, 0.118), smoothstep(0.40, 0.82, puff));
	COLOR = vec4(mix(dark, vec3(0.04, 0.05, 0.09), seen), mix(1.0, 0.40 * (1.0 - eye), seen));
}
