import * as THREE from 'three';

export interface RoadPBR {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createWetAsphaltPBR(): RoadPBR {
  const size = 512;

  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const ctxCol = cCol.getContext('2d')!;
  // Cold winter-night asphalt
  ctxCol.fillStyle = '#232834';
  ctxCol.fillRect(0, 0, size, size);

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const ctxRough = cRough.getContext('2d')!;
  ctxRough.fillStyle = '#c4c4c4';
  ctxRough.fillRect(0, 0, size, size);

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const ctxBump = cBump.getContext('2d')!;
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctxCol.fillStyle = bright ? 'rgba(220,232,248,0.06)' : 'rgba(0,0,0,0.12)';
    ctxCol.fillRect(x, y, 2, 2);
    ctxBump.fillStyle = bright ? '#a0a0a0' : '#606060';
    ctxBump.fillRect(x, y, 2, 2);
  }

  // Snow accumulation patches & icy sheen on winter roads
  for (let p = 0; p < 16; p++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rx = 20 + Math.random() * 54;
    const ry = 14 + Math.random() * 38;

    const gradS = ctxCol.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    gradS.addColorStop(0, 'rgba(226, 236, 248, 0.42)');
    gradS.addColorStop(0.65, 'rgba(203, 213, 225, 0.16)');
    gradS.addColorStop(1, 'rgba(35, 40, 52, 0)');
    ctxCol.fillStyle = gradS;
    ctxCol.beginPath();
    ctxCol.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    ctxCol.fill();

    const gradR = ctxRough.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    gradR.addColorStop(0, '#383838');
    gradR.addColorStop(1, 'rgba(196,196,196,0)');
    ctxRough.fillStyle = gradR;
    ctxRough.beginPath();
    ctxRough.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctxRough.fill();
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
  windowTint: string,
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

  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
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

      const lit = Math.random() > 0.35;
      ctx.fillStyle = isGlassOffice ? '#1e3a5f' : '#111827';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = isGlassOffice ? '#64748b' : '#475569';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, ww, wh);

      if (lit) {
        ctx.fillStyle = windowTint;
        ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
        ctxEm.fillStyle = windowTint;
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

export function createSkyDome(): { mesh: THREE.Mesh; update: (time: number, _dayFactor: number) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Deep navy blue winter-night sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#040917');
  grad.addColorStop(0.5, '#0b1730');
  grad.addColorStop(0.85, '#172b4d');
  grad.addColorStop(1, '#1e3454');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle stars
  for (let s = 0; s < 140; s++) {
    ctx.fillStyle = `rgba(226, 232, 240, ${0.35 + Math.random() * 0.65})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 145, 1.5, 1.5);
  }

  // Thin moving winter clouds
  for (let i = 0; i < 32; i++) {
    const cx = Math.random() * 512;
    const cy = 44 + Math.random() * 115;
    const rx = 28 + Math.random() * 58;
    const ry = 8 + Math.random() * 16;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(148, 163, 184, 0.18)');
    cg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), mat);

  return {
    mesh,
    update: (time: number) => {
      mesh.rotation.y = time * 0.004;
    }
  };
}
