# Jembatan feri Jawa–Bali (migrasi 044)

Verifikasi 10 Desember 2026. Koordinat dan lintasan diambil dari OpenStreetMap API v0.6, lisensi ODbL 1.0. Jadwal dan tarif dalam aplikasi adalah **estimasi**; periksa tiket dan keberangkatan operator sebelum bepergian.

## Titik dan lintasan

- Pelabuhan Ketapang: [OSM node 10288593417](https://www.openstreetmap.org/node/10288593417), -8.1426415, 114.4004500. Transfer ke Stasiun Ketapang 385 m (PostGIS).
- Pelabuhan Gilimanuk: [OSM node 1290144292](https://www.openstreetmap.org/node/1290144292), -8.1616702, 114.4362230. Transfer ke Terminal Gilimanuk 246 m.
- Terminal Gilimanuk: pusat area [OSM way 247742937](https://www.openstreetmap.org/way/247742937), -8.1638410, 114.4367122.
- Terminal Mengwi: [OSM node 10595428168](https://www.openstreetmap.org/node/10595428168), -8.5600941, 115.1681470; berbagi titik fisik dengan halte TMD.
- Terminal Ubung: [OSM node 10595428184](https://www.openstreetmap.org/node/10595428184), -8.6351607, 115.2061173; berbagi titik fisik dengan halte TMD.
- Feri Ketapang → Gilimanuk memakai [relasi OSM 15409002](https://www.openstreetmap.org/relation/15409002), arah balik [15409003](https://www.openstreetmap.org/relation/15409003). Kedua arah mengikuti lima node asli OSM way 12720894; titik terminal Ketapang sekitar 125 m dari ujung lintasan kendaraan.

**Negara ditunda:** OSM memuat area terminal tanpa bukti pasti lokasi naik operator. Bus penghubung hanya memuat Gilimanuk → Mengwi → Ubung; belum ada `route_shapes` bus karena tidak ditemukan relasi `route=bus` utuh. Arah balik bus digunakan sebagai perkiraan pola terminal, bukan klaim jadwal terverifikasi.

## Tarif dan waktu

- ASDP menerbitkan tarif pejalan kaki dewasa Ketapang–Gilimanuk **Rp11.100 berlaku 1 November 2024** dalam [pengumuman penyesuaian tarif](https://www.asdp.id/siaran-pers/penyesuaian-tarif-di-22-lintasan-penyeberangan-dikelola-asdp-resmi-berlaku-mulai-1-november-2024). Aplikasi memakai angka itu sebagai acuan estimasi. Tarif Ferizy aktual, antrean, dan [diskon Nataru 22 Desember 2026–10 Januari 2027](https://www.asdp.id/siaran-pers/dukung-stimulus-pemerintah-asdp-bebaskan-100-tarif-jasa-kepelabuhanan-pada-nataru-20262027) dapat mengubah biaya. Layanan feri 24 jam; durasi 60 menit dan headway 60 menit dalam planner adalah asumsi.
- [Situs pemesanan resmi Sehati](https://www.bussehati.com/) pada **10 Desember 2026** menampilkan keberangkatan Gilimanuk 12:45, Mengwi 16:15, Ubung 16:45 WITA, harga promo **Rp55.000** (sebelumnya Rp57.000). Jadwal per hari dan harga dinamis; planner memakai Rp55.000 dan durasi 210 + 30 menit sebagai **estimasi**, bukan jadwal tetap. Jendela 05:00–23:00 WITA serta headway 60 menit juga asumsi yang harus dicek ke operator.

Empat transfer tersimpan hanya jika `ST_DWithin` lolos batas: rel–feri 450 m, feri–bus 450 m, bus–TMD Mengwi dan Ubung 300 m. Seluruh waktu keberangkatan rute ditafsirkan pada zona lokal rute (WIB Ketapang, WITA Bali); jam tiba ditampilkan pada zona tujuan.
