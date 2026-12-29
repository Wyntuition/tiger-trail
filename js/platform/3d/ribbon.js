// A band of light along a list of points: a trail behind something, or a line that the player draws.
// From the Nightswell boards (Draw the Wave, Loop of Light).
//   const trail = new Ribbon(world.scene, 60);
//   trail.show([[x, y, z], ...], 0.4, '#8af0ff', (k) => k);   in pose(). k: 0 = the first point, 1 = the last one
// side = the direction that is "up" out of the band: [0, 1, 0] makes it lie flat.
import * as THREE from './lib/three.module.js';

export class Ribbon {
  constructor(scene, max = 200, { side = [0, 1, 0], bright = 1.8 } = {}) {
    this.max = max;
    this.side = side;
    this.bright = bright;
    const g = new THREE.BufferGeometry(), index = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 6), 3));
    for (let i = 0; i < max - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    const look = { vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(look));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.colour = new THREE.Color();
    scene.add(this.mesh);
  }

  show(points, wide, colour, fade = () => 1) {
    const n = Math.min(this.max, points.length), from = points.length - n, [ux, uy, uz] = this.side;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    const { position, color } = this.mesh.geometry.attributes, c = this.colour.set(colour);
    for (let i = 0; i < n; i++) {
      const o = points[from + i], a = points[from + Math.max(0, i - 1)], b = points[from + Math.min(n - 1, i + 1)];
      const [tx, ty, tz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = wide / 2 / (Math.hypot(tx, ty, tz) || 1);
      const [nx, ny, nz] = [(ty * uz - tz * uy) * s, (tz * ux - tx * uz) * s, (tx * uy - ty * ux) * s], f = fade(i / (n - 1)) * this.bright;
      position.array.set([o[0] + nx, o[1] + ny, o[2] + nz, o[0] - nx, o[1] - ny, o[2] - nz], i * 6);
      color.array.set([c.r * f, c.g * f, c.b * f, c.r * f, c.g * f, c.b * f], i * 6);
    }
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
    position.needsUpdate = color.needsUpdate = true;
  }

  hide() { this.mesh.visible = false; }
}
