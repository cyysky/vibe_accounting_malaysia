/**
 * Inventory valuation rules (UBS Inventory & Billing behaviour) — pure logic.
 *
 * Malaysian practice under the approved accounting standards (MPERS / MFRS
 * 102 "Inventories") requires stock to be measured at the lower of cost and
 * net realisable value. This module implements the weighted-average cost
 * method (WA), which is the default in UBS Inventory & Billing:
 *
 *   WA unit cost = (total cost of units on hand) / (units on hand)
 *
 * Receipts add at their purchase unit cost; issues consume at the current
 * weighted-average cost. Issues that would drive stock below zero are
 * rejected (no negative stock).
 *
 * Cost is held in cents and unit cost in 1/10000 of a ringgit (4 decimal
 * places, matching the Decimal(18,4) columns in the schema).
 */

export interface ValuationState {
  onHandQty: number;
  /** Total inventory value on hand, in cents */
  totalValueCents: number;
}

export interface MovementResult extends ValuationState {
  /** Cost applied to this movement (cents), always >= 0 */
  movementValueCents: number;
  /** Unit cost at the moment of the movement (cents per unit, may be fractional) */
  unitCostCents: number;
}

export class NegativeStockError extends Error {
  constructor(public readonly itemId: string, public readonly requested: number) {
    super(`insufficient stock for ${itemId}: requested ${requested}`);
    this.name = 'NegativeStockError';
  }
}

/** Current weighted-average unit cost in cents (0 when empty). */
export function weightedAverageUnitCost(state: ValuationState): number {
  if (state.onHandQty <= 0) return 0;
  return state.totalValueCents / state.onHandQty;
}

/**
 * Apply a receipt: units in at unitCostCents (cents per unit).
 * Returns the new state and the value added.
 */
export function applyReceipt(
  state: ValuationState,
  qty: number,
  unitCostCents: number,
): MovementResult {
  if (!(qty > 0)) throw new Error('receipt quantity must be positive');
  if (!(unitCostCents >= 0)) throw new Error('receipt unit cost must not be negative');
  const value = Math.round(qty * unitCostCents);
  return {
    onHandQty: state.onHandQty + qty,
    totalValueCents: state.totalValueCents + value,
    movementValueCents: value,
    unitCostCents,
  };
}

/**
 * Apply an issue at the current weighted-average cost.
 * Fractional quantities are supported; the value is rounded to the nearest
 * cent and the running state keeps the residual so the sum of movements
 * always equals the state change.
 */
export function applyIssue(state: ValuationState, qty: number): MovementResult {
  if (!(qty > 0)) throw new Error('issue quantity must be positive');
  if (qty > state.onHandQty + 1e-9) {
    throw new NegativeStockError('item', qty);
  }
  const avg = weightedAverageUnitCost(state);
  const newQty = state.onHandQty - qty;
  let value: number;
  if (newQty <= 1e-9) {
    // Issue of the remaining units: take out the entire remaining value.
    value = state.totalValueCents;
    return { onHandQty: 0, totalValueCents: 0, movementValueCents: value, unitCostCents: avg };
  }
  value = Math.round(qty * avg);
  // Never let the residual value go negative.
  value = Math.min(value, state.totalValueCents);
  return {
    onHandQty: newQty,
    totalValueCents: state.totalValueCents - value,
    movementValueCents: value,
    unitCostCents: avg,
  };
}

export interface InventoryCardLine {
  type: 'RECEIVE' | 'ISSUE';
  qty: number;
  /** Cost applied to this line in cents */
  valueCents: number;
  runningQty: number;
  runningValueCents: number;
}

/** Replay a sequence of movements to produce a weighted-average inventory card. */
export function buildInventoryCard(
  opening: ValuationState,
  movements: readonly { type: 'RECEIVE' | 'ISSUE'; qty: number; unitCostCents?: number }[],
  itemId = 'item',
): { lines: InventoryCardLine[]; closing: ValuationState } {
  let state = { ...opening };
  const lines: InventoryCardLine[] = [];
  for (const m of movements) {
    let r: MovementResult;
    if (m.type === 'RECEIVE') {
      r = applyReceipt(state, m.qty, m.unitCostCents ?? 0);
    } else {
      try {
        r = applyIssue(state, m.qty);
      } catch (e) {
        throw new NegativeStockError(itemId, m.qty);
      }
    }
    state = { onHandQty: r.onHandQty, totalValueCents: r.totalValueCents };
    lines.push({
      type: m.type,
      qty: m.qty,
      valueCents: r.movementValueCents,
      runningQty: r.onHandQty,
      runningValueCents: r.totalValueCents,
    });
  }
  return { lines, closing: state };
}

/**
 * Lower-of-cost-and-NRV write-down in cents.
 * nrvCents is the net realisable value of the units on hand.
 * Returns the write-down amount (0 when cost <= NRV).
 */
export function inventoryWriteDownCents(onHandValueCents: number, nrvCents: number): number {
  if (onHandValueCents < 0 || nrvCents < 0) throw new Error('values must not be negative');
  return Math.max(0, onHandValueCents - nrvCents);
}

/** Gross margin percentage (0..100), rounded to 2 decimals. */
export function grossMarginPct(sellingPriceCents: number, costCents: number): number {
  if (sellingPriceCents <= 0) return 0;
  return Math.round(((sellingPriceCents - costCents) / sellingPriceCents) * 10000) / 100;
}
