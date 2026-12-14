import * as THREE from 'three';

export interface WetAsphaltPBR {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createWetAsphaltPBR(): WetAsphaltPBR {
  const size = 512;

  // Color map
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const ctxCol = cCol.getContext('2d')!;
  ctxCol.fillStyle = '#1a1e26';
  ctxCol.fillRect(0, 0, size, size);

  // Roughness map (dark = glossy wet puddle, bright = rough dry/damp asphalt)
  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const ctxRough = cRough.getContext('2d')!;
  ctxRough.fillStyle = '#c8c8c8'; // ~0.78 roughness base
  ctxRough.fillRect(0, 0, size, size);

  // Bump map
  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const ctxBump = cBump.getContext('2d')!;
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  // Aggregate grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctxCol.fillStyle = bright ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.16)';
    ctxCol.fillRect(x, y, 2, 2);
    ctxBump.fillStyle = bright ? '#a8a8a8' : '#585858';
    ctxBump.fillRect(x, y, 2, 2);
  }

  // Organic wet rain puddles
  for (let p = 0; p < 14; p++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rx = 26 + Math.random() * 64;
    const ry = 18 + Math.random() * 48;

    const gradR = ctxRough.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    gradR.addColorStop(0, '#101010'); // mirror-like wet puddle
    gradR.addColorStop(0.65, '#2a2a2a');
    gradR.addColorStop(1, 'rgba(200,200,200,0)');
    ctxRough.fillStyle = gradR;
    ctxRough.beginPath();
    ctxRough.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    ctxRough.fill();

    const gradC = ctxCol.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    gradC.addColorStop(0, 'rgba(8, 12, 20, 0.55)');
    gradC.addColorStop(1, 'rgba(26, 30, 38, 0)');
    ctxCol.fillStyle = gradC;
    ctxCol.beginPath();
    ctxCol.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctxCol.fill();
  }

  const wrap = (c: HTMLCanvasElement, srgb = false) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 12);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: wrap(cCol, true),
    roughnessMap: wrap(cRough, false),
    bumpMap: wrap(cBump, false)
  };
}

export function createBuildingFacadeTexture(
  baseColor: string,
  litColor: string,
  rows: number,
  cols: number,
  isGlassOffice = false
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const cMap = document.createElement('canvas');
  cMap.width = w;
  cMap.height = h;
  const ctx = cMap.getContext('2d')!;

  const cEm = document.createElement('canvas');
  cEm.width = w;
  cEm.height = h;
  const ctxEm = cEm.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);
  ctxEm.fillStyle = '#000000';
  ctxEm.fillRect(0, 0, w, h);

  // Subtle concrete/stucco weathering
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
  }

  const padX = w / cols;
  const padY = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * padX + padX * 0.16;
      const wy = r * padY + padY * 0.18;
      const ww = padX * 0.68;
      const wh = padY * 0.62;

      const isLit = Math.random() > 0.38;
      ctx.fillStyle = isGlassOffice ? '#1e3a5f' : '#0f172a';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = isGlassOffice ? '#64748b' : '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, ww, wh);

      if (isLit) {
        ctx.fillStyle = litColor;
        ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
        ctxEm.fillStyle = litColor;
        ctxEm.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
      }
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(cEm);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

export function createSkyDome(): { mesh: THREE.Mesh; update: (time: number, dayMix: number) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#070b18');
  grad.addColorStop(0.55, '#172038');
  grad.addColorStop(0.85, '#2c2538');
  grad.addColorStop(1, '#121622');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft monsoon clouds
  for (let i = 0; i < 45; i++) {
    const cx = Math.random() * 512;
    const cy = 40 + Math.random() * 120;
    const rx = 28 + Math.random() * 55;
    const ry = 10 + Math.random() * 18;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(148, 163, 184, 0.22)');
    cg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(85, 24, 16), mat);

  return {
    mesh,
    update: (time: number, dayMix: number) => {
      mesh.rotation.y = time * 0.008;
      // Subtle dusk/night colour shift
      const c = new THREE.Color(0x0b1020).lerp(new THREE.Color(0x334155), dayMix * 0.35);
      mat.color.copy(c).lerp(new THREE.Color(0xffffff), 0.75);
    }
  };
}
