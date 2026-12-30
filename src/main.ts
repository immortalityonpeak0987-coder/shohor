import { ThirdPersonCamera } from './camera/thirdPerson';
import { CONFIG } from './config';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { createRenderer } from './core/renderer';
import { EnvironmentManager } from './graphics/environment';
import { GraphicsEngine } from './graphics/manager';
import { MaterialLibrary } from './graphics/materials';
import type { EnvironmentPreset, GraphicsPreset } from './graphics/settings';
import { loadMapTile } from './map/loadTile';
import { PlayerController, type Vec3State } from './player/controller';
import { Hud } from './ui/hud';
import { LoadingScreen } from './ui/loading';
import { Taxi } from './vehicle/taxi';
import { addLighting } from './world/level';
import { PhysicsWorld } from './world/physics';

export type GameMode = 'walk' | 'drive';

export interface GameObservation {
  mode: GameMode;
  position: { x: number; y: number; z: number };
  speed: number;
  taxiSpeed: number;
  grounded: boolean;
  fps: number;
  gfx: {
    preset: GraphicsPreset;
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    frameMs: number;
  };
}

declare global {
  interface Window {
    __game?: {
      observe: () => GameObservation;
      setGraphicsPreset: (preset: GraphicsPreset) => void;
      setEnvironmentPreset: (preset: EnvironmentPreset) => void;
    };
  }
}

async function bootstrap(): Promise<void> {
  const loading = new LoadingScreen();
  const physics = await PhysicsWorld.create();
  const view = createRenderer();
  const gfx = new GraphicsEngine(view.renderer, 'ultra');
  view.applySettings(gfx.getSettings());
  const mats = new MaterialLibrary(gfx.getSettings());
  const input = new InputManager(view.renderer.domElement);
  const lighting = addLighting(view.scene);
  const env = new EnvironmentManager(view.renderer, view.scene);
  const applyEnv = (preset: EnvironmentPreset): void => {
    gfx.setEnvironmentPreset(preset);
    const params = env.applyPreset(preset);
    lighting.applyEnvironment(params, env.getSunDirection());
  };
  applyEnv('daylight');
  lighting.applyGraphicsSettings(gfx.getSettings());
  gfx.onPresetChange((s) => {
    view.applySettings(s);
    lighting.applyGraphicsSettings(s);
  });

  const tile = await loadMapTile(CONFIG.map.tileUrl, view.scene, physics, mats);
  const s = tile.spawn;

  const taxi = new Taxi(view.scene, physics, mats, {
    x: s.x,
    y: CONFIG.taxi.spawn.y,
    z: s.z,
    yaw: s.yaw,
  });

  // Spawn player on the road slightly behind the taxi (within enter range)
  const player = new PlayerController(view.scene, physics);
  player.setBounds(
    tile.bounds.width * 0.5 + CONFIG.map.groundMargin,
    tile.bounds.depth * 0.5 + CONFIG.map.groundMargin,
  );
  const px = s.x - Math.sin(s.yaw) * 3.2;
  const pz = s.z - Math.cos(s.yaw) * 3.2;
  player.teleport(px, CONFIG.player.spawn.y, pz);
  lighting.updateShadowCenter(px, pz);

  const camera = new ThirdPersonCamera(view.camera, player.getPosition());
  camera.setChaseYaw(Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw)));

  const hud = new Hud();
  const setPlayerOpacity = (opacity: number): void => player.setOpacity(opacity);
  const exitPos: Vec3State = { x: 0, y: 0, z: 0 };

  let mode: GameMode = 'walk';

  const handleInteract = (): void => {
    if (!input.consumeInteract()) return;
    if (mode === 'walk' && taxi.canEnter(player.getPosition())) {
      mode = 'drive';
      player.setActive(false);
      player.setOpacity(1);
      camera.setChaseYaw(taxi.getForwardYaw());
    } else if (mode === 'drive' && taxi.canExit()) {
      taxi.computeExitPosition(exitPos, physics);
      mode = 'walk';
      input.consumeJump();
      player.teleport(exitPos.x, exitPos.y, exitPos.z);
      player.setActive(true);
    }
  };

  const loop = new GameLoop({
    onFixedUpdate: (fixedDt) => {
      handleInteract();
      if (mode === 'walk') {
        player.fixedUpdate(fixedDt, input, camera.getYaw());
      }
      taxi.fixedUpdate(fixedDt, input, mode === 'drive');
      physics.step();
    },
    onRender: (alpha, frameDt, fps) => {
      taxi.syncRender(alpha);
      const isDriving = mode === 'drive';
      if (!isDriving) player.syncRender(alpha);

      const targetPos = isDriving ? taxi.getInterpolatedPosition() : player.getInterpolatedPosition();
      const excludeCol = isDriving ? taxi.chassisCollider : player.collider;
      lighting.updateShadowCenter(targetPos.x, targetPos.z);
      camera.update(
        frameDt,
        input,
        targetPos,
        physics,
        excludeCol,
        setPlayerOpacity,
        isDriving,
        taxi.getForwardYaw(),
      );

      const taxiSpeed = taxi.getSpeedKmh();
      let prompt = '';
      if (isDriving) {
        prompt = taxi.canExit() ? 'E to exit' : 'Slow under 5 km/h to exit';
      } else if (taxi.canEnter(player.getPosition())) {
        prompt = 'E to enter';
      }

      const perf = gfx.getPerfSnapshot();
      const gfxLine = `GFX: ${gfx.getSettings().preset.toUpperCase()} · ${perf.calls} dc · ${(perf.triangles / 1000).toFixed(0)}k tris`;
      hud.update(frameDt, fps, targetPos, input.isPointerLocked(), mode, taxiSpeed, prompt, gfxLine);
      view.render();
      gfx.monitor.sample(view.renderer, frameDt);
    },
  });

  window.__game = {
    observe: () => {
      const p = mode === 'drive' ? taxi.getInterpolatedPosition() : player.getPosition();
      const perf = gfx.getPerfSnapshot();
      return {
        mode,
        position: { x: p.x, y: p.y, z: p.z },
        speed: player.getSpeed(),
        taxiSpeed: taxi.getSpeedKmh(),
        grounded: player.isGrounded(),
        fps: loop.getFps(),
        gfx: {
          preset: gfx.getSettings().preset,
          calls: perf.calls,
          triangles: perf.triangles,
          geometries: perf.geometries,
          textures: perf.textures,
          frameMs: perf.frameMs,
        },
      };
    },
    setGraphicsPreset: (preset) => {
      gfx.setPreset(preset);
    },
    setEnvironmentPreset: (preset) => {
      applyEnv(preset);
    },
  };

  loading.hide();
  loop.start();
}

void bootstrap().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : 'Failed to initialize Shohor.';
  console.error(msg);
  const screen = new LoadingScreen();
  screen.setError(`Error: ${msg}`);
});
