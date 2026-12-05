precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uGlow;
uniform vec3 uHalo;
uniform float uRecolor;

void main() {
    vec2 p = vTextureCoord;
    vec2 stepSize = uInputSize.zw * 4.0;
    vec4 original = texture(uTexture, p);
    float value = max(max(original.r, original.g), original.b);
    vec3 recolored = mix(uHalo * value, vec3(value), pow(value, 4.0) * 0.75);
    original.rgb = mix(original.rgb, recolored, uRecolor);
    float ring = 0.0;
    ring += texture(uTexture, clamp(p + vec2(stepSize.x, 0.0), uInputClamp.xy, uInputClamp.zw)).a;
    ring += texture(uTexture, clamp(p - vec2(stepSize.x, 0.0), uInputClamp.xy, uInputClamp.zw)).a;
    ring += texture(uTexture, clamp(p + vec2(0.0, stepSize.y), uInputClamp.xy, uInputClamp.zw)).a;
    ring += texture(uTexture, clamp(p - vec2(0.0, stepSize.y), uInputClamp.xy, uInputClamp.zw)).a;
    float halo = clamp(ring * 0.21 * uGlow, 0.0, 1.0) * (1.0 - original.a);
    finalColor = vec4(original.rgb + uHalo * halo, original.a + halo);
}
