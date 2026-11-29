import * as THREE from 'three';

// Sample the same field on every panel and tyre in vehicle space. Splatters
// wrap around corners and travel with the vehicle, including during pickup.
export function coatVehicle(root, seed) {
  const amount = { value: 1 };
  const variants = new Map();
  root.updateMatrixWorld(true);
  root.traverse(piece => {
    if (!piece.isMesh || piece.name === 'ground-shadow') return;
    const geometry = piece.geometry;
    const pos = geometry.getAttribute('position');
    const points = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(piece.matrixWorld).toArray(points, 3 * i);
    }
    geometry.setAttribute('coatPoint', new THREE.BufferAttribute(points, 3));
    const base = piece.material;
    if (!variants.has(base)) {
      const material = base.clone();
      material.onBeforeCompile = shader => {
        shader.uniforms.mudAmount = amount;
        shader.uniforms.mudSeed = { value: seed % 103 };
        shader.vertexShader = 'attribute vec3 coatPoint;\nvarying vec3 vCoat;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = coatPoint;');
        shader.fragmentShader = `varying vec3 vCoat;
          uniform float mudAmount, mudSeed;
          float mudHash(vec3 p) {
            p = fract(p * .31831 + vec3(.13,.27,.71));
            return fract(17. * p.x * p.y * p.z * (p.x+p.y+p.z));
          }
          float mudNoise(vec3 p) {
            vec3 c=floor(p), f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(mix(mudHash(c),mudHash(c+vec3(1,0,0)),f.x),
                           mix(mudHash(c+vec3(0,1,0)),mudHash(c+vec3(1,1,0)),f.x),f.y),
                       mix(mix(mudHash(c+vec3(0,0,1)),mudHash(c+vec3(1,0,1)),f.x),
                           mix(mudHash(c+vec3(0,1,1)),mudHash(c+vec3(1,1,1)),f.x),f.y),f.z);
          }\n` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec3 p = vCoat + vec3(mudSeed*.71, 0., mudSeed*.33);
          float broad = mudNoise(p*4.8);
          float grit = mudNoise(p*28.);
          float field = .60*broad + .24*mudNoise(p*11.) + .16*grit + .18*(1.-vCoat.y);
          float cutoff = mix(1.24,.41,mudAmount);
          float stain = smoothstep(cutoff-.09,cutoff-.035,field);
          float clay = smoothstep(cutoff-.015,cutoff+.015,field);
          vec3 mud = mix(vec3(.105,.044,.021),vec3(.34,.172,.067),grit);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36,.215,.115), stain*.62);
          diffuseColor.rgb = mix(diffuseColor.rgb, mud, clay*.96);`);
      };
      variants.set(base, material);
    }
    piece.material = variants.get(base);
  });
  return { amount, dispose() { for (const mat of variants.values()) mat.dispose(); } };
}
