import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Yo'l turi → kengligi (metr)
const ROAD_W = { motorway: 14, trunk: 14, primary: 12, secondary: 10, tertiary: 8, residential: 6, unclassified: 6, service: 4, living_street: 5 };

// Lat/lon → metr (markazga nisbatan). X = sharq, -Z = shimol.
function projector([lat0, lon0]) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), kz = 110540;
  return (p) => [(p.lon - lon0) * kx, -(p.lat - lat0) * kz];
}

async function loadData() {
  try {
    const r = await fetch('/qarshi.json');
    if (r.ok) return await r.json();
  } catch {}
  // Lokal fayl bo'lmasa — to'g'ridan-to'g'ri Overpass'dan
  const [lat, lon, d] = [38.8606, 65.7891, 0.008];
  const b = `${lat - d},${lon - d},${lat + d},${lon + d}`;
  const q = `[out:json][timeout:60];(way["highway"](${b});way["building"](${b}););out geom;`;
  const r = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q));
  return { center: [lat, lon], elements: (await r.json()).elements };
}

// Chiziqdan yo'l lentasi geometriyasi
function ribbon(pts, w, y) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

export async function buildCity(scene, onStatus) {
  const data = await loadData();
  const proj = projector(data.center);
  const roads = [], blds = [], colliders = [], roadPts = [];
  const palette = [0xe8dcc4, 0xd9c9a8, 0xf0e6d2, 0xcbb994, 0xe3d5b8, 0xbfae8e];

  for (const el of data.elements) {
    if (!el.geometry) continue;
    const pts = el.geometry.map(proj);
    const t = el.tags || {};
    if (t.highway && ROAD_W[t.highway]) {
      roads.push(ribbon(pts, ROAD_W[t.highway], 0.05 + ROAD_W[t.highway] / 500));
      roadPts.push(...pts);
    } else if (t.building && pts.length > 3) {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const lv = parseFloat(t['building:levels']) || 1 + (el.id % 3);
      const h = parseFloat(t.height) || lv * 3.2;
      const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
      g.rotateX(Math.PI / 2);
      g.translate(0, h, 0);
      const ng = g.index ? g.toNonIndexed() : g;
      const c = new THREE.Color(palette[el.id % palette.length]);
      const n = ng.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(col, i * 3);
      ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
      ng.deleteAttribute('uv');
      blds.push(ng);
      colliders.push(pts);
    }
  }
  onStatus?.(`${roads.length} ko'cha, ${blds.length} bino`);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x8a9a5b }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  if (roads.length) {
    const m = new THREE.Mesh(mergeGeometries(roads), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true;
    scene.add(m);
  }
  if (blds.length) {
    const m = new THREE.Mesh(mergeGeometries(blds), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  // Start nuqtasi: markazga eng yaqin yo'l nuqtasi
  let start = [0, 0], best = Infinity;
  for (const p of roadPts) { const d = p[0] ** 2 + p[1] ** 2; if (d < best) { best = d; start = p; } }

  return { collide: makeCollider(colliders), start };
}

// Binolar bilan to'qnashuv: 50 m katakli setka + "nuqta ko'pburchak ichidami" testi
function makeCollider(polys) {
  const cell = 50, grid = new Map();
  for (const poly of polys) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        const k = i + ',' + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(poly);
      }
  }
  const inside = (x, z, p) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  return (x, z) => (grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []).some((p) => inside(x, z, p));
}
