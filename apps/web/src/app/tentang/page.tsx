'use client';
import { readApiJson, isSourceMetadata } from '../../lib/contracts';

import { lookup } from '@transit/shared';

import type { SourceMetadata } from '../../types/pages';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import OfflineBanner from '../../components/OfflineBanner';
import ThemeToggle from '../../components/ThemeToggle';
import { ErrorState, SkeletonCardList } from '../../components/StateFeedback';
import { SUPPORTED_REGION_CODES } from '../../hooks/useUnifiedNetwork';
import { API_URL } from '../../lib/transitMeta';

const MODE_DESCRIPTIONS_BY_REGION = {
  jabodetabek: [
    {
      key: 'krl',
      label: 'KRL Commuter Line & KA Bandara',
      unit: 'stasiun',
      badgeClass: 'bg-transit-krl text-white',
      details:
        'KRL Bogor Line (Jakarta Kota – Bogor) + Cabang Nambo, KRL Cikarang Line (via Manggarai & Pasar Senen; Stasiun Karet tutup sementara), KRL Rangkasbitung Line (termasuk Stasiun Jatake), KRL Tangerang Line, KRL Tanjung Priok / Pink Line (JIS satu arah barat), dan KA Bandara Soekarno-Hatta (pola reguler 6 stasiun).',
    },
    {
      key: 'transjakarta',
      label: 'TransJakarta',
      unit: 'halte',
      badgeClass: 'bg-transit-tj text-white',
      details:
        'Koridor utama BRT 1–14 (termasuk AMARI 24 jam), rute lintas koridor dari seed GTFS (cakupan sebagian, belum mencakup seluruh Non-BRT atau Mikrotrans), ditambah rute TransJabodetabek P11 (Bogor – Blok M).',
    },
    {
      key: 'mrt',
      label: 'MRT Jakarta',
      unit: 'stasiun',
      badgeClass: 'bg-transit-mrt text-white',
      details:
        'Jalur Utara–Selatan Fase 1 (Lebak Bulus Grab – Bundaran HI Bank DKI). Fase 2A belum dimasukkan karena belum beroperasi penuh.',
    },
    {
      key: 'lrt',
      label: 'LRT Jabodebek & LRT Jakarta',
      unit: 'stasiun',
      badgeClass: 'bg-transit-lrt text-white',
      details:
        'LRT Jabodebek Cibubur Line & Bekasi Line (berbagi 8 stasiun trunk Dukuh Atas – Cawang) serta LRT Jakarta Fase 1A (Pegangsaan Dua – Velodrome). Routing dan transfer Fase 1B ditunda karena operasi komersial belum terverifikasi; lokasi infrastrukturnya tetap dapat dicari.',
    },
    {
      key: 'bus_bodetabek',
      label: 'Bus Bodetabek',
      unit: 'halte',
      badgeClass: 'bg-transit-bus-bodetabek text-white',
      details:
        'Bus perkotaan Bodetabek non-JakLingko dengan tarif terpisah per operator: Bus Tayo Tangerang K1–K4 (Rp2.000), BisKita Trans Depok K1 Terminal Depok–LRT Harjamukti (Rp0 per Des 2026; rencana Rp6.000 Jan 2027), BisKita Trans Bekasi Patriot K1 Summarecon–Pasar Alam Vida (Rp6.000), Trans Beken Bekasi K1 Terminal Bekasi–Harapan Indah (Rp4.500), BisKita Trans Wibawa Mukti Kab. Bekasi WB-K1 Stasiun Cikarang–LRT Jatimulya (Rp4.300 per Nov 2026), dan BisKita Trans Pakuan Bogor K1/K2/K5/K6 (Rp4.000; rencana Rp5.000 Jan 2027).',
    },
    {
      key: 'ka_lokal',
      label: 'KA Lokal (Merak, Pangrango, Walahar & Siliwangi)',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details:
        'Kereta lokal lanjutan non-JakLingko berjadwal terbatas (cek jadwal pasti & pesan tiket di Access by KAI): Commuter Line Merak LM Rangkasbitung–Serang–Merak (11 stasiun, Rp3.000, 05:05–23:10 WIB, 7x PP/hari), KA Pangrango PG Bogor Paledang–Sukabumi (10 stasiun, Ekonomi mulai Rp45.000 / Eksekutif lebih tinggi, 05:10–21:40 WIB, 4x PP/hari, transit via Skybridge Stasiun Bogor), Commuter Line Walahar LW Cikarang–Purwakarta (10 stasiun, Rp4.000, 05:05–20:20 WIB, 5x PP/hari, transit Stasiun Cikarang), dan KA Siliwangi SL Sukabumi–Cianjur–Cipatat (9 stasiun, tarif zona PSO Rp3.000 Barat / Rp2.000 Timur / Rp5.000 lintas Cianjur, 05:15–21:45 WIB, 3x PP/hari, transit Stasiun Sukabumi).',
    },
    {
      key: 'whoosh',
      label: 'Kereta Cepat Whoosh',
      unit: 'stasiun',
      badgeClass: 'bg-transit-whoosh text-white',
      details:
        'Kereta Cepat Whoosh KCIC koridor Halim – Karawang – Padalarang – Tegalluar Summarecon (terhubung skybridge ke LRT Jabodebek Halim; estimasi tarif dinamis Premium Economy Rp125.000–Rp250.000, kisaran Rp150.000–Rp350.000 Halim–Bandung, operasional 06:00–21:00 WIB; gerbang boarding dibuka 30 mnt & ditutup 5 mnt sebelum berangkat). Pesan tiket di ticket.kcic.co.id / aplikasi Whoosh.',
    },
  ],
  bandung_raya: [
    {
      key: 'ka_lokal',
      label: 'Commuter Line Bandung Raya, Garut, Pantura, Priangan Timur & Lintas Jawa',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details:
        'Commuter Line Bandung Raya relasi Padalarang – Cicalengka (13 stasiun aktif + Stasiun Andir pass-through, tarif flat Rp5.000), Commuter Line Garut Purwakarta – Padalarang (10 stasiun, acuan Rp8.000) & Cicalengka – Cibatu – Garut (9 stasiun, acuan Rp6.000), KA Gunungjati / Cakrabuana Pantura Gambir – Cirebon (7 stasiun, Ekonomi acuan mulai Rp150.000), KA Pangandaran Priangan Timur Bandung – Banjar (8 stasiun, Ekonomi acuan mulai Rp100.000), serta penghubung lintas Pulau Jawa menuju Yogyakarta–Solo: KA Lodaya LD Bandung – Banjar – Kroya – Yogyakarta – Solo Balapan (16 stasiun, ~475 mnt, Ekonomi acuan mulai Rp270.000) dan KA Fajar Utama Solo FU Pasar Senen – Cirebon – Purwokerto – Kroya – Yogyakarta – Solo Balapan (14 stasiun, ~465 mnt, Ekonomi acuan mulai Rp370.000; pesan tiket di Access by KAI).',
    },
    {
      key: 'mjt',
      label: 'Metro Jabar Trans (MJT)',
      unit: 'halte',
      badgeClass: 'bg-transit-mjt text-white',
      details:
        '6 koridor utama K1–K6 dua arah (Leuwipanjang–Soreang, Alun-Alun Bandung–Kota Baru Parahyangan, BEC–Baleendah, Leuwipanjang–Dipatiukur, Dipatiukur–Jatinangor, Leuwipanjang–Majalaya) serta 2 koridor Feeder MJT FD1 (Simpang Soetta Kiaracondong–Pasar Baru ABC) & FD2 (Cicadas–Elang/Plaza Telkom Rajawali), tarif flat umum Rp4.900 dengan integrasi gratis Rp0 antar-MJT selama 120 menit.',
    },
    {
      key: 'tmb',
      label: 'Trans Metro Bandung (TMB)',
      unit: 'halte',
      badgeClass: 'bg-transit-tmb text-white',
      details:
        '5 koridor utama Dishub Kota Bandung (K1 Cibiru–Cibeureum, K2 Cicaheum–Cibeureum, K3 Cicaheum–Sarijadi, K4 Antapani–Leuwipanjang, K5 Antapani–Stasiun Hall; 223 halte unik OSM), tarif resmi Rp3.000 non-tunai QRIS / Rp4.000 tunai, operasional 05:30–17:30 WIB, non-JakLingko & tidak termasuk integrasi gratis 120 menit MJT.',
    },
    {
      key: 'whoosh',
      label: 'Whoosh & KA Feeder Whoosh',
      unit: 'stasiun',
      badgeClass: 'bg-transit-whoosh text-white',
      details:
        'Kereta Cepat Whoosh ruas Padalarang – Tegalluar Summarecon (estimasi Rp75.000) serta KA Feeder Whoosh Padalarang – Cimahi – Bandung (~19 mnt, Rp0 gratis khusus pemegang tiket Whoosh, 06:00–21:30 WIB).',
    },
    {
      key: 'trans_cirebon',
      label: 'BRT Trans Cirebon',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-cirebon text-white',
      details:
        'Koridor 2 (loop Terminal Harjamukti – Pasar Harjamukti – CSB Mall – Grage Mall – PGC – Keraton Kacirebonan, 44 halte OSM rel/19526732), tarif flat umum Rp5.000 (non-JakLingko & non-integrasi MJT 120 mnt), 06:00–18:00 WIB. Catatan: operasional sempat dihentikan sementara oleh Dishub Kota Cirebon sejak Jan 2026 untuk penataan BLUD.',
    },
    {
      key: 'damri',
      label: 'DAMRI Bandara Kertajati & Regional Jawa Barat',
      unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details:
        '4 rute bandara dari BIJB Kertajati ke Bandung Leuwipanjang (Rp80.000), Cirebon Harjamukti (Rp80.000), Kuningan Kertawangunan (Rp100.000), dan Indramayu Sindang (Rp60.000; 03:00–21:00 WIB), serta 2 rute regional Jawa Barat: Stasiun Banjar ↔ Terminal Pangandaran (DM-PND, estimasi Rp80.000, 05:00–19:00 WIB) dan Terminal Leuwipanjang Bandung ↔ Terminal Ciakar Sumedang via Tol Cisumdawu (DM-SMD, estimasi Rp40.000, 05:00–20:00 WIB). Cek jadwal & pesan tiket di DAMRI Apps; non-JakLingko & non-integrasi MJT 120 mnt.',
    },
  ],
  semarang_raya: [
    {
      key: 'ka_lokal',
      label: 'Rel Jawa Tengah (Joglosemarkerto, Kaligung, dan Kedung Sepur)',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details:
        'Joglosemarkerto melayani Purwokerto–Solo Balapan via Semarang, dan Kaligung melayani Cirebon–Semarang Tawang. Kedung Sepur melayani 13 stasiun antara Weleri dan Ngrombo dengan empat perjalanan per hari dan tarif Rp10.000.',
    },
    {
      key: 'trans_semarang',
      label: 'Trans Semarang (Koridor Utama K1 & K2)',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-semarang text-white',
      details:
        '2 koridor utama BLU UPTD Trans Semarang yang terpetakan di OpenStreetMap: TS-K1 (Terminal Mangkang – Pasar Bulu/Imam Bonjol – Balaikota – Simpang Lima – Terminal Penggaron) dan TS-K2 (Terminal Sisemut Ungaran – Balaikota – Stasiun Tawang – Terminal Terboyo; 175 halte unik OSM). Tarif resmi non-tunai Rp3.500 (tunai Rp4.000; pelajar/mahasiswa/KIA/lansia/veteran/disabilitas gratis/khusus), operasional utama 05:30–17:45 WIB (hingga ~20:00 WIB di K1 & K2), non-JakLingko & non-MJT 120 menit. Koridor K3–K8 belum terpetakan di OSM.',
    },
    {
      key: 'trans_jateng',
      label: 'BRT Trans Jateng Kedungsepur (K1–K3)',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-jateng text-white',
      details:
        '3 koridor aglomerasi Balai Transjateng Dishub Prov. Jawa Tengah di OSM: TJG-K1 (Stasiun Tawang / TIC Semarang – Stasiun Poncol – Ungaran – Terminal Bawen), TJG-K2 (Terminal Mangkang – Kaliwungu – Kendal – Terminal Bahurekso – Stasiun Weleri), dan TJG-K3 (Terminal Penggaron – Mranggen – Tegowanu – Terminal Gubug – Terminal Godong Grobogan; 211 halte unik OSM). Tarif resmi umum Rp4.000 (tarif khusus pelajar/buruh/veteran/disabilitas/lansia Rp2.000), operasional 05:30–17:45 WIB, terhubung langsung ke Stasiun Tawang, Poncol, & Weleri.',
    },
    {
      key: 'trans_banyumas',
      label: 'Trans Banyumas (Purwokerto/Banyumas K2 & K3)',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-banyumas text-white',
      details:
        '2 koridor inti Purwokerto–Baturraden dirakit dari 22 node highway=bus_stop/bus_station OSM nyata: TBM-K3 (Terminal Bulupitu – RSUD Margono – Pasar Wage – Kebondalem – Alun-Alun – Pasar Pon – Halte Stasiun Purwokerto 51 m) & TBM-K2 (Purwokerto – RS Wijayakusuma – Kampus UNSOED – Terminal Baturraden). Tarif reguler umum Rp3.900 cashless (khusus Rp2.000; promo HUT ke-5 Rp0 gratis 6–31 Des 2026 wajib tap-in e-money), 05:15–19:00 WIB, non-JakLingko & non-MJT 120 menit.',
    },
  ],
  diy_solo: [
    {
      key: 'ka_lokal',
      label: 'Prameks, Batara Kresna, dan KA Bandara Adi Soemarmo',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: 'Prameks melayani Yogyakarta–Kutoarjo dan satu perjalanan per arah hingga Kebumen. Batara Kresna menghubungkan Purwosari dan Wonogiri dengan tarif Rp4.000. KA Bandara Adi Soemarmo melayani Solo, Madiun, dan Caruban dengan tarif berjenjang Rp7.000–Rp40.000.',
    },
    {
      key: 'krl_diy',
      label: 'KRL Yogyakarta–Palur',
      unit: 'stasiun',
      badgeClass: 'bg-transit-krl-diy text-white',
      details:
        'KRL Commuter Line KAI Commuter relasi Yogyakarta – Lempuyangan – Maguwo – Klaten – Purwosari – Solo Balapan – Solo Jebres – Palur (13 stasiun), tarif flat Rp8.000, operasional 04:55–22:55 WIB.',
    },
    {
      key: 'ka_yia',
      label: 'KA Bandara YIA',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-yia text-white',
      details:
        'KA Bandara YIA Reguler relasi Yogyakarta – Wates – Bandara Internasional Yogyakarta (3 stasiun), tarif reguler Rp20.000, operasional 04:20–21:30 WIB.',
    },
    {
      key: 'trans_jogja',
      label: 'Trans Jogja',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-jogja text-white',
      details:
        '10 koridor utama Dishub DIY (1A, 1B, 2A, 2B, 3A, 3B, 4A, 4B, 8, 10) terhubung ke Stasiun Yogyakarta, Lempuyangan, dan Maguwo, tarif flat non-tunai Rp2.700, operasional 05:30–20:30 WIB.',
    },
    {
      key: 'batik_solo_trans',
      label: 'Batik Solo Trans (BST K1–K5)',
      unit: 'halte',
      badgeClass: 'bg-transit-batik-solo-trans text-white',
      details:
        '5 koridor utama Dishub Kota Surakarta / Teman Bus yang terpetakan di OSM (BST-K1 Palur–Bandara Adi Soemarmo, BST-K2 Palur–Purwosari via Solo Balapan, BST-K3 Kartasura–Taman Lansia, BST-K4 Kartasura–Palur via Tirtonadi, BST-K5 Kartasura–Simpang Sidan; 357 halte unik OSM) terhubung langsung ke Stasiun Solo Balapan, Purwosari, Solo Jebres, & Palur. Tarif resmi umum Rp3.700 cashless (khusus Rp2.000, disabilitas gratis; rencana Rp4.000 Jan 2027), 05:00–21:00 WIB, non-JakLingko & non-MJT 120 menit.',
    },
  ],
  surabaya_raya: [
    {
      key: 'suroboyo_bus',
      label: 'Suroboyo Bus',
      unit: 'halte',
      badgeClass: 'bg-transit-suroboyo-bus text-white',
      details: 'Segmen Terminal Purabaya–Rajawali tersedia dua arah dengan 46 halte OpenStreetMap. Tarif umum Rp5.000. Tarif pelajar dan mahasiswa Rp2.500.',
    },
    {
      key: 'trans_jatim',
      label: 'Trans Jatim reguler (K1–K3)',
      unit: 'halte',
      badgeClass: 'bg-transit-trans-jatim text-white',
      details: '55 halte OpenStreetMap pada arah Porong → Bunder (K1), Kertajaya → Dukuh Menanggal (K2), dan Kertajaya → Bunder (K3). Tarif umum Rp5.000. Tarif pelajar dan santri Rp2.500.',
    },
    {
      key: 'ka_lokal',
      label: 'Kereta lokal, komuter, dan lintas Jawa Timur',
      unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details:
        'Sancaka, Ambarawa Ekspres, Penataran, Probowangi, dan Jenggala terhubung dengan layanan GAPEKA 2026. Dhoho melayani Surabaya → Kediri → Blitar → Malang via Kertosono, Supas melayani Surabaya–Pasuruan, Blorasura melayani Surabaya–Cepu, dan Pandanwangi melayani Jember–Ketapang.',
    },
  ],
  bali: [
    { key: 'trans_metro_dewata', label: 'Trans Metro Dewata K1–K5', unit: 'halte',
      badgeClass: 'bg-transit-tmd text-white',
      details: '265 platform OSM pada K1–K5; K6 belum terpetakan. Tarif umum Rp4.400 dan integrasi antarkoridor 180 menit. Jam layanan WITA.' },
    { key: 'trans_sarbagita', label: 'Trans Sarbagita TS1', unit: 'halte',
      badgeClass: 'bg-transit-sarbagita text-white',
      details: '29 platform OSM pada arah GOR Ngurah Rai → GWK. Program gratis Rp0 sejak 9 November 2026, wajib tap kartu; tarif dasar Rp4.400. Arah balik belum terpetakan.' },
    { key: 'kapal_feri', label: 'Feri Ketapang–Gilimanuk', unit: 'pelabuhan',
      badgeClass: 'bg-transit-kapal-feri text-white',
      details: 'Dua pelabuhan dan dua arah lintasan OSM. Tarif acuan pejalan kaki ASDP Rp11.100 (estimasi); cek Ferizy.' },
    { key: 'bus_antarkota', label: 'Bus Gilimanuk–Mengwi–Ubung', unit: 'terminal',
      badgeClass: 'bg-transit-bus-antarkota text-white',
      details: 'Tiga terminal OSM. Harga acuan Sehati Rp55.000 (estimasi, harga dinamis); cek jadwal operator.' },
  ],
  sumbagsel: [
    { key: 'ka_lokal', label: 'KA Rajabasa, Kuala Stabas & Bukit Serelo', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: 'Tiga KA PSO GAPEKA 2026 di Divre III/IV: Ekspres Rajabasa Kertapati–Tanjungkarang (Rp32.000), Kuala Stabas Tanjungkarang–Baturaja (Rp30.000), dan Bukit Serelo Kertapati–Lubuk Linggau (Rp32.000). 40 stasiun unik; Tanjungrambang belum dipetakan.' },
    { key: 'kapal_feri', label: 'Feri Merak–Bakauheni', unit: 'pelabuhan',
      badgeClass: 'bg-transit-kapal-feri text-white',
      details: 'Dua pelabuhan OSM (Merak dan Dermaga 2 Bakauheni) dengan lintasan 27,4 km. Tarif acuan pejalan kaki ASDP Rp22.700 (estimasi); cek Ferizy.' },
    { key: 'damri', label: 'DAMRI Bakauheni–Tanjung Karang', unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details: 'Terminal Pelabuhan Bakauheni dan Pool DAMRI Tanjung Karang (75 km). Tarif flat Rp70.000 arah Bakauheni ke Tanjung Karang (estimasi); halaman operator mencantumkan Rp55.000 arah balik.' },
    { key: 'lrt', label: 'LRT Sumatera Selatan', unit: 'stasiun',
      badgeClass: 'bg-transit-lrt text-white',
      details: '13 stasiun dari DJKA sampai Bandara SMB II dengan dua arah OSM. Tarif Rp5.000 antar-stasiun non-bandara dan Rp10.000 bila naik/turun di bandara; operasional 05:05–20:43 WIB.' },
  ],
  sumbar: [
    { key: 'ka_lokal', label: 'Pariaman, Minangkabau Ekspres & Lembah Anai', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: '20 stasiun OSM; GAPEKA 2026 memuat 28 perjalanan per hari. Varian Padang-Naras dipisahkan; Minangkabau tidak berhenti di Lubuk Buaya. Tarif Pariaman Rp5.000, Pulau Aie-BIM Rp10.000, Lembah Anai Rp3.000/Rp5.000 hanya pada pasangan terverifikasi. Jam perhentian Berh/Sb tanpa angka ditandai estimasi. Sumbar belum terhubung ke jaringan antarpulau; Trans Padang masih coverage gap.' },
  ],
  riau: [
    { key: 'trans_metro_pekanbaru', label: 'Trans Metro Pekanbaru K1', unit: 'halte',
      badgeClass: 'bg-transit-tmp text-white',
      details: '27 halte OSM arah Pandau - Ramayana STC, tarif umum Rp4.000. Arah balik dan koridor lain belum memiliki urutan halte terverifikasi. Jadwal dan waktu tunggu belum terverifikasi. Riau belum terhubung ke region lain.' },
  ],
  sumut: [
    { key: 'ka_bandara', label: 'KA Bandara Kualanamu - Medan', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-bandara text-white',
      details: '24 perjalanan Railink dua arah pada 5 stasiun, tarif flat Rp50.000. Jadwal per jam mengikuti GAPEKA 2026; waktu berhenti stasiun antara ditandai estimasi.' },
    { key: 'ka_lokal', label: 'Sribilah, Putri Deli, Siantar Ekspres, Sri Lelawangsa & Datuk Belambangan', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: '32 stasiun unik, 7 rute, dan 56 perjalanan GAPEKA 2026. Sribilah Ekonomi Rp60.000 (estimasi, rentang kelas di pricing_details); Putri Deli Rp27.000; Siantar Ekspres Rp22.000; Sri Lelawangsa Rp2.000-7.000; Datuk Belambangan tarif belum tersedia. Pemberhentian tanpa jam eksplisit ditandai estimasi.' },
  ],
  aceh: [
    { key: 'ka_lokal', label: 'Cut Meutia Kutablang - Muara Satu', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: '6 stasiun dan 8 perjalanan fakultatif GAPEKA 2026, tarif Rp2.000. Layanan sempat berhenti pascabanjir; jadwal mengikuti terbitan Dishub Aceh dan ditandai estimasi. Aceh belum terhubung ke region lain.' },
  ],
  kalbar: [
    { key: 'damri', label: 'DAMRI Sei Ambawang–Palangka Raya', unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details: 'ALBN Sei Ambawang ↔ Terminal W.A. Gara, tarif acuan Rp725.000 (redBus/DAMRI 2026, fare_estimated). Terhubung ke Kalteng via DAMRI; tanpa route_shapes.' },
  ],
  kalteng: [
    { key: 'damri', label: 'DAMRI Palangka Raya–Sampit/Banjarmasin', unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details: 'W.A. Gara ↔ Sampit Rp130.000, ↔ Terminal KM 6 Banjarmasin Rp195.000 (fare_estimated). Transfer ≤450 m ke Trans Banjarbakula di KM6; tanpa route_shapes.' },
  ],
  kaltim: [
    { key: 'bacitra', label: 'Bacitra Balikpapan', unit: 'halte',
      badgeClass: 'bg-transit-bacitra text-white',
      details: 'K1 Semayang–Sepinggan, K2A Batu Ampar–MT Haryono, K2B Batu Ampar–Ahmad Yani. Tarif Rp4.500/Rp2.000 berlaku 6 Des 2026 (PMK 79/2026). Jam 05:30–20:20 WITA. Integrasi transfer 90 menit. Tanpa route_shapes (OSM kosong).' },
    { key: 'damri', label: 'DAMRI Balikpapan–IKN/Samarinda/Banjarmasin', unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details: 'Batu Ampar ↔ IKN Rp43.000, ↔ Samarinda Rp160.000, ↔ Banjarmasin Rp310.000 (redBus 2026, fare_estimated). Tanpa transfer ke jaringan lain (jarak terminal >450 m).' },
  ],
  kalsel: [
    { key: 'trans_banjarbakula', label: 'Trans Banjarbakula', unit: 'halte',
      badgeClass: 'bg-transit-trans-banjarbakula text-white',
      details: 'Subset koridor 1B Gambut Barakat–Taman Siring dan koridor 3 Terminal KM6. Tarif Rp5.000, integrasi 90 menit. 215 pemberhentian resmi (temanbus); subset terverifikasi Nominatim. Tanpa route_shapes.' },
  ],
  sulsel: [
    { key: 'ka_lokal', label: 'KA Perintis Trans-Sulawesi', unit: 'stasiun',
      badgeClass: 'bg-transit-ka-lokal text-white',
      details: 'KA Lontara (Mandai–Garongkong, 10 stasiun) dan KA Andalan Celebes (Mangilu–Garongkong via Labakkang, 7 stasiun). Tarif subsidi Rp5.000–Rp10.000 (estimasi); jendela layanan WITA bertanda estimasi; 11 stasiun terverifikasi OSM API v0.6; tanpa route_shapes.' },
    { key: 'trans_sulsel', label: 'Trans Sulsel (Mamminasata)', unit: 'halte',
      badgeClass: 'bg-transit-trans-sulsel text-white',
      details: 'Subset simpul terverifikasi K1 Panakkukang–Galesong, K2 Unhas–Bandara Sultan Hasanuddin–Stasiun Mandai (transfer rel↔bus 80 m ke KA Lontara), K4 Cappa Bungayya–Pelabuhan Soekarno-Hatta, dan K5 Unhas Tamalanrea–Teknik Gowa. Tarif umum Rp4.600 (non-tunai); jam 05:30–21:00 WITA (headway estimasi 15 mnt); tanpa route_shapes.' },
    { key: 'damri', label: 'DAMRI Bandara & Regional Sulsel', unit: 'terminal',
      badgeClass: 'bg-transit-damri text-white',
      details: 'DAMRI Bandara Sultan Hasanuddin ↔ Pantai Losari (Rp40.000 estimasi, transfer bus↔bus ke Trans Sulsel di Bandara 60 m & Losari 80 m) dan DAMRI Terminal Daya Makassar ↔ Terminal Induk Parepare (Rp70.000 estimasi). Jadwal WITA bertanda estimasi; tanpa route_shapes.' },
  ],
  sulut: [
    { key: 'trans_manado', label: 'Trans Manado (BTS Kemenhub)', unit: 'halte',
      badgeClass: 'bg-transit-trans-manado text-white',
      details: 'Subset simpul terverifikasi K1 Terminal Malalayang–Terminal Kalimas dan K2 Terminal Kalimas–Bandara Sam Ratulangi (berbagi fisik di Terminal Kalimas). Tarif acuan Rp6.000 dan integrasi koridor 90 menit masih estimasi; kebijakan pembayaran resmi belum terverifikasi; jam 05:00–21:00 WITA (headway 15 mnt estimasi); tanpa route_shapes.' },
  ],
  sulteng: [
    { key: 'trans_palu', label: 'Trans Palu (BRT / BTS)', unit: 'halte',
      badgeClass: 'bg-transit-trans-palu text-white',
      details: 'Subset simpul terverifikasi K4A Terminal Tipo–Taman GOR dan K4B Terminal Tipo–Bandara Mutiara SIS Al-Jufrie (berbagi fisik di Terminal Tipo & Palu Grand Mall). Tarif acuan Rp5.000; atribusi kebijakan resmi masih belum lengkap; jam 05:30–18:40/20:48 WITA (headway 20 mnt estimasi); tanpa route_shapes.' },
  ],
  sultra: [
    { key: 'kapal_feri', label: 'Feri ASDP Sulawesi Tenggara', unit: 'pelabuhan',
      badgeClass: 'bg-transit-kapal-feri text-white',
      details: 'ASDP Torobulu–Tampo (tarif pejalan kaki dewasa ~Rp31.000 estimasi, ~180 mnt) dan ASDP Amolengo–Labuan (~60 mnt, tarif belum tersedia). 4 pelabuhan feri terverifikasi OSM; jadwal WITA bertanda estimasi; 2 komponen terpisah; tanpa route_shapes.' },
  ],
};

const TENTANG_REGION_GROUPS = [
  { code: 'jabodetabek', label: 'Jabodetabek' },
  { code: 'bandung_raya', label: 'Bandung Raya / Jawa Barat' },
  { code: 'semarang_raya', label: 'Semarang Raya / Jawa Tengah' },
  { code: 'diy_solo', label: 'Yogyakarta–Solo' },
  { code: 'surabaya_raya', label: 'Surabaya Raya / Jawa Timur' },
  { code: 'bali', label: 'Bali / Sarbagita' },
  { code: 'sumbagsel', label: 'Sumatera Bagian Selatan' },
  { code: 'sumbar', label: 'Sumatera Barat' },
  { code: 'riau', label: 'Riau / Pekanbaru' },
  { code: 'sumut', label: 'Sumatera Utara' },
  { code: 'aceh', label: 'Aceh' },
  { code: 'kalbar', label: 'Kalimantan Barat' },
  { code: 'kalteng', label: 'Kalimantan Tengah' },
  { code: 'kaltim', label: 'Kalimantan Timur' },
  { code: 'kalsel', label: 'Kalimantan Selatan' },
  { code: 'sulsel', label: 'Sulawesi Selatan' },
  { code: 'sulut', label: 'Sulawesi Utara' },
  { code: 'sulteng', label: 'Sulawesi Tengah' },
  { code: 'sultra', label: 'Sulawesi Tenggara' },
];

const STATUS_BADGES = {
  verified: {
    label: 'Terverifikasi',
    cls: 'bg-status-success-bg text-status-success-fg',
    icon: 'check',
  },
  partial: {
    label: 'Sebagian / Estimasi',
    cls: 'bg-status-warning-bg text-status-warning-fg',
    icon: 'info',
  },
  assumed: {
    label: 'Asumsi',
    cls: 'border border-border bg-subtle text-foreground',
    icon: 'alert',
  },
};

function formatDateId(isoDate: string | null | undefined) {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

function StatusMiniIcon({ icon }: { icon: string }) {
  if (icon === 'check') {
    return (
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (icon === 'alert') {
    return (
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

export default function TentangPage() {
  const [meta, setMeta] = useState<SourceMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query = `?regions=${encodeURIComponent(SUPPORTED_REGION_CODES.join(','))}`;
    fetch(`${API_URL}/api/meta/sources${query}`)
      .then(async (res) => {
        const { ok, data: json } = await readApiJson(res, isSourceMetadata);
        if (!ok) throw new Error(json.error || 'Gagal memuat metadata sumber data.');
        return json;
      })
      .then((json) => {
        if (active) setMeta(json);
      })
      .catch(() => {
        if (active) {
          setError('Metadata sumber data langsung belum dapat dimuat dari server API.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const coverage = meta?.coverage;
  const sources = meta?.sources || [];

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — halaman informasi tetap dapat dibaca." />
      </div>

      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground shadow-control transition-[border-color] hover:border-primary lg:min-h-[38px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <ThemeToggle variant="segmented" />
      </header>

      <div className="space-y-5">
        {/* Ringkasan Aplikasi */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-pill bg-brand px-3 py-0.5 text-[11px] font-bold tracking-wide text-brand-ink">
              TENTANG APLIKASI
            </span>
            {meta?.last_verified_at && (
              <span className="text-[11px] font-medium text-label">
                Verifikasi data terakhir: {formatDateId(meta.last_verified_at)}
              </span>
            )}
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground">
            Nusantra
          </h1>
          <p className="mt-2 text-sm font-medium leading-relaxed text-foreground">
            Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Nusantra adalah web app ringan (PWA) yang berjalan di atas data jaringan statis lokal dan laporan kondisi dari sesama penumpang, tanpa bergantung pada API posisi kendaraan real-time resmi operator.
          </p>
          <div className="mt-3 rounded-control border border-border bg-muted px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <span className="font-bold text-foreground">Cakupan saat ini:</span> 15 wilayah aktif; tiga belas di antaranya terhubung melalui rel, feri, dan bus (termasuk bus antarkota Aceh-Medan-Pekanbaru serta DAMRI Kalimantan Barat–Tengah–Selatan) — <strong>Jabodetabek</strong> (KRL Commuter Line, KA Bandara, TransJakarta, MRT Jakarta, LRT Jabodebek, LRT Jakarta, Bus Bodetabek termasuk Trans Wibawa Mukti Kab. Bekasi, KA Lokal Merak/Pangrango/Walahar/Siliwangi, serta Kereta Cepat Whoosh), <strong>Jawa Barat / Bandung Raya</strong> (Commuter Line Bandung Raya, Commuter Line Garut Purwakarta–Padalarang &amp; Cicalengka–Cibatu–Garut, Kereta Cepat Whoosh &amp; KA Feeder Whoosh, Metro Jabar Trans K1–K6 + Feeder FD1/FD2 dengan integrasi gratis 120 menit, Trans Metro Bandung TMB K1–K5, KA Gunungjati / Cakrabuana Pantura hingga Cirebon, BRT Trans Cirebon Koridor 2, KA Pangandaran hingga Banjar, DAMRI Bandara Kertajati &amp; Regional Pangandaran/Sumedang, serta penghubung lintas Jawa KA Lodaya &amp; KA Fajar Utama Solo), <strong>Semarang Raya / Jawa Tengah</strong> (KA Joglosemarkerto lingkar Jateng Purwokerto–Tegal–Semarang–Solo Balapan, KA Kaligung Pantura Cirebon–Tegal–Semarang Tawang, Trans Semarang K1 &amp; K2, BRT Trans Jateng Kedungsepur K1 Bawen, K2 Kendal/Weleri, &amp; K3 Gubug/Godong, serta Trans Banyumas Purwokerto K2 &amp; K3), serta <strong>Yogyakarta–Solo</strong> (KRL Yogyakarta–Palur, KA Bandara YIA, Trans Jogja 10 koridor utama, dan Batik Solo Trans BST K1–K5), serta <strong>Surabaya Raya / Jawa Timur</strong> (KA Sancaka SC Yogyakarta–Surabaya Gubeng, KA Ambarawa Ekspres AE Semarang Tawang–Surabaya Pasarturi, Commuter Line Penataran PN Surabaya Kota–Malang, KA Probowangi PW Surabaya Gubeng–Ketapang, dan Commuter Line Jenggala JG Surabaya Pasarturi–Mojokerto). <strong>Bali / Sarbagita</strong> mencakup TMD K1-K5 dan TS1, dengan tarif integrasi 180 menit dan jam WITA. <strong>Sumatera Bagian Selatan</strong> mencakup KA Ekspres Rajabasa, KA Kuala Stabas, KA Bukit Serelo, feri Merak–Bakauheni, dan DAMRI Bakauheni–Tanjung Karang; Selat Sunda menghubungkan Jawa dan Sumatra. Sumatera Barat memiliki tiga layanan KA; region ini bersama Kalimantan Timur (Bacitra Balikpapan K1/K2A/K2B, DAMRI antarkota ke IKN/Samarinda/Banjarmasin) dan Kalimantan Selatan (Trans Banjarbakula subset 1B/3) belum terhubung ke jaringan Jawa-Sumatra bagian selatan-Bali. Tarif DAMRI Kalimantan ditandai estimasi. Perjalanan ke wilayah yang belum terhubung, moda udara, serta kota lain di Indonesia merupakan arah pengembangan (<em>akan datang</em>).
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Jadwal GAPEKA 2026 mencakup KA Ekonomi PSO Airlangga, Sri Tanjung, Kahuripan, Bengawan, Serayu, Kutojaya Selatan, dan Tawang Alun. Perencana memakai pemberhentian per nomor KA dan tarif PSO sesuai jarak lintas.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Sebelas KA komersial utama, termasuk Parahyangan, Purwojaya ke Cilacap, Argo Bromo Anggrek, Gajayana, dan Blambangan Ekspres, memakai 40 perjalanan reguler GAPEKA 2026. Delapan perjalanan fakultatif belum ditampilkan sebagai jadwal harian. Tarif komersial berubah menurut tanggal dan kelas; periksa harga serta kursi di Access by KAI.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Garis peta pada 89 rute (164 arah) termasuk feri mengikuti geometri rel atau jalan dari OpenStreetMap. Latar peta hanya menggambar shape terverifikasi; perjalanan ditampilkan pada segmen naik sampai turun. Leg yang belum memiliki geometri memakai penghubung antarhalte.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <span className="text-xs font-semibold text-label">
              Statistik &amp; sumber Jawa, Bali, Sumatra, dan Kalimantan (agregat 15 wilayah):
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Total Rute</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">
                {coverage ? `${coverage.total_routes} rute` : '—'}
              </dd>
            </div>
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Stasiun &amp; Halte</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">
                {coverage ? `${coverage.total_stops} titik` : '—'}
              </dd>
            </div>
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Tautan Transit</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">
                {coverage ? `${coverage.total_transfers} tautan` : '—'}
              </dd>
            </div>
          </dl>
        </section>

        <p className="text-sm leading-relaxed text-foreground">
          Cakupan wilayah menghitung rute aktif yang melayani perhentian setempat, termasuk rute dari wilayah lain.
          Tanpa rute berarti Belum tersedia. Satu rute berarti Koridor terbatas.
          Mulai dua rute berarti Cakupan parsial, atau Jaringan luas jika sedikitnya 8 rute melayani
          sedikitnya 100 perhentian berbeda. Label ini tidak menjamin cakupan lengkap, perjalanan dua arah,
          sambungan antarrute, atau kepastian jadwal dan tarif.
        </p>
        {/* Cakupan Lini (angka otomatis dari DB via /api/meta/sources?regions=) */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Cakupan Lini Saat Ini</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Angka moda di bawah adalah agregat Jawa, Bali, dan Sumatra; routing antarpulau tersedia melalui feri dan bus penghubung.
          </p>
          <div className="mt-3.5 space-y-5">
            {TENTANG_REGION_GROUPS.map((region) => (
              <div key={region.code} className="space-y-3">
                <h3 className="text-sm font-bold tracking-tight text-foreground">{region.label}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(lookup(MODE_DESCRIPTIONS_BY_REGION, region.code) || []).map((item) => {
                    const stats = coverage?.by_mode?.[item.key];
                    const summaryText = stats
                      ? `${stats.routes} rute · ${stats.stops} ${item.unit}`
                      : 'Memuat cakupan...';
                    return (
                      <article key={`${region.code}:${item.key}`} className="rounded-control bg-muted p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`rounded-pill px-2.5 py-0.5 text-[11px] font-bold ${item.badgeClass}`}>
                            {item.label}
                          </span>
                          <span className="text-xs font-semibold text-foreground">{summaryText}</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{item.details}</p>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Atribusi & Sumber Data Otomatis dari DB */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Sumber &amp; Atribusi Data</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Daftar di bawah dimuat langsung dari tabel metadata <code className="rounded bg-muted px-1 py-0.5 text-foreground">data_sources</code>. Peta dan koordinat memanfaatkan <strong>OpenStreetMap</strong> (&copy; OpenStreetMap contributors, ODbL) serta <strong>Wikidata</strong> (P625, CC0). Data GTFS TransJakarta bersumber dari <strong>PT Transportasi Jakarta</strong> (lisensi <strong>CC BY 4.0</strong>) dan TUMI Data Hub untuk proyek portofolio non-komersial.
          </p>
          <div className="mt-3 rounded-control border border-border bg-muted/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Cakupan &amp; tingkat keyakinan data:</strong> Wilayah aktif dapat berupa jaringan perkotaan luas, koridor terpilih, atau jaringan terisolasi; layanan tertunda (<em>deferred</em>) tidak dapat dirutekan. Status <strong>Terverifikasi</strong>, <strong>Estimasi</strong>, dan <strong>Tertunda</strong> berlaku terpisah per atribut (jadwal, interval, tarif, titik naik, dan jarak pindah) — tarif terverifikasi tidak berarti jadwal atau headway juga terverifikasi.
          </div>

          <div className="mt-4">
            {loading ? (
              <SkeletonCardList count={3} />
            ) : error ? (
              <ErrorState
                title="Metadata sumber belum termuat"
                message={error}
                onRetry={() => setReloadNonce((n) => n + 1)}
              />
            ) : (
              <div className="overflow-x-auto rounded-control border border-border">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Lini / Layanan</th>
                      <th className="px-3 py-2.5 font-semibold">Sumber &amp; Lisensi</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold">Verifikasi</th>
                      <th className="px-3 py-2.5 font-semibold">Dokumen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card text-foreground">
                    {sources.map((row) => {
                      const badge = lookup(STATUS_BADGES, row.status) || STATUS_BADGES.partial;
                      return (
                        <tr key={row.code}>
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-semibold text-foreground">{row.service_label}</div>
                            {row.coverage_notes && (
                              <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                {row.coverage_notes}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top text-muted-foreground">
                            <div>
                              {row.source_url ? (
                                <a
                                  href={row.source_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-foreground underline decoration-label underline-offset-2 hover:decoration-primary"
                                >
                                  {row.source_name}
                                </a>
                              ) : (
                                row.source_name
                              )}
                            </div>
                            {row.license && (
                              <div className="mt-0.5 text-[11px] text-label">{row.license}</div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 align-top">
                            <span
                              className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                            >
                              <StatusMiniIcon icon={badge.icon} />
                              <span>{badge.label}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 align-top text-muted-foreground">
                            {formatDateId(row.verified_at)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-[11px] text-label">
                            {row.doc_path || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Disclaimer Tarif, Jam Operasional & Estimasi Waktu */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Disclaimer Tarif, Jam Operasional &amp; Estimasi Waktu
          </h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              Seluruh tarif, jam operasional, dan durasi di aplikasi bersifat <strong>estimasi</strong> dan bukan jadwal ataupun penagihan resmi operator. Selalu cek aplikasi operator (C-Access, Access by KAI, Whoosh / ticket.kcic.co.id, DAMRI Apps, MRT-J, TJ: Transjakarta) untuk keberangkatan terakhir.
            </li>
            <li>
              Jam operasional memakai pola hari kerja (Senin–Jumat) dan akhir pekan (Sabtu–Minggu) dalam waktu lokal <strong>WIB (UTC+7)</strong> di Jawa atau <strong>WITA (UTC+8)</strong> di Bali; hari libur nasional mengikuti pola akhir pekan. Lini dengan tanda <strong>jam perkiraan</strong> tetap ditampilkan agar tidak memblokir rute secara keliru.
            </li>
            <li>
              Estimasi waktu tempuh dihitung dari durasi antar perhentian statis, estimasi jalan kaki transit, dan waktu tunggu rata-rata berbasis headway periode (<code className="rounded bg-muted px-1 py-0.5 text-foreground">headway / 2</code>), sehingga tidak mencerminkan kemacetan jalan raya atau gangguan operasional mendadak.
            </li>
            <li>
              Pada beberapa lintas (mis. KRL non-Bogor utama dan LRT Jabodebek), jarak antar stasiun dihitung dari koordinat PostGIS sehingga diberi tanda <strong>perkiraan</strong>. Tarif integrasi JakLingko (Rp2.500 + Rp250/km, maks. Rp10.000, batas 180 menit) dimodelkan untuk kombinasi minimal 2 moda TransJakarta BRT, MRT Jakarta, dan LRT Jakarta (tidak termasuk KRL, KA Bandara, LRT Jabodebek, maupun rute TransJakarta non-BRT/TransJabodetabek).
            </li>
          </ul>
        </section>

        {/* Cara Kerja Laporan Komunitas */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Cara Kerja Laporan Komunitas
          </h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              <strong>Kedaluwarsa otomatis:</strong> laporan kepadatan (Lengang / Ramai / Penuh Sesak) tampil aktif selama <strong>60 menit</strong>, sedangkan laporan gangguan (Keterlambatan / Jalur Terganggu / Lainnya) tampil aktif selama <strong>3 jam</strong>.
            </li>
            <li>
              <strong>Upvote &amp; konfirmasi normal:</strong> setiap perangkat dapat memberi 1 upvote atau konfirmasi &ldquo;Sudah normal&rdquo; per laporan. Pembuat laporan dapat membatalkan laporannya dalam 30 detik.
            </li>
            <li>
              <strong>Moderasi &amp; anti-spam:</strong> pengiriman laporan dibatasi maksimal <strong>5 laporan per perangkat per jam</strong> (ditambah pembatasan per IP). Laporan yang ditandai mencapai ambang <strong>3 perangkat unik</strong> disembunyikan otomatis dan dicatat di log moderasi admin.
            </li>
          </ul>
        </section>

        {/* Catatan Privasi */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Catatan Privasi</h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              <strong>Tanpa akun / login:</strong> aplikasi menggunakan ID perangkat anonim (UUID acak) yang disimpan di <code className="rounded bg-muted px-1 py-0.5 text-foreground">localStorage</code> browser Anda hanya untuk membatasi spam, upvote tunggal, dan flag penyalahgunaan.
            </li>
            <li>
              <strong>Lokasi perangkat:</strong> izin geolocation hanya dipakai sesaat di sisi klien saat Anda menekan tombol &ldquo;Lokasi saya&rdquo; atau &ldquo;Terdekat&rdquo; untuk mencari stasiun/halte dalam radius 3 km dan tidak disimpan sebagai riwayat perjalanan.
            </li>
            <li>
              <strong>Preferensi tema:</strong> pilihan tema (Terang / Gelap / Sistem) disimpan lokal di perangkat Anda.
            </li>
          </ul>
        </section>
      </div>

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-label">
        <span>Nusantra · Proyek portofolio non-komersial</span>
        <div className="flex items-center gap-3">
          <Link href="/" className="font-semibold text-foreground hover:underline">
            Beranda
          </Link>
          <Link href="/admin" className="font-semibold text-foreground hover:underline">
            Moderasi Admin
          </Link>
        </div>
      </footer>
    </main>
  );
}
