import * as THREE from 'three';

// Mashina chiroqlari: faralar, gabarit/tormoz (orqa qizil), burilish (pavorot, sariq).
// Modellardagi chiroq qismlarining nomlari bir xil emas (ba'zilarida umuman yo'q), shuning uchun
// mashinaning haqiqiy o'lchamiga qarab burchaklarga yorug'lik nuqtalari (sprite) qo'yiladi.
// Nomi aniq stop-chiroq bo'lgan materiallar esa qo'shimcha ravishda o'zi ham qizil yonadi.

let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// Faqat bir tomonga qaragan yassi nur: oldingi chiroq orqadan (oyna orqali) ko'rinmasin
const plane = new THREE.PlaneGeometry(1, 1);
function sprite(color, size, facing) {
  const s = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: glow(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.FrontSide }));
  s.rotation.y = facing < 0 ? Math.PI : 0; // tekislik +Z ga qaraydi; old chiroqlar -Z ga
  s.scale.setScalar(size);
  s.userData.size = size;
  s.renderOrder = 5;
  return s;
}

// Har bir modelda chiroqlarning haqiqiy joyi (o'ng tomon, |x| oralig'i va balandlik, metrda).
// Orqa chiroqlar qizil piksellar bo'yicha avtomatik, qolganlari old/orqa ortografik suratdan o'lchab olingan.
// z (chuqurlik) o'yinda raycast bilan model yuzasidan olinadi.
const LAMPS = {
  cobalt: { f: [0.51, 0.79, 0.53, 0.79], r: [0.58, 0.75, 0.7, 0.97] },
  gentra: { f: [0.47, 0.8, 0.59, 0.76], r: [0.52, 0.72, 0.68, 0.94] },
  malibu2023: { f: [0.53, 0.92, 0.63, 0.76], r: [0.34, 0.77, 0.78, 0.92] },
  nexia2: { f: [0.4, 0.7, 0.55, 0.67], r: [0.42, 0.68, 0.66, 0.83] },
  damas: { f: [0.38, 0.64, 0.73, 0.85], r: [0.58, 0.67, 0.72, 0.94] },
  damas2: { f: [0.31, 0.66, 0.79, 0.92], r: [0.57, 0.64, 0.86, 1.05] },
  spark: { f: [0.44, 0.7, 0.77, 1.01], r: [0.48, 0.63, 0.75, 1.02] },
  matiz: { f: [0.4, 0.59, 0.62, 0.75], r: [0.43, 0.67, 0.73, 0.96] },
  malibu2016: { f: [0.58, 0.92, 0.64, 0.75], r: [0.52, 0.81, 0.81, 0.99] },
};

const BRAKE_MAT = /(rear_?light|rear_?lamp|brake_?light|redglass|arxa_stop|tail|stop)/i;

// carRoot — loadCar natijasi (old tomoni -Z). player=true bo'lsa haqiqiy yorituvchi faralar qo'shiladi.
export function addCarLights(carRoot, { player = false } = {}) {
  const rot = carRoot.rotation.y;
  carRoot.rotation.y = 0;
  carRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(carRoot);
  carRoot.rotation.y = rot;
  const inv = new THREE.Matrix4().copy(carRoot.matrixWorld).invert();
  box.applyMatrix4(inv);
  const size = box.getSize(new THREE.Vector3());
  const hw = size.x / 2 - 0.08; // ko'zgular kenglikka kirgan — chiroqlar biroz ichkarida
  const h = size.y, zr = box.max.z + 0.02;
  let zf = box.min.z - 0.02;
  // Chiroq joylari: jadvaldan (z — model yuzasiga raycast), bo'lmasa o'lchamdan taxminan
  const lamp = LAMPS[carRoot.userData.id];
  const rc = new THREE.Raycaster();
  const surfZ = (x, y, front, fallback) => {
    const o = new THREE.Vector3(x, y, front ? box.min.z - 2 : box.max.z + 2).applyMatrix4(carRoot.matrixWorld);
    const d = new THREE.Vector3(0, 0, front ? 1 : -1).transformDirection(carRoot.matrixWorld);
    rc.set(o, d);
    const hit = rc.intersectObject(carRoot, true).find((h) => h.object.isMesh && !h.object.userData.isGlow);
    return hit ? hit.point.applyMatrix4(inv).z + (front ? -0.03 : 0.03) : fallback;
  };
  const spot = (r, front) => {
    const [x0, x1, y0, y1] = r, w = x1 - x0, hh = y1 - y0;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { cx, cy, w, hh, x0, x1, z: surfZ(cx, cy, front, front ? zf : zr), size: Math.min(0.5, Math.max(0.16, Math.max(w, hh) * 1.3)) };
  };
  const F = lamp ? spot(lamp.f, true) : { cx: Math.min(hw - 0.22, 0.62), cy: box.min.y + h * 0.46, w: 0.3, hh: 0.15, x0: 0, x1: Math.min(hw - 0.07, 0.77), z: zf, size: 0.42 };
  const R = lamp ? spot(lamp.r, false) : { cx: Math.min(hw - 0.18, 0.66), cy: box.min.y + h * 0.56, w: 0.25, hh: 0.15, x0: Math.min(hw - 0.3, 0.54), x1: Math.min(hw - 0.06, 0.78), z: zr, size: 0.38 };
  // Pavorot — chiroqning tashqi chetida, orqaga yurish — ichki chetida
  const fTurnX = F.x1 - Math.min(0.06, F.w * 0.2), rTurnX = R.x1 - Math.min(0.06, R.w * 0.2), revX = R.x0 + Math.min(0.06, R.w * 0.2);

  const group = new THREE.Group();
  carRoot.add(group);
  const mk = (color, size, x, y, z) => { const s = sprite(color, size, z < 0 ? -1 : 1); s.userData.isGlow = true; s.position.set(x, y, z); group.add(s); return s; };
  const head = [mk(0xfff4dd, F.size * 1.2, -F.cx, F.cy, F.z), mk(0xfff4dd, F.size * 1.2, F.cx, F.cy, F.z)];
  const tail = [mk(0xff1a10, R.size, -R.cx, R.cy, R.z), mk(0xff1a10, R.size, R.cx, R.cy, R.z)];
  const ts = Math.min(0.32, R.size * 0.8);
  const turnL = [mk(0xffa010, ts, -fTurnX, F.cy, F.z - 0.005), mk(0xffa010, ts, -rTurnX, R.cy, R.z + 0.005)];
  const turnR = [mk(0xffa010, ts, fTurnX, F.cy, F.z - 0.005), mk(0xffa010, ts, rTurnX, R.cy, R.z + 0.005)];
  const reverse = [mk(0xffffff, ts * 0.8, -revX, R.cy, R.z + 0.006), mk(0xffffff, ts * 0.8, revX, R.cy, R.z + 0.006)];
  group.userData.debug = { F, R };
  const fx = F.cx, fy = F.cy;
  zf = F.z;

  // Stop-chiroq materiallari (nusxalanadi — trafikdagi boshqa mashinalarga ta'sir qilmasin)
  const brakeMats = [];
  carRoot.traverse((o) => {
    if (!o.isMesh) return;
    // Faqat mashinaning orqa chetidagi qismlar (o'rindiq kabi ichki qismlar bir xil materialda bo'lishi mumkin)
    const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).applyMatrix4(inv);
    if (c.z < zr - 0.7 || /banco|seat|interior|salon/i.test(o.name)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => {
      if (!BRAKE_MAT.test(m.name || '') && !BRAKE_MAT.test(o.name)) return m;
      const c = m.clone();
      c.emissive = new THREE.Color(0xff1008);
      c.emissiveIntensity = 0;
      brakeMats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });

  // O'yinchi mashinasi: yo'lni haqiqatan yorituvchi ikki fara (faqat kechasi yoqiladi)
  const beams = [];
  if (player) {
    for (const x of [-fx, fx]) {
      const L = new THREE.SpotLight(0xfff1d6, 0, 70, 0.42, 0.45, 1.4);
      L.position.set(x, fy, zf);
      L.target.position.set(x * 1.5, 0, zf - 22);
      group.add(L, L.target);
      beams.push(L);
    }
  }

  const show = (arr, k) => { for (const s of arr) { s.visible = k > 0.01; s.material.opacity = Math.min(1, k); s.scale.setScalar(s.userData.size * (0.6 + 0.4 * Math.min(1, k))); } };
  let t = 0;
  return {
    // st: { head, brake, reverse, left, right } — boolean; night — tun bo'lsa chiroqlar kuchliroq ko'rinadi
    update(dt, st, night) {
      t += dt;
      const blink = Math.sin(t * Math.PI * 3) > 0; // ~1.5 Hz
      show(head, st.head ? (night ? 1 : 0.55) : 0);
      // Gabarit: fara yoniq bo'lsa orqa qizil xira yonadi, tormozda kuchli
      show(tail, st.brake ? 1 : st.head ? 0.4 : 0);
      show(turnL, st.left && blink ? 1 : 0);
      show(turnR, st.right && blink ? 1 : 0);
      show(reverse, st.reverse ? 0.8 : 0);
      for (const m of brakeMats) m.emissiveIntensity = st.brake ? 2.2 : st.head ? 0.6 : 0;
      for (const b of beams) b.intensity = st.head && night ? 60 : 0;
    },
  };
}
