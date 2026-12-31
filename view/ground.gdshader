shader_type canvas_item;
uniform sampler2D mask : filter_linear;
uniform sampler2D snow : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt : filter_linear_mipmap, repeat_enable;
uniform sampler2D rock : filter_linear_mipmap, repeat_enable;
uniform sampler2D ice : filter_linear_mipmap, repeat_enable;
uniform sampler2D field : filter_linear_mipmap, repeat_enable;
uniform float thaw = 0.0;          // 0 deep snow, 1 a town where spring has started
uniform float ash = 0.0;           // soot of the furnaces: brown ground, grey snow, oily water
uniform vec2 map_size = vec2(3200.0, 4600.0);

void fragment() {
	vec2 p = UV * map_size;
	vec2 t = p / 512.0;
	vec3 sn = texture(snow, t).rgb;
	// a second, larger sample hides the tiling
	vec3 big = texture(snow, t.yx * 0.23 + 0.37).rgb;
	vec3 c = sn * mix(0.86, 1.10, smoothstep(0.62, 0.95, big.g));
	float n = (sn.g - 0.8) * 1.6 + (texture(dirt, t * 0.9 + 0.2).g - 0.4) * 1.3;
	vec4 m = texture(mask, UV + (texture(dirt, t * 0.31).rg - 0.45) * 0.010);
	if (thaw > 0.0) {
		float w = texture(dirt, t * 0.11 + 0.31).g * 0.55 + texture(dirt, t.yx * 0.047 + 0.7).r * 0.75 + (sn.g - 0.8) * 0.5;
		vec3 grass = texture(dirt, t * 0.8 + 0.4).rgb * mix(vec3(0.66, 0.74, 0.50), vec3(0.62, 0.52, 0.46), ash);
		c *= mix(vec3(1.0), vec3(0.74, 0.70, 0.68), ash);
		w += ash * 0.07;
		c = mix(c, grass, (0.76 + 0.14 * ash) * thaw * smoothstep(0.47, 0.66, w));
	}
	c = mix(c, texture(rock, t * 0.9).rgb * 0.95, smoothstep(0.45, 0.75, m.a + n * 0.7));
	c = mix(c, texture(dirt, t).rgb, 0.88 * smoothstep(0.38, 0.72, m.r + n * 0.55));
	c = mix(c, texture(field, t).rgb, smoothstep(0.4, 0.6, m.g + n * 0.25));
	float bank = smoothstep(0.12, 0.5, m.b + n * 0.15);
	c = mix(c, c * vec3(0.70, 0.76, 0.84), bank);
	vec3 wet = texture(ice, t * 0.8).rgb;
	// no cracked ice where it has melted: calm dark water with faint ripples
	wet = mix(wet, textureLod(ice, t * 0.8, 4.0).rgb * (0.80 + 0.9 * (texture(snow, t * vec2(0.55, 2.6)).g - 0.62)), 0.92 * thaw);
	c = mix(c, wet * mix(vec3(1.0), vec3(0.95, 0.74, 0.56), ash), smoothstep(0.52, 0.66, m.b + n * 0.12));
	COLOR = vec4(c * vec3(0.93, 0.95, 0.98), 1.0);
}
