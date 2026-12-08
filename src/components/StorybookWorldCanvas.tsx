"use client";

import { useEffect, useRef } from "react";

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
  depth: number;
  puffs: Array<{ dx: number; dy: number; r: number }>;
  tint: string;
}

interface GrassBlade {
  xRatio: number;
  hillOffset: number;
  height: number;
  width: number;
  lean: number;
  phase: number;
  freq: number;
  color: string;
  tipColor: string;
  flowerColor: string | null;
  flowerSize: number;
  bendVelocity: number;
  extraBend: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  depth: number;
  isSeed: boolean;
}

interface Bird {
  x: number;
  y: number;
  speed: number;
  wingPhase: number;
  scale: number;
  depth: number;
}

interface MouseState {
  // Normalized -1..1
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  // Pixel coordinates inside canvas
  px: number;
  py: number;
  prevPx: number;
  prevPy: number;
  vx: number;
  vy: number;
  active: boolean;
}

export interface StorybookWorldCanvasProps {
  onParallaxUpdate?: (nx: number, ny: number) => void;
}

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function StorybookWorldCanvas({
  onParallaxUpdate,
}: StorybookWorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const callbackRef = useRef(onParallaxUpdate);
  callbackRef.current = onParallaxUpdate;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isVisible = true;
    let startTime = performance.now();

    const mouse: MouseState = {
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      px: -9999,
      py: -9999,
      prevPx: -9999,
      prevPy: -9999,
      vx: 0,
      vy: 0,
      active: false,
    };

    const rand = seededRand(20261208);

    // 1. Volumetric Painterly Clouds
    const clouds: Cloud[] = Array.from({ length: 8 }, (_, idx) => {
      const depth = 0.25 + (idx % 4) * 0.2;
      const puffCount = 5 + Math.floor(rand() * 4);
      const puffs = Array.from({ length: puffCount }, (__, p) => {
        const t = p / (puffCount - 1) - 0.5;
        return {
          dx: t * (95 + rand() * 55),
          dy: -Math.cos(t * Math.PI) * (16 + rand() * 18) + (rand() - 0.5) * 10,
          r: (24 + rand() * 24) * (1 - Math.abs(t) * 0.45),
        };
      });
      return {
        x: rand() * 1.3 - 0.15,
        y: 0.1 + rand() * 0.36,
        scale: 0.72 + depth * 0.72,
        speed: (0.0045 + rand() * 0.0065) * depth,
        depth,
        puffs,
        tint: idx % 2 === 0 ? "#FFF4EC" : "#FFFFFF",
      };
    });

    // 2. Soaring Birds
    const birds: Bird[] = Array.from({ length: 7 }, (_, i) => ({
      x: 0.12 + rand() * 0.78,
      y: 0.16 + rand() * 0.24,
      speed: 0.014 + rand() * 0.012,
      wingPhase: rand() * Math.PI * 2,
      scale: 0.65 + (i % 3) * 0.22,
      depth: 0.3 + (i % 3) * 0.2,
    }));

    // 3. Living Meadow Grass Blades + Wildflowers (240 blades!)
    const grassColors = [
      ["#2E7D32", "#74C34C"],
      ["#388E3C", "#8FD14F"],
      ["#43A047", "#AEEA58"],
      ["#276B2C", "#63B346"],
      ["#4B9F3E", "#C8E65B"],
    ];
    const flowerPalette = ["#FFFDF5", "#FDE047", "#FFE680", "#FFCEB5"];
    const blades: GrassBlade[] = Array.from({ length: 240 }, () => {
      const pair = grassColors[Math.floor(rand() * grassColors.length)];
      const hasFlower = rand() < 0.13;
      return {
        xRatio: rand(),
        hillOffset: (rand() - 0.5) * 44,
        height: 22 + rand() * 44,
        width: 2.2 + rand() * 2.8,
        lean: (rand() - 0.35) * 12,
        phase: rand() * Math.PI * 2,
        freq: 1.4 + rand() * 1.1,
        color: pair[0],
        tipColor: pair[1],
        flowerColor: hasFlower
          ? flowerPalette[Math.floor(rand() * flowerPalette.length)]
          : null,
        flowerSize: 3.2 + rand() * 3.2,
        bendVelocity: 0,
        extraBend: 0,
      };
    });

    // 4. Floating Dandelion Seeds & Sunlit Pollen Motes
    const particles: Particle[] = Array.from({ length: 48 }, () => ({
      x: rand(),
      y: 0.15 + rand() * 0.82,
      vx: 0.008 + rand() * 0.016,
      vy: -(0.003 + rand() * 0.008),
      size: 1.8 + rand() * 3.4,
      alpha: 0.35 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
      depth: 0.4 + rand() * 0.6,
      isSeed: rand() < 0.32,
    }));

    // Helper: foreground meadow hill contour Y
    function getForegroundHillY(x: number, w: number, h: number, mx: number) {
      const nx = x / Math.max(w, 1);
      // Higher lush sunlit knoll on the left-center (where traveler stands), dipping gently toward lake on right
      const knoll =
        Math.sin(nx * Math.PI * 1.15 + 0.35) * (h * 0.11) +
        Math.cos(nx * Math.PI * 2.4 - 0.6) * (h * 0.028);
      const rightSlope = Math.max(0, nx - 0.55) * (h * 0.16);
      return h * 0.87 - knoll + rightSlope + mx * 6;
    }

    function resize() {
      const rect = canvas!.parentElement?.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect?.width || window.innerWidth));
      height = Math.max(540, Math.floor(rect?.height || 740));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function handlePointerMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx >= 0 && lx <= rect.width && ly >= 0 && ly <= rect.height) {
        mouse.active = true;
        mouse.prevPx = mouse.px < -1000 ? lx : mouse.px;
        mouse.prevPy = mouse.py < -1000 ? ly : mouse.py;
        mouse.px = lx;
        mouse.py = ly;
        mouse.vx = Math.max(-45, Math.min(45, (lx - mouse.prevPx) * 0.9));
        mouse.vy = Math.max(-45, Math.min(45, (ly - mouse.prevPy) * 0.9));
        mouse.targetX = (lx / rect.width) * 2 - 1;
        mouse.targetY = (ly / rect.height) * 2 - 1;
      } else {
        mouse.active = false;
        mouse.targetX = 0;
        mouse.targetY = 0;
      }
    }

    function handlePointerLeave() {
      mouse.active = false;
      mouse.targetX = 0;
      mouse.targetY = 0;
    }

    function drawSkyAndSun(t: number) {
      // Sky subtly shifts warmth with cursor X
      const skyGrad = ctx!.createLinearGradient(
        0,
        0,
        width * (0.65 + mouse.x * 0.08),
        height * 0.92
      );
      skyGrad.addColorStop(0, "#1559D4");
      skyGrad.addColorStop(0.38, "#2C7EF0");
      skyGrad.addColorStop(0.72, "#75B9FC");
      skyGrad.addColorStop(0.92, "#DCEEFF");
      skyGrad.addColorStop(1, "#FFEBD2");
      ctx!.fillStyle = skyGrad;
      ctx!.fillRect(0, 0, width, height);

      // Sun position (top right, tracks mouse gently for magical depth!)
      const sunX = width * 0.87 - mouse.x * 26;
      const sunY = height * 0.16 - mouse.y * 18;

      // Volumetric God Rays radiating softly from sun
      ctx!.save();
      ctx!.translate(sunX, sunY);
      const rayCount = 9;
      for (let i = 0; i < rayCount; i++) {
        const angle =
          Math.PI * 0.52 +
          (i / (rayCount - 1)) * Math.PI * 0.55 +
          Math.sin(t * 0.25 + i) * 0.025 +
          mouse.x * 0.04;
        const rayLen = Math.max(width, height) * 0.95;
        const spread = 0.05 + (i % 2) * 0.025;
        const rayGrad = ctx!.createRadialGradient(0, 0, 20, 0, 0, rayLen);
        rayGrad.addColorStop(0, "rgba(255, 241, 188, 0.16)");
        rayGrad.addColorStop(0.45, "rgba(255, 236, 179, 0.055)");
        rayGrad.addColorStop(1, "rgba(255, 236, 179, 0)");
        ctx!.fillStyle = rayGrad;
        ctx!.beginPath();
        ctx!.moveTo(0, 0);
        ctx!.arc(0, 0, rayLen, angle - spread, angle + spread);
        ctx!.closePath();
        ctx!.fill();
      }
      ctx!.restore();

      // Sun outer atmospheric halo
      const haloRadius = 155 + Math.sin(t * 1.1) * 14;
      const haloGrad = ctx!.createRadialGradient(
        sunX,
        sunY,
        12,
        sunX,
        sunY,
        haloRadius
      );
      haloGrad.addColorStop(0, "rgba(255, 246, 204, 0.95)");
      haloGrad.addColorStop(0.28, "rgba(255, 214, 118, 0.65)");
      haloGrad.addColorStop(0.62, "rgba(255, 198, 108, 0.22)");
      haloGrad.addColorStop(1, "rgba(255, 198, 108, 0)");
      ctx!.fillStyle = haloGrad;
      ctx!.beginPath();
      ctx!.arc(sunX, sunY, haloRadius, 0, Math.PI * 2);
      ctx!.fill();

      // Crisp warm painterly sun disc
      const discGrad = ctx!.createRadialGradient(
        sunX - 6,
        sunY - 6,
        4,
        sunX,
        sunY,
        36
      );
      discGrad.addColorStop(0, "#FFFCE3");
      discGrad.addColorStop(0.65, "#FFD06B");
      discGrad.addColorStop(1, "#FBB03B");
      ctx!.fillStyle = discGrad;
      ctx!.beginPath();
      ctx!.arc(sunX, sunY, 34, 0, Math.PI * 2);
      ctx!.fill();
    }

    function drawClouds(dt: number, t: number) {
      for (const c of clouds) {
        if (!prefersReducedMotion) {
          c.x += c.speed * dt;
          if (c.x > 1.28) c.x = -0.25;
        }
        const cx = c.x * width - mouse.x * 48 * c.depth;
        const cy =
          c.y * height -
          mouse.y * 24 * c.depth +
          Math.sin(t * 0.55 + c.x * 6) * 4;

        ctx!.save();
        ctx!.translate(cx, cy);
        ctx!.scale(c.scale, c.scale);

        // Warm blush-lavender underside shadow for painterly gouache depth
        for (const p of c.puffs) {
          ctx!.fillStyle = "rgba(255, 208, 196, 0.38)";
          ctx!.beginPath();
          ctx!.arc(p.dx, p.dy + 9, p.r * 0.98, 0, Math.PI * 2);
          ctx!.fill();
        }

        // Main luminous cloud body
        for (const p of c.puffs) {
          const g = ctx!.createRadialGradient(
            p.dx - p.r * 0.2,
            p.dy - p.r * 0.3,
            p.r * 0.15,
            p.dx,
            p.dy,
            p.r
          );
          g.addColorStop(0, "rgba(255, 255, 255, 0.96)");
          g.addColorStop(0.75, "rgba(255, 245, 238, 0.88)");
          g.addColorStop(1, "rgba(255, 230, 218, 0.0)");
          ctx!.fillStyle = g;
          ctx!.beginPath();
          ctx!.arc(p.dx, p.dy, p.r * 1.12, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.restore();
      }
    }

    function drawBirds(dt: number, t: number) {
      ctx!.save();
      ctx!.strokeStyle = "rgba(22, 52, 102, 0.42)";
      ctx!.lineWidth = 1.7;
      ctx!.lineCap = "round";

      for (const b of birds) {
        if (!prefersReducedMotion) {
          b.x += b.speed * dt;
          if (b.x > 1.15) {
            b.x = -0.12;
            b.y = 0.14 + Math.random() * 0.24;
          }
        }
        const bx = b.x * width - mouse.x * 36 * b.depth;
        const by =
          b.y * height -
          mouse.y * 18 * b.depth +
          Math.sin(t * 2.2 + b.wingPhase) * 6;
        const flap = Math.sin(t * 7.5 + b.wingPhase) * 5.5 * b.scale;
        const span = 10 * b.scale;

        ctx!.beginPath();
        ctx!.moveTo(bx - span, by + flap);
        ctx!.quadraticCurveTo(bx - span * 0.45, by - 4 * b.scale, bx, by);
        ctx!.quadraticCurveTo(
          bx + span * 0.45,
          by - 4 * b.scale,
          bx + span,
          by + flap
        );
        ctx!.stroke();
      }
      ctx!.restore();
    }

    function drawMountainsLakeAndVillage(t: number) {
      const pxFar = -mouse.x * 22;
      const pyFar = -mouse.y * 10;

      // Distant misty lavender-blue mountain range
      ctx!.save();
      const mGrad = ctx!.createLinearGradient(0, height * 0.52, 0, height * 0.82);
      mGrad.addColorStop(0, "rgba(130, 159, 224, 0.78)");
      mGrad.addColorStop(1, "rgba(176, 208, 245, 0.48)");
      ctx!.fillStyle = mGrad;
      ctx!.beginPath();
      ctx!.moveTo(-40, height);
      ctx!.lineTo(-40, height * 0.72 + pyFar);
      ctx!.bezierCurveTo(
        width * 0.16 + pxFar,
        height * 0.62 + pyFar,
        width * 0.32 + pxFar,
        height * 0.74 + pyFar,
        width * 0.52 + pxFar,
        height * 0.64 + pyFar
      );
      ctx!.bezierCurveTo(
        width * 0.7 + pxFar,
        height * 0.54 + pyFar,
        width * 0.84 + pxFar,
        height * 0.5 + pyFar,
        width + 60,
        height * 0.6 + pyFar
      );
      ctx!.lineTo(width + 60, height);
      ctx!.closePath();
      ctx!.fill();

      // Closer warm-teal mountain foothills on the right
      const pxMid = -mouse.x * 36;
      const pyMid = -mouse.y * 14;
      const fGrad = ctx!.createLinearGradient(0, height * 0.58, 0, height * 0.88);
      fGrad.addColorStop(0, "#5B95B8");
      fGrad.addColorStop(0.55, "#4E8E78");
      fGrad.addColorStop(1, "#3B7A57");
      ctx!.fillStyle = fGrad;
      ctx!.beginPath();
      ctx!.moveTo(width * 0.32 + pxMid, height);
      ctx!.quadraticCurveTo(
        width * 0.58 + pxMid,
        height * 0.68 + pyMid,
        width * 0.78 + pxMid,
        height * 0.62 + pyMid
      );
      ctx!.quadraticCurveTo(
        width * 0.92 + pxMid,
        height * 0.57 + pyMid,
        width + 80,
        height * 0.66 + pyMid
      );
      ctx!.lineTo(width + 80, height);
      ctx!.closePath();
      ctx!.fill();

      // Sparkling Blue Lake (lower right-center)
      const lakeY = height * 0.77 + pyMid;
      const lakeGrad = ctx!.createLinearGradient(
        width * 0.48,
        lakeY,
        width * 0.92,
        height * 0.95
      );
      lakeGrad.addColorStop(0, "#4BA1EC");
      lakeGrad.addColorStop(0.55, "#2E7DD8");
      lakeGrad.addColorStop(1, "#1F5FB8");
      ctx!.fillStyle = lakeGrad;
      ctx!.beginPath();
      ctx!.ellipse(
        width * 0.74 + pxMid,
        lakeY + 34,
        width * 0.28,
        height * 0.085,
        -0.04,
        0,
        Math.PI * 2
      );
      ctx!.fill();

      // Animated Sunlit Shimmer Ripples on the Lake
      ctx!.strokeStyle = "rgba(255, 249, 214, 0.62)";
      ctx!.lineCap = "round";
      for (let i = 0; i < 14; i++) {
        const rx =
          width * (0.58 + (i % 7) * 0.048) +
          pxMid +
          Math.sin(t * 1.4 + i) * 7;
        const ry = lakeY + 12 + Math.floor(i / 7) * 18 + (i % 3) * 5;
        const len = 14 + Math.sin(t * 2.2 + i * 1.7) * 8;
        ctx!.lineWidth = 1.6;
        ctx!.beginPath();
        ctx!.moveTo(rx - len * 0.5, ry);
        ctx!.lineTo(rx + len * 0.5, ry);
        ctx!.stroke();
      }

      // Cozy Tiny Hillside Village Cottages (bottom right meadow slope)
      const villageX = width * 0.8 + pxMid * 1.2;
      const villageY = height * 0.8 + pyMid;
      const cottages = [
        { dx: 0, dy: 8, w: 22, h: 15 },
        { dx: 30, dy: 16, w: 19, h: 13 },
        { dx: 58, dy: 4, w: 25, h: 17 },
        { dx: -26, dy: 20, w: 18, h: 12 },
      ];
      for (const hse of cottages) {
        const hx = villageX + hse.dx;
        const hy = villageY + hse.dy;
        // Cream cottage walls
        ctx!.fillStyle = "#FFF7EA";
        ctx!.fillRect(hx, hy, hse.w, hse.h);
        // Warm terracotta roof
        ctx!.fillStyle = "#D96B43";
        ctx!.beginPath();
        ctx!.moveTo(hx - 3, hy + 1);
        ctx!.lineTo(hx + hse.w / 2, hy - 10);
        ctx!.lineTo(hx + hse.w + 3, hy + 1);
        ctx!.closePath();
        ctx!.fill();
        // Warm glowing window
        ctx!.fillStyle = "#FDE047";
        ctx!.fillRect(hx + hse.w * 0.36, hy + hse.h * 0.38, 4.5, 4.5);
      }
      ctx!.restore();
    }

    function drawCypressTree(
      x: number,
      baseY: number,
      h: number,
      w: number,
      t: number,
      phase: number
    ) {
      const sway = Math.sin(t * 1.6 + phase) * 5 + mouse.vx * 0.14;
      ctx!.save();
      ctx!.translate(x, baseY);

      // Trunk
      ctx!.fillStyle = "#4A3525";
      ctx!.fillRect(-w * 0.1, -h * 0.18, w * 0.2, h * 0.2);

      // Lush painterly cypress foliage swaying at top
      const grad = ctx!.createLinearGradient(-w, -h, w, 0);
      grad.addColorStop(0, "#1E4D2B");
      grad.addColorStop(0.55, "#2F6F37");
      grad.addColorStop(1, "#58A344");
      ctx!.fillStyle = grad;
      ctx!.beginPath();
      ctx!.moveTo(0 + sway, -h);
      ctx!.bezierCurveTo(
        w * 0.9 + sway * 0.5,
        -h * 0.65,
        w * 0.85,
        -h * 0.22,
        0,
        -h * 0.1
      );
      ctx!.bezierCurveTo(
        -w * 0.85,
        -h * 0.22,
        -w * 0.9 + sway * 0.5,
        -h * 0.65,
        0 + sway,
        -h
      );
      ctx!.closePath();
      ctx!.fill();
      ctx!.restore();
    }

    function drawForegroundMeadowAndGrass(t: number) {
      const pxNear = -mouse.x * 58;

      // Left-edge tall storybook cypress trees
      drawCypressTree(
        width * 0.04 + pxNear * 0.85,
        getForegroundHillY(width * 0.04, width, height, mouse.x) + 18,
        height * 0.34,
        36,
        t,
        0.4
      );
      drawCypressTree(
        width * 0.1 + pxNear * 0.9,
        getForegroundHillY(width * 0.1, width, height, mouse.x) + 22,
        height * 0.25,
        26,
        t,
        1.7
      );

      // Rolling sunlit foreground meadow hill
      const hillGrad = ctx!.createLinearGradient(0, height * 0.68, 0, height);
      hillGrad.addColorStop(0, "#9ADF4C");
      hillGrad.addColorStop(0.28, "#6BBF3B");
      hillGrad.addColorStop(0.7, "#3F9133");
      hillGrad.addColorStop(1, "#2A6B29");
      ctx!.fillStyle = hillGrad;
      ctx!.beginPath();
      ctx!.moveTo(-40, height + 20);
      for (let x = -40; x <= width + 40; x += 28) {
        const y = getForegroundHillY(x, width, height, mouse.x);
        ctx!.lineTo(x, y);
      }
      ctx!.lineTo(width + 40, height + 20);
      ctx!.closePath();
      ctx!.fill();

      // Warm golden sunlit dapple highlight across the hilltop
      const glowGrad = ctx!.createRadialGradient(
        width * 0.38 + pxNear,
        height * 0.78,
        20,
        width * 0.38 + pxNear,
        height * 0.82,
        width * 0.42
      );
      glowGrad.addColorStop(0, "rgba(255, 245, 160, 0.32)");
      glowGrad.addColorStop(1, "rgba(255, 245, 160, 0)");
      ctx!.fillStyle = glowGrad;
      ctx!.fillRect(0, height * 0.62, width, height * 0.4);

      // Smooth mossy hilltop rocks (3D Book Mascots now play on this sunlit grassy hill!)
      const rockX = width * 0.33 + pxNear;
      const rockY = getForegroundHillY(rockX, width, height, mouse.x) + 28;
      ctx!.fillStyle = "#8D9AA8";
      ctx!.beginPath();
      ctx!.ellipse(rockX, rockY, 46, 24, -0.08, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.fillStyle = "#B4C2CF";
      ctx!.beginPath();
      ctx!.ellipse(rockX - 8, rockY - 6, 30, 12, -0.1, 0, Math.PI * 2);
      ctx!.fill();

      // 240+ Procedural Living Grass Blades + Wildflowers with REAL-TIME Wind Wave + Cursor Wind Wake!
      for (const b of blades) {
        const bx = b.xRatio * (width + 120) - 60 + pxNear * 1.05;
        const baseY =
          getForegroundHillY(bx, width, height, mouse.x) + 12 + b.hillOffset;
        if (baseY > height + 30) continue;

        // Rolling ambient breeze wave traveling across the meadow
        const windWave =
          Math.sin(t * b.freq + b.xRatio * 7.5 + b.phase) * 10 +
          Math.sin(t * 0.8 + b.xRatio * 3.1) * 6;

        // Cursor Wind-Wake Physics: mouse movement parts & bends nearby grass blades!
        if (mouse.active && !prefersReducedMotion) {
          const dx = bx - mouse.px;
          const dy = baseY - mouse.py;
          const dist = Math.hypot(dx, dy);
          if (dist < 170) {
            const strength = (1 - dist / 170) * 1.15;
            const push =
              mouse.vx * 0.55 * strength +
              (dx >= 0 ? 1 : -1) * 14 * strength;
            b.bendVelocity += (push - b.extraBend) * 0.14;
          }
        }
        // Spring return back to equilibrium
        b.bendVelocity += -b.extraBend * 0.06;
        b.bendVelocity *= 0.84;
        b.extraBend += b.bendVelocity;

        const tipOffset = b.lean + windWave + b.extraBend;
        const tipX = bx + tipOffset;
        const tipY = baseY - b.height;

        const g = ctx!.createLinearGradient(bx, baseY, tipX, tipY);
        g.addColorStop(0, b.color);
        g.addColorStop(1, b.tipColor);
        ctx!.strokeStyle = g;
        ctx!.lineWidth = b.width;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(bx, baseY);
        ctx!.quadraticCurveTo(
          bx + tipOffset * 0.35,
          baseY - b.height * 0.55,
          tipX,
          tipY
        );
        ctx!.stroke();

        // Tiny wildflower bloom dancing on top of selected stems
        if (b.flowerColor) {
          ctx!.fillStyle = b.flowerColor;
          ctx!.beginPath();
          ctx!.arc(tipX, tipY, b.flowerSize, 0, Math.PI * 2);
          ctx!.fill();
          if (b.flowerColor === "#FFFDF5") {
            ctx!.fillStyle = "#FACC15";
            ctx!.beginPath();
            ctx!.arc(tipX, tipY, b.flowerSize * 0.42, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
      }
    }

    function drawParticlesAndWindWake(dt: number, t: number) {
      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += (p.vx + Math.sin(t + p.phase) * 0.004) * dt;
          p.y += (p.vy + Math.cos(t * 1.2 + p.phase) * 0.004) * dt;

          // Mouse wind deflection on floating seeds & pollen!
          if (mouse.active) {
            const px = p.x * width;
            const py = p.y * height;
            const dist = Math.hypot(px - mouse.px, py - mouse.py);
            if (dist < 150) {
              const force = (1 - dist / 150) * 0.00055;
              p.x += mouse.vx * force;
              p.y += mouse.vy * force - 0.0012;
            }
          }

          if (p.x > 1.06) p.x = -0.04;
          if (p.x < -0.06) p.x = 1.04;
          if (p.y < 0.05) {
            p.y = 0.94;
            p.x = Math.random();
          }
        }

        const drawX = p.x * width - mouse.x * 52 * p.depth;
        const drawY = p.y * height - mouse.y * 28 * p.depth;
        const twinkle = 0.65 + Math.sin(t * 3 + p.phase) * 0.35;

        if (p.isSeed) {
          // Dandelion fluff seed
          ctx!.save();
          ctx!.translate(drawX, drawY);
          ctx!.rotate(Math.sin(t * 1.5 + p.phase) * 0.4 + 0.3);
          ctx!.strokeStyle = `rgba(255, 253, 238, ${p.alpha * twinkle})`;
          ctx!.lineWidth = 1.1;
          ctx!.beginPath();
          ctx!.moveTo(0, 0);
          ctx!.lineTo(0, 7);
          ctx!.moveTo(-4, -3);
          ctx!.lineTo(0, 0);
          ctx!.lineTo(4, -3);
          ctx!.moveTo(0, -4.5);
          ctx!.lineTo(0, 0);
          ctx!.stroke();
          ctx!.restore();
        } else {
          // Glowing sunlit pollen mote
          const g = ctx!.createRadialGradient(
            drawX,
            drawY,
            0,
            drawX,
            drawY,
            p.size * 2.4
          );
          g.addColorStop(0, `rgba(255, 249, 200, ${p.alpha * twinkle})`);
          g.addColorStop(1, "rgba(255, 249, 200, 0)");
          ctx!.fillStyle = g;
          ctx!.beginPath();
          ctx!.arc(drawX, drawY, p.size * 2.4, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      // Soft warm sun-cursor aura gliding gently where the user points
      if (mouse.active && !prefersReducedMotion) {
        const cursorGlow = ctx!.createRadialGradient(
          mouse.px,
          mouse.py,
          2,
          mouse.px,
          mouse.py,
          135
        );
        cursorGlow.addColorStop(0, "rgba(255, 248, 214, 0.16)");
        cursorGlow.addColorStop(0.5, "rgba(255, 235, 175, 0.06)");
        cursorGlow.addColorStop(1, "rgba(255, 235, 175, 0)");
        ctx!.fillStyle = cursorGlow;
        ctx!.beginPath();
        ctx!.arc(mouse.px, mouse.py, 135, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    let lastTime = performance.now();

    function render(now: number) {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      // Damped spring interpolation for buttery-smooth mouse tracking
      mouse.x += (mouse.targetX - mouse.x) * 0.065;
      mouse.y += (mouse.targetY - mouse.y) * 0.065;
      mouse.vx *= 0.88;
      mouse.vy *= 0.88;

      callbackRef.current?.(mouse.x, mouse.y);

      ctx!.clearRect(0, 0, width, height);
      drawSkyAndSun(t);
      drawClouds(dt, t);
      drawBirds(dt, t);
      drawMountainsLakeAndVillage(t);
      drawForegroundMeadowAndGrass(t);
      drawParticlesAndWindWake(dt, t);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    }

    resize();
    render(performance.now());

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !rafId && !prefersReducedMotion) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(render);
        }
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    function onVisibilityChange() {
      if (!document.hidden && isVisible && !rafId && !prefersReducedMotion) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(render);
      }
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full block"
      aria-hidden="true"
    />
  );
}
