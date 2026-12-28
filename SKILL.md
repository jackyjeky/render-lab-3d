---
name: vexas-ledger-factory
description: Gunakan saat membuat atau merender episode video vertikal blocky-anime 1080x1920 30fps (Three.js headless, tanpa Blender/aset 3D eksternal) untuk proyek vexas-ledger-factory.
---

# vexas-ledger-factory

Sumber angka: **[REF]** diukur dari 2 video referensi (720x1280, 30 fps, 97 s dan 122 s); **[BASE]** dari kode `blocky-short`; tanpa label = keputusan desain yang **belum diuji**, kalibrasi lewat QC (§7).

## 0. Aturan keras
1. Output 1080x1920, 30 fps, H.264 `yuv420p` bt709.
2. Tiap frame adalah fungsi murni `(episode.json, frame)`. Dilarang `Math.random`, `Date.now`, `performance.now`, `THREE.Clock`, dan simulasi yang menyimpan state antar-frame.
3. Geometri dan tekstur dibuat dari kode. Font dari paket npm yang dikunci di lockfile.
4. Desain karakter, lambang, dan signage milik proyek sendiri. Referensi dipakai untuk gaya, bukan disalin identitasnya.
5. Episode belum selesai sebelum contact sheet dibuka, dilihat, dan lolos §7.

Struktur: `src/{textures,kit,characters,world,camera,post,captions,main}.js`, `render.mjs`, `episodes/*.json`.
Port dari [BASE]: `rng`, `tex`, `rim`, `box` (RoundedBoxGeometry), `lock`, `makeSky`.

## 1. Visual DNA

Gaya target: figur balok ber-bevel, permukaan matte halus seperti clay, wajah anime 2D, rambut volumetrik membulat, dunia padat berwarna jenuh, DoF pada close-up.

### 1.1 Proporsi (unit dunia, H = tinggi balok kepala = 0.56)
| Bagian | W x H x D | Bevel | Catatan |
|---|---|---|---|
| Kepala | 0.60 x 0.56 x 0.56 | 0.11 | hampir kubus |
| Torso | 0.86 x 0.80 x 0.44 | 0.08 | lebar 1.4x kepala |
| Lengan | 0.40 x 0.80 x 0.42 | 0.06 | balok besar, bukan batang |
| Kaki | 0.40 x 0.76 x 0.42 | 0.06 | celah antar kaki 0.03 |

Total tanpa rambut 2.12, rasio kepala:tinggi ≈ **1:3.8** ([REF] kisaran visual 1:3.5 sampai 1:4). Rambut menambah 0.20 sampai 0.35.
NPC memakai rig yang sama dengan skala 0.90 sampai 1.05; antagonis 1.15 sampai 1.30.

### 1.2 Wajah (decal canvas 1024x1024 di plane 0.54 x 0.52)
- Lebar satu mata 0.27 x lebar kepala; tinggi 0.18 x tinggi kepala; jarak antar pusat 0.48 x lebar kepala; pusat mata 0.56 x tinggi kepala dari atas. [REF, ±0.03]
- Lapisan mata: sklera `#FFF8F4` → bayangan kelopak `rgba(90,60,100,.30)` → iris gradien 3 stop → pupil → 2 highlight putih (besar kiri-atas, kecil kanan-bawah) → bulu mata atas tebal `#1C0A22` dengan 2 sampai 3 lentik.
- Alis: bentuk meruncing terpisah. Hidung: segitiga kecil di 0.74 dari atas. Mulut: satu garis; varian `smirk`, `open`, `smile`, `flat`.
- Ekspresi = tekstur siap pakai: `neutral, smirk, angry, shock, closed, happy`. Ganti `map`, jangan menggambar ulang per frame.
- Iris Vexa [BASE]: `#24063F → #7A2BD8 → #FFB347`.

### 1.3 Rambut (identitas Vexa [BASE], teknik [REF])
- Palet ungu: akar `#2C1248`, tengah `#57288A`, ujung `#1D0B33`, kilau `#BE8CFF`; jepit emas `#D7B168` di kiri.
- 3 lapis: tudung dasar (rounded box menutup atas dan belakang), massa samping/belakang, poni + mahkota.
- 14 sampai 24 gumpalan **tebal dan membulat**: tabung meruncing 8 segmen radial, lebar 0.12 sampai 0.22, tebal ≥ 0.45 x lebar, ujung ≥ 0.25 x pangkal.
- `lock()` di [BASE] berpenampang belah ketupat, ujung runcing, dan normal datar. Ubah ke 8 segmen, `k = 0.25 + 0.75*(1-t)**0.75`, normal halus, tutup ujung dengan bola.
- Minimal satu elemen siluet unik di atas kepala (ahoge, sanggul, ikat) yang terbaca pada tinggi karakter 150 px.
- Poni tidak boleh menutup lebih dari 20% area mata.

### 1.4 Kostum
Minimal 4 lapisan: baju dasar, lapel/selempang diagonal, sabuk lebar (obi) menonjol 0.03, manset + trim di lengan dan kaki. Trim 0.025 sampai 0.05 berwarna aksen kontras.
[REF] nilai warna: gelap `#30252D`, aksen ungu `#6A3FA8` (lit `#8D6EC5`), emas `#D7B168`, kulit `#BF8C6F` (bayangan `#AC7047`).

### 1.5 Antagonis: anti blok hitam
- Albedo terendah `#1F1A24`; `#000000` dilarang.
- Minimal 3 tingkat value (kain gelap, pelat lebih terang, trim), trim aksen jenuh (mis. merah `#B3232B`) membentuk huruf V di dada.
- Rim fresnel wajib [BASE]: warna `#FF7A2A`, strength 1.6, power 3.4.
- Fitur bercahaya (mata atau retakan topeng) `emissive #FF4A0A`, intensity 3.5 sampai 6.
- Topi atau tanduk harus mengubah garis luar siluet. Latar di belakang kepala harus lebih terang atau berbeda hue dari tubuh.
- Uji: render mask antagonis; piksel dengan luma < 24 maksimum 35% dari areanya.

### 1.6 Anti-pattern (gagal QC)
- `MeshBasicMaterial`/warna datar pada karakter atau bangunan.
- `BoxGeometry` tajam pada benda yang terlihat; kotak tunggal sebagai badan atau rumah.
- Noise kasar, retakan, atau grunge pada kulit, rambut, kain baru. [REF] permukaannya bersih.
- Hanya ambient light; tanpa bayangan kontak; karakter melayang.
- Horizon kosong, langit polos tanpa gradien/awan.
- `metalness > 0.2` pada non-logam, atau `roughness < 0.4` pada kain/kulit.
- Bloom yang membuat wajah atau subtitle berpendar.
- Kamera diam total lebih dari 45 frame.

## 2. Material dan CanvasTexture (`textures.js`)

Umum: minimal 512x512 (wajah, jalan 1024); `colorSpace = SRGBColorSpace` untuk warna, `NoColorSpace` untuk bump/roughness; `anisotropy = 8`; cache per `(jenis, seed, warna)`.
Seed: `seed = fnv1a(episode.seed + ':' + namaAset)`.

```js
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
```

Urutan lapisan: (1) warna dasar, (2) mottling = gradien radial lembut, (3) detail bahan, (4) shading tepi, (5) highlight tepi aus, (6) grain.

| Bahan | Mottling (jumlah / radius px / alpha) | Detail | Grain (titik / alpha) |
|---|---|---|---|
| Kulit | 30 / 90 / .08, merah muda | blush radial .30 di pipi | 1500 / .04 |
| Rambut | gradien vertikal 4 stop | 220 helai 1–3 px, alpha .10–.25 | tidak ada |
| Kain | 60 / 70 / .12, L ±6% | anyaman tiap 4 px alpha .05, 8 lipatan alpha .08, jahitan dash 12/9 | 3000 / .08 |
| Cobblestone 1024 | 30 / 70 / .15 | 7x7 batu superelips offset selang-seling, nat 6–10 px, L 30–52% per batu, bump 6 cincin | 6000 / .10 |
| Plester | 70 / 80 / .22 | noda dari atas, gelap tepi 70–120 px alpha .35, maks 2 retakan | 5000 / .12 |
| Kayu | 20 / 60 / .15 | 260 serat 1–5 px, 4–6 mata kayu, sambungan tiap 128 px | 3000 / .12 |
| Logam | 30 / 60 / .25 oksidasi | gradien diagonal 4 stop, 700 goresan 10–60 px | tidak ada |

Edge wear: garis inset 6 px `rgba(255,225,195,.16)` di sisi atas dan `rgba(20,8,20,.30)` di sisi bawah. Untuk kayu, batu, logam saja.

| Permukaan | roughness | metalness | emissive |
|---|---|---|---|
| Kulit | 0.65 | 0 | `#3A150E` x 0.6 |
| Wajah | 0.60 | 0 | iris saja, 0.3 |
| Rambut | 0.50 | 0.05 | rim saja |
| Kain | 0.85 | 0 | 0 |
| Kulit sepatu/sabuk | 0.55 | 0 | 0 |
| Batu/jalan | 0.75 | 0 | 0 |
| Plester | 0.90 | 0 | 0 |
| Kayu/lak merah | 0.70 | 0 | 0 |
| Emas/perunggu | 0.32 | 0.75 | 0 |
| Besi | 0.45 | 0.70 | 0 |
| Kertas lentera | 0.80 | 0 | `#FF9440` x 2.5 (malam), 0.3 (siang) |
| Jendela menyala | 0.50 | 0 | `#FFA040` x 1.5 |

`envMapIntensity` 0.9. UV cobblestone: satu ubin = 3 x 3 unit.

## 3. Cahaya, atmosfer, post (`world.js`, `post.js`)

### 3.1 Preset
| | `day` | `sunset` | `night` |
|---|---|---|---|
| Langit atas (target output) | `#769EC6` | `#6E6FAE` | `#000917` |
| Horizon (target output) | `#A9BECE` | `#D89A90` | `#1F2D5A` |
| Awan | `#D0CECC` | `#F0B496` | `#4B5B7F` |
| Key warna / intensity | `#FFF0DC` / 3.0 | `#FFC57A` / 3.3 | `#FF9A4A` / 2.0 |
| Key posisi | (-4, 8, 5) | (-2.6, 6.5, 6) | (-3, 5, 4) |
| Fill | `#9DBBFF` / 1.0 | `#6A7CFF` / 1.5 | `#3D5CCC` / 1.2 |
| Rim/back | `#FFE2B8` / 1.6 | `#FF8A4A` / 2.2 | `#7FA8FF` / 2.4 |
| Hemisphere sky/ground/int | `#CFE0FF`/`#8A6A55`/0.9 | `#9A86D8`/`#5A3028`/0.55 | `#31407A`/`#3A1C12`/0.45 |
| IBL ground | `#8A7468` | `#4A2A30` | `#1A1012` |
| environmentIntensity | 1.0 | 0.85 | 0.5 |
| FogExp2 warna / density | `#B4C4D0` / 0.010 | `#C9787A` / 0.016 | `#141C3A` / 0.020 |
| Exposure | 1.05 | 1.08 | 1.00 |

Nilai "target output" diambil dari piksel video (setelah tone mapping). ACES akan menggesernya, jadi setel warna shader sampai piksel hasil render berselisih ≤ 12 per kanal.

IBL: `PMREMGenerator.fromScene(skyDome + groundDisc, 0.02)`.

### 3.2 Renderer
```js
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = preset.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.025;
```
Frustum bayangan mengikuti subjek: ±7 unit, near 0.5, far 30. Tambah decal bayangan kontak (radial hitam alpha .35) di bawah tiap kaki.
PointLight lentera maksimum 4 (terdekat ke subjek), `#FF9440`, intensity 5, distance 6, decay 2.

### 3.3 Urutan pass
`RenderPass → BokehPass → UnrealBloomPass → OutputPass → Grade`. Target `HalfFloatType`, `samples: 4`.

Urutan argumen: `new UnrealBloomPass(resolution, strength, radius, threshold)`.

| | strength | radius | threshold |
|---|---|---|---|
| day | 0.18 | 0.35 | 1.40 |
| sunset | 0.35 | 0.45 | 1.25 |
| night | 0.55 | 0.50 | 1.00 |

DoF (`BokehPass`): `focus` = jarak kamera ke mata. Nilai awal `aperture`/`maxblur`: close 0.004/0.010, OTS 0.002/0.007, medium 0.0008/0.004, establishing nonaktif. Cek tepi poni dan partikel; sembunyikan sprite/points saat pass depth bila muncul halo.

Grade: saturasi 1.10; kontras 1.04; vignette `mix(1.0, v, smoothstep(0.30, 0.75, length((uv-0.5)*vec2(0.9,1.0))))` dengan v = 0.90 (day), 0.75 (sunset), 0.65 (night).

### 3.4 Partikel (semua closed-form terhadap t)
| Preset | Jenis |
|---|---|
| day | 120 debu `size .025`, 0–60 daun |
| sunset | 420 debu `size .04`, 90 kelopak `InstancedMesh` |
| night | 300 bara/kunang aditif `#FFB45A`, 40 daun |

## 4. Dunia, kamera, pacing

### 4.1 Koridor kota
- Jalan lebar 9, panjang 54, kerb di x = ±2.6.
- Dua deret rumah di x = ±(3.05–3.25), lebar 2.2–3.1, celah 0.08, dari z=+4.5 sampai -24. 2–3 lantai, lantai atas menjorok 0.12–0.36.
- Tiap fasad wajib: fondasi batu, rangka kayu, ≥4 jendela berkusen, pintu, atap genteng 6 baris; acak ber-seed: kanopi, pot bunga, papan nama vertikal (teks via canvas).
- Bunting 5 bentang x 13 bendera (z = -3.2 sampai -19, y 4.0–5.6, sag .6–.9). Lentera 12–24 buah.
- Palet fasad HSL: (32,48,66) (14,45,58) (40,52,70) (350,22,58) (205,18,55); genteng hue 8, 250, 190, 345.

### 4.2 Penutup horizon (wajib)
Ujung koridor diisi satu **landmark** (gerbang/menara, tinggi 12–18, z ≈ -31), di belakangnya ≥26 siluet atap (z -34 sampai -46), lalu 2 lapis gunung/tebing low-poly (z -55 dan -75) dan 6–10 awan balok membulat.
Set non-kota (arena, ladang, jalan desa) memakai aturan sama: foreground, midground, dinding latar 360°. Instans vegetasi ≥ 400 pakai `InstancedMesh`.

### 4.3 Jenis shot (FOV vertikal; h = tinggi karakter)
| Shot | FOV | Jarak | Tinggi kamera | Gerak | Easing |
|---|---|---|---|---|---|
| `aerial` | 55 | 12h–20h | 5h–8h | turun + maju 15% | easeInOutSine |
| `wide` | 46 | 3.5h | 0.5h (low angle) | dolly in 8% | linear |
| `medium` | 40 | 1.8h | 0.7h | orbit ±6° | easeInOutCubic |
| `ots` | 36 | 1.0h di belakang bahu | 0.85h | drift lateral 0.15 | easeInOutCubic |
| `close` | 28 | 1.1h | setinggi mata | push-in 12% | easeOutCubic |
| `punch` | 28→22 | 1.0h | 0.9h | zoom 10 frame lalu tahan | easeOutExpo |
| `whip` | 46 | 2.5h | 0.6h | yaw 60° dalam 6–8 frame | easeInOutQuint |

`aspect = 9/16`, `near = 0.1`, `far = 200`. Subjek di 1/3 tengah; mata pada y = 0.33–0.45 layar saat close.
Shake saat benturan: `amp * exp(-6*dt) * sin(90*dt)`, amp 0.06 unit. Motion blur hanya untuk `whip` dan serangan: rata-rata 4 subframe di `frame + k/8`.

### 4.4 Pacing [REF]
Deteksi adegan pada dua video: median 1.4–1.5 s per shot, kuartil 0.87–2.2 s, terpanjang 7.3 s (angka kasar; gerak cepat bisa terhitung sebagai cut).
- Target shot 26–65 frame. Lebih dari 90 frame hanya bila kamera bergerak jelas.
- Hook: frame 0–45 sudah menampilkan aksi atau landmark.
- Dua shot berurutan tidak boleh berjenis sama.
- Alur: hook → `aerial` aturan kota → `wide/medium` tantangan → `ots/close` ketegangan → `whip/punch` klimaks → `close` hasil → teaser.

### 4.5 Animasi (t = frame/30)
| Gerak | Rumus |
|---|---|
| Napas | `torso.y += 0.009*sin(3.6t)` |
| Walk | `φ = 2π*jarak/1.2`; kaki `±0.55*sin φ` rad; lengan `∓0.45*sin φ`; `y += 0.04*abs(sin φ)`; pivot di pinggul/bahu |
| Head turn | 9–12 frame, easeInOutCubic, anticipation -0.06 rad selama 3 frame |
| Blink | 4 frame (setengah, tutup, tutup, setengah); interval 75–135 frame, jadwal dibangkitkan sekali dari seed |
| Rambut | `rz = a*(0.7 sin(4.2t+p) + 0.3)`, `rx = 0.4a sin(3.1t+1.7p)`, a = .025–.09, p = i*0.73 |
| Ekor baju | `rx = base + 0.07 sin(4t+i)` |
| Pita | offset vertex `0.09*d*sin(5t-5d)`, d = 0 di pangkal |
| Bendera | `rx = 0.28 sin(3.4t+0.7i+k)`, `ry = 0.22 sin(2.1t+0.5i)` |
| Lentera | `rz = 0.05 sin(2.3t+i)` |

Pose aksi: keyframe `[frame, pose]` diinterpolasi; impact ditahan 3 frame.

## 4.6 Combat & Hectic Scene Rules

- Semua adegan laga harus deterministik sebagai fungsi murni `(episode.json, frame)`: geometri ber-seed dan easing closed-form; dilarang `Math.random`, waktu dinding, `THREE.Clock`, fisika stateful, Blender, dan aset GLB eksternal.
- Rig aksi karakter menyediakan `windup`, `strike`, `dash`, `guard`, `dodge`, `recoil`, dan `slam`. Serangan wajib memiliki anticipation 4–8 frame dengan `easeInCubic` serta tarikan bahu/pinggul berlawanan arah, snap 2–4 frame dengan `easeOutExpo`, hitstop 3–5 frame dengan micro-jitter kontak maksimal ±0.015, lalu follow-through/recoil 6–10 frame.
- Animasi memakai torque seluruh tubuh: yaw/pitch pinggul dan torso mengikuti momentum, kepala menjadi counterweight, kaki depan menapak pada `y = 0`, dan rambut/syal/ekor mantel tertinggal 3–5 frame. Hindari ayunan berkecepatan konstan, sliding, dan melayang.
- Staging hectic bergantian antara aksi dan reaksi. Pisahkan siluet dua aktor dari satu sama lain dan latar dengan ruang kosong serta rim light terbaca; jangan menumpuk karakter atau mengayun acak bersamaan.
- Jaga 180-degree rule selama duel. Dutch angle halus ±6–12° hanya saat eskalasi; whip yaw 60° selama 6–8 frame; punch impact FOV 28°→22° memakai `easeOutExpo`. Directional shake sekitar 0.03 untuk dodge/tangkisan dan 0.08–0.10 untuk hantaman berat Warden.
- Motion blur merata-ratakan empat subframe deterministik `frame + k/8`, hanya untuk whip/serangan. Shake mereda dari frame benturan, tidak menetap.
- VFX harus bersih dan berbasis frame: arc slash melengkung yang memudar, shockwave ring yang melebar di lantai, debu lantai, serta debris terinstans yang terlontar mengikuti normal benturan. Hindari bola glow datar atau bloom yang menutupi wajah/topeng. `impactFlash: true` hanya untuk satu atau dua pukulan klimaks terbesar, 1–2 frame, high-contrast amber/monochrome silhouette di Grade.
- Sinkronkan whoosh pada awal strike, turunkan ambience/BGM selama 3–5 frame sebelum hantaman terberat, lalu tempatkan bronze clang/sub-bass pada frame pertama hitstop. VFX, subtitle, dan audio cue ditentukan episode/frame; render tidak pernah mengambil aset dari jaringan.

## 5. Subtitle (`captions.js`)

[REF]: **satu kata per tampilan**, font geometris bulat tebal (tampak seperti Poppins), putih, outline gelap, pusat di y ≈ 0.67–0.70. Referensi memakai huruf kecil/sentence case; proyek ini **default ALL CAPS**. Set `"case": "asis"` untuk meniru referensi.

- Font `@fontsource/poppins` bobot 800; 128 px; lebar maks 860 px (perkecil otomatis).
- Isi `#FFFFFF`; kata penekanan `#FFC247`; stroke `#0B0710` lineWidth 22, `lineJoin: round`.
- Bayangan `rgba(0,0,0,.55)`, blur 6, offsetY 8.
- Posisi (540, 1306). Zona aman proyek: x 90–990, y 220–1500; UI platform berubah, verifikasi di HP.
- Pop 3 frame: skala 0.78 → 1.04 → 1.00 [REF, perkiraan].
- Durasi kata mengikuti timestamp audio, minimal 5 frame. Jeda bicara = layar tanpa teks.

```js
export function drawCaption(ctx, words, frame, style = 'upper') {
  const w = words.find((x) => frame >= x.start && frame < x.end);
  if (!w) return;
  const text = style === 'upper' ? w.text.toUpperCase() : w.text;
  const k = [0.78, 1.04][frame - w.start] ?? 1;
  ctx.save();
  ctx.translate(540, 1306);
  ctx.font = '800 128px Cap';
  const fit = Math.min(1, 860 / ctx.measureText(text).width);
  ctx.scale(k * fit, k * fit);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#0B0710';
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 8;
  ctx.strokeText(text, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = w.accent ? '#FFC247' : '#FFFFFF';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
```

## 6. Kontrak pipeline

### 6.1 Input `episodes/ep001.json`
```json
{
  "id": "ep001",
  "seed": "ledger-001",
  "fps": 30,
  "captionCase": "upper",
  "audio": null,
  "shots": [
    { "id": "s01", "from": 0, "to": 45, "set": "town", "preset": "sunset", "type": "wide",
      "actors": [ { "who": "vexa", "pos": [0, 0, 0], "yaw": 0.1, "action": "walk", "face": "smirk" } ] },
    { "id": "s02", "from": 45, "to": 90, "set": "town", "preset": "sunset", "type": "close",
      "actors": [ { "who": "warden", "pos": [0.8, 0, -2], "yaw": -0.2, "action": "idle", "face": "neutral" } ] }
  ],
  "words": [
    { "start": 3, "end": 15, "text": "in" },
    { "start": 15, "end": 27, "text": "this" },
    { "start": 27, "end": 45, "text": "town", "accent": true }
  ]
}
```
`to` eksklusif. Validasi sebelum render dan gagal keras bila: shot tidak bersambung atau tumpang tindih, kata tumpang tindih, `type/preset/who/action/face` tak dikenal, atau file audio tidak ada.

### 6.2 `render.mjs`
```
node render.mjs --episode episodes/ep001.json [--frames 0,45,89] [--shard 0/8]
```
1. Server HTTP lokal di `127.0.0.1`, tolak path di luar root.
2. Chromium Playwright: `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` [BASE].
3. Kirim episode lewat `page.evaluate(window.loadEpisode, json)`; tunggu font dan tekstur.
4. `window.renderFrame(n)` mengembalikan JPEG q=0.95; pipe ke FFmpeg.
5. Error halaman atau exit FFmpeg ≠ 0 membuat proses gagal. Tulis ke file `.tmp.mp4`, rename setelah sukses.

Encode:
```
-f image2pipe -framerate 30 -c:v mjpeg -i -
-vf scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p
-c:v libx264 -preset slow -crf 17
-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv
-movflags +faststart
```
Audio digabung di tahap akhir: `-c:v copy -c:a aac -b:a 192k -shortest`.

Determinisme: identik diharapkan pada mesin dan versi yang sama. Lintas OS, GPU, atau versi Chromium bisa beda beberapa piksel.

### 6.3 Contact sheet 6 panel
6 frame = tengah shot pada posisi 0, 20, 40, 60, 80, 100% daftar shot. Tata 3x2, panel 540x960, tepi 8 px `#140A16`.
```
[i]scale=540:960,pad=556:976:8:8:color=0x140a16[vi]   (i = 0..5)
[v0][v1][v2][v3][v4][v5]xstack=inputs=6:layout=0_0|556_0|1112_0|0_976|556_976|1112_976
```
Untuk episode panjang, buat tambahan satu sheet per 6 shot agar semua shot terperiksa.

### 6.4 GitHub Actions
Video 100 s = 3000 frame; di SwiftShader, ukur detik/frame dengan `--frames` dulu. Job di runner GitHub-hosted dibatasi 6 jam, jadi pecah per shard.
```yaml
name: render
on:
  workflow_dispatch:
    inputs:
      episode: { description: path JSON, required: true, default: episodes/ep001.json }
jobs:
  render:
    runs-on: ubuntu-latest
    strategy:
      matrix: { shard: [0, 1, 2, 3, 4, 5, 6, 7] }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: node render.mjs --episode "$EPISODE" --shard ${{ matrix.shard }}/8
        env: { EPISODE: "${{ inputs.episode }}" }
      - uses: actions/upload-artifact@v4
        with: { name: "part-${{ matrix.shard }}", path: out/part-*.mp4 }
  assemble:
    needs: render
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - uses: actions/download-artifact@v4
        with: { path: out/parts, pattern: part-*, merge-multiple: true }
      - run: node assemble.mjs --episode "$EPISODE"
        env: { EPISODE: "${{ inputs.episode }}" }
      - uses: actions/upload-artifact@v4
        with: { name: episode, path: "out/*.{mp4,jpg}" }
```
Shard i merender rentang frame berurutan ke `out/part-0i.mp4`; `assemble.mjs` menggabungkan dengan concat demuxer `-c copy`, menambah audio, membuat contact sheet.

## 7. QC (semua harus lolos)
Otomatis:
- [ ] `ffprobe`: 1080x1920, 30/1, jumlah frame = `to` shot terakhir.
- [ ] Render frame yang sama dua kali menghasilkan hash identik.
- [ ] Render frame N langsung = frame N dari render berurutan.
- [ ] Piksel langit sesuai §3.1 (±12 per kanal) pada shot referensi tiap preset.
- [ ] Uji luma antagonis §1.5.
- [ ] Subtitle di dalam zona aman.

Visual (buka contact sheet, bandingkan berdampingan dengan frame referensi):
- [ ] Wajah terbaca di panel 540x960; mata tidak tertutup poni atau subtitle.
- [ ] Siluet karakter terpisah dari latar saat sheet dilihat grayscale.
- [ ] Tidak ada area horizon kosong, objek melayang, atau tembus geometri.
- [ ] Tidak ada anti-pattern §1.6.

Gagal → perbaiki, render ulang shot terkait saja, periksa lagi. Maksimum 3 putaran, lalu laporkan sisa masalah apa adanya.
