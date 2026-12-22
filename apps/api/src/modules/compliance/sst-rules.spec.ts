import {
  SST_TAX_CODES,
  divRoundHalfUp,
  validateSstRate,
  lineTaxCents,
  computeSst,
  buildSst02Return,
  isValidTin,
  validateEinvoice,
} from './sst-rules';

describe('SST rules', () => {
  it('exposes the statutory code table with lawful rates only', () => {
    expect(SST_TAX_CODES.length).toBeGreaterThan(0);
    for (const c of SST_TAX_CODES) {
      expect(c.rate).toBeGreaterThanOrEqual(0);
      expect(c.rate).toBeLessThanOrEqual(0.1);
    }
  });

  it('rounds half-up in integer cents', () => {
    expect(divRoundHalfUp(5, 10)).toBe(1);
    expect(divRoundHalfUp(4, 10)).toBe(0);
    expect(divRoundHalfUp(15, 10)).toBe(2);
    expect(divRoundHalfUp(0, 10)).toBe(0);
    expect(() => divRoundHalfUp(1.5 as never, 2)).toThrow();
    expect(divRoundHalfUp(-5, 10)).toBe(-1);
  });

  it('computes 10% sales tax on a single line', () => {
    expect(lineTaxCents(100_00, 0.1)).toBe(10_00);
    expect(lineTaxCents(1_00, 0.1)).toBe(10);
    expect(lineTaxCents(1_05, 0.1)).toBe(11); // 10.5 sen -> 11
    expect(lineTaxCents(1_04, 0.1)).toBe(10);
  });

  it('rejects unlawful rates', () => {
    expect(validateSstRate(-0.01, 'SALES_TAX')).not.toBeNull();
    expect(validateSstRate(0.11, 'SALES_TAX')).not.toBeNull();
    expect(validateSstRate(0.09, 'SERVICE_TAX')).not.toBeNull();
    expect(validateSstRate(0.01, 'ZERO_RATED')).not.toBeNull();
    expect(validateSstRate(0.0, 'ZERO_RATED')).toBeNull();
    expect(validateSstRate(0.1, 'SALES_TAX')).toBeNull();
    expect(validateSstRate(0.08, 'SERVICE_TAX')).toBeNull();
  });

  it('computes a multi-line document split by category', () => {
    const r = computeSst([
      { description: 'GPU', amountCents: 150_000, taxCode: 'SVAT-10' },
      { description: 'Installation', amountCents: 20_000, taxCode: 'SVAT-SVC-08' },
      { description: 'Rice', amountCents: 5_000, taxCode: 'ZRL' },
      { description: 'Medical', amountCents: 1_000, taxCode: 'EXEMPT' },
    ]);
    expect(r.subtotalCents).toBe(176_000);
    expect(r.lines[0].taxCents).toBe(15_000);
    expect(r.lines[1].taxCents).toBe(1_600);
    expect(r.byCategory.SALES_TAX).toBe(15_000);
    expect(r.byCategory.SERVICE_TAX).toBe(1_600);
    expect(r.byCategory.ZERO_RATED).toBe(0);
    expect(r.byCategory.EXEMPT).toBe(0);
    expect(r.taxCents).toBe(16_600);
    expect(r.totalCents).toBe(192_600);
  });

  it('rejects unknown tax codes and negative amounts', () => {
    expect(() => computeSst([{ description: 'x', amountCents: 100, taxCode: 'NOPE' }])).toThrow(/unknown SST/);
    expect(() => computeSst([{ description: 'x', amountCents: -1, taxCode: 'ZRL' }])).toThrow();
  });

  it('builds the SST-02 return with total payable and marches due date', () => {
    const doc = computeSst([{ description: 'x', amountCents: 100_000, taxCode: 'SVAT-10' }]);
    const ret = buildSst02Return('2026-07', [doc]);
    expect(ret.salesTaxPayableCents).toBe(10_000);
    expect(ret.serviceTaxPayableCents).toBe(0);
    expect(ret.totalPayableCents).toBe(10_000);
    // Filing due the last day of the following month
    expect(ret.dueDate).toBe('2026-08-31');
    expect(buildSst02Return('2026-12', [doc]).dueDate).toBe('2027-01-31');
    expect(() => buildSst02Return('2026-13', [doc])).toThrow();
  });

  it('validates LHDNM TIN formats', () => {
    expect(isValidTin('IG1234567890123')).toBe(true);
    expect(isValidTin('C12345678901234')).toBe(true);
    expect(isValidTin('123456789012')).toBe(true);
    expect(isValidTin('12345')).toBe(false);
    expect(isValidTin('X12345678901234')).toBe(false);
  });

  it('validates e-invoice mandatory fields', () => {
    const errors = validateEinvoice({
      supplierTin: 'bad',
      invoiceNumber: '',
      issueDate: '17/12/2026',
      currency: 'RM',
      lines: [{ description: 'x', quantity: 0, unitPriceCents: 100, taxCode: 'SVAT-10' }],
    });
    expect(errors.length).toBeGreaterThanOrEqual(5);
    const ok = validateEinvoice({
      supplierTin: 'IG1234567890123',
      buyerTin: 'C12345678901234',
      invoiceNumber: 'INV-001',
      issueDate: '2026-12-17',
      currency: 'MYR',
      lines: [{ description: 'GPU', quantity: 1, unitPriceCents: 150_000, taxCode: 'SVAT-10' }],
    });
    expect(ok).toEqual([]);
  });
});
