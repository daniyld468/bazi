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
  bgGrad.addColorStop(0.5, arenaId === 'arctic' ? '#0d2233' : arenaId === 'tokyo' ? '#121226' : '#10141c');
  bgGrad.addColorStop(1, arena.pitchBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Diagonal glass sheen
  const sheen = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  sheen.addColorStop(0, `rgba(${p2Rgb}, 0.08)`);
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
  sheen.addColorStop(1, `rgba(${p1Rgb}, 0.08)`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Theme-specific pitch pattern
  if (arenaId === 'tokyo') {
    // Sleek cyber street grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 2;
    for (let x = 0; x < canvas.width; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
  } else {
    // Hexagonal energy etching
    ctx.strokeStyle =
      arenaId === 'arctic'
        ? 'rgba(186, 230, 253, 0.075)'
        : arenaId === 'magma'
          ? 'rgba(251, 146, 60, 0.065)'
          : 'rgba(255, 255, 255, 0.04)';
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
  const topG = ctx.createLinearGradient(0, 0, 0, 420);
  topG.addColorStop(0, `rgba(${p2Rgb}, 0.16)`);
  topG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(36, 0, canvas.width - 72, 420);

  const botG = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - 420);
  botG.addColorStop(0, `rgba(${p1Rgb}, 0.16)`);
  botG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botG;
  ctx.fillRect(36, canvas.height - 420, canvas.width - 72, 420);

  // Diagonal corner bevel guides
  const cornerPx = 98;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 4;
  const corners = [
    [[24, cornerPx], [cornerPx, 24]],
    [[canvas.width - 24, cornerPx], [canvas.width - cornerPx, 24]],
    [[24, canvas.height - cornerPx], [cornerPx, canvas.height - 24]],
    [[canvas.width - 24, canvas.height - cornerPx], [canvas.width - cornerPx, canvas.height - 24]],
  ];
  for (const [a, b] of corners) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  // Outer pitch line
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
  ctx.lineWidth = 5;
  ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);

  // Center line
  const midY = canvas.height / 2;
  const centerGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  centerGrad.addColorStop(0, `rgba(${p2Rgb}, 0.8)`);
  centerGrad.addColorStop(0.5, 'rgba(255, 250, 235, 0.92)');
  centerGrad.addColorStop(1, `rgba(${p1Rgb}, 0.8)`);
  ctx.strokeStyle = centerGrad;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(26, midY);
  ctx.lineTo(canvas.width - 26, midY);
  ctx.stroke();

  // Center emblem
  const cx = canvas.width / 2;
  ctx.save();
  ctx.translate(cx, midY);
  const radGlow = ctx.createRadialGradient(0, 0, 100, 0, 0, 225);
  radGlow.addColorStop(0, `rgba(${p2Rgb}, 0.16)`);
  radGlow.addColorStop(0.55, `rgba(${p1Rgb}, 0.1)`);
  radGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radGlow;
  ctx.beginPath(); ctx.arc(0, 0, 225, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = `rgba(${p2Rgb}, 0.72)`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, 158, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 90, Math.sin(a) * 90);
    ctx.lineTo(Math.cos(a) * 145, Math.sin(a) * 145);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,245,220,0.58)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,245,220,0.6)';
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Far goal crease
  ctx.strokeStyle = `rgba(${p2Rgb}, 0.72)`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, 26, 230, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
  ctx.strokeStyle = `rgba(${p2Rgb}, 0.34)`;
  ctx.lineWidth = 4;
  ctx.strokeRect(cx - 260, 26, 520, 255);

  // Near goal crease
  ctx.strokeStyle = `rgba(${p1Rgb}, 0.72)`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, canvas.height - 26, 230, 1.08 * Math.PI, 1.92 * Math.PI); ctx.stroke();
  ctx.strokeStyle = `rgba(${p1Rgb}, 0.34)`;
  ctx.lineWidth = 4;
  ctx.strokeRect(cx - 260, canvas.height - 281, 520, 255);

  // Lane dashes for depth cue
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 34]);
  for (const xPos of [220, canvas.width - 220]) {
    ctx.beginPath(); ctx.moveTo(xPos, 290); ctx.lineTo(xPos, canvas.height - 290); ctx.stroke();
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

export function createGroundTexture(arenaId: ArenaId, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (arenaId === 'arctic') {
    ctx.fillStyle = '#cfe7f5';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(125,211,252,0.18)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
    }
  } else if (arenaId === 'tokyo') {
    ctx.fillStyle = '#12131f';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(236,72,153,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
  } else if (arenaId === 'magma') {
    ctx.fillStyle = '#201310';
    ctx.fillRect(0, 0, 512, 512);
    // Glowing molten cracks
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
    // Desert dunes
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

  for (let i = 0; i < 110; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const r = 10 + Math.random() * 34;
    const cell = ctx.createRadialGradient(x, y, 1, x, y, r);
    cell.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.62)' : 'rgba(0,0,0,0.45)');
    cell.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cell;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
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
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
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

  // Stars
  if (arenaId !== 'magma') {
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 210;
      const a = (1 - y / 210) * (0.3 + Math.random() * 0.7);
      ctx.fillStyle = `rgba(255,248,235,${a.toFixed(2)})`;
      ctx.fillRect(x, y, Math.random() > 0.88 ? 2 : 1, Math.random() > 0.88 ? 2 : 1);
    }
  }

  if (arenaId === 'arctic') {
    // Glowing Northern Lights Aurora ribbons
    for (let i = 0; i < 3; i++) {
      const grad = ctx.createLinearGradient(0, 90 + i * 25, 0, 220 + i * 25);
      grad.addColorStop(0, 'rgba(16,185,129,0)');
      grad.addColorStop(0.45, i % 2 === 0 ? 'rgba(52,211,153,0.45)' : 'rgba(56,189,248,0.42)');
      grad.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 150 + i * 18);
      for (let x = 0; x <= 1024; x += 32) {
        ctx.lineTo(x, 125 + Math.sin(x * 0.012 + i * 2.1) * 32 + i * 18);
      }
      ctx.lineTo(1024, 260);
      ctx.lineTo(0, 260);
      ctx.closePath();
      ctx.fill();
    }
  } else if (arenaId === 'desert' || arenaId === 'magma') {
    const sunX = 512;
    const sunY = 300;
    const halo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 165);
    halo.addColorStop(0, arenaId === 'magma' ? 'rgba(255,200,120,0.95)' : 'rgba(255,244,200,0.95)');
    halo.addColorStop(0.25, arenaId === 'magma' ? 'rgba(239,68,68,0.68)' : 'rgba(255,166,60,0.65)');
    halo.addColorStop(0.6, 'rgba(220,75,45,0.16)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sunX, sunY, 165, 0, Math.PI * 2); ctx.fill();
  } else if (arenaId === 'tokyo') {
    // Distant neon city horizon glow
    const glow = ctx.createLinearGradient(0, 240, 0, 340);
    glow.addColorStop(0, 'rgba(236,72,153,0)');
    glow.addColorStop(0.6, 'rgba(236,72,153,0.45)');
    glow.addColorStop(1, 'rgba(6,182,212,0.22)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 240, 1024, 100);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
