/-!
Vibe Accounting Malaysia — machine-checked invariants.

These proofs mirror the executable rules in `apps/api/src/modules/compliance/`
(`accounting-rules.ts`, `sst-rules.ts`, `valuation-rules.ts`,
`payroll-rules.ts`). All quantities are natural numbers in sen (cents).

The file is Mathlib-free and uses only the Lean 4 core library.
-/
namespace VibeAccounting

/-! ## 1. Double-entry bookkeeping -/

/-- Total debit of a journal given as a list of (debit, credit) pairs. -/
def journalDebit : List (Nat × Nat) → Nat
  | [] => 0
  | (d, _) :: t => d + journalDebit t

/-- Total credit of a journal. -/
def journalCredit : List (Nat × Nat) → Nat
  | [] => 0
  | (_, c) :: t => c + journalCredit t

/-- A journal is balanced when debits equal credits. -/
def Balanced (j : List (Nat × Nat)) : Prop := journalDebit j = journalCredit j

theorem balanced_nil : Balanced [] := rfl

theorem journalDebit_append (xs ys : List (Nat × Nat)) :
    journalDebit (xs ++ ys) = journalDebit xs + journalDebit ys := by
  induction xs with
  | nil => simp [journalDebit]
  | cons x xs ih =>
    cases x with
    | mk d c =>
      simp [journalDebit, ih]
      omega

theorem journalCredit_append (xs ys : List (Nat × Nat)) :
    journalCredit (xs ++ ys) = journalCredit xs + journalCredit ys := by
  induction xs with
  | nil => simp [journalCredit]
  | cons x xs ih =>
    cases x with
    | mk d c =>
      simp [journalCredit, ih]
      omega

/-- Appending two balanced journals yields a balanced journal. -/
theorem balanced_append {xs ys : List (Nat × Nat)} (hx : Balanced xs) (hy : Balanced ys) :
    Balanced (xs ++ ys) := by
  unfold Balanced at *
  rw [journalDebit_append, journalCredit_append, hx, hy]

/-! ## 2. Trial balance -/

/-- Sum of the debit totals of a list of journals. -/
def trialDebit : List (List (Nat × Nat)) → Nat
  | [] => 0
  | j :: js => journalDebit j + trialDebit js

/-- Sum of the credit totals of a list of journals. -/
def trialCredit : List (List (Nat × Nat)) → Nat
  | [] => 0
  | j :: js => journalCredit j + trialCredit js

/-- Every journal balanced ⇒ the trial balance is balanced. -/
theorem trial_balanced_of_all_balanced (js : List (List (Nat × Nat)))
    (h : ∀ j, j ∈ js → Balanced j) : trialDebit js = trialCredit js := by
  induction js with
  | nil => rfl
  | cons j js ih =>
    have hj : Balanced j := h j (List.mem_cons_self ..)
    have hjs : ∀ k, k ∈ js → Balanced k := fun k hk => h k (List.mem_cons_of_mem _ hk)
    have ih' := ih hjs
    unfold trialDebit trialCredit
    rw [hj, ih']

/-- A trial balance can be unbalanced: the class of all journals is not balanced. -/
theorem unbalanced_example : journalDebit [(100, 0), (0, 99)] ≠ journalCredit [(100, 0), (0, 99)] := by
  decide

/-! ## 3. Rounding (half-up to the nearest sen) -/

/-- Integer half-up division: `(a + b/2) / b`, expressed without division of halves. -/
def divRoundHalfUp (a b : Nat) : Nat := (2 * a + b) / (2 * b)

/-- Rounding half-up is monotone in the amount. -/
theorem divRoundHalfUp_mono {a₁ a₂ b : Nat} (h : a₁ ≤ a₂) :
    divRoundHalfUp a₁ b ≤ divRoundHalfUp a₂ b := by
  unfold divRoundHalfUp
  apply Nat.div_le_div_right
  omega

/-- Tax on zero base is zero. -/
theorem tax_zero (b : Nat) (hb : 0 < b) : divRoundHalfUp 0 b = 0 := by
  unfold divRoundHalfUp
  rw [Nat.mul_zero, Nat.zero_add]
  exact Nat.div_eq_of_lt (by omega)

/-! ## 4. Inventory valuation (value conservation) -/

/-- Removing a value `v` (which is at most the total `t`) leaves `t - v`,
    and adding `v` back restores the total. -/
theorem value_conservation {t v : Nat} (h : v ≤ t) : t - v + v = t := by
  omega

/-- An issue of less than all units cannot produce a negative remaining value:
    the remaining value `t - v` with `v ≤ t` is non-negative and never exceeds `t`. -/
theorem issue_never_exceeds_total {t v : Nat} (h : v ≤ t) : t - v ≤ t := by
  omega

/-- Receipts and issues cancel: receiving `q` units at unit cost and then
    issuing the same `q` units at the same unit cost restores the value. -/
theorem receipt_then_issue_roundtrip (v q c : Nat) :
    v + q * c - q * c = v := by
  omega

/-! ## 5. Payroll -/

/-- Net pay is gross pay minus statutory deductions and is never greater than gross. -/
theorem net_pay_le_gross (gross epf socso eis pcb : Nat) :
    gross - epf - socso - eis - pcb ≤ gross := by
  omega

/-- When deductions do not exceed gross pay, net pay plus deductions equals gross. -/
theorem net_pay_total {gross epf socso eis pcb : Nat}
    (h : epf + socso + eis + pcb ≤ gross) :
    (gross - epf - socso - eis - pcb) + epf + socso + eis + pcb = gross := by
  omega
/-- EPF rounding: contributions are rounded up to the next whole ringgit,
    so the contribution in sen is a multiple of 100. -/
def ceilRinggit (c : Nat) : Nat := ((c + 99) / 100) * 100

theorem ceilRinggit_multiple_100 (c : Nat) : ceilRinggit c % 100 = 0 := by
  unfold ceilRinggit
  rw [Nat.mul_mod_left]

/-- The rounded-up ringgit amount is at least the original amount. -/
theorem ceilRinggit_ge (c : Nat) : c ≤ ceilRinggit c := by
  unfold ceilRinggit
  have h := Nat.div_add_mod (c + 99) 100
  have hr : (c + 99) % 100 < 100 := Nat.mod_lt _ (by decide)
  omega

end VibeAccounting
