import * as THREE from "three";

/** A swaying chain of segments (symbiote tendril). Segment k is a child of segment k-1. */
export interface Chain {
  root: THREE.Group;
  segs: THREE.Group[];
  phase: number;
  amp: number;
  curl: number;
  speed: number;
}

export interface Rig {
  kind: "human" | "venom";
  root: THREE.Group; // faces +Z, feet at y=0
  body: THREE.Group;
  head: THREE.Group;
  jaw?: THREE.Group;
  tongue?: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL?: THREE.Group;
  foreR?: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL?: THREE.Group;
  shinR?: THREE.Group;
  chains: Chain[];
  /** materials that make up the body (for dissolve/colour effects) */
  bodyMats: THREE.MeshStandardMaterial[];
  glowMats: THREE.MeshBasicMaterial[];
  spread: number;
  seed: number;
  scale: number;
}

export interface Pose {
  speed: number; // horizontal m/s
  atk: number; // 0 = none, else progress 0..1
  atkType: number; // 0 right claw, 1 left claw, 2 slam
  eat: number; // 0..1
  hit: number; // 0..1
  fall: number; // 0..1 (lying down)
  air: number; // 0..1
  lash: number; // 0..1
  roar: number; // 0..1
  fly: number; // 0..1
  flare: number; // tendril agitation
  flee: boolean;
  aim: boolean;
  look: number; // head pitch (negative = up)
}

export function newPose(): Pose {
  return {
    speed: 0,
    atk: 0,
    atkType: 0,
    eat: 0,
    hit: 0,
    fall: 0,
    air: 0,
    lash: 0,
    roar: 0,
    fly: 0,
    flare: 0,
    flee: false,
    aim: false,
    look: 0,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function animateChains(chains: Chain[], t: number, flare = 0) {
  for (const c of chains) {
    const amp = c.amp * (1 + flare * 1.6);
    const sp = c.speed * (1 + flare * 0.8);
    for (let i = 0; i < c.segs.length; i++) {
      const s = c.segs[i];
      s.rotation.x = c.curl + Math.sin(t * sp + c.phase + i * 0.65) * amp;
      s.rotation.z = Math.cos(t * sp * 0.8 + c.phase + i * 0.5) * amp * 0.8;
    }
  }
}

/** Sets every pivot of a rig from a high-level Pose. Called each frame. */
export function poseRig(rig: Rig, t: number, p: Pose) {
  const sp = Math.min(p.speed, 12);
  const run = Math.min(1, sp / 6);
  const ph = t * (4 + sp * 0.9) + rig.seed;
  const sw = Math.sin(ph) * 0.9 * run;
  const idle = Math.sin(t * 1.6 + rig.seed) * 0.04;
  const venom = rig.kind === "venom";
  const calm = 1 - p.fall;

  // ---- locomotion base ----
  rig.body.rotation.set(0, 0, 0);
  rig.body.position.y = Math.abs(Math.sin(ph)) * 0.05 * run * rig.scale;
  rig.head.rotation.set(p.look, 0, 0);
  rig.legL.rotation.set(sw * calm, 0, 0.04);
  rig.legR.rotation.set(-sw * calm, 0, -0.04);
  if (rig.shinL && rig.shinR) {
    rig.shinL.rotation.x = Math.max(0, Math.cos(ph)) * 1.1 * run * calm;
    rig.shinR.rotation.x = Math.max(0, -Math.cos(ph)) * 1.1 * run * calm;
  }
  rig.armL.rotation.set(-sw * calm, 0, rig.spread + idle);
  rig.armR.rotation.set(sw * calm, 0, -rig.spread - idle);
  const elbow = -(0.25 + 0.7 * run) * calm;
  if (rig.foreL) rig.foreL.rotation.set(elbow, 0, 0);
  if (rig.foreR) rig.foreR.rotation.set(elbow, 0, 0);
  rig.body.scale.y = 1 + Math.sin(t * 2 + rig.seed) * 0.012;
  if (rig.jaw) rig.jaw.rotation.x = 0.1 + Math.sin(t * 2.2 + rig.seed) * 0.04;
  if (rig.tongue) rig.tongue.scale.z = 0.35 + 0.15 * Math.sin(t * 6 + rig.seed);

  // ---- airborne ----
  if (p.air > 0) {
    rig.legL.rotation.x = lerp(rig.legL.rotation.x, -0.6, p.air);
    rig.legR.rotation.x = lerp(rig.legR.rotation.x, 0.5, p.air);
    if (rig.shinL) rig.shinL.rotation.x = lerp(rig.shinL.rotation.x, 0.9, p.air);
    if (rig.shinR) rig.shinR.rotation.x = lerp(rig.shinR.rotation.x, 0.3, p.air);
    rig.armL.rotation.x = lerp(rig.armL.rotation.x, venom ? 0.8 : -0.5, p.air);
    rig.armR.rotation.x = lerp(rig.armR.rotation.x, venom ? 0.8 : -0.5, p.air);
    rig.body.rotation.x = 0.25 * p.air;
  }

  // ---- panic / aim ----
  if (p.flee) {
    const f = Math.sin(t * 14 + rig.seed) * 0.25;
    rig.armL.rotation.set(-2.7 + f, 0, 0.35);
    rig.armR.rotation.set(-2.7 - f, 0, -0.35);
    if (rig.foreL) rig.foreL.rotation.x = -0.4;
    if (rig.foreR) rig.foreR.rotation.x = -0.4;
  }
  if (p.aim) {
    rig.armR.rotation.set(-1.5, 0, -0.05);
    rig.armL.rotation.set(-1.25, 0, 0.25);
    if (rig.foreR) rig.foreR.rotation.x = -0.05;
    if (rig.foreL) rig.foreL.rotation.x = -0.5;
  }

  // ---- attacks ----
  if (p.atk > 0) {
    const a = p.atk;
    if (p.atkType === 2) {
      const ang = a < 0.4 ? lerp(0, -3.0, a / 0.4) : a < 0.6 ? lerp(-3.0, -0.2, (a - 0.4) / 0.2) : lerp(-0.2, 0, (a - 0.6) / 0.4);
      rig.armL.rotation.set(ang, 0, rig.spread * 0.4);
      rig.armR.rotation.set(ang, 0, -rig.spread * 0.4);
      rig.body.rotation.x = a > 0.4 && a < 0.7 ? 0.5 : a <= 0.4 ? -0.25 * (a / 0.4) : 0.1;
      if (rig.foreL) rig.foreL.rotation.x = -0.15;
      if (rig.foreR) rig.foreR.rotation.x = -0.15;
    } else {
      const ang = a < 0.3 ? lerp(0.3, 1.5, a / 0.3) : a < 0.55 ? lerp(1.5, -2.1, (a - 0.3) / 0.25) : lerp(-2.1, 0, (a - 0.55) / 0.45);
      const arm = p.atkType === 0 ? rig.armR : rig.armL;
      const fore = p.atkType === 0 ? rig.foreR : rig.foreL;
      arm.rotation.set(ang, 0, p.atkType === 0 ? -0.25 : 0.25);
      if (fore) fore.rotation.x = -0.25;
      rig.body.rotation.y = ang * (p.atkType === 0 ? 0.14 : -0.14);
      rig.body.rotation.x = 0.12;
    }
  }

  // ---- lash (one arm thrust) ----
  if (p.lash > 0) {
    rig.armR.rotation.set(-1.55 * p.lash, 0, -0.1);
    rig.armL.rotation.set(0.7 * p.lash, 0, rig.spread);
    if (rig.foreR) rig.foreR.rotation.x = -0.05;
    rig.body.rotation.y = 0.25 * p.lash;
    rig.body.rotation.x = 0.15 * p.lash;
  }

  // ---- eat ----
  if (p.eat > 0) {
    const s = Math.sin(Math.PI * Math.min(1, p.eat));
    if (rig.jaw) rig.jaw.rotation.x = 0.1 + 1.05 * s;
    rig.head.rotation.x = 0.45 * s;
    rig.body.rotation.x = 0.35 * s;
    rig.armL.rotation.set(-1.3 * s, 0, rig.spread);
    rig.armR.rotation.set(-1.3 * s, 0, -rig.spread);
    if (rig.tongue) rig.tongue.scale.z = 0.4 + 1.2 * s;
  }

  // ---- roar ----
  if (p.roar > 0) {
    const r = p.roar;
    rig.head.rotation.x = -0.55 * r;
    if (rig.jaw) rig.jaw.rotation.x = 0.1 + 0.95 * r + Math.sin(t * 30) * 0.05 * r;
    rig.armL.rotation.set(-0.5 * r, 0, rig.spread + 0.9 * r);
    rig.armR.rotation.set(-0.5 * r, 0, -rig.spread - 0.9 * r);
    rig.body.rotation.x = -0.18 * r;
    if (rig.tongue) rig.tongue.scale.z = 0.4 + 0.9 * r;
  }

  // ---- hit ----
  if (p.hit > 0) rig.body.rotation.x -= 0.45 * p.hit;

  // ---- flying (superman) ----
  if (p.fly > 0) {
    rig.body.rotation.x = (Math.PI / 2) * p.fly;
    rig.legL.rotation.x = 0.3 * p.fly;
    rig.legR.rotation.x = 0.3 * p.fly;
    rig.armL.rotation.set(0.5 * p.fly, 0, 0.15);
    rig.armR.rotation.set(0.5 * p.fly, 0, -0.15);
    rig.head.rotation.x = -0.6 * p.fly;
  }

  // ---- lying down / fainting ----
  if (p.fall > 0) {
    rig.body.rotation.x = -(Math.PI / 2) * p.fall;
    rig.body.position.y = 0.28 * rig.scale * p.fall;
    rig.armL.rotation.z = lerp(rig.armL.rotation.z, 0.35, p.fall);
    rig.armR.rotation.z = lerp(rig.armR.rotation.z, -0.35, p.fall);
  }

  animateChains(rig.chains, t, p.flare);
}

export function makeChain(
  parent: THREE.Object3D,
  mat: THREE.Material,
  tipMat: THREE.Material,
  opts: { segs: number; len: number; r0: number; r1: number; pos: [number, number, number]; rot: [number, number, number]; phase: number; amp: number; curl: number; speed: number; order?: THREE.EulerOrder },
): Chain {
  const root = new THREE.Group();
  if (opts.order) root.rotation.order = opts.order;
  root.position.set(...opts.pos);
  root.rotation.set(...opts.rot);
  parent.add(root);
  const segs: THREE.Group[] = [];
  let prev: THREE.Object3D = root;
  for (let i = 0; i < opts.segs; i++) {
    const g = new THREE.Group();
    if (i > 0) g.position.y = opts.len;
    const t0 = i / opts.segs;
    const rb = opts.r0 + (opts.r1 - opts.r0) * t0;
    const rt = opts.r0 + (opts.r1 - opts.r0) * (t0 + 1 / opts.segs);
    const m = new THREE.Mesh(chainGeo(rt, rb, opts.len), mat);
    m.position.y = opts.len / 2;
    g.add(m);
    if (i === opts.segs - 1) {
      const tip = new THREE.Mesh(tipGeo(rt, opts.len), tipMat);
      tip.position.y = opts.len + opts.len * 0.35;
      g.add(tip);
    }
    prev.add(g);
    segs.push(g);
    prev = g;
  }
  return { root, segs, phase: opts.phase, amp: opts.amp, curl: opts.curl, speed: opts.speed };
}

const cg = new Map<string, THREE.BufferGeometry>();
function chainGeo(rt: number, rb: number, len: number) {
  const k = `${rt.toFixed(3)}_${rb.toFixed(3)}_${len}`;
  let g = cg.get(k);
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, len * 1.05, 6);
    cg.set(k, g);
  }
  return g;
}
function tipGeo(r: number, len: number) {
  const k = `tip_${r.toFixed(3)}_${len}`;
  let g = cg.get(k);
  if (!g) {
    g = new THREE.ConeGeometry(Math.max(r, 0.025), len * 0.9, 6);
    cg.set(k, g);
  }
  return g;
}
