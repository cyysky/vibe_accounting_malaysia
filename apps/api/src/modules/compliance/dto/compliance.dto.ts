import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import type { SstCategory } from '../sst-rules';

export class SstLineDto {
  @ApiProperty() @IsString() description!: string;
  @ApiProperty() @IsInt() @Min(0) amountCents!: number;
  @ApiProperty() @IsString() taxCode!: string;
}

export class SstComputeDto {
  @ApiProperty({ type: [SstLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SstLineDto)
  lines!: SstLineDto[];
}

export class SstRateValidateDto {
  @ApiProperty() @IsNumber() rate!: number;
  @ApiProperty({ enum: ['SALES_TAX', 'SERVICE_TAX', 'ZERO_RATED', 'EXEMPT'] })
  @IsIn(['SALES_TAX', 'SERVICE_TAX', 'ZERO_RATED', 'EXEMPT'])
  category!: SstCategory;
}

export class TinDto {
  @ApiProperty() @IsString() tin!: string;
}

export class EinvoiceLineDto {
  @ApiProperty() @IsString() description!: string;
  @ApiProperty() @IsNumber() quantity!: number;
  @ApiProperty() @IsInt() unitPriceCents!: number;
  @ApiProperty() @IsString() taxCode!: string;
}

export class EinvoiceValidateDto {
  @ApiProperty() @IsString() supplierTin!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() buyerTin?: string;
  @ApiProperty() @IsString() invoiceNumber!: string;
  @ApiProperty() @IsString() issueDate!: string;
  @ApiProperty() @IsString() currency!: string;
  @ApiProperty({ type: [EinvoiceLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EinvoiceLineDto)
  lines!: EinvoiceLineDto[];
}

export class ValuationDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) amountCents!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() onHandQty?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) totalValueCents?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) nrvCents?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) costCents?: number;
}

export class PcbDto {
  @ApiProperty() @IsInt() @Min(0) monthlyTaxableCents!: number;
  @ApiProperty() @IsInt() @Min(1) monthsRemaining!: number;
  @ApiProperty() @IsInt() @Min(0) ytdTaxableCents!: number;
  @ApiProperty() @IsInt() @Min(0) ytdPcbCents!: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) annualReliefsCents?: number;
}

export class PayrollLineDto extends PcbDto {
  @ApiProperty() @IsString() employeeId!: string;
  @ApiProperty() @IsInt() @Min(0) grossCents!: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) extraEpfEmployeeCents?: number;
}

export class JournalLineDto {
  @ApiProperty() @IsString() accountCode!: string;
  @ApiProperty() @IsInt() @Min(0) debitCents!: number;
  @ApiProperty() @IsInt() @Min(0) creditCents!: number;
}

export class JournalValidateDto {
  @ApiProperty({ type: [JournalLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  journal!: { lines: JournalLineDto[] };
}

export class TrialBalanceDto {
  @ApiProperty({ type: [JournalValidateDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JournalValidateDto)
  journals!: { lines: JournalLineDto[] }[];
}

export class DepreciationDto {
  @ApiProperty() @IsInt() @Min(0) costCents!: number;
  @ApiProperty() @IsInt() @Min(0) salvageCents!: number;
  @ApiProperty() @IsInt() @Min(1) lifeYears!: number;
  @ApiProperty() @IsInt() @Min(0) yearsElapsed!: number;
}

export class AccountingRulesQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}
