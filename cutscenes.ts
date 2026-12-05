import * as THREE from "three";
import { audio } from "./audio";
import type { GameEngine } from "./engine";
import { OUT, SPACE, WORLD } from "./models/environment";
import { newPose, poseRig, type Pose } from "./models/rig";

export interface Sub {
  t0: number;
  t1: number;
  speaker: string;
  text: string;
  bn?: string;
}

export interface CutsceneScript {
  id: string;
  duration: number;
  skippable: boolean;
  subs: Sub[];
  start(): void;
  update(t: number, dt: number): void;
  finish(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => V(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

/** Builds the full set of scripted cutscenes: 2026 crash, home awakening, Venom 1 meeting, final kill, Knull ending. */
export function createCutscenes(e: GameEngine): Record<string, CutsceneScript> {
  let curCard = "";
  const setCard = (key: string, info: { title: string; sub?: string; big?: boolean } | null) => {
    const k = key + (info ? info.title : "");
    if (k !== curCard) {
      curCard = k;
      e.card(info);
    }
  };
  const fired = new Set<string>();
  const once = (k: string, fn: () => void) => {
    if (!fired.has(k)) {
      fired.add(k);
      fn();
    }
  };
  const reset = () => {
    curCard = "";
    fired.clear();
  };
  const pPose = (t: number, patch: Partial<Pose>) => {
    const p = e.player;
    Object.assign(p.pose, newPose(), patch);
    poseRig(e.activeRig(), t, p.pose);
  };
  const place = (g: THREE.Object3D, pos: THREE.Vector3, yaw: number) => {
    g.position.copy(pos);
    g.rotation.set(0, yaw, 0);
  };
  const hideActors = () => {
    e.v1.group.visible = false;
    e.knull.group.visible = false;
    e.blob.group.visible = false;
    e.pod.group.visible = false;
    e.player.shell.visible = false;
    e.player.aura.visible = false;
    for (const b of e.beams) b.hide();
  };

  // =====================================================================
  //  1) YEAR 2026: pod descends, player chases it, symbiote bonds, faints
  // =====================================================================
  const P0 = OUT.start;
  const C = OUT.crash;
  const podStart = V(0, 187, -150);
  const podEnd = V(C.x, 2, C.z);
  const Q = V(-3, 0, -22.5);
  const R = OUT.stop;
  const CRASH_T = 11.2;

  const intro: CutsceneScript = {
    id: "intro",
    duration: 40,
    skippable: true,
    subs: [
      { t0: 4.2, t1: 6.8, speaker: "YOU", text: "…What is that light?", bn: "ওটা কিসের আলো?" },
      { t0: 7.2, t1: 10.8, speaker: "YOU", text: "It's falling… toward the old quarry!", bn: "ওটা তো পুরোনো খাদের দিকে পড়ছে!" },
      { t0: 12.6, t1: 16, speaker: "YOU", text: "I have to see it with my own eyes.", bn: "আমাকে নিজের চোখে দেখতেই হবে।" },
      { t0: 23, t1: 26.5, speaker: "YOU", text: "What… is that thing?", bn: "এটা… কী?" },
      { t0: 27.8, t1: 31, speaker: "SYMBIOTE", text: "…host… found…", bn: "…বাহক… পাওয়া গেছে…" },
      { t0: 33.2, t1: 35.8, speaker: "YOU", text: "AAAGH—!", bn: "আআআ—!" },
    ],
    start() {
      reset();
      e.setStage("outskirts");
      e.outskirts.crater.visible = false;
      hideActors();
      e.setForm("human", false);
      const p = e.player;
      p.group.scale.setScalar(1);
      place(p.group, P0, Math.PI);
      e.pod.group.visible = false;
      e.pod.group.scale.setScalar(2);
      e.pod.flame.visible = true;
      e.pod.hatch.rotation.x = 0;
      e.pod.glow.visible = false;
      e.blob.group.position.copy(OUT.blob);
      e.setFade(1);
      e.setFlash(0);
      audio.music("calm");
    },
    update(t, dt) {
      const p = e.player;
      // fade + title card
      e.setFade(t < 3.4 ? 1 - smooth(0.2, 3.2, t) : smooth(38.2, 39.9, t));
      setCard("c", t > 0.6 && t < 3.9 ? { title: "YEAR 2026", sub: "OUTSKIRTS OF THE CITY · 11:47 PM", big: true } : null);

      // ---- pod descent & crash
      const crashed = t >= CRASH_T;
      if (t >= 4 && !crashed) {
        const s = clamp((t - 4) / (CRASH_T - 4), 0, 1);
        const pos = lerpV(podStart, podEnd, Math.pow(s, 1.25));
        e.pod.group.visible = true;
        e.pod.group.position.copy(pos);
        e.pod.group.lookAt(pos.clone().add(podEnd.clone().sub(podStart)));
        e.pod.flame.scale.set(1, 1, 1 + Math.sin(t * 40) * 0.12);
        if (dt > 0) {
          for (let i = 0; i < 3; i++) {
            e.sparks.emit(pos.x + (Math.random() - 0.5) * 3, pos.y + (Math.random() - 0.5) * 3, pos.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, 4 + Math.random() * 6, (Math.random() - 0.5) * 4, 0xff8a30, 1.2, 4);
          }
          e.smoke.emit(pos.x, pos.y, pos.z, 0, 0, 0, 0x6a4a3a, 2.2);
        }
        if (t > 5) once("whoosh", () => audio.sfx("whoosh"));
      }
      if (crashed) {
        e.pod.group.visible = true;
        e.pod.group.position.set(C.x, 1.0, C.z);
        e.pod.group.rotation.set(0.45, 0.4, 0.08);
        e.pod.flame.visible = false;
        e.pod.hatch.rotation.x = -smooth(23, 25.2, t) * 1.5;
        e.pod.glow.visible = t > 23.5;
        e.outskirts.crater.visible = true;
        once("crash", () => {
          e.addShake(1.1);
          e.sparks.burst(C.x, 3, C.z, 200, 22, 0xff7a1a, 1.6, 8);
          e.smoke.burst(C.x, 3, C.z, 60, 8, 0x886655, 3, -1);
          e.rings.spawn(C.x, 0, C.z, 0xffaa55, 60, 1.6);
          audio.sfx("crash");
        });
        e.fxLight(V(C.x, 6, C.z), 0xff7a1a, 500 * Math.max(0.15, 1 - (t - CRASH_T) * 0.05), 120);
        if (dt > 0 && Math.random() < 0.6) e.smoke.emit(C.x + (Math.random() - 0.5) * 3, 2, C.z + (Math.random() - 0.5) * 3, 0, 3, 0, 0x555555, 2.5, -0.3);
        e.setFlash(t < 12.6 ? Math.max(0, 1 - (t - CRASH_T) * 0.9) : 0);
      }

      // ---- player & camera per segment
      if (t < 12) {
        const look = t < 4 ? lerpV(V(10, 6, 0), podStart, smooth(1.5, 4, t)) : t < CRASH_T ? e.pod.group.position.clone() : V(C.x, 6, C.z);
        place(p.group, P0, Math.PI);
        pPose(t, { look: -0.5 * smooth(2, 4, t) * (t < 11.6 ? 1 : 0) });
        e.camTo(V(14, 1.5, 46), look, 0);
      } else if (t < 22.5) {
        const u = clamp((t - 12) / 10.5, 0, 1);
        const pos = lerpV(P0, Q, u);
        const dir = Q.clone().sub(P0).setY(0).normalize();
        place(p.group, pos, Math.atan2(dir.x, dir.z));
        pPose(t, { speed: 6.5 });
        e.camTo(pos.clone().addScaledVector(dir, -7.5).add(V(0, 3.1, 0)), pos.clone().addScaledVector(dir, 6).add(V(0, 1.4, 0)), 0);
      } else if (t < 31.5) {
        const u = smooth(22.5, 31, t);
        const pos = lerpV(Q, R, u);
        place(p.group, pos, Math.PI);
        pPose(t, { speed: t < 31 ? 1.5 : 0 });
        e.blob.group.visible = true;
        e.blob.group.position.copy(OUT.blob);
        e.blob.group.rotation.y = 0;
        e.blob.update(t, smooth(28, 31, t), smooth(25, 28, t));
        const c = lerpV(V(8, 1.3, -20.5), V(5.5, 1.2, -24), smooth(26, 31.5, t));
        e.camTo(c, V(-3, 1.4, lerp(-27, -32, smooth(22.5, 31, t))), 0);
      } else if (t < 36) {
        // lunge & bonding
        place(p.group, R, Math.PI);
        const s = clamp((t - 31.5) / 1.3, 0, 1);
        const chest = V(R.x, 1.4, R.z - 0.35);
        if (s < 1) {
          const bp = lerpV(OUT.blob, chest, s);
          bp.y += Math.sin(Math.PI * s) * 2.2;
          e.blob.group.visible = true;
          e.blob.group.position.copy(bp);
          e.blob.group.scale.setScalar(1 - s * 0.4);
          e.blob.update(t, 1, 1);
        } else {
          e.blob.group.visible = false;
          e.player.shell.visible = true;
          const g = smooth(32.8, 33.9, t);
          e.player.shell.scale.set(0.55 + 0.2 * g, 1 + 0.5 * g, 0.4 + 0.2 * g).multiplyScalar(1 + Math.sin(t * 9) * 0.03);
          e.player.shell.position.y = 1.3 - 0.2 * g;
          once("bond", () => {
            e.addShake(0.9);
            audio.sfx("roar");
            e.sparks.burst(R.x, 1.4, R.z - 0.3, 80, 8, 0x8b5cf6, 1, 0);
            e.rings.spawn(R.x, 0, R.z, 0x8b5cf6, 8, 0.8);
            if (navigator.vibrate) navigator.vibrate([80, 40, 120]);
          });
          e.setFlash(t < 34 ? Math.max(0, 0.95 - (t - 32.8) * 1.5) : 0);
          e.fxLight(V(R.x, 2, R.z), 0x8b5cf6, 300 * Math.max(0, 1 - (t - 32.8) * 0.3), 30);
        }
        pPose(t, { hit: s >= 1 ? 1 - smooth(33, 34.2, t) * 0.4 : 0, fall: smooth(34.4, 36, t), roar: s >= 1 && t < 34.3 ? 0.7 : 0 });
        e.camTo(V(R.x + 2.7, 1.6, R.z - 2.3), V(R.x, 1.3, R.z), 0);
      } else {
        // fainting on the ground
        place(p.group, R, Math.PI);
        e.player.shell.visible = true;
        e.player.shell.scale.set(0.75, 1.5, 0.6).multiplyScalar(1 + Math.sin(t * 6) * 0.04);
        e.player.shell.position.y = 1.1;
        pPose(t, { fall: 1 });
        const u = smooth(36, 40, t);
        e.camTo(V(R.x + lerp(2.4, 1, u), lerp(1.6, 5, u), R.z - lerp(2.4, 1.5, u)), V(R.x, 0.4, R.z + lerp(0.2, 0.8, u)), 0);
      }
    },
    finish() {
      e.player.shell.visible = false;
      e.blob.group.visible = false;
      e.blob.group.scale.setScalar(1);
      e.pod.group.visible = false;
      e.outskirts.crater.visible = false;
      e.setFlash(0);
      e.setFade(1);
      e.startCut("wake");
    },
  };

  // =====================================================================
  //  2) HOME AWAKENING ("বাসায় ফিরে আসা")
  // =====================================================================
  const wake: CutsceneScript = {
    id: "wake",
    duration: 11.5,
    skippable: true,
    subs: [
      { t0: 5, t1: 7.6, speaker: "YOU", text: "…Was it all a dream?", bn: "…এটা কি সব স্বপ্ন ছিল?" },
      { t0: 8, t1: 11.2, speaker: "YOU", text: "My head… something is alive inside me.", bn: "আমার ভেতরে… কিছু একটা জীবন্ত।" },
    ],
    start() {
      reset();
      e.setStage("home");
      hideActors();
      e.setForm("human", false);
      const p = e.player;
      p.group.scale.setScalar(1);
      place(p.group, e.home.bedPos, 0);
      e.setFade(1);
      audio.music("calm");
    },
    update(t) {
      e.setFade(t < 2.4 ? 1 : 1 - smooth(2.4, 4.4, t));
      setCard("c", t > 0.3 && t < 3.4 ? { title: "BACK HOME", sub: "বাসায় ফিরে আসা", big: true } : null);
      if (t > 2.8) once("hb1", () => audio.sfx("heartbeat"));
      if (t > 3.8) once("hb2", () => audio.sfx("heartbeat"));
      const home = e.home;
      const p = e.player;
      const fall = 1 - smooth(5.2, 7.2, t);
      const mv = smooth(6.4, 8.4, t);
      const pos = lerpV(home.bedPos, home.standPos, mv);
      pos.y = home.bedPos.y * fall * (1 - mv) + 0;
      place(p.group, pos, lerp(0, 0.4, mv));
      pPose(t, { fall, look: 0.25 * (1 - fall), speed: mv > 0 && mv < 1 ? 1.5 : 0 });
      const k = smooth(4.5, 7.5, t);
      e.camTo(lerpV(V(-2.0, 2.7, -0.4), V(0.8, 1.9, 1.9), k), lerpV(V(-3.5, 0.6, -2.5), V(-2.3, 1.2, -1.0), k), 0);
    },
    finish() {
      e.setFade(0);
      e.beginHome();
    },
  };

  // =====================================================================
  //  3) MEETING VENOM 1 (plaza)
  // =====================================================================
  const meet: CutsceneScript = {
    id: "meet",
    duration: 17,
    skippable: true,
    subs: [
      { t0: 4.4, t1: 7.6, speaker: "VENOM 1 · THE FIRST HOST", text: "So… you're the one it chose.", bn: "তাহলে… তুমিই সেই নতুন বাহক।" },
      { t0: 8, t1: 10.4, speaker: "YOU", text: "Who are you? What did it do to me?", bn: "তুমি কে? এটা আমার সাথে কী করেছে?" },
      { t0: 10.7, t1: 13.2, speaker: "VENOM 1 · THE FIRST HOST", text: "I was the first. That power is MINE. Only one of us walks away.", bn: "আমিই প্রথম ছিলাম। এই শক্তি আমার। শুধু একজনই বেঁচে ফিরবে।" },
    ],
    start() {
      reset();
      e.setStage("city");
      hideActors();
      e.setForm("human", false);
      const PC = e.city.plaza;
      const p = e.player;
      p.group.scale.setScalar(1);
      place(p.group, V(PC.x - 9, 0, PC.z), Math.PI / 2);
      const v = e.v1;
      v.group.visible = true;
      v.form = "human";
      v.human.root.visible = true;
      v.venom.root.visible = false;
      v.group.scale.setScalar(1);
      place(v.group, V(PC.x + 24, 0, PC.z), -Math.PI / 2);
      e.setFade(0);
      e.setFlash(0);
      audio.music("boss");
    },
    update(t, dt) {
      const PC = e.city.plaza;
      const p = e.player;
      const v = e.v1;
      const walk = smooth(0.3, 4.3, t);
      const vpos = V(lerp(PC.x + 24, PC.x + 9, walk), 0, PC.z);
      place(v.group, vpos, -Math.PI / 2);
      const ppos = V(PC.x - 9, 0, PC.z);
      place(p.group, ppos, Math.PI / 2);

      if (t >= 13.2) {
        once("v1t", () => {
          v.form = "venom";
          v.human.root.visible = false;
          v.venom.root.visible = true;
          e.sparks.burst(vpos.x, 2, vpos.z, 70, 8, 0x22d3ee, 0.9, 0);
          e.rings.spawn(vpos.x, 0, vpos.z, 0x22d3ee, 8, 0.7);
          audio.sfx("roar");
          e.addShake(0.5);
        });
      }
      if (t >= 13.9) {
        once("pt", () => {
          e.setForm("venom", true);
          audio.sfx("roar");
        });
      }
      e.setFlash(Math.max(t >= 13.2 ? 0.7 - (t - 13.2) * 2 : 0, t >= 13.9 ? 0.7 - (t - 13.9) * 2 : 0, 0));
      Object.assign(v.hPose, newPose(), { speed: walk > 0 && walk < 1 ? 3 : 0 });
      poseRig(v.human, t, v.hPose);
      Object.assign(v.vPose, newPose(), { roar: smooth(13.4, 14.2, t), flare: 2 });
      poseRig(v.venom, t, v.vPose);
      pPose(t, { roar: p.form === "venom" ? smooth(14.1, 14.8, t) : 0, flare: 2 });
      if (dt > 0 && t > 13.9) e.addShake(0.12);

      if (t < 4.2) e.camTo(V(PC.x, 5.5, PC.z + 20), V(PC.x, 1.5, PC.z), 0);
      else if (t < 7.9) e.camTo(vpos.clone().add(V(-2.7, 1.7, 1.7)), vpos.clone().add(V(0, 1.6, 0)), 0);
      else if (t < 10.5) e.camTo(ppos.clone().add(V(2.7, 1.55, 1.7)), ppos.clone().add(V(0, 1.5, 0)), 0);
      else if (t < 13.3) e.camTo(V(PC.x, 3, PC.z + 14), V(PC.x, 1.8, PC.z), 0);
      else e.camTo(lerpV(V(PC.x, 2.5, PC.z + 11), V(PC.x, 1.7, PC.z + 7), smooth(13.3, 17, t)), V(PC.x, 2.2, PC.z), 0);
    },
    finish() {
      const PC = e.city.plaza;
      if (e.player.form !== "venom") e.setForm("venom", false);
      place(e.player.group, V(PC.x - 9, 0, PC.z), Math.PI / 2);
      e.ps.yaw = Math.PI / 2;
      e.camYaw = -Math.PI / 2;
      e.camPitch = 0.3;
      e.ps.vel.set(0, 0, 0);
      const v = e.v1;
      v.form = "venom";
      v.human.root.visible = false;
      v.venom.root.visible = true;
      place(v.group, V(PC.x + 9, 0, PC.z), -Math.PI / 2);
      e.boss.yaw = -Math.PI / 2;
      e.setFlash(0);
      e.startBoss();
    },
  };

  // =====================================================================
  //  4) FINAL BLOW: absorb Venom 1 and become far more powerful
  // =====================================================================
  const origColors: THREE.Color[] = [];
  const kill: CutsceneScript = {
    id: "kill",
    duration: 16,
    skippable: true,
    subs: [
      { t0: 0.6, t1: 2.8, speaker: "VENOM 1", text: "No… it can't be…", bn: "না… এটা হতে পারে না…" },
      { t0: 3.2, t1: 5.8, speaker: "YOU · VENOM", text: "Your time is over.", bn: "তোমার সময় শেষ।" },
      { t0: 6.2, t1: 10.6, speaker: "YOU · VENOM", text: "I take your power… and your symbiote is MINE.", bn: "আমি তোমার শক্তি নিলাম… এবার সব আমার!" },
      { t0: 13, t1: 15.8, speaker: "YOU · VENOM", text: "I feel… EVERYTHING. Nothing can stop me now.", bn: "আমি সবকিছু অনুভব করছি… এখন আমাকে কেউ থামাতে পারবে না।" },
    ],
    start() {
      reset();
      e.setStage("city");
      for (const b of e.beams) b.hide();
      const PC = e.city.plaza;
      e.v1.group.visible = true;
      e.v1.form = "venom";
      e.v1.human.root.visible = false;
      e.v1.venom.root.visible = true;
      e.v1.group.scale.setScalar(1);
      place(e.v1.group, V(PC.x + 4, 0, PC.z + 16), -Math.PI / 2);
      if (e.player.form !== "venom") e.setForm("venom", false);
      e.player.group.scale.setScalar(1);
      origColors.length = 0;
      e.v1.venom.bodyMats.forEach((m) => origColors.push(m.color.clone()));
      e.setFlash(0);
      audio.music("space");
    },
    update(t, dt) {
      const PC = e.city.plaza;
      const p = e.player;
      const v = e.v1;
      const base = V(PC.x + 4, 0, PC.z + 16);
      const ppos = V(lerp(base.x - 6, base.x - 2.4, smooth(0, 3, t)), 0, base.z);
      const lift = 1.7 * smooth(3, 5.2, t);
      const absorb = smooth(5.5, 11, t);
      const dissolve = smooth(11, 12.6, t);
      const vpos = base.clone();
      vpos.y = lift;

      // ---- Venom 1
      if (dissolve < 1) {
        v.group.visible = true;
        place(v.group, vpos, -Math.PI / 2);
        v.group.scale.setScalar((1 - 0.3 * absorb) * (1 - dissolve));
        Object.assign(v.vPose, newPose(), {
          fall: t < 3 ? 0.25 * smooth(0, 1, t) : 0.25 * (1 - smooth(3, 4, t)),
          hit: t < 3 ? 1 : 0.5,
          air: lift > 0.1 ? 1 : 0,
          flare: 2,
        });
        poseRig(v.venom, t, v.vPose);
        v.venom.bodyMats.forEach((m, i) => {
          const o = origColors[i] ?? m.color;
          m.color.copy(o).lerp(new THREE.Color(0x6b7280), absorb);
          m.emissiveIntensity = 0.1 + Math.sin(t * 10) * 0.2 * (absorb > 0 && absorb < 1 ? 1 : 0);
        });
      } else v.group.visible = false;

      // ---- player
      const sc = 1 + 0.35 * absorb;
      p.group.scale.setScalar(sc);
      place(p.group, ppos, Math.PI / 2);
      const lashing = t >= 3 && t < 11.4;
      pPose(t, {
        speed: t < 3 ? 4 : 0,
        lash: lashing ? 0.9 : 0,
        flare: 2,
        roar: smooth(12.6, 13.4, t),
      });
      if (absorb > 0 || t > 12) {
        p.aura.visible = true;
        const am = p.aura.material as THREE.MeshBasicMaterial;
        am.opacity = 0.1 + 0.35 * absorb + Math.sin(t * 8) * 0.04;
        p.aura.scale.set(1 + Math.sin(t * 5) * 0.05, 1.6, 1 + Math.sin(t * 5) * 0.05);
        const m0 = p.venom.bodyMats[0];
        m0.emissive.setHex(0xff2255);
        m0.emissiveIntensity = 0.1 + absorb * 1.1;
      }

      // ---- beams & particle stream (player -> Venom 1)
      const hand = ppos.clone().add(V(0.6, 2.1 * sc, 0.3));
      const chest = vpos.clone().add(V(0, 2.4, 0));
      for (let i = 0; i < 4; i++) {
        const b = e.beams[2 + i];
        if (lashing && dissolve < 1) {
          const off = V(0, (i - 1.5) * 0.35, (i % 2 ? 1 : -1) * 0.3);
          b.set(hand.clone().add(off.clone().multiplyScalar(0.3)), chest.clone().add(off), 0.06 + 0.04 * Math.sin(t * 9 + i), 0.9);
        } else b.hide();
      }
      if (absorb > 0 && absorb < 1 && dt > 0) {
        for (let i = 0; i < 5; i++) {
          const s = chest.clone().add(V((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.4));
          const d = ppos.clone().add(V(0, 2.2 * sc, 0)).sub(s);
          e.sparks.emit(s.x, s.y, s.z, d.x * 2.2, d.y * 2.2, d.z * 2.2, i % 2 ? 0xff2255 : 0x22d3ee, 0.45, 0);
        }
        e.addShake(0.16);
        if (Math.floor(t * 1.2) !== Math.floor((t - dt) * 1.2)) {
          e.rings.spawn(ppos.x, 0, ppos.z, 0xff2255, 9, 0.8);
          audio.sfx("power");
        }
        e.fxLight(V(ppos.x, 3, ppos.z), 0xff2255, 220, 40);
      }
      if (t >= 11) {
        once("ash", () => {
          e.sparks.burst(vpos.x, 2.5, vpos.z, 160, 14, 0xaaaaaa, 1.4, 4);
          e.smoke.burst(vpos.x, 2, vpos.z, 40, 5, 0x888888, 2, -1);
          e.rings.spawn(vpos.x, 0, vpos.z, 0xffffff, 18, 1);
          audio.sfx("boom");
          e.addShake(0.9);
        });
        e.setFlash(Math.max(0, 0.9 - (t - 11) * 1.4));
      }
      if (t >= 12.6) once("roar", () => { audio.sfx("roar"); e.addShake(0.6); e.rings.spawn(ppos.x, 0, ppos.z, 0xff2255, 16, 1.2); });

      // ---- camera
      if (t < 3) e.camTo(V(base.x - 4, 2.3, base.z + 8), V(base.x - 3.4, 1.9, base.z), 0);
      else if (t < 12.5) {
        const th = 0.5 + (t - 3) * 0.5;
        const c = V(base.x - 1.2, 2.4, base.z);
        e.camTo(V(c.x + Math.sin(th) * 9.5, 2.6 + Math.sin(t) * 0.4, c.z + Math.cos(th) * 9.5), V(c.x, 2.4 + lift * 0.4, c.z), 0);
      } else e.camTo(V(ppos.x + 5, 0.6, ppos.z + 6), V(ppos.x, 3.4 * sc * 0.8, ppos.z), 0);
    },
    finish() {
      for (const b of e.beams) b.hide();
      e.v1.group.visible = false;
      e.player.group.scale.setScalar(1.35);
      e.player.aura.visible = true;
      e.ps.power = 1;
      e.setFlash(0);
      e.startEndingFromKill();
    },
  };

  // =====================================================================
  //  5) ENDING: sky -> space -> World of Venom -> Knull -> THE NOT END
  // =====================================================================
  const endSubs: Sub[] = [
    { t0: 0.8, t1: 3.4, speaker: "YOU · VENOM", text: "This isn't the end of the road. Something is calling me…", bn: "এটাই শেষ নয়। কেউ আমাকে ডাকছে…" },
    { t0: 8, t1: 10.8, speaker: "YOU · VENOM", text: "Leaving everything behind…", bn: "সবকিছু পেছনে ফেলে…" },
    { t0: 12.6, t1: 16.4, speaker: "A VOICE", text: "Come… child of the symbiote. Come home.", bn: "এসো… সিম্বিয়োটের সন্তান। ঘরে ফিরে এসো।" },
    { t0: 31.2, t1: 34.4, speaker: "KNULL · নাল", text: "…You have come, little spawn.", bn: "…তুমি এসেছ, ছোট্ট সন্তান।" },
    { t0: 34.9, t1: 44, speaker: "KNULL · নাল", text: "This is just the beginning, it's not over yet.", bn: "এটা তো শুরু হইছে, এখনো শেষ হয় নাই।" },
  ];
  const S0 = V(0, 0, 0);
  const S1 = V(0, 520, -420);
  let endStage = "";

  const ending: CutsceneScript = {
    id: "ending",
    duration: 52,
    skippable: true,
    subs: endSubs,
    start() {
      reset();
      endStage = "";
      e.setStage("city");
      endStage = "city";
      hideActors();
      const PC = e.city.plaza;
      const p = e.player;
      if (p.form !== "venom") e.setForm("venom", false);
      p.group.scale.setScalar(1.35);
      p.aura.visible = true;
      place(p.group, V(PC.x, 0, PC.z + 10), Math.PI);
      audio.music("space");
    },
    update(t, dt) {
      const p = e.player;
      const PC = e.city.plaza;
      const want = t < 6.9 ? "city" : t < 20 ? "space" : "world";
      if (want !== endStage) {
        endStage = want;
        e.setStage(want);
        e.snapCam();
        if (want === "space") {
          e.knull.group.visible = false;
          audio.sfx("whoosh");
          audio.music("space");
        }
        if (want === "world") {
          e.knull.group.visible = true;
          place(e.knull.group, WORLD.throne.clone(), 0);
          e.knull.group.scale.setScalar(WORLD.knullScale);
          audio.music("world");
        }
        p.aura.visible = true;
      }
      // fade & flash
      let fade = 0;
      if (t >= 18.8 && t < 20) fade = smooth(18.8, 20, t);
      else if (t >= 20 && t < 30) fade = 1 - smooth(20, 21.4, t);
      else if (t >= 44.5) fade = smooth(44.5, 46.5, t);
      e.setFade(fade);
      e.setFlash(t >= 6.3 && t < 7.7 ? (t < 6.9 ? (t - 6.3) / 0.6 : 1 - (t - 6.9) / 0.8) : 0);
      setCard(
        "c",
        t >= 20.7 && t < 24.8 ? { title: "THE WORLD OF VENOM", sub: "ভেনমের দুনিয়া", big: true } : t >= 46.8 ? { title: "THE NOT END", big: true } : null,
      );
      const am = p.aura.material as THREE.MeshBasicMaterial;
      am.opacity = 0.35 + Math.sin(t * 6) * 0.06;

      if (want === "city") {
        const s = clamp((t - 3) / 3.8, 0, 1);
        const pos = V(PC.x, 150 * s * s, PC.z + 10);
        place(p.group, pos, Math.PI);
        pPose(t, { roar: t < 2.8 ? smooth(0.3, 1.2, t) : 0, air: s > 0 ? 1 : 0, flare: 2 });
        if (t >= 3) {
          once("launch", () => {
            audio.sfx("power");
            e.rings.spawn(PC.x, 0, PC.z + 10, 0xff2255, 22, 1.2);
            e.sparks.burst(PC.x, 1, PC.z + 10, 120, 16, 0xff2255, 1.2, 2);
          });
          e.addShake(0.3);
          if (dt > 0) for (let i = 0; i < 4; i++) e.sparks.emit(pos.x + (Math.random() - 0.5), pos.y - 0.5, pos.z + 10 - 10 + (Math.random() - 0.5), (Math.random() - 0.5) * 3, -8 - Math.random() * 6, (Math.random() - 0.5) * 3, i % 2 ? 0xff2255 : 0xffaa55, 0.8, 0);
          e.fxLight(V(PC.x, pos.y - 2, PC.z + 10), 0xff3355, 400, 50);
        }
        e.camTo(V(PC.x + 13, 1.8, PC.z + 22), pos.clone().add(V(0, 2.5, 0)), 0);
      } else if (want === "space") {
        const u = clamp((t - 6.9) / 13.1, 0, 1);
        const pos = lerpV(S0, S1, Math.pow(u, 1.5));
        const dir = S1.clone().sub(S0).normalize();
        p.group.position.copy(pos);
        p.group.rotation.set(0, 0, 0);
        p.group.lookAt(pos.clone().add(dir));
        pPose(t, { fly: 1, flare: 2 });
        if (dt > 0) {
          for (let i = 0; i < 4; i++) {
            const b = pos.clone().addScaledVector(dir, -2.5);
            e.sparks.emit(b.x + (Math.random() - 0.5) * 2, b.y + (Math.random() - 0.5) * 2, b.z + (Math.random() - 0.5) * 2, -dir.x * 30, -dir.y * 30, -dir.z * 30, i % 2 ? 0xff2255 : 0xa855f7, 0.7, 0);
          }
        }
        const k = smooth(0.55, 0.95, u);
        const off = lerpV(V(26, -2, 22), V(-14, 5, 26), k);
        const look = lerpV(pos, SPACE.planet, k * 0.75);
        e.camTo(pos.clone().add(off), look, 0);
      } else {
        // World of Venom
        const walk = smooth(21, 37, t);
        const ppos = V(0, 0, lerp(-6, -38, walk));
        place(p.group, ppos, Math.PI);
        pPose(t, { speed: walk > 0 && walk < 1 ? 2.2 : 0, flare: 2, roar: t > 37 ? smooth(37, 38, t) * 0.4 : 0 });
        const headW = V(0, 6 + 3.5 * WORLD.knullScale, -71.5);
        const flare = smooth(35, 37, t) * (t < 44 ? 1 : 0.3);
        e.knull.update(t, flare);
        if (t < 27) {
          const k = smooth(20, 27, t);
          e.camTo(lerpV(V(-45, 5, 50), V(-12, 8, -8), k), headW, 0);
        } else if (t < 34) {
          e.camTo(ppos.clone().add(V(3.2, 3.4, 9)), V(0, 8.5, -70), 0);
        } else {
          const k = smooth(34, 46, t);
          e.camTo(lerpV(V(2.6, 10.6, -57), V(0.8, 11, -63), k), headW.clone().add(V(0, -0.3, 0)), 0);
        }
        if (t >= 34.5) once("knull", () => { audio.sfx("knull"); e.addShake(0.7); });
        if (t >= 36 && t < 39) e.addShake(0.22);
        if (dt > 0 && Math.random() < 0.5) e.sparks.emit((Math.random() - 0.5) * 120, 1 + Math.random() * 10, -Math.random() * 120, 0, 2 + Math.random() * 3, 0, 0xa855f7, 2.5, 0);
      }
    },
    finish() {
      e.setFade(1);
      e.player.aura.visible = false;
      e.finishGame();
    },
  };

  return { intro, wake, meet, kill, ending };
}
