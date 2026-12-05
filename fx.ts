import * as THREE from "three";
import { glowTexture } from "./models/util";

/** Additive point-sprite particle pool. Fading is done by darkening the vertex colour. */
export class Particles {
  points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private base: Float32Array;
  private grav: Float32Array;
  private i = 0;

  constructor(n: number, size: number) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n).fill(1);
    this.base = new Float32Array(n * 3);
    this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size,
        map: glowTexture(),
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number, gravity = 0) {
    const i = this.i;
    this.i = (this.i + 1) % this.n;
    const c = new THREE.Color(color);
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.base[i * 3] = c.r;
    this.base[i * 3 + 1] = c.g;
    this.base[i * 3 + 2] = c.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = gravity;
  }

  burst(x: number, y: number, z: number, count: number, speed: number, color: number, life = 0.8, gravity = 6) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.3 + Math.random() * 0.7);
      this.emit(x, y, z, Math.sin(e) * Math.cos(a) * s, Math.cos(e) * s, Math.sin(e) * Math.sin(a) * s, color, life * (0.6 + Math.random() * 0.6), gravity);
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (this.pos[i * 3 + 1] > -9000) {
          this.pos[i * 3 + 1] = -9999;
          this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0;
        }
        continue;
      }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.col[i * 3] = this.base[i * 3] * f;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Glowing cylinder used for tendril lashes / absorb beams. */
export class Beam {
  mesh: THREE.Mesh;
  private up = new THREE.Vector3(0, 1, 0);
  private dir = new THREE.Vector3();
  constructor(color: number, public radius = 0.07) {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.mesh.visible = false;
  }
  set(a: THREE.Vector3, b: THREE.Vector3, radius = this.radius, opacity = 0.9) {
    this.dir.subVectors(b, a);
    const len = this.dir.length();
    if (len < 0.01) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.mesh.position.copy(a).addScaledVector(this.dir, 0.5);
    this.mesh.quaternion.setFromUnitVectors(this.up, this.dir.normalize());
    this.mesh.scale.set(radius, len, radius);
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  }
  hide() {
    this.mesh.visible = false;
  }
}

/** Expanding shockwave rings. */
export class Rings {
  group = new THREE.Group();
  private items: { m: THREE.Mesh; t: number; dur: number; max: number }[] = [];
  constructor(n = 8) {
    const geo = new THREE.RingGeometry(0.85, 1, 40);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      this.group.add(m);
      this.items.push({ m, t: 1, dur: 1, max: 1 });
    }
  }
  spawn(x: number, y: number, z: number, color: number, max: number, dur = 0.7) {
    const it = this.items.find((i) => i.t >= i.dur) ?? this.items[0];
    it.t = 0;
    it.dur = dur;
    it.max = max;
    it.m.position.set(x, y + 0.1, z);
    (it.m.material as THREE.MeshBasicMaterial).color.setHex(color);
    it.m.visible = true;
  }
  update(dt: number) {
    for (const it of this.items) {
      if (it.t >= it.dur) {
        it.m.visible = false;
        continue;
      }
      it.t += dt;
      const f = Math.min(1, it.t / it.dur);
      it.m.scale.setScalar(0.5 + it.max * f);
      (it.m.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.9;
    }
  }
}
