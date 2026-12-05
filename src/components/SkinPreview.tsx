"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { SkinDef } from "@/game/catalog";
import { buildVenom } from "@/game/models/characters";
import { newPose, poseRig } from "@/game/models/rig";

/** Small live 3D viewer for a Venom variant (landing hero + marketplace). Drag to spin. */
export default function SkinPreview({ skin, className = "" }: { skin: SkinDef; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y;";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0x9aa8ff, 0x2a1030, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 5, 6);
    scene.add(key);
    const rim = new THREE.PointLight(skin.glow, 90, 20);
    rim.position.set(-3, 3, -3);
    scene.add(rim);
    const rim2 = new THREE.PointLight(0xe11d48, 60, 20);
    rim2.position.set(3, 1, -3);
    scene.add(rim2);

    const rig = buildVenom(skin, 3);
    scene.add(rig.root);
    const pose = newPose();

    const resize = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const fit = 3.4 * skin.scale + 0.8;
      const dist = fit / (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.min(1, camera.aspect * 1.15);
      camera.position.set(0, 1.5 * skin.scale + 0.2, dist);
      camera.lookAt(0, 1.45 * skin.scale, 0);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let drag = false;
    let lastX = 0;
    let yaw = 0.5;
    let spinBoost = 0;
    const down = (e: PointerEvent) => {
      drag = true;
      lastX = e.clientX;
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      yaw += (e.clientX - lastX) * 0.012;
      spinBoost = 0;
      lastX = e.clientX;
    };
    const up = () => {
      drag = false;
    };
    renderer.domElement.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);

    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - t0) / 1000;
      if (!drag) yaw += 0.006 + spinBoost;
      rig.root.rotation.y = yaw;
      Object.assign(pose, newPose(), { flare: 0.7, roar: Math.max(0, Math.sin(t * 0.7)) > 0.8 ? 1 : 0 });
      poseRig(rig, t, pose);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [skin]);

  return <div ref={ref} className={className} />;
}
