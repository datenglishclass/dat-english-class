import * as THREE from "three";
import { ball, mesh, shiny, soft } from "./kit";

/** Christmas outfits for the three friends. */

/** Tube whose radius changes along a flat (x, y) curve: hats and antlers. */
function taper(points: Array<[number, number]>, radius: (v: number) => number, rings = 28, sides = 36) {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const v = i / rings;
    const p = curve.getPoint(v);
    const t = curve.getTangent(v);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const r = radius(v);
      const n = Math.cos(a) * r;
      pos.push(p.x + t.y * n, p.y - t.x * n, Math.sin(a) * r);
      if (i < rings && j < sides) {
        const k = i * (sides + 1) + j;
        idx.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function santaHat() {
  const hat = new THREE.Group();
  const red = soft(0xe0313a, { rough: 0.78, coat: 0, sheen: 0.5 });
  red.side = THREE.DoubleSide;
  const fur = soft(0xffffff, { rough: 0.95, coat: 0, sheen: 0.6 });
  hat.add(mesh(taper([[0, 0], [0.02, 0.24], [0.16, 0.44], [0.4, 0.42], [0.55, 0.26]], (v) => 0.05 + 0.39 * Math.pow(1 - v, 0.95)), red));
  const brim = mesh(new THREE.TorusGeometry(0.43, 0.095, 18, 56), fur, 0, 0.0, 0);
  brim.rotation.x = Math.PI / 2;
  const tip = new THREE.Group();
  tip.position.set(0.55, 0.26, 0);
  tip.add(ball(0.125, 0.125, 0.125, fur, 0.02, -0.06, 0));
  hat.add(brim, tip);
  return { hat, tip };
}

export function antlers() {
  const brown = soft(0x9a6238, { rough: 0.6 });
  return [-1, 1].map((side) => {
    const g = new THREE.Group();
    const s = (pts: Array<[number, number]>) => pts.map(([x, y]) => [side * x, y] as [number, number]);
    const round = (r: number) => (v: number) => (v > 0.94 ? r * 0.55 * Math.sqrt(Math.max(0, 1 - ((v - 0.94) / 0.06) ** 2)) + 0.001 : r * (1 - v * 0.42));
    g.add(
      mesh(taper(s([[0, 0], [0.1, 0.22], [0.12, 0.42], [0.06, 0.64]]), round(0.062), 24, 16), brown),
      mesh(taper(s([[0.09, 0.2], [0.22, 0.28], [0.29, 0.42]]), round(0.05), 18, 14), brown),
      mesh(taper(s([[0.115, 0.38], [0.22, 0.46], [0.26, 0.58]]), round(0.044), 18, 14), brown)
    );
    // taper() turns inside out when mirrored
    brown.side = THREE.DoubleSide;
    return g;
  });
}

export const redNose = () => ball(0.085, 0.078, 0.07, shiny(0xf0232f));

export function bauble(color: number, r = 0.075) {
  const g = new THREE.Group();
  g.add(ball(r, r, r, shiny(color)), mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, r * 0.35, 14), shiny(0xffd45e), 0, r * 1.05, 0));
  return g;
}

/** Two holly leaves and three berries. */
export function holly() {
  const g = new THREE.Group();
  const green = soft(0x1f8a4c, { rough: 0.4, coat: 0.5 });
  const berry = shiny(0xe5262f);
  for (const s of [-1, 1]) {
    const l = ball(0.13, 0.062, 0.022, green, s * 0.12, 0.02, 0);
    l.rotation.z = s * 0.35;
    g.add(l);
  }
  for (const [x, y] of [[-0.035, 0], [0.04, 0.008], [0, 0.062]]) g.add(ball(0.045, 0.045, 0.045, berry, x, y, 0.035));
  return g;
}

export function candyCane() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fffdf8";
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = "#e5303a";
  for (const o of [-64, 0]) {
    x.beginPath();
    x.moveTo(o, 0);
    x.lineTo(o + 30, 0);
    x.lineTo(o + 94, 64);
    x.lineTo(o + 64, 64);
    x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 1);
  const path = new THREE.CatmullRomCurve3([[0, -0.28], [0, 0], [0, 0.26], [0.04, 0.4], [0.15, 0.46], [0.26, 0.39], [0.28, 0.28]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const mat = soft(0xffffff, { map: tex, rough: 0.25, coat: 0.8 });
  const g = new THREE.Group();
  g.add(mesh(new THREE.TubeGeometry(path, 60, 0.056, 16), mat), ball(0.056, 0.056, 0.056, soft(0xe5303a), 0, -0.28, 0), ball(0.056, 0.056, 0.056, soft(0xe5303a), 0.28, 0.28, 0));
  return g;
}
