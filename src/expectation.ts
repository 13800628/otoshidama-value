export type GiftRecord = { year: number; amount: number; met: boolean };

export type Expectation =
  | { status: 'no-data' }
  | { status: 'ok' | 'reference'; met: number; unmet: number };
 
export function calcExpectation(records: GiftRecord[]): Expectation {
  if (records.length === 0) return { status: 'no-data'};

  const sum = records.reduce((s, r) => s + r.amount * (r.met ? 7 : 10), 0);
  const n = records.length;

  return {
    status: n === 1 ? 'reference' : 'ok',
    met: Math.round(sum / (700 * n)) * 100,
    unmet: Math.round(sum / (1000 * n)) * 100, 
  };
}