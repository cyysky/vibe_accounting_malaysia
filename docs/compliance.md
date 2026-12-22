# Malaysian compliance rules

Every rule lives in `apps/api/src/modules/compliance/` as a **pure function**
(integer cents in, integer cents out) and is exercised by unit tests plus the
Lean proofs in `lean/`. The API exposes them under `/api/compliance/*`
(JWT-protected).

## 1. SST / GST (Sales & Service Tax)

SST is a **single-stage** tax: there is **no input tax credit** (the opposite
of the old GST regime), so the SST-02 payable is simply the output tax
collected.

| Tax code | Meaning | Rate |
| --- | --- | --- |
| `SVAT-05` | Sales Tax 5% (essential goods) | 5% |
| `SVAT-08` | Sales Tax 8% | 8% |
| `SVAT-10` | Sales Tax 10% (standard, since 1 Jul 2025) | 10% |
| `SVAT-06` | Service Tax 6% | 6% |
| `SVAT-SVC-08` | Service Tax 8% (expanded services) | 8% |
| `ZRL` | Zero-rated | 0% |
| `EXEMPT` | Exempt | 0% |

Rules enforced by `validateSstRate` / `computeSst`:

- A rate cannot be negative or above the statutory maximum (10% sales, 8% service).
- `ZERO_RATED` and `EXEMPT` supplies must carry 0% and are reported separately on SST-02.
- Per-line tax is computed on that line's base, in integer sen, rounded **half-up**.
- SST-02 filing (`GET /api/compliance/sst/sst02?period=YYYY-MM`) builds the
  return for the period and sets the due date to the **last calendar day of the
  following month** (conservative reading of the one-month filing deadline).

Endpoints: `GET sst/codes`, `POST sst/validate-rate`, `POST sst/compute`, `GET sst/sst02`.

## 2. e-Invoice / LHDNM

`POST /api/compliance/einvoice/validate` performs pre-submission checks:

- Supplier TIN must match a valid LHDNM format — 12 digits, `IG` + 13 digits,
  or a single letter from `CDEFGHJNOT` + 14 digits.
- Invoice number present, issue date `YYYY-MM-DD`, currency a 3-letter ISO code.
- At least one line, positive quantity, non-negative unit price, known tax code.

`POST /api/compliance/tin/validate` exposes TIN validation on its own.

## 3. Inventory valuation (UBS Inventory & Billing behaviour)

Weighted-average cost (`weightedAverageUnitCost`) is the default under
MFRS 102 / MPERS:

- Rule: `WA = total stock value / units on hand`.
- Receipts add units at their purchase unit cost; issues consume at the
  current weighted average and the residual value is carried forward.
- An issue that would go below zero is rejected (`NegativeStockError`).
- Issuing the remaining units takes out exactly the remaining value so the
  closing value is 0, never negative.
- Write-down to net realisable value: `max(0, cost - NRV)`.
- Gross margin = `(price - cost) / price`.

Endpoints: `POST valuation/average`, `valuation/write-down`, `valuation/gross-margin`.

## 4. Payroll (UBS Payroll parity)

| Item | Employee | Employer | Note |
| --- | --- | --- | --- |
| EPF | 11% | 13% if wages ≤ RM5,000, else 12% | rounded up to the next ringgit |
| SOCSO | 0.5% | 1.75% | capped at RM5,000 wages |
| EIS | 0.2% | 0.2% | capped at RM5,000 wages |
| PCB | YTD-based annual tax / remaining months | — | resident individual brackets |

- Resident income tax brackets follow YA 2025 (0% → 1% → 3% → 6% → 11% → 19%
  → 25% → 26% → 28% → 30%).
- Personal relief RM9,000 (plus optional extra annual reliefs).
- `computePayrollLine` returns gross, every statutory deduction, net pay and
  the employer's total cost.
- All amounts are integer sen.

Endpoints: `POST payroll/epf`, `payroll/socso-eis`, `payroll/pcb`, `payroll/line`.

## 5. Double-entry accounting invariants

- A journal is valid only when total debits equal total credits, every line
  has an amount, no line carries both a debit and a credit, and amounts are
  non-negative integers (`validateJournal`).
- Trial balance nets each account; a set of balanced journals always
  produces a balanced trial balance.
- Statement-of-financial-position totals check `Assets = Liabilities + Equity + Profit`.
- Straight-line depreciation never exceeds `cost − salvage`.
- AR/AP aging buckets: Current, 1–30, 31–60, 61–90, Over 90.

Endpoints: `GET accounting/rules`, `POST accounting/journal-validate`,
`POST accounting/trial-balance`, `POST accounting/depreciation`,
`GET accounting/aging?dueDate=&asOf=`.

## 6. Formal verification

`lean/VibeAccounting.lean` proves the core invariants (balanced journals compose,
trial balance of balanced journals is balanced, value conservation, net-pay
bounds, ringgit rounding). `lake build` passes and `lake env lean Check.lean`
shows only the standard axioms (`propext`, `Classical.choice`, `Quot.sound`) —
no `sorry`.
