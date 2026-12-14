import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODE_ORDER, TRANSIT_MODES } from '@transit/shared';

const mockQuery = vi.fn();

vi.mock('../src/config/db.js', () => ({
  pool: { query: mockQuery },
}));

const { getDataSourcesMetadata } = await import('../src/services/meta.service.js');

describe('Phase 14.5: meta.service shared MODE_ORDER SQL ordering', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('orders data_sources using parameterized array_position($2::text[], mode) with 999 fallback', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // data_sources
      .mockResolvedValueOnce({ rows: [{ mode: 'krl', count: 5 }, { mode: 'ka_bandara', count: 2 }] })
      .mockResolvedValueOnce({ rows: [{ mode: 'krl', count: 50 }, { mode: 'kapal_feri', count: 4 }] })
      .mockResolvedValueOnce({ rows: [{ count: 12 }] })
      .mockResolvedValueOnce({ rows: [{ routes_with_windows: 7, assumed_routes: 0 }] });

    const meta = await getDataSourcesMetadata(['jabodetabek', 'bali']);

    const [sourcesSql, sourcesParams] = mockQuery.mock.calls[0];
    expect(sourcesSql).toContain('COALESCE(array_position($2::text[], mode), 999)');
    expect(sourcesSql).not.toContain('CASE mode');
    expect(sourcesParams).toEqual([['jabodetabek', 'bali'], [...MODE_ORDER]]);

    expect(Object.keys(meta.coverage.by_mode)).toEqual([...MODE_ORDER]);
    expect(meta.coverage.by_mode.krl).toEqual({ routes: 5, stops: 50 });
    expect(meta.coverage.by_mode.ka_bandara).toEqual({ routes: 2, stops: 0 });
    expect(meta.coverage.by_mode.kapal_feri).toEqual({ routes: 0, stops: 4 });
  });

  it('keeps shared MODE_ORDER aligned with all TRANSIT_MODES without duplicates', () => {
    const allModes = Object.values(TRANSIT_MODES);
    expect(MODE_ORDER.length).toBe(allModes.length);
    expect(new Set(MODE_ORDER).size).toBe(allModes.length);
    for (const mode of allModes) {
      expect(MODE_ORDER).toContain(mode);
    }
  });
});
