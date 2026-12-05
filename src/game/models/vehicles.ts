import * as THREE from "three";
import { blobShadow, boxG, coneG, cylG, lambert, makeGlowSprite, mergeParts, mesh, sphereG, torusG, type Part } from "./util";

const geoCache = new Map<string, THREE.BufferGeometry>();
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });

function wheels(parts: Part[], w: number, len: number, r = 0.38) {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push({ geo: cylG(r, r, 0.3, 12), color: 0x0b0b0b, pos: [sx * (w / 2), r, sz * len], rot: [0, 0, Math.PI / 2] });
    }
  }
}

// ---------------------------------------------------------------------
//  Civilian road cars (traffic)
// ---------------------------------------------------------------------
export type CarType = "sedan" | "suv" | "van" | "hatch";

export function buildCar(color: number, type: CarType): THREE.Group {
  const key = `car_${color}_${type}`;
  let bodyGeo = geoCache.get(key);
  let lightsGeo = geoCache.get(key + "L");
  if (!bodyGeo || !lightsGeo) {
    const len = type === "hatch" ? 3.6 : type === "van" ? 4.6 : 4.2;
    const h = type === "suv" || type === "van" ? 0.75 : 0.55;
    const cabH = type === "van" ? 0.95 : 0.5;
    const cabLen = type === "van" ? 3.2 : type === "hatch" ? 1.9 : 2.1;
    const parts: Part[] = [
      { geo: boxG(1.82, h, len), color, pos: [0, 0.3 + h / 2, 0] },
      { geo: boxG(1.6, cabH, cabLen), color: 0x1e2c3e, pos: [0, 0.3 + h + cabH / 2 - 0.02, type === "van" ? 0.2 : -0.2] },
      { geo: boxG(1.62, 0.06, cabLen - 0.2), color, pos: [0, 0.3 + h + cabH, type === "van" ? 0.2 : -0.2] },
    ];
    wheels(parts, 1.82, len / 2 - 0.65);
    bodyGeo = mergeParts(parts);
    const lp: Part[] = [];
    for (const sx of [-1, 1]) {
      lp.push({ geo: boxG(0.4, 0.15, 0.06), color: 0xfff1b8, pos: [sx * 0.62, 0.62, len / 2 + 0.01] });
      lp.push({ geo: boxG(0.4, 0.15, 0.06), color: 0xff2020, pos: [sx * 0.62, 0.62, -len / 2 - 0.01] });
    }
    lightsGeo = mergeParts(lp);
    geoCache.set(key, bodyGeo);
    geoCache.set(key + "L", lightsGeo);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(bodyGeo, vcMat));
  g.add(new THREE.Mesh(lightsGeo, lightMat));
  g.add(blobShadow(2.4));
  return g;
}

// ---------------------------------------------------------------------
//  Police cruiser with flashing sirens
// ---------------------------------------------------------------------
export interface PoliceCarModel {
  group: THREE.Group;
  body: THREE.Mesh;
  red: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  glowR: THREE.Sprite;
  glowB: THREE.Sprite;
  flash(t: number): void;
}

let policeTex: THREE.CanvasTexture | null = null;
function policeTexture() {
  if (policeTex) return policeTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f5f7fa";
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = "#101820";
  x.font = "bold 44px sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("POLICE", 128, 34);
  policeTex = new THREE.CanvasTexture(c);
  return policeTex;
}

export function buildPoliceCar(): PoliceCarModel {
  let bodyGeo = geoCache.get("police");
  let lightsGeo = geoCache.get("policeL");
  if (!bodyGeo || !lightsGeo) {
    const len = 4.5;
    const parts: Part[] = [
      { geo: boxG(1.9, 0.6, len), color: 0x0e1218, pos: [0, 0.6, 0] },
      { geo: boxG(1.93, 0.36, 2.5), color: 0xf2f4f7, pos: [0, 0.62, -0.1] },
      { geo: boxG(1.6, 0.5, 2.2), color: 0x1d324d, pos: [0, 1.13, -0.25] },
      { geo: boxG(1.62, 0.06, 1.8), color: 0x0e1218, pos: [0, 1.4, -0.25] },
      { geo: boxG(1.4, 0.1, 0.5), color: 0x0e1218, pos: [0, 0.93, 1.55] },
      { geo: boxG(1.3, 0.08, 0.4), color: 0x151a22, pos: [0, 1.46, -0.25] },
    ];
    wheels(parts, 1.9, 1.5, 0.4);
    bodyGeo = mergeParts(parts);
    const lp: Part[] = [];
    for (const sx of [-1, 1]) {
      lp.push({ geo: boxG(0.4, 0.15, 0.06), color: 0xfff1b8, pos: [sx * 0.65, 0.65, len / 2 + 0.01] });
      lp.push({ geo: boxG(0.4, 0.15, 0.06), color: 0xff2020, pos: [sx * 0.65, 0.65, -len / 2 - 0.01] });
    }
    lightsGeo = mergeParts(lp);
    geoCache.set("police", bodyGeo);
    geoCache.set("policeL", lightsGeo);
  }
  const group = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, vcMat);
  group.add(body);
  group.add(new THREE.Mesh(lightsGeo, lightMat));
  group.add(blobShadow(2.6));

  const red = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  const blue = new THREE.MeshBasicMaterial({ color: 0x2a5bff });
  group.add(mesh(boxG(0.55, 0.14, 0.3), red, 0.35, 1.55, -0.25));
  group.add(mesh(boxG(0.55, 0.14, 0.3), blue, -0.35, 1.55, -0.25));
  const glowR = makeGlowSprite(0xff2020, 4.2, 0.9);
  glowR.position.set(0.4, 1.8, -0.25);
  const glowB = makeGlowSprite(0x2a5bff, 4.2, 0.9);
  glowB.position.set(-0.4, 1.8, -0.25);
  group.add(glowR, glowB);

  const tex = policeTexture();
  const doorMat = new THREE.MeshBasicMaterial({ map: tex });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), doorMat);
    p.position.set(s * 0.97, 0.64, -0.1);
    p.rotation.y = s * Math.PI / 2;
    group.add(p);
  }

  return {
    group,
    body,
    red,
    blue,
    glowR,
    glowB,
    flash(t) {
      const a = Math.floor(t * 7) % 2 === 0;
      const b = Math.floor(t * 7 + 1) % 2 === 0;
      red.color.setHex(a ? 0xff2020 : 0x300606);
      blue.color.setHex(b ? 0x2a5bff : 0x060a30);
      glowR.visible = a;
      glowB.visible = b;
    },
  };
}

// ---------------------------------------------------------------------
//  Alien spaceship / symbiote pod (2026 cutscene)
// ---------------------------------------------------------------------
export interface ShipModel {
  group: THREE.Group;
  hatch: THREE.Group;
  flame: THREE.Group;
  glow: THREE.Mesh;
  rings: THREE.MeshBasicMaterial;
}

export function buildSpaceship(): ShipModel {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x232a36, metalness: 0.85, roughness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x3b4558, metalness: 0.8, roughness: 0.35 });
  const rings = new THREE.MeshBasicMaterial({ color: 0x9d4dff });

  const h = mesh(sphereG(1, 20, 14), hull);
  h.scale.set(1.35, 1.0, 3.4);
  g.add(h);
  const nose = mesh(coneG(0.8, 2.2, 10), trim, 0, 0, 3.9);
  nose.rotation.x = Math.PI / 2;
  g.add(nose);
  for (const z of [1.1, -0.6, -2.0]) {
    const t = mesh(torusG(1.2, 0.07), rings, 0, 0, z);
    t.scale.set(1, 0.85, 1);
    g.add(t);
  }
  // swept fins
  for (const s of [-1, 1]) {
    const fin = mesh(boxG(2.4, 0.1, 1.6), trim, 1.9 * s, -0.1, -1.8);
    fin.rotation.set(0, -0.5 * s, 0.15 * s);
    g.add(fin);
    g.add(mesh(boxG(0.1, 0.9, 1.2), trim, 0.9 * s, 0.85, -2.6));
  }
  g.add(mesh(boxG(0.1, 1.2, 1.4), trim, 0, 1.0, -2.7));
  // glowing hatch cavity + hinged hatch
  const glow = mesh(boxG(1.0, 0.04, 1.8), rings, 0, 0.96, 0.4);
  glow.visible = false;
  g.add(glow);
  const hatch = new THREE.Group();
  hatch.position.set(0, 0.97, -0.5);
  hatch.add(mesh(boxG(1.1, 0.1, 1.9), trim, 0, 0.03, 0.95));
  g.add(hatch);
  // engine flame
  const flame = new THREE.Group();
  const outer = mesh(coneG(1.0, 7, 10), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, -7.2);
  outer.rotation.x = -Math.PI / 2;
  const inner = mesh(coneG(0.55, 5, 10), new THREE.MeshBasicMaterial({ color: 0xffeeaa, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, -6.2);
  inner.rotation.x = -Math.PI / 2;
  flame.add(outer, inner);
  const fl = makeGlowSprite(0xff8a30, 11, 0.9);
  fl.position.z = -4;
  flame.add(fl);
  g.add(flame);
  const noz = mesh(cylG(0.7, 0.9, 0.5, 12), trim, 0, 0, -3.4);
  noz.rotation.x = Math.PI / 2;
  g.add(noz);
  return { group: g, hatch, flame, glow, rings };
}
