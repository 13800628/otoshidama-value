import { describe, expect, it } from "vitest"
import { calcExpectation } from "./expectation.js";


const rec = (amount: number, met = true, year = 2026) => ({ year, amount, met})

describe('calcExpectation', () => {
  it ('計算例', () => {
    const records = [rec(5000, true, 2024), rec(3500, false, 2025), rec(5000, true, 2026)];
    expect(calcExpectation(records)).toEqual({ status: 'ok', met: 5000, unmet: 3500 });
  })

  it('記録0件はデータ不足', () => {
    expect(calcExpectation([])).toEqual({ status: 'no-data' })
  })

  it('記録1件は参考値', () => {
    expect(calcExpectation([rec(10000)])).toEqual({ status: 'reference', met: 10000, unmet: 7000 })
  })

  it('全部0円なら0円', () => {
    expect(calcExpectation([rec(0), rec(0, false)])).toEqual({ status: 'ok', met: 0, unmet: 0 })
  })

  it('100円単位で四捨五入する', () => {
    expect(calcExpectation([rec(4950)])).toMatchObject({ met: 5000, unmet: 3500 })
    expect(calcExpectation([rec(4949)])).toMatchObject({ met: 4900, unmet: 3500 })
  })

})