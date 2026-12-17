// A procedural tiger: smooth body, painted stripe textures, walk cycle. Faces +x.
import * as THREE from 'three';

function rng(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// coat: base (back), side, belly colours and stripe look
export const COATS = {
  bengal: { back: '#c9621c', side: '#e8862e', belly: '#f6efe2', stripe: '#1c120c', n: 15, w: 1.0 },
  sumatran: { back: '#b14f12', side: '#d8701f', belly: '#efe2cc', stripe: '#140c08', n: 21, w: 0.85 },
  amur: { back: '#d07a33', side: '#eaa560', belly: '#faf6ee', stripe: '#2a1d14', n: 12, w: 0.8 },
};

// body texture: u goes around the body (0.25 = belly, 0.75 = spine), v goes along it
function bodyTexture(c, seed) {
  const W = 1024, H = 1024, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = rng(seed);
  // colour around the body: belly white, sides orange, back darker
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0.0, c.side); grad.addColorStop(0.16, c.side); grad.addColorStop(0.21, c.belly);
  grad.addColorStop(0.29, c.belly); grad.addColorStop(0.34, c.side); grad.addColorStop(0.62, c.back);
  grad.addColorStop(0.75, c.back); grad.addColorStop(0.88, c.back); grad.addColorStop(1.0, c.side);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // fur grain
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,230,200' : '60,30,10'},${0.05 + r() * 0.06})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 4 + r() * 10);
  }
  // stripes: from the spine down each side, tapering, wavy, some split
  g.fillStyle = c.stripe;
  for (let i = 0; i < c.n; i++) {
    const v = (0.08 + 0.86 * (i + r() * 0.5) / c.n) * H;
    for (const dir of [1, -1]) {
      const len = (0.2 + r() * 0.12) * W, w0 = (10 + r() * 10) * c.w;
      const N = 18, top = [], bot = [];
      for (let k = 0; k <= N; k++) {
        const f = k / N, x = 0.75 * W + dir * f * len, y = v + Math.sin(f * 5 + i) * 14 + f * 26 * (i % 3 - 1);
        const w = w0 * (1 - f * 0.9) * (0.75 + 0.25 * Math.sin(f * 9 + i));
        top.push([x, y - w]); bot.push([x, y + w]);
      }
      for (const off of [0, -W]) {
        g.beginPath();
        top.forEach(([x, y], k) => (k ? g.lineTo(x + off, y) : g.moveTo(x + off, y)));
        for (let k = N; k >= 0; k--) g.lineTo(bot[k][0] + off, bot[k][1]);
        g.closePath(); g.fill();
      }
    }
  }
  // the same stripes wrap around at u = 0 / 1
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// head texture for a sphere facing +x (u = 0.5 is the front)
function headTexture(c, seed) {
  const W = 512, H = 256, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = rng(seed);
  g.fillStyle = c.side; g.fillRect(0, 0, W, H);
  const top = g.createLinearGradient(0, 0, 0, H);
  top.addColorStop(0, c.back); top.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, H);
  // white around the eyes and cheeks (front, lower half)
  g.fillStyle = c.belly;
  for (const du of [-0.09, 0.09]) { g.beginPath(); g.ellipse((0.5 + du) * W, 0.44 * H, 22, 10, 0, 0, 7); g.fill(); }
  g.beginPath(); g.ellipse(0.5 * W, 0.78 * H, 120, 50, 0, 0, 7); g.fill();
  // forehead stripes
  g.strokeStyle = c.stripe; g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    g.lineWidth = 6 - i * 0.6;
    g.beginPath(); g.moveTo(0.5 * W - 30 + i * 3, 0.12 * H + i * 14); g.quadraticCurveTo(0.5 * W, 0.18 * H + i * 14, 0.5 * W + 30 - i * 3, 0.12 * H + i * 14); g.stroke();
  }
  // side stripes on the face
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    g.lineWidth = 7;
    const x = (0.5 + s * (0.16 + i * 0.045)) * W;
    g.beginPath(); g.moveTo(x, 0.3 * H + r() * 10); g.quadraticCurveTo(x + s * 14, 0.5 * H, x - s * 4, 0.72 * H); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function tailTexture(c) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 32;
  const g = cv.getContext('2d');
  g.fillStyle = c.side; g.fillRect(0, 0, 512, 32);
  g.fillStyle = c.stripe;
  for (let i = 0; i < 9; i++) g.fillRect(120 + i * 42, 0, 14 + i, 32);
  g.fillRect(470, 0, 42, 32);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeTiger(kind = 'bengal', seed = 3) {
  const c = COATS[kind];
  const fur = new THREE.MeshStandardMaterial({ map: bodyTexture(c, seed), roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ map: headTexture(c, seed), roughness: 0.85 });
  const plain = new THREE.MeshStandardMaterial({ color: c.side, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: c.belly, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#141010', roughness: 0.5 });
  const nose = new THREE.MeshStandardMaterial({ color: '#7a4a44', roughness: 0.4 });
  const eye = new THREE.MeshStandardMaterial({ color: '#d9a21a', roughness: 0.2, metalness: 0.1 });

  const tiger = new THREE.Group();
  const root = new THREE.Group(); tiger.add(root);
  const shadow = (m) => { m.castShadow = true; return m; };
  const thick = kind === 'amur' ? 1.12 : 1;

  // body: a long capsule, a little deeper at the chest
  const body = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.42 * thick, 1.5, 10, 24), fur));
  body.rotation.z = -Math.PI / 2;
  body.scale.set(1, 1, 0.92);
  body.position.set(0, 1.05, 0);
  root.add(body);
  const chest = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.5 * thick, 24, 16), fur));
  chest.scale.set(1.0, 1.05, 0.9); chest.position.set(0.62, 1.05, 0); chest.rotation.z = -Math.PI / 2;
  root.add(chest);
  const hips = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.46 * thick, 24, 16), fur));
  hips.position.set(-0.72, 1.1, 0); hips.rotation.z = -Math.PI / 2;
  root.add(hips);

  // neck and head
  const neck = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.3 * thick, 0.35, 8, 16), plain));
  neck.rotation.z = -1.0; neck.position.set(1.05, 1.28, 0);
  root.add(neck);
  const head = new THREE.Group(); head.position.set(1.42, 1.38, 0); head.scale.setScalar(1.22); root.add(head);
  const skull = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 20), headMat));
  skull.scale.set(1.0, 0.88, 1.0);
  head.add(skull);
  const muzzle = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), white));
  muzzle.scale.set(0.95, 0.72, 1.25); muzzle.position.set(0.25, -0.13, 0);
  head.add(muzzle);
  const nz = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), nose);
  nz.scale.set(0.8, 0.6, 1.2); nz.position.set(0.47, -0.06, 0);
  head.add(nz);
  for (const s of [-1, 1]) {
    const cheek = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), white));
    cheek.scale.set(0.8, 0.9, 1.0); cheek.position.set(0.05, -0.12, s * 0.27);
    head.add(cheek);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 8), eye);
    e.position.set(0.29, 0.07, s * 0.15); head.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), dark);
    p.scale.set(0.5, 1.3, 0.5); p.position.set(0.318, 0.07, s * 0.152); head.add(p);
    // ear: dark back with the white spot, round and short
    const ear = new THREE.Group(); ear.position.set(-0.1, 0.27, s * 0.22); ear.rotation.x = s * 0.45; ear.scale.setScalar(0.8);
    const back = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), plain));
    back.scale.set(0.35, 1, 1); ear.add(back);
    const bk = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 6), dark); bk.scale.set(0.3, 1, 1); bk.position.set(-0.02, 0, 0); ear.add(bk);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), white);
    spot.scale.set(0.3, 1, 1); spot.position.set(-0.05, 0.01, 0); ear.add(spot);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 6), white);
    inner.scale.set(0.3, 1, 1); inner.position.set(0.03, -0.01, 0); ear.add(inner);
    head.add(ear);
    // whiskers
    for (let k = 0; k < 3; k++) {
      const wsk = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 3), white);
      wsk.position.set(0.33, -0.14 + k * 0.03, s * 0.28); wsk.rotation.x = s * (1.25 + k * 0.12);
      head.add(wsk);
    }
  }

  // legs: hip pivot, upper leg, lower leg, paw
  const legs = [];
  for (const [x, z, front] of [[0.7, 0.24, 1], [0.7, -0.24, 1], [-0.72, 0.24, 0], [-0.72, -0.24, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.0, z * thick); root.add(hip);
    const up = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(front ? 0.14 : 0.17, 0.42, 6, 12), fur));
    up.position.y = -0.3; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -0.58; hip.add(knee);
    const low = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.32, 6, 12), plain));
    low.position.y = -0.18; knee.add(low);
    const paw = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), plain));
    paw.scale.set(1.2, 0.5, 0.85); paw.position.set(0.05, -0.38, 0); knee.add(paw);
    legs.push({ hip, knee, phase: (front ? 0 : Math.PI) + (z > 0 ? Math.PI / 2 : -Math.PI / 2) * (front ? 1 : -1) });
  }

  // tail: a tube with ring stripes and a black tip
  const tailCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.05, 1.2, 0), new THREE.Vector3(-1.5, 1.0, 0), new THREE.Vector3(-1.85, 0.6, 0.1), new THREE.Vector3(-2.05, 0.45, 0.3)]);
  const tailMat = new THREE.MeshStandardMaterial({ map: tailTexture(c), roughness: 0.9 });
  const tail = shadow(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.09, 8), tailMat));
  root.add(tail);

  tiger.userData.update = (t, speed = 1) => {
    // walk cycle
    const w = t * 4.2 * speed;
    for (const L of legs) {
      const a = Math.sin(w + L.phase);
      L.hip.rotation.z = a * 0.42 * speed;
      L.knee.rotation.z = Math.max(0, -Math.cos(w + L.phase)) * -0.6 * speed;
    }
    root.position.y = Math.abs(Math.sin(w)) * 0.04 * speed;
    head.rotation.z = Math.sin(w * 0.5) * 0.05;
    head.rotation.y = Math.sin(t * 0.4) * 0.25;
    tail.rotation.x = Math.sin(t * 1.3) * 0.25;
  };
  tiger.scale.setScalar(kind === 'sumatran' ? 0.85 : kind === 'amur' ? 1.08 : 1);
  return tiger;
}
