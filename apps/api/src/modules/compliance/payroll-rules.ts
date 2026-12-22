/**
 * Malaysian payroll statutory rules — pure domain logic.
 *
 * Covers the instruments UBS Payroll implements:
 *  - EPF (Employees Provident Fund, Act 452): employee 11%, employer 12%
 *    (13% for monthly wages <= RM5,000); statutory contributions rounded up
 *    to the next ringgit per the Third Schedule.
 *  - SOCSO (PERKESO, Act 4): employee ~0.5%, employer ~1.75%, capped at the
 *    RM5,000 wage ceiling (contribution table; the 2024 ceiling is RM5,000).
 *  - EIS (Act 800): employee 0.2%, employer 0.2%, same RM5,000 ceiling.
 *  - PCB (Potongan Cukai Bulanan / MTD): monthly tax deduction under the
 *    Income Tax Act 1967; we implement the YTD-based relief model for a
 *    resident individual with the standard reliefs.
 *
 * All money is handled in cents (sen) with integer arithmetic; statutory
 * deductions round UP to the next ringgit where the law requires it.
 */

/** EPF wage ceiling / SOCSO ceiling in cents. */
export const EPF_WAGE_CEILING_CENTS = 2_000_000; // RM20,000 (EPF has no ceiling for the 12% band; cap for table lookup)
export const SOCSO_WAGE_CEILING_CENTS = 500_000; // RM5,000
export const EIS_WAGE_CEILING_CENTS = 500_000;

export const EPF_EMPLOYEE_RATE = 0.11;
export const EPF_EMPLOYER_RATE_LOW = 0.13; // wages <= RM5,000
export const EPF_EMPLOYER_RATE_HIGH = 0.12; // wages > RM5,000
export const EPF_EMPLOYER_THRESHOLD_CENTS = 500_000;

export const SOCSO_EMPLOYEE_RATE = 0.005;
export const SOCSO_EMPLOYER_RATE = 0.0175;
export const EIS_EMPLOYEE_RATE = 0.002;
export const EIS_EMPLOYER_RATE = 0.002;

/** Round a cent amount UP to the next whole ringgit (statutory rounding). */
export function ceilRinggit(cents: number): number {
  if (cents < 0) throw new Error('negative contribution');
  return Math.ceil(cents / 100) * 100;
}

export interface EpfContribution {
  employeeCents: number;
  employerCents: number;
  /** The statutory rate pair actually applied */
  employeeRate: number;
  employerRate: number;
}

/** EPF contributions on monthly wages (cents). Rounded up to the next ringgit. */
export function computeEpf(wagesCents: number): EpfContribution {
  if (wagesCents < 0) throw new Error('wages must not be negative');
  const employerRate =
    wagesCents <= EPF_EMPLOYER_THRESHOLD_CENTS ? EPF_EMPLOYER_RATE_LOW : EPF_EMPLOYER_RATE_HIGH;
  return {
    employeeCents: ceilRinggit(Math.round(wagesCents * EPF_EMPLOYEE_RATE)),
    employerCents: ceilRinggit(Math.round(wagesCents * employerRate)),
    employeeRate: EPF_EMPLOYEE_RATE,
    employerRate,
  };
}

export interface SocsoEisContribution {
  socsoEmployeeCents: number;
  socsoEmployerCents: number;
  eisEmployeeCents: number;
  eisEmployerCents: number;
}

/** SOCSO + EIS on monthly wages (cents), capped at the RM5,000 ceiling. */
export function computeSocsoEis(wagesCents: number): SocsoEisContribution {
  if (wagesCents < 0) throw new Error('wages must not be negative');
  const base = Math.min(wagesCents, SOCSO_WAGE_CEILING_CENTS);
  const eisBase = Math.min(wagesCents, EIS_WAGE_CEILING_CENTS);
  return {
    socsoEmployeeCents: ceilRinggit(Math.round(base * SOCSO_EMPLOYEE_RATE)),
    socsoEmployerCents: ceilRinggit(Math.round(base * SOCSO_EMPLOYER_RATE)),
    eisEmployeeCents: ceilRinggit(Math.round(eisBase * EIS_EMPLOYEE_RATE)),
    eisEmployerCents: ceilRinggit(Math.round(eisBase * EIS_EMPLOYER_RATE)),
  };
}

/**
 * Resident individual income tax rates (YA 2025, Income Tax Act 1967 Schedule 1).
 * Brackets are [lowerBoundCents, rate] with the top bracket open-ended.
 */
const RESIDENT_BRACKETS: ReadonlyArray<{ from: number; rate: number }> = [
  { from: 0, rate: 0 },
  { from: 500_000, rate: 0.01 },
  { from: 1_000_000, rate: 0.03 },
  { from: 2_000_000, rate: 0.06 },
  { from: 3_500_000, rate: 0.11 },
  { from: 5_000_000, rate: 0.19 },
  { from: 7_000_000, rate: 0.25 },
  { from: 10_000_000, rate: 0.26 },
  { from: 40_000_000, rate: 0.28 },
  { from: 60_000_000, rate: 0.30 },
  { from: 200_000_000, rate: 0.30 },
];

/** Personal relief in cents: RM9,000 */
export const PERSONAL_RELIEF_CENTS = 900_000;

/** Compute annual resident income tax (cents) on chargeable income (cents). */
export function annualIncomeTaxCents(chargeableCents: number): number {
  if (chargeableCents <= 0) return 0;
  let tax = 0;
  for (let i = 0; i < RESIDENT_BRACKETS.length; i++) {
    const b = RESIDENT_BRACKETS[i];
    const next = RESIDENT_BRACKETS[i + 1];
    if (chargeableCents <= b.from) break;
    const upper = next ? Math.min(chargeableCents, next.from) : chargeableCents;
    tax += Math.round((upper - b.from) * b.rate);
  }
  return tax;
}

export interface PcbInput {
  /** Monthly taxable remuneration in cents (after EPF employee deduction) */
  monthlyTaxableCents: number;
  /** Months remaining in the year including this one (at least 1) */
  monthsRemaining: number;
  /** YTD taxable remuneration before this month, in cents */
  ytdTaxableCents: number;
  /** YTD PCB already deducted, in cents */
  ytdPcbCents: number;
  /** Additional annual reliefs claimed (cents) */
  annualReliefsCents?: number;
}

export interface PcbResult {
  pcbCents: number;
  annualTaxCents: number;
  chargeableIncomeCents: number;
  effectiveRate: number;
}

/**
 * YTD-based monthly tax deduction for a resident employee.
 * Projected annual income = YTD + monthly * monthsRemaining.
 * Chargeable income = projected - personal relief - other reliefs.
 * Tax already covered by YTD PCB is spread over the remaining months.
 */
export function computePcb(input: PcbInput): PcbResult {
  const { monthlyTaxableCents, monthsRemaining, ytdTaxableCents, ytdPcbCents } = input;
  if (monthlyTaxableCents < 0) throw new Error('monthly taxable must not be negative');
  if (monthsRemaining < 1) throw new Error('monthsRemaining must be at least 1');
  if (ytdTaxableCents < 0 || ytdPcbCents < 0) throw new Error('YTD values must not be negative');

  const projected = ytdTaxableCents + monthlyTaxableCents * monthsRemaining;
  const reliefs = PERSONAL_RELIEF_CENTS + (input.annualReliefsCents ?? 0);
  const chargeable = Math.max(0, projected - reliefs);
  const annualTax = annualIncomeTaxCents(chargeable);
  const remainingTax = Math.max(0, annualTax - ytdPcbCents);
  const pcb = Math.round(remainingTax / monthsRemaining);

  return {
    pcbCents: pcb,
    annualTaxCents: annualTax,
    chargeableIncomeCents: chargeable,
    effectiveRate: projected > 0 ? annualTax / projected : 0,
  };
}

export interface PayrollLineInput {
  employeeId: string;
  grossCents: number;
  monthlyTaxableCents?: number;
  monthsRemaining: number;
  ytdTaxableCents: number;
  ytdPcbCents: number;
  annualReliefsCents?: number;
  /** Optional voluntary EPF contribution above the statutory rate */
  extraEpfEmployeeCents?: number;
}

export interface PayrollLineResult {
  employeeId: string;
  grossCents: number;
  epfEmployeeCents: number;
  epfEmployerCents: number;
  socsoEmployeeCents: number;
  socsoEmployerCents: number;
  eisEmployeeCents: number;
  eisEmployerCents: number;
  pcbCents: number;
  netPayCents: number;
  employerTotalCostCents: number;
}

/** Compute a full payroll line: statutory deductions, PCB and net pay. */
export function computePayrollLine(line: PayrollLineInput): PayrollLineResult {
  if (line.grossCents < 0) throw new Error('gross pay must not be negative');
  const epf = computeEpf(line.grossCents);
  const socso = computeSocsoEis(line.grossCents);
  const monthsRemaining = Math.max(1, line.monthsRemaining);
  const monthlyTaxable = line.monthlyTaxableCents ?? line.grossCents;
  const pcb = computePcb({
    monthlyTaxableCents: Math.max(0, monthlyTaxable - epf.employeeCents),
    monthsRemaining,
    ytdTaxableCents: line.ytdTaxableCents,
    ytdPcbCents: line.ytdPcbCents,
    annualReliefsCents: line.annualReliefsCents,
  });

  const epfEmployee = epf.employeeCents + (line.extraEpfEmployeeCents ?? 0);
  const netPay =
    line.grossCents -
    epfEmployee -
    socso.socsoEmployeeCents -
    socso.eisEmployeeCents -
    pcb.pcbCents;

  return {
    employeeId: line.employeeId,
    grossCents: line.grossCents,
    epfEmployeeCents: epfEmployee,
    epfEmployerCents: epf.employerCents,
    socsoEmployeeCents: socso.socsoEmployeeCents,
    socsoEmployerCents: socso.socsoEmployerCents,
    eisEmployeeCents: socso.eisEmployeeCents,
    eisEmployerCents: socso.eisEmployerCents,
    pcbCents: pcb.pcbCents,
    netPayCents: netPay,
    employerTotalCostCents:
      line.grossCents +
      epf.employerCents +
      socso.socsoEmployerCents +
      socso.eisEmployerCents,
  };
}
