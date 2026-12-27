// Materials for the pastry in the live scenes.
import { MeshPhysicalMaterial, MeshStandardMaterial, SRGBColorSpace } from 'three';

/** Light passes through pastry, so its shadows turn deep orange. Plain shading would turn them olive. */
export function warmShadows(material, strength) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    before(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      vec3 doughLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      vec3 doughHue = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), 0.001);
      float doughLit = dot(doughLight, vec3(0.2126, 0.7152, 0.0722)) / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.001);
      float doughDeep = 1.0 - smoothstep(0.05, 0.75, doughLit);
      vec3 doughWarm = mix(vec3(1.0), pow(doughHue, vec3(0.9)) * vec3(1.35, 1.0, 0.8), doughDeep * ${strength.toFixed(2)});
      reflectedLight.directDiffuse *= doughWarm;
      reflectedLight.indirectDiffuse *= doughWarm;`);
  };
  return material;
}

/** Highlights on the real crust are gold. Left white, they turn pink against the orange. */
export function goldShine(material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    before(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      const vec3 goldenShine = vec3(1.2, 0.8, 0.3);
      reflectedLight.directSpecular *= goldenShine;
      reflectedLight.indirectSpecular *= goldenShine;`);
  };
  return material;
}

/** The croissant's crust. A clear coat costs a second highlight per pixel, so phones go without. */
export function croissantCrust(color, detail, light) {
  color.colorSpace = SRGBColorSpace;
  color.anisotropy = detail.anisotropy = 4;
  const maps = { map: color, normalMap: detail };
  return goldShine(warmShadows(baked(light ? new MeshStandardMaterial(maps) : new MeshPhysicalMaterial({ ...maps, clearcoat: 0.1, clearcoatRoughness: 0.3 })), 0.3));
}

/** Reads roughness from the detail map's blue, and the surface tilt from its red and green. */
function baked(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = texture2D(normalMap, vNormalMapUv).b;')
      .replace('#include <normal_fragment_maps>', `
        vec2 slope = texture2D(normalMap, vNormalMapUv).rg * 2.0 - 1.0;
        normal = normalize(tbn * vec3(slope, sqrt(max(0.05, 1.0 - dot(slope, slope)))));`)
      .replace('#include <clearcoat_normal_fragment_begin>', `
        #ifdef USE_CLEARCOAT
          vec3 clearcoatNormal = normal; // blisters break up the shine too
        #endif`);
  };
  return material;
}
