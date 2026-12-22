/**
 * Malaysian SST (Sales & Service Tax) rules — pure domain logic.
 *
 * Statutory basis (as of 2025/2026):
 *  - Sales Tax: 5% or 10% on taxable goods (Sales Tax Act 2018). Rate raised
 *    to 10% on various non-essential goods from 1 July 2025; 5% retained on
 *    essential goods.
 *  - Service Tax: 6% on prescribed services (Service Tax Act 2018); 8% on
 *    the expanded/selected services from 1 March 2025 (e.g. brokerage,
 *    logistics, karaoke, etc.).
 *  - Zero-rated and exempt supplies bear no tax but must be reported in the
 *    SST-02 return separately.
 *  - SST is a single-stage tax: no input tax credit. Input tax is NOT
 *    creditable against output tax (unlike the old GST regime).
 *    Therefore the SST-02 "amount payable" is simply total output tax less
 *    any *deductible* items explicitly allowed by the legislation; in the
 *    standard return for a taxable person, output tax is what is remitted.
 *
 * Monetary arithmetic is done in integer cents (sen) so that rounding is
 * deterministic: half-up (0.5 sen rounds up). No floating point in the tax
 * computation path.
 */

export type SstCategory = 'SALES_TAX' | 'SERVICE_TAX' | 'ZERO_RATED' | 'EXEMPT';

export interface SstTaxCode {
  /** UBS-compatible tax code, e.g. "SVAT-10" */
  code: string;
  name: string;
  category: SstCategory;
  /** Rate as a fraction, e.g. 0.10 for 10% */
  rate: number;
}

/** Statutory rate table. Codes match the seed data used by the app. */
export const SST_TAX_CODES: readonly SstTaxCode[] = [
  { code: 'SVAT-05', name: 'Sales Tax 5%', category: 'SALES_TAX', rate: 0.05 },
  { code: 'SVAT-08', name: 'Sales Tax 8%', category: 'SALES_TAX', rate: 0.08 },
  { code: 'SVAT-10', name: 'Sales Tax 10%', category: 'SALES_TAX', rate: 0.10 },
  { code: 'SVAT-06', name: 'Service Tax 6%', category: 'SERVICE_TAX', rate: 0.06 },
  { code: 'SVAT-SVC-08', name: 'Service Tax 8%', category: 'SERVICE_TAX', rate: 0.08 },
  { code: 'ZRL', name: 'Zero-Rated', category: 'ZERO_RATED', rate: 0.0 },
  { code: 'EXEMPT', name: 'Exempt', category: 'EXEMPT', rate: 0.0 },
] as const;

/** Highest legal headline rate (10% sales tax, 8% service tax). */
export const MAX_LAWFUL_RATE = 0.10;

/** Round half-up integer division: (a + b/2) / b for non-negative a, positive b. */
export function divRoundHalfUp(a: number, b: number): number {
  if (!Number.isInteger(a) || !Number.isInteger(b)) throw new Error('integer cents required');
  if (b <= 0) throw new Error('denominator must be positive');
  if (a < 0) return -divRoundHalfUp(-a, b);
  return Math.floor((a * 2 + b) / (2 * b));
}

/** Validate a custom tax code against statutory limits. Returns error message or null. */
export function validateSstRate(rate: number, category: SstCategory): string | null {
  if (!Number.isFinite(rate)) return 'rate must be a finite number';
  if (rate < 0) return 'rate must not be negative';
  if (rate > MAX_LAWFUL_RATE) return `rate ${rate} exceeds the statutory maximum of ${MAX_LAWFUL_RATE}`;
  if (category === 'ZERO_RATED' || category === 'EXEMPT') {
    return rate === 0 ? null : `${category} supplies must carry a 0% rate`;
  }
  if (category === 'SERVICE_TAX' && rate > 0.08) return 'service tax must not exceed 8%';
  return null;
}

/** Tax on a single line, in cents, rounded half-up. */
export function lineTaxCents(taxableBaseCents: number, rate: number): number {
  if (taxableBaseCents < 0) throw new Error('taxable base must not be negative');
  // rate in basis points (1/10000) to stay in integers: 0.10 -> 1000 bps
  const bps = Math.round(rate * 10000);
  return divRoundHalfUp(taxableBaseCents * bps, 10000);
}

export interface SstLineInput {
  description: string;
  /** Gross amount before tax, in sen */
  amountCents: number;
  taxCode: string;
}

export interface SstLineResult {
  description: string;
  amountCents: number;
  taxCode: string;
  category: SstCategory;
  rate: number;
  taxCents: number;
  totalCents: number;
}

export interface SstDocumentResult {
  lines: SstLineResult[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  /** Tax split for the SST-02 return */
  byCategory: Record<SstCategory, number>;
}

/**
 * Compute SST for a document. Each line is taxed on its own base and rounded
 * individually (the treatment required for a per-line tax invoice).
 */
export function computeSst(lines: readonly SstLineInput[]): SstDocumentResult {
  const byCategory: Record<SstCategory, number> = {
    SALES_TAX: 0,
    SERVICE_TAX: 0,
    ZERO_RATED: 0,
    EXEMPT: 0,
  };
  const out: SstLineResult[] = [];
  let subtotal = 0;
  let tax = 0;

  for (const line of lines) {
    if (line.amountCents < 0) throw new Error(`negative line amount: ${line.description}`);
    const code = SST_TAX_CODES.find((c) => c.code === line.taxCode);
    if (!code) throw new Error(`unknown SST tax code: ${line.taxCode}`);
    const t = lineTaxCents(line.amountCents, code.rate);
    subtotal += line.amountCents;
    tax += t;
    byCategory[code.category] += t;
    out.push({
      description: line.description,
      amountCents: line.amountCents,
      taxCode: code.code,
      category: code.category,
      rate: code.rate,
      taxCents: t,
      totalCents: line.amountCents + t,
    });
  }

  return { lines: out, subtotalCents: subtotal, taxCents: tax, totalCents: subtotal + tax, byCategory };
}

export interface Sst02Return {
  taxablePeriod: string;
  salesTaxPayableCents: number;
  serviceTaxPayableCents: number;
  zeroRatedCents: number;
  exemptCents: number;
  /** Total amount payable to LHDNM for the period (SST is single-stage: no input credit). */
  totalPayableCents: number;
  dueDate: string;
}

/**
 * Build an SST-02 summary. Filing is due the last working day of the
 * following month (s.26 Sales Tax Act / s.29 Service Tax Act); we return the
 * last calendar day of the following month as the conservative due date.
 */
export function buildSst02Return(
  taxablePeriod: string,
  documents: readonly SstDocumentResult[],
): Sst02Return {
  let salesTax = 0;
  let serviceTax = 0;
  let zero = 0;
  let exempt = 0;
  for (const d of documents) {
    salesTax += d.byCategory.SALES_TAX;
    serviceTax += d.byCategory.SERVICE_TAX;
    zero += d.byCategory.ZERO_RATED;
    exempt += d.byCategory.EXEMPT;
  }
  const [y, m] = taxablePeriod.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) throw new Error(`invalid taxable period: ${taxablePeriod}`);
  // day 0 of the month after the following month = last day of the following month
  const next = new Date(Date.UTC(y, m + 1, 0));
  const dueDate = next.toISOString().slice(0, 10);

  return {
    taxablePeriod,
    salesTaxPayableCents: salesTax,
    serviceTaxPayableCents: serviceTax,
    zeroRatedCents: zero,
    exemptCents: exempt,
    totalPayableCents: salesTax + serviceTax,
    dueDate,
  };
}

/** LHDNM TIN validation: 15 characters — "C"/"I"/"D"/"E"/"F"/"G"/"H"/"J"/"L"/"N"/"O"/"T" prefix + 14 digits, or 12 digits (old format). */
export function isValidTin(tin: string): boolean {
  if (/^\d{12}$/.test(tin)) return true;
  if (/^[CDEFGHJNOT]\d{14}$/.test(tin)) return true;
  if (/^IG\d{13}$/.test(tin)) return true;
  return false;
}

export interface EinvoiceMandatoryFields {
  supplierTin: string;
  buyerTin?: string;
  invoiceNumber: string;
  issueDate: string;
  currency: string;
  lines: readonly { description: string; quantity: number; unitPriceCents: number; taxCode: string }[];
}

/**
 * Pre-submission checks for a Malaysian e-Invoice (MyInvois UBL 2.1).
 * Returns a list of violations; empty means eligible for submission.
 */
export function validateEinvoice(f: EinvoiceMandatoryFields): string[] {
  const errors: string[] = [];
  if (!f.supplierTin || !isValidTin(f.supplierTin)) errors.push('supplier TIN is missing or invalid');
  if (f.buyerTin && !isValidTin(f.buyerTin)) errors.push('buyer TIN is invalid');
  if (!f.invoiceNumber) errors.push('invoice number is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.issueDate)) errors.push('issue date must be YYYY-MM-DD');
  if (!/^[A-Z]{3}$/.test(f.currency)) errors.push('currency must be a 3-letter ISO code');
  if (f.lines.length === 0) errors.push('at least one invoice line is required');
  f.lines.forEach((l, i) => {
    if (!l.description) errors.push(`line ${i + 1}: description is required`);
    if (!(l.quantity > 0)) errors.push(`line ${i + 1}: quantity must be positive`);
    if (!(l.unitPriceCents >= 0)) errors.push(`line ${i + 1}: unit price must not be negative`);
    if (!SST_TAX_CODES.some((c) => c.code === l.taxCode)) {
      errors.push(`line ${i + 1}: unknown tax code ${l.taxCode}`);
    }
  });
  return errors;
}
