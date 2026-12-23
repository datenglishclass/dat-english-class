"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { buildBear, buildGoldfish, buildRadish } from "./mascots/characters";
import type { Rig } from "./mascots/kit";

/* The star travels radish → bear → goldfish → bear → … and bounces off each
   head at the top of that friend's hop. Everything is timed from this beat. */
const BEAT = 1.3;
const ORDER = [0, 1, 2, 1];
const BIG_HOP = 0.42;
const SMALL_HOP = 0.12;
const STAR_R = 0.24;
const CHEER_SECONDS = 1.7;

/** What must stay in view: ground to star peak, and all three side by side. */
const VIEW = { bottom: -0.55, top: 3.72, width: 7.0, centre: 0.14 };

type Pose = { y: number; stretch: number };

/** One hop around its highest moment (tau = 0): crouch, fly, land with a wobble. */
function hop(tau: number, height: number, weight: number): Pose {
  const air = 0.3 * Math.sqrt(height / BIG_HOP);
  const crouch = 0.24;
  if (tau < -air) {
    const p = (tau + air + crouch) / crouch;
    return { y: 0, stretch: p > 0 ? -0.15 * weight * Math.sin(p * Math.PI * 0.6) : 0 };
  }
  if (tau <= air) {
    const k = tau / air;
    return { y: height * (1 - k * k), stretch: 0.1 * weight * k * k };
  }
  const q = tau - air;
  return { y: 0, stretch: -0.17 * weight * Math.exp(-7 * q) * Math.cos(15 * q) };
}

const damp = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

function skyEnvironment(renderer: THREE.WebGLRenderer, noel: boolean): THREE.WebGLRenderTarget {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  // Christmas Eve: blue night above, moonlit snow below
  const sky = noel ? ["#a9c3f7", "#dbe7ff", "#ffeccf", "#e4edff", "#cfdef8"] : ["#d6ebff", "#f4f9ff", "#fff6e4", "#f1f3de", "#d3dfc4"];
  [0, 0.42, 0.5, 0.58, 1].forEach((at, i) => g.addColorStop(at, sky[i]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  for (const [x, y, r] of [[150, 62, 46], [330, 84, 60]]) {
    const s = ctx.createRadialGradient(x, y, 2, x, y, r);
    s.addColorStop(0, "rgba(255,255,255,1)");
    s.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 512, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  return target;
}

function starGeometry(outer: number, depth: number) {
  const shape = new THREE.Shape();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? outer * 0.56 : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  // Rounded corners: curve through each corner, from midpoint to midpoint
  const mid = (a: THREE.Vector2, b: THREE.Vector2) => a.clone().add(b).multiplyScalar(0.5);
  const start = mid(pts[9], pts[0]);
  shape.moveTo(start.x, start.y);
  for (let i = 0; i < 10; i++) {
    const m = mid(pts[i], pts[(i + 1) % 10]);
    shape.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: depth * 0.8,
    bevelSize: outer * 0.16,
    bevelSegments: 6,
  });
  geo.center();
  return geo;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,236,160,.75)");
  g.addColorStop(0.4, "rgba(255,214,110,.28)");
  g.addColorStop(1, "rgba(255,200,80,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    if (!m.material) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      (mat as THREE.MeshStandardMaterial).map?.dispose();
      mat.dispose();
    }
  });
}

/** Teachers can drop animated .glb files in /public/models to replace a mascot. */
async function loadCustomModels(rigs: Rig[], mixers: THREE.AnimationMixer[], alive: () => boolean): Promise<number> {
  const res = await fetch("/models/mixamo-config.json", { cache: "no-store" });
  if (!res.ok || !alive()) return 0;
  const cfg = (await res.json()) as Partial<Record<Rig["key"], string | null>>;
  const wanted = rigs.filter((r) => typeof cfg[r.key] === "string" && cfg[r.key]);
  if (wanted.length === 0) return 0;
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const loader = new GLTFLoader();
  let loaded = 0;
  for (const rig of wanted) {
    try {
      const gltf = await loader.loadAsync(cfg[rig.key]!);
      if (!alive()) return loaded;
      const model = gltf.scene;
      const height = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y;
      model.scale.setScalar(height > 0.001 ? rig.top / height : 1);
      model.position.y -= new THREE.Box3().setFromObject(model).min.y;
      rig.body.visible = false;
      rig.root.add(model);
      rig.external = true;
      if (gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(gltf.animations[0]).play();
        mixers.push(mixer);
      }
      loaded += 1;
    } catch {
      // Keep the built-in mascot if a custom file fails
    }
  }
  return loaded;
}

export function Mascot3DScene({ noel = false }: { noel?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [mixamoCount, setMixamoCount] = useState(0);
  const cheerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }
    const phone = window.innerWidth < 768;
    let sharpness = Math.min(window.devicePixelRatio || 1, phone ? 1.6 : 2);
    renderer.setPixelRatio(sharpness);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block";
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const env = skyEnvironment(renderer, noel);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.86;

    // The page's sun is up on the right
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.1);
    sun.position.set(4.2, 6.4, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(phone ? 512 : 1024);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 1, far: 18 });
    const rim = new THREE.DirectionalLight(0xa9d4ff, 1.1);
    rim.position.set(-4, 4, -5);
    scene.add(sun, rim);

    const rigs = [buildRadish(noel), buildBear(noel), buildGoldfish(noel)];
    for (const r of rigs) {
      r.root.position.set(r.x, 0, r.z);
      r.root.rotation.y = r.turn;
      scene.add(r.root);
    }
    const motion = rigs.map(() => ({ stretch: 0, lag: 0, lagSpeed: 0, lastY: 0, armL: 0.5, armR: 0.5, yaw: 0, pitch: 0, cheerAt: -99 }));

    const star = new THREE.Mesh(
      starGeometry(0.27, 0.09),
      new THREE.MeshPhysicalMaterial({ color: 0xffc928, emissive: 0xff9d00, emissiveIntensity: 0.28, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 })
    );
    star.castShadow = true;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(1.25);
    scene.add(star, glow);

    const bit = starGeometry(0.08, 0.008);
    const trail = Array.from({ length: 7 }, (_, i) => {
      const m = new THREE.Mesh(bit, new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: 0.9 - i * 0.11 }));
      scene.add(m);
      return m;
    });

    const colors = noel ? [0xe5262f, 0xffffff, 0x2a9d5c, 0xffcb2e] : [0xffcb2e, 0x3fa9f7, 0xb884f2, 0xff9326, 0x5cc83f, 0xff6f9c];
    const confetti = Array.from({ length: 36 }, (_, i) => {
      const m = new THREE.Mesh(bit, new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 }));
      m.visible = false;
      scene.add(m);
      return { m, v: new THREE.Vector3(), life: 0, max: 1 };
    });

    const camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 60);
    const pointer = { tx: 0, ty: 0, x: 0, y: 0 };
    const mixers: THREE.AnimationMixer[] = [];
    let time = BEAT * 0.45;
    let popUntil = [0, 0, 0];

    const contact = (i: number, out: THREE.Vector3) => out.set(rigs[i].x, rigs[i].top + BIG_HOP + STAR_R, rigs[i].z + 0.05);
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    function starAt(t: number, out: THREE.Vector3, lift = 0) {
      const k = Math.floor(t / BEAT);
      const u = t / BEAT - k;
      const n = ORDER.length;
      contact(ORDER[((k % n) + n) % n], from);
      contact(ORDER[(((k + 1) % n) + n) % n], to);
      out.lerpVectors(from, to, u);
      out.y += 4 * 0.5 * u * (1 - u) + lift * Math.abs(2 * u - 1);
      return out;
    }

    const starPos = new THREE.Vector3();
    const p = new THREE.Vector3();

    function step(dt: number) {
      time += dt;
      const t = time;
      for (const m of mixers) m.update(dt);
      pointer.x = damp(pointer.x, pointer.tx, 5, dt);
      pointer.y = damp(pointer.y, pointer.ty, 5, dt);

      const party = motion.reduce((v, m) => Math.max(v, Math.sin(Math.PI * THREE.MathUtils.clamp((t - m.cheerAt) / CHEER_SECONDS, 0, 1))), 0);
      const lift = party * 0.4; // clear of the higher jumps
      starAt(t, starPos, lift);
      star.position.copy(starPos);
      star.rotation.set(Math.sin(t * 2.2) * 0.25, Math.sin(t * 3.1) * 0.7, -t * 2.6);
      glow.position.set(starPos.x, starPos.y, starPos.z - 0.35);
      trail.forEach((m, i) => {
        starAt(t - 0.07 * (i + 1.6), p, lift);
        m.position.set(p.x, p.y + Math.sin(t * 7 + i * 1.7) * 0.05, p.z - 0.15);
        m.rotation.z = t * 3 + i;
        m.scale.setScalar(1 - i * 0.1);
      });

      const beat = Math.round(t / BEAT);
      const tau = t - beat * BEAT;
      const receiver = ORDER[((beat % ORDER.length) + ORDER.length) % ORDER.length];

      rigs.forEach((r, i) => {
        const m = motion[i];
        if (r.external) {
          r.root.rotation.y = r.turn + pointer.x * 0.2;
          return;
        }
        const mine = receiver === i;
        const cheer = t - m.cheerAt;
        const inCheer = cheer >= 0 && cheer < CHEER_SECONDS;
        let pose = hop(tau, mine ? BIG_HOP : SMALL_HOP, mine ? 1 : 0.45);
        let spin = 0;
        if (inCheer) {
          pose = hop(cheer - 0.63, 0.66, 1.15);
          spin = THREE.MathUtils.smootherstep(cheer, 0.24, 1.02) * Math.PI * 2;
        }
        if (mine && Math.abs(tau) < 0.05) popUntil[i] = t + 0.5;

        // Breathing plus squash & stretch that keeps the volume
        m.stretch = dt ? damp(m.stretch, pose.stretch, 26, dt) : pose.stretch;
        const sy = 1 + m.stretch + Math.sin(t * 2.4 + r.phase) * 0.008;
        const sxz = 1 / Math.sqrt(sy);
        r.body.position.y = pose.y;
        r.body.scale.set(sxz, sy, sxz);
        r.body.rotation.z = Math.sin((t / BEAT) * Math.PI + r.phase) * 0.045;
        r.root.rotation.y = r.turn + pointer.x * 0.14 + spin;

        // Loose parts trail behind the hop on a spring
        if (dt > 0) {
          const speed = THREE.MathUtils.clamp((pose.y - m.lastY) / dt, -5, 5);
          m.lagSpeed += (-(m.lag - speed * 0.13) * 190 - m.lagSpeed * 13) * dt;
          m.lag = THREE.MathUtils.clamp(m.lag + m.lagSpeed * dt, -0.75, 0.75);
        }
        m.lastY = pose.y;
        r.flex(m.lag, t);

        // Head follows the star, a little towards the pointer
        const dx = starPos.x - r.x;
        const dy = starPos.y - 1.5;
        const wholeBody = r.key === "radish" ? 0.55 : 1;
        const yaw = THREE.MathUtils.clamp(dx * 0.16, -0.42, 0.42) - r.turn * 0.5 + pointer.x * 0.18;
        const pitch = -THREE.MathUtils.clamp(dy * 0.13, 0, 0.28) + pointer.y * 0.07;
        m.yaw = damp(m.yaw, inCheer ? 0 : yaw * wholeBody, 7, dt || 1);
        m.pitch = damp(m.pitch, inCheer ? -0.05 : pitch * wholeBody * 0.8, 7, dt || 1);
        r.head.rotation.set(m.pitch, m.yaw, Math.sin(t * 1.6 + r.phase) * 0.03);

        // Arms: swing on the beat, fly up on a hop
        const up = r.key === "radish" ? 2.45 : 1.9;
        const swing = Math.sin((t / BEAT) * Math.PI * 2 + r.phase) * 0.16;
        const lift = inCheer ? 1 : mine && Math.abs(tau) < 0.36 ? 1 : pose.y > 0 ? 0.42 : 0;
        const goal = 0.52 + (up - 0.52) * lift;
        m.armL = damp(m.armL, goal + swing, 13, dt || 1);
        m.armR = damp(m.armR, goal - swing, 13, dt || 1);
        r.arms[0].rotation.set(-0.18 - swing, 0, -m.armL);
        r.arms[1].rotation.set(-0.18 + swing, 0, m.armR);

        const air = Math.min(1, pose.y / 0.3);
        r.feet[0].rotation.x = air * 0.55;
        r.feet[1].rotation.x = air * 0.35;
        r.feet[0].position.y = r.feet[1].position.y = 0.14 - air * 0.03;

        const smile = inCheer || t < popUntil[i];
        const b = (t + r.phase * 1.3) % 3.9;
        const lid = b < 0.16 ? Math.max(0.08, Math.abs(Math.cos((b / 0.16) * Math.PI))) : 1;
        for (const e of r.eyesOpen) {
          e.visible = !smile;
          e.scale.y = lid;
        }
        for (const e of r.eyesHappy) e.visible = smile;

        const far = Math.min(1, pose.y);
        r.blob.scale.setScalar(1 - far * 0.35);
        (r.blob.material as THREE.MeshBasicMaterial).opacity = 1 - far * 0.55;
      });
      glow.material.opacity = 0.8 + party * 0.2;

      for (const c of confetti) {
        if (!c.m.visible) continue;
        c.life += dt;
        if (c.life > c.max) {
          c.m.visible = false;
          continue;
        }
        c.v.y -= 6.2 * dt;
        c.v.multiplyScalar(1 - 0.9 * dt);
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += 6 * dt;
        c.m.rotation.y += 7 * dt;
        c.m.scale.setScalar(1.5 * Math.min(1, (1 - c.life / c.max) * 2.5));
      }
    }

    const draw = () => renderer.render(scene, camera);

    const ray = new THREE.Raycaster();
    cheerRef.current = () => {
      if (still) return;
      // The friend under the pointer jumps first, the others follow
      ray.setFromCamera(new THREE.Vector2(tap.x, tap.y), camera);
      const x = ray.ray.origin.x + ray.ray.direction.x * (camera.position.z / -ray.ray.direction.z);
      const first = rigs.reduce((best, r, i) => (Math.abs(r.x - x) < Math.abs(rigs[best].x - x) ? i : best), 0);
      motion.forEach((m, i) => {
        if (time - m.cheerAt > CHEER_SECONDS) m.cheerAt = time + Math.abs(i - first) * 0.13;
      });
      confetti.forEach((c, i) => {
        const r = rigs[(first + (i % 3)) % 3];
        c.m.position.set(r.x + (Math.random() - 0.5) * 0.8, 1.7 + Math.random() * 0.5, r.z + 0.5);
        c.v.set((Math.random() - 0.5) * 3.4, 2.4 + Math.random() * 2.2, (Math.random() - 0.3) * 1.4);
        c.life = 0;
        c.max = 0.9 + Math.random() * 0.6;
        c.m.visible = true;
      });
    };
    const tap = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => {
      const b = container.getBoundingClientRect();
      tap.x = ((e.clientX - b.left) / b.width) * 2 - 1;
      tap.y = 1 - ((e.clientY - b.top) / b.height) * 2;
    };
    container.addEventListener("pointerdown", onDown);

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.ty = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    function resize() {
      const box = container!.getBoundingClientRect();
      const w = Math.max(260, Math.floor(box.width));
      const h = Math.max(180, Math.floor(box.height));
      camera.aspect = w / h;
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const tall = VIEW.top + (noel ? 0.2 : 0) - VIEW.bottom; // room above the hat
      const dist = Math.max(tall / 2 / half, VIEW.width / 2 / (half * camera.aspect)) + 0.6;
      // Extra height goes above the heads, so feet stay near the bottom edge
      const mid = VIEW.bottom + (dist - 0.6) * half;
      camera.position.set(VIEW.centre, mid + 0.35, dist);
      camera.lookAt(VIEW.centre, mid, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      draw(); // resizing clears the picture
    }

    let raf = 0;
    let visible = true;
    let last = 0;
    let slow = 16;
    let frames = 0;
    function frame(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      const ms = now - last;
      step(Math.min(0.05, Math.max(0, ms / 1000)));
      last = now;
      // A slow device gets a softer picture instead of a jerky one
      if (ms < 250) {
        slow = slow * 0.97 + ms * 0.03;
        if (++frames > 90 && slow > 31 && sharpness > 1) {
          sharpness = Math.max(1, sharpness - 0.4);
          renderer.setPixelRatio(sharpness);
          frames = 0;
        }
      }
      draw();
      raf = requestAnimationFrame(frame);
    }
    const resume = () => {
      if (still || raf || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    step(0);
    resize();
    resume();

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        resume();
      },
      { threshold: 0.02 }
    );
    io.observe(container);
    document.addEventListener("visibilitychange", resume);

    let alive = true;
    loadCustomModels(rigs, mixers, () => alive)
      .then((n) => {
        if (!alive || n === 0) return;
        setMixamoCount(n);
        draw();
      })
      .catch(() => {});

    return () => {
      alive = false;
      cheerRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      container.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", resume);
      disposeScene(scene);
      env.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [noel]);

  if (webglFailed) return null;

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label="3 nhân vật mascot Gấu Xanh, Củ Cải Tím và Cá Vàng đang chơi đùa — nhấn để cổ vũ"
      title="Nhấn để 3 bạn mascot nhảy múa cổ vũ!"
      onClick={() => cheerRef.current?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cheerRef.current?.();
        }
      }}
      data-mixamo-loaded={mixamoCount}
      className="relative h-full w-full cursor-pointer select-none rounded-3xl focus:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
    />
  );
}
