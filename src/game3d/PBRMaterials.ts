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
  // Natural sunlit Bengaluru asphalt grey
  ctxCol.fillStyle = '#3b4048';
  ctxCol.fillRect(0, 0, size, size);

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const ctxRough = cRough.getContext('2d')!;
  ctxRough.fillStyle = '#d4d4d4';
  ctxRough.fillRect(0, 0, size, size);

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const ctxBump = cBump.getContext('2d')!;
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  // Fine stone aggregate grain
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctxCol.fillStyle = bright ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctxCol.fillRect(x, y, 2, 2);
    ctxBump.fillStyle = bright ? '#a0a0a0' : '#606060';
    ctxBump.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear & damp patches
  for (let p = 0; p < 8; p++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rx = 24 + Math.random() * 52;
    const ry = 18 + Math.random() * 40;

    const gradR = ctxRough.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    gradR.addColorStop(0, '#555555');
    gradR.addColorStop(1, 'rgba(212,212,212,0)');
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

  // Subtle realistic plaster/concrete texture
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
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

      ctx.fillStyle = isGlassOffice ? '#5b8fb9' : '#2c3e50';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = isGlassOffice ? '#cbd5e1' : '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, ww, wh);

      // Subtle interior warmth only for dusk/night emissive map
      if (Math.random() > 0.45) {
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

export function createSkyDome(): { mesh: THREE.Mesh; update: (time: number, dayFactor: number) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Bright natural blue Bengaluru sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2563eb');
  grad.addColorStop(0.5, '#60a5fa');
  grad.addColorStop(0.85, '#bae6fd');
  grad.addColorStop(1, '#e0f2fe');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft white daytime cumulus clouds
  for (let i = 0; i < 40; i++) {
    const cx = Math.random() * 512;
    const cy = 36 + Math.random() * 115;
    const rx = 26 + Math.random() * 56;
    const ry = 10 + Math.random() * 18;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(85, 24, 16), mat);

  const dayColor = new THREE.Color(0xffffff);
  const duskColor = new THREE.Color(0xfdba74);
  const nightColor = new THREE.Color(0x1e293b);

  return {
    mesh,
    update: (time: number, dayFactor: number) => {
      mesh.rotation.y = time * 0.004;
      if (dayFactor > 0.45) {
        mat.color.copy(dayColor).lerp(duskColor, Math.max(0, (0.75 - dayFactor) * 1.4));
      } else {
        mat.color.copy(duskColor).lerp(nightColor, Math.max(0, (0.45 - dayFactor) * 2.1));
      }
    }
  };
}
