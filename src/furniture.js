import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Ko'cha jihozlari (Toshkent Drive'dagidek): trotuarda skameykalar (yonida axlat qutisi), alohida axlat qutilari,
// katta ko'chalardagi chiroq ustunlarida O'zbekiston bayroqchalari. Hammasi InstancedMesh — arzon.
// Skameykalar ro'yxati qaytariladi: ularga piyodalar moduli o'tirgan odamlarni qo'yadi.
export async function addFurniture(scene, roadLines, collide, onRoad, lamps) {
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const benches = [], bins = [], flags = [];

  for (const r of roadLines) {
    if (!r.sw || r.w < 7) continue;
    const off = r.w / 2 + 2.55; // trotuarning tashqi cheti (trotuar 3 m)
    for (const side of [-1, 1]) {
      let s = 20 + rnd() * 40, binS = 40 + rnd() * 60;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
        const l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 0.01) continue;
        const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz * side, nz = dx * side;
        // skameyka yo'lga qaraydi: old tomoni (-sinθ,-cosθ) = -n
        const th = Math.atan2(nx, nz);
        const ok = (x, z) => !onRoad(x, z, 1.2, r) && !collide(x, z) && !collide(x + nx * 0.6, z + nz * 0.6);
        for (; s < l; s += (r.major ? 55 : 80) + rnd() * 60) {
          const x = x0 + dx * s + nx * off, z = z0 + dz * s + nz * off;
          if (!ok(x, z) || !ok(x + dx * 1.6, z + dz * 1.6)) continue;
          benches.push({ x, z, th, dx, dz });
          bins.push({ x: x + dx * 1.5, z: z + dz * 1.5, th });
        }
        s -= l;
        for (; binS < l; binS += 90 + rnd() * 80) {
          const x = x0 + dx * binS + nx * (r.w / 2 + 0.55), z = z0 + dz * binS + nz * (r.w / 2 + 0.55);
          if (ok(x, z)) bins.push({ x, z, th });
        }
        binS -= l;
      }
    }
  }
  // bayroqchalar: katta ko'chalardagi har ikkinchi chiroq ustunida, 5,2 m balandlikda, yo'l tomonga
  lamps.forEach(([x, z, a], i) => { if (i % 2 === 0) flags.push({ x, z, th: a, y: 5.2 }); });

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env.BASE_URL}models/props/`;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  async function place(file, list, shadow = true) {
    if (!list.length) return;
    const g = await loader.loadAsync(base + file);
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
      list.forEach((p, i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.th), one).multiply(o.matrixWorld)));
      im.castShadow = shadow;
      im.receiveShadow = true;
      scene.add(im);
    });
  }
  await Promise.all([place('skameyka.glb', benches), place('urna.glb', bins), place('bayroqcha.glb', flags, false)]);
  console.log(`Skameyka: ${benches.length}, axlat qutisi: ${bins.length}, bayroqcha: ${flags.length}`);
  return { benches, bins, flags };
}
