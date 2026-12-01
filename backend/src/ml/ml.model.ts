/**
 * Fase 13: regressão logística didática — treinada, avaliada e servida em TypeScript
 * puro, determinística (sem sorteio: pesos iniciam em zero, features são padronizadas
 * com as médias do TREINO). Escolhida de propósito: com amostra miúda de gestão de
 * tarefas, árvore profunda é autoengano; coeficiente que se explica vale mais.
 */

export interface TrainedModel {
  means: number[];
  scales: number[];
  weights: number[]; // índice 0 = bias
  trainedOn: { trainCount: number; positives: number; epochs: number };
}

export function standardizeFit(x: number[][]): { means: number[]; scales: number[] } {
  if (!x.length) throw new RangeError('sem amostras para padronizar');
  const d = x[0].length;
  const means = new Array<number>(d).fill(0);
  const scales = new Array<number>(d).fill(0);
  for (const row of x) row.forEach((v, j) => (means[j] += v / x.length));
  for (const row of x) row.forEach((v, j) => (scales[j] += (v - means[j]) ** 2 / x.length));
  return { means, scales: scales.map((s) => (s > 1e-12 ? Math.sqrt(s) : 1)) };
}

export function standardizeApply(row: number[], means: number[], scales: number[]): number[] {
  return row.map((v, j) => (v - means[j]) / scales[j]);
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));
}

export function predictWith(model: TrainedModel, row: number[]): { p: number; factors: { index: number; contribution: number }[] } {
  const z = standardizeApply(row, model.means, model.scales);
  let logit = model.weights[0];
  const factors = z.map((v, j) => {
    const contribution = v * model.weights[j + 1];
    logit += contribution;
    return { index: j, contribution };
  });
  return { p: sigmoid(logit), factors };
}

/** Gradiente descendente em lote com L2 (bias não é penalizado). Sem estado global. */
export function trainLogistic(x: number[][], y: number[], opts?: { epochs?: number; lr?: number; l2?: number }): TrainedModel {
  if (x.length !== y.length) throw new RangeError('x e y de tamanhos diferentes');
  if (x.length < 2) throw new RangeError('preciso de ao menos 2 amostras para treinar');
  const epochs = opts?.epochs ?? 400;
  const lr = opts?.lr ?? 0.5;
  const l2 = opts?.l2 ?? 0.01;
  const { means, scales } = standardizeFit(x);
  const xStd = x.map((row) => standardizeApply(row, means, scales));
  const d = x[0].length;
  const weights = new Array<number>(d + 1).fill(0);

  for (let e = 0; e < epochs; e++) {
    const grad = new Array<number>(d + 1).fill(0);
    for (let i = 0; i < xStd.length; i++) {
      const p = sigmoid(weights[0] + xStd[i].reduce((a, v, j) => a + v * weights[j + 1], 0));
      const err = p - y[i];
      grad[0] += err;
      for (let j = 0; j < d; j++) grad[j + 1] += err * xStd[i][j];
    }
    for (let j = 0; j <= d; j++) {
      const penalty = j === 0 ? 0 : l2 * weights[j];
      weights[j] -= (lr * (grad[j] / xStd.length + penalty));
    }
  }
  return { means, scales, weights, trainedOn: { trainCount: x.length, positives: y.reduce((a, b) => a + b, 0), epochs } };
}

// ── Avaliação: métricas registradas do plano ──────────────────────────────────

export function brierScore(probs: number[], y: number[]): number {
  if (!probs.length) throw new RangeError('sem amostras');
  return probs.reduce((a, p, i) => a + (p - y[i]) ** 2, 0) / probs.length;
}

export function accuracyAt05(probs: number[], y: number[]): number {
  if (!probs.length) throw new RangeError('sem amostras');
  const hits = probs.filter((p, i) => (p >= 0.5 ? 1 : 0) === y[i]).length;
  return hits / probs.length;
}

/** Baseline de atraso: a taxa histórica do TREINO aplicada a todos (previsão constante). */
export function baselineProbs(rate: number, n: number): number[] {
  return new Array(n).fill(Math.max(0, Math.min(1, rate)));
}

/** Separação por tempo: ordena por `timeKey` e corta em `fraction` — o futuro nunca treina. */
export function temporalSplit<T extends { timeKey: number }>(rows: T[], fraction = 0.7): { train: T[]; test: T[] } {
  const sorted = [...rows].sort((a, b) => a.timeKey - b.timeKey);
  const cut = Math.max(1, Math.floor(sorted.length * fraction));
  return { train: sorted.slice(0, cut), test: sorted.slice(cut) };
}
