import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const base = import.meta.env.BASE_URL + 'models/';

// Modeldagi har bir meshni InstancedMesh qiladi: N ta nusxa = 1 ta chizish buyrug'i
async function instanced(scene, url, list, height) {
  if (!list.length) return;
  const root = (await gltf.loadAsync(url)).scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const k = height / (box.max.y - box.min.y);
  const norm = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(0, -box.min.y, 0));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const local = norm.clone().multiply(o.matrixWorld);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (mat.map && /leaves|leaf|bush|flower|grass/i.test(mat.name + (mat.map.name || ''))) {
        mat.alphaTest = 0.5; mat.transparent = false; mat.side = THREE.DoubleSide;
      }
      // Kuzgi barglarni yozgi yashil rangga o'tkazamiz (gullardan tashqari)
      if (mat.map && /leaves|leaf/i.test(mat.name) && !/flower/i.test(mat.name)) {
        const tint = new THREE.Color().setHSL(0.27 + Math.random() * 0.04, 0.55, 0.42);
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.leafTint = { value: tint };
          sh.fragmentShader = 'uniform vec3 leafTint;\n' + sh.fragmentShader.replace(
            '#include <map_fragment>',
            '#include <map_fragment>\nfloat lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\ndiffuseColor.rgb = leafTint * (0.55 + lum * 1.2);',
          );
        };
      }
    }
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
    list.forEach(([x, z, s, rot], i) => {
      m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, rot ?? x * 3.7 + z), sc.setScalar(s));
      im.setMatrixAt(i, m4.multiply(local));
    });
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
  });
}


// Daraxtlar uchun LOD: shahar 160 m lik kataklarga bo'linadi, har katakda yaqin (LOD0) va uzoq (LOD1)
// InstancedMesh bor. Kamera yaqinlashsa to'liq model, uzoqlashsa soddalashgani ko'rinadi.
const CELL = 160, LOD_DIST = 60, FOG_FAR = 900;
const lodCells = new Map();
async function instancedLod(scene, nearUrl, farUrl, list, height) {
  if (!list.length) return;
  const [near, far] = (await Promise.all([gltf.loadAsync(nearUrl), gltf.loadAsync(farUrl)])).map((g) => g.scene);
  near.updateMatrixWorld(true); far.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(near);
  const k = height / (box.max.y - box.min.y);
  const norm = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(0, -box.min.y, 0));
  const groups = new Map();
  for (const it of list) {
    const key = Math.floor(it[0] / CELL) + ',' + Math.floor(it[1] / CELL);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const build = (root, items, shadow) => {
    const g = new THREE.Group();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const local = norm.clone().multiply(o.matrixWorld);
      const im = new THREE.InstancedMesh(o.geometry, o.material, items.length);
      items.forEach(([x, z, s, rot], i) => {
        m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, rot ?? x * 3.7 + z), sc.setScalar(s));
        im.setMatrixAt(i, m4.multiply(local));
      });
      im.castShadow = shadow; im.receiveShadow = true;
      im.matrixAutoUpdate = false; // joyidan qimirlamaydi — har kadrda matritsa hisoblanmaydi
      im.computeBoundingSphere();
      g.add(im);
    });
    g.matrixAutoUpdate = false;
    scene.add(g);
    return g;
  };
  for (const [key, items] of groups) {
    const [cx, cz] = key.split(',').map((n) => (+n + 0.5) * CELL);
    if (!lodCells.has(key)) lodCells.set(key, { cx, cz, near: [], far: [] });
    const c = lodCells.get(key);
    c.near.push(build(near, items, true));
    c.far.push(build(far, items, false));
  }
}

function updateLod(x, z) {
  for (const c of lodCells.values()) {
    // katak markazigacha masofa (katak yarim diagonali ~113 m hisobga olinadi)
    const d = Math.hypot(c.cx - x, c.cz - z);
    const close = d < LOD_DIST + CELL * 0.7;
    const seen = d < FOG_FAR + CELL * 0.7; // tuman ortidagilar umuman chizilmaydi
    for (const g of c.near) g.visible = close;
    for (const g of c.far) g.visible = !close && seen;
  }
}

// Ro'yxatni bir nechta model turiga bo'lib beradi
const split = (list, n) => {
  const out = Array.from({ length: n }, () => []);
  list.forEach((it, i) => out[Math.abs(Math.floor(it[0] * 13 + it[1] * 7)) % n].push(it));
  return out;
};

// Ko'pburchak ichida tasodifiy nuqtalar (park/maysazor uchun)
function scatter(polys, density, rnd) {
  const out = [];
  const inside = (x, z, p) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  for (const p of polys) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const n = Math.min(400, Math.round(((x1 - x0) * (z1 - z0)) * density));
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (inside(x, z, p)) out.push([x, z, 0.7 + rnd() * 0.6]);
    }
  }
  return out;
}

export async function addNature(scene, props, collide) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const free = ([x, z]) => !collide(x, z) && !props.onRoad(x, z, 3.5);
  const parkTrees = scatter(props.greenPolys, 1 / 250, rnd).filter(free);
  const parkBushes = scatter(props.greenPolys, 1 / 120, rnd).filter(free);
  const flowers = scatter(props.greenPolys, 1 / 60, rnd).filter(([x, z]) => !props.onRoad(x, z, 3));

  const trees = [...props.trees, ...parkTrees];
  // Daraxtlar: chinor, jo'ka, qayin, archa (Unity loyihasidan; har birida LOD0 va LOD1 bor)
  // Ular litsenziyasi noma'lum bo'lgani uchun ochiq repoda yo'q — bo'lmasa Quaternius (CC0) daraxtlari ishlatiladi.
  const unity = await fetch(`${base}nature/ChinorA.glb`, { method: 'HEAD' }).then((r) => r.ok && !/html/.test(r.headers.get('content-type') || '')).catch(() => false);
  const T = unity ? ['ChinorA', 'ChinorB', 'ChinorA', 'JokaA', 'JokaB', 'QayinA', 'QayinB', 'ArchaA', 'ArchaB']
    : ['MapleTree_1', 'MapleTree_2', 'MapleTree_3', 'MapleTree_4', 'BirchTree_1', 'BirchTree_2', 'BirchTree_3', 'MapleTree_2', 'BirchTree_1'];
  const H = [13, 12, 14, 10, 11, 11, 12, 7, 8];
  const farOf = (n) => (unity ? `${base}nature/${n}-far.glb` : `${base}nature/${n}.glb`);
  const tg = split(trees, T.length);
  const B = ['Bush', 'Bush_Large', 'Bush_Flowers', 'Bush_Large_Flowers'];
  const bg = split([...props.bushes, ...parkBushes], B.length);
  const F = ['Flower_3_Clump', 'Flower_4_Clump', 'Grass_Large'];
  const fg = split(flowers, F.length);

  await Promise.all([
    ...T.map((n, i) => instancedLod(scene, `${base}nature/${n}.glb`, farOf(n), tg[i], H[i])),
    ...B.map((n, i) => instanced(scene, `${base}nature/${n}.glb`, bg[i], 1.4)),
    ...F.map((n, i) => instanced(scene, `${base}nature/${n}.glb`, fg[i], 0.5)),
  ]);
  console.log(`Daraxt: ${trees.length}, buta: ${bg.flat().length}, gul/o't: ${flowers.length}`);
  return { update: updateLod };
}

// Bekatlarda turgan/o'tirgan odamlar (Quaternius, CC0)
export async function addPeople(scene, busStops, roadLines) {
  const files = ['Male_Standing', 'Female_Standing', 'Male_Standing_Hips', 'Woman_Standing_Waving', 'Male_Sitting', 'Female_Sitting'];
  const loader = new FBXLoader();
  const models = await Promise.all(files.map((f) => loader.loadAsync(`${base}people/${f}.fbx`).catch(() => null)));
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const roadDir = (x, z) => {
    let best = Infinity, ang = 0;
    for (const r of roadLines)
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const d = (ax - x) ** 2 + (az - z) ** 2;
        if (d < best) { best = d; ang = Math.atan2(bx - ax, bz - az); }
      }
    return ang;
  };

  let count = 0;
  for (const [x, z] of busStops) {
    const a = roadDir(x, z);
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const m = models[Math.floor(rnd() * models.length)];
      if (!m) continue;
      const p = m.clone(true);
      const box = new THREE.Box3().setFromObject(p);
      const sitting = /Sitting/.test(files[models.indexOf(m)]);
      p.scale.setScalar((sitting ? 1.2 : 1.72) / (box.max.y - box.min.y));
      const along = (i - n / 2) * 1.1;
      p.position.set(x + Math.sin(a) * along, 0, z + Math.cos(a) * along);
      p.rotation.y = a + Math.PI / 2 + (rnd() - 0.5) * 0.8;
      p.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(p);
      count++;
    }
  }
  console.log(`Bekatlar: ${busStops.length}, odamlar: ${count}`);
}
