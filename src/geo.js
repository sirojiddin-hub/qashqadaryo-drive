// Geografik koordinata ↔ o'yin koordinatasi (metr).
// Dunyo boshi (0, 0) — Qarshi markazi, Kurant (Yandex: 38.838292, 65.795187). +x — sharq, +z — janub.
// Hamma narsa (binolar, diqqatga sazovor joylar, maketlar) haqiqiy kenglik/uzunlikda saqlanadi va shu yerda
// metrga o'tkaziladi — boshni o'zgartirish hech narsani siljitmaydi.
export const ORIGIN = { lat: 38.838292, lon: 65.795187 };
export const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const KZ = 110540;
export const project = (lat, lon) => [(lon - ORIGIN.lon) * KX, -(lat - ORIGIN.lat) * KZ];
export const unproject = (x, z) => ({ lat: ORIGIN.lat - z / KZ, lon: ORIGIN.lon + x / KX });
// Katak (tile) o'lchami, metr. Binolar, parklar, daraxtlar shu kataklar bo'yicha yuklanadi.
export const TILE = 400;
export const tileKey = (i, j) => `${i}_${j}`;
export const tileOf = (x, z) => [Math.floor(x / TILE), Math.floor(z / TILE)];
