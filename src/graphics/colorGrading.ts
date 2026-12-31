export interface ColorGradingParams {
  readonly contrast: number;
  readonly saturation: number;
  readonly warmth: number;
  readonly tint: number;
  readonly lift: number;
  readonly gain: number;
  readonly vignette: number;
}

export const COLOR_GRADING_PRESETS = {
  daylight: { contrast: 1.08, saturation: 1.08, warmth: 0.048, tint: 0.0, lift: 0.006, gain: 1.03, vignette: 0.12 },
  afternoon: { contrast: 1.09, saturation: 1.12, warmth: 0.06, tint: -0.008, lift: 0.0, gain: 1.04, vignette: 0.16 },
  golden_hour: { contrast: 1.15, saturation: 1.14, warmth: 0.042, tint: -0.016, lift: 0.008, gain: 1.06, vignette: 0.18 },
  overcast: { contrast: 1.0, saturation: 0.86, warmth: -0.028, tint: 0.006, lift: 0.012, gain: 0.99, vignette: 0.14 },
  evening: { contrast: 1.11, saturation: 1.06, warmth: 0.03, tint: 0.018, lift: -0.006, gain: 1.02, vignette: 0.2 },
  night: { contrast: 1.14, saturation: 0.94, warmth: -0.075, tint: 0.012, lift: -0.012, gain: 1.06, vignette: 0.22 },
} as const satisfies Record<string, ColorGradingParams>;

export const ColorGradingShader = {
  name: 'ShohorColorGradingShader',
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.1 },
    uWarmth: { value: 0.025 },
    uTint: { value: 0.0 },
    uLift: { value: 0.0 },
    uGain: { value: 1.04 },
    uVignette: { value: 0.14 },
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
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(tex.rgb, vec3(0.0));

      // Cool violet-slate shadow / warm coral-gold highlight split (photographic golden hour)
      float lumaPre = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shMask = 1.0 - smoothstep(0.08, 0.55, lumaPre);
      c = mix(c, c * vec3(0.95, 0.93, 1.09), shMask * clamp(uWarmth * 6.0, 0.0, 0.45));
      c.r *= 1.0 + uWarmth;
      c.g *= 1.0 + uTint;
      c.b *= 1.0 - uWarmth * 0.55;

      // Lift/gain & S-curve contrast around linear mid-grey (0.18)
      c = c * uGain + vec3(uLift);
      c = max((c - 0.18) * uContrast + 0.18, vec3(0.0));

      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(luma), c, uSaturation), vec3(0.0));

      // Gentle optical vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.32, 0.82, dot(d, d) * 1.9) * uVignette;
      c *= vig;

      gl_FragColor = vec4(c, tex.a);
    }
  `,
};
