// The sparks of run.burst([x, y, z], { colour, n, push, up, size }) in a 3D scene. From the Nightswell boards.
import * as THREE from './lib/three.module.js';
import { calm } from '../fx.js';
import { rng } from '../core.js';

const MAX = 400, GONE = -9e4;
export class Sparks {
  constructor() {
    this.pos = new Float32Array(MAX * 3).fill(GONE);
    this.col = new Float32Array(MAX * 3);
    this.base = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.next = 0;
    this.rand = rng(11);
    const g = new THREE.BufferGeometry(), dot = document.createElement('canvas'), x = dot.getContext('2d');
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    dot.width = dot.height = 32;
    const r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r; x.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({ size: 0.7, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    // a spark that flies past the camera must not cover the screen
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, scale * 0.03);\n#include <logdepthbuf_vertex>');
    };
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.colour = new THREE.Color();
  }

  // list = the new bursts since the last frame
  move(list, dt) {
    const r = this.rand;
    for (const b of list) {
      if (!Array.isArray(b.at) || b.at.length < 3) continue;
      const c = this.colour.set(b.colour).multiplyScalar(2.2);
      for (let i = 0; i < (calm ? b.n / 3 : b.n); i++) {
        const k = this.next, a = r() * 6.283, h = r() * 2 - 1, s = Math.sqrt(1 - h * h), p = 14 * b.push * (0.35 + r() * 0.65);
        this.next = (k + 1) % MAX;
        this.pos.set(b.at, k * 3);
        this.vel.set([Math.cos(a) * s * p + (b.drift ? b.drift[0] : 0), h * p + b.up * 14 + (b.drift ? b.drift[1] : 0), Math.sin(a) * s * p + (b.drift ? b.drift[2] : 0)], k * 3);
        this.base.set([c.r, c.g, c.b], k * 3);
        this.life[k] = (0.4 + r() * 0.5) * (b.life || 1);
      }
    }
    let any = false;
    for (let k = 0; k < MAX; k++) {
      if (this.life[k] <= 0) continue;
      any = true;
      this.life[k] -= dt;
      const f = Math.max(0, this.life[k]);
      for (let j = k * 3; j < k * 3 + 3; j++) {
        this.pos[j] = f ? this.pos[j] + this.vel[j] * dt : GONE;
        this.vel[j] *= 1 - 1.6 * dt;
        this.col[j] = this.base[j] * Math.min(1, f * 2);
      }
    }
    this.points.visible = any;
    if (!any) return;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
