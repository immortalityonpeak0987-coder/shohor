export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export type EnvironmentPreset =
  | 'daylight'
  | 'afternoon'
  | 'golden_hour'
  | 'overcast'
  | 'evening'
  | 'night';

export interface GraphicsSettings {
  readonly preset: GraphicsPreset;
  readonly maxPixelRatio: number;
  readonly shadowsEnabled: boolean;
  readonly shadowMapSize: number;
  readonly shadowExtent: number;
  readonly anisotropy: number;
  readonly envMapSize: number;
  readonly textureSize: number;
  readonly enableAoPass: boolean;
  readonly enableReflections: boolean;
  readonly reflectionSize: number;
  readonly particleCount: number;
  readonly volumetricFog: boolean;
  readonly postProcessing: boolean;
  readonly enableDof: boolean;
  readonly exposure: number;
}

export interface HardwareCaps {
  readonly maxTextureSize: number;
  readonly maxAnisotropy: number;
  readonly deviceMemoryGb: number;
}

const PRESET_TABLE: Record<GraphicsPreset, GraphicsSettings> = {
  low: {
    preset: 'low',
    maxPixelRatio: 1,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowExtent: 45,
    anisotropy: 1,
    envMapSize: 64,
    textureSize: 128,
    enableAoPass: false,
    enableReflections: false,
    reflectionSize: 256,
    particleCount: 150,
    volumetricFog: false,
    postProcessing: false,
    enableDof: false,
    exposure: 1.05,
  },
  medium: {
    preset: 'medium',
    maxPixelRatio: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowExtent: 55,
    anisotropy: 2,
    envMapSize: 128,
    textureSize: 256,
    enableAoPass: false,
    enableReflections: false,
    reflectionSize: 256,
    particleCount: 400,
    volumetricFog: true,
    postProcessing: true,
    enableDof: false,
    exposure: 1.06,
  },
  high: {
    preset: 'high',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowExtent: 68,
    anisotropy: 4,
    envMapSize: 256,
    textureSize: 512,
    enableAoPass: false,
    enableReflections: true,
    reflectionSize: 512,
    particleCount: 900,
    volumetricFog: true,
    postProcessing: true,
    enableDof: false,
    exposure: 1.08,
  },
  ultra: {
    preset: 'ultra',
    maxPixelRatio: 2,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowExtent: 75,
    anisotropy: 8,
    envMapSize: 256,
    textureSize: 512,
    enableAoPass: true,
    enableReflections: true,
    reflectionSize: 512,
    particleCount: 1600,
    volumetricFog: true,
    postProcessing: true,
    enableDof: false,
    exposure: 1.08,
  },
};

export function detectHardwareCaps(gl: WebGLRenderingContext | WebGL2RenderingContext, maxAniso: number): HardwareCaps {
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  return { maxTextureSize, maxAnisotropy: Math.max(1, maxAniso), deviceMemoryGb };
}

export function resolvePresetSettings(preset: GraphicsPreset, caps?: HardwareCaps): GraphicsSettings {
  const base = PRESET_TABLE[preset];
  if (!caps) return base;
  const safeShadow = Math.min(base.shadowMapSize, caps.maxTextureSize >= 4096 ? 2048 : 1024);
  const safeAniso = Math.min(base.anisotropy, caps.maxAnisotropy);
  const lowMem = caps.deviceMemoryGb < 4;
  return {
    ...base,
    shadowMapSize: lowMem ? Math.min(1024, safeShadow) : safeShadow,
    anisotropy: safeAniso,
    enableAoPass: lowMem ? false : base.enableAoPass,
    reflectionSize: lowMem ? Math.min(256, base.reflectionSize) : base.reflectionSize,
    particleCount: lowMem ? Math.floor(base.particleCount * 0.5) : base.particleCount,
  };
}
