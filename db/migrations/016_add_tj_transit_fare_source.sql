-- Migration 016: Document partial verification of TransJakarta transit fare rules in data_sources
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.

INSERT INTO data_sources (
    code,
    mode,
    region_code,
    service_label,
    source_name,
    source_url,
    license,
    verified_at,
    coverage_notes,
    doc_path,
    status
) VALUES (
    'fare-tj-transit-rules',
    'transjakarta',
    'jabodetabek',
    'Aturan Tarif Transit TransJakarta (BRT & Non-BRT)',
    'PT Transjakarta (akun resmi X, balasan layanan pelanggan)',
    'https://x.com/PT_Transjakarta/status/2051357781819899921',
    'Informasi publik operator',
    DATE '2026-12-06',
    'BRT ke BRT di dalam area berbayar tanpa tap-out gratis; keluar halte untuk transit atau pindah ke rute non-BRT/Mikrotrans wajib tap-out dan tap-in lagi (bayar ulang). Status transit P11 dan transfer jalan kaki antar halte belum terverifikasi dari dokumen kebijakan resmi sehingga ditandai sebagai tarif perkiraan.',
    'data/tj_transit_fare_sources.md',
    'partial'
)
ON CONFLICT (code) DO UPDATE SET
    mode           = EXCLUDED.mode,
    region_code    = EXCLUDED.region_code,
    service_label  = EXCLUDED.service_label,
    source_name    = EXCLUDED.source_name,
    source_url     = EXCLUDED.source_url,
    license        = EXCLUDED.license,
    verified_at    = EXCLUDED.verified_at,
    coverage_notes = EXCLUDED.coverage_notes,
    doc_path       = EXCLUDED.doc_path,
    status         = EXCLUDED.status,
    updated_at     = NOW();
