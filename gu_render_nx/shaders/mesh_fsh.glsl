#version 460
// The game's surfaces, after the pixel shaders in default.xbe. See "How the game colours a surface" in LEVELS.md.
layout (location = 0) in vec2 inUv;
layout (location = 1) in vec2 inUv2;
layout (location = 2) in vec2 inUv3;
layout (location = 3) in vec3 inNormal;
layout (location = 4) in vec4 inLight;
layout (location = 5) in vec3 inPos;
layout (location = 0) out vec4 outColor;
layout (binding = 0) uniform sampler2D base;
layout (binding = 1) uniform sampler2D second;
layout (binding = 2) uniform sampler2D lightMap;
layout (std140, binding = 0) uniform Surface {
    float cutout, lit, glow, shine;         // order as in GuSurface
    float overlay, mirror, vertexAlpha, add;
    vec2 scroll; float lightMapUv3, faded;
} s;
layout (std140, binding = 1) uniform Transform { mat4 toScreen; mat4 toView; vec4 ambient; vec4 fogColor; vec4 fog; } u;
void main()
{
    vec4 c = texture(base, inUv + s.scroll);
    float alpha = c.a * inLight.a;
    if (alpha < s.cutout) discard;
    vec3 n = normalize(inNormal);
    vec4 over = texture(second, inUv2);
    vec4 around = texture(second, n.xy * vec2(0.5, -0.5) + 0.5);    // looked up by which way the surface faces
    // fogColor.w: a soft lamp over the viewer's left shoulder, for things without baked light. Not the game's lighting
    float lamp = 0.35 + 0.75 * (0.5 + 0.5 * dot(n, vec3(-0.37, 0.56, -0.74)));
    vec3 light = clamp(inLight.rgb + u.fogColor.w * lamp, 0.0, 1.0);
    light = mix(vec3(1.0), light, s.lit);
    light = mix(light, vec3(1.0), s.glow * c.a);
    vec3 rgb = mix(c.rgb, over.rgb, over.a * s.overlay);
    rgb = mix(rgb, around.rgb, around.a * s.mirror);
    rgb = rgb * light + around.rgb * alpha * s.shine;
    rgb *= texture(lightMap, mix(inUv2, inUv3, s.lightMapUv3)).rgb;
    float clear = max(1.0 - u.fog.z, 1.0 - clamp((length(inPos) - u.fog.x) * u.fog.y, 0.0, 1.0));
    rgb = mix(u.fogColor.rgb * (1.0 - s.add), rgb, clear);
    outColor = vec4(rgb, (s.vertexAlpha > 0.5 ? inLight.a : alpha) * (1.0 - s.faded));
}
