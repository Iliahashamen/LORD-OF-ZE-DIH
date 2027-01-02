shader_type canvas_item;
// The land. Every texture carries its height in alpha, so snow lies on top of earth, grass grows over the edge of a road and stones stick out.
uniform sampler2D mask : filter_linear;                                  // r road, g field, b water, a stony ground
uniform sampler2D snow : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt : filter_linear_mipmap, repeat_enable;
uniform sampler2D rock : filter_linear_mipmap, repeat_enable;
uniform sampler2D ice : filter_linear_mipmap, repeat_enable;
uniform sampler2D field : filter_linear_mipmap, repeat_enable;
uniform sampler2D grass : filter_linear_mipmap, repeat_enable;
uniform float thaw = 0.0;          // 0 deep snow, 1 a town where spring has started
uniform float ash = 0.0;           // soot of the furnaces: brown ground, grey snow, oily water
uniform vec2 map_size = vec2(3200.0, 4600.0);
const vec2 SUN = vec2(-9.0, 9.0);  // the light comes from the left of the screen

void fragment() {
	vec2 p = UV * map_size;
	vec2 t = p / 512.0;
	vec4 sn = texture(snow, t);
	vec4 di = texture(dirt, t * 0.9 + 0.2);
	float slow = textureLod(dirt, p / 3700.0, 4.0).a * 0.62 + textureLod(snow, p.yx / 2300.0 + 0.3, 4.0).a * 0.38;     // broad light and dark, hides the tiling
	vec2 wob = (vec2(texture(dirt, t * 0.23).a, texture(snow, t.yx * 0.21 + 0.4).a) - 0.60) * 46.0;
	vec4 m = texture(mask, UV + wob / map_size);
	vec4 ml = texture(mask, UV + (wob + SUN) / map_size);                // the same, a step towards the light: gives every edge a lit and a dark side
	// snow, or grass with the last drifts on it
	vec3 c = sn.rgb * mix(0.90, 1.05, smoothstep(0.45, 0.72, slow));
	c = mix(c, c * vec3(0.90, 0.95, 1.03), smoothstep(0.62, 0.45, slow));
	float h = sn.a;
	if (thaw > 0.0) {
		vec4 g = ash > 0.0 ? texture(dirt, t * 0.8 + 0.4) * vec4(0.66, 0.56, 0.50, 1.0) : texture(grass, t);
		if (ash == 0.0) {
			g.rgb = mix(g.rgb, texture(grass, t.yx * 0.61 + 0.3).rgb, 0.35);
			g.rgb *= mix(vec3(0.84, 0.94, 0.86), vec3(1.34, 1.20, 1.02), smoothstep(0.48, 0.74, slow));
		}
		float d = textureLod(snow, p / 1500.0 + 0.13, 3.0).a * 0.60 + slow * 0.55 + (sn.a - 0.6) * 0.16 + (0.6 - g.a) * 0.14 + ash * 0.05;
		float drift = smoothstep(0.775, 0.815, d) * mix(1.0, 0.8, ash);
		float wet = smoothstep(0.72, 0.785, d) * (1.0 - drift);
		c = mix(g.rgb * (1.0 - 0.26 * wet), c * mix(vec3(0.95), vec3(0.62, 0.57, 0.55), ash), drift);
		h = mix(g.a, sn.a, drift);
	}
	// stony ground near the edge of the land
	vec4 ro = texture(rock, t * 0.8);
	float a = smoothstep(0.50, 0.64, m.a + (ro.a - h) * 0.55);
	c = mix(c, ro.rgb * mix(vec3(1.0), vec3(0.62, 0.55, 0.52), ash) * mix(0.86, 1.08, smoothstep(0.45, 0.7, slow)), a);
	// roads and yards
	float edge = m.r * (1.0 - m.r) * 4.0;
	float rag = textureLod(dirt, p / 620.0 + 0.7, 3.0).a - 0.60;          // bites and tongues along the edge, so no road looks cut with a knife
	float way_in = m.r + clamp(rag * 5.0, -0.34, 0.34) * edge;
	float r = smoothstep(0.41, 0.57, way_in + (di.a - h) * 0.42);
	c *= mix(vec3(1.0), mix(vec3(0.76, 0.73, 0.71), vec3(0.84, 0.80, 0.72), thaw), smoothstep(0.10, 0.44, way_in + (0.6 - h) * 0.3) * 0.75);      // trodden snow or grass beside it
	vec3 way = di.rgb * mix(vec3(0.98, 1.0, 1.06), vec3(0.96, 0.95, 0.90), thaw) * mix(vec3(1.0), vec3(0.66, 0.60, 0.58), ash);
	way *= mix(1.06, 0.88, smoothstep(0.9, 0.5, m.r));
	c = mix(c, way, r * 0.95);
	// fields
	vec4 fi = texture(field, t);
	vec3 crop = mix(fi.rgb * 1.12, sn.rgb * 0.94, (1.0 - thaw) * 0.88 * smoothstep(0.50, 0.40, fi.a + (0.6 - sn.a) * 0.22));
	float f = smoothstep(0.42, 0.60, m.g + (fi.a - 0.6) * 0.3);
	c = mix(c, crop * mix(vec3(1.0), vec3(0.72, 0.62, 0.56), ash), f);
	// the lit and the dark side of every step in the ground
	float step2 = (ml.r - m.r) * edge * 0.62 + (ml.g - m.g) * 0.22 + (ml.b - m.b) * 1.0;
	// water
	float b = m.b + (0.6 - h) * 0.16 * (1.0 - m.b);
	if (m.b > 0.01) {
		c = mix(c, c * mix(vec3(0.66, 0.74, 0.86), vec3(0.50, 0.47, 0.42), thaw), smoothstep(0.08, 0.45, b));          // wet bank
		vec2 s = vec2(0.0, 46.0) / map_size;
		float deep = min(texture(mask, UV + s).b, texture(mask, UV - s).b);
		vec3 w;
		if (thaw > 0.0) {
			vec2 q = p / vec2(760.0, 300.0);
			float k = texture(snow, q + vec2(TIME * 0.020, TIME * 0.004)).a + texture(snow, q * 1.7 + vec2(TIME * 0.031, 0.37)).a;
			w = mix(vec3(0.17, 0.30, 0.31), vec3(0.045, 0.145, 0.185), deep);
			w *= 0.72 + 0.44 * k * 0.9;
			w += vec3(0.30, 0.38, 0.40) * smoothstep(1.50, 1.72, k) * 0.55;
			w = mix(w, vec3(0.62, 0.72, 0.72), 0.55 * smoothstep(0.16, 0.0, abs(b - 0.70 - 0.10 * sin(TIME * 0.7 + p.x * 0.013) - (k - 1.2) * 0.3)) * (1.0 - deep));
			w = mix(w, w * vec3(1.05, 0.74, 0.52), ash);
		} else {
			w = texture(ice, t * 0.8).rgb * mix(vec3(1.25, 1.22, 1.18), vec3(0.82, 0.90, 0.95), deep);
			w = mix(w, vec3(0.72, 0.82, 0.90), 0.60 * smoothstep(0.30, 0.0, abs(b - 0.66)) * (1.0 - deep));                // a rim of white ice
		}
		float o = smoothstep(0.50, 0.60, b);
		c = mix(c, w, o);
		step2 *= 1.0 - 0.45 * o;
	}
	c *= 1.0 + clamp(step2, -0.42, 0.30);
	c = mix(vec3(dot(c, vec3(0.30, 0.55, 0.15))), c, 0.94) * vec3(0.975, 0.965, 0.94);            // a little of an old print
	COLOR = vec4(c, 1.0);
}
