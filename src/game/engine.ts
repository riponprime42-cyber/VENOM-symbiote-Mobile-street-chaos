import * as THREE from "three";
import { audio } from "./audio";
import { getSkin, MISSIONS, type SkinDef } from "./catalog";
import { createCutscenes, type CutsceneScript } from "./cutscenes";
import { Beam, Particles, Rings } from "./fx";
import { InputState, type ActionName } from "./input";
import { buildBlob, buildKnull, buildNPC, buildOfficer, buildPlayerHuman, buildVenom, buildVenom1Human, VENOM1_LOOK, type BlobModel, type KnullModel } from "./models/characters";
import {
  B, GRID, WORLD_LIMIT, buildCity, buildHome, buildOutskirts, buildSpace, buildWorldOfVenom,
  type AABB, type CityStage, type HomeStage, type OutskirtsStage, type Stage,
} from "./models/environment";
import { newPose, poseRig, type Pose, type Rig } from "./models/rig";
import { buildCar, buildPoliceCar, buildSpaceship, type CarType, type PoliceCarModel, type ShipModel } from "./models/vehicles";
import { makeGlowSprite, rng } from "./models/util";
import type { CardInfo, EngineCallbacks, HudSnap } from "./types";

export type StageId = "outskirts" | "home" | "city" | "space" | "world";
type Mode = "boot" | "cutscene" | "home" | "city" | "boss" | "end";

// ----------------------------------------------------------------- entity types
interface NPC {
  rig: Rig; pose: Pose; state: "walk" | "flee" | "eaten" | "dead";
  hp: number; tgt: THREE.Vector3; speed: number; timer: number; vel: THREE.Vector3;
  eatT: number; deadT: number; fall: number; respawn: number; axis: "x" | "z"; lat: number; yaw: number; alive: boolean;
}
interface Officer {
  rig: Rig; pose: Pose; active: boolean; hp: number; shootCd: number; vel: THREE.Vector3;
  dead: boolean; deadT: number; fall: number; yaw: number;
}
interface PCar {
  m: PoliceCarModel; active: boolean; state: "drive" | "parked" | "wreck"; hp: number; axis: "x" | "z"; dir: number;
  speed: number; lastNode: string; aboard: number; wreckT: number; vy: number; ramCd: number; yaw: number; spin: number;
}
interface TCar {
  g: THREE.Group; axis: "x" | "z"; dir: number; lane: number; u: number; base: number; speed: number;
  hp: number; state: "drive" | "wreck" | "gone"; vy: number; spin: number; t: number; yaw: number;
}
type Target =
  | { kind: "npc"; o: NPC } | { kind: "off"; o: Officer } | { kind: "pcar"; o: PCar }
  | { kind: "tcar"; o: TCar } | { kind: "boss" };

interface Boss {
  active: boolean; hp: number; max: number; state: string; t: number; cd: number; n: number; hitDone: boolean;
  vy: number; hitFlash: number; phase2: boolean; dashDir: THREE.Vector3; yaw: number; hitT: number;
  leapFrom: THREE.Vector3; leapTo: THREE.Vector3;
}

export interface PlayerActor {
  group: THREE.Group; human: Rig; venom: Rig; pose: Pose; form: "human" | "venom"; aura: THREE.Mesh; shell: THREE.Mesh;
}
export interface Venom1Actor {
  group: THREE.Group; human: Rig; venom: Rig; hPose: Pose; vPose: Pose; form: "human" | "venom";
}

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angLerp = (a: number, b: number, k: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};
const tick = () => new Promise<void>((r) => setTimeout(r, 25));

export interface EngineOpts {
  container: HTMLElement;
  fadeEl: HTMLElement;
  flashEl: HTMLElement;
  cb: EngineCallbacks;
  skinId: string;
}

export class GameEngine {
  // --- core
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
  input = new InputState();
  cb: EngineCallbacks;
  opts: EngineOpts;
  hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
  sun = new THREE.DirectionalLight(0xffffff, 1);
  pl: THREE.PointLight[] = [new THREE.PointLight(0xffffff, 0, 10), new THREE.PointLight(0xffffff, 0, 10)];
  fog = new THREE.FogExp2(0x000000, 0.01);
  stages = {} as Record<StageId, Stage>;
  city!: CityStage; home!: HomeStage; outskirts!: OutskirtsStage;
  stageId: StageId = "city";
  colliders: AABB[] = [];
  mode: Mode = "boot";
  time = 0;
  dt = 0.016;
  paused = false;
  private raf = 0;
  private last = 0;
  private disposed = false;
  private ro?: ResizeObserver;
  private shake = 0;
  private camPos = V3();
  private camLook = V3();
  private camInit = false;
  private hudT = 0;

  // --- fx
  sparks = new Particles(900, 0.5);
  smoke = new Particles(500, 2.2);
  rings = new Rings(8);
  beams: Beam[] = [];
  private tracers: { b: Beam; t: number }[] = [];
  gameGroup = new THREE.Group();

  // --- actors
  player!: PlayerActor;
  v1!: Venom1Actor;
  knull!: KnullModel;
  pod!: ShipModel;
  blob!: BlobModel;
  skin: SkinDef;

  // --- player state
  camYaw = Math.PI;
  camPitch = 0.35;
  ps = {
    vel: V3(), vy: 0, grounded: true, yaw: Math.PI, hp: 120, maxHp: 120, invuln: 0, hitT: 0, eatT: 0, lashT: 0,
    combo: 0, comboT: 0, dashT: 0, slamming: false, atk: { active: false, t: 0, dur: 0.4, type: 0, applied: true },
    cd: { eat: 0, lash: 0, leap: 0, claw: 0, transform: 0 }, cdMax: { eat: 0.9, lash: 1.8, leap: 1.5, claw: 0.3, transform: 1.2 },
    lashBeam: 0, power: 0,
  };

  // --- world entities
  npcs: NPC[] = [];
  officers: Officer[] = [];
  pcars: PCar[] = [];
  tcars: TCar[] = [];
  orbs: { m: THREE.Group; t: number }[] = [];
  boss: Boss = {
    active: false, hp: 0, max: 700, state: "idle", t: 0, cd: 2, n: 0, hitDone: false, vy: 0, hitFlash: 0, phase2: false,
    dashDir: V3(), yaw: 0, hitT: 0, leapFrom: V3(), leapTo: V3(),
  };
  private orbT = 8;

  // --- wanted / missions
  heat = 0;
  lastCrime = -99;
  private zeroT = 0;
  private policeCd = 2;
  missionIndex = 0;
  progress: Record<string, number> = {};
  eaten = 0;
  private prompt: string | null = null;
  private sirenT = 0;
  private trans: { t: number; phase: number; mid: () => void } | null = null;
  private doorCd = 0;

  // --- cutscenes
  scripts!: Record<string, CutsceneScript>;
  cut: { script: CutsceneScript; t: number } | null = null;
  private lastSub = "";

  constructor(opts: EngineOpts) {
    this.opts = opts;
    this.cb = opts.cb;
    this.skin = getSkin(opts.skinId);
  }

  // ================================================================ INIT
  async init(progress: (p: number, msg: string) => void) {
    const { container } = this.opts;
    progress(0.04, "Booting symbiote core…");
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: dpr < 2, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(dpr, 1.75));
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none;";
    container.appendChild(this.renderer.domElement);
    this.scene.fog = this.fog;
    this.scene.add(this.hemi, this.sun, ...this.pl);
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    await this.tk();

    progress(0.12, "Growing the city streets…");
    this.city = buildCity();
    await this.tk();
    progress(0.26, "Building the 2026 crash site…");
    this.outskirts = buildOutskirts();
    await this.tk();
    progress(0.36, "Furnishing your house…");
    this.home = buildHome();
    await this.tk();
    progress(0.46, "Charting deep space & the World of Venom…");
    const space = buildSpace();
    const world = buildWorldOfVenom();
    this.stages = { outskirts: this.outskirts, home: this.home, city: this.city, space, world };
    for (const s of Object.values(this.stages)) this.scene.add(s.group);
    await this.tk();

    progress(0.58, "Binding Venom & Venom 1 models…");
    this.buildActors();
    await this.tk();
    progress(0.7, "Spawning pedestrians, traffic & police…");
    this.buildEntities();
    this.scene.add(this.gameGroup, this.sparks.points, this.smoke.points, this.rings.group);
    for (let i = 0; i < 8; i++) {
      const b = new Beam(i < 2 ? 0x8b5cf6 : 0xffe9a0, 0.07);
      this.beams.push(b);
      this.scene.add(b.mesh);
    }
    this.scripts = createCutscenes(this);
    await this.tk();

    progress(0.86, "Compiling shaders…");
    for (const id of ["space", "world", "outskirts", "home", "city"] as StageId[]) {
      this.setStage(id);
      this.renderer.compile(this.scene, this.camera);
      await this.tk();
    }
    progress(1, "Symbiote ready.");
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private async tk() {
    await tick();
    if (this.disposed) throw new Error("disposed");
  }

  private resize() {
    const el = this.opts.container;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 76 : 60;
    this.camera.updateProjectionMatrix();
  }

  private buildActors() {
    const human = buildPlayerHuman();
    const venom = buildVenom(this.skin, 3);
    venom.root.visible = false;
    const group = new THREE.Group();
    group.add(human.root, venom.root);
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff2255, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    aura.scale.set(1, 1.6, 1);
    aura.position.y = 1.9;
    aura.visible = false;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.2, metalness: 0.4, emissive: 0x6d28d9, emissiveIntensity: 0.3 }));
    shell.scale.set(0.55, 1.0, 0.4);
    shell.position.y = 1.3;
    shell.visible = false;
    group.add(aura, shell);
    this.scene.add(group);
    this.player = { group, human, venom, pose: newPose(), form: "human", aura, shell };

    const vh = buildVenom1Human();
    const vv = buildVenom(VENOM1_LOOK, 9);
    vv.root.visible = false;
    const vg = new THREE.Group();
    vg.add(vh.root, vv.root);
    vg.visible = false;
    this.scene.add(vg);
    this.v1 = { group: vg, human: vh, venom: vv, hPose: newPose(), vPose: newPose(), form: "human" };

    this.knull = buildKnull();
    this.knull.group.visible = false;
    this.scene.add(this.knull.group);

    this.pod = buildSpaceship();
    this.pod.group.visible = false;
    this.scene.add(this.pod.group);

    this.blob = buildBlob();
    this.blob.group.visible = false;
    this.scene.add(this.blob.group);
  }

  private buildEntities() {
    // pedestrians
    for (let i = 0; i < 26; i++) {
      const rig = buildNPC(i + 1);
      this.gameGroup.add(rig.root);
      const n: NPC = {
        rig, pose: newPose(), state: "walk", hp: 30, tgt: V3(), speed: 1.4 + Math.random() * 0.5, timer: 0, vel: V3(),
        eatT: 0, deadT: 0, fall: 0, respawn: 0, axis: "x", lat: 0, yaw: 0, alive: true,
      };
      this.placeNPC(n, true);
      this.npcs.push(n);
    }
    // officers pool
    for (let i = 0; i < 12; i++) {
      const rig = buildOfficer(i);
      rig.root.visible = false;
      this.gameGroup.add(rig.root);
      this.officers.push({ rig, pose: newPose(), active: false, hp: 45, shootCd: 1, vel: V3(), dead: false, deadT: 0, fall: 0, yaw: 0 });
    }
    // police cars pool
    for (let i = 0; i < 4; i++) {
      const m = buildPoliceCar();
      m.group.visible = false;
      this.gameGroup.add(m.group);
      this.pcars.push({ m, active: false, state: "drive", hp: 140, axis: "x", dir: 1, speed: 0, lastNode: "", aboard: 2, wreckT: 0, vy: 0, ramCd: 0, yaw: 0, spin: 0 });
    }
    // civilian traffic
    const r = rng(8);
    const colors = [0xc0392b, 0x2e86de, 0xf1c40f, 0xecf0f1, 0x27ae60, 0x8e44ad, 0xe67e22, 0x95a5a6, 0x1abc9c];
    const types: CarType[] = ["sedan", "suv", "van", "hatch"];
    for (let k = -GRID; k <= GRID; k++) {
      for (const axis of ["x", "z"] as const) {
        for (const dir of [1, -1]) {
          if (r() < 0.25) continue;
          const g = buildCar(colors[Math.floor(r() * colors.length)], types[Math.floor(r() * 4)]);
          this.gameGroup.add(g);
          const base = 7 + r() * 5;
          this.tcars.push({
            g, axis, dir, lane: k * B + dir * 3.4 * (axis === "x" ? 1 : -1), u: -170 + r() * 340, base, speed: base,
            hp: 90, state: "drive", vy: 0, spin: 0, t: 0, yaw: 0,
          });
        }
      }
    }
  }

  // ================================================================ STAGES & LIGHTING
  setStage(id: StageId) {
    this.stageId = id;
    for (const [k, s] of Object.entries(this.stages)) s.group.visible = k === id;
    const st = this.stages[id];
    const L = st.light;
    this.scene.background = new THREE.Color(L.bg);
    this.fog.color.setHex(L.bg);
    this.fog.density = L.fog;
    this.hemi.color.setHex(L.hemiSky);
    this.hemi.groundColor.setHex(L.hemiGround);
    this.hemi.intensity = L.hemiI;
    this.sun.color.setHex(L.dirColor);
    this.sun.intensity = L.dirI;
    this.sun.position.set(...L.dir);
    for (let i = 0; i < 2; i++) {
      const p = L.points?.[i];
      if (p) {
        this.pl[i].color.setHex(p.color);
        this.pl[i].intensity = p.intensity;
        this.pl[i].distance = p.dist;
        this.pl[i].position.set(...p.pos);
      } else this.pl[i].intensity = 0;
    }
    this.gameGroup.visible = id === "city";
    this.colliders = id === "city" ? this.city.buildings : id === "home" ? this.home.colliders : [];
    this.city.marker.visible = false;
  }

  setFade(v: number) {
    this.opts.fadeEl.style.opacity = String(clamp(v, 0, 1));
  }
  setFlash(v: number) {
    this.opts.flashEl.style.opacity = String(clamp(v, 0, 1));
  }
  card(c: CardInfo | null) {
    this.cb.onCard(c);
  }
  addShake(v: number) {
    this.shake = Math.max(this.shake, v);
  }
  toast(m: string) {
    this.cb.onToast(m);
  }
  /** Light the fx point light (explosions, power surges). */
  fxLight(pos: THREE.Vector3, color: number, intensity: number, dist = 60) {
    const l = this.pl[1];
    l.position.copy(pos);
    l.color.setHex(color);
    l.intensity = intensity;
    l.distance = dist;
  }

  camTo(pos: THREE.Vector3, look: THREE.Vector3, rate = 0) {
    if (rate <= 0 || !this.camInit) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.camInit = true;
    } else {
      const k = 1 - Math.exp(-rate * this.dt);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, k);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
  snapCam() {
    this.camInit = false;
  }

  // ================================================================ LOOP
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.dt = dt;
    if (!this.paused) this.update(dt);
    if (this.shake > 0.001) {
      const s = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    this.time += dt;
    this.stages[this.stageId].update?.(this.time, dt);
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.rings.update(dt);
    this.shake *= Math.exp(-5 * dt);
    // fx light fade
    this.pl[1].intensity *= Math.exp(-2.5 * dt);
    this.updateTracers(dt);

    if (this.cut) {
      this.updateCut(dt);
      return;
    }
    if (this.mode === "end" || this.mode === "boot") return;

    this.updateTransition(dt);
    const frozen = !!this.trans;
    this.updatePlayer(dt, frozen);
    if (this.mode === "city" || this.mode === "boss") {
      this.updateNPCs(dt);
      this.updateTraffic(dt);
      this.updateWanted(dt);
      this.updateOfficers(dt);
      this.updatePoliceCars(dt);
      if (this.mode === "boss") this.updateBoss(dt);
      this.updateOrbs(dt);
      this.updateMissionTriggers();
    } else if (this.mode === "home") {
      this.updateHomeTriggers(dt);
    }
    this.updateCamera(dt);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.emitHud();
    }
  }

  // ================================================================ CUTSCENES
  startCut(id: string) {
    const script = this.scripts[id];
    this.cut = { script, t: 0 };
    this.mode = "cutscene";
    this.input.reset();
    this.lastSub = "";
    this.cb.onCutscene(true, script.skippable);
    this.camInit = false;
    script.start();
  }
  private updateCut(dt: number) {
    const c = this.cut!;
    c.t += dt;
    c.script.update(Math.min(c.t, c.script.duration), dt);
    const sub = c.script.subs.find((s) => c.t >= s.t0 && c.t < s.t1);
    const key = sub ? sub.speaker + sub.text : "";
    if (key !== this.lastSub) {
      this.lastSub = key;
      this.cb.onSubtitle(sub ? { speaker: sub.speaker, text: sub.text, bn: sub.bn } : null);
    }
    if (c.t >= c.script.duration) this.endCut();
  }
  skipCut() {
    if (!this.cut) return;
    this.cut.script.update(this.cut.script.duration, 0.016);
    this.endCut();
  }
  private endCut() {
    const c = this.cut;
    if (!c) return;
    this.cut = null;
    this.cb.onSubtitle(null);
    this.cb.onCard(null);
    this.cb.onCutscene(false, false);
    c.script.finish();
  }

  // ---- hooks used by cutscene scripts
  startIntro() {
    audio.music("calm");
    this.startCut("intro");
  }
  beginHome() {
    this.mode = "home";
    this.setStage("home");
    this.setFade(0);
    const p = this.player;
    this.setForm("human", false);
    p.group.scale.setScalar(1);
    p.group.position.copy(this.home.standPos);
    p.pose.fall = 0;
    this.ps.yaw = 0;
    this.ps.vel.set(0, 0, 0);
    this.camYaw = 0.6;
    this.camPitch = 0.45;
    this.camInit = false;
    audio.music("calm");
    this.toast("Walk to the glowing front door");
  }
  startBoss() {
    this.mode = "boss";
    this.setStage("city");
    this.setFade(0);
    this.setFlash(0);
    const b = this.boss;
    Object.assign(b, { active: true, hp: b.max, state: "run", t: 0, cd: 2.5, n: 0, hitDone: false, vy: 0, hitFlash: 0, phase2: false, hitT: 0 });
    const v = this.v1;
    v.group.visible = true;
    v.form = "venom";
    v.human.root.visible = false;
    v.venom.root.visible = true;
    v.group.scale.setScalar(1);
    this.ps.hp = this.ps.maxHp;
    this.clearPolice();
    this.heat = 0;
    this.camInit = false;
    audio.music("boss");
    this.toast("DEFEAT VENOM 1!");
  }
  startEndingFromKill() {
    this.startCut("ending");
  }
  finishGame() {
    this.mode = "end";
    this.event("defeatV1");
    this.cb.onEnding();
  }

  // ================================================================ FORM / SKIN
  setSkin(id: string) {
    this.skin = getSkin(id);
    const p = this.player;
    p.group.remove(p.venom.root);
    p.venom = buildVenom(this.skin, 3);
    p.venom.root.visible = p.form === "venom";
    p.group.add(p.venom.root);
  }
  setForm(f: "human" | "venom", fx = true) {
    const p = this.player;
    p.form = f;
    p.human.root.visible = f === "human";
    p.venom.root.visible = f === "venom";
    if (fx) {
      const pos = p.group.position;
      this.sparks.burst(pos.x, pos.y + 1.3, pos.z, 50, 7, f === "venom" ? this.skin.glow : 0xffffff, 0.8, 0);
      this.rings.spawn(pos.x, pos.y, pos.z, this.skin.glow, 7, 0.6);
      audio.sfx("transform");
      this.addShake(0.35);
      if (navigator.vibrate) navigator.vibrate(60);
    }
  }
  activeRig(): Rig {
    return this.player.form === "venom" ? this.player.venom : this.player.human;
  }

  // ================================================================ COLLISION
  resolve(pos: THREE.Vector3, r: number) {
    for (const b of this.colliders) {
      if (pos.y > b.h) continue;
      const cx = clamp(pos.x, b.minX, b.maxX);
      const cz = clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (r - d);
          pos.z += (dz / d) * (r - d);
        } else {
          const l = pos.x - b.minX, rr = b.maxX - pos.x, t = pos.z - b.minZ, bt = b.maxZ - pos.z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) pos.x = b.minX - r;
          else if (m === rr) pos.x = b.maxX + r;
          else if (m === t) pos.z = b.minZ - r;
          else pos.z = b.maxZ + r;
        }
      }
    }
    if (this.stageId === "home") {
      const bd = this.home.bounds;
      pos.x = clamp(pos.x, bd.minX, bd.maxX);
      pos.z = clamp(pos.z, bd.minZ, bd.maxZ);
    } else if (this.stageId === "city") {
      pos.x = clamp(pos.x, -WORLD_LIMIT, WORLD_LIMIT);
      pos.z = clamp(pos.z, -WORLD_LIMIT, WORLD_LIMIT);
    }
  }

  // ================================================================ PLAYER
  private updatePlayer(dt: number, frozen: boolean) {
    const p = this.player;
    const s = this.ps;
    const pos = p.group.position;
    const venom = p.form === "venom";
    for (const k of Object.keys(s.cd) as (keyof typeof s.cd)[]) s.cd[k] = Math.max(0, s.cd[k] - dt);
    s.invuln = Math.max(0, s.invuln - dt);
    s.hitT = Math.max(0, s.hitT - dt);
    s.comboT = Math.max(0, s.comboT - dt);
    s.dashT = Math.max(0, s.dashT - dt);
    s.eatT = Math.max(0, s.eatT - dt);
    s.lashT = Math.max(0, s.lashT - dt);
    s.lashBeam = Math.max(0, s.lashBeam - dt);
    if (s.comboT <= 0) s.combo = 0;
    if (!venom && s.hp < s.maxHp && this.mode !== "boss") s.hp = Math.min(s.maxHp, s.hp + 2 * dt);

    // actions
    for (const a of this.input.take()) if (!frozen) this.doAction(a);

    // movement
    const sp = (venom ? 9.4 : 5.2) * (venom ? 0.85 + this.skin.stats.speed * 0.03 : 1);
    let mx = frozen ? 0 : this.input.moveX;
    let my = frozen ? 0 : this.input.moveY;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    const dx = fx * my + rx * mx;
    const dz = fz * my + rz * mx;
    const busy = s.eatT > 0.3 || (s.atk.active && s.atk.type === 2 && s.atk.t < s.atk.dur * 0.7);
    if (s.dashT > 0) {
      // dashing: velocity stays
    } else {
      const k = 1 - Math.exp(-(s.grounded ? 12 : 3) * dt);
      const f = busy ? 0.3 : 1;
      s.vel.x += (dx * sp * f - s.vel.x) * k;
      s.vel.z += (dz * sp * f - s.vel.z) * k;
    }
    pos.x += s.vel.x * dt;
    pos.z += s.vel.z * dt;
    // vertical
    s.vy -= 32 * dt;
    pos.y += s.vy * dt;
    if (pos.y <= 0) {
      if (!s.grounded && s.vy < -9) this.land();
      pos.y = 0;
      s.vy = 0;
      s.grounded = true;
    } else if (pos.y > 0.05) s.grounded = false;
    this.resolve(pos, venom ? 0.7 : 0.4);

    // facing
    const spd = Math.hypot(s.vel.x, s.vel.z);
    if (spd > 0.5) s.yaw = angLerp(s.yaw, Math.atan2(s.vel.x, s.vel.z), 1 - Math.exp(-14 * dt));
    p.group.rotation.y = s.yaw;

    // claw timeline
    if (s.atk.active) {
      s.atk.t += dt;
      if (!s.atk.applied && s.atk.t >= s.atk.dur * 0.4) {
        s.atk.applied = true;
        this.applyClaw(s.atk.type);
      }
      if (s.atk.t >= s.atk.dur) s.atk.active = false;
    }

    // pose
    const po = p.pose;
    po.speed = s.grounded ? spd : 0;
    po.air = s.grounded ? 0 : 1;
    po.atk = s.atk.active ? s.atk.t / s.atk.dur : 0;
    po.atkType = s.atk.type;
    po.eat = s.eatT > 0 ? 1 - s.eatT / 0.65 : 0;
    po.lash = s.lashT > 0 ? Math.sin(Math.PI * (1 - s.lashT / 0.35)) : 0;
    po.hit = s.hitT / 0.25;
    po.flare = clamp(spd / 14 + (s.atk.active ? 0.8 : 0) + (s.dashT > 0 ? 1 : 0), 0, 2);
    po.fall = 0;
    poseRig(this.activeRig(), this.time, po);
    if (s.lashBeam <= 0) this.beams[0].hide();
    p.aura.visible = s.power > 0;
  }

  private land() {
    const s = this.ps;
    const pos = this.player.group.position;
    if (s.slamming) {
      s.slamming = false;
      this.rings.spawn(pos.x, 0, pos.z, this.skin.glow, 9, 0.6);
      this.sparks.burst(pos.x, 0.3, pos.z, 40, 9, this.skin.glow, 0.7, 10);
      audio.sfx("slam");
      this.addShake(0.5);
      this.areaHit(pos, 7, 42 * this.dmgMul(), true);
    } else if (this.player.form === "venom") {
      this.sparks.burst(pos.x, 0.2, pos.z, 10, 4, 0x888899, 0.4, 8);
    }
  }

  dmgMul() {
    return 0.8 + this.skin.stats.power * 0.04;
  }

  hurtPlayer(dmg: number, from?: THREE.Vector3, kb = 0) {
    const s = this.ps;
    if (s.invuln > 0 || this.trans || this.cut) return;
    if (this.player.form === "venom") dmg *= clamp(0.62 - this.skin.stats.armor * 0.03, 0.25, 0.7);
    s.hp -= dmg;
    s.hitT = 0.25;
    s.invuln = 0.4;
    audio.sfx("hurt");
    this.addShake(0.12);
    if (navigator.vibrate) navigator.vibrate(25);
    if (from && kb > 0) {
      const d = this.player.group.position.clone().sub(from).setY(0).normalize();
      s.vel.x += d.x * kb;
      s.vel.z += d.z * kb;
    }
    if (s.hp <= 0) this.playerDied();
  }

  private playerDied() {
    if (this.trans) return;
    this.toast("The symbiote is rebuilding you…");
    this.fadeTo(() => {
      const s = this.ps;
      s.hp = s.maxHp;
      s.vel.set(0, 0, 0);
      s.vy = 0;
      if (this.mode === "boss") {
        this.player.group.position.set(this.city.plaza.x - 14, 0, this.city.plaza.z);
        this.boss.state = "run";
        this.boss.cd = 2;
        this.boss.t = 0;
        this.boss.n = 0;
      } else {
        this.player.group.position.copy(this.city.homeSpawn);
        this.clearPolice();
        this.heat = 0;
      }
      this.camInit = false;
    });
  }

  private fadeTo(mid: () => void) {
    this.trans = { t: 0, phase: 0, mid };
  }
  private updateTransition(dt: number) {
    const t = this.trans;
    if (!t) return;
    t.t += dt;
    if (t.phase === 0) {
      this.setFade(t.t / 0.5);
      if (t.t >= 0.5) {
        t.mid();
        t.phase = 1;
        t.t = 0;
      }
    } else {
      this.setFade(1 - t.t / 0.6);
      if (t.t >= 0.6) {
        this.setFade(0);
        this.trans = null;
      }
    }
  }

  // ================================================================ ABILITIES
  private doAction(a: ActionName) {
    const s = this.ps;
    const venom = this.player.form === "venom";
    if (a === "transform") {
      if (s.cd.transform > 0) return;
      s.cd.transform = s.cdMax.transform;
      this.setForm(venom ? "human" : "venom");
      if (!venom) this.event("transform");
      return;
    }
    if (!venom) {
      this.toast("Tap TRANSFORM to become Venom first!");
      return;
    }
    if (s.cd[a] > 0) return;
    switch (a) {
      case "eat": this.doEat(); break;
      case "lash": this.doLash(); break;
      case "leap": this.doLeap(); break;
      case "claw": this.doClaw(); break;
    }
  }

  private faceTarget(t: THREE.Vector3) {
    const pos = this.player.group.position;
    this.ps.yaw = Math.atan2(t.x - pos.x, t.z - pos.z);
    this.player.group.rotation.y = this.ps.yaw;
  }

  private mouthPos(): THREE.Vector3 {
    const pos = this.player.group.position;
    const sc = this.player.group.scale.x * this.skin.scale;
    return V3(pos.x + Math.sin(this.ps.yaw) * 0.9 * sc, pos.y + 2.4 * sc, pos.z + Math.cos(this.ps.yaw) * 0.9 * sc);
  }

  private doEat() {
    const s = this.ps;
    const pos = this.player.group.position;
    let best: NPC | null = null;
    let bd = 4.2;
    for (const n of this.npcs) {
      if (!n.alive || n.state === "eaten" || n.state === "dead") continue;
      const d = n.rig.root.position.distanceTo(pos);
      if (d < bd) { bd = d; best = n; }
    }
    s.eatT = 0.65;
    s.cd.eat = best ? s.cdMax.eat : 0.45;
    if (!best) {
      audio.sfx("claw");
      return;
    }
    this.faceTarget(best.rig.root.position);
    best.state = "eaten";
    best.eatT = 0;
    audio.sfx("eat");
    this.sparks.burst(best.rig.root.position.x, 1.2, best.rig.root.position.z, 24, 4, this.skin.glow, 0.6, 0);
    s.hp = Math.min(s.maxHp, s.hp + 14);
    this.eaten++;
    this.crime(30);
    this.alarm(pos, 30);
    this.event("eat");
    if (navigator.vibrate) navigator.vibrate(40);
  }

  /** all valid hit targets */
  private targets(): Target[] {
    const r: Target[] = [];
    for (const n of this.npcs) if (n.alive && n.state !== "eaten" && n.state !== "dead") r.push({ kind: "npc", o: n });
    for (const o of this.officers) if (o.active && !o.dead) r.push({ kind: "off", o });
    for (const c of this.pcars) if (c.active && c.state !== "wreck") r.push({ kind: "pcar", o: c });
    for (const c of this.tcars) if (c.state === "drive") r.push({ kind: "tcar", o: c });
    if (this.boss.active && this.boss.state !== "dying") r.push({ kind: "boss" });
    return r;
  }
  private posOf(t: Target): THREE.Vector3 {
    switch (t.kind) {
      case "npc": return t.o.rig.root.position;
      case "off": return t.o.rig.root.position;
      case "pcar": return t.o.m.group.position;
      case "tcar": return t.o.g.position;
      case "boss": return this.v1.group.position;
    }
  }

  hurt(t: Target, dmg: number, from: THREE.Vector3, kb: number) {
    const pos = this.posOf(t);
    const dir = pos.clone().sub(from).setY(0);
    if (dir.lengthSq() < 0.001) dir.set(Math.sin(this.ps.yaw), 0, Math.cos(this.ps.yaw));
    dir.normalize();
    this.sparks.burst(pos.x, pos.y + 1.2, pos.z, 8, 4, 0xffffff, 0.35, 6);
    switch (t.kind) {
      case "npc": {
        const n = t.o;
        n.hp -= dmg;
        n.vel.addScaledVector(dir, kb);
        if (n.hp <= 0) {
          n.state = "dead";
          n.deadT = 0;
          this.crime(15);
          this.alarm(pos, 22);
          audio.sfx("hit");
        } else if (n.state !== "flee") { n.state = "flee"; n.timer = 5; }
        break;
      }
      case "off": {
        const o = t.o;
        o.hp -= dmg;
        o.vel.addScaledVector(dir, kb);
        o.rig.root.position.addScaledVector(dir, 0.4);
        if (o.hp <= 0) {
          o.dead = true;
          o.deadT = 0;
          this.crime(10);
          this.event("officers");
          audio.sfx("hit");
        }
        break;
      }
      case "pcar": {
        const c = t.o;
        c.hp -= dmg;
        c.m.group.position.addScaledVector(dir, Math.min(kb, 1.2) * 0.3);
        if (c.hp <= 0) this.wreckPolice(c);
        break;
      }
      case "tcar": {
        const c = t.o;
        c.hp -= dmg;
        c.speed *= 0.4;
        if (c.hp <= 0) this.wreckTraffic(c);
        break;
      }
      case "boss": {
        const b = this.boss;
        if (b.state === "dying") return;
        b.hp -= dmg;
        b.hitFlash = 1;
        b.hitT = 0.25;
        this.v1.group.position.addScaledVector(dir, 0.35);
        audio.sfx("hit");
        break;
      }
    }
  }

  private wreckPolice(c: PCar) {
    c.state = "wreck";
    c.vy = 11;
    c.spin = (Math.random() - 0.5) * 6;
    c.wreckT = 0;
    c.aboard = 0;
    const p = c.m.group.position;
    this.sparks.burst(p.x, 1, p.z, 60, 11, 0xff7a1a, 1, 8);
    this.smoke.burst(p.x, 1, p.z, 20, 3, 0x777777, 1.6, -1);
    this.rings.spawn(p.x, 0, p.z, 0xff8a30, 9, 0.6);
    this.fxLight(V3(p.x, 3, p.z), 0xff7a1a, 200, 50);
    audio.sfx("boom");
    this.addShake(0.4);
    this.crime(25);
    this.event("cruisers");
  }
  private wreckTraffic(c: TCar) {
    c.state = "wreck";
    c.vy = 9;
    c.spin = (Math.random() - 0.5) * 8;
    c.t = 0;
    const p = c.g.position;
    this.sparks.burst(p.x, 1, p.z, 40, 9, 0xff9a3a, 0.9, 8);
    this.smoke.burst(p.x, 1, p.z, 12, 3, 0x777777, 1.4, -1);
    audio.sfx("crash");
    this.addShake(0.3);
    this.crime(12);
    this.event("cars");
  }

  areaHit(center: THREE.Vector3, radius: number, dmg: number, all = false): number {
    let hits = 0;
    const f = V3(Math.sin(this.ps.yaw), 0, Math.cos(this.ps.yaw));
    for (const t of this.targets()) {
      const p = this.posOf(t);
      const d = p.clone().sub(center).setY(0);
      const dist = d.length();
      const reach = t.kind === "pcar" || t.kind === "tcar" ? radius + 1.6 : t.kind === "boss" ? radius + 1.2 : radius;
      if (dist > reach) continue;
      if (!all && dist > 0.8 && d.normalize().dot(f) < -0.15) continue;
      this.hurt(t, dmg, center, all ? 8 : 5);
      hits++;
      this.event("claw");
    }
    return hits;
  }

  private doClaw() {
    const s = this.ps;
    const pos = this.player.group.position;
    if (!s.grounded) {
      // airborne slam
      s.slamming = true;
      s.vy = -28;
      s.vel.x *= 0.2;
      s.vel.z *= 0.2;
      s.cd.claw = 0.5;
      audio.sfx("whoosh");
      return;
    }
    const n = s.comboT > 0 ? (s.combo + 1) % 3 : 0;
    s.combo = n;
    s.comboT = 1.1;
    s.atk = { active: true, t: 0, dur: n === 2 ? 0.55 : 0.36, type: n, applied: false };
    s.cd.claw = s.atk.dur * 0.85;
    // aim assist
    let bd = 6;
    let tp: THREE.Vector3 | null = null;
    for (const t of this.targets()) {
      const d = this.posOf(t).distanceTo(pos);
      if (d < bd) { bd = d; tp = this.posOf(t); }
    }
    if (tp) this.faceTarget(tp);
    s.vel.x += Math.sin(s.yaw) * 4;
    s.vel.z += Math.cos(s.yaw) * 4;
    audio.sfx("claw");
  }

  private applyClaw(type: number) {
    const pos = this.player.group.position;
    const sc = this.skin.scale;
    const heavy = type === 2;
    const center = pos.clone();
    const hits = this.areaHit(center, (heavy ? 5.6 : 4.4) * (0.9 + sc * 0.1), (heavy ? 34 : 18) * this.dmgMul(), heavy);
    if (heavy) {
      this.rings.spawn(pos.x + Math.sin(this.ps.yaw) * 2, 0, pos.z + Math.cos(this.ps.yaw) * 2, this.skin.glow, 6, 0.5);
      audio.sfx("slam");
      this.addShake(0.3);
    }
    const f = V3(Math.sin(this.ps.yaw), 0, Math.cos(this.ps.yaw));
    this.sparks.burst(pos.x + f.x * 2, 1.6, pos.z + f.z * 2, hits ? 18 : 6, 5, this.skin.glow, 0.4, 2);
  }

  private doLeap() {
    const s = this.ps;
    if (!s.grounded) return;
    const dir = V3(this.input.moveX, 0, 0);
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let dx = fx * this.input.moveY + rx * this.input.moveX;
    let dz = fz * this.input.moveY + rz * this.input.moveX;
    dir.set(dx, 0, dz);
    if (dir.length() < 0.2) dir.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    dir.normalize();
    dx = dir.x; dz = dir.z;
    s.vel.set(dx * 17, 0, dz * 17);
    s.vy = 15;
    s.grounded = false;
    s.dashT = 0.55;
    s.cd.leap = s.cdMax.leap;
    s.invuln = Math.max(s.invuln, 0.5);
    s.yaw = Math.atan2(dx, dz);
    audio.sfx("leap");
    const p = this.player.group.position;
    this.sparks.burst(p.x, 0.3, p.z, 20, 5, this.skin.glow, 0.5, 0);
    this.event("leap");
  }

  private doLash() {
    const s = this.ps;
    const pos = this.player.group.position;
    const sc = this.skin.scale;
    let best: Target | null = null;
    let bs = -1;
    const f = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    for (const t of this.targets()) {
      const d = this.posOf(t).clone().sub(pos).setY(0);
      const dist = d.length();
      if (dist > 22 || dist < 1.2) continue;
      const score = d.normalize().dot(f) * 1.0 - dist * 0.02;
      if (score > bs) { bs = score; best = t; }
    }
    s.lashT = 0.35;
    s.lashBeam = 0.35;
    s.cd.lash = best ? s.cdMax.lash : 0.7;
    audio.sfx("lash");
    const hand = V3(pos.x + Math.sin(s.yaw) * 0.6, pos.y + 1.8 * sc, pos.z + Math.cos(s.yaw) * 0.6);
    if (!best) {
      this.beams[0].set(hand, hand.clone().addScaledVector(f, 11), 0.08, 0.8);
      return;
    }
    const tp = this.posOf(best).clone();
    tp.y += best.kind === "tcar" || best.kind === "pcar" ? 1 : 1.3;
    this.faceTarget(tp);
    this.beams[0].set(hand, tp, 0.1, 0.95);
    this.event("lash");
    const heavy = best.kind === "pcar" || best.kind === "tcar" || best.kind === "boss";
    this.hurt(best, 20 * this.dmgMul(), pos, 0);
    if (best.kind === "npc" || best.kind === "off") {
      const tpos = this.posOf(best);
      const to = pos.clone().sub(tpos).setY(0);
      const len = to.length();
      to.normalize();
      if (best.kind === "npc") best.o.vel.addScaledVector(to, Math.max(0, len - 2.5) * 5);
      else best.o.vel.addScaledVector(to, Math.max(0, len - 2.5) * 5);
    } else if (heavy && best.kind !== "boss") {
      const to = this.posOf(best).clone().sub(pos).setY(0);
      const len = to.length();
      to.normalize();
      s.vel.addScaledVector(to, Math.min(16, len * 1.4));
      s.dashT = 0.3;
      s.invuln = Math.max(s.invuln, 0.3);
    }
  }

  // ================================================================ WANTED / POLICE
  crime(amount: number) {
    if (this.mode !== "city") return;
    this.heat = Math.min(125, this.heat + amount);
    this.lastCrime = this.time;
  }
  get wanted() {
    return this.heat <= 0 ? 0 : Math.min(5, Math.ceil(this.heat / 25));
  }
  alarm(pos: THREE.Vector3, radius: number) {
    for (const n of this.npcs) {
      if (!n.alive || n.state === "eaten" || n.state === "dead") continue;
      if (n.rig.root.position.distanceTo(pos) < radius) { n.state = "flee"; n.timer = 5 + Math.random() * 3; }
    }
  }

  private updateWanted(dt: number) {
    if (this.mode !== "city") return;
    if (this.time - this.lastCrime > 7 && this.heat > 0) this.heat = Math.max(0, this.heat - 3.6 * dt);
    const w = this.wanted;
    if (w >= 3) this.event("heat3");
    if (w === 0) {
      this.zeroT += dt;
      if (this.zeroT > 2.5) {
        if (this.pcars.some((c) => c.active) || this.officers.some((o) => o.active)) this.clearPolice();
        this.event("loseHeat");
      }
    } else this.zeroT = 0;
    this.policeCd -= dt;
    const want = w === 0 ? 0 : Math.min(4, w);
    const alive = this.pcars.filter((c) => c.active && c.state !== "wreck").length;
    if (alive < want && this.policeCd <= 0) {
      this.spawnPoliceCar();
      this.policeCd = 4.5;
    }
    this.sirenT -= dt;
    if (w > 0 && this.sirenT <= 0 && this.pcars.some((c) => c.active && c.state !== "wreck")) {
      audio.sfx("siren");
      this.sirenT = 0.7;
    }
  }

  clearPolice() {
    for (const c of this.pcars) { c.active = false; c.m.group.visible = false; }
    for (const o of this.officers) { o.active = false; o.rig.root.visible = false; }
  }

  private spawnPoliceCar() {
    const c = this.pcars.find((x) => !x.active);
    if (!c) return;
    const pp = this.player.group.position;
    for (let tries = 0; tries < 20; tries++) {
      const nx = (Math.floor(Math.random() * (GRID * 2 + 1)) - GRID) * B;
      const nz = (Math.floor(Math.random() * (GRID * 2 + 1)) - GRID) * B;
      const d = Math.hypot(nx - pp.x, nz - pp.z);
      if (d > 70 && d < 150) {
        c.m.group.position.set(nx, 0, nz);
        break;
      }
      if (tries === 19) c.m.group.position.set(nx, 0, nz);
    }
    Object.assign(c, { active: true, state: "drive", hp: 140, axis: "x", dir: 1, speed: 0, lastNode: "", aboard: 2, wreckT: 0, vy: 0, ramCd: 0 });
    c.m.group.visible = true;
    c.m.group.rotation.set(0, 0, 0);
  }

  private updatePoliceCars(dt: number) {
    const pp = this.player.group.position;
    for (const c of this.pcars) {
      if (!c.active) continue;
      const g = c.m.group;
      c.m.flash(this.time);
      c.ramCd -= dt;
      if (c.state === "wreck") {
        c.wreckT += dt;
        c.vy -= 24 * dt;
        g.position.y = Math.max(0, g.position.y + c.vy * dt);
        if (g.position.y <= 0) c.vy = Math.abs(c.vy) * 0.3 > 1 ? Math.abs(c.vy) * 0.3 : 0;
        g.rotation.y += c.spin * dt * (g.position.y > 0.1 ? 1 : 0.2);
        g.rotation.z = Math.min(0.5, c.wreckT * 0.8);
        if (Math.random() < 0.4) this.smoke.emit(g.position.x, 1.2, g.position.z, 0, 2, 0, 0x555555, 1.2, -0.5);
        if (Math.random() < 0.2) this.sparks.emit(g.position.x + (Math.random() - 0.5), 1, g.position.z, 0, 3, 0, 0xff6a1a, 0.5, 2);
        if (c.wreckT > 5) { c.active = false; g.visible = false; g.rotation.set(0, 0, 0); }
        continue;
      }
      const toP = pp.clone().sub(g.position).setY(0);
      const dist = toP.length();
      if (c.state === "parked") {
        c.speed = Math.max(0, c.speed - 30 * dt);
        if (dist > 45) c.state = "drive";
      } else {
        // road routing
        const nx = Math.round(g.position.x / B) * B;
        const nz = Math.round(g.position.z / B) * B;
        const key = `${nx},${nz}`;
        if (Math.abs(g.position.x - nx) < 1.6 && Math.abs(g.position.z - nz) < 1.6 && c.lastNode !== key) {
          c.lastNode = key;
          const dx = pp.x - g.position.x, dz = pp.z - g.position.z;
          let axis: "x" | "z" = Math.abs(dx) >= Math.abs(dz) ? "x" : "z";
          let dir = axis === "x" ? Math.sign(dx) : Math.sign(dz);
          if (dir === 0) dir = 1;
          const lim = GRID * B;
          const nextVal = (axis === "x" ? nx : nz) + dir * B;
          if (Math.abs(nextVal) > lim) {
            axis = axis === "x" ? "z" : "x";
            dir = axis === "x" ? Math.sign(dx) || 1 : Math.sign(dz) || 1;
            const nv = (axis === "x" ? nx : nz) + dir * B;
            if (Math.abs(nv) > lim) dir = -dir;
          }
          c.axis = axis;
          c.dir = dir;
          g.position.x = nx;
          g.position.z = nz;
        }
        const target = dist < 40 ? 11 : 20;
        c.speed += (target - c.speed) * Math.min(1, 2 * dt);
        if (dist < 14 && c.aboard > 0) {
          c.state = "parked";
          this.deployOfficers(c);
        }
        // lateral lock
        if (c.axis === "x") g.position.z += (nz - g.position.z) * Math.min(1, 6 * dt);
        else g.position.x += (nx - g.position.x) * Math.min(1, 6 * dt);
        const vx = c.axis === "x" ? c.dir : 0;
        const vz = c.axis === "z" ? c.dir : 0;
        g.position.x += vx * c.speed * dt;
        g.position.z += vz * c.speed * dt;
        c.yaw = angLerp(c.yaw, Math.atan2(vx, vz), 1 - Math.exp(-8 * dt));
        g.rotation.y = c.yaw;
        // ramming
        if (dist < 3 && c.ramCd <= 0 && c.speed > 4) {
          c.ramCd = 1.4;
          this.hurtPlayer(12, g.position, 10);
        }
      }
    }
  }

  private deployOfficers(c: PCar) {
    const g = c.m.group;
    for (let k = 0; k < c.aboard; k++) {
      const o = this.officers.find((x) => !x.active);
      if (!o) break;
      o.active = true;
      o.dead = false;
      o.hp = 45;
      o.fall = 0;
      o.shootCd = 1 + Math.random();
      o.vel.set(0, 0, 0);
      o.rig.root.visible = true;
      o.rig.root.scale.setScalar(1.02);
      o.rig.root.position.set(g.position.x + (k ? 2.6 : -2.6) * Math.cos(c.yaw), 0, g.position.z - (k ? 2.6 : -2.6) * Math.sin(c.yaw));
      this.resolve(o.rig.root.position, 0.4);
    }
    c.aboard = 0;
  }

  private updateOfficers(dt: number) {
    const pp = this.player.group.position;
    for (const o of this.officers) {
      if (!o.active) continue;
      const pos = o.rig.root.position;
      const p = o.pose;
      if (o.dead) {
        o.deadT += dt;
        o.fall = Math.min(1, o.deadT / 0.4);
        p.fall = o.fall;
        p.speed = 0;
        p.aim = false;
        poseRig(o.rig, this.time, p);
        if (o.deadT > 4) { o.active = false; o.rig.root.visible = false; }
        continue;
      }
      const to = pp.clone().sub(pos).setY(0);
      const dist = to.length();
      to.normalize();
      o.vel.multiplyScalar(Math.exp(-6 * dt));
      let speed = 0;
      if (dist > 11) {
        speed = 5.6;
        pos.addScaledVector(to, speed * dt);
      } else if (dist < 6) {
        speed = 3;
        pos.addScaledVector(to, -speed * dt);
      }
      pos.addScaledVector(o.vel, dt);
      this.resolve(pos, 0.4);
      o.yaw = angLerp(o.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-10 * dt));
      o.rig.root.rotation.y = o.yaw;
      o.shootCd -= dt;
      const aiming = dist < 26;
      if (aiming && o.shootCd <= 0 && this.mode !== "boss") {
        o.shootCd = 1.1 + Math.random() * 0.6;
        audio.sfx("shot");
        const from = V3(pos.x, 1.4, pos.z);
        const hit = Math.random() < 0.55 && this.ps.dashT <= 0;
        const to2 = V3(pp.x + (hit ? 0 : (Math.random() - 0.5) * 3), 1.3, pp.z);
        const tr = this.tracers.find((x) => x.t <= 0);
        const beam = this.beams[2 + (this.tracers.filter((x) => x.t > 0).length % 4)];
        if (tr) { tr.t = 0.08; tr.b = beam; }
        else this.tracers.push({ b: beam, t: 0.08 });
        beam.set(from, to2, 0.03, 1);
        if (hit) this.hurtPlayer(5, pos, 2);
      }
      p.aim = aiming;
      p.speed = speed;
      p.fall = 0;
      poseRig(o.rig, this.time, p);
    }
  }
  private updateTracers(dt: number) {
    for (const t of this.tracers) {
      if (t.t > 0) {
        t.t -= dt;
        if (t.t <= 0) t.b.hide();
      }
    }
  }

  // ================================================================ NPCs
  private placeNPC(n: NPC, anywhere = false) {
    const pp = this.player ? this.player.group.position : V3();
    for (let tries = 0; tries < 10; tries++) {
      const axis: "x" | "z" = Math.random() < 0.5 ? "x" : "z";
      const k = Math.floor(Math.random() * (GRID * 2 + 1)) - GRID;
      const side = Math.random() < 0.5 ? 8.6 : -8.6;
      const along = (Math.random() - 0.5) * 300;
      const lat = k * B + side;
      const x = axis === "x" ? along : lat;
      const z = axis === "x" ? lat : along;
      if (!anywhere && Math.hypot(x - pp.x, z - pp.z) < 45) continue;
      n.axis = axis;
      n.lat = lat;
      n.rig.root.position.set(x, 0, z);
      break;
    }
    n.state = "walk";
    n.hp = 30;
    n.alive = true;
    n.fall = 0;
    n.eatT = 0;
    n.deadT = 0;
    n.vel.set(0, 0, 0);
    n.rig.root.visible = true;
    n.rig.root.scale.setScalar(0.92 + Math.random() * 0.2);
    this.npcTarget(n);
  }
  private npcTarget(n: NPC) {
    const pos = n.rig.root.position;
    const cur = n.axis === "x" ? pos.x : pos.z;
    const next = clamp(cur + (Math.random() < 0.5 ? -1 : 1) * (15 + Math.random() * 40), -150, 150);
    if (n.axis === "x") n.tgt.set(next, 0, n.lat);
    else n.tgt.set(n.lat, 0, next);
  }

  private updateNPCs(dt: number) {
    const pp = this.player.group.position;
    const venom = this.player.form === "venom";
    const cam = this.camera.position;
    for (const n of this.npcs) {
      const pos = n.rig.root.position;
      const po = n.pose;
      if (!n.alive) {
        n.respawn -= dt;
        if (n.respawn <= 0) this.placeNPC(n);
        continue;
      }
      if (n.state === "eaten") {
        n.eatT += dt;
        const m = this.mouthPos();
        const k = Math.min(1, n.eatT / 0.5);
        pos.lerp(m, k * 0.25 + 0.05);
        n.rig.root.scale.setScalar(Math.max(0.05, (1 - k) * 0.95));
        po.flee = true;
        po.speed = 0;
        if (n.eatT > 0.55) { n.alive = false; n.rig.root.visible = false; n.respawn = 8; }
      } else if (n.state === "dead") {
        n.deadT += dt;
        po.flee = false;
        po.fall = Math.min(1, n.deadT / 0.4);
        po.speed = 0;
        pos.addScaledVector(n.vel, dt);
        n.vel.multiplyScalar(Math.exp(-5 * dt));
        if (n.deadT > 6) { n.alive = false; n.rig.root.visible = false; n.respawn = 6; }
      } else {
        const d = pos.distanceTo(pp);
        if (n.state === "walk" && venom && d < 10) { n.state = "flee"; n.timer = 5; }
        if (n.state === "flee") {
          n.timer -= dt;
          const away = pos.clone().sub(pp).setY(0);
          if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
          away.normalize();
          pos.addScaledVector(away, 6.4 * dt);
          n.yaw = angLerp(n.yaw, Math.atan2(away.x, away.z), 1 - Math.exp(-12 * dt));
          po.flee = true;
          po.speed = 6.4;
          if (n.timer <= 0 && d > 18) {
            n.state = "walk";
            // snap to the nearest sidewalk line
            const nearest = (v: number) => Math.round((v - 8.6) / B) * B + 8.6;
            n.axis = Math.random() < 0.5 ? "x" : "z";
            n.lat = n.axis === "x" ? nearest(pos.z) : nearest(pos.x);
            this.npcTarget(n);
            po.flee = false;
          }
        } else {
          po.flee = false;
          const to = n.tgt.clone().sub(pos).setY(0);
          const dist = to.length();
          if (dist < 1.5) this.npcTarget(n);
          else {
            to.normalize();
            pos.addScaledVector(to, n.speed * dt);
            n.yaw = angLerp(n.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-8 * dt));
          }
          po.speed = n.speed;
        }
        pos.addScaledVector(n.vel, dt);
        n.vel.multiplyScalar(Math.exp(-5 * dt));
        this.resolve(pos, 0.35);
        n.rig.root.rotation.y = n.yaw;
        po.fall = 0;
      }
      if (cam.distanceToSquared(pos) < 7000) poseRig(n.rig, this.time, po);
    }
  }

  // ================================================================ TRAFFIC
  private updateTraffic(dt: number) {
    const pp = this.player.group.position;
    for (const c of this.tcars) {
      const g = c.g;
      if (c.state === "gone") {
        c.t -= dt;
        if (c.t <= 0) {
          c.state = "drive";
          c.hp = 90;
          c.u = -170;
          c.speed = c.base;
          g.visible = true;
          g.rotation.set(0, c.yaw, 0);
        }
        continue;
      }
      if (c.state === "wreck") {
        c.t += dt;
        c.vy -= 26 * dt;
        g.position.y = Math.max(0, g.position.y + c.vy * dt);
        if (g.position.y <= 0) c.vy = c.vy < -4 ? -c.vy * 0.3 : 0;
        g.rotation.y += c.spin * dt * (g.position.y > 0.1 ? 1 : 0.1);
        g.rotation.z = Math.min(0.6, c.t);
        if (Math.random() < 0.3) this.smoke.emit(g.position.x, 1.2, g.position.z, 0, 2, 0, 0x444444, 1.2, -0.5);
        if (c.t > 4) { c.state = "gone"; c.t = 9; g.visible = false; }
        continue;
      }
      // brake for the player ahead
      const lx = c.axis === "x" ? c.u : c.lane;
      const lz = c.axis === "x" ? c.lane : c.u;
      const ax = c.axis === "x" ? c.dir : 0;
      const az = c.axis === "z" ? c.dir : 0;
      const rx = pp.x - lx, rz = pp.z - lz;
      const ahead = rx * ax + rz * az;
      const lateral = Math.abs(rx * az - rz * ax);
      let target = c.base;
      if (ahead > -1 && ahead < 10 && lateral < 2.6 && pp.y < 2) target = 0;
      c.speed += (target - c.speed) * Math.min(1, (target === 0 ? 5 : 1.2) * dt);
      c.u += c.dir * c.speed * dt;
      if (c.u > 175) c.u = -175;
      if (c.u < -175) c.u = 175;
      g.position.set(c.axis === "x" ? c.u : c.lane, 0, c.axis === "x" ? c.lane : c.u);
      c.yaw = Math.atan2(ax, az);
      g.rotation.y = c.yaw;
      // run over the player
      if (c.speed > 3 && Math.hypot(rx, rz) < 2.6 && pp.y < 1.4) {
        this.hurtPlayer(14, g.position, 12);
      }
    }
  }

  // ================================================================ BOSS
  private updateBoss(dt: number) {
    const b = this.boss;
    if (!b.active) return;
    const g = this.v1.group;
    const v = this.v1.venom;
    const pos = g.position;
    const pp = this.player.group.position;
    const po = this.v1.vPose;
    b.t += dt;
    b.cd -= dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt * 3);
    b.hitT = Math.max(0, b.hitT - dt);
    v.bodyMats[0].emissiveIntensity = 0.1 + b.hitFlash * 1.2 + (b.state === "dashw" || b.state === "leapw" || b.state === "lashw" ? 0.7 : 0);
    const to = pp.clone().sub(pos).setY(0);
    const dist = to.length();
    to.normalize();
    po.atk = 0; po.lash = 0; po.air = pos.y > 0.2 ? 1 : 0; po.roar = 0; po.flare = 0.3; po.hit = b.hitT / 0.25; po.speed = 0;
    const spdMul = b.phase2 ? 1.25 : 1;
    if (!b.phase2 && b.hp < b.max * 0.5) {
      b.phase2 = true;
      b.state = "roar";
      b.t = 0;
      audio.sfx("roar");
      this.addShake(0.5);
      this.toast("VENOM 1 IS ENRAGED!");
    }
    if (b.hp <= 0 && b.state !== "dying") {
      b.state = "dying";
      this.beams[1].hide();
      this.startCut("kill");
      return;
    }
    const face = () => { b.yaw = angLerp(b.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-10 * dt)); };
    switch (b.state) {
      case "roar":
        face();
        po.roar = Math.min(1, b.t * 3) * (b.t < 1.2 ? 1 : 0);
        po.flare = 2;
        if (b.t > 1.3) { b.state = "run"; b.cd = 1; }
        break;
      case "run": {
        face();
        po.speed = 7.6 * spdMul;
        if (dist > 3.2) pos.addScaledVector(to, 7.6 * spdMul * dt);
        if (dist < 3.8 && b.cd <= 0.6) { b.state = "combo"; b.t = 0; b.n = 0; b.hitDone = false; }
        else if (b.cd <= 0 && dist > 6) {
          const r = Math.random();
          b.t = 0;
          if (r < 0.38) { b.state = "dashw"; this.rings.spawn(pos.x, 0, pos.z, 0xff3030, 5, 0.7); }
          else if (r < 0.72) { b.state = "leapw"; }
          else { b.state = "lashw"; }
          b.hitDone = false;
        }
        break;
      }
      case "combo": {
        face();
        const hits = b.phase2 ? 4 : 3;
        const p = (b.t % 0.5) / 0.5;
        po.atk = p;
        po.atkType = b.n % 2;
        if (b.n === hits - 1) po.atkType = 2;
        if (p > 0.45 && !b.hitDone) {
          b.hitDone = true;
          if (dist < 4.4) this.hurtPlayer(b.n === hits - 1 ? 16 : 10, pos, 6);
          audio.sfx("claw");
        }
        if (p < 0.3) b.hitDone = false;
        const nn = Math.floor(b.t / 0.5);
        if (nn !== b.n) { b.n = nn; b.hitDone = false; }
        if (b.t > hits * 0.5) { b.state = "run"; b.cd = 1.6 + Math.random(); }
        break;
      }
      case "dashw":
        face();
        po.flare = 2;
        po.lash = Math.min(1, b.t / 0.6) * 0.6;
        if (b.t > 0.7) { b.state = "dash"; b.t = 0; b.dashDir.copy(to); b.hitDone = false; audio.sfx("leap"); }
        break;
      case "dash":
        po.speed = 20;
        po.flare = 2;
        pos.addScaledVector(b.dashDir, 22 * spdMul * dt);
        b.yaw = Math.atan2(b.dashDir.x, b.dashDir.z);
        if (!b.hitDone && dist < 3.2) {
          b.hitDone = true;
          this.hurtPlayer(20, pos, 14);
          audio.sfx("slam");
        }
        this.sparks.emit(pos.x, 1.5, pos.z, 0, 0.5, 0, VENOM1_LOOK.accent, 0.4, 0);
        if (b.t > 0.55) { b.state = "run"; b.cd = 2 + Math.random(); }
        break;
      case "leapw":
        face();
        po.atk = 0;
        if (b.t > 0.4) {
          b.state = "leap";
          b.t = 0;
          b.vy = 17;
          b.leapFrom.copy(pos);
          b.leapTo.copy(pp);
          audio.sfx("leap");
        }
        break;
      case "leap": {
        const air = 2 * 17 / 30;
        const k = Math.min(1, b.t / air);
        pos.x = b.leapFrom.x + (b.leapTo.x - b.leapFrom.x) * k;
        pos.z = b.leapFrom.z + (b.leapTo.z - b.leapFrom.z) * k;
        b.vy -= 30 * dt;
        pos.y = Math.max(0, pos.y + b.vy * dt);
        po.air = 1;
        b.yaw = angLerp(b.yaw, Math.atan2(b.leapTo.x - b.leapFrom.x, b.leapTo.z - b.leapFrom.z), 0.2);
        if (b.t > 0.2 && pos.y <= 0) {
          pos.y = 0;
          b.state = "run";
          b.cd = 1.8 + Math.random();
          this.rings.spawn(pos.x, 0, pos.z, 0xff3030, 10, 0.6);
          this.sparks.burst(pos.x, 0.4, pos.z, 40, 9, 0x22d3ee, 0.7, 9);
          this.addShake(0.5);
          audio.sfx("slam");
          if (dist < 5.5 && pp.y < 1.4) this.hurtPlayer(18, pos, 10);
        }
        break;
      }
      case "lashw": {
        face();
        po.lash = Math.min(1, b.t / 0.5);
        po.flare = 1.5;
        if (b.t > 0.5 && !b.hitDone) {
          b.hitDone = true;
          audio.sfx("lash");
          const hand = V3(pos.x, 2.4, pos.z);
          this.beams[1].set(hand, V3(pp.x, pp.y + 1.5, pp.z), 0.12, 0.95);
          if (dist < 20) {
            this.hurtPlayer(12, pos, 0);
            this.ps.vel.x -= to.x * 14;
            this.ps.vel.z -= to.z * 14;
          }
        }
        if (b.t > 0.85) { this.beams[1].hide(); b.state = "run"; b.cd = 1.5 + Math.random(); }
        break;
      }
    }
    pos.x = clamp(pos.x, -WORLD_LIMIT, WORLD_LIMIT);
    pos.z = clamp(pos.z, -WORLD_LIMIT, WORLD_LIMIT);
    this.resolve(pos, 1.0);
    g.rotation.y = b.yaw;
    poseRig(v, this.time, po);
  }

  private updateOrbs(dt: number) {
    if (this.mode !== "boss") {
      for (const o of this.orbs) o.m.visible = false;
      return;
    }
    this.orbT -= dt;
    const pp = this.player.group.position;
    const c = this.city.plaza;
    if (this.orbT <= 0 && this.orbs.filter((o) => o.m.visible).length < 2) {
      this.orbT = 10;
      let o = this.orbs.find((x) => !x.m.visible);
      if (!o) {
        const m = new THREE.Group();
        m.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff3355 })));
        m.add(makeGlowSprite(0xff3355, 3.2, 0.9));
        this.gameGroup.add(m);
        o = { m, t: 0 };
        this.orbs.push(o);
      }
      o.m.visible = true;
      o.m.position.set(c.x + (Math.random() - 0.5) * 30, 1.2, c.z + (Math.random() - 0.5) * 30);
    }
    for (const o of this.orbs) {
      if (!o.m.visible) continue;
      o.t += dt;
      o.m.position.y = 1.2 + Math.sin(o.t * 3) * 0.25;
      if (o.m.position.distanceTo(pp) < 2.2) {
        o.m.visible = false;
        this.ps.hp = Math.min(this.ps.maxHp, this.ps.hp + 40);
        audio.sfx("coin");
        this.sparks.burst(o.m.position.x, 1.2, o.m.position.z, 20, 4, 0xff3355, 0.6, 0);
      }
    }
  }

  // ================================================================ MISSIONS
  event(key: string, n = 1) {
    const m = MISSIONS[this.missionIndex];
    if (!m) return;
    const o = m.objectives.find((x) => x.key === key);
    if (!o) return;
    if (key === "loseHeat" && !(this.progress.heat3 >= 1)) return;
    if ((this.progress[key] ?? 0) >= o.target) return;
    this.progress[key] = Math.min(o.target, (this.progress[key] ?? 0) + n);
    if (m.objectives.every((x) => (this.progress[x.key] ?? 0) >= x.target)) {
      this.cb.onMissionDone({ id: m.id, title: m.title, reward: m.reward });
      audio.sfx("mission");
      this.missionIndex++;
      this.progress = {};
      const next = MISSIONS[this.missionIndex];
      if (next) this.toast(`NEW MISSION: ${next.title}`);
    }
  }

  private updateMissionTriggers() {
    const m = MISSIONS[this.missionIndex];
    const plazaOn = m?.id === "m8" && !(this.progress.meetV1 >= 1) && this.mode === "city";
    this.city.marker.visible = plazaOn;
    if (plazaOn) {
      this.city.marker.position.copy(this.city.plaza);
      if (this.player.group.position.distanceTo(this.city.plaza) < 11 && !this.trans) {
        this.event("meetV1");
        this.clearPolice();
        this.heat = 0;
        this.startCut("meet");
      }
    }
  }

  private updateHomeTriggers(dt: number) {
    this.doorCd -= dt;
    const d = this.player.group.position.distanceTo(this.home.door);
    this.home.doorMat.opacity = 0.7 + Math.sin(this.time * 4) * 0.25;
    if (d < 1.4 && !this.trans && this.doorCd <= 0) {
      this.fadeTo(() => {
        this.mode = "city";
        this.setStage("city");
        const p = this.player.group;
        p.position.copy(this.city.homeSpawn);
        this.ps.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.3;
        this.camInit = false;
        audio.music("city");
        this.event("leaveHome");
      });
    }
  }

  // ================================================================ CAMERA / HUD
  private updateCamera(dt: number) {
    const [dx, dy] = this.input.takeLook();
    this.camYaw -= dx * 0.0058;
    this.camPitch = clamp(this.camPitch + dy * 0.004, 0.06, 1.3);
    const venom = this.player.form === "venom";
    const sc = this.player.group.scale.x * (venom ? this.skin.scale : 1);
    const pos = this.player.group.position;
    const target = V3(pos.x, pos.y + (venom ? 2.0 : 1.5) * sc, pos.z);
    let dist = this.mode === "home" ? 4.2 : venom ? 9.5 * (0.8 + sc * 0.2) : 6.5;
    if (this.mode === "boss") dist += 2.5;
    const dir = V3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    if (this.stageId === "city") {
      for (let t = 0.15; t <= 1; t += 0.1) {
        const sx = target.x + dir.x * dist * t;
        const sy = target.y + dir.y * dist * t;
        const sz = target.z + dir.z * dist * t;
        if (this.colliders.some((b) => sy < b.h && sx > b.minX - 0.4 && sx < b.maxX + 0.4 && sz > b.minZ - 0.4 && sz < b.maxZ + 0.4)) {
          dist = Math.max(2, dist * (t - 0.1));
          break;
        }
      }
    }
    const cam = target.clone().addScaledVector(dir, dist);
    cam.y = Math.max(0.5, cam.y);
    if (this.mode === "home") {
      cam.x = clamp(cam.x, -4.4, 4.4);
      cam.z = clamp(cam.z, -3.7, 3.7);
      cam.y = Math.min(cam.y, 2.8);
    }
    this.camTo(cam, target, 18);
  }

  private emitHud() {
    const s = this.ps;
    const m = MISSIONS[this.missionIndex];
    const pos = this.player.group.position;
    let arrow: HudSnap["arrow"] = null;
    let tp: THREE.Vector3 | null = null;
    if (m?.id === "m1" && this.mode === "home") tp = this.home.door;
    if (m?.id === "m8" && !(this.progress.meetV1 >= 1) && this.mode === "city") tp = this.city.plaza;
    if (tp) {
      const dx = tp.x - pos.x, dz = tp.z - pos.z;
      const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
      const l = Math.hypot(dx, dz) || 1;
      arrow = { dist: Math.round(l), deg: (Math.atan2((dx * rx + dz * rz) / l, (dx * fx + dz * fz) / l) * 180) / Math.PI };
    }
    const cd = (k: keyof typeof s.cd) => (s.cdMax[k] > 0 ? clamp(s.cd[k] / s.cdMax[k], 0, 1) : 0);
    this.cb.onHud({
      mode: this.mode === "boss" ? "boss" : this.mode === "home" ? "home" : "city",
      form: this.player.form,
      hp: Math.max(0, s.hp),
      maxHp: s.maxHp,
      wanted: this.mode === "city" ? this.wanted : 0,
      cds: { eat: cd("eat"), lash: cd("lash"), leap: cd("leap"), claw: cd("claw"), transform: cd("transform") },
      mission: m
        ? {
            index: this.missionIndex + 1, total: MISSIONS.length, id: m.id, title: m.title, brief: m.brief, reward: m.reward,
            objectives: m.objectives.map((o) => ({ label: o.label, progress: this.progress[o.key] ?? 0, target: o.target })),
          }
        : null,
      boss: this.mode === "boss" ? { hp: Math.max(0, this.boss.hp), max: this.boss.max, name: "VENOM 1" } : null,
      arrow,
      combo: s.comboT > 0 ? s.combo + 1 : 0,
      eaten: this.eaten,
      prompt: this.prompt,
      siren: this.mode === "city" && this.wanted > 0,
    });
  }

  // ================================================================ LIFECYCLE
  setPaused(p: boolean) {
    this.paused = p;
    if (p) this.input.reset();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    audio.stop();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose?.();
    });
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
