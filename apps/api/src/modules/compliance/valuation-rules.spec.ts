import {
  weightedAverageUnitCost,
  applyReceipt,
  applyIssue,
  NegativeStockError,
  buildInventoryCard,
  inventoryWriteDownCents,
  grossMarginPct,
} from './valuation-rules';

describe('Inventory valuation (weighted average)', () => {
  it('weighted average unit cost is total value / quantity', () => {
    expect(weightedAverageUnitCost({ onHandQty: 10, totalValueCents: 100_00 })).toBe(10_00);
    expect(weightedAverageUnitCost({ onHandQty: 0, totalValueCents: 0 })).toBe(0);
  });

  it('receipts add value at purchase cost', () => {
    const r = applyReceipt({ onHandQty: 0, totalValueCents: 0 }, 10, 1_000);
    expect(r.onHandQty).toBe(10);
    expect(r.totalValueCents).toBe(10_000);
    expect(r.movementValueCents).toBe(10_000);
  });

  it('issues consume at the current weighted-average cost', () => {
    let state = { onHandQty: 0, totalValueCents: 0 };
    state = pick(applyReceipt(state, 10, 1_000)); // 10 @ RM10
    state = pick(applyReceipt(state, 10, 2_000)); // +10 @ RM20 -> 20 units, RM300
    const avg = weightedAverageUnitCost(state);
    expect(avg).toBe(1_500);
    const issue = applyIssue(state, 5);
    expect(issue.movementValueCents).toBe(7_500);
    expect(issue.onHandQty).toBe(15);
    expect(issue.totalValueCents).toBe(22_500);
  });

  it('rejects issues that would make stock negative', () => {
    const state = { onHandQty: 3, totalValueCents: 3_000 };
    expect(() => applyIssue(state, 4)).toThrow(NegativeStockError);
    expect(() => applyIssue(state, 0)).toThrow();
    expect(() => applyReceipt(state, 0, 100)).toThrow();
  });

  it('issuing all remaining units clears the residual value exactly', () => {
    const state = { onHandQty: 3, totalValueCents: 100_01 };
    const r = applyIssue(state, 3);
    expect(r.onHandQty).toBe(0);
    expect(r.totalValueCents).toBe(0);
    expect(r.movementValueCents).toBe(100_01);
  });

  it('inventory card running balance is consistent and never negative', () => {
    const card = buildInventoryCard({ onHandQty: 0, totalValueCents: 0 }, [
      { type: 'RECEIVE', qty: 10, unitCostCents: 1_000 },
      { type: 'RECEIVE', qty: 5, unitCostCents: 1_200 },
      { type: 'ISSUE', qty: 7 },
      { type: 'RECEIVE', qty: 2, unitCostCents: 900 },
      { type: 'ISSUE', qty: 4 },
    ]);
    let lastQty = 0;
    let lastValue = 0;
    for (const l of card.lines) {
      expect(l.runningQty).toBeGreaterThanOrEqual(0);
      expect(l.runningValueCents).toBeGreaterThanOrEqual(0);
      if (l.type === 'RECEIVE') expect(l.valueCents).toBeGreaterThanOrEqual(0);
      lastQty = l.runningQty;
      lastValue = l.runningValueCents;
    }
    expect(card.closing.onHandQty).toBe(lastQty);
    expect(card.closing.totalValueCents).toBe(lastValue);
    expect(card.lines[2].valueCents).toBe(Math.round(7 * weightedAverageUnitCost({ onHandQty: 15, totalValueCents: 16_000 })));
  });

  it('write-down is the excess of cost over NRV', () => {
    expect(inventoryWriteDownCents(100_00, 80_00)).toBe(20_00);
    expect(inventoryWriteDownCents(80_00, 100_00)).toBe(0);
    expect(inventoryWriteDownCents(100_00, 100_00)).toBe(0);
  });

  it('gross margin is expressed as a percentage', () => {
    expect(grossMarginPct(150_00, 100_00)).toBe(33.33);
    expect(grossMarginPct(0, 100)).toBe(0);
  });
});

function pick(r: { onHandQty: number; totalValueCents: number }) {
  return { onHandQty: r.onHandQty, totalValueCents: r.totalValueCents };
}
