/** Christmas Eve over the same hills as the usual home page. Still parts are painted once into layers. */

type Ctx = CanvasRenderingContext2D;

export interface Bulb {
  x: number;
  y: number;
  r: number;
  color: string;
  phase: number;
}

export interface SceneLayout {
  moonX: number;
  moonY: number;
  moonR: number;
  treeX: number;
  treeH: number;
  /** where the village stands, as a share of the width */
  villageX: number;
  villageScale: number;
}

export const LIGHTS = ["#ffd166", "#ff5d5d", "#7be0ff", "#8ef0a0", "#ff9ad5"];

export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Same hill the mascots stand on in the everyday scene. */
export function hillY(x: number, w: number, h: number) {
  const n = x / Math.max(w, 1);
  const knoll = Math.sin(n * Math.PI * 1.15 + 0.35) * (h * 0.11) + Math.cos(n * Math.PI * 2.4 - 0.6) * (h * 0.028);
  return h * 0.87 - knoll + Math.max(0, n - 0.55) * (h * 0.16);
}

export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.35, `rgba(${rgb},${a * 0.42})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function paintSky(ctx: Ctx, w: number, h: number, L: SceneLayout) {
  const g = ctx.createLinearGradient(0, 0, w * 0.05, h * 0.74);
  g.addColorStop(0, "#0a1d55");
  g.addColorStop(0.36, "#17408f");
  g.addColorStop(0.64, "#3b6cc0");
  g.addColorStop(0.84, "#8fb0ea");
  g.addColorStop(0.95, "#e6d6e4");
  g.addColorStop(1, "#ffdcb8");
  ctx.fillStyle = g;
  ctx.fillRect(-200, 0, w + 400, h);

  const rand = seeded(2412);
  for (let i = 0; i < 170; i++) {
    const y = Math.pow(rand(), 1.5) * h * 0.62;
    const r = 0.5 + rand() * 1.1;
    ctx.fillStyle = `rgba(255,250,232,${(0.25 + rand() * 0.6) * (1 - y / (h * 0.72))})`;
    ctx.beginPath();
    ctx.arc(rand() * (w + 200) - 100, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const { moonX: mx, moonY: my, moonR: mr } = L;
  glow(ctx, mx, my, mr * 6.5, "255,240,205", 0.5);
  const disc = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.35, mr * 0.1, mx, my, mr);
  disc.addColorStop(0, "#fffdf0");
  disc.addColorStop(0.75, "#ffeec4");
  disc.addColorStop(1, "#f9dca0");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(226,190,128,.3)";
  for (const [dx, dy, r] of [[-0.35, 0.2, 0.2], [0.3, -0.28, 0.14], [0.22, 0.4, 0.11], [-0.12, -0.45, 0.09]]) {
    ctx.beginPath();
    ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function ridge(ctx: Ctx, w: number, h: number, y: (n: number) => number, fill: CanvasGradient | string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-120, h + 10);
  for (let x = -120; x <= w + 120; x += 12) ctx.lineTo(x, y(x / w));
  ctx.lineTo(w + 120, h + 10);
  ctx.closePath();
  ctx.fill();
}

const vertical = (ctx: Ctx, y0: number, y1: number, stops: Array<[number, string]>) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
};

/** One skirt of a fir: pointed top, scalloped hem. */
function skirt(ctx: Ctx, x: number, top: number, bottom: number, half: number, bumps: number, drop: number) {
  const th = bottom - top;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x + half * 0.34, top + th * 0.62, x + half, bottom);
  for (let i = 0; i < bumps; i++) {
    const a = x + half - (2 * half * (i + 1)) / bumps;
    ctx.quadraticCurveTo(a + half / bumps, bottom + drop, a, bottom + (i === bumps - 1 ? 0 : drop * 0.12));
  }
  ctx.quadraticCurveTo(x - half * 0.34, top + th * 0.62, x, top);
  ctx.closePath();
}

/** A snowy fir; with `lights` it is the class Christmas tree and gives its bulbs back. */
export function paintFir(ctx: Ctx, x: number, base: number, h: number, o: { lights?: boolean; far?: number } = {}): Bulb[] {
  const bulbs: Bulb[] = [];
  const far = o.far ?? 0;
  const tiers = o.lights ? 5 : 4;
  const wide = h * (o.lights ? 0.33 : 0.27);
  ctx.save();
  ctx.globalAlpha = 1 - far * 0.45;
  ctx.fillStyle = "#4b3440";
  ctx.fillRect(x - h * 0.028, base - h * 0.12, h * 0.056, h * 0.13);
  const top = base - h;
  const body = h * 0.92;
  const rand = seeded(Math.round(x * 13 + h * 7) + 5);
  for (let i = tiers - 1; i >= 0; i--) {
    const k = (i + 1) / tiers;
    const t0 = top + body * (i === 0 ? 0 : (i / tiers) * 0.84);
    const t1 = top + body * k * (0.94 + 0.06 * k);
    const half = wide * (0.26 + 0.74 * k);
    const g = ctx.createLinearGradient(x - half, t0, x + half, t1);
    g.addColorStop(0, far ? "#3d6d8c" : "#12433f");
    g.addColorStop(0.6, far ? "#4e83a0" : "#1c5f4d");
    g.addColorStop(1, far ? "#6b9db5" : "#2f7d5c");
    ctx.fillStyle = g;
    skirt(ctx, x, t0, t1, half, 5, half * 0.17);
    ctx.fill();
    // soft shade under the skirt above
    if (i > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "rgba(7,30,48,.22)";
      ctx.beginPath();
      ctx.ellipse(x, t0 + (t1 - t0) * 0.42, half * 0.7, (t1 - t0) * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // snow lying on it
    const sg = ctx.createLinearGradient(x - half, 0, x + half, 0);
    sg.addColorStop(0, "#c5d8f6");
    sg.addColorStop(0.55, "#f4f8ff");
    sg.addColorStop(1, "#ffffff");
    ctx.fillStyle = sg;
    const st = i === 0 ? t0 : t0 + (t1 - t0) * 0.3;
    if (!o.lights || i === 0) {
      skirt(ctx, x, st, st + (t1 - st) * 0.52, half * (i === 0 ? 0.46 : 0.56), 4, half * 0.13);
      ctx.fill();
    } else {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * half * 0.5, t0 + (t1 - t0) * 0.62);
        ctx.quadraticCurveTo(x + s * half * 0.8, t1 - half * 0.16, x + s * half, t1);
        ctx.quadraticCurveTo(x + s * half * 0.82, t1 + half * 0.1, x + s * half * 0.66, t1 - half * 0.03);
        ctx.quadraticCurveTo(x + s * half * 0.56, t1 - half * 0.02, x + s * half * 0.5, t0 + (t1 - t0) * 0.62);
        ctx.fill();
      }
    }
    if (o.lights) {
      const n = 3 + i * 2;
      const lx = (u: number) => x + (u - 0.5) * 2 * half * 0.86;
      const ly = (u: number) => t1 - half * 0.2 + Math.sin(u * Math.PI) * half * 0.2;
      ctx.strokeStyle = "rgba(255,226,150,.5)";
      ctx.lineWidth = Math.max(1, h * 0.004);
      ctx.beginPath();
      for (let j = 0; j <= 16; j++) ctx.lineTo(lx(j / 16), ly(j / 16));
      ctx.stroke();
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n;
        bulbs.push({ x: lx(u), y: ly(u) + h * 0.008, r: h * 0.0125, color: LIGHTS[(j + i * 2) % LIGHTS.length], phase: rand() * 6.3 });
      }
    }
  }
  ctx.restore();
  return bulbs;
}

function house(ctx: Ctx, x: number, y: number, w: number, h: number, wall: string, lit: Bulb[]) {
  ctx.fillStyle = wall;
  ctx.fillRect(x, y - h, w, h);
  ctx.fillStyle = "rgba(20,30,80,.16)";
  ctx.fillRect(x, y - h, w * 0.3, h);
  // chimney
  ctx.fillStyle = "#a3614f";
  ctx.fillRect(x + w * 0.68, y - h - w * 0.5, w * 0.14, w * 0.36);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + w * 0.66, y - h - w * 0.54, w * 0.18, w * 0.07);
  // snowy roof
  const rg = ctx.createLinearGradient(x, 0, x + w, 0);
  rg.addColorStop(0, "#b9cff2");
  rg.addColorStop(1, "#ffffff");
  ctx.fillStyle = "#c2553f";
  ctx.beginPath();
  ctx.moveTo(x - w * 0.12, y - h + w * 0.07);
  ctx.lineTo(x + w / 2, y - h - w * 0.5);
  ctx.lineTo(x + w * 1.12, y - h + w * 0.07);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.14, y - h - w * 0.0);
  ctx.quadraticCurveTo(x + w * 0.3, y - h - w * 0.36, x + w / 2, y - h - w * 0.6);
  ctx.quadraticCurveTo(x + w * 0.7, y - h - w * 0.36, x + w * 1.14, y - h - w * 0.0);
  for (let i = 0; i < 4; i++) {
    const a = x + w * 1.14 - (w * 1.28 * (i + 1)) / 4;
    ctx.quadraticCurveTo(a + w * 0.16, y - h + w * (i % 2 ? 0.02 : -0.08), a, y - h - w * (i === 3 ? 0 : 0.12));
  }
  ctx.closePath();
  ctx.fill();
  // windows
  for (const u of [0.18, 0.6]) {
    ctx.fillStyle = "#ffd873";
    ctx.fillRect(x + w * u, y - h * 0.68, w * 0.22, h * 0.36);
    ctx.fillStyle = "rgba(120,60,40,.55)";
    ctx.fillRect(x + w * (u + 0.1), y - h * 0.68, w * 0.02, h * 0.36);
    lit.push({ x: x + w * (u + 0.11), y: y - h * 0.5, r: w * 0.55, color: "255,204,110", phase: x * 0.7 + u * 9 });
  }
}

/** Far ranges, frozen lake, village and the woods around it. */
export function paintMiddle(ctx: Ctx, w: number, h: number, L: SceneLayout) {
  ridge(ctx, w, h, (n) => h * (0.665 - 0.05 * Math.sin(n * 5.2 + 0.8) - 0.035 * Math.sin(n * 11 + 2) - 0.012 * Math.sin(n * 31)),
    vertical(ctx, h * 0.56, h * 0.82, [[0, "#a9c0ee"], [1, "#d6e3fa"]]));
  const near = (n: number) => h * (0.72 - 0.085 * Math.exp(-(((n - 0.86) / 0.27) ** 2)) - 0.03 * Math.sin(n * 6 + 1.2));
  const rand = seeded(77);
  for (let i = 0; i < 26; i++) {
    const n = rand() * 1.1 - 0.05;
    paintFir(ctx, n * w, near(n) + 5, h * (0.05 + rand() * 0.035), { far: 1 });
  }
  ridge(ctx, w, h, near, vertical(ctx, h * 0.6, h * 0.9, [[0, "#e9f1ff"], [0.45, "#c4d8f6"], [1, "#9dbbe8"]]));

  // frozen lake
  const ly = h * 0.8;
  const lh = Math.min(h * 0.06, w * 0.055); // stays flat on tall phone screens
  const lake = ctx.createLinearGradient(w * 0.48, ly - 20, w * 0.95, ly + 40);
  lake.addColorStop(0, "#86b4ec");
  lake.addColorStop(0.5, "#b8d6fb");
  lake.addColorStop(1, "#6d9fe0");
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath();
  ctx.ellipse(w * 0.74, ly - 2, w * 0.265, lh * 1.1, -0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lake;
  ctx.beginPath();
  ctx.ellipse(w * 0.74, ly + 3, w * 0.255, lh, -0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.5)";
  ctx.lineWidth = 1.4;
  for (const [a, b, c] of [[0.6, -0.2, 0.09], [0.7, 0.3, 0.13], [0.8, -0.33, 0.07], [0.66, 0.6, 0.06]]) {
    ctx.beginPath();
    ctx.moveTo(w * a, ly + lh * b);
    ctx.quadraticCurveTo(w * (a + c / 2), ly + lh * (b - 0.23), w * (a + c), ly + lh * (b + 0.07));
    ctx.stroke();
  }

  // village on the far shore
  const windows: Bulb[] = [];
  const chimneys: Array<{ x: number; y: number }> = [];
  const s = L.villageScale;
  const vx = L.villageX * w;
  const ground = (x: number) => near(x / w) + 30 * s;
  const rows: Array<[number, number, number, number, string]> = [
    [-128, -8, 34, 24, "#e9c9b0"], [-84, 4, 40, 28, "#f3dcc0"], [44, 2, 42, 30, "#eccdb8"], [98, -6, 36, 25, "#f6e2c8"],
    [-34, 16, 36, 25, "#f0d5c2"], [142, 8, 32, 22, "#e6c6b2"],
  ];
  for (const [dx, h0] of [[-160, 74], [-60, 62], [84, 66], [186, 80], [214, 58], [-196, 60]]) {
    paintFir(ctx, vx + dx * s, ground(vx + dx * s) - 6 * s, h0 * s);
  }
  // little church
  const cx = vx + 6 * s;
  const cy = ground(cx) + 4 * s;
  ctx.fillStyle = "#f7e6cf";
  ctx.fillRect(cx - 11 * s, cy - 62 * s, 22 * s, 62 * s);
  ctx.fillStyle = "rgba(20,30,80,.14)";
  ctx.fillRect(cx - 11 * s, cy - 62 * s, 7 * s, 62 * s);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(cx - 15 * s, cy - 60 * s);
  ctx.quadraticCurveTo(cx - 3 * s, cy - 72 * s, cx, cy - 98 * s);
  ctx.quadraticCurveTo(cx + 3 * s, cy - 72 * s, cx + 15 * s, cy - 60 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd166";
  star(ctx, cx, cy - 102 * s, 5.5 * s);
  ctx.fillStyle = "#ffd873";
  ctx.beginPath();
  ctx.arc(cx, cy - 46 * s, 4.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 3.5 * s, cy - 32 * s, 7 * s, 14 * s);
  windows.push({ x: cx, y: cy - 40 * s, r: 26 * s, color: "255,204,110", phase: 1 });
  for (const [dx, dy, hw, hh, wall] of rows) {
    const x = vx + dx * s;
    const y = ground(x) + dy * s;
    house(ctx, x, y, hw * s, hh * s, wall, windows);
    chimneys.push({ x: x + hw * s * 0.75, y: y - hh * s - hw * s * 0.52 });
  }
  return { windows, chimneys };
}

export function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const q = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  ctx.fill();
}

function present(ctx: Ctx, x: number, y: number, w: number, h: number, box: string, ribbon: string) {
  ctx.fillStyle = box;
  ctx.fillRect(x, y - h, w, h);
  ctx.fillStyle = "rgba(10,20,60,.14)";
  ctx.fillRect(x, y - h, w * 0.26, h);
  ctx.fillStyle = "rgba(255,255,255,.22)";
  ctx.fillRect(x - w * 0.05, y - h, w * 1.1, h * 0.24);
  ctx.fillStyle = ribbon;
  ctx.fillRect(x + w * 0.42, y - h, w * 0.16, h);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5 + s * w * 0.15, y - h - w * 0.08, w * 0.16, w * 0.09, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The snowy hill in front, with the lit tree and its presents. */
export function paintNear(ctx: Ctx, w: number, h: number, L: SceneLayout): { bulbs: Bulb[]; topX: number; topY: number } {
  for (const [n, k] of [[0.035, 0.36], [0.095, 0.25], [-0.02, 0.27]]) paintFir(ctx, n * w, hillY(n * w, w, h) + 16, Math.min(h * k, w * k * 1.2));
  const tx = L.treeX * w;
  const base = hillY(tx, w, h) + L.treeH * 0.05;
  glow(ctx, tx, base - L.treeH * 0.45, L.treeH * 0.85, "255,214,140", 0.34);

  ridge(ctx, w, h, (n) => hillY(n * w, w, h), vertical(ctx, h * 0.72, h, [[0, "#ffffff"], [0.3, "#e6efff"], [0.75, "#bfd5f7"], [1, "#a5c2ee"]]));
  // blue hollows and tiny sparkles in the snow
  const rand = seeded(99);
  for (let i = 0; i < 7; i++) {
    const x = rand() * w;
    ctx.fillStyle = "rgba(128,164,224,.16)";
    ctx.beginPath();
    ctx.ellipse(x, hillY(x, w, h) + h * (0.05 + rand() * 0.1), w * (0.07 + rand() * 0.1), h * 0.014, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    ctx.fillStyle = `rgba(255,255,255,${0.5 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, hillY(x, w, h) + 6 + rand() * h * 0.16, 0.7 + rand() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // warm light the tree throws on the snow
  ctx.save();
  ctx.translate(tx, base + L.treeH * 0.02);
  ctx.scale(1, 0.24);
  glow(ctx, 0, 0, L.treeH * 0.7, "255,196,110", 0.55);
  ctx.restore();
  const bulbs = paintFir(ctx, tx, base, L.treeH, { lights: true });
  const u = L.treeH / 300;
  present(ctx, tx - 66 * u, base + 12 * u, 34 * u, 28 * u, "#e5484d", "#ffe6a8");
  present(ctx, tx - 28 * u, base + 17 * u, 26 * u, 20 * u, "#2f6fe0", "#ffffff");
  present(ctx, tx + 30 * u, base + 14 * u, 38 * u, 24 * u, "#2a9d6f", "#ffd166");
  present(ctx, tx + 12 * u, base + 19 * u, 20 * u, 17 * u, "#ffb03a", "#e5484d");
  return { bulbs, topX: tx, topY: base - L.treeH };
}

/* ------------------------------ sleigh ------------------------------ */

function reindeer(ctx: Ctx, gallop: number) {
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(8, -2);
  ctx.lineTo(14, -10);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(17, -11.5, 5, 2.7, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (const d of [0, 3]) {
    ctx.moveTo(14 - d, -13);
    ctx.quadraticCurveTo(10 - d, -19, 13 - d, -24);
    ctx.moveTo(11.6 - d, -18);
    ctx.lineTo(16 - d, -21);
  }
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  const a = Math.sin(gallop) * 5;
  for (const [x, k] of [[8, 1], [6, 0.6], [-8, -1], [-6, -0.6]]) {
    ctx.moveTo(x, 2);
    ctx.quadraticCurveTo(x + a * k * 0.6 + 1, 8, x + a * k * 1.4, 13);
  }
  ctx.moveTo(-10, -2);
  ctx.lineTo(-14, -5);
  ctx.stroke();
}

/** Sleigh and three reindeer, flying right, centred on the sleigh. */
export function paintSleigh(ctx: Ctx, x: number, y: number, angle: number, size: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.fillStyle = ctx.strokeStyle = "#08143a";
  ctx.lineCap = ctx.lineJoin = "round";
  // reins
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(10, -7);
  ctx.quadraticCurveTo(50, 2, 118, -5);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(44 + i * 34, Math.sin(t * 5 - i * 0.9) * 1.6);
    reindeer(ctx, t * 9 + i * 1.3);
    ctx.restore();
  }
  // sleigh body
  ctx.beginPath();
  ctx.moveTo(-22, -14);
  ctx.quadraticCurveTo(-24, 6, -8, 7);
  ctx.lineTo(12, 7);
  ctx.quadraticCurveTo(22, 5, 20, -6);
  ctx.quadraticCurveTo(12, -1, 4, -3);
  ctx.lineTo(-10, -3);
  ctx.quadraticCurveTo(-15, -5, -22, -14);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-24, 13);
  ctx.lineTo(16, 13);
  ctx.quadraticCurveTo(26, 12, 25, 4);
  ctx.moveTo(-10, 7);
  ctx.lineTo(-10, 13);
  ctx.moveTo(8, 7);
  ctx.lineTo(8, 13);
  ctx.stroke();
  // sack and driver
  ctx.beginPath();
  ctx.ellipse(-12, -10, 9, 9, 0.2, 0, Math.PI * 2);
  ctx.ellipse(3, -9, 6.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4, -19, 4.2, 0, Math.PI * 2);
  ctx.moveTo(8, -21);
  ctx.quadraticCurveTo(3, -30, -5, -25);
  ctx.lineTo(0, -20);
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(5, -11);
  ctx.lineTo(12, -8);
  ctx.stroke();
  ctx.restore();
}
