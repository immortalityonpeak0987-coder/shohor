import { ThirdPersonCamera } from './camera/thirdPerson';
import { CONFIG } from './config';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { createRenderer } from './core/renderer';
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
}

declare global {
  interface Window {
    __game?: {
      observe: () => GameObservation;
    };
  }
}

async function bootstrap(): Promise<void> {
  const loading = new LoadingScreen();
  const physics = await PhysicsWorld.create();
  const view = createRenderer();
  const input = new InputManager(view.renderer.domElement);
  const lighting = addLighting(view.scene);

  const tile = await loadMapTile(CONFIG.map.tileUrl, view.scene, physics);
  const s = tile.spawn;

  const taxi = new Taxi(view.scene, physics, {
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

      hud.update(frameDt, fps, targetPos, input.isPointerLocked(), mode, taxiSpeed, prompt);
      view.render();
    },
  });

  window.__game = {
    observe: () => {
      const p = mode === 'drive' ? taxi.getInterpolatedPosition() : player.getPosition();
      return {
        mode,
        position: { x: p.x, y: p.y, z: p.z },
        speed: player.getSpeed(),
        taxiSpeed: taxi.getSpeedKmh(),
        grounded: player.isGrounded(),
        fps: loop.getFps(),
      };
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
