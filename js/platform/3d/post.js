// Final picture of a 3D scene: bloom, film curve, speed blur, dark corners. From Nightswell (post.js).
// Effects, all 0..1: speed (blur at the edges, never in the middle where the player looks), white (flash), hurt (colours fade and
// split), bloom (glow).
import * as THREE from './lib/three.module.js';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export class Post {
  constructor(renderer, samples) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.down = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.up = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, o));
    const mat = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v;\n${f}`, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = mat(`uniform sampler2D t; uniform vec2 px; uniform float cut;
void main(){ vec3 c = texture2D(t, v).rgb * 4.0;
 c += texture2D(t, v + px * vec2(1.0, 1.0)).rgb + texture2D(t, v + px * vec2(-1.0, 1.0)).rgb + texture2D(t, v + px * vec2(1.0, -1.0)).rgb + texture2D(t, v - px).rgb;
 c = min(c / 8.0, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); c *= mix(1.0, smoothstep(cut * 0.6, cut * 1.9, l), step(0.001, cut));
 gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.mUp = mat(`uniform sampler2D t, b; uniform vec2 px; uniform float k;
void main(){ vec3 c = vec3(0.0);
 c += texture2D(t, v + px * vec2(2.0, 0.0)).rgb + texture2D(t, v - px * vec2(2.0, 0.0)).rgb + texture2D(t, v + px * vec2(0.0, 2.0)).rgb + texture2D(t, v - px * vec2(0.0, 2.0)).rgb;
 c += 2.0 * (texture2D(t, v + px).rgb + texture2D(t, v - px).rgb + texture2D(t, v + px * vec2(1.0, -1.0)).rgb + texture2D(t, v + px * vec2(-1.0, 1.0)).rgb);
 gl_FragColor = vec4(c / 12.0 * k + texture2D(b, v).rgb, 1.0); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.9 } });
    this.mOut = mat(`uniform sampler2D t, b; uniform float speed, time, white, hurt; uniform vec2 mid; uniform float bloom;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
 vec2 d = v - mid; float r = length(d);
 float k = speed * smoothstep(0.32, 0.85, r) * 0.075;
 vec3 c = texture2D(t, v).rgb;
 if (k > 0.001) { for (int i = 1; i < 6; i++) c += texture2D(t, v - d * k * float(i) * 0.5).rgb; c /= 6.0; }
 float ca = 0.0016 * (1.0 + speed * 1.5 + hurt * 7.0) * r;
 c.r = mix(c.r, texture2D(t, v + d * ca * 2.0).r, 0.6); c.b = mix(c.b, texture2D(t, v - d * ca * 2.0).b, 0.6);
 c += texture2D(b, v).rgb * bloom;
 c *= 1.0 - smoothstep(0.45, 1.05, r) * 0.42;
 c = aces(c * 0.92);
 float l = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(l), c, 1.13 - hurt * 0.7);
 c = mix(c, vec3(1.0, 0.97, 0.9), white);
 c = pow(max(c, 0.0), vec3(1.0 / 2.2));
 c += (fract(sin(dot(v + fract(time), vec2(12.9898, 78.233))) * 43758.5) - 0.5) * 0.022;
 gl_FragColor = vec4(c, 1.0); }`, {
  t: { value: null }, b: { value: null }, speed: { value: 0 }, time: { value: 0 }, white: { value: 0 }, hurt: { value: 0 },
  mid: { value: new THREE.Vector2(0.5, 0.5) }, bloom: { value: 0.32 },
});
  }

  size(w, h) {
    this.main.setSize(w, h);
    for (let i = 0; i < LEVELS; i++) {
      const a = Math.max(2, w >> (i + 1));
      const b = Math.max(2, h >> (i + 1));
      this.down[i].setSize(a, b);
      this.up[i].setSize(a, b);
    }
  }

  pass(m, to) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.scene, this.cam);
  }

  render(scene, camera, fx = {}) {
    const out = this.mOut.uniforms;
    for (const k of ['speed', 'white', 'hurt', 'bloom']) if (k in fx) out[k].value = Math.min(1, fx[k]);
    out.time.value = (out.time.value + 0.017) % 10;
    this.r.setRenderTarget(this.main);
    this.r.render(scene, camera);
    let src = this.main;
    for (let i = 0; i < LEVELS; i++) {
      const u = this.mDown.uniforms;
      u.t.value = src.texture;
      u.px.value.set(1 / src.width, 1 / src.height);
      u.cut.value = i ? 0 : 0.85;
      this.pass(this.mDown, this.down[i]);
      src = this.down[i];
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      const u = this.mUp.uniforms;
      u.t.value = src.texture;
      u.b.value = this.down[i].texture;
      u.px.value.set(0.7 / src.width, 0.7 / src.height);
      this.pass(this.mUp, this.up[i]);
      src = this.up[i];
    }
    this.mOut.uniforms.t.value = this.main.texture;
    this.mOut.uniforms.b.value = src.texture;
    this.pass(this.mOut, null);
  }
}
