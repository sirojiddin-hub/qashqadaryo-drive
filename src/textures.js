import * as THREE from 'three';

// Modellar/teksturalar kelguncha — kodda chiziladigan (procedural) teksturalar.
// Keyin public/textures/ dagi rasmlar bilan almashtiriladi.

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function noise(g, w, h, base, amp, n = 4000, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * amp;
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`;
    g.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

// Asfalt: u = yo'l bo'ylab metr, v = 0..1 kenglik bo'ylab
export const asphalt = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#4a4c50', 0.22, 9000, 2);
  // eskirgan joylar va yamoqlar
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '30,30,32' : '110,108,104'},${0.08 + Math.random() * 0.1})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 6 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill();
  }
});

// Yo'l chizig'i (markaziy uzuq chiziq): bitta tile = 6 m (3 m chiziq, 3 m bo'sh)
export const dashLine = () => canvasTex(64, 16, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w / 2, h);
});

// Trotuar: och-bej beton plitkalar (1 tile = 2 m), orasida ingichka chok
export const sidewalk = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#c9bfae', 0.12, 4000, 2);
  const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = (Math.random() - 0.5) * 18;
    g.fillStyle = `rgba(${v > 0 ? 255 : 60},${v > 0 ? 250 : 50},${v > 0 ? 240 : 40},${Math.abs(v) / 120})`;
    g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
  }
  g.strokeStyle = 'rgba(70,60,50,0.35)'; g.lineWidth = 2;
  for (let i = 0; i <= w; i += s) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
});

export const grass = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#7d8f4e', 0.3, 12000, 3);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(150,120,70,${Math.random() * 0.3})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 10, 0, 7); g.fill(); }
});

// ---- Bino devorlari. Bitta tile = 3 m eni × 3,2 m (bir qavat). Rang vertexColor bilan tuslanadi (shuning uchun och).
function bricks(g, w, h, base, rows) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const rh = h / rows, bw = rh * 3.6;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? bw / 2 : 0;
    for (let x = -bw; x < w + bw; x += bw) {
      const v = (Math.random() - 0.5) * 22;
      g.fillStyle = `rgba(${v > 0 ? 255 : 70},${v > 0 ? 245 : 50},${v > 0 ? 225 : 30},${Math.abs(v) / 110})`;
      g.fillRect(x + off + 1, r * rh + 1, bw - 2, rh - 2);
    }
    g.fillStyle = 'rgba(80,60,40,0.18)'; g.fillRect(0, r * rh, w, 1);
  }
}

// Ravoqli, panjarali deraza (hovli uylarida ko'p uchraydi)
function archWindow(g, x, y, ww, wh, frame) {
  const r = ww / 2;
  g.save();
  g.beginPath(); g.moveTo(x, y + wh); g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + ww, y + wh); g.closePath();
  g.fillStyle = frame; g.fill();
  g.beginPath(); const p = 4; g.moveTo(x + p, y + wh - p); g.lineTo(x + p, y + r); g.arc(x + r, y + r, r - p, Math.PI, 0); g.lineTo(x + ww - p, y + wh - p); g.closePath();
  const gl = g.createLinearGradient(x, y, x + ww, y + wh); gl.addColorStop(0, '#5d7586'); gl.addColorStop(0.5, '#26323c'); gl.addColorStop(1, '#3b4a55');
  g.fillStyle = gl; g.fill();
  g.clip();
  // temir panjara
  g.strokeStyle = 'rgba(25,25,25,0.85)'; g.lineWidth = 2;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x + (ww * i) / 6, y); g.lineTo(x + (ww * i) / 6, y + wh); g.stroke(); }
  for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(x, y + r + ((wh - r) * j) / 4); g.lineTo(x + ww, y + r + ((wh - r) * j) / 4); g.stroke(); }
  for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + r, y + r); g.lineTo(x + r - Math.cos((k * Math.PI) / 4) * r, y + r - Math.sin((k * Math.PI) / 4) * r); g.stroke(); }
  g.restore();
  // deraza tokchasi
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x - 5, y + wh, ww + 10, 5);
}

// 1) Pishiq g'isht devor (sariq), ravoqli deraza
export const houseBrick = () => canvasTex(256, 256, (g, w, h) => {
  bricks(g, w, h, '#efe2c4', 40);
  archWindow(g, w * 0.33, h * 0.27, w * 0.34, h * 0.48, '#f3efe6');
});

// 2) Suvoqli devor (oq/och sariq), to'rtburchak panjarali deraza, tepasida yengil soya
export const housePlaster = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#f4efe6', 0.1, 3500, 3);
  for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(140,120,90,${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 18, 0, 7); g.fill(); }
  const x = w * 0.3, y = h * 0.26, ww = w * 0.4, wh = h * 0.44;
  g.fillStyle = '#e9e4d8'; g.fillRect(x - 6, y - 6, ww + 12, wh + 12);
  const gl = g.createLinearGradient(x, y, x + ww, y + wh); gl.addColorStop(0, '#6a8394'); gl.addColorStop(0.6, '#26323c'); gl.addColorStop(1, '#3d4b55');
  g.fillStyle = gl; g.fillRect(x, y, ww, wh);
  g.strokeStyle = '#2a2a2a'; g.lineWidth = 2;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x + (ww * i) / 6, y); g.lineTo(x + (ww * i) / 6, y + wh); g.stroke(); }
  for (let j = 1; j < 5; j++) { g.beginPath(); g.moveTo(x, y + (wh * j) / 5); g.lineTo(x + ww, y + (wh * j) / 5); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x - 8, y - 10, ww + 16, 4);
});

// 3) Ko'p qavatli panel uy: panel choklari, deraza, balkon to'sig'i
export const panel = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#ecebe6', 0.08, 2500, 2);
  g.strokeStyle = 'rgba(90,90,90,0.45)'; g.lineWidth = 3;
  g.strokeRect(1, 1, w - 2, h - 2);
  // deraza
  const x = w * 0.22, y = h * 0.2, ww = w * 0.56, wh = h * 0.42;
  g.fillStyle = '#f7f7f4'; g.fillRect(x - 5, y - 5, ww + 10, wh + 10);
  const gl = g.createLinearGradient(x, y, x + ww, y + wh); gl.addColorStop(0, '#7f9cb0'); gl.addColorStop(0.5, '#2b3a46'); gl.addColorStop(1, '#4b5d6a');
  g.fillStyle = gl; g.fillRect(x, y, ww, wh);
  g.fillStyle = '#f7f7f4'; g.fillRect(x + ww / 2 - 2, y, 4, wh); g.fillRect(x, y + wh * 0.3, ww, 3);
  // balkon to'sig'i (pastki qismi)
  g.fillStyle = '#d9d4c7'; g.fillRect(w * 0.12, h * 0.66, w * 0.76, h * 0.22);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(w * 0.12, h * 0.66, w * 0.76, 4);
  for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(w * 0.12 + i * w * 0.095, h * 0.66, 2, h * 0.22); }
});

// 4) Do'kon: katta vitrina va peshlavha tasmasi
export const shop = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#ede6d8', 0.08, 2000, 2);
  g.fillStyle = '#2c6e8f'; g.fillRect(0, h * 0.08, w, h * 0.16);
  g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 6; i++) g.fillRect(w * 0.1 + i * w * 0.13, h * 0.13, w * 0.08, h * 0.06);
  const gl = g.createLinearGradient(0, h * 0.3, w, h); gl.addColorStop(0, '#9fb6c4'); gl.addColorStop(0.5, '#34444f'); gl.addColorStop(1, '#5a6b76');
  g.fillStyle = gl; g.fillRect(w * 0.06, h * 0.3, w * 0.88, h * 0.62);
  g.fillStyle = '#d0cbc0'; g.fillRect(w * 0.5 - 3, h * 0.3, 6, h * 0.62);
});

// Oddiy to'rtburchak deraza (oq romli, ikki tavaqali)
function rectWindow(g, x, y, ww, wh, frame = '#f5f4ef') {
  g.fillStyle = frame; g.fillRect(x - 4, y - 4, ww + 8, wh + 8);
  const gl = g.createLinearGradient(x, y, x + ww, y + wh); gl.addColorStop(0, '#87a3b6'); gl.addColorStop(0.55, '#2b3a46'); gl.addColorStop(1, '#4b5d6a');
  g.fillStyle = gl; g.fillRect(x, y, ww, wh);
  g.fillStyle = frame; g.fillRect(x + ww / 2 - 2, y, 4, wh); g.fillRect(x, y + wh * 0.28, ww, 3);
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x - 6, y + wh + 4, ww + 12, 5); // tokcha soyasi
}

// 5) G'ishtli ko'p qavatli uy (eski 4–5 qavatli "xrushchyovka"): g'isht, deraza, ostida beton peshtoq.
//    G'isht och — rangi vertexColor bilan (sariq, qizil, jigarrang) beriladi.
export const aptBrick = () => canvasTex(256, 256, (g, w, h) => {
  bricks(g, w, h, '#f1e4c8', 44);
  rectWindow(g, w * 0.26, h * 0.2, w * 0.48, h * 0.5);
  g.fillStyle = 'rgba(235,232,225,0.9)'; g.fillRect(0, h * 0.94, w, h * 0.06); // qavatlar orasidagi beton tasma
});

// 6) Yangi baland uy (6+ qavat): suvoq, katta deraza, rangli vertikal tasma
export const tower = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#f3f1ec', 0.07, 2500, 2);
  g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(0, 0, w * 0.1, h); g.fillRect(w * 0.9, 0, w * 0.1, h);
  const x = w * 0.16, y = h * 0.14, ww = w * 0.68, wh = h * 0.62;
  g.fillStyle = '#2e3236'; g.fillRect(x - 3, y - 3, ww + 6, wh + 6);
  const gl = g.createLinearGradient(x, y, x + ww, y + wh); gl.addColorStop(0, '#a9c3d4'); gl.addColorStop(0.5, '#3a5466'); gl.addColorStop(1, '#6d8798');
  g.fillStyle = gl; g.fillRect(x, y, ww, wh);
  g.fillStyle = '#2e3236'; g.fillRect(x + ww / 3, y, 3, wh); g.fillRect(x + (ww * 2) / 3, y, 3, wh);
  // shisha to'siqli balkon
  g.fillStyle = 'rgba(190,215,225,0.55)'; g.fillRect(w * 0.12, h * 0.76, w * 0.76, h * 0.16);
  g.fillStyle = '#3a3f44'; g.fillRect(w * 0.12, h * 0.76, w * 0.76, 3);
});

// 7) Jamoat binosi (maktab, shifoxona, kollej): suvoq, keng gorizontal deraza qatori, pastda karniz
export const publicFacade = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#f5f2ea', 0.08, 2500, 3);
  const y = h * 0.22, wh = h * 0.5;
  g.fillStyle = '#f7f7f3'; g.fillRect(0, y - 6, w, wh + 12);
  const gl = g.createLinearGradient(0, y, w, y + wh); gl.addColorStop(0, '#7e9bb0'); gl.addColorStop(0.5, '#2d3c48'); gl.addColorStop(1, '#55697a');
  g.fillStyle = gl; g.fillRect(0, y, w, wh);
  g.fillStyle = '#f7f7f3';
  for (let i = 0; i <= 4; i++) g.fillRect((w * i) / 4 - 4, y, 8, wh);
  g.fillRect(0, y + wh * 0.3, w, 3);
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y + wh + 6, w, 5);
  g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, h * 0.95, w, h * 0.05);
});

// 8) Sanoat binosi / ombor: profilli tunuka devor, tepada ingichka deraza qatori
export const industrial = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#e4e4e2'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,90,60,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, h * 0.5 + Math.random() * h * 0.5, 4 + Math.random() * 10, 10 + Math.random() * 30); }
  g.fillStyle = '#3c4a54'; g.fillRect(0, h * 0.06, w, h * 0.12);
  g.fillStyle = '#d8d8d6'; for (let i = 0; i < 4; i++) g.fillRect((w * i) / 4, h * 0.06, 4, h * 0.12);
});

// 9) Issiqxona: oq plyonka, metall karkas
export const greenhouse = () => canvasTex(128, 128, (g, w, h) => {
  noise(g, w, h, '#e8efe9', 0.1, 1500, 3);
  g.fillStyle = 'rgba(120,150,130,0.18)'; g.fillRect(0, h * 0.5, w, h * 0.5); // ichidagi o'simlik soyasi
  g.strokeStyle = 'rgba(90,95,100,0.7)'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += w / 3) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.beginPath(); g.moveTo(0, h - 2); g.lineTo(w, h - 2); g.stroke();
});

// Hovli devori: g'isht (derazasiz), pastda to'qroq poydevor qatori. Tile 3 m × 3,2 m — devor 2,4 m.
export const yardWall = () => canvasTex(256, 256, (g, w, h) => {
  bricks(g, w, h, '#f2e6cc', 40);
  g.fillStyle = 'rgba(90,80,65,0.45)'; g.fillRect(0, h - h * 0.12, w, h * 0.12);
  for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(110,90,60,${Math.random() * 0.07})`; g.beginPath(); g.arc(Math.random() * w, h * 0.6 + Math.random() * h * 0.4, 5 + Math.random() * 15, 0, 7); g.fill(); }
});

// Metall darvoza: ikki tavaqa, vertikal qovurg'alar, ramka, tepada naqshli panjara. Rang vertexColor bilan.
export const gate = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#dedede'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 10) {
    const gr = g.createLinearGradient(x, 0, x + 10, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = gr; g.fillRect(x, h * 0.18, 10, h * 0.82);
  }
  g.strokeStyle = 'rgba(30,30,30,0.6)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  // tepadagi panjara (yarim doira naqsh)
  g.lineWidth = 3;
  for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(w * (i + 0.5) / 8, h * 0.18, w / 18, Math.PI, 0); g.stroke(); }
  g.beginPath(); g.moveTo(0, h * 0.18); g.lineTo(w, h * 0.18); g.stroke();
  // tutqich
  g.fillStyle = 'rgba(20,20,20,0.8)'; g.fillRect(w / 2 - 14, h * 0.55, 8, 22); g.fillRect(w / 2 + 6, h * 0.55, 8, 22);
});

// Poydevor tasmasi: to'q kulrang tosh / sement
export const plinth = () => canvasTex(128, 64, (g, w, h) => {
  noise(g, w, h, '#77726a', 0.25, 1500, 2);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 3);
});

// Tunuka tom (to'lqinli list). u — eves bo'ylab, v — nishab bo'ylab. 1 tile = 2 m
export const roofMetal = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(x, 0, 8, h);
  }
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, h / 2, w, 2);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,80,40,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 6, 6); }
});

// eski nom (boshqa joylarda ishlatilishi mumkin)
export const facade = housePlaster;

export const roof = () => canvasTex(128, 128, (g, w, h) => noise(g, w, h, '#8c8378', 0.25, 3000, 3));

export const water = () => canvasTex(128, 128, (g, w, h) => noise(g, w, h, '#4f7f8f', 0.15, 2000, 4));

// Osmon: gradient sfera
export function createSky() {
  const geo = new THREE.SphereGeometry(1500, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d7fd6) }, bottom: { value: new THREE.Color(0xdcebf5) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = pow(clamp(vP.y,0.,1.), .6); gl_FragColor = vec4(mix(bottom, top, t), 1.); }',
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -1;
  return m;
}
