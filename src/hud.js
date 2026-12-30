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

  // ---------- Spidometr ----------
  const sp = $('speedo'), sctx = sp.getContext('2d');
  const R = sp.width / 2;
  function drawSpeedo(kmh, rpm, gear) {
    const g = sctx;
    g.clearRect(0, 0, sp.width, sp.height);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, cx = R, cy = R;
    // fon
    g.beginPath(); g.arc(cx, cy, R - 4, 0, Math.PI * 2); g.fillStyle = 'rgba(10,14,20,0.72)'; g.fill();
    // oborot yoyi (tashqi)
    g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, R - 14, a0, a1); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.stroke();
    const rp = Math.min(1, rpm / 7000);
    g.beginPath(); g.arc(cx, cy, R - 14, a0, a0 + (a1 - a0) * rp);
    g.strokeStyle = rp > 0.85 ? '#ff4d4d' : rp > 0.7 ? '#ffc23d' : '#3ddc84'; g.stroke();
    // tezlik shkalasi
    g.lineCap = 'butt';
    for (let v = 0; v <= MAX_KMH; v += 10) {
      const a = a0 + (a1 - a0) * (v / MAX_KMH), big = v % 20 === 0;
      const r1 = R - 26, r2 = r1 - (big ? 10 : 5);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      g.lineWidth = big ? 2 : 1; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.stroke();
      if (big && v % 40 === 0) {
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = '600 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(v, cx + Math.cos(a) * (r2 - 12), cy + Math.sin(a) * (r2 - 12));
      }
    }
    // strelka
    const a = a0 + (a1 - a0) * Math.min(1, kmh / MAX_KMH);
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 30), cy + Math.sin(a) * (R - 30));
    g.lineWidth = 3; g.strokeStyle = '#ff5a3c'; g.stroke();
    g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fillStyle = '#ff5a3c'; g.fill();
    // raqamlar
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 38px system-ui'; g.fillText(Math.round(kmh), cx, cy + 34);
    g.font = '600 11px system-ui'; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText('km/soat', cx, cy + 58);
    g.font = '800 18px system-ui'; g.fillStyle = gear === 'R' ? '#ff5a3c' : '#3ddc84'; g.fillText(gear, cx, cy - 30);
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
        g.beginPath();
        r.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
        g.lineWidth = r.w + (pass ? 0 : 4);
        g.strokeStyle = pass ? (r.major ? '#e8e2c8' : '#a9b0ad') : 'rgba(0,0,0,0.35)';
        g.stroke();
      }
    }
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
  addEventListener('blur', () => setPaused(true));

  let mmTimer = 0;
  return {
    get paused() { return paused; },
    update(car, dt) {
      const kmh = Math.abs(car.speed) * 3.6;
      const { g, rpm } = gearOf(kmh, car.speed);
      drawSpeedo(kmh, rpm, g);
      mmTimer += dt;
      if (mmTimer > 1 / 30) { mmTimer = 0; drawMinimap(car); }
      $('dist').textContent = (car.odometer / 1000).toFixed(2).replace('.', ',') + ' km';
      $('pauseDist').textContent = (car.odometer / 1000).toFixed(2).replace('.', ',') + ' km';
    },
  };
}
