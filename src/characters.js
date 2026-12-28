// Vexa (karakter utama) dan Warden (antagonis)
import * as THREE from 'three';
import * as T from './textures.js';
import { mat, rim, mesh, box, group, lock } from './kit.js';

export function buildVexa(scene, seed = 101) {
  const RIM = 0xffa45c;
  const R = (m, s = 0.9) => rim(m, RIM, s, 2.4, 0);
  const jacket = R(mat(T.fabric(T.fnv1a(`${seed}:jacket`), '#29213f', { jacket: true })));
  const coat = R(mat(T.fabric(T.fnv1a(`${seed}:coat`), '#241c3a', { trim: true }), { side: THREE.DoubleSide }));
  const sleeve = R(mat(T.fabric(T.fnv1a(`${seed}:sleeve`), '#2c2346', { trim: true })));
  const pants = R(mat(T.fabric(T.fnv1a(`${seed}:pants`), '#2a2733')));
  const boot = R(mat(T.leather(T.fnv1a(`${seed}:boots`), '#3b2018'), { roughness: 0.55 }));
  const belt = R(mat(T.leather(T.fnv1a(`${seed}:belt`), '#5a331d'), { roughness: 0.5 }));
  const gold = R(mat(T.metal(T.fnv1a(`${seed}:gold`), 40, 75, 52), { metalness: 0.75, roughness: 0.3 }));
  const sk = rim(mat(T.skin(), { roughness: 0.65, emissive: 0x3a150e }), 0xff9a70, 0.45, 3);
  const hm = rim(mat(T.hair(T.fnv1a(`${seed}:hair`)), { roughness: 0.5, metalness: 0.05 }), 0xd58cff, 1.1, 2.2);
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
    for (let f = 0; f < 3; f++) box(fore, sk, 0.045, 0.07, 0.06, -0.05 + f * 0.05, -0.39, 0.04, 0.018);
    a.rotation.z = s * 0.13;
    arms.push(a);
  }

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
  const bangs = [[-0.29, -0.06, 0.34], [-0.21, -0.02, 0.2], [-0.12, 0.05, 0.19], [-0.04, 0.09, 0.27], [0.05, 0.1, 0.18], [0.14, 0.1, 0.17], [0.22, 0.08, 0.2], [0.29, 0.05, 0.33]];
  bangs.forEach(([x, dx, len], i) => add([[0, 0, -0.07], [dx * 0.4, -0.03, 0.05], [dx * 0.9, -len * 0.62, 0.075], [dx * 1.35, -len, 0.05]], 0.15, 0.055, x, 0.6 + (i % 2) * 0.012, 0.26, 0.035));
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
    root.visible = cfg.visible ?? true;
    root.position.set(...(cfg.pos ?? [-0.12, 0, 0]));
    root.scale.setScalar(cfg.scale ?? 1);
    root.rotation.y = (cfg.yaw ?? 0.12) + Math.sin(t * 0.5) * 0.015;
    body.position.y = breath * 0.009;
    head.rotation.set(0.045 + breath * 0.008, -0.1 + Math.sin(t * 0.35) * 0.05, -0.055 + Math.sin(t * 1.7) * 0.012);
    head.position.y = 1.5 + breath * 0.004;
    const faceKey = ({determined: 'angry', blink: 'closed'})[cfg.face] ?? cfg.face ?? 'neutral';
    if (faceKey !== activeFace) {
      const selectedFace = expressions[faceKey] ?? expressions.neutral;
      faceM.map = selectedFace.map;
      faceM.emissiveMap = selectedFace.emissive;
      faceM.needsUpdate = true;
      activeFace = faceKey;
    }
    arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.13 + breath * 0.018 - gait * 0.24); });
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
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x2d0b08, emissive: 0xff4a0a, emissiveIntensity: 5 });

  const root = group(scene, 0.82, 0, -2.05);
  root.userData.baseScale = 1.2;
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

  const tabard = R(mat(T.tattered(T.fnv1a(`${seed}:tabard`), '#8f2831'), { alphaTest: 0.5, side: THREE.DoubleSide }), 0.7);
  mesh(new THREE.PlaneGeometry(0.52, 1.35), tabard, body, 0, 0.95, 0.4);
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
  const glowLight = new THREE.PointLight(0xff5a14, 1.4, 2.2, 2);
  glowLight.position.set(0, 0.38, 0.62);
  head.add(glowLight);

  return (t, p) => {
    const cfg = p && typeof p === 'object' ? p : {};
    const progress = typeof p === 'number' ? p : 0;
    const gait = cfg.action === 'walk' || cfg.action === 'run' ? Math.sin(t * (cfg.action === 'run' ? 11 : 6)) : 0;
    root.visible = cfg.visible ?? true;
    root.position.set(...(cfg.pos ?? [0.82, 0, -2.05]));
    root.scale.setScalar((cfg.scale ?? 1) * root.userData.baseScale);
    root.rotation.y = (cfg.yaw ?? -0.2) + Math.sin(t * 0.45) * 0.012;
    body.position.y = Math.sin(t * 2.4 + 1) * 0.022;
    head.rotation.set(0.1 + progress * 0.07, -0.05, Math.sin(t * 1.3) * 0.025);
    eyeM.emissiveIntensity = 4.2 + progress * 1.2 + Math.sin(t * 4.5) * 0.18;
    arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.08 + Math.sin(t * 2.4) * 0.02 - gait * 0.16); });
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
