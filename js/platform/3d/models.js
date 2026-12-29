// Models made by the Blender scripts in studio/ (or any .glb). From Nightswell (view.js).
//   const bird = await loadModel(import('../../models/bird.js'));   // see studio/pack.mjs
//   world.scene.add(bird);
// studio/kit.py paints the model's points: rgb = colour with baked shade, alpha = how much it does NOT glow.
import * as THREE from './lib/three.module.js';
import { GLTFLoader } from './lib/GLTFLoader.js';

// Material for painted models. rim = light on the edges, glow = strength of the painted glow.
export function paintMaterial({ rough = 0.5, rim = 0.4, rimColour = '#ffd9b0', glow = 1.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(rimColour) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 totalEmissiveRadiance += vColor.rgb * (1.0 - vColor.a) * ${glow.toFixed(2)};
 float edge = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
 totalEmissiveRadiance += uRim * edge * ${rim.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `paint|${glow}|${rim}`;
  return m;
}

// file: the promise of a models/<name>.js module. Returns a group; its parts keep their Blender names.
export async function loadModel(file, material = paintMaterial()) {
  const { default: text } = await file;
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
  if (material) scene.traverse((o) => { if (o.isMesh) o.material = material; });
  return scene;
}
