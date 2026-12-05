import * as THREE from "three";
import { makeChain, type Chain, type Rig } from "./rig";
import { blobShadow, boxG, capsuleG, coneG, cylG, lambert, basic, makeGlowSprite, mesh, rng, sphereG, torusG } from "./util";

function add<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function scaled<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.scale.set(x, y, z);
  return o;
}

// =====================================================================
//  HUMANS: main protagonist, NPC civilians, police officers
// =====================================================================
export interface HumanOpts {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
  shoes: number;
  scale?: number;
  segs: 1 | 2;
  cap?: boolean;
  officer?: boolean;
  coat?: number;
  backpack?: boolean;
  seed?: number;
}

export function buildHuman(o: HumanOpts): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const sc = o.scale ?? 1;
  root.scale.setScalar(sc);
  root.add(blobShadow(0.6));

  const shirt = lambert(o.shirt);
  const skin = lambert(o.skin);
  const pants = lambert(o.pants);
  const sleeve = o.coat ? lambert(o.coat) : shirt;

  add(body, mesh(boxG(0.36, 0.2, 0.21), pants), 0, 0.95, 0);
  add(body, mesh(boxG(0.42, 0.58, 0.23), shirt), 0, 1.2, 0);
  if (o.coat) add(body, mesh(boxG(0.46, 0.95, 0.27), lambert(o.coat)), 0, 1.0, 0);
  if (o.officer) {
    add(body, mesh(boxG(0.44, 0.4, 0.26), lambert(0x1d2733)), 0, 1.28, 0);
    add(body, mesh(boxG(0.45, 0.06, 0.25), lambert(0x0a0a0a)), 0, 1.0, 0);
    add(body, mesh(boxG(0.07, 0.07, 0.02), basic(0xffd23f)), 0.1, 1.38, 0.14);
  }
  if (o.backpack) add(body, mesh(boxG(0.3, 0.38, 0.14), lambert(0x2b3440)), 0, 1.25, -0.18);
  add(body, mesh(cylG(0.045, 0.05, 0.08), skin), 0, 1.52, 0);

  // head
  const head = add(body, new THREE.Group(), 0, 1.54, 0);
  add(head, scaled(mesh(sphereG(0.125), skin), 0.95, 1.1, 1), 0, 0.14, 0);
  add(head, scaled(mesh(sphereG(0.13), lambert(o.hair)), 1, 0.72, 1.05), 0, 0.2, -0.015);
  add(head, mesh(sphereG(0.014, 6, 5), basic(0x111111)), 0.045, 0.16, 0.115);
  add(head, mesh(sphereG(0.014, 6, 5), basic(0x111111)), -0.045, 0.16, 0.115);
  if (o.cap) {
    add(head, mesh(cylG(0.135, 0.14, 0.08), lambert(0x16202e)), 0, 0.29, 0);
    add(head, mesh(boxG(0.22, 0.02, 0.12), lambert(0x0a0f18)), 0, 0.26, 0.12);
    add(head, mesh(boxG(0.04, 0.04, 0.01), basic(0xffd23f)), 0, 0.3, 0.14);
  }

  // arms
  const mkArm = (side: number) => {
    const arm = add(body, new THREE.Group(), 0.265 * side, 1.5, 0);
    let fore: THREE.Group | undefined;
    if (o.segs === 2) {
      add(arm, mesh(boxG(0.1, 0.3, 0.1), sleeve), 0, -0.15, 0);
      fore = add(arm, new THREE.Group(), 0, -0.3, 0);
      add(fore, mesh(boxG(0.09, 0.28, 0.09), o.coat ? sleeve : skin), 0, -0.14, 0);
      add(fore, mesh(sphereG(0.05, 8, 6), skin), 0, -0.3, 0);
    } else {
      add(arm, mesh(boxG(0.1, 0.56, 0.1), sleeve), 0, -0.28, 0);
      add(arm, mesh(sphereG(0.05, 8, 6), skin), 0, -0.58, 0);
    }
    return { arm, fore };
  };
  const aL = mkArm(1);
  const aR = mkArm(-1);

  // legs
  const mkLeg = (side: number) => {
    const leg = add(body, new THREE.Group(), 0.1 * side, 0.92, 0);
    let shin: THREE.Group | undefined;
    if (o.segs === 2) {
      add(leg, mesh(boxG(0.14, 0.46, 0.15), pants), 0, -0.23, 0);
      shin = add(leg, new THREE.Group(), 0, -0.46, 0);
      add(shin, mesh(boxG(0.12, 0.44, 0.13), pants), 0, -0.22, 0);
      add(shin, mesh(boxG(0.12, 0.07, 0.25), lambert(o.shoes)), 0, -0.43, 0.05);
    } else {
      add(leg, mesh(boxG(0.14, 0.86, 0.14), pants), 0, -0.43, 0);
      add(leg, mesh(boxG(0.12, 0.07, 0.25), lambert(o.shoes)), 0, -0.87, 0.05);
    }
    return { leg, shin };
  };
  const lL = mkLeg(1);
  const lR = mkLeg(-1);

  if (o.officer) {
    const gun = new THREE.Group();
    gun.add(mesh(boxG(0.05, 0.09, 0.2), lambert(0x0c0c0c), 0, 0, 0.08));
    gun.add(mesh(boxG(0.03, 0.03, 0.03), basic(0xff3030), 0, 0.05, 0.19));
    const holder = aR.fore ?? aR.arm;
    add(holder, gun, 0, o.segs === 2 ? -0.3 : -0.58, 0.02);
  }

  return {
    kind: "human",
    root,
    body,
    head,
    armL: aL.arm,
    armR: aR.arm,
    foreL: aL.fore,
    foreR: aR.fore,
    legL: lL.leg,
    legR: lR.leg,
    shinL: lL.shin,
    shinR: lR.shin,
    chains: [],
    bodyMats: [],
    glowMats: [],
    spread: 0.07,
    seed: o.seed ?? Math.random() * 6,
    scale: sc,
  };
}

export function buildPlayerHuman(): Rig {
  return buildHuman({ skin: 0xc68a63, hair: 0x1a1210, shirt: 0x2f3b52, pants: 0x1f2430, shoes: 0xe8e8e8, coat: 0x3a2f2a, backpack: true, segs: 2, scale: 1 });
}

export function buildVenom1Human(): Rig {
  return buildHuman({ skin: 0xd9a47e, hair: 0x3a2a1a, shirt: 0x6b6f78, pants: 0x242427, shoes: 0x111111, coat: 0x1b1d22, segs: 2, scale: 1.04 });
}

const SKINS_NPC = [0xf1c8a5, 0xd9a47e, 0xc68a63, 0x9a6a48, 0x6e4a33, 0xffdbb8];
const HAIRS = [0x0d0b0a, 0x2b1b12, 0x4a3320, 0x8a6a3b, 0xc9b27a, 0x5a1f1f, 0x777777];
const SHIRTS = [0xd94f4f, 0x3f7fd9, 0x3fb36b, 0xe0b73a, 0x9a5fd0, 0xe87a3c, 0xd0d4dc, 0x2ec4b6, 0xe05a97];
const PANTS = [0x23262e, 0x37506e, 0x4a3b2c, 0x2b2b2b, 0x5a5f68, 0x1e3a2c];

export function buildNPC(seed: number): Rig {
  const r = rng(seed * 977 + 13);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  return buildHuman({
    skin: pick(SKINS_NPC),
    hair: pick(HAIRS),
    shirt: pick(SHIRTS),
    pants: pick(PANTS),
    shoes: pick([0x111111, 0xffffff, 0x553322]),
    segs: 1,
    scale: 0.92 + r() * 0.2,
    seed: r() * 6,
  });
}

export function buildOfficer(seed: number): Rig {
  return buildHuman({ skin: SKINS_NPC[seed % SKINS_NPC.length], hair: 0x1b1410, shirt: 0x24456e, pants: 0x151b26, shoes: 0x0a0a0a, officer: true, cap: true, segs: 1, scale: 1.02, seed });
}

// =====================================================================
//  VENOM (hero) + VENOM 1 (rival)
// =====================================================================
export interface VenomLook {
  body: number;
  accent: number;
  eye: number;
  glow: number;
  scale: number;
  tendrils: number;
  emblem: boolean;
  armor: boolean;
  horns: boolean;
  spikes: boolean;
  build: number;
  jaw?: number;
}

export const VENOM1_LOOK: VenomLook = {
  body: 0x0a1428,
  accent: 0x22d3ee,
  eye: 0xffb020,
  glow: 0x22d3ee,
  scale: 1.22,
  tendrils: 6,
  emblem: true,
  armor: false,
  horns: false,
  spikes: true,
  build: 1.2,
  jaw: 1.25,
};

export function buildVenom(look: VenomLook, seed = 1): Rig {
  const b = look.build;
  const r = rng(seed * 31 + 7);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(look.scale);
  root.add(blobShadow(1.0));

  const bodyMat = new THREE.MeshStandardMaterial({ color: look.body, roughness: 0.3, metalness: 0.25, emissive: look.glow, emissiveIntensity: 0.1 });
  const bodyMats = [bodyMat];
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x2a303c, metalness: 0.75, roughness: 0.35 });
  const accentMat = new THREE.MeshBasicMaterial({ color: look.accent });
  const eyeMat = new THREE.MeshBasicMaterial({ color: look.eye });
  const glowMats = [accentMat, eyeMat];
  const toothMat = lambert(0xf2f2f2);
  const clawMat = lambert(0xe9e9ee);

  // torso
  add(body, scaled(mesh(sphereG(0.32, 14, 10), bodyMat), 1.15 * b, 0.75, 0.85), 0, 1.12, 0);
  add(body, scaled(mesh(sphereG(0.34, 14, 10), bodyMat), 1.0 * b, 1.0, 0.8), 0, 1.4, 0);
  add(body, scaled(mesh(sphereG(0.55, 18, 14), bodyMat), 1.2 * b, 0.95, 0.78), 0, 1.9, 0);
  for (const s of [-1, 1]) add(body, scaled(mesh(sphereG(0.3), bodyMat), 1.3, 0.8, 1), 0.3 * b * s, 2.2, -0.05);

  // emblem
  if (look.emblem) {
    const em = add(body, new THREE.Group(), 0, 1.98, 0.43);
    add(em, scaled(mesh(sphereG(0.07, 8, 6), accentMat), 0.8, 2.3, 0.4));
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const leg = mesh(boxG(0.3, 0.035, 0.02), accentMat);
        leg.position.set(sx * 0.16, 0.14 - k * 0.09, 0);
        leg.rotation.z = sx * (0.55 - k * 0.38);
        em.add(leg);
      }
    }
  }
  // glowing veins
  if (!look.emblem) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const v = mesh(boxG(0.025, 0.32, 0.02), accentMat);
        v.position.set(s * (0.12 + k * 0.11) * b, 1.95 - k * 0.02, 0.42 - k * 0.03);
        v.rotation.z = s * (0.25 + k * 0.25);
        body.add(v);
      }
    }
  }

  // armor plates
  if (look.armor) {
    add(body, mesh(boxG(0.82 * b, 0.5, 0.18), armorMat), 0, 1.95, 0.42);
    add(body, mesh(boxG(0.6 * b, 0.04, 0.02), accentMat), 0, 2.08, 0.52);
    add(body, mesh(boxG(0.7 * b, 0.3, 0.16), armorMat), 0, 1.45, 0.3);
    bodyMats.push(armorMat);
  }

  // head
  const head = add(body, new THREE.Group(), 0, 2.32, 0.05);
  add(head, scaled(mesh(sphereG(0.34, 18, 14), bodyMat), 1.05, 0.95, 1.08), 0, 0.3, 0);
  add(head, scaled(mesh(sphereG(0.25, 10, 8), lambert(0x1c0008)), 1, 0.55, 0.7), 0, 0.06, 0.15);
  for (const s of [-1, 1]) {
    const eye = scaled(mesh(sphereG(0.1, 10, 8), eyeMat), 1.8, 0.7, 0.4);
    eye.position.set(0.155 * s, 0.4, 0.285);
    eye.rotation.set(0, -0.35 * s, 0.5 * s);
    head.add(eye);
  }
  for (let k = 0; k < 9; k++) {
    const a = (k - 4) * 0.21;
    const t = mesh(coneG(0.024, 0.13, 6), toothMat);
    t.position.set(Math.sin(a) * 0.28, 0.1, Math.cos(a) * 0.29);
    t.rotation.x = Math.PI;
    head.add(t);
  }
  const jaw = add(head, new THREE.Group(), 0, 0.13, 0.0);
  const jawLen = look.jaw ?? 1;
  add(jaw, scaled(mesh(sphereG(0.3, 14, 8), bodyMat), 1.0, 0.5, 1.05 * jawLen), 0, -0.1, 0.04);
  for (let k = 0; k < 7; k++) {
    const a = (k - 3) * 0.24;
    const t = mesh(coneG(0.022, 0.11, 6), toothMat);
    t.position.set(Math.sin(a) * 0.25, -0.02, Math.cos(a) * 0.26 * jawLen);
    jaw.add(t);
  }
  const tg = new THREE.CylinderGeometry(0.045, 0.02, 1, 6);
  tg.rotateX(Math.PI / 2);
  tg.translate(0, 0, 0.5);
  const tongue = add(jaw, mesh(tg, lambert(0xa3122f)), 0, -0.04, 0.15);
  tongue.scale.z = 0.4;

  if (look.horns) {
    const n = look.spikes && look.tendrils >= 8 ? 5 : 2;
    for (let k = 0; k < n; k++) {
      const s = n === 2 ? (k === 0 ? -1 : 1) : (k - 2) * 0.8;
      const h = mesh(coneG(0.06, n === 2 ? 0.5 : 0.55 + (2 - Math.abs(k - 2)) * 0.15, 6), bodyMat);
      h.position.set(0.17 * s, 0.58, -0.04);
      h.rotation.set(-0.35, 0, -0.45 * s);
      head.add(h);
    }
  }

  // arms
  const mkArm = (side: number) => {
    const arm = add(body, new THREE.Group(), 0.8 * b * side, 2.08, 0);
    add(arm, mesh(sphereG(0.3, 12, 10), bodyMat), 0, 0, 0);
    add(arm, mesh(capsuleG(0.17, 0.25), bodyMat), 0, -0.27, 0);
    const fore = add(arm, new THREE.Group(), 0, -0.55, 0);
    add(fore, mesh(capsuleG(0.2, 0.3), bodyMat), 0, -0.3, 0);
    add(fore, scaled(mesh(sphereG(0.24, 10, 8), bodyMat), 1, 1.1, 1.1), 0, -0.7, 0);
    add(fore, mesh(torusG(0.2, 0.014), accentMat), 0, -0.52, 0).rotation.x = Math.PI / 2;
    for (let k = -1; k <= 1; k++) {
      const c = mesh(coneG(0.035, 0.34, 6), clawMat);
      c.position.set(k * 0.1, -0.93, 0.07);
      c.rotation.x = Math.PI - 0.35;
      fore.add(c);
    }
    if (look.armor) {
      add(fore, mesh(boxG(0.46, 0.38, 0.46), armorMat), 0, -0.3, 0);
      add(arm, mesh(boxG(0.62, 0.2, 0.62), armorMat), 0, 0.2, 0).rotation.z = 0.25 * side;
    }
    if (look.spikes && look.glow !== 0xffffff) {
      const sp = mesh(coneG(0.07, 0.4, 6), bodyMat);
      sp.position.set(0.15 * side, 0.3, -0.05);
      sp.rotation.z = -0.5 * side;
      arm.add(sp);
    }
    return { arm, fore };
  };
  const aL = mkArm(1);
  const aR = mkArm(-1);

  // legs
  const mkLeg = (side: number) => {
    const leg = add(body, new THREE.Group(), 0.3 * b * side, 1.05, 0);
    add(leg, mesh(capsuleG(0.23, 0.28), bodyMat), 0, -0.27, 0);
    const shin = add(leg, new THREE.Group(), 0, -0.52, 0);
    add(shin, mesh(capsuleG(0.17, 0.2), bodyMat), 0, -0.25, 0);
    add(shin, mesh(boxG(0.3, 0.16, 0.56), bodyMat), 0, -0.46, 0.1);
    for (let k = -1; k <= 1; k++) {
      const c = mesh(coneG(0.03, 0.2, 6), clawMat);
      c.position.set(k * 0.09, -0.44, 0.42);
      c.rotation.x = Math.PI / 2;
      shin.add(c);
    }
    if (look.armor) add(shin, mesh(boxG(0.34, 0.3, 0.3), armorMat), 0, -0.2, 0.08);
    return { leg, shin };
  };
  const lL = mkLeg(1);
  const lR = mkLeg(-1);

  // back spikes
  if (look.spikes) {
    for (let k = 0; k < 4; k++) {
      const s = mesh(coneG(0.065, 0.32 - k * 0.03, 6), bodyMat);
      s.position.set(0, 2.25 - k * 0.27, -0.42 + k * 0.03);
      s.rotation.x = -Math.PI / 2 - 0.25;
      body.add(s);
    }
  }

  // tendrils
  const chains: Chain[] = [];
  const n = look.tendrils;
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : i / (n - 1) - 0.5;
    chains.push(
      makeChain(body, bodyMat, accentMat, {
        segs: 7,
        len: 0.34,
        r0: 0.085,
        r1: 0.025,
        pos: [s * 0.95 * b, 2.0 + (i % 2) * 0.15, -0.38],
        rot: [-1.75 - Math.abs(s) * 0.3 + r() * 0.3, 0, -s * 1.7],
        phase: r() * 6,
        amp: 0.2 + r() * 0.08,
        curl: 0.11,
        speed: 1.3 + r() * 0.9,
      }),
    );
  }

  return {
    kind: "venom",
    root,
    body,
    head,
    jaw,
    tongue,
    armL: aL.arm,
    armR: aR.arm,
    foreL: aL.fore,
    foreR: aR.fore,
    legL: lL.leg,
    legR: lR.leg,
    shinL: lL.shin,
    shinR: lR.shin,
    chains,
    bodyMats,
    glowMats,
    spread: 0.3,
    seed: r() * 6,
    scale: look.scale,
  };
}

// =====================================================================
//  KNULL: seated dark god
// =====================================================================
export interface KnullModel {
  group: THREE.Group;
  head: THREE.Group;
  chains: Chain[];
  eyeMat: THREE.MeshBasicMaterial;
  eyeGlow: THREE.Sprite[];
  update(t: number, flare: number): void;
}

export function buildKnull(): KnullModel {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x06040d, roughness: 0.4, metalness: 0.35, emissive: 0x4c1d95, emissiveIntensity: 0.12 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf5e9ff });

  // legs (seated)
  for (const s of [-1, 1]) {
    const th = add(g, mesh(capsuleG(0.28, 0.65), mat), 0.42 * s, 1.5, 0.55);
    th.rotation.x = Math.PI / 2;
    add(g, mesh(capsuleG(0.22, 0.8), mat), 0.42 * s, 0.65, 1.15);
    add(g, mesh(boxG(0.38, 0.2, 0.7), mat), 0.42 * s, 0.1, 1.35);
  }
  add(g, scaled(mesh(sphereG(0.42, 14, 10), mat), 1.3, 0.8, 1), 0, 1.5, 0);
  add(g, scaled(mesh(sphereG(0.5, 14, 10), mat), 1.1, 1.0, 0.8), 0, 1.95, 0);
  const chest = add(g, scaled(mesh(sphereG(0.68, 18, 14), mat), 1.25, 1.0, 0.8), 0, 2.65, 0);
  chest.name = "chest";
  for (let k = 0; k < 5; k++) {
    const v = mesh(boxG(0.03, 0.4 + (k % 2) * 0.2, 0.02), glow);
    v.position.set(-0.4 + k * 0.2, 2.65, 0.52);
    v.rotation.z = (k - 2) * 0.15;
    g.add(v);
  }
  for (const s of [-1, 1]) {
    add(g, scaled(mesh(sphereG(0.36, 12, 10), mat), 1.2, 0.9, 1), 0.98 * s, 3.05, 0);
    for (let k = 0; k < 3; k++) {
      const sp = mesh(coneG(0.09, 0.7 - k * 0.15, 6), mat);
      sp.position.set(1.1 * s + k * 0.12 * s, 3.4 + k * 0.1, -0.05);
      sp.rotation.z = -0.45 * s - k * 0.2 * s;
      g.add(sp);
    }
    // arms resting on the necrosword
    const up = add(g, new THREE.Group(), 1.0 * s, 3.0, 0);
    up.rotation.x = -0.35;
    up.add(mesh(capsuleG(0.2, 0.55), mat, 0, -0.45, 0));
    const fore = add(up, new THREE.Group(), 0, -0.9, 0);
    fore.rotation.x = -1.2;
    fore.rotation.z = -0.35 * s;
    fore.add(mesh(capsuleG(0.18, 0.55), mat, 0, -0.45, 0));
    for (let c = -1; c <= 1; c++) {
      const cl = mesh(coneG(0.03, 0.3, 5), lambert(0xd8d8e8));
      cl.position.set(c * 0.07, -1.0, 0.04);
      cl.rotation.x = Math.PI;
      fore.add(cl);
    }
  }

  // head + horned crown
  const head = add(g, new THREE.Group(), 0, 3.35, 0.15);
  add(head, scaled(mesh(sphereG(0.4, 18, 14), mat), 0.9, 1.2, 1), 0, 0.35, 0);
  for (const s of [-1, 1]) {
    const e = scaled(mesh(sphereG(0.09, 10, 8), eyeMat), 1.9, 0.5, 0.4);
    e.position.set(0.16 * s, 0.5, 0.36);
    e.rotation.z = 0.35 * s;
    head.add(e);
  }
  const mouth = mesh(boxG(0.34, 0.025, 0.02), glow);
  mouth.position.set(0, 0.12, 0.4);
  head.add(mouth);
  for (let k = 0; k < 9; k++) {
    const a = (k - 4) / 4;
    const h = mesh(coneG(0.07, 1.4 - Math.abs(a) * 0.55, 6), mat);
    h.position.set(a * 0.5, 0.75, -0.1);
    h.rotation.set(-0.25, 0, -a * 0.85);
    head.add(h);
  }
  const eyeGlow: THREE.Sprite[] = [];
  for (const s of [-1, 1]) {
    const sp = makeGlowSprite(0xc084fc, 0.8, 0.8);
    sp.position.set(0.16 * s, 0.5, 0.42);
    head.add(sp);
    eyeGlow.push(sp);
  }

  // necrosword planted between the feet
  const sword = add(g, new THREE.Group(), 0, 0, 1.55);
  const blade = mesh(boxG(0.22, 3.2, 0.05), new THREE.MeshStandardMaterial({ color: 0x120a22, metalness: 0.9, roughness: 0.25, emissive: 0x7c3aed, emissiveIntensity: 0.35 }));
  blade.position.y = 1.6;
  sword.add(blade);
  const guard = mesh(boxG(1.1, 0.12, 0.12), mat);
  guard.position.y = 3.3;
  sword.add(guard);
  sword.add(mesh(boxG(0.1, 0.5, 0.1), mat, 0, 3.6, 0));
  sword.add(mesh(sphereG(0.1), glow, 0, 3.9, 0));

  // cloak of tendrils
  const chains: Chain[] = [];
  const r = rng(99);
  const dark = mat;
  for (let i = 0; i < 14; i++) {
    const s = i / 13 - 0.5;
    chains.push(
      makeChain(g, dark, glow, {
        segs: 8,
        len: 0.5,
        r0: 0.14,
        r1: 0.03,
        pos: [s * 2.2, 3.0 - Math.abs(s) * 0.5, -0.45],
        rot: [-2.3 + Math.abs(s) * 0.6 + r() * 0.3, 0, -s * 2.0],
        phase: r() * 6,
        amp: 0.2,
        curl: 0.14,
        speed: 0.9 + r() * 0.7,
      }),
    );
  }

  const model: KnullModel = {
    group: g,
    head,
    chains,
    eyeMat,
    eyeGlow,
    update(t, flare) {
      for (const c of chains) {
        const amp = c.amp * (1 + flare * 1.4);
        for (let i = 0; i < c.segs.length; i++) {
          c.segs[i].rotation.x = c.curl + Math.sin(t * c.speed * (1 + flare) + c.phase + i * 0.55) * amp;
          c.segs[i].rotation.z = Math.cos(t * c.speed * 0.8 + c.phase + i * 0.45) * amp * 0.8;
        }
      }
      head.rotation.y = Math.sin(t * 0.4) * 0.08;
      const pulse = 0.75 + Math.sin(t * 3) * 0.15 + flare * 0.6;
      for (const s of eyeGlow) s.scale.set(0.8 * pulse + flare, 0.8 * pulse + flare, 1);
    },
  };
  return model;
}

// =====================================================================
//  Raw symbiote blob (cutscene creature)
// =====================================================================
export interface BlobModel {
  group: THREE.Group;
  eyes: THREE.Group;
  core: THREE.Mesh;
  chains: Chain[];
  update(t: number, flare: number, rise: number): void;
}

export function buildBlob(): BlobModel {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.2, metalness: 0.4, emissive: 0x6d28d9, emissiveIntensity: 0.18 });
  const core = add(g, scaled(mesh(sphereG(0.5, 16, 12), mat), 1, 0.8, 1), 0, 0.4, 0);
  add(g, scaled(mesh(sphereG(1, 16, 6), mat), 1.5, 0.09, 1.5), 0, 0.05, 0);
  const eyes = add(g, new THREE.Group(), 0, 0.52, 0.34);
  for (const s of [-1, 1]) {
    const e = scaled(mesh(sphereG(0.09, 10, 8), basic(0xffffff)), 1.8, 0.6, 0.4);
    e.position.x = 0.17 * s;
    e.rotation.z = 0.45 * s;
    eyes.add(e);
  }
  const chains: Chain[] = [];
  const r = rng(5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    chains.push(
      makeChain(g, mat, basic(0x8b5cf6), {
        segs: 6,
        len: 0.3,
        r0: 0.08,
        r1: 0.02,
        pos: [Math.sin(a) * 0.4, 0.3, Math.cos(a) * 0.4],
        rot: [1.0 + r() * 0.5, a, 0],
        order: "YXZ",
        phase: r() * 6,
        amp: 0.28,
        curl: 0.1,
        speed: 2 + r(),
      }),
    );
  }
  return {
    group: g,
    eyes,
    core,
    chains,
    update(t, flare, rise) {
      for (const c of chains) {
        const amp = c.amp * (1 + flare * 1.3);
        for (let i = 0; i < c.segs.length; i++) {
          c.segs[i].rotation.x = c.curl + Math.sin(t * c.speed * (1 + flare * 0.6) + c.phase + i * 0.65) * amp;
          c.segs[i].rotation.z = Math.cos(t * c.speed * 0.8 + c.phase + i * 0.5) * amp * 0.8;
        }
      }
      const pulse = 1 + Math.sin(t * 5) * 0.06;
      core.scale.set(pulse, (0.8 + rise * 0.5) * pulse, pulse);
      core.position.y = 0.4 + rise * 0.35;
      eyes.position.y = 0.52 + rise * 0.4;
      eyes.visible = rise > 0.15;
    },
  };
}
