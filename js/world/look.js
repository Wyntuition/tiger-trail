// Looks that everything outdoors shares: the wind, haze, light through leaves, snow that lies on top, and a window through
// the leaves between the camera and the hero. It knows nothing about a game.
import { THREE } from '../platform/3d/view3d.js';

export const NOISE = `float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
 float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }`;

// The fog of every material that is made after this: it glows towards the sun, and it is thicker in low places.
export function haze(sun) {
  const c = THREE.ShaderChunk, v = (n) => n.toFixed(4);
  c.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  c.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  c.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  c.fog_fragment = `#ifdef USE_FOG
    float fogD = length(vFogDir), fogUp = vFogDir.y / max(fogD, 0.001);
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD * mix(1.35, 0.7, smoothstep(-0.12, 0.25, fogUp)));
    float fogSun = pow(max(dot(vFogDir / max(fogD, 0.001), vec3(${v(sun.x)}, ${v(sun.y)}, ${v(sun.z)})), 0.0), 5.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(1.0), vec3(1.45, 1.25, 0.95), fogSun), fogFactor);
  #endif`;
}

// time: seconds of wind. focus: where the hero is, seen from the camera (the world sets both in each frame)
export const time = { value: 0 }, focus = { value: new THREE.Vector3(0, 0, -10) };

// How a plant, a trunk or a rock looks. For materials of an InstancedMesh.
//   sway   how far the wind moves it, as GLSL (position and uv are there), such as '0.05 * uv.y'
//   snow   0..1: how much snow lies on it, east of `cold` ([from, to] in x)
//   glow   how much light shines through a leaf
//   box    the size of a picture that is laid on from three sides, so that no seam shows
//   small  [from, to] m: a small plant that gets smaller until it is gone, far from the camera
//   open   false: no window through it
export function see(mat, { sway, snow = 0, cold = [56, 66], glow = 0, box = 0, small = null, open = true } = {}) {
  const leaf = !!mat.alphaTest, f1 = (n) => n.toFixed(2);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uFocus = focus;
    sh.vertexShader = `uniform float uTime; varying vec3 vWp; varying vec3 vOp; varying vec3 vOn;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOp = position; vOn = normal;
      ${small ? `transformed *= 1.0 - smoothstep(${f1(small[0])}, ${f1(small[1])}, distance(cameraPosition.xz, instanceMatrix[3].xz));` : ''}
      ${sway ? `float ph = uTime * 1.3 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.24;
      float gust = 0.55 + 0.45 * sin(uTime * 0.31 + instanceMatrix[3].x * 0.05);
      float sw = (sin(ph + position.y * 0.3) + 0.4 * sin(ph * 2.3 + position.x * 2.0) + 0.25 * sin(uTime * 5.0 + position.z * 4.0 + position.x * 3.0)) * gust * (${sway});
      transformed.x += sw; transformed.z += sw * 0.5;` : ''}
      vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)}`;
    let f = sh.fragmentShader;
    if (open) {
      f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 vp = -vViewPosition; float k = clamp(dot(vp, uFocus) / dot(uFocus, uFocus), 0.0, 1.0);
        float gap = length(vp - uFocus * k) - mix(0.7, 1.5, k);
        if (k < 0.93 && gap < fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) * 0.6) discard;
        if (length(vp) < 2.0 + 1.6 * fract(sin(dot(floor(gl_FragCoord.xy), vec2(39.3468, 11.135))) * 24634.6345)) discard;`);
    }
    if (leaf) { // light the leaves by the shape of the crown, not by each flat card, and keep them full when they are far away
      f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 mp = vMapUv * vec2(textureSize(map, 0)); diffuseColor.a *= 1.0 + 0.32 * max(0.0, 0.5 * log2(max(dot(dFdx(mp), dFdx(mp)), dot(dFdy(mp), dFdy(mp)))));`);
    }
    if (box) {
      f = f.replace('#include <map_fragment>', `
        vec3 bw = pow(abs(vOn), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 bp = vOp * ${f1(box)};
        diffuseColor *= texture2D(map, bp.zy) * bw.x + texture2D(map, bp.xz) * bw.y + texture2D(map, bp.xy) * bw.z;`)
        .replace('#include <normal_fragment_maps>', `
        vec3 bn = (texture2D(normalMap, bp.zy).xyz * bw.x + texture2D(normalMap, bp.xz).xyz * bw.y + texture2D(normalMap, bp.xy).xyz * bw.z) * 2.0 - 1.0;
        normal = normalize(normal + normalize(cross(normal, vec3(0.0, 1.0, 0.01))) * bn.x * 0.9 + vec3(0.0, 1.0, 0.0) * bn.y * 0.6);`);
    }
    if (snow) {
      const lies = leaf ? '0.50, 0.66, 0.62 * ns(vWp.xz * 2.6 + vWp.y * 1.7) + 0.38 * vMapUv.y' : '0.42, 0.62, wn.y + 0.35 * (ns(vWp.xz * 3.0) - 0.5)';
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
        float lies = smoothstep(${lies}) * smoothstep(${f1(cold[0])}, ${f1(cold[1])}, vWp.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.96) ${leaf ? '* (0.45 + 0.55 * vColor.r)' : ''}, lies * ${f1(snow)});`);
    }
    if (glow) {
      f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * vColor.r * ${f1(glow)}
          * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction) * 0.5 + 0.5, 0.0), 3.0);
        #endif`);
    }
    sh.fragmentShader = `uniform vec3 uFocus; varying vec3 vWp, vOp, vOn;\n${NOISE}\n${f}`;
  };
  mat.customProgramCacheKey = () => JSON.stringify([sway, snow, cold, glow, box, small, open, leaf]);
  return mat;
}
