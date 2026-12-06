# Sumber & Status Verifikasi Aturan Tarif Transit TransJakarta

Dokumen ini mencatat sumber verifikasi sebagian terkait aturan pembayaran ulang saat transit antar-rute TransJakarta (`apps/api/src/services/routing/summarize/legFares.js`) serta pertanyaan verifikasi yang masih terbuka.

## Sumber

- **Operator:** PT Transjakarta (akun resmi X, balasan layanan pelanggan)
- **URL:** https://x.com/PT_Transjakarta/status/2051357781819899921
- **Tanggal akses:** 6 Desember 2026
- **Status metadata (`data_sources`):** `partial` (sumber berupa balasan layanan pelanggan di media sosial, bukan SK tarif atau dokumen kebijakan tertulis).

## Ringkasan Informasi dari Sumber

1. **Transit BRT → BRT dalam area berbayar:** penumpang yang berpindah halte/koridor BRT tanpa tap-out (tetap berada di dalam area berbayar halte) **tidak dikenakan tarif lagi**.
2. **Keluar area berbayar / transit non-BRT & Mikrotrans:** jika penumpang keluar halte untuk transit atau berpindah ke/dari rute **non-BRT** maupun **Mikrotrans**, penumpang wajib **tap-out dan tap-in lagi** sehingga tarif dihitung ulang.

## Perilaku Saat Ini di Nusantra

- Angka tarif model saat ini **belum diubah** sebelum verifikasi final dari dokumen kebijakan operator selesai.
- Untuk keterbukaan kepada pengguna, apabila leg TransJakarta mendapat tarif `Rp0` melalui aturan transfer internal pada:
  1. transit yang melibatkan rute non-BRT (seperti TransJabodetabek `P11`, dideteksi lewat `isTransJakartaBrtRoute`), atau
  2. transit yang melalui segmen jalan kaki (`type: 'transfer'`, bukan perpindahan di halte/stop yang sama),
  rute ditandai `fare_estimated: true` dan menambahkan peringatan `"Tarif transit TransJakarta perkiraan; cek aturan tap-out di halte"`.
- Transit `BRT → BRT` pada halte/stop yang sama tidak ditandai sebagai tidak pasti.

## Keterbatasan Sumber

- Sumber adalah balasan layanan pelanggan di X, bukan dokumen kebijakan resmi atau daftar halte transit berbayar per titik.
- Tabel `transfers` di database saat ini tidak memiliki penanda eksplisit apakah suatu tautan jalan kaki berada di dalam jembatan/area berbayar (seperti jembatan CSW/ASEAN) atau mengharuskan penumpang keluar gate.

## Daftar Pertanyaan Verifikasi Terbuka

1. **Transit `P11` (TransJabodetabek) → koridor BRT:** apakah pindah antara `P11` dan koridor BRT di halte terintegrasi (mis. Blok M, Cawang, Pancoran) berada di dalam area berbayar (Rp0) atau wajib tap-out dan bayar ulang?
2. **Tarif aktual `P11` saat ini:** mengingat wacana/penyesuaian tarif TransJabodetabek 2026, berapa tarif resmi `P11` terkini dan apakah tarif pagi `05:00–07:00` WIB (`Rp2.000`) berlaku pada `P11`?
3. **Transfer jalan kaki `> 0 m` antar-halte TransJakarta:** tautan jalan kaki mana saja di jaringan yang benar-benar berada di dalam area berbayar tanpa tap-out (jembatan penghubung internal) versus harus keluar gate dan tap-in lagi?
