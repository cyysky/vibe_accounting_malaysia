import {
  normalBalanceOf,
  validateJournal,
  trialBalance,
  classifyAccount,
  balanceSheetTotals,
  straightLineDepreciation,
  agingBucket,
  daysBetween,
} from './accounting-rules';

const j = (lines: Array<[string, number, number]>) => ({
  lines: lines.map(([accountCode, debitCents, creditCents]) => ({
    accountCode,
    debitCents,
    creditCents,
  })),
});

describe('Double-entry accounting rules', () => {
  it('normal balance follows the accounting equation', () => {
    expect(normalBalanceOf('ASSET')).toBe('DEBIT');
    expect(normalBalanceOf('EXPENSE')).toBe('DEBIT');
    expect(normalBalanceOf('LIABILITY')).toBe('CREDIT');
    expect(normalBalanceOf('EQUITY')).toBe('CREDIT');
    expect(normalBalanceOf('REVENUE')).toBe('CREDIT');
  });

  it('accepts a balanced journal', () => {
    const v = validateJournal(
      j([
        ['1200', 105_00, 0],
        ['4000', 0, 100_00],
        ['2100', 0, 5_00],
      ]),
    );
    expect(v.ok).toBe(true);
    expect(v.totalDebitCents).toBe(105_00);
    expect(v.totalCreditCents).toBe(105_00);
  });

  it('rejects an unbalanced journal', () => {
    const v = validateJournal(
      j([
        ['1200', 105_00, 0],
        ['4000', 0, 100_00],
      ]),
    );
    expect(v.ok).toBe(false);
    expect(v.errors.join(' ')).toMatch(/unbalanced/);
  });

  it('rejects lines with both debit and credit, or no amount', () => {
    const both = validateJournal(j([['1200', 100, 100]]));
    expect(both.ok).toBe(false);
    const zero = validateJournal(j([['1200', 0, 0]]));
    expect(zero.ok).toBe(false);
    const negative = validateJournal(j([['1200', -100, 0]]));
    expect(negative.ok).toBe(false);
    expect(validateJournal({ lines: [] }).ok).toBe(false);
  });

  it('classifies standard Malaysian account codes', () => {
    expect(classifyAccount('1200')).toBe('ASSET');
    expect(classifyAccount('2100')).toBe('LIABILITY');
    expect(classifyAccount('3000')).toBe('EQUITY');
    expect(classifyAccount('4000')).toBe('REVENUE');
    expect(classifyAccount('6000')).toBe('EXPENSE');
  });

  it('trial balance of balanced journals is balanced', () => {
    const tb = trialBalance([
      j([
        ['1200', 105_00, 0],
        ['4000', 0, 100_00],
        ['2100', 0, 5_00],
      ]),
      j([
        ['1000', 105_00, 0],
        ['1200', 0, 105_00],
      ]),
    ]);
    expect(tb.balanced).toBe(true);
    expect(tb.totalDebitCents).toBe(tb.totalCreditCents);
    const bs = balanceSheetTotals(tb);
    expect(bs.balanced).toBe(true);
    expect(bs.assetsCents).toBe(105_00);
    expect(bs.liabilitiesCents).toBe(5_00);
  });

  it('trial balance of unbalanced journals is not balanced', () => {
    const tb = trialBalance([j([['1200', 100, 0], ['4000', 0, 90]])]);
    expect(tb.balanced).toBe(false);
  });

  it('straight-line depreciation accumulates correctly with no over-depreciation', () => {
    // RM10,000 cost, RM1,000 salvage, 5 years -> RM1,800/yr
    expect(straightLineDepreciation(1_000_000, 100_000, 5, 0)).toBe(0);
    expect(straightLineDepreciation(1_000_000, 100_000, 5, 1)).toBe(180_000);
    expect(straightLineDepreciation(1_000_000, 100_000, 5, 5)).toBe(900_000);
    expect(() => straightLineDepreciation(1_000_000, 100_000, 5, 6)).toThrow();
    expect(() => straightLineDepreciation(1_000_000, 100_000, 0, 1)).toThrow();
  });

  it('aging buckets map days overdue to the standard report columns', () => {
    expect(agingBucket(-1)).toBe('Current');
    expect(agingBucket(0)).toBe('Current');
    expect(agingBucket(1)).toBe('1-30');
    expect(agingBucket(30)).toBe('1-30');
    expect(agingBucket(31)).toBe('31-60');
    expect(agingBucket(60)).toBe('31-60');
    expect(agingBucket(61)).toBe('61-90');
    expect(agingBucket(90)).toBe('61-90');
    expect(agingBucket(91)).toBe('Over 90');
  });

  it('daysBetween works on ISO dates', () => {
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(daysBetween('2026-12-17', '2026-12-16')).toBe(-1);
    expect(() => daysBetween('nope', '2026-01-01')).toThrow();
  });
});
