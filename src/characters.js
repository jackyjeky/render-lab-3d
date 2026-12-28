// Vexa (karakter utama) dan Warden (antagonis)
import * as THREE from 'three';
import * as T from './textures.js';
import { mat, rim, mesh, box, group, lock } from './kit.js';

export function buildVexa(scene, seed = 101) {
  const RIM = 0x9e8cdc;
  const R = (m, s = 0.38) => rim(m, RIM, s, 2.4, 0);
  const jacket = R(mat(T.fabric(T.fnv1a(`${seed}:jacket`), '#29213f', { jacket: true })));
  const coat = R(mat(T.fabric(T.fnv1a(`${seed}:coat`), '#241c3a', { trim: true }), { side: THREE.DoubleSide }));
  const sleeve = R(mat(T.fabric(T.fnv1a(`${seed}:sleeve`), '#2c2346', { trim: true })));
  const pants = R(mat(T.fabric(T.fnv1a(`${seed}:pants`), '#2a2733')));
  const boot = R(mat(T.leather(T.fnv1a(`${seed}:boots`), '#3b2018'), { roughness: 0.55 }));
  const belt = R(mat(T.leather(T.fnv1a(`${seed}:belt`), '#5a331d'), { roughness: 0.5 }));
  const gold = R(mat(T.metal(T.fnv1a(`${seed}:gold`), 40, 75, 52), { metalness: 0.75, roughness: 0.3 }));
  const runeM = mat(T.fabric(T.fnv1a(`${seed}:rune`), '#13aabd'), {emissive: 0x006c7b, emissiveIntensity: 0.22, roughness: 0.78});
  const sk = rim(mat(T.skin(), { roughness: 0.65, emissive: 0x3a150e }), 0xff9a70, 0.45, 3);
  const hm = rim(mat(T.hair(T.fnv1a(`${seed}:hair`)), { roughness: 0.5, metalness: 0.05 }), 0xd58cff, 0.55, 2.2);
  const scarf = R(mat(T.fabric(T.fnv1a(`${seed}:scarf`), '#8c2342'), { side: THREE.DoubleSide }));

  const root = group(scene, -0.12, 0, 0);
  root.rotation.y = 0.12;
  const body = group(root);
  const legs = [];

  // kaki (tidak ikut napas)
  for (const s of [-1, 1]) {
    const leg = group(root, s * 0.17, 0.86, s > 0 ? 0.07 : -0.05);
    leg.rotation.z = s * 0.055;
    legs.push(leg);
    box(leg, pants, 0.25, 0.5, 0.27, 0, -0.22, 0, 0.06);
    box(leg, boot, 0.28, 0.4, 0.3, 0, -0.62, 0, 0.055);
    box(leg, boot, 0.29, 0.14, 0.42, 0, -0.79, 0.06, 0.05);
    box(leg, belt, 0.31, 0.06, 0.33, 0, -0.46, 0);
    box(leg, gold, 0.32, 0.035, 0.34, 0, -0.66, 0, 0.01);
    box(leg, gold, 0.07, 0.07, 0.03, 0, -0.66, 0.175, 0.008);
  }

  // badan
  box(body, jacket, 0.62, 0.56, 0.36, 0, 1.13, 0, 0.09);
  box(body, pants, 0.54, 0.14, 0.33, 0, 0.84, 0, 0.04);
  box(body, belt, 0.66, 0.1, 0.4, 0, 0.9, 0, 0.025);
  box(body, gold, 0.14, 0.12, 0.04, 0, 0.9, 0.21, 0.015);
  box(body, belt, 0.15, 0.18, 0.1, 0.25, 0.8, 0.2, 0.03);
  box(body, gold, 0.05, 0.05, 0.02, 0.25, 0.83, 0.255, 0.008);
  const strap = box(body, belt, 0.075, 0.74, 0.03, 0.02, 1.14, 0.19, 0.01);
  strap.rotation.z = -0.72;
  box(body, gold, 0.1, 0.1, 0.035, -0.07, 1.22, 0.205, 0.02);

  // kerah berlapis
  for (const s of [-1, 1]) {
    const c = group(body, s * 0.23, 1.43, 0.06);
    c.rotation.set(-0.15, -s * 0.35, -s * 0.38);
    box(c, coat, 0.16, 0.26, 0.26, 0, 0, 0, 0.04);
    box(c, gold, 0.17, 0.025, 0.27, 0, 0.13, 0, 0.008);
  }
  box(body, coat, 0.5, 0.24, 0.08, 0, 1.45, -0.19, 0.03);
  for (let i = 0; i < 3; i++) {
    const wrap = mesh(new THREE.TorusGeometry(0.19 - i * 0.012, 0.052, 10, 28), scarf, body, 0.008 * i, 1.405 + i * 0.04, 0.035);
    wrap.rotation.set(Math.PI / 2 + 0.16 - i * 0.1, 0.08 * (i - 1), 0);
  }
  const knot = lock(body, scarf, [[0, 0, 0], [0.03, -0.14, 0.05], [0.08, -0.33, 0.04]], 0.16, 0.05, 0.09, 1.4, 0.23);
  knot.rotation.z = 0.12;

  // bahu & lengan
  const arms = [];
  for (const s of [-1, 1]) {
    const a = group(body, s * 0.4, 1.33, 0);
    box(a, coat, 0.27, 0.2, 0.34, s * 0.02, 0.02, 0, 0.07);
    box(a, gold, 0.29, 0.035, 0.36, s * 0.025, -0.07, 0, 0.012);
    box(a, sleeve, 0.2, 0.36, 0.23, s * 0.03, -0.24, 0, 0.05);
    const fore = group(a, s * 0.035, -0.41, 0);
    fore.rotation.x = s < 0 ? -0.35 : -0.12;
    box(fore, sleeve, 0.22, 0.26, 0.25, 0, -0.1, 0, 0.05);
    box(fore, gold, 0.235, 0.05, 0.265, 0, -0.21, 0, 0.012);
    box(fore, belt, 0.17, 0.14, 0.18, 0, -0.31, 0, 0.045);
    if (s > 0) mesh(new THREE.OctahedronGeometry(0.075, 0), runeM, fore, 0, -0.11, 0.14, false).scale.set(0.7, 1.2, 0.32);
    for (let f = 0; f < 3; f++) box(fore, sk, 0.045, 0.07, 0.06, -0.05 + f * 0.05, -0.39, 0.04, 0.018);
    a.rotation.z = s * 0.13;
    arms.push(a);
  }
  const seal = group(body, 0.2, 1.05, 0.42);
  seal.scale.setScalar(1.25);
  const sealBronze = mat(T.metal(T.fnv1a(`${seed}:seal`), 38, 62, 54), {metalness: 0.68, roughness: 0.34});
  const sealBell = [[0.004, 0.12], [0.09, 0.1], [0.16, -0.02], [0.21, -0.24], [0.26, -0.3], [0.2, -0.32]].map(([r, y]) => new THREE.Vector2(r, y));
  mesh(new THREE.LatheGeometry(sealBell, 18), sealBronze, seal);
  mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 24), sealBronze, seal, 0, 0.13, 0, false);
  mesh(new THREE.OctahedronGeometry(0.085, 0), new THREE.MeshStandardMaterial({color: '#ffbd67', emissive: '#9f4a12', emissiveIntensity: 0.8, roughness: 0.42}), seal, 0, -0.08, 0.18, false);
  seal.visible = false;

  // ekor jaket
  const tails = [[-0.24, 0.17, 0.2], [0.24, 0.17, 0.2], [-0.2, -0.19, 0.34], [0.2, -0.19, 0.34]].map(([x, z, w], i) => {
    const h = group(body, x, 0.88, z);
    const len = z > 0 ? 0.44 : 0.62;
    const p = mesh(new THREE.PlaneGeometry(w, len, 2, 6), coat, h, 0, -len / 2, 0);
    p.rotation.y = z > 0 ? (x > 0 ? 0.25 : -0.25) : 0;
    return { h, base: z > 0 ? -0.08 : 0.14, i };
  });

  // syal berkibar
  const ribbon = new THREE.PlaneGeometry(0.2, 0.9, 1, 12);
  const rb = mesh(ribbon, scarf, body, -0.2, 1.42, -0.23);
  const rp = ribbon.attributes.position, r0 = rp.array.slice();

  // kepala
  mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 12), sk, body, 0, 1.47, 0);
  const head = group(body, 0, 1.5, 0.01);
  box(head, sk, 0.64, 0.56, 0.56, 0, 0.29, 0, 0.11);
  const expressions = {
    neutral: T.face('neutral'),
    smirk: T.face('smirk'),
    angry: T.face('angry'),
    shock: T.face('shock'),
    closed: T.face('closed'),
    happy: T.face('happy'),
  };
  const ft = expressions.neutral;
  const faceM = new THREE.MeshStandardMaterial({ map: ft.map, transparent: true, roughness: 0.6, emissiveMap: ft.emissive, emissive: 0xffffff, emissiveIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
  let activeFace = 'neutral';
  mesh(new THREE.PlaneGeometry(0.56, 0.52), faceM, head, 0, 0.265, 0.2815, false);
  for (const s of [-1, 1]) {
    box(head, sk, 0.07, 0.13, 0.1, s * 0.335, 0.22, 0, 0.03);
    mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 16), gold, head, s * 0.35, 0.13, 0.03);
  }
  // rambut: tudung dasar + helai berlapis
  box(head, hm, 0.67, 0.14, 0.52, 0, 0.55, -0.07, 0.065);
  box(head, hm, 0.69, 0.56, 0.18, 0, 0.33, -0.25, 0.08);
  for (const s of [-1, 1]) box(head, hm, 0.08, 0.36, 0.36, s * 0.325, 0.42, -0.08, 0.04);

  const locks = [];
  const add = (pts, w, t, x, y, z, amp = 0.05) => {
    const g = group(head, x, y, z);
    lock(g, hm, pts, w, t);
    locks.push({ g, amp, p: locks.length * 0.73 });
  };
  // poni (menyapu ke kanan, menyisakan mata)
  const bangs = [[-0.29, -0.06, 0.24], [-0.21, -0.02, 0.16], [-0.12, 0.05, 0.15], [-0.04, 0.09, 0.21], [0.05, 0.1, 0.15], [0.14, 0.1, 0.14], [0.22, 0.08, 0.16], [0.29, 0.05, 0.23]];
  bangs.forEach(([x, dx, len], i) => add([[0, 0, -0.07], [dx * 0.4, -0.03, 0.05], [dx * 0.9, -len * 0.62, 0.075], [dx * 1.35, -len, 0.05]], 0.18, 0.075, x, 0.58 + (i % 2) * 0.012, 0.28, 0.035));
  for (const s of [-1, 1]) {
    add([[0, 0, 0], [s * 0.07, -0.18, 0.03], [s * 0.05, -0.4, 0.05], [s * 0.01, -0.58, 0.08]], 0.16, 0.07, s * 0.31, 0.54, 0.19, 0.06);
    add([[0, 0, 0], [s * 0.1, -0.16, -0.02], [s * 0.12, -0.34, -0.05], [s * 0.2, -0.46, -0.05]], 0.2, 0.09, s * 0.32, 0.52, 0.0, 0.07);
    add([[0, 0, 0], [s * 0.14, 0.03, 0], [s * 0.24, -0.08, -0.02], [s * 0.31, -0.22, -0.03]], 0.17, 0.08, s * 0.24, 0.62, -0.06, 0.08);
  }
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5;
    add([[0, 0, 0], [u * 0.2, -0.18, -0.12], [u * 0.3, -0.45, -0.1], [u * 0.45, -0.62 - (i % 2) * 0.12, -0.16]], 0.18, 0.09, u * 0.6, 0.55, -0.27, 0.09);
  }
  for (let i = 0; i < 6; i++) {
    const u = i / 5 - 0.5;
    add([[0, 0, 0], [u * 0.15 - 0.03, 0.12, -0.02], [u * 0.3 - 0.1, 0.13, -0.1], [u * 0.4 - 0.2, 0.06, -0.19]], 0.2, 0.09, u * 0.45 + 0.05, 0.63, 0.06 - (i % 2) * 0.16, 0.05);
  }
  add([[0, 0, 0], [0.04, 0.16, 0], [-0.04, 0.24, 0.02], [-0.16, 0.2, 0.04]], 0.07, 0.03, 0.02, 0.66, 0.02, 0.16);
  // mahkota depan: helai naik lalu jatuh ke poni
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5, lift = 0.1 + ((i * 7) % 3) * 0.025;
    add([[0, 0, -0.16], [u * 0.06 + 0.02, lift, 0.0], [u * 0.1 + 0.07, lift * 0.45, 0.11], [u * 0.14 + 0.11, -0.09, 0.13]], 0.17, 0.085, u * 0.66 - 0.03, 0.59, 0.21, 0.025);
  }
  // jepit emas
  const clip = box(head, gold, 0.12, 0.028, 0.03, -0.27, 0.5, 0.385, 0.008);
  clip.rotation.z = 0.5;

  return (t, cfg = {}) => {
    const breath = Math.sin(t * 3.6);
    const gait = cfg.action === 'walk' || cfg.action === 'run' ? Math.sin(t * (cfg.action === 'run' ? 11 : 6)) : 0;
    const strike = actionPose(cfg.action, cfg.frame ?? 0);
    root.visible = cfg.visible ?? true;
    seal.visible = cfg.event === 'seal';
    seal.rotation.z = Math.sin(t * 2.2) * 0.045;
    root.position.set(...(cfg.pos ?? [-0.12, 0, 0]));
    root.position.x += strike.travel + (strike.micro ?? 0);
    root.scale.setScalar(cfg.scale ?? 1);
    root.rotation.y = (cfg.yaw ?? 0.12) + Math.sin(t * 0.5) * 0.015;
    body.position.y = breath * 0.009;
    body.rotation.set(strike.pitch, strike.yaw, strike.roll);
    head.rotation.set(0.045 + breath * 0.008 - strike.pitch * 0.45, -0.1 + Math.sin(t * 0.35) * 0.05 - strike.yaw * 0.4, -0.055 + Math.sin(t * 1.7) * 0.012 - strike.roll * 0.35);
    head.position.y = 1.5 + breath * 0.004;
    const faceKey = ({determined: 'angry', blink: 'closed'})[cfg.face] ?? cfg.face ?? 'neutral';
    if (faceKey !== activeFace) {
      const selectedFace = expressions[faceKey] ?? expressions.neutral;
      faceM.map = selectedFace.map;
      faceM.emissiveMap = selectedFace.emissive;
      faceM.needsUpdate = true;
      activeFace = faceKey;
    }
    arms.forEach((a, i) => {     a.rotation.z = (i ? 1 : -1) * (0.13 + breath * 0.018 - gait * 0.24) + strike.arms * (i ? 1 : -1); });
    legs.forEach((leg, i) => { leg.rotation.x = gait * (i ? -0.48 : 0.48); });
    locks.forEach(({ g, amp, p }) => {
      g.rotation.z = Math.sin(t * 4.2 + p) * amp * 0.7 + amp * 0.3;
      g.rotation.x = Math.sin(t * 3.1 + p * 1.7) * amp * 0.4;
    });
    tails.forEach(({ h, base, i }) => { h.rotation.x = base + Math.sin(t * 4 + i) * 0.07; h.rotation.z = Math.sin(t * 2.6 + i * 2) * 0.04; });
    for (let i = 0; i < rp.count; i++) {
      const x = r0[i * 3], y = r0[i * 3 + 1], d = (0.45 - y) / 0.9; // 0 di pangkal
      rp.setXYZ(i, -d * 0.2 - d * d * 0.45, x * (1 - d * 0.45) - d * 0.38 + Math.sin(t * 6 - d * 6) * 0.07 * d, -d * 0.25 + Math.sin(t * 5 - d * 5) * 0.09 * d);
    }
    rp.needsUpdate = true;
    ribbon.computeVertexNormals();
  };
}

export function buildWarden(scene, seed = 201) {
  const R = (m, s = 1.6, p = 3.4) => rim(m, 0xff7a2a, s, p, 0);
  const cloakT = T.tattered(T.fnv1a(`${seed}:cloak`), '#2b202d');
  const cloak = R(mat(cloakT, { alphaTest: 0.5, side: THREE.DoubleSide }), 1.4);
  const robe = R(mat(T.fabric(T.fnv1a(`${seed}:robe`), '#241d2a')), 1.2);
  const armor = R(mat(T.metal(T.fnv1a(`${seed}:armor`), 245, 14, 30), { metalness: 0.7, roughness: 0.4 }), 1.6);
  const bronze = R(mat(T.metal(T.fnv1a(`${seed}:bronze`), 32, 42, 36), { metalness: 0.75, roughness: 0.35 }), 1.1);
  const maskM = R(mat(T.mask(), { roughness: 0.55, metalness: 0.25, emissive: 0x120608 }), 1.5, 3);
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x2d0b08, emissive: 0xff4a0a, emissiveIntensity: 3.5 });

  const root = group(scene, 0.82, 0, -2.05);
  root.userData.baseScale = 1;
  root.rotation.y = -0.2;
  const body = group(root);

  for (const s of [-1, 1]) {
    box(root, robe, 0.42, 1.2, 0.45, s * 0.3, 0.65, 0, 0.1);
    box(root, armor, 0.52, 0.45, 0.6, s * 0.31, 0.23, 0.05, 0.09);
    box(root, bronze, 0.54, 0.07, 0.62, s * 0.31, 0.45, 0.05, 0.02);
  }
  // torso lebar di atas, sempit di pinggang
  box(body, robe, 0.85, 0.65, 0.55, 0, 1.55, 0, 0.14);
  box(body, armor, 1.25, 0.75, 0.68, 0, 2.15, 0, 0.18);
  box(body, bronze, 0.92, 0.13, 0.62, 0, 1.36, 0, 0.04);
  mesh(new THREE.OctahedronGeometry(0.14, 0), eyeM, body, 0, 1.86, 0.43, false).scale.set(0.7, 1, 0.45);

  const tabard = R(mat(T.tattered(T.fnv1a(`${seed}:tabard`), '#B3232B'), { alphaTest: 0.5, side: THREE.DoubleSide }), 0.7);
  mesh(new THREE.PlaneGeometry(0.52, 1.35), tabard, body, 0, 0.95, 0.4);
  const chestRed = mat(T.fabric(T.fnv1a(`${seed}:chest-v`), '#B3232B', {trim: true}), {roughness: 0.82});
  for (const side of [-1, 1]) {
    const chevron = box(body, chestRed, 0.12, 0.66, 0.055, side * 0.17, 2.16, 0.445, 0.025);
    chevron.rotation.z = -side * 0.5;
  }
  for (const x of [-0.29, 0.29]) box(body, bronze, 0.04, 0.85, 0.035, x, 1.15, 0.4, 0.012);
  for (const [y, k] of [[1.3, 0.1], [1.02, 0.075], [0.78, 0.055]]) mesh(new THREE.OctahedronGeometry(k, 0), bronze, body, 0, y, 0.425).scale.set(0.8, 1.15, 0.35);
  const link = new THREE.TorusGeometry(0.034, 0.012, 6, 12);
  for (const [y0, sag] of [[2.42, 0.34], [2.3, 0.52]]) for (let i = 0; i <= 24; i++) {
    const u = i / 24, m = mesh(link, armor, body, -0.52 + u * 1.04, y0 - sag * 4 * u * (1 - u), 0.39);
    m.rotation.set(0, i % 2 ? 1.35 : 0, (u - 0.5) * 1.6);
  }
  for (let i = 0; i < 17; i++) {
    const u = i / 16 - 0.5;
    lock(body, robe, [[0, 0, 0], [u * 0.12, -0.1, 0.14], [u * 0.25, -0.27 - (i % 2) * 0.09, 0.13]], 0.17, 0.1, u * 1.2, 2.58, 0.24);
  }

  const arms = [];
  for (const s of [-1, 1]) {
    const a = group(body, s * 0.78, 2.4, 0);
    for (let i = 0; i < 3; i++) {
      const pl = box(a, i ? armor : bronze, 0.58 - i * 0.07, 0.17, 0.72 - i * 0.07, s * (0.02 + i * 0.07), 0.12 - i * 0.14, 0, 0.07);
      pl.rotation.z = -s * (0.28 + i * 0.12);
    }
    for (let i = 0; i < 3; i++) lock(a, bronze, [[0, 0, 0], [s * 0.08, 0.17, 0], [s * 0.2, 0.34 - i * 0.04, -0.02]], 0.13, 0.13, s * (i * 0.13 - 0.06), 0.18, 0.18 - i * 0.18);
    box(a, robe, 0.3, 0.75, 0.34, s * 0.14, -0.5, 0, 0.09);
    box(a, armor, 0.4, 0.62, 0.44, s * 0.18, -1.1, 0.06, 0.11);
    box(a, bronze, 0.43, 0.08, 0.47, s * 0.18, -0.85, 0.06, 0.025);
    box(a, armor, 0.3, 0.24, 0.32, s * 0.19, -1.53, 0.1, 0.07);
    for (let f = 0; f < 3; f++) lock(a, bronze, [[0, 0, 0], [0, -0.13, 0.03], [0, -0.24, 0.11]], 0.08, 0.08, s * 0.19 - 0.09 + f * 0.09, -1.62, 0.2);
    a.rotation.z = s * 0.08;
    arms.push(a);
  }

  // jubah berlapis
  const flaps = [];
  [[0, -0.42, 1.75, 2.55, 0.06], [-0.7, -0.25, 0.75, 2.35, -0.1], [0.7, -0.25, 0.75, 2.35, 0.1], [-0.3, 0.33, 0.34, 1.15, -0.04], [0.3, 0.33, 0.34, 1.15, 0.04]].forEach(([x, z, w, h, rz], i) => {
    const g = group(body, x, z > 0 ? 1.34 : 2.55, z);
    const geo = new THREE.PlaneGeometry(w, h, 10, 8), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) / w) * Math.PI * 6) * 0.055 * (0.5 - p.getY(k) / h));
    geo.computeVertexNormals();
    mesh(geo, cloak, g, 0, -h / 2, 0).rotation.z = rz;
    flaps.push({ g, i });
  });

  // kepala: tudung, topeng bevel, mata, tanduk
  const head = group(body, 0, 2.55, 0.08);
  box(head, robe, 0.86, 0.9, 0.62, 0, 0.36, -0.14, 0.24);
  const arc = new THREE.TorusGeometry(0.45, 0.11, 10, 32, Math.PI * 1.25);
  const hood = mesh(arc, robe, head, 0, 0.38, 0.17);
  hood.rotation.z = -Math.PI * 0.125;
  const sh = new THREE.Shape();
  [[0, 0.42], [0.26, 0.38], [0.34, 0.16], [0.29, -0.14], [0.13, -0.36], [0, -0.43], [-0.13, -0.36], [-0.29, -0.14], [-0.34, 0.16], [-0.26, 0.38]].forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](...p));
  const mg = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 4 });
  const uv = mg.attributes.uv, mp = mg.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, mp.getX(i) / 0.76 + 0.5, mp.getY(i) / 0.92 + 0.5);
  mesh(mg, maskM, head, 0, 0.36, 0.14);
  for (const s of [-1, 1]) {
    const socket = box(head, armor, 0.27, 0.12, 0.05, s * 0.155, 0.43, 0.335, 0.02);
    socket.rotation.z = s * 0.24;
    const e = box(head, eyeM, 0.19, 0.045, 0.03, s * 0.15, 0.428, 0.368, 0.012);
    e.rotation.z = s * 0.24; e.castShadow = false;
    const brow = box(head, bronze, 0.31, 0.065, 0.09, s * 0.16, 0.52, 0.35, 0.02);
    brow.rotation.z = s * 0.3;
    lock(head, bronze, [[0, 0, 0], [s * 0.26, 0.12, 0], [s * 0.38, 0.38, 0.02], [s * 0.34, 0.66, 0.06]], 0.2, 0.2, s * 0.3, 0.66, 0.05);
    for (let k = 0; k < 4; k++) box(head, armor, 0.025, 0.17, 0.03, s * (0.035 + k * 0.05), 0.08 + k * 0.018, 0.34 - k * 0.012, 0.006);
  }
  box(head, bronze, 0.07, 0.46, 0.08, 0, 0.55, 0.34, 0.025);
  const glowLight = new THREE.PointLight(0xff5a14, 0.7, 2.2, 2);
  glowLight.position.set(0, 0.38, 0.62);
  head.add(glowLight);

  return (t, p) => {
    const cfg = p && typeof p === 'object' ? p : {};
    const progress = typeof p === 'number' ? p : 0;
    const gait = cfg.action === 'walk' || cfg.action === 'run' ? Math.sin(t * (cfg.action === 'run' ? 11 : 6)) : 0;
    const strike = actionPose(cfg.action, cfg.frame ?? 0);
    root.visible = cfg.visible ?? true;
    root.position.set(...(cfg.pos ?? [0.82, 0, -2.05]));
    root.position.x += strike.travel + (strike.micro ?? 0);
    root.scale.setScalar((cfg.scale ?? 1.2) * root.userData.baseScale);
    root.rotation.y = (cfg.yaw ?? -0.2) + Math.sin(t * 0.45) * 0.012;
    body.position.y = Math.sin(t * 2.4 + 1) * 0.022;
    body.rotation.set(strike.pitch, strike.yaw, strike.roll);
    head.rotation.set(0.1 + progress * 0.07 - strike.pitch * 0.4, -0.05 - strike.yaw * 0.3, Math.sin(t * 1.3) * 0.025 - strike.roll * 0.3);
    eyeM.emissiveIntensity = 3.2 + progress * 0.5 + Math.sin(t * 4.5) * 0.1;
    arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.08 + Math.sin(t * 2.4) * 0.02 - gait * 0.16) + strike.arms * (i ? 1 : -1); });
    flaps.forEach(({ g, i }) => { g.rotation.x = (i < 3 ? 0.05 : -0.04) + Math.sin(t * 2.8 + i) * 0.035; });
  };
}

export function buildTownActor(scene, seed = 301, role = 'npc') {
  const isKael = role === 'kael';
  const jacket = rim(mat(T.fabric(T.fnv1a(`${seed}:clothes`), isKael ? '#58645a' : '#9a5945')), 0xffc88a, 0.48, 2.8);
  const trousers = mat(T.fabric(T.fnv1a(`${seed}:trousers`), isKael ? '#51413d' : '#4a3c55'));
  const skin = mat(T.skin(), {roughness: 0.65, emissive: 0x32170e});
  const hair = mat(T.hair(T.fnv1a(`${seed}:hair`)), {roughness: 0.5, metalness: 0.04});
  const boot = mat(T.leather(T.fnv1a(`${seed}:boots`), '#493127'), {roughness: 0.55});
  const gold = mat(T.metal(T.fnv1a(`${seed}:trim`), 38, 58, 60), {metalness: 0.68, roughness: 0.34});
  const root = group(scene);
  const legs = [];
  const arms = [];
  const faceTextures = {
    neutral: T.face('neutral'),
    smirk: T.face('smirk'),
    angry: T.face('angry'),
    shock: T.face('shock'),
    closed: T.face('closed'),
    happy: T.face('happy'),
  };
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTextures.neutral.map,
    transparent: true,
    roughness: 0.6,
    emissiveMap: faceTextures.neutral.emissive,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  let activeFace = 'neutral';

  for (const side of [-1, 1]) {
    const leg = group(root, side * 0.16, 0.82, 0);
    box(leg, trousers, 0.34, 0.72, 0.39, 0, -0.2, 0, 0.07);
    box(leg, boot, 0.4, 0.2, 0.53, 0, -0.64, 0.06, 0.06);
    legs.push(leg);

    const arm = group(root, side * 0.54, 1.52, 0);
    box(arm, jacket, 0.38, 0.72, 0.4, 0, -0.29, 0, 0.07);
    box(arm, skin, 0.3, 0.23, 0.32, 0, -0.73, 0.02, 0.05);
    arms.push(arm);
  }
  box(root, jacket, 0.92, 0.88, 0.5, 0, 1.42, 0, 0.1);
  box(root, gold, 0.96, 0.1, 0.55, 0, 1.04, 0.01, 0.025);
  mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 12), skin, root, 0, 1.95, 0);
  const head = group(root, 0, 1.98, 0);
  box(head, skin, 0.64, 0.58, 0.57, 0, 0.31, 0, 0.11);
  mesh(new THREE.PlaneGeometry(0.56, 0.52), faceMaterial, head, 0, 0.3, 0.288, false);
  box(head, hair, 0.68, 0.19, 0.61, 0, 0.6, -0.02, 0.08);
  box(head, hair, 0.68, 0.5, 0.17, 0, 0.38, -0.25, 0.08);
  if (isKael) {
    box(head, hair, 0.42, 0.28, 0.28, 0, 0.03, 0.22, 0.08);
    for (const side of [-1, 1]) box(head, hair, 0.11, 0.24, 0.2, side * 0.28, 0.24, 0.12, 0.05);
  }

  const broom = isKael ? group(root, 0.58, 0.9, 0.12) : null;
  if (broom) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 8), boot);
    handle.position.set(0, -0.06, 0);
    handle.rotation.z = -0.36;
    broom.add(handle);
    box(broom, jacket, 0.3, 0.34, 0.22, -0.28, -0.82, 0, 0.04);
  }

  return (t, cfg = {}) => {
    const gait = cfg.action === 'walk' || cfg.action === 'run' || cfg.action === 'sweep'
      ? Math.sin(t * (cfg.action === 'run' ? 11 : 6))
      : 0;
    root.visible = cfg.visible ?? true;
    root.position.set(...(cfg.pos ?? [0, 0, 0]));
    root.rotation.y = (cfg.yaw ?? 0) + Math.sin(t * 0.35 + seed) * 0.012;
    root.scale.setScalar(cfg.scale ?? (isKael ? 0.98 : 0.92));
    legs.forEach((leg, index) => {
      leg.rotation.x = gait * (index ? -0.48 : 0.48);
    });
    arms.forEach((arm, index) => {
      arm.rotation.z = (index ? 1 : -1) * (0.12 - gait * 0.22);
    });
    const faceKey = ({determined: 'angry', blink: 'closed'})[cfg.face] ?? cfg.face ?? 'neutral';
    if (faceKey !== activeFace) {
      const expression = faceTextures[faceKey] ?? faceTextures.neutral;
      faceMaterial.map = expression.map;
      faceMaterial.emissiveMap = expression.emissive;
      faceMaterial.needsUpdate = true;
      activeFace = faceKey;
    }
    if (broom) broom.rotation.z = -0.36 + Math.sin(t * 4) * 0.12;
  };
}

const ACTIONS = new Set(['windup', 'strike', 'dash', 'guard', 'dodge', 'recoil', 'slam']);

function actionPose(action, frame) {
  if (!ACTIONS.has(action)) return {pitch: 0, yaw: 0, roll: 0, arms: 0, travel: 0};
  const f = Math.max(0, frame);
  if (action === 'windup') {
    const amount = Math.pow(Math.min(f / 6, 1), 3);
    return {pitch: -0.13 * amount, yaw: -0.18 * amount, roll: 0.1 * amount, arms: -0.4 * amount, travel: 0};
  }
  if (action === 'guard') return {pitch: 0.04, yaw: 0, roll: 0, arms: 0.72, travel: 0};
  if (action === 'dodge') return {pitch: 0.18, yaw: 0, roll: 0.22, arms: -0.25, travel: Math.sin(Math.min(f / 8, 1) * Math.PI) * 0.32};
  if (action === 'dash') return {pitch: -0.22 + Math.min(f / 8, 1) * 0.2, yaw: 0, roll: 0, arms: 0.32, travel: Math.sin(Math.min(f / 8, 1) * Math.PI) * 0.45};
  if (action === 'recoil') {
    const amount = f < 13 ? 0 : Math.max(0, 1 - (f - 13) / 8);
    return {pitch: 0.2 * amount, yaw: 0.1 * amount, roll: -0.14 * amount, arms: -0.45 * amount, travel: 0, micro: f >= 9 && f < 13 ? 0.015 * Math.sin((f - 9) * Math.PI / 2) : 0};
  }
  if (f < 6) {
    const amount = Math.pow(f / 6, 3);
    return {pitch: -0.13 * amount, yaw: -0.18 * amount, roll: 0.1 * amount, arms: -0.4 * amount, travel: 0};
  }
  if (f < 9) {
    const amount = 1 - Math.pow(2, -10 * (f - 6) / 3);
    return {pitch: 0.16 * amount, yaw: 0.28 * amount, roll: -0.12 * amount, arms: 1.05 * amount, travel: 0.12 * amount};
  }
  if (f < 13) return {pitch: 0.16, yaw: 0.28, roll: -0.12, arms: 1.05, travel: 0.12, micro: 0.015 * Math.sin((f - 9) * Math.PI / 2)};
  const amount = Math.max(0, 1 - (f - 13) / 8);
  return {pitch: 0.16 * amount, yaw: 0.28 * amount, roll: -0.12 * amount, arms: 1.05 * amount, travel: 0.12 * amount};
}

export function buildHeroNpcActor(scene, seed = 301, role = 'villager') {
  const styles = {
    baker: {cloth: '#775044', apron: '#e2b887', accent: '#a53d35', hair: ['#3d201c', '#7d4030', '#66362b', '#28130f', '#f6b46e'], iris: ['#633019', '#c96b31', '#ffd080']},
    kael: {cloth: '#485b59', apron: '#9b7552', accent: '#d2a65d', hair: ['#534b45', '#c1a98b', '#95816d', '#383631', '#fff0cf'], iris: ['#315d57', '#5b9b8c', '#c6f2cb']},
    merchant: {cloth: '#3c526d', apron: '#d5b866', accent: '#b24b5c', hair: ['#30223c', '#714c81', '#573866', '#24172e', '#e1a8fa'], iris: ['#452b74', '#8c59c5', '#f0bbff']},
    villager: {cloth: '#65513e', apron: '#bd7050', accent: '#daab62', hair: ['#312a25', '#775b43', '#594332', '#211c19', '#dbb689'], iris: ['#245c55', '#4b9d8e', '#d4e98b']},
  };
  const style = styles[role] ?? styles.villager;
  const isKael = role === 'kael';
  const isBaker = role === 'baker';
  const cloth = rim(mat(T.fabric(T.fnv1a(`${seed}:cloth`), style.cloth, {jacket: true}), {roughness: 0.85}), 0xc3a07d, 0.28, 2.8);
  const apron = mat(T.fabric(T.fnv1a(`${seed}:apron`), style.apron, {trim: true}), {roughness: 0.85});
  const trousers = mat(T.fabric(T.fnv1a(`${seed}:trousers`), isKael ? '#51413d' : '#403744'));
  const skin = mat(T.skin(), {roughness: 0.65, emissive: 0x32170e});
  const hair = mat(T.hair(T.fnv1a(`${seed}:hair`), style.hair), {roughness: 0.5, metalness: 0.04});
  const boot = mat(T.leather(T.fnv1a(`${seed}:boots`), '#493127'), {roughness: 0.58});
  const chefHat = mat(T.fabric(T.fnv1a(`${seed}:chef-hat`), '#f2dfc1', {trim: true}), {roughness: 0.84});
  const trim = mat(T.metal(T.fnv1a(`${seed}:trim`), 38, 58, 60), {metalness: 0.68, roughness: 0.34});
  const sash = mat(T.fabric(T.fnv1a(`${seed}:sash`), style.accent, {trim: true}), {roughness: 0.82});
  const wood = mat(T.wood(T.fnv1a(`${seed}:wood`), 25, 42, 36), {roughness: 0.7});
  const root = group(scene);
  const legs = [];
  const arms = [];
  const forearms = [];
  const locks = [];
  const faceTextures = Object.fromEntries(['neutral', 'smirk', 'angry', 'shock', 'closed', 'happy'].map((key) => [key, T.face(key, style.iris)]));
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTextures.neutral.map, transparent: true, roughness: 0.6,
    emissiveMap: faceTextures.neutral.emissive, emissive: 0xffffff, emissiveIntensity: 0.15,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  let activeFace = 'neutral';

  for (const side of [-1, 1]) {
    const leg = group(root, side * 0.17, 0.83, side * -0.025);
    leg.rotation.z = side * 0.035;
    box(leg, trousers, 0.34, 0.69, 0.36, 0, -0.2, 0, 0.075);
    box(leg, boot, 0.37, 0.24, 0.5, 0, -0.62, 0.08, 0.065);
    box(leg, trim, 0.39, 0.052, 0.51, 0, -0.52, 0.08, 0.018);
    box(leg, boot, 0.38, 0.13, 0.54, 0, -0.74, 0.1, 0.045);
    legs.push(leg);

    const arm = group(root, side * 0.4, 1.57, 0);
    arm.rotation.z = side * 0.12;
    box(arm, cloth, 0.31, 0.37, 0.34, side * 0.035, -0.15, 0, 0.07);
    const forearm = group(arm, side * 0.04, -0.32, 0.015);
    forearm.rotation.z = -side * (isBaker ? 0.3 : 0.18);
    forearm.rotation.x = isBaker ? -0.7 : 0;
    box(forearm, cloth, 0.29, 0.34, 0.32, 0, -0.12, 0, 0.065);
    box(forearm, trim, 0.31, 0.065, 0.34, 0, -0.27, 0, 0.02);
    box(forearm, skin, 0.23, 0.2, 0.25, 0, -0.4, 0.035, 0.05);
    arms.push(arm);
    forearms.push(forearm);
  }
  box(root, cloth, 0.79, 0.76, 0.46, 0, 1.34, 0, 0.11);
  box(root, apron, 0.56, 0.57, 0.055, 0, 1.35, 0.25, 0.045);
  box(root, sash, 0.84, 0.12, 0.51, 0, 1.02, 0, 0.04);
  box(root, trim, 0.16, 0.13, 0.04, 0, 1.02, 0.275, 0.018);
  for (const side of [-1, 1]) {
    const lapel = box(root, apron, 0.18, 0.28, 0.075, side * 0.18, 1.45, 0.25, 0.03);
    lapel.rotation.z = -side * 0.2;
    box(root, trim, 0.28, 0.035, 0.08, side * 0.28, 1.19, 0.245, 0.012);
  }
  for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(0.035, 10, 8), trim, root, -0.09 + i * 0.09, 1.42 - i * 0.14, 0.292, false);

  mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.17, 12), skin, root, 0, 1.77, 0);
  const head = group(root, 0, 1.8, 0);
  box(head, skin, 0.66, 0.66, 0.59, 0, 0.31, 0, 0.12);
  mesh(new THREE.PlaneGeometry(0.59, 0.56), faceMaterial, head, 0, 0.31, 0.301, false);
  box(head, hair, 0.7, 0.16, 0.59, 0, 0.66, isBaker ? -0.16 : -0.035, 0.07);
  box(head, hair, 0.69, 0.48, 0.19, 0, 0.42, -0.235, 0.08);
  for (const side of [-1, 1]) box(head, hair, 0.12, 0.34, 0.35, side * 0.315, 0.38, -0.08, 0.05);
  const addLock = (points, width, thick, x, y, z, phase) => {
    const strand = group(head, x, y, z);
    lock(strand, hair, points, width, thick);
    locks.push({strand, phase});
  };
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5, sweep = isKael ? 0.11 : role === 'merchant' ? -0.09 : 0.04;
    addLock([[0, 0, -0.11], [u * 0.07, 0.02, 0.02], [sweep + u * 0.09, -0.12, 0.12], [sweep + u * 0.14, -0.21 - (i % 3) * 0.02, 0.09]], 0.17, 0.095, u * 0.52, 0.62, 0.24, i * 0.73);
  }
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, u = (i % 4) / 3;
    addLock([[0, 0, 0], [side * 0.06, -0.12, -0.04], [side * 0.1, -0.28, -0.02], [side * 0.08, -0.4 - u * 0.04, 0.03]], 0.14, 0.075, side * (0.26 + u * 0.025), 0.56, -0.03, (i + 12) * 0.73);
  }
  for (let i = 0; i < 4; i++) {
    const u = i / 3 - 0.5;
    addLock([[0, 0, -0.12], [u * 0.08, 0.11, -0.02], [u * 0.13, 0.12, 0.08], [u * 0.17 + 0.04, -0.015, 0.16]], 0.14, 0.08, u * 0.39, 0.68, 0.03, (i + 20) * 0.73);
  }

  if (isBaker) {
    const hat = group(head, 0, 0.74, 0);
    box(hat, chefHat, 0.42, 0.19, 0.39, 0, 0.02, 0, 0.055);
    for (const x of [-0.14, 0, 0.14]) mesh(new THREE.SphereGeometry(0.105, 10, 8), chefHat, hat, x, 0.105, 0, false);
    box(hat, trim, 0.43, 0.05, 0.4, 0, -0.08, 0, 0.018);
  } else if (isKael) {
    box(head, sash, 0.68, 0.1, 0.39, 0, 0.57, 0.04, 0.03);
    lock(head, sash, [[0, 0, 0], [0.04, -0.07, -0.015], [0.08, -0.14, -0.04]], 0.12, 0.05, 0.31, 0.55, 0.08);
  } else {
    const kerchief = box(head, apron, 0.72, 0.1, 0.52, 0, 0.62, -0.02, 0.045);
    kerchief.rotation.z = role === 'merchant' ? -0.08 : 0.04;
    for (const side of [-1, 1]) lock(head, sash, [[0, 0, 0], [side * 0.08, -0.1, 0.02], [side * 0.12, -0.24, 0.03]], 0.1, 0.05, side * 0.28, 0.6, -0.12);
  }

  const prop = group(root);
  if (isBaker) {
    const tray = group(prop, 0, 0.96, 0.28);
    box(tray, wood, 0.62, 0.08, 0.42, 0, 0, 0, 0.035);
    box(tray, trim, 0.64, 0.045, 0.04, 0, 0.055, 0.19, 0.015);
    box(tray, wood, 0.085, 0.17, 0.09, -0.045, -0.12, -0.04, 0.025);
    for (let i = 0; i < 3; i++) {
      const loaf = mesh(new THREE.SphereGeometry(0.105, 12, 8), mat(T.fabric(T.fnv1a(`${seed}:bread-${i}`), '#d89952')), tray, -0.16 + i * 0.16, 0.1, 0, false);
      loaf.scale.set(1.25, 0.72, 0.82);
    }
  } else if (role === 'merchant' || role === 'villager') {
    const basket = group(prop, 0.57, 0.67, 0.1);
    const weave = mat(T.wood(T.fnv1a(`${seed}:basket`), 28, 48, 48));
    mesh(new THREE.CylinderGeometry(0.23, 0.17, 0.35, 12, 1, true), weave, basket, 0, 0.08, 0);
    const rimMesh = mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 20), trim, basket, 0, 0.26, 0);
    rimMesh.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(T.fabric(T.fnv1a(`${seed}:fruit-${i}`), ['#cc5342', '#e5ad49', '#6d9c56'][i % 3])), basket, Math.cos(i * Math.PI / 4) * 0.11, 0.34 + (i % 2) * 0.03, Math.sin(i * Math.PI / 4) * 0.11, false);
  } else {
    const lantern = group(prop, 0.5, 0.68, 0.1);
    box(lantern, mat(T.windowPane(seed, true), {emissive: 0xffa040, emissiveIntensity: 0.35}), 0.2, 0.25, 0.18, 0, 0, 0, 0.035);
    for (const x of [-0.12, 0.12]) box(lantern, trim, 0.025, 0.29, 0.2, x, 0, 0, 0.008);
  }

  return (t, cfg = {}) => {
    const gait = cfg.action === 'walk' || cfg.action === 'run' || cfg.action === 'sweep'
      ? Math.sin(t * (cfg.action === 'run' ? 11 : 6))
      : 0;
    const pose = actionPose(cfg.action, cfg.frame ?? 0);
    root.visible = cfg.visible ?? true;
    root.position.set(...(cfg.pos ?? [0, 0, 0]));
    root.position.x += pose.travel + (pose.micro ?? 0);
    root.rotation.y = (cfg.yaw ?? 0) + Math.sin(t * 0.35 + seed) * 0.012 + pose.yaw;
    root.scale.setScalar(cfg.scale ?? (isKael ? 0.98 : 0.94));
    legs.forEach((leg, index) => { leg.rotation.x = gait * (index ? -0.42 : 0.42); });
    arms.forEach((arm, index) => {
      const side = index ? 1 : -1;
      arm.rotation.z = isBaker ? -side * 0.18 : side * (0.12 - gait * 0.2) + pose.arms * side;
      arm.rotation.x = isBaker ? 0 : pose.pitch * 0.28;
      if (isBaker) forearms[index].rotation.z = -side * 0.3;
    });
    head.rotation.set(-pose.pitch * 0.45, -pose.yaw * 0.4, -pose.roll * 0.35);
    head.position.y = 1.8 + Math.sin(t * 3.6) * 0.006;
    const faceKey = ({determined: 'angry', blink: 'closed'})[cfg.face] ?? cfg.face ?? 'neutral';
    if (faceKey !== activeFace) {
      const expression = faceTextures[faceKey] ?? faceTextures.neutral;
      faceMaterial.map = expression.map;
      faceMaterial.emissiveMap = expression.emissive;
      faceMaterial.needsUpdate = true;
      activeFace = faceKey;
    }
    locks.forEach(({strand, phase}) => {
      strand.rotation.z = Math.sin(t * 4.2 + phase) * 0.035;
      strand.rotation.x = Math.sin(t * 3.1 + phase * 1.7) * 0.022;
    });
  };
}
