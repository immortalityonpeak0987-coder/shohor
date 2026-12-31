import { ThirdPersonCamera } from './camera/thirdPerson';
import { CONFIG } from './config';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { createRenderer } from './core/renderer';
import { CrowdSystem } from './crowd/crowdSystem';
import type { ParticleMode } from './graphics/particles';
import { GraphicsPipeline } from './graphics/pipeline';
import type { EnvironmentPreset, GraphicsPreset } from './graphics/settings';
import { loadMapTile } from './map/loadTile';
import { PlayerController, type Vec3State } from './player/controller';
import { HumanAnimator } from './player/humanAnimator';
import { createHumanModel } from './player/humanModel';
import { TrafficSystem } from './traffic/trafficSystem';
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
    envPreset: EnvironmentPreset;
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
      setParticleMode: (mode: ParticleMode) => void;
      setCinematicDof: (enabled: boolean, focus?: number, aperture?: number, maxblur?: number) => void;
      setSlowMotion: (enabled: boolean) => void;
    };
  }
}

async function bootstrap(): Promise<void> {
  const loading = new LoadingScreen();
  const physics = await PhysicsWorld.create();
  const view = createRenderer();
  const lighting = addLighting(view.scene);
  const pipeline = new GraphicsPipeline(view.renderer, view.scene, view.camera, lighting, (s) => view.applySettings(s), 'ultra');
  const input = new InputManager(view.renderer.domElement);

  const tile = await loadMapTile(CONFIG.map.tileUrl, view.scene, physics, pipeline.materials);
  const s = tile.spawn;
  pipeline.initReflections(s.x, s.z, s.yaw);
  const crowd = new CrowdSystem(view.scene, tile.roads, s.x, s.z, 1000);
  const traffic = new TrafficSystem(view.scene, physics, tile.roads, s.x, s.z, 24);

  const taxi = new Taxi(view.scene, physics, pipeline.materials, { x: s.x, y: CONFIG.taxi.spawn.y, z: s.z, yaw: s.yaw });
  const player = new PlayerController(view.scene, physics);
  const seatedDriver = createHumanModel();
  const driverAnim = new HumanAnimator(seatedDriver);
  seatedDriver.root.visible = false;
  taxi.getDriverSeat().add(seatedDriver.root);
  player.setBounds(tile.bounds.width * 0.5 + CONFIG.map.groundMargin, tile.bounds.depth * 0.5 + CONFIG.map.groundMargin);
  const px = s.x - Math.sin(s.yaw) * 3.2;
  const pz = s.z - Math.cos(s.yaw) * 3.2;
  player.teleport(px, CONFIG.player.spawn.y, pz);

  const camera = new ThirdPersonCamera(view.camera, player.getPosition());
  camera.setChaseYaw(Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw)));

  const hud = new Hud();
  const setPlayerOpacity = (opacity: number): void => player.setOpacity(opacity);
  const exitPos: Vec3State = { x: 0, y: 0, z: 0 };
  let mode: GameMode = 'walk';

  const ENV_ORDER: readonly EnvironmentPreset[] = ['daylight', 'afternoon', 'golden_hour', 'overcast', 'evening', 'night'];
  const PARTICLE_ORDER: readonly ParticleMode[] = ['ambient', 'debris', 'rain', 'off'];
  let envIdx = 2; let partIdx = 0; let slowMo = false;
  const handleInteract = (): void => {
    if (input.consumeCycleEnv()) { envIdx = (envIdx + 1) % ENV_ORDER.length; pipeline.setEnvironmentPreset(ENV_ORDER[envIdx]); }
    if (input.consumeCycleParticles()) { partIdx = (partIdx + 1) % PARTICLE_ORDER.length; pipeline.setParticleMode(PARTICLE_ORDER[partIdx]); }
    if (input.consumeSlowMo()) { slowMo = !slowMo; loop.setTimeScale(slowMo ? 0.3 : 1); }
    if (!input.consumeInteract()) return;
    if (mode === 'walk' && taxi.canEnter(player.getPosition())) {
      mode = 'drive';
      player.setActive(false);
      player.setOpacity(1);
      seatedDriver.root.visible = true;
      camera.setChaseYaw(taxi.getForwardYaw());
    } else if (mode === 'drive' && taxi.canExit()) {
      taxi.computeExitPosition(exitPos, physics);
      mode = 'walk';
      seatedDriver.root.visible = false;
      input.consumeJump();
      player.teleport(exitPos.x, exitPos.y, exitPos.z);
      player.setActive(true);
    }
  };

  const loop = new GameLoop({
    onFixedUpdate: (fixedDt) => {
      handleInteract();
      if (mode === 'walk') player.fixedUpdate(fixedDt, input, camera.getYaw());
      taxi.fixedUpdate(fixedDt, input, mode === 'drive');
      const tp = taxi.getInterpolatedPosition();
      traffic.fixedUpdate(fixedDt, tp.x, tp.z);
      physics.step();
    },
    onRender: (alpha, frameDt, fps, scaledDt) => {
      taxi.syncRender(alpha);
      traffic.syncRender();
      const isDriving = mode === 'drive';
      if (!isDriving) player.syncRender(alpha, scaledDt);
      else driverAnim.applySeatedDrive(taxi.getSteerAngle());

      const targetPos = isDriving ? taxi.getInterpolatedPosition() : player.getInterpolatedPosition();
      const excludeCol = isDriving ? taxi.chassisCollider : player.collider;
      const shake = taxi.consumeCrashShake();
      if (shake > 0) camera.addShake(shake);
      camera.update(frameDt, input, targetPos, physics, excludeCol, setPlayerOpacity, isDriving, taxi.getForwardYaw());

      const taxiSpeed = taxi.getSpeedKmh();
      let prompt = '';
      if (isDriving) {
        const dmg = Math.round(taxi.getCrashDamage() * 100);
        prompt = taxi.canExit() ? (dmg >= 20 ? `E to exit · DMG ${dmg}% (R repair)` : 'E to exit') : (dmg >= 20 ? `DMG ${dmg}% · R repair` : 'Slow under 5 km/h to exit');
      } else if (taxi.canEnter(player.getPosition())) prompt = 'E to enter';

      const perf = pipeline.engine.getPerfSnapshot();
      const envName = pipeline.engine.getEnvironmentPreset().replace('_', ' ').toUpperCase();
      const ptName = pipeline.getParticleMode().toUpperCase();
      const slomoTag = slowMo ? ' · SLOW-MO (T)' : ' · (T) Slow-Mo';
      const gfxLine = `GFX: ${pipeline.engine.getSettings().preset.toUpperCase()} · ${envName} (C) · PT:${ptName} (P)${slomoTag} · ${perf.calls} dc`;
      hud.update(frameDt, fps, targetPos, input.isPointerLocked(), mode, taxiSpeed, prompt, gfxLine);

      const tp = taxi.getInterpolatedPosition();
      crowd.update(scaledDt, targetPos.x, targetPos.z, tp.x, tp.z);
      pipeline.renderFrame(scaledDt, targetPos.x, targetPos.y + 0.8, targetPos.z);
    },
  });

  window.__game = {
    observe: () => {
      const p = mode === 'drive' ? taxi.getInterpolatedPosition() : player.getPosition();
      const perf = pipeline.engine.getPerfSnapshot();
      return {
        mode,
        position: { x: p.x, y: p.y, z: p.z },
        speed: player.getSpeed(),
        taxiSpeed: taxi.getSpeedKmh(),
        grounded: player.isGrounded(),
        fps: loop.getFps(),
        gfx: {
          preset: pipeline.engine.getSettings().preset,
          envPreset: pipeline.engine.getEnvironmentPreset(),
          calls: perf.calls,
          triangles: perf.triangles,
          geometries: perf.geometries,
          textures: perf.textures,
          frameMs: perf.frameMs,
        },
      };
    },
    setGraphicsPreset: (preset) => pipeline.engine.setPreset(preset),
    setEnvironmentPreset: (preset) => pipeline.setEnvironmentPreset(preset),
    setParticleMode: (mode) => pipeline.setParticleMode(mode),
    setCinematicDof: (on, f, a, m) => pipeline.setCinematicDof(on, f, a, m),
    setSlowMotion: (enabled) => { slowMo = enabled; loop.setTimeScale(enabled ? 0.3 : 1); },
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
