import { HUMAN_METRICS, getHumanEyeHeight } from './human-scale.js';

export class CameraController {
  constructor(camera, player, metrics = HUMAN_METRICS) {
    this.camera = camera;
    this.player = player;
    this.metrics = metrics;
    this.mode = 'third';
  }
  setMode(mode) {
    this.mode = mode === 'first' ? 'first' : 'third';
    return this.mode;
  }
  update(yaw) {
    const p = this.player.position;
    const eyeHeight = getHumanEyeHeight(this.metrics.playerHeight);
    if (this.mode === 'first') {
      this.camera.position.set(p.x, p.y + eyeHeight, p.z);
      this.camera.lookAt(
        p.x + Math.sin(yaw) * 12,
        p.y + eyeHeight * 0.97,
        p.z + Math.cos(yaw) * 12
      );
      this.player.visible = false;
    } else {
      const target = this.camera.position.clone();
      target.set(
        p.x - Math.sin(yaw) * this.metrics.thirdPersonDistance,
        p.y + this.metrics.thirdPersonCameraHeight,
        p.z - Math.cos(yaw) * this.metrics.thirdPersonDistance
      );
      this.camera.position.lerp(target, 0.12);
      this.camera.lookAt(p.x, p.y + this.metrics.thirdPersonTargetHeight, p.z);
      this.player.visible = true;
    }
  }
}

// Convert input into world-space movement aligned with the camera's screen axes.
// Camera forward is (sin(yaw), 0, cos(yaw)); screen-right is (-cos(yaw), 0, sin(yaw)).
export function getCameraRelativeMovement(forward, strafe, yaw) {
  return {
    x: Math.sin(yaw) * forward - Math.cos(yaw) * strafe,
    z: Math.cos(yaw) * forward + Math.sin(yaw) * strafe,
  };
}
