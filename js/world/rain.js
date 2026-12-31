// What falls or floats in the air: rain, snow, dust in the sun. Always in a box round the camera, so a few thousand are
// enough for a whole world, and all of them are one drawing. Nothing is drawn under the water.
//   const rain = makeFall(scene, 4600, 'rain');   rain(camera, 0.8);   // how strong: 0..1
import { THREE } from '../platform/3d/view3d.js';
import { rng } from '../platform/core.js';
import { time, water } from './look.js';

const KINDS = {
  rain: { box: '34.0, 18.0, 34.0', line: true, paint: 'gl_FragColor = vec4(0.86, 0.92, 0.95, 0.62 * k * fade);' },
  snow: { box: '40.0, 20.0, 40.0', paint: 'float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.15, d) * k * fade);' },
  dust: { box: '26.0, 9.0, 26.0', dot: 0.45, paint: 'float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.93, 0.68, smoothstep(0.5, 0.0, d) * 0.5 * k * fade);' },
};
export function makeFall(scene, n, kind) {
  const { box, line = false, dot = 1, paint } = KINDS[kind], P = [], E = [], r = rng(n);
  for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; for (let e = 0; e < (line ? 2 : 1); e++) { P.push(...p); E.push(e); } }
  const g = new THREE.BufferGeometry(), u = { t: time, uWater: water, cam: { value: new THREE.Vector3() }, k: { value: 0 }, px: { value: dot } };
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('end', new THREE.Float32BufferAttribute(E, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute float end; uniform float t, px, uWater; uniform vec3 cam; varying float fade, over;
      void main(){ vec3 b = vec3(${box}); vec3 v = position * b;
        ${line ? 'v.y -= t * (22.0 + position.x * 6.0); v.x -= t * 2.0;'
    : 'v.y -= t * (1.1 + position.x * 0.9); v.x += sin(t * 0.7 + position.z * 30.0) * 0.8; v.z += cos(t * 0.5 + position.x * 30.0) * 0.6;'}
        vec3 w = mod(v - cam, b) - b * 0.5 + cam; ${line ? 'w.y += end * 0.75; w.x += end * 0.07;' : ''}
        over = w.y - uWater; vec4 q = viewMatrix * vec4(w, 1.0); fade = 1.0 - smoothstep(b.x * 0.3, b.x * 0.5, -q.z);
        gl_Position = projectionMatrix * q; gl_PointSize = px * 60.0 * (0.6 + position.y) / max(1.0, -q.z); }`,
    fragmentShader: `uniform float k; varying float fade, over; void main(){ if (over < 0.0) discard; ${paint} }`,
  });
  const o = line ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
  o.frustumCulled = false; o.renderOrder = 4;
  scene.add(o);
  return (camera, strong) => { o.visible = strong > 0.02; u.k.value = strong; u.cam.value.copy(camera.position); };
}
