# Lean proofs — Vibe Accounting Malaysia

Machine-checked (Lean 4) statements of the invariants that the accounting
engine relies on. They mirror the pure rules in
`apps/api/src/modules/compliance/` and are checked in CI with `lake build`.

## Requirements

- [elan](https://github.com/leanprover/elan) (Lean toolchain manager)
- Lean 4 stable (pinned in `lean-toolchain`)

```powershell
# one-time install
1 | powershell -ExecutionPolicy Bypass -File elan-init.ps1

# build + check
cd lean
lake build
lake env lean Check.lean   # prints axioms each theorem depends on
```

## What is proved

| Theorem | Statement |
| --- | --- |
| `journalDebit_append`, `journalCredit_append` | totals of a concatenated journal equal the sum of the totals |
| `balanced_append` | appending two balanced journals gives a balanced journal |
| `trial_balanced_of_all_balanced` | if every journal is balanced, the trial balance is balanced |
| `unbalanced_example` | a concrete unbalanced journal really is unbalanced |
| `divRoundHalfUp_mono` | half-up rounding is monotone in the amount |
| `tax_zero` | tax on a zero base is zero |
| `value_conservation` | issuing a value ≤ total and adding it back restores the total |
| `issue_never_exceeds_total` | an issue never leaves more value than the total |
| `receipt_then_issue_roundtrip` | receiving then issuing the same quantity at the same cost restores value |
| `net_pay_le_gross` | net pay never exceeds gross pay |
| `net_pay_total` | when deductions ≤ gross, net pay + deductions = gross |
| `ceilRinggit_multiple_100` | ringgit rounding yields a multiple of 100 sen |
| `ceilRinggit_ge` | ringgit rounding never rounds down |

All proofs use only the Lean core library plus the standard axioms
`propext`, `Classical.choice` and `Quot.sound`; no `sorry` and no custom
axioms (`lake env lean Check.lean` confirms this).
