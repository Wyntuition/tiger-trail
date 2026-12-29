// A thing that comes between the camera and the hero hides the game. This lets a material dissolve near the camera:
//   fadeNear(material, 4, 12)    gone at 4 units from the camera or less, solid at 12 units or more
// It works with every built-in material, and nothing has to be sorted.
export function fadeNear(material, gone, solid) {
  const old = material.onBeforeCompile;
  material.onBeforeCompile = (s, renderer) => {
    old.call(material, s, renderer);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 float nearK = (1.0 / gl_FragCoord.w - ${gone.toFixed(2)}) / ${(solid - gone).toFixed(2)};
 if (nearK < 1.0 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= nearK) discard;`);
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}|near|${gone}|${solid}`;
  return material;
}
