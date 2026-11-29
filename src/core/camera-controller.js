export class CameraController {
  constructor(camera, player) {
    this.camera = camera;
    this.player = player;
    this.mode = 'third';
  }
  setMode(mode) {
    this.mode = mode === 'first' ? 'first' : 'third';
    return this.mode;
  }
  update(yaw) {
    const p = this.player.position;
    if (this.mode === 'first') {
      this.camera.position.set(p.x, 1.72, p.z);
      this.camera.lookAt(p.x + Math.sin(yaw) * 12, 1.62, p.z + Math.cos(yaw) * 12);
      this.player.visible = false;
    } else {
      const target = this.camera.position.clone();
      target.set(p.x - Math.sin(yaw) * 13, 8, p.z - Math.cos(yaw) * 13);
      this.camera.position.lerp(target, 0.09);
      this.camera.lookAt(p.x, 1.1, p.z);
      this.player.visible = true;
    }
  }
}
