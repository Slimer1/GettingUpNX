#version 460
layout (location = 0) in vec3 inPos;
layout (location = 1) in vec2 inUv;
layout (location = 2) in vec4 inColor;
layout (location = 0) out vec2 outUv;
layout (location = 1) out vec4 outColor;
layout (std140, binding = 0) uniform Transform { mat4 toScreen; } u;
void main()
{
    gl_Position = u.toScreen * vec4(inPos, 1.0);
    outUv = inUv;
    outColor = inColor;
}
