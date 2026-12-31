import * as THREE from 'three';
import { ROAD_Y } from './city.js';

// Drift izlari (yo'lda qora chiziq) va g'ildirak tutuni.
// Izlar: bitta BufferGeometry ichida aylanma bufer — eski izlar o'rniga yangilari yoziladi.
const MAX_SEG = 3000;
const SMOKE = 160;

export function createSkid(scene) {
  const pos = new Float32Array(MAX_SEG * 6 * 3);
  const alpha = new Float32Array(MAX_SEG * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float alpha; varying float va; void main(){ va=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying float va; void main(){ gl_FragColor=vec4(0.04,0.04,0.04,va); }',
  });
  const marks = new THREE.Mesh(geo, mat);
  marks.frustumCulled = false;
  marks.renderOrder = 1;
  scene.add(marks);
  let seg = 0;
  const last = [null, null]; // har bir orqa g'ildirakning oldingi nuqtasi

  // Tutun: oddiy yumshoq sprayt zarrachalar
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  const puffs = [];
  for (let i = 0; i < SMOKE; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xdddddd, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; scene.add(s);
    puffs.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
  }
  let pi = 0, smokeAcc = 0;

  function addSeg(a, b, w, al) {
    // a→b chiziq bo'yicha kengligi w bo'lgan to'rtburchak (2 uchburchak)
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const px = (-dz / l) * w, pz = (dx / l) * w, y = ROAD_Y + 0.02;
    const v = [a.x - px, y, a.z - pz, a.x + px, y, a.z + pz, b.x + px, y, b.z + pz,
      a.x - px, y, a.z - pz, b.x + px, y, b.z + pz, b.x - px, y, b.z - pz];
    pos.set(v, seg * 18);
    alpha.fill(al, seg * 6, seg * 6 + 6);
    geo.attributes.position.addUpdateRange(seg * 18, 18);
    geo.attributes.alpha.addUpdateRange(seg * 6, 6);
    geo.attributes.position.needsUpdate = geo.attributes.alpha.needsUpdate = true;
    seg = (seg + 1) % MAX_SEG;
  }

  return {
    update(dt, car) {
      const on = car.drift > 0.25 || (car.speed > 4 && car.burn);
      const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
      const hw = (car.halfW || 0.9) * 0.82, rz = (car.halfL || 2.2) * 0.62;
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        // mashinaning lokal (side*hw, 0, rz) nuqtasi — orqa g'ildirak
        const p = { x: car.x + ch * side * hw + sh * rz, z: car.z - sh * side * hw + ch * rz };
        if (on) {
          if (last[i] && Math.hypot(p.x - last[i].x, p.z - last[i].z) > 0.25) {
            addSeg(last[i], p, 0.11, Math.min(0.75, 0.3 + car.drift * 0.5));
            last[i] = p;
          } else if (!last[i]) last[i] = p;
        } else last[i] = null;
      }

      if (on) smokeAcc += dt * 40 * Math.max(car.drift, 0.4);
      while (smokeAcc >= 1) {
        smokeAcc--;
        const P = puffs[pi]; pi = (pi + 1) % SMOKE;
        const side = Math.random() < 0.5 ? -1 : 1;
        P.s.position.set(car.x + ch * side * hw + sh * rz, ROAD_Y + 0.3, car.z - sh * side * hw + ch * rz);
        P.vx = (Math.random() - 0.5) * 1.2; P.vy = 0.6 + Math.random() * 0.6; P.vz = (Math.random() - 0.5) * 1.2;
        P.life = 0; P.max = 1.2 + Math.random() * 0.8; P.s.visible = true;
      }
      for (const P of puffs) {
        if (!P.s.visible) continue;
        P.life += dt;
        if (P.life >= P.max) { P.s.visible = false; continue; }
        const t = P.life / P.max;
        P.s.position.x += P.vx * dt; P.s.position.y += P.vy * dt; P.s.position.z += P.vz * dt;
        P.s.scale.setScalar(0.8 + t * 3.5);
        P.s.material.opacity = 0.45 * (1 - t);
      }
    },
  };
}
