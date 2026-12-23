import * as THREE from "three";

/** Shared pieces for the three home-page mascots: materials, faces, limbs, fins. */

export interface Rig {
  key: "radish" | "bear" | "goldfish";
  root: THREE.Group;
  /** pivots on the ground: hops, squash & stretch */
  body: THREE.Group;
  head: THREE.Group;
  /** left (-1) and right (+1); rotation.z = side * angle, 0 = hanging, ~2.6 = up */
  arms: [THREE.Group, THREE.Group];
  feet: [THREE.Object3D, THREE.Object3D];
  eyesOpen: THREE.Object3D[];
  eyesHappy: THREE.Object3D[];
  blob: THREE.Mesh;
  /** height where the star bounces off the head, standing still */
  top: number;
  /** loose parts (leaves, ears, fins): `s` is a springy lag behind the hop */
  flex: (s: number, t: number) => void;
  x: number;
  z: number;
  turn: number;
  phase: number;
  external: boolean;
}

/** Front surface of a shape, in the space its face is drawn in. */
export type Surface = (x: number, y: number) => number;

export const ellipsoid = (a: number, b: number, c: number): Surface => (x, y) =>
  c * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2));

/* ---------------------------- materials ---------------------------- */

/** Soft-touch toy surface: matt, with a pale bloom at the edges. */
export function soft(color: number, o: { rough?: number; coat?: number; sheen?: number; vertex?: boolean; map?: THREE.Texture } = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: o.vertex || o.map ? 0xffffff : c,
    vertexColors: Boolean(o.vertex),
    map: o.map ?? null,
    roughness: o.rough ?? 0.58,
    metalness: 0,
    clearcoat: o.coat ?? 0.12,
    clearcoatRoughness: 0.4,
    sheen: o.sheen ?? 0.25,
    sheenRoughness: 0.45,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55),
  });
}

/** Hard glossy plastic: glasses, headphones, buttons. */
export const shiny = (color: number) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.24, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12 });

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function ball(rx: number, ry: number, rz: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const big = Math.max(rx, ry, rz) > 0.3;
  const m = mesh(new THREE.SphereGeometry(1, big ? 40 : 22, big ? 28 : 16), mat, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
}

/* ----------------------------- shapes ------------------------------ */

/** Smooth turned body from a few [radius, y] points; `radius(y)` gives its surface back. */
export function turned(points: Array<[number, number]>, segments = 60) {
  const pts = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(60);
  for (const p of pts) p.x = Math.max(0, p.x);
  const geo = new THREE.LatheGeometry(pts, segments);
  const radius = (y: number) => {
    for (let i = 1; i < pts.length; i++) {
      if (y <= pts[i].y) {
        const a = pts[i - 1];
        const b = pts[i];
        return THREE.MathUtils.lerp(a.x, b.x, (y - a.y) / Math.max(1e-6, b.y - a.y));
      }
    }
    return 0;
  };
  const front: Surface = (x, y) => Math.sqrt(Math.max(0, radius(y) ** 2 - x * x));
  return { geo, radius, front };
}

/** Colour a geometry from bottom to top: stops are [y, colour]. */
export function paintByHeight(geo: THREE.BufferGeometry, stops: Array<[number, number]>) {
  const pos = geo.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const cols = stops.map(([y, c]) => [y, new THREE.Color(c)] as const);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    let k = 0;
    while (k < cols.length - 2 && y > cols[k + 1][0]) k++;
    const [y0, c0] = cols[k];
    const [y1, c1] = cols[k + 1];
    c.copy(c0).lerp(c1, THREE.MathUtils.smoothstep(y, y0, y1));
    c.toArray(out, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return geo;
}

/** Thin fan with pleats and a scalloped edge (fish fins). Angles in radians, 0 = +x. */
export function fan(from: number, to: number, reach: (u: number) => number, pleats: number, inner: number, outer: number) {
  const NA = pleats * 8;
  const NR = 8;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const a = new THREE.Color(inner);
  const b = new THREE.Color(outer);
  const c = new THREE.Color();
  for (let i = 0; i <= NA; i++) {
    const u = i / NA;
    const ang = THREE.MathUtils.lerp(from, to, u);
    const wave = 0.5 - 0.5 * Math.cos(u * pleats * Math.PI * 2); // 0 at each crease
    const R = reach(u) * (0.93 + 0.07 * Math.sqrt(wave));
    for (let j = 0; j <= NR; j++) {
      const v = j / NR;
      const r = v * R;
      pos.push(Math.cos(ang) * r, Math.sin(ang) * r, (wave - 0.5) * 0.045 * v + Math.sin(u * Math.PI * 2.2) * 0.07 * v * v);
      c.copy(a).lerp(b, v * v * (0.8 + 0.2 * wave));
      col.push(c.r, c.g, c.b);
      if (i < NA && j < NR) {
        const k = i * (NR + 1) + j;
        idx.push(k, k + 1, k + NR + 1, k + 1, k + NR + 2, k + NR + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Plump pointed leaf growing along +y, curling backwards, with a raised midrib. */
export function leaf(length: number, width: number, curl: number) {
  const geo = new THREE.SphereGeometry(1, 28, 24);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const v = (p.getY(i) + 1) / 2;
    const z = p.getZ(i);
    const w = Math.sin(Math.PI * Math.pow(v, 0.72)) * 0.92 + 0.1 * (1 - v);
    const ring = Math.sqrt(Math.max(1e-5, x * x + z * z));
    const nx = x / ring;
    const nz = z / ring;
    const crease = nz > 0 ? 1 - 0.55 * Math.exp(-(nx * nx) / 0.02) : 1;
    p.setXYZ(i, nx * w * width, v * length, nz * w * 0.075 * crease - Math.pow(v, 2) * curl + Math.abs(nx) * w * 0.05);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Bow or scarf tail: a soft petal along -y. */
export function petal(mat: THREE.Material, length: number, width: number, thick = 0.05) {
  const g = new THREE.Group();
  g.add(ball(width / 2, length / 2, thick, mat, 0, -length / 2, 0));
  return g;
}

/* ------------------------------ faces ------------------------------ */

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A picture laid onto a curved surface, centred on (cx, cy) so it can be squeezed (blink). */
export function decal(surface: Surface, cx: number, cy: number, w: number, h: number, tex: THREE.Texture, order: number, gloss = 0) {
  const geo = new THREE.PlaneGeometry(w, h, 8, 8);
  const p = geo.attributes.position;
  const z0 = surface(cx, cy);
  for (let i = 0; i < p.count; i++) p.setZ(i, surface(cx + p.getX(i), cy + p.getY(i)) - z0 + 0.008);
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    roughness: gloss ? 0.16 : 0.6,
    clearcoat: gloss,
    polygonOffset: true,
    polygonOffsetFactor: -2 * order,
    polygonOffsetUnits: -2 * order,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx, cy, z0);
  m.renderOrder = order;
  return m;
}

const INK = "#1d1a3a";

function eyeTexture(iris: string, lashes: -1 | 0 | 1) {
  return canvasTexture(256, (ctx, s) => {
    ctx.translate(s / 2, s / 2);
    if (lashes) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      for (const [x0, y0, x1, y1] of [[54, -66, 88, -88], [70, -38, 110, -48], [36, -86, 56, -114]]) {
        ctx.beginPath();
        ctx.moveTo(x0 * lashes, y0);
        ctx.lineTo(x1 * lashes, y1);
        ctx.stroke();
      }
    }
    const oval = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    oval(0, 0, 76, 98, INK);
    const g = ctx.createLinearGradient(0, -10, 0, 90);
    g.addColorStop(0, INK);
    g.addColorStop(1, iris);
    oval(0, 8, 62, 82, g);
    oval(-24, -42, 27, 31, "#ffffff");
    oval(27, 44, 13, 14, "rgba(255,255,255,.92)");
    oval(34, -8, 6, 7, "rgba(255,255,255,.8)");
  });
}

function happyEyeTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 27;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(s / 2, s * 0.66, 66, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  });
}

function cheekTexture(rgb: string) {
  return canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, `rgba(${rgb},.72)`);
    g.addColorStop(0.5, `rgba(${rgb},.46)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

/** Open laughing mouth; `bear` adds the little line up to the nose. */
export function mouthTexture(bear = false) {
  return canvasTexture(256, (ctx, s) => {
    ctx.translate(s / 2, s / 2);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (bear) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(0, -58);
      ctx.moveTo(-92, -70);
      ctx.quadraticCurveTo(-46, -22, 0, -58);
      ctx.quadraticCurveTo(46, -22, 92, -70);
      ctx.stroke();
    }
    const top = bear ? -40 : -58;
    const half = bear ? 48 : 92;
    const drop = bear ? 88 : 132;
    const lips = new Path2D();
    lips.moveTo(-half, top);
    lips.quadraticCurveTo(0, top + 26, half, top);
    lips.bezierCurveTo(half + 4, top + drop * 0.72, half * 0.5, top + drop, 0, top + drop);
    lips.bezierCurveTo(-half * 0.5, top + drop, -half - 4, top + drop * 0.72, -half, top);
    lips.closePath();
    ctx.fillStyle = "#6d1732";
    ctx.fill(lips);
    ctx.save();
    ctx.clip(lips);
    ctx.fillStyle = "#ff7f98";
    ctx.beginPath();
    ctx.ellipse(0, top + drop, half * 0.66, drop * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    ctx.stroke(lips);
  });
}

export function smileyTexture() {
  return canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    for (const x of [46, 82]) {
      ctx.beginPath();
      ctx.ellipse(x, 54, 7, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(s / 2, 64, 26, 0.35, Math.PI - 0.35);
    ctx.stroke();
  });
}

export function stripeTexture() {
  const tex = canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#2f6fe0";
    for (let i = 0; i < 6; i++) ctx.fillRect(0, (i + 0.32) * (s / 6), s, s / 6 / 2.7);
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function face(
  surface: Surface,
  o: { eyeX: number; eyeY: number; eyeW: number; iris: string; cheek: string; cheekX: number; cheekY: number; cheekR: number; lashes?: boolean }
) {
  const parts: THREE.Object3D[] = [];
  const open: THREE.Object3D[] = [];
  const happy: THREE.Object3D[] = [];
  for (const side of [-1, 1] as const) {
    const eye = decal(surface, side * o.eyeX, o.eyeY, o.eyeW, o.eyeW, eyeTexture(o.iris, o.lashes ? side : 0), 4, 0.9);
    const arc = decal(surface, side * o.eyeX, o.eyeY, o.eyeW, o.eyeW, happyEyeTexture(), 4);
    arc.visible = false;
    open.push(eye);
    happy.push(arc);
    parts.push(eye, arc, decal(surface, side * o.cheekX, o.cheekY, o.cheekR * 2.3, o.cheekR * 1.8, cheekTexture(o.cheek), 2));
  }
  return { parts, open, happy };
}

/* ------------------------------ limbs ------------------------------ */

/** Arm hanging from its shoulder, ending in a mitten with a thumb. */
export function arm(side: -1 | 1, x: number, y: number, z: number, skin: THREE.Material, sleeve?: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(side * x, y, z);
  g.add(mesh(new THREE.CapsuleGeometry(0.105, 0.26, 10, 24), skin, 0, -0.17, 0));
  g.add(ball(0.145, 0.155, 0.13, skin, 0, -0.4, 0.01));
  const thumb = ball(0.055, 0.085, 0.055, skin, -side * 0.12, -0.35, 0.05);
  thumb.rotation.z = -side * 0.7;
  g.add(thumb);
  if (sleeve) {
    const s = turned([[0.0, 0.1], [0.1, 0.075], [0.15, 0.0], [0.165, -0.1], [0.172, -0.2]].reverse() as Array<[number, number]>, 32);
    (sleeve as THREE.MeshPhysicalMaterial).side = THREE.DoubleSide;
    g.add(mesh(s.geo, sleeve));
  }
  return g;
}

export function foot(x: number, mat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, 0.14, 0.1);
  g.add(ball(0.175, 0.135, 0.235, mat, 0, 0, 0.03));
  return g;
}

export function contactShadow(rgb = "12,58,30") {
  const tex = canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, `rgba(${rgb},.62)`);
    g.addColorStop(0.5, `rgba(${rgb},.26)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  return m;
}
