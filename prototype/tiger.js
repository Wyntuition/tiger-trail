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
const OFFSET = +(new URLSearchParams(location.search).get('uoff') ?? -0.25);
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
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.offset.x = OFFSET;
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

  // legs: hip pivot, upper leg, knee, lower leg, paw. The feet are placed by a gait and the
  // joints are solved for each foot (two-bone IK), so a foot on the ground never slides.
  const L1 = 0.58, L2 = 0.38, PAW = 0.075, HIP_Y = 1.0; // L2 ends at the paw's centre
  // walk (lateral sequence): left hind, left front, right hind, right front, a quarter cycle apart
  const GAIT = { fl: 0.25, fr: 0.75, hl: 0.0, hr: 0.5 };
  // trot: diagonal pairs move together
  const TROT = { fl: 0.0, hr: 0.0, fr: 0.5, hl: 0.5 };
  const legs = [];
  for (const [x, z, front] of [[0.7, 0.24, 1], [0.7, -0.24, 1], [-0.72, 0.24, 0], [-0.72, -0.24, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, HIP_Y, z * thick); root.add(hip);
    const up = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(front ? 0.14 : 0.17, 0.42, 6, 12), fur));
    up.position.y = -0.3; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -L1; hip.add(knee);
    const low = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.32, 6, 12), plain));
    low.position.y = -0.18; knee.add(low);
    const paw = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), plain));
    paw.scale.set(1.2, 0.5, 0.85); paw.position.set(0, -L2, 0); knee.add(paw);
    const key = (front ? 'f' : 'h') + (z > 0 ? 'l' : 'r');
    legs.push({ hip, knee, paw, front, off: GAIT[key], trotOff: TROT[key] });
  }

  // tail: a tube with ring stripes and a black tip, on a pivot at the base so it can swing
  const tailPivot = new THREE.Group(); tailPivot.position.set(-1.05, 1.2, 0); root.add(tailPivot);
  const tailCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.45, -0.2, 0), new THREE.Vector3(-0.8, -0.6, 0.05), new THREE.Vector3(-1.0, -0.78, 0.2)]);
  const tailMat = new THREE.MeshStandardMaterial({ map: tailTexture(c), roughness: 0.9 });
  const tail = shadow(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.09, 8), tailMat));
  tailPivot.add(tail);

  // two-bone IK in the leg's plane (x forward, y up), from the hip to a foot target
  function solve(L, fx, fy) {
    const d = Math.min(L1 + L2 - 0.001, Math.max(Math.abs(L1 - L2) + 0.001, Math.hypot(fx, fy)));
    const aim = Math.atan2(fx, -fy); // 0 = straight down, + = forward
    const a = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
    const b = Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2));
    // front legs: the elbow points back; hind legs: the knee points forward
    const s = L.front ? -1 : 1;
    L.hip.rotation.z = aim + s * a;
    L.knee.rotation.z = -s * (Math.PI - b);
    L.paw.rotation.z = -(L.hip.rotation.z + L.knee.rotation.z); // keep the paw flat on the ground
  }

  // motion state: phase from distance walked, smoothed amplitude, springs for tail and head
  const inv = new THREE.Matrix4(), tv = new THREE.Vector3();
  const st = { phase: 0, amp: 0, trot: 0, tailYaw: 0, tailVel: 0, lean: 0, t: 0 };
  // dt in seconds; speed in world units a second; turn: turning rate (rad/s, + = left); swim: in water; pitch: slope (rad)
  tiger.userData.update = (dt, speed = 0, turn = 0, swim = false, pitch = 0) => {
    st.t += dt;
    const sc = tiger.scale.x, v = speed / sc; // speed in the model's own units
    // gait: a walk when slow, a trot (diagonal pairs) when faster, blended in between.
    // The stride must stay short enough for the legs to reach, so faster means more steps.
    const k = Math.min(1, Math.max(0, (v - 1.8) / 0.8)), tk = k * k * (3 - 2 * k);
    st.trot += (tk - st.trot) * (1 - Math.exp(-dt * 3));
    const cycle = (1 - st.trot) * Math.min(1.3, 0.95 + 0.12 * v) + st.trot * Math.min(1.5, 1.2 + 0.08 * v);
    st.phase = (st.phase + (v * dt) / cycle) % 1;
    // amplitude eases in and out, so starting and stopping is smooth
    const want = Math.min(1, v / 0.5);
    st.amp += (want - st.amp) * (1 - Math.exp(-dt * 6));
    const duty = (swim ? 0.5 : 0.62) * (1 - st.trot) + 0.45 * st.trot;
    const stride = duty * cycle * st.amp, lift = (swim ? 0.1 : 0.15 + 0.05 * st.trot) * st.amp;
    root.rotation.z += (pitch - root.rotation.z) * (1 - Math.exp(-dt * 5)); // follow the slope
    // body: two small dips a cycle, a little roll from side to side, lean into turns
    const bob = -0.025 * st.amp * Math.cos(st.phase * Math.PI * 4);
    root.position.y = -0.12 + bob;
    st.lean += (Math.max(-0.18, Math.min(0.18, -turn * v * 0.05)) - st.lean) * (1 - Math.exp(-dt * 4));
    root.rotation.x = st.lean + 0.02 * st.amp * Math.sin(st.phase * Math.PI * 2);
    // feet: placed on the ground in the tiger's own frame, then solved in the (moving) hip frame,
    // so the bob, sway and slope of the body never drag a planted foot
    root.updateMatrix();
    inv.copy(root.matrix).invert();
    const slope = Math.tan(root.rotation.z);
    for (const L of legs) {
      const p = (st.phase + L.off * (1 - st.trot) + L.trotOff * st.trot) % 1;
      let fx, fy;
      if (p < duty) { fx = stride / 2 - (p / duty) * stride; fy = 0; } // stance: the foot moves back at ground speed
      else {
        const q = (p - duty) / (1 - duty), e = (1 - Math.cos(Math.PI * q)) / 2; // swing: lift and reach forward
        fx = -stride / 2 + stride * e; fy = lift * Math.sin(Math.PI * q);
      }
      const bx = L.hip.position.x + fx + (L.front ? 0.04 : -0.02);
      tv.set(bx, bx * slope + PAW + fy - (swim ? 0.25 : 0), L.hip.position.z).applyMatrix4(inv);
      solve(L, tv.x - L.hip.position.x, tv.y - L.hip.position.y);
    }
    // head stays steady: it moves against the bob, and looks a little into the turn
    head.position.y = 1.38 - bob * 0.8;
    head.rotation.z = -root.rotation.z * 0.6 + (swim ? 0.25 : 0);
    head.rotation.y += (Math.max(-0.5, Math.min(0.5, turn * 0.35)) + 0.15 * Math.sin(st.t * 0.3) * (1 - st.amp) - head.rotation.y) * (1 - Math.exp(-dt * 3));
    // tail: a damped spring that swings out when the tiger turns, and sways with the steps
    const target = turn * 0.45 + 0.12 * st.amp * Math.sin(st.phase * Math.PI * 2 + 1.2) + 0.08 * Math.sin(st.t * 0.9) * (1 - st.amp);
    st.tailVel += ((target - st.tailYaw) * 30 - st.tailVel * 7) * dt;
    st.tailYaw += st.tailVel * dt;
    tailPivot.rotation.y = st.tailYaw;
    tailPivot.rotation.z = swim ? 0.35 : 0.05 * Math.sin(st.t * 1.1);
  };
  tiger.userData.legs = legs; tiger.userData.st = st;
  tiger.scale.setScalar(kind === 'sumatran' ? 0.85 : kind === 'amur' ? 1.08 : 1);
  return tiger;
}
