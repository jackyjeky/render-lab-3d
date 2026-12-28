// Latar: jalan batu, bangunan bertingkat, menara jam, bunting, lentera, partikel, langit
import * as THREE from 'three';
import * as T from './textures.js';
import { mat, mesh, box, group } from './kit.js';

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

  // Tong & peti
  const iron = mat(T.metal(8, 25, 15, 28), { metalness: 0.7, roughness: 0.45 });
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
    mesh(new THREE.TubeGeometry(curve, 40, 0.012, 5), rope, scene, 0, 0, 0, false);
    for (let i = 1; i < 14; i++) {
      const f = mesh(tg, flags[(i + k) % 4], scene);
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

  return (t) => anim.forEach((f) => f(t));
}
