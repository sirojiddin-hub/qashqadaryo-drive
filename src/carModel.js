import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Har bir mashina: haqiqiy uzunligi (m), oldi qaysi tomonda (-1 = -Z, 1 = +Z), g'ildirak nomlari
export const CARS = {
  cobalt: { name: 'Chevrolet Cobalt', length: 4.48, front: -1, wheels: /wheel/i, author: 'uzb_rx7', url: 'https://sketchfab.com/uzbek_supra' },
  gentra: { name: 'Chevrolet Gentra', length: 4.52, front: 1, wheels: /wheel/i, author: 'uzb_rx7', url: 'https://sketchfab.com/uzbek_supra' },
  malibu2023: { name: 'Chevrolet Malibu XL 2023', length: 4.93, front: -1, wheels: /wheel_(l|r)(f|b)/i, author: 'UZBEK 3D', url: 'https://sketchfab.com/Uzbek3D' },
  malibu2016: { name: 'Chevrolet Malibu 2016', length: 4.92, front: -1, wheels: null, author: 'Ddiaz Design', url: 'https://sketchfab.com/ddiaz-design' },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

// Modelni o'yindagi standart holatga keltiradi:
// oldi -Z tomonda, g'ildiraklar yerda (y = 0), markazi (0,0), uzunligi haqiqiy metrda.
// userData.wheels — car.js dagi CarPhysics.apply() bilan bir xil format.
export async function loadCar(id, level = 'mid') {
  const cfg = CARS[id];
  const file = `${import.meta.env.BASE_URL}models/cars/${id}${level === 'lo' ? '-lo' : ''}.glb`;
  if (!cache.has(file)) cache.set(file, loader.loadAsync(file));
  const gltf = await cache.get(file);
  const model = gltf.scene.clone(true);

  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(model);
  root.add(inner);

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

  root.userData.wheels = cfg.wheels ? rigWheels(root, cfg.wheels) : [];
  root.userData.info = cfg;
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
