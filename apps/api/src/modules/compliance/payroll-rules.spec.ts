import {
  ceilRinggit,
  computeEpf,
  computeSocsoEis,
  annualIncomeTaxCents,
  computePcb,
  computePayrollLine,
} from './payroll-rules';

describe('Payroll statutory rules', () => {
  it('rounds contributions up to the next ringgit', () => {
    expect(ceilRinggit(1)).toBe(100);
    expect(ceilRinggit(100)).toBe(100);
    expect(ceilRinggit(101)).toBe(200);
    expect(ceilRinggit(0)).toBe(0);
  });

  it('EPF: 11% employee, 13% employer at or below RM5,000, 12% above', () => {
    const low = computeEpf(300_000); // RM3,000
    expect(low.employeeRate).toBe(0.11);
    expect(low.employerRate).toBe(0.13);
    expect(low.employeeCents).toBe(33_000);
    expect(low.employerCents).toBe(39_000);

    const high = computeEpf(800_000); // RM8,000
    expect(high.employerRate).toBe(0.12);
    expect(high.employeeCents).toBe(88_000);
    expect(high.employerCents).toBe(96_000);

    // boundary at exactly RM5,000 -> 13%
    expect(computeEpf(500_000).employerRate).toBe(0.13);
    // rounding up: RM1,001 wages -> 11% = 110.11 -> 111.00
    expect(computeEpf(100_100).employeeCents).toBe(11_100);
  });

  it('SOCSO and EIS are capped at the RM5,000 wage ceiling', () => {
    const low = computeSocsoEis(300_000);
    expect(low.socsoEmployeeCents).toBe(1_500); // 0.5% = RM15
    expect(low.socsoEmployerCents).toBe(5_300); // 1.75% = RM52.5 -> RM53
    expect(low.eisEmployeeCents).toBe(600);
    expect(low.eisEmployerCents).toBe(600);

    const capped = computeSocsoEis(1_000_000); // RM10,000
    const atCeiling = computeSocsoEis(500_000);
    expect(capped).toEqual(atCeiling);
    expect(capped.socsoEmployeeCents).toBe(2_500);
    expect(capped.socsoEmployerCents).toBe(8_800); // 1.75% of 5,000 = 87.5 -> 88
  });

  it('annual resident income tax follows the YA2025 brackets', () => {
    expect(annualIncomeTaxCents(0)).toBe(0);
    expect(annualIncomeTaxCents(500_000)).toBe(0); // first RM5,000 at 0%
    // RM10,000 chargeable: 5,000 @0% + 5,000 @1% = RM50
    expect(annualIncomeTaxCents(1_000_000)).toBe(5_000);
    // RM20,000: 50 (first 10k) + 10,000@3% = 300 -> RM350
    expect(annualIncomeTaxCents(2_000_000)).toBe(35_000);
    // monotonic
    let prev = 0;
    for (let c = 0; c <= 12_000_000; c += 250_000) {
      const t = annualIncomeTaxCents(c);
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });

  it('PCB spreads the remaining annual tax over the remaining months', () => {
    const r = computePcb({
      monthlyTaxableCents: 600_000, // RM6,000
      monthsRemaining: 12,
      ytdTaxableCents: 0,
      ytdPcbCents: 0,
    });
    // projected RM72,000 - RM9,000 relief = RM63,000 chargeable
    expect(r.chargeableIncomeCents).toBe(6_300_000);
    expect(r.annualTaxCents).toBeGreaterThan(0);
    expect(r.pcbCents).toBe(Math.round(r.annualTaxCents / 12));
  });

  it('PCB accounts for tax already deducted year-to-date', () => {
    const base = computePcb({
      monthlyTaxableCents: 600_000,
      monthsRemaining: 6,
      ytdTaxableCents: 3_600_000,
      ytdPcbCents: 0,
    });
    const withYtd = computePcb({
      monthlyTaxableCents: 600_000,
      monthsRemaining: 6,
      ytdTaxableCents: 3_600_000,
      ytdPcbCents: 1_000_00,
    });
    expect(withYtd.pcbCents).toBeLessThan(base.pcbCents);
    expect(withYtd.pcbCents).toBe(Math.round((base.annualTaxCents - 100_000) / 6));
  });

  it('PCB never goes negative when YTD already covers the annual tax', () => {
    const r = computePcb({
      monthlyTaxableCents: 0,
      monthsRemaining: 1,
      ytdTaxableCents: 0,
      ytdPcbCents: 999_999_99,
    });
    expect(r.pcbCents).toBe(0);
  });

  it('computes a full payroll line with net pay and employer cost', () => {
    const line = computePayrollLine({
      employeeId: 'E001',
      grossCents: 500_000, // RM5,000
      monthsRemaining: 12,
      ytdTaxableCents: 0,
      ytdPcbCents: 0,
    });
    expect(line.epfEmployeeCents).toBe(55_000);
    expect(line.epfEmployerCents).toBe(65_000);
    expect(line.socsoEmployeeCents).toBe(2_500);
    expect(line.eisEmployeeCents).toBe(1_000);
    expect(line.netPayCents).toBe(500_000 - 55_000 - 2_500 - 1_000 - line.pcbCents);
    expect(line.netPayCents).toBeGreaterThan(0);
    expect(line.employerTotalCostCents).toBe(500_000 + 65_000 + line.socsoEmployerCents + line.eisEmployerCents);
  });

  it('rejects negative wages', () => {
    expect(() => computeEpf(-1)).toThrow();
    expect(() => computeSocsoEis(-1)).toThrow();
    expect(() => computePayrollLine({
      employeeId: 'E', grossCents: -1, monthsRemaining: 1, ytdTaxableCents: 0, ytdPcbCents: 0,
    })).toThrow();
  });
});
