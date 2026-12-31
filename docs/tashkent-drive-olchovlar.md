# Tashkent Drive o'lchovlari (2026-12-31)

O'yinni brauzerda haydab, tashqaridan o'lchab olingan ma'lumotlar. Ular o'yin kodidan emas, kuzatishdan olingan.
Formulalar o'lchovchining taxmini. Kerak bo'lganda solishtirish va g'oya olish uchun saqlab qo'yilgan.

## Mashina

| Holat | Natija |
|---|---|
| 0 → 100 km/soat | ~7,5 s (bizda 8,3 s) |
| 100 → 150 | ~10 s |
| Eng yuqori tezlik (oddiy) | 158+, hali oshayotgan edi |
| Gazsiz to'g'ri yo'lda | −1…3 km/soat/s; burilishda −4,5 |
| S tormoz | −44 km/soat/s (~1,2 g) |
| Qo'l tormozi | −34 km/soat/s |
| S + qo'l tormozi | −77 km/soat/s |
| Nitro | +47 km/soat/s, ~3 s, chegara ~240; tugagach −22…28 km/soat/s bilan oddiy tezlikka qaytadi |
| Devorga urilish | tezlik deyarli 0, mashina orqaga sakramaydi |

Gaz (km/soat/s, v km/soatda): `min(17, 800 / max(v, 1)) − 0.00005·v²`

### Burilish (rul to'liq)

| Tezlik | Burilish tezligi | Yon kuch |
|---|---|---|
| 16–35 km/soat | ~63°/s (radius 4,2–8,3 m) | ≤1,2 g |
| 48 | 51°/s | 1,2 g |
| 60 | 35°/s | 1,0 g |
| 90 | 22°/s | 1,0 g |
| 100 | 20°/s | 1,0 g |

Qoida: sekinda burilish tezligi o'zgarmas (~63°/s), tezlikda grip chegarasi (~1,0–1,2 g). Rul ~0,5 s da to'liq buriladi.

```js
const s = Math.abs(v)                       // m/s
const limit = Math.min(s / 4.0, 1.1, 10.5 / Math.max(s, 0.1))   // R_MIN 4 m, YAW_MAX 1.1 rad/s, GRIP 10.5 m/s²
yawRate += (steer * limit * Math.sign(v) - yawRate) * (1 - Math.exp(-5 * dt))
```
Yo'l turi (taklif): ho'l GRIP 7,5, qor 4,5, muz 2.

### Drift (51 km/soatda rul + qo'l tormozi, 1,5 s)
- Tezlik 51 → 13; burilish ~105°/s gacha (oddiyda 50–63); jami ~113°.
- Burun 45–60° burilganda yurish yo'nalishi atigi ~30° o'zgargan: qo'l tormozi burilishni ~2 baravar tezlatadi va yon ishqalanishni kamaytiradi.
- Model: yurish yo'nalishi kuzovga cheklangan tezlikda yetib oladi (`(drift ? 6 : 14) / max(s, 1)` rad/s), driftda `limit = min(s/4, 1.8)`.

### Zarba
Kuzov ezilishi (kapot), old oyna yorilishi, tutun; keyin YPX inspektori keladi. Taklif: 3 daraja — tirnalish / ezilish + oyna yorig'i / tutun.

## Shahar
- Kataklar ~1536 m; boshida yaqin 6 tasi, keyin fonda qo'shnilari (7,2 km yo'lda 382 tadan 11 tasi yuklandi).
- Yo'llar va balandliklar butun shahar uchun birdan.
- Kadrda odatda 1,5 mln (eng ko'pi 2,2–3,4 mln) uchburchak, ~330 chizish buyrug'i, asosan 60 FPS.
  Bizda: ~6 mln uchburchak, 3–5 ming chizish buyrug'i, 34–50 FPS — chizish buyruqlarini kamaytirish kerak.
- Balandlik jadvali GHSL modelidan (OSM bo'sh joylarni to'ldiradi). Bino turi, devor/tom materiali va rangi, tom shakli alohida jadvalda.
- Yo'l kengligi: lanes bo'lsa 1,7 × polosa + 0,5 (yarim kenglik), bo'lmasa yo'l turidan.
- Mashhur binolar alohida 3D model, haqiqiy surati bilan.

## Panel uy fasadi (4–9 qavat)
Uy bitta podyezd bo'lagini takrorlashdan yig'ilgan:
`[deraza] [balkon][balkon] [deraza] [kichik deraza — zinapoya, ostida podyezd eshigi] [deraza]`

- Devor och sarg'ish-bej, panel choklari; tekis tom, chetida och tasma, ustida xonachalar va antennalar.
- Har bir balkon alohida tanlanadi (hash(id, qavat, ustun)): ochiq 30% / oynalangan 55% / panjarali 15%;
  to'siq rangi: bej 55%, to'q sariq 15%, yashil 10%, ko'k 10%, oq 10%; ba'zilarida kir osilgan.
- Deraza: rom oq yoki jigarrang, parda har xil, konditsioner ~25%.
- O'lcham: qavat 3 m, deraza 1,5×1,5, kichik deraza 1×0,8, balkon 3×1,1 m.
- Tezlik: balkon/konditsioner/eshik — InstancedMesh; uzoqda faqat tekstura.
- Asosiy sir: bir xil bo'lak, lekin har balkon alohida — shuning uchun tirik ko'rinadi.
