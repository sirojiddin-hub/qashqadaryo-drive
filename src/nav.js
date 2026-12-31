import * as THREE from 'three';
import { ROAD_Y } from './city.js';
import { LANDMARKS } from './landmarks.js';

// Navigatsiya (Toshkent Drive'dagidek): katta xarita (N yoki mini-xaritaga bosish), xaritaga bosib joy tanlash,
// "Yo'lni belgilash" — yo'llar grafida eng qisqa yo'l, mini-xaritada va yo'l ustida ko'k o'qli chiziq,
// chap pastda keyingi burilish va qolgan masofa. Yo'ldan chiqib ketsangiz — yo'l qayta hisoblanadi.

class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

function buildGraph(roadLines) {
  const nodes = [], byKey = new Map(), segs = [];
  const node = ([x, z]) => {
    const k = `${x.toFixed(1)},${z.toFixed(1)}`;
    let n = byKey.get(k);
    if (!n) { n = { id: nodes.length, x, z, out: [], deg: 0 }; nodes.push(n); byKey.set(k, n); }
    return n;
  };
  for (const r of roadLines) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = node(r.pts[i]), b = node(r.pts[i + 1]);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.3) continue;
      a.out.push({ to: b, len, r }); a.deg++; b.deg++;
      if (!r.oneway) b.out.push({ to: a, len, r });
      segs.push({ a, b, len, r });
    }
  }
  // segmentlar uchun katak indeks (eng yaqin yo'lni topish)
  const CELL = 40, grid = new Map();
  for (const s of segs) {
    const x0 = Math.floor(Math.min(s.a.x, s.b.x) / CELL), x1 = Math.floor(Math.max(s.a.x, s.b.x) / CELL);
    const z0 = Math.floor(Math.min(s.a.z, s.b.z) / CELL), z1 = Math.floor(Math.max(s.a.z, s.b.z) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
  }
  function nearestSeg(x, z, filter) {
    for (let rad = 1; rad <= 8; rad *= 2) {
      let best = null, bd = Infinity;
      const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
      for (let i = gx - rad; i <= gx + rad; i++) for (let j = gz - rad; j <= gz + rad; j++)
        for (const s of grid.get(i + ',' + j) || []) {
          if (filter && !filter(s)) continue;
          const vx = s.b.x - s.a.x, vz = s.b.z - s.a.z;
          const t = Math.max(0, Math.min(1, ((x - s.a.x) * vx + (z - s.a.z) * vz) / (vx * vx + vz * vz)));
          const px = s.a.x + vx * t, pz = s.a.z + vz * t, d = Math.hypot(x - px, z - pz);
          if (d < bd) { bd = d; best = { s, t, x: px, z: pz, d }; }
        }
      if (best) return best;
    }
    return null;
  }
  return { nodes, segs, nearestSeg };
}

// Ikki nuqta orasidagi yo'l (yo'llar bo'ylab). Natija: [{x,z,n?,r?}, ...]
function route(G, from, to, heading) {
  // boshlanish: mashina oldidagi yo'nalishga mos segment ustuvor
  const A = G.nearestSeg(from.x, from.z), B = G.nearestSeg(to.x, to.z);
  if (!A || !B) return null;
  const dist = new Float64Array(G.nodes.length).fill(Infinity), prev = new Array(G.nodes.length);
  const h = new Heap();
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const seed = (n, d) => { if (d < dist[n.id]) { dist[n.id] = d; prev[n.id] = null; h.push(d, n); } };
  // orqaga burilish "jarimasi" — mashina qaragan tomonga ketish afzal
  const back = (n) => ((n.x - A.x) * fx + (n.z - A.z) * fz < 0 ? 60 : 0);
  const sA = A.s;
  seed(sA.b, sA.len * (1 - A.t) + back(sA.b));
  if (!sA.r.oneway) seed(sA.a, sA.len * A.t + back(sA.a));
  // maqsad: B segmentining uchlari
  const sB = B.s;
  const goal = new Map();
  goal.set(sB.a.id, sB.len * B.t);
  if (!sB.r.oneway) goal.set(sB.b.id, sB.len * (1 - B.t));
  if (sA === sB) return [{ x: A.x, z: A.z }, { x: B.x, z: B.z }];
  let best = Infinity, bestN = null;
  while (h.size) {
    const [d, n] = h.pop();
    if (d > dist[n.id] || d >= best) continue;
    if (goal.has(n.id) && d + goal.get(n.id) < best) { best = d + goal.get(n.id); bestN = n; }
    for (const e of n.out) {
      const nd = d + e.len * (e.r.major ? 0.85 : e.r.w < 6 ? 1.6 : 1); // katta ko'chalar afzal
      if (nd < dist[e.to.id]) { dist[e.to.id] = nd; prev[e.to.id] = { n, r: e.r }; h.push(nd, e.to); }
    }
  }
  if (!bestN) return null;
  const path = [];
  for (let n = bestN, p; n; n = p ? p.n : null) { p = prev[n.id]; path.push({ x: n.x, z: n.z, n, r: p ? p.r : null }); if (!p) break; }
  path.reverse();
  path.unshift({ x: A.x, z: A.z, r: sA.r });
  path.push({ x: B.x, z: B.z, r: sB.r });
  // yo'lga mos keyingi qadam ko'chasi nomini saqlab qo'yamiz
  for (let i = 0; i < path.length - 1; i++) if (!path[i].r) path[i].r = path[i + 1].r;
  return path;
}

export function createNav({ scene, roadLines, places, camera }) {
  const G = buildGraph(roadLines);
  const $ = (id) => document.getElementById(id);
  let path = null, cum = null, prog = 0, dest = null, rerouteT = 0, arrivedT = 0;
  let open = false, onToggle = null;

  // ---------- Yo'l ustidagi ko'k chiziq (animatsiyali o'qlar) ----------
  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { t: { value: 0 } },
    vertexShader: 'attribute vec2 uv2x; varying vec2 vUv; varying float vD; void main(){ vUv = uv; vD = uv2x.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; varying vec2 vUv; varying float vD;
      void main(){
        float edge = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float rim = 1.0 - smoothstep(0.06, 0.16, min(vUv.y, 1.0 - vUv.y));
        // chevron (^) o'qlari: har 6 m da
        float f = fract((vUv.x - t * 4.0) / 6.0);
        float c = abs(vUv.y - 0.5) * 0.9 + f;
        float chev = smoothstep(0.62, 0.66, c) * (1.0 - smoothstep(0.80, 0.84, c));
        vec3 col = mix(vec3(0.16, 0.55, 0.95), vec3(1.0), max(chev * 0.9, rim));
        float fade = smoothstep(0.0, 6.0, vD) * (1.0 - smoothstep(320.0, 420.0, vD));
        gl_FragColor = vec4(col, (0.62 + 0.3 * max(chev, rim)) * edge * fade);
      }`,
  });
  const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), ribbonMat);
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 2;
  ribbon.visible = false;
  scene.add(ribbon);

  function buildRibbon(car) {
    if (!path) { ribbon.visible = false; return; }
    // mashinadan oldinga ~420 m bo'lak
    const pts = [];
    const [px, pz] = pointAt(prog);
    pts.push([px, pz]);
    for (let i = 0; i < path.length; i++) {
      if (cum[i] <= prog) continue;
      if (cum[i] - prog > 430) { const [x, z] = pointAt(prog + 430); pts.push([x, z]); break; }
      pts.push([path[i].x, path[i].z]);
    }
    if (pts.length < 2) { ribbon.visible = false; return; }
    const pos = [], uv = [], u2 = [], idx = [];
    const W = 2.6, OFF = 1.7;
    let d = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const rx = -dz, rz = dx; // o'ng tomon (x sharq, z janub)
      const cx = pts[i][0] + rx * OFF, cz = pts[i][1] + rz * OFF;
      pos.push(cx - rx * W / 2, ROAD_Y + 0.05, cz - rz * W / 2, cx + rx * W / 2, ROAD_Y + 0.05, cz + rz * W / 2);
      uv.push(d, 0, d, 1); u2.push(d, 0, d, 0);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv2x', new THREE.Float32BufferAttribute(u2, 2));
    g.setIndex(idx);
    ribbon.geometry.dispose();
    ribbon.geometry = g;
    ribbon.visible = true;
  }

  function setPath(p) {
    path = p; prog = 0;
    if (!p) { cum = null; ribbon.visible = false; $('navPanel').hidden = true; return; }
    cum = [0];
    for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    $('navPanel').hidden = false;
  }
  function pointAt(s) {
    for (let i = 1; i < path.length; i++) if (cum[i] >= s) {
      const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return [path[i - 1].x + (path[i].x - path[i - 1].x) * t, path[i - 1].z + (path[i].z - path[i - 1].z) * t];
    }
    return [path.at(-1).x, path.at(-1).z];
  }
  // mashinaning yo'l bo'ylab holati (oldingi holatdan uncha uzoq bo'lmagan segmentlarda qidiramiz)
  function project(x, z) {
    let best = Infinity, bs = prog;
    for (let i = 1; i < path.length; i++) {
      if (cum[i] < prog - 30) continue;
      if (cum[i - 1] > prog + 250) break;
      const a = path[i - 1], b = path[i], vx = b.x - a.x, vz = b.z - a.z, L = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / L));
      const d = Math.hypot(x - a.x - vx * t, z - a.z - vz * t);
      if (d < best) { best = d; bs = cum[i - 1] + Math.sqrt(L) * t; }
    }
    return { s: bs, d: best };
  }

  // keyingi manevr: burchak > 35° bo'lgan chorraha
  function nextManeuver() {
    const dirAt = (s0, s1) => { const [ax, az] = pointAt(s0), [bx, bz] = pointAt(s1); const l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; };
    for (let i = 1; i < path.length - 1; i++) {
      if (cum[i] <= prog + 3) continue;
      const n = path[i].n;
      if (!n || n.deg < 3) continue;
      const d1 = dirAt(cum[i] - 12, cum[i]), d2 = dirAt(cum[i], cum[i] + 12);
      const cross = d1[0] * d2[1] - d1[1] * d2[0], dot = d1[0] * d2[0] + d1[1] * d2[1];
      const ang = Math.atan2(cross, dot);
      if (Math.abs(ang) > 0.6) return { dist: cum[i] - prog, dir: ang > 0 ? 'right' : 'left', sharp: Math.abs(ang) > 2.2, street: path[i + 1]?.r?.name || '' };
    }
    return { dist: cum.at(-1) - prog, dir: 'finish', street: dest?.name || '' };
  }

  const ARROW = { right: '↱', left: '↰', finish: '⚑', straight: '↑' };
  const TEXT = { right: "O'ngga", left: 'Chapga', finish: 'Manzil', straight: "To'g'riga" };
  const fmtD = (m) => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m');

  // ---------- Katta xarita ----------
  const mc = $('bigmap'), g = mc.getContext('2d');
  const view = { x: 0, z: 0, s: 0.35 }; // s: px / m
  let pick = null, drag = null, carRef = null;
  const bounds = (() => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const r of roadLines) for (const [x, z] of r.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1 }; })();
  const LM = LANDMARKS.map((l) => ({ name: l.name, p: [l.x, l.z], kind: 'landmark' }));
  const PL = [...LM, ...places.filter((p) => p.name.length > 2)];

  function resize() {
    const r = mc.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    mc.width = r.width * d; mc.height = r.height * d;
    g.setTransform(d, 0, 0, d, 0, 0);
  }
  const toScreen = (x, z) => { const r = mc.getBoundingClientRect(); return [(x - view.x) * view.s + r.width / 2, (z - view.z) * view.s + r.height / 2]; };
  const toWorld = (sx, sy) => { const r = mc.getBoundingClientRect(); return [(sx - r.width / 2) / view.s + view.x, (sy - r.height / 2) / view.s + view.z]; };

  function drawBig() {
    if (!open) return;
    const r = mc.getBoundingClientRect(), W = r.width, H = r.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1b2432'; g.fillRect(0, 0, W, H);
    g.save();
    g.translate(W / 2, H / 2); g.scale(view.s, view.s); g.translate(-view.x, -view.z);
    g.lineCap = g.lineJoin = 'round';
    for (const pass of [0, 1]) for (const rd of roadLines) {
      g.beginPath(); rd.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      g.lineWidth = Math.max(rd.w + (pass ? 0 : 3), (pass ? 1.4 : 3) / view.s);
      g.strokeStyle = pass ? (rd.major ? '#efe6c6' : '#7f8b9c') : '#0d131c';
      g.stroke();
    }
    if (path) {
      g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
      g.lineWidth = Math.max(5, 6 / view.s); g.strokeStyle = '#2f8cff'; g.stroke();
    }
    g.restore();
    // ko'cha nomlari (yaqinlashtirilganda)
    g.font = '600 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (view.s > 0.5) {
      const seen = new Set();
      for (const rd of roadLines) {
        if (!rd.name || seen.has(rd.name) || rd.pts.length < 2) continue;
        const m = rd.pts[(rd.pts.length / 2) | 0], [sx, sy] = toScreen(m[0], m[1]);
        if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
        seen.add(rd.name);
        g.strokeStyle = '#1b2432'; g.lineWidth = 3; g.strokeText(rd.name, sx, sy); g.fillStyle = '#c9d2dd'; g.fillText(rd.name, sx, sy);
      }
    }
    // joylar
    for (const p of LM) label(p, '#ffd35a', true);
    if (view.s > 0.9) for (const p of places) label(p, '#9fe3c0', false);
    // mashina
    if (carRef) {
      const [sx, sy] = toScreen(carRef.x, carRef.z);
      g.save(); g.translate(sx, sy); g.rotate(-carRef.heading);
      g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 3); g.lineTo(-8, 8); g.closePath();
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.fill(); g.stroke(); g.restore();
    }
    // tanlangan nuqta va manzil
    for (const [p, c] of [[dest, '#2f8cff'], [pick, '#3ddc84']]) {
      if (!p) continue;
      const [sx, sy] = toScreen(p.x, p.z);
      g.beginPath(); g.arc(sx, sy - 18, 10, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(sx, sy); g.closePath();
      g.fillStyle = c; g.fill(); g.strokeStyle = '#0b0f14'; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.arc(sx, sy - 18, 4, 0, 7); g.fillStyle = '#0b0f14'; g.fill();
    }
    // masshtab
    const m = view.s > 1 ? 100 : view.s > 0.25 ? 500 : 1000;
    g.fillStyle = '#fff9'; g.fillRect(16, H - 22, m * view.s, 3); g.textAlign = 'left'; g.fillText(m >= 1000 ? '1 km' : m + ' m', 16, H - 34);
  }
  function label(p, col, big) {
    const [sx, sy] = toScreen(p.p[0], p.p[1]);
    const r = mc.getBoundingClientRect();
    if (sx < -50 || sy < -20 || sx > r.width + 50 || sy > r.height + 20) return;
    g.beginPath(); g.arc(sx, sy, big ? 7 : 4, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#0b0f14'; g.lineWidth = 2; g.stroke();
    g.font = `${big ? 700 : 500} ${big ? 13 : 11}px system-ui`; g.textAlign = 'left';
    g.strokeStyle = '#1b2432'; g.lineWidth = 3; g.strokeText(p.name, sx + 10, sy); g.fillStyle = big ? '#fff' : '#d8efe4'; g.fillText(p.name, sx + 10, sy);
  }

  function choose(x, z, name) {
    const ns = G.nearestSeg(x, z);
    pick = { x, z, name: name || ns?.s.r.name || "Tanlangan nuqta" };
    const d = carRef ? Math.hypot(x - carRef.x, z - carRef.z) : 0;
    $('mapPickName').textContent = pick.name;
    $('mapPickInfo').textContent = (ns?.s.r.name && name ? ns.s.r.name + ' · ' : '') + fmtD(d) + ' narida';
    $('mapGo').disabled = false;
    drawBig();
  }

  mc.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z, moved: false }; mc.setPointerCapture(e.pointerId); });
  mc.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    view.x = drag.vx - dx / view.s; view.z = drag.vz - dy / view.s;
    drawBig();
  });
  mc.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved) { const r = mc.getBoundingClientRect(); const [x, z] = toWorld(e.clientX - r.left, e.clientY - r.top); choose(x, z); }
    drag = null;
  });
  mc.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = mc.getBoundingClientRect(), [wx, wz] = toWorld(e.clientX - r.left, e.clientY - r.top);
    view.s = Math.max(0.08, Math.min(4, view.s * (e.deltaY > 0 ? 0.87 : 1.15)));
    const [nx, nz] = toWorld(e.clientX - r.left, e.clientY - r.top);
    view.x += wx - nx; view.z += wz - nz;
    drawBig();
  }, { passive: false });
  $('mapZoomIn').onclick = () => { view.s = Math.min(4, view.s * 1.4); drawBig(); };
  $('mapZoomOut').onclick = () => { view.s = Math.max(0.08, view.s / 1.4); drawBig(); };
  $('mapCenter').onclick = () => { if (carRef) { view.x = carRef.x; view.z = carRef.z; } drawBig(); };

  // ro'yxat: joylar / ko'chalar
  let tab = 'places';
  const streets = [...new Map(roadLines.filter((r) => r.name).map((r) => [r.name, r])).values()];
  function list() {
    const q = $('mapSearch').value.trim().toLowerCase();
    const ul = $('mapList');
    ul.innerHTML = '';
    const items = tab === 'places'
      ? PL.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 80).map((p) => ({ name: p.name, sub: p.kind === 'landmark' ? 'Tarixiy obida' : p.kind, x: p.p[0], z: p.p[1] }))
      : streets.filter((r) => !q || r.name.toLowerCase().includes(q)).slice(0, 80).map((r) => { const m = r.pts[(r.pts.length / 2) | 0]; return { name: r.name, sub: "Ko'cha", x: m[0], z: m[1] }; });
    for (const it of items) {
      const li = document.createElement('li');
      li.innerHTML = `<b></b><small></small>`;
      li.querySelector('b').textContent = it.name; li.querySelector('small').textContent = it.sub;
      li.onclick = () => { view.x = it.x; view.z = it.z; view.s = Math.max(view.s, 1); choose(it.x, it.z, it.name); };
      ul.appendChild(li);
    }
    if (!items.length) ul.innerHTML = '<li class="empty">Topilmadi</li>';
  }
  $('mapSearch').addEventListener('input', list);
  $('mapSearch').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Escape') toggle(false); });
  $('mapSearch').addEventListener('keyup', (e) => e.stopPropagation());
  for (const b of document.querySelectorAll('#mapTabs button')) b.onclick = () => { tab = b.dataset.t; document.querySelectorAll('#mapTabs button').forEach((x) => x.classList.toggle('on', x === b)); list(); };

  $('mapGo').onclick = () => {
    if (!pick || !carRef) return;
    dest = { ...pick };
    const p = route(G, carRef, dest, carRef.heading);
    if (!p) { $('mapPickInfo').textContent = "Bu joyga yo'l topilmadi"; return; }
    setPath(p);
    toggle(false);
  };
  $('mapClear').onclick = () => { dest = null; setPath(null); drawBig(); };
  $('navClose').onclick = () => { dest = null; setPath(null); };
  $('mapClose').onclick = () => toggle(false);

  function toggle(v = !open) {
    open = v;
    $('mapUi').hidden = !open;
    if (open) {
      resize();
      if (carRef) { view.x = carRef.x; view.z = carRef.z; }
      list();
      $('mapGo').disabled = !pick;
      drawBig();
    } else document.activeElement?.blur?.();
    onToggle?.(open);
  }
  addEventListener('resize', () => { if (open) { resize(); drawBig(); } });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat) toggle();
    else if (open && e.code === 'Escape') { e.stopImmediatePropagation(); toggle(false); }
  }, true);
  $('minimap').addEventListener('click', () => toggle(true));

  let ribT = 0;
  return {
    get open() { return open; },
    set onToggle(f) { onToggle = f; },
    toggle,
    update(dt, car) {
      carRef = car;
      ribbonMat.uniforms.t.value += dt;
      if (!path) return;
      const pr = project(car.x, car.z);
      if (pr.s > prog || pr.d < 15) prog = pr.s;
      rerouteT += dt;
      if (pr.d > 28 && rerouteT > 1.5) {
        rerouteT = 0;
        const p = route(G, car, dest, car.heading);
        if (p) setPath(p);
      }
      const remain = cum.at(-1) - prog;
      if (remain < 14 && Math.hypot(car.x - dest.x, car.z - dest.z) < 40) {
        arrivedT += dt;
        $('navDist').textContent = 'Yetib keldingiz!';
        $('navArrow').textContent = ARROW.finish;
        $('navText').textContent = dest.name;
        $('navInfo').textContent = '';
        if (arrivedT > 4) { arrivedT = 0; dest = null; setPath(null); }
        return;
      }
      ribT += dt;
      if (ribT > 0.2) { ribT = 0; buildRibbon(car); }
      const m = nextManeuver();
      const near = m.dist < 250 || m.dir === 'finish';
      $('navArrow').textContent = near ? ARROW[m.dir] : ARROW.straight;
      $('navDist').textContent = fmtD(near ? m.dist : m.dist);
      $('navText').textContent = near ? TEXT[m.dir] + (m.street ? ' · ' + m.street : '') : "To'g'riga";
      const eta = Math.max(1, Math.round(remain / 9 / 60));
      $('navInfo').textContent = `${fmtD(remain)} · ${eta} daq · ${dest.name}`;
    },
    // mini-xaritada (dunyo koordinatalarida chizilgan kontekstga) yo'lni chizish
    drawWorld(gc, scale) {
      if (!path) return;
      gc.beginPath();
      let started = false;
      for (let i = 0; i < path.length; i++) {
        if (cum[i] < prog - 5 && i < path.length - 1 && cum[i + 1] < prog) continue;
        const p = started ? [path[i].x, path[i].z] : pointAt(prog);
        if (!started) { gc.moveTo(p[0], p[1]); started = true; if (cum[i] > prog) gc.lineTo(path[i].x, path[i].z); }
        else gc.lineTo(p[0], p[1]);
      }
      gc.lineWidth = 7 / scale; gc.strokeStyle = '#2f8cff'; gc.lineCap = gc.lineJoin = 'round'; gc.stroke();
      if (dest) { gc.beginPath(); gc.arc(dest.x, dest.z, 7 / scale, 0, 7); gc.fillStyle = '#fff'; gc.fill(); gc.lineWidth = 3 / scale; gc.strokeStyle = '#2f8cff'; gc.stroke(); }
    },
  };
}
