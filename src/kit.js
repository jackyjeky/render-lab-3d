// Helper geometri & material
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mat(map, o = {}) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, envMapIntensity: 0.9, ...o });
}

// Rim light berbasis fresnel: tepi siluet karakter selalu terbaca, apa pun posisi lampu.
// side > 0 menguatkan tepi kanan, side < 0 tepi kiri.
export function rim(material, color, strength = 1.2, power = 2.6, side = 0) {
  const u = {
    rimColor: { value: new THREE.Color(color).multiplyScalar(strength) },
    rimPower: { value: power },
    rimSide: { value: side },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimPower; uniform float rimSide;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), rimPower);
        float rimS = rimSide == 0.0 ? 1.0 : smoothstep(-0.35, 0.6, normal.x * rimSide);
        totalEmissiveRadiance += rimColor * rimF * rimS;`);
  };
  material.customProgramCacheKey = () => 'rim';
  return material;
}

export function mesh(geo, material, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

export function box(parent, material, w, h, d, x, y, z, bevel = 0.03) {
  const b = Math.min(bevel, w / 2.2, h / 2.2, d / 2.2);
  return mesh(new RoundedBoxGeometry(w, h, d, 3, b), material, parent, x, y, z);
}

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function signTexture(label, background = '#3a2636', ink = '#f6d89b') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context unavailable for sign texture');
  const fill = context.createLinearGradient(0, 0, 512, 1024);
  fill.addColorStop(0, background);
  fill.addColorStop(1, '#211723');
  context.fillStyle = fill;
  context.fillRect(0, 0, 512, 1024);
  context.strokeStyle = ink;
  context.lineWidth = 22;
  context.strokeRect(24, 24, 464, 976);
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '800 84px Poppins, sans-serif';
  const letters = [...label.toUpperCase()];
  const size = Math.min(104, 780 / Math.max(letters.length, 1));
  context.font = `800 ${size}px Poppins, sans-serif`;
  letters.forEach((letter, index) => context.fillText(letter, 256, 512 + (index - (letters.length - 1) / 2) * (size + 12)));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// Rounded eight-segment radial lock with a gently tapered tip.
export function lock(parent, material, pts, width, thick, x = 0, y = 0, z = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const N = 16, radial = 8, positions = [], uvs = [], indices = [];
  const reference = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, reference);
    if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    side.normalize();
    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();
    const taper = 0.25 + 0.75 * Math.pow(1 - t, 0.75);
    for (let j = 0; j < radial; j++) {
      const angle = (j / radial) * Math.PI * 2;
      const vertex = point
        .clone()
        .addScaledVector(side, Math.cos(angle) * width * 0.5 * taper)
        .addScaledVector(normal, Math.sin(angle) * thick * 0.5 * taper);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / radial, 1 - t);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j;
    const b = i * radial + ((j + 1) % radial);
    const c = (i + 1) * radial + j;
    const d = (i + 1) * radial + ((j + 1) % radial);
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const strand = mesh(geo, material, parent, x, y, z);
  const capGeo = new THREE.SphereGeometry(Math.min(width, thick) * 0.125, 8, 6);
  mesh(capGeo, material, parent, x + pts.at(-1)[0], y + pts.at(-1)[1], z + pts.at(-1)[2], false);
  return strand;
}
