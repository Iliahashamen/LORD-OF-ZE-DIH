shader_type canvas_item;
// The edge of the land and the country around it. kind: 0 snow and ice, 1 water, 2 burnt stone.
uniform sampler2D snow : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt : filter_linear_mipmap, repeat_enable;
uniform sampler2D rock : filter_linear_mipmap, repeat_enable;
uniform vec2 land = vec2(8000.0);
uniform float wide = 3400.0;
uniform int kind = 0;
const float TALL = 165.0;              // the cliff, in points of the picture

void fragment() {
	vec2 p = UV * (land + 2.0 * wide) - wide;
	vec2 out2 = p - land;
	float n = textureLod(snow, p / 700.0, 3.0).a - 0.62;
	// far country
	vec3 c;
	float away = length(max(max(-p, out2), 0.0));
	if (kind == 0) {
		c = texture(snow, p / 620.0).rgb * vec3(0.86, 0.91, 1.0);
		float soft = textureLod(dirt, p / 3100.0, 4.5).a * 0.55 + textureLod(snow, p.yx / 2700.0 + 0.3, 4.0).a * 0.45;
		c *= mix(0.72, 1.0, smoothstep(0.48, 0.72, soft));                     // hollows lie in blue shade
	} else if (kind == 1) {
		vec2 w = vec2(p.x - p.y, (p.x + p.y) * 1.9) / 900.0;
		float a = texture(snow, w + vec2(TIME * 0.006, TIME * 0.004)).a + texture(snow, w * 1.7 - vec2(TIME * 0.005, -TIME * 0.006) + 0.4).a;
		c = mix(vec3(0.060, 0.155, 0.200), vec3(0.125, 0.265, 0.315), smoothstep(0.75, 1.70, a));
		c += vec3(0.35, 0.42, 0.44) * smoothstep(1.56, 1.80, a) * 0.22;
	} else {
		c = texture(rock, p / 520.0).rgb * vec3(0.44, 0.38, 0.36);
		float v = textureLod(snow, p / 1500.0, 4.5).a + (texture(rock, p / 520.0).a - 0.6) * 0.05;
		c = mix(c, vec3(1.0, 0.36, 0.08), (1.0 - smoothstep(0.0, 0.030, abs(v - 0.62))) * (0.55 + 0.2 * sin(TIME * 0.8 + p.x * 0.004)));
	}
	// the cliff below the two near sides: how far down the picture, straight under the rim
	float t = max(out2.x, out2.y);
	bool right = out2.x > out2.y;
	vec2 top = p - t;
	float down = t * 1.2;
	float tall = TALL * (1.0 + n * 1.1);
	float along = right ? top.y : top.x;
	bool near2 = t > 0.0 && top.x > -30.0 && top.y > -30.0;
	if (near2) {
		float foot = down - tall;
		if (foot < 0.0) {
			vec2 q = vec2(along / 330.0, down / 300.0);
			vec4 wall = texture(rock, q * vec2(0.9, 0.62));
			float crack = smoothstep(0.55, 0.36, wall.a);           // dark gaps between the boulders
			float fine = textureLod(dirt, q * vec2(2.1, 1.2), 1.5).r;
			vec3 f = mix(vec3(0.47, 0.46, 0.47), vec3(0.46, 0.38, 0.29), kind == 1 ? 0.75 : 0.22) * (0.42 + 0.62 * fine + 0.75 * wall.g);
			f *= 0.72 + 0.50 * textureLod(dirt, vec2(along / 1400.0, down / 2600.0), 3.0).a * 0.75;
			f *= (right ? 0.58 : 0.95) * mix(1.0, 0.34, crack) * mix(1.05, 0.50, smoothstep(0.0, tall, down));
			if (kind == 2) f *= vec3(0.50, 0.44, 0.42);
			float lip = smoothstep(20.0, 8.0, down - 46.0 * (texture(snow, vec2(along / 310.0, 0.3)).a - 0.42));
			vec3 over = kind == 0 ? vec3(0.86, 0.90, 0.96) : (kind == 1 ? vec3(0.25, 0.30, 0.17) : vec3(0.16, 0.14, 0.13));
			f = mix(f, over * (right ? 0.82 : 1.0), lip);
			if (kind == 0) f = mix(f, vec3(0.84, 0.89, 0.96) * (right ? 0.75 : 1.0), smoothstep(0.70, 0.80, texture(snow, q.yx * vec2(0.5, 0.9) + 0.2).a + (wall.a - 0.6) * 0.5) * (0.9 - 0.5 * smoothstep(0.0, tall, down)));
			c = f;
		} else {
			c *= mix(0.42, 1.0, smoothstep(0.0, 120.0, foot));                       // its shadow
			if (kind == 1) {
				float wave = foot - 9.0 * sin(TIME * 0.9 + along * 0.02) - 26.0 * n;
				c = mix(c, vec3(0.72, 0.82, 0.84), 0.75 * smoothstep(13.0, 3.0, abs(wave - 10.0)));
			}
		}
	} else if (away > 0.0 && kind == 1 && t <= 0.0) {
		float wave = away + 7.0 * sin(TIME * 0.9 + (p.x + p.y) * 0.012) + 40.0 * n;
		c = mix(c, vec3(0.72, 0.82, 0.84), 0.7 * smoothstep(20.0, 5.0, abs(wave - 26.0)));
		c = mix(vec3(0.24, 0.21, 0.16), c, smoothstep(6.0, 16.0, wave));
	}
	vec3 mist = kind == 0 ? vec3(0.30, 0.36, 0.45) : (kind == 1 ? vec3(0.10, 0.19, 0.24) : vec3(0.09, 0.07, 0.07));
	c = mix(c, mist, smoothstep(900.0, 3000.0, away) * 0.85);
	COLOR = vec4(c * vec3(0.93, 0.95, 0.98), 1.0);
}
