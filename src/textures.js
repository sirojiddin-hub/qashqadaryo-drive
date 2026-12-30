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
export const asphalt = () => canvasTex(256, 256, (g, w, h) => noise(g, w, h, '#3b3e43', 0.25, 9000, 2));

// Yo'l chizig'i (markaziy uzuq chiziq): bitta tile = 6 m (3 m chiziq, 3 m bo'sh)
export const dashLine = () => canvasTex(64, 16, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w / 2, h);
});

export const sidewalk = () => canvasTex(128, 128, (g, w, h) => {
  noise(g, w, h, '#a7a39a', 0.15, 2500, 2);
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let i = 0; i <= w; i += w / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
});

export const grass = () => canvasTex(256, 256, (g, w, h) => {
  noise(g, w, h, '#7d8f4e', 0.3, 12000, 3);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(150,120,70,${Math.random() * 0.3})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 10, 0, 7); g.fill(); }
});

// Bino devori: bitta tile = 3 m eni × 3.2 m (bir qavat). Deraza o'rtada.
export const facade = () => canvasTex(128, 128, (g, w, h) => {
  noise(g, w, h, '#ffffff', 0.08, 800, 2);
  g.fillStyle = '#2b3a48'; g.fillRect(w * 0.28, h * 0.22, w * 0.44, h * 0.5);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(w * 0.28, h * 0.22, w * 0.2, h * 0.5);
  g.strokeStyle = '#dcdcdc'; g.lineWidth = 5; g.strokeRect(w * 0.28, h * 0.22, w * 0.44, h * 0.5);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w * 0.24, h * 0.72, w * 0.52, h * 0.05);
});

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
