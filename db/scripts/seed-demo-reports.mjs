import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'apps', 'api', '.env') });

if (process.env.NODE_ENV === 'production') {
  console.error('[seed:demo-reports] REFUSED: Script ini hanya boleh dijalankan di lingkungan non-production (NODE_ENV != production).');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[seed:demo-reports] DATABASE_URL tidak ditemukan. Set DATABASE_URL atau lengkapi apps/api/.env.');
  process.exit(1);
}

const DEMO_DEVICE_ID = '00000000-0000-4000-8000-00000000de00';

const DEMO_SPECS = [
  {
    lookup: { mode: 'krl', code: 'B09' }, // Manggarai
    category: 'crowding',
    severity: 'penuh_sesak',
    note: '[Demo] Antrean peron transit Manggarai padat arah Sudirman.',
    ageMinutes: 5,
    ttlMinutes: 60,
    upvotes: 4,
  },
  {
    lookup: { mode: 'krl', code: 'B26' }, // Bogor
    category: 'crowding',
    severity: 'ramai',
    note: '[Demo] Peron keberangkatan Bogor ramai lancar, kereta berangkat tiap 10 menit.',
    ageMinutes: 42, // aging > 35m so "Sudah lama" indicator is visible in dev
    ttlMinutes: 60,
    upvotes: 2,
  },
  {
    lookup: { mode: 'mrt', code: 'M13' }, // Bundaran HI Bank DKI
    category: 'crowding',
    severity: 'lengang',
    note: '[Demo] Kondisi gate dan peron MRT Bundaran HI lengang.',
    ageMinutes: 12,
    ttlMinutes: 60,
    upvotes: 1,
  },
  {
    lookup: { mode: 'lrt', code: 'JB01' }, // LRT Dukuh Atas
    category: 'disruption',
    severity: 'keterlambatan',
    note: '[Demo] Kedatangan LRT Jabodebek tertahan sekitar 8 menit.',
    ageMinutes: 18,
    ttlMinutes: 180,
    upvotes: 3,
  },
  {
    lookup: { mode: 'transjakarta', nameLike: '%bundaran hi%' },
    category: 'disruption',
    severity: 'jalur_terganggu',
    note: '[Demo] Arus busway melambat karena rekayasa lalu lintas sementara.',
    ageMinutes: 10,
    ttlMinutes: 180,
    upvotes: 2,
  },
];

async function findStopId(client, lookup) {
  if (lookup.code) {
    const res = await client.query(
      'SELECT id, name FROM stops WHERE mode = $1 AND code = $2 AND is_active = TRUE LIMIT 1',
      [lookup.mode, lookup.code]
    );
    if (res.rowCount > 0) return res.rows[0];
  }
  if (lookup.nameLike) {
    const res = await client.query(
      'SELECT id, name FROM stops WHERE mode = $1 AND LOWER(name) LIKE $2 AND is_active = TRUE LIMIT 1',
      [lookup.mode, lookup.nameLike]
    );
    if (res.rowCount > 0) return res.rows[0];
  }
  const fallback = await client.query(
    'SELECT id, name FROM stops WHERE mode = $1 AND is_active = TRUE ORDER BY id ASC LIMIT 1',
    [lookup.mode]
  );
  return fallback.rows[0] || null;
}

async function main() {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO devices (id, last_seen_at)
       VALUES ($1::uuid, NOW())
       ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW()`,
      [DEMO_DEVICE_ID]
    );

    // Idempotent cleanup: replace only previous [Demo] reports so re-runs never accumulate duplicates
    const del = await client.query("DELETE FROM reports WHERE note LIKE '[Demo]%'");

    let inserted = 0;
    for (const spec of DEMO_SPECS) {
      const stop = await findStopId(client, spec.lookup);
      if (!stop) continue;

      await client.query(
        `INSERT INTO reports (stop_id, device_id, category, severity, note, upvote_count, created_at, expires_at)
         VALUES (
           $1,
           $2::uuid,
           $3,
           $4,
           $5,
           $6,
           NOW() - make_interval(mins => $7::int),
           NOW() - make_interval(mins => $7::int) + make_interval(mins => $8::int)
         )`,
        [
          stop.id,
          DEMO_DEVICE_ID,
          spec.category,
          spec.severity,
          spec.note,
          spec.upvotes,
          spec.ageMinutes,
          spec.ttlMinutes,
        ]
      );
      inserted += 1;
      console.log(`[seed:demo-reports] + ${stop.name} (id=${stop.id}): ${spec.severity}`);
    }

    await client.query('COMMIT');
    console.log(
      `[seed:demo-reports] Selesai: hapus ${del.rowCount} demo lama, sisipkan ${inserted} laporan [Demo].`
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[seed:demo-reports] Gagal:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
