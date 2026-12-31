import * as THREE from 'three';

// Kuzov ezilishi (BeamNG/Toshkent Drive'dagidek, lekin soddaroq): zarba tushgan joy atrofidagi uchlar ichkariga
// suriladi. Chuqurlik zarba kuchiga bog'liq va to'planib boradi; "g'ijim" ko'rinishi uchun shovqin qo'shiladi.
// Faqat zarba paytida hisoblanadi (har kadrda emas). Ta'mirda asl holatga qaytadi.
// G'ildiraklar, raqam va chiroq nurlari ezilmaydi.
const MAX_OFF = 0.45; // bitta uchning eng katta siljishi (m)

// Oddiy 3D qiymat shovqini (g'ijim, to'lqinli ezilish uchun)
function hash(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++)
    r += hash(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  return r;
}

export function createDeformer(root) {
  const skip = new Set();
  for (const wh of root.userData.wheels || []) wh.pivot.traverse((o) => skip.add(o));
  const parts = [];
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || skip.has(o) || (o.userData.isGlow && !o.userData.plate) || o.isInstancedMesh || !o.geometry.attributes.position) return;
    if (o.material?.transparent && o.material.opacity < 0.05) return; // ko'rinmas to'qnashuv qobig'i
    const M = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
    parts.push({ o, M, Minv: M.clone().invert(), orig: null, off: null });
    box.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(M));
  });
  const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());

  const v = new THREE.Vector3(), p = new THREE.Vector3();
  // zarba: lx, lz — mashina markazidan zarba tomonga birlik yo'nalish (mahalliy: -z old, +x o'ng); kuch — m/s
  function hit(lx, lz, strength) {
    const depth = Math.min(0.34, Math.max(0, strength - 4) * 0.02);
    if (depth <= 0.005) return;
    const len = Math.hypot(lx, lz) || 1;
    lx /= len; lz /= len;
    // zarba nuqtasi: markazdan shu yo'nalishda kuzov chetigacha, bamper balandligida
    const tx = Math.abs(lx) > 1e-3 ? size.x / 2 / Math.abs(lx) : Infinity;
    const tz = Math.abs(lz) > 1e-3 ? size.z / 2 / Math.abs(lz) : Infinity;
    const t = Math.min(tx, tz);
    const P = new THREE.Vector3(center.x + lx * t, box.min.y + size.y * 0.4, center.z + lz * t);
    const R = 0.55 + Math.min(0.6, strength * 0.03); // ta'sir radiusi
    const seed = Math.random() * 100;
    for (const part of parts) {
      const geo = part.o.geometry;
      if (!part.orig) {
        // birinchi zarbada geometriya nusxalanadi (keshdagi model boshqa mashinalar bilan umumiy bo'lishi mumkin)
        part.o.geometry = geo.clone();
        const pos = part.o.geometry.attributes.position;
        part.orig = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { part.orig[i * 3] = pos.getX(i); part.orig[i * 3 + 1] = pos.getY(i); part.orig[i * 3 + 2] = pos.getZ(i); }
        part.off = new Float32Array(pos.count * 3);
        const nrm = part.o.geometry.attributes.normal;
        if (nrm) part.origN = nrm.array.slice();
      }
      const pos = part.o.geometry.attributes.position;
      let touched = false;
      for (let i = 0; i < pos.count; i++) {
        v.set(part.orig[i * 3], part.orig[i * 3 + 1], part.orig[i * 3 + 2]).applyMatrix4(part.M);
        const ox = part.off[i * 3], oy = part.off[i * 3 + 1], oz = part.off[i * 3 + 2];
        const px = v.x + ox, py = v.y + oy, pz = v.z + oz;
        const dx = px - P.x, dy = (py - P.y) * 1.3, dz = pz - P.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= R) continue;
        const f = (1 - d / R) ** 2;
        const n = noise(px * 7 + seed, py * 7, pz * 7);
        const k = depth * f * (0.55 + 0.9 * n);
        // ichkariga (zarbaga teskari) va biroz pastga/yon tomonga g'ijimlanadi
        let nx = ox - lx * k, ny = oy - k * 0.25 * (n - 0.4), nz = oz - lz * k;
        nx += (n - 0.5) * k * 0.4 * Math.abs(lz); nz += (n - 0.5) * k * 0.4 * Math.abs(lx);
        const l = Math.hypot(nx, ny, nz);
        if (l > MAX_OFF) { nx *= MAX_OFF / l; ny *= MAX_OFF / l; nz *= MAX_OFF / l; }
        part.off[i * 3] = nx; part.off[i * 3 + 1] = ny; part.off[i * 3 + 2] = nz;
        p.set(v.x + nx, v.y + ny, v.z + nz).applyMatrix4(part.Minv);
        pos.setXYZ(i, p.x, p.y, p.z);
        touched = true;
      }
      if (touched) {
        pos.needsUpdate = true;
        // normalni qayta hisoblash — botiqlar yorug'likda ko'rinsin
        if (part.o.geometry.index) part.o.geometry.computeVertexNormals();
        part.o.geometry.computeBoundingSphere();
      }
    }
  }

  function repair() {
    for (const part of parts) {
      if (!part.orig) continue;
      const pos = part.o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setXYZ(i, part.orig[i * 3], part.orig[i * 3 + 1], part.orig[i * 3 + 2]);
      part.off.fill(0);
      pos.needsUpdate = true;
      const nrm = part.o.geometry.attributes.normal;
      if (nrm && part.origN) { nrm.array.set(part.origN); nrm.needsUpdate = true; }
    }
  }
  return { hit, repair };
}
