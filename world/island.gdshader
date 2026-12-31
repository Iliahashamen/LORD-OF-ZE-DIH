shader_type canvas_item;
// The painted island: slow cloud shadows everywhere, soft clouds over the towns that are still locked.
uniform sampler2D fog : filter_linear, repeat_disable;
uniform sampler2D cloud : filter_linear_mipmap, repeat_enable;
uniform float t = 0.0;

void fragment() {
	vec2 w = UV * vec2(1.556, 1.0);
	float a = texture(cloud, w * 1.05 + vec2(t * 0.0040, t * 0.0012)).r;
	float b = texture(cloud, w * 2.30 + vec2(-t * 0.0026, t * 0.0018) + 0.37).r;
	float s = texture(cloud, w * 0.75 + vec2(t * 0.0055, t * 0.0020) + 0.61).r;
	vec3 c = texture(TEXTURE, UV).rgb;
	c *= 1.0 - 0.20 * smoothstep(0.52, 0.70, s);
	float f = texture(fog, UV).r;
	float n = a * 0.62 + b * 0.38;
	c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(0.92, 0.98, 1.08), f * 0.42);
	c = mix(c, mix(vec3(0.56, 0.61, 0.68), vec3(0.86, 0.88, 0.90), smoothstep(0.35, 0.68, b * 0.6 + a * 0.4)), smoothstep(0.34, 0.74, n + (f - 0.6) * 0.34) * f * 0.70);
	COLOR = vec4(c, 1.0);
}
