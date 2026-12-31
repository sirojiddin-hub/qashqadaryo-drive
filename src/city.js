import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { LANDMARKS, coveredByLandmark } from './landmarks.js';
import { buildStreetWalls } from './streetWalls.js';

// Yo'l turi → kengligi (metr) va trotuari bormi
const ROAD = {
  motorway: [16, false], trunk: [16, true], primary: [14, true], secondary: [12, true], tertiary: [10, true],
  residential: [7, true], unclassified: [7, false], living_street: [6, false], service: [4.5, false],
  primary_link: [8, false], secondary_link: [8, false], tertiary_link: [7, false],
};
// Tezlik cheklovi (km/soat): OSM'da maxspeed bo'lmasa — yo'l turiga qarab taxminiy qiymat
const LIMIT = { motorway: 100, trunk: 70, primary: 70, secondary: 70, tertiary: 60, primary_link: 60, secondary_link: 60, tertiary_link: 50, residential: 40, unclassified: 40, living_street: 20, service: 20 };
// Asfalt sathi (m). Mashina ham shu balandlikda turadi (car.js).
export const ROAD_Y = 0.03;
const GREEN = new Set(['park', 'garden', 'grass', 'recreation_ground', 'pitch', 'stadium', 'cemetery', 'forest', 'orchard', 'wood', 'scrub']);

function projector([lat0, lon0]) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), kz = 110540;
  return (p) => [(p.lon - lon0) * kx, -(p.lat - lat0) * kz];
}

async function loadData() {
  const r = await fetch(import.meta.env.BASE_URL + 'qarshi.json');
  if (!r.ok) throw new Error("qarshi.json topilmadi — 'npm run map' ni ishga tushiring");
  return r.json();
}

// Chiziqdan lenta: uv.x = yo'l bo'ylab metr / uScale, uv.y = 0..1
function ribbon(pts, w, y, uScale = 1) {
  const pos = [], uv = [], idx = [];
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz);
    uv.push(len / uScale, 0, len / uScale, 1);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Tekis ko'pburchak (park, suv, tom). uv = dunyo koordinatasi / uvScale
function flat(pts, y, uvScale = 1) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / uvScale; uv[i * 2 + 1] = p.getZ(i) / uvScale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g.index ? g.toNonIndexed() : g;
}

// Bino devorlari: uv.x = devor bo'ylab / 3 m, uv.y = balandlik / 3.2 m (qavat)
function walls(pts, h, color, y0 = 0) {
  const pos = [], uv = [], col = [];
  const c = new THREE.Color(color);
  let u = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.01) continue;
    const u0 = u / 3, u1 = (u + l) / 3, va = y0 / 3.2, v = h / 3.2;
    pos.push(x0, y0, z0, x1, y0, z1, x1, h, z1, x0, y0, z0, x1, h, z1, x0, h, z0);
    uv.push(u0, va, u1, va, u1, v, u0, va, u1, v, u0, v);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    u += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Ko'pburchakni tashqariga d metr suradi (poydevor tasmasi devordan biroz chiqib turishi uchun)
function offsetPoly(pts, d) {
  const n = pts.length - 1;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  const sgn = area > 0 ? -1 : 1;
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1;
    nrm.push([(sgn * (z1 - z0)) / l, (-sgn * (x1 - x0)) / l]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = nrm[(i - 1 + n) % n], b = nrm[i];
    out.push([pts[i][0] + ((a[0] + b[0]) / 2) * d, pts[i][1] + ((a[1] + b[1]) / 2) * d]);
  }
  out.push(out[0]);
  return out;
}

// To'rt nishabli (hip) tom. Bino deyarli to'rtburchak bo'lsa (eng kichik o'ralgan to'rtburchakni 80%+ to'ldirsa) —
// shu to'rtburchak ustiga tom, aks holda null (tekis tom qoladi).
function hipRoof(pts, h, color) {
  const n = pts.length - 1;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  area = Math.abs(area) / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.5) continue;
    const ux = (x1 - x0) / l, uz = (z1 - z0) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of pts) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const ar = (a1 - a0) * (b1 - b0);
    if (!best || ar < best.ar) best = { ar, ux, uz, a0, a1, b0, b1 };
  }
  if (!best || area / best.ar < 0.8 || best.ar > 900) return null;
  let { ux, uz, a0, a1, b0, b1 } = best;
  const e = 0.35; a0 -= e; a1 += e; b0 -= e; b1 += e;
  // uzun tomon a bo'yicha bo'lsin
  let L = a1 - a0, W = b1 - b0;
  const P = (a, b) => [a * ux - b * uz, a * uz + b * ux]; // (a,b) → (x,z)
  let corners, ridge;
  const rise = Math.min(2.2, (Math.min(L, W) / 2) * 0.42), y = h - 0.05;
  if (L >= W) {
    const bm = (b0 + b1) / 2, r = W / 2;
    corners = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
    ridge = [P(a0 + r, bm), P(a1 - r, bm)];
  } else {
    const am = (a0 + a1) / 2, r = L / 2;
    corners = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
    ridge = [P(am, b0 + r), P(am, b1 - r)];
  }
  const c = new THREE.Color(color);
  const pos = [], uv = [], col = [];
  const V = (p, yy) => [p[0], yy, p[1]];
  // har bir yuza: eves chizig'i bo'yicha u, nishab bo'yicha v
  const face = (tri) => {
    const [A, B] = tri; // birinchi ikkitasi — eves
    const ex = B[0] - A[0], ez = B[2] - A[2], el = Math.hypot(ex, ez) || 1;
    for (const p of tri) {
      const du = ((p[0] - A[0]) * ex + (p[2] - A[2]) * ez) / el;
      const dv = Math.hypot(p[0] - (A[0] + (ex * du) / el), p[2] - (A[2] + (ez * du) / el)) + (p[1] - y);
      pos.push(...p); uv.push(du / 2, dv / 2); col.push(c.r, c.g, c.b);
    }
  };
  const [c0, c1, c2, c3] = corners.map((p) => V(p, y));
  const [r0, r1] = ridge.map((p) => V(p, y + rise));
  if (L >= W) {
    face([c0, c1, r1]); face([c0, r1, r0]);          // uzun yon (b0)
    face([c2, c3, r0]); face([c2, r0, r1]);          // uzun yon (b1)
    face([c1, c2, r1]); face([c3, c0, r0]);          // uchburchak uchlari
  } else {
    face([c1, c2, r1]); face([c1, r1, r0]);
    face([c3, c0, r0]); face([c3, r0, r1]);
    face([c0, c1, r0]); face([c2, c3, r1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const tex = (t, rx = 1, ry = 1) => { t.repeat.set(rx, ry); return t; };

export async function buildCity(scene, onStatus) {
  const data = await loadData();
  const proj = projector(data.center);
  const sidewalks = [], asphalt = [], dashes = [], greens = [], waters = [], roofGeo = [];
  const colliders = [], roadLines = [], signals = [], greenPolys = [], busStops = [], places = [];
  const W = { brick: [], plaster: [], panel: [], shop: [], plinth: [] }, hipRoofs = [];
  const HOUSE_COL = [0xf6e6c4, 0xeedab2, 0xf8f0e2, 0xe9d0a4, 0xf3e0bc, 0xdfc79c, 0xf1e9dc];
  const APT_COL = [0xf5f3ec, 0xe9e4d6, 0xdfe7ea, 0xf0e4d0];
  const ROOF_COL = [0xa0402c, 0x7c8186, 0x9a9da0, 0x4f6f5a, 0x8a5a3c, 0xb04a32, 0x6f7f8f];

  for (const el of data.elements) {
    const t = el.tags || {};
    if (el.type === 'node') {
      if (t.highway === 'traffic_signals') signals.push(proj(el));
      if (t.highway === 'bus_stop') busStops.push(proj(el));
      if (t.name && (t.amenity || t.shop || t.tourism || t.office || t.leisure || t.historic)) places.push({ name: t.name, kind: t.amenity || t.shop || t.tourism || t.office || t.leisure || 'historic', p: proj(el) });
      continue;
    }
    if (!el.geometry || el.geometry.length < 2) continue;
    const pts = el.geometry.map(proj);
    if (t.name && !t.highway && (t.building || t.amenity || t.shop || t.leisure || t.tourism || t.office)) {
      let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; }
      places.push({ name: t.name, kind: t.amenity || t.shop || t.leisure || t.tourism || t.office || 'building', p: [cx / pts.length, cz / pts.length] });
    }
    const closed = pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1];

    if (t.highway && ROAD[t.highway]) {
      const [w, sw] = ROAD[t.highway];
      const y = ROAD_Y + w / 4000; // keng yo'l ustda — chorrahada tor yo'l bilan to'qnashmasin
      if (sw) sidewalks.push(ribbon(pts, w + 6, ROAD_Y - 0.01, 2));
      asphalt.push(ribbon(pts, w, y, 6));
      if (w >= 10) dashes.push(ribbon(pts, 0.18, y + 0.004, 6));
      roadLines.push({ pts, w, major: w >= 10, sw, oneway: t.oneway === 'yes', type: t.highway, name: t['name:uz'] || t.name || '', limit: parseInt(t.maxspeed) || LIMIT[t.highway] || 40 });
    } else if (t.building && closed && coveredByLandmark(pts)) {
      continue; // o'rnida tarixiy bino modeli turadi (landmarks.js)
    } else if (t.building && closed) {
      const lv = parseFloat(t['building:levels']) || (t.building === 'apartments' ? 4 : 1 + (el.id % 2));
      const h = parseFloat(t.height) || lv * 3.2 + 0.4;
      // Turi: hovli uy / ko'p qavatli / do'kon. Toshkent Drive'dagidek: sariq g'isht yoki suvoq, poydevor, nishab tom.
      const shopT = t.building === 'retail' || t.building === 'commercial' || t.shop || t.amenity === 'restaurant' || t.amenity === 'bank';
      const cls = lv >= 3 || t.building === 'apartments' || t.building === 'dormitory' ? 'apt' : shopT ? 'shop' : 'house';
      const id = el.id;
      if (cls === 'house') {
        (id % 3 === 0 ? W.plaster : W.brick).push(walls(pts, h, HOUSE_COL[id % HOUSE_COL.length]));
      } else if (cls === 'shop') {
        W.shop.push(walls(pts, Math.min(h, 3.6), 0xffffff));
        if (h > 3.6) W.plaster.push(walls(pts, h, HOUSE_COL[id % HOUSE_COL.length], 3.6));
      } else {
        W.panel.push(walls(pts, h, APT_COL[id % APT_COL.length]));
      }
      W.plinth.push(walls(offsetPoly(pts, 0.05), 0.55, 0xffffff));
      const hr = cls !== 'apt' && lv <= 2 ? hipRoof(pts, h, ROOF_COL[id % ROOF_COL.length]) : null;
      if (hr) hipRoofs.push(hr);
      roofGeo.push(flat(pts.slice(0, -1), h, 4));
      colliders.push(pts);
    } else if (closed && (GREEN.has(t.leisure) || GREEN.has(t.landuse) || GREEN.has(t.natural))) {
      greens.push(flat(pts.slice(0, -1), 0.02, 8));
      greenPolys.push(pts);
    } else if (closed && (t.natural === 'water' || t.waterway === 'riverbank')) {
      waters.push(flat(pts.slice(0, -1), 0.03, 10));
    } else if (t.waterway && !closed) {
      waters.push(ribbon(pts, t.waterway === 'river' ? 30 : 2.5, 0.03, 10));
    }
  }
  onStatus?.(`${roadLines.length} ko'cha, ${colliders.length} bino`);

  const mat = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, ...opts });
  const add = (geos, m, shadow = 'receive') => {
    if (!geos.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(geos), m);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow === 'both';
    scene.add(mesh);
    return mesh;
  };

  // Yer
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshStandardMaterial({ map: tex(TX.grass(), 600, 600), color: 0xc8c0a0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  add(greens, mat({ map: TX.grass(), color: 0xaacc88, polygonOffsetFactor: -1 }));
  add(waters, mat({ map: TX.water(), roughness: 0.15, metalness: 0.3, polygonOffsetFactor: -1 }));
  add(sidewalks, mat({ map: TX.sidewalk(), polygonOffsetFactor: -2 }));
  add(asphalt, mat({ map: TX.asphalt(), polygonOffsetFactor: -4 }));
  add(dashes, mat({ map: TX.dashLine(), transparent: true, alphaTest: 0.5, polygonOffsetFactor: -6 }));
  const wallMat = (map) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  add(W.brick, wallMat(TX.houseBrick()), 'both');
  add(W.plaster, wallMat(TX.housePlaster()), 'both');
  add(W.panel, wallMat(TX.panel()), 'both');
  add(W.shop, wallMat(TX.shop()), 'both');
  add(W.plinth, wallMat(TX.plinth()), 'both');
  add(hipRoofs, new THREE.MeshStandardMaterial({ map: TX.roofMetal(), vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }), 'both');
  add(roofGeo, new THREE.MeshStandardMaterial({ map: TX.roof(), roughness: 0.95, side: THREE.DoubleSide }), 'both');

  for (const l of LANDMARKS) colliders.push(l.poly);
  const onRoad = makeRoadIndex(roadLines);
  // Ko'cha bo'yidagi hovli devorlari va darvozalar (binolar to'qnashuvi tayyor bo'lgach — orqasida uy bormi tekshiriladi)
  onStatus?.('Hovli devorlari…');
  const sw = buildStreetWalls(roadLines, makeCollider(colliders), onRoad, greenPolys);
  const yardMat = new THREE.MeshStandardMaterial({ map: TX.yardWall(), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  add([sw.walls], yardMat, 'both');
  add([sw.gates], new THREE.MeshStandardMaterial({ map: TX.gate(), vertexColors: true, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), 'both');
  colliders.push(...sw.colliders);
  const collide = makeCollider(colliders);
  const props = addStreetProps(scene, roadLines, signals, collide, onRoad);
  props.onRoad = onRoad;
  props.greenPolys = greenPolys;
  props.busStops = busStops;
  props.places = places;
  props.signals = signals;

  // Start: markazga eng yaqin katta yo'l nuqtasi, yo'l yo'nalishi bo'yicha
  let start = { x: 0, z: 0, heading: 0 }, best = Infinity;
  for (const r of roadLines) {
    if (!r.major) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x, z] = r.pts[i], d = x * x + z * z;
      if (d < best) {
        best = d;
        const [x1, z1] = r.pts[i + 1];
        start = { x, z, heading: Math.atan2(-(x1 - x), -(z1 - z)) };
      }
    }
  }
  return { collide, start, roadLines, props };
}

// Daraxtlar, chiroq ustunlari, svetoforlar — InstancedMesh (tez ishlaydi)
function addStreetProps(scene, roadLines, signals, collide, onRoad) {
  const trees = [], lamps = [], bushes = [];
  let lampStep = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Daraxt trotuar orqasida (maysada), buta undan ham narida.
  // onRoad: nuqta istalgan yo'lning asfalti yoki trotuari ustidami — shunda qo'ymaymiz.
  for (const r of roadLines) {
    const tOff = r.w / 2 + 4.5, bOff = r.w / 2 + 6.5;
    let s = rnd() * 10;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1) { s -= l; continue; }
      const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz, nz = dx;
      for (; s < l; s += 11) {
        for (const side of [-1, 1]) {
          const px = x0 + dx * s, pz = z0 + dz * s;
          const x = px + nx * tOff * side, z = pz + nz * tOff * side;
          if (r.w >= 6 && rnd() < 0.55 && !collide(x, z) && !onRoad(x, z, 3.5)) trees.push([x, z, 0.8 + rnd() * 0.5]);
          const bx = px + nx * bOff * side, bz = pz + nz * bOff * side;
          if (r.w >= 7 && rnd() < 0.35 && !collide(bx, bz) && !onRoad(bx, bz, 3.5)) bushes.push([bx, bz, 0.7 + rnd() * 0.6]);
        }
        lampStep++;
        if (r.major && lampStep % 3 === 0) {
          const x = x0 + dx * s + nx * (r.w / 2 + 0.6), z = z0 + dz * s + nz * (r.w / 2 + 0.6);
          if (!onRoad(x, z, 0, r)) lamps.push([x, z, Math.atan2(nx, nz)]);
        }
      }
      s -= l;
    }
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const inst = (geo, material, list, fn) => {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((it, i) => { im.setMatrixAt(i, fn(it)); });
    im.castShadow = true;
    im.receiveShadow = true;
    scene.add(im);
  };

  // Chiroq ustuni
  const poleGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.08, 0.12, 8, 6).translate(0, 4, 0),
    new THREE.BoxGeometry(0.1, 0.1, 1.6).translate(0, 7.9, -0.8),
  ]);
  const headGeo = new THREE.BoxGeometry(0.35, 0.12, 0.6).translate(0, 7.8, -1.5);
  const atL = ([x, z, a]) => m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, a), new THREE.Vector3(1, 1, 1));
  inst(poleGeo, new THREE.MeshStandardMaterial({ color: 0x6b6f75, metalness: 0.6, roughness: 0.4 }), lamps, atL);
  inst(headGeo, new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.4 }), lamps, atL);

  // Svetoforlar endi signals.js da (chorrahaga qarab, ishlaydigan chiroqlar bilan)

  console.log(`Daraxt: ${trees.length}, buta: ${bushes.length}, chiroq: ${lamps.length}, svetofor: ${signals.length}`);
  return { trees, bushes, lamps };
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

// Yo'llar indeksi: (x,z) nuqta biror yo'lning o'qidan (yarim kenglik + extra) masofadan yaqinmi.
// skip — shu yo'lning o'zini hisobga olmaslik (chiroq ustuni o'z yo'li chetida turadi).
export function makeRoadIndex(roadLines) {
  const cell = 25, grid = new Map();
  for (const r of roadLines)
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const seg = { ax, az, bx, bz, hw: r.w / 2, r };
      const pad = r.w / 2 + 4;
      for (let gx = Math.floor((Math.min(ax, bx) - pad) / cell); gx <= Math.floor((Math.max(ax, bx) + pad) / cell); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - pad) / cell); gz <= Math.floor((Math.max(az, bz) + pad) / cell); gz++) {
          const k = gx + ',' + gz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
    }
  return (x, z, extra = 0, skip = null) => {
    for (const g of grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []) {
      if (g.r === skip) continue;
      const vx = g.bx - g.ax, vz = g.bz - g.az, L = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - g.ax) * vx + (z - g.az) * vz) / L));
      const d = Math.hypot(x - (g.ax + vx * t), z - (g.az + vz * t));
      if (d < g.hw + extra) return true;
    }
    return false;
  };
}
