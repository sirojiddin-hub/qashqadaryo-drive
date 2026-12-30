# Qashqadaryo Drive

Qarshi shahrining haqiqiy ko'chalarida brauzerda haydaladigan 3D o'yin. Three.js va Vite asosida yozilgan.

## Ishga tushirish

```bash
npm install
npm run dev
```

Boshqaruv: **W/A/S/D** yoki strelkalar. Telefonda ekrandagi tugmalar.

## Xaritani yangilash

```bash
npm run map
```

Hududni o'zgartirish uchun `tools/fetch-map.mjs` faylidagi koordinatalarni tahrirlang.

## Litsenziya va manbalar

Xarita ma'lumotlari: © [OpenStreetMap](https://www.openstreetmap.org/copyright) hissadorlari, ODbL litsenziyasi asosida.

3D mashina modellari (Sketchfab, CC BY 4.0):
- Chevrolet Cobalt LTZ, Chevrolet Gentra — [uzb_rx7](https://sketchfab.com/uzbek_supra)
- Chevrolet Malibu XL 2023 — [UZBEK 3D](https://sketchfab.com/Uzbek3D)
- 2016 Chevrolet Malibu 2.0T Premier — [Ddiaz Design](https://sketchfab.com/ddiaz-design)

Modellar o'yin uchun soddalashtirilgan va siqilgan (`npm run models`).

## Modellar bilan ishlash

Asl `.glb` fayllarni `models-src/cars/` ga tashlang (gitga kirmaydi), so'ng `npm run models`.
Natija: `public/models/cars/<nom>.glb` (o'yinchi uchun) va `<nom>-lo.glb` (ko'chadagi mashinalar uchun).
Yangi mashinani `src/carModel.js` dagi `CARS` ro'yxatiga qo'shing. Sinash: `http://localhost:5173/?car=gentra`.

Daraxtlar, butalar va odamlar: [Quaternius](https://quaternius.com) (CC0). Osmon HDR: [Poly Haven](https://polyhaven.com) — Kloofendal 48d Partly Cloudy (CC0).
