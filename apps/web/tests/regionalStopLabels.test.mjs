import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BODETABEK_OPERATORS,
  getStopLineLabel,
  getStopPopupModeLabel,
} from '../src/lib/transitMeta.ts';

function makeStop(overrides) {
  return {
    id: 1,
    code: 'ST01',
    name: 'Stasiun Uji',
    mode: 'ka_lokal',
    region_code: 'bandung_raya',
    latitude: -6.91,
    longitude: 107.6,
    metadata: {},
    ...overrides,
  };
}

test('1. Explicit Bandung Raya railway identity is preserved, while region_code alone does not assume Bandung Raya', () => {
  const explicitBandungRaya = makeStop({
    code: 'BD',
    name: 'Bandung',
    mode: 'ka_lokal',
    region_code: 'bandung_raya',
    metadata: { operator: 'kai_commuter', line: 'bandung_raya' },
  });
  assert.equal(getStopLineLabel(explicitBandungRaya), 'Commuter Line Bandung Raya');
  assert.equal(getStopPopupModeLabel(explicitBandungRaya), 'KA LOKAL');

  // Bandung Raya region_code alone (e.g., GAPEKA 2026 intercity stop without line metadata)
  const regionOnlyBandung = makeStop({
    code: 'CN',
    name: 'Cirebon',
    mode: 'ka_lokal',
    region_code: 'bandung_raya',
    metadata: { osm_type: 'node', source: 'OpenStreetMap', license: 'ODbL 1.0' },
  });
  assert.equal(getStopLineLabel(regionOnlyBandung), 'KA Lokal / Antarkota');
  assert.equal(getStopPopupModeLabel(regionOnlyBandung), 'KA LOKAL');
});

test('2. Explicit Kertajati DAMRI identity requires verified Kertajati service/code in bandung_raya', () => {
  const kertajatiByService = makeStop({
    code: 'DM01',
    name: 'Bandara Kertajati (BIJB)',
    mode: 'damri',
    region_code: 'bandung_raya',
    metadata: { operator: 'damri', service: 'damri_bandara', city: 'Majalengka' },
  });
  assert.equal(getStopLineLabel(kertajatiByService), 'DAMRI Bandara Kertajati');
  assert.equal(getStopPopupModeLabel(kertajatiByService), 'DAMRI BANDARA');

  const kertajatiByCodeOnly = makeStop({
    code: 'DM05',
    name: 'Terminal Sindang Indramayu (DAMRI)',
    mode: 'damri',
    region_code: 'bandung_raya',
    metadata: {},
  });
  assert.equal(getStopLineLabel(kertajatiByCodeOnly), 'DAMRI Bandara Kertajati');
  assert.equal(getStopPopupModeLabel(kertajatiByCodeOnly), 'DAMRI BANDARA');

  // West Java region_code alone does NOT establish Kertajati Airport service
  const genericWestJavaDamri = makeStop({
    code: 'DMR-BDG-GENERIC',
    name: 'Pool DAMRI Bandung',
    mode: 'damri',
    region_code: 'bandung_raya',
    metadata: { operator: 'Perum DAMRI' },
  });
  assert.equal(getStopLineLabel(genericWestJavaDamri), 'DAMRI');
  assert.equal(getStopPopupModeLabel(genericWestJavaDamri), 'DAMRI');
});

test('3. Verified regional DAMRI identity in West Java is preserved and not misapplied to other regions', () => {
  const jabarRegional = makeStop({
    code: 'DM06',
    name: 'Stasiun Banjar (DAMRI)',
    mode: 'damri',
    region_code: 'bandung_raya',
    metadata: { operator: 'damri', service: 'damri_regional', city: 'Banjar' },
  });
  assert.equal(getStopLineLabel(jabarRegional), 'DAMRI Regional Jawa Barat');
  assert.equal(getStopPopupModeLabel(jabarRegional), 'DAMRI REGIONAL');

  const otherRegionRegional = makeStop({
    code: 'DM-REG-01',
    name: 'Terminal Regional',
    mode: 'damri',
    region_code: 'kaltim',
    metadata: { operator: 'Perum DAMRI', service: 'damri_regional' },
  });
  assert.equal(getStopLineLabel(otherRegionRegional), 'DAMRI Regional');
  assert.equal(getStopPopupModeLabel(otherRegionRegional), 'DAMRI REGIONAL');
});

test('4. Regional railway stops without a recognized line identifier use truthful neutral fallback across all regions', () => {
  const unverifiedRailStops = [
    // Surabaya Raya (GAPEKA 2026 without line metadata)
    makeStop({
      code: 'SBI',
      name: 'Surabaya Pasarturi',
      mode: 'ka_lokal',
      region_code: 'surabaya_raya',
      metadata: { osm_type: 'node', source: 'OpenStreetMap' },
    }),
    // Central Java (GAPEKA 2026 without line metadata)
    makeStop({
      code: 'SLO',
      name: 'Solo Balapan',
      mode: 'ka_lokal',
      region_code: 'semarang_raya',
      metadata: { osm_type: 'node', source: 'OpenStreetMap' },
    }),
    // Sumatra (Sumbagsel, Sumbar, Sumut)
    makeStop({
      code: 'TNK',
      name: 'Tanjungkarang',
      mode: 'ka_lokal',
      region_code: 'sumbagsel',
      metadata: { operator: 'kai', service: 'ka_sumatera', code: 'TNK' },
    }),
    makeStop({
      code: 'PD',
      name: 'Padang',
      mode: 'ka_lokal',
      region_code: 'sumbar',
      metadata: { operator: 'KAI', source: 'OpenStreetMap API v0.6' },
    }),
    makeStop({
      code: 'ARB',
      name: 'Araskabu',
      mode: 'ka_lokal',
      region_code: 'sumut',
      metadata: { operator: 'Railink', source: 'OpenStreetMap API v0.6' },
    }),
    // South Sulawesi (BPKA Sulsel)
    makeStop({
      code: 'SS-MND',
      name: 'Stasiun Mandai',
      mode: 'ka_lokal',
      region_code: 'sulsel',
      metadata: { operator: 'BPKA Sulsel', services: ['KA Sulsel'] },
    }),
  ];

  for (const stop of unverifiedRailStops) {
    assert.equal(
      getStopLineLabel(stop),
      'KA Lokal / Antarkota',
      `Expected neutral line label for ${stop.region_code}/${stop.code}`,
    );
    assert.equal(
      getStopPopupModeLabel(stop),
      'KA LOKAL',
      `Expected neutral popup label for ${stop.region_code}/${stop.code}`,
    );
  }

  // Verified Surabaya Raya (034) and Central Java (031) lines with explicit line identifiers
  const sbySancaka = makeStop({
    code: 'SC01',
    name: 'Yogyakarta',
    mode: 'ka_lokal',
    region_code: 'surabaya_raya',
    metadata: { operator: 'kai', service: 'ka_jatim', line: 'SC' },
  });
  assert.equal(getStopLineLabel(sbySancaka), 'KA Sancaka (Yogyakarta – Surabaya Gubeng)');
  assert.equal(getStopPopupModeLabel(sbySancaka), 'KA SANCAKA');

  const sbyAmbarawa = makeStop({
    code: 'AE01',
    name: 'Semarang Poncol',
    mode: 'ka_lokal',
    region_code: 'surabaya_raya',
    metadata: { operator: 'kai', service: 'ka_jatim', line: 'AE' },
  });
  assert.equal(getStopLineLabel(sbyAmbarawa), 'KA Ambarawa Ekspres (Semarang Poncol – Surabaya Pasarturi)');
  assert.equal(getStopPopupModeLabel(sbyAmbarawa), 'KA AMBARAWA EKSPRES');

  const sbyProbowangi = makeStop({
    code: 'PW01',
    name: 'Surabaya Gubeng',
    mode: 'ka_lokal',
    region_code: 'surabaya_raya',
    metadata: { operator: 'kai', service: 'ka_jatim', line: 'PW' },
  });
  assert.equal(getStopLineLabel(sbyProbowangi), 'KA Probowangi (Surabaya Gubeng – Ketapang)');
  assert.equal(getStopPopupModeLabel(sbyProbowangi), 'KA PROBOWANGI');

  const sbyJenggala = makeStop({
    code: 'JG01',
    name: 'Surabaya Pasarturi',
    mode: 'ka_lokal',
    region_code: 'surabaya_raya',
    metadata: { operator: 'kai_commuter', service: 'commuter_surabaya', line: 'JG' },
  });
  assert.equal(getStopLineLabel(sbyJenggala), 'Commuter Line Jenggala (Surabaya Pasarturi – Mojokerto)');
  assert.equal(getStopPopupModeLabel(sbyJenggala), 'COMMUTER LINE JENGGALA');

  const jatengJoglosemarkerto = makeStop({
    code: 'JM01',
    name: 'Purwokerto',
    mode: 'ka_lokal',
    region_code: 'semarang_raya',
    metadata: { operator: 'kai', service: 'ka_jateng', line: 'JM' },
  });
  assert.equal(getStopLineLabel(jatengJoglosemarkerto), 'KA Joglosemarkerto (Lingkar Jateng)');
  assert.equal(getStopPopupModeLabel(jatengJoglosemarkerto), 'KA JOGLOSEMARKERTO');
});

test('5. DAMRI stops across Kalimantan, South Sulawesi, Sumatra, and Lombok without Kertajati identity use neutral DAMRI labels', () => {
  const regionalDamriStops = [
    // Kalimantan (Kaltim, Kalsel, Kalbar, Kalteng)
    makeStop({
      code: 'DMR-IKN',
      name: 'IKN Nusantara (DAMRI)',
      mode: 'damri',
      region_code: 'kaltim',
      metadata: { operator: 'DAMRI', route: 'Batu Ampar-IKN' },
    }),
    makeStop({
      code: 'DMR-WGR',
      name: 'Terminal Tipe A W.A. Gara',
      mode: 'damri',
      region_code: 'kalteng',
      metadata: { operator: 'DAMRI', amenity: 'bus_station' },
    }),
    makeStop({
      code: 'DMR-BDJ',
      name: 'Bandara Syamsudin Noor (DAMRI)',
      mode: 'damri',
      region_code: 'kalsel',
      metadata: { operator: 'Perum DAMRI' },
    }),
    makeStop({
      code: 'DMR-SKW',
      name: 'DAMRI Singkawang Grand Mall',
      mode: 'damri',
      region_code: 'kalbar',
      metadata: { operator: 'Perum DAMRI' },
    }),
    // South Sulawesi
    makeStop({
      code: 'DMR-BSH',
      name: 'DAMRI Bandara Sultan Hasanuddin',
      mode: 'damri',
      region_code: 'sulsel',
      metadata: { operator: 'Perum DAMRI', route: 'DM-BSH' },
    }),
    makeStop({
      code: 'DMR-PRE',
      name: 'DAMRI Terminal Induk Parepare',
      mode: 'damri',
      region_code: 'sulsel',
      metadata: { operator: 'Perum DAMRI', route: 'DM-PRE' },
    }),
    // Sumatra (Sumbagsel, Jambi, Sumbar, Sumut)
    makeStop({
      code: 'DMR-AAL',
      name: 'Pool DAMRI KM 9 / Alang-Alang Lebar Palembang',
      mode: 'damri',
      region_code: 'sumbagsel',
      metadata: { operator: 'Perum DAMRI' },
    }),
    makeStop({
      code: 'DMR-ABJ',
      name: 'Terminal Alam Barajo Jambi (DAMRI)',
      mode: 'damri',
      region_code: 'jambi',
      metadata: { operator: 'Perum DAMRI' },
    }),
    makeStop({
      code: 'DMR-BIM',
      name: 'Bandara Internasional Minangkabau (DAMRI)',
      mode: 'damri',
      region_code: 'sumbar',
      metadata: { operator: 'Perum DAMRI (KSPN)' },
    }),
    makeStop({
      code: 'DMR-KNO',
      name: 'Bandara Internasional Kualanamu (DAMRI)',
      mode: 'damri',
      region_code: 'sumut',
      metadata: { operator: 'Perum DAMRI' },
    }),
    // Lombok
    makeStop({
      code: 'DM-BIZAM',
      name: 'Bandara Internasional Lombok (BIZAM)',
      mode: 'damri',
      region_code: 'lombok',
      metadata: { operator: 'Perum DAMRI Cabang Mataram', service: 'Angkutan Bandara' },
    }),
  ];

  for (const stop of regionalDamriStops) {
    assert.equal(
      getStopLineLabel(stop),
      'DAMRI',
      `Expected neutral DAMRI line label for ${stop.region_code}/${stop.code}`,
    );
    assert.equal(
      getStopPopupModeLabel(stop),
      'DAMRI',
      `Expected neutral DAMRI popup label for ${stop.region_code}/${stop.code}`,
    );
  }
});

test('6. Missing, unknown, and ambiguous metadata never fabricate service names or echo arbitrary strings', () => {
  const railUnknown = [
    makeStop({ code: 'X1', mode: 'ka_lokal', region_code: 'surabaya_raya', metadata: undefined }),
    makeStop({ code: 'X2', mode: 'ka_lokal', region_code: 'bandung_raya', metadata: {} }),
    makeStop({
      code: 'X3',
      mode: 'ka_lokal',
      region_code: 'sumut',
      metadata: { line: 'unverified_custom_line', service: 'raw_slug_123' },
    }),
    // Ambiguous PN code without bandung_raya or surabaya_raya region
    makeStop({
      code: 'PN01',
      name: 'Stasiun Ambigu',
      mode: 'ka_lokal',
      region_code: 'semarang_raya',
      metadata: { line: 'PN' },
    }),
  ];
  for (const stop of railUnknown) {
    assert.equal(getStopLineLabel(stop), 'KA Lokal / Antarkota');
    assert.equal(getStopPopupModeLabel(stop), 'KA LOKAL');
  }

  const damriUnknown = [
    makeStop({ code: 'DM99', mode: 'damri', region_code: 'bandung_raya', metadata: undefined }),
    makeStop({ code: 'DM01', mode: 'damri', region_code: 'kalsel', metadata: {} }),
    makeStop({
      code: 'DMR-UNK',
      mode: 'damri',
      region_code: 'sulsel',
      metadata: { service: 'arbitrary_unverified_service', route: 'RAW-CODE' },
    }),
  ];
  for (const stop of damriUnknown) {
    assert.equal(getStopLineLabel(stop), 'DAMRI');
    assert.equal(getStopPopupModeLabel(stop), 'DAMRI');
  }
});

test('7. Existing Penataran vs Pangandaran distinction is preserved', () => {
  const penataran = makeStop({
    code: 'PN01',
    name: 'Surabaya Kota',
    mode: 'ka_lokal',
    region_code: 'surabaya_raya',
    metadata: { operator: 'kai_commuter', service: 'commuter_surabaya', line: 'PN' },
  });
  assert.equal(getStopLineLabel(penataran), 'Commuter Line Penataran');
  assert.equal(getStopPopupModeLabel(penataran), 'COMMUTER LINE PENATARAN');

  const pangandaran = makeStop({
    code: 'PN01',
    name: 'Bandung',
    mode: 'ka_lokal',
    region_code: 'bandung_raya',
    metadata: { operator: 'kai', service: 'ka_antarkota_priangan', line: 'PN' },
  });
  assert.equal(getStopLineLabel(pangandaran), 'KA Pangandaran (Priangan Timur)');
  assert.equal(getStopPopupModeLabel(pangandaran), 'KA PANGANDARAN');
});

test('8. Existing Bodetabek operator labels are preserved', () => {
  const cases = [
    ['bus_tayo', 'TY01', BODETABEK_OPERATORS.bus_tayo, 'BUS TAYO'],
    ['trans_depok', 'TD01', BODETABEK_OPERATORS.trans_depok, 'TRANS DEPOK'],
    ['trans_bekasi_patriot', 'BK01', BODETABEK_OPERATORS.trans_bekasi_patriot, 'TRANS BEKASI'],
    ['trans_beken', 'TB01', BODETABEK_OPERATORS.trans_beken, 'TRANS BEKEN'],
    ['trans_wibawa_mukti', 'WB01', BODETABEK_OPERATORS.trans_wibawa_mukti, 'TRANS WIBAWA MUKTI'],
    ['trans_pakuan', 'TP01', BODETABEK_OPERATORS.trans_pakuan, 'TRANS PAKUAN'],
  ];
  for (const [operator, code, expectedLine, expectedPopup] of cases) {
    const stop = makeStop({
      code,
      mode: 'bus_bodetabek',
      region_code: 'jabodetabek',
      metadata: { operator },
    });
    assert.equal(getStopLineLabel(stop), expectedLine);
    assert.equal(getStopPopupModeLabel(stop), expectedPopup);
  }

  const fallbackBodetabek = makeStop({
    code: 'XX01',
    mode: 'bus_bodetabek',
    region_code: 'jabodetabek',
    metadata: {},
  });
  assert.equal(getStopLineLabel(fallbackBodetabek), 'Bus Bodetabek');
  assert.equal(getStopPopupModeLabel(fallbackBodetabek), 'BUS BODETABEK');
});

test('9. Consistency between popup mode label and line label across all modes', () => {
  // Ensure non-Kertajati DAMRI never pairs DAMRI BANDARA popup with DAMRI line
  const kaltimDamri = makeStop({
    code: 'DMR-SMQ',
    name: 'Terminal Sungai Kunjang Samarinda',
    mode: 'damri',
    region_code: 'kaltim',
    metadata: { operator: 'DAMRI', route: 'Batu Ampar-Samarinda' },
  });
  assert.equal(getStopLineLabel(kaltimDamri), 'DAMRI');
  assert.equal(getStopPopupModeLabel(kaltimDamri), 'DAMRI');
  assert.doesNotMatch(getStopLineLabel(kaltimDamri), /Kertajati|Bandara/i);
  assert.doesNotMatch(getStopPopupModeLabel(kaltimDamri), /BANDARA|REGIONAL/i);

  // Ensure non-Bandung-Raya ka_lokal never pairs KA LOKAL popup with Bandung Raya line
  const sulselRail = makeStop({
    code: 'SS-MRS',
    name: 'Stasiun Maros',
    mode: 'ka_lokal',
    region_code: 'sulsel',
    metadata: { operator: 'BPKA Sulsel' },
  });
  assert.equal(getStopLineLabel(sulselRail), 'KA Lokal / Antarkota');
  assert.equal(getStopPopupModeLabel(sulselRail), 'KA LOKAL');
  assert.doesNotMatch(getStopLineLabel(sulselRail), /Bandung Raya/i);
});
