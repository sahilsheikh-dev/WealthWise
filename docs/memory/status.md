<!-- Purpose: Snapshot of current project/task state and verification. | Last updated: 2026-12-19 | Updates: owner and AI agents -->

# Status
- **v1.6.0 candidate preparation (2027-01-02) — In progress:**
  Finalized the candidate version and created the open GitHub milestone
  `v1.6.0` (`milestone 10`). Fresh remote snapshot exported at
  `2027-01-02T13:20:24+05:30`; live milestone state reports 225 closed items
  and 187 post-`v1.5.0` merged PRs assigned to the candidate. Draft
  `docs/releases/published/v1.6.0.md` is finalized on
  `task/qa-v1.6.0-candidate`. The owner-supplied screenshot set is staged in
  `docs/releases/screenshots/v1.6.0/` under v1.6.0 filenames. App, package,
  lockfile, changelog, README, and release docs are prepared for v1.6.0.
  Candidate commit `88cb5f1` is local on `task/qa-v1.6.0-candidate`.
  QA synchronization merge `0dfa6ef` includes the current develop state.
  Gate 1 exit 0 (145 suites, 1,921 passed, 1 skipped); Gate 2 exit 0; Gate 3
  exit 0 (82 warnings, 0 errors); Gate 4 exit 0 (20/20); Gate 5 exit 0;
  Gate 6 exit 0. No GitHub Release draft, APK build, tag, publication, push,
  merge, or store action has been performed.
- Schema version: v28 (`SCHEMA_VERSION` in `src/domain/schemas.ts`).
- **CR-298 (`#1257`) — Physical-device verification `Pass` recorded for `O173`–`O214` (Done — 2027-01-02):**
  Recorded owner-reported `Pass` for all 42 remaining checks (`O173`–`O214`, including retested `O204`) in `docs/releases/device-test-checklist.md` using owner-confirmed metadata (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2027-01-02`). Zero `Not run`, `Fail`, or `Blocked` rows remain in `docs/releases/device-test-checklist.md`.
- **P35-D-R2 (`#1252`) — Fix shared receipt image loading in `TransactionForm` (`O204` Fail — 2027-01-02):**
  Recorded owner-reported **`O204` = `Fail`** (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2027-01-02`: WealthWise appeared in Android's share sheet, but sharing a receipt image reported that it could not load the image even with an internet connection). Root cause: `WealthWiseSharePaymentModule.kt` (`plugins/withSharePaymentIntent.js`) ignored `Intent.EXTRA_STREAM` / `clipData` image URIs. Updated the native module to copy local `content://`/`file://` streams into `cacheDir/shared-receipts/` while the read permission grant is active (with bounded size and zero image-content logging), updated `src/lib/sharePaymentIntent.ts`, `src/domain/paymentSharing.ts`, and `app/transaction-form.tsx` to load and display the shared receipt `<Image>` locally for both image-only and image-plus-text shares with a safe fallback notice and no auto-save or upload. Updated `paymentSharing.test.ts`, `SharePaymentRuntime.test.tsx`, `TransactionForm.test.tsx`, and added `O214` (`Not run`).
- **P29-U-R10 (`#1251`) — Combine recurring investment dates into one `Start date` field (Done — 2027-01-02):**
  Replaced `First scheduled contribution` (`startDate`) and `Count scheduled deposits from` (`trackFrom`) in `app/investment-form.tsx` with a single `Start date` field (`Schedule and tracking start date`) so new plans save both concepts from one date and editing the date updates both, while editing unrelated fields on legacy plans with `startDate !== trackFrom` preserves both stored dates, logs, and totals. Updated `InvestmentFormRecurringValuation.test.tsx`, `RouteRenderSmoke.test.tsx`, and added `O213` (`Not run`).
- **P34-D-R2 (`#1245`) — Remove `Hardware Buttons` from shortcut popup & document hardware-key limits (Done — 2027-01-01):**
  Removed the `Hardware Buttons` explanatory section from the `External & lock-screen shortcuts` modal in `app/settings.tsx`, keeping only concise guidance for `Quick Settings tile, Action Button, Back Tap & URL`. Official Android (`KEYCODE_POWER` framework block & Google Play AccessibilityService restriction), Apple (App Store Guideline 2.5.9 & no public background API), and Expo SDK 58 / React Native 0.88 docs confirm no distribution-acceptable public API exists for global volume/power button shortcuts. Updated `SettingsScreen.test.tsx` and added `O212` (`Not run`).
- **P34-D-R1 (`#1244`) — Simplify Shake to add transaction setting (Done — 2027-01-01):**
  Removed `Default quick-add type` under `Shake to add transaction` in `app/settings.tsx` and updated `src/components/QuickCaptureRuntime.tsx` so active shake always opens `/transaction-form?type=expense` (users can still switch to Income or Investment inside the form) while preserving opt-in, debounce, duplicate-route protection, `LockGate`, and other quick-capture entry points. Updated `SettingsScreen.test.tsx`, `QuickCaptureRuntime.test.tsx`, and added `O211` (`Not run`).
- **P30-B-R1 (`#1243`) — Fix pre-migration `safeStorage` `v24–v27` rejection & sanitize recovery export (Done — 2027-01-01):**
  Investigated owner-reported emulator recovery failure ("Saved data could not be read", recovered via Start fresh + Google Sheets; recorded as emulator incident, not a physical-device Pass). Verified root cause: `createSafeStorage().getItem` (`src/data/safeStorage.ts`) only allowed `v1..v23` to bypass `appDataSchema.safeParse` before Zustand's `migratePersisted`, causing `v27` data with legacy `balance`/`balanceInterest` holdings to fail `v28` schema validation before `migrateV27ToV28` could run. Widened pre-migration bypass and `.premigration.v<n>` archiving to `1 <= version < SCHEMA_VERSION`, added `buildSanitizedRecoveryReport` (`src/domain/recoveryDiagnostics.ts`) so `RecoveryScreen` `Share diagnostic report` exports non-financial diagnostics only while preserving `.corrupt.latest` and explicit destructive `Start fresh` confirmation. Added regressions in `safeStorage.test.ts` and `createAppStore.test.ts`, and `O210` (`Not run`).
- **P18-R20 (`#1234`) — Start all create-flow dropdowns empty while preserving edit-flow values (Done — 2027-01-01):**
  Audited every user-facing `<Dropdown>` across `app/` and `src/components/`: updated create/new flows in `app/policy-form.tsx`, `app/ef-bucket-form.tsx`, `app/budget-income-form.tsx`, `app/budget-item-form.tsx`, `app/investment-form.tsx`, `app/liability-form.tsx`, `app/liability-payment-form.tsx`, and `app/transaction-form.tsx` (plus `src/domain/schemas.ts`) to start every dropdown empty with no automatically selected option while preserving saved values in edit flows and valid optional blanks. Added `CreateFlowDropdownDefaults.test.tsx`, updated `InvestmentFormRecurringValuation.test.tsx`, `TransactionForm.test.tsx`, `budgetFormRoundtrip.test.tsx`, and `RouteRenderSmoke.test.tsx`, and added `O209` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-U-R9 (`#1233`) — Streamline investment valuation methods (Done — 2027-01-01):**
  Updated one-time and recurring investment forms (`app/investment-form.tsx`, `app/holding-valuation-form.tsx`) to expose only `Manual value`, `Simple Interest-based`, `Compound Interest-based`, and `Unit-based`, removing `Balance-based` and `Balance plus interest` as separate options and migrating legacy `balance`/`balanceInterest` records to `manual` via `SCHEMA_VERSION = 28` (`migrateV27ToV28` in `src/data/migrate.ts`) and Google Sheets import normalization without losing current values or double-counting logs. Updated `valuation.test.ts`, `schemas.test.ts`, `backup.test.ts`, `budgetCarryForward.test.ts`, `migrate.test.ts`, `HoldingValuationDynamic.test.tsx`, `InvestmentFormRecurringValuation.test.tsx`, and added `O208` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P35-C-R18 (`#1232`) — Remove collapsible `Auto-detection options` header from Transaction Detection screen (Done — 2027-01-01):**
  Removed the collapsible `Auto-detection options` header/toggle in `app/transaction-detection.tsx` so the screen starts directly with `Status & opt-in` while preserving all controls and ordering. Updated `TransactionDetectionScreen.test.tsx` and added `O207` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **CR-297 (`#1231`) — Closeout roll-up verification rule & `CR-295` reconciliation (`documentation`, 2027-01-01):**
  Added the standing closeout roll-up verification rule to `AGENTS.md` and `docs/memory/rules.md`, reconciled `CR-295` in `docs/PROGRESS.md` to include `P34-D` PR `#1227` merged to `develop` (`8ab795a5`), and added regression coverage in `progressLedger.test.ts`.
- **P34-D (`#1222`) / CR-295 — External & lock-screen quick transaction shortcuts (Done — 2027-01-01):**
  Documented Android/iOS/Expo SDK 58 hardware-button and lock-screen constraints (`/tmp/wealthwise/reports/p34-d-external-lockscreen-shortcut-research.md`); updated `plugins/withQuickCaptureTile.js` (`unlockAndRun` when `isLocked` + `SharedPreferences` `default_type` + `WealthWiseQuickCaptureTileModule`), `src/domain/quickCapture.ts`, `src/data/metaStore.ts`, `src/lib/quickCaptureRuntime.ts`, `src/components/QuickCaptureRuntime.tsx`, and `app/settings.tsx` (`Default quick-add type` + `External & lock-screen shortcuts` guide modal with `wealthwise://quick-capture?type=...` copy). Added regression tests in `quickCapture.test.ts`, `quickCaptureRuntime.test.ts`, and `SettingsScreen.test.tsx`, and added `O206` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P35-C-R17 (`#1221`) / CR-295 — Automatic-deduction detection parsing, offer filtering & review hydration (Done — 2027-01-01):**
  Fixed ungrouped 4+ digit amount truncation (`₹1200` -> `120`), stripped balance amounts before extraction, and prioritized verb-linked amounts in `src/domain/transactionDetection.ts`; added voucher/coupon/scratch-card/prospective-cashback offer filters while preserving actual credited cashback (`income`); tightened `plugins/withNotificationListener.js` candidate filter to require transaction verbs and exclude promos/vouchers; guarded `loadPendingDraftById` and `app/transaction-form.tsx` with `isReviewableTransactionDraft` plus `metaStore.subscribe` hydration for `reviewLatest=1`. Added regression tests in `transactionDetection.test.ts` and `TransactionDraftReviewFlow.test.tsx`, and added `O205` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P35-D-R1 (`#1220`) / CR-295 — Android share-sheet visibility for UPI payment sharing (Done — 2027-01-01):**
  Expanded `plugins/withSharePaymentIntent.js` `ACTION_SEND` intent filter to cover `text/*` and `image/*` MIME types so WealthWise appears in Android's share sheet for both text and receipt-image UPI shares; updated `WealthWiseSharePaymentModule.kt` to extract `EXTRA_TEXT` (`CharSequence`), `EXTRA_HTML_TEXT`, and text `clipData` without reading image URIs and emit `imageOnly: true` when no text accompanies an image; fixed ungrouped 4+ digit amount truncation (`₹1200` -> `120`) in `src/domain/paymentSharing.ts`; added `shareImageOnly=1` offline manual-entry notice in `app/transaction-form.tsx`. Added regression tests in `paymentSharing.test.ts` and `SharePaymentRuntime.test.tsx`, and added `O204` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **CR-296 (`#1228`) — Expo SDK 58 patch alignment (`cleanup`, 2027-01-01):**
  Aligned `expo` (`~58.1.5`), `expo-linking` (`~58.0.18`), `expo-router` (`~58.1.2`), `expo-sharing` (`~58.0.25`), `expo-splash-screen` (`~58.0.16`), `expo-sqlite` (`~58.0.20`), and `jest-expo` (`~58.0.18`) in `package.json` and `package-lock.json` so `npx expo-doctor` passes `20/20` (`exit=0`).
- **P21-G-R3 (`#1217`) / CR-294 — Emergency Fund expense-cover period wording refinement (Done — 2026-12-21):**
  Refined the cover explanation in `app/emergency-fund.tsx` to state both calculated months covered and actual expense period/amount (`<N> month(s) covered (at ₹<amount> spent this month)` for current-month spending, `<N> month(s) covered (at ₹<amount>/mo avg over 1 month)` / `... over 2 months` / `... over 3 months` for completed month history, and `Add expenses to see cover` for zero/insufficient history) using `formatAmount(..., 'tile', 1)` visually and `formatAmount(..., 'exact', 1)` for accessibility. Updated `EmergencyGoalScreens.test.tsx`, `RouteRenderSmoke.test.tsx`, and added `O203` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R19 (`#1214`) / CR-293 — Broader blank / zero / null numeric input audit (Done — 2026-12-20):**
  Audited all form schemas in `src/domain/schemas.ts` and `app/*-form.tsx`: confirmed blank->0/null/undefined semantics for `makeHoldingFormSchema` (`invested`, `value`, `ratePct`, `unitCount`), `makeHoldingValuationFormSchema` (`value`), `makeBudgetItemEditSchema` (`amount`, `day`), `budgetItemFormSchema` (`value`, `day`), `makeGoalFormSchema` (`saved`), `makePlanFormSchema` (`opening`, `ratePct`, `stepUpPct`, `actualValue`, `unitCount`), `makeLiabilityFormSchema` (`ratePct` `''`->null solved vs `'0'`->0% interest, one-time `ratePct`->0), `makeProfileFormSchema` (`monthlySalary` `''`->null), and `policyFormSchema` (`sumAssured` `''`->undefined); excluded strictly-positive (`>0`) and integrity fields (`amount`, `amountPaid`, `principal`, `emi`, `target`, `premium`, `latestPrice`, `monthlySalary` explicit `0`, `tenureYears`, `tenureMonths`, `year`). Added regression suite in `src/domain/__tests__/schemas.test.ts` and `O202` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-O1-R7 (`#1211`) / CR-292 — One-time FD maturity and recurring SIP completion in Budget and Transactions (Done — 2026-12-20):**
  Added `effectiveMaturityDate` in `src/domain/schedule.ts` so active recurring plans without an explicit `maturityDate` project completion at `scheduledDate(holding, totalPeriods(holding))`, added `prePayoutMaturityHolding` in `maturitySchedule` so same-day maturity payouts preserve pre-payout value in `budgetMonthView`/`budgetOverview` without disappearing or double counting, and updated `app/payment-confirm.tsx` to use `pendingItemsWithMaturities`. Added regressions in `pending.test.ts`, `budget.test.ts`, and `dues.test.ts`, and added `O201` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-U-R8 (`#1208`) / CR-291 — Investment form blank/0 Latest actual value & auto-fill date sync (Done — 2026-12-20):**
  Updated `makePlanFormSchema` (`src/domain/schemas.ts`) to default `actualValueDate` when `actualValue` is `0` or blank with a blank date (while preserving nonzero value-without-date validation), and updated `app/investment-form.tsx` to invoke `onActualValueEntered()` when `Opening balance`, `Unit price`, or `Units purchased` auto-fill `actualValue`. Updated `schemas.test.ts`, `InvestmentFormRecurringValuation.test.tsx`, and added `O200` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R18 (`#1205`) / CR-290 — Sort icon consistency across Home, Asset details, and Liability details (Done — 2026-12-20):**
  Added `iconFamily: 'material-community'` support to `AppHeaderAction` (`src/components/AppHeader.tsx`) and updated Asset details (`app/investment-entries.tsx`) and Liability details (`app/liability-payments.tsx`) header Sort actions to use `MaterialCommunityIcons` `sort` (`size=18`, `label: 'Sort'`), matching Home (`app/(tabs)/index.tsx`) while preserving sort options, `metaStore` persistence, `Filter` panels, and frozen `SortChip.tsx`/`sorting.ts`. Updated `RouteRenderSmoke.test.tsx` and added `O199` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R17 (`#1202`) / CR-289 — Home hide achieved goals & Net Worth label above amount (Done — 2026-12-20):**
  Updated `app/(tabs)/index.tsx` (authorized edit) to filter out achieved/completed goals (`pct >= 100`) from Home's `Goal Progress` section and place the `Net Worth` label above its hero amount. Updated `RouteRenderSmoke.test.tsx`, `EmergencyGoalScreens.test.tsx`, and added `O198` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-W-R6 (`#1199`) / CR-288 — Liabilities stacked debt-free date & action-free list rows (Done — 2026-12-20):**
  Updated `app/liabilities.tsx` to place the debt-free month/year directly below the remaining total outstanding debt amount (without `/`) and removed `Pay EMI`, `Foreclosure`, `Edit closure note`, and `DueActions` buttons from liability list rows while keeping all context-appropriate actions in the Liability details (`app/liability-payments.tsx`) three-dot menu. Updated `RouteRenderSmoke.test.tsx` and added `O197` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P21-G-R2 (`#1196`) / CR-287 — EF Target helper removal & truthful expense-cover period copy (Done — 2026-12-20):**
  Removed the calculated `= ₹...` helper line below Target amount in `app/ef-allocation-form.tsx` via an inline grouped rupee `TextInput` without modifying frozen `MoneyField.tsx`; added `monthlyBaselineDetails` (`monthCount`, `isCurrentMonthOnly`) in `src/domain/ef.ts` so `app/emergency-fund.tsx` states the actual expense-history period (1/2/3 completed months or current month) rather than claiming 3 months when fewer exist. Updated `EfAllocationForm.test.tsx`, `EmergencyGoalScreens.test.tsx`, and added `O196` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-O1-R6 (`#1193`) / CR-286 — Full-width Assets cards & uniform return display (Done — 2026-12-20):**
  Removed duplicate `marginHorizontal: 20` on `holdingList` in `app/assets.tsx` so every asset card matches the full `Total Overall` card width; updated `src/domain/instrumentCard.ts` and `src/components/InstrumentCard.tsx` to compute `gain = value - netInvested` and percentage over `netInvested`, drop `Absolute return`/`XIRR` labels, color positive green (`colors.ok`) and negative red (`colors.err`), and render zero/unavailable/Cash/Savings account rows as `₹0.00 (+0.00%)` in neutral `colors.text2`. Updated `instrumentCard.test.ts` and added `O195` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P34-B-R3 (`#1190`) / CR-285 — Quick-add silent channel migration & session trigger deduplication (Done — 2026-12-20):**
  Migrated `src/lib/quickCaptureRuntime.ts` to a fresh silent Android channel `quick-capture-silent` (`AndroidImportance.LOW`, `sound: null`, `enableVibrate: false`, `showBadge: false`), deleted the legacy `quick-capture` channel, set `AndroidNotificationPriority.LOW`, and added `quickCaptureSyncedInSession` deduplication so back-to-back calls from `app/settings.tsx`, `QuickCaptureRuntime.tsx`, or LockGate remounts do not re-post. Updated `quickCaptureRuntime.test.ts` and added `O194` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R16 (`#1187`) / CR-284 — Home compact sorting icons & SortSheetModal (Done — 2026-12-20):**
  Updated `app/(tabs)/index.tsx` (authorized edit) to replace the `filter` `IconButton` and inline `SortChip` panels (`home-due-sort-panel`, `home-goals-sort-panel`) beside `Upcoming and due` and `Goal Progress` with compact section-title-scale `MaterialCommunityIcons` `sort` buttons that open `SortSheetModal` directly while keeping `metaStore` (`homeDue`, `homeGoals`) sort persistence intact. Updated `RouteRenderSmoke.test.tsx`, `HomeThemeSmoke.test.tsx`, and added `O193` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P20-T-R11 (`#1184`) / CR-283 — Goal form Target amount helper removal (Done — 2026-12-20):**
  Removed the calculated `= ₹...` decimal/currency helper line below the `Target amount` input in `app/goal-form.tsx` by using an inline grouped rupee `TextInput` (`cleanGoalMoney`, `groupGoalMoney`, `FieldError`) without modifying frozen `src/components/form/MoneyField.tsx`, preserving input formatting and validation. Updated `RouteRenderSmoke.test.tsx` and added `O192` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P21-G-R1 (`#1181`) / CR-282 — Emergency Fund header target, currency compact amounts & allocation edit label (Done — 2026-12-19):**
  Updated `app/emergency-fund.tsx` to keep the header current amount large and highlighted while rendering `/ target amount` in smaller regular unhighlighted text (`typography.amount`, `colors.text3`, `tier="tile"`), and to format allocation row amounts with currency symbols and compact notation (`<AmountText tier="tile" />`); updated `app/ef-allocation-form.tsx` to remove the redundant `Allocation percent` `FieldTitle` while preserving allocation title, access/stability info, compact `%` input, pencil/link controls, and allocation math. Updated `EmergencyGoalScreens.test.tsx`, `EfAllocationForm.test.tsx`, and added `O191` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-W-R5 (`#1178`) / CR-281 — Liabilities Details title, summary & header sorting (Done — 2026-12-19):**
  Renamed user-facing `Entries` terminology to `Details` in `app/liabilities.tsx` and `app/liability-payments.tsx`, set generic `Liability details` navigation-bar title (without liability name), placed liability title first in the summary card with remaining details in two columns, and moved sorting to the top navigation bar left of the three-dot menu via `SortSheetModal` while preserving list-row layout, chronological records, and context-appropriate menu actions. Updated `RouteRenderSmoke.test.tsx` and added `O190` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-O1-R5 (`#1175`) / CR-280 — Assets rows & Asset details refinements (Done — 2026-12-19):**
  Removed all deposit, withdrawal, update-value, and due action buttons from `Assets` rows (`src/domain/instrumentCard.ts`, `src/components/InstrumentCard.tsx`, `app/assets.tsx`), showing only asset title + current/estimated amount on line 1 and category + gain amount/percentage below; renamed user-facing `Entries` terminology to `Details` with generic `Asset details` header title in `app/investment-entries.tsx`; placed asset title first in the summary card with two-column details; moved sorting to the top navigation bar left of the three-dot menu via `src/components/SortSheetModal.tsx`; removed the `Opening` row and Paid expand/collapse toggle. Updated `instrumentCard.test.ts`, `investmentReturns.test.ts`, `RouteRenderSmoke.test.tsx`, and added `O189` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P34-B-R2 (`#1172`) / CR-279 — Quick-add notification Android `trigger.channelId` & sync serialization (Done — 2026-12-19):**
  Fixed the unresolved repeated heads-up notification regression in `src/lib/quickCaptureRuntime.ts`: moved `channelId: QUICK_CAPTURE_CHANNEL_ID` from `content` to `trigger` (`{ channelId: QUICK_CAPTURE_CHANNEL_ID }` on Android) so `AndroidImportance.LOW` is honored instead of falling back to the default heads-up channel, set `sound: false` on content and `sound: null` on the channel, and serialized `syncQuickCaptureNotification` via a module-level queue so concurrent calls from `app/settings.tsx` and `QuickCaptureRuntime.tsx` cannot race past `getPresentedNotificationsAsync` and double-post. Added regression test in `src/lib/__tests__/quickCaptureRuntime.test.ts` and `O188` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R15 (`#1169`) / CR-278 — Home section sorting, Goal Progress parity & inline Net Worth (Done — 2026-12-19):**
  Updated `app/(tabs)/index.tsx` (authorized edit) to add filter/sort icons beside `Upcoming and due` and `Goal Progress` with persisted section sorts via `metaStore` (`homeDue`, `homeGoals`), match `Goal Progress` row presentation to `app/(tabs)/goals.tsx` (`saved/target · year` left, `amount left` right, no projected/tracking/separate target lines), and place `Net Worth` beside the amount with the amount first and `Net Worth` after it. Updated `RouteRenderSmoke.test.tsx` and added `O187` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R14 (`#1166`) / CR-277 — Goals row presentation (Done — 2026-12-19):**
  Updated `app/(tabs)/goals.tsx` to remove projected completion date, asset-tracking count, `Also counted in ... other goal(s)` messages, and the separate `Target` line, and show `saved/target · year` on the left and `amount left` on the right above the progress bar while preserving goal calculations, link behavior, and accessibility. Added `RouteRenderSmoke.test.tsx` regression coverage and `O186` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-W-R4 (`#1163`) / CR-276 — Liabilities cards & Liability Payments menu (Done — 2026-12-19):**
  Updated `app/liabilities.tsx` to show the header outstanding amount without `Total outstanding` and the debt-free date after `/` in normal text color, display title + balance on line 1 and interest p.a. + next due + right-aligned monthly EMI on line 2, remove `Entries` buttons, and open `/liability-payments` on card tap; updated `app/liability-payments.tsx` to move `Start date`, `Total months`, `Months left`, and `Payoff date` to the Summary card, place context-appropriate actions (`Pay EMI`, `Foreclosure`, `Add payment`, `Edit`/`Edit closure note`, `Delete`) in the top-right three-dot menu, and sort entries chronologically. Updated `RouteRenderSmoke.test.tsx` and added `O185` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-O1-R4 (`#1160`) / CR-275 — Assets cards & Investment Entries menu (Done — 2026-12-19):**
  Removed progress bars, `Entries`, `Stop investment`, backdated-valuation messages, and plan contribution/tracking/last-deposit copy from Assets (`src/domain/instrumentCard.ts`, `src/components/InstrumentCard.tsx`, `app/assets.tsx`); standardized type-aware summaries, `+₹X (+Y% Absolute return / XIRR)` / unavailable return, and `Maturity date: <date>`; changed asset row tap to open `/investment-entries`; moved context-appropriate actions (`Deposit`, `Withdraw`, `Update value`/`Update price`, `Stop`/`Resume investment`, `Clear past dues`, `Edit`, `Delete`) to the top-right three-dot menu in `app/investment-entries.tsx` and ordered entries chronologically. Updated `instrumentCard.test.ts`, `RouteRenderSmoke.test.tsx`, and added `O184` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P21-G (`#1157`) / CR-274 — Emergency Fund header/allocation layout & edit form (Done — 2026-12-19):**
  Updated `app/emergency-fund.tsx` to remove `Current value`, show highlighted current value + unhighlighted target, progress bar + percentage, and `N Months covered · Based on ₹<compact> average monthly expenses`, and format allocation rows with left title, right compact `actual/target`, and fixed-width progress bar + percentage below. Updated `app/ef-allocation-form.tsx` to remove redundant target/effective-target/total/remaining copy, move `Add allocation` below the list as a full-width plus-icon control, and move `Save changes` to the top-right header action (`saveAction`). Updated `EfAllocationForm.test.tsx`, `EmergencyGoalScreens.test.tsx`, `RouteRenderSmoke.test.tsx`, and added `O183` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P23-C-R1 (`#1154`) / CR-273 — Insurance Cover policy card detail spacing (Done — 2026-12-19):**
  Reduced vertical spacing between `Type`, `Premium`, `Cover amount`, and `Next due` in `app/insurance.tsx` (`detailRow` `minHeight: 24`, `paddingVertical: 2`, `policyCard` `gap: 2`, `policyHeading` `marginBottom: 4`) while preserving readability (`fontScale >= 1.3`) and accessibility. Added spacing regression assertion in `RouteRenderSmoke.test.tsx` and `O182` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P44-C-R3 (`#1151`) / CR-272 — Spending Heat Map Income toggle & Day detail heading removal (Done — 2026-12-19):**
  Removed the `Exclude non-earned inflows` toggle for `Income` (including all income) and removed the `Day detail` section heading from selected-date details in `app/spending-heatmap.tsx` while leaving other heat-map behavior unchanged. Updated `SpendingHeatmapScreen.test.tsx` and added `O181` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P34-B-R1 (`#1148`) / CR-271 — Settings quick-add/shake helper text & persistent notification popup fix (Done — 2026-12-19):**
  Removed helper text beneath `Quick-add notification` and `Shake to add transaction` in `app/settings.tsx`; moved `syncQuickCaptureNotification` (`src/lib/quickCaptureRuntime.ts`) to a dedicated low-importance Android channel (`quick-capture`) that skips re-posting when already presented in the shade; and guarded `QuickCaptureRuntime` (`src/components/QuickCaptureRuntime.tsx`) so `syncQuickCaptureNotification` only runs when `notificationActionEnabled` changes (leaving unrelated reminder/transaction notifications intact). Updated `SettingsScreen.test.tsx`, `quickCaptureRuntime.test.ts`, and `QuickCaptureRuntime.test.tsx`; added `O180` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R13 (`#1143`) / CR-270 — Allow blank -> `0` on numeric inputs where zero is valid (Done — 2026-12-19):**
  Audited numeric inputs in `src/domain/schemas.ts` and `app/*-form.tsx`: allowed blank defaulting to `0` in `makeBudgetItemEditSchema.amount`, `budgetItemFormSchema.value` (`app/budget-item-form.tsx`), `makePlanFormSchema.ratePct`, `makeHoldingValuationFormSchema.value`, `makeGoalFormSchema.saved`, and `makeHoldingFormSchema.value` (manual); excluded strictly-positive (`> 0`), `tenureYears`/`tenureMonths`, `latestPrice`, and domain-required `ratePct` (accrual/recurring loan solver). Added tests in `schemas.test.ts` and `budgetFormRoundtrip.test.tsx`, and added `O179` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P20-T-R10 (`#1142`) / CR-269 — Exclude insurance from Goals and EF asset-linking selectors (Done — 2026-12-19):**
  Updated `linkableInstruments` (`src/domain/goalLinks.ts`) so Goals (`app/goal-form.tsx`) and EF (`app/ef-allocation-form.tsx`) show only eligible holdings and exclude insurance policies/payments while preserving existing links and `policies`. Updated `goalLinks.test.ts`, `EfAllocationForm.test.tsx`, `RouteRenderSmoke.test.tsx`, and added `O178` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P35-D (`#1121`) / CR-262 — User-initiated UPI/card payment confirmation sharing (Done in `develop` — 2026-12-19):**
  Documented platform/format compatibility research (`/tmp/wealthwise/reports/p35-d-payment-sharing-research.md`: Android `ACTION_SEND` `text/plain` + `wealthwise://share-payment?text=...` deep links supported; iOS Share Extension not included, Shortcuts deep link supported; image-only OCR unsupported), implemented pure on-device parser (`src/domain/paymentSharing.ts`), `plugins/withSharePaymentIntent.js` (`app.json`), `src/lib/sharePaymentIntent.ts`, and `src/components/SharePaymentRuntime.tsx` (`app/_layout.tsx` inside `LockGate`) to open `/transaction-form` with available fields prefilled without auto-saving. Added unit, runtime, and form tests (`paymentSharing.test.ts`, `SharePaymentRuntime.test.tsx`, `TransactionForm.test.tsx`), and added `O177` (`Not run`) to `docs/releases/device-test-checklist.md`. Merged via PR `#1138` (`12725e7e`) → `phase/35-transaction-auto-detect` and PR `#1139` (`d50a7322`) → `develop`; `#1121` closed (`status:done`); G1–G6 `0,0,0,0,0,0`.
- **P29-U-R7 (`#1135`) / CR-268 — Default blank `Latest actual value` to `0` even when date is blank (Done — 2026-12-19):**
  Updated `makePlanFormSchema` (`src/domain/schemas.ts`) so a blank `Latest actual value` defaults to `0` even when `Actual value date` is also blank (defaulting `actualValueDate` to `today >= startDate ? today : startDate` to preserve snapshot invariants), while preserving validation when a non-blank value is entered without a date. Updated `schemas.test.ts` and `InvestmentFormRecurringValuation.test.tsx`; `O175` and `O176` remain `Not run` awaiting owner physical-device verification.
- **P29-AC (`#1132`) / CR-267 — Recurring investment mid-plan change scope (Done — 2026-12-19):**
  Added `PlanUpdateScope` (`'all' | 'future'`) to `updatePlan` (`src/domain/planActions.ts`) and `createAppStore.ts`, parameterized `ApplyScopeDialog.tsx`, and updated `PlanEditor` (`app/investment-form.tsx`) so editing a recurring investment plan with past deposit records and changed terms prompts with `All investments` (updates past deposit logs, linked transactions, and future schedule slots) vs `Future investments only` (preserves historical logs and linked transactions while updating future slots and asset details). Added regression tests in `linkedActions.test.ts` and `InvestmentFormRecurringScope.test.tsx`, and added `O176` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P29-U-R6 (`#1130`) / CR-266 — Treat omitted `Latest actual value` as `0` without validation error (Done — 2026-12-19):**
  Updated `makePlanFormSchema` (`src/domain/schemas.ts`) so omitting or clearing `Latest actual value` when adding or editing a recurring asset never triggers a mandatory-field validation error (`Enter the value for this date`) and treats an omitted value with a snapshot date as `0` (preserving `null`/`null` when both are blank). Added regression tests in `schemas.test.ts` and `InvestmentFormRecurringValuation.test.tsx`, and added `O175` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **Documentation reconciliation & owner-confirmed device checks (2026-12-18):**
  - **P7 (Google Sheets Integration):** `Done` (`32/32` dashboard parts in `develop`: `10` `P7-A`–`P7-D` parts whose Google Drive Cloud Backup implementation was removed under `P7-E` `#953` while `P7-A` research/history remain retained, plus `22` `P7-E`–`P7-E-R21` Google Sheets parts). Google Drive Cloud Backup is not active planned work; Google Sheets integration is the chosen backup/sync direction. Remaining owner-side work: Google OAuth `drive.readonly` CASA/brand verification in Google Cloud Console before external public release.
  - **P35 (Transaction Auto-Detection):** `Done` (`19/19` dashboard parts `Done`, `P35-A`–`P35-D` and `P35-C-R1`–`P35-C-R15`, plus `P35-C-R16` `#931` merged to `develop` at `0dc9a7b` per `entity-history-map.md` and `status.md`). Android `NotificationListenerService` detection, review drafts, and user-initiated payment confirmation sharing (`P35-D` `#1121`) are implemented; iOS automatic capture remains unsupported by platform policy (iOS supports `wealthwise://share-payment?text=...` deep links).
  - **P43-E (GitHub Issue Strategy):** `Done` (`CR-150`, 2026-11-24). GitHub issue inventory and execution planning is complete; this planning scope remains distinct from separate issue-backfill or ongoing issue-tracking execution.
  - **P44 (Spending Heat Map):** `Done` (`6/6` parts in `develop`, `P44-A`–`P44-D` and `P44-C-R1`–`P44-C-R2`). Implemented and complete; candidate add-ons listed under `P44-D` are unapproved, uncommitted future ideas only.
  - **Device checklist (`O161`–`O172`):** Owner confirmed on 2026-12-18 that all `12` previously `Not run` rows (`O161`–`O172`) passed on physical device using the metadata already present in `docs/releases/device-test-checklist.md` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-18`). All `Not run` rows under `## Next release device checks` are now `Pass` (agent did not observe the tests; no app version assigned).
  - **GitHub issues (`#1079`–`#1082`, `#438`–`#439`):** Verified `#1079`–`#1082` and `P34-B`/`P34-C` (`#438`–`#439`) closed (`status:done`) in `develop`; `10` `status:planned` issues (`#434`–`#436`, `#443`–`#449`) remain open after `P35-D` (`#1121`) implementation.
- **P34-B (`#438`) / CR-263 & P34-C (`#439`) / CR-264 — Quick Capture implementation (Done — 2026-12-19):**
  Implemented `P34-B` (`expo-quick-actions` three default shortcuts `Add Expense`/`Add Income`/`Add Investment`, Android Quick Settings `TileService` via `plugins/withQuickCaptureTile.js`, and opt-in `Quick-add notification` in `app/settings.tsx` + `NotificationResponseHandler`) and `P34-C` (opt-in foreground-only `expo-sensors` `Accelerometer` shake capture in `src/domain/quickCapture.ts`, `QuickCaptureRuntime.tsx`, and `Shake to add transaction` toggle in `app/settings.tsx`), both routing to `/transaction-form` behind `LockGate` with schema v27 preserved. Added `O173` and `O174` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P35-D (`#1121`) / CR-262 — Plan user-initiated UPI/card payment confirmation sharing (Planned — 2026-12-18):**
  Added `P35-D` (`#1121`, `phase:p35`, `type:feat`, `status:planned`, `enhancement`, milestone `Planned`, `5` story points) and `CR-262` as approved `Planned` work only on `phase/35-transaction-auto-detect` (`task/P35-D-user-initiated-payment-sharing`). Planned scope covers user-initiated sharing of a UPI or card payment confirmation into WealthWise, local parsing of only available payment details, opening `app/transaction-form.tsx` with available fields prefilled (amount, notes, and category where identifiable), full user review/editing, saving only after explicit user confirmation, and compatibility research/supported-input decisions without assuming universal app/format support. No app code, permissions, platform integrations, or device checklist checks added.
- **P7-E-R21 (`#1114`) — Google Sheets connection summary format (2026-12-18):**
  Updated `src/components/GoogleSheetsCard.tsx` to display `Connected: <spreadsheet name>.gsheet` and `Account: <email address>` with the same font style (`typography.name`, `colors.text1`) above `Real-time Sheets sync`, and removed the separate `Spreadsheet: <name>` line. Added `O172` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P20-V-R8 (`#1113`) — Route asset deposits, withdrawals, liability payments, closure charges & insurance records to intended budget categories (2026-12-18):**
  Updated `budgetOverview` and `budgetMonthView` (`src/domain/budget.ts`) to exclude `holding-entry` `income` withdrawals from `Savings and Investments`, ensure unbudgeted `invest` transactions (including `Savings account` and `Cash` deposits) fall back to an `invest` section rather than `other-not-in-budget` (`spend`), map `liability-closure-charge` to `liability` (`Debt repayments`), and route `liability-payment`, `liability-closure-charge`, and `policy-payment` records to `Debt repayments` / `Insurance` in `budgetOverview` pace and `budgetMonthView` unbudgeted totals. Added regression coverage in `src/domain/__tests__/budget.test.ts` and `O171` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P7-E-R20 (`#1108`) — Google Sheets popup title, disconnected UI & duplicate heading fix (2026-12-18):**
  Updated `src/components/GoogleSheetsCard.tsx` to display `Change sheet` in the popup title when a sheet is already linked (and `Select sheet` when unlinked), omit the separate `Not connected` status box when disconnected so only `Sign in with Google` is shown, and remove the duplicate `Google Sheets integration` heading inside the card while keeping the section heading outside the card in `app/backup.tsx`. Added `O170` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P20-V-R7 (`#1107`) — Rework income to category → item structure & fix budget matching (2026-12-18):**
  Removed the extra income category/subcategory dropdown (`Salary`, `Other`, `Interest`, `Freelance`, `Rental`, `Custom`) from `app/budget-income-form.tsx` so income follows the **category → item** structure; kept `Salary` as the one fixed income item in `incomeCategoriesForTransaction` (`src/domain/transactionDetection.ts`) alongside created Budget income items (such as `Anand Returns`) and `Withdrawal`; and updated `budgetOverview` (`src/domain/budget.ts`) and `pendingItems` (`src/domain/pending.ts`) to attribute unlinked income transactions strictly by `income.name` instead of `income.category` (preserving schema v27 and backup-import compatibility). Added `O169` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P7-E-R19 (`#1100`) — Google Sheets `Select Sheet`, `Disconnect` button & `Select sheet` popup layout (2026-12-18):**
  Updated `src/components/GoogleSheetsCard.tsx` to label the unlinked action `Select Sheet`, restore the `Disconnect` button (`variant="danger-text"`), center `Select sheet` in the popup header with the close (`×`) icon on the top-left and `+` on the top-right, and align `SearchField` flush with the radio sheet options below. Added `O168` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P18-R12 (`#1099`) — Two-line Home screen greeting & name (2026-12-18):**
  Updated `app/(tabs)/index.tsx` and `src/components/AppHeader.tsx` to display the greeting and comma (e.g. `Good Morning,`) on the first line (`typography.name`, `colors.text2`) and the user's name on the second line (`typography.h1` bold, `colors.text1`). Added `O167` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P20-V-R6 (`#1098`) — Move Budget income form Save button to top-right tick icon (2026-12-18):**
  Removed the bottom `Save` footer button from `app/budget-income-form.tsx` and moved saving to the top-right `check` tick icon (`saveAction: { label: 'Save income' }`, `footer={null}`) in `FormScreen`, matching other forms. Added `O166` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P7-E-R18 (`#1095`) — Google Sheets only integration & Choose/Change Sheet popup (2026-12-18):**
  Removed all Excel/XLSX listing, metadata, and conversion helpers (`src/lib/googleSheetsClient.ts`), removed `Enter sheet URL`, standalone `New Sheet`, and main `Cancel` (`src/components/GoogleSheetsCard.tsx`), and streamlined connection options: `Sign in with Google` when disconnected, `Choose Sheet` + cross (`×`) `Disconnect` icon when signed in without a linked sheet, and `Change Sheet` + cross (`×`) `Disconnect` icon when linked. Clicking `Choose Sheet` or `Change Sheet` opens a popup with a search bar, radio-button Google Sheet list, `Link`/`Cancel` confirmation alert, and a top-right `+` icon button to create a new Google Sheet with a prepopulated editable name (`WealthWise Finance`). Added `O165` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P7-E-R17 (`#1092`) — Add `drive.readonly` OAuth scope alongside `drive.file` for Drive `.xlsx` & Sheet URL access (2026-12-18):**
  Per owner approval, added `https://www.googleapis.com/auth/drive.readonly` alongside `drive.file` in `GOOGLE_SHEETS_SCOPES` (`src/lib/googleSheetsClient.ts`) so **Select existing sheet** and **Enter sheet URL** can list, inspect, read, and convert `.xlsx` workbooks or Google Sheets across all Drive folders (root and nested), while keeping `drive.file` write access for WealthWise-created/converted Sheets and throwing `GoogleSheetsPermanentError` (without clearing the OAuth session) if syncing to a read-only external Sheet. Note: `drive.readonly` is a restricted Google OAuth scope (works in Testing mode; requires CASA verification before public external release).
- **P7-E-R16 (`#1089`) — Remove `Pick .xlsx from Drive / device` option (2026-12-18):**
  Removed `pickDriveSpreadsheet` (`src/lib/googleSheetsClient.ts`) and the `Pick .xlsx from Drive / device` button (`src/components/GoogleSheetsCard.tsx`), keeping only **Select existing sheet**, **Enter sheet URL**, and **New Sheet**.
- **P7-E-R14 (`#1081`) & P7-E-R15 (`#1082`) — Normalized non-JSON Google Sheets cells & Drive folder/permission fixes (2026-12-18):**
  Eliminated JSON strings from Google Sheets export cells in `src/domain/googleSheets.ts` by storing scalar fields and related items in normalized rows/tabs (`AssetLogs`, `LiabilityPayments`, `GoalLinks`, `PolicyPayments`, and flat `Transactions`/`Budget`/`EmergencyFund` columns) while preserving full restore and legacy `*Json`/`valueJson` import compatibility. Updated `src/lib/googleSheetsClient.ts` and `src/components/GoogleSheetsCard.tsx` to enforce `drive.file` scope grant during `connect()`/`authorizedFetch()`, support nested Drive folders (`includeItemsFromAllDrives=true&supportsAllDrives=true`, `parents` preservation on `.xlsx` conversion), and add user-authorized `.xlsx` selection from Drive/device (`pickDriveSpreadsheet` via `expo-document-picker`). Added `O164` (`Not run`) to `docs/releases/device-test-checklist.md` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-18`).
- **P18-R10 (`#1079`) & P18-R11 (`#1080`) — Stop/resume Cancel audit & option display label capitalization (2026-12-18):**
  Removed redundant `{ id: 'cancel', label: 'Cancel' }` choices from `choiceAsync` dialogs in `app/recurring-plan-stop-form.tsx`, `app/investment-entries.tsx`, and `app/assets.tsx` while preserving intended Cancel/Back behavior; added `capitalizeLabel` (`src/lib/format.ts`) and applied it to `Dropdown` (`src/components/Dropdown.tsx`), `SegmentedControl` (`src/components/form/SegmentedControl.tsx`), `app/(tabs)/transactions.tsx`, and `app/investment-entries.tsx` so user-visible labels are capitalized while stored keys remain intact. Added `O163` (`Not run`) to `docs/releases/device-test-checklist.md` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-18`).
- **P20-V-R5 (`#1073`) — Shared-subcategory Budget attribution & Budget-linked income edit/delete (2026-12-18):**
  Updated `budgetCarryForward` and `budgetOverview` (`src/domain/budget.ts`) to isolate `budget-item`-sourced transactions by `item.id` even when multiple items share a section and subcategory, and updated `app/transaction-form.tsx` so `budget-income`/`budget-item` linked transactions remain editable and deletable without the `Linked to another entry` dead end while preserving linked investment flows. Added `O162` (`Not run`) to `docs/releases/device-test-checklist.md` with owner-confirmed metadata (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-18`).
- **P18-R9 (`#1072`) — Date/time pickers & unrestricted past/future date selection (2026-12-18):**
  Added `OptionalDateField` (`src/components/OptionalDateField.tsx`) and `TimeField` (`src/components/TimeField.tsx`); replaced manual `YYYY-MM-DD` date inputs (`maturityDate` in `app/investment-form.tsx`, `dueDate` in `app/liability-form.tsx`) with `OptionalDateField` and `Reminder time` dropdown (`app/reminders.tsx`) with `TimeField`; and removed app-imposed future-date / 24-month / 366-day caps across `DateField` callers, `src/domain/schemas.ts`, and domain actions (`cashFlow.ts`, `investmentActions.ts`, `instruments.ts`, `liabilityActions.ts`, `planActions.ts`) while preserving non-range validation.
- **P18-R8 (`#1071`) — Search clear `×` control, expandable directional icons & capitalization (2026-12-18):**
  Updated `SearchField` (`src/components/ui.tsx`) so every non-empty search input renders the right-side `×` (`Clear search`) button even when `onClear` is omitted (falling back to `onChangeText('')`); replaced `Show`/`Hide` text on expandable Liabilities (`app/liabilities.tsx`) and Goals (`app/(tabs)/goals.tsx`) sections with directional `chevron-down`/`chevron-up` Feather icons while preserving accessible labels and toggle behavior; and capitalized `frequencyOptions` and `compoundingOptions` dropdown titles in `app/investment-form.tsx`. `O162` (`Not run`) awaits owner device-metadata confirmation (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-18`) before updating `docs/releases/device-test-checklist.md`.
- **CR-258 (`#1074`) — Expo SDK 58 patch alignment (`cleanup`, 2026-12-18):**
  Aligned `expo` (`~58.1.4`), `expo-notifications` (`~58.1.12`), `expo-router` (`~58.1.1`), `react-native-worklets` (`0.13.3`), and `jest-expo` (`~58.0.17`) in `package.json` and `package-lock.json` so `npx expo-doctor` passes `20/20` (`exit=0`).
- **P7-E-R13 (`#1068`) — Change sheet placement, bordered picker buttons & `O156`–`O160` `Pass` (2026-12-14):**
  Moved the `Change sheet` / sheet-selection panel below the `Real-time Sheets sync` toggle, `Sync Now`/`Import Sheet`, and `Change sheet`/`Disconnect` rows in `src/components/GoogleSheetsCard.tsx`, and added bordered button contrast (`colors.surface` + `borderWidth: 1`) to sheet picker rows and action buttons (`Select existing sheet`, `Enter sheet URL`, `New Sheet`, `Refresh List`, `Cancel`, `Link Sheet`). Updated `docs/releases/device-test-checklist.md` with owner-confirmed metadata (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-14`): marked `O156`–`O160` `Pass` and added `O161` (`Not run`) for the new Change sheet layout and button styling.
- **P7-E-R12 (`#1065`) — Least-privilege `drive.file` OAuth, sheet selection/URL/`.xlsx` flow, Backup/Restore labels, and profile restore (2026-12-14):**
  Removed the sensitive `spreadsheets` scope from `GOOGLE_SHEETS_SCOPES` so WealthWise requests only `https://www.googleapis.com/auth/drive.file`; added `parseGoogleSpreadsheetUrlOrId` and validated basic profile (`name`, `monthlySalary`, `theme`) export/restore with legacy-sheet fallback in `src/domain/googleSheets.ts`; added Drive `.xlsx` metadata detection and user-confirmed conversion (`convertExcelToGoogleSheet`, preserving original `.xlsx`) in `src/lib/googleSheetsClient.ts`; updated `GoogleSheetsCard.tsx` (first-time **Select existing sheet** / **Enter sheet URL** / **New Sheet** / **Cancel** flow, returning-user auto-reconnect, account-switch confirmation, **Change sheet**, `New Sheet` rename) and `app/backup.tsx` (`Export backup` / `Restore backup` labels). `O160` (`Not run`) awaits owner device-metadata confirmation before updating `docs/releases/device-test-checklist.md`; live OAuth consent/brand verification and physical-device behavior remain owner-dependent.
- **P7-E-R11 (`#1062`) — Direct Google Sheets API v4 & native OAuth migration (2026-12-13):**
  Replaced the Apps Script Web App URL + sync-secret flow with native `@react-native-google-signin/google-signin` OAuth (`drive.file` + `spreadsheets`), dynamic `app.config.js` (deriving iOS reversed client-ID `iosUrlScheme` from `EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID`), and direct Sheets API v4 requests in `src/lib/googleSheetsClient.ts` (create/select sheet, preserve unrelated user tabs, write `RAW`/`USER_ENTERED` before clearing trailing rows, frozen headers, filters, currency/date formatting, and fixed `BAR` `BOTTOM_AXIS` / `PIE` / `COLUMN` charts without swallowing chart errors). Removed Apps Script UI/template generation while keeping a legacy `webAppUrl` transition notice. `O159` (`Not run`) awaits owner device-metadata confirmation before updating `docs/releases/device-test-checklist.md`; live OAuth/device behavior remains unverified until tested on device.
- **P7-E-R10 (`#1059`) — Repair stale `efBucketLinks` on Google Sheets import (2026-12-12):**
  Updated `parseSheetsImportToBackupPreview` (`src/domain/googleSheets.ts`) to run `repairEfLinkedHoldings` before `createBackup`/`parseBackup` (matching `createAppStore` hydration) so stale `efBucketLinks` referencing removed holdings do not block **Import Sheet** (`missing-ef-linked-holding`), while preserving strict `validateImportData` checks for JSON backups. Added `O158` (`Not run`) to `docs/releases/device-test-checklist.md`.
- **P7-E-R9 (`#1056`) — Composite `entryId` import fix & device checklist update (2026-12-12):**
  Updated `src/domain/backup.ts` (`sourceEntryIdSchema`, allowing `[A-Za-z0-9_:-]+` up to 128 chars) so Google Sheets and JSON backup imports accept `budget-income` and `budget-item` composite colon `entryId` values (e.g., `income:YYYY-MM:<id>`, `budget:YYYY-MM:<id>:YYYY-MM-DD`). Updated `docs/releases/device-test-checklist.md`: marked `O148` and `O149` `Pass` per owner confirmation and added `O156` and `O157` as `Not run`.
- **P7-E-R8 (`#1053`) — Google Sheets 50,000-character cell-limit fix (2026-12-12):**
  Normalized `Budget` (`monthBudget` per month) and `EmergencyFund` (`efCustomBucket` / `efBucketLink` per entry) rows in `src/domain/googleSheets.ts` while preserving legacy single-cell import compatibility (`monthBudgets`, `efCustomBuckets`, `efBucketLinks`), split any cell payload exceeding `40,000` characters into bounded ordered chunks in `_DataChunks` with FNV-1a integrity checksums and `{"__wwChunked":1,...}` markers, added `assertWorkbookCellLimits` (`<= 40,000` export, `<= 50,000` client & Apps Script pre-write check), distinguished `GoogleSheetsPermanentError` from retryable errors in `googleSheetsClient.ts` / `googleSheetsSyncRuntime.ts`, and added regression tests. `O156` (`Not run`) awaits owner device-metadata confirmation before updating `docs/releases/device-test-checklist.md`.
- **CR-256 (`#1050`) — Lifecycle rule alignment & remote GitHub reconciliation (2026-12-12):**
  Aligned `AGENTS.md` and `docs/memory/rules.md` on mandatory issue-completion criteria (merged via required PR path to `develop` + all 6 ordered local gates pass), live `status:done` closure with evidence comments, branch taxonomy (`task/*`, `origin/task/*`, `phase/*`, lifecycle/core), safe merged remote task branch deletion, actual gate exit-code recording, and owner-only device-check evidence. Reconciled live GitHub state: closed 9 verified-complete `status:done` open issues (`#956`–`#959`, `#970`–`#972`, `#980`, `#983`) with evidence-based comments and deleted 17 verified-merged `origin/task/*` branches while retaining all `phase/*` and lifecycle branches. Remaining open GitHub issues are the 12 `status:planned` roadmap items (`#434`–`#436`, `#438`–`#439`, `#443`–`#449`).
- **P20-V-R4 (`#1032`) — Complete in `develop` via PR #1034 (`e3dea82a`):**
  Fixed budget income/item payment attribution so recording a receipt or payment for one item never mutates other items sharing the same category (e.g. `Health Reimbursement` / `Exam Reimbursement` / `Wifi Reimbursement` under `Reimbursement`). Added optional `budget-income` and `budget-item` `Transaction.source` variants (preserving schema v27 and backup/import compatibility), preserved edit/delete/Undo via `isEntityLedgerSource`, carried `parentId`/`entryId` from `PendingItemActions.tsx` and `app/transaction-form.tsx`, and isolated `pendingItems` and `budgetOverview`/`budgetLineActual` by stable item ID. Merged via PR `#1033` (`34587d82`) -> PR `#1034` (`e3dea82a`), issue `#1032` closed (`status:done`). `O155` (`Not run`) awaits owner device-metadata confirmation before updating `docs/releases/device-test-checklist.md`.
- **P7-A–P7-D (`#283`–`#286`, `#992`, `#993`, `#997`, `#1000`, `#1001`, `#1006`), P7-E (`#953`), P7-E-R1 (`#1017`), P7-E-R2 (`#1023`), P7-E-R3 (`#1026`), & P7-E-R4 (`#1029`) — `P7-E`–`P7-E-R3` in `develop` (`c7d5dd84`), `P7-E-R4` on `task/P7-E-R4-lazy-clipboard-import`:**
  Removed Google Drive backup/restore (`P7-A`–`P7-D`) and replaced `@react-native-google-signin/google-signin` OAuth with the zero-login **Google Apps Script Web App URL** workflow (`P7-E-R2` `#1023` merged to `develop` via PR `#1025` `30ac26d9`). Under `P7-E-R3` (`#1026`, merged to `develop` via PR `#1028` `c7d5dd84`), synced `buildGoogleAppsScriptTemplate` in `src/domain/googleSheets.ts`, replaced plain-text share with **Copy Script** (`expo-clipboard`, ~2.8 KB well within iOS/Android clipboard limits) and **Share .gs File** (`wealthwise-apps-script.gs` via `expo-file-system` + `expo-sharing`), and updated the 5-step setup guide in `GoogleSheetsCard.tsx` and `docs/releases/build-config.md`. Under `P7-E-R4` (`#1029`) & `P7-E-R5` (`#1038`), moved `expo-clipboard` to lazy loading inside `handleCopyScript` and guarded `globalThis.expo.modules.ExpoClipboard` beforehand so `app/backup.tsx` never crashes on load and tapping **Copy Script** in older native binaries shows the rebuild/**Share .gs File** fallback cleanly without error logging. Under `P7-E-R6` (`#1041`), normalized Google Sheets `Date`-serialized timestamps to `YYYY-MM-DD` on **Import Sheet** (`normalizeSheetsDate`) and in `readAllTabs` (`Utilities.formatDate`). Under `P7-E-R7` (`#1044`), **Import Sheet** prompts directly with the `Import backup?` confirmation alert (`confirmAndImportBackup`) after validation instead of showing a bottom `ImportPreview` card. Local persistence remains mandatory; `O150`–`O154` remain `Not run` until owner-observed physical-device verification and metadata confirmation.
- **P20-T-R9 (`#983`) / CR-250 — Complete on `task/P20-T-R9-goal-ef-asset-link-ui`:**
  Removed `Choose assets to link to this goal.` from Goal asset-link modal (`app/goal-form.tsx`), centered the goal/option title above the asset list in both Goal (`app/goal-form.tsx`) and Emergency Fund (`app/ef-allocation-form.tsx`) asset-link modals, and aligned Goal's asset-link modal UI with Emergency Fund. Focused 2 suites (11 link tests) pass; `O147` added as `Not run`.
- **P29-Q-R3 (`#980`) / CR-250 — Complete in `develop` via PR #982 (`728e26cc`):**
  Extracted shared `HeaderMenuSelectionDialog` from `src/components/HeaderMenu.tsx` and wired `item.selection` in `app/settings.tsx` so tapping `Load stress data (50y/100y/126y/dense)` in Settings opens the stress-tier selection dialog. Focused 3 suites (21 tests) pass; `O146` added as `Not run`.
- **P29-Q-R2 (`#972`) / CR-250 — Complete in `develop` via PR #979 (`4783ae87`):**
  Fixed `HeaderMenu` (`src/components/HeaderMenu.tsx`) so tapping `Load stress data (50y/100y/126y/dense)` keeps the host menu Modal open (with menu rows hidden) while presenting the `TopAnchoredSheet` selection dialog, preventing Android's simultaneous modal dismiss/present race, and closes both on cancel or tier selection. Focused 2 suites (13 tests) pass; `O145` added as `Not run`.
- **P20-T-R7 (`#970`) & P20-T-R8 (`#971`) / CR-250 — Complete in `develop` via PR #976 (`ddea1cfc`):**
  Set `mode="save"` on Home's `PaidAmountDialog` (`app/(tabs)/index.tsx`) so clicking a due/upcoming tick opens the popup with top-left close cross and top-right styled save tick without bottom `Paid`/`Not paid`, `Received`/`Not received`, or `Invested`/`Not invested` buttons. Focused 1 suite (19 tests) pass; `O144` added as `Not run`.
- **P20-T-R7 (`#970`) / CR-250 — Merged to `phase/20-budget` via PR #974 (`59b2f232`):**
  Goal (`goal-form.tsx`) and Emergency Fund allocation (`ef-allocation-form.tsx`) asset-link modals now use a top-left close cross (`x`) to discard changes, a styled top-right save tick (`check`, `primaryDim`/`primary`) to apply links, and remove the bottom `Done linking investments` button. Focused 2 suites (22 tests) pass; `O143` added as `Not run`.
- **P25-B-R3 (`#959`) / CR-249 — Complete in `develop` via PR #969 (`250bbdbe`):**
  Replaced export passphrase Show/Hide text control in `app/backup.tsx` with Feather `eye` / `eye-off` icon while keeping export passphrase and confirmation visibility states independent and preserving accessible Show/Hide labels and validation. Focused 2 suites (7 tests) pass; `O142` added as `Not run`.
- **P29-U-R5 (`#958`) / CR-249 — Complete in `develop` via PR #966 (`ad9ed11b`):**
  Excluded undated holdings without dated inflows from `portfolioTotals` cashFlows, required >= 365-day span for aggregate XIRR, and ensured `Total XIRR` displays `Unavailable` visibly and accessibly when unavailable. Focused 4 suites (227 tests) pass; `O141` added as `Not run`.
- **P20-T-R5 (`#956`) & P20-T-R6 (`#957`) / CR-249 — Complete in `develop` via PR #963 (`c0b8e594`):**
  Goal (`goal-form.tsx`) and Emergency Fund allocation item (`ef-bucket-form.tsx`) add forms now use a top-left close cross (`x`) with dirty-form confirmation, a styled top-right save tick, and no bottom Save button. Focused 3 suites (80 tests) pass; `O140` added as `Not run`.
- **P20-T-R5 (`#956`) / CR-249 — Merged to `phase/20-budget` via PR #961 (`367b2a2a`):**
  Styled primary save tick (`primaryDim` background + `primary` icon in circular 44pt control) in `FormShell` and `IconButton`; added top-left close cross alongside top-right styled save tick on Home/Transactions `PaidAmountDialog` while preserving type-specific choices, payment semantics, and Undo. Focused 6 suites (228 tests) pass; `O139` added as `Not run`.
- **P7-E (`#953`) / CR-248 — Historical planning record (superseded by P7-E implementation merged to `develop` via PR #1010 `8d61dc2a`):** Recorded optional Google Sheets integration as Planned under P7 (`phase/07-cloud-backup`) prior to owner decisions and implementation; `#953` is now closed (`status:done`). No release version assigned.
- **P20-V-R3 (`#944`) & P20-A-R6 (`#945`) / CR-247 — Complete in develop via PR #948.**
  P20-V-R3 (#944, PR #946 `9371fa4a`) and P20-A-R6 (#945, PR #947 `8f9a16dc`)
  merged to `phase/20-budget` and promoted to `develop` via PR #948 at
  `c6d274bf447a3f9890d25ebf6b2894224769dfd2`. Ordered local gates G1–G6 on
  `develop` all exit `0,0,0,0,0,0` (G1 133 suites/1,779 passed/1 skipped;
  G3 35 warnings/0 errors; G4 20/20; G5/G6 Android & iOS exports pass).
  Issues `#944`, `#945`, and `#914` are closed (`status:done`); `O137` and
  `O138` remain `Not run`.
- **CR-246 / requested multi-area UI changes (`#925`, `#926`, `#929`, `#930`, `#931`) — Complete in develop.**
  P20-T-R4 (#929, PR #934), P29-U-R4 (#926, PR #936/#937), P25-B-R2 (#930,
  PR #938/#939), P9-A (#925, PR #940/#941), and P35-C-R16 (#931, PR #942/#943)
  are merged to develop and closed. P20-J-R2 (#911) is closed as complete
  (PR #916/#920); #910 closed as duplicate of #911.
- **CR-245 / P20-J-R2, P20-T-R3, P35-C-R15 (`#910`–`#913`) — Complete in develop; O129–O131 remain Not run.**
  P20-J-R2 now uses the shared circular `IconButton` on Home and Transactions;
  focused action regressions pass (5 suites/382 tests). Its final G1–G6 exits
  are `0,0,0,0,0,0`: G1 133 suites / 1,767 passed / 1 skipped
  (95.81/91.76/98.09/97.47% coverage); G3 35 warnings/0 errors; G4 20/20.
  Initial G1 exit 1 (missing Feather mock) and G2 exit 2 (host matcher typing)
  were fixed before rerunning gates in order. Removed its Android/iOS exports
  and coverage: 26,960 KiB reclaimed. Task PR #916 merged to P20 at
  `379ac0eef09afaa9c34747ed995229957b24512b` after GitGuardian passed; PR #920
  promoted P20 to develop at `516eaf9a699a08f702777474ca17edfc5499b8c9`.
  Issue #911 is closed/status:done (PR #916/#920); #910 closed as duplicate of #911. P20-T-R3 removes the route-derived app-header
  Close while retaining FormScreen discard and edit Back controls; the
  route-header regression reproduced before the fix and the focused 3-suite /
  26-test run passes. P20-T-R3 G1–G6 all exit `0,0,0,0,0,0`: G1 133 suites /
  1,768 passed / 1 skipped; G3 35 warnings / 0 errors; G4 20/20. Task PR #917
  merged to P20 at `1d2eba8ed00d12f6a6d021dbc77d103bbec475a4`; #920 promoted it
  to develop. Issue #912 is closed/status:done. P35-C-R15 keeps the Settings
  name in one input; task PR #919 merged to P35 at
  `9bf7c021d7635084641013b152e5c34e8765ad34`, phase PR #921 to develop at
  `fcd4fcf652f126597de104d77249375327c7bc1b`, and closeout #923/#924 at
  `319e1f6073d91d026fc80636717c880e9a76d53a`/`3c1d1459744ae7ced71ad3be391949e61cf49b3b`.
  Issue #913 is closed/status:done. O129–O131 remain Not run. The device
  metadata was confirmed by the owner: realme Narzo 60 Pro 5g, Android 15
  Vanilla Ice Cream, `sahilsheikh-dev`, 2026-12-08.
- **P20-T-R4 / #929 — Complete in develop via PR #934.**
  Add/new forms now expose a top-right save tick and no bottom Save; edits
  retain their footer Save and applicable delete action. Paid/status dialogs
  use the tick to record the action and omit bottom status/dismiss buttons;
  payment-confirm no longer shows a bottom Not paid/Not received/Not invested
  button. Automatic-deduction review keeps Back, top-right Discard and bottom
  Save, without a top cross or bottom Dismiss. Focused FormScreen,
  PaidAmountDialog, PendingItemActions and route
  regressions pass (5 suites/223 tests). The requested old assertion
  (add-form discard cross; dialog cross plus status buttons) is replaced by
  assertions for the save tick, retained edit Back/Save controls and dismissal
  without recording. Final ordered G1–G6 exits are `0,0,0,0,0,0`: G1 133
  suites, 1,770 passed, 1 skipped; G2 0; G3 35 warnings/0 errors; G4 20/20
  after owner-authorized alignment of the seven mismatched Expo/RN package
  versions; G5 Android and G6 iOS exports pass. Task commits `03284779` and
  `b5070ab6` merged to P20 through PR #932 at
  `f046d087a1810d587a464ba3bef844eccb23b2cc`; evidence PR #933 merged at
  `24d5e7cb1246778ae496d12890af1549fa475346`; phase sync PR #935 merged at
  `a46909bb13cc5899365384f9f117b12a14bad4d6`; promotion PR #934 merged to
  develop at `0def16630c37c196aa2af2f097aea1ac6e32a62e`. Issue #929 is closed
  /status:done. O132 is Not run. Checklist metadata was confirmed for this check on 2026-12-10:
  realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, `sahilsheikh-dev`.
- **P29-U-R4 / CR-246 (`#926`) — In progress: asset dates and portfolio totals.**
  Owner approved aggregate Total XIRR from combined dated cash flows. Asset
  summaries now omit unsupplied completion dates, remove the Goals count, and
  show Total Invested, Total XIRR, Total Gain, and Total Overall. Completion
  dates align with the Gain/Absolute Return lines. Focused regressions pass
  (3 suites/213 tests); TypeScript and diff check pass. Ordered G1–G6 exit
  `0,0,0,0,0,0`: G1 133 suites/1,774 passed/1 skipped (95.86/91.90/98.10/
  97.47% statement/branch/function/line coverage); G3 35 warnings/0 errors;
  G4 20/20; Android/iOS exports pass. O133 is Not run; metadata confirmed for 2026-12-10: realme Narzo
  60 Pro 5g, Android 15 Vanilla Ice Cream, `sahilsheikh-dev`.
- **P20-T-R2 / CR-244 (`#902`) — Complete in develop: due-dialog dismissal and edit-form close controls.**
  Added an accessible close action to the due confirmation dialog and suppressed
  the redundant discard cross on edit forms with a top-left Back action.
  Focused `PaidAmountDialog`, `FormScreen`, and Home/Transactions route tests
  and the 144-test progress-ledger suite pass. Final G1–G6 exit
  `0,0,0,0,0,0`: G1 133 suites / 1,765 passed / 1 skipped
  (95.81/91.76/98.09/97.47% statement/branch/function/line coverage); G3 35
  warnings; G4 20/20. An initial G1 attempt exited 1 while `FormScreen` was
  experimentally changed; the frozen source was restored before the passing
  sequence. O126 and O128 remain Not run. The owner-reported authorized
  false-positive disposition was followed by a passing GitGuardian check on
  phase-sync PR #903, which merged to P20 at `3e096f9289051edf0afc094bd16f5fd44c768005`;
  CM-2 synchronized the local phase branch to that SHA. The flagged source was
  passphrase normalization code, not an embedded credential. Task commit
  `21876f835400a67298a1206cfae61eaa3090a494` is merged through PR #904 to P20
  at `17938761b9bdaedd83970711499e4bad716883f3`; CM-2 synchronized phase.
  Promotion PR #906 merged to develop at
  `f447838f348c463d0590ea014250090a597d6855`; Gates 1–4 CI run
  `48095941463` and GitGuardian passed. Issue #902 is closed/status:done;
  O126 and O128 remain Not run. A later G1 attempt hit two backupCrypto timeouts and the ledger-size
  guard; after compaction and focused test passes, the full ordered G1–G6 rerun
  passed. Gate-generated `coverage/` and `dist/` were removed after both
  validation runs; measured reclamation was 16,056 KiB initially and 15,400 KiB
  after the final rerun (31,456 KiB total).
- **P6-A / CR-243 — Complete in develop: import Undo expires after 24 hours.**
  A pure injected-timestamp expiry helper now defines the exact boundary.
  `replaceAllData` persists `restoredAt`, restart hydration removes expired or
  legacy snapshots, and the store expires the control without reverting data.
  Domain/store/ledger regressions pass (260 focused tests). Ordered gates pass
  `0,0,0,0,0,0` (Gate 1 133 suites / 1,762 passed / 1 skipped; Gate 3 36
  warnings / zero errors; Gate 4 20/20). O127 is Not run; P6 task PR #898 merged
  to P6 at `fc948883`; promotion PR #899 merged to develop at `a6b1ba68`; issue
  #889 is closed.
- **CR-243 / P20-J-R1, P20-L-R2, P20-T-R1 — Complete in develop: due-action icons and form discard controls.**
  Home and Transactions due actions now use accessible tick controls with the
  existing type-specific choices; data-entry forms use a top-right discard
  action that shares the existing dirty-form confirmation. Focused action and
  route tests pass (201 tests), and the shared form confirmation tests pass
  (7 tests). O125 and O126 are Not run, with checklist metadata confirmed by
  the owner. The ordered P20 gates pass:
  G1 132 suites / 1,754 passed / 1 skipped; G2 typecheck; G3 lint (35 warnings);
  G4 Expo Doctor (20/20); G5 Android export; G6 iOS export. Task PR #895 merged
  to P20 at `86d6cf1b`; promotion PR #896 merged to develop at `75eb6f9e`;
  issues #891, #893, and #894 are closed.
- **P29-U-R3 / CR-242 (`#883`, 2026-12-08) — Complete in develop: Android backup export validation.**
  Confirmed that strict backup-only holding schemas omitted the optional
  nonnegative `unitCount` accepted by the current holding schema. Added matching
  strict validation without changing schema v27. Synthetic `holdings[9]`
  export/import/preservation, negative-value, legacy-import, and failed-export
  no-file regressions pass (2 suites, 230 tests); the ledger suite passes 143
  tests. Ordered gates G1–G6 all exit 0: G1 132 suites / 1,752 passed /
  1 skipped / 95.82% statements; G2 typecheck; G3 lint (35 warnings);
  G4 Expo Doctor (20/20); G5 Android export; G6 iOS export. O124 is Not run;
  generated exports and coverage were removed after all four validation runs
  (105,120 KiB measured allocated space reclaimed). Task PR #885 merged to P29 at
  `20be35f975a78c51b4d2558f9b72731d964be7ac`; phase PR #886 merged to develop at
  `bc1ce67f9e8816d70b0adf8c44226bac39f736ec`. Local G1–G6, GitHub Gates 1–4,
  and GitGuardian passed; CM-2 passed. Task branch
  `task/P29-U-R3-backup-unitcount-validation`; task commit
  `48453e6a52fc1ba96729252eaa5e6b9cfd9b4ab9`; P29 phase-sync PR #884 merged at
  `178ab144c6c4b04c6c04927783bb6428d6fdf5b1`. Issue #883 is closed/status:done,
  assigned to `sahilsheikh-dev`, milestone `Planned`. O124 remains Not run.
  Task-start reconciliation verified PR #888 merged from
  `phase/29-income-recurrence` to `develop` at
  `7c2ac36fcdf88ca959263b45ed4d86408eefc711`; this was omitted from the prior
  ledger and entity-history map and is recorded in Section 11 of `PROGRESS.md`.
- **P35-C-R14 / CR-241 (`#876`, 2026-12-08) — Complete in develop: inline toggle alignment.**
  Shared `SwitchRow` text and native switch controls share one vertical
  centerline. Owner-reported O121–O123 Pass (2026-12-08); no agent device
  checks. Focused Settings/ledger regressions pass 345/345 (ledger 142/142).
  G1–G6 exit `0,0,0,0,0,0` (G1 132 suites, 1,748 passed, 1 skipped; G3 35
  warnings; G4 20/20). PR #877/#879 merged to P35 at
  `5a238eccdc4fcffc41c9890357e7fa5a36f25cb6`/`9bc6a046b67017a9d2146781c6741b2ac8464366`;
  PR #878 merged to develop at `83e2b62e568c9e347ed15e1728e82e980836eab3`.
  CI run 47906227704 passed Gates 1–4 and GitGuardian; issue #876 is closed.
- **P35-C-R13 / CR-240 (`#871`, 2026-12-07) — Complete in develop: Settings layout spacing.**
  Vertically center the profile name/edit icon, add Security and Backup button spacing,
  and align shared toggle rows. Placement: rule 2; searched dashboard, register,
  phase history, roadmap, memory and touched Settings/Security/Backup/switch source;
  related P35-C-R12 and P35-C-R2/R6/R7/R8/R9. Focused layout/ledger suites pass
  169 tests. Gates G1–G6 exit `0,0,0,0,0,0` (G3 34 warnings). Task PR #872
  merged to P35 at `922fead`; promotion PR #873 merged to `develop` at
  `ba1f5e5`. Issue #871 is closed. O122 is owner-reported Pass (2026-12-08).
- **CR-239 (`#865`, 2026-12-07) — Complete in develop: temporary-artifact cleanup lifecycle.**
  Issue assigned to `sahilsheikh-dev`; task branch
  `task/cleanup-cr239-temporary-artifact-retention`. Updated `AGENTS.md` and
  shared memory to classify artifacts, remove obsolete generated outputs after
  task completion, preserve active/required/owner work, and prohibit full-
  codebase backups. Focused policy regressions pass (2 suites, 145 tests);
  all six ordered gates exit 0. Removed 540,924 KiB allocated from classified
  completed-task artifacts and generated output; details are in
  `/tmp/wealthwise/reports/cr239-cleanup-summary-2026-12-07.md`. Task and
  PR #867 merged into `cleanup` at `bae0122eefedca9f342838a1098c078e94b3f86f`;
  PR #868 promoted it to `develop` at
  `9496e6ef06d40b522d4b5597dbb33d86cea064af`. Issue #865 is closed with
  `status:done`. No device check applies; O121–O123 are owner-reported Pass
  (2026-12-08).
- **CR-238 / P35-C-R12 (`#860`, 2026-12-06) — Complete in develop: refine transaction draft and Profile UI.**
  Task branch `task/P35-C-R12-transaction-profile-ui`, commit
  `16198cb847f360f3fa5e8c1bec662f144b1b2f0b`, based on develop
  `d9e455e8bd406fe08f1bb7aa62b492bed93f3bbb`. Issue #860 is closed with
  `status:done`, assigned to `sahilsheikh-dev`, milestone `Planned`.
  Focused regressions pass (4 suites,
  152 tests); G1–G6 exit `0, 0, 0, 0, 0, 0` (G1 132 suites, 1,743 passed,
  1 skipped; G3 34 warnings; G4 20/20). Task PR #861 merged into
  `phase/35-transaction-auto-detect` at
  `b4499b8848e10a2f21da8fc72db58f1059ade48f` (`2026-12-06T17:27:01Z`);
  phase PR #862 merged to develop at
  `d3e574aac02c4a16b4efb3f1a8bb9048c56159c9` (`2026-12-06T17:38:31Z`).
  Develop CI run 47679909425 passed Gates 1–4; GitGuardian passed; CM-2
  completed on clean develop. O121 was `Not run` at that time and is now
  owner-reported Pass (2026-12-08).
  Refreshed snapshot `2026-12-06T23:13:10+05:30`: develop and phase `d3e574a`,
  522 PRs (30 `Planned`) and 338 issues (26 `Planned`), none unassigned.
  PR #859
  (`docs(cr-237): promote integration closeout ledger`) merged at
  `d9e455e8bd406fe08f1bb7aa62b492bed93f3bbb` on
  `2026-12-06T15:04:02Z`; this was missing from the prior ledger snapshot and
  entity-history map. The ledger records the discrepancy; `docs/history/` is
  unchanged.
  Device metadata for O121 was owner-confirmed: realme Narzo 60 Pro 5g,
  Android 15 Vanilla Ice Cream, `sahilsheikh-dev`, 2026-12-06. The owner
  reported O121 Pass on 2026-12-08; the agent did not perform a device check.
- **CR-237 (`#855`, 2026-12-06) — Complete in develop: clarify candidate milestone finalization and organize WealthWise temporary artifacts (`documentation`).**
  Post-promotion snapshot `2026-12-06T20:23:09+05:30`: develop `70fca52`,
  518 PRs (26 `Planned`) and 337 issues (25 `Planned`), none unassigned.
  PR #856 merged to documentation at `f1f59662da66387427f09052aecece1df80331ec`;
  #857 promoted to develop at `70fca52ccc592a124d4e0d208830ac99b80fbb2d`.
  39 inactive WealthWise files moved (4,787,124 bytes); hashes/timestamps
  verified; ambiguous
  `p45-dependency-stat.txt` remains untouched. Manifest:
  `/tmp/wealthwise/reports/tmp-artifact-move-manifest-2026-12-06.tsv`.
  Focused test passed (138 tests); local Gates 1–6 exited `0, 0, 0, 0, 0, 0`;
  PR Gates 1–4 and GitGuardian passed; CM-2 completed on develop. Gate 3 had
  34 warnings; Gate 4 passed 20/20. iOS export:
  `/tmp/wealthwise/build-artifacts/cr237-expo-export-ios-final-2026-12-06`.
- **CR-234 (`#838`, 2026-12-06) — Complete in develop: audit every `Planned` PR against published releases `v1.0.0`–`v1.5.0` (`documentation`).**
  The first pass moved 49 of 186 `Planned` PRs. Individually reassessed all
  137 remaining PRs and verified 11 additional milestone-only changes:
  #64–#66 -> `v1.1.1`, #67–#68 -> `v1.0.0`, #116–#117 -> `v1.2.0`,
  #221–#223 -> `v1.4.0`, and #695 -> `v1.5.0`. Full item-level evidence:
  `/tmp/wealthwise/reports/cr234-reassessment-proposed-mapping-2026-12-06.md`.
  Audit snapshot `2026-12-06T11:45:21+05:30` recorded 504 PRs and 126
  unresolved `Planned`; the post-close snapshot `2026-12-06T12:13:20+05:30`
  records 506 PRs: `v1.0.0` 2, `v1.1.0` 28, `v1.1.1` 18, `v1.2.0` 57,
  `v1.3.0` 40, `v1.3.1` 0, `v1.4.0` 51, `v1.5.0` 182, `Planned` 128,
  no-milestone 0. The two added documentation lifecycle PRs (#839/#840)
  remain `Planned`; the 126 unresolved audited PRs remain so because their
  release scope is ambiguous, cross-release, process-only, or future work.
  Task PR #839 merged to documentation at `f607c11c7d5d0156ce663113aa907659b8a9e470`;
  promotion PR #840 merged to develop at `f34fb7465aaf0f238987d0a38459a1c5200ec1c6`.
  Issue #838 is closed with `status:done`; its `Planned` milestone is retained
  because this is lifecycle work. Only PR milestones changed; no tags or
  releases changed. All six continuation gates exited 0: Gate 1
  passed in the final run (132 suites, 1,739 passed, 1 skipped; 95.80/91.75/
  98.15/97.44% statements/branches/functions/lines); Gate 2 passed; Gate 3
  passed with 34 warnings and no errors; Gate 4 passed 20/20; Android and iOS
  exports passed. Earlier Gate 1 exit codes were 1, 1, 0, 1, 1, 0; stale
  counts/formatting, the byte cap, and outdated assertions were corrected
  without weakening assertions.
  Final closeout gates were rerun in order: G1–G6 all exited 0. The first
  closeout G1 attempt exited 1 due to the ledger byte cap and stale CR-234
  row assertion; both were corrected without weakening assertions.
  CM-2 completed on clean `develop`; issue #838 was closed after its verified
  completion evidence was posted. No device check. Revised by CR-234-R1 (#843).
- **CR-235 (`#849`, 2026-12-06) — Complete: consolidate the remaining `Planned` issue milestone reassignment (`documentation`).**
  The live 334-issue inventory has 22 issues in `Planned` and 0 without a
  milestone. Nine closed implemented issues moved: #548–#550, #552–#554,
  and #566 to `v1.4.0`; #592 and #664 to `v1.5.0`. Open P7/P33/P34/P36/P37
  and post-v1.5.0 audit issues remain `Planned`. Gates G1–G6 exit 0.
- **CR-234-R2 (`#846`, 2026-12-06) — Complete: consolidate and finish the remaining `Planned` PR milestone reassignment (`documentation`).**
  The live 510-PR inventory has 21 PRs in `Planned` and 0 without a milestone.
  A total of 109 PRs were moved using the owner-authorized task fallback:
  v1.1.0 30, v1.1.1 42, v1.2.0 66, v1.3.0 80, v1.4.0 82, v1.5.0 187.
  The remaining 21 at that audit snapshot were post-v1.5.0 audit/workflow PRs,
  closed-unmerged #39, or PRs #230/#231 with only the unpublished v1.3.1
  reference. The owner moved #39 to `v1.1.1` on 2026-12-06; the refreshed
  snapshot confirms this milestone correction. The complete
  mapping is `/tmp/wealthwise/reports/cr234-r2-consolidated-mapping.md`.
  Gates G1–G6 all exited 0; G3 has 34 existing warnings and G4 passed 20/20.
- **CR-234-R1 (`#843`, 2026-12-06) — Complete: reassess every current
  `Planned` PR against published releases `v1.0.0`–`v1.5.0` (`documentation`).**
  From the refreshed 508-PR inventory, moved only #47 to `v1.1.1` and #532
  to `v1.4.0`; 128 other PRs remain `Planned` for item-specific reasons in
  `/tmp/wealthwise/reports/cr234-r1-itemized-classification-2026-12-06.md`.
  Snapshot `2026-12-06T12:54:06+05:30`: `v1.0.0` 2, `v1.1.0` 28,
  `v1.1.1` 19, `v1.2.0` 57, `v1.3.0` 40, `v1.3.1` 0, `v1.4.0` 52,
  `v1.5.0` 182, `Planned` 128, no milestone 0. Issue #843 is closed with
  `status:done`; PR #841 merged to documentation at `2a788b70`, and #842 to
  develop at `3ac98012`. The ledger/map updates are recorded; all six ordered
  gates passed (G1:
  132 suites, 1,739 passed, 1 skipped; G3: 34 warnings; G4: 20/20; exports
  passed). Task and promotion PR integration completed.
- **CR-233 (`#832`, 2026-12-06) — Complete: reconcile no-milestone issues/PRs and verify the `Planned` backlog (`documentation`).**
  All 399 audit targets match their intended milestones with no discrepancies; the saved comparison found no other changed fields beyond milestone and `updated_at`. The post-closure/post-promotion audit snapshot at `2026-12-06T10:40:15+05:30` reports 331 issues/502 PRs, no-milestone 0/0, and `Planned` 28 issues/184 PRs. Issue #832 is closed with `status:done`; its milestone remains `Planned` because the process work has no published-release association. Nine audited closed issues and 176 audited PRs remain `Planned` for lack of verified published-release scope. All six ordered local gates exited 0. PRs #833–#835 merged; merge SHAs and successful CI runs 47610576794, 47610914107 and 47611194528 are in `docs/PROGRESS.md`. Full item-level evidence is in `/tmp/wealthwise/reports/cr233-batch-evidence.md`.
- **CR-232 (`#829`, 2026-12-06) — Audit Planned milestones and assign verified `v1.4.0` and `v1.5.0` milestones (`documentation`).**
  Audited 7 closed issues and 21 merged PRs previously in `Planned`: moved `#556` (`CR-167`), `#461` (`P40-A`), and `#462` (`P40-B`) to `v1.4.0` (merged before `v1.4.0` and contained in `v1.4.0`); moved `#437` + PRs `#582`–`#583` (`P34-A`), `#706` + PRs `#707`–`#710` (`P43-H`), and `#731` + PRs `#732`–`#741` (`CR-217`) to `v1.5.0` (merged after `v1.4.0` and contained in `v1.5.0`); and retained `CR-229` (`#814`, PRs `#815`–`#819`, merged post-`v1.5.0` for the next release) in `Planned`. Refreshed the remote snapshot; no tags or releases were altered.
- **CR-231 (`#825`) — Correct published v1.5.0 README and release closeout safeguards (Done in develop).**
  Issue #825 is assigned to `sahilsheikh-dev`, with documentation
  lifecycle labels and milestone `v1.5.0`. Root cause is verified: release PR
  #803 delivered the pre-publication README to `main`; correction commit
  `87ed7d348df2a272cd99745527f18edded3226ee` reached `develop`, not `main`.
  Tag `v1.5.0` remains unchanged at
  `a088f380eb02bb9645c755f0832905f316049b62`. The v1.4.0 GitHub release
  Download block was corrected; PR #826 merged the README and closeout
  safeguards to `main` at `68071566771ffac32b3f0f83f2f878e748270aa6`.
  PR #827 merged the develop-based bridge at
  `f790c4d7b3cc507085e4e8e39454062116367bec`; focused regressions passed
  (151 tests) and all six ordered gates exited 0 (G1: 132 suites, 1,738 passed,
  1 skipped; G3: 34 warnings, 0 errors; G4: 20/20). PR #827 Gates 1–4 and
  GitGuardian passed.
  O118–O120 are owner-reported Pass and now appear under the v1.5.0 checklist
  section; no new device check applies to this documentation-only work.
- **CR-230 (`#820`) — Prune merged v1.5.0 closeout task refs (Done in develop).**
  Removed all seven local and remote refs after verifying each PR merge and
  ancestry in `origin/develop`, not `origin/main`; added missing PR #813
  history-map evidence. Task PR #821 merged to QA at
  `08674c52e204ca4de7025149f52d010daafd68c0`; promotion PR #822 merged to
  develop at `8fe1ae4f25d034d3324e49d6bfc7659a06372e73`. All six ordered local
  gates and PR #822 Gates 1–4/GitGuardian passed; CM-2 completed on clean
  develop. Issue #820 is closed. No device check, release, or `main` action.
- **CR-229 (`#814`) — Prune merged task branches already contained in `main` (complete).**
  Removed 17 local and 12 remote task refs after verifying each deleted tip
  was in `origin/main` and matched a merged PR; removed two clean temporary
  task worktrees. Kept all phase/lifecycle/release refs and preserved the
  dirty owner-controlled v1.5.0 release-draft worktree. PRs #815/#816 merged
  to QA at `54f9641caecdefae6ea8b9a654ca64c39d712287` and
  `b530d8e0277d9532eab8d1468d4fd21993962662`; #817 merged to develop at
  `c13f6262986a7c53c055161bb4964dfe8c45d935`. CM-2 passed; #814 closed.
  The owner-controlled `task/CR-225-v1.5.0-release-draft` worktree remains
  preserved. Gates 1–6 exit 0; CI #47546535261/GitGuardian passed; no device
  check.
- **P35-C-R11 / CR-228 (`#794`, 2026-12-05) — Android transaction draft parsing and review; complete in develop.**
  Valid notification details are retained, incomplete drafts are rejected,
  the whole draft card opens the editable transaction form without a separate
  Save button, discard remains available, and settings are collapsible/full
  width. The approved preview fixture was removed. Task PR #795 merged to P35
  at `3c78161`; phase PR #796 merged to `develop` at
  `5d3b62a4a01a80ea1b41b4852c20ce9dcbba4604`; issue #794 is closed.
  Task and develop-synchronized Gates 1–6 exited 0 (integrated G1: 132 suites,
  1,732 passed, 1 skipped; G3: 34 warnings; G4: 20/20).   CI run 47519210848
  passed Gates 1–4 and GitGuardian passed. O120 is owner-reported `Pass`
  (2026-12-05; realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream,
  `sahilsheikh-dev`); no physical check is claimed by the agent. R11 adds no
  schema or backup change.
- **P20-V-R2 / CR-227 (`#788`, 2026-12-05) — Align Budget recurrence and start-month options (complete in develop).**
  Implemented shared choices and start-month controls across Income,
  Investments, and Expenses; Income supports deterministic custom intervals,
  and Only once applies only to its selected month without a scope prompt.
  Schema v27 adds optional income interval data and preserves v26 migration and
  backup compatibility. All six ordered local gates exit 0: G1 132 suites,
  1,729 passed and 1 skipped (coverage 95.81/91.75/98.15/97.42%); G2–G6 exit
  0; Expo lint has 34 warnings and no errors; Expo Doctor passes 20/20.
  Task commit `28d83ef` and PR #789 merged into `phase/20-budget` at `4d014d4`;
  evidence PR #790 merged at `e03307b`; phase PR #791 merged to `develop` at
  `ee8c894398fea1aac1bac8afa37cdb137fd80811`. Issue #788 is closed after all
  six local gates and GitHub checks passed. O119 is owner-reported `Pass`
  (2026-12-05; realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream,
  `sahilsheikh-dev`); no physical check is claimed by the agent.
- **CR-225 (`#780`, v1.5.0 release) — v1.5.0 is published; closeout complete.**
  PR #801 merged to `qa-and-release` at
  `683022b4547a849b0f5881b247f5d0226cd6d826`; PR #802 merged to `develop` at
  `a088f380eb02bb9645c755f0832905f316049b62`; PR #803 merged to `main` at
  `849ab7693d150576c4fed5d7804645d179115700`. The v1.5.0 tag points to the
  approved candidate commit `a088f380eb02bb9645c755f0832905f316049b62`, and
  the GitHub Release was published 2026-12-05.
  EAS build `632b80f7-347b-4562-bbde-753c7e224f4b` used `android-apk`,
  Android versionCode 7; its 104,127,025-byte APK was privately verified
  against the uploaded artifact. Latest/direct APK URLs and all 12 screenshot
  links returned HTTP 200 with expected sizes; the v1.4.0 versioned APK
  remains available and its superseded latest-named duplicate was removed.
  Post-publication closeout gates 1–6 exited 0 (G1: 132 suites, 1,733 passed,
  1 skipped; G2: 0; G3: 0 with 34 warnings; G4: 0, 20/20; G5: 0; G6: 0).
  An initial G1 attempt exited 1 after a temporary ledger-header mismatch;
  correcting the header fixed it before the successful run. O118, O119, and
  O120 are owner-reported `Pass` (2026-12-05; realme Narzo 60 Pro 5g, Android
  15 Vanilla Ice Cream, `sahilsheikh-dev`); the agent performed no physical
  device checks. PR #804 merged publication records to QA at
  `0dbc2e3677969b0ad7042280c32d18dcab4403dc`; PRs #805–#807 recorded QA merge
  evidence, with #807 at `fd67d1274d801b6506843d9f4b795f51c4ed5770`. PR #808
  promoted QA to `develop` at `3ac36d9d73d5fd592293d50e6765f7204e937805`;
  Gates 1–4 run 47534406451 and GitGuardian passed. PR #803 merged the
  release into `main` at `849ab7693d150576c4fed5d7804645d179115700`. Direct
  sync PR #809 was closed unmerged because `main` was behind `develop`; bridge
  PR #810 synchronized its history into `develop` at
  `c87d3fad9b5850da7f596e8a94bb36259320a654` (bridge commit
  `f2c5ae8c67b2d1329121ef81ac87953e3d6e86e5`). PR #810 Gates 1–4 run
  47536061743 and GitGuardian passed; CM-2 completed and `origin/main` is an
  ancestor of `develop`. Issue #780 is closed; no release actions remain.
  Final closeout PR #811 merged to `qa-and-release` at
  `a31f537d4b061288d34cb7aea4c8c17233c71b85`; PR #812 promoted the bridge to
  `develop` at `320a6d70ce0ff982e0b7f933b57513ab56007f72`. PR #812 passed
  Gates 1–4 and GitGuardian; CM-2 synchronization completed.
- **P20-A-R5 / #782 (2026-12-05) — Show undated one-time Budget income in Transactions (complete in develop).**
  Only one-time income with a valid `firstDueMonth` and no `day` is now
  projected as Planned without a fabricated due date; dated and recurring
  income schedules are unchanged. The Received action remains available and
  uses the existing current-date fallback. Focused verification: 4 suites,
  202 tests passed. G1 retry exit 0 (132 suites, 1,725 passed, 1 skipped)
  after one initial timeout and isolated 6/6; G2–G6 exit 0. G3 had 33 warnings;
  G4 passed 20/20. No schema or backup shape change. O118 is owner-reported
  `Pass` (2026-12-05; realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream,
  `sahilsheikh-dev`); the agent performed no device check. Issue #782 is closed.
  PR #784 merged to P20 at
  `25837c742193bcd468bd4d4a8fe989132265f923`; PR #785 merged to `develop` at
  `09b6b857261351d9495119665f6e70a5dbdf0fec`. Gates 1-4 and GitGuardian passed
  on PR #785.
- **P20-AC / CR-223 (`#768`, 2026-12-04) — Opt-in Budget carry-forward (complete in develop).**
  Adds per-item carry-forward for recurring, non-insurance expense schedules
  only. Availability is derived as the monthly base plus prior positive
  remainder; actual expenses reduce it, overspending never carries forward,
  and base amounts remain unchanged. Budget and Transactions display the
  available/carried amounts. Owner-approved schema v26 preserves v25 migration
  and backup-import compatibility; O117 is owner-reported `Pass` from physical
  device verification on 2026-12-05 (realme Narzo 60 Pro 5g, Android 15 Vanilla
  Ice Cream, tester `sahilsheikh-dev`).
  Issue #768 is closed. All six ordered local gates exited 0 (G1: 132 suites,
  1,721 passed, 1 skipped; G3: 33 warnings, no errors; G4: 20/20). Task PR
  #769 merged into `phase/20-budget` at
  `253043d71369bff8f132ddb4c5d1e7ddb2b3c29e`; evidence PR #770 merged there
  at `bb25b919834a41aa92fd2380d8c6594bccfca7ef`; promotion PR #771 merged to
  `develop` at `65d44caad5f3acd22c8b674cc1adf896cc3f8d59`. Required CI Gates
  1–4 (run 47357880929) and GitGuardian passed. O117's Pass was reported by the
  owner; no physical-device check was performed by the agent.
- **CR-224 (`#774`, 2026-12-05) — Record O117 physical-device Pass (`documentation`).**
  Updated O117 to `Pass` with owner-confirmed metadata (realme Narzo 60 Pro 5g,
  Android 15 Vanilla Ice Cream, `sahilsheikh-dev`, 2026-12-05), and replaced the
  ledger test's `Not run` assertion. G1–4 passed on the integrated develop-based
  validation tree: G1 0 (132 suites, 1,721 passed, 1 skipped; coverage
  95.79/91.73/98.14/97.39%), G2 0, G3 0 (33 warnings), G4 0 (20/20). G5 Android
  and G6 iOS exports exited 0 from the primary workspace. An initial stale-branch G1 attempt
  exited 1 on schema-record mismatch and ledger-size limit; an initial temporary
  G5 attempt exited 1 when Metro discovered a sibling task worktree. Retried
  exports passed from the primary workspace. No device check was performed by
  the agent. Task PR #775 merged into `documentation` at
  `10f47fda9a4baefb761f87700e2d55f2534e5d39`. On the reconciled tree, all six
  gates also exited 0: G1 132 suites/1,721 passed/1 skipped; G2 typecheck; G3
  lint (33 warnings, no errors); G4 Expo Doctor 20/20; G5 Android export; G6
  iOS export. Sync PR #776 merged into `documentation` at
  `8e097210e404f59696b53b4b73e2e40890443edf`; promotion PR #777 merged to
  `  develop` at `20a55e107dae64194430601699f22fac72d581f3`. Evidence PR #778
  merged to `documentation` at `9719fc5817bf33634d0d6a45485b50e8210ea449`;
  promotion PR #779 merged to `develop` at
  `be8d9a8377c5889c9aa22dc43249a6e10196b76a`. GitHub Gates 1–4 runs
  47486539623 and 47486438025 and GitGuardian passed. Issue #774 is closed.
- **CR-222 (`#765`, 2026-12-04) — Record owner-reported physical-device Pass for `O110`, `O114`, `O115`, and `O116` (`documentation`).**
  Marked `O110`, `O114`, `O115`, and `O116` as **Pass** in `docs/releases/device-test-checklist.md` under `## Next release device checks` using confirmed metadata (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-12-04`). Updated `docs/PROGRESS.md`, `docs/memory/status.md`, `docs/memory/open-items.md`, and `src/lib/__tests__/progressLedger.test.ts` (replacing prior `Not run` expectations for `O110`, `O114`, `O115`, and `O116` with verified `Pass` assertions). No device checks were performed by the agent.
- **CR-221 (`#760`, 2026-12-03) — Measured production assets and reduced unused font bundling (`cleanup`; complete in `develop`).**
  On pre-change `develop` `d0350d7`, the comparable Android Expo export decreased
  from 15,741,806 to 10,992,395 bytes (4,749,411 bytes / 30.17%); assets
  decreased by 4,740,948 bytes, 14 unused TTF assets were removed, and the
  Hermes bundle decreased by 7,581 bytes. Only four used Montserrat weights now
  use direct package subpaths. The reported artifact over 110 MB is not
  identified; APK and installed-app size remain unmeasured.
  Reviewed backup-import, past-due, payment, and LockGate safeguards; no
  distinct confirmation or validation was removed. Issue #760 is closed and
  assigned to `sahilsheikh-dev`. Task PR #761 merged into `cleanup` at
  `fca95e7500535bc7ff431aa73d6e02cfc73b4a83`; PR #762 merged to `develop` at
  `1b38a2a09385c05ee170ffdadc95e48af7f1899b`. CI run 47159362063 passed Gates
  1–4 and GitGuardian. All six ordered local gates exited 0 on the reconciled
  tree: G1 `npm test -- --coverage` (131 suites, 1,712 passed, 1 skipped;
  95.94/92.04/98.12/97.53% statement/branch/function/line coverage); G2
  `npx tsc --noEmit` 0; G3 `npx expo lint` 0 (33 warnings); G4 `npx expo-doctor`
  0 (20/20); G5 `npx expo export --platform android` 0; G6
  `npx expo export --platform ios` 0. CM-2 synchronized `develop` to
  `1b38a2a09385c05ee170ffdadc95e48af7f1899b`; the owner snapshot was refreshed
  at `2026-12-03T22:48:11+05:30`. No device check was required or performed.
- **P20-V-R1 / CR-220 (`#755`, 2026-12-03) — Configurable Budget-item recurrence intervals; done in develop.**
  Continues completed P20-V under Rule 2. Task PR #756 merged the
  implementation into `phase/20-budget` at
  `676d1564105bddf810e55c021a58cc2913f65575`; promotion PR #757 merged to
  `develop` at `a565b31c27ccccdab21c534dd15d9c02184e7bba`; close-out PR #758
  merged to P20 and #759 to `develop` (`d0350d7`). Issue #755 is closed.
  Adds day/week/month/year intervals while preserving existing schedules;
  deterministic anchored month/year dates clamp month ends without drift.
  Monthly plans total all occurrences, pending rows are per occurrence, and
  snapshots/edit/delete scopes retain their established behavior. Schema v25
  is owner-approved; v24 migration and backup compatibility are covered, and
  P36-A/B Notes are replanned to v26. Focused recurrence/form/schema/backup/
  migration tests passed. All six ordered local gates exited 0: Gate 1 passed
  131 suites (1,710 passed, 1 skipped); Gate 3 reported 33 warnings and no
  errors; Gate 4 passed 20/20 checks. The ledger regression passes. Develop
  sync merge `c3513b7` and implementation commit `5675493` are recorded;
  GitGuardian passed on task PR #756. PR #757 CI run 47140613058 passed Gates
  1–4 and GitGuardian passed. O116 is now owner-reported `Pass` (2026-12-04,
  CR-222, `#765`) using the confirmed device model/Android/tester. No device
  check was performed by the agent.
- **P35-C-R10 / CR-219 (2026-12-03) — Android transaction draft filtering and review; done in develop.**
  Issue `#750` is closed and assigned to `sahilsheikh-dev`. Commits `d0e28b2` and `d7a5dc2` harden completed debit/credit classification, keep persisted drafts live in Transactions, open the editable prefilled transaction form from Save, and require confirmation to discard. After develop reconciliation, the first Gate 1 attempt exited 1 on two stale assertions; the corrected ordered run passed G1 0 (130 suites, 1,694 passed, 1 skipped), G2 0, G3 0 (33 warnings), G4 0 (20/20), and G5–6 0. Phase sync commit `9fe3b5f1ec616046899cf4fc9a625d78e03a5a5d`; task PR #751 merged to P35 at `33e60e3fde3c5694646c853cfe7db6eabbe66d54`; phase PR #752 merged to `develop` at `ad3215fbd132c80b7c6a48b56aec1eddbdbbc4a4`. CI run 47119460822 passed Gates 1–4 and GitGuardian. O115 is now owner-reported `Pass` (2026-12-04, CR-222, `#765`); no physical-device check was performed by the agent.
- **CR-217 (2026-12-03) — Leave the primary workspace on `develop` after final promotion (`#731`). Done in develop.**
  Existing CM-2 required syncing each merge target but did not state that the primary workspace must finish on `develop` after final promotion. PRs #732–#739 completed the rule and prior evidence. PR #740 merged to `documentation` at `f07acb3db3932950b2a89df6d550cf7ed006dcb7`, and #741 promoted the history records to `develop` at `2ad8627b82a6556a228fa0cadc7c3ebc18b943d1`. The later CR-218 promotion PR #745 merged to `develop` at `0bdc668a1bc6bd4c61d246ef5cf826bdf978d891`; CM-2 synchronized that target before work resumed on the separate P20 revision branch.
- **CR-214 (2026-12-03) — Cross-phase integration and device-result reconciliation (`#717`). Done in develop.**
  Remote snapshot `2026-12-03T14:44:35+05:30` verifies task PR #727 and merge-evidence PR #728 merged to `documentation` at `87e5cf4ce934c9c52f48d5b1d8fe5b955fe6dd60` and `ad9b3ad34e0ccc6d5c7da9bce0b1838d4cf5d619`. Promotion PR #726 merged to `develop` at `edf95afb96997833e8acd1baa431b90ce32b8b5e`; required CI checks and GitGuardian passed. Issue #717 is closed. Current owner-reported results: O92/O94/O102/O103/O104/O105/O107/O111/O112/O113 Pass; O110 is Not run after the owner reported its linked one-time investment criterion failed. Ledger regression tests use tracked P39 summaries rather than unavailable temporary report files. Focused ledger suite: 123/123 passed. Synchronized-tree Gates 1–6 passed in order: Gate 1 exit 0 (130 suites, 1,690 passed, 1 skipped); Gate 2 exit 0; Gate 3 exit 0 (34 warnings); Gate 4 exit 0 (20/20); Android and iOS exports exit 0. No physical-device checks were performed by the agent.
- **CR-218 (`#742`) — Device-result and remote-history reconciliation. Done in develop; issue closed.** Task PR #744 merged to `documentation` at `6596ce19ee7b76af4fc180c23f74c78ff5a81b3e`; promotion PR #745 merged to `develop` at `0bdc668a1bc6bd4c61d246ef5cf826bdf978d891`. O92/O94/O102/O103/O104/O105/O107/O111/O112/O113 are owner-reported Pass; O110 remains Not run pending the linked one-time-investment fix and post-fix owner retest. Focused ledger suite passed (123/123); all six ordered local gates exited 0 (Gate 1: 130 suites, 1,690 passed, 1 skipped; Gate 3: 34 warnings; Gate 4: 20/20). Required Gates 1–4 and GitGuardian passed on #745. No device checks were performed by the agent.
- **P45-C-R1-R2 (2026-12-03) — Save first-login Goals with linked assets (`#716`). Done in develop.**
  Linked Goals now save when the hidden Saved amount is blank, and persisted asset links survive store reload. Task PR #722 and phase promotion PR #723 merged; #723 merged at `24f74e3ed136051c11c4aee8ac24a0328fc30fee` with Gates 1–4 and GitGuardian passing. O103 is owner-reported Pass after the post-fix retest (2026-12-03).
- **P45-C-R1 / CR-210 (2026-12-02) — First-login Budget income and Goal persistence (`#684`).**
  Reproduced and added coverage for missing-month Budget snapshot creation and real-store Goal rehydration. Valid unlinked Goals persist across restart; existing month data is preserved. Issue #684 is closed and assigned to `sahilsheikh-dev`; PR #686 and task PR #711 are merged. Task merge commit `18dbc80403864487a7652630a7e81bb4625aeb80`; phase promotion PR #712 merged to `develop` at `455811ab94f554c41822169c78fcc9751096fc38`. Gates pass; linked-Goal behavior is tracked separately by P45-C-R1-R2.
- **P43-H / CR-213 (2026-12-02) — GitHub assignments, milestones, branch protection, and CI gates (`#706`). Done.**
  Verified Git identity and GitHub account as `sahilsheikh-dev`; audited 292 closed issues and 393 merged PRs for assignees, with 0 unassigned records remaining; created milestone `v1.4.0` (milestone 8) and reconciled P28-F-R8. Branch protection is verified on `develop` and `main`. Issue #706 closed after PRs #707/#708 and close-out PRs #709/#710 merged; #710 merged to develop at `810863b021ac34ff7a0968893fe5c974740d0e2d`. Gate evidence for #710: Gates 1–4 and GitGuardian passed.
- **P44-C-R2 / CR-209 (2026-12-02) — Refine Heat Map layout and overlap colors (`#680`).** Added two full-width rows, All overlap colors, investment-only holding entries, icon-only current-month navigation, and removed summary/peak/legend controls. PR #693 merged to P44 and promotion PR #698 merged to develop at `b8d9fb7388eed9a19cc2c2304bdc10e61cc15a3b`; required checks passed. O112 is owner-reported Pass (2026-12-03).
- **P20-AB-R2 / CR-215 (2026-12-03) — Restore the Transactions Add (+) action (`#715`).** `AppHeader` renders all configured right actions; regression tests verify Add alongside Filter and Spending Heat Map. Phase-sync PR #718, task PR #719, and promotion PR #720 merged; #720 merged to develop at `0ccfbabd188982a375d1d2cea873889ec0b423e8`, with required checks passing. O111 is owner-reported Pass after the post-fix retest (2026-12-03).
- **P20-AB-R1 / CR-190 (2026-12-02) — Move labeled missing-link action below Transactions search (`#683`).** Header Filter/Heat Map/Add remain; conditional text action appears below search. PR #692 and P20 promotion PR #696 merged to develop at `190d47f12fd9445d4a36ecc708853aa92ee2c53f`. O111 is owner-reported Pass after the combined placement/Add-action retest (2026-12-03).
- **P29-W-R3-R4 / P29-O1-R3 / P29-U-R2 (2026-12-03) — Liability EMI dates, maturity scheduling, and asset gain formatting (`#685`, `#676`, `#681`).** P29 PRs #688/#689/#691 and promotion PR #697 merged to develop at `f2754bde7ad55212ec93dcba0e8568a92df85814`; Gates 1–4 and GitGuardian passed. O113 is owner-reported Pass; O108 remains Not run. O109 is absent from the current checklist; no result was inferred.
- **P20-AA-R1 / CR-211 (2026-12-01) — Use an accessible calendar icon to return Transactions and Budget to the current month (`#679`).**
  Replaced visible `Today` text with accessible calendar icons on Transactions and Budget while preserving Month/Year selection and previous/next controls. Task PR #687 merged to P20; PR #696 merged P20 to develop. O107 is owner-reported Pass (2026-12-03).
- **P20-A-R4 / #677 (2026-12-01) — Fix one-time investment clearing and type-specific pending status labels.**
  Fixed Budget overview attribution for one-time manual-holding investment entries and type-specific pending labels. The owner later reported that the linked one-time payment criterion still fails; O110 was kept `Not run` pending revision P20-A-R4-R1 (`#743`) and post-fix owner retest, and is now owner-reported `Pass` (2026-12-04, CR-222, `#765`). Schema v24.
- **P20-A-R4-R1 (`#743`) — Monthly linked manual-holding Budget attribution. Done in develop; issue closed.**
  Reproduced that paying a monthly Budget item linked to a manual holding left the planned line unchanged and showed a separate linked holding row. Attribution now resolves manual holding-entry deposits through linked Budget items regardless of Budget frequency. The focused real-store/domain tests pass (98 tests), including persistence reload and backup import. All six ordered gates pass: Gate 1 130 suites/1,692 passed/1 skipped; Gate 2 exit 0; Gate 3 exit 0/34 warnings; Gate 4 exit 0/20 checks; Gates 5–6 exports exit 0. No schema or backup-shape change. Task commit `3ad408fa21498151b556caea64ad6990c3ce4a13`; PR #747 merged to `phase/20-budget` at `99551381499458715717004a00f3bab00ee9287d`; PR #748 merged to `develop` at `6aa07496493c2c3a672e826d4ea520a048bb1c7c`. Gates 1–4 workflow run #47084471312 and GitGuardian passed; issue #743 is closed. O110/O114 are now owner-reported `Pass` after the post-fix retest (2026-12-04, CR-222, `#765`). No physical-device check was performed by the agent.
- **P44-C-R1 / CR-209 (2026-11-29) — Update Spending Heat Map with `All`, equal-width metric order, Month/Year jump + `Today`, and readable day subtitle (`#673`).**
  Updated heat-map metric, navigation and Day detail behavior; owner-reported O105 Pass (2026-12-03). Schema remains version 24.
- **P44-D / CR-208 (2026-11-29) — Complete Spending Heat Map `DEC-DEMO` data, layout/a11y tests, and `O104` (`#480`).**
  Verified deterministic `DEC-DEMO` multi-month heatmap data and simulated layout/accessibility checks; owner-reported O104 Pass (2026-12-03). Schema remains version 24.
- **P44-C / CR-207 (2026-11-29) — Implement Spending Heat Map screen and stack route (`#479`).**
  Added `app/spending-heatmap.tsx`, stack route registration (`app/_layout.tsx`, `src/lib/routeKinds.ts`), Transactions header `calendar` action (`app/(tabs)/transactions.tsx`), and `src/components/__tests__/SpendingHeatmapScreen.test.tsx` (5/5 passing, font scales 1.0/1.3/2.0). Phase `P44` is now `75% (3/4)`. Schema remains version 24.
- **P44-B / CR-206 (2026-11-29) — Implement pure Spending Heat Map domain selector (`#478`).**
  Added `src/domain/heatmap.ts` (`transactionMetric`, `heatmapMonthBounds`, `clampHeatmapMonth`, `buildMonthlyHeatmap`) and `src/domain/__tests__/heatmap.test.ts` (7/7 passing: unit, seeded-oracle, `trailing-12m-p95`, bounded month navigation, and 50-year/126-year stress fixtures). Phase `P44` is now `50% (2/4)`. Schema remains version 24.
- **P44-A / CR-205 (2026-11-29) — Complete Spending Heat Map design specification (`#477`, `DEC-P44-01`).**
  Finalized `/spending-heatmap` Transactions stack route opened from Transactions header `calendar` action, single-pass `O(N)` per-month counting (`Expense` excluding `holding-entry`, `Income` with `excludeNonEarnedInflows` toggle, `Investment` including `holding-entry`), 5 intensity buckets (`0`–`4`) with `month-max` and `trailing-12m-p95` scales, bounded month navigation, `>= 44pt` accessible plain 7-column `View` grid (`L1`–`L4` non-color badges, exact-amount accessibility labels, bucket-range legend), and zero schema v24 impact. Phase `P44` is now `25% (1/4)`. Schema remains version 24.
- **CR-204 (2026-11-29) — Add `qa-and-release` PR CI workflow for Gates 1–4 (`#664`).**
  Added `.github/workflows/ci.yml` running Gates 1–4 on pull requests targeting `develop` and `main` using pinned action SHAs, `contents: read`, zero secrets, `.nvmrc` Node 26, and network-only warning handling for `expo-doctor` without weakening Gates 1–3. Branch protection on `develop`/`main` remains a separate owner-authorized follow-up. Schema remains version 24.
- **P45-C / CR-203 (2026-11-28) — Implement skippable first-login setup and complete Phase P45 (`#641`).**
  Updated `app/onboarding.tsx` (Name-only + Backup restore shortcut to Home + Skip), `src/domain/schemas.ts`, `src/data/uiStore.ts`, `app/_layout.tsx`, `src/lib/routeKinds.ts`, and added `app/first-login-setup.tsx` for optional Budget & monthly income, Assets, Liabilities, Goals, and Insurance setup. Updated `CHANGELOG.md` (`[Unreleased]`) and added physical-device check `O103` (`Not run`). Phase `P45` is now `100% (3/3)`. Schema remains version 24.
- **P45-B / CR-202 (2026-11-28) — Remove `settings.monthlySalary` baseline dependencies (`#640`).**
  Removed `settings.monthlySalary` fallback from `emergencyFundBaseline` (`src/domain/ef.ts`), `incomeBaselineFor` / `liabilitiesOverview` (`src/domain/summary.ts`, falling back to budgeted monthly income via `plannedIncomeOf`), `createAppStore.ts`, `emergency-fund.tsx`, `ef-allocation-form.tsx`, `goals.tsx`, `goal-form.tsx`, and `liabilities.tsx`, while preserving v1–v24 backup-import and saved-data compatibility. Schema remains version 24.
- **P45-A / CR-201 (2026-11-28) — Design skippable first-login setup and `settings.monthlySalary` removal (`#639`).**
  Completed `P45-A` design specification in `/tmp/wealthwise/reports/p45-a-first-login-and-income-design.md` covering skippable multi-step first-login setup (Name + Backup restore shortcut to Home, optional Budget income entry, Assets, Liabilities, Goals, Insurance), Emergency Fund & Liabilities baseline redesign without `settings.monthlySalary`, and v1–v24 backup compatibility. Schema remains version 24.
- **P38-C / CR-200 (2026-11-28) — Test skeleton transitions and complete Phase P38 (`#452`).**
  Added `src/components/__tests__/Skeleton.test.tsx` verifying accessibility (`progressbar`, `busy`), `AccessibilityInfo.isReduceMotionEnabled()`, loading -> success and loading -> explicit error transitions on `RemindersScreen`, and Android async skeleton vs iOS zero-flash on `TransactionDetectionScreen`. Updated `CHANGELOG.md` (`[Unreleased]`) and added physical-device check `O102` (`Not run`). Phase `P38` is now `100% (3/3)`. Schema remains version 24.
- **P38-B / CR-199 (2026-11-28) — Implement reusable skeleton loaders for genuine async states (`#451`).**
  Added `src/components/Skeleton.tsx` (`SkeletonBlock`, `SkeletonCard`, `SkeletonGroup`, `AppBootSkeleton`, `useReduceMotion`) with theme tokens, `progressbar`/`busy` accessibility, and reduced-motion support, and connected it to `app/_layout.tsx`, `app/reminders.tsx`, `app/backup.tsx`, and Android `app/transaction-detection.tsx` while preserving explicit errors and empty states. Schema remains version 24.
- **P38-A / CR-198 (2026-11-28) — Inventory genuine async loading states and skeleton loader spec (`#450`).**
  Inventoried genuine async loading states (`app/_layout.tsx` hydration, `app/reminders.tsx` meta/permission load, `app/backup.tsx` crypto/file busy state, Android `app/transaction-detection.tsx` bridge load) vs synchronous Zustand reads, and documented theme, accessibility, reduced-motion, and error/empty-state rules in `/tmp/wealthwise/reports/p38-a-loading-inventory.md`. Schema remains version 24.
- **CR-197 (2026-11-28) — Record owner-reported physical-device Pass for `O101`.**
  Marked `O101` as **Pass** in `docs/releases/device-test-checklist.md` under `## Next release device checks` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-28`); `O92` and `O94` remain `Not run`. Issue `#652`. Documentation only; schema remains version 24.
- **P35-C-R9 / CR-196 (2026-11-28) — Remove Monthly take-home income from Settings Profile and save inline name with top-right checkmark.**
  Removed `Monthly take-home income` display and input from `app/settings.tsx`, made Name editable inline with a top-right `check` `IconButton` (`Save profile`) instead of separate Save/Cancel buttons, and preserved `profileSettings.monthlySalary` in `data.settings` so Emergency Fund, Liabilities EMI-to-income, and v1–v24 backup imports continue working cleanly alongside planned `P45-B` (`#640`). Updated `SettingsScreen.test.tsx`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O101` (`Not run`). Issue `#638`. Schema remains version 24.
- **CR-195 (2026-11-28) — Record owner-reported physical-device Pass for `O93`.**
  Marked `O93` as **Pass** in `docs/releases/device-test-checklist.md` under `## Next release device checks` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-28`); `O92` and `O94` remain `Not run`. Issue `#647`. Documentation only; schema remains version 24.
- **CR-194 (2026-11-28) — Record owner-reported physical-device Pass for `O97`, `O98`, `O99`, and `O100`.**
  Marked `O97`, `O98`, `O99`, and `O100` as **Pass** in `docs/releases/device-test-checklist.md` under `## Next release device checks` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-28`); `O92`, `O93`, and `O94` remain `Not run`. Issue `#644`. Documentation only; schema remains version 24.
- **CR-193 (2026-11-28) — Plan first-login setup overhaul, Budget income entry, and Settings profile simplification (`P45-A`–`P45-C`, `P35-C-R9`; Planned work only).**
  Planned skippable multi-step first-login setup (`P45-A` `#639`, `P45-B` `#640`, `P45-C` `#641`) collecting Name (no income field alongside Name), offering Backup restore (fast-pathing to Home and skipping remaining steps), and offering initial setup for Budget (with income entry), Assets, Liabilities, Goals, and other applicable areas; plus `P35-C-R9` (`#638`) to remove `Monthly take-home income` from Settings Profile and save inline Name edits with a top-right checkmark (removing separate Save/Cancel buttons). Audited all `settings.monthlySalary` dependents (Emergency Fund baseline, Liabilities EMI-to-income ratio, onboarding/Settings forms, schemas, store, migrations) for removal/redesign while preserving v1–v24 backup-import compatibility. No application code changed.
- **P35-C-R8 / CR-192 (2026-11-28) — Make Settings Save/Cancel buttons equal half-width and record UI action-icon/button-sizing rules.**
  Added `flex: 1` (`profileActionButton`) to both `Cancel` and `Save` buttons in `app/settings.tsx` so each covers half of the full row width, and added standing UI rules in `AGENTS.md`, `docs/memory/rules.md`, and `docs/PROGRESS.md` (defaulting edit/add/delete operations to top-right icons unless a button is explicitly requested, equal `flex: 1` width for horizontal text-button rows, intrinsic sizing for icon buttons, and text-size-based row rearrangement). Updated `SettingsScreen.test.tsx`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O100` (`Not run`). Issue `#635`. Schema remains version 24.
- **P35-C-R7 / CR-191 (2026-11-28) — Replace Edit profile button in Settings with top-right edit icon.**
  Replaced the `Edit profile` `Button` in `app/settings.tsx` with a top-right `edit-2` `IconButton` inside the Profile summary card to edit name and monthly income inline. Updated `SettingsScreen.test.tsx`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O99` (`Not run`). Issue `#632`. Schema remains version 24.
- **P20-AB / CR-190 (2026-11-28) — Replace Transactions missing-link three-dot menu with conditional link icon.**
  Replaced `menuPlacement="leading"` and `menu={[{ label: 'Link missing transactions', ... }]}` on `AppHeader` in `app/(tabs)/transactions.tsx` with a conditional `link` action in `rightActions` opening `/link-missing` only while `unlinkedCount > 0` (hidden otherwise). Updated `TransactionsScreen.test.tsx`, `RouteRenderSmoke.test.tsx`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O98` (`Not run`). Issue `#629`. Schema remains version 24.
- **P35-C-R6 / CR-190 (2026-11-28) — Inline Profile in Settings, remove Data & developer actions title, and move Pending review drafts to Transactions.**
  Removed `Data & developer actions` heading in `app/settings.tsx`, removed `app/profile-form.tsx` and its menu/router entries (`app/_layout.tsx`, `src/lib/routeKinds.ts`, `src/lib/appMenu.ts`, `src/components/useAppMenu.ts`), added inline Profile display & editing above Transaction detection in `app/settings.tsx` preserving existing `data.settings`, and moved `Pending review drafts` from `app/transaction-detection.tsx` to `app/(tabs)/transactions.tsx` (preserving `Review & add`, Save/Dismiss, and confirmed `Discard`). Updated tests, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O97` (`Not run`). Issue `#626`. Schema remains version 24.
- **CR-189 (2026-11-28) — Record owner-reported physical-device Pass for `O86`–`O91`, `O95`, and `O96`.**
  Marked `O86`, `O87`, `O88`, `O89`, `O90`, `O91`, `O95`, and `O96` as **Pass** in `docs/releases/device-test-checklist.md` under `## Next release device checks` (`realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-28`); `O92`, `O93`, and `O94` remain `Not run`. Issue `#623`. Documentation only; schema remains version 24.
- **P26-A-R1 / CR-188 (2026-11-28) — Reorder bottom tabs to Home, Goals, Budget, Transactions.**
  Updated `bottomTabs` in `src/components/ui.tsx` and `<Tabs.Screen>` order in `app/(tabs)/_layout.tsx` to **Home, Goals, Budget, Transactions** on Android and iOS while preserving tab behavior and navigation state. Updated `BottomTabBar.test.tsx`, `TabsLayout.test.tsx`, `docs/memory/rules.md`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O96` (`Not run`). Issue `#620`. Schema remains version 24.
- **P35-C-R5 / CR-188 (2026-11-28) — Hide automatic transaction detection controls and entry points on iOS.**
  Hidden transaction-detection controls and entry points on iOS across `app/settings.tsx`, `app/(tabs)/index.tsx` (explicitly authorized; hash updated in `rules.md`), `app/(tabs)/transactions.tsx`, and `TransactionDetectionRuntime`, and kept `/transaction-detection` on iOS as a graceful Android-only manual-entry fallback (`app/transaction-detection.tsx`), while preserving Android behavior. Updated `SettingsScreen.test.tsx`, `TransactionDetectionEntryPoints.test.tsx`, `TransactionDetectionScreen.test.tsx`, `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O95` (`Not run`). Issue `#617`. Schema remains version 24.
- **P35-C-R4 / CR-187 (2026-11-28) — Improve Android transaction-detection reliability and parser coverage.**
  Fixed backgrounded listener delivery in `plugins/withNotificationListener.js` (`onHostResume`/`onHostPause` in `MODULE_KT` so backgrounded apps enqueue events and post native `Review` notifications), extracted `EXTRA_BIG_TEXT` / `EXTRA_TEXT_LINES` / `EXTRA_MESSAGES` and OEM SMS packages, added `reviewLatest=1` hydration in `app/transaction-form.tsx` and active-drain routing in `ReminderRuntime.tsx`, pre-selected all `DEFAULT_DETECTION_SOURCE_APPS` on opt-in in `app/transaction-detection.tsx` with troubleshooting guidance, and broadened `src/domain/transactionDetection.ts` for combined debit/credit UPI alerts, trailing/colon/verb-prefixed amounts, and real payments mentioning discounts. Updated `PRIVACY.md`, `CHANGELOG.md` (`[Unreleased]`), tests, and added physical-device check `O94` (`Not run`). Issue `#614`. Schema remains version 24.
- **P35-C-R3 / CR-186 (2026-11-28) — Direct draft modal review flow and compliant searchable source-app picker.**
  Updated `ReminderRuntime.tsx`, `app/transaction-form.tsx`, `src/lib/transactionDetectionRuntime.ts`, `src/domain/transactionDetection.ts`, `src/lib/notificationListener.ts`, `plugins/withNotificationListener.js`, `app/transaction-detection.tsx`, and `PRIVACY.md`: foreground detections and background `Review` notification taps now open `/transaction-form` directly over the active screen (queuing additional drafts without stacking modals, preserving Dismiss vs Save vs confirmed Discard, and respecting `LockGate` and cold-start fallback); replaced the source-app list with a searchable picker showing installed verified payment apps (`Trusted` via scoped `<queries>`, no `QUERY_ALL_PACKAGES`) plus observed notification-listener apps (`Unverified`). Added `TransactionDraftReviewFlow.test.tsx`, updated `TransactionDetectionScreen.test.tsx` and `CHANGELOG.md` (`[Unreleased]`), and added physical-device checks `O92` and `O93` (`Not run`). Issue `#611`. Schema remains version 24.
- **P20-AA / CR-185 (2026-11-28) — Add month and year jump selectors to Transactions and Budget.**
  Added reusable `MonthYearPicker` modal (`src/components/MonthYearPicker.tsx`) and integrated month/year jump triggers into `app/(tabs)/transactions.tsx` (`transactions-month-selector`, unbounded historical/future navigation) and `app/(tabs)/budget.tsx` (`budget-month-selector`, respecting Budget's 24-month forward bound and empty-month setup/apply flows) while preserving previous/next-month controls, sorting, and filters. Added `MonthYearJump.test.tsx`, updated `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O91` (`Not run`). Issue `#608`. Schema remains version 24.
- **P25-B-R1 / CR-184 (2026-11-28) — Confirm backup import after file selection.**
  Updated `app/backup.tsx` (`confirmAndImportBackup`) so selecting and validating a plain backup or unlocking/validating an encrypted backup prompts `Import backup` / `Cancel` with a clear data-replacement warning before mutating app data, preserving current data and temporary-file cleanup on Cancel and updating preview button wording to `Import backup`. Added `BackupImportConfirm.test.tsx`, updated `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O90` (`Not run`). Issue `#605`. Schema remains version 24.
- **P35-C-R2 / CR-183 (2026-11-28) — Add Settings screen, move Home menu options, and hide enabled auto-detection entry points.**
  Added dedicated `Settings` screen (`app/settings.tsx`, registered in `app/_layout.tsx` and `src/lib/routeKinds.ts`), replaced Home header's three-dot menu with an accessible `Settings` gear button (`app/(tabs)/index.tsx`), moved all `useAppMenu()` items and the `Automatically detect transactions` control (with live Notification Access vs `POST_NOTIFICATIONS` status and iOS notice) into Settings, and hid Home/Transactions auto-detection entry points while `status === 'enabled'`. Added `SettingsScreen.test.tsx`, updated `TransactionDetectionEntryPoints.test.tsx` and `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O89` (`Not run`). Issue `#602`. Schema remains version 24.
- **CR-182 (2026-11-28) — Align Expo SDK 58 package versions (`cleanup`).**
  Aligned the 8 Expo SDK 58 packages flagged by `npx expo-doctor` and `npx expo install --check`: `expo` (`~58.1.0`), `expo-crypto` (`~58.0.9`), `expo-file-system` (`~58.0.15`), `expo-notifications` (`~58.1.10`), `expo-router` (`~58.0.33`), `expo-sharing` (`~58.0.24`), `expo-splash-screen` (`~58.0.15`), and `jest-expo` (`~58.0.16` in `devDependencies`), preserving `.npmrc` (`legacy-peer-deps=true`). Verified `CI=1 npx expo install --check` exits `0` and `npx expo-doctor --verbose` passes `20/20` (`exit=0`). Tracked in issue `#599`. Schema remains version 24.
- **P35-C-R1 / CR-181 (2026-11-27) — Add Home & Transactions auto-detection entry points.**
  Added shared status helper `src/lib/transactionDetectionStatus.ts` and `"Automatically detect transactions"` setup/status entry points on Home (`app/(tabs)/index.tsx` under explicit task authorization) and Transactions (`app/(tabs)/transactions.tsx`), accurately reflecting `Unavailable on iOS`, `Not set up`, `Notification access needed`, `Notification permission needed`, and `Enabled` (never misreporting revoked access) and routing to `/transaction-detection`. Added `transactionDetectionStatus.test.ts` and `TransactionDetectionEntryPoints.test.tsx`, updated `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O88` (`Not run`). Schema remains version 24.
- **P24-A-R1 / CR-180 (2026-11-27) — Fix payment-reminder permission failure.**
  Fixed `undefined is not a function` (`_this.ensureChannel is not a function`) when enabling payment reminders from `FirstLaunchReminderPrompt` or `app/reminders.tsx` by extracting standalone `ensureRemindersChannel()` in `src/lib/reminderNotifications.ts` so unbound `requestPermission` / `scheduleTest` callbacks create the Android `reminders` channel before requesting `POST_NOTIFICATIONS`. Clarified Android 12 vs 13+ and `POST_NOTIFICATIONS` vs Notification Access separation in `app/reminders.tsx`, added `reminderNotifications.test.ts`, updated `CHANGELOG.md` (`[Unreleased]`), and added physical-device check `O87` (`Not run`). Schema remains version 24.
- **CR-179 (2026-11-27) — GitHub issue inventory audit, durable issue-writing rules, and issue templates.**
  Audited all 276 non-PR GitHub issues (23 open, 253 closed), completed 205 truncated `...` titles and sparse bodies from verified ledger/PR evidence, added activity summaries to 23 open zero-comment issues, and flagged 13 `P1`–`P14` issues as `Unavailable` for historical estimate (owner input if desired). Updated `AGENTS.md`, `docs/memory/rules.md`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/ISSUE_TEMPLATE/feature_request.yml`, and added `.github/ISSUE_TEMPLATE/planned_task.yml` with Fibonacci story-point estimates (`1, 2, 3, 5, 8, 13`) and acceptance criteria. Schema remains version 24.
- **P35-C / CR-178 (2026-11-25) — Opt-in Android notification-based transaction detection.**
  Implemented Android notification-based transaction detection (`#442`) via `plugins/withNotificationListener.js` (`BIND_NOTIFICATION_LISTENER_SERVICE`, zero SMS permissions), `src/domain/transactionDetection.ts` (in-memory credit/debit parser, OTP/promo/hidden rejection, deduplication, 7-day expiry, `incomeCategoriesForTransaction`), `metaStore.ts` (`transactionDetection` state, schema remains v24), `app/transaction-detection.tsx` (prominent disclosure, source-app allowlist, iOS Android-only notice, draft review/dismiss), `app/transaction-form.tsx` (draft prefill + dynamic income/expense/Investment categorization), and `TransactionDetectionRuntime` (foreground review / generic background `Review` notification). Updated `PRIVACY.md` and `CHANGELOG.md` (`[Unreleased]`). Added physical-device check `O86` (`Not run`, requires installable native build). Phase `P35` is now complete (`3/3`). Schema remains version 24.
- **P35-B / CR-177 (2026-11-25) — Transaction auto-detection scope validation and implementation design.**
  Validated P35-A research and finalized P35-C design (`#441`) in `/tmp/wealthwise/reports/p35-b-implementation-design.md`. Confirmed Android-only `NotificationListenerService` (`BIND_NOTIFICATION_LISTENER_SERVICE`) via local Expo module/config plugin, zero SMS permissions, prominent disclosure + affirmative opt-in, user-selected source apps, local-only in-memory parsing with zero raw-text storage, `metaStore` draft queue + deduplication + 7-day expiry (keeping schema v24), dynamic credit/debit/Investment categorization, foreground review sheet, and generic background `Review` notification. Schema remains version 24.
- **P35-A / CR-176 (2026-11-25) — SMS/notification transaction auto-detection research and plan.**
  Completed permission, platform, privacy, and store-policy research for P35-A (`#440`). Recommended Android `NotificationListenerService` (`BIND_NOTIFICATION_LISTENER_SERVICE`) with 100% local-only on-device parsing, zero raw-message persistence, in-app Prominent Disclosure + affirmative consent, Android 13+ Restricted Settings guidance for sideloaded APKs, and reviewable local drafts in `metaStore` (never silently creating or altering financial records); **do not request `READ_SMS`/`RECEIVE_SMS`**. Confirmed iOS is unsupported for automatic SMS/notification capture. Full report stored outside Git at `/tmp/wealthwise/reports/p35-a-transaction-detection-research.md`. Schema remains version 24.
- **P34-A / CR-175 (2026-11-25) — Quick-capture methods research and implementation plan.**
  Completed Expo SDK 58 (`expo@^58.0.26`) / React Native `0.88.1` research for P34-A (`#437`). Compared app shortcuts (`expo-quick-actions`), Android Quick Settings (`TileService` with API 34+ `PendingIntent`), notification actions (`expo-notifications`), foreground shake (`expo-sensors` `Accelerometer`), double-tap back (rejected), and hardware key combinations (rejected: background `AccessibilityService` violates Google Play policy; unsupported on iOS). Recommended P34-B (App Shortcuts + Android QS Tile + opt-in Notification Action routing to `/transaction-form` behind `LockGate`) and P34-C (opt-in foreground-only shake); background gestures remain out of scope. Full report stored outside Git at `/tmp/wealthwise/reports/p34-a-quick-capture-research.md`. Schema remains version 24.
- **P28-F-R8 / CR-174 (2026-11-25) — Prepare and publish WealthWise v1.4.0 minor release.**
  Bumped `app.json`, `package.json`, and `package-lock.json` to `1.4.0` after owner approval of `docs/releases/drafts/v1.4.0.md`. Moved finalized note to `docs/releases/published/v1.4.0.md` with 13 owner-supplied screenshots under `docs/releases/screenshots/v1.4.0/`, updated `CHANGELOG.md`, `README.md`, `docs/releases/published/v1.3.0.md` Download block, `docs/releases/device-test-checklist.md` (`O77`–`O85` moved to `## v1.4.0 device checks`), `.npmrc` (`legacy-peer-deps=true`), and `releaseDownloadDocs.test.ts` / `progressLedger.test.ts`. Merged `release/v1.4.0` to `main` via PR `#579` (`40cc7a2`), built EAS `android-apk` (`21c0f156-39ff-4087-a4e2-df0519121650`, `versionCode` `6`, `106,032,738` bytes), renamed `v1.3.0` asset to `WealthWise-android-v1.3.0.apk`, published GitHub Release `v1.4.0` as Latest, verified all APK and 13 screenshot URLs (`HTTP 200`), and back-merged `main` into `develop`. Issue `#574`. Schema remains version 24.
- **P40-B / CR-173 (2026-11-25) — Archive completed-phase narrative from `docs/PROGRESS.md`.**
  Moved completed-phase narrative from `docs/PROGRESS.md` (sections 4, 5, 6, 7, 10, and 11) into 6 linked archive files under `docs/memory/archive/` indexed by `docs/memory/archive/README.md`. Reduced `docs/PROGRESS.md` from `13,495` lines (`1,443,604` bytes, ~359,592 tokens) to `~2,035` lines (`~365 KB`, ~91k tokens) while keeping the active dashboard, standing rules, open items, current roadmap, recent CR/verification records, branch index, and independent entities in `docs/PROGRESS.md`. Updated `progressLedger.test.ts` to load and validate both `docs/PROGRESS.md` and `docs/memory/archive/*` without weakening any assertion. Issue `#462`. Schema remains version 24.
- **P40-A / CR-172 (2026-11-25) — Measure documentation size, parsing-test coverage, and per-prompt read cost.**
  Measured `AGENTS.md` (319 lines, 21,941 bytes, ~5,477 tokens), `docs/PROGRESS.md` (13,495 lines, 1,443,604 bytes, ~359,592 tokens), and all 9 `docs/memory/*` files (3,545 lines, 286,061 bytes, ~71,388 tokens; total 17,359 lines, 1,751,606 bytes, ~436,456 tokens using `chars / 4`). Four narrative sections (`## 10`, `## 6`, `## 4`, `## 11`) account for 78.8% (~284.5k tokens) of `docs/PROGRESS.md`. Five doc-parsing Jest suites cover 96 `it()` blocks / 1,312 `expect()` assertions (`progressLedger`, `memoryDocs`, `branchingDocs` run in 3.096 s). Full report saved outside Git at `/tmp/wealthwise/reports/p40-a-doc-size-audit.md`. Issue `#461`. Schema remains version 24.
- **CR-171 (2026-11-25) — Complete `CHANGELOG.md` for all published releases and add mandatory update rule.**
  Completed `CHANGELOG.md` with verified entries for all five published releases (`v1.0.0` through `v1.3.0`, fixing `v1.1.0` date/content and adding `v1.1.1`, `v1.2.0`, and `v1.3.0`) plus `[Unreleased]`. Wired the mandatory `CHANGELOG.md` update rule into `AGENTS.md`, `docs/releases/README.md`, `docs/releases/TEMPLATE.md`, and `docs/releases/RELEASE_PROMPT.md`. Verified `app/about.tsx` and `AboutScreen.test.tsx` (`https://github.com/sahilsheikh-dev/WealthWise/blob/main/CHANGELOG.md`), and added regression assertions in `progressLedger.test.ts`. Issue `#566`. Documentation only; schema remains version 24.
- **CR-170 (2026-11-25) — Record owner-reported physical-device check O85 as Pass.**
  Recorded owner-reported physical-device verification **Pass** for check `O85` (Expo SDK 58 / React Native 0.88.1 runtime, bottom tab navigation (`navigateToTab`), forms, SQLite persistence, local notifications, biometrics, and backup export/import on physical Android device) in `docs/releases/device-test-checklist.md` under `## Next release device checks`. Confirmed metadata: `realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-25`. All `## Next release device checks` entries are now Pass. Issue `#565`. Documentation only; schema remains version 24.
- **P39-E-R1 / CR-169 (2026-11-25) — Upgrade to Expo SDK 58 and resolve `DEC-P39-DEPS-01`.**
  Upgraded WealthWise from Expo SDK 57 to Expo SDK 58 (`expo@^58.0.26`, `react-native@0.88.1`, `react@19.3.0`, `expo-router@~58.0.32`, and 31 aligned SDK 58 packages plus `@react-native/jest-preset` and `react-test-renderer@19.3.0`). Verified `npm ls decode-uri-component` is empty and `npm audit` reports 0 critical/0 high advisories (27 moderate dev/CLI advisories remain), resolving `DEC-P39-DEPS-01`. Updated `app/(tabs)/_layout.tsx` (`navigateToTab`), `ef-allocation-form.tsx`, `onboarding.tsx`, `profile-form.tsx`, `jest.config.js`, `app.json`, and `TabsLayout.test.tsx`. Added physical-device check `O85` (`Not run`) in `docs/releases/device-test-checklist.md`. Issue `#562`. Schema remains version 24.
- **CR-168 (2026-11-25) — Record physical-device checks O83 and O84 as Pass.**
  Recorded owner-reported physical-device validation Pass for checks `O83` (modal presentation & deep-link fallback) and `O84` (Demo Mode & SDK 57 patch verification) in `docs/releases/device-test-checklist.md` under `## Next release device checks` (`App version: TBD`). Confirmed metadata: `realme Narzo 60 Pro 5g`, `15 Vanilla Ice Cream`, `sahilsheikh-dev`, `2026-11-25`. Issue `#559`. Zero Next release device checks remain `Not run` for `P39-H-R1`.
- **CR-167 (2026-11-25) — Refresh remote snapshot, update snapshot/issue-tracking rules, and backfill missing Model A GitHub issues.**
  Refreshed the pending remote snapshot at `2026-11-25T12:28:13+05:30` via `scripts/export-remote-snapshot.sh` (`develop=f3da010`). Updated `AGENTS.md`, `docs/memory/rules.md`, `docs/memory/README.md`, and `docs/memory/working-style.md` so remote snapshots are refreshed whenever remote state changes or at task start if stale, and any approved work lacking a GitHub issue gets an issue created/linked immediately and closed (`status:done`) with verified commits, PRs, merge SHAs, and gate evidence. Created and closed missing Model A issues `#548`–`#555` (`CR-159`–`CR-165`, `P39-H-R1`/`CR-166`) and opened `#556` (`CR-167`). Pure documentation/process scope; schema remains version 24.
- **P39-H-R1 / CR-166 (2026-11-25) — P39 audit remediations and Expo SDK 57 patch alignment.**
  Implemented the requested P39 audit remediations on `phase/39-release-audit-and-hardening`:
  1. *SQLite fallback warning (`P39-D`):* Wired `onSQLiteFailure` in `stateStorage.native.ts` to `sqliteFallback.ts` and `StorageErrorBanner.tsx` (`storageWarning` + `dismissStorageWarning`) so SQLite-to-AsyncStorage fallback displays a clear non-intrusive warning confirming data is preserved while keeping `console.warn` logging intact.
  2. *Explicit modal routes (`P39-A`):* Registered `ef-allocation-form`, `holding-valuation-form`, `liability-closure-form`, `liability-closure-note-form`, and `recurring-plan-stop-form` in `app/_layout.tsx` with `presentation: 'modal'`.
  3. *Deep-link parameter handling (`P39-A`):* Added `src/lib/routeParams.ts` (`singleParam`, `closeRouteSafely`) across form/reminder/due routes so missing/invalid `wealthwise://` params fail gracefully and exit cleanly even when `router.canGoBack()` is false.
  4. *Production stress-data tree-shaking (`P39-B`):* Replaced static `createStressData` import in `createAppStore.ts` with a `__DEV__`-guarded `require('../domain/stressData')`, keeping `demoData.ts` / Demo Mode intact and eliminating stress generators from production Hermes bundles.
  5. *Expo SDK 57 patch alignment (`P39-E`):* Updated the 8 SDK 57 packages (`expo`, `expo-router`, `expo-sqlite`, `expo-build-properties`, `expo-constants`, `expo-notifications`, `expo-sharing`, `expo-splash-screen`) to SDK 57 patch versions; `DEC-P39-DEPS-01` remains accepted until the next SDK major upgrade.
  Added `P39AuditRemediations.test.tsx` and physical-device checks `O83` and `O84` (`Not run`) in `docs/releases/device-test-checklist.md`. Schema remains version 24.
- **CR-165 (2026-11-25) — Organize `/tmp/wealthwise/` artifacts and track `scripts/export-remote-snapshot.sh`.**
  Organized WealthWise-specific temporary artifacts under `/tmp/wealthwise/` (`remote-snapshot/`: 177 files, `reports/`: 59 files, `logs/`: 74 files, `build-artifacts/`: 2 files; 312 total moved, 0 conflicts, unrelated `/tmp` entries preserved unmoved).
  Relocated `~/export-remote-snapshot.sh` to [scripts/export-remote-snapshot.sh](../../scripts/export-remote-snapshot.sh) (verified WealthWise-only, zero credentials/tokens, uses owner-authenticated `gh`), updated its output path to `/tmp/wealthwise/remote-snapshot/`, and updated `AGENTS.md`, `docs/memory/README.md`, `docs/memory/rules.md`, and `branchingDocs.test.ts`. Historical ledger paths remain intact with current-path note recorded under CR-165. Pure documentation/tooling scope; schema remains version 24.
- **CR-164 (2026-11-25) — Resolve `DEC-P39-DEPS-01` by owner approval.**
  Recorded owner approval resolving `DEC-P39-DEPS-01`: accept the `decode-uri-component@0.2.2` ReDoS risk (`GHSA-vcc3-ghjq-m6fr` Moderate, `GHSA-qr28-fpjm-wq7f` High via `expo-router@57.0.31` → `query-string@7.1.3`) until the next planned Expo SDK upgrade.
  - *Constraint & mitigation:* Upstream fix requires SemVer-major `expo-router@58.0.32` (Expo SDK 58), incompatible with Expo SDK 57 (`expo@57.0.33`); mitigated by 100% offline-first runtime (`offlineRuntime.test.ts`). The vulnerability is not fixed.
  - *Follow-up:* Re-evaluate during the next planned Expo SDK upgrade. No dependencies upgraded; schema remains version 24.
- **CR-163 (2026-11-25) — Historical PR label reconciliation and DEC-P39-DEPS-01 review.**
  Completed fresh remote snapshot export (`2026-11-25T10:01:47+05:30`, terminal capture `/tmp/wealthwise-remote-snapshot/owner-terminal-2026-11-25.log`), historical PR label reconciliation, and `DEC-P39-DEPS-01` verification:
  1. *PR label reconciliation:* Audited all 277 PRs (276 `MERGED`, 1 `CLOSED` [#39]). Applied missing taxonomy labels to 276 PRs (`ok=276, fail=0`, 0 new labels created; corrected 21 `phase:p28` draft entries to `lifecycle:qa-and-release`); PR #39 already complete (`phase:p01`, `type:chore`, `status:superseded`, `wontfix`). Post-update check verified 277/277 PRs labeled (0 unlabeled). Mapping and results saved in `/tmp/wealthwise-pr-label-reconciliation.json` and `/tmp/wealthwise-pr-label-apply-results.json`.
  2. *DEC-P39-DEPS-01 review:* Verified `decode-uri-component@0.2.2` (`GHSA-vcc3-ghjq-m6fr`, `GHSA-qr28-fpjm-wq7f`) is transitive via `expo-router@57.0.31` → `query-string@7.1.3`; `npm audit` fix requires SemVer-major `expo-router@58.0.32` (Expo SDK 58), incompatible with Expo SDK 57 (`expo@57.0.33`). Decision remains **Open (Pending owner confirmation)**; no dependencies upgraded.
  3. *Future tracking rules:* Verified `AGENTS.md`, `rules.md`, and `working-style.md` already require PR/issue labels and commit/PR/merge links with zero gaps.
  Pure documentation and repository-process scope; schema remains version 24.
- **CR-162 (2026-11-24) — Record physical-device checks O81 and O82 as Pass.**
  Recorded owner-reported physical-device validation for checks O81 and O82 as Pass in `docs/releases/device-test-checklist.md`:
  1. *O81:* Dynamic asset valuation inputs and calculations (P29-U-R1) tested and validated Pass on physical device.
  2. *O82:* Consistent filter panels and absence of filter icon dot indicator (P20-L-R1) tested and validated Pass on physical device.
  Metadata confirmed by owner: realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, tester sahilsheikh-dev, 2026-11-24.
  All device checks in the Next release section are now Pass; zero device checks pending. Pure documentation lifecycle; schema remains version 24.
- **CR-161 (2026-11-24) — PR #39 reconciliation, PR/issue label policy, and future tracking.**
  Reconciled PR #39, PR/issue label policies, release records, and future tracking:
  1. *PR #39 verified disposition:* Truthfully verified PR #39 (`DO_NOT_MERGE-...`) as Closed Unmerged; applied labels `phase:p01`, `type:chore`, `status:superseded`, `wontfix` and updated body with verified facts; commit `b779c21` was brought into repository ancestry in P28-E-R3 and released in `v1.1.1`.
  2. *Audit of 273 PRs & 261 Issues:* Audited all 273 PRs (272 merged, 1 closed unmerged [#39], 0 open); proposed taxonomy mapping generated in `/tmp/wealthwise-pr-issue-audit-report.md` and `/tmp/wealthwise-pr-label-audit.json`.
  3. *Policy & test enforcement:* Established mandatory PR and issue labeling in `AGENTS.md`, `rules.md`, `working-style.md`, and test-enforced in `progressLedger.test.ts`.
  Pure documentation and repository-process scope; schema remains version 24.
- **CR-160 (2026-11-24) — GitHub issue reconciliation and test-enforced tracking.**
  Reconciled complete GitHub issue history backfill and established test-enforced ongoing tracking:
  1. *Semantic standard labels:* Added standard GitHub labels (`enhancement`, `bug`, `documentation`) across all 261 issues (#270–#531) based on item type and lifecycle.
  2. *Open roadmap issues:* Enriched all 29 open planned issues (Phases P7, P33–P38, P40, P44) with detailed task scope, dependencies, and explicit status (Planned/Open) under milestone `Planned`.
  3. *Retrospective closures:* Preserved all 232 closed issues, historical ledger dates, PR references, and merge commits without backdating server timestamps.
  4. *Zero duplicate issues:* Reused exact verified issues #270–#531.
  5. *Test enforcement:* Formalized rule in `AGENTS.md`, `rules.md`, `working-style.md`, and enforced via `progressLedger.test.ts`.
  Pure documentation and repository-process scope; schema remains version 24.
- **CR-159 (2026-11-24) — GitHub issue history backfill and ongoing issue tracking.**
  Executed complete GitHub issue history backfill and ongoing issue-tracking setup approved under P43-E / CR-150:
  1. *Metadata setup:* Created 7 release milestones (`v1.0.0`, `v1.1.0`, `v1.1.1`, `v1.2.0`, `v1.3.0`, `v1.3.1`, `Planned`) and 54 labels across types, statuses, lifecycles, and phases (`phase:p01`–`phase:p44`).
  2. *Issue backfill (Model A):* Generated 261 discrete GitHub issues mapping 1:1 to 210 active subtasks and 51 standalone lifecycle Change Requests.
  3. *Retrospective closures:* 232 completed issues closed with standardized retrospective summaries capturing original dates, delivered state, PRs, and merge SHAs; server timestamps preserved.
  4. *Open roadmap issues:* 29 planned roadmap items created open in `status:planned` under milestone `Planned` (Phases P7, P33–P38, P40, P44).
  5. *Ongoing issue-tracking policy:* Documented in `AGENTS.md`, `rules.md`, `working-style.md`, and `README.md`.
  Pure documentation and repository-process scope; schema remains version 24.
- **P20-L-R1 / CR-158 (2026-11-24) — Consistent filter panels and header dot removal.**
  Implemented consistent filter panels across all screens that display a header filter icon:
  1. *Goals screen (`app/(tabs)/goals.tsx`):* Added filtering controls alongside existing `SortChip` supporting status (`All`, `In progress`, `Achieved`) and dynamic target year chips; automatic expansion of achieved goals when `Achieved` is selected; `EmptyState` displayed when no goals match the filter.
  2. *Audited all 5 screens with filter icon:* Goals, Assets, Liabilities, Transactions, and Budget; confirmed sorting preferences and filter selections operate independently.
  3. *Header filter dot indicator removal:* Removed `showIndicator: filterActive` across all 5 screens; the filter icon never displays a dot indicator initially or after changing sorting or filtering.
  4. *Regression tests:* Added `ConsistentFilterPanels.test.tsx` (10/10 passing); updated `RouteRenderSmoke.test.tsx` and `BudgetCategoryFilter.test.tsx` assertions to expect dot indicator absence.
  5. *Device verification check:* Check `O82` added in `Not run` status under `## Next release device checks` in `docs/releases/device-test-checklist.md` (metadata: realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, tester sahilsheikh-dev, 2026-11-24).
  Schema remains version 24.
- **P39-H / CR-157 (2026-11-24) — Release audit remediation plan.**
  Synthesized findings from P39-A through P39-G into 3 prioritized remediation batches:
  1. *Batch 1 (Containment & Storage Fallback):* Route `onSQLiteFailure` to `StorageErrorBanner` when SQLite degrades to AsyncStorage; rollback: revert handler.
  2. *Batch 2 (Bundle Treeshaking & Routes):* Treeshake demo/stress fixtures out of Hermes bytecode in `createAppStore.ts` via dynamic import; register 5 missing modal forms in `_layout.tsx`.
  3. *Batch 3 (Dependencies):* Monitor upstream Expo SDK for `decode-uri-component` patch under `DEC-P39-DEPS-01`.
  4. *Detailed report:* `/tmp/wealthwise-p39-h-remediation-plan.md`.
  Pure planning scope; schema remains version 24. Phase P39 is 100% complete (8/8 subtasks Done).
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-G / CR-156 (2026-11-24) — Clean-install and first-launch walkthrough.**
  Completed architectural walkthrough and failure mode analysis for fresh installations:
  1. *Boot & Onboarding:* Verified splash screen hold until font and store hydration, clean hardware back exit on onboarding screen, and atomic transition to tab stack.
  2. *First-launch reminders prompt:* Verified non-modal bottom sheet on first Home tab visit; denial gracefully records `meta.remindersPromptHandled` with no subsequent nagging.
  3. *First transaction & App lock:* Verified form validation, single-write store mutation, and biometrics/passcode lock flow.
  4. *Feed P37:* Findings cataloged to structure Phase P37 tutorial screens.
  5. *Detailed report:* `/tmp/wealthwise-p39-g-clean-install-walkthrough.md`.
  Pure audit/documentation scope; schema remains version 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-F / CR-155 (2026-11-24) — Debt, TODO/FIXME markers, and skipped test audit.**
  Completed test debt and marker audit across the codebase:
  1. *TODO/FIXME markers:* Zero `TODO`, `FIXME`, `HACK`, or `XXX` comments across all source code and tests.
  2. *Single skipped test:* Investigated `stressBenchmark` in `src/domain/__tests__/stressData.test.ts#L93`; confirmed intentional architectural exception (runs intensive 50y/100y/126y benchmark taking ~180s; opt-in via `WEALTHWISE_STRESS_BENCHMARK=1`).
  3. *Assertion integrity:* Verified zero weakened assertions.
  4. *Detailed report:* `/tmp/wealthwise-p39-f-test-debt-audit.md`.
  Pure audit/documentation scope; schema remains version 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-E / CR-154 (2026-11-24) — Dependency risk triage and CVE review.**
  Completed audit of 1,124 packages using `npm audit`:
  1. *Triaged 11 advisories:* 0 critical, 3 high, 8 moderate.
  2. *Production reachability:* `decode-uri-component` (<= 0.5.0) via `query-string` in `expo-router` has ReDoS advisories (`GHSA-qr28-fpjm-wq7f`, `GHSA-vcc3-ghjq-m6fr`); mitigated by offline-first architecture with no remote URLs; tracked under owner decision `DEC-P39-DEPS-01`.
  3. *Developer tooling:* `minimatch`, `tar`, `micromatch`, and `braces` vulnerabilities confined to build-time tooling.
  4. *Hygiene:* Zero `npm audit fix --force` or unvetted install scripts permitted.
  5. *Detailed report:* `/tmp/wealthwise-p39-e-dependency-risk-audit.md`.
  Pure audit/documentation scope; schema remains version 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-D / CR-153 (2026-11-24) — Silent failures and recovery-state audit.**
  Completed deep audit of silent failure modes and recovery states across storage, backup import/export, notifications, and SQLite fallback:
  1. *Storage & SQLite fallback:* Identified P2 finding in `src/data/stateStorage.native.ts` where `onSQLiteFailure` is undefined, causing automatic fallback to AsyncStorage to log a `console.warn` without a user-facing degradation banner in `StorageErrorBanner`.
  2. *Backup import/export recovery:* Confirmed robust handling of corrupted JSON, tampered AES-256-GCM ciphertext, incorrect passphrases, and 25MB/35MB size boundaries; `undoImport` single-tap recovery verified.
  3. *Notification scheduling:* Scheduling failures are logged gracefully without interrupting financial transactions or corrupting reminder state.
  4. *Detailed report:* `/tmp/wealthwise-p39-d-recovery-audit.md`.
  Pure audit/documentation scope; schema remains version 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-B / CR-152 (2026-11-24) — Security, network boundary, and debug residue audit.**
  Verified secrets, network behavior, debug residue, EAS config, bundle reachability, and source maps:
  1. *Secrets & config:* Zero secrets or private keys tracked; no `.env` files present; EAS config verified clean.
  2. *Offline runtime boundary:* Verified zero network calls; extended `offlineRuntime.test.ts` to assert prohibition of `EventSource` and `sendBeacon` alongside `fetch`, `XMLHttpRequest`, and `WebSocket`.
  3. *Debug residue & bundle reachability:* Zero `debugger` statements; exactly 3 intentional/DEV-guarded console calls; dev menu unreachable in production builds (`__DEV__ === false`); identified P2 finding that statically imported demo/stress fixtures are compiled into Hermes bytecode bundle.
  4. *Source maps:* Zero `.map` files exported in production distribution.
  5. *Detailed report:* `/tmp/wealthwise-p39-b-security-debug-audit.md`.
  Pure audit/documentation scope with boundary regression test; schema remains version 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-A / CR-151 (2026-11-24) — Master read-only codebase audit.**
  Completed master read-only audit across 12 focus areas: dead code, secrets/config, app lock, notification response routes, deep links, silent failures, performance, dependencies, debug residue, TODO debt, permissions, and first launch.
  1. *Zero P0/P1 blockers:* No active vulnerabilities, data loss risks, or hard crash bugs detected.
  2. *Identified P2 hardening findings:* Statically imported demo/stress fixtures present in production Hermes bundle; silent SQLite fallback to legacy AsyncStorage without UI indication; deep links into internal modal forms.
  3. *Clean postures:* Zero secrets tracked; zero TODO/FIXME markers; zero `debugger` statements; 3 intentional/DEV-guarded console calls; clean onboarding and notification response routes.
  4. *Detailed report:* `/tmp/wealthwise-p39-a-master-audit.md`.
  Pure audit/documentation scope; schema remains version 24; no runtime behavior changed.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P43-E / CR-150 (2026-11-24) — GitHub issue inventory and execution planning.**
  Completed comprehensive inventory of ledger work and concrete execution plan for GitHub issues as a pure documentation and repository-process deliverable (zero GitHub issues created, edited, commented on, or closed):
  1. *Ledger inventory & deduplication:* Audited 209 active dashboard subtasks (173 Done, 36 Planned; P27, P28, P32 reserved slots excluded) and 145 Change Requests (CR-1–CR-150; 94 mapped to subtasks, 51 standalone lifecycle). Evaluated mapping models and recommended Model A (Atomic Ledger Mapping) yielding 260 discrete issues (209 subtasks + 51 standalone lifecycle CRs; 224 retrospective closed, 36 open planned).
  2. *Metadata & labeling schema:* Defined structured label taxonomy: `phase/*`, `type/*` (`feature`, `fix`, `docs`, `chore`, `debt`, `test`), `status/*` (`planned`, `in-progress`, `completed`), and release milestones (`v1.0.0`–`v1.3.0`, `Future`). Issue bodies strictly reference verified commits, PRs, merge SHAs, and original dates; GitHub creation timestamps are preserved without backdating attempts.
  3. *Rate limits & execution schedule:* Designed 7 sequential batches of 35–40 issues with 2–3s delays (~4.5 min per batch, ~32 min total run) to safely remain well within GitHub API limits (5,000 req/hr) and prevent secondary abuse triggers.
  4. *Report artifact:* Persisted detailed findings and execution specifications in `/tmp/wealthwise-p43-e-issue-inventory-plan.md`.
  Pure documentation and repository-process scope; schema remains version 24; no runtime behavior changed.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P31 / CR-149 (2026-11-24) — Community and project health deliverables (P31-A, P31-B, P31-C, P31-D).**
  Delivered all four planned repository documents for project health, community, accessibility, and privacy:
  1. *P31-A (Community guidelines):* Added `CODE_OF_CONDUCT.md` at repository root establishing standards for respectful collaboration, privacy protection, and private reporting procedures to maintainers.
  2. *P31-B (Issue forms):* Upgraded `.github/ISSUE_TEMPLATE/` to YAML issue forms: `bug_report.yml`, `feature_request.yml`, `question.yml`, and `config.yml`. Explicit warnings against submitting financial data; required privacy confirmation checkboxes; legacy `.md` templates removed; blank issues disabled.
  3. *P31-C (Accessibility documentation):* Added `docs/accessibility/accessibility-statement.md` declaring WCAG 2.1 AA targets, 44x44 pt touch targets, dynamic font scaling (1.0x, 1.3x, 2.0x), high contrast, and TalkBack/VoiceOver semantics. Added `docs/accessibility/audit-checklist.md` with practical verification criteria.
  4. *P31-D (Privacy statement):* Added `PRIVACY.md` at root derived strictly from verified P39-C audit facts: 100% offline-first, local SQLite/AsyncStorage storage in private app sandbox, zero network requests, zero telemetry, local notifications only, biometric authentication via OS Secure Enclave with passcode fallback, scoped SAF file access, AES-256-GCM backup encryption, `allowBackup: false`, and clear disclosure that local storage is unencrypted at rest at the app layer.
  Pure documentation scope; schema version remains 24.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P39-C / CR-148 (2026-11-24) — Report-first permissions and privacy trace.**
  Completed permissions and privacy trace across declarations, runtime requests, and usage:
  1. *Network & Analytics:* 100% offline; zero network calls (`fetch`, `XMLHttpRequest`, `WebSocket`) verified by `src/lib/__tests__/offlineRuntime.test.ts`; zero telemetry or analytics SDKs.
  2. *Android allowBackup:* Explicitly configured `allowBackup: false` in `app.json`, disabling automatic cloud upload of financial records to Google Drive.
  3. *Notifications:* Local scheduling only under channel `'reminders'`; no remote push tokens or remote servers.
  4. *Biometrics:* Used for optional app lock; evaluated locally in OS Secure Enclave / Keystore; no biometric data captured or stored; passcode fallback available.
  5. *Storage & File Intents:* Scoped SAF file picker (`expo-document-picker`) and system share sheet (`expo-sharing`); no broad external storage permissions requested at runtime.
  6. *Data at Rest & Backup Encryption:* SQLite database (`wealthwise-state.db`) and AsyncStorage stored unencrypted at rest within OS app sandbox; exported backups support strong AES-256-GCM + PBKDF2 encryption.
  7. *Unverifiable items:* Marked root/jailbreak kernel bypass and custom vendor OEM intent quirks as unverifiable at application level.
  Detailed audit report written to `/tmp/wealthwise-p39-c-permissions-privacy-trace.md`; findings directly feed P31-D privacy statement.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P29-U-R1 / CR-147 (2026-11-23) — Dynamic asset valuation inputs and calculations, and owner-reported O80 Pass.**
  Implemented dynamic asset valuation inputs and calculations depending on the selected valuation type
  across both recurring and one-time assets in `app/investment-form.tsx` and `app/holding-valuation-form.tsx`:
  1. *Recurring asset form (`app/investment-form.tsx` -> `PlanFields`):* Placed `<FormSection title="Valuation">`
     immediately below `<FormSection title="Basics">` (which contains `Name`, `Holding type`, and optional `Custom type name`),
     ahead of `Contribution` and `Dates`. Inside `Valuation`, dynamically renders fields for `manual` (opening, actual value,
     date, worked example modal), `accrual` (opening, annual rate, compounding, maturity date), `unitsPrice` (purchase amount,
     unit price, units purchased, 2-way auto-calculation, live total value), and `balance` (opening balance, dynamic calculated
     current balance display). Moved `Frequency` to `Contribution`; omitted `Annual return` when `accrual` is selected.
  2. *One-time asset form (`app/investment-form.tsx` -> `ManualFields`):* Renders type-dependent inputs for manual, accrual,
     unitsPrice, and balance with 2-way unit calculation.
  3. *Holding valuation update route (`app/holding-valuation-form.tsx`):* Displays type-specific screen title, input label,
     live calculated total value for unit-based holdings, and calls appropriate store action (`updateHoldingPrice` vs `updateHoldingValue`).
  4. *Domain purity & schema v24:* Injected date handling in `src/domain/schemas.ts`; schema remains version 24 (additive `unitCount?: number` optional field).
  Recorded owner-reported physical-device validation for check O80 as Pass on realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream (sahilsheikh-dev, 2026-11-23).
  Added physical-device check O81 under Next release device checks in `Not run` status.
  Verified with regression tests in `src/components/__tests__/InvestmentFormRecurringValuation.test.tsx`,
  `src/domain/__tests__/valuation.test.ts`, `src/domain/__tests__/schemas.test.ts`,
  `src/components/__tests__/HoldingValuationDynamic.test.tsx`, and `src/components/__tests__/RouteRenderSmoke.test.tsx`.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P17-C-R1 / CR-146 (2026-11-23) — Persistent sorting preferences across screens and sections.**
  Implemented persistent sorting preferences across every WealthWise screen and section that offers
  sorting (Transactions, Assets, Liabilities, Budget, Goals, Investment Entries, Link Missing).
  In `src/data/metaStore.ts`, added in-memory `cachedMeta` and `writeQueue` serialization to `createMetaStore`
  to guarantee atomic writes during rapid or concurrent sort updates and eliminate mount delays.
  In `src/data/useSort.ts`, initialized `stored` synchronously from `metaStore.getCachedMeta()` and subscribed
  to `metaStore.subscribe` so that sort preference updates propagate immediately across mounted components in real time.
  Preserved complete separation between sort preferences and filter selections (changing or restoring sort does not affect filters).
  Recorded owner-reported physical-device validation for checks O78 and O79 as Pass on realme Narzo 60 Pro 5g
  running Android 15 Vanilla Ice Cream (sahilsheikh-dev, 2026-11-23). Added physical-device check O80 under Next release
  device checks in `Not run` status. Verified with regression tests in `src/data/__tests__/useSort.test.tsx` (6 tests passing).
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P20-Z-R1 / CR-145 (2026-11-23) — Remove dot on Budget filter icon on default view and preserve owner margins.**
  Refined Budget filter icon indicator in `app/(tabs)/budget.tsx` to set `filterActive = selectedCategory !== 'All'`,
  removing sort comparison conditions. When viewing Budget on default ('All'), the filter icon renders clean
  without a dot indicator, matching the appearance of Assets, Liabilities, and Transactions. The indicator
  dot is activated only when a specific category is filtered. Preserved owner margin edits removing
  `marginHorizontal: 20` from `styles.filterPanel`. Added physical-device check O79 in `Not run` status.
  Verified with regression tests in `src/components/__tests__/BudgetCategoryFilter.test.tsx`.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **P20-Z / CR-144 (2026-11-23) — Implement dynamic Budget category filter.**
  Implemented dynamic Budget category filter alongside existing Budget sorting option in
  `app/(tabs)/budget.tsx`. Adds `categoryOptions` memo calculating base categories (`All`, `Income`,
  `Expenses`, `Needs`, `Wants`, `Debt`, `Assets`, `Liabilities`) and active custom section names,
  renders `<Chip>` components inside `<ChipRow>` in `budget-filter-panel` alongside `<SortChip>`,
  maintains `categoryOverride` state with `routeCategory` fallback, filters `sortedSections` into
  `displayedSections` with `<EmptyState>` when no sections match, and sets `filterActive` indicator
  when category is filtered. Added physical-device check O78 under Next release device checks in
  `Not run` status. Verified with regression tests in `src/components/__tests__/BudgetCategoryFilter.test.tsx`.
  Gates 1–3, 5, 6 exit 0; Gate 4 exit 1 on upstream expo-sqlite ~57.0.6 patch mismatch (20/21 checks passed).
- **CR-143 / Documentation (2026-11-23) — Plan Budget category filter (P20-Z) and Dynamic asset valuation (P29-U-R1).**
  Recorded two feature requests as Planned work only across repository ledgers, memory, and roadmap:
  P20-Z (Budget category filter, Rule 4 under Phase P20) and P29-U-R1 (Dynamic asset valuation, Rule 2 under Phase P29).
  Documented placement rationale, branch targets (`phase/20-budget` and `phase/29-income-recurrence`), and explicit
  open product questions without inventing decisions. All six repository gates pass with exit 0.
- **CR-142 / Documentation (2026-11-23) — Reconcile planned and unimplemented roadmap items.**
  Corrected historical open-items and plan notes to resolve stale references: confirmed
  that P21-F (Emergency Fund target editing) and P43-B (non-release tag cleanup) are Done
  and released, and documented the authoritative 12 active planned roadmap areas (P7, P31,
  P33, P34, P35, P36, P37, P38, P39, P40, P43-E, P44). All six repository gates pass with exit 0.
- **CR-141 / Documentation (2026-11-23) — Reconcile documentation to reflect completed v1.3.0 publication.**
  Reconciled release documentation across release-history.md, docs/releases/README.md,
  docs/PROGRESS.md, status.md, and open-items.md to accurately record completed v1.3.0 publication,
  merge to main via PR #216 (341dbcb), tag v1.3.0 (51523b8), and post-publication sync to develop
  via PR #217 (97c6d02). All six repository gates pass with exit 0.
- **CR-140 / Documentation (2026-11-23) — Owner-reported physical-device validation Pass for check O77.**
  Recorded owner physical-device verification for check O77 (verifying budget item and
  section rename on physical device preserves transaction name/note while updating category item)
  as Pass in docs/releases/device-test-checklist.md under Next release device checks.
  Confirmed metadata with owner (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream,
  tester sahilsheikh-dev, 2026-11-23). All six repository gates pass with exit 0.
- **P20-Y-R5 / CR-139 (2026-11-23) — Preserve transaction name/note on budget category item rename.**
  Fixed budget category item rename behavior to strictly preserve the transaction name/note
  as previously set when a budget item is renamed, updating only the transaction budget category
  item. In TransactionsScreen (`app/(tabs)/transactions.tsx`), removed the dynamic
  `linkedBudgetItem?.name` fallback from `itemTitle` so that the transaction's displayed title
  strictly preserves its note or original category name without changing to the new budget item
  name. In `editItem`, `renameSection`, `editBudgetIncome`, and `reconcileBudgetItemTransactions`,
  set `note: tx.note ? tx.note : oldName` when updating `tx.category`, permanently preserving the
  original transaction name/note across both domain storage and UI display layers. Verified with
  regression tests in `src/domain/__tests__/budgetItemRenameTransactions.test.ts` and
  `src/components/__tests__/TransactionsScreen.test.tsx`. All six repository gates pass with
  exit 0. Check O77 marked Pass (owner-reported 2026-11-23).
- **P20-Y-R4 / CR-138 (2026-11-23) — Preserve transaction note across all budget item renames.**
  Fixed budget item rename behavior to strictly preserve transaction notes across all
  item types (holding-linked investments, expenses, sections, and incomes) even when
  the note is identical to the old budget item or section name. Removed matchedTxIds
  transaction note mutation from editItem in src/domain/budget.ts; added historical
  budget item lookup fallback to budgetItemForTransaction in src/domain/budgetCategories.ts
  to cleanly resolve sibling holding items. Verified note preservation across all forms
  and lists. All six repository gates pass with exit 0. Check O77 remains Not run.
- **CR-137 / Documentation (2026-11-23) — Prohibit premature app version assignment until release draft.**
  Established standing rule across all repository policy documents prohibiting adding,
  bumping, or assigning a specific application version number in the device checklist,
  metadata tables, package manifests, or anywhere in the repository until the owner
  explicitly decides to prepare a release candidate draft. Updated Next release device
  checks in docs/releases/device-test-checklist.md to use TBD (unassigned).
- **CR-136 / Documentation (2026-11-23) — Device checklist rearrangement for published v1.3.0.**
  Rearranged docs/releases/device-test-checklist.md: moved published checks O61–O76 into
  dedicated ## v1.3.0 device checks section placed below v1.2.0 in ascending order.
  Next release device checks at the top retains only unreleased checks (O77) for upcoming
  version 1.3.1. Established standing rule across all policy documents requiring published
  release checks to move into their own specific version section below previous releases.
- **CR-135 / Documentation (2026-11-22) — Device check O77 and feature/fix checklist rule.**
  Added check O77 to docs/releases/device-test-checklist.md under Next release device
  checks in Not run status to verify budget item and section rename on physical devices.
  Confirmed metadata with owner (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream,
  tester sahilsheikh-dev, 2026-11-22). Established standing repository rule across policy
  docs requiring physical-device verification check(s) to be added for any feature,
  fix, bug fix, or revision that modifies user-facing behavior or core logic.
- **P20-Y-R3 / CR-134 (2026-11-22) — Sync budget category only, preserving transaction note.**
  Refined budget item and section rename behavior to update transaction.category only,
  preserving transaction.note even if it is identical to the old name. Updated editItem,
  renameSection, editBudgetIncome, and reconcileBudgetItemTransactions. Added regression
  tests verifying note preservation. All six repository gates pass with exit 0.
- **P20-Y-R2 / CR-133 (2026-11-22) — Budget item rename reflects in transaction category item.**
  Fixed WealthWise bug where renaming an expense or standard budget item did not
  reflect in transaction category item, leaving transactions showing the old name.
  In P20-Y-R1, transaction updates were gated behind targetHoldingId. P20-Y-R2
  updates tx.category and tx.note for matching transactions across month/following
  scopes for all budget items in editItem, renameSection, and editBudgetIncome. Adds
  reconcileBudgetItemTransactions in budgetCategories.ts and invokes it on store
  rehydration and backup import to heal desynced transactions. Updates
  TransactionsScreen categoryLabel to reflect linkedBudgetItem.name. Regression
  tests in budgetItemRenameTransactions.test.ts and TransactionsScreen.test.tsx.
  All six repository gates pass with exit 0.
- **P20-Y-R1 / CR-132 (2026-11-22) — Linked transactions update on budget item rename.**
  Fixed WealthWise bug where renaming a budget item or category in one month did
  not update the name shown by transactions linked to that item. Linked
  transactions now reflect the current budget item name wherever it appears,
  including existing transactions, while preserving amount, date, category, and
  budget link. Handles month-specific items and create, edit, display,
  persistence, migration, and backup-import paths. Added regression tests in
  `src/domain/__tests__/budgetItemRenameTransactions.test.ts`. All six
  repository gates pass with exit 0.
- **P28-F-R7 / CR-130 (2026-11-22) — Prepare and publish v1.3.0 release candidate.**
  Prepared and published owner-approved v1.3.0 release candidate: bumped versions in app.json,
  package.json, and package-lock.json to 1.3.0; moved finalized release note to
  docs/releases/published/v1.3.0.md with 8 owner-supplied screenshots under
  docs/releases/screenshots/v1.3.0/; aligned build-config.md and device checklist
  to v1.3.0. Candidate PR #210 and PR #211 integrated to develop (afeb987);
  release/v1.3.0 created; EAS build c2ec9414-ae63-44cc-b34a-0f67f6cb51cb (profile android-apk,
  versionCode 4) verified and 107,030,213-byte APK uploaded to GitHub release draft.
  Per owner instruction, updated README.md (Download block and 8-screenshot gallery for v1.3.0),
  aligned published v1.3.0 and v1.2.0 download blocks and release history, and updated
  release rules in AGENTS.md and rules.md to mandate aligning README and release docs during
  candidate staging. Publication approved and completed on 2026-11-22; release/v1.3.0 merged
  to main via PR #216 (341dbcb); tag v1.3.0 created; GitHub Release v1.3.0 published as Latest
  by sahilsheikh-dev; post-publication back-merge to develop completed via PR #217 (97c6d02).
  All six repository gates pass.
- **P20-X-R1 / CR-129 (2026-11-22) — Remove transaction sorting & Dropdown search title.**
  Removed sorting option from TransactionForm category dropdowns (Expense, Income, Invest)
  and removed redundant static Search header title from shared Dropdown sheet, keeping
  search placeholder inside the input box. Regression tests in Dropdown.test.tsx and
  TransactionForm.test.tsx pass. All six repository gates pass.
- **CR-128 (2026-11-22) — Once-only frequency for plans/liabilities cancelled by owner.**
  The owner decided not to add Once-only frequency to investment plans or liabilities;
  investment plans retain existing manual (one-time) and recurring plan kinds, and
  liabilities retain existing one-time and recurring EMI structures. No schema or form
  changes are made. Updated open-items.md, status.md, PROGRESS.md, and ledger tests.
- **P20-Y (2026-11-22) — Done; O76 physical-device check validated Pass.**
  CR-126 implements three related changes: (1) payment date input (defaulting
  to today, customizable) when marking scheduled/budgeted items Paid in
  Transactions and Budget, propagating to clearDue / clearDuesThrough /
  addTransaction; (2) support for one asset linking to multiple one-time
  investment Budget items, attributing holding entries by category/note and
  updating the correct holding and budget actuals; (3) limiting Transaction
  form Expense categories to user-created Budget items and applicable scheduled
  items (dues/policies) plus Custom, while preserving historical removed
  categories when editing existing transactions. Full regression tests pass
  in PaidAmountDialog.test.tsx, PendingItemActions.paymentDate.test.tsx,
  budgetMultiAssetLink.test.ts, budgetCategoriesLimited.test.ts, and
  TransactionForm.test.tsx. All six repository gates pass exit 0. O76 was
  validated Pass on physical device realme Narzo 60 Pro 5g by owner on 2026-11-22.
- **P20-X (2026-11-22) — Done; O75 physical-device check validated Pass.**
  Implemented sorting for Budget categories and items throughout WealthWise using
  existing sorting behavior in Transactions, Assets, and Liabilities as reference.
  Added SortChip in AppHeader filter toggle panel on BudgetScreen using
  useSort('budgetSpending') with Planned, Actual, Percent used, and Name options;
  preserved Income at top while sorting its items; sorted spending/investing
  sections and items within sections; added sorting support to shared Dropdown
  with SortChip rendered in sheet; connected category dropdowns in
  TransactionForm and BudgetIncomeForm with persistent budgetSpending sort spec;
  extended budgetCategoryChoiceSections with pure sortSpec handling. Regression
  tests: BudgetSorting.test.tsx, Dropdown.test.tsx, RouteRenderSmoke.test.tsx,
  budgetCategories.test.ts. All six repository gates pass. Protected-file hash
  for app/(tabs)/budget.tsx updated to eca7607015cb3c8b85dfc7e0d4001235166742a2.
  O75 was validated Pass on physical device realme Narzo 60 Pro 5g by owner on 2026-11-22.
- **P20-U-R1 (2026-11-21) — Done; O73 physical-device restart check remains open.**
  CONT3 completed the form/store/persistence matrix for reported fields,
  sections, kinds and both scopes, plus non-current viewed months, plain-backup
  restore, demo origin and H1–H5. Confirmed fixes: Income plan/snapshot
  schedule mismatch (`2dc72b5`), optional-field item edit overwrite
  (`a292f33`), and category-line holding-link loss (`e4accf5`). Name,
  amount/value, start month, frequency and due day are covered; Spend, Invest
  and Income include one-time/recurring cases where applicable. H1 is refuted
  for the tested reopen flow; H2 for live update followed by selected-ID
  deletion; H3 was not reproduced in tested Budget routes (Alert/reminder
  entry points were not exercised); H4 is confirmed/fixed; H5 is refuted for
  the synchronous test-storage path. O73 remains Not run. At P20-U-R1 closeout
  the schema was v23; P20-W-D3 later advanced it to v24. U-R1 made no migration
  or protected-file change. Final gates: 1 exit 0 (104 suites,
  1,406 passed, 1 skipped); 2 exit 0 after test-only harness typing fixes;
  3 exit 0; 4 exit 1 once (`ENOTFOUND registry.npmjs.org`); 5–6 exit 0.
  Protected-file hashes match `docs/memory/rules.md`. O73 remains Not run.
- **P20-U-R1 local integration prep (2026-11-22):** phase sync commit
  `cb363423384923ef19f00399cd380baba01e9e59` incorporates local `develop`;
  task branch `task/P20-U-R1-budget-edit-delete` includes the phase at merge
  commit `becbd83c0b18051bf54a00904c6463bd2232f5b3`. Conflict resolution kept
  both U-R1/A-R3 records and unique O73/O74 rows. Focused suites passed (12/364).
  Gates 1–3 and 5–6 exited 0; Gate 4 exited 1 because `npx` could not resolve
  `expo-doctor` from `registry.npmjs.org` (`ENOTFOUND`); it was not retried.
  No remote action occurred during that prep. The owner subsequently merged
  task PR #180 at `5cf3360a55cbd57f97945f6bed4c7cb7a2a03478` and phase PR #181
  at `22f332fe9310e92c50d94cc6640c19f4e1552dcc`, verified in local refs. O73
  remains Not run.
- **P20-A-R3 linked savings Paid fix (2026-11-21) — implementation and PR integration complete.** Real-store placement regressions reproduced a plan-only holding link being lost from a viewed month snapshot and a snapshot-only link failing to attribute a holding-entry transaction to the Budget item from another month. `pendingItems` now resolves a snapshot's link from its plan item; linked Budget actuals include stored month-snapshot links. Focused real Transactions and `/payment-confirm` route tests, reminder cold-start routing, real-store create/rehydration, v20–v23 plain-backup import/migration path, scope history and demo data pass. Exact/lower/higher × Savings/Cash/Other tests pass; Fixed deposit remains rejected. Home's due list filters to `kind === 'due'`; Budget has no Paid action for pending items. The owner-provided exact data origin and steps remain blank, so the synthetic failure shape is established but the exact device reproduction is still unknown. Six gates: Gate 1 exit 0 (103 suites, 1,387 passed, 1 skipped; coverage 96.00/92.23/98.09/97.66% statements/branches/functions/lines); Gate 2 exit 0; Gate 3 first exit 1 for test-harness lint, then exit 0 after correction; Gate 4 exit 1 (`ENOTFOUND registry.npmjs.org`); Gates 5–6 exit 0. After strengthening route Undo assertions, the focused 18-test suite, TypeScript and lint were rerun successfully. O74 is Not run. No schema, dependency or protected-file change. See the task row and final evidence in [PROGRESS.md](../PROGRESS.md).
- **P20-W (2026-11-22) — D1/D2/D3 integrated; schema v24.**
  Schema version: v24 (`SCHEMA_VERSION` in `src/domain/schemas.ts`). D3 uses
  the existing custom earned-income category field with its v23→v24 migration
  and backup compatibility. Phase sync is
  `b5f8c52477ba88dce1c376904c36dee72b84a092`; D3 task merge is
  `8f0840f82646f2b3ec91457cb48b932abf8caeaa`. Text conflicts in this file and
  `project.md` retained both branches' records. Focused suites passed (15/664).
  Gates 1–3 and 5–6 exited 0; Gate 4 exited 1 because npm could not resolve
  `expo-doctor` (`ENOTFOUND registry.npmjs.org`), with no retry. O71 is Not run
  and covers custom earned-income entry, persistence and reopening. O73/O74
  remain Not run. P36-A/B were then replanned to v25; this was superseded by
  owner-approved P20-V-R1, which moves Notes to v26. No push or PR was
  performed.
  P20-S-R2 merge `6b50a1d` is on `develop`; phase `phase/20-budget` was
  synced from current `origin/develop`, and the task tree now includes that
  phase history. D1/D2 remain schema-free and implemented; focused
  TransactionForm/schema suites pass (68 tests). On the synced task tree,
  Gate 1 exited 0 (102 suites, 1,368 passed, 1 skipped; coverage
  95.96/92.14/98.03/97.63% statements/branches/functions/lines); Gates 2–3
  exited 0; local Gate 4 attempt exited 1 with
  `ENOTFOUND registry.npmjs.org`; owner-supplied Gate 4 exited 1 at 20/21 on
  the six known SDK 57 patch mismatches (owner-approved cleanup exception);
  Gates 5–6 exited 0. Dependencies and app config did not change since the
  owner run. DEC-P20W-D3-SCHEMA24 resolves schema ownership: P20-W takes v24
  and P36-A/B were then replanned to v25; owner-approved P20-V-R1 later moves
  Notes to v26. D3 commit `f2541fd` adds custom income schemas/forms, identity
  v23→v24 migration, archive cleanup and backup compatibility. Focused checks
  pass (8 suites / 524 tests). D3 gates: Gate 1 exit 0 (102 suites, 1,381
  passed, one skipped; coverage 95.97/92.15/98.03/97.64%); Gates 2–3 and 5–6
  exit 0; Gate 4 exit 1 (`ENOTFOUND registry.npmjs.org`) on its single attempt.
  Task PR #182 and phase PR #183 are merged; exact merge SHAs are in the
  current snapshot reconciliation below. Physical checks O69–O72 remain Not
  run; O65–O68 belong to P21-F. Task PR #174 merged at `419a37b07e6853b3c683d22ec243ea58223514c1`; phase
  PR #175 merged at `9e47856f20848e03ac6a4b8e699f47c387d08161`; CM-2 synchronized local `develop`.
  P20-W-R1 records task PR #174 and phase PR #175; D3 schema ownership is
  resolved by DEC-P20W-D3-SCHEMA24.
- **P20-W-R1 (2026-11-21) — integration evidence recorded; P20-W remains open for D3.**
  Task PR #174 merged into `phase/20-budget` at `419a37b07e6853b3c683d22ec243ea58223514c1`; phase PR #175
  merged into `develop` at `9e47856f20848e03ac6a4b8e699f47c387d08161`. CM-2 synchronized local `develop`.
  D1/D2 are integrated. D3 is authorized to use v24; P36-A/B are replanned to
  v25. Device checks O69–O72 remain Not run.
- **P21-F / CR-117 (2026-11-21) — Emergency Fund target editing merged; P21-F-R1 records integration.**
  Read-only investigation confirms the existing persisted `Goal.target` is used;
  schema v23 and backup shape remain unchanged. DEC-P21F-FLOOR keeps the
  max(stored target, three-month floor) effective target and rejects below-floor
  edits using current typed validation. Task branch is
  `task/P21-F-emergency-fund-target-editing`; test-first ledger commit is
  `f759932`. One `Edit Emergency Fund` header action now opens a combined target
  and allocation form. The plan saves through one domain action, one store set
  and one persisted write with one-step Undo. Domain, store, screen, form, route,
  backup and demo tests pass. Synced task gates: Gate 1 exit 0 (102 suites,
  1,365 passed, 1 skipped; coverage 95.96/92.14/98.03/97.63% statements/
  branches/functions/lines); Gates 2–3 exit 0; this session's Gate 4 attempt
  exit 1 with `ENOTFOUND registry.npmjs.org`; owner-supplied Gate 4 exit 1 at
  20/21 on the known six-package SDK 57 patch mismatch; Gates 5–6 exit 0.
  Task PR #170 merged into `phase/21-emergency-fund` at
  `c877f6d19e35c0b9fbcba90e9722da7531948c8e`; phase PR #171 merged into
  `develop` at `2e5e18a7a2be207387a7462b039547f51b0e4631`. CM-2 synchronized
  local `develop`. P21-F-R1 records task PR #170 and phase PR #171 merge SHAs.
  O65–O68 remain Not run.
- **P20-S-R2 / CR-116 (2026-11-21) — searchable Dropdown implementation complete.**
  Task branch `task/P20-S-R2-dropdown-search` merged into `phase/20-budget`
  through PR #164 at `185a5ea125f64ac104344f00ad013d68cdb7a946`; phase PR #165
  merged into `develop` at `6b50a1dbd36b401352776e71028fc07071c11991`.
  CM-2 fast-forwarded local `develop` to that remote tip. Six ordered
  gates completed: 1 exit 0 (102 suites, 1,342 passed, 1 skipped); 2 exit 0;
  3 exit 0; 4 exit 1 (known SDK 57 patch mismatch after one DNS retry); 5 exit
  0; 6 exit 0. The test-first ledger expectation is `36e8ba4`; helper,
  component and focused route checks pass. **Assumed:** no schema, domain,
  demo-data or dependency changes were needed; confirmed. Native keyboard,
  result-count announcement, clear tap target and real-device 1.3/2.0 font
  scale checks remain unverified (O61–O64). P20-S-R2-R1 records the verified
  integration evidence; P20-S-R2-R2 preserves the complete revision chain.
- **CR-115 (2026-11-13) — Budget edit/delete report recorded under P20-U-R1.**
  Owner reported: "In budget while updating any item/value/amount/start-month/frequency/due-day/etc
  it is not updating also while trying to delete it is not even deleting, not for
  single month and this and following months." The original "Don't start
  working on this" instruction was superseded by explicit owner authorization
  on 2026-11-21. P20-U-R1 is Done after the complete automated owner-report
  matrix; physical-device restart verification O73 remains open and Not run.
- **CR-114 (2026-11-12) — independent entities, empty slots and R7 merged into develop.**
  Work tracking restructured: `cleanup`, `qa-and-release`, `schema-migration`
  and `documentation` operate as independent lifecycle entities with dedicated
  branches and Section 13 tracking, excluded from phase progress bars (142/184, 77%).
  Freed phase slots P7, P27, P28 and P32 remain reserved as Empty (reserved)
  slots so no phase is renumbered and no historical ref is rewritten. R7
  slot-filling rule enforced across instructions and placement guide. Remote
  branches `schema-migration` and `documentation` pushed and verified;
  `phase/07-schema-migration` deleted on origin. Historical tags
  `phase-07-complete`, `phase-27-complete`, `phase-28-complete` retained. All
  historical commits/PRs preserved with complete history map in
  `docs/history/entity-history-map.md`. PR #161 merged `documentation` into `develop`
  as `9058386`. Preflight Gates 1–3, 5, 6 passed; Gate 4 exit 1 owner-approved
  exception (upstream Expo SDK 57 patch advisory on both develop and documentation).
  Dependency patch alignment is tracked as a Planned `cleanup` task. Merge evidence
  recorded on `documentation` (unpushed).
- **CR-113 (2026-11-12) — owner approvals recorded; all feature work remains
  Planned.** P21-F Home-source editing is authorized if needed; P33/P34/P35
  research and stated follow-on scopes are approved; P35 has a Go after
  research; P43-B/E planning direction is approved; P44-A placement/counting
  is decided; P39/P40 stay in their existing areas. No research, app
  implementation, tag deletion or issue creation started. The exact proposed
  non-release tag list still needs approval, and P43-E needs verified inventory.
  P43-G task PR #157 and phase PR #158 are merged; their exact merge commits
  are recorded in [PROGRESS.md](../PROGRESS.md).
  See [open-items.md](open-items.md) and [PROGRESS.md](../PROGRESS.md).
- **CR-111 (2026-11-12):** P20-A-R3 implementation/tests are complete locally,
  but Gate 4 network failure blocks task/phase PR integration. P44-A–P44-D
  remain Planned; CM-2 is Active and enforced as a repository rule, not a phase
  part. The earlier P20 planning PRs #149/#150 remain historical integrations.
  Current P20-A-R3 work has no schema or demo-data changes; no issue creation,
  tag operation or history rewrite occurred. See [open-items.md](open-items.md)
  and [PROGRESS.md](../PROGRESS.md).
- **CR-112 (2026-11-12) is complete:** R6, the indexed placement guide,
  ledger relocations, tests and CM-2 are complete on
  `task/P43-F-work-placement-rules`. Test-first commits include `e2f0263`,
  `d24acd9`, `e7c134a`, `770393d` and `bdbe159`; the placement audit is
  `5841373`.
  Initial Gate 4 exited 1 on registry DNS (`ENOTFOUND registry.npmjs.org`);
  the authorized network retry passed 21/21, then the full ordered rerun
  passed all six gates. Gate 1: 101 suites, 1,324 passed, 1 skipped;
  coverage 95.96/92.15/98.02/97.62% statements/branches/functions/lines.
  No physical-device verification was performed. Task PR #153 and phase PR
  #154 are merged as recorded in the CR-112 closeout.
- **P43-A is Done:** `origin/cleanup` is at the old
  `origin/phase/27-cleanup` tip `a2fa24f930da15c49f779577eb749b33f11a7059`;
  `origin/qa-and-release` is at the old
  `origin/phase/28-qa-and-release` tip
  `9d914638e50462cbadef84df3294ed07cbf42732`. Each new ref matched its old
  counterpart before deletion; final checks show the old refs are absent.
  Historical branch name: `phase/27-cleanup`; historical branch name:
  `phase/28-qa-and-release`. The retained `phase-27-complete`,
  `phase-28-complete` and `phase-29-complete` tag targets are unchanged.
  P43-A and P43-F are Done. Task PR #153 merged into P43 at
  `6e8632f61226fabbfdeca1040f6dee097a808607`; phase PR #154 merged into
  `develop` at `faa126ba75ee58ee703b8e43b375aece91c8f4d1`. P43-F-R1 records
  the verified merge evidence. No application/schema/demo, release, tag,
  issue or history work occurred.
- **CR-110-R1 (2026-11-12) is Planned only:** CR-110 is marked Revised by
  CR-110-R1. Five P43 items record lifecycle tracking separation, tag cleanup and
  a report-only branch/PR/merge audit, Emergency Fund target editing,
  transaction-form changes, and a GitHub issue strategy. Every item has
  dependencies and `Evidence: not started`. No application implementation,
  remote branch rename, tag operation, issue creation or history rewrite is
  authorized. Historical P27/P28 evidence and Git chronology remain intact.
  The test-first commit is `e5114e01f363d6de5a12acb61886039469d4a86f`;
  authorized local P43 phase/task branches were created for the planned PR
  flow. Task PR #146 merged into P43 at
  `e4d950adf0344dbe12e2e0d085e83d60538ede68`; phase PR #147 merged into
  `develop` at `a93feaecfbd591c1b6f27bac15b5839c68d10709`. The task branch
  was deleted and the phase branch is retained. See
  [open-items.md](open-items.md) and [PROGRESS.md](../PROGRESS.md).
- Lifecycle branches are currently `cleanup` and `qa-and-release`; the
  historical branch name: `phase/27-cleanup`; historical branch name:
  `phase/28-qa-and-release`. Their remote refs have been renamed and verified.
  Any deletion of non-release tags is blocked on an owner-approved exact tag
  list; retain all `vX.Y.Z` releases and stale phase tags already directed.
  GitHub issue creation is a separate owner-approved task; GitHub controls
  actual issue/comment/closure timestamps.
- **Owner-decision reconciliation (CR-109, 2026-11-11):** future in-app
  update discovery, Once-only investment/liability frequencies, public
  adoption, the P31-D privacy statement, P40-B and post-P31-E branch
  protection are approved as Planned; this record implements none of them.
  The MIT holder is confirmed as Sahil Aspak Sheikh. The owner accepts current
  P29-J calculation behavior, CR-3 Save behavior, the recorded dependency
  audit, existing backup snapshot and Node 26 pin. Stale phase tags are to be
  retained. See [open-items.md](open-items.md) and [PROGRESS.md](../PROGRESS.md).
- v1.2.0 (minor) is published. `app.json`, package metadata and the
  About-screen test identify v1.2.0. The approved note has fourteen
  screenshots, with five new settings/backup screens added to every release
  and About only to v1.2.0. Release PR #124 merged `release/v1.2.0` into
  `main` as `2e419f8c7d482adc7523b380fe5b71d3bf15dce3`; tag `v1.2.0` points to
  the APK's exact source candidate
  `199ebed307ce7755bc92c1f15544999d852db54f`. EAS build
  `6fccf7d1-0580-46a6-9e09-ff7467fb0a30` succeeded with profile `android-apk`
  and Android `versionCode` 3; the 112,163,081-byte APK was privately
  byte-verified against EAS and published.
- All six gates were rerun on `develop` at `3bd5be6`: 101 suites, 1,316
  passed, 1 skipped; coverage is 95.96/92.15/98.02/97.62% overall,
  `src/data` 91.06/87.47/94.48/94.19%, `src/domain` 96.94/93.00/98.80/98.31%,
  and `src/lib` 100% in all measures. The final docs/test correction merged
  through task PR #130 (`202dabe`), phase PR #131 (`6f4f4df`), develop-to-main
  PR #132 (`b678493`) and main-to-develop PR #133 (`eedff48`); `main` and
  `develop` trees match.
- P28-F-R6-R2's ledger regression correction merged from task PR #134 into
  `qa-and-release` (historical branch name: `phase/28-qa-and-release`) at
  `2d3a0f6`. Its evidence records the prior
  release sync and exact P28 38/38 completion status.
- The owner reports all previously listed physical-device follow-ups passed
  on 2026-11-11. O54-O60 in the device checklist record the grouped areas:
  accessibility/large text, dialogs/navigation, reminders/notifications,
  persistence/storage, financial flows, backup/restore and Budget/list
  layouts. No device model, OS version or tester details were supplied; these
  are owner-reported, not independently observed.
- P28-F-R6-R3 changes documentation and ledger tests only; the focused
  progress-ledger test passes 17/17. The full suite and six application gates
  were not rerun for this update. Task PR #138 merged into the retained phase
  at `6f5b1cb`; phase PR #139 merged to `develop` at `fd7ba55`. P28-F-R6-R3
  is integrated into `develop` at `fd7ba55`.
- CR-109 is integrated without application behavior changes. P42-A task PR
  #142 merged into the phase at `8f38e9f`; phase PR #143 merged into
  `develop` at `8988121`. P42-A-R1 records task PR #142 and phase PR #143;
  all six gates were rerun on integrated `develop` and passed. P42-A-R1 also
  reran all six gates on its task branch with the same results. Exact results
  are in the CR-109 verification entry.
- All 104 screenshot image/link URLs returned HTTP 200; raw image sizes match
  all 52 repository files. The latest and four versioned APK URLs returned
  HTTP 200 with their expected artifact sizes. Historical release screenshot
  sections were updated without changing other release-body content, and the
  previous v1.1.1 latest APK was renamed to its versioned filename.
- The final README/latest-release Download parity update and branch
  synchronization are complete: task PRs #125/#126, phase PR #127,
  develop-to-main PR #128 and main-to-develop PR #129 are merged. O45-O60 are
  owner-reported Pass; device identity details were not supplied. The
  subsequent final ledger/test correction is also synchronized through PRs
  #130–#133; `main` and `develop` have identical trees.
- CR-108 is complete on `develop`. P29-Q-R1 and P20-N-R3 merged at
  `80eb0e4` and `f5f6e16`. P41-A and its category correction merged through
  PRs #97–#100 at `9aa6540` and `a67f54f`; P41-B merged through PRs #101/#102
  at `b4275d3`, with evidence follow-up PR #103 at `c1e810b`; P41-C merged
  through #104/#105 at `37a3429`; P41-D merged through #106/#107 at
  `8e4a2d1`. P41-B-R1 corrected the stale once-only reminder count (909 to
  893), added schedule/schema branch coverage, and merged through task PR #108
  and phase PR #109 to `develop` at `5cb4957`. All six ordered gates pass:
  Gate 1 has 101 suites, 1,316 passed, 1 skipped; coverage is
  95.96/92.15/98.02/97.62% overall, `src/data` 91.06/87.47/94.48/94.19%,
  `src/domain` 96.94/93.00/98.80/98.31%, and `src/lib` 100% in all measures.
  The current schema is v23; Once only applies to Budget items, Budget income
  and insurance premiums, not investment plans or liabilities. No CR-108 work
  ships in v1.1.1. The owner reports O45-O60 physical checks passed; device
  and tester fields remain blank. The authorized Budget blob and all other
  protected hashes are recorded in [rules.md](rules.md).
- CR-106 adds planning rows only: P31-D privacy and P31-E CI, report-first
  P39 release audit/hardening, and P40 agent-context hygiene.
  No audit part, app-source change, phase implementation, or release work has
  started. All six ordered gates passed for this ledger/test-only change:
  98 suites, 1,271 passed, 1 skipped; 95.96/92.04/98.02/97.63% overall
  statement/branch/function/line coverage. Per-directory results are recorded
  in [PROGRESS.md](../PROGRESS.md).
- CR-107 is complete under its owner authorization. P32-A/B/C screenshot
  capture is cancelled because the owner supplied all 23 images; all are
  committed in versioned repository paths. All 46 blob/raw URLs returned
  HTTP 200, raw sizes matched, the three release-body screenshot sections
  were updated and only the 23 screenshot assets were removed. The three
  APKs remain unchanged. P22-A-R1 provides six deterministic months, Rs 1 lakh
  earned income/month, Rs 1 crore in assets and Rs 10 lakh in liabilities;
  P28-G standardized phase labels and added the ledger-derived glossary.
  Final verification passed all six ordered gates: 98 suites, 1,278 passed,
  1 skipped; 95.96/92.04/98.02/97.63% overall coverage. The detailed demo
  before/after table, goal percentages, PR SHAs and APK sizes are in
  [PROGRESS.md](../PROGRESS.md). Directly seeded holding openings are an
  explicit sample-data assumption. The v1.1.1 APK does not contain the demo
  change. The owner reports physical-device rendering at font scales 1.3 and
  2.0 passed on 2026-11-11.
- The owner-approved v1.1.1 patch release was published on 2026-11-09. The
  app, package and lockfile versions are aligned to 1.1.1. All six ordered
  gates passed on the release candidate: 98 suites, 1,271 passed, 1 skipped;
  TypeScript, lint, Expo Doctor 21/21, Android export and iOS export also
  passed. Release PR #69 merged to `main`; back-merge PR #70 integrated it
  into `develop`. Post-publication record updates were integrated through
  PRs #71-#74. Tag `v1.1.1` still points to the original main release merge.
  A fresh audit fetched all 36 remote branches: every branch tip is reachable
  from `develop`, the v1.1.1 release branch is reachable from `main`, and no
  open PRs remain. The `main`, `develop` and v1.1.1 release branch trees
  match; the stale local `main` branch was fast-forwarded to `origin/main`.
- Release policy review confirmed the agent-run EAS
  `eas build --platform android --profile android-apk` and GitHub draft upload
  were already required. The guide and shared rules now explicitly prohibit
  waiting for or asking the owner/developer to provide an APK or local APK
  path. A documentation regression test guards the handoff requirement.
- The owner-provided APK for EAS build
  `ecc97480-7229-41ac-8aad-64ea2cd255b5` finished with app version 1.1.1,
  Android `versionCode` 2 and profile `android-apk`. Its bytes match the EAS
  artifact, owner-provided APK and published 112,150,605-byte asset
  `WealthWise-android-latest-v1.1.1.apk`. The latest URL returns HTTP 200 at
  the expected size; no digest is recorded here.
- N44 is owner-reported Pass. The 23 screenshots are being moved from GitHub
  Release assets into `docs/releases/screenshots/vX.Y.Z/` as
  `WealthWise-vX.Y.Z-screenshot-<screen>.png`; release-body updates and
  screenshot-asset deletion are pending the authorized main merge and URL
  verification. The README gallery points to the v1.1.1 screenshots. The
  existing screenshot URL checks predate the new repository links. The v1.1.0
  APK was renamed to its versioned filename after publication; the v1.1.0 and
  v1.0.0 versioned APK URLs return HTTP 200 at their expected sizes. The
  release prompt heading sequence is corrected, including “Generate Release
  Notes” as 9. Focused documentation tests and release evidence are recorded
  in the progress ledger; the six app gates were not rerun for this
  docs/assets revision.
- Direct comparison confirms the v1.1.0 source tree contains the P30
  persistence repair and its SQLite storage implementation matches current
  develop; v1.0.0 predates that repair.
- Owner roadmap decisions: accessibility means a statement plus audit
  checklist, not new app features. The owner supplied all 23 versioned
  screenshots, so no additional capture or capture script is needed. The
  repository-backed galleries and browser-viewable links are part of CR-107;
  screenshot asset removal awaits post-main URL verification.
  Release-note Contributors sections were removed. The updated rule requires
  owner approval, full note completion and moving the note to `published/`
  before GitHub draft creation; after draft creation, the agent builds with
  EAS `android-apk`, uploads and verifies the APK. The owner-run v1.1.1 build
  already in progress is handled as an exception without starting a duplicate.
  Widgets, quick capture and SMS/notification detection are Planned with their
  owner/research gates retained; Notes includes text, recordings, photos and
  videos; skeleton loading is planned as P38. Details and safeguards are in
  [open-items.md](open-items.md) and [PROGRESS.md](../PROGRESS.md).
- P28-F-R4-R1-R1-R1-R1-R1 release-asset revision: the release naming and
  latest-published rules, screenshot embeds and release bodies are aligned;
  the local screenshot folder and temporary asset/APK copies are removed.
  The focused documentation tests and all six ordered gates pass. Task PR
  #64 merged into P28 as `dd8c6b6`; Phase PR #65 carries the change to
  `develop`. The follow-up release workflow is now complete: v1.1.1 is
  published and latest, and v1.1.0 uses its versioned APK asset.
- Current instruction update: P20-S-R1-R1 adds R5 to
  [AGENTS.md](../../AGENTS.md) at the owner's request. When owner edits follow
  agent changes, ask before changing the affected file; revert or overwrite
  those edits only on explicit request. Commit `e955021` is merged by task PR
  #44 into P20; phase PR #45 is the promotion to `develop`. Details are
  recorded in [PROGRESS.md](../PROGRESS.md).
- P28-E-R3 records the selected P25-F, v1.1.0 merge and P1 commits as
  ancestry through `task/P28-E-R3-record-selected-ancestry` and
  `qa-and-release` (historical branch name: `phase/28-qa-and-release`). The ancestry merges preserve the captured
  `develop` tree; the task adds only ledger/memory documentation and a ledger
  test. PR #47 merged to P28 and PR #48 merged to `develop`; no
  application source or `main` changes were included.
- P28-E-R4 connected the complete `history/by-phase` ancestry through task PR
  #49 (`7f9221a`) and P28 PR #50 (`b5dbe5f`) to `develop`. The `ours`
  merge preserves the captured application tree; every remote branch tip is
  reachable from `develop`. `main` and `release/v1.1.0` remain unchanged.
- P28-E-R5 audits the 403 non-merge first-parent commits after the initial
  commit: all are already present in `main` and `develop`, and 84 legacy
  subjects do not match the current Conventional Commit hook. No historical
  messages or hashes were changed because that requires rewriting history.
  The new `release/v1.0.0` branch points to the existing tag target
  `cac6fed`; it is already an ancestor of `main` and `develop`. The audit
  record's task PR #52 merged into P28 as `f9bb715`, and P28 PR #53
  merged into `develop` as `0402592`. P28-E-R5-R1 records the completed
  integration and verifies `main` and both release branch refs remain
  unchanged.
- Current integration: P28-D, P28-C-R4, P28-E, P20-A-R1, P20-N-R2,
  P29-AB-R2, P29-O1-R1, P29-W-R1, P28-F-R1/R2 and the P30 work are
  integrated into GitHub `main` and `develop`. P28-E-R4 is integrated into
  `develop` only and did not change `main`. `develop` began at main baseline
  `a258579c4b580d6f3a157b8d13de53334aa8d34d`, which contains legacy
  unreleased Release 2 history; the stable-main rule applies prospectively.
  The earlier P28-E authorized pushes verified `main`, `develop`, all 30 phase
  branches, `history/by-phase`, and all 30 phase completion tags at that time.
  The `v1.0.0` tag was not changed; no force push was used.
- Release 2 PRs #1-#7 follow the chronological flow: P28 to develop (#1),
  release to main (#2), main back to develop (#3), audit task to P28
  (#4), P28 to develop (#5), release branch to main (#6), and main back
  to develop (#7). The contributor-credit correction and owner-reported
  N39-N43 results are on main and develop; the audit records are carried
  through the same release/back-merge path.
- GitHub branch audit found 35 remote heads after P28-E-R5: main, develop, the
  read-only `history/by-phase` archive, all 30 phase branches, and release
  branches `release/v1.0.0` and `release/v1.1.0`.
  Publication PRs #11-#15 are merged in order; their task branch was deleted
  and `qa-and-release` (historical branch name: `phase/28-qa-and-release`) was retained.
  `phase/25-release-and-backups` remains outside this Release 2 PR chain.
  P28-E's final-verification commit was reconciled in P28-E-R2; at that time
  the separate `codex-changes` branch was under review. The later owner
  decision recorded below supersedes that status: the branch was deleted and
  no work is to be ported.
- The v1.1.0 release-tree gates passed before publication. The clean
  2026-11-09 develop preflight at `c939458` passed all six ordered gates;
  Gate 1 had 98 suites, 1,268 passed and 1 skipped, with 95.96/92.04/98.02/
  97.63% overall coverage (statements/branches/functions/lines),
  `src/data` 91.03/87.41/94.46/94.17%, `src/domain`
  96.94/92.87/98.80/98.33%, and `src/lib` 100% in all four measures.
  TypeScript and lint pass; Expo Doctor is 21/21; Android and iOS exports
  succeed. No new EAS or Gradle build was run.
- Previous task P20-S-R1 applied the owner-requested form-control conversion
  and visible-title pass. App-form ChoiceField usages are Dropdowns;
  ChoiceField remains and filters are unchanged. Editable text, money, number
  and percent controls without a visible title now have persistent
  single-line titles; existing Dropdown, SwitchRow, ReadOnlyRow and already
  titled date controls are preserved. SegmentedControl title props remain
  absent at the owner's direction; no editable input was replaced with
  ReadOnlyRow. Owner approved commit/merge. Working branch:
  `task/P20-S-R1-form-choicefields-labels`. Final gates, test totals and
  integration PRs are recorded in `docs/PROGRESS.md`. Implementation commit
  `d36103e` is in PR #42 (task to phase); PR #43 promotes the phase to develop.
  At that close-out, physical-device rendering was unverified; the owner
  later reported it passed on 2026-11-11.
- P20-S-R1 final-tree validation: all six ordered gates exit 0. Coverage:
  98 suites, 1,267 passed, 1 skipped; 95.96/92.04/98.02/97.63% overall
  (statements/branches/functions/lines), `src/data`
  91.03/87.41/94.46/94.17%, `src/domain` 96.94/92.87/98.80/98.33%,
  and `src/lib` 100% in all measures. Expo Doctor is 21/21.
- Previous task: P20-A-R2 repairs Paid on a linked one-time manual savings
  Budget row. The pre-fix component reproduction confirmed that a link present
  only in a viewed-month snapshot fell through to a generic transaction;
  category-matched actuals hid the missing holding entry. The shared
  clearDue/undoClearDue path now creates one Deposit and one linked invest
  transaction in one persisted write, and exact Undo removes both in one
  write. Store tests cover Savings account, Cash and Other manual holdings at
  exact, lower and higher amounts. No schema/version/release change was made.
  Final ordered gates on the develop-synced phase tree all exit 0: 98 suites,
  1,267 passed and 1 skipped; overall coverage 95.96/92.04/98.02/97.63%
  (statements/branches/functions/lines). `src/data`:
  91.03/87.41/94.46/94.17%; `src/domain`: 96.94/92.87/98.80/98.33%;
  `src/lib`: 100% in all four measures.
  TypeScript, lint, Expo Doctor 21/21, Android export and iOS export pass.
  N44 is owner-reported Pass on a physical device; no feature from planned or
  held P31–P38 has been started. Owner decisions are listed in
  [open-items.md](./open-items.md), with full evidence in
  [PROGRESS.md](../PROGRESS.md). Integration route: task PR #40 merged into
  P20; phase PR #41 carries the synchronized branch to develop after
  sync merge `6982ff2`.
- Ordered release-branch gates on `release/v1.1.0`: all six exit 0. Gate 1
  has 98 suites, 1,242 passed, 1 skipped; coverage is 95.96/92.01/98.01/97.62%
  overall, `src/data` 91.03/87.39/94.46/94.17%, `src/domain`
  96.95/92.85/98.80/98.32%, and `src/lib` 100%; Expo Doctor is 21/21.
- Commit-subject enforcement is active: the POSIX hook requires supported
  Conventional Commit types and rejects placeholders. Its reason is to keep
  scope explicit and unrelated changes separate. Enable it with
  `git config core.hooksPath .githooks`; hook and documentation tests pass.
- Release 2 code changes are complete: recurrence-aware income summaries and
  editable non-due rows, verified persistence-source precedence, shared paid
  sync/Undo, capped Entries schedules, and the restored aggregate Pace graph
  without the stacked bar. The owner reported N39-N43 Pass and the checklist
  records those results. Device model, Android version and tester fields remain
  blank. P28-F release preparation and integration are complete on
  `release/v1.1.0`; v1.1.0 is published with the required README Download
  parity, release notes and build-history record. The owner-approved
  `preview` profile and reused versionCode 1 exceptions are documented.
- CR-124 historical APK profile documentation: v1.0.0 and v1.1.0 published
  release notes and release-history records are updated to explicitly identify
  their direct APK downloads as preview build APKs (built with EAS `preview`
  profile and versionCode 1) rather than production builds, while v1.1.1 and
  v1.2.0 distribute production `android-apk` builds with incremented version codes.
- P28-E archive evidence: 337 direct plus 175 date-fallback mappings; zero
  unmapped hashes, 512 unique original commits, and 131 synthetic archive
  commits. Its tree matched `main` at the original verification point; the
  current archive tree is an older snapshot, not the current `main` tree. The
  later route-diagnostic and ledger revisions are outside the read-only
  snapshot. Full details are in
  [PROGRESS.md](../PROGRESS.md).
- P28-F-R3-R2 corrected historical downloads: the v1.0.0 asset is now
  `WealthWise-android-v1.0.0.apk` at its version-specific URL, and the GitHub
  release body matches the canonical checksum-free note. The former generic
  v1.0.0 URL returns 404; the versioned URL returns HTTP 200 with its expected
  size.
- P28-F-R3-R3 names the current v1.1.0 APK
  `WealthWise-android-latest-v1.1.0.apk`; its README/note/release-body links
  and release-history entry match. Both latest-route and versioned v1.1.0
  links return HTTP 200 at 112,147,677 bytes; v1.0.0's versioned link returns
  HTTP 200 at 112,133,413 bytes. The changes reached `main` and `develop`
  through PRs #21-#25: task to P28, P28 to develop, develop to
  `release/v1.1.0`, release to main, then main back to develop. Remote trees
  for main, develop, release and P28 are identical; the tag was not
  changed.
- P29-O-R1 closes the only uncompleted P29 implementation row. The
  proposed ledger-only migration was explicitly cancelled as unnecessary;
  P29-O1's accepted unified holding workflow remains. P29 is 41/41 after
  the close-out. The owner reports P29-O1's physical-device checks passed on
  2026-11-11.
- The owner directed deletion of local `codex-changes` (`d033d6a`). Its
  October schema-v2 loan/liability alternative is stale against schema v23,
  modifies the protected Home screen, includes generated coverage and has
  unsafe migration behavior. It was never merged; nothing is to be ported or
  pushed.
- Protected hashes reverified with `git hash-object`: Budget
  `b60f77af4f76d47f2cee07393fe9d8f3fa6bd04c` and Home
  `d3d1e465fe9f5d238d338afeb033e2a54889ddc6`. Current values and
  device/release follow-ups are recorded in [open-items.md](open-items.md).
- Phase tag targets `phase-28-complete` and `phase-29-complete` remain behind
  the latest commits on their phase branches. The owner directs retaining
  these historical tags; they were not moved.
- Branch audit (2026-11-08): the chronological PR path carries the task
  correction through P28, develop, the release branch and main, then
  back-merges main into develop. The relevant branch refs are verified in the
  GitHub PRs. The v1.1.0 tag points to the verified EAS source commit and its
  GitHub release is published. `phase/25-release-and-backups` remains outside
  the Release 2 chain; `history/by-phase` is a read-only archive. P28-E's
  final-verification commit `72fb325` is preserved by P28-E-R2, with its
  stale status edits reconciled instead of merged verbatim. The earlier note
  that `codex-changes` awaited a safe port is superseded by the owner's
  2026-11-11 decision: the branch was deleted, no work is to be ported, and no
  unsafe branch content was pushed.
- P28-F-R2 contributor-credit correction and owner-reported device results
  are integrated through PRs #1-#3. P28-F-R2-R1 audit records use PRs #4-#7
  to follow task -> P28 -> develop -> release -> main -> develop.
  P28-F-R3 published v1.1.0 after the owner uploaded the verified APK; PRs
  #11-#15 complete task -> P28 -> develop -> release -> main -> develop.
  The remote trees for main, develop, release/v1.1.0 and P28 are
  identical; the tag remains at the verified build source.
- P29-O1-R2 and P29-W-R2 align recurring-asset and liability completed/pending
  month counts in two-column summary cells and sort pending schedule rows with
  dated entries (newest first). Route regressions pass at font scales 1.0,
  1.3 and 2.0; all six ordered gates exit 0. Gate 1 on the reopened P29
  branch: 98 suites, 1,242 passed, 1 skipped; coverage is
  95.96/92.01/98.01/97.62% overall, `src/data`
  91.03/87.39/94.46/94.17%, `src/domain` 96.95/92.85/98.80/98.32%, and
  `src/lib` 100% in all measures. No schema change. Task commit `601a731` and
  P29 merge `22a0ec4` are included in GitHub main/develop through the
  Release 2 PR chain. Physical-device verification was pending at that time;
  the owner later reported it passed on 2026-11-11.
- Corrected the five historical checkpoint commit subjects and force-pushed
  the rewritten `main` history to `origin/main` with explicit owner
  authorization. Replacement commit IDs, unchanged tree verification, and
  remote tip are recorded in [PROGRESS.md](../PROGRESS.md). The published
  `v1.0.0` tag was later aligned with the verified EAS build source under the
  explicit P28-C-R3 approval; details are in [PROGRESS.md](../PROGRESS.md).
- The two v1.0.0 release-documentation message corrections and their
  release-folder follow-up are included in the rewritten, pushed `main`
  history; details are recorded in [PROGRESS.md](../PROGRESS.md).
- Release-management documentation is present under `docs/releases/`:
  reusable workflow prompt, configuration, release history and
  `published/v1.0.0.md` record.
  The v1.0.0 GitHub Release was published on 2026-11-07 and its release URL
  is verified. The tag was aligned to the verified build source in P28-C-R3.
  The process requires verified changes and explicit
  publication approval. The release README now gives separate prompts for
  preparing an unpublished draft and publishing only after approval.
  See the release publication entry in [PROGRESS.md](../PROGRESS.md).
- P28-B first-release metadata is aligned to version 1.0.0. The v1.0.0 GitHub
  Release and APK are published; the public links, EAS build and approved
  remote tag alignment are verified in P28-C-R3. The GitHub release body's
  stored `targetCommitish` still shows the original target because no release
  edit was made.
- Current schema version: v24 (`SCHEMA_VERSION` in `src/domain/schemas.ts`);
  P20-W-D3 added the v23→v24 migration. Earlier P29-AB work described below
  introduced schema v22.
- P29-AB is complete. Budget income recurrence supports monthly, quarterly,
  half-yearly and yearly frequencies, with a required first-due month for
  non-monthly items. Migration v21-to-v22 defaults existing income monthly
  and the strict backup schema accepts the additive fields. The owner changes
  remain preserved: Insurance card and Transactions available-balance have no
  restored bottom border/divider. Recurring investment actions are
  "Stop investment" and "Resume investment".
  Real Gate 1: 91 suites passed, 1193 tests passed, 1 skipped. Coverage:
  all files 95.90% statements, 91.89% branches, 97.75% functions, 97.57%
  lines; `src/data` 90.63/86.95/93.07/93.92; `src/domain`
  96.96/92.82/98.79/98.31. Gates 2-6 passed: TypeScript, lint (one warning),
  Expo Doctor 21/21, and Android/iOS exports. Final implementation commits:
  `df7c109`, `6515c57`, `38a823d`.

- P28-A initial release preparation is complete through the report, metadata update,
  and release checklist. Report commit `fbdcbac` records source-backed release
  readiness, permissions, storage, audit and migration evidence. Its initial
  `0.2.0` metadata was later revised by P28-B to the stable `1.0.0` release.
  Metadata commit `41c4617` updates the changelog and README audit/license
  claims. Current EAS build commands and checklist are in
  [build-config.md](../releases/build-config.md). Home and Budget remain
  protected and unchanged.

- P28-C release organization and build management are complete. The reusable
  release-notes template, EAS profiles/version identifiers, build history,
  release approval rules and committed draft workflow are documented under
  `docs/releases/`. P28-C-R2 records the v1.0.0 APK asset and download details;
  P28-C-R3 verifies the public links, EAS artifact and approved tag alignment.
  An earlier owner checklist marked all 43 rows Pass; subsequent Release 2
  verification superseded N39-N43, which the owner has now reported Pass again.
  No build, submission, GitHub release-body edit or branch push was made in
  that earlier task.

- P27-A cleanup is complete. Report-only commit `b805fb1`; implementation
  commits are `a8a2d78` (dead code), `61714ec` (dependencies), and
  `dd0c930` (robust schedule benchmark). Final Gate 1 has 91 suites and 1192
  tests (1191 passed, 1 skipped). All six gates passed after each cleanup
  implementation commit. Coverage remains above thresholds:
  `src/data` 749/798 lines/780/896 branches; `src/domain`
  3549/3609/3480/3747; `src/lib` 107/107 and 126/126. Protected Home and Budget
  files remain unchanged. The inventory is summarized in [PROGRESS.md](../PROGRESS.md);
  generated report files are not tracked.
- P26-A accessibility/performance audit and fixes are complete. The report
  was committed first as `cfbe023`; implementation and regressions are in
  `d4071a5`, `f59b01a`, and `08b3992`. Home and Budget source files remain
  protected and unedited. The bottom-tab fitting assertions were superseded
  by wrapping/scaling assertions. Final Gate 1 passed 93 suites with 1199
  passed tests, 1 skipped and 1200 total; all six gates exit 0. Fresh
  coverage is `src/data` 749/798 lines (93.86%), 780/896 branches (87.05%);
  `src/domain` 3549/3609 (98.34%), 3480/3747 (92.87%); `src/lib` 107/107
  lines and 126/126 branches (100%). Full P26-A evidence is in
  [PROGRESS.md](../PROGRESS.md).
- Historical P29-X/P29-AA context (not the current task): owner recurring-stop,
  foreclosure, and Home-only menu refinements complete.
  P29-Y Gate 1 repair complete; P29-X stop/resume implementation
  remains the latest product change.
  The recurring plan details and financial Summary now share one card on the
  investment entries screen; Stop/Resume is in the holding action row above the
  card. The owner's current edit has no Entries or Edit recurring plan control
  on the holding screen; removed screen data is not to be restored.
  P29-X introduced schema-v21 `stopDate`; plan schedules, pending items,
  Budget linked rows, reminders and goal projections share the inclusive cutoff.
  Stop/resume is one store write with Undo and does not change entries, value,
  returns or links.
  Verification: the real `npm test -- --coverage` run passed 92 suites with
  1194 passed tests, 1 skipped and 1195 total. The six-gate sequence is
  recorded in [PROGRESS.md](../PROGRESS.md).
  P29-AA repairs Emergency Fund link integrity without schema change. It
  clears a deleted plan's bucket and EF goal links in the same store write,
  and repairs valid and dangling linked holdings once during hydration while
  preserving full-value net-worth and goal behavior.
  P29-W implements early foreclosure for recurring liabilities.
  The report-only inventory was committed first. Schema v20 adds optional
  closure metadata; close, payment, optional charge and zero-balance settlement
  are one domain action/store write with one-step Undo. Closed loans are
  filterable, future dues disappear from shared projections, and only the
  closure note remains editable.
  P29-U's optional valuation metadata remains on schema v19; P29-W adds
  optional foreclosure metadata in schema v20. P29-T's atomic
  dated-entry adjustments remain in
  [PROGRESS.md](../PROGRESS.md). P29-R's separate
  schema-v13 backup dry-run remains complete.
  P29-O1 used the existing v18 holding model;
  manual and recurring holdings share Deposit, Withdraw and Entries actions,
  with a derived Opening row and an in-holding Recurring plan section.
  Displayed Invested is net of withdrawals and floored at zero; fixed-deposit
  restrictions and P29-H return/current-value logic remain unchanged. The
  P29-U's compatibility table and six ordered gates are recorded in
  [PROGRESS.md](../PROGRESS.md); the owner reports the physical-device checks
  passed on 2026-11-11, as recorded in [open-items.md](open-items.md).
  P29-Q is implemented after the owner approved Expo SQLite.
  Native Zustand AppData uses the SDK-57 SQLite key-value adapter with lazy
  migration from AsyncStorage; web and UI metadata remain on AsyncStorage.
  The full-fixture dev loader uses replace/Undo and reports save/replace and
  first-render time. Five-sample Node benchmarks and remaining device checks
  are in [PROGRESS.md](../PROGRESS.md).
- P29-M2 is complete. Policy payments store the exact due date settled; all
  due surfaces derive from `policySchedule`, Undo restores the payment and
  transaction together, and schema v17 migrates to v18 without changing
  legacy schedule outputs. P29-M2 supersedes the blocked P29-M.
  Findings and evidence are recorded in [PROGRESS.md](../PROGRESS.md).
- P29-O Step 1 report-only inventory is committed. P29-O1 supersedes its
  proposed schema-v19 model and delivers the accepted presentation/derived
  invested display on the existing holding model. P29-O-R1 closes the proposed
  migration under the P29-S owner decision; the original inventory remains
  historical. See [PROGRESS.md](../PROGRESS.md).
- P29-N remains complete. Transactions no longer shows the Review-month link;
  Budget's independent month routing and Home remain unchanged. The one-time
  reminders prompt is mounted inside `LockGate` and stores its handled flag in
  the existing metadata store, not AppData. The P24-A supersession is recorded
  in [PROGRESS.md](../PROGRESS.md).
- P29-L Insurance implementation and migration remain complete. Home was
  inspected read-only: it imports `policySummary` for its Insurance box and
  generic pending dues for Upcoming and due; it does not depend on cover goals.
  `app/(tabs)/index.tsx` remains user-owned and was not edited.
- P29 status: P29-O2 is Cancelled by the owner; P29-S, P29-T, P29-U,
  P29-V and P29-W are Done. P29-M is
  Superseded by P29-M2; P29-O is superseded by P29-O1/P29-S and closed by
  P29-O-R1. P29-O1 remains Done. P29-S makes no behavior or schema change.
  Includes P29-F2, P29-F3 and
  P29-F4. DEC-P29E-HOLDING-DELETE withdraws Undo after holding deletion; the
  retained same-write Budget unlink requirement is proven.
- Historical schema context: P29-X introduced schema v21. The P29-O2
  ledger-only v19 storage redesign was
  cancelled; P29-U uses v19 for additive optional valuation metadata.
  P29-W adds optional recurring-liability closure metadata in v20.
  P29-X adds optional recurring-stop metadata; P29-Z is documentation/ledger
  consistency and adds no behavior, schema, or UI source change.
  P29-L removes the retired coverGoals and policy
  coverGoalId data; P29-M2 adds PolicyPayment dueDate and supports migrations
  and backups through v17.
- Runtime: Node.js 26.13.0.
- The historical 2026-11-08 P28-C-R2/P28-A-R1 run had 91 suites and 1195
  tests (1194 passed; one opt-in stress benchmark skipped). P29-M2's
  1120-test run, P29-N's 1104-test run and P29-M's blocked reproduction remain
  historical records in [PROGRESS.md](../PROGRESS.md).
- CR-108 baseline: 101 suites, 1317 tests (1316 passed, 1 skipped) on
  2026-11-11; all six CR-108 gates exited 0.
- Test counts: 132 suites, 1740 tests (1,739 passed, 1 skipped) on
  2026-12-06.
- Latest validated run: 132 suites, 1740 tests
  (1,739 passed, 1 skipped) on 2026-12-06. Gate 1 coverage was
  95.80/91.75/98.15/97.44% statements/branches/functions/lines; all six
  gates exited 0. Gate 3 reported 34 warnings and no errors; Gate 4 passed
  20/20. Coverage and exact commands are recorded in [PROGRESS.md](../PROGRESS.md).
- All six P29-L gates exit 0: Jest coverage, TypeScript, Expo lint with zero
  warnings, Expo Doctor 21/21, Android export and iOS export. Exact commands
  and exit codes are in [PROGRESS.md](../PROGRESS.md).
- All six P29-N gates exit 0 in the required order. Fresh P29-N coverage was
  generated after deleting `coverage/coverage-final.json` and measured from
  the regenerated file with `istanbul-lib-coverage`, grouping source by
  immediate `src/` directory: `src/data` 660/699 lines (94.42%) and 700/795
  branches (88.05%); `src/domain` 3182/3232 lines (98.45%) and 3130/3361
  branches (93.13%); `src/lib` 107/107 lines and 126/126 branches (100%).
  Per-file branches: `src/domain/budget.ts` 770/849 (90.69%) and
  `src/data/createAppStore.ts` 73/84 (86.90%); configured thresholds pass.
  Full test, assertion-count and gate details are in [PROGRESS.md](../PROGRESS.md).
- Fresh P29-L coverage was generated after deleting the prior
  `coverage/coverage-final.json`, then measured from the regenerated file with
  `istanbul-lib-coverage`: files were grouped by immediate `src/` directory;
  line coverage counts executable source lines and branch coverage counts
  branch arms. `src/data`: 660/699 lines (94.42%), 700/795 branches (88.05%);
  `src/domain`: 3186/3236 lines (98.45%), 3132/3363 branches (93.13%);
  `src/lib`: 107/107 lines and 126/126 branches (100%). Per-file branch
  coverage: `src/domain/budget.ts` 770/849 (90.69%) and
  `src/data/createAppStore.ts` 73/84 (86.90%); configured thresholds of 90%
  and 85% are satisfied.
- `npx expo lint` exits 0 with zero warnings and no eslint-disable comments
  added.
- The P29-K assertion audit compares `d8af3f5` with the final worktree:
  630 to 651 `expect(` occurrences (+21, -0, net +21) across four changed
  test files. The two updated memory/ledger expectation values are documented
  as data/count replacements in [PROGRESS.md](../PROGRESS.md); no assertion
  was weakened.
- The P29-F4 assertion audit compares 531d659 with its audited worktree:
  2050 to 2184 `expect(` occurrences (+134); 41 removed expectation lines are
  documented replacements, not removed-only assertions.
- The P29-J final assertion audit compares 337fcc5 with HEAD: the two changed
  test files remain at 169 total `expect(` occurrences (0 added, 0 removed,
  0 net); the modified expected ledger counts and P29-J coverage are recorded
  in [PROGRESS.md](../PROGRESS.md).
- The P29-L assertion audit compares inventory commit `8255857` with the final
  task changes: 2513 to 2430 `expect(` occurrences (18 added, 101 removed,
  net -83) across the changed test files. All removed/replaced assertions and
  reasons are listed in [PROGRESS.md](../PROGRESS.md).
- The P29-M store-level reproduction recorded one persisted write and correct
  PolicyPayment/linked-transaction data before failing its expected next-slot
  assertion (`2026-12-07` expected, `2026-11-07` received). The temporary test
  was removed; repository tests are not left failing. No P29-M behavior tests
  or six gates were run after the schema blocker was established.
- P29-M2's fresh coverage, per-file assertion audit, exact six gate exit
  codes, acceptance-test names, and device checks are recorded in
  [PROGRESS.md](../PROGRESS.md). Fresh directory coverage: `src/data`
  680/721 lines (94.31%), 722/821 branches (87.94%); `src/domain` 3195/3245
  lines (98.46%), 3137/3369 branches (93.11%); `src/lib` 107/107 lines and
  126/126 branches (100%). Per-file branch coverage: `src/domain/budget.ts`
  770/849 (90.69%) and `src/data/createAppStore.ts` 73/84 (86.90%).
- The prior Gate 1 timeout output is unavailable and cannot be quoted. The
  final fresh full run passes; see the ledger for the historical isolated-run
  information and the preliminary TypeScript correction.
- Coverage and UI tests are simulated and distinct from device evidence. The
  owner reports all listed physical-device checks passed; see
  [open-items.md](open-items.md) for scope and provenance.
- Encrypted backups protect exported files only. On-device data remains
  unencrypted; app lock is not encryption. A lost passphrase is unrecoverable.
- The ledger at [`docs/PROGRESS.md`](../PROGRESS.md) is the source of truth
  for decisions, status, acceptance evidence, gates and device checks.


## Earlier reconciliation (2026-11-22, snapshot exported 11:12:56 IST)

- `develop` is `b3fa175b999f3ae62e2b099a412f5a9e9da5f0db`; `phase/20-budget` is
  `4ee154bab1cbc9b0b491b87c2f8bfb5a843dca7b`. D3 task tip
  `5424171b5eee69dc70606c8664da2e2f5c3f2e71` and both remote branch tips have
  tree `e56c0b89c671ff3c23bdd96886bfd2d8090f45cc`. Schema v24 and
  `.premigration.v23` migration/archive handling are present.
- Snapshot contains 183 PRs, zero open PRs and zero issues. #39 is closed
  unmerged; every other PR number from #1 through #183 is merged. The remote
  branch snapshot contains 42 refs: phase branches are retained and merged
  task branches are absent. There are 51 tags; the four `v1.*` release tags
  match `docs/releases/release-history.md`. GitHub lists v1.2.0 as latest,
  published 2026-11-10T20:38:40Z, consistent with the release history.
- PR #181's corrected body and comment #7067953238 are confirmed; PR #179's
  Gate 4 comment #7067676816 is confirmed. Both failed PR-create attempts and
  the owner Gate 4 outputs are documented in the ledger from the reconstructed
  terminal paste and supplied capture files. The 00:29 phase exit remains not
  captured; 00:51 develop and 01:17 D3 task runs exited 1 (20/21; six SDK 57
  patch mismatches).
- Current documentation-task Gate 1 passed: 105 suites, 1,437 passed, 1
  skipped (1,438 total); focused docs/ledger/memory checks pass (3 suites,
  37 tests). Gates 2–3 and 5–6 exit 0. Gate 4 was invoked once in the previous
  run but did not return a captured code; it was not rerun. Protected-file
  hashes match `docs/memory/rules.md`.
- Device checks O61–O74 remain Not run. Owner still needs to perform those
  checks and push/open/merge this documentation task through its task PR and
  documentation-to-develop PR, then run CM-2. P20-A-R3's exact device
  reproduction remains unknown.


## Current reconciliation (2026-11-22, snapshot exported 11:39:32 IST)

- PR #184 merged the remote task branch into `documentation` at
  `6c69977fa12bfeb3c979ee6fd415df7deaaf1dea` at 11:34:08 IST / 06:04:08 UTC;
  `mergedBy` is `sahilsheikh-dev`. PR #185 merged `documentation` into
  `develop` at `a946baff7793e7485b54cb363048f7906983574c` at 11:34:59 IST /
  06:04:59 UTC; `mergedBy` is `sahilsheikh-dev`. `origin/develop` agrees with
  the snapshot develop SHA.
- PR #184's head OID is `c14fc2a420f0efc791813ab5cc2f42d0a15ef5fc`;
  `origin/documentation` is `6c69977fa12bfeb3c979ee6fd415df7deaaf1dea`. Exact
  push actions/times are not in the terminal recording; remote refs and PR
  head OIDs establish the published tips. Correction (2026-11-22): this refers
  to the 2,188-byte script(1) recording; reconstructed terminal paste records
  `documentation` pushed at 11:33:08 IST and the task branch at 11:33:15 IST,
  plus PR #184/#185 and CM-2. The script log itself is incomplete and does not
  contain those commands.
- The `script` log records a session from 11:13:17 to 11:37:46 IST but contains
  no Git/PR commands. `gate4-develop-after185.txt` shows 20/21 and the six
  known SDK 57 patch mismatches; no exit code is printed, so Gate 4 exit is
  not captured. Correction (2026-11-22): this is true of the output file; the
  reconstructed terminal paste shows exit 1 at 11:40:11 IST, while the file
  has no exit code because the command had an unterminated quote. This agent
  continuation performed no network action.
- The repository contains 187 PRs, zero open PRs and zero issues; #39 remains
  the only closed unmerged PR. PR #186 merged `task/docs-device-checklist-by-release`
  into `documentation` at `001df8b812e0b2c990137f22747be4d0e5cfd2a1` at 12:42:48 IST;
  PR #187 merged `documentation` into `develop` at `aeacbfd65e74d0cc5428a9b2460864223e7d9cc6`
  at 12:43:16 IST. Local `develop` and `origin/develop` match at `aeacbfd65e74d0cc5428a9b2460864223e7d9cc6`.
  Gate 4 exits 0 (21/21 checks passed, no issues detected). The prior Gate 4 exit 1 exception on six SDK 57 patch mismatches was cleared by task cleanup-expo-sdk57-patch-align.
  Device checklist is merged to `develop` (78 rows, release gate rule).
  The owner reported physical-device validation for O61–O74 on 2026-11-22 as Pass.
  All 78 rows in the device checklist now Pass; the release gate is unblocked.


## Current task — CR-119 device checklist by release (2026-11-22)

- Branch: `task/docs-device-checklist-by-release`; local task base is sync
  commit `25c7b29d8fc3a2e7e6ecfe1660b6b9f32e385098`. Test-first commits are
  `1d9b574` (expected failure on old versioned H1), `9864859` (pin all 78
  original IDs), `7221ba5` (CR-119/policy regression), `c7eb5e1` (range punctuation correction), and `26f7a92` (full shared wording checks).
- The checklist now has Next release O61–O74 first, then published v1.0.0,
  v1.1.0, v1.1.1 and v1.2.0 sections in ascending order. Every check row's
  ID, Test, Result and Notes matches the pre-change baseline by ID. The
  v1.0.0, v1.1.0, v1.1.1 and v1.2.0 assignments follow release-history dates,
  tags and ledger entries; none is uncertain.
- The release gate blocks release work for every non-Pass row in every section.
  O61–O74 remain Not run and block the next release. No owner waiver is
  recorded. Focused ledger suite passes after the checklist and gate changes.
- Final six gates: Gate 1 exit 0 (105 suites, 1,439 passed, 1 skipped); its
  initial Watchman attempt exited 1, then passed with `--watchman=false`. Gates
  2–3 exit 0. Gate 4 is not captured because local-only forbids network; the
  supplied post-#185 owner output is 20/21 with six known SDK 57 patch
  mismatches, but no exit code was captured. Correction (2026-11-22): no exit
  code appears in the output file, but reconstructed terminal paste shows
  owner-run exit 1 at 11:40:11 IST. Gates 5–6 exit 0. All six
  protected-file hashes match; `package.json`, `package-lock.json` and
  `app.json` have no diff against `develop`.
- This is local-only work: no network, push, PR, merge, release, tag or build
  was performed. Device checks O61–O74 remain Not run and block the next
  release.


## Current task — DOCS-R8-LOG-CORRECTIONS (2026-11-22)

- Branch: `task/docs-device-checklist-by-release`; expected starting HEAD
  `a914ab17b8768465cb91245dbefec0b5ddcd19e8`. Corrected the Owner-run actions
  log with reconstructed terminal evidence and the refreshed remote snapshot.
  The script(1) recording is incomplete: its 2,188 bytes contain shell start,
  prompt and exit only; reconstructed segments 7–8 contain the pushes, PR
  operations, CM-2 and Gate 4 absent from that recording.
- The supplied PR snapshot and reconstructed terminal paste agree on PR #184/#185
  merges and branch state. CLI prompt observations may occur after snapshot API
  `createdAt`/`mergedAt`; the ledger keeps snapshot timestamps authoritative
  and records terminal observations separately.
- Focused ledger/memory tests: 3 suites, 39 tests passed. Gate 1 exit 0 (105
  suites, 1,439 passed, 1 skipped); Gates 2–3 exit 0; Gate 4 not run locally
  because this task prohibits network access. The owner terminal paste records
  Gate 4 exit 1 at 11:40:11 IST / 06:10:11 UTC, 20/21 with six known SDK 57
  patch mismatches; the output file itself has no exit code. Gates 5–6 exit 0.
  Protected hashes match and package/config diff against `develop` is empty.
- Local only: no network, push, PR or merge. O61–O74 remain Not run and block
  the next release; owner PR flow remains pending.


## Current task — cleanup-expo-sdk57-patch-align (2026-11-22)

- Branch: `task/cleanup-expo-sdk57-patch-align`; standalone lifecycle: `cleanup`.
- Aligned Expo SDK 57 patch dependencies: `expo ~57.0.33`, `expo-constants ~57.0.24`, `expo-linking ~57.0.14`, `expo-router ~57.0.31`, `expo-sharing ~57.0.26`, `expo-sqlite ~57.0.5`.
- All six gates passed with exit 0; Gate 4 now passes with exit 0 (21/21 checks passed, no issues detected).
- Six protected-file hashes match. No application code or schema changed.
- Device checks O61–O74 remain Not run and block releases.


## Current task — docs-device-checks-pass-o61-o74 (2026-11-22)

- Branch: `task/docs-device-checks-pass-o61-o74`; standalone lifecycle branch: `documentation`.
- Recorded owner-reported physical-device validation Pass for checks O61–O74:
  - O61–O64: Searchable shared Dropdown keyboard usability, polite screen-reader announcements, clear tap target (44x44 pt), and font scale 1.3/2.0 layout (P20-S-R2).
  - O65–O68: Emergency Fund target edit/save, Undo toast timing, Home/Goals refresh, and font scale 1.3/2.0 layout (P21-F).
  - O69: Invest transaction neutral category and holding selection derivation (P20-W D1).
  - O70: Expense Budget category picker, derived section, and custom category entry (P20-W D2).
  - O71: Custom earned-income type entry, trimming, persistence, and reopening under schema v24 (P20-W D3).
  - O72: Transaction form scrolling, validation, category picker, and font scale 1.3/2.0 layout (P20-W).
  - O73: Spend/Invest/Income item edit/delete persistence across single/following scopes and device restart (P20-U-R1).
  - O74: Linked one-time savings Budget item marked Paid from Transactions, holding deposit, Budget actual, and Undo (P20-A-R3).
- Device model, OS version, and tester details were not supplied and remain blank.
- All 78 rows across all 5 sections of the device checklist now Pass.
- The release gate is unblocked for candidate builds.


## Current task — docs-device-checklist-metadata-rules (2026-11-22)

- Branch: `task/docs-device-checklist-metadata-rules`; standalone lifecycle branch: `documentation`.
- Recorded physical device metadata across all 5 sections of `docs/releases/device-test-checklist.md`:
  - Device model: `realme Narzo 60 Pro 5g`
  - Android version: `15 Vanilla Ice Cream`
  - Tester: `sahilsheikh-dev`
  - Dates: `2026-11-22` (Next release), `2026-11-07` (v1.0.0), `2026-11-08` (v1.1.0), `2026-11-09` (v1.1.1), `2026-11-11` (v1.2.0).
- Updated Notes across all Pass checks to record owner-reported physical-device verification as of the respective release date.
- Updated device checklist maintenance rules across all policy documents (`device-test-checklist.md`, `rules.md`, `AGENTS.md`, `README.md`, `RELEASE_PROMPT.md`, `release-config.md`, `build-config.md`) requiring agents to prompt the owner to confirm all metadata fields (Device model, Android version, Tester username, and Date) with suggestions based on previous releases data before making changes.


## Current task — P7-plan-cloud-backup (2026-11-22)

- Branch: `task/P7-plan-cloud-backup`; phase branch: `phase/07-cloud-backup`.
- Recorded Phase P7 — Cloud Backup (Google Drive) as Planned across repository ledgers, memory, and roadmap under Rule R7 (empty slot adjacent to P6 Backup & Security).
- Planned subtasks (all Planned; Evidence: not started):
  - P7-A: Research Google Drive REST API (v3) appDataFolder scope, Expo SDK 57 Google OAuth2/Sign-In integration, and background scheduling (expo-background-fetch / Android WorkManager) with Wi-Fi gating.
  - P7-B: Pure domain model for cloud backup scheduling (frequency: daily / weekly / monthly / manual, retention policy, zero-knowledge local passphrase encryption before upload).
  - P7-C: UI & settings in Backup / Security screen (Connect/Disconnect Google Drive, last backup status/timestamp, frequency picker, Wi-Fi only toggle, "Back up now", and "Restore from Google Drive" flow).
  - P7-D: Deterministic demo data, offline fallback, token revocation handling, unit tests, and device checklist rows.
- Planning-only task: no application code, no dependencies, no schema change.


## Current task — P43-B-delete-non-release-tags (2026-11-22)

- Branch: `task/P43-B-delete-non-release-tags`; phase branch: `phase/43-lifecycle-and-transaction-planning`.
- Executed P43-B per explicit owner approval: deleted all 47 non-release and legacy phase tags locally and on remote `origin`, keeping exclusively the 5 verified release tags (`v1.0.0`, `v1.1.0`, `v1.1.1`, `v1.2.0`, `v1.3.0`).
- Updated Rule R3 across `AGENTS.md`, `docs/memory/rules.md`, and `docs/PROGRESS.md` to establish that only `vX.Y.Z` release tags are maintained in the repository and non-release tags are prohibited.
- Updated `PROGRESS.md`, `open-items.md`, and `progressLedger.test.ts`.

- **CR-236 (`#852`, 2026-12-06) — Complete: consolidate date-based PR and issue milestone correction (`documentation`).**
  Live PR inventory: 514 PRs, 23 `Planned`, 0 unassigned. PR #230 and
  #231 moved to `v1.4.0` using UTC date fallback. Live issue inventory:
  336 issues, 24 `Planned`, 0 unassigned. PRs #815–#819 and issue #814
  remain `Planned` because they completed after v1.5.0's exact
  `2026-12-05T14:31:54Z` publication. Post-v1.5.0 audit PRs/issues remain
  `Planned`; open and unmerged items remain `Planned`.
  Gates G1–G6 exit 0.
