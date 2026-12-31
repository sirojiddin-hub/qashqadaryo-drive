// Ekrandagi ma'lumotlar: spidometr (tezlik, uzatma, oborot), mini-xarita, pauza menyusi.

const GEARS = [0, 18, 35, 55, 80, 110, 150]; // km/soat — har uzatmaning yuqori chegarasi
const MAX_KMH = 200;

function gearOf(kmh, speed) {
  if (speed < -0.3) return { g: 'R', rpm: 1200 + Math.min(1, -kmh / 30) * 3000 };
  if (kmh < 1) return { g: 'N', rpm: 850 };
  let i = 1;
  while (i < GEARS.length - 1 && kmh > GEARS[i]) i++;
  const lo = GEARS[i - 1], hi = GEARS[i];
  return { g: String(i), rpm: 1100 + ((kmh - lo) / (hi - lo)) * 5300 };
}

export function createHud(roadLines, onRestart) {
  const $ = (id) => document.getElementById(id);

  // ---------- Asboblar paneli: chapda taxometr (oborot + uzatma), o'ngda spidometr, pastda tezlik cheklovi belgisi ----------
  const sp = $('speedo'), sctx = sp.getContext('2d');
  const DPR = Math.min(2, devicePixelRatio || 1);
  const CW = 470, CH = 280;
  sp.width = CW * DPR; sp.height = CH * DPR; sp.style.width = CW + 'px'; sp.style.height = CH + 'px';
  const FONT = '"Oswald","Bahnschrift","Arial Narrow","Roboto Condensed",system-ui,sans-serif';
  const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25; // 270° shkala

  function face(g, cx, cy, r) {
    // tashqi metall gardish
    const bz = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    bz.addColorStop(0, '#d9dee3'); bz.addColorStop(0.35, '#7d858d'); bz.addColorStop(0.6, '#3a4046'); bz.addColorStop(1, '#a9b0b6');
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = bz; g.fill();
    // ichki qorong'i yuz
    const fc = g.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r * 0.95);
    fc.addColorStop(0, '#3a4148'); fc.addColorStop(0.7, '#1c2126'); fc.addColorStop(1, '#0d1013');
    g.beginPath(); g.arc(cx, cy, r - 5, 0, Math.PI * 2); g.fillStyle = fc; g.fill();
    // ingichka firuza halqa
    g.beginPath(); g.arc(cx, cy, r - 7, 0, Math.PI * 2); g.strokeStyle = 'rgba(80,200,200,0.35)'; g.lineWidth = 1.5; g.stroke();
    // o'rtadagi doira
    g.beginPath(); g.arc(cx, cy, r * 0.42, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1.5; g.stroke();
  }

  function ticks(g, cx, cy, r, max, major, minor, labelEvery, red, fmt) {
    const ang = (v) => A0 + (A1 - A0) * (v / max);
    if (red != null) {
      g.beginPath(); g.arc(cx, cy, r - 13, ang(red), ang(max)); g.strokeStyle = '#e8432f'; g.lineWidth = 6; g.stroke();
    }
    for (let v = 0; v <= max + 1e-6; v += minor) {
      const a = ang(v), big = Math.abs(v / major - Math.round(v / major)) < 1e-6;
      const r1 = r - 10, r2 = r1 - (big ? 13 : 6);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      g.lineWidth = big ? 2.5 : 1.2; g.strokeStyle = red != null && v >= red ? '#ff6a55' : 'rgba(255,255,255,0.9)'; g.stroke();
      if (big && Math.abs(v / labelEvery - Math.round(v / labelEvery)) < 1e-6) {
        g.fillStyle = red != null && v >= red ? '#ff6a55' : '#f4f4f4';
        g.font = `500 ${Math.round(r * 0.13)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(fmt ? fmt(v) : v, cx + Math.cos(a) * (r2 - r * 0.12), cy + Math.sin(a) * (r2 - r * 0.12));
      }
    }
    return ang;
  }

  // Strelka o'rtadagi doiradan boshlanadi — markazdagi raqamni to'smaydi
  function needle(g, cx, cy, a, len, r0) {
    g.save();
    g.translate(cx, cy); g.rotate(a);
    g.shadowColor = 'rgba(255,60,30,0.8)'; g.shadowBlur = 8;
    g.beginPath(); g.moveTo(r0, -3.5); g.lineTo(len, -1); g.lineTo(len, 1); g.lineTo(r0, 3.5); g.closePath();
    g.fillStyle = '#ff4b2b'; g.fill();
    g.shadowBlur = 0;
    g.fillRect(r0, -6, 4, 12); // strelka ildizidagi to'siq
    g.restore();
  }

  let shownKmh = 0, shownRpm = 800;
  function drawCluster(kmh, rpm, gear, limit, dt) {
    shownKmh += (kmh - shownKmh) * Math.min(1, dt * 10);
    shownRpm += (rpm - shownRpm) * Math.min(1, dt * 8);
    const g = sctx;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, CW, CH);

    // --- taxometr (chap, kichikroq, orqada)
    const tx = 128, ty = 160, tr = 102;
    face(g, tx, ty, tr);
    // past oborot zonasi — firuza yoy
    g.beginPath(); g.arc(tx, ty, tr - 13, A0, A0 + (A1 - A0) * (1.1 / 7)); g.strokeStyle = '#2fb5a8'; g.lineWidth = 6; g.stroke();
    const ta = ticks(g, tx, ty, tr, 7, 1, 0.5, 1, 6);
    g.fillStyle = gear === 'R' ? '#ff6a55' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(tr * 0.48)}px ${FONT}`; g.fillText(gear, tx, ty - 2);
    g.font = `400 ${Math.round(tr * 0.11)}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText('x1000 ayl/daq', tx, ty + tr * 0.38);
    needle(g, tx, ty, ta(Math.min(7.3, shownRpm / 1000)), tr - 20, tr * 0.44);

    // --- spidometr (o'ng, katta, oldinda)
    const cx = 330, cy = 140, r = 132;
    // orqadagi soya — taxometrdan ajratib turadi
    g.beginPath(); g.arc(cx, cy, r + 3, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fill();
    face(g, cx, cy, r);
    const sa = ticks(g, cx, cy, r, 200, 20, 10, 20);
    // tezlik cheklovi belgisi shkalada (qizil uchburchak)
    if (limit) {
      const a = sa(limit), rr = r - 6;
      g.save(); g.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.rotate(a + Math.PI / 2);
      g.beginPath(); g.moveTo(0, 9); g.lineTo(-7, -3); g.lineTo(7, -3); g.closePath(); g.fillStyle = '#ff3b24'; g.fill();
      g.restore();
    }
    const over = limit && shownKmh > limit + 3;
    g.fillStyle = over ? '#ff6a55' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(r * 0.42)}px ${FONT}`; g.fillText(Math.round(shownKmh), cx, cy - 4);
    g.font = `400 ${Math.round(r * 0.11)}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('km/soat', cx, cy + r * 0.3);
    needle(g, cx, cy, sa(Math.min(205, shownKmh)), r - 22, r * 0.44);

    // --- tezlik cheklovi yo'l belgisi
    if (limit) {
      const lx = 38, ly = CH - 40, lr = 30;
      g.beginPath(); g.arc(lx, ly, lr, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      g.lineWidth = 7; g.strokeStyle = over ? '#ff1e00' : '#d8281c'; g.stroke();
      g.fillStyle = '#111'; g.font = `700 ${limit >= 100 ? 21 : 25}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(limit, lx, ly + 1);
    }
  }

  // Mashinaga eng yaqin yo'lning tezlik cheklovi (sekundiga 3 marta qidiriladi)
  let limit = 0, limTimer = 1;
  function findLimit(car) {
    let best = 15 * 15, lim = 0;
    for (const r of roadLines) {
      if (car.x < r.bbox[0] - 30 || car.x > r.bbox[2] + 30 || car.z < r.bbox[1] - 30 || car.z > r.bbox[3] + 30) continue;
      const p = r.pts;
      for (let i = 0; i < p.length - 1; i++) {
        const [ax, az] = p[i], [bx, bz] = p[i + 1];
        const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((car.x - ax) * dx + (car.z - az) * dz) / L));
        const ex = ax + dx * t - car.x, ez = az + dz * t - car.z, d = ex * ex + ez * ez - (r.w / 2) ** 2;
        if (d < best) { best = d; lim = r.limit; }
      }
    }
    return lim;
  }

  // ---------- Mini-xarita (mashina doim markazda, yo'nalish tepaga) ----------
  const mm = $('minimap'), mctx = mm.getContext('2d');
  const SCALE = 0.55; // px / m  →  radius ~180 m
  function drawMinimap(car) {
    const g = mctx, W = mm.width, H = mm.height;
    g.save();
    g.clearRect(0, 0, W, H);
    g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(28,36,30,0.85)'; g.fillRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    g.rotate(car.heading);
    g.scale(SCALE, SCALE);
    g.translate(-car.x, -car.z);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const pass of [0, 1]) {
      for (const r of roadLines) {
        // faqat mini-xarita doirasidagi yo'llar (shahar katta — hammasini chizish qimmat)
        if (car.x < r.bbox[0] - 260 || car.x > r.bbox[2] + 260 || car.z < r.bbox[1] - 260 || car.z > r.bbox[3] + 260) continue;
        g.beginPath();
        r.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
        g.lineWidth = r.w + (pass ? 0 : 4);
        g.strokeStyle = pass ? (r.major ? '#e8e2c8' : '#a9b0ad') : 'rgba(0,0,0,0.35)';
        g.stroke();
      }
    }
    nav?.drawWorld(g, SCALE);
    g.restore();
    // mashina belgisi
    g.save();
    g.translate(W / 2, H / 2);
    g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath();
    g.fillStyle = '#3ddc84'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.fill(); g.stroke();
    g.restore();
    // shimol belgisi (doira chetida)
    const na = car.heading - Math.PI / 2, nr = W / 2 - 12;
    g.fillStyle = '#ff5a3c'; g.font = '800 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', W / 2 + Math.cos(na) * nr, H / 2 + Math.sin(na) * nr);
    g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.stroke();
  }

  // ---------- Pauza ----------
  let paused = false;
  const setPaused = (v) => {
    paused = v;
    $('pause').hidden = !v;
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused);
  });
  $('pauseBtn').onclick = () => setPaused(true);
  $('resumeBtn').onclick = () => setPaused(false);
  $('restartBtn').onclick = () => { onRestart(); setPaused(false); };
  $('pauseCredits').onclick = () => ($('credits').hidden = false);
  // Oyna fokusni yo'qotsa — avtomatik pauza
  addEventListener('blur', () => { if ($('mapUi').hidden) setPaused(true); });

  let mmTimer = 0, nav = null, carRef = null;
  // Shikast ko'rsatkichi: bosilsa yoki R — ta'mirlanadi
  const dmg = $('damage');
  const repair = () => { if (carRef) { carRef.damage = 0; carRef.onRepair?.(); } dmg.hidden = true; };
  dmg.onclick = repair;
  addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat && !paused) repair(); });
  return {
    showDamage(v) { dmg.hidden = v < 1; dmg.querySelector('b').textContent = Math.round(v) + '%'; },
    set nav(n) { nav = n; },
    get paused() { return paused; },
    update(car, dt) {
      carRef = car;
      const kmh = Math.abs(car.speed) * 3.6;
      const { g, rpm } = car.gearLabel ? { g: car.gearLabel, rpm: car.rpm } : gearOf(kmh, car.speed);
      limTimer += dt;
      if (limTimer > 0.33) { limTimer = 0; limit = findLimit(car) || limit; }
      drawCluster(kmh, rpm, g, limit, dt);
      mmTimer += dt;
      if (mmTimer > 1 / 30) { mmTimer = 0; drawMinimap(car); }
      $('dist').textContent = (car.odometer / 1000).toFixed(2).replace('.', ',') + ' km';
      $('pauseDist').textContent = (car.odometer / 1000).toFixed(2).replace('.', ',') + ' km';
    },
  };
}
