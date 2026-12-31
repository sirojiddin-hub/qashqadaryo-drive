// Mashina ovozlari (Web Audio).
//  engine-loop.ogg — "Sedan engine loop", Dmitry_mansurev64, CC0 (freesound.org/s/748027)
//  engine-idle.ogg — "Engine idle (cut)", fnakez, CC0 (freesound.org/s/843123)
//  engine-load.wav — "Car Engine Loop", qubodup, CC BY 4.0 (freesound.org/s/147242)
// Shina chiyillashi va urilish ovozi shu yerda shovqindan sintez qilinadi.
const BASE = import.meta.env.BASE_URL + 'sounds/';
// Uzatmalar: har birining yuqori chegarasi (km/soat)
const GEARS = [22, 45, 75, 110, 170];

export function createSound() {
  const ctx = new AudioContext();
  const master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
  const resume = () => ctx.state !== 'running' && ctx.resume();
  addEventListener('keydown', resume); addEventListener('pointerdown', resume);

  const layer = (vol) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(master); return { g, vol, src: null }; };
  const idle = layer(0.55), cruise = layer(0.5), load = layer(0.35);
  const start = async (L, file) => {
    const buf = await ctx.decodeAudioData(await (await fetch(BASE + file)).arrayBuffer());
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(L.g); s.start(); L.src = s;
  };
  Promise.all([start(idle, 'engine-idle.ogg'), start(cruise, 'engine-loop.ogg'), start(load, 'engine-load.wav')])
    .catch((e) => console.warn('Ovoz yuklanmadi', e));

  // Oq shovqin bufferi (chiyillash va urilish uchun)
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = nb; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 9;
  const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 2900; bp2.Q.value = 12;
  const screech = ctx.createGain(); screech.gain.value = 0;
  noise.connect(bp).connect(screech); noise.connect(bp2).connect(screech); screech.connect(master); noise.start();

  let gear = 0, rpm = 0.2, muted = false, lastHit = 0;
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) { muted = !muted; master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05); } });

  function crash(power) {
    const t = ctx.currentTime;
    if (t - lastHit < 0.6 || power < 5) return; lastHit = t;
    const s = ctx.createBufferSource(); s.buffer = nb;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1.2, 0.2 + power * 0.05), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    s.connect(lp).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + 0.55);
  }

  return {
    crash,
    update(dt, car, input) {
      if (ctx.state !== 'running') return;
      const kmh = Math.abs(car.speed) * 3.6;
      // Uzatma tanlash (gisterezis bilan, toki chegarada sakrab turmasin)
      while (gear < GEARS.length - 1 && kmh > GEARS[gear] + 2) gear++;
      while (gear > 0 && kmh < GEARS[gear - 1] - 6) gear--;
      const lo = gear ? GEARS[gear - 1] - 6 : 0, hi = GEARS[gear];
      let target = 0.18 + 0.82 * Math.min(1, Math.max(0, (kmh - lo) / (hi - lo)));
      if (car.rpm) target = 0.18 + 0.82 * Math.min(1, Math.max(0, (car.rpm - 850) / 5500));
      else if (input.gas) target += 0.08;
      target += car.drift * 0.25; // driftda g'ildirak buksovka qiladi — oborot ko'tariladi
      rpm += (Math.min(1.15, target) - rpm) * Math.min(1, dt * 5);

      const t = ctx.currentTime, k = 0.06;
      const moving = Math.min(1, kmh / 12);
      idle.g.gain.setTargetAtTime(idle.vol * (1 - moving), t, k);
      cruise.g.gain.setTargetAtTime(cruise.vol * moving * (0.55 + rpm * 0.45), t, k);
      load.g.gain.setTargetAtTime(load.vol * moving * (input.gas ? 1 : 0.25) * rpm, t, k);
      if (idle.src) idle.src.playbackRate.setTargetAtTime(0.9 + (input.gas ? 0.25 : 0) * (1 - moving), t, k);
      if (cruise.src) cruise.src.playbackRate.setTargetAtTime(0.65 + rpm * 0.95, t, k);
      if (load.src) load.src.playbackRate.setTargetAtTime(0.6 + rpm * 0.9, t, k);

      const sk = Math.max(car.drift, car.burn ? 0.6 : 0) * Math.min(1, kmh / 30);
      screech.gain.setTargetAtTime(sk * 0.35, t, 0.05);
      bp.frequency.setTargetAtTime(1500 + sk * 900 + Math.sin(t * 23) * 120, t, 0.05);

      if (car.hit) { crash(car.hit); car.hit = 0; }
    },
  };
}
