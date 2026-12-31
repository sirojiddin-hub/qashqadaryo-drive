import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Qarshining tarixiy binolari. Modellar tools/blender/landmarks.py da yasalgan (soddalashtirilgan, lekin tanib bo'ladigan).
// x, z — o'yin koordinatasi (city.js projector bilan, markaz 38.8606, 65.7891), f — bosh peshtoq qaragan yo'nalish.
// poly — OSM konturi (to'qnashuv uchun va shu joydagi oddiy OSM binolarini olib tashlash uchun).
export const LANDMARKS = [
  {
    id: 'kokgumbaz', name: "Ko'k Gumbaz jome masjidi", x: 178.5, z: -336.4, f: [0.962, -0.275],
    poly: [[236.7, -356.7], [240.3, -357.7], [242.8, -348.8], [239.3, -347.8], [247.2, -320.0], [189.7, -303.8], [185.5, -318.3],
      [176.7, -315.9], [173.0, -328.9], [168.1, -331.5], [166.8, -336.1], [169.9, -341.2], [166.6, -352.8], [174.7, -355.1],
      [170.6, -369.7], [197.9, -377.4], [228.3, -386.0], [236.7, -356.7]],
  },
  {
    id: 'odina', name: 'Odina masjidi', x: 1231.4, z: -785.2, f: [0.809, -0.588],
    poly: [[1239.0, -815.7], [1263.0, -783.3], [1223.7, -754.7], [1199.7, -787.1], [1239.0, -815.7]],
  },
  {
    id: 'bekmir', name: 'Bekmir madrasasi', x: 1179.0, z: -880.0, f: [-0.809, 0.585],
    poly: [[1162.3, -883.7], [1179.5, -895.9], [1181.7, -892.9], [1186.1, -896.1], [1196.0, -882.5], [1191.8, -879.5],
      [1193.9, -876.6], [1176.4, -864.2], [1162.3, -883.7]],
  },
  {
    id: 'qilichboy', name: 'Qilichboy madrasasi', x: 1434.5, z: -967.0, f: [-0.64, -0.77],
    poly: [[1435.8, -979.7], [1438.2, -976.8], [1447.3, -965.8], [1433.2, -954.4], [1424.2, -965.3], [1421.8, -968.3], [1435.8, -979.7]],
  },
  {
    id: 'sardoba', name: 'Sardoba', x: 1301.5, z: -778.0, f: [1, 0],
    poly: Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return [1301.5 + Math.cos(a) * 9.2, -778.0 + Math.sin(a) * 9.2];
    }),
  },
  {
    // Kurant (soat minorasi). OSM'da belgilanmagan — Islom Karimov ko'chasi yonidagi aylana maydoncha markazi
    // (radial yo'lakchalari bor). Joyi taxminiy, foydalanuvchi tasdiqlashi kerak.
    id: 'kurant', name: 'Kurant (soat minorasi)', x: 840.8, z: -157.0, f: [-1, 0],
    poly: Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [840.8 + Math.cos(a) * 5, -157.0 + Math.sin(a) * 5];
    }),
  },
];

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
