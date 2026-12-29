import * as THREE from 'three';
import { ArenaId, BallSkinId, SHOP_ARENAS, SHOP_BALLS } from './types';

function applyTextureQuality(texture: THREE.CanvasTexture, maxAnisotropy: number, isColor = true) {
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function hexToRgb(hex: number): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return `${r},${g},${b}`;
}

export function createCourtTexture(arenaId: ArenaId, maxAnisotropy: number): THREE.CanvasTexture {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const p1Rgb = hexToRgb(arena.p1Accent);
  const p2Rgb = hexToRgb(arena.p2Accent);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1792;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, arena.pitchTop);
  bgGrad.addColorStop(0.5, arenaId === 'arctic' ? '#0b2236' : arenaId === 'tokyo' ? '#101028' : arenaId === 'magma' ? '#1d0d0d' : '#10151f');
  bgGrad.addColorStop(1, arena.pitchBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle mowed / brushed stadium lane bands for unmistakable sports realism
  const bandCount = 12;
  const bandH = canvas.height / bandCount;
  for (let i = 0; i < bandCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(0, i * bandH, canvas.width, bandH);
  }

  // Diagonal glass sheen
  const sheen = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  sheen.addColorStop(0, `rgba(${p2Rgb}, 0.1)`);
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.035)');
  sheen.addColorStop(1, `rgba(${p1Rgb}, 0.1)`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Theme-specific pitch pattern
  if (arenaId === 'tokyo') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 2;
    for (let x = 0; x < canvas.width; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
  } else {
    ctx.strokeStyle =
      arenaId === 'arctic'
        ? 'rgba(186, 230, 253, 0.09)'
        : arenaId === 'magma'
          ? 'rgba(251, 146, 60, 0.075)'
          : 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1.6;
    const hexR = 38;
    const dx = hexR * 1.5;
    const dy = hexR * Math.sqrt(3);
    for (let row = -1; row < canvas.height / dy + 2; row++) {
      for (let col = -1; col < canvas.width / dx + 2; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = cx + Math.cos(a) * hexR;
          const py = cy + Math.sin(a) * hexR;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // Team zone glow tints
  const topG = ctx.createLinearGradient(0, 0, 0, 440);
  topG.addColorStop(0, `rgba(${p2Rgb}, 0.22)`);
  topG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(36, 0, canvas.width - 72, 440);

  const botG = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - 440);
  botG.addColorStop(0, `rgba(${p1Rgb}, 0.22)`);
  botG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botG;
  ctx.fillRect(36, canvas.height - 440, canvas.width - 72, 440);

  // Micro scuff lines for lived-in real stadium floor
  for (let i = 0; i < 240; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.012 + Math.random() * 0.025).toFixed(3)})`;
    ctx.lineWidth = 1;
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 38, y + (Math.random() - 0.5) * 52);
    ctx.stroke();
  }

  // Diagonal corner bevel guides
  const cornerPx = 98;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 5;
  const corners = [
    [[24, cornerPx], [cornerPx, 24]],
    [[canvas.width - 24, cornerPx], [canvas.width - cornerPx, 24]],
    [[24, canvas.height - cornerPx], [cornerPx, canvas.height - 24]],
    [[canvas.width - 24, canvas.height - cornerPx], [canvas.width - cornerPx, canvas.height - 24]],
  ];
  for (const [a, b] of corners) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  // Outer pitch line (double pinstripe!)
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, canvas.width - 80, canvas.height - 80);

  // Center line
  const midY = canvas.height / 2;
  const centerGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  centerGrad.addColorStop(0, `rgba(${p2Rgb}, 0.85)`);
  centerGrad.addColorStop(0.5, 'rgba(255, 250, 235, 0.96)');
  centerGrad.addColorStop(1, `rgba(${p1Rgb}, 0.85)`);
  ctx.strokeStyle = centerGrad;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(24, midY);
  ctx.lineTo(canvas.width - 24, midY);
  ctx.stroke();

  // Center emblem (Iranian 8-point Shamsa geometric medallion)
  const cx = canvas.width / 2;
  ctx.save();
  ctx.translate(cx, midY);
  const radGlow = ctx.createRadialGradient(0, 0, 72, 0, 0, 260);
  radGlow.addColorStop(0, `rgba(${p2Rgb}, 0.24)`);
  radGlow.addColorStop(0.52, `rgba(${p1Rgb}, 0.16)`);
  radGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radGlow;
  ctx.beginPath(); ctx.arc(0, 0, 260, 0, Math.PI * 2); ctx.fill();

  // Outer lapis/turquoise medallion ring
  ctx.strokeStyle = `rgba(${p1Rgb}, 0.85)`;
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, 178, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = `rgba(${p2Rgb}, 0.82)`;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 160, 0, Math.PI * 2); ctx.stroke();

  // Classic Persian Girih 8-pointed star (two rotated interlocking squares)
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.rotate(rot * (Math.PI / 4));
    ctx.strokeStyle = rot === 0 ? `rgba(${p2Rgb}, 0.72)` : `rgba(${p1Rgb}, 0.78)`;
    ctx.lineWidth = 5;
    const s = 112;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }

  // 16 fine Shamsa sun rays
  ctx.strokeStyle = 'rgba(255, 240, 195, 0.28)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 68, Math.sin(a) * 68);
    ctx.lineTo(Math.cos(a) * 144, Math.sin(a) * 144);
    ctx.stroke();
  }

  // Inner turquoise tile rosette
  ctx.fillStyle = `rgba(${p1Rgb}, 0.16)`;
  ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.82)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
  ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Penalty arcs & boxes + face-off dots
  ctx.strokeStyle = `rgba(${p2Rgb}, 0.78)`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, 24, 232, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
  ctx.strokeStyle = `rgba(${p2Rgb}, 0.36)`;
  ctx.lineWidth = 4;
  ctx.strokeRect(cx - 264, 24, 528, 258);

  ctx.strokeStyle = `rgba(${p1Rgb}, 0.78)`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, canvas.height - 24, 232, 1.08 * Math.PI, 1.92 * Math.PI); ctx.stroke();
  ctx.strokeStyle = `rgba(${p1Rgb}, 0.36)`;
  ctx.lineWidth = 4;
  ctx.strokeRect(cx - 264, canvas.height - 282, 528, 258);

  // Face-off rings on wings
  for (const [fx, fy, col] of [
    [220, 440, p2Rgb],
    [canvas.width - 220, 440, p2Rgb],
    [220, canvas.height - 440, p1Rgb],
    [canvas.width - 220, canvas.height - 440, p1Rgb],
  ] as Array<[number, number, string]>) {
    ctx.strokeStyle = `rgba(${col}, 0.32)`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(fx, fy, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(${col}, 0.48)`;
    ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
  }

  // Subtle lane dashes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 34]);
  for (const xPos of [220, canvas.width - 220]) {
    ctx.beginPath(); ctx.moveTo(xPos, 300); ctx.lineTo(xPos, canvas.height - 300); ctx.stroke();
  }
  ctx.setLineDash([]);

  return applyTextureQuality(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
}

export function createCourtRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#363636';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 10 + Math.random() * 48;
    const v = 35 + Math.floor(Math.random() * 65);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.lineWidth = 1 + Math.random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * len, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * Utility: convert a grayscale height buffer into a tangent-space normal map DataTexture/CanvasTexture.
 */
function heightToNormalCanvas(heights: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * High-detail diagonal carbon-fiber + machined micro-panel bump map (kept for backwards compatibility).
 */
export function createArmorBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 256, 256);
  // Diagonal 2x2 twill carbon weave
  const step = 8;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const twill = ((x / step) + (y / step)) % 4;
      const shade = twill < 2 ? 150 : 72;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, y, step - 1, step - 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * True tangent-space Normal Map: diagonal twill carbon fiber + beveled armor seam lines.
 */
export function createArmorNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Twill carbon weave height
      const u = (x + y) % 16;
      const v = (x - y + 512) % 16;
      let val = 0.5 + 0.22 * Math.sin((u / 16) * Math.PI * 2) * 0.65 + 0.14 * Math.cos((v / 16) * Math.PI * 2);
      // Recessed machined armor panel seams
      if (x % 64 < 2 || y % 64 < 2) val -= 0.45;
      // Micro brushed steel streaks
      val += (Math.sin(y * 1.7 + x * 0.08) * 0.04);
      h[y * size + x] = val;
    }
  }
  const canvas = heightToNormalCanvas(h, size, 2.8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * Linear Roughness Map: glossy beveled carbon ribs, satin recesses, subtle edge wear.
 */
export function createArmorRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#585858';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const twill = ((x / 4) + (y / 4)) % 4;
      const v = twill < 2 ? 72 + ((x * 7 + y * 3) % 18) : 138 + ((x * 5 + y * 11) % 24);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }
  // Matte dirt/wear inside panel seams
  ctx.strokeStyle = '#d0d0d0';
  ctx.lineWidth = 3;
  for (let p = 0; p <= size; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * Geodesic embossed hex/seam Normal Map for realistic stadium match balls.
 */
export function createBallNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const h = new Float32Array(size * size);
  // Precompute seamless honeycomb centers
  const hexR = 24;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let minDist = 999;
      let secondDist = 999;
      const row0 = Math.floor(y / dy) - 1;
      const col0 = Math.floor(x / dx) - 1;
      for (let r = row0; r <= row0 + 2; r++) {
        for (let c = col0; c <= col0 + 2; c++) {
          const cx = c * dx;
          const cy = r * dy + (((c % 2) + 2) % 2 === 0 ? 0 : dy / 2);
          const dist = Math.hypot(x - cx, y - cy);
          if (dist < minDist) {
            secondDist = minDist;
            minDist = dist;
          } else if (dist < secondDist) {
            secondDist = dist;
          }
        }
      }
      const edge = secondDist - minDist;
      // Smooth pillowed hex panels with crisp recessed stitching seam
      const pillow = Math.min(1, edge / 6.5);
      const microGrain = Math.sin(x * 1.9) * Math.cos(y * 1.9) * 0.04;
      h[y * size + x] = pillow * 0.85 + microGrain;
    }
  }
  const canvas = heightToNormalCanvas(h, size, 3.6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * Roughness Map for match balls: textured grip panels with sleek metallic seam lines.
 */
export function createBallRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1e1e1e';
  ctx.lineWidth = 4;
  const r = 24;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 256 / dy + 2; row++) {
    for (let col = -1; col < 256 / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return applyTextureQuality(tex, maxAnisotropy, false);
}

/**
 * Illuminated skyscraper window facade for Tokyo cyberpunk arena.
 */
export function createSkyscraperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d0f1e';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 8; y < 504; y += 16) {
    for (let x = 8; x < 248; x += 20) {
      const r = Math.random();
      if (r < 0.28) continue;
      ctx.fillStyle =
        r > 0.9 ? '#ec4899' : r > 0.78 ? '#22d3ee' : r > 0.62 ? '#fde68a' : 'rgba(148,163,184,0.32)';
      ctx.fillRect(x, y, 12, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return applyTextureQuality(tex, maxAnisotropy, true);
}

/**
 * Animated LED pitch-side sponsor banner texture.
 */
export function createLedBoardTexture(arenaId: ArenaId, maxAnisotropy: number): THREE.CanvasTexture {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const p1 = hexToRgb(arena.p1Accent);
  const p2 = hexToRgb(arena.p2Accent);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, `rgb(${p1})`);
  grad.addColorStop(0.5, '#0b1020');
  grad.addColorStop(1, `rgb(${p2})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 96);

  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(0, 10, 1024, 76);

  // Diagonal chevron accents
  ctx.strokeStyle = `rgba(${p1}, 0.55)`;
  ctx.lineWidth = 6;
  for (let x = -40; x < 1080; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 86);
    ctx.lineTo(x + 28, 10);
    ctx.stroke();
  }

  ctx.font = '900 36px Vazirmatn, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.fillText('آتش‌میدان   ✦   نبرد پهلوانان   ✦   جام ایران', 512, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return applyTextureQuality(tex, maxAnisotropy, true);
}

/**
 * Hexagonal energy shield wall texture for the goal barrier power-up.
 */
export function createHexShieldTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.92)';
  ctx.lineWidth = 2.5;
  const r = 18;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 128 / dy + 2; row++) {
    for (let col = -1; col < 256 / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1.2);
  tex.needsUpdate = true;
  return tex;
}

export function createGroundTexture(arenaId: ArenaId, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (arenaId === 'arctic') {
    ctx.fillStyle = '#cbe7f5';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(125,211,252,0.18)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
    }
  } else if (arenaId === 'tokyo') {
    ctx.fillStyle = '#12131f';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(236,72,153,0.2)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
  } else if (arenaId === 'magma') {
    ctx.fillStyle = '#201310';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#ff4d00';
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (Math.random() - 0.5) * 90;
        y += (Math.random() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,220,90,0.45)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 16; i++) {
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (Math.random() - 0.5) * 65;
        y += (Math.random() - 0.5) * 65;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#5c3c28';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin((y / 512) * Math.PI * 18) * 14;
      ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, 96 + wave)) | 0},${Math.min(255, Math.max(0, 62 + wave * 0.72)) | 0},${Math.min(255, Math.max(0, 42 + wave * 0.45)) | 0})`;
      ctx.fillRect(0, y, 512, 2);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,215,165,0.09)' : 'rgba(20,10,5,0.12)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return applyTextureQuality(tex, maxAnisotropy, true);
}

export function createBallCoreTexture(ballSkin: BallSkinId, maxAnisotropy: number): THREE.CanvasTexture {
  const skin = SHOP_BALLS.find((b) => b.id === ballSkin) ?? SHOP_BALLS[0];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, skin.coreStops[0]);
  g.addColorStop(0.32, skin.coreStops[1]);
  g.addColorStop(0.68, skin.coreStops[2]);
  g.addColorStop(1, skin.coreStops[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const r = 10 + Math.random() * 34;
    const cell = ctx.createRadialGradient(x, y, 1, x, y, r);
    cell.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.68)' : 'rgba(0,0,0,0.45)');
    cell.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cell;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 24; i++) {
    let x = Math.random() * 512;
    let y = Math.random() * 256;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 44;
      y += (Math.random() - 0.5) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return applyTextureQuality(tex, maxAnisotropy, true);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.76)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSkyDomeTexture(arenaId: ArenaId): THREE.CanvasTexture {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, arena.skyTop);
  g.addColorStop(0.38, arena.skyMid);
  g.addColorStop(0.62, arena.skyHorizon);
  g.addColorStop(0.75, arena.skyMid);
  g.addColorStop(1.0, arena.skyTop);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  if (arenaId !== 'magma') {
    for (let i = 0; i < 480; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 220;
      const a = (1 - y / 220) * (0.3 + Math.random() * 0.7);
      ctx.fillStyle = `rgba(255,248,235,${a.toFixed(2)})`;
      ctx.fillRect(x, y, Math.random() > 0.88 ? 2 : 1, Math.random() > 0.88 ? 2 : 1);
    }
  }

  if (arenaId === 'arctic') {
    for (let i = 0; i < 4; i++) {
      const grad = ctx.createLinearGradient(0, 80 + i * 24, 0, 220 + i * 24);
      grad.addColorStop(0, 'rgba(16,185,129,0)');
      grad.addColorStop(0.45, i % 2 === 0 ? 'rgba(52,211,153,0.48)' : 'rgba(56,189,248,0.45)');
      grad.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 145 + i * 16);
      for (let x = 0; x <= 1024; x += 32) {
        ctx.lineTo(x, 120 + Math.sin(x * 0.011 + i * 1.9) * 36 + i * 16);
      }
      ctx.lineTo(1024, 270);
      ctx.lineTo(0, 270);
      ctx.closePath();
      ctx.fill();
    }
  } else if (arenaId === 'desert' || arenaId === 'magma') {
    const sunX = 512;
    const sunY = 296;
    const halo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 185);
    halo.addColorStop(0, arenaId === 'magma' ? 'rgba(255,210,130,0.98)' : 'rgba(255,248,215,0.98)');
    halo.addColorStop(0.24, arenaId === 'magma' ? 'rgba(239,68,68,0.72)' : 'rgba(255,166,60,0.7)');
    halo.addColorStop(0.58, 'rgba(220,75,45,0.18)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sunX, sunY, 185, 0, Math.PI * 2); ctx.fill();
  } else if (arenaId === 'tokyo') {
    const glow = ctx.createLinearGradient(0, 235, 0, 345);
    glow.addColorStop(0, 'rgba(236,72,153,0)');
    glow.addColorStop(0.58, 'rgba(236,72,153,0.48)');
    glow.addColorStop(1, 'rgba(6,182,212,0.28)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 235, 1024, 110);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
