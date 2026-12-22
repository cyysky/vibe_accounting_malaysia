/**
 * Core double-entry accounting rules — pure domain logic.
 *
 * Double-entry invariant: for every posted journal, total debits equal total
 * credits (in cents). The trial balance is balanced when the sum of debit
 * balances equals the sum of credit balances. These functions are the
 * executable mirror of the Lean proofs in `lean/` (see lean/README.md).
 *
 * Money is integer cents (sen). No floating point in any invariant path.
 */

export type NormalBalance = 'DEBIT' | 'CREDIT';
export type AccountClass = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

/** Normal balance side for each account class under the accounting equation. */
export function normalBalanceOf(cls: AccountClass): NormalBalance {
  return cls === 'ASSET' || cls === 'EXPENSE' ? 'DEBIT' : 'CREDIT';
}

export interface JournalLineCents {
  accountCode: string;
  debitCents: number;
  creditCents: number;
}

export interface JournalCents {
  lines: readonly JournalLineCents[];
}

export interface JournalValidation {
  ok: boolean;
  totalDebitCents: number;
  totalCreditCents: number;
  errors: string[];
}

/** Validate a journal: non-negative amounts, no line with both sides, balanced totals. */
export function validateJournal(j: JournalCents): JournalValidation {
  const errors: string[] = [];
  let debit = 0;
  let credit = 0;
  if (j.lines.length === 0) errors.push('journal must have at least one line');
  j.lines.forEach((l, i) => {
    if (!Number.isInteger(l.debitCents) || l.debitCents < 0) {
      errors.push(`line ${i + 1}: debit must be a non-negative integer (cents)`);
    }
    if (!Number.isInteger(l.creditCents) || l.creditCents < 0) {
      errors.push(`line ${i + 1}: credit must be a non-negative integer (cents)`);
    }
    if (l.debitCents > 0 && l.creditCents > 0) {
      errors.push(`line ${i + 1}: a line cannot carry both a debit and a credit`);
    }
    if (l.debitCents === 0 && l.creditCents === 0) {
      errors.push(`line ${i + 1}: line has no amount`);
    }
    debit += l.debitCents || 0;
    credit += l.creditCents || 0;
  });
  if (debit !== credit) {
    errors.push(`journal is unbalanced: debits ${debit} != credits ${credit}`);
  }
  return { ok: errors.length === 0, totalDebitCents: debit, totalCreditCents: credit, errors };
}

export interface TrialBalanceRow {
  accountCode: string;
  cls: AccountClass;
  debitCents: number;
  creditCents: number;
}

export interface TrialBalance {
  rows: TrialBalanceRow[];
  totalDebitCents: number;
  totalCreditCents: number;
  balanced: boolean;
}

/**
 * Build a trial balance from posted journals. Accounts are netted:
 * positive net = debit balance, negative net = credit balance.
 */
export function trialBalance(journals: readonly JournalCents[]): TrialBalance {
  const net = new Map<string, number>();
  const clsByCode = new Map<string, AccountClass>();

  for (const j of journals) {
    for (const l of j.lines) {
      const n = (l.debitCents || 0) - (l.creditCents || 0);
      net.set(l.accountCode, (net.get(l.accountCode) ?? 0) + n);
      if (!clsByCode.has(l.accountCode)) clsByCode.set(l.accountCode, classifyAccount(l.accountCode));
    }
  }

  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  for (const [accountCode, n] of [...net.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const cls = clsByCode.get(accountCode) as AccountClass;
    if (n > 0) {
      rows.push({ accountCode, cls, debitCents: n, creditCents: 0 });
      totalDebit += n;
    } else if (n < 0) {
      rows.push({ accountCode, cls, debitCents: 0, creditCents: -n });
      totalCredit += -n;
    }
  }
  return { rows, totalDebitCents: totalDebit, totalCreditCents: totalCredit, balanced: totalDebit === totalCredit };
}

/** Map a standard Malaysian 4-digit account code to its class. */
export function classifyAccount(code: string): AccountClass {
  if (code.startsWith('1')) return 'ASSET';
  if (code.startsWith('2')) return 'LIABILITY';
  if (code.startsWith('3')) return 'EQUITY';
  if (code.startsWith('4')) return 'REVENUE';
  return 'EXPENSE';
}

/** Accounting equation: Assets = Liabilities + Equity (+ profit). In cents. */
export function accountingEquationHolds(assets: number, liabilities: number, equity: number): boolean {
  return assets === liabilities + equity;
}

/**
 * Simple statement of financial position totals from a trial balance,
 * handling the fact that revenue and expense accounts close into equity.
 */
export function balanceSheetTotals(tb: TrialBalance): {
  assetsCents: number;
  liabilitiesCents: number;
  equityCents: number;
  profitCents: number;
  balanced: boolean;
} {
  let assets = 0;
  let liabilities = 0;
  let equity = 0;
  let revenue = 0;
  let expense = 0;

  for (const r of tb.rows) {
    const netDebit = r.debitCents - r.creditCents; // positive = debit balance
    switch (r.cls) {
      case 'ASSET':
        assets += netDebit;
        break;
      case 'LIABILITY':
        liabilities += -netDebit;
        break;
      case 'EQUITY':
        equity += -netDebit;
        break;
      case 'REVENUE':
        revenue += -netDebit;
        break;
      case 'EXPENSE':
        expense += netDebit;
        break;
    }
  }
  const profit = revenue - expense;
  return {
    assetsCents: assets,
    liabilitiesCents: liabilities,
    equityCents: equity,
    profitCents: profit,
    balanced: assets === liabilities + equity + profit,
  };
}

/** Straight-line depreciation: (cost - salvage) / lifeYears, in cents, last year absorbs rounding. */
export function straightLineDepreciation(
  costCents: number,
  salvageCents: number,
  lifeYears: number,
  yearsElapsed: number,
): number {
  if (lifeYears <= 0) throw new Error('useful life must be positive');
  if (costCents < salvageCents) throw new Error('cost must be at least salvage value');
  if (yearsElapsed < 0 || yearsElapsed > lifeYears) throw new Error('years elapsed out of range');
  if (yearsElapsed === 0) return 0;
  const annual = Math.round((costCents - salvageCents) / lifeYears);
  return yearsElapsed >= lifeYears ? costCents - salvageCents : annual * yearsElapsed;
}

/** Aging bucket for a receivable/payable in days past due. */
export function agingBucket(daysOverdue: number): 'Current' | '1-30' | '31-60' | '61-90' | 'Over 90' {
  if (daysOverdue <= 0) return 'Current';
  if (daysOverdue <= 30) return '1-30';
  if (daysOverdue <= 60) return '31-60';
  if (daysOverdue <= 90) return '61-90';
  return 'Over 90';
}

/** Days between two ISO dates (YYYY-MM-DD), b < a yields negative. */
export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso + 'T00:00:00Z');
  const b = Date.parse(toIso + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) throw new Error('invalid ISO date');
  return Math.round((b - a) / 86_400_000);
}
