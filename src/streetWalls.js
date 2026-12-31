import * as THREE from 'three';

// Mahalla ko'chalari bo'yidagi hovli devorlari va darvozalar (Toshkent Drive'dagidek uzluksiz ko'cha "yuzi").
// Devor trotuar va daraxtlar qatoridan keyin (yo'l chetidan 6 m) turadi va faqat orqasida uy bor joyda quriladi.
const TYPES = new Set(['residential', 'unclassified', 'living_street', 'tertiary']);
const OFF = 6.0, H = 2.4, T = 0.28;
const WALL_COL = [0xf3e6cc, 0xece0c8, 0xf7f2e8, 0xe4d3b3, 0xd9d4ca, 0xefdcb8];
const GATE_COL = [0x3f7a55, 0x355e8c, 0x7a4a2a, 0x8a8f94, 0x7a2f2f, 0x2f6f73, 0x5b5f63];

function inPoly(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}

export function buildStreetWalls(roadLines, collide, onRoad, greenPolys) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const greens = greenPolys.map((p) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { p, x0, x1, z0, z1 };
  });
  const inGreen = (x, z) => greens.some((g) => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && inPoly(x, z, g.p));

  const wallPos = [], wallUv = [], wallCol = [];
  const gatePos = [], gateUv = [], gateCol = [];
  const colliders = [];

  // devor bo'lagi (a → b), rang c
  function wallSeg(a, b, c, h = H) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    if (l < 0.05) return;
    const nx = (-dz / l) * T / 2, nz = (dx / l) * T / 2;
    const u0 = a[2] / 3, u1 = (a[2] + l) / 3, v = h / 3.2;
    const quad = (p0, p1, p2, p3, uv) => {
      wallPos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      wallUv.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]);
      for (let k = 0; k < 6; k++) wallCol.push(c.r, c.g, c.b);
    };
    const A1 = [a[0] + nx, 0, a[1] + nz], B1 = [b[0] + nx, 0, b[1] + nz], A2 = [a[0] - nx, 0, a[1] - nz], B2 = [b[0] - nx, 0, b[1] - nz];
    const up = (p, y) => [p[0], y, p[2]];
    quad(A1, B1, up(B1, h), up(A1, h), [[u0, 0], [u1, 0], [u1, v], [u0, v]]);
    quad(B2, A2, up(A2, h), up(B2, h), [[u1, 0], [u0, 0], [u0, v], [u1, v]]);
    // tepadagi qopqoq (biroz kengroq, to'q)
    const k = 1.5, cx = nx * k, cz = nz * k;
    const T1 = [a[0] + cx, h + 0.08, a[1] + cz], T2 = [b[0] + cx, h + 0.08, b[1] + cz], T3 = [b[0] - cx, h + 0.08, b[1] - cz], T4 = [a[0] - cx, h + 0.08, a[1] - cz];
    const dark = c.clone().multiplyScalar(0.7);
    wallPos.push(...T1, ...T2, ...T3, ...T1, ...T3, ...T4);
    wallUv.push(u0, 0.9, u1, 0.9, u1, 0.95, u0, 0.9, u1, 0.95, u0, 0.95);
    for (let q = 0; q < 6; q++) wallCol.push(dark.r, dark.g, dark.b);
    // qopqoq yon qirralari
    quad(A1, B1, up(B1, h + 0.08), up(A1, h + 0.08), [[u0, v], [u1, v], [u1, v], [u0, v]]);
  }

  // ustun (darvoza yonida): kvadrat kesimli
  function pillar(p, dir, c) {
    const s = 0.24, h = H + 0.35;
    const [ux, uz] = dir, vx = -uz, vz = ux;
    const P = (a, b) => [p[0] + ux * a + vx * b, p[1] + uz * a + vz * b, 0];
    const cs = [P(-s, -s), P(s, -s), P(s, s), P(-s, s)];
    for (let i = 0; i < 4; i++) {
      const a = cs[i], b = cs[(i + 1) % 4];
      wallSeg([a[0], a[1], 0], [b[0], b[1], 0], c, h);
    }
  }

  // darvoza: metall list (gate tekstura), ikki tomonlama
  function gate(a, b, c) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    const h = l > 2 ? H - 0.1 : H - 0.2;
    for (const side of [1, -1]) {
      const p0 = side > 0 ? a : b, p1 = side > 0 ? b : a;
      const ox = (-dz / l) * 0.04 * side, oz = (dx / l) * 0.04 * side;
      const v = [[p0[0] + ox, 0.05, p0[1] + oz], [p1[0] + ox, 0.05, p1[1] + oz], [p1[0] + ox, h, p1[1] + oz], [p0[0] + ox, h, p0[1] + oz]];
      const uvx = l > 2 ? 1 : 0.5; // kalitka — tekstura yarmi
      gatePos.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]);
      gateUv.push(0, 0, uvx, 0, uvx, 1, 0, 0, uvx, 1, 0, 1);
      for (let k = 0; k < 6; k++) gateCol.push(c.r, c.g, c.b);
    }
  }

  function strip(pts) {
    // to'qnashuv uchun yupqa ko'pburchak
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      L.push([pts[i][0] - (dz / l) * 0.35, pts[i][1] + (dx / l) * 0.35]);
      R.push([pts[i][0] + (dz / l) * 0.35, pts[i][1] - (dx / l) * 0.35]);
    }
    const poly = [...L, ...R.reverse()];
    poly.push(poly[0]);
    colliders.push(poly);
  }

  let total = 0, gates = 0;
  for (const r of roadLines) {
    if (!TYPES.has(r.type)) continue;
    const off = r.w / 2 + OFF;
    for (const side of [-1, 1]) {
      // 1 m qadam bilan namunalar
      const S = [];
      let carry = 0;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1];
        const l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 0.01) continue;
        const dx = (x1 - x0) / l, dz = (z1 - z0) / l, nx = -dz * side, nz = dx * side;
        for (let s = carry; s < l; s += 1) {
          const x = x0 + dx * s + nx * off, z = z0 + dz * s + nz * off;
          const free = !onRoad(x, z, 3.6, r) && !collide(x, z) && !inGreen(x, z);
          let behind = false;
          for (const k of [2.5, 5, 9, 14, 20]) if (collide(x + nx * k, z + nz * k)) { behind = true; break; }
          S.push({ x, z, free, behind, dir: [dx, dz] });
        }
        carry = (Math.ceil((l - carry) / 1) * 1 + carry) - l;
      }
      // orqasida uy yo'q qisqa bo'shliqlarni (≤10 m) to'ldiramiz — qo'shni hovlilar devori uzilmasin
      let lastB = -999;
      for (let i = 0; i < S.length; i++) {
        if (S[i].behind) {
          if (i - lastB <= 10) for (let j = lastB + 1; j < i; j++) S[j].behind = true;
          lastB = i;
        }
      }
      // ketma-ket yaroqli namunalar → devor yugurishlari
      let run = [];
      const flush = () => {
        if (run.length >= 6) emitRun(run);
        run = [];
      };
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        const ok = s.free && s.behind;
        if (ok && run.length && Math.hypot(s.x - run.at(-1).x, s.z - run.at(-1).z) > 2) flush();
        if (ok) run.push(s); else flush();
      }
      flush();
    }
  }

  function emitRun(run) {
    const wc = new THREE.Color(WALL_COL[Math.floor(rnd() * WALL_COL.length)]);
    let lastGate = rnd() * 8; // birinchi darvoza qayerda
    let plot = 14 + rnd() * 10;
    let piece = [];
    let u = 0;
    const pts = run.map((s, i) => {
      if (i) u += Math.hypot(s.x - run[i - 1].x, s.z - run[i - 1].z);
      return [s.x, s.z, u];
    });
    strip(pts);
    total += u;
    let i = 0;
    while (i < pts.length - 1) {
      const remain = u - pts[i][2];
      if (pts[i][2] - lastGate >= plot && remain > 5) {
        // darvoza: 3 m (mashina uchun) yoki 1,2 m (kalitka)
        const gw = rnd() < 0.7 ? 3 : 1.2;
        let j = i;
        while (j < pts.length - 1 && pts[j][2] - pts[i][2] < gw) j++;
        if (piece.length) { piece.push(pts[i]); emitWall(piece, wc); piece = []; }
        const dir = run[i].dir;
        pillar(pts[i], dir, wc); pillar(pts[j], dir, wc);
        gate(pts[i], pts[j], new THREE.Color(GATE_COL[Math.floor(rnd() * GATE_COL.length)]));
        gates++;
        lastGate = pts[j][2];
        plot = 14 + rnd() * 10;
        // har bir yangi hovli — biroz boshqa rangli devor
        if (rnd() < 0.5) wc.set(WALL_COL[Math.floor(rnd() * WALL_COL.length)]);
        i = j;
        piece = [pts[i]];
        continue;
      }
      piece.push(pts[i]);
      i++;
    }
    piece.push(pts[pts.length - 1]);
    emitWall(piece, wc);
  }

  function emitWall(piece, c) {
    // to'g'ri chiziqli joylarda namunalarni siyraklashtiramiz (uchburchak tejash)
    const keep = [piece[0]];
    for (let i = 1; i < piece.length - 1; i++) {
      const a = keep.at(-1), b = piece[i], n = piece[i + 1];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(n[1] - b[1], n[0] - b[0]);
      let d = Math.abs(a1 - a2); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 0.03 || b[2] - a[2] > 12) keep.push(b);
    }
    keep.push(piece.at(-1));
    for (let i = 0; i < keep.length - 1; i++) wallSeg(keep[i], keep[i + 1], c);
  }

  const mk = (pos, uv, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  console.log(`Hovli devorlari: ${(total / 1000).toFixed(1)} km, darvozalar: ${gates}`);
  return { walls: mk(wallPos, wallUv, wallCol), gates: mk(gatePos, gateUv, gateCol), colliders };
}
