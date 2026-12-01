/**
 * Estatística da baseline (Fase 12 do plano), sem dependências: funções puras sobre
 * números, determinísticas e independentes de fuso (trabalham em valores, não em datas).
 * É a régua que mede se o modelo da Fase 13 é melhor que o senso comum.
 */

/** Percentil com interpolação linear (método do numpy 'linear'): p50/p85 da baseline. */
export function percentile(values: number[], p: number): number | null {
  const v = [...values].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  if (p < 0 || p > 100) throw new RangeError('percentil fora de 0..100');
  if (v.length === 1) return v[0];
  const rank = (p / 100) * (v.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  return lo === hi ? v[lo] : v[lo] + (v[hi] - v[lo]) * (rank - lo);
}

/** Média móvel simples de janela fixa (série de tempo, valores na ordem). */
export function movingAverage(values: number[], window: number): number[] {
  if (window < 1 || !Number.isInteger(window)) throw new RangeError('janela precisa ser inteiro >= 1');
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    out.push(sum / Math.min(i + 1, window));
  }
  return out;
}

/** z-score por ponto da série (com desvio populacional; série degenerada devolve zeros). */
export function zScores(values: number[]): number[] {
  if (!values.length) return [];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const sd = Math.sqrt(variance);
  if (sd === 0) return values.map(() => 0);
  return values.map((v) => (v - mean) / sd);
}

/** Anomalias por IQR (Tukey 1.5): índices dos pontos fora do bigote. */
export function outliersIqr(values: number[]): { indexes: number[]; low: number; high: number } | null {
  if (values.length < 4) return null; // sem quartis honestos com tão pouco
  const q1 = percentile(values, 25)!;
  const q3 = percentile(values, 75)!;
  const iqr = q3 - q1;
  const low = q1 - 1.5 * iqr;
  const high = q3 + 1.5 * iqr;
  return { indexes: values.map((v, i) => (v < low || v > high ? i : -1)).filter((i) => i >= 0), low, high };
}

/** Regressão linear simples (mínimos quadrados) — tendência da baseline. */
export function linearRegression(values: number[]): { slope: number; intercept: number } | null {
  const n = values.length;
  if (n < 2) return null;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (values[i] - meanY);
    den += (i - meanX) ** 2;
  }
  const slope = num / den;
  return { slope, intercept: meanY - slope * meanX };
}

/** Difere dois instantes (ISO ou Date) em horas — sempre por epoch, nunca por string local. */
export function hoursBetween(from: string | number | Date, to: string | number | Date): number {
  return (new Date(to).getTime() - new Date(from).getTime()) / 3_600_000;
}
