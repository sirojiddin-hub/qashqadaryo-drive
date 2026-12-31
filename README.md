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

Butun Qarshi shahri OpenStreetMap'dan yuklanadi (`tools/fetch-osm.mjs`) va 400×400 m lik kataklarga bo'linadi
(`tools/build-world.mjs` → `public/world/`). O'yinda kataklar mashina atrofida yuklanadi va uzoqlashganda o'chiriladi,
shuning uchun shahar qancha katta bo'lsa ham tezlik bir xil qoladi. Dunyo boshi (0, 0) — Kurant; hamma narsa haqiqiy
kenglik/uzunlikda saqlanadi (`src/geo.js`). Xom ma'lumot o'zgarmagan bo'lsa, faqat `npm run world` yetarli.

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

Daraxtlar (ochiq repoda), butalar va odamlar: [Quaternius](https://quaternius.com) (CC0). Osmon HDR: [Poly Haven](https://polyhaven.com) — Kloofendal 48d Partly Cloudy (CC0).

Qo'shimcha mashinalar (Sketchfab, CC BY 4.0):
- Chevrolet Nexia 2 — [ItsDiyor](https://sketchfab.com/ItsDiyor)
- Damas (Suzuki Carry 8th gen) — [DCP](https://sketchfab.com/Danzell.Cayabyab)
- Chevrolet Damas — [own.guest](https://sketchfab.com/own.guest)

Chevrolet Spark ([Q.SARDOR](https://sketchfab.com/qsardor57913)) va Daewoo Matiz ([nyranarod](https://sketchfab.com/nyranarod)) — Sketchfab Standard litsenziyasi:
ochiq repoga qo'yilmaydi, faqat lokal (`models-src/cars-standard/` → `public/models/cars-local/`).

Uylar va ko'cha jihozlari: Quaternius Buildings Pack va Street Pack (CC0). Kenney City Kit Roads va Commercial (CC0).
Piyoda va animatsiyalar: [Mixamo](https://www.mixamo.com) (Adobe). Kechki/tungi osmon: Poly Haven (CC0).

Ko'cha jihozlari (skameyka, axlat qutisi, bayroqcha, svetofor) va Qarshi kuranti — Blender'da skript bilan yasalgan
(`tools/blender/props.py`, `svetofor.py`, `kurant.py`). Mashina fizikasi: Marco Monster "Car Physics for Games" va
Pacejka "Magic Formula" asosida (`src/car.js`).

## FBX → GLB
Dev serverda `/tools/convert.html` ni oching — Mixamo/Quaternius FBX fayllar GLB ga o'tadi, so'ng `npm run pack` ularni siqadi.
Hammasini ko'rish: `/tools/gallery.html` (yoki `?set=houses`, `?set=cars` ...).

Piyodalar: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) — MIT litsenziyasi,
Copyright (c) Microsoft Corporation. Animatsiyalar Mixamo'dan, Rocketbox skeletiga `tools/convert.html?job=people` orqali retarget qilingan.

Ovozlar (freesound.org): "Car Engine Loop" — qubodup, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (https://freesound.org/s/147242/);
"Sedan engine loop" — Dmitry_mansurev64, CC0 (https://freesound.org/s/748027/); "Engine idle (cut)" — fnakez, CC0 (https://freesound.org/s/843123/).

## Tarixiy binolar
Ko'k Gumbaz jome masjidi, Odina masjidi, Sardoba, Bekmir va Qilichboy madrasalari — Blender'da skript bilan yasalgan
soddalashtirilgan modellar (`tools/blender/landmarks.py`, `kit.py`, teksturalar `make_textures.py` — hammasi shu loyihaniki).
Joylashuv va kontur — OpenStreetMap, o'lchamlar — Wikipedia va Wikimedia Commons rasmlari asosida taxminiy.
Qayta yig'ish:
```
python3 -I tools/blender/make_textures.py models-src/landmarks/tex
blender -b -P tools/blender/landmarks.py -- $PWD/models-src/landmarks/tex $PWD/models-src/landmarks/out sardoba kokgumbaz odina bekmir qilichboy
node tools/pack-landmarks.mjs models-src/landmarks/out
```
