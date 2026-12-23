import * as THREE from "three";
import {
  arm,
  ball,
  contactShadow,
  decal,
  ellipsoid,
  face,
  fan,
  foot,
  leaf,
  mesh,
  mouthTexture,
  paintByHeight,
  petal,
  shiny,
  smileyTexture,
  soft,
  stripeTexture,
  turned,
  type Rig,
} from "./kit";
import { antlers, bauble, candyCane, holly, redNose, santaHat } from "./noel";

/** The three friends from the IELTS book covers. Feet stand on y = 0, faces look at +z.
    `noel` dresses them for Christmas. */

function base(noel: boolean) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const blob = contactShadow(noel ? "38,72,140" : undefined);
  body.add(head);
  root.add(body, blob);
  return { root, body, head, blob };
}

/* ---------------------------- Củ Cải Tím --------------------------- */

export function buildRadish(noel = false): Rig {
  const { root, body, head, blob } = base(noel);
  const yellow = soft(0xffcc2e, { rough: 0.5 });
  const white = soft(0xfffaf3, { rough: 0.6 });
  const green = soft(0x5cc83f, { rough: 0.45, coat: 0.3 });
  const greenDeep = soft(0x37a344, { rough: 0.45, coat: 0.3 });
  const gold = shiny(0xffc52b);

  const bulb = turned([
    [0, 0.15], [0.24, 0.16], [0.5, 0.27], [0.71, 0.5], [0.82, 0.82], [0.82, 1.12], [0.72, 1.4], [0.5, 1.6], [0.22, 1.69], [0, 1.7],
  ]);
  paintByHeight(bulb.geo, [[0.2, 0xfff4ec], [0.5, 0xf7d9f2], [0.92, 0xb884f2], [1.7, 0x9a5ee6]]);
  head.add(mesh(bulb.geo, soft(0xb884f2, { vertex: true, rough: 0.5, coat: 0.22 })));

  const f = face(bulb.front, {
    eyeX: 0.29, eyeY: 0.99, eyeW: 0.36, iris: "#7a4fd0", cheek: "255,120,176", cheekX: 0.5, cheekY: 0.8, cheekR: 0.13,
  });
  head.add(...f.parts, decal(bulb.front, 0, 0.8, 0.3, 0.3, mouthTexture(), 3));

  // Leaves
  const crown = new THREE.Group();
  crown.position.set(0, 1.66, 0);
  crown.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 20), greenDeep, 0, 0.04, 0));
  const leaves = [
    { g: leaf(0.78, 0.23, 0.22), mat: green, z: 0.86, y: 0.1, side: -1 },
    { g: leaf(0.7, 0.21, 0.2), mat: green, z: -0.92, y: -0.1, side: 1 },
    { g: leaf(0.66, 0.19, 0.16), mat: greenDeep, z: -0.06, y: 0, side: 0 },
  ].map((l) => {
    const p = new THREE.Group();
    p.position.y = 0.06;
    p.rotation.set(l.side === 0 ? -0.18 : 0, l.y, l.z);
    p.add(mesh(l.g, l.mat));
    if (noel) {
      const b = bauble(l.side < 0 ? 0xe5262f : l.side > 0 ? 0xffc52b : 0x2f7de0);
      b.position.set(l.side * 0.04, l.side === 0 ? 0.42 : 0.5, 0.1);
      b.rotation.z = -l.z;
      p.add(b);
    }
    crown.add(p);
    return { p, z: l.z, side: l.side };
  });
  head.add(crown);

  // Sunglasses pushed up on the forehead
  const shades = new THREE.Group();
  shades.position.set(0, 1.4, bulb.front(0.2, 1.4) + 0.035);
  shades.rotation.x = -0.5;
  const lens = new THREE.MeshPhysicalMaterial({ color: 0x3b2f7d, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  for (const side of [-1, 1]) {
    const rim = mesh(new THREE.TorusGeometry(0.19, 0.036, 16, 44), gold, side * 0.235, 0, 0);
    const glass = ball(0.185, 0.185, 0.045, lens, side * 0.235, 0, 0);
    const temple = mesh(new THREE.CapsuleGeometry(0.022, 0.3, 6, 12), gold, side * 0.455, 0.0, -0.17);
    temple.rotation.x = Math.PI / 2;
    temple.rotation.z = -side * 0.3;
    shades.add(rim, glass, temple);
  }
  const bridge = mesh(new THREE.TorusGeometry(0.055, 0.024, 10, 20, Math.PI), gold, 0, 0.0, 0.01);
  shades.add(bridge);
  head.add(shades);

  // Little flower tucked beside the leaves
  const flower = new THREE.Group();
  flower.position.set(0.14, 1.72, 0.17);
  flower.rotation.set(-0.45, 0.2, 0.3);
  const pink = soft(0xffb3d9, { rough: 0.6 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    flower.add(ball(0.068, 0.068, 0.03, pink, Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0));
  }
  flower.add(ball(0.05, 0.05, 0.036, yellow, 0, 0, 0.018));
  if (noel) {
    flower.clear();
    flower.add(holly());
  }
  head.add(flower);

  // Neckerchief tied at the front
  const scarf = noel ? soft(0xe0313a, { rough: 0.8, coat: 0, sheen: 0.5 }) : yellow;
  const ringY = 0.5;
  const ring = mesh(new THREE.TorusGeometry(bulb.radius(ringY) + 0.02, 0.075, 18, 64), scarf, 0, ringY, 0);
  ring.rotation.x = Math.PI / 2;
  ring.scale.z = 1.15;
  const knot = new THREE.Group();
  knot.position.set(0.26, ringY - 0.01, bulb.front(0.26, ringY) + 0.08);
  knot.rotation.y = 0.35;
  const tailA = petal(scarf, 0.34, 0.17);
  tailA.rotation.set(0.25, 0, -0.5);
  const tailB = petal(scarf, 0.3, 0.16);
  tailB.rotation.set(0.25, 0, 0.55);
  knot.add(ball(0.09, 0.08, 0.07, scarf), tailA, tailB);
  body.add(ring, knot);

  const left = arm(-1, 0.76, 0.84, 0.1, white);
  const right = arm(1, 0.76, 0.84, 0.1, white);
  // Pencil
  const pencil = new THREE.Group();
  pencil.position.set(0, -0.42, 0.1);
  pencil.rotation.set(0.25, 0, Math.PI + 0.25);
  const wood = soft(0xf6cf9a, { rough: 0.7 });
  pencil.add(
    mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.5, 6), soft(0xffa62b, { rough: 0.4, coat: 0.5 }), 0, 0.06, 0),
    mesh(new THREE.ConeGeometry(0.052, 0.13, 6), wood, 0, 0.375, 0),
    mesh(new THREE.ConeGeometry(0.02, 0.05, 6), soft(0x2a2550), 0, 0.42, 0),
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), shiny(0xd5dbe8), 0, -0.2, 0),
    mesh(new THREE.CapsuleGeometry(0.05, 0.03, 8, 20), soft(0xff7d9c), 0, -0.25, 0)
  );
  if (noel) {
    pencil.clear();
    pencil.rotation.set(0.15, 0, Math.PI - 0.5);
    pencil.add(candyCane());
  }
  right.add(pencil);
  body.add(left, right);

  const feet: Rig["feet"] = [foot(-0.27, white), foot(0.27, white)];
  body.add(...feet);

  return {
    key: "radish", root, body, head, blob, arms: [left, right], feet,
    eyesOpen: f.open, eyesHappy: f.happy, top: 1.86,
    flex: (s, t) => {
      for (const l of leaves) {
        l.p.rotation.z = l.z + l.side * s * 0.75 * -1 + Math.sin(t * 1.9 + l.z) * 0.05;
        if (l.side === 0) l.p.rotation.x = -0.18 + s * 0.5;
      }
      tailA.rotation.x = 0.25 - s * 0.9;
      tailB.rotation.x = 0.25 - s * 0.9;
    },
    x: -2.2, z: 0.1, turn: 0.26, phase: 0, external: false,
  };
}

/* ----------------------------- Gấu Xanh ---------------------------- */

export function buildBear(noel = false): Rig {
  const { root, body, head, blob } = base(noel);
  const blue = soft(0x3fa9f7, { rough: 0.66, sheen: 0.4 });
  const pale = soft(0xbfe4ff, { rough: 0.7 });
  const cream = soft(0xfffaf0, { rough: 0.7 });
  const red = soft(0xf2433f, { rough: 0.72, coat: 0 });
  const green = soft(0x3fbf5a, { rough: 0.6 });
  const yellow = shiny(0xffcb2e);
  const coral = shiny(0xff5247);
  const ink = shiny(0x211d3d);

  body.add(ball(0.46, 0.34, 0.42, blue, 0, 0.44, 0));
  const shirt = turned([[0.5, 0.32], [0.545, 0.42], [0.54, 0.6], [0.47, 0.8], [0.33, 0.96], [0.2, 1.02]]);
  red.side = THREE.DoubleSide;
  body.add(mesh(shirt.geo, red));
  const hem = mesh(new THREE.TorusGeometry(0.5, 0.028, 12, 56), red, 0, 0.32, 0);
  hem.rotation.x = Math.PI / 2;
  const collar = mesh(new THREE.TorusGeometry(0.33, 0.05, 14, 48), cream, 0, 0.94, 0.03);
  collar.rotation.x = Math.PI / 2 + 0.08;
  body.add(hem, collar, decal(shirt.front, 0, 0.62, 0.3, 0.3, smileyTexture(), 2));

  // Backpack: straps follow the shirt from shoulder to waist
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const y = THREE.MathUtils.lerp(0.93, 0.42, i / 14);
      const x = side * THREE.MathUtils.lerp(0.25, 0.4, Math.pow(i / 14, 1.4));
      pts.push(new THREE.Vector3(x, y, shirt.front(x, y) + 0.02));
    }
    const strap = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.045, 12), green);
    body.add(strap);
  }
  const pack = mesh(new THREE.CapsuleGeometry(0.36, 0.26, 12, 32), green, 0, 0.68, -0.42);
  pack.scale.set(1.35, 1, 0.75);
  body.add(pack);

  head.position.set(0, 1.44, 0);
  const A = 0.77;
  const B = 0.65;
  const C = 0.68;
  head.add(ball(A, B, C, blue));

  const ears: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(side * 0.5, 0.44, 0.12);
    e.rotation.z = -side * 0.5;
    e.add(ball(0.2, 0.21, 0.12, blue, 0, 0.12, 0), ball(0.12, 0.13, 0.06, pale, 0, 0.12, 0.085));
    ears.push(e);
    head.add(e);
  }

  const surface = ellipsoid(A, B, C);
  const f = face(surface, {
    eyeX: 0.32, eyeY: 0.07, eyeW: 0.35, iris: "#2b62c4", cheek: "255,132,160", cheekX: 0.53, cheekY: -0.13, cheekR: 0.13,
  });
  head.add(...f.parts);

  const mA = 0.27;
  const mB = 0.2;
  const mC = 0.17;
  const muzzle = new THREE.Group();
  muzzle.position.set(0, -0.17, 0.58);
  muzzle.add(ball(mA, mB, mC, cream), decal(ellipsoid(mA, mB, mC), 0, -0.05, 0.25, 0.25, mouthTexture(true), 3));
  muzzle.add(ball(0.085, 0.06, 0.05, ink, 0, 0.1, 0.15));
  head.add(muzzle);

  // Headphones
  const phones = new THREE.Group();
  phones.position.z = -0.06;
  const band = mesh(new THREE.TorusGeometry(0.84, 0.062, 18, 64, Math.PI), yellow, 0, 0.02, 0);
  band.scale.set(1, 0.9, 1.35);
  const pad = mesh(new THREE.TorusGeometry(0.785, 0.045, 14, 48, Math.PI * 0.42), cream, 0, 0.02, 0);
  pad.rotation.z = Math.PI * 0.29;
  pad.scale.set(1, 0.9, 1.6);
  phones.add(band, pad);
  const cup = turned([[0, -0.1], [0.17, -0.1], [0.235, -0.06], [0.25, 0.02], [0.2, 0.09], [0.1, 0.12], [0, 0.125]], 44).geo;
  const cushion = new THREE.TorusGeometry(0.18, 0.075, 16, 40);
  for (const side of [-1, 1]) {
    const c = new THREE.Group();
    c.position.set(side * 0.84, -0.02, 0.06);
    c.rotation.z = (-side * Math.PI) / 2;
    const soft1 = mesh(cushion, cream, 0, -0.09, 0);
    soft1.rotation.x = Math.PI / 2;
    c.add(mesh(cup, coral), soft1, ball(0.1, 0.03, 0.1, yellow, 0, 0.12, 0));
    phones.add(c);
  }
  head.add(phones);

  const santa = noel ? santaHat() : null;
  if (santa) {
    santa.hat.position.set(0.01, 0.62, 0.0);
    santa.hat.rotation.set(-0.04, 0, -0.06);
    head.add(santa.hat);
  }

  const left = arm(-1, 0.43, 0.84, 0.06, blue, red);
  const right = arm(1, 0.43, 0.84, 0.06, blue, red);
  body.add(left, right);
  const feet: Rig["feet"] = [foot(-0.26, cream), foot(0.26, cream)];
  body.add(...feet);

  return {
    key: "bear", root, body, head, blob, arms: [left, right], feet,
    eyesOpen: f.open, eyesHappy: f.happy, top: noel ? 2.52 : 2.24,
    flex: (s, t) => {
      ears.forEach((e, i) => {
        const side = i ? 1 : -1;
        e.rotation.z = -side * (0.5 - s * 0.55) + Math.sin(t * 2.3 + i) * 0.03;
      });
      phones.position.y = s * 0.05;
      if (santa) {
        santa.tip.position.y = 0.26 - s * 0.1;
        santa.tip.rotation.z = Math.sin(t * 2.2) * 0.12 - s * 0.4;
      }
    },
    x: 0, z: 0.35, turn: 0, phase: 1.9, external: false,
  };
}

/* ----------------------------- Cá Vàng ----------------------------- */

export function buildGoldfish(noel = false): Rig {
  const { root, body, head, blob } = base(noel);
  const orange = soft(0xff9326, { rough: 0.5, coat: 0.25 });
  const finMat = soft(0xffa53a, { vertex: true, rough: 0.42, coat: 0.35, sheen: 0.3 });
  finMat.side = THREE.DoubleSide;
  const red = soft(0xef3340, { rough: 0.5 });
  const blue = soft(0x2f63dd, { rough: 0.6 });
  const yellow = shiny(0xffcb2e);
  const white = soft(0xfffdf8, { rough: 0.7 });
  const DEEP = 0xff7a12;
  const TIP = 0xffe08a;

  body.add(ball(0.45, 0.32, 0.41, orange, 0, 0.42, 0));
  const shirt = turned([[0.49, 0.32], [0.53, 0.42], [0.525, 0.6], [0.46, 0.8], [0.32, 0.96], [0.2, 1.02]]);
  const striped = soft(0xffffff, { map: stripeTexture(), rough: 0.75, coat: 0, sheen: 0.2 });
  striped.side = THREE.DoubleSide;
  body.add(mesh(shirt.geo, striped));
  const hem = mesh(new THREE.TorusGeometry(0.49, 0.028, 12, 56), blue, 0, 0.32, 0);
  hem.rotation.x = Math.PI / 2;
  const collar = mesh(new THREE.TorusGeometry(0.32, 0.05, 14, 48), white, 0, 0.94, 0.03);
  collar.rotation.x = Math.PI / 2 + 0.08;
  body.add(hem, collar);

  // Veil tail sweeping out behind
  const tail = new THREE.Group();
  tail.position.set(0.24, 0.5, -0.34);
  tail.add(mesh(fan(-0.42, 1.05, (u) => 1.0 + 0.26 * Math.cos(u * Math.PI * 2), 8, DEEP, TIP), finMat));
  body.add(tail);

  // Bow tie
  const bow = new THREE.Group();
  bow.position.set(0, 0.88, shirt.front(0, 0.86) + 0.09);
  bow.rotation.x = -0.1;
  for (const side of [-1, 1]) {
    const wing = ball(0.13, 0.095, 0.055, red, side * 0.13, 0, 0);
    wing.rotation.z = side * 0.22;
    bow.add(wing);
  }
  bow.add(ball(0.055, 0.06, 0.06, red, 0, 0, 0.025));
  body.add(bow);

  // Satchel: strap follows the shirt from left shoulder to right hip
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const k = i / 20;
    const x = THREE.MathUtils.lerp(-0.27, 0.44, k);
    const y = THREE.MathUtils.lerp(0.92, 0.46, k);
    pts.push(new THREE.Vector3(x, y, shirt.front(x, y) + 0.02));
  }
  body.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.034, 12), blue));
  const bag = new THREE.Group();
  bag.position.set(0.45, 0.4, 0.32);
  bag.rotation.y = 0.7;
  const pouch = mesh(new THREE.CapsuleGeometry(0.13, 0.13, 10, 28), blue);
  pouch.rotation.z = Math.PI / 2;
  pouch.scale.set(1, 1, 0.6);
  const flap = mesh(new THREE.CapsuleGeometry(0.095, 0.17, 10, 28), soft(0x4a80f5, { rough: 0.6 }), 0, 0.055, 0.02);
  flap.rotation.z = Math.PI / 2;
  flap.scale.set(0.9, 1, 0.72);
  bag.add(pouch, flap, ball(0.036, 0.036, 0.025, yellow, 0, -0.03, 0.09));
  body.add(bag);

  head.position.set(0, 1.42, 0);
  const A = 0.75;
  const B = 0.64;
  const C = 0.66;
  const skull = new THREE.SphereGeometry(1, 48, 36);
  skull.scale(A, B, C);
  paintByHeight(skull, [[-0.6, 0xffe6b0], [-0.28, 0xffc169], [0.08, 0xff9a2e], [0.64, 0xff7d14]]);
  head.add(mesh(skull, soft(0xff9a2e, { vertex: true, rough: 0.46, coat: 0.3 })));

  const surface = ellipsoid(A, B, C);
  const f = face(surface, {
    eyeX: 0.32, eyeY: 0.08, eyeW: 0.37, iris: "#c2501a", cheek: "255,96,92", cheekX: 0.52, cheekY: -0.15, cheekR: 0.14, lashes: true,
  });
  head.add(...f.parts, decal(surface, 0, -0.17, 0.3, 0.3, mouthTexture(), 3));

  // Swept crest and two cheek fins
  const crest = new THREE.Group();
  crest.position.set(-0.02, 0.4, -0.02);
  crest.add(mesh(fan(0.12, 2.75, (u) => 0.5 + 0.26 * Math.sin(Math.pow(u, 0.7) * Math.PI) + 0.04 * Math.cos(u * 9), 9, DEEP, TIP), finMat));
  head.add(crest);
  if (noel) {
    antlers().forEach((a, i) => {
      const side = i ? 1 : -1;
      a.position.set(side * 0.4, 0.44, 0.16);
      a.rotation.set(0.1, 0, -side * 0.18);
      head.add(a);
    });
    const nose = redNose();
    nose.position.set(0, -0.01, surface(0, -0.01) + 0.03);
    head.add(nose);
  }
  const gills: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.66, -0.04, 0.0);
    const m = mesh(fan(-0.85, 0.7, (u) => 0.42 + 0.08 * Math.sin(u * Math.PI), 5, DEEP, TIP), finMat);
    g.scale.x = side;
    g.add(m);
    gills.push(g);
    head.add(g);
  }

  const left = arm(-1, 0.43, 0.84, 0.06, orange, striped.clone());
  const right = arm(1, 0.43, 0.84, 0.06, orange, striped.clone());
  body.add(left, right);
  const feet: Rig["feet"] = [foot(-0.25, orange), foot(0.25, orange)];
  body.add(...feet);

  return {
    key: "goldfish", root, body, head, blob, arms: [left, right], feet,
    eyesOpen: f.open, eyesHappy: f.happy, top: 2.3,
    flex: (s, t) => {
      crest.rotation.x = -s * 0.55;
      crest.rotation.z = Math.sin(t * 2.1) * 0.03;
      tail.rotation.z = -s * 0.6 + Math.sin(t * 2.6) * 0.07;
      tail.rotation.y = Math.sin(t * 2.6 + 0.8) * 0.22;
      gills.forEach((g, i) => {
        g.rotation.y = (i ? 1 : -1) * (0.25 + Math.sin(t * 5.2) * 0.14 + s * 0.6);
      });
    },
    x: 2.16, z: 0.1, turn: -0.26, phase: 3.7, external: false,
  };
}
