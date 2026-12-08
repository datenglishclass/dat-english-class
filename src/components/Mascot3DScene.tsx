"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

interface MixamoConfig {
  bear: string | null;
  radish: string | null;
  goldfish: string | null;
}

interface MascotRig {
  key: "radish" | "bear" | "goldfish";
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftFoot: THREE.Object3D;
  rightFoot: THREE.Object3D;
  eyes: THREE.Object3D[];
  shadow: THREE.Mesh;
  extraPivot?: THREE.Group;
  extraPivot2?: THREE.Group;
  baseX: number;
  baseZ: number;
  baseRotY: number;
  phaseOffset: number;
  isMixamo: boolean;
}

interface BurstStar {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, "rgba(22, 68, 28, 0.42)");
  g.addColorStop(0.55, "rgba(22, 68, 28, 0.18)");
  g.addColorStop(1, "rgba(22, 68, 28, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSailorStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#3B82F6";
  const stripeCount = 8;
  const bandH = 256 / stripeCount;
  for (let i = 0; i < stripeCount; i += 2) {
    ctx.fillRect(0, i * bandH, 256, bandH * 0.48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createVinylMaterial(
  color: number,
  roughness = 0.42,
  clearcoat = 0.24
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.02,
    clearcoat,
    clearcoatRoughness: 0.35,
  });
}

function createEyeAssembly(
  eyeMat: THREE.Material,
  whiteMat: THREE.Material,
  radius = 0.082,
  scaleY = 1.12
): THREE.Group {
  const g = new THREE.Group();
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 16), eyeMat);
  pupil.scale.set(0.95, scaleY, 0.55);
  g.add(pupil);

  const shineBig = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.34, 12, 12),
    whiteMat
  );
  shineBig.position.set(radius * 0.32, radius * 0.34, radius * 0.45);
  g.add(shineBig);

  const shineSmall = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.16, 10, 10),
    whiteMat
  );
  shineSmall.position.set(-radius * 0.26, -radius * 0.24, radius * 0.48);
  g.add(shineSmall);

  return g;
}

function createSmileMesh(
  mouthMat: THREE.Material,
  tongueMat: THREE.Material,
  width = 0.16
): THREE.Group {
  const g = new THREE.Group();
  const mouth = new THREE.Mesh(
    new THREE.SphereGeometry(width, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    mouthMat
  );
  mouth.scale.set(1.08, 0.9, 0.45);
  g.add(mouth);

  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(width * 0.62, 12, 10),
    tongueMat
  );
  tongue.scale.set(1.0, 0.52, 0.45);
  tongue.position.set(0, -width * 0.44, width * 0.15);
  g.add(tongue);
  return g;
}

function createStarMesh(): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const spikes = 5;
  const outerR = 0.32;
  const innerR = 0.15;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
  });
  geom.center();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffe066,
    emissive: 0xffae19,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.65,
  });

  const star = new THREE.Mesh(geom, mat);
  group.add(star);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.32,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), haloMat);
  group.add(halo);

  return group;
}

function buildRadishMascot(shadowTex: THREE.CanvasTexture): MascotRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const headGroup = new THREE.Group();
  bodyPivot.add(headGroup);

  const purpleMat = createVinylMaterial(0xb47ee8, 0.42, 0.22);
  const greenLeafMat = createVinylMaterial(0x6ed658, 0.36, 0.28);
  const stemMat = createVinylMaterial(0x4eb842, 0.45, 0.18);
  const yellowMat = createVinylMaterial(0xffd43b, 0.34, 0.32);
  const darkYellowMat = createVinylMaterial(0xf2b705, 0.4, 0.24);
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b4284,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 0.9,
  });
  const whiteMat = createVinylMaterial(0xffffff, 0.38, 0.22);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2642,
    roughness: 0.12,
    clearcoat: 0.85,
  });
  const cheekMat = createVinylMaterial(0xe890d2, 0.55, 0.1);
  const flowerMat = createVinylMaterial(0xf7bfe6, 0.46, 0.15);
  const tongueMat = createVinylMaterial(0xff7ea5, 0.4, 0.18);
  const woodMat = createVinylMaterial(0xf7c588, 0.55, 0.1);
  const pinkEraserMat = createVinylMaterial(0xff8fab, 0.45, 0.15);

  // Bulbous chibi radish silhouette using smooth LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.2),
    new THREE.Vector2(0.32, 0.24),
    new THREE.Vector2(0.58, 0.42),
    new THREE.Vector2(0.74, 0.72),
    new THREE.Vector2(0.76, 1.04),
    new THREE.Vector2(0.68, 1.36),
    new THREE.Vector2(0.46, 1.62),
    new THREE.Vector2(0.18, 1.74),
    new THREE.Vector2(0.0, 1.76),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), purpleMat);
  body.scale.set(1.03, 1.0, 0.95);
  headGroup.add(body);

  // Pale pink 5-petal flower decal on lower-left cheek (exact book cover detail!)
  const flowerGroup = new THREE.Group();
  flowerGroup.position.set(-0.48, 0.78, 0.54);
  flowerGroup.rotation.set(0.1, -0.62, 0.18);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), flowerMat);
    petal.scale.set(1.0, 1.0, 0.42);
    petal.position.set(Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0);
    flowerGroup.add(petal);
  }
  const flowerCenter = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 10, 10),
    yellowMat
  );
  flowerCenter.position.set(0, 0, 0.02);
  flowerGroup.add(flowerCenter);
  headGroup.add(flowerGroup);

  // 2-leaf bright lime-green sprout on crown (pivots for joyful bounce!)
  const sproutPivot = new THREE.Group();
  sproutPivot.position.set(0, 1.74, 0);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 0.18, 12),
    stemMat
  );
  stem.position.y = 0.07;
  sproutPivot.add(stem);

  const leafGeom = new THREE.SphereGeometry(0.24, 16, 14);
  const leftLeaf = new THREE.Mesh(leafGeom, greenLeafMat);
  leftLeaf.scale.set(1.38, 0.58, 0.34);
  leftLeaf.position.set(-0.27, 0.22, 0.02);
  leftLeaf.rotation.set(0.15, 0.18, 0.55);
  sproutPivot.add(leftLeaf);

  const rightLeaf = new THREE.Mesh(leafGeom, greenLeafMat);
  rightLeaf.scale.set(1.25, 0.52, 0.32);
  rightLeaf.position.set(0.24, 0.25, -0.02);
  rightLeaf.rotation.set(-0.12, -0.2, -0.68);
  sproutPivot.add(rightLeaf);
  headGroup.add(sproutPivot);

  // Signature yellow-framed round sunglasses perched cleanly on forehead
  const shades = new THREE.Group();
  shades.position.set(0, 1.44, 0.62);
  shades.rotation.x = -0.32;
  const frameGeom = new THREE.TorusGeometry(0.19, 0.036, 12, 24);
  const lensGeom = new THREE.CylinderGeometry(0.175, 0.175, 0.032, 22);
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(frameGeom, yellowMat);
    rim.position.set(side * 0.23, 0, 0);
    shades.add(rim);

    const lens = new THREE.Mesh(lensGeom, lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(side * 0.23, 0, 0);
    shades.add(lens);
  }
  const bridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10),
    yellowMat
  );
  bridge.rotation.z = Math.PI / 2;
  shades.add(bridge);
  headGroup.add(shades);

  // Expressive eyes, rosy cheeks & cheerful open smile
  const leftEye = createEyeAssembly(eyeMat, whiteMat, 0.084, 1.2);
  leftEye.position.set(-0.22, 1.06, 0.69);
  const rightEye = createEyeAssembly(eyeMat, whiteMat, 0.084, 1.2);
  rightEye.position.set(0.22, 1.06, 0.69);
  headGroup.add(leftEye, rightEye);

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), cheekMat);
    cheek.scale.set(1.2, 0.72, 0.4);
    cheek.position.set(side * 0.38, 0.92, 0.6);
    headGroup.add(cheek);
  }

  const smile = createSmileMesh(eyeMat, tongueMat, 0.145);
  smile.position.set(0, 0.92, 0.71);
  headGroup.add(smile);

  // Signature bright yellow bandana / neckerchief + fluttering bow tails
  const bandana = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.095, 14, 32),
    yellowMat
  );
  bandana.rotation.x = Math.PI / 2;
  bandana.position.set(0, 0.56, 0.02);
  bodyPivot.add(bandana);

  const bandanaFront = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.26, 4),
    yellowMat
  );
  bandanaFront.rotation.set(Math.PI, Math.PI / 4, 0);
  bandanaFront.scale.set(1.15, 0.9, 0.42);
  bandanaFront.position.set(0, 0.44, 0.62);
  bodyPivot.add(bandanaFront);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), darkYellowMat);
  knot.position.set(0.16, 0.52, 0.62);
  bodyPivot.add(knot);

  // Articulated chunky white arms (right hand holds cute yellow pencil!)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.68, 0.78, 0.08);
  const armGeom = new THREE.CapsuleGeometry(0.125, 0.22, 8, 14);
  const leftArmMesh = new THREE.Mesh(armGeom, whiteMat);
  leftArmMesh.rotation.z = 0.65;
  leftArmMesh.position.set(-0.14, -0.06, 0);
  leftArm.add(leftArmMesh);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.68, 0.78, 0.08);
  const rightArmMesh = new THREE.Mesh(armGeom, whiteMat);
  rightArmMesh.rotation.z = -0.65;
  rightArmMesh.position.set(0.14, -0.06, 0);
  rightArm.add(rightArmMesh);

  // Miniature cute yellow pencil in right hand
  const pencil = new THREE.Group();
  pencil.position.set(0.26, 0.06, 0.1);
  pencil.rotation.set(0.2, 0.1, -0.45);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.44, 8),
    yellowMat
  );
  pencil.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 8), woodMat);
  tip.position.y = 0.28;
  pencil.add(tip);
  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 8), eyeMat);
  lead.position.y = 0.34;
  pencil.add(lead);
  const eraser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.08, 10),
    pinkEraserMat
  );
  eraser.position.y = -0.25;
  pencil.add(eraser);
  rightArm.add(pencil);
  bodyPivot.add(rightArm);

  // Plump white feet grounded at y = 0
  const footGeom = new THREE.SphereGeometry(0.16, 16, 14);
  const leftFoot = new THREE.Mesh(footGeom, whiteMat);
  leftFoot.scale.set(1.0, 0.72, 1.32);
  leftFoot.position.set(-0.24, 0.12, 0.06);
  const rightFoot = new THREE.Mesh(footGeom, whiteMat);
  rightFoot.scale.set(1.0, 0.72, 1.32);
  rightFoot.position.set(0.24, 0.12, 0.06);
  bodyPivot.add(leftFoot, rightFoot);

  // Soft dynamic ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.35),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  return {
    key: "radish",
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    eyes: [leftEye, rightEye],
    shadow,
    extraPivot: sproutPivot,
    baseX: -2.18,
    baseZ: 0.25,
    baseRotY: 0.24,
    phaseOffset: 0,
    isMixamo: false,
  };
}

function buildBlueBearMascot(shadowTex: THREE.CanvasTexture): MascotRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skyBlueMat = createVinylMaterial(0x55b6f8, 0.4, 0.24);
  const innerEarMat = createVinylMaterial(0x9bd9ff, 0.5, 0.15);
  const redShirtMat = createVinylMaterial(0xeb4c4c, 0.44, 0.2);
  const greenPackMat = createVinylMaterial(0x52c45b, 0.42, 0.22);
  const yellowMat = createVinylMaterial(0xffd43b, 0.32, 0.36);
  const earcupRedMat = createVinylMaterial(0xff5a4e, 0.3, 0.42);
  const creamPadMat = createVinylMaterial(0xfff4de, 0.5, 0.12);
  const whiteMat = createVinylMaterial(0xffffff, 0.38, 0.22);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2642,
    roughness: 0.12,
    clearcoat: 0.85,
  });
  const blushMat = createVinylMaterial(0xff9bb0, 0.55, 0.1);

  // Plump red t-shirt torso
  const torso = new THREE.Mesh(
    new THREE.SphereGeometry(0.57, 26, 20),
    redShirtMat
  );
  torso.scale.set(1.04, 0.92, 0.92);
  torso.position.set(0, 0.62, 0);
  bodyPivot.add(torso);

  // Crisp white shirt collar ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.055, 12, 24),
    whiteMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.0, 0.04);
  bodyPivot.add(collar);

  // Cheerful golden-yellow smile emblem on red shirt chest
  const badge = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.036, 10, 18, Math.PI),
    yellowMat
  );
  badge.rotation.z = Math.PI;
  badge.position.set(0, 0.72, 0.52);
  bodyPivot.add(badge);

  // Signature lime-green backpack straps over shoulders + backpack peeking behind
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.052, 10, 22),
      greenPackMat
    );
    strap.rotation.y = Math.PI / 2;
    strap.position.set(side * 0.35, 0.7, -0.02);
    bodyPivot.add(strap);
  }
  const backpack = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 16),
    greenPackMat
  );
  backpack.scale.set(1.02, 1.05, 0.68);
  backpack.position.set(0, 0.68, -0.45);
  bodyPivot.add(backpack);

  // Head group (tracks star & mouse!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 30, 24),
    skyBlueMat
  );
  head.scale.set(1.08, 0.96, 0.98);
  headGroup.add(head);

  // Two cute round sky-blue bear ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 14),
      skyBlueMat
    );
    ear.scale.set(1.0, 1.0, 0.68);
    ear.position.set(side * 0.47, 0.51, 0.02);
    headGroup.add(ear);

    const innerEar = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 14, 12),
      innerEarMat
    );
    innerEar.scale.set(1.0, 1.0, 0.45);
    innerEar.position.set(side * 0.47, 0.51, 0.09);
    headGroup.add(innerEar);
  }

  // Signature Bright Yellow Over-Ear Headphones + Coral-Red Earcups!
  const headphonesPivot = new THREE.Group();
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.072, 14, 34, Math.PI),
    yellowMat
  );
  headband.position.set(0, 0.04, 0.02);
  headphonesPivot.add(headband);

  for (const side of [-1, 1]) {
    const cupGroup = new THREE.Group();
    cupGroup.position.set(side * 0.68, 0.02, 0.02);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.12, 22),
      creamPadMat
    );
    pad.rotation.z = Math.PI / 2;
    cupGroup.add(pad);

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 18, 16),
      earcupRedMat
    );
    shell.scale.set(0.62, 1.02, 1.02);
    shell.position.x = side * 0.08;
    cupGroup.add(shell);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16),
      yellowMat
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = side * 0.18;
    cupGroup.add(cap);

    headphonesPivot.add(cupGroup);
  }
  headGroup.add(headphonesPivot);

  // Pure white circular muzzle + dark navy nose + inverted-Y bear smile
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 20, 16),
    whiteMat
  );
  muzzle.scale.set(1.18, 0.88, 0.68);
  muzzle.position.set(0, -0.1, 0.54);
  headGroup.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 12), eyeMat);
  nose.scale.set(1.25, 0.86, 0.72);
  nose.position.set(0, -0.02, 0.69);
  headGroup.add(nose);

  // Cute curved bear mouth arcs
  for (const side of [-1, 1]) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.062, 0.018, 8, 14, Math.PI),
      eyeMat
    );
    arc.rotation.z = Math.PI;
    arc.position.set(side * 0.06, -0.12, 0.68);
    headGroup.add(arc);
  }

  // Glossy round bear eyes & soft blush dots
  const leftEye = createEyeAssembly(eyeMat, whiteMat, 0.078, 1.08);
  leftEye.position.set(-0.24, 0.1, 0.57);
  const rightEye = createEyeAssembly(eyeMat, whiteMat, 0.078, 1.08);
  rightEye.position.set(0.24, 0.1, 0.57);
  headGroup.add(leftEye, rightEye);

  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), blushMat);
    blush.scale.set(1.2, 0.7, 0.35);
    blush.position.set(side * 0.39, -0.04, 0.51);
    headGroup.add(blush);
  }

  // Articulated arms (red sleeve + sky-blue paw)
  const makeBearArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.54, 0.88, 0.05);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.13, 0.16, 8, 14),
      redShirtMat
    );
    sleeve.rotation.z = -side * 0.62;
    sleeve.position.set(side * 0.12, -0.05, 0);
    pivot.add(sleeve);

    const paw = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 14, 12),
      skyBlueMat
    );
    paw.position.set(side * 0.25, -0.13, 0.04);
    pivot.add(paw);
    return pivot;
  };
  const leftArm = makeBearArm(-1);
  const rightArm = makeBearArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Chunky white rounded feet
  const footGeom = new THREE.SphereGeometry(0.17, 16, 14);
  const leftFoot = new THREE.Mesh(footGeom, whiteMat);
  leftFoot.scale.set(1.02, 0.72, 1.32);
  leftFoot.position.set(-0.25, 0.12, 0.06);
  const rightFoot = new THREE.Mesh(footGeom, whiteMat);
  rightFoot.scale.set(1.02, 0.72, 1.32);
  rightFoot.position.set(0.25, 0.12, 0.06);
  bodyPivot.add(leftFoot, rightFoot);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.88, 1.44),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  root.scale.setScalar(1.06);

  return {
    key: "bear",
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    eyes: [leftEye, rightEye],
    shadow,
    extraPivot: headphonesPivot,
    baseX: 0,
    baseZ: 0.42,
    baseRotY: 0,
    phaseOffset: 2.1,
    isMixamo: false,
  };
}

function buildGoldfishMascot(
  shadowTex: THREE.CanvasTexture,
  stripeTex: THREE.CanvasTexture
): MascotRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const orangeMat = createVinylMaterial(0xff9e38, 0.38, 0.26);
  const finMat = createVinylMaterial(0xff8424, 0.36, 0.3);
  const cheekMat = createVinylMaterial(0xff6b57, 0.5, 0.14);
  const redBowMat = createVinylMaterial(0xef4444, 0.38, 0.26);
  const bagBlueMat = createVinylMaterial(0x4776f0, 0.42, 0.24);
  const yellowMat = createVinylMaterial(0xffd43b, 0.32, 0.36);
  const whiteMat = createVinylMaterial(0xffffff, 0.38, 0.22);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2642,
    roughness: 0.12,
    clearcoat: 0.85,
  });
  const tongueMat = createVinylMaterial(0xff7ea5, 0.4, 0.18);
  const sailorMat = new THREE.MeshPhysicalMaterial({
    map: stripeTex,
    roughness: 0.44,
    clearcoat: 0.16,
  });

  // Sailor blue-and-white horizontal striped shirt torso
  const torso = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 26, 20),
    sailorMat
  );
  torso.scale.set(1.02, 0.9, 0.92);
  torso.position.set(0, 0.59, 0);
  bodyPivot.add(torso);

  // Signature bright red bow tie at collar
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, 0.94, 0.48);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.2, 4),
      redBowMat
    );
    wing.rotation.z = side * (Math.PI / 2);
    wing.scale.set(1.0, 1.0, 0.52);
    wing.position.x = side * 0.11;
    bowGroup.add(wing);
  }
  const bowKnot = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 12, 10),
    redBowMat
  );
  bowGroup.add(bowKnot);
  bodyPivot.add(bowGroup);

  // Signature cobalt-blue crossbody messenger bag + diagonal strap + yellow button
  const bagStrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.044, 10, 28),
    bagBlueMat
  );
  bagStrap.rotation.set(0.24, 0.28, -0.68);
  bagStrap.position.set(0, 0.64, 0.02);
  bodyPivot.add(bagStrap);

  const bagGroup = new THREE.Group();
  bagGroup.position.set(0.42, 0.46, 0.26);
  bagGroup.rotation.y = 0.45;
  const pouch = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.26, 0.14),
    bagBlueMat
  );
  bagGroup.add(pouch);
  const flap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16),
    bagBlueMat
  );
  flap.rotation.x = Math.PI / 2;
  flap.scale.set(1.05, 0.72, 1);
  flap.position.set(0, 0.04, 0.06);
  bagGroup.add(flap);
  const clasp = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 12, 10),
    yellowMat
  );
  clasp.position.set(0, -0.02, 0.095);
  bagGroup.add(clasp);
  bodyPivot.add(bagGroup);

  // Goldfish Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 30, 24),
    orangeMat
  );
  head.scale.set(1.1, 0.94, 0.96);
  headGroup.add(head);

  // Signature scalloped dorsal crest across crown
  const dorsalPivot = new THREE.Group();
  dorsalPivot.position.set(0, 0.5, 0);
  const crestScallops = [
    { x: -0.28, y: 0.04, r: 0.13, rz: 0.48 },
    { x: -0.14, y: 0.14, r: 0.16, rz: 0.22 },
    { x: 0.02, y: 0.18, r: 0.175, rz: 0.0 },
    { x: 0.18, y: 0.13, r: 0.155, rz: -0.25 },
    { x: 0.32, y: 0.03, r: 0.125, rz: -0.52 },
  ];
  for (const s of crestScallops) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(s.r, 14, 12), finMat);
    puff.scale.set(0.86, 1.32, 0.42);
    puff.position.set(s.x, s.y, -0.02);
    puff.rotation.z = s.rz;
    dorsalPivot.add(puff);
  }
  headGroup.add(dorsalPivot);

  // Wide scalloped fluttering tail/side fin on right side of head!
  const tailFinPivot = new THREE.Group();
  tailFinPivot.position.set(0.58, 0.02, -0.14);
  const finOffsets = [
    { y: 0.22, rz: 0.42, sx: 1.35 },
    { y: 0.04, rz: 0.08, sx: 1.52 },
    { y: -0.15, rz: -0.28, sx: 1.3 },
  ];
  for (const f of finOffsets) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), finMat);
    lobe.scale.set(f.sx, 0.68, 0.26);
    lobe.position.set(0.24, f.y, 0);
    lobe.rotation.z = f.rz;
    tailFinPivot.add(lobe);
  }
  headGroup.add(tailFinPivot);

  // Expressive eyes with cute top lashes, big coral cheeks, joyful open mouth
  const leftEye = createEyeAssembly(eyeMat, whiteMat, 0.086, 1.08);
  leftEye.position.set(-0.23, 0.06, 0.54);
  const rightEye = createEyeAssembly(eyeMat, whiteMat, 0.086, 1.08);
  rightEye.position.set(0.23, 0.06, 0.54);
  headGroup.add(leftEye, rightEye);

  // 3 tiny cute lashes on outer upper corner of each eye
  const lashGeom = new THREE.CapsuleGeometry(0.012, 0.045, 4, 6);
  for (const side of [-1, 1]) {
    for (let l = 0; l < 3; l++) {
      const lash = new THREE.Mesh(lashGeom, eyeMat);
      lash.position.set(
        side * (0.29 + l * 0.028),
        0.13 + (2 - l) * 0.02,
        0.54
      );
      lash.rotation.z = -side * (0.45 + l * 0.34);
      headGroup.add(lash);
    }
  }

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 14, 12),
      cheekMat
    );
    cheek.scale.set(1.18, 0.78, 0.38);
    cheek.position.set(side * 0.39, -0.09, 0.45);
    headGroup.add(cheek);
  }

  const smile = createSmileMesh(eyeMat, tongueMat, 0.135);
  smile.position.set(0, -0.1, 0.57);
  headGroup.add(smile);

  // Articulated stubby orange arms
  const makeFishArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.52, 0.82, 0.05);
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.12, 0.2, 8, 14),
      orangeMat
    );
    arm.rotation.z = -side * 0.68;
    arm.position.set(side * 0.13, -0.05, 0);
    pivot.add(arm);
    return pivot;
  };
  const leftArm = makeFishArm(-1);
  const rightArm = makeFishArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Rounded tangerine feet
  const footGeom = new THREE.SphereGeometry(0.16, 16, 14);
  const leftFoot = new THREE.Mesh(footGeom, orangeMat);
  leftFoot.scale.set(1.0, 0.72, 1.3);
  leftFoot.position.set(-0.23, 0.12, 0.06);
  const rightFoot = new THREE.Mesh(footGeom, orangeMat);
  rightFoot.scale.set(1.0, 0.72, 1.3);
  rightFoot.position.set(0.23, 0.12, 0.06);
  bodyPivot.add(leftFoot, rightFoot);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.35),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  return {
    key: "goldfish",
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    eyes: [leftEye, rightEye],
    shadow,
    extraPivot: tailFinPivot,
    extraPivot2: dorsalPivot,
    baseX: 2.18,
    baseZ: 0.22,
    baseRotY: -0.24,
    phaseOffset: 4.2,
    isMixamo: false,
  };
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        m.dispose();
      }
    }
  });
}

export function Mascot3DScene() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [mixamoCount, setMixamoCount] = useState(0);
  const cheerTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const domCanvas = renderer.domElement;
    domCanvas.style.width = "100%";
    domCanvas.style.height = "100%";
    domCanvas.style.display = "block";
    container.appendChild(domCanvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 50);
    camera.position.set(0, 1.92, 8.65);
    camera.lookAt(0, 1.06, 0);

    // Outdoor sunlit meadow 3-point lighting
    const hemiLight = new THREE.HemisphereLight(0xdff2ff, 0x74b94c, 1.38);
    scene.add(hemiLight);

    const sunKey = new THREE.DirectionalLight(0xfff5dc, 2.25);
    sunKey.position.set(5.5, 8.5, 6.2);
    scene.add(sunKey);

    const skyRim = new THREE.DirectionalLight(0x9fd2ff, 0.78);
    skyRim.position.set(-5.2, 3.8, -4.5);
    scene.add(skyRim);

    const shadowTex = createSoftShadowTexture();
    const stripeTex = createSailorStripeTexture();

    // Build all 3 book mascots
    const radish = buildRadishMascot(shadowTex);
    const bear = buildBlueBearMascot(shadowTex);
    const goldfish = buildGoldfishMascot(shadowTex, stripeTex);
    const mascots: MascotRig[] = [radish, bear, goldfish];

    for (const m of mascots) {
      m.root.position.set(m.baseX, 0, m.baseZ);
      m.root.rotation.y = m.baseRotY;
      scene.add(m.root);
    }

    // Playful golden 3D star orb tossed among the 3 mascots!
    const starOrb = createStarMesh();
    starOrb.position.set(0, 2.55, 0.55);
    scene.add(starOrb);

    // Tiny golden trail sparkles orbiting the star orb
    const sparkleGeom = new THREE.OctahedronGeometry(0.055, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xfff5b8,
      transparent: true,
      opacity: 0.85,
    });
    const trailSparkles: THREE.Mesh[] = Array.from({ length: 6 }, () => {
      const sp = new THREE.Mesh(sparkleGeom, sparkleMat);
      scene.add(sp);
      return sp;
    });

    // Click celebration confetti burst pool
    const burstColors = [0xffd43b, 0x55b6f8, 0xb47ee8, 0xff9e38, 0x6ed658];
    const burstStars: BurstStar[] = [];
    let cheerTimer = 0;

    function triggerCelebration() {
      cheerTimer = 1.45;
      if (prefersReducedMotion) return;
      for (let i = 0; i < 14; i++) {
        const col = burstColors[i % burstColors.length];
        const m = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.085, 0),
          new THREE.MeshBasicMaterial({ color: col })
        );
        m.position.set((Math.random() - 0.5) * 3.6, 1.4 + Math.random() * 0.6, 0.6);
        scene.add(m);
        burstStars.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 3.2,
          vy: 2.2 + Math.random() * 2.4,
          vz: (Math.random() - 0.5) * 1.4,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.45,
        });
      }
    }
    cheerTriggerRef.current = triggerCelebration;

    // Optional plug-and-play Adobe Mixamo .glb loader (reads 200-OK mixamo-config.json)
    const mixers: THREE.AnimationMixer[] = [];
    let aborted = false;

    async function tryLoadMixamoOverrides() {
      try {
        const res = await fetch("/models/mixamo-config.json", {
          cache: "no-store",
        });
        if (!res.ok || aborted) return;
        const cfg = (await res.json()) as Partial<MixamoConfig>;
        const loader = new GLTFLoader();
        let loaded = 0;

        for (const rig of mascots) {
          const url = cfg[rig.key];
          if (!url || typeof url !== "string") continue;
          try {
            const gltf = await loader.loadAsync(url);
            if (aborted) return;
            const model = gltf.scene;
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            const targetH = rig.key === "bear" ? 2.18 : 2.02;
            const scale = size.y > 0.001 ? targetH / size.y : 1;
            model.scale.setScalar(scale);

            const boxScaled = new THREE.Box3().setFromObject(model);
            model.position.y -= boxScaled.min.y;

            // Hide procedural body & mount Mixamo model
            rig.bodyPivot.visible = false;
            rig.root.add(model);
            rig.isMixamo = true;

            if (gltf.animations && gltf.animations.length > 0) {
              const mixer = new THREE.AnimationMixer(model);
              const action = mixer.clipAction(gltf.animations[0]);
              action.play();
              mixers.push(mixer);
            }
            loaded += 1;
          } catch {
            // Keep procedural mascot smoothly if a custom file fails
          }
        }
        if (!aborted && loaded > 0) {
          setMixamoCount(loaded);
        }
      } catch {
        // Use procedural book mascots seamlessly
      }
    }
    void tryLoadMixamoOverrides();

    // Mouse tracking for smooth look-at
    const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };
    function onPointerMove(e: PointerEvent) {
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    // Resize observer
    function resize() {
      const rect = container!.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      camera.aspect = w / h;
      // Pull camera slightly further back on narrow viewports so all 3 mascots stay cleanly framed
      camera.position.z = w < 520 ? 10.4 : 8.55;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Visibility + Intersection gating
    let isVisible = true;
    let rafId = 0;
    const clock = new THREE.Clock();
    const startMs = performance.now();

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !rafId && !prefersReducedMotion) {
          clock.getDelta();
          rafId = requestAnimationFrame(animate);
        }
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    function onVisibilityChange() {
      if (!document.hidden && isVisible && !rafId && !prefersReducedMotion) {
        clock.getDelta();
        rafId = requestAnimationFrame(animate);
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Helper: quadratic bezier point for tossed golden star arc
    const throwNodes = [
      new THREE.Vector3(-1.95, 1.82, 0.6), // Radish
      new THREE.Vector3(0.0, 2.25, 0.78), // Bear
      new THREE.Vector3(1.95, 1.82, 0.58), // Goldfish
    ];

    function sampleStarArc(cycleT: number, out: THREE.Vector3) {
      // Safe non-negative modulo across 3 passes per 4.8s cycle (0->1, 1->2, 2->0)
      const totalDur = 4.8;
      const segLen = 1.6;
      const safeT = ((cycleT % totalDur) + totalDur) % totalDur;
      const segIdx = Math.min(2, Math.max(0, Math.floor(safeT / segLen)));
      const u = Math.min(1, Math.max(0, (safeT - segIdx * segLen) / segLen));
      const from = throwNodes[segIdx];
      const to = throwNodes[(segIdx + 1) % 3];
      const peakY = segIdx === 2 ? 3.45 : 3.15;
      const midX = (from.x + to.x) * 0.5;
      const midZ = (from.z + to.z) * 0.5 + 0.16;

      const inv = 1 - u;
      out.set(
        inv * inv * from.x + 2 * inv * u * midX + u * u * to.x,
        inv * inv * from.y + 2 * inv * u * peakY + u * u * to.y,
        inv * inv * from.z + 2 * inv * u * midZ + u * u * to.z
      );
      return { segIdx, u };
    }

    const starPos = new THREE.Vector3();
    const trailPos = new THREE.Vector3();

    function animate(now: number) {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0, clock.getDelta()));
      const t = Math.max(0, (now - startMs) / 1000);

      // Update any Mixamo skeletal AnimationMixers
      for (const mixer of mixers) {
        mixer.update(dt);
      }

      // Smooth pointer tracking
      pointer.x += (pointer.targetX - pointer.x) * 0.08;
      pointer.y += (pointer.targetY - pointer.y) * 0.08;

      if (cheerTimer > 0) {
        cheerTimer = Math.max(0, cheerTimer - dt);
      }

      // Animate tossed golden star orb
      const cycleT = prefersReducedMotion ? 0.8 : t % 4.8;
      const { segIdx, u } = sampleStarArc(cycleT, starPos);
      starOrb.position.copy(starPos);
      starOrb.rotation.y = t * 2.4;
      starOrb.rotation.z = Math.sin(t * 3.1) * 0.35;

      for (let i = 0; i < trailSparkles.length; i++) {
        const sp = trailSparkles[i];
        const lagT = cycleT - (i + 1) * 0.065;
        sampleStarArc(lagT, trailPos);
        const angle = t * 4 + i * 1.1;
        sp.position.set(
          trailPos.x + Math.cos(angle) * 0.14,
          trailPos.y + Math.sin(angle) * 0.14,
          trailPos.z
        );
        const s = Math.max(0.2, 1 - i * 0.15);
        sp.scale.setScalar(s);
      }

      // Animate each of the 3 book mascots playing together
      for (let i = 0; i < mascots.length; i++) {
        const m = mascots[i];
        if (m.isMixamo) {
          m.root.rotation.y = m.baseRotY + pointer.x * 0.22;
          continue;
        }

        // Check if this mascot just tossed or is about to catch the golden star!
        const isThrower = segIdx === i && u < 0.32;
        const isCatcher = (segIdx + 1) % 3 === i && u > 0.72;
        const playBoost = isThrower
          ? Math.sin((u / 0.32) * Math.PI)
          : isCatcher
          ? Math.sin(((u - 0.72) / 0.28) * Math.PI)
          : 0;

        // Celebration spin-hop when user clicks!
        const cheerWave =
          cheerTimer > 0 ? Math.sin((cheerTimer / 1.45) * Math.PI) : 0;

        // Playful rhythmic bounce + toss hop + celebration jump
        const baseBounce = prefersReducedMotion
          ? 0
          : Math.abs(Math.sin(t * 2.55 + m.phaseOffset)) * 0.14;
        const jumpY =
          baseBounce + playBoost * 0.34 + cheerWave * 0.48;

        m.bodyPivot.position.y = jumpY;

        // Joyful cartoon squash & stretch preserving volume
        const stretch = 1 + jumpY * 0.16 - (jumpY < 0.04 ? 0.035 : 0);
        const squash = 1 / Math.sqrt(Math.max(0.82, stretch));
        m.bodyPivot.scale.set(squash, stretch, squash);

        // Gentle playful body sway & horizontal wiggle
        const swayZ = prefersReducedMotion
          ? 0
          : Math.sin(t * 2.55 + m.phaseOffset) * 0.075;
        m.bodyPivot.rotation.z = swayZ;
        m.root.rotation.y =
          m.baseRotY +
          pointer.x * 0.2 +
          (cheerTimer > 0 ? Math.sin(cheerTimer * 10) * 0.35 : 0);

        // Dynamic contact shadow shrinks/fades slightly as mascot hops higher
        const shadowScale = Math.max(0.68, 1 - jumpY * 0.32);
        m.shadow.scale.set(shadowScale, shadowScale, 1);
        (m.shadow.material as THREE.MeshBasicMaterial).opacity =
          Math.max(0.35, 1 - jumpY * 0.45);

        // Head smoothly tracks flying golden star + user pointer!
        const lookDx = THREE.MathUtils.clamp((starPos.x - m.baseX) * 0.14, -0.35, 0.35);
        const lookDy = THREE.MathUtils.clamp((starPos.y - 1.75) * 0.14, -0.18, 0.28);
        m.headGroup.rotation.y = lookDx * 0.65 + pointer.x * 0.25;
        m.headGroup.rotation.x = -lookDy * 0.65 + pointer.y * 0.14;

        // Expressive playful waving & star-tossing arms!
        const wave = prefersReducedMotion
          ? 0
          : Math.sin(t * 5.2 + m.phaseOffset) * 0.38;
        const raise = playBoost * 0.85 + cheerWave * 1.15;
        m.leftArm.rotation.z = -0.22 - Math.abs(wave) * 0.45 - raise;
        m.leftArm.rotation.x = Math.sin(t * 3.8 + m.phaseOffset) * 0.25;
        m.rightArm.rotation.z = 0.22 + Math.abs(wave) * 0.45 + raise;
        m.rightArm.rotation.x = -Math.sin(t * 3.8 + m.phaseOffset) * 0.25;

        // Cute tiny alternating foot taps during hop
        m.leftFoot.position.y = 0.12 + Math.max(0, Math.sin(t * 5.1 + m.phaseOffset)) * 0.05;
        m.rightFoot.position.y = 0.12 + Math.max(0, -Math.sin(t * 5.1 + m.phaseOffset)) * 0.05;

        // Natural staggered eye blink every ~4 seconds
        const blinkCycle = (t + m.phaseOffset * 1.3) % 4.2;
        const blinkScaleY =
          !prefersReducedMotion && blinkCycle > 4.02
            ? Math.max(0.12, Math.abs(Math.cos(((blinkCycle - 4.02) / 0.18) * Math.PI)))
            : 1;
        for (const eye of m.eyes) {
          eye.scale.y = blinkScaleY;
        }

        // Character-specific secondary bounce!
        if (m.key === "radish" && m.extraPivot) {
          // Sprout leaves bounce playfully with follow-through
          m.extraPivot.rotation.z = Math.sin(t * 5.1 - 0.4) * 0.16 + swayZ * 1.1;
          m.extraPivot.rotation.x = Math.cos(t * 4.2) * 0.08;
        } else if (m.key === "bear" && m.extraPivot) {
          // Subtle bouncy headphones bob on rhythm
          m.extraPivot.position.y = Math.sin(t * 5.1 + 1.2) * 0.015;
        } else if (m.key === "goldfish" && m.extraPivot) {
          // Excited goldfish fin fluttering!
          m.extraPivot.rotation.y = Math.sin(t * 8.4) * 0.36;
          if (m.extraPivot2) {
            m.extraPivot2.rotation.z = Math.sin(t * 5.5) * 0.09;
          }
        }
      }

      // Update confetti burst stars
      for (let i = burstStars.length - 1; i >= 0; i--) {
        const b = burstStars[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          (b.mesh.material as THREE.Material).dispose();
          burstStars.splice(i, 1);
          continue;
        }
        b.vy -= 5.2 * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += 5 * dt;
        b.mesh.rotation.y += 6 * dt;
        const scale = Math.max(0.01, 1 - b.life / b.maxLife);
        b.mesh.scale.setScalar(scale);
      }

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    }

    animate(performance.now());

    return () => {
      aborted = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const b of burstStars) {
        scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
      }
      disposeObject3D(scene);
      shadowTex.dispose();
      stripeTex.dispose();
      renderer.dispose();
      if (domCanvas.parentElement === container) {
        container.removeChild(domCanvas);
      }
    };
  }, []);

  if (webglFailed) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label="3 nhân vật mascot Gấu Xanh, Củ Cải Tím và Cá Vàng đang chơi đùa — nhấn để cổ vũ"
      title="Nhấn để 3 bạn mascot nhảy múa cổ vũ!"
      onClick={() => cheerTriggerRef.current?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cheerTriggerRef.current?.();
        }
      }}
      data-mixamo-loaded={mixamoCount}
      className="relative h-full w-full cursor-pointer select-none focus:outline-none"
    />
  );
}
