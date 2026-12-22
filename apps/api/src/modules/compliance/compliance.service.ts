import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  SST_TAX_CODES,
  computeSst,
  buildSst02Return,
  validateSstRate,
  isValidTin,
  validateEinvoice,
  type SstCategory,
  type SstLineInput,
} from './sst-rules';
import { computeEpf, computeSocsoEis, computePcb, computePayrollLine } from './payroll-rules';
import {
  weightedAverageUnitCost,
  inventoryWriteDownCents,
  grossMarginPct,
} from './valuation-rules';
import {
  validateJournal,
  trialBalance,
  balanceSheetTotals,
  normalBalanceOf,
  straightLineDepreciation,
  agingBucket,
  daysBetween,
  type JournalCents,
} from './accounting-rules';

@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Statutory SST code table + validation of a proposed rate. */
  sstCodes() {
    return { codes: SST_TAX_CODES, maxLawfulRate: 0.1 };
  }

  sstValidateRate(rate: number, category: SstCategory) {
    const error = validateSstRate(rate, category);
    return { valid: error === null, error };
  }

  sstCompute(lines: SstLineInput[]) {
    return computeSst(lines);
  }

  sst02(taxablePeriod: string, documents: Parameters<typeof buildSst02Return>[1]) {
    return buildSst02Return(taxablePeriod, documents);
  }

  /** Compute SST for every issued customer invoice in a YYYY-MM period and build the SST-02. */
  async sst02ForBook(bookId: string, taxablePeriod: string) {
    const [y, m] = taxablePeriod.split('-').map(Number);
    if (!y || !m) throw new Error('taxablePeriod must be YYYY-MM');
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 1));
    const invoices = await this.prisma.customerInvoice.findMany({
      where: { accountBookId: bookId, date: { gte: start, lt: end } },
      include: { lines: { include: { taxCode: true } } },
    });
    const docs = invoices.map((inv) =>
      computeSst(
        inv.lines.map((l) => ({
          description: l.description ?? 'item',
          amountCents: Math.round(Number(l.subtotal ?? 0) * 100),
          taxCode: l.taxCode?.code ?? 'ZRL',
        })),
      ),
    );
    return buildSst02Return(taxablePeriod, docs);
  }

  tinValid(tin: string) {
    return { valid: isValidTin(tin) };
  }

  einvoiceValidate(payload: Parameters<typeof validateEinvoice>[0]) {
    const errors = validateEinvoice(payload);
    return { valid: errors.length === 0, errors };
  }

  payrollEpf(wagesCents: number) {
    return computeEpf(wagesCents);
  }

  payrollSocsoEis(wagesCents: number) {
    return computeSocsoEis(wagesCents);
  }

  payrollPcb(input: Parameters<typeof computePcb>[0]) {
    return computePcb(input);
  }

  payrollLine(input: Parameters<typeof computePayrollLine>[0]) {
    return computePayrollLine(input);
  }

  valuationAverage(onHandQty: number, totalValueCents: number) {
    return { unitCostCents: weightedAverageUnitCost({ onHandQty, totalValueCents }) };
  }

  valuationWriteDown(onHandValueCents: number, nrvCents: number) {
    return { writeDownCents: inventoryWriteDownCents(onHandValueCents, nrvCents) };
  }

  grossMargin(sellingPriceCents: number, costCents: number) {
    return { marginPct: grossMarginPct(sellingPriceCents, costCents) };
  }

  journalValidate(journal: JournalCents) {
    return validateJournal(journal);
  }

  accountingRules() {
    return {
      normalBalance: {
        ASSET: normalBalanceOf('ASSET'),
        LIABILITY: normalBalanceOf('LIABILITY'),
        EQUITY: normalBalanceOf('EQUITY'),
        REVENUE: normalBalanceOf('REVENUE'),
        EXPENSE: normalBalanceOf('EXPENSE'),
      },
      agingBuckets: ['Current', '1-30', '31-60', '61-90', 'Over 90'],
    };
  }

  trialBalancePreview(journals: JournalCents[]) {
    const tb = trialBalance(journals);
    return { ...tb, balanceSheet: balanceSheetTotals(tb) };
  }

  depreciation(costCents: number, salvageCents: number, lifeYears: number, yearsElapsed: number) {
    return { accumulatedDepreciationCents: straightLineDepreciation(costCents, salvageCents, lifeYears, yearsElapsed) };
  }

  aging(dueDateIso: string, asOfIso: string) {
    const daysOverdue = daysBetween(dueDateIso, asOfIso);
    return { daysOverdue, bucket: agingBucket(daysOverdue) };
  }
}
