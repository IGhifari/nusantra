-- Migration 015: Document verified JakLingko integrated fare rules in data_sources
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
    'fare-jaklingko-integrated',
    'all',
    'jabodetabek',
    'Tarif Integrasi JakLingko (TJ BRT + MRT + LRT Jakarta)',
    'PT JakLingko Indonesia (FAQ Tarif Integrasi)',
    'https://jaklingkoindonesia.co.id/faq-tarif-integrasi',
    'Informasi publik operator',
    DATE '2026-12-05',
    'Aturan terverifikasi: Rp2.500 + Rp250/km (maks Rp10.000) untuk >=2 moda berbeda dari TransJakarta BRT, MRT Jakarta, dan LRT Jakarta dalam jendela 180 menit sejak tap-out pertama sampai tap-out terakhir; Mikrotrans, non-BRT (mis. P11), LRT Jabodebek, dan KRL belum masuk serta memutus rantai integrasi. Jarak dan durasi tetap estimasi dari data halte/headway (bukan data tap aktual).',
    'data/jaklingko_fare_sources.md',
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
