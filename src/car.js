import * as THREE from 'three';
import { ROAD_Y } from './city.js';

// Oddiy oq "Nexia uslubidagi" sedan — keyinchalik GLB model bilan almashtiriladi
export function createCarMesh(color = 0xf2f2f2) {
  const car = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.8, roughness: 0.1 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 4.3), body);
  base.position.y = 0.6;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 2.2), glass);
  cabin.position.set(0, 1.15, -0.2);
  car.add(base, cabin);

  const lights = new THREE.MeshBasicMaterial({ color: 0xffffcc });
  const rear = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  for (const s of [-0.6, 0.6]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), lights); f.position.set(s, 0.7, -2.16); car.add(f);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), rear); r.position.set(s, 0.7, 2.16); car.add(r);
  }

  car.userData.wheels = [];
  const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 16);
  wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.35], [0.8, 1.35]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.33, z);
    const w = new THREE.Mesh(wg, tire);
    w.castShadow = true;
    pivot.add(w);
    car.add(pivot);
    car.userData.wheels.push({ pivot, w, front: z < 0 });
  }
  car.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return car;
}

// Mashina fizikasi — "velosiped modeli" (old va orqa o'q), lekin haqiqiy kuchlar bilan:
//  • shina: sirpanish burchagi → yon kuch (soddalashtirilgan Pacejka "Magic Formula"), ishqalanish doirasi
//  • og'irlik ko'chishi: tormozda old o'qqa, gazda orqa o'qqa yuk o'tadi (tutilish shunga qarab o'zgaradi)
//  • dvigatel: Cobalt 1.5 (105 o.k., 134 N·m) moment egri chizig'i, 5 pog'onali avtomat, old g'ildirak yuritmasi
//  • qo'l tormozi orqa g'ildiraklarni qulflaydi → orqa qism sirpanadi (drift); gaz bilan drift ushlab turiladi
//  • past tezlikda kinematik modelga silliq o'tish (tebranish bo'lmasin), 120 Hz qadam
// Manbalar: Marco Monster "Car Physics for Games" (spacejack/carphysics2d), Edy's Pacejka qo'llanmasi,
// Unity WheelCollider, cannon-es RaycastVehicle.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const G = 9.81;
const TORQUE = [[800, 90], [1000, 95], [2000, 115], [3000, 126], [4000, 134], [5000, 130], [6000, 118], [6500, 100]];
const torqueAt = (rpm) => {
  for (let i = 1; i < TORQUE.length; i++) if (rpm <= TORQUE[i][0]) { const [r0, t0] = TORQUE[i - 1], [r1, t1] = TORQUE[i]; return t0 + ((rpm - r0) / (r1 - r0)) * (t1 - t0); }
  return TORQUE[TORQUE.length - 1][1];
};
const GEARS = [3.7, 2.1, 1.4, 1.1, 0.9], FINAL = 4.1, REV = 3.3, WR = 0.31, EFF = 0.88;
const POWER = 1.45;     // o'yin uchun biroz kuchliroq (aks holda 0–100 km/soat ~12 s, zerikarli)
const IDLE = 850, LIMIT = 6400;
// Magic Formula (B=11, C=1.45, E=0): cho'qqi ~10° da, katta burchakda ~0.76 ga tushadi
const MF = (a) => Math.sin(1.45 * Math.atan(11 * a));
const toRpm = (v, ratio) => (Math.abs(v) / WR) * ratio * FINAL * 60 / (2 * Math.PI);

export class CarPhysics {
  constructor(x, z, heading = 0) {
    this.x = x; this.z = z; this.heading = heading;
    this.vx = 0; this.vz = 0; this.r = 0; // dunyo tezligi va burilish tezligi (rad/s, + — chapga)
    this.steer = 0; this.odometer = 0;
    this.slip = 0; this.drift = 0; this.grip = 1;
    this.gear = 1; this.rpm = IDLE; this.shiftT = 0; this.ax = 0; this.aLat = 0;
    this.m = 1150; this.Iz = 1750; this.a = 1.22; this.b = 1.36; this.L = 2.58; this.h = 0.55; this.mu = 1.05;
    this.maxSpeed = 50;
  }
  // tezlik mashina oldi bo'ylab (m/s, manfiy — orqaga). Tashqaridan o'zgartirilsa (urilish) yon tezlik ham mos kamayadi
  get speed() { return -(this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading)); }
  set speed(s) {
    const old = this.speed, sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    const lat = this.vx * ch - this.vz * sh;
    const k = Math.min(1, Math.abs(s) / Math.max(Math.abs(old), 0.1));
    this.vx = -sh * s + ch * lat * k; this.vz = -ch * s - sh * lat * k;
    if (Math.abs(s) < 0.05) this.r *= 0.5;
  }
  // haqiqiy harakat yo'nalishi (heading bilan bir xil tizimda)
  get velHeading() { return Math.hypot(this.vx, this.vz) < 0.3 || this.speed < 0 ? this.heading : Math.atan2(-this.vx, -this.vz); }
  set velHeading(vh) { const v = Math.hypot(this.vx, this.vz); this.vx = -Math.sin(vh) * v; this.vz = -Math.cos(vh) * v; }
  get gearLabel() { return this.gear < 0 ? 'R' : Math.abs(this.speed) < 0.3 && this.rpm < IDLE + 50 ? 'N' : String(this.gear); }

  update(dt, input, collide) {
    if (this.recoil > 0) { this.recoil -= dt; input = { ...input, gas: false }; }
    const x0 = this.x, z0 = this.z;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) this.step(h, input);

    // Ko'rsatkichlar (ovoz, tutun, iz, HUD uchun)
    const v = Math.hypot(this.vx, this.vz);
    this.slip = this.speed > 1 ? wrap(this.heading - this.velHeading) : 0;
    const d = Math.min(1, Math.max(0, Math.abs(this.slip) - 0.12) / 0.3) * Math.min(1, Math.max(0, v - 3) / 8);
    this.drift += (d - this.drift) * Math.min(1, dt * 8);

    // To'qnashuv: mashinaning old va orqa nuqtalari
    const fx = Math.sin(this.heading) * 2.1, fz = Math.cos(this.heading) * 2.1;
    const hitF = collide(this.x - fx, this.z - fz);
    if (hitF || collide(this.x + fx, this.z + fz)) {
      this.x = x0; this.z = z0;
      this.hitLocal = [(Math.random() - 0.5) * 0.6, hitF ? -1 : 1]; // mahalliy: -z old, +x o'ng
      const s = Math.abs(this.speed);
      if (s > 6) { this.hit = s; this.speed = this.speed * -0.15; this.recoil = 0.6; } else this.speed = 0;
      this.vx *= 0.5; this.vz *= 0.5; this.r *= 0.3;
      this.speed = this.speed; // yon tezlikni ham so'ndiradi
    } else this.odometer += Math.hypot(this.x - x0, this.z - z0);
  }

  step(dt, input) {
    const { m, a, b, L, mu } = this;
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    // mahalliy o'qlar: oldinga f = (-sin, -cos), chapga l = (-cos, sin)
    let vL = -(this.vx * sh + this.vz * ch);
    let vLeft = -this.vx * ch + this.vz * sh;
    const spd = Math.hypot(vL, vLeft);
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const gas = !!input.gas, brakeIn = !!input.brake, hb = !!input.handbrake;

    // ---- Rul: tezlikka qarab kamayadi; sirpanishda avtomatik kontr-rul (yo'nalish tezlik tomonga) ----
    const beta = vL > 3 ? Math.atan2(vLeft, vL) : 0; // tezlik vektori mashina qarashidan qancha chapda
    const maxSteer = 0.6 / (1 + Math.abs(vL) / 16);
    const steerMax = Math.min(0.62, Math.max(maxSteer, Math.abs(beta) + 0.12));
    const target = clamp(steerIn * steerMax + (steerIn === 0 || Math.sign(steerIn) === Math.sign(beta) ? beta * 0.55 : 0), -steerMax, steerMax);
    this.steer += clamp(target - this.steer, -4 * dt, 4 * dt);
    const delta = this.steer;

    // ---- Uzatmalar (avtomat) ----
    if (this.gear < 0) { if (gas && vL > -0.5) this.gear = 1; }
    else if (brakeIn && vL < 0.4 && !gas) this.gear = -1;
    if (this.gear > 0) {
      this.shiftT -= dt;
      const r = toRpm(vL, GEARS[this.gear - 1]);
      if (r > 5900 && this.gear < GEARS.length && this.shiftT <= 0) { this.gear++; this.shiftT = 0.3; }
      else if (this.gear > 1 && this.shiftT <= 0) {
        const lower = toRpm(vL, GEARS[this.gear - 2]);
        if (r < 1500 || (gas && lower < 4300 && r < 3000)) { this.gear--; this.shiftT = 0.3; }
      }
    }
    const ratio = this.gear > 0 ? GEARS[this.gear - 1] : REV;
    const wheelRpm = toRpm(vL, ratio);
    const throttle = this.gear > 0 ? (gas ? 1 : 0) : (brakeIn ? 1 : 0);
    // ilashish/gidrotransformator: past tezlikda dvigatel o'z oborotida aylanadi
    const rpmTarget = Math.max(IDLE + throttle * 1700 * Math.max(0, 1 - wheelRpm / 2600), wheelRpm);
    this.rpm += (Math.min(LIMIT + 100, rpmTarget) - this.rpm) * Math.min(1, dt * 12);
    let drive = 0;
    if (throttle && this.shiftT <= 0.1 && this.rpm < LIMIT) drive = (torqueAt(this.rpm) * POWER * ratio * FINAL * EFF) / WR * (this.gear > 0 ? 1 : -1);
    if (this.gear < 0 && vL < -8) drive = 0;

    // ---- Og'irlik ko'chishi ----
    const wt = (m * this.ax * this.h) / L * 0.7;
    const Fzf = Math.max(m * G * 0.15, (m * G * b) / L - wt);
    const Fzr = Math.max(m * G * 0.15, (m * G * a) / L + wt);

    // ---- Tormozlar ----
    let brakeF = 0, brakeR = 0;
    const dir = Math.sign(vL);
    if ((this.gear > 0 && brakeIn) || (this.gear < 0 && gas)) {
      const B = mu * m * G * 0.95 * Math.min(1, Math.abs(vL) / 0.5); // ABS: cho'qqi atrofida
      brakeF = -dir * Math.min(B * 0.65, mu * Fzf * 0.95);
      brakeR = -dir * Math.min(B * 0.35, mu * Fzr * 0.95);
    }
    // qo'l tormozi: orqa g'ildiraklar qulflanadi. Gaz bosilgan bo'lsa (drift) — qisman
    const rearGripT = hb ? (gas ? 0.55 : 0.48) : (Math.abs(beta) > 0.25 && gas && this.grip < 0.95 ? 0.62 : 1);
    this.grip += (rearGripT - this.grip) * Math.min(1, dt * (hb ? 4 : 1.6));
    if (hb && Math.abs(vL) > 0.3) brakeR += -dir * mu * Fzr * (gas ? 0.12 : 0.6);
    // dvigatel tormozi, havo va g'ildirak qarshiligi
    const engineBrake = !throttle && this.gear > 0 && vL > 1 ? -Math.min(900, 180 * ratio) : 0;
    const resist = -0.42 * vL * spd - 12 * vL;

    // ---- Shinalar ----
    const vMin = Math.max(Math.abs(vL), 2);
    const alphaF = Math.atan2(vLeft + this.r * a, vMin) - delta * (vL >= 0 ? 1 : -1);
    const alphaR = Math.atan2(vLeft - this.r * b, vMin);
    // old o'q: yuritma + tormoz bo'ylama kuch, ishqalanish doirasi
    const maxF = mu * Fzf;
    let FxF = drive + brakeF + engineBrake * 0.8;
    this.spin = Math.abs(FxF) > maxF * 0.98 && throttle; // buksovka
    FxF = clamp(FxF, -maxF * 0.98, maxF * 0.98);
    const FyF = -MF(alphaF) * maxF * Math.sqrt(Math.max(0, 1 - (FxF / maxF) ** 2));
    const maxR = mu * Fzr * this.grip;
    const FxR = clamp(brakeR, -mu * Fzr, mu * Fzr);
    const FyR = -MF(alphaR) * maxR * Math.sqrt(Math.max(0.05, 1 - (FxR / (mu * Fzr)) ** 2));

    const cd = Math.cos(delta), sd = Math.sin(delta);
    const FL = FxF * cd - FyF * sd + FxR + resist;
    const FLeft = FxF * sd + FyF * cd + FyR;
    let torque = a * (FyF * cd + FxF * sd) - b * FyR;
    // barqarorlik (ESP o'xshash): drift juda kattalashsa aylanib ketmasin
    const lim = hb ? 0.55 : 0.42;
    if (Math.abs(beta) > lim * 0.7) {
      const ex = Math.abs(beta) - lim * 0.7;
      // burilish tezligi sirpanishni oshiruvchi tomonga bo'lsa — so'ndiriladi, chegaradan o'tsa qaytaruvchi moment
      if (Math.sign(this.r) === -Math.sign(beta)) torque -= this.r * this.Iz * Math.min(6, ex * 30);
      if (Math.abs(beta) > lim) torque += Math.sign(beta) * this.Iz * 30 * (Math.abs(beta) - lim);
    }

    const aL = FL / m, aLeft = FLeft / m;
    vL += aL * dt; vLeft += aLeft * dt;
    this.r += (torque / this.Iz) * dt;
    // to'liq to'xtash: tezlik juda kichik va hech narsa bosilmagan / tormoz
    if (Math.abs(vL) < 0.25 && !drive && (brakeIn || hb || !gas) && !(this.gear < 0 && brakeIn)) {
      if (Math.abs(vL) < 0.25) { vL = 0; vLeft *= 0.5; this.r *= 0.5; }
    }
    // past tezlik: kinematik modelga silliq o'tish
    const s = clamp((spd - 1.5) / 4, 0, 1);
    const rKin = (vL / L) * Math.tan(delta);
    this.r = rKin + (this.r - rKin) * s;

    // tezlik eski o'qlarda yig'iladi (dunyo koordinatasiga), so'ng mashina buriladi
    this.vx = -sh * vL - ch * vLeft;
    this.vz = -ch * vL + sh * vLeft;
    this.heading += this.r * dt;
    // past tezlikda mashina g'ildiraklari ortidan yuradi: tezlik vektori ham burilish bilan birga buriladi
    if (s < 1) {
      const t = this.r * dt * (1 - s), c = Math.cos(t), sn = Math.sin(t);
      const vx = this.vx * c + this.vz * sn, vz = -this.vx * sn + this.vz * c;
      this.vx = vx; this.vz = vz;
    }
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.ax += (aL - this.ax) * Math.min(1, dt * 8);
    this.aLat += (aLeft - this.aLat) * Math.min(1, dt * 6);
    this.burn = (brakeIn && this.gear > 0 && vL > 12) || (hb && Math.abs(vL) > 6 && this.drift < 0.3) || (this.spin && vL < 12 && vL > 1);
  }

  apply(mesh, dt) {
    mesh.position.set(this.x, ROAD_Y + 0.005, this.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = this.heading;
    // Kuzov: tormozda tumshug'i pastga, gazda orqaga cho'kadi; burilishda tashqariga og'adi
    const pitch = clamp(this.ax * 0.0045, -0.035, 0.03), roll = clamp(-this.aLat * 0.0045, -0.045, 0.045);
    this.pitch = (this.pitch || 0) + (pitch - (this.pitch || 0)) * Math.min(1, dt * 6);
    this.roll = (this.roll || 0) + (roll - (this.roll || 0)) * Math.min(1, dt * 6);
    mesh.rotation.x = this.pitch;
    mesh.rotation.z = this.roll;
    for (const wh of mesh.userData.wheels) {
      spinWheel(wh, this.speed, dt);
      if (wh.front) wh.pivot.rotation.y = this.steer;
    }
  }
}

// G'ildirakni aylantirish. Tez yurganda bir kadrda 60-90° aylanib qolsa, ko'zga g'ildirak joyida turgandek
// yoki orqaga aylanayotgandek ko'rinadi (stroboskop effekti). Shuning uchun bir kadrdagi burilish cheklanadi.
const MAX_SPIN = 0.32; // radian / kadr (~18°)
export function spinWheel(wh, speed, dt) {
  const a = (speed / (wh.radius || 0.33)) * dt;
  wh.w.rotation.x -= Math.max(-MAX_SPIN, Math.min(MAX_SPIN, a));
}
