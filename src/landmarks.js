import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { project } from './geo.js';

// Qarshining tarixiy binolari va diqqatga sazovor joylari. Modellar tools/blender/ da yasalgan.
// lat, lon — haqiqiy joyi; f — bosh peshtoq qaragan yo'nalish (o'yin o'qlarida: +x sharq, +z janub);
// poly — kontur, markazga nisbatan metrda (to'qnashuv va shu joydagi oddiy OSM binolarini olib tashlash uchun).
// x, z va poly ning o'yin koordinatasi geo.js orqali hisoblanadi.
const circle = (r, n) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * Math.PI * 2; return [+(Math.cos(a) * r).toFixed(2), +(Math.sin(a) * r).toFixed(2)]; });
const DATA = [
  { id: 'kokgumbaz', name: "Ko'k Gumbaz jome masjidi", lat: 38.8636432, lon: 65.7911592, f: [0.962, -0.275],
    poly: [[58.2,-20.3], [61.8,-21.3], [64.3,-12.4], [60.8,-11.4], [68.7,16.4], [11.2,32.6], [7.0,18.1], [-1.8,20.5], [-5.5,7.5], [-10.4,4.9], [-11.7,0.3], [-8.6,-4.8], [-11.9,-16.4], [-3.8,-18.7], [-7.9,-33.3], [19.4,-41.0], [49.8,-49.6], [58.2,-20.3]] },
  { id: 'odina', name: 'Odina masjidi', lat: 38.8677033, lon: 65.8033059, f: [0.809, -0.588],
    poly: [[7.6,-30.5], [31.6,1.9], [-7.7,30.5], [-31.7,-1.9], [7.6,-30.5]] },
  { id: 'bekmir', name: 'Bekmir madrasasi', lat: 38.8685609, lon: 65.8027014, f: [-0.809, 0.585],
    poly: [[-16.7,-3.7], [0.5,-15.9], [2.7,-12.9], [7.1,-16.1], [17.0,-2.5], [12.8,0.5], [14.9,3.4], [-2.6,15.8], [-16.7,-3.7]] },
  { id: 'qilichboy', name: 'Qilichboy madrasasi', lat: 38.8693480, lon: 65.8056490, f: [-0.64, -0.77],
    poly: [[1.3,-12.7], [3.7,-9.8], [12.8,1.2], [-1.3,12.6], [-10.3,1.7], [-12.7,-1.3], [1.3,-12.7]] },
  { id: 'sardoba', name: 'Sardoba', lat: 38.8676382, lon: 65.8041146, f: [1, 0],
    poly: circle(9.2, 17) },
  // Islom Karimov va Mustaqillik shoh ko'chalari kesishmasidagi aylana yo'l markazi (Yandex: 38.838292, 65.795187).
  { id: 'kurant', name: 'Kurant (soat minorasi)', lat: 38.8382778, lon: 65.7951831, f: [0, -1],
    poly: circle(5.0, 13) },
];
export const LANDMARKS = DATA.map((l) => {
  const [x, z] = project(l.lat, l.lon);
  return { ...l, x, z, poly: l.poly.map(([dx, dz]) => [x + dx, z + dz]) };
});

const inside = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};

// OSM binosi tarixiy bino o'rnida turibdimi (markazi konturning ichida yoki 3 m yaqinida)
export function coveredByLandmark(pts) {
  let cx = 0, cz = 0;
  for (const [x, z] of pts) { cx += x; cz += z; }
  cx /= pts.length; cz /= pts.length;
  return LANDMARKS.some((l) => inside(cx, cz, l.poly) || pts.some(([x, z]) => inside(x, z, l.poly)));
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function addLandmarks(scene) {
  const base = import.meta.env.BASE_URL + 'models/landmarks/';
  await Promise.all(LANDMARKS.map(async (l) => {
    const root = (await loader.loadAsync(base + l.id + '.glb')).scene;
    // Model old tomoni lokal -Z. rotation.y = θ bo'lsa old tomoni (-sin θ, -cos θ) ga qaraydi.
    root.rotation.y = Math.atan2(-l.f[0], -l.f[1]);
    root.position.set(l.x, 0, l.z);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      for (const m of [o.material].flat()) {
        for (const t of [m.map]) if (t) { t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; }
      }
    });
    root.updateMatrixWorld(true);
    root.matrixAutoUpdate = false;
    root.userData.landmark = l.name;
    scene.add(root);
  }));
}
