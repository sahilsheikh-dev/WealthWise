# Changelog

All notable changes to WealthWise are documented here.
Update this file for every release: add the new version heading and confirmed release date, summarise verified changes from the approved release note, and commit the update with the approved release work before creating the GitHub Release draft. Never assign a version or date before the owner authorizes release-candidate preparation.

## [Unreleased]

- Replaced the Home and Transactions due-row action text with centered, accessible tick controls while preserving type-specific confirmation choices and Undo.
- Added an accessible top-right discard control to data-entry forms, reusing the existing unsaved-change confirmation and leaving Save behavior unchanged.
- Limited successful backup-import Undo availability to 24 hours, including app restarts and the exact expiry boundary, without changing restored data.
- Fixed strict backup validation rejecting the optional nonnegative holding `unitCount`; exported backups now preserve it without weakening validation or changing schema v27.
- Consolidated the remaining date-based PR and issue milestone correction: PRs #230 and #231 moved to `v1.4.0` using exact UTC fallback timestamps; PRs and issues completed after v1.5.0, open items, and unmerged work remain in `Planned`.
- Consolidated the remaining GitHub issue milestone audit: moved nine closed, implemented issues to their verified published release milestones and retained 22 open or post-release/unimplemented issues in `Planned`.
- Consolidated the remaining GitHub PR milestone audit: 109 PRs were assigned to their verified published release milestones using PR/repository evidence or the owner-authorized merge-date fallback, and 21 merged-after-v1.5.0, closed-unmerged, or unresolved PRs remain in `Planned`.

## [1.6.0] - 2027-01-02

### New Features
- Added opt-in foreground shake quick capture and external Android quick-capture shortcuts.
- Added UPI payment sharing and local receipt-image loading in the transaction form.
- Simplified recurring investment scheduling to one Start date and streamlined valuation methods.

### Improvements
- Improved create-flow dropdown defaults, Settings and form controls, date/time pickers, sorting, and screen presentation.
- Improved Google Sheets, Budget attribution, numeric input, recurring schedules, maturity handling, and backup-import behavior.
- Improved Android transaction-detection parsing, offer filtering, draft hydration, and notification review handling.

### Fixes
- Fixed pre-migration v24-v27 storage upgrades and recovery diagnostics.
- Fixed repeated and unresolved Android Quick-add notifications.
- Fixed image-only and image-plus-text Android receipt sharing.
- Fixed legacy valuation migration to the v28 schema and Emergency Fund/asset presentation edge cases.

## [1.5.0] - 2026-12-05

### New Features
- Added opt-in per-item carry-forward for recurring monthly Budget expenses: each month derives available funds from the unchanged base plus prior positive unused balance, and shows carried amounts in Budget and Transactions (`P20-AC`, schema v26).
- Added configurable Budget-item recurrence intervals in days, weeks, months, or years, with deterministic anchored schedules, per-occurrence pending rows, month-end clamping, and accessible interval controls (`P20-V-R1`).
- Aligned recurrence and start-month choices across Income, Investments, and Expenses; Income now supports deterministic custom intervals, and **Only once** applies only to its selected month without a scope prompt (`P20-V-R2`, schema v27).
- Added the Spending Heat Map (`app/spending-heatmap.tsx`) with two full-width rows of equal-width **All/Income** and **Investments/Expenses** controls, distinct overlapping activity colors without double-counting linked holding entries, month/year selection and an accessible calendar icon to return to the current month. Removed month summaries, peak controls, and the intensity legend while retaining accessible day detail (`P44-C-R2`).
- Added a skippable multi-step first-login setup flow (`app/onboarding.tsx`, `app/first-login-setup.tsx`): collects Name only (no income alongside Name), offers Backup restore directly during onboarding (routing straight to Home and skipping remaining setup), and offers optional initial setup for Budget (with monthly income entry), Assets, Liabilities, Goals, and Insurance (`P45-C`). Removed remaining `settings.monthlySalary` dependencies from Emergency Fund and Liabilities calculations (Liabilities now falls back from earned-income transactions to budgeted monthly income) while preserving v1–v24 backup-import compatibility (`P45-B`).
- Added reusable theme- and reduced-motion-aware `Skeleton` loaders (`src/components/Skeleton.tsx`) for genuine asynchronous loading states (`app/_layout.tsx` hydration, `app/reminders.tsx`, `app/backup.tsx`, and Android `app/transaction-detection.tsx`), preserving explicit error/empty states and zero flashes on synchronous store reads (`P38`).
- Reordered bottom navigation tabs to **Home, Goals, Budget, Transactions** on Android and iOS (`src/components/ui.tsx`, `app/(tabs)/_layout.tsx`) while preserving tab behavior and navigation state.
- Opt-in Android notification-based transaction detection (`Transaction detection` screen): includes in-app prominent disclosure, user-selected source apps, local-only in-memory parsing without raw-text storage or SMS permissions, duplicate/7-day draft expiry, dynamic credit/debit/Investment categorization, foreground review, and privacy-safe background `Review` notifications (Android only; iOS uses manual entry).
- Added "Automatically detect transactions" setup and live status entry points on Home and Transactions, showing accurate setup/permission states (`Not set up`, `Notification access needed`, `Notification permission needed`, `Enabled`, or `Unavailable on iOS`) and routing directly to `Transaction detection`.
- Added a dedicated `Settings` screen (`app/settings.tsx`) reached from a gear button in the Home header (replacing the three-dot menu), moved all global menu options and the transaction auto-detection control there, and hid non-Settings auto-detection entry points while detection is enabled.
- Added an `Import backup` / `Cancel` confirmation prompt immediately after selecting and validating/decrypting a backup file in `Backup and restore` (`app/backup.tsx`), warning that importing replaces current app data and updating preview action wording to `Import backup`.
- Added month and year selection to Transactions and Budget, preserving previous/next navigation, sorting, filters, empty states, and Budget's 24-month forward bound; replaced visible `Today` text with accessible calendar icons that return these screens and Spending Heat Map to the current month (`P20-AA-R1`, `P44-C-R2`).
- Revised transaction-detection review flow to open `/transaction-form` directly as a modal over the current screen on foreground detection or background notification tap, preserving Save/Dismiss/confirmed Discard semantics, and replaced the source-app list with a Play-policy-compliant searchable picker using scoped `<queries>` for verified payment apps and observed listener apps (without `QUERY_ALL_PACKAGES`).

### Improvements
- Reduced the Android Expo export from 15,741,806 to 10,992,395 bytes (30.17%) by loading only the four used Montserrat weights through individual package subpaths. Asset bytes fell from 10,180,747 to 5,439,799, while the Hermes bundle changed from 5,556,752 to 5,549,171 bytes. This is an Expo-export measurement, not an APK or installed-size claim.

### Fixes
- Improved Android transaction-notification parsing to retain valid amounts and
  available merchant, note, and date details; incomplete alerts are ignored.
  Transaction drafts open the editable form from the whole card without a
  separate Save button, and incorrect drafts can be removed with the discard
  icon (`P35-C-R11`).
- Hardened Android transaction-notification drafts to require clear evidence of a completed debit or credit with a positive amount, and improved live draft review in Transactions with editable Save and confirmed discard actions (`P35-C-R10`).
- Fixed first-login setup Budget income for months without a budget: creates the missing monthly budget snapshot without replacing existing month data, and keeps valid first-login Goals persistently saved after the form has been submitted (`P45-C-R1`, `#684`).
- Revised Transactions missing-link placement: kept header Filter, Heat Map, and Add actions, and moved the conditional labeled `Link missing transactions` action below search (`P20-AB-R1`, `#683`).
- Restored the Transactions header Add (+) action alongside Filter and Spending Heat Map by rendering all configured header actions (`P20-AB-R2`, `#715`).
- Fixed first-login Goal validation when linking an asset: a blank hidden Saved amount now defaults to zero, and linked asset references survive persisted-store reload (`P45-C-R1-R2`, `#716`).
- Revised Spending Heat Map: two equal-width rows, All overlap colors, investment-only holding entries, icon-only current-month navigation, and removed summary/peak/legend controls (`P44-C-R2`, `#680`).
- Separated recurring Liability loan-taking and EMI start dates while preserving legacy schedule behavior and backup compatibility (`P29-W-R3`, `#685`).
- Fixed one-time investment clearing to attribute the linked holding entry to its intended Budget line without adding a duplicate overview row, and made pending actions type-specific across Expenses, Income, and Investments (`P20-A-R4`).
- Fixed monthly Budget attribution for linked manual-holding deposits so payment updates the intended planned line instead of adding a duplicate holding row; persistence and schema v24 backup import remain compatible (`P20-A-R4-R1`, `#743`).
- Fixed Transactions to show undated one-time Budget income in its first due month as a Planned, actionable item without inventing a due date; dated and recurring income behavior remains unchanged (`P20-A-R5`, `#782`).
- Removed `Monthly take-home income` from the Settings Profile card (`app/settings.tsx`), made the user name editable inline with a top-right checkmark icon to save, and removed separate `Save` and `Cancel` buttons while preserving existing saved `settings.monthlySalary` data (`P35-C-R9`).
- Made the `Save` and `Cancel` buttons in Settings inline Profile editing (`app/settings.tsx`) equal half-width (`flex: 1` each) covering the full row (`P35-C-R8`).
- Replaced the `Edit profile` button in Settings (`app/settings.tsx`) with a top-right `edit-2` icon inside the Profile card (`P35-C-R7`).
- Replaced the Transactions header three-dot menu for missing linked transactions with a conditional header `link` icon opening `/link-missing` only while at least one missing-link transaction is available (`P20-AB`).
- Updated Settings (`app/settings.tsx`) and Transactions (`app/(tabs)/transactions.tsx`): removed the `Data & developer actions` section title, removed the separate Profile modal route (`app/profile-form.tsx`) while displaying and inline-editing user name and monthly income above Transaction detection in Settings without discarding data, and moved `Pending review drafts` from `Transaction detection` to `Transactions` (`P35-C-R6`).
- Hidden automatic transaction detection controls and entry points on iOS across Settings (`app/settings.tsx`), Home (`app/(tabs)/index.tsx`), Transactions (`app/(tabs)/transactions.tsx`), and `TransactionDetectionRuntime`, while keeping Android behavior intact and showing a graceful Android-only manual-entry fallback on `/transaction-detection`.
- Improved Android transaction-detection reliability (`P35-C-R4`): fixed backgrounded listener delivery (`onHostResume`/`onHostPause`), extracted `EXTRA_BIG_TEXT` / `EXTRA_TEXT_LINES` / `EXTRA_MESSAGES`, added `reviewLatest=1` draft hydration for native Review notifications and active-drain routing, pre-selected all verified payment and messaging source apps (including OEM SMS packages) on opt-in, and broadened local parsing for combined debit/credit UPI alerts, trailing/colon/verb-prefixed amounts, and real payments mentioning discounts.
- Fixed `undefined is not a function` when allowing payment reminders from the first-launch prompt or Reminders screen by removing unbound `this.ensureChannel()` calls in `reminderNotificationAdapter`, ensuring Android creates the `reminders` channel before requesting `POST_NOTIFICATIONS`.

## [1.4.0] - 2026-11-25

### New Features
- Dynamic asset valuation methods across one-time and recurring holdings: Manual, Interest-based (rate and compounding), Unit-based (auto-calculated units and total value), and Balance-based, with live form inputs and valuation updates.
- Dynamic Budget category filter in the Budget filter panel alongside `SortChip`, listing available categories (including custom categories) and persisting across month navigation.
- Goals filter panel with status (`All`, `In progress`, `Achieved`) and dynamic target-year filter chips alongside `SortChip`.
- Persistent per-screen sorting preferences across Transactions, Assets, Liabilities, Goals, and Budget.

### Improvements
- Upgraded runtime platform to Expo SDK 58 (`react-native@0.88.1`, `expo-router@~58.0.32`), resolving the `decode-uri-component` transitive advisory.
- Consistent filter panels across Goals, Assets, Liabilities, Transactions, and Budget without header filter-icon dot indicators.
- Non-intrusive SQLite fallback warning banner when storage falls back to AsyncStorage, accurately confirming preserved local data.
- Excluded development stress-data generators from production Hermes bundles while keeping Demo Mode intact.

### Fixes
- Renaming a Budget item or section across single-month or following scopes now updates linked transaction category names while preserving transaction amount, date, budget link, and custom user notes.
- Added explicit modal route registrations for `ef-allocation-form`, `holding-valuation-form`, `liability-closure-form`, `liability-closure-note-form`, and `recurring-plan-stop-form`, plus safe fallback handling for missing or invalid `wealthwise://` deep-link parameters.

## [1.3.0] - 2026-11-22

### New Features
- Searchable, categorized modal dropdown pickers across all forms with fast filtering, section grouping, and accessible live announcements.
- Custom earned-income categories in Budget Income and Transaction forms, persisted under schema version 24.
- Budget category and item sorting throughout the Budget tab, backed by a persistent SortChip filter control.
- Customizable payment dates and amounts when marking scheduled or budgeted items Paid, defaulting to today with single-write persistence.
- Link multiple one-time investment budgets to a single asset, tracking payments and budget actuals independently.
- Edit Emergency Fund target directly from its dedicated screen with immediate recalculation across Home and Goals.
- Scoped Transaction expense categories prioritizing user-created and applicable scheduled items.

### Improvements
- Keyboard-safe modal sheets and clear search controls meeting 44×44 pt tap targets.
- Streamlined dropdown search input without duplicate header titles.

### Fixes
- None.

## [1.2.0] - 2026-11-11

### New Features
- Real estate and Custom asset types, plus Custom liability types with validated custom names.
- One-time Budget items, income and insurance premiums scheduled for a specified first-due month; they run once and do not repeat.
- Completed loans and achieved goals appear in labelled, initially collapsed sections; existing filters remain available and the Emergency Fund goal stays pinned.
- About screen accessible from the Home menu, showing app and schema versions, license, project links, and the on-device data privacy statement. Check for updates opens the GitHub releases page.

### Improvements
- Stress-tier picker supports all four choices.
- Budget Overview removes redundant Pace and Over by/Left summary text while retaining the chart, table row, and accessible descriptions.

### Fixes
- None.

## [1.1.1] - 2026-11-09

### Improvements
- Shared dropdown and input controls display consistent titles.

### Fixes
- Marking a linked one-time savings item Paid now creates its holding entry; one-step Undo removes the linked changes.

## [1.1.0] - 2026-11-08

### New Features
- Aggregate actual-versus-planned Pace graph in the Budget overview.

### Improvements
- Completed and pending schedule counts in recurring investment and liability Entries.
- Paid history is collapsed by default; pending schedule rows stay visible and stop at maturity or the final EMI.

### Fixes
- Recurring income contributes to planned amounts and dues only in its due months.
- Paid recurring investment and liability dues update linked records together and support Undo.
- Edited financial values survive app restarts.

## [1.0.0] - 2026-11-07

- WealthWise 1.0 provides an offline-first overview of net worth, accounts, transactions, goals, Emergency Fund progress and recurring dues.
- Monthly Budget planning includes income entries with monthly, quarterly, half-yearly and yearly recurrence, first-due months, Received due tracking, projected cash flow and frozen month snapshots. Schema v22 migrates existing income entries to monthly recurrence.
- Investment tracking includes manual and recurring holdings, ledger entries, optional valuations, opening capital, portfolio returns and goal links. Recurring plans support inclusive stop dates and resume; liability details support EMI payment, early foreclosure and closed-loan filtering.
- Policy tracking includes editable policies and scheduled premium dues. Insurance, Transactions, Home, Budget, goal and Emergency Fund surfaces share validated linked records, one-step Undo and local persistence.
- Users can enable privacy-aware local payment reminders after an in-app prompt. Backups support warned plain export/restore and passphrase-protected encryption, with historical migration compatibility.
- Security hardening is accepted for this release; Expo SDK 57-compatible patch-level fixes for `npm audit --omit=dev` advisories were unavailable at release time.
