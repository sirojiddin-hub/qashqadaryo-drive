// models-src/harakatlar/anims-full.json (convert.html?job=anims) → public/models/people/anims.json
// Kliplar 12 s gacha qisqartiriladi, 10 kadr/s ga tushiriladi, sonlar yaxlitlanadi.
import { readFile, writeFile } from 'node:fs/promises';
const src = JSON.parse(await readFile(new URL('../models-src/harakatlar/anims-full.json', import.meta.url)));
const MAX = 12, FPS = 10, out = {};
for (const [k, c] of Object.entries(src)) {
  const dur = Math.min(MAX, c.duration);
  c.tracks = c.tracks.map((t) => {
    const size = t.values.length / t.times.length, times = [], values = [];
    let next = 0;
    for (let i = 0; i < t.times.length; i++) {
      if (t.times[i] > dur + 1e-6) break;
      if (t.times[i] + 1e-6 < next && i !== t.times.length - 1) continue;
      next = t.times[i] + 1 / FPS;
      times.push(+t.times[i].toFixed(3));
      for (let j = 0; j < size; j++) values.push(+t.values[i * size + j].toFixed(size === 4 ? 4 : 2));
    }
    // halqa silliq bo'lishi uchun oxirgi kadr = birinchi kadr
    times.push(dur); for (let j = 0; j < size; j++) values.push(values[j]);
    return { ...t, times, values };
  });
  c.duration = dur;
  out[k] = c;
}
const s = JSON.stringify(out);
await writeFile(new URL('../public/models/people/anims.json', import.meta.url), s);
console.log('anims.json', (s.length / 1024).toFixed(0), 'KB');
