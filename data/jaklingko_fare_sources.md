# Sumber & Verifikasi Aturan Tarif Integrasi JakLingko

Dokumen ini mencatat verifikasi aturan perhitungan **Tarif Integrasi JakLingko** pada wilayah `jabodetabek` (`apps/api/src/services/fare.service.js`) beserta keterbatasan estimasinya.

## Sumber Utama

- **Operator:** PT JakLingko Indonesia — FAQ Tarif Integrasi
- **URL:** https://jaklingkoindonesia.co.id/faq-tarif-integrasi
- **Tanggal akses / verifikasi:** 5 Desember 2026
- **Status metadata (`data_sources`):** `partial` (aturan tarif terverifikasi dari operator, sedangkan jarak dan durasi perjalanan di aplikasi tetap bersifat estimasi).

## Ringkasan Aturan Terverifikasi

1. **Formula tarif terpadu:** `Rp2.500 + Rp250/km`, dengan plafon maksimal **`Rp10.000`** per perjalanan terpadu (dan hanya diterapkan jika lebih murah daripada tarif reguler moda-moda yang memenuhi syarat).
2. **Moda yang memenuhi syarat (minimal 2 moda berbeda dalam satu rantai berurutan):**
   - **TransJakarta BRT** (koridor BRT `1`–`14` beserta lintas/ekspres BRT terkait)
   - **MRT Jakarta** (`M`)
   - **LRT Jakarta** (`LJ`)
3. **Moda di luar cakupan & pemutusan rantai:**
   - **Mikrotrans**, **bus non-BRT / TransJabodetabek** (seperti `P11`), **LRT Jabodebek** (`CB`/`BK`), dan **KCI / KRL Commuter Line** (termasuk KA Bandara) **belum termasuk** dalam skema tarif integrasi.
   - Jika moda di luar cakupan berada di antara dua moda yang memenuhi syarat, rantai integrasi **terputus** dan tiap rantai dievaluasi terpisah.
4. **Jendela waktu 180 menit:**
   - Dihitung sejak **tap-out pertama** (akhir leg moda eligible pertama) sampai **tap-out terakhir** (akhir leg moda eligible terakhir dalam rantai).
   - Oleh karena itu, waktu tunggu dan waktu tempuh pada leg eligible **pertama** tidak dihitung ke dalam jendela 180 menit; yang dihitung adalah durasi transfer jalan kaki antar-leg serta waktu tunggu + tempuh seluruh leg eligible berikutnya.
   - Jika melewati 180 menit, integrasi berakhir dan moda berikutnya dihitung dengan tarif reguler.

## Perbedaan Antar Sumber (Catatan Rekonsiliasi)

- Pemberitaan terkait pernyataan Kementerian Perhubungan (Juni 2026) sempat menyebut pengumpan/Mikrotrans ikut dalam integrasi, namun implementasi Nusantra mengacu secara konsisten pada **FAQ resmi operator PT JakLingko Indonesia** yang menyatakan Mikrotrans, bus non-BRT, dan KCI/KRL belum masuk dalam skema tarif integrasi.

## Pemeriksaan Kewajaran dengan Contoh Resmi

FAQ PT JakLingko Indonesia mencantumkan contoh perjalanan:
- **Rute contoh resmi:** MRT Lebak Bulus → TransJakarta (Galunggung) → LRT Jakarta (Kelapa Gading)
  - Tarif normal menurut FAQ: **Rp22.500**
  - Tarif integrasi menurut FAQ: **Rp9.250**
- **Hasil estimasi Nusantra (`Lebak Bulus Grab` → `LRT Pegangsaan Dua` via MRT `M` + TJ `4` + LRT `LJ`):**
  - Tarif normal: **Rp22.500**
  - Tarif integrasi: **Rp9.158** (selisih **Rp92**)

Contoh resmi ini digunakan semata-mata sebagai **pemeriksaan kewajaran (sanity check)**, **bukan titik kalibrasi** untuk menyetel konstanta atau pembulatan. Selisih Rp92 wajar terjadi karena kemungkinan perbedaan halte perantara yang dipilih pada contoh FAQ serta sifat estimasi jarak segmen di database Nusantra (jarak antar-halte / PostGIS).

## Keterbatasan Estimasi

1. **Jarak:** menggunakan akumulasi `distance_km` dari tabel `route_stops` (atau fallback haversine antar-koordinat perhentian bila jarak kosong), bukan jarak argo/gate aktual sistem ticketing JakLingko.
2. **Durasi jendela 180 menit:** diturunkan dari estimasi jalan kaki transfer, rata-rata headway/2, dan rata-rata waktu antar-perhentian, bukan stempel waktu tap-in/tap-out kartu uang elektronik atau aplikasi sebenarnya.
3. **Prasyarat pembayaran di lapangan:** tarif integrasi hanya berlaku bila penumpang menggunakan aplikasi JakLingko atau Kartu Uang Elektronik (KUE) yang sudah teraktivasi pada reader JakLingko.
