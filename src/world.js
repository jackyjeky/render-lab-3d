// Latar: jalan batu, bangunan bertingkat, menara jam, bunting, lentera, partikel, langit
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';
import { mat, mesh, box, group, signTexture } from './kit.js';

export const FOG = 0xc9787a;
export const SUN_DIR = new THREE.Vector3(-0.18, 0.13, -1).normalize();

export const SKY_PRESETS = {
  day: {top: 0x769ec6, horizon: 0xa9bece, fog: 0xb4c4d0, density: 0.01, exposure: 1.05},
  sunset: {top: 0x6e6fae, horizon: 0xd89a90, fog: 0xc9787a, density: 0.016, exposure: 1.08},
  night: {top: 0x000917, horizon: 0x1f2d5a, fog: 0x141c3a, density: 0.02, exposure: 1},
};

export function makeSky(radius = 90, preset = 'sunset') {
  const colors = SKY_PRESETS[preset] ?? SKY_PRESETS.sunset;
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sun: { value: SUN_DIR },
      horizon: { value: new THREE.Color(colors.horizon) },
      topColor: { value: new THREE.Color(colors.top) },
      cloudColor: { value: new THREE.Color(preset === 'night' ? '#4B5B7F' : preset === 'day' ? '#D0CECC' : '#F0B496') },
    },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 sun; uniform vec3 horizon; uniform vec3 topColor; uniform vec3 cloudColor;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ v += a*n(p); p *= 2.1; a *= 0.5; } return v; }
      void main(){
        float y = max(d.y, 0.0);
        vec3 c = mix(horizon, topColor, smoothstep(0.0, 0.9, y));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0,0.45,0.14) * pow(s, 14.0) * 0.8 + vec3(1.0,0.75,0.4) * pow(s, 700.0) * 5.0;
        vec2 q = vec2(atan(d.x, -d.z) * 2.6, d.y * 13.0);
        float cl = smoothstep(0.48, 0.75, fbm(q)) * smoothstep(0.03, 0.14, d.y) * (1.0 - smoothstep(0.4, 0.65, d.y));
        c = mix(c, cloudColor, cl * 0.72);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), m);
  sky.userData.skyUniforms = m.uniforms;
  return sky;
}

export function buildWorld(scene, seed = 'ledger-001') {
  const anim = [];
  const r = T.rng(T.fnv1a(`${seed}:town`));
  const sky = makeSky(90, 'sunset');
  scene.add(sky);

  // Jalan
  const cb = T.cobble(2, [3, 18]);
  const street = mesh(new THREE.PlaneGeometry(9, 54), mat(cb.map, { bumpMap: cb.bump, bumpScale: 6, roughness: 0.7 }), scene, 0, 0, -16);
  street.rotation.x = -Math.PI / 2;
  street.castShadow = false;
  const curbM = mat(T.stoneBlocks(5, [1, 1]));
  for (let z = 7; z > -34; z -= 1.3) for (const s of [-1, 1]) box(scene, curbM, 0.45, 0.16, 1.24, s * 2.6, 0.08, z, 0.05);

  const plasters = [[32, 48, 66], [14, 45, 58], [40, 52, 70], [350, 22, 58], [205, 18, 55]].map((p, i) => mat(T.plaster(20 + i, ...p)));
  const roofs = [8, 250, 190, 345].map((h, i) => {
    const m = mat(T.roofTiles(40 + i, h, [1, 1]), { roughness: 0.65 }); return m;
  });
  const timber = mat(T.wood(3, 18, 20));
  const door = mat(T.wood(4, 14, 28));
  const stone = mat(T.stoneBlocks(6, [1.6, 1]));
  const lit = [0, 1].map((i) => { const t = T.windowPane(60 + i, true); return mat(t, { emissiveMap: t, emissive: 0xffa040, emissiveIntensity: 1.5 }); });
  const dark = mat(T.windowPane(63, false), { roughness: 0.25, metalness: 0.3 });
  const flowerCols = [0xd83a5a, 0xf2a03a, 0xb45ae0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const leaf = mat(T.plaster(90, 105, 40, 28));

  function windowAt(p, x, y, z, w, h) {
    const glass = r() < 0.55 ? lit[r() < 0.5 ? 0 : 1] : dark;
    mesh(new THREE.PlaneGeometry(w, h), glass, p, x, y, z + 0.012);
    box(p, timber, w + 0.14, 0.09, 0.14, x, y + h / 2 + 0.04, z + 0.04);
    box(p, timber, w + 0.24, 0.1, 0.24, x, y - h / 2 - 0.04, z + 0.08);
    for (const s of [-1, 1]) {
      box(p, timber, 0.07, h, 0.1, x + s * (w / 2 + 0.03), y, z + 0.03);
      const sh = box(p, door, w * 0.42, h * 0.98, 0.05, x + s * (w * 0.76), y, z + 0.05);
      sh.rotation.y = s * 0.3;
    }
    if (r() < 0.45) {
      box(p, door, w + 0.1, 0.16, 0.2, x, y - h / 2 - 0.17, z + 0.14);
      for (let i = 0; i < 12; i++) {
        const m = i % 3 ? leaf : flowerCols[i % flowerCols.length | 0];
        mesh(new THREE.IcosahedronGeometry(0.055 + r() * 0.035, 0), m, p, x - w / 2 + (i / 11) * w, y - h / 2 - 0.06 + r() * 0.07, z + 0.16 + r() * 0.06, false);
      }
    }
  }

  // Atap pelana dengan barisan genteng bertumpuk; bubungan sejajar fasad
  function roof(p, w, depth, y, rise, material) {
    const run = depth / 2 + 0.3, len = Math.hypot(run, rise), ang = Math.atan2(rise, run), rows = 6;
    for (const s of [1, -1]) {
      for (let i = 0; i < rows; i++) {
        const t = (i + 0.5) / rows;
        const zc = -depth / 2 + s * run * (1 - t), yc = y + rise * t + 0.05;
        const tile = box(p, material, w + 0.34, 0.09, len / rows + 0.09, 0, yc, zc, 0.035);
        tile.rotation.x = s * (ang - 0.09);
      }
    }
    box(p, timber, w + 0.42, 0.14, 0.18, 0, y + rise + 0.09, -depth / 2);
    const tri = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(0, rise)]);
    for (const s of [-1, 1]) {
      const g = new THREE.ShapeGeometry(tri);
      const gm = mesh(g, timber, p, s * (w / 2), y, -depth / 2);
      gm.rotation.y = s * Math.PI / 2;
    }
  }

  function house(side, z, w, i) {
    const p = group(scene, side * (3.05 + r() * 0.2), 0, z);
    p.rotation.y = -side * Math.PI / 2;
    const depth = 2.4, h1 = 1.7, h2 = 1.55 + r() * 0.5, third = r() < 0.55, h3 = third ? 1.2 : 0;
    const wall = plasters[(i + (side > 0 ? 2 : 0)) % plasters.length];
    box(p, stone, w - 0.06, h1, depth, 0, h1 / 2, -depth / 2, 0.06);
    box(p, wall, w - 0.06, h2, depth + 0.24, 0, h1 + h2 / 2, -depth / 2 + 0.12);
    if (third) box(p, plasters[(i + 1) % plasters.length], w - 0.16, h3, depth + 0.36, 0, h1 + h2 + h3 / 2, -depth / 2 + 0.18);
    // rangka kayu
    const beam = (y, f) => box(p, timber, w + 0.02, 0.14, 0.14, 0, y, f + 0.02);
    beam(h1 + 0.02, 0.24); beam(h1 + h2, third ? 0.36 : 0.24);
    for (const x of [-w / 2 + 0.1, 0, w / 2 - 0.1]) box(p, timber, 0.11, h2, 0.1, x, h1 + h2 / 2, 0.26);
    for (const s of [-1, 1]) {
      const d = box(p, timber, 0.08, Math.hypot(w / 2, h2) * 0.5, 0.07, s * (w / 2 - 0.3), h1 + h2 * 0.25, 0.26);
      d.rotation.z = s * 0.65;
      box(p, timber, 0.12, 0.3, 0.3, s * (w / 2 - 0.2), h1 - 0.14, 0.1);
    }
    for (const x of [-w / 4, w / 4]) windowAt(p, x, h1 + h2 * 0.56, 0.24, Math.min(0.46, w * 0.2), 0.66);
    if (third) for (const x of [-w / 4, w / 4]) windowAt(p, x, h1 + h2 + h3 * 0.52, 0.36, Math.min(0.4, w * 0.18), 0.52);
    // pintu + jendela toko
    box(p, timber, 0.78, 1.32, 0.12, -w / 4, 0.66, 0.02);
    box(p, door, 0.62, 1.2, 0.1, -w / 4, 0.6, 0.06);
    windowAt(p, w / 4, 0.95, 0.02, Math.min(0.62, w * 0.27), 0.62);
    if (r() < 0.65 && z < -1) {
      const aw = box(p, roofs[(i + 1) % roofs.length], w * 0.46, 0.06, 0.62, w / 4, 1.52, 0.28);
      aw.rotation.x = 0.4;
    }
    roof(p, w, depth + (third ? 0.5 : 0.3), h1 + h2 + h3, 0.9 + r() * 0.5, roofs[(i + (side > 0 ? 1 : 0)) % roofs.length]);
    if (r() < 0.6) box(p, stone, 0.3, 0.9, 0.3, w * 0.25, h1 + h2 + h3 + 0.9, -depth / 2 - 0.3);
  }

  for (const side of [-1, 1]) {
    let z = 4.5, i = 0;
    while (z > -24) {
      const w = 2.2 + r() * 0.9;
      house(side, z - w / 2, w, i++);
      z -= w + 0.08;
    }
  }

  // Outer roof rows fill the aerial silhouette beyond the main street corridor.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let index = 0; index < 11; index++) {
        const width = 2.2 + r() * 1.1;
        const height = 2.5 + r() * 3.8;
        const depth = 1.7 + r() * 1.1;
        const z = 5 - index * 4.1 - row * 0.6;
        const x = side * (6.5 + row * 3.5 + r() * 0.65);
        const house = group(scene, x, 0, z);
        box(house, plasters[(index + row * 2) % plasters.length], width, height, depth, 0, height / 2, 0, 0.08);
        box(house, timber, width + 0.12, 0.14, depth + 0.12, 0, height * 0.48, depth * 0.51, 0.025);
        const cap = mesh(new THREE.ConeGeometry(width * 0.78, 1.3 + r() * 0.8, 4), roofs[(index + row) % roofs.length], house, 0, height + 0.62, 0);
        cap.rotation.y = Math.PI / 4;
        for (const sideX of [-1, 1]) {
          const window = box(house, lit[(index + row) % lit.length], 0.34, 0.48, 0.045, sideX * width * 0.22, height * 0.63, depth * 0.52, 0.018);
          window.castShadow = false;
        }
      }
    }
  }

  const aerialLeaves = [
    leaf,
    mat(T.plaster(T.fnv1a(`${seed}:sakura-crowns`), 338, 48, 67), {roughness: 0.88}),
    mat(T.plaster(T.fnv1a(`${seed}:orange-crowns`), 29, 66, 58), {roughness: 0.88}),
  ];
  for (const side of [-1, 1]) {
    for (let index = 0; index < 8; index++) {
      const x = side * (5.4 + (index % 2) * 1.15);
      const z = -3.5 - Math.floor(index / 2) * 4.1;
      const tree = group(scene, x, 0, z);
      box(tree, timber, 0.3, 4.6, 0.3, 0, 2.3, 0, 0.055);
      const crown = aerialLeaves[index % aerialLeaves.length];
      for (const [dx, y, scale] of [[0, 5.0, 1.18], [-0.52, 4.72, 0.86], [0.48, 4.9, 0.92]]) {
        const leaves = mesh(new THREE.SphereGeometry(0.9, 12, 10), crown, tree, dx, y, 0);
        leaves.scale.set(scale, scale * 0.9, scale);
      }
      for (let flower = 0; flower < 5; flower++) {
        mesh(new THREE.SphereGeometry(0.07, 8, 6), flowerCols[flower % flowerCols.length], tree, (flower - 2) * 0.18, 0.18, 0.2, false);
      }
    }
  }

  const iron = mat(T.metal(8, 25, 15, 28), { metalness: 0.7, roughness: 0.45 });
  // Tong & peti
  for (const [x, z] of [[-2.15, -1.6], [-2.25, -5.2], [2.2, -4.3], [2.15, -7.5], [-2.2, -10]]) {
    const pts = [[0.001, 0], [0.24, 0], [0.3, 0.2], [0.31, 0.36], [0.3, 0.52], [0.24, 0.72], [0.001, 0.72]].map((p) => new THREE.Vector2(...p));
    mesh(new THREE.LatheGeometry(pts, 16), door, scene, x, 0, z);
    for (const y of [0.16, 0.56]) { const t = mesh(new THREE.TorusGeometry(0.29, 0.022, 6, 24), iron, scene, x, y, z); t.rotation.x = Math.PI / 2; }
    const c = box(scene, door, 0.46, 0.42, 0.46, x + 0.08, 0.21, z + 0.62, 0.04); c.rotation.y = r();
  }

  // Menara jam & lonceng
  const tower = group(scene, 0.35, 0, -31);
  box(tower, stone, 3.8, 7.6, 3.4, 0, 3.8, 0, 0.12);
  for (const y of [4.2, 7.7]) box(tower, timber, 4.2, 0.35, 3.8, 0, y, 0, 0.08);
  box(tower, plasters[0], 3.3, 3.2, 3.0, 0, 9.4, 0, 0.1);
  const cf = T.clockFace();
  mesh(new THREE.CircleGeometry(1.22, 40), mat(cf, { emissiveMap: cf, emissive: 0xffb060, emissiveIntensity: 0.95 }), tower, 0, 9.45, 1.56);
  mesh(new THREE.TorusGeometry(1.28, 0.13, 10, 48), iron, tower, 0, 9.45, 1.58);
  box(tower, timber, 3.9, 0.3, 3.5, 0, 11.1, 0, 0.08);
  for (const x of [-1.35, -0.55, 0.55, 1.35]) box(tower, stone, 0.3, 2.0, 0.4, x, 12.2, 1.2, 0.05);
  const bellM = mat(T.metal(12, 40, 60, 45), { metalness: 0.8, roughness: 0.35 });
  const bell = group(tower, 0, 12.9, 1.1);
  const bp = [[0.001, 0], [0.16, -0.02], [0.3, -0.3], [0.36, -0.75], [0.52, -1.0], [0.46, -1.04]].map((p) => new THREE.Vector2(...p));
  mesh(new THREE.LatheGeometry(bp, 24), bellM, bell);
  anim.push((t) => { bell.rotation.z = Math.sin(t * 3.2) * 0.14; });
  box(tower, timber, 3.9, 0.3, 3.5, 0, 13.35, 0, 0.08);
  for (let i = 0; i < 7; i++) {
    const k = 1 - i / 7.6;
    const c = mesh(new THREE.CylinderGeometry(2.6 * (k - 0.11), 2.75 * k, 0.56, 4), roofs[1], tower, 0, 13.75 + i * 0.52, 0);
    c.rotation.y = Math.PI / 4;
  }
  mesh(new THREE.ConeGeometry(0.14, 1.5, 8), bellM, tower, 0, 17.9, 0);
  // siluet atap kota di kejauhan
  for (let i = 0; i < 26; i++) {
    const x = -16 + r() * 32, z = -34 - r() * 12, h = 3 + r() * 5;
    const p = group(scene, x, 0, z);
    box(p, plasters[i % 5], 2.2, h, 2, 0, h / 2, 0);
    const c = mesh(new THREE.ConeGeometry(1.75, 1.3 + r() * 1.8, 4), roofs[i % 4], p, 0, h + 0.8, 0);
    c.rotation.y = Math.PI / 4;
  }

  const distant = mat(T.plaster(T.fnv1a(`${seed}:horizon`), 228, 18, 32));
  const ridge = mat(T.plaster(T.fnv1a(`${seed}:ridge`), 245, 20, 42));
  for (let layer = 0; layer < 2; layer++) {
    const radius = layer === 0 ? 48 : 68;
    for (let index = 0; index < 36; index++) {
      const angle = (index / 36) * Math.PI * 2;
      const height = 7 + r() * (layer === 0 ? 9 : 13);
      const width = 8 + r() * 8;
      const mound = mesh(
        new THREE.IcosahedronGeometry(1, 0),
        layer === 0 ? distant : ridge,
        scene,
        Math.sin(angle) * radius,
        height * 0.44 - 3,
        Math.cos(angle) * radius - (layer === 0 ? 12 : 18),
        false,
      );
      mound.scale.set(width, height, 7 + r() * 9);
      mound.rotation.y = -angle;
    }
  }
  const cloudMaterial = mat(T.plaster(T.fnv1a(`${seed}:clouds`), 32, 18, 88), {roughness: 0.95});
  for (let index = 0; index < 9; index++) {
    const cloud = group(scene, Math.sin(index * 2.37) * 32, 13 + (index % 3) * 2, -18 - index * 6);
    cloud.rotation.y = index * 0.41;
    const size = 1.2 + (index % 4) * 0.28;
    box(cloud, cloudMaterial, size * 2.4, size * 0.46, size * 0.9, 0, 0, 0, 0.2);
    box(cloud, cloudMaterial, size * 1.1, size * 0.68, size * 0.8, -size * 0.58, size * 0.2, 0, 0.22);
    box(cloud, cloudMaterial, size * 1.35, size * 0.54, size * 0.84, size * 0.55, size * 0.15, 0.04, 0.2);
  }

  const zones = {
    town_street: group(scene),
    market_plaza: group(scene),
    bell_courtyard: group(scene),
  };
  zones.market_plaza.visible = false;
  zones.bell_courtyard.visible = false;
  const marketTrim = mat(T.metal(T.fnv1a(`${seed}:market-trim`), 38, 58, 60), {metalness: 0.68, roughness: 0.34});
  const canopy = mat(T.fabric(T.fnv1a(`${seed}:market-canopy`), '#a33d4b', {trim: true}), {side: THREE.DoubleSide});
  const shopSign = mat(signTexture('BAKERY', '#543346', '#f6d89b'), {roughness: 0.8});
  for (const side of [-1, 1]) {
    const stall = group(zones.market_plaza, side * 2.5, 0, -3.1);
    box(stall, timber, 1.65, 0.12, 0.78, 0, 1.35, 0, 0.035);
    box(stall, canopy, 1.82, 0.12, 1.05, 0, 2.22, -0.05, 0.055);
    for (const x of [-0.78, 0.78]) {
      box(stall, timber, 0.1, 1.45, 0.12, x, 0.68, -0.34, 0.025);
      box(stall, canopy, 0.07, 1.35, 0.08, x, 0.68, 0.32, 0.02);
    }
    const crateMaterial = mat(T.wood(T.fnv1a(`${seed}:market-crate-${side}`), 27, 41, 39));
    for (let stack = 0; stack < 2; stack++) {
      const crate = group(stall, side * (0.52 + stack * 0.24), 0.24 + stack * 0.42, 0.15);
      box(crate, crateMaterial, 0.46, 0.4, 0.43, 0, 0, 0, 0.045);
      for (const y of [-0.1, 0.1]) box(crate, marketTrim, 0.48, 0.035, 0.45, 0, y, 0, 0.012);
      box(crate, timber, 0.08, 0.29, 0.02, 0, 0, 0.22, 0.01);
    }
    const flowerpot = group(stall, -side * 0.55, 0.13, 0.48);
    mesh(new THREE.LatheGeometry([new THREE.Vector2(0.08, 0), new THREE.Vector2(0.18, 0.04), new THREE.Vector2(0.2, 0.26), new THREE.Vector2(0.14, 0.3)], 16), door, flowerpot);
    for (let i = 0; i < 7; i++) {
      const flower = mesh(new THREE.SphereGeometry(0.06, 8, 6), flowerCols[i % flowerCols.length], flowerpot, Math.cos(i * 0.9) * 0.12, 0.42 + (i % 2) * 0.06, Math.sin(i * 0.9) * 0.12, false);
      flower.scale.set(0.8, 1.2, 0.8);
    }
  }
  const signPost = group(zones.market_plaza, -3.35, 0, -1.6);
  box(signPost, timber, 0.1, 1.8, 0.12, 0, 0.9, 0, 0.025);
  box(signPost, timber, 0.62, 1.42, 0.14, 0, 1.95, 0, 0.045);
  mesh(new THREE.PlaneGeometry(0.49, 1.25), shopSign, signPost, 0, 1.95, 0.078, false);
  const courtyardStone = mat(T.stoneBlocks(T.fnv1a(`${seed}:courtyard`), [2.4, 1.1]));
  const courtyard = mesh(new THREE.CircleGeometry(4.25, 40), courtyardStone, zones.bell_courtyard, 0, 0.025, -3.3);
  courtyard.rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) {
    const pillar = group(zones.bell_courtyard, side * 2.55, 0, -4.8);
    box(pillar, stone, 0.68, 3.9, 0.72, 0, 1.95, 0, 0.11);
    box(pillar, timber, 0.98, 0.3, 0.98, 0, 3.95, 0, 0.08);
    box(pillar, roofs[side > 0 ? 1 : 3], 0.86, 0.42, 0.86, 0, 4.28, 0, 0.1);
    for (let band = 0; band < 3; band++) box(pillar, marketTrim, 0.72, 0.055, 0.76, 0, 0.6 + band * 1.25, 0.015, 0.02);
  }
  for (const x of [-1.7, 1.7]) {
    const brazier = group(zones.bell_courtyard, x, 0, -2.8);
    box(brazier, iron, 0.28, 0.78, 0.28, 0, 0.39, 0, 0.055);
    const flameMaterial = mat(T.windowPane(T.fnv1a(`${seed}:brazier-${x}`), true), {emissive: 0xff8b3a, emissiveIntensity: 0.6});
    mesh(new THREE.SphereGeometry(0.18, 12, 8), flameMaterial, brazier, 0, 0.93, 0, false).scale.set(0.72, 1.6, 0.72);
  }

  const bunting = group(scene);
  // Bunting
  const flags = [['#b3263f'], ['#e39a2d'], ['#4b3aa0'], ['#1f7d78']].map(([c], i) => mat(T.cloth(70 + i, c), { side: THREE.DoubleSide, emissive: new THREE.Color(c), emissiveIntensity: 0.18 }));
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.4, 0], 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const rope = new THREE.MeshStandardMaterial({ color: 0x3a2318, roughness: 1 });
  [[-3.2, 4.3, 3.9, 0.6], [-6, 4.9, 4.4, 0.8], [-9.5, 4.0, 4.7, 0.7], [-14, 5.4, 5.0, 0.9], [-19, 4.8, 5.6, 0.8]].forEach(([z, y0, y1, sag], k) => {
    const at = (u) => new THREE.Vector3(-3 + 6 * u, y0 + (y1 - y0) * u - sag * 4 * u * (1 - u), z);
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11)));
    mesh(new THREE.TubeGeometry(curve, 40, 0.012, 5), rope, bunting, 0, 0, 0, false);
    for (let i = 1; i < 14; i++) {
      const f = mesh(tg, flags[(i + k) % 4], bunting);
      f.position.copy(at(i / 14));
      anim.push((t) => { f.rotation.x = Math.sin(t * 3.4 + i * 0.7 + k) * 0.28; f.rotation.y = Math.sin(t * 2.1 + i * 0.5) * 0.22; });
    }
  });

  // Lentera
  const glassT = T.windowPane(99, true);
  const glow = mat(glassT, { emissiveMap: glassT, emissive: 0xffb45a, emissiveIntensity: 3.4 });
  const halo = new THREE.SpriteMaterial({ map: T.softDot(), color: 0xff8a30, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 });
  const lanterns = [[-2.35, 2.75, 0.6], [2.4, 2.5, -2.0], [-2.4, 2.4, -4.6], [2.35, 2.9, -8], [-2.4, 2.6, -11.5], [2.4, 2.5, -15]];
  lanterns.forEach(([x, y, z], i) => {
    const s = Math.sign(x);
    box(scene, timber, 0.75, 0.08, 0.08, x + s * 0.34, y + 0.45, z);
    const g = group(scene, x, y + 0.42, z);
    box(g, iron, 0.02, 0.16, 0.02, 0, -0.08, 0);
    mesh(new THREE.ConeGeometry(0.22, 0.17, 4), iron, g, 0, -0.23, 0).rotation.y = Math.PI / 4;
    box(g, glow, 0.22, 0.3, 0.22, 0, -0.46, 0, 0.04).castShadow = false;
    for (const dx of [-0.115, 0.115]) for (const dz of [-0.115, 0.115]) box(g, iron, 0.028, 0.33, 0.028, dx, -0.46, dz, 0.006);
    box(g, iron, 0.28, 0.05, 0.28, 0, -0.64, 0, 0.015);
    const sp = new THREE.Sprite(halo); sp.scale.setScalar(0.95); sp.position.y = -0.46; g.add(sp);
    if (i < 4) { const l = new THREE.PointLight(0xff9440, 5, 6, 2); l.position.set(-s * 0.2, -0.46, 0.1); g.add(l); }
    anim.push((t) => { g.rotation.z = Math.sin(t * 2.3 + i) * 0.05; });
  });

  // Debu & kelopak (deterministik terhadap waktu)
  const N = 420, base = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) base.set([-2.6 + r() * 5.2, r() * 5, -9 + r() * 13, r() * 6.28], i * 4);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: T.softDot(), size: 0.04, color: new THREE.Color(1.7, 1.05, 0.55), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false;
  scene.add(dust);
  anim.push((t) => {
    for (let i = 0; i < N; i++) {
      const [x, y, z, p] = base.subarray(i * 4, i * 4 + 4);
      pos.set([x + Math.sin(t * 0.9 + p) * 0.18 + t * 0.07, (y + t * 0.1 + Math.sin(t + p) * 0.08) % 5, z], i * 3);
    }
    dg.attributes.position.needsUpdate = true;
  });
  const pm = new THREE.MeshStandardMaterial({ map: T.petal(), alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xff6a70, emissiveIntensity: 0.4, roughness: 0.8 });
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.09), pm, 90);
  petals.frustumCulled = false;
  scene.add(petals);
  const seeds = Array.from({ length: 90 }, () => [-2.4 + r() * 4.8, r() * 4.2, -8 + r() * 10, r() * 6.28, 0.5 + r()]);
  const o = new THREE.Object3D();
  anim.push((t) => {
    seeds.forEach(([x, y, z, p, v], i) => {
      o.position.set(x + t * 0.3 * v + Math.sin(t * 2 + p) * 0.12, (((y - t * 0.28 * v) % 4.2) + 4.2) % 4.2, z);
      o.rotation.set(t * 2.2 * v + p, t * 1.4 + p * 2, p);
      o.updateMatrix(); petals.setMatrixAt(i, o.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
  });

  const vegetation = [];
  const makeInstances = (geometry, material, count, kind, layout = null) => {
    const instances = new THREE.InstancedMesh(geometry, material, count);
    instances.frustumCulled = false;
    const transform = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      let x, z, scale;
      if (layout) {
        [x, z, scale] = layout[i];
      } else {
        x = -17 + r() * 34;
        if (Math.abs(x) < 3.5) x = (x < 0 ? -1 : 1) * (3.8 + r() * 2.5);
        z = -25 + r() * 34;
        scale = 0.55 + r() * 0.95;
      }
      transform.position.set(x, kind === 'canopy' ? 1.55 * scale : kind === 'trunk' ? 0.58 * scale : 0.16 * scale, z);
      transform.scale.set(kind === 'canopy' ? scale : kind === 'trunk' ? 0.2 * scale : 0.38 * scale, kind === 'canopy' ? scale * 0.86 : kind === 'trunk' ? 1.2 * scale : 0.24 * scale, kind === 'canopy' ? scale : kind === 'trunk' ? 0.2 * scale : 0.38 * scale);
      transform.rotation.set(kind === 'flower' ? -Math.PI / 2 : 0, r() * Math.PI * 2, kind === 'flower' ? (r() - 0.5) * 0.45 : 0);
      transform.updateMatrix();
      instances.setMatrixAt(i, transform.matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
    scene.add(instances);
    vegetation.push(instances);
  };
  const treeGeometry = new THREE.IcosahedronGeometry(1, 1);
  const trunkGeometry = new THREE.CylinderGeometry(0.22, 0.32, 1, 8);
  const shrubGeometry = new THREE.DodecahedronGeometry(1, 1);
  const flowerGeometry = new THREE.PlaneGeometry(0.16, 0.16);
  const foliage = [
    mat(T.plaster(T.fnv1a(`${seed}:leaves-green`), 116, 38, 37), {roughness: 0.88}),
    mat(T.plaster(T.fnv1a(`${seed}:leaves-sakura`), 338, 48, 67), {roughness: 0.88}),
    mat(T.plaster(T.fnv1a(`${seed}:leaves-orange`), 29, 66, 58), {roughness: 0.88}),
  ];
  const trunkMaterial = mat(T.wood(T.fnv1a(`${seed}:tree-trunks`), 24, 44, 32));
  const flowerMaterial = mat(T.petal(), {side: THREE.DoubleSide, roughness: 0.82, emissive: 0x32101b, emissiveIntensity: 0.08});
  const treeLayout = Array.from({length: 126}, () => {
    let x = -17 + r() * 34;
    if (Math.abs(x) < 3.5) x = (x < 0 ? -1 : 1) * (3.8 + r() * 2.5);
    return [x, -25 + r() * 34, 0.55 + r() * 0.95];
  });
  foliage.forEach((material, index) => makeInstances(treeGeometry, material, 42, 'canopy', treeLayout.slice(index * 42, index * 42 + 42)));
  makeInstances(trunkGeometry, trunkMaterial, 126, 'trunk', treeLayout);
  makeInstances(shrubGeometry, foliage[0], 180, 'shrub');
  makeInstances(flowerGeometry, flowerMaterial, 180, 'flower');
  if (vegetation.reduce((total, instances) => total + instances.count, 0) < 400) {
    throw new Error('Vegetation instancing fell below the V4 minimum');
  }

  const vfxRoot = group(scene);
  vfxRoot.visible = false;
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: '#f6c978', emissive: '#a65a20', emissiveIntensity: 0.65,
    roughness: 0.5, metalness: 0.15, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const rings = [0, 1, 2].map((index) => {
    const ring = mesh(new THREE.TorusGeometry(0.8 + index * 0.42, 0.025, 8, 56), ringMaterial.clone(), vfxRoot, 0, 0.055 + index * 0.012, 0, false);
    ring.rotation.x = Math.PI / 2;
    return ring;
  });
  const slashMaterial = new THREE.MeshStandardMaterial({
    color: '#f8e2b4', emissive: '#9f4a2a', emissiveIntensity: 0.6,
    roughness: 0.48, transparent: true, opacity: 0, depthWrite: false,
  });
  const slashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.25, 0.22, 0),
    new THREE.Vector3(-0.78, 0.92, 0),
    new THREE.Vector3(0, 1.25, 0),
    new THREE.Vector3(0.9, 0.83, 0),
    new THREE.Vector3(1.18, 0.18, 0),
  ]);
  const slash = mesh(new THREE.TubeGeometry(slashCurve, 28, 0.035, 8, false), slashMaterial, vfxRoot, 0, 1.3, 0, false);
  const sealHaloMaterial = ringMaterial.clone();
  const sealHalo = mesh(new THREE.TorusGeometry(0.46, 0.035, 10, 40), sealHaloMaterial, vfxRoot, 0, 1.35, 0.12, false);
  const debrisMaterial = mat(T.stoneBlocks(T.fnv1a(`${seed}:debris`), [1.5, 0.8]));
  const debris = new THREE.InstancedMesh(new RoundedBoxGeometry(0.08, 0.08, 0.12, 2, 0.015), debrisMaterial, 18);
  debris.frustumCulled = false;
  vfxRoot.add(debris);
  const debrisTransform = new THREE.Object3D();
  const updateVfx = (shot, frame) => {
    const kind = shot?.action === 'bell' || shot?.action === 'ring' ? 'bell'
      : shot?.action === 'seal' ? 'seal'
        : ['strike', 'slam', 'impact'].includes(shot?.action) ? 'impact' : null;
    const actionFrame = shot ? frame - shot.from : Number.POSITIVE_INFINITY;
    const localFrame = actionFrame - (shot?.action === 'impact' || shot?.action === 'seal' ? 0 : 9);
    const active = kind !== null && localFrame >= 0 && localFrame < 24;
    vfxRoot.visible = active;
    if (!active) return;
    const source = shot.actors.find((actor) => actor.action === 'strike' || actor.action === 'slam' || actor.who === 'vexa') ?? shot.actors[0];
    vfxRoot.position.set(source?.pos?.[0] ?? 0, 0, source?.pos?.[2] ?? 0);
    const progress = localFrame / 24;
    rings.forEach((ring, index) => {
      ring.scale.setScalar(0.45 + progress * (3.1 + index * 0.35));
      ring.material.opacity = Math.max(0, (1 - progress) * (0.68 - index * 0.12));
      ring.material.emissiveIntensity = kind === 'bell' ? 0.38 : 0.65;
    });
    slash.visible = kind === 'impact' || kind === 'seal';
    slash.material.opacity = slash.visible ? Math.max(0, (1 - progress) * 0.74) : 0;
    slash.rotation.y = progress * 1.35;
    sealHalo.visible = kind === 'seal';
    sealHalo.scale.setScalar(0.72 + progress * 0.85);
    sealHalo.material.opacity = kind === 'seal' ? Math.max(0, (1 - progress) * 0.74) : 0;
    for (let index = 0; index < debris.count; index++) {
      const angle = (index / debris.count) * Math.PI * 2;
      const travel = progress * (1.1 + (index % 4) * 0.22);
      debrisTransform.position.set(Math.cos(angle) * travel, Math.sin(progress * Math.PI) * (0.2 + (index % 3) * 0.08), Math.sin(angle) * travel);
      debrisTransform.rotation.set(angle + progress, angle * 0.7, progress * 2.4 + index);
      const size = (1 - progress) * (0.7 + (index % 3) * 0.16);
      debrisTransform.scale.setScalar(size);
      debrisTransform.updateMatrix();
      debris.setMatrixAt(index, debrisTransform.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
  };

  return (t, shot, frame = Math.round(t * 30)) => {
    anim.forEach((f) => f(t));
    const activeZone = zones[shot?.set] ? shot.set : 'town_street';
    Object.entries(zones).forEach(([name, zone]) => { zone.visible = name === activeZone; });
    bunting.visible = activeZone !== 'bell_courtyard';
    updateVfx(shot, frame);
  };
}
