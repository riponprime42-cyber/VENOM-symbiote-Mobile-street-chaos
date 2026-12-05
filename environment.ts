import * as THREE from "three";
import { animateChains, makeChain, type Chain } from "./rig";
import { basic, boxG, coneG, cylG, lambert, makeGlowSprite, mergeParts, mesh, rng, sphereG, torusG, type Part } from "./util";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface PointCfg {
  pos: [number, number, number];
  color: number;
  intensity: number;
  dist: number;
}
export interface LightCfg {
  bg: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  dirColor: number;
  dirI: number;
  dir: [number, number, number];
  points?: PointCfg[];
}
export interface Stage {
  group: THREE.Group;
  light: LightCfg;
  update?: (t: number, dt: number) => void;
}
export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  h: number;
}

export const B = 48; // block pitch
export const ROAD_HALF = 7;
export const GRID = 3; // road lines at k*B, k in -3..3
export const WORLD_LIMIT = 160;

// ---------------------------------------------------------------------
//  textures
// ---------------------------------------------------------------------
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let winTex: THREE.CanvasTexture | null = null;
let buildingMat: THREE.MeshLambertMaterial | null = null;
function getBuildingMaterial() {
  if (buildingMat) return buildingMat;
  const r = rng(11);
  winTex = canvasTex(256, 256, (x) => {
    x.fillStyle = "#171b29";
    x.fillRect(0, 0, 256, 256);
    const cols = ["#ffd98a", "#9fd8ff", "#c9a7ff", "#ffb27a", "#fff3c4"];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        x.fillStyle = r() < 0.5 ? cols[Math.floor(r() * cols.length)] : "#0b0e17";
        x.fillRect(i * 64 + 12, j * 64 + 14, 40, 34);
      }
    }
  });
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
  buildingMat = new THREE.MeshLambertMaterial({ map: winTex, vertexColors: true, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.85 });
  return buildingMat;
}

function buildingGeo(cx: number, cz: number, w: number, d: number, h: number, tint: THREE.Color, r: () => number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const ox = Math.floor(r() * 4) * 0.25;
  const oy = Math.floor(r() * 4) * 0.25;
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f < 2) uv.setXY(i, uv.getX(i) * (d / 12) + ox, uv.getY(i) * (h / 12) + oy);
      else if (f < 4) uv.setXY(i, 0.02, 0.02);
      else uv.setXY(i, uv.getX(i) * (w / 12) + ox, uv.getY(i) * (h / 12) + oy);
    }
  }
  g.translate(cx, h / 2, cz);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = tint.r;
    col[i * 3 + 1] = tint.g;
    col[i * 3 + 2] = tint.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// ---------------------------------------------------------------------
//  CITY
// ---------------------------------------------------------------------
export interface CityStage extends Stage {
  buildings: AABB[];
  homeDoor: THREE.Vector3;
  homeSpawn: THREE.Vector3;
  plaza: THREE.Vector3;
  marker: THREE.Group;
}

export function buildCity(): CityStage {
  const group = new THREE.Group();
  const r = rng(2026);
  const buildings: AABB[] = [];
  const bGeos: THREE.BufferGeometry[] = [];
  const neon: Part[] = [];
  const slabs: Part[] = [];
  const neonCols = [0xff2d95, 0x22d3ee, 0xa855f7, 0xfacc15, 0x34d399];

  const homeBlock = [-1, 0];
  const plazaBlock = [1, 1];
  const addBuilding = (cx: number, cz: number, w: number, d: number, h: number) => {
    const tint = new THREE.Color().setHSL(0.6 + r() * 0.15, 0.25, 0.45 + r() * 0.35);
    bGeos.push(buildingGeo(cx, cz, w, d, h, tint, r));
    buildings.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h });
    if (r() < 0.3) {
      const c = neonCols[Math.floor(r() * neonCols.length)];
      const side = r() < 0.5 ? 1 : -1;
      neon.push({ geo: boxG(w * 0.55, 2.2, 0.3), color: c, pos: [cx, h * (0.45 + r() * 0.3), cz + side * (d / 2 + 0.15)] });
    }
    if (r() < 0.4) neon.push({ geo: boxG(0.4, 3.5, 0.4), color: neonCols[Math.floor(r() * 5)], pos: [cx + w * 0.3, h + 1.75, cz] });
  };

  for (let i = -3; i <= 2; i++) {
    for (let j = -3; j <= 2; j++) {
      const cx = (i + 0.5) * B;
      const cz = (j + 0.5) * B;
      const isHome = i === homeBlock[0] && j === homeBlock[1];
      const isPlaza = i === plazaBlock[0] && j === plazaBlock[1];
      slabs.push({ geo: boxG(38, 0.3, 38), color: isPlaza ? 0x555a6e : isHome ? 0x2a4a2c : 0x3a3d48, pos: [cx, 0.15, cz] });
      if (isHome || isPlaza) continue;
      const centerBias = 1 - Math.min(1, Math.hypot(cx, cz) / 190);
      const hBase = 14 + centerBias * 34;
      const mode = r();
      if (mode < 0.35) {
        addBuilding(cx, cz, 26 + r() * 4, 26 + r() * 4, hBase + r() * 28);
      } else if (mode < 0.7) {
        const alongX = r() < 0.5;
        for (const s of [-1, 1]) {
          if (alongX) addBuilding(cx + s * 8, cz, 14, 28, hBase * 0.8 + r() * 28);
          else addBuilding(cx, cz + s * 8, 28, 14, hBase * 0.8 + r() * 28);
        }
      } else {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBuilding(cx + sx * 8, cz + sz * 8, 13, 13, hBase * 0.6 + r() * 30);
      }
    }
  }
  // distant skyline ring (no collision)
  for (let k = 0; k < 44; k++) {
    const a = (k / 44) * Math.PI * 2;
    const rad = 215 + r() * 40;
    const w = 20 + r() * 18;
    bGeos.push(buildingGeo(Math.cos(a) * rad, Math.sin(a) * rad, w, w, 50 + r() * 90, new THREE.Color(0.7, 0.7, 0.85), r));
  }

  const cityMesh = new THREE.Mesh(mergeGeometries(bGeos, false)!, getBuildingMaterial());
  group.add(cityMesh);
  if (neon.length) group.add(new THREE.Mesh(mergeParts(neon), new THREE.MeshBasicMaterial({ vertexColors: true })));

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), lambert(0x0f1117));
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // house
  const hx = -24;
  const hz = 24;
  const house: Part[] = [
    { geo: boxG(12, 5, 10), color: 0xb7c2d6, pos: [hx, 2.8, hz] },
    { geo: new THREE.ConeGeometry(8.9, 3.6, 4), color: 0x5b2a2a, pos: [hx, 6.9, hz], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.84] },
    { geo: boxG(1.5, 2.4, 0.2), color: 0x4a2c17, pos: [hx, 1.5, hz - 5.05] },
    { geo: boxG(4, 0.3, 2.6), color: 0x8c8f99, pos: [hx, 0.45, hz - 6.2] },
    { geo: boxG(1.0, 0.8, 1.0), color: 0x6b6f78, pos: [hx + 9, 0.7, hz - 8] },
    { geo: boxG(0.3, 3.4, 0.3), color: 0x8a5a3a, pos: [hx + 5.8, 1.9, hz + 4.8] },
  ];
  for (let k = 0; k < 14; k++) house.push({ geo: boxG(0.25, 1.1, 0.12), color: 0xe9e4d8, pos: [hx - 13 + k * 1.9, 0.85, hz - 11.5] });
  group.add(new THREE.Mesh(mergeParts(house), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const hw: Part[] = [
    { geo: boxG(1.5, 1.2, 0.1), color: 0xffd98a, pos: [hx - 3.5, 3.2, hz - 5.05] },
    { geo: boxG(1.5, 1.2, 0.1), color: 0xffd98a, pos: [hx + 3.5, 3.2, hz - 5.05] },
    { geo: boxG(0.1, 1.2, 1.5), color: 0xffd98a, pos: [hx + 6.05, 3.2, hz] },
    { geo: boxG(0.3, 0.3, 0.3), color: 0xffe9b0, pos: [hx + 1.4, 2.6, hz - 5.3] },
  ];
  group.add(new THREE.Mesh(mergeParts(hw), new THREE.MeshBasicMaterial({ vertexColors: true })));
  buildings.push({ minX: hx - 6, maxX: hx + 6, minZ: hz - 5, maxZ: hz + 5, h: 8 });
  buildings.push({ minX: hx + 5.7, maxX: hx + 6.3, minZ: hz + 4.6, maxZ: hz + 5.2, h: 3 });

  // plaza + fountain
  const px = 72;
  const pz = 72;
  const plaza: Part[] = [
    { geo: cylG(5.4, 5.8, 1.1, 24), color: 0x59607a, pos: [px, 0.85, pz] },
    { geo: cylG(0.7, 0.9, 3.4, 12), color: 0x6b7390, pos: [px, 2.0, pz] },
    { geo: sphereG(1.0), color: 0x6b7390, pos: [px, 3.9, pz] },
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plaza.push({ geo: cylG(0.45, 0.5, 6, 8), color: 0x2a2f45, pos: [px + sx * 15, 3, pz + sz * 15] });
  group.add(new THREE.Mesh(mergeParts(plaza), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const plazaGlow: Part[] = [{ geo: cylG(4.9, 4.9, 0.1, 24), color: 0x22d3ee, pos: [px, 1.35, pz] }];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plazaGlow.push({ geo: sphereG(0.7), color: 0xff2d95, pos: [px + sx * 15, 6.2, pz + sz * 15] });
  group.add(new THREE.Mesh(mergeParts(plazaGlow), new THREE.MeshBasicMaterial({ vertexColors: true })));
  buildings.push({ minX: px - 5.6, maxX: px + 5.6, minZ: pz - 5.6, maxZ: pz + 5.6, h: 3 });

  // road markings
  const marks: Part[] = [];
  const nodes: number[] = [];
  for (let k = -GRID; k <= GRID; k++) nodes.push(k * B);
  for (const line of nodes) {
    for (let p = -165; p <= 165; p += 6) {
      if (nodes.some((n) => Math.abs(p - n) < 10)) continue;
      marks.push({ geo: boxG(2.6, 0.02, 0.25), color: 0xe6e0b0, pos: [p, 0.03, line] });
      marks.push({ geo: boxG(0.25, 0.02, 2.6), color: 0xe6e0b0, pos: [line, 0.03, p] });
    }
  }
  for (const nx of nodes) {
    for (const nz of nodes) {
      for (let k = -2; k <= 2; k++) {
        for (const s of [-1, 1]) {
          marks.push({ geo: boxG(0.7, 0.02, 3), color: 0xd8d8d8, pos: [nx + k * 1.8, 0.03, nz + s * 9] });
          marks.push({ geo: boxG(3, 0.02, 0.7), color: 0xd8d8d8, pos: [nx + s * 9, 0.03, nz + k * 1.8] });
        }
      }
    }
  }
  group.add(new THREE.Mesh(mergeParts(marks), new THREE.MeshBasicMaterial({ vertexColors: true })));

  // street lamps (instanced)
  const lampPos: [number, number][] = [];
  for (const line of nodes) {
    for (let p = -156; p <= 156; p += 24) {
      const off = (Math.round(p / 24) % 2 === 0 ? 1 : -1) * 8.2;
      lampPos.push([p + 12 > 160 ? p : p, line + off]);
      lampPos.push([line + off, p]);
    }
  }
  const poles = new THREE.InstancedMesh(cylG(0.09, 0.12, 6.4, 6), lambert(0x2c3040), lampPos.length);
  const heads = new THREE.InstancedMesh(sphereG(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), lampPos.length);
  const m4 = new THREE.Matrix4();
  lampPos.forEach(([x, z], i) => {
    m4.makeTranslation(x, 3.2, z);
    poles.setMatrixAt(i, m4);
    m4.makeTranslation(x, 6.5, z);
    heads.setMatrixAt(i, m4);
  });
  group.add(poles, heads);

  // objective marker (beam + ring), repositioned by the engine
  const marker = new THREE.Group();
  const beam = mesh(cylG(1.6, 1.6, 60, 20, ), new THREE.MeshBasicMaterial({ color: 0xff2255, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 30, 0);
  const ring = mesh(torusG(3.2, 0.12), new THREE.MeshBasicMaterial({ color: 0xff4477 }), 0, 0.3, 0);
  ring.rotation.x = Math.PI / 2;
  marker.add(beam, ring);
  group.add(marker);

  return {
    group,
    buildings,
    homeDoor: new THREE.Vector3(hx, 0, hz - 5.1),
    homeSpawn: new THREE.Vector3(hx, 0, hz - 10),
    plaza: new THREE.Vector3(px, 0, pz),
    marker,
    light: { bg: 0x070a16, fog: 0.0085, hemiSky: 0x6b7fc4, hemiGround: 0x2a1c38, hemiI: 1.35, dirColor: 0xb4c4ff, dirI: 0.95, dir: [-30, 80, 20] },
    update(t) {
      ring.rotation.z = t * 1.2;
      ring.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(t * 3) * 0.05;
    },
  };
}

// ---------------------------------------------------------------------
//  OUTSKIRTS (2026 crash site)
// ---------------------------------------------------------------------
export const OUT = {
  start: new THREE.Vector3(10, 0, 40),
  crash: new THREE.Vector3(-4, 0, -45),
  blob: new THREE.Vector3(-3, 0, -36),
  stop: new THREE.Vector3(-3, 0, -29.5),
};

export interface OutskirtsStage extends Stage {
  crater: THREE.Group;
}

export function buildOutskirts(): OutskirtsStage {
  const group = new THREE.Group();
  const r = rng(77);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 32), lambert(0x0d1612));
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);
  const road: Part[] = [{ geo: boxG(9, 0.06, 360), color: 0x16181e, pos: [10, 0.03, -80] }];
  for (let z = 90; z > -260; z -= 7) road.push({ geo: boxG(0.25, 0.02, 3), color: 0xe2c75a, pos: [10, 0.07, z] });
  group.add(new THREE.Mesh(mergeParts(road), new THREE.MeshLambertMaterial({ vertexColors: true })));
  // hills
  for (const [x, z, s] of [[-220, -140, 1], [260, -200, 1.3], [-60, -330, 1.6]] as const) {
    const h = mesh(sphereG(90, 16, 8), lambert(0x0a1410), x, -8, z);
    h.scale.set(1.8 * s, 0.4 * s, 1.1 * s);
    group.add(h);
  }
  // pines (instanced)
  const trees: [number, number, number][] = [];
  while (trees.length < 110) {
    const x = (r() - 0.5) * 320;
    const z = 70 - r() * 240;
    if (z > -75 && Math.abs(x - 3) < 20) continue;
    if (Math.hypot(x - OUT.crash.x, z - OUT.crash.z) < 22) continue;
    trees.push([x, z, 0.8 + r() * 0.9]);
  }
  const cones = new THREE.InstancedMesh(coneG(1.7, 6, 7), lambert(0x0f2a1b), trees.length);
  const trunks = new THREE.InstancedMesh(cylG(0.2, 0.28, 1.6, 5), lambert(0x2a1b10), trees.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  trees.forEach(([x, z, s], i) => {
    m.compose(new THREE.Vector3(x, 3.6 * s, z), q, new THREE.Vector3(s, s, s));
    cones.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, 0.8 * s, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
  });
  group.add(cones, trunks);
  // distant skyline
  const sky: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 34; k++) {
    sky.push(buildingGeo(-190 + k * 11.5 + r() * 4, -300, 9 + r() * 6, 9 + r() * 6, 14 + r() * 60, new THREE.Color(0.8, 0.8, 0.95), r));
  }
  group.add(new THREE.Mesh(mergeGeometries(sky, false)!, getBuildingMaterial()));
  const cityGlow = makeGlowSprite(0xff8a4a, 420, 0.28);
  cityGlow.position.set(0, 20, -300);
  group.add(cityGlow);
  // sky
  const sp = new Float32Array(1600 * 3);
  for (let i = 0; i < 1600; i++) {
    const a = r() * Math.PI * 2;
    const e = Math.acos(1 - r() * 0.95);
    sp[i * 3] = Math.sin(e) * Math.cos(a) * 800;
    sp[i * 3 + 1] = Math.cos(e) * 800;
    sp[i * 3 + 2] = Math.sin(e) * Math.sin(a) * 800;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  group.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false })));
  const moon = mesh(sphereG(24, 20, 14), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false }), -240, 200, -430);
  group.add(moon);
  const mg = makeGlowSprite(0x9fb4ff, 200, 0.4);
  mg.position.copy(moon.position);
  group.add(mg);
  // crater glow
  const crater = new THREE.Group();
  crater.position.copy(OUT.crash);
  const pit = mesh(new THREE.CircleGeometry(11, 24), lambert(0x120a06), 0, 0.06, 0);
  pit.rotation.x = -Math.PI / 2;
  const heat = mesh(torusG(10, 0.35), new THREE.MeshBasicMaterial({ color: 0xff6a1a }), 0, 0.3, 0);
  heat.rotation.x = Math.PI / 2;
  crater.add(pit, heat);
  crater.visible = false;
  group.add(crater);
  return {
    group,
    crater,
    light: { bg: 0x03040c, fog: 0.0065, hemiSky: 0x4a64a8, hemiGround: 0x16241c, hemiI: 1.2, dirColor: 0xb0c4ff, dirI: 0.95, dir: [-60, 120, 40] },
  };
}

// ---------------------------------------------------------------------
//  HOME INTERIOR
// ---------------------------------------------------------------------
export interface HomeStage extends Stage {
  colliders: AABB[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  door: THREE.Vector3;
  bedPos: THREE.Vector3;
  standPos: THREE.Vector3;
  doorMat: THREE.MeshBasicMaterial;
}

export function buildHome(): HomeStage {
  const group = new THREE.Group();
  const parts: Part[] = [
    { geo: boxG(9.4, 0.1, 7.9), color: 0x5e402c, pos: [0, -0.05, 0] },
    { geo: boxG(9.4, 0.1, 7.9), color: 0x2a2530, pos: [0, 3.1, 0] },
    { geo: boxG(9.4, 3.2, 0.12), color: 0x6c7088, pos: [0, 1.5, -3.9] },
    { geo: boxG(0.12, 3.2, 7.9), color: 0x676b84, pos: [-4.7, 1.5, 0] },
    { geo: boxG(0.12, 3.2, 7.9), color: 0x676b84, pos: [4.7, 1.5, 0] },
    { geo: boxG(6.6, 3.2, 0.12), color: 0x6c7088, pos: [-1.4, 1.5, 3.9] },
    { geo: boxG(1.6, 3.2, 0.12), color: 0x6c7088, pos: [3.9, 1.5, 3.9] },
    { geo: boxG(1.3, 0.9, 0.12), color: 0x6c7088, pos: [2.5, 2.7, 3.9] },
    // door frame
    { geo: boxG(0.1, 2.3, 0.2), color: 0x3a2314, pos: [1.85, 1.1, 3.9] },
    { geo: boxG(0.1, 2.3, 0.2), color: 0x3a2314, pos: [3.15, 1.1, 3.9] },
    // bed
    { geo: boxG(1.6, 0.35, 2.5), color: 0x3a2a20, pos: [-3.5, 0.18, -2.55] },
    { geo: boxG(1.5, 0.25, 2.4), color: 0xd8dce8, pos: [-3.5, 0.45, -2.55] },
    { geo: boxG(0.9, 0.16, 0.45), color: 0xffffff, pos: [-3.5, 0.65, -3.45] },
    { geo: boxG(1.5, 0.1, 1.2), color: 0x2f5d9a, pos: [-3.5, 0.62, -1.95] },
    { geo: boxG(1.6, 1.0, 0.1), color: 0x3a2a20, pos: [-3.5, 0.5, -3.78] },
    // desk
    { geo: boxG(2.0, 0.08, 0.8), color: 0x6b4a32, pos: [2.6, 0.78, -3.4] },
    { geo: boxG(0.08, 0.78, 0.7), color: 0x2c2c33, pos: [1.65, 0.39, -3.4] },
    { geo: boxG(0.08, 0.78, 0.7), color: 0x2c2c33, pos: [3.55, 0.39, -3.4] },
    { geo: boxG(0.9, 0.55, 0.06), color: 0x101018, pos: [2.6, 1.15, -3.6] },
    // wardrobe
    { geo: boxG(0.7, 2.3, 1.4), color: 0x4b3424, pos: [-4.3, 1.15, 1.0] },
    // bedside + rug + sofa
    { geo: boxG(0.5, 0.55, 0.5), color: 0x4b3424, pos: [-2.3, 0.28, -3.55] },
    { geo: boxG(3.2, 0.02, 2.2), color: 0x7a2a3a, pos: [0, 0.01, 0.2] },
    { geo: boxG(1.8, 0.45, 0.8), color: 0x3b4a5e, pos: [0.2, 0.23, 2.8] },
    { geo: boxG(1.8, 0.5, 0.2), color: 0x3b4a5e, pos: [0.2, 0.6, 3.15] },
  ];
  group.add(new THREE.Mesh(mergeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true })));

  // night window with moon
  const winT = canvasTex(256, 140, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 140);
    g.addColorStop(0, "#050818");
    g.addColorStop(1, "#1b2a55");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 140);
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 256, Math.random() * 90, 1.5, 1.5);
    x.fillStyle = "#e9efff";
    x.beginPath();
    x.arc(190, 36, 16, 0, 7);
    x.fill();
    x.fillStyle = "#0a0e1e";
    for (let i = 0; i < 14; i++) x.fillRect(i * 20, 100 - Math.random() * 40, 16, 60);
    x.fillStyle = "#ff8a3a";
    x.fillRect(120, 20, 3, 3);
  });
  const win = mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: winT }), -0.8, 1.75, -3.82);
  group.add(win);
  group.add(mesh(boxG(2.6, 0.08, 0.1), lambert(0x2a1a10), -0.8, 2.45, -3.8), mesh(boxG(2.6, 0.08, 0.1), lambert(0x2a1a10), -0.8, 1.05, -3.8));
  group.add(mesh(boxG(0.06, 1.4, 0.1), lambert(0x2a1a10), -0.8, 1.75, -3.8));

  // TV news
  const tvT = canvasTex(320, 180, (x) => {
    x.fillStyle = "#0b1230";
    x.fillRect(0, 0, 320, 180);
    x.fillStyle = "#d61f3a";
    x.fillRect(0, 120, 320, 40);
    x.fillStyle = "#fff";
    x.font = "bold 20px sans-serif";
    x.fillText("BREAKING NEWS", 14, 148);
    x.font = "bold 15px sans-serif";
    x.fillText("UNKNOWN OBJECT FELL NEAR THE OLD QUARRY", 12, 30);
    x.fillText("RESIDENTS TOLD TO STAY INDOORS", 12, 54);
    x.fillStyle = "#6d28d9";
    x.beginPath();
    x.arc(250, 80, 22, 0, 7);
    x.fill();
  });
  const tv = mesh(new THREE.PlaneGeometry(1.7, 0.96), new THREE.MeshBasicMaterial({ map: tvT }), 4.62, 1.7, 0.4);
  tv.rotation.y = -Math.PI / 2;
  group.add(tv);
  group.add(mesh(boxG(0.06, 1.05, 1.8), lambert(0x0b0b10), 4.66, 1.7, 0.4));

  // exit door glow
  const doorMat = new THREE.MeshBasicMaterial({ color: 0x1b2a55, transparent: true, opacity: 0.95 });
  group.add(mesh(new THREE.PlaneGeometry(1.2, 2.2), doorMat, 2.5, 1.1, 3.88));
  const exitSign = makeGlowSprite(0x34d399, 1.6, 0.9);
  exitSign.position.set(2.5, 2.5, 3.6);
  group.add(exitSign);
  // lamp bulb
  group.add(mesh(sphereG(0.14), basic(0xffe2a0), -2.3, 0.75, -3.55));

  return {
    group,
    colliders: [
      { minX: -4.3, maxX: -2.65, minZ: -3.8, maxZ: -1.4, h: 1 },
      { minX: 1.6, maxX: 3.6, minZ: -3.8, maxZ: -3.0, h: 1.5 },
      { minX: -4.7, maxX: -3.9, minZ: 0.3, maxZ: 1.7, h: 2.3 },
      { minX: 0.5 - 0.9, maxX: 1.1, minZ: 2.4, maxZ: 3.3, h: 0.7 },
    ],
    bounds: { minX: -4.1, maxX: 4.1, minZ: -3.5, maxZ: 3.55 },
    door: new THREE.Vector3(2.5, 0, 3.4),
    bedPos: new THREE.Vector3(-3.5, 0.5, -1.8),
    standPos: new THREE.Vector3(-2.2, 0, -1.0),
    doorMat,
    light: {
      bg: 0x05060a,
      fog: 0.002,
      hemiSky: 0x6070a0,
      hemiGround: 0x3a2a24,
      hemiI: 1.1,
      dirColor: 0x8fa6ff,
      dirI: 0.35,
      dir: [-2, 6, -8],
      points: [{ pos: [-2.3, 1.2, -3.3], color: 0xffc27a, intensity: 18, dist: 9 }],
    },
  };
}

// ---------------------------------------------------------------------
//  SPACE (transit from Earth toward the World of Venom)
// ---------------------------------------------------------------------
export const SPACE = {
  earth: new THREE.Vector3(0, -230, 0),
  planet: new THREE.Vector3(0, 900, -700),
};

export function buildSpace(): Stage {
  const group = new THREE.Group();
  const r = rng(404);
  const sp = new Float32Array(3600 * 3);
  for (let i = 0; i < 3600; i++) {
    const a = r() * Math.PI * 2;
    const e = Math.acos(2 * r() - 1);
    const d = 1500;
    sp[i * 3] = Math.sin(e) * Math.cos(a) * d;
    sp[i * 3 + 1] = Math.cos(e) * d + 300;
    sp[i * 3 + 2] = Math.sin(e) * Math.sin(a) * d;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  group.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, fog: false })));

  const earthTex = canvasTex(512, 256, (x) => {
    x.fillStyle = "#0a2a5a";
    x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 34; i++) {
      x.fillStyle = r() < 0.5 ? "#143d2a" : "#2a3b20";
      x.beginPath();
      x.ellipse(r() * 512, 30 + r() * 196, 20 + r() * 50, 10 + r() * 24, r() * 3, 0, 7);
      x.fill();
    }
    x.fillStyle = "#ffd98a";
    for (let i = 0; i < 700; i++) x.fillRect(r() * 512, 30 + r() * 196, 1.6, 1.6);
  });
  group.add(mesh(sphereG(200, 48, 32), new THREE.MeshLambertMaterial({ map: earthTex, emissive: 0x112244, emissiveIntensity: 0.5 }), SPACE.earth.x, SPACE.earth.y, SPACE.earth.z));
  group.add(mesh(sphereG(209, 40, 28), new THREE.MeshBasicMaterial({ color: 0x4a90ff, transparent: true, opacity: 0.22, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }), SPACE.earth.x, SPACE.earth.y, SPACE.earth.z));

  // the dark planet of the symbiote god
  const planet = new THREE.Group();
  planet.position.copy(SPACE.planet);
  const pt = canvasTex(512, 256, (x) => {
    x.fillStyle = "#0a0310";
    x.fillRect(0, 0, 512, 256);
    x.strokeStyle = "#e11d48";
    x.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      x.beginPath();
      let px = r() * 512;
      let py = r() * 256;
      x.moveTo(px, py);
      for (let k = 0; k < 8; k++) {
        px += (r() - 0.5) * 60;
        py += (r() - 0.5) * 40;
        x.lineTo(px, py);
      }
      x.stroke();
    }
  });
  planet.add(mesh(sphereG(220, 40, 28), new THREE.MeshLambertMaterial({ map: pt, emissive: 0x3a0820, emissiveIntensity: 0.9 })));
  planet.add(mesh(sphereG(236, 32, 24), new THREE.MeshBasicMaterial({ color: 0xff1155, transparent: true, opacity: 0.18, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })));
  const spikes = new THREE.InstancedMesh(coneG(9, 90, 6), lambert(0x07030c), 50);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 50; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    dummy.position.copy(v).multiplyScalar(225);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    dummy.scale.setScalar(0.7 + r() * 0.8);
    dummy.updateMatrix();
    spikes.setMatrixAt(i, dummy.matrix);
  }
  planet.add(spikes);
  group.add(planet);
  for (const [x, y, z, c, s] of [[-500, 500, -800, 0x7c3aed, 900], [500, 300, -600, 0xdb2777, 700], [0, 1200, -1200, 0x4c1d95, 1200]] as const) {
    const g = makeGlowSprite(c, s, 0.22);
    g.position.set(x, y, z);
    group.add(g);
  }
  return {
    group,
    light: { bg: 0x000005, fog: 0, hemiSky: 0x6070c0, hemiGround: 0x201030, hemiI: 0.7, dirColor: 0xfff0d0, dirI: 1.6, dir: [80, 40, 60] },
    update(t) {
      planet.rotation.y = t * 0.03;
    },
  };
}

// ---------------------------------------------------------------------
//  WORLD OF VENOM (Knull's throne)
// ---------------------------------------------------------------------
export const WORLD = {
  throne: new THREE.Vector3(0, 6, -72),
  knullScale: 1.5,
};

export function buildWorldOfVenom(): Stage {
  const group = new THREE.Group();
  const r = rng(666);
  // sky dome
  const skyT = canvasTex(512, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "#04010a");
    g.addColorStop(0.55, "#2a0733");
    g.addColorStop(0.8, "#5a0a30");
    g.addColorStop(1, "#14020a");
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 18; i++) {
      const rg = x.createRadialGradient(0, 0, 0, 0, 0, 90);
      rg.addColorStop(0, i % 2 ? "rgba(140,40,200,0.28)" : "rgba(220,30,80,0.22)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      x.save();
      x.translate(r() * 512, 60 + r() * 330);
      x.scale(1.6, 0.7);
      x.fillStyle = rg;
      x.fillRect(-90, -90, 180, 180);
      x.restore();
    }
    x.fillStyle = "#fff";
    for (let i = 0; i < 160; i++) x.fillRect(r() * 512, r() * 300, 1.4, 1.4);
  });
  group.add(mesh(sphereG(900, 24, 16), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false })));
  const ground = mesh(new THREE.CircleGeometry(520, 40), lambert(0x0b0710));
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);
  // glowing cracks
  const crackT = canvasTex(512, 512, (x) => {
    x.fillStyle = "#000";
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = "#a855f7";
    x.shadowColor = "#a855f7";
    x.shadowBlur = 8;
    x.lineWidth = 2.4;
    for (let i = 0; i < 46; i++) {
      x.beginPath();
      let px = r() * 512;
      let py = r() * 512;
      x.moveTo(px, py);
      for (let k = 0; k < 9; k++) {
        px += (r() - 0.5) * 80;
        py += (r() - 0.5) * 80;
        x.lineTo(px, py);
      }
      x.stroke();
    }
  });
  const cracks = mesh(new THREE.PlaneGeometry(360, 360), new THREE.MeshBasicMaterial({ map: crackT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 0, 0.05, -40);
  cracks.rotation.x = -Math.PI / 2;
  group.add(cracks);

  // throne platform + stairs + throne
  const rock = new THREE.MeshStandardMaterial({ color: 0x100a1a, roughness: 0.6, metalness: 0.3, emissive: 0x2a0a4a, emissiveIntensity: 0.25 });
  group.add(mesh(cylG(17, 19, 6, 8), rock, WORLD.throne.x, 3, WORLD.throne.z));
  for (let i = 0; i < 6; i++) group.add(mesh(boxG(12, 1, 2.4), rock, 0, 0.5 + i, -54 + (5 - i) * 2.4));
  const throneParts: Part[] = [
    { geo: boxG(6, 1.8, 4.6), color: 0x07040d, pos: [0, 6.9, -72] },
    { geo: boxG(6.4, 12, 1.0), color: 0x07040d, pos: [0, 12, -75] },
    { geo: boxG(1, 3, 4.6), color: 0x07040d, pos: [-3.4, 8, -72] },
    { geo: boxG(1, 3, 4.6), color: 0x07040d, pos: [3.4, 8, -72] },
  ];
  for (let k = 0; k < 9; k++) {
    const a = (k - 4) / 4;
    throneParts.push({ geo: coneG(0.6, 9 - Math.abs(a) * 3.5, 6), color: 0x0a0612, pos: [a * 4.2, 19 - Math.abs(a) * 1.5, -75], rot: [0, 0, -a * 0.65] });
  }
  group.add(new THREE.Mesh(mergeParts(throneParts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const edge = mesh(torusG(18, 0.18), new THREE.MeshBasicMaterial({ color: 0xa855f7 }), WORLD.throne.x, 6.1, WORLD.throne.z);
  edge.rotation.x = Math.PI / 2;
  group.add(edge);

  // static spires
  const spires = new THREE.InstancedMesh(coneG(3, 36, 6), rock, 70);
  const d = new THREE.Object3D();
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const rad = 60 + r() * 260;
    const s = 0.5 + r() * 1.3;
    d.position.set(Math.cos(a) * rad, 18 * s, Math.sin(a) * rad - 40);
    d.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    d.scale.set(s, s, s);
    d.updateMatrix();
    spires.setMatrixAt(i, d.matrix);
  }
  group.add(spires);

  // living tendril forest
  const chains: Chain[] = [];
  const tm = new THREE.MeshStandardMaterial({ color: 0x08040f, roughness: 0.35, metalness: 0.3, emissive: 0x5b21b6, emissiveIntensity: 0.15 });
  const tipm = new THREE.MeshBasicMaterial({ color: 0xc084fc });
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const rad = 30 + r() * 110;
    chains.push(
      makeChain(group, tm, tipm, {
        segs: 9,
        len: 2.4,
        r0: 0.9,
        r1: 0.1,
        pos: [Math.cos(a) * rad, 0, Math.sin(a) * rad - 40],
        rot: [0, 0, 0],
        phase: r() * 6,
        amp: 0.14,
        curl: 0.05,
        speed: 0.5 + r() * 0.5,
      }),
    );
  }
  // floating rocks
  const floaters: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const f = mesh(new THREE.DodecahedronGeometry(3 + r() * 5, 0), rock, (r() - 0.5) * 300, 25 + r() * 70, -r() * 260);
    f.rotation.set(r() * 3, r() * 3, 0);
    floaters.push(f);
    group.add(f);
  }
  // blood moon
  const moon = mesh(sphereG(100, 24, 18), new THREE.MeshBasicMaterial({ color: 0x8a1238, fog: false }), -330, 200, -520);
  group.add(moon);
  const mg = makeGlowSprite(0xff2255, 520, 0.4);
  mg.position.copy(moon.position);
  group.add(mg);

  return {
    group,
    light: {
      bg: 0x0b0212,
      fog: 0.0055,
      hemiSky: 0x8a4fd0,
      hemiGround: 0x3a0c22,
      hemiI: 1.3,
      dirColor: 0xb090ff,
      dirI: 0.8,
      dir: [20, 60, 50],
      points: [
        { pos: [0, 14, -62], color: 0xa855f7, intensity: 600, dist: 90 },
        { pos: [0, 10, -90], color: 0xff2255, intensity: 350, dist: 80 },
      ],
    },
    update(t) {
      animateChains(chains, t, 0);
      floaters.forEach((f, i) => {
        f.position.y += Math.sin(t * 0.5 + i) * 0.01;
        f.rotation.y += 0.002;
      });
      edge.scale.setScalar(1 + Math.sin(t * 2) * 0.01);
    },
  };
}
