import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '@account/shared';
import { ComplianceService } from './compliance.service';
import {
  AccountingRulesQueryDto,
  DepreciationDto,
  EinvoiceValidateDto,
  JournalValidateDto,
  PcbDto,
  PayrollLineDto,
  SstComputeDto,
  SstRateValidateDto,
  TinDto,
  TrialBalanceDto,
  ValuationDto,
} from './dto/compliance.dto';

@ApiTags('compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('compliance')
export class ComplianceController {
  constructor(private readonly svc: ComplianceService) {}

  // ---------- SST ----------
  @Get('sst/codes')
  sstCodes() {
    return this.svc.sstCodes();
  }

  @Post('sst/validate-rate')
  sstValidateRate(@Body() dto: SstRateValidateDto) {
    return this.svc.sstValidateRate(dto.rate, dto.category);
  }

  @Post('sst/compute')
  sstCompute(@Body() dto: SstComputeDto) {
    return this.svc.sstCompute(dto.lines);
  }

  @Get('sst/sst02')
  sst02(@CurrentUser() user: AuthUser, @Query('period') period: string) {
    if (!user.accountBookId) throw new Error('User has no account book');
    return this.svc.sst02ForBook(user.accountBookId, period);
  }

  // ---------- e-Invoice / TIN ----------
  @Post('tin/validate')
  tinValidate(@Body() dto: TinDto) {
    return this.svc.tinValid(dto.tin);
  }

  @Post('einvoice/validate')
  einvoiceValidate(@Body() dto: EinvoiceValidateDto) {
    return this.svc.einvoiceValidate(dto as never);
  }

  // ---------- Payroll ----------
  @Post('payroll/epf')
  payrollEpf(@Body() dto: ValuationDto) {
    return this.svc.payrollEpf(dto.amountCents);
  }

  @Post('payroll/socso-eis')
  payrollSocsoEis(@Body() dto: ValuationDto) {
    return this.svc.payrollSocsoEis(dto.amountCents);
  }

  @Post('payroll/pcb')
  payrollPcb(@Body() dto: PcbDto) {
    return this.svc.payrollPcb(dto);
  }

  @Post('payroll/line')
  payrollLine(@Body() dto: PayrollLineDto) {
    return this.svc.payrollLine(dto);
  }

  // ---------- Valuation ----------
  @Post('valuation/average')
  valuationAverage(@Body() dto: ValuationDto) {
    return this.svc.valuationAverage(dto.onHandQty ?? 0, dto.totalValueCents ?? 0);
  }

  @Post('valuation/write-down')
  valuationWriteDown(@Body() dto: ValuationDto) {
    return this.svc.valuationWriteDown(dto.amountCents, dto.nrvCents ?? 0);
  }

  @Post('valuation/gross-margin')
  grossMargin(@Body() dto: ValuationDto) {
    return this.svc.grossMargin(dto.amountCents, dto.costCents ?? 0);
  }

  // ---------- Accounting ----------
  @Get('accounting/rules')
  accountingRules() {
    return this.svc.accountingRules();
  }

  @Post('accounting/journal-validate')
  journalValidate(@Body() dto: JournalValidateDto) {
    return this.svc.journalValidate(dto.journal as never);
  }

  @Post('accounting/trial-balance')
  trialBalance(@Body() dto: TrialBalanceDto) {
    return this.svc.trialBalancePreview(dto.journals as never);
  }

  @Post('accounting/depreciation')
  depreciation(@Body() dto: DepreciationDto) {
    return this.svc.depreciation(dto.costCents, dto.salvageCents, dto.lifeYears, dto.yearsElapsed);
  }

  @Get('accounting/aging')
  aging(@Query('dueDate') dueDate: string, @Query('asOf') asOf: string) {
    return this.svc.aging(dueDate, asOf);
  }
}
