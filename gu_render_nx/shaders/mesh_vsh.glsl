#version 460
layout (location = 0) in vec3 inPos;
layout (location = 1) in vec3 inNormal;
layout (location = 2) in vec2 inUv;
layout (location = 3) in vec2 inUv2;
layout (location = 4) in vec2 inUv3;
layout (location = 5) in vec4 inWeight;
layout (location = 6) in uvec4 inBone;
layout (location = 7) in vec4 inColor;     // B,G,R,A, from its own buffer: copies of a model share all but this
layout (location = 0) out vec2 outUv;
layout (location = 1) out vec2 outUv2;
layout (location = 2) out vec2 outUv3;
layout (location = 3) out vec3 outNormal;
layout (location = 4) out vec4 outLight;
layout (location = 5) out vec3 outPos;
layout (std140, binding = 0) uniform Transform { mat4 toScreen; mat4 toView; vec4 ambient; vec4 fogColor; vec4 fog; } u;
layout (std140, binding = 1) uniform Bones { vec4 column[3 * 64]; } b;     // GU_MAX_BONES
void main()
{
    vec3 pos = inPos, normal = inNormal * 2.0 - 1.0;
    float all = inWeight.x + inWeight.y + inWeight.z + inWeight.w;     // not always exactly 1 in the files
    if (all > 0.0) {
        vec4 weight = inWeight / all;
        vec4 x = vec4(0.0), y = vec4(0.0), z = vec4(0.0);
        for (int i = 0; i < 4; i++) {
            int at = int(inBone[i]) * 3;
            x += b.column[at] * weight[i];
            y += b.column[at + 1] * weight[i];
            z += b.column[at + 2] * weight[i];
        }
        pos = vec3(dot(x, vec4(inPos, 1.0)), dot(y, vec4(inPos, 1.0)), dot(z, vec4(inPos, 1.0)));
        normal = vec3(dot(x.xyz, normal), dot(y.xyz, normal), dot(z.xyz, normal));
    }
    gl_Position = u.toScreen * vec4(pos, 1.0);
    outNormal = mat3(u.toView) * normal;
    outPos = (u.toView * vec4(pos, 1.0)).xyz;
    outUv = inUv;
    outUv2 = inUv2;
    outUv3 = inUv3;
    outLight = vec4(inColor.bgr * u.ambient.w + u.ambient.rgb, inColor.a);
}
