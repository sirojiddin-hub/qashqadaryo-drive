// Qarshi markazi xaritasini OpenStreetMap'dan yuklab public/qarshi.json ga saqlaydi.
// Ishlatish: npm run map
import { writeFile, mkdir } from 'node:fs/promises';
const [lat, lon, d] = [38.8606, 65.7891, 0.012];
const bbox = `${lat - d},${lon - d},${lat + d},${lon + d}`;
const q = `[out:json][timeout:60];(way["highway"](${bbox});way["building"](${bbox}););out geom;`;
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: 'data=' + encodeURIComponent(q),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'qashqadaryo-drive/0.1', Accept: 'application/json' },
});
if (!res.ok) throw new Error('Overpass xatosi: ' + res.status);
const json = await res.json();
await mkdir(new URL('../public/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/qarshi.json', import.meta.url), JSON.stringify({ center: [lat, lon], elements: json.elements }));
console.log('Saqlandi:', json.elements.length, 'obyekt');
