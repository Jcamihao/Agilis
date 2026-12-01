import { hoursBetween, linearRegression, movingAverage, outliersIqr, percentile, zScores } from './stats.util';

describe('stats.util (baseline da Fase 12)', () => {
  it('percentil interpola como o método linear (numpy default)', () => {
    expect(percentile([15, 20, 30, 40], 50)).toBeCloseTo(25, 10);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 85)).toBeCloseTo(8.65, 10); // rank 0.85*9 = 7.65
    expect(percentile([7], 50)).toBe(7);
    expect(percentile([], 50)).toBeNull();
    expect(() => percentile([1], 150)).toThrow(RangeError);
  });

  it('média móvel com janela maior que a série divide pela parte válida', () => {
    expect(movingAverage([2, 4, 6], 2)).toEqual([2, 3, 5]);
    expect(movingAverage([3], 5)).toEqual([3]);
    expect(() => movingAverage([1], 0)).toThrow(RangeError);
  });

  it('z-score: série constante não divide por zero', () => {
    expect(zScores([5, 5, 5])).toEqual([0, 0, 0]);
    expect(zScores([])).toEqual([]);
  });

  it('IQR exige 4+ pontos e marca só os fora do bigote', () => {
    expect(outliersIqr([1, 2, 3])).toBeNull();
    const r = outliersIqr([10, 11, 12, 13, 14, 15, 100])!;
    expect(r.indexes).toEqual([6]);
  });

  it('regressão linear: reta exata e n<2 = null', () => {
    const r = linearRegression([1, 3, 5, 7])!; // y = 2x + 1
    expect(r.slope).toBeCloseTo(2, 10);
    expect(r.intercept).toBeCloseTo(1, 10);
    expect(linearRegression([4])).toBeNull();
  });

  it('hoursBetween é por epoch — mesmo valor em qualquer fuso', () => {
    for (const tz of ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo']) {
      process.env.TZ = tz;
      expect(hoursBetween('2026-12-05T00:00:00.000Z', '2026-12-05T12:30:00.000Z')).toBeCloseTo(12.5, 10);
    }
    process.env.TZ = 'UTC';
  });
});
