import { ThirdPersonCamera } from './camera/thirdPerson';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { createRenderer } from './core/renderer';
import { PlayerController } from './player/controller';
import { Hud } from './ui/hud';
import { buildLevel } from './world/level';
import { PhysicsWorld } from './world/physics';

export interface GameObservation {
  position: { x: number; y: number; z: number };
  speed: number;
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
  const physics = await PhysicsWorld.create();
  const view = createRenderer();
  const input = new InputManager(view.renderer.domElement);
  buildLevel(view.scene, physics);

  const player = new PlayerController(view.scene, physics);
  const camera = new ThirdPersonCamera(view.camera, player.getPosition());
  const hud = new Hud();
  const setPlayerOpacity = (opacity: number): void => player.setOpacity(opacity);

  const loop = new GameLoop({
    onFixedUpdate: (fixedDt) => {
      player.fixedUpdate(fixedDt, input, camera.getYaw());
      physics.step();
    },
    onRender: (alpha, frameDt, fps) => {
      player.syncRender(alpha);
      camera.update(
        frameDt,
        input,
        player.getInterpolatedPosition(),
        physics,
        player.collider,
        setPlayerOpacity,
      );
      hud.update(frameDt, fps, player.getInterpolatedPosition(), input.isPointerLocked());
      view.render();
    },
  });

  window.__game = {
    observe: () => {
      const p = player.getPosition();
      return {
        position: { x: p.x, y: p.y, z: p.z },
        speed: player.getSpeed(),
        grounded: player.isGrounded(),
        fps: loop.getFps(),
      };
    },
  };

  loop.start();
}

void bootstrap();
