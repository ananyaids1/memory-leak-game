import * as THREE from 'three';
import type { GraphicsPreset } from '../game/types.ts';
import { createBuildingFacadeTexture, createSkyDome, createWetAsphaltPBR } from './PBRMaterials.ts';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MovingVehicle {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  axis: 'x' | 'z';
  speed: number;
  dir: number;
  min: number;
  max: number;
}

export interface AnimatedFacilityRefs {
  rainPoints: THREE.Points;
  passingCars: MovingVehicle[];
  trafficLights: THREE.Mesh[];
  skyUpdate: (time: number, dayFactor: number) => void;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  buildingMats: THREE.MeshStandardMaterial[];
}

function createSignboardTexture(kannada: string, english: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = fg;
  ctx.font = 'bold 28px "Nirmala UI", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(kannada, 256, 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillText(english, 256, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWheel(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius = 0.28,
  wheelsOut?: THREE.Object3D[]
): void {
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(x, y, z);

  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.2, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.08 })
  );
  tire.rotation.x = Math.PI / 2;
  tire.castShadow = true;

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.21, 14),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 })
  );
  rim.rotation.x = Math.PI / 2;

  // Spoke bar so wheel rotation is clearly visible when driving
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.12, 0.045, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 })
  );
  const spoke2 = spoke.clone();
  spoke2.rotation.z = Math.PI / 2;

  wheelGroup.add(tire, rim, spoke, spoke2);
  parent.add(wheelGroup);
  if (wheelsOut) wheelsOut.push(wheelGroup);
}

function addVehicleShadow(parent: THREE.Group, w: number, d: number): void {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  parent.add(shadow);
}

function buildSedanCar(paintHex: number, isPolice = false): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  addVehicleShadow(g, 4.3, 1.95);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.38,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });

  // Sculpted side profile extruded for realistic hood, windshield, roof, and trunk
  const shape = new THREE.Shape();
  shape.moveTo(-2.0, 0.26);
  shape.lineTo(2.02, 0.26);
  shape.lineTo(2.05, 0.58);
  shape.lineTo(1.88, 0.76); // front nose
  shape.lineTo(1.05, 0.84); // hood
  shape.lineTo(0.45, 1.32); // windshield
  shape.lineTo(-0.78, 1.32); // roof
  shape.lineTo(-1.42, 0.88); // rear glass
  shape.lineTo(-1.95, 0.82); // trunk
  shape.lineTo(-2.02, 0.45);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2
  });
  bodyGeo.translate(0, 0, -0.83);
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Dark cabin glass band & interior seats silhouette
  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 1.72), glassMat);
  cabinGlass.position.set(-0.18, 1.06, 0);
  g.add(cabinGlass);

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.74), trimMat);
  bumperF.position.set(2.06, 0.36, 0);
  const bumperR = bumperF.clone();
  bumperR.position.x = -2.02;
  g.add(bumperF, bumperR);

  // Side mirrors
  const mirrorMat = isPolice ? paintMat : trimMat;
  for (const sz of [0.92, -0.92]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), mirrorMat);
    m.position.set(0.68, 0.92, sz);
    g.add(m);
  }

  // Light snow dusting on roof & hood
  const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 1.38), snowMat);
  roofSnow.position.set(-0.16, 1.39, 0);
  g.add(roofSnow);

  // Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const lz of [0.6, -0.6]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), headMat);
    hl.position.set(2.08, 0.6, lz);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.32), tailMat);
    tl.position.set(-2.03, 0.66, lz);
    g.add(hl, tl);
  }

  if (isPolice) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.16, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.4 })
    );
    stripe.position.set(0, 0.56, 0);
    g.add(stripe);
    const sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.44), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    sirenRed.position.set(-0.15, 1.46, 0.26);
    const sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.44), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
    sirenBlue.position.set(-0.15, 1.46, -0.26);
    g.add(sirenRed, sirenBlue);
  }

  addWheel(g, 1.24, 0.32, 0.82, 0.32, wheels);
  addWheel(g, 1.24, 0.32, -0.82, 0.32, wheels);
  addWheel(g, -1.24, 0.32, 0.82, 0.32, wheels);
  addWheel(g, -1.24, 0.32, -0.82, 0.32, wheels);

  return { group: g, wheels };
}

function buildAutoRickshaw(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  addVehicleShadow(g, 2.35, 1.38);

  const yellowMat = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.15, clearcoat: 0.5 });
  const greenMat = new THREE.MeshPhysicalMaterial({ color: 0x15803d, roughness: 0.3, metalness: 0.25, clearcoat: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, roughness: 0.08, transmission: 0.45, transparent: true, opacity: 0.72 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 1.22), greenMat);
  base.position.y = 0.46;
  base.castShadow = true;
  g.add(base);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.94), greenMat);
  nose.position.set(0.86, 0.62, 0);
  g.add(nose);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.9, 1.16), yellowMat);
  canopy.position.set(-0.2, 1.18, 0);
  canopy.castShadow = true;
  g.add(canopy);

  const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 1.06), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }));
  roofSnow.position.set(-0.2, 1.65, 0);
  g.add(roofSnow);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.92), glassMat);
  windshield.position.set(0.65, 1.18, 0);
  windshield.rotation.z = -0.22;
  g.add(windshield);

  addWheel(g, 0.85, 0.24, 0, 0.24, wheels);
  addWheel(g, -0.68, 0.24, 0.58, 0.24, wheels);
  addWheel(g, -0.68, 0.24, -0.58, 0.24, wheels);

  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  headlight.position.set(1.16, 0.62, 0);
  g.add(headlight);

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  tailL.position.set(-1.06, 0.58, 0.42);
  const tailR = tailL.clone();
  tailR.position.z = -0.42;
  g.add(tailL, tailR);

  return { group: g, wheels };
}

function buildCityBus(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  addVehicleShadow(g, 6.7, 2.35);

  const busBlue = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.35, clearcoat: 0.7 });
  const roofWhite = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  const winMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.4, clearcoat: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.95, 2.1), busBlue);
  body.position.y = 1.35;
  body.castShadow = true;
  g.add(body);

  const winStrip = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.72, 2.14), winMat);
  winStrip.position.y = 1.72;
  g.add(winStrip);

  const top = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.32, 2.02), roofWhite);
  top.position.y = 2.45;
  g.add(top);

  const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 1.4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 }));
  acPod.position.set(0.2, 2.7, 0);
  g.add(acPod);

  addWheel(g, 2.0, 0.42, 1.04, 0.42, wheels);
  addWheel(g, 2.0, 0.42, -1.04, 0.42, wheels);
  addWheel(g, -2.0, 0.42, 1.04, 0.42, wheels);
  addWheel(g, -2.0, 0.42, -1.04, 0.42, wheels);

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.35), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  headL.position.set(3.22, 0.75, 0.65);
  const headR = headL.clone();
  headR.position.z = -0.65;
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.32), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  tailL.position.set(-3.22, 0.78, 0.72);
  const tailR = tailL.clone();
  tailR.position.z = -0.72;
  g.add(headL, headR, tailL, tailR);

  return { group: g, wheels };
}

function buildPoliceCar(): THREE.Group {
  return buildSedanCar(0xf1f5f9, true).group;
}

function buildScooter(): THREE.Group {
  const g = new THREE.Group();
  addVehicleShadow(g, 1.5, 0.65);
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.5, clearcoat: 0.8 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.4), bodyMat);
  frame.position.y = 0.48;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 8), bodyMat);
  stem.position.set(0.45, 0.85, 0);
  stem.rotation.z = 0.2;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.32), new THREE.MeshStandardMaterial({ color: 0x111827 }));
  seat.position.set(-0.2, 0.72, 0);
  addWheel(g, 0.52, 0.22, 0, 0.22);
  addWheel(g, -0.48, 0.22, 0, 0.22);
  g.add(frame, stem, seat);
  return g;
}

function buildRealisticTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 2.2 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x452b19, roughness: 0.9 })
  );
  trunk.position.y = 1.1 * scale;
  g.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const offsets: Array<[number, number, number, number]> = [
    [0, 2.7, 0, 1.35],
    [-0.75, 2.35, 0.4, 0.95],
    [0.75, 2.4, -0.35, 1.0],
    [0.1, 3.3, 0.2, 0.9]
  ];
  offsets.forEach(([ox, oy, oz, r], i) => {
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), i % 2 === 0 ? leafMat : leafMat2);
    canopy.position.set(ox * scale, oy * scale, oz * scale);
    g.add(canopy);
    // Snow cap on top of winter trees
    const snowCap = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r * scale * 0.72, 1),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
    );
    snowCap.scale.y = 0.45;
    snowCap.position.set(ox * scale, (oy + r * 0.68) * scale, oz * scale);
    g.add(snowCap);
  });
  return g;
}

export function buildFacilityEnvironment(
  scene: THREE.Scene,
  preset: GraphicsPreset
): { colliders: BoxCollider[]; animRefs: AnimatedFacilityRefs } {
  const highQuality = preset !== 'low';
  const colliders: BoxCollider[] = [];
  const passingCars: MovingVehicle[] = [];
  const trafficLights: THREE.Mesh[] = [];

  // 0. Winter-Night Sky Dome & Glowing Full Moon
  const sky = createSkyDome();
  scene.add(sky.mesh);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
  );
  moon.position.set(28, 36, -48);
  scene.add(moon);

  // 1. Wet Asphalt PBR Road (map + roughnessMap puddles + bumpMap)
  const asphalt = createWetAsphaltPBR();
  const floorMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    roughnessMap: asphalt.roughnessMap,
    bumpMap: asphalt.bumpMap,
    bumpScale: 0.03,
    roughness: 0.85,
    metalness: 0.22
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(68, 42), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = highQuality;
  scene.add(floor);

  // Road Markings & Zebra Crossing
  const laneMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  for (let x = -28; x <= 28; x += 5) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.18), laneMat);
    dash.position.set(x, 0.015, -5.2);
    scene.add(dash);
  }
  for (let z = -16; z <= 16; z += 5) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 2.4), laneMat);
    dash.position.set(-5.5, 0.015, z);
    scene.add(dash);
  }
  for (let s = -1.6; s <= 1.6; s += 0.65) {
    const zebra = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 2.2), whiteMat);
    zebra.position.set(-8.6, 0.018, -5.2 + s);
    scene.add(zebra);
  }

  // Snow-covered Winter Park & Realistic Frost Trees
  const park = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.1, 4.8),
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.9 })
  );
  park.position.set(5.4, 0.05, 4.8);
  scene.add(park);

  const treeCoords: Array<[number, number, number]> = [
    [4.2, 3.6, 1.05],
    [7.2, 5.8, 0.9],
    [-11.5, -8.8, 0.95],
    [11.5, -8.8, 1.0],
    [-27, -2.5, 1.1]
  ];
  for (const [tx, tz, ts] of treeCoords) {
    const tree = buildRealisticTree(ts);
    tree.position.set(tx, 0, tz);
    scene.add(tree);
  }

  // Cold Winter-Night Facade PBR Materials with warm lit windows
  const aptTex = createBuildingFacadeTexture('#3b4252', '#fde68a', 4, 4);
  const apartmentMat = new THREE.MeshStandardMaterial({
    map: aptTex.map,
    emissiveMap: aptTex.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.72,
    roughness: 0.82
  });

  const officeTex = createBuildingFacadeTexture('#1e293b', '#7dd3fc', 5, 5, true);
  const officeMat = new THREE.MeshStandardMaterial({
    map: officeTex.map,
    emissiveMap: officeTex.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.55
  });

  const hospTex = createBuildingFacadeTexture('#64748b', '#e0f2fe', 4, 4);
  const hospitalMat = new THREE.MeshStandardMaterial({
    map: hospTex.map,
    emissiveMap: hospTex.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.72,
    roughness: 0.65
  });

  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.78 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, roughness: 0.1 });

  const addBlock = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = highQuality && mat !== glassMat;
    mesh.receiveShadow = highQuality;
    scene.add(mesh);
    if (collide) {
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    }
  };

  const addSignboard = (x: number, y: number, z: number, rotY: number, kn: string, en: string, bg: string, fg: string) => {
    const tex = createSignboardTexture(kn, en, bg, fg);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    scene.add(sign);
  };

  // Open Street Curbs + Distant Bengaluru Skyline (replaces boxy concrete walls)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  addBlock(0, -19.8, 68, 0.45, 0.8, curbMat);
  addBlock(0, 19.8, 68, 0.45, 0.8, curbMat);
  addBlock(-33.5, 0, 0.8, 0.45, 40, curbMat);
  addBlock(33.5, 0, 0.8, 0.45, 40, curbMat);

  // Distant lit city skyline buildings beyond the street
  const skylinePositions: Array<[number, number, number, number, number]> = [
    [-28, -30, 11, 16, 9],
    [-12, -32, 14, 22, 10],
    [8, -31, 12, 18, 9],
    [26, -30, 13, 24, 10],
    [-26, 30, 12, 17, 9],
    [0, 32, 15, 21, 10],
    [25, 30, 12, 19, 9],
    [-44, -6, 10, 18, 12],
    [44, 4, 10, 20, 12]
  ];
  for (const [sx, sz, sw, sh, sd] of skylinePositions) {
    addBlock(sx, sz, sw, sh, sd, officeMat, false);
  }

  // Mission 1: Kaveri Apartments + Balconies & Security Guard Booth
  addBlock(-25, 13.5, 10.5, 7.2, 7, apartmentMat);
  // Security Guard Booth with glass window & warm interior glow
  addBlock(-15, 13.5, 2.6, 2.5, 2.4, glassMat);
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.18, 2.9), curbMat);
  boothRoof.position.set(-15, 2.58, 13.5);
  const gateArm = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.1, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  gateArm.position.set(-17.8, 1.05, 11.4);
  scene.add(boothRoof, gateArm);
  // Projecting balconies
  for (const by of [2.6, 5.0]) {
    const bal = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.22, 0.85), curbMat);
    bal.position.set(-25, by, 9.7);
    scene.add(bal);
  }
  addSignboard(-20, 4.2, 9.9, 0, 'ಕಾವೇರಿ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ಸ್', 'KAVERI APARTMENTS // GATE 1', '#1e293b', '#10b981');

  // Mission 2: Tea Stall + Striped Awning
  addBlock(-21, -13, 8, 3.6, 5, woodMat);
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.16, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 })
  );
  awning.position.set(-21, 2.75, -9.8);
  awning.rotation.x = 0.22;
  scene.add(awning);
  addSignboard(-21, 3.9, -10.4, 0, 'ಶ್ರೀ ಗಣೇಶ್ ಟೀ ಸ್ಟಾಲ್', 'GANESH TEA & SNACKS', '#451a03', '#fbbf24');

  // Mission 3: Namma Metro Indiranagar
  addBlock(0, -14.5, 12, 4.6, 6, officeMat);
  addSignboard(0, 4.2, -11.4, 0, 'ನಮ್ಮ ಮೆಟ್ರೋ - ಇಂದಿರಾನಗರ', 'NAMMA METRO // INDIRANAGAR', '#3b0764', '#c4b5fd');

  // Mission 4: Sleek BESCOM EV Charging Canopy & Slim Chargers (replaces concrete slab)
  const evCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.16, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.4, metalness: 0.5 })
  );
  evCanopy.position.set(-14, 2.85, 1.5);
  scene.add(evCanopy);
  for (const ex of [-15.5, -14.0, -12.5]) {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.85, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 })
    );
    pillar.position.set(ex, 0.925, 1.5);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.42, 0.38),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    led.position.set(ex, 1.35, 1.5);
    scene.add(pillar, led);
  }
  colliders.push({ minX: -16.2, maxX: -11.8, minZ: 0.8, maxZ: 2.2 });
  addSignboard(-14, 3.35, 2.5, 0, 'ಇವಿ ಚಾರ್ಜಿಂಗ್ ಸ್ಟೇಷನ್', 'BESCOM EV CHARGE // 2042', '#064e3b', '#34d399');
  const scooter = buildScooter();
  scooter.position.set(-16.5, 0, -5.2);
  scooter.rotation.y = 0.4;
  scene.add(scooter);

  // Mission 5: Veridian Systems Corporate Office
  addBlock(21, 13.5, 11.5, 7.0, 6.5, officeMat);
  addBlock(14, 11, 0.25, 3.4, 5, glassMat);
  addSignboard(21, 4.6, 10.1, 0, 'ವೆರಿಡಿಯನ್ ಸಿಸ್ಟಮ್ಸ್', 'VERIDIAN SYSTEMS // 2042', '#0f172a', '#f43f5e');

  // Mission 6: St. Martha's Hospital & Central Investigation Desk
  addBlock(20, -13.5, 11, 5.4, 6, hospitalMat);
  addSignboard(20, 4.4, -10.4, 0, 'ಸೇಂಟ್ ಮಾರ್ಥಾ ಆಸ್ಪತ್ರೆ', "ST. MARTHA'S TRAUMA", '#0c4a6e', '#38bdf8');

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.4), woodMat);
  deskTop.position.set(0, 0.86, 0.6);
  deskTop.castShadow = highQuality;
  scene.add(deskTop);
  for (const [lx, lz] of [[-1.15, 0.0], [1.15, 0.0], [-1.15, 1.2], [1.15, 1.2]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), curbMat);
    leg.position.set(lx, 0.425, lz);
    scene.add(leg);
  }
  colliders.push({ minX: -1.4, maxX: 1.4, minZ: -0.15, maxZ: 1.35 });
  // Realistic flat case files & forensic tablet on the central investigation table (replaces cone lamp)
  const folder = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.025, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 })
  );
  folder.position.set(-0.45, 0.925, 0.55);
  folder.rotation.y = 0.18;
  const tablet = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.018, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.25 })
  );
  tablet.position.set(0.35, 0.92, 0.62);
  tablet.rotation.y = -0.14;
  scene.add(folder, tablet);

  // Smart Traffic Signals
  const addTrafficSignal = (x: number, z: number, color: number) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8), concreteMat);
    pole.position.set(x, 1.9, z);
    scene.add(pole);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshBasicMaterial({ color }));
    light.position.set(x, 3.6, z);
    scene.add(light);
    trafficLights.push(light);
  };
  addTrafficSignal(-8.2, -8.0, 0x22c55e);
  addTrafficSignal(-2.8, -2.5, 0xef4444);

  // Parked Police Car, Sedans & Auto
  const police = buildPoliceCar();
  police.position.set(-10.5, 0, 11.5);
  police.rotation.y = Math.PI / 4;
  scene.add(police);

  const parkedSedan1 = buildSedanCar(0x334155);
  parkedSedan1.group.position.set(13.5, 0, 12.2);
  parkedSedan1.group.rotation.y = Math.PI / 2;
  scene.add(parkedSedan1.group);

  const parkedSedan2 = buildSedanCar(0x991b1b);
  parkedSedan2.group.position.set(-25, 0, 6.8);
  scene.add(parkedSedan2.group);

  const parkedAuto = buildAutoRickshaw();
  parkedAuto.group.position.set(-15.5, 0, -9.5);
  scene.add(parkedAuto.group);

  // Moving Traffic (autos, sculpted sedans, and city bus with rotating wheels)
  const auto1 = buildAutoRickshaw();
  auto1.group.position.set(-28, 0, -6.2);
  scene.add(auto1.group);
  passingCars.push({ mesh: auto1.group, wheels: auto1.wheels, wheelRadius: 0.24, axis: 'x', speed: 7.5, dir: 1, min: -30, max: 30 });

  const sedanTraffic = buildSedanCar(0x0f766e);
  sedanTraffic.group.position.set(10, 0, -6.2);
  scene.add(sedanTraffic.group);
  passingCars.push({ mesh: sedanTraffic.group, wheels: sedanTraffic.wheels, wheelRadius: 0.32, axis: 'x', speed: 9.2, dir: 1, min: -30, max: 30 });

  const bus = buildCityBus();
  bus.group.position.set(26, 0, -4.1);
  bus.group.rotation.y = Math.PI;
  scene.add(bus.group);
  passingCars.push({ mesh: bus.group, wheels: bus.wheels, wheelRadius: 0.42, axis: 'x', speed: 6.2, dir: -1, min: -30, max: 30 });

  const auto2 = buildAutoRickshaw();
  auto2.group.position.set(-5.5, 0, 14);
  auto2.group.rotation.y = -Math.PI / 2;
  scene.add(auto2.group);
  passingCars.push({ mesh: auto2.group, wheels: auto2.wheels, wheelRadius: 0.24, axis: 'z', speed: 6.8, dir: -1, min: -16, max: 16 });

  const sedanTrafficZ = buildSedanCar(0xd97706);
  sedanTrafficZ.group.position.set(-8.0, 0, -14);
  sedanTrafficZ.group.rotation.y = Math.PI / 2;
  scene.add(sedanTrafficZ.group);
  passingCars.push({ mesh: sedanTrafficZ.group, wheels: sedanTrafficZ.wheels, wheelRadius: 0.32, axis: 'z', speed: 8.4, dir: 1, min: -16, max: 16 });

  // Crosswalks & Road Markings
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  for (let s = -2; s <= 2; s++) {
    const zStripe = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.38), stripeMat);
    zStripe.rotation.x = -Math.PI / 2;
    zStripe.position.set(-2.2, 0.015, -5.2 + s * 0.85);
    scene.add(zStripe);
  }
  // Namma Metro Glass Shelter
  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 1.6), glassMat);
  shelterRoof.position.set(6.5, 2.55, -8.8);
  const shelterBench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 0.65), woodMat);
  shelterBench.position.set(6.5, 0.25, -8.8);
  scene.add(shelterRoof, shelterBench);

  // Snow-covered rooftops on main buildings
  const addSnowRoof = (x: number, y: number, z: number, w: number, d: number) => {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.22, d + 0.1), snowRoofMat);
    cap.position.set(x, y, z);
    scene.add(cap);
  };
  addSnowRoof(-25, 7.3, 13.5, 10.5, 7);
  addSnowRoof(-21, 3.7, -13, 8, 5);
  addSnowRoof(0, 4.7, -14.5, 12, 6);
  addSnowRoof(21, 7.1, 13.5, 11.5, 6.5);
  addSnowRoof(20, 5.5, -13.5, 11, 6);

  // Winter-Night Cool Moonlight + Warm Street Lamps
  const ambientLight = new THREE.AmbientLight(0x334155, 0.85);
  scene.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x1e293b, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0x93c5fd, 1.45);
  sunLight.position.set(18, 28, 16);
  if (highQuality) {
    sunLight.castShadow = true;
    const mapSize = preset === 'high' ? 2048 : 1024;
    sunLight.shadow.mapSize.set(mapSize, mapSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 75;
    sunLight.shadow.camera.left = -36;
    sunLight.shadow.camera.right = 36;
    sunLight.shadow.camera.top = 26;
    sunLight.shadow.camera.bottom = -26;
  }
  scene.add(sunLight);

  // Warm Streetlamps illuminating snowy streets
  const streetLights: Array<[number, number, number, number, number]> = [
    [0, 4.2, 0.6, 0xfbbf24, 18],
    [0, 4.2, -10, 0xc4b5fd, 16],
    [-20, 4.2, -7, 0xf59e0b, 18],
    [-20, 4.2, 9, 0x34d399, 16],
    [17, 4.2, -6, 0xe0f2fe, 18],
    [17, 4.2, 10, 0xfda4af, 16]
  ];
  for (const [lx, ly, lz, color, dist] of streetLights) {
    const pt = new THREE.PointLight(color, 16, dist, 1.4);
    pt.position.set(lx, ly, lz);
    scene.add(pt);
  }

  // Continuous 3D Snowfall Volume (follows playerPos in World3D so snow never disappears)
  const rCount = preset === 'high' ? 2000 : preset === 'medium' ? 1100 : 450;
  const rPos = new Float32Array(rCount * 3);
  for (let i = 0; i < rCount; i++) {
    rPos[i * 3] = (Math.random() - 0.5) * 44;
    rPos[i * 3 + 1] = Math.random() * 16 + 0.2;
    rPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  const rainPoints = new THREE.Points(
    rGeo,
    new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.14, transparent: true, opacity: 0.85 })
  );
  scene.add(rainPoints);

  return {
    colliders,
    animRefs: {
      rainPoints,
      passingCars,
      trafficLights,
      skyUpdate: sky.update,
      sunLight,
      hemiLight,
      ambientLight,
      buildingMats: [apartmentMat, officeMat, hospitalMat]
    }
  };
}
