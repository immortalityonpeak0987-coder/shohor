export interface ColorGradingParams {
  readonly contrast: number;
  readonly saturation: number;
  readonly warmth: number;
  readonly tint: number;
  readonly lift: number;
  readonly gain: number;
}

export const COLOR_GRADING_PRESETS = {
  daylight: { contrast: 1.04, saturation: 1.06, warmth: 0.015, tint: 0.0, lift: 0.0, gain: 1.02 },
  afternoon: { contrast: 1.06, saturation: 1.08, warmth: 0.045, tint: -0.005, lift: 0.0, gain: 1.02 },
  golden_hour: { contrast: 1.09, saturation: 1.12, warmth: 0.085, tint: -0.01, lift: 0.005, gain: 1.04 },
  overcast: { contrast: 0.98, saturation: 0.88, warmth: -0.02, tint: 0.005, lift: 0.01, gain: 0.98 },
  evening: { contrast: 1.08, saturation: 1.02, warmth: 0.02, tint: 0.015, lift: -0.005, gain: 1.0 },
  night: { contrast: 1.1, saturation: 0.92, warmth: -0.06, tint: 0.01, lift: -0.01, gain: 1.04 },
} as const satisfies Record<string, ColorGradingParams>;

export const ColorGradingShader = {
  name: 'ShohorColorGradingShader',
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.06 },
    uWarmth: { value: 0.015 },
    uTint: { value: 0.0 },
    uLift: { value: 0.0 },
    uGain: { value: 1.02 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uTint;
    uniform float uLift;
    uniform float uGain;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(tex.rgb, vec3(0.0));

      // Subtle white balance in linear HDR space (avoids exaggerated teal-orange look)
      c.r *= 1.0 + uWarmth;
      c.g *= 1.0 + uTint;
      c.b *= 1.0 - uWarmth * 0.85;

      // Shadow lift & highlight gain
      c = c * uGain + vec3(uLift);
      // Contrast around mid-grey pivot
      c = max((c - 0.18) * uContrast + 0.18, vec3(0.0));

      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(luma), c, uSaturation), vec3(0.0));

      gl_FragColor = vec4(c, tex.a);
    }
  `,
};
