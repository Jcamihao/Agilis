import { accuracyAt05, baselineProbs, brierScore, predictWith, temporalSplit, trainLogistic } from './ml.model';

/** Série sintética com sinal real e desfecho no TEMPO: o modelo precisa bater o baseline
 *  numa separação honesta (treina no passado, testa no futuro) — ou o plano não vale. */
function makeData(n = 120) {
  const rows: { timeKey: number; features: number[]; label: 0 | 1 }[] = [];
  let seed = 42;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
  for (let i = 0; i < n; i++) {
    const prazoCurto = rand() < 0.5; // prazo < 3 dias na criação
    const wip = prazoCurto ? 2 + Math.floor(rand() * 4) : Math.floor(rand() * 3);
    const rework = rand() < 0.3 ? 1 : 0;
    const lateness = prazoCurto ? 0.75 : 0.2; // probabilidade "de verdade"
    const late = rand() < lateness + rework * 0.15 ? 1 : 0;
    rows.push({ timeKey: 1_700_000_000_000 + i * 86_400_000, features: [prazoCurto ? 2 : 10, 0.5, wip, 3, 0, rework, 0], label: late as 0 | 1 });
  }
  return rows;
}

describe('ml.model (regressão logística determinística)', () => {
  it('treino determinístico: mesmas entradas, mesmos pesos', () => {
    const d = makeData(40);
    const a = trainLogistic(d.map((r) => r.features), d.map((r) => r.label));
    const b = trainLogistic(d.map((r) => r.features), d.map((r) => r.label));
    expect(a.weights).toEqual(b.weights);
  });

  it('aprende a direção: prazo curto e retrabalho sobem a probabilidade', () => {
    const d = makeData(80);
    const m = trainLogistic(d.map((r) => r.features), d.map((r) => r.label));
    const pLongo = predictWith(m, [10, 0.5, 1, 3, 0, 0, 0]).p;
    const pCurto = predictWith(m, [2, 0.5, 4, 3, 0, 1, 0]).p;
    expect(pCurto).toBeGreaterThan(pLongo);
  });

  it('testar no futuro bate o baseline (a régua do plano)', () => {
    const d = makeData();
    const { train, test } = temporalSplit(d);
    expect(test[0].timeKey).toBeGreaterThanOrEqual(train[train.length - 1].timeKey); // futuro nunca treina
    const m = trainLogistic(train.map((r) => r.features), train.map((r) => r.label));
    const probs = test.map((r) => predictWith(m, r.features).p);
    const y = test.map((r) => r.label);
    const rate = train.reduce((a, r) => a + r.label, 0) / train.length;
    expect(brierScore(probs, y)).toBeLessThan(brierScore(baselineProbs(rate, y.length), y));
    expect(accuracyAt05(probs, y)).toBeGreaterThanOrEqual(0.5);
  });

  it('embaralhar o futuro no treino é detectável pela separação temporal', () => {
    const d = makeData(50);
    const { train, test } = temporalSplit(d, 0.7);
    expect(train.length).toBe(35);
    expect(test.length).toBe(15);
    const maxTrain = Math.max(...train.map((r) => r.timeKey));
    const minTest = Math.min(...test.map((r) => r.timeKey));
    expect(minTest).toBeGreaterThan(maxTrain);
  });

  it('recusa entradas degeneradas', () => {
    expect(() => trainLogistic([[1]], [1])).toThrow(/ao menos 2/);
    expect(() => trainLogistic([[1], [2]], [1])).toThrow(/tamanhos diferentes/);
    expect(() => brierScore([], [])).toThrow(/sem amostras/);
  });
});
