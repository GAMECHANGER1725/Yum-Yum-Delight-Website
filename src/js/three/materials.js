// Materials for the live scenes. Colours come from the G1 cronut, which was matched to the bakery's own photo.
import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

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

/** The crust's colour map, and one detail map: red and green hold the surface slope, blue the roughness. */
export function crust(color, detail) {
  for (const map of [color, detail]) {
    map.wrapS = RepeatWrapping;
    map.repeat.x = 2; // the map covers half a turn
  }
  color.colorSpace = SRGBColorSpace;
  color.anisotropy = detail.anisotropy = 4;
  return warmShadows(baked(new MeshStandardMaterial({ vertexColors: true, map: color, normalMap: detail, shadowSide: DoubleSide })), 0.3);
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

// The dough and glaze are open shells, so both cast shadows from both sides. Otherwise the shadow has holes.

/** A clear coat costs a second highlight per pixel, so phones go without. */
export const glaze = (light) => (light
  ? new MeshStandardMaterial({ color: '#2e1106', roughness: 0.13 })
  : new MeshPhysicalMaterial({ color: '#2e1106', roughness: 0.17, clearcoat: 1, clearcoatRoughness: 0.07, specularIntensity: 0.8, shadowSide: DoubleSide }));

export const milkChocolate = (light) => (light
  ? new MeshStandardMaterial({ color: '#82533f', roughness: 0.36 })
  : new MeshPhysicalMaterial({ color: '#82533f', roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.26 }));
