// A sky with a real sun, clouds that drift, and haze that hides the end of the land. It knows nothing about a game.
import { THREE } from '../platform/3d/view3d.js';
import { Sky } from './lib/Sky.js';
import { time } from './look.js';

function air(sun) {
  const s = new Sky(), u = s.material.uniforms;
  s.scale.setScalar(4000); u.turbidity.value = 3.2; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
  u.cloudCoverage.value = 0;
  u.sunPosition.value.copy(sun);
  return s;
}
// what shiny things mirror: the sky, a dark line of trees, and the ground
function mirror(renderer, sun) {
  const scene = new THREE.Scene(), maker = new THREE.PMREMGenerator(renderer);
  scene.add(air(sun), new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; void main(){ float a = atan(d.z, d.x), t = 0.16 + 0.07 * sin(a * 9.0) + 0.04 * sin(a * 23.0 + 1.0) + 0.02 * sin(a * 61.0);
      float k = 1.0 - smoothstep(t - 0.03, t + 0.03, d.y); gl_FragColor = vec4(mix(vec3(0.16, 0.14, 0.08), vec3(0.05, 0.085, 0.035), smoothstep(-0.12, 0.03, d.y)), k); }`,
  })));
  const { texture } = maker.fromScene(scene, 0.01);
  maker.dispose();
  return texture;
}
export function makeSky(world, sun) {
  const { scene, renderer } = world, chunk = THREE.ShaderChunk;
  // The light from everywhere (world.fill) also shines on things. Here the mirror of the sky gives the shine, and with both of
  // them the water and all dark things would be grey
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(/getIndirectLightRadiance\( reflect[^;]*;/g, 'vec3( 0.0 );');
  world.dome.visible = false;
  scene.add(air(sun));
  scene.environment = mirror(renderer, sun);
  const u = { c: { value: new THREE.Color() }, cloud: { value: 0 }, t: time, sun: { value: sun } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 c, sun; uniform float cloud, t; varying vec3 d;
      float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * ns(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return s; }
      void main(){ vec3 v = normalize(d); float h = 1.0 - smoothstep(0.0, 0.26, v.y);
        vec2 p = v.xz / (v.y + 0.22) * 1.5 + t * 0.006; float a = fb(p), b = fb(p + sun.xz * 0.16);
        float cover = smoothstep(0.50 - 0.28 * cloud, 0.74 - 0.2 * cloud, a) * smoothstep(0.03, 0.22, v.y);
        float lit = clamp(0.62 + (a - b) * 3.2, 0.25, 1.15), near = pow(max(dot(v, sun), 0.0), 10.0);
        vec3 cl = mix(vec3(0.66, 0.72, 0.80), vec3(1.5, 1.42, 1.32), lit) * (1.0 + near * 0.5);
        cl = mix(cl, c * (0.75 + 0.45 * a), cloud);
        gl_FragColor = vec4(mix(cl, c, h), max(h, max(cover, cloud))); }`,
  }));
  dome.renderOrder = 1;
  scene.add(dome);
  // colour of the haze, and how many clouds: 0..1
  return (camera, colour, clouds) => { dome.position.copy(camera.position); u.c.value.copy(colour); u.cloud.value = clouds * 0.98; };
}
