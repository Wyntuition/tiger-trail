// Many equal things in a 3D scene without many draw calls. From the Nightswell boards (props.js).
//   Many: small things that all look the same (pearls, stars, trees): one mesh for all of them
//     const pearls = new Many(world.scene, geometry, material, 400);
//     pearls.begin(); for (const o of st.pearls) pearls.put(o.x, o.y, -o.z, o.size); pearls.end();
//   Pool: a few large things that come and go (rocks, gates, enemies): one mesh for each thing that is near
//     const pool = new Pool(world.scene, { rock: () => mesh, gate: (o) => mesh });
//     pool.show(st.things.filter(near), (mesh, o) => mesh.position.set(o.x, o.y, -o.z));   // each thing: { id, kind }
//     pool.fill('gate', { wide: 4 });   // in build(), for a maker that needs the thing: the view prepares one before the run
import * as THREE from './lib/three.module.js';

const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), z = new THREE.Vector3();
export class Many {
  constructor(scene, geometry, material, max = 400) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, c.set('#fff'));
    this.mesh.count = 0;
    this.max = max;
    scene.add(this.mesh);
  }

  begin() { this.n = 0; }

  // size = a number, or [x, y, z]. turn = [x, y, z] in radians. colour is optional
  put(x, y, z0, size = 1, turn = null, colour = null) {
    if (this.n >= this.max) return;
    q.setFromEuler(e.set(...(turn || [0, 0, 0])));
    m.compose(p.set(x, y, z0), q, Array.isArray(size) ? z.set(...size) : z.setScalar(size));
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n, c.set(colour || '#fff')); // always: a mesh that gets colours later is a new material
    this.n++;
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Pool {
  constructor(scene, make) {
    this.scene = scene; this.make = make; this.live = new Map(); this.free = {};
    (scene.userData.pools ??= []).push(this);
  }

  // makes n of this kind that wait. thing: one like those that come, for a maker that needs it
  fill(kind, thing = {}, n = 1) { for (let i = 0; i < n; i++) (this.free[kind] ??= []).push(this.make[kind](thing)); }

  // for the view, before the run: at least one of each kind. It calls a maker that needs no thing by itself
  waiting() {
    for (const kind in this.make) if (!this.free[kind]?.length && !this.make[kind].length) this.fill(kind);
    return Object.values(this.free).flat();
  }

  show(things, pose) {
    const now = new Set();
    for (const o of things) {
      let n = this.live.get(o.id);
      if (n && n.userData.kind !== o.kind) { this.drop(o.id); n = null; }
      if (!n) {
        n = (this.free[o.kind] ??= []).pop() ?? this.make[o.kind](o);
        n.userData.kind = o.kind;
        this.scene.add(n);
        this.live.set(o.id, n);
      }
      now.add(o.id);
      pose(n, o);
    }
    for (const id of [...this.live.keys()]) if (!now.has(id)) this.drop(id);
  }

  drop(id) {
    const n = this.live.get(id);
    this.scene.remove(n);
    this.free[n.userData.kind].push(n);
    this.live.delete(id);
  }
}
