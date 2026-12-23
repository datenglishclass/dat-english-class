"use client";

import { useEffect, useRef } from "react";
import { glow, paintMiddle, paintNear, paintSky, paintSleigh, seeded, star, type Bulb, type SceneLayout } from "./scene";

const PAD = 90;
const FLY_SECONDS = 13;
const FLY_EVERY = 24;

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
}

function flakeSprite(crystal: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const x = c.getContext("2d")!;
  x.translate(24, 24);
  if (!crystal) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 22);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(-24, -24, 48, 48);
    return c;
  }
  x.strokeStyle = "#ffffff";
  x.lineWidth = 3;
  x.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3);
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(0, -20);
    x.moveTo(-5.5, -17);
    x.lineTo(0, -11.5);
    x.lineTo(5.5, -17);
    x.stroke();
  }
  return c;
}

/** Christmas Eve version of the home-page world: same hills, same pointer parallax. */
export function NoelWorldCanvas({ onParallaxUpdate }: { onParallaxUpdate?: (nx: number, ny: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const callbackRef = useRef(onParallaxUpdate);
  callbackRef.current = onParallaxUpdate;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let L: SceneLayout;
    let layers: Array<{ c: HTMLCanvasElement; y: number; h: number; move: number }> = [];
    let windows: Bulb[] = [];
    let chimneys: Array<{ x: number; y: number }> = [];
    let tree: ReturnType<typeof paintNear>;

    const rand = seeded(2512);
    const flakes = Array.from({ length: window.innerWidth < 768 ? 80 : 150 }, () => {
      const depth = rand();
      return { x: rand(), y: rand(), depth, r: 1.6 + depth * depth * 6, crystal: depth > 0.8, vx: 0, vy: 0, phase: rand() * 6.3, spin: rand() - 0.5 };
    });
    const twinkles = Array.from({ length: 16 }, () => ({ x: rand(), y: rand() * 0.42, r: 1.4 + rand() * 1.6, phase: rand() * 6.3 }));
    const sprites = [flakeSprite(false), flakeSprite(true)];
    const mouse = { tx: 0, ty: 0, x: 0, y: 0, px: -9999, py: -9999, vx: 0, vy: 0 };

    function layer(top: number, move: number, paint: (c: CanvasRenderingContext2D) => void, dpr: number) {
      const c = document.createElement("canvas");
      c.width = Math.ceil((w + PAD * 2) * dpr);
      c.height = Math.ceil((h - top + 30) * dpr);
      const x = c.getContext("2d")!;
      x.setTransform(dpr, 0, 0, dpr, PAD * dpr, -top * dpr);
      paint(x);
      layers.push({ c, y: top, h: h - top + 30, move });
    }

    function resize() {
      const box = canvas!.parentElement!.getBoundingClientRect();
      const nw = Math.max(320, Math.floor(box.width));
      const nh = Math.max(540, Math.floor(box.height));
      if (nw === w && nh === h) return;
      w = nw;
      h = nh;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(w * dpr);
      canvas!.height = Math.floor(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const phone = w < 1024;
      // Wide screens: moon and tree stand in the gap between the headline and the cards
      L = phone
        ? { moonX: w * 0.87, moonY: Math.min(342, h * 0.3), moonR: 25, treeX: 0.9, treeH: Math.min(210, h * 0.2), villageX: 0.36, villageScale: 0.62 }
        : { moonX: w * 0.535, moonY: h * 0.2, moonR: Math.min(50, w * 0.034), treeX: 0.52, treeH: Math.min(h * 0.36, w * 0.23), villageX: 0.82, villageScale: Math.min(1.25, w / 1250) };
      layers = [];
      const soft = Math.min(dpr, 1.5);
      layer(0, 6, (c) => paintSky(c, w, h, L), Math.min(dpr, 1.25));
      layer(Math.floor(h * 0.5), 30, (c) => ({ windows, chimneys } = paintMiddle(c, w, h, L)), soft);
      layer(Math.floor(h * 0.3), 52, (c) => (tree = paintNear(c, w, h, L)), soft);
      if (still) draw(9.4, 0);
    }

    function draw(t: number, dt: number) {
      const off = (m: number) => [-mouse.x * m, -mouse.y * m * 0.4] as const;
      const put = (i: number) => {
        const l = layers[i];
        const [ox, oy] = off(l.move);
        ctx!.drawImage(l.c, -PAD + ox, l.y + (i ? Math.max(-12, oy) : 0), w + PAD * 2, l.h);
      };
      put(0);
      for (const s of twinkles) {
        ctx!.fillStyle = `rgba(255,252,235,${0.35 + 0.6 * Math.abs(Math.sin(t * 0.9 + s.phase))})`;
        star(ctx!, s.x * w, s.y * h, s.r * 1.7);
      }

      const lap = still ? 0.5 : ((t - 1.5) % FLY_EVERY) / FLY_SECONDS;
      if (t > 1.5 && lap >= 0 && lap <= 1) {
        const at = (k: number) => {
          const x = -0.16 * w + k * 1.36 * w;
          const u = (x - L.moonX) / w;
          return { x, y: L.moonY + u * u * h * 0.34 + Math.sin(k * 26) * 3 };
        };
        const p = at(lap);
        const q = at(lap + 0.01);
        const size = w < 1024 ? 0.5 : 0.78;
        for (let i = 1; i < 26; i++) {
          const s = at(lap - i * 0.0062);
          const a = (1 - i / 26) * (0.45 + 0.4 * Math.sin(t * 9 + i * 2.1));
          if (a <= 0) continue;
          ctx!.fillStyle = `rgba(255,226,150,${a})`;
          star(ctx!, s.x - 24 * size, s.y + 8 * size + Math.sin(i * 1.7 + t * 2) * (2 + i * 0.35), 3.4 * size * (1.3 - i / 30));
        }
        paintSleigh(ctx!, p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), size, t);
      }

      put(1);
      const [mx, my0] = off(30);
      const my = Math.max(-12, my0);
      for (const c of chimneys) {
        for (let i = 0; i < 4; i++) {
          const k = ((t * 0.16 + i / 4 + c.x * 0.013) % 1 + 1) % 1;
          ctx!.fillStyle = `rgba(240,245,255,${0.34 * (1 - k) * Math.min(1, k * 6)})`;
          ctx!.beginPath();
          ctx!.arc(c.x + mx + Math.sin(k * 5 + c.x) * 4 + k * 12, c.y + my - k * 46 * L.villageScale, (2 + k * 7) * L.villageScale, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      ctx!.globalCompositeOperation = "lighter";
      for (const b of windows) glow(ctx!, b.x + mx, b.y + my, b.r, b.color, 0.42 + 0.08 * Math.sin(t * 2.3 + b.phase));
      ctx!.globalCompositeOperation = "source-over";

      put(2);
      const [nx, ny0] = off(52);
      const ny = Math.max(-12, ny0);
      for (const b of tree.bulbs) {
        const on = 0.55 + 0.45 * Math.sin(t * 2.1 + b.phase);
        glow(ctx!, b.x + nx, b.y + ny, b.r * 5, hexToRgb(b.color), 0.25 + 0.5 * on);
        ctx!.fillStyle = b.color;
        ctx!.beginPath();
        ctx!.arc(b.x + nx, b.y + ny, b.r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * on})`;
        ctx!.beginPath();
        ctx!.arc(b.x + nx - b.r * 0.25, b.y + ny - b.r * 0.3, b.r * 0.4, 0, Math.PI * 2);
        ctx!.fill();
      }
      glow(ctx!, tree.topX + nx, tree.topY + ny, L.treeH * (0.26 + 0.02 * Math.sin(t * 1.7)), "255,226,140", 0.85);
      ctx!.fillStyle = "#ffd34d";
      star(ctx!, tree.topX + nx, tree.topY + ny, L.treeH * 0.066);

      for (const f of flakes) {
        const wind = Math.sin(t * 0.35) * 0.006 + 0.008;
        f.vx *= 0.94;
        f.vy *= 0.94;
        const d = Math.hypot(f.x * w - mouse.px, f.y * h - mouse.py);
        if (d < 150) {
          f.vx += mouse.vx * (1 - d / 150) * 0.0006;
          f.vy += mouse.vy * (1 - d / 150) * 0.0006;
        }
        f.x += (wind + Math.sin(t * 0.9 + f.phase) * 0.008 + f.vx) * dt * (0.5 + f.depth);
        f.y += ((26 + f.depth * 46) / h + f.vy) * dt;
        if (f.y > 1.03) {
          f.y = -0.03;
          f.x = Math.random();
        }
        if (f.x > 1.04) f.x = -0.03;
        if (f.x < -0.04) f.x = 1.03;
        const x = f.x * w - mouse.x * 60 * f.depth;
        const y = f.y * h - mouse.y * 26 * f.depth;
        ctx!.globalAlpha = 0.45 + f.depth * 0.5;
        if (f.crystal) {
          ctx!.save();
          ctx!.translate(x, y);
          ctx!.rotate(t * f.spin + f.phase);
          ctx!.drawImage(sprites[1], -f.r, -f.r, f.r * 2, f.r * 2);
          ctx!.restore();
        } else ctx!.drawImage(sprites[0], x - f.r, y - f.r, f.r * 2, f.r * 2);
      }
      ctx!.globalAlpha = 1;
    }

    let raf = 0;
    let visible = true;
    let last = performance.now();
    let time = 0;
    function frame(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      mouse.x += (mouse.tx - mouse.x) * 0.065;
      mouse.y += (mouse.ty - mouse.y) * 0.065;
      mouse.vx *= 0.88;
      mouse.vy *= 0.88;
      callbackRef.current?.(mouse.x, mouse.y);
      draw(time, dt);
      raf = requestAnimationFrame(frame);
    }
    const resume = () => {
      if (still || raf || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (y < 0 || y > r.height) {
        mouse.tx = mouse.ty = 0;
        mouse.px = -9999;
        return;
      }
      if (mouse.px > -1000) {
        mouse.vx = Math.max(-45, Math.min(45, x - mouse.px));
        mouse.vy = Math.max(-45, Math.min(45, y - mouse.py));
      }
      mouse.px = x;
      mouse.py = y;
      mouse.tx = (x / r.width) * 2 - 1;
      mouse.ty = (y / r.height) * 2 - 1;
    };

    resize();
    resume();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    const io = new IntersectionObserver((e) => {
      visible = e[0]?.isIntersecting ?? true;
      resume();
    }, { threshold: 0.02 });
    io.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", resume);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 block h-full w-full" aria-hidden="true" />;
}
