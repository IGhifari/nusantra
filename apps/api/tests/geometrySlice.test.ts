import { describe, expect, it } from 'vitest';
import { sliceLineStringForLegStops, type GeoStopPoint } from '../src/services/routing/geometrySlice.js';

// Helper: build a clean straight eastbound line along lat = -6.2000 from lon 106.80 to 106.90
const LINEAR_LINE: [number, number][] = [
  [106.80, -6.20],
  [106.82, -6.20],
  [106.84, -6.20],
  [106.86, -6.20],
  [106.88, -6.20],
  [106.90, -6.20],
];

// Racket / loop line: A(106.80,-6.20) -> B(106.82,-6.20) -> C(106.84,-6.20)
//   -> loop north D(106.84,-6.18) -> E(106.82,-6.18) -> back to B(106.82,-6.20) -> A(106.80,-6.20)
const RACKET_LINE: [number, number][] = [
  [106.80, -6.20], // A (occurrence 1)
  [106.82, -6.20], // B (occurrence 1)
  [106.84, -6.20], // C
  [106.84, -6.18], // D
  [106.82, -6.18], // E
  [106.82, -6.20], // B (occurrence 2, returns to hub)
  [106.80, -6.20], // A (occurrence 2, returns to origin)
];

const pt = (lon: number, lat: number): GeoStopPoint => ({ latitude: lat, longitude: lon });

describe('Phase 23.4: Occurrence-aware, loop-safe geometry slicing (23.4E matrix)', () => {
  it('1. slices normal linear geometry forward from start to end', () => {
    const sliced = sliceLineStringForLegStops(LINEAR_LINE, [pt(106.80, -6.20), pt(106.90, -6.20)]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates.length).toBe(6);
    expect(sliced?.coordinates[0][0]).toBeCloseTo(106.80, 5);
    expect(sliced?.coordinates.at(-1)?.[0]).toBeCloseTo(106.90, 5);
  });

  it('2. slices mid-route boarding and alighting cleanly without full corridor overhang', () => {
    const sliced = sliceLineStringForLegStops(LINEAR_LINE, [
      pt(106.82, -6.20),
      pt(106.84, -6.20),
      pt(106.86, -6.20),
    ]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates[0][0]).toBeCloseTo(106.82, 5);
    expect(sliced?.coordinates.at(-1)?.[0]).toBeCloseTo(106.86, 5);
    expect(sliced?.coordinates.length).toBe(3);
  });

  it('3. rejects reversed direction on a forward-only directional shape (wrong variant protection)', () => {
    const reversed = sliceLineStringForLegStops(LINEAR_LINE, [pt(106.88, -6.20), pt(106.82, -6.20)]);
    expect(reversed).toBeNull();
  });

  it('4. supports reverse service direction when given the verified reverse directional shape', () => {
    const revLine = [...LINEAR_LINE].reverse();
    const sliced = sliceLineStringForLegStops(revLine, [pt(106.88, -6.20), pt(106.82, -6.20)]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates[0][0]).toBeCloseTo(106.88, 5);
    expect(sliced?.coordinates.at(-1)?.[0]).toBeCloseTo(106.82, 5);
  });

  it('5. handles same stop ID / coordinates at multiple occurrences (loop entry -> loop -> return to hub B)', () => {
    const sliced = sliceLineStringForLegStops(RACKET_LINE, [
      pt(106.82, -6.20), // B occ 1
      pt(106.84, -6.20), // C
      pt(106.84, -6.18), // D
      pt(106.82, -6.18), // E
      pt(106.82, -6.20), // B occ 2
    ]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates.length).toBe(5);
    expect(sliced?.coordinates[0]).toEqual([106.82, -6.20]);
    expect(sliced?.coordinates[2]).toEqual([106.84, -6.18]);
    expect(sliced?.coordinates.at(-1)).toEqual([106.82, -6.20]);
  });

  it('6. handles start and destination within the same loop (C -> D -> E)', () => {
    const sliced = sliceLineStringForLegStops(RACKET_LINE, [
      pt(106.84, -6.20),
      pt(106.84, -6.18),
      pt(106.82, -6.18),
    ]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates.length).toBe(3);
    expect(sliced?.coordinates[0]).toEqual([106.84, -6.20]);
    expect(sliced?.coordinates.at(-1)).toEqual([106.82, -6.18]);
  });

  it('7. handles loop exit back along the shared stem (E -> B occ 2 -> A occ 2) without looping backward', () => {
    const sliced = sliceLineStringForLegStops(RACKET_LINE, [
      pt(106.82, -6.18), // E
      pt(106.82, -6.20), // B occ 2
      pt(106.80, -6.20), // A occ 2
    ]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates.length).toBe(3);
    expect(sliced?.coordinates[0]).toEqual([106.82, -6.18]);
    expect(sliced?.coordinates[1]).toEqual([106.82, -6.20]);
    expect(sliced?.coordinates[2]).toEqual([106.80, -6.20]);
  });

  it('8. handles loop entry along the shared stem (A occ 1 -> B occ 1 -> C) without traversing full loop', () => {
    const sliced = sliceLineStringForLegStops(RACKET_LINE, [
      pt(106.80, -6.20), // A occ 1
      pt(106.82, -6.20), // B occ 1
      pt(106.84, -6.20), // C
    ]);
    expect(sliced?.type).toBe('LineString');
    expect(sliced?.coordinates.length).toBe(3);
    expect(sliced?.coordinates[0]).toEqual([106.80, -6.20]);
    expect(sliced?.coordinates.at(-1)).toEqual([106.84, -6.20]);
  });

  it('9. detects ambiguous 2-stop occurrence on a self-overlapping loop and returns null (safe fallback)', () => {
    // Two identical-span passes of X -> Y on a double-loop line with no intermediate stop
    const doubleLoop: [number, number][] = [
      [106.80, -6.20], // X1
      [106.81, -6.20], // Y1
      [106.81, -6.19],
      [106.80, -6.19],
      [106.80, -6.20], // X2
      [106.81, -6.20], // Y2
    ];
    const ambiguous = sliceLineStringForLegStops(doubleLoop, [pt(106.80, -6.20), pt(106.81, -6.20)]);
    expect(ambiguous).toBeNull();
  });

  it('10. rejects out-of-tolerance stop projection (>250 m) and falls back safely', () => {
    // 0.005 deg lat is ~555 m north of the line
    const tooFar = sliceLineStringForLegStops(LINEAR_LINE, [pt(106.80, -6.20), pt(106.86, -6.195)], 250);
    expect(tooFar).toBeNull();
  });

  it('11. rejects invalid, empty, or degenerate geometry without throwing', () => {
    expect(sliceLineStringForLegStops([], [pt(106.80, -6.20), pt(106.82, -6.20)])).toBeNull();
    expect(sliceLineStringForLegStops([[106.80, -6.20]], [pt(106.80, -6.20), pt(106.82, -6.20)])).toBeNull();
    expect(
      sliceLineStringForLegStops(
        [
          [106.80, -6.20],
          [106.80, -6.20],
        ],
        [pt(106.80, -6.20), pt(106.80, -6.20)]
      )
    ).toBeNull();
    expect(
      sliceLineStringForLegStops(
        [
          [Number.NaN, -6.20],
          [106.82, -6.20],
        ],
        [pt(106.80, -6.20), pt(106.82, -6.20)]
      )
    ).toBeNull();
  });

  it('12. deduplicates consecutive coordinates when stops align exactly on vertices', () => {
    const sliced = sliceLineStringForLegStops(LINEAR_LINE, [pt(106.82, -6.20), pt(106.84, -6.20)]);
    expect(sliced?.coordinates).toEqual([
      [106.82, -6.20],
      [106.84, -6.20],
    ]);
  });
});
