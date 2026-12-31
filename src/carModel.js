import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Har bir mashina: haqiqiy uzunligi (m), oldi qaysi tomonda (-1 = -Z, 1 = +Z), g'ildirak nomlari
export const CARS = {
  cobalt: { name: 'Chevrolet Cobalt', length: 4.48, front: -1, wheels: /wheel/i, author: 'uzb_rx7', url: 'https://sketchfab.com/uzbek_supra' },
  gentra: { name: 'Chevrolet Gentra', length: 4.52, front: -1, wheels: /wheel/i, author: 'uzb_rx7', url: 'https://sketchfab.com/uzbek_supra' },
  malibu2023: { name: 'Chevrolet Malibu XL 2023', length: 4.93, front: 1, wheels: /wheel_(l|r)(f|b)/i, author: 'UZBEK 3D', url: 'https://sketchfab.com/Uzbek3D' },
  nexia2: { name: 'Chevrolet Nexia 2', length: 4.48, front: -1, wheels: /wheel/i, author: 'ItsDiyor', url: 'https://sketchfab.com/ItsDiyor' },
  damas: { name: 'Damas (Suzuki Carry)', length: 3.3, front: 1, wheels: /^WheelMesh/i, author: 'DCP', url: 'https://sketchfab.com/Danzell.Cayabyab' },
  damas2: { name: 'Chevrolet Damas', length: 3.3, front: 1, wheels: null, author: 'own.guest', url: 'https://sketchfab.com/own.guest' },
  // Sketchfab Standard litsenziyasi — faqat lokal (public/models/cars-local, gitga kirmaydi)
  spark: { name: 'Chevrolet Spark', length: 3.64, front: 1, wheels: /wheel|tire|rim/i, author: 'Q.SARDOR', url: 'https://sketchfab.com/qsardor57913', local: true },
  matiz: { name: 'Daewoo Matiz', length: 3.5, front: -1, wheels: /^wheel_(l|r)(f|b)/i, strays: true, author: 'nyranarod', url: 'https://sketchfab.com/nyranarod', local: true },
  malibu2016: { name: 'Chevrolet Malibu 2016', length: 4.92, front: 1, wheels: null, author: 'Ddiaz Design', url: 'https://sketchfab.com/ddiaz-design' },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

// Modelni o'yindagi standart holatga keltiradi:
// oldi -Z tomonda, g'ildiraklar yerda (y = 0), markazi (0,0), uzunligi haqiqiy metrda.
// userData.wheels — car.js dagi CarPhysics.apply() bilan bir xil format.
export async function loadCar(id, level = 'mid') {
  const cfg = CARS[id];
  const file = `${import.meta.env.BASE_URL}models/${cfg.local ? 'cars-local' : 'cars'}/${id}${level === 'mid' ? '' : '-' + level}.glb`;
  if (!cache.has(file)) cache.set(file, loader.loadAsync(file));
  const gltf = await cache.get(file);
  const model = gltf.scene.clone(true);

  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(model);
  root.add(inner);

  // Mashinadan uzoqda yotgan ortiqcha qismlarni olib tashlaymiz (ba'zi modellarda bor, masalan Matiz)
  model.updateMatrixWorld(true);
  if (cfg.strays) dropStrays(model);

  // Masshtab va yo'nalish
  model.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model);
  let size = box.getSize(new THREE.Vector3());
  if (size.x > size.z) { inner.rotation.y = Math.PI / 2; }
  if (cfg.front === 1) inner.rotation.y += Math.PI;
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(inner);
  size = box.getSize(new THREE.Vector3());
  const s = cfg.length / Math.max(size.x, size.z);
  inner.scale.setScalar(s);
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  root.updateMatrixWorld(true);

  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  fixLamps(model);
  if (level !== 'far') addPlates(root, model);

  root.userData.wheels = cfg.wheels ? rigWheels(root, cfg.wheels) : [];
  root.userData.info = cfg;
  root.userData.id = id;
  return root;
}

// G'ildirak meshlarini 4 ta guruhga ajratib, har biriga burilish (pivot) va aylanish (spin) beradi
function rigWheels(root, re) {
  const isWheel = (o) => {
    for (let p = o, i = 0; p && i < 4; p = p.parent, i++) if (re.test(p.name) && !/steer/i.test(p.name)) return true;
    return false;
  };
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !isWheel(o)) return;
    const b = new THREE.Box3().setFromObject(o);
    const sz = b.getSize(new THREE.Vector3());
    if (sz.y > 1 || sz.z > 1) return; // butun g'ildiraklar guruhi emas, bitta g'ildirak
    const ctr = b.getCenter(new THREE.Vector3());
    const key = (ctr.x > 0 ? 'R' : 'L') + (ctr.z < 0 ? 'F' : 'B');
    if (!groups.has(key)) groups.set(key, { meshes: [], box: new THREE.Box3() });
    const g = groups.get(key);
    g.meshes.push(o);
    g.box.union(b);
  });

  // Ba'zi modellarda (Cobalt) bir joyda bir nechta disk varianti ustma-ust turadi: roda, roda001, roda002...
  // Har g'ildirakda faqat bitta variantni qoldiramiz, qolganini olib tashlaymiz.
  const variant = (m) => m.name.split('_')[0];
  for (const g of groups.values()) {
    const names = [...new Set(g.meshes.map(variant))].sort();
    if (names.length < 2) continue;
    const keep = names[0];
    g.meshes = g.meshes.filter((m) => (variant(m) === keep ? true : (m.removeFromParent(), false)));
    g.box = new THREE.Box3();
    for (const m of g.meshes) g.box.union(new THREE.Box3().setFromObject(m));
  }

  const wheels = [];
  for (const [key, g] of groups) {
    // Shina/disk = eng baland qismlar. Markaz faqat ulardan olinadi (tormoz qismi markazni siljitmasin).
    const items = g.meshes.map((m) => {
      const b = new THREE.Box3().setFromObject(m);
      return { m, b, h: b.max.y - b.min.y };
    });
    const maxH = Math.max(...items.map((i) => i.h));
    const tire = new THREE.Box3();
    for (const i of items) if (i.h >= maxH * 0.9) tire.union(i.b);
    const ctr = tire.getCenter(new THREE.Vector3());

    const pivot = new THREE.Group(); // rul burilishi (Y o'qi)
    pivot.position.copy(ctr);
    const spin = new THREE.Group(); // aylanish (X o'qi)
    pivot.add(spin);
    root.add(pivot);
    root.updateMatrixWorld(true);
    // Kichik qismlar (support/kaliper) aylanmaydi, faqat rul bilan buriladi
    for (const i of items) (i.h >= maxH * 0.6 ? spin : pivot).attach(i.m);
    wheels.push({ pivot, w: spin, front: key.endsWith('F'), radius: maxH / 2 });
  }
  return wheels;
}

// Har bir mesh markazining mediana nuqtasidan juda uzoqdagilarni o'chiradi
function dropStrays(model) {
  const items = [];
  model.traverse((o) => { if (o.isMesh) items.push({ o, c: new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) }); });
  if (items.length < 4) return;
  const med = (k) => items.map((i) => i.c[k]).sort((a, b) => a - b)[items.length >> 1];
  const m = new THREE.Vector3(med('x'), med('y'), med('z'));
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  // Mashina uzunligining yarmidan ko'proq uzoqlik — mashinaga tegishli emas
  const limit = Math.max(size.x, size.z) * 0.6;
  for (const i of items) if (Math.abs(i.c.y - m.y) > limit * 0.5 || i.c.distanceTo(m) > limit) i.o.removeFromParent();
}

// Ba'zi modellarda chiroqlar ustida qora, shaffof bo'lmagan "oyna" qopqog'i bor — chiroq qop-qora ko'rinadi.
// Ichida chiroq materiali turgan, kichik va qora meshlar shaffof oynaga aylantiriladi; orqa chiroqlar qizil bo'yaladi.
const LAMP_RE = /(light|lamp|fara|farol|stop)/i;
const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false });
function fixLamps(model) {
  model.updateMatrixWorld(true);
  const lamps = [], darks = [];
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material, c = m.color;
    const b = new THREE.Box3().setFromObject(o, true);
    if (LAMP_RE.test(m.name || '') && c && c.r + c.g + c.b > 0.9) lamps.push({ o, c: b.getCenter(new THREE.Vector3()) });
    else if (c && c.r + c.g + c.b < 0.15 && !m.map && !m.transparent) darks.push({ o, b });
  });
  if (!lamps.length) return;
  const all = new THREE.Box3().setFromObject(model, true), size = all.getSize(new THREE.Vector3()), mid = all.getCenter(new THREE.Vector3());
  const along = size.z >= size.x ? 'z' : 'x';
  for (const { o, b } of darks) {
    const s = b.getSize(new THREE.Vector3());
    if (s.y > size.y * 0.3 || s[along] > (along === 'z' ? size.z : size.x) * 0.2) continue;
    if (lamps.some((l) => b.containsPoint(l.c))) o.material = glassMat;
  }
  // orqa chiroqlar (mashinaning orqa yarmidagi) — to'q qizil; tormoz yonganda carLights emissive beradi
  for (const { o, c } of lamps) {
    if (!/rear|tail|stop|back|arxa/i.test(o.material.name + o.name)) continue;
    o.material = o.material.clone();
    o.material.color.setHex(0x8a0c0c);
  }
  void mid;
}

// O'zbekiston davlat raqami (Qashqadaryo — 70). Har mashinaga tasodifiy raqam.
let plateN = 0;
const LET = 'ABCDEHKLMNOPSTUXYZ';
function plateTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  const r = (n) => LET[Math.floor(Math.random() * LET.length)];
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 106);
  g.fillRect(104, 6, 4, 100);
  g.fillStyle = '#111'; g.font = 'bold 78px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText(plateN++ % 3 ? '70' : '75', 56, 60);
  const num = String(100 + Math.floor(Math.random() * 900));
  g.font = 'bold 80px Arial, sans-serif';
  g.fillText(`${r()} ${num} ${r()}${r()}`, 300, 60);
  // bayroqcha va UZ
  const fx = 462, fy = 22;
  [['#1eb5e6', 0], ['#fff', 1], ['#1ea24a', 2]].forEach(([col, i]) => { g.fillStyle = col; g.fillRect(fx, fy + i * 14, 34, 14); });
  g.fillStyle = '#d22'; g.fillRect(fx, fy + 13, 34, 2); g.fillRect(fx, fy + 27, 34, 2);
  g.fillStyle = '#1a4fb8'; g.font = 'bold 28px Arial, sans-serif'; g.fillText('UZ', fx + 17, 88);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const plateGeo = new THREE.PlaneGeometry(0.44, 0.096);
function addPlates(root, model) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const box = new THREE.Box3().setFromObject(model, true).applyMatrix4(inv);
  const size = box.getSize(new THREE.Vector3());
  const targets = [];
  model.traverse((o) => { if (o.isMesh && o.visible && !(o.material.transparent && o.material.opacity < 0.3)) targets.push(o); });
  const rc = new THREE.Raycaster();
  const mat = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [dir, yk] of [[1, 0.32], [-1, 0.27]]) {
    const y = box.min.y + size.y * yk;
    const o = new THREE.Vector3(0, y, dir * (size.z + 2)).applyMatrix4(root.matrixWorld);
    rc.set(o, new THREE.Vector3(0, 0, -dir).transformDirection(root.matrixWorld));
    const hit = rc.intersectObjects(targets, false)[0];
    if (!hit) continue;
    const p = hit.point.applyMatrix4(inv);
    const m = new THREE.Mesh(plateGeo, mat);
    m.position.set(0, y, p.z + dir * 0.012);
    if (dir < 0) m.rotation.y = Math.PI;
    m.userData.isGlow = true; // raycast/chiroq hisobiga kirmasin
    m.userData.plate = true;  // lekin zarbada bamper bilan birga eziladi
    root.add(m);
  }
}
