# Qashqadaryo Drive — to'liq reja (faqat Qarshi)

Maqsad: Qarshi shahrini Tashkent Drive darajasidagi sifatda brauzerda ko'rsatish.

## 1-bosqich. Shahar ko'rinishi (eng katta farq shu yerda)
- [ ] Yo'llarni chiroyli qilish: chiziqlar (razmetka), bordyur, trotuar, chorrahalar
- [ ] Binolarga tekstura: devor, deraza, tom (turiga qarab: uy, ko'p qavatli, do'kon)
- [ ] Daraxtlar, chiroq ustunlari, svetoforlar, belgilar (OSM'dan joylashuvi bilan)
- [ ] Yer: maysa, tuproq, park, ariq/suv (Qashqadaryo daryosi)
- [ ] Osmon (HDR), quyosh, soyalar, tuman, kechasi/kunduzi
- [ ] Taniqli binolar uchun alohida 3D modellar (ro'yxat pastda)

## 2-bosqich. Mashina
- [ ] Haqiqiy 3D mashina modeli (GLB), g'ildiraklari alohida
- [ ] Yaxshilangan fizika: sirpanish, drift, osma (suspension), qo'l tormozi
- [ ] Kamera rejimlari: orqadan, ichidan (salon), yuqoridan
- [ ] Ovoz: dvigatel, signal, tormoz, urilish

## 3-bosqich. Tirik shahar
- [ ] Yo'llarda boshqa mashinalar (yo'l grafi bo'yicha harakat)
- [ ] Svetoforlar ishlashi
- [ ] Piyodalar trotuarda
- [ ] YHXB (yo'l politsiyasi) — qoida buzsangiz quvadi

## 4-bosqich. O'yin
- [ ] Bosh menyu, pauza, sozlamalar (grafika sifati, ovoz)
- [ ] Mini-xarita va GPS yo'nalish
- [ ] Erkin haydash, Taksi rejimi, Poyga
- [ ] XP, darajalar, topshiriqlar, pul
- [ ] Garaj: mashina tanlash va rang berish

## 5-bosqich. Tezlik va chiqarish
- [ ] Shaharni bo'laklab yuklash (chunk), LOD, instancing
- [ ] Telefonlarda 30+ FPS
- [ ] GitHub Pages / Cloudflare Pages'ga chiqarish, domen

---

## Kerakli 3D modellar (GLB/glTF formatida)

Talablar: **.glb** formati, metr o'lchovida, **past poligonli** (mashina 20–60 ming uchburchakdan oshmasin, bino 5–30 ming),
teksturalar 1024–2048 px. Litsenziyasi tijoriy foydalanishga ruxsat beradigan bo'lsin (CC0 yoki CC-BY).
Manbalar: Sketchfab (Downloadable + CC filtri), Poly Haven, Quaternius, Kenney.

### Mashinalar (1-navbat)
1. **Chevrolet Nexia (3)** yoki shunga o'xshash sedan — asosiy mashina
2. **Chevrolet Cobalt**
3. **Damas** (mikroavtobus)
4. **Chevrolet Gentra / Lacetti**
5. **Taksi** (sariq yoki oq, tepasida "TAXI" belgisi)
6. **YHXB (yo'l politsiyasi) mashinasi**

Har birida g'ildiraklar alohida obyekt bo'lishi kerak (nomlari: wheel_FL, wheel_FR, wheel_RL, wheel_RR).

### Taniqli joylar (Qarshi)
1. Qarshi markaziy maydoni / Mustaqillik maydoni
2. Odina masjidi
3. Ko'k gumbaz masjidi (Qarshi)
4. Qarshi ko'prigi (Qashqadaryo ustidan)
5. Qarshi bozori
6. Hokimiyat binosi

(Bularning tayyor modeli bo'lmasa — rasmlarini yuboring, oddiy modelini o'zimiz yasaymiz.)

### Shahar jihozlari (bitta to'plam bo'lsa yetadi)
- Daraxtlar (terak, chinor, archa) — 3–4 xil
- Chiroq ustuni, svetofor, yo'l belgilari, bekat, skameyka, axlat qutisi

### Teksturalar (Poly Haven'dan bepul)
- Asfalt, trotuar plitkasi, maysa, tuproq
- Bino devorlari: g'isht, suvoq, beton panel; derazalar
- Osmon HDR (kunduzgi va kechki)

### Odamlar (3-bosqich uchun)
- Animatsiyali piyoda modellari (yurish animatsiyasi bilan) — 3–5 xil
