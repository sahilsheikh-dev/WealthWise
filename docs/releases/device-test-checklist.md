# WealthWise Android Device Test Checklist

## Next release device checks

Next release (TBD)

| Field | Value |
|---|---|
| App version | TBD (unassigned until release draft finalization) |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-12-19 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| O121 | Verify Android pending transaction drafts show the note first and the correct Credit/Debit direction, formatted amount, and date together without the source package ID or review hint; confirm the card still opens the editable transaction form and confirmed discard works. In Settings, verify the name or “Enter name” appears without section/name headings, options appear in the required order, Automatically detect transactions opens its settings, the enable/source-app controls remain available, search spans the card width, and Erase all data remains separate. | Pass | Owner-reported by user, 2026-12-08. |
| O122 | In Settings, verify the profile name and edit icon are vertically aligned; Security shows clear spacing above and below the 30-second/5-minute lock-delay dropdown; Backup and Restore shows clear spacing above Export and Import buttons; every label and supporting text remains vertically aligned with its switch. | Pass | Owner-reported by user, 2026-12-08. |
| O123 | Verify every toggle in Settings and shared Settings-style screens has the switch inline with and vertically centered against its label and supporting text, including Security, Reminders, Backup, and transaction-detection rows. | Pass | Owner-reported by user, 2026-12-08. |
| O124 | With synthetic data on Android, export a backup containing a holding at `holdings[9]` with a nonnegative `unitCount`; verify export succeeds, import validation succeeds, and the imported value is preserved. Confirm malformed strict holding data is rejected before a temporary file is created or shared. | Pass | P29-U-R3 / CR-242; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O125 | On Home and Transactions, verify pending/due rows show a vertically centered, accessible tick control instead of Paid/Received/Invested text. Confirm each type opens its matching Paid/Not paid, Received/Not received, or Invested/Not invested choices, and payment, cancellation, and Undo behavior remain unchanged. | Pass | P20-J-R1 / P20-L-R2, CR-243; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O126 | In add/edit forms, verify the top-right accessible cross closes a clean form directly, asks before discarding unsaved edits, keeps the form open on Cancel, and closes without saving on confirmation; verify Save remains unchanged. | Pass | P20-T-R1, CR-243; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O127 | After a successful backup restore, verify “Undo import” remains available for less than 24 hours and disappears at the 24-hour boundary, including after an app restart. Confirm the restored data remains unchanged after expiry and no restored data is reverted. | Pass | P6-A / CR-243; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O128 | On Home and Transactions, open a due confirmation with the tick and verify its accessible top-right close icon dismisses without recording payment while Paid/Not paid choices remain. On add forms, verify the discard cross remains; on edit forms with a top-left Back action, verify the redundant cross is hidden. | Pass | P20-T-R2 / CR-244; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O129 | On Home and Transactions, verify due/upcoming tick controls match in circular shape, 44-point target, grey icon, and vertical alignment. Confirm Paid/Not paid, Received/Not received, and Invested/Not invested choices, payment, and Undo behavior remain unchanged. | Pass | P20-J-R2 / CR-245 / #911; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O130 | Open add forms from add icons; verify the redundant app-header cross is absent when the form provides its own close/discard control, and that clean close and unsaved-change confirmation still work. Verify edit forms retain their top-left Back navigation without a duplicate cross. | Pass | P20-T-R3 / CR-245 / #912; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O131 | In Settings, verify the name remains in the same input box in view and edit states; initially it is non-editable, the pencil enables editing, and the tick validates/saves and returns it to non-editable. Invalid input remains editable; layout and accessible labels are unchanged. | Pass | P35-C-R15 / CR-245 / #913; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O132 | Verify add/new forms keep Back and use the top-right tick to save without a bottom Save button; edit forms keep Back and bottom Save, with existing delete controls unchanged. Verify paid/received/invested dialogs save from the top-right tick without bottom status/dismiss buttons, and the automatic-deduction review keeps top-right Discard and bottom Save only. | Pass | P20-T-R4 / #929; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O133 | In Assets, verify Total Invested, Total XIRR, Total Gain, and Total Overall are shown; confirm Total XIRR reflects the combined dated cash flows rather than an average of per-asset rates. Verify maturity and last-contribution dates appear only when supplied and align with the Gain/Absolute Return summary; no Goals count appears. | Pass | P29-U-R4 / #926; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O134 | In Backup & Restore, toggle Show/Hide on the export Passphrase field and Confirm passphrase field independently; verify each eye/toggle affects only its own field. | Pass | P25-B-R2 / #930; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O135 | In Emergency Fund allocation edit, open Link investments with many holdings and verify the list scrolls cleanly. In Goal form, open Link an asset and verify the popup matches Emergency Fund's centered modal with scrollable checkbox rows and Done linking investments button. | Pass | P9-A / #925; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O136 | With an unsaved/undiscarded detected transaction pending review, receive a second notification; verify both appear in Transactions, tapping the newer notification opens the newer transaction, and saving or discarding one affects only that transaction. | Pass | P35-C-R16 / #931; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O137 | In Budget, verify a December one-time item does not appear in January+, non-due recurring items do not show 'Next due' / 'Not due this month' or a Recurring income collapse toggle, sorting reorders items within each category only, and adding a new item skips the scope popup while editing a recurring item retains it. | Pass | P20-V-R3 / #944; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O138 | Create a yearly December income with a custom Income category (with or without a day); verify it appears in the due/payment section when due, and selecting built-in or custom Income/Expense categories in TransactionForm validates without showing 'Choose a category'. | Pass | P20-A-R6 / #945; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O139 | On add/new forms, verify the top-right save tick uses the circular 44pt icon-button shape with theme `primaryDim` background and `primary` icon color. On Home and Transactions due/upcoming payment popups, verify both the close cross (dismissing without recording) and the styled top-right save tick (recording the action) appear while preserving type-specific choices, payment semantics, and Undo behavior. | Pass | P20-T-R5 / #956; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O140 | In add-mode Goal and Emergency Fund allocation item forms, verify a close cross (`x`) appears at the top left, the styled save tick appears at the top right, no bottom Save button is shown, and validation, save, clean close, and dirty-form discard confirmation all work. | Pass | P20-T-R6 / #957; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O141 | In Assets, when aggregate XIRR cannot be calculated (e.g., undated manual holdings or < 365-day span), verify `Total XIRR` visibly displays `Unavailable` with accessible label `Total XIRR, unavailable`, and undated manual holdings do not distort aggregate XIRR alongside dated holdings. | Pass | P29-U-R5 / #958; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O142 | In Backup & Restore, verify the export Passphrase and Confirm passphrase visibility controls render an eye icon when hidden, reveal text and change to eye-with-slash (`eye-off`) when tapped, hide text again on re-tap, remain independent across fields, and preserve accessible Show/Hide labels and validation. | Pass | P25-B-R3 / #959; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O143 | In Goal and Emergency Fund allocation asset-link modals, verify a close cross (`x`) appears at the top left (discarding unsaved link changes), the styled save tick (`check`, `primaryDim`/`primary`) appears at the top right (applying selected links), and no `Done linking investments` button appears at the bottom. | Pass | P20-T-R7 / #970; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O144 | On Home, tap a due/upcoming payment tick and verify the popup shows only the top-left close cross (`x`) and top-right styled save tick (`check`) without bottom `Paid`/`Not paid`, `Received`/`Not received`, or `Invested`/`Not invested` buttons, while preserving payment and Undo behavior. | Pass | P20-T-R8 / #971; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O145 | In dev mode on Home, open the three-dot menu, tap `Load stress data (50y/100y/126y/dense)`, and verify the stress-tier selection dialog opens and lets you load a tier or cancel cleanly. | Pass | P29-Q-R2 / #972; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O146 | In dev mode in Settings, tap `Load stress data (50y/100y/126y/dense)` and verify the stress-tier selection dialog opens and lets you load a tier or cancel cleanly. | Pass | P29-Q-R3 / #980; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O147 | In Goal and Emergency Fund allocation asset-link modals, verify `Choose assets to link to this goal.` is removed in Goals, the goal/option title above the list (e.g., `Cash`, `Bank account`, `Home cash reserve`) is centered, and both asset-link modals share the same centered header title (`Link investments`), top-left close cross, top-right save tick, and row amount layout. | Pass | P20-T-R9 / #983; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O148 | (Superseded by `P7-E` / `#953`, which removed Google Drive backup.) | Pass | P7-C / P7-D (#285, #286); Drive backup removed under `P7-E` (#953); owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O149 | (Superseded by `P7-E` / `#953`, which removed Google Drive backup.) | Pass | P7-D / #286; Drive backup removed under `P7-E` (#953); owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O150 | In Settings (`Google Sheets sync`) and Backup & Restore (`Google Sheets integration`), connect a Google account via native Google Sign-In, create or select a spreadsheet, verify all financial tabs (`Dashboard` with charts and 12-month projections, `Transactions`, `Assets`, `Liabilities`, `Goals`, `Insurance`, `Budget`, `EmergencyFund`) populate without security/passphrase/SMS fields, and verify disconnecting leaves the spreadsheet untouched. | Pass | P7-E / #953; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O151 | With Real-time Sheets sync enabled, verify local saves succeed immediately offline and queue for retry when connectivity returns, external spreadsheet edits trigger the conflict popup (`Use Local` / `Use Sheet`), and importing from a Google Sheet opens the preview and 24-hour Undo flow. | Pass | P7-E / #953; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O152 | In Settings, verify only one `Backup and restore` row navigates to `/backup` (no redundant `Google Sheets sync` row). On Backup and restore, verify the `Google Sheets integration` section renders above both `Export` and `Import`. | Pass | P7-E-R1 / #1017; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O153 | In Backup and restore (`Google Sheets integration`), tap Share Script, deploy it as a Google Apps Script Web App (`/exec`) on a private Google Sheet, paste the `/exec` URL (and optional sync secret), connect, sync all financial tabs & Dashboard charts cleanly without a 400 error or OAuth login, trigger `Use Local` / `Use Sheet` conflict modal on external edit, import with 24-hour Undo, and verify disconnecting leaves the Sheet untouched. | Pass | P7-E-R2 / #1023; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O154 | In Backup and restore (`Google Sheets integration`), tap `Copy Script` and verify the complete `buildGoogleAppsScriptTemplate` (~2.8 KB) is copied to clipboard without truncation on Android/iOS; tap `Share .gs File` and verify `wealthwise-apps-script.gs` shares with the proper `.gs` filename; confirm the 5-step setup instructions render clearly. | Pass | P7-E-R3 / #1026; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O155 | Create three income items under custom category `Reimbursement` (`Health Reimbursement`: 2,000, `Exam Reimbursement`: 1,000, `Wifi Reimbursement`: 3,000), record 5,000 received on `Wifi Reimbursement`, and verify only `Wifi Reimbursement` shows 5,000 received and completed while `Health Reimbursement` and `Exam Reimbursement` remain unchanged (2,000 and 1,000 due); also verify Undo and same-category expense/investment items. | Pass | P20-V-R4 / #1032; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12). |
| O156 | With a large WealthWise dataset (e.g., multi-year `monthBudgets` or holdings/transactions >50,000 chars), redeploy the updated Apps Script (`Copy Script` / `Share .gs File`), sync to Google Sheets, verify sync succeeds without the 50,000-character cell error, verify `_DataChunks` and per-month `Budget` rows are populated, and verify Import Sheet restores the full dataset cleanly. | Pass | P7-E-R8 / #1053; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-14). |
| O157 | Export or sync a dataset containing `budget-income` and `budget-item` paid/received transactions (with composite colon `entryId`s like `income:YYYY-MM:<id>` / `budget:YYYY-MM:<id>:YYYY-MM-DD`), then run Import Sheet (and JSON backup import) and verify it validates and restores cleanly without `source.entryId` regex rejection. | Pass | P7-E-R9 / #1056; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-14). |
| O158 | With a Google Sheet whose `EmergencyFund` tab references a removed/stale holding ID in `efBucketLinks`, run Import Sheet and verify it repairs stale links cleanly and restores valid Emergency Fund links without `missing-ef-linked-holding` failure. | Pass | P7-E-R10 / #1059; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-14). |
| O159 | With `EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID` configured in a native build, sign in with Google, create or select a WealthWise spreadsheet (`drive.file`), sync financial tabs + formatted Dashboard (`PIE`/`COLUMN`/`BAR` charts, frozen headers, raw-table filters) while preserving unrelated user tabs, test offline queue/retry and conflict resolution (`Use Local`/`Use Sheet`), import back into WealthWise, and disconnect cleanly. | Pass | P7-E-R11 / #1062; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-14). |
| O160 | Sign in with Google (`drive.file` scope), verify first-time choices (`Select existing sheet`, `Enter sheet URL`, `New Sheet`, `Cancel`), verify returning sign-in auto-reconnects without re-prompting, verify `.xlsx` selection confirms and converts a copy while leaving the original `.xlsx` untouched, verify `Export backup` / `Restore backup` labels, and verify user `name` / `monthlySalary` / `theme` round-trip cleanly on Google Sheets restore without exposing credentials or security settings. | Pass | P7-E-R12 / #1065; owner-reported Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-14). |
| O161 | In Backup & Restore (`Google Sheets integration`), tap `Change sheet` when connected and verify the sheet-selection panel appears below the `Real-time Sheets sync` toggle, `Sync Now`/`Import Sheet`, and `Change sheet`/`Disconnect` rows; tap `Select existing sheet`, `Enter sheet URL`, and `New Sheet` and confirm every sheet row and action button (`Select existing sheet`, `Enter sheet URL`, `New Sheet`, `Refresh List`, `Cancel`, `Link Sheet`) renders with a clear bordered button style that stands out from the background. | Pass | P7-E-R13 / #1068; owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O162 | Verify right-side `×` clear button on all search fields (`SearchField` and `Dropdown`), directional `chevron-down`/`chevron-up` icons on expandable Liabilities/Goals sections, capitalized frequency/compounding dropdowns, `OptionalDateField`/`TimeField` pickers with unrestricted past/future dates across forms, Budget attribution when multiple items share a category and subcategory, and editing/deleting Budget-linked income transactions without the `Linked to another entry` dead end. | Pass | P18-R8 (#1071), P18-R9 (#1072), P20-V-R5 (#1073); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O163 | Verify Stop investment and Resume investment dialogs in Assets and Investment entries show a single Cancel button alongside the action (preserving Back/Cancel behavior), and verify all dropdowns and choice controls display capitalized first-character labels while preserving stored keys. | Pass | P18-R10 (#1079), P18-R11 (#1080); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O164 | Verify Google Sheets backup/export stores individual cell values without JSON strings across all tabs (`Transactions`, `Assets`/`AssetLogs`, `Liabilities`/`LiabilityPayments`, `Goals`/`GoalLinks`, `Insurance`/`PolicyPayments`, `Budget`, `EmergencyFund`), imports/restores and syncs all data + Profile cleanly (including legacy-sheet compatibility), and links/converts existing Google Sheets and `.xlsx` files in nested Drive folders as well as Drive root via **Select existing sheet**, **Enter sheet URL**, and **New Sheet** with `drive.file` and `drive.readonly` access without permission errors. | Pass | P7-E-R14 (#1081), P7-E-R15 (#1082), P7-E-R16 (#1089), P7-E-R17 (#1092); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O165 | Verify Google Sheets shows only `Sign in with Google` when disconnected, `Choose Sheet` + cross (`×`) `Disconnect` icon when signed in without a linked sheet, and `Change Sheet` + cross (`×`) `Disconnect` icon when linked (with no Excel/XLSX, `Enter sheet URL`, standalone `New Sheet`, or main `Cancel` controls); verify `Choose Sheet` / `Change Sheet` opens a popup listing only Google Sheets from Drive with search, radio buttons, `Link`/`Cancel` confirmation, and a top-right `+` icon button to create a new Google Sheet from a prepopulated editable name (`WealthWise Finance`). | Pass | P7-E-R18 (#1095); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O166 | Open Budget → Add income and Edit income, verify no bottom `Save` footer button is shown, and verify the top-right tick (`Save income`) icon saves new and edited income entries cleanly. | Pass | P20-V-R6 (#1098); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O167 | Open Home and verify the greeting with comma (e.g. `Good Morning,`) appears on the first line in smaller text and the user name (e.g. `Demo User`) appears on the second line in larger bold text. | Pass | P18-R12 (#1099); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O168 | Verify Google Sheets shows `Select Sheet` + `Disconnect` button when unlinked (and `Change Sheet` + `Disconnect` button when linked), and verify the `Select sheet` popup places the close (`×`) icon on the top-left, centered `Select sheet` title, `+` icon on the top-right, and the search bar aligned with the radio sheet options below. | Pass | P7-E-R19 (#1100); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O169 | In Budget → Add/Edit income, verify there is no Category/subcategory dropdown (`Salary`, `Other`, `Interest`, `Freelance`, `Rental`, `Custom`), and create an income item such as `Anand Returns` (10,000); in Add Transaction → Income, verify `Salary` is the one fixed item alongside created items like `Anand Returns` and `Custom`, record an `Others`/`Other` income and verify it stays under its own item without completing, partially satisfying, or creating entries for `Anand Returns`, and record `Anand Returns` (10,000) and verify it updates `Anand Returns` only. | Pass | P20-V-R7 (#1107); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O170 | In Backup and restore (`Google Sheets integration`), verify the `Google Sheets integration` heading appears only outside the card (no duplicate heading above `Syncs your financial tabs, …`); when disconnected, verify only the `Sign in with Google` button is shown without a `Not connected` box; when signed in without a linked sheet, verify the popup title shows `Select sheet`; when a sheet is linked and `Change Sheet` is tapped, verify the popup title shows `Change sheet`. | Pass | P7-E-R20 (#1108); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O171 | Record a deposit into a bank (`Savings account`) or `Cash` holding, a withdrawal from that holding, a one-time liability payment, a loan closure charge, and an insurance premium payment, then open Budget and verify bank/cash deposits appear under **Savings and Investments** (never Income), withdrawals never appear under **Savings and Investments**, liability payments and closure charges appear under **Debt repayments**, and insurance premiums appear under **Insurance**. | Pass | P20-V-R8 (#1113); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O172 | In Backup and restore (`Google Sheets integration`) when connected to a Google Sheet, verify the connection summary above `Real-time Sheets sync` shows `Connected: <spreadsheet name>.gsheet` and `Account: <email address>` with matching font style, without a separate `Spreadsheet:` line. | Pass | P7-E-R21 (#1114); owner-confirmed Pass on realme Narzo 60 Pro 5g (Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-18) per owner report. |
| O173 | Long-press the WealthWise launcher icon to verify the three App Shortcuts (`Add Expense`, `Add Income`, `Add Investment`) open `/transaction-form` with the matching preselected type behind `LockGate`; add and tap the `Add Transaction` Android Quick Settings tile to verify it launches `/transaction-form` behind `LockGate`; and enable `Quick-add notification` in Settings to verify the notification action opens `/transaction-form` behind `LockGate` and cancels cleanly when disabled. | Not run | P34-B (#438); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O174 | In Settings, enable `Shake to add transaction` (off by default), shake the device while WealthWise is active in the foreground to verify `/transaction-form` opens once without duplicating routes, and verify shaking while backgrounded, locked, or already on `/transaction-form` does not trigger. | Not run | P34-C (#439); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O175 | When adding or editing a recurring investment asset (`app/investment-form.tsx`), leave `Latest actual value` blank (including when `Actual value date` is populated or after clearing an existing value) and save; verify no validation error appears and the omitted value is treated as 0 cleanly. | Not run | P29-U-R6 (#1130); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O176 | Edit an existing recurring investment plan that already has recorded past deposits and change contribution amount, annual step-up, and/or annual return; verify the `Apply investment changes` popup offers `All investments` and `Future investments only` (and closing cancels without saving); verify `Future investments only` preserves past invested entries and linked transactions while updating future dues and asset details, and `All investments` updates past invested entries, linked transactions, future dues, and asset details. | Not run | P29-AC (#1132); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O177 | Share a UPI or card payment confirmation text (e.g., from Messages, a banking/UPI app, or `wealthwise://share-payment?text=...`) to WealthWise; verify `LockGate` is enforced when locked, `/transaction-form` opens with available fields prefilled (amount, notes, date, and identifiable category), all fields remain editable, nothing is saved automatically until explicit user confirmation, and OTP/CVV/MPIN shares are ignored. | Not run | P35-D (#1121); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O178 | With insurance policies (e.g., life-savings/ULIP/term-life) and holdings present, open Goals (`app/goal-form.tsx`) → `Link an asset` and Emergency Fund (`app/ef-allocation-form.tsx`) → `Link assets`; verify insurance policies/payments do not appear in either selector while eligible holdings remain linkable and existing links/insurance records remain intact. | Not run | P20-T-R10 (#1142); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O179 | On Budget item (`app/budget-item-form.tsx`), Goal (`app/goal-form.tsx` saved), Holding valuation (`app/holding-valuation-form.tsx`), Recurring SIP (`app/investment-form.tsx` return rate), and manual Holding (`app/investment-form.tsx` value) forms, clear/leave blank numeric fields where 0 is valid and save; verify blank saves as 0 (or invested value for manual holding) and explicit 0 remains valid while strictly positive/required fields still reject blank. | Not run | P18-R13 (#1143); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O180 | In Settings (`app/settings.tsx`), verify `Quick-add notification` and `Shake to add transaction` toggles no longer show helper text beneath them; enable `Quick-add notification` and verify it stays silently in the Android notification shade without repeated heads-up popups on app activity or unrelated Settings/sort changes, while unrelated reminder and transaction notifications remain intact. | Not run | P34-B-R1 (#1148); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O181 | On Spending Heat Map (`app/spending-heatmap.tsx`), select `Income` and verify the `Exclude non-earned inflows` toggle is removed and all income transactions are included; select a date and verify selected-date details render without the `Day detail` heading while other heat-map behavior remains unchanged. | Not run | P44-C-R3 (#1151); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O182 | In Insurance cover (`app/insurance.tsx`), verify policy cards show tighter vertical spacing between `Type`, `Premium`, `Cover amount`, and `Next due` while remaining readable and accessible at normal and larger font scales. | Not run | P23-C-R1 (#1154); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O183 | In Emergency fund (`app/emergency-fund.tsx`), verify the header omits `Current value` and shows highlighted current value followed by unhighlighted target, progress bar + percentage, and cover message (e.g., `3 Months covered · Based on ₹1L average monthly expenses`), and each allocation row shows title left and compact `actual/target` right (e.g., `35.4k/1L`) with a fixed-width progress bar and percentage below; in Edit Emergency Fund (`app/ef-allocation-form.tsx`), verify redundant target/total copy is removed, `Add allocation` is a full-width plus-icon control below the list, and `Save changes` is in the top-right header. | Not run | P21-G (#1157); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |
| O184 | In Assets (`app/assets.tsx`), verify asset rows omit progress bars, `Entries`, `Stop investment`, backdated-valuation messages, and plan contribution/tracking/last-deposit copy, show consistent type-aware summaries (e.g. `Fixed deposit, invested ₹...`, `+₹... (+23.6% Absolute return / XIRR)` or unavailable return, and `Maturity date: <date>`), and tapping an asset row opens Investment Entries (`app/investment-entries.tsx`); on Investment Entries, verify actions (`Deposit`, `Withdraw`, `Update value`/`Update price`, `Stop`/`Resume investment`, `Clear past dues`, `Edit`, `Delete`) live in the top-right three-dot menu (only valid actions for that asset type) and entries display chronologically. | Not run | P29-O1-R4 (#1160); pending physical-device verification (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-19). |

## v1.0.0 device checks

Version 1.0.0 · Published 2026-11-07

| Field | Value |
|---|---|
| App version | 1.0.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-07 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| X1 | Download the APK from the README link. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| X2 | Verify the APK SHA-256 against the retained build artifact before installation. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| X3 | Install the APK and open the app. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| X4 | Confirm About/version shows 1.0.0. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| A1 | Confirm data remains intact after install or restore. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| A2 | Force-close and reopen; confirm data remains. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| A3 | Confirm the app works in airplane mode. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| A4 | Confirm the first-launch reminders prompt appears once; try Not now, Close, and Android back. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| B5 | With reminders enabled and permission granted, verify day-before and same-day notifications. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| B6 | Verify the permission-denied message and monthly Update values reminder on/off behavior. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| C7 | Confirm the three-dot options menu appears only on Home. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| C8 | Confirm Home layout: Assets and Liabilities on row 1; Emergency fund and Insurance on row 2. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| D9 | Confirm every holding shows Deposit, Withdraw, and Entries; Fixed deposit has no Deposit action. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| D10 | Confirm holding details has one Summary card. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| D11 | Verify font scales 1.3 and 2.0. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| D12 | Add 10,000, five deposits of 1,000, and a 2,000 withdrawal; confirm 7 entries and Invested 13,000. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| E13 | Add a back-dated deposit; verify value rises, edit/delete work, and Undo restores it. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| E14 | Verify RD 73,000 plus four deposits of 2,000 shows Invested 81,000 and value 81,000. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| E15 | Verify Fixed deposit has no deposits and maturity withdrawal works. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| E16 | Withdraw more than profit; verify Invested floors at 0 and Cost recovered is shown. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| E17 | Verify Cash and Savings show no return percentage. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| F18 | Verify rate, compounding, and maturity show “estimated”; restart after Update value. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| F19 | Verify priced stock/gold entries and Update price. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| F20 | Verify the 90-day stale flag. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| G21 | Stop investment on each recurring card; verify future dues disappear everywhere while past unpaid dues remain. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| G22 | Verify stopped date is shown and Resume investment restores dues. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| G23 | Deposit while stopped; verify Undo restores the previous state. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| H24 | Verify liability cards show Pay EMI, Foreclosure, and Entries in one row. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| H25 | Verify Foreclosure exact amount, overpayment with a separate charge, and underpayment with a second confirmation. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| H26 | Close a loan; verify dues disappear and net worth rises, then Undo restores the loan. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| H27 | Verify Closed filter, note-only edit, and confirmed delete. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| H28 | Verify liability details have no Schedule/Payments tabs and Summary shows Outstanding, Paid, Interest accrued, and Next due. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| I29 | Verify Term and Life placeholders; add, edit, and delete a policy with Undo. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| I30 | Pay a premium early from Insurance, Home, Transactions, and a reminder; verify custom frequency. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| J31 | Verify Budget scope popup applies on selection; Close, backdrop, and Android back apply nothing. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| J32 | Link a Budget investment to a holding; verify Fixed deposit cannot be linked. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| J33 | Verify Paid amount dialog for lower amount, higher amount, and Not paid. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| K34 | Verify Transactions has no Review-month link, Today button works, and past goal year works. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| K35 | Export encrypted backup; restore with correct passphrase, reject wrong passphrase, and verify plain-backup warning. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| K36 | Restore a backup and compare net worth; verify Erase all clears data. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| L37 | Load 50-year data from the dev menu and verify smooth use and Undo; confirm larger export is refused with a message. | Pass | Owner-reported physical-device verification, 2026-11-07. |
| M38 | Verify dark theme, font scales 1.3 and 2.0, Android back, and lock screen. | Pass | Owner-reported physical-device verification, 2026-11-07. |

### Owner follow-up

Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream on 2026-11-07.

## v1.1.0 device checks

Version 1.1.0 · Published 2026-11-08

| Field | Value |
|---|---|
| App version | 1.1.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-08 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| N39 | Add quarterly and yearly income with a first-due month; check planned income, Received dues, and projected cash flow in due and non-due months. Export a backup, erase all, restore it, and verify frequencies survive. | Pass | Owner-reported physical-device verification, 2026-11-08. |
| N40 | Edit a value and verify it refreshes immediately without restarting the app. | Pass | Owner-reported physical-device verification, 2026-11-08. |
| N41 | Verify Budget overview shows the aggregate Pace graph and no stacked bar. | Pass | Owner-reported physical-device verification, 2026-11-08. |
| N42 | Mark linked recurring-plan dues and liability EMIs as Paid from Transactions, Home, Budget and reminder confirmation; verify linked ledgers update and Undo restores all changes. | Pass | Owner-reported physical-device verification, 2026-11-08. |
| N43 | Verify recurring investment and liability Entries show completed/pending counts, collapsed paid rows, and no installments after maturity or the final EMI date. | Pass | Owner-reported physical-device verification, 2026-11-08. |

### Owner follow-up

The owner reports N39-N43 passed on 2026-11-08 and N44 passed on 2026-11-09, superseding the earlier Fail/Not run results.

The Release 2 recurrence, edit-refresh, aggregate Pace, paid-sync/Undo, Entries, and linked one-time savings Paid/Undo checks are recorded as passed.

Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

## v1.1.1 device checks

Version 1.1.1 · Published 2026-11-09

| Field | Value |
|---|---|
| App version | 1.1.1 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-09 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| N44 | Linked one-time savings item marked Paid from Transactions creates a holding entry; Undo removes it. | Pass | Owner-reported physical-device verification, 2026-11-09; P20-A-R2. |

### Owner follow-up

Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream on 2026-11-09.

## v1.2.0 device checks

Version 1.2.0 · Published 2026-11-11

| Field | Value |
|---|---|
| App version | 1.2.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-11 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| O45 | Install the v1.2.0 APK; confirm About shows version 1.2.0 and schema version 23. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O46 | In airplane mode, verify local app behavior; cancel Check for updates, then confirm it opens the GitHub releases page in the browser without an in-app check. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O47 | Create Real estate and named Custom holdings, then verify names in cards, search and filters; verify recurring and one-time asset forms use the same title and option order. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O48 | Create a named Custom liability; verify recurring and one-time liability forms use the same title and options, and Fixed deposit is rejected with a clear message in recurring mode. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O49 | Verify once-only Budget item, income and insurance dues occur only in their first-due month/date, do not repeat, and do not offer percentage mode. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O50 | Verify in-progress and completed liabilities and goals appear in the correct collapsed sections with counts; filters, sorting, search and Closed filter still work, and Emergency fund remains pinned. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O51 | Verify Budget Overview has no redundant Pace or Over by/Left summary text; confirm the chart, Left table row and accessible descriptions remain. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O52 | Verify all four stress-tier choices, cancellation, Undo, and usability at font scales 1.3 and 2.0. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O53 | Verify font scales 1.3 and 2.0 and screen-reader labels/reading order on About, Budget, liabilities and goals. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O54 | Verify accessibility and large text across remaining screens: font scales 1.3/2.0, screen-reader announcements and focus order, touch targets, and form validation on iOS/Android. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O55 | Verify native dialogs and navigation: backdrop taps, Android Back, scope-picker dismissal, and Home-only menu visibility/behavior. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O56 | Verify reminder/notification permission granted, denied and blocked flows; delivery/timing, lock-screen content, cold-start taps, and paying/undoing dues from each entry point. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O57 | Verify persistence/storage on device: SQLite migration/restart, AsyncStorage fallback, large-data loading, storage capacity/responsiveness, and stress-data load/Undo. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O58 | Verify financial flows on device: holding entries/valuations, linked transaction/goal/Emergency Fund updates and Undo, recurring-plan stop/resume, and liability closure/foreclosure. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O59 | Verify backup/restore on device: encrypted export/import, wrong-passphrase handling, native file picker/share sheet, and erase-all. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |
| O60 | Verify Budget/list layouts: recurring holding/liability summaries, completed/pending counts and date ordering at larger font scales. | Pass | Owner-reported, 2026-11-11. Physical-device verification. |

### Owner follow-up

The owner reports O45-O60 passed on 2026-11-11. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

## v1.3.0 device checks

Version 1.3.0 · Published 2026-11-22

| Field | Value |
|---|---|
| App version | 1.3.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-22 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| O61 | Verify the searchable Dropdown keyboard remains usable and the sheet stays keyboard-safe on iOS and Android. | Pass | P20-S-R2; owner-reported physical-device verification, 2026-11-22. |
| O62 | Verify screen readers announce the filtered-result count politely on iOS and Android. | Pass | P20-S-R2; owner-reported physical-device verification, 2026-11-22. |
| O63 | Verify the Dropdown clear-search control meets the 44x44 pt tap target on iOS and Android. | Pass | P20-S-R2; owner-reported physical-device verification, 2026-11-22. |
| O64 | Verify searchable Dropdown row layout and operation at real-device font scales 1.3 and 2.0 on iOS and Android. | Pass | P20-S-R2; owner-reported physical-device verification, 2026-11-22. |
| O65 | Edit and save an Emergency Fund target from its screen on a physical device. | Pass | P21-F; owner-reported physical-device verification, 2026-11-22. |
| O66 | Verify Emergency Fund target Undo toast timing and exact one-step restoration on a physical device. | Pass | P21-F; owner-reported physical-device verification, 2026-11-22. |
| O67 | Verify Home and Goals refresh to the edited Emergency Fund target on a physical device. | Pass | P21-F; owner-reported physical-device verification, 2026-11-22. |
| O68 | Verify Emergency Fund target form layout at font scales 1.3 and 2.0 on a physical device. | Pass | P21-F; owner-reported physical-device verification, 2026-11-22. |
| O69 | Verify an Invest transaction shows a neutral category before holding selection, blocks Save without a holding, and derives the category after selection. | Pass | P20-W D1; owner-reported physical-device verification, 2026-11-22. |
| O70 | Verify the expense Budget category picker, derived section context, searchable Custom option and custom category entry on iOS and Android. | Pass | P20-W D2; owner-reported physical-device verification, 2026-11-22. |
| O71 | Verify custom earned-income type entry and persistence in Budget income and Transaction forms, including trimming and reopening the saved value. | Pass | P20-W D3 implemented under schema v24; owner-reported physical-device verification, 2026-11-22. |
| O72 | Verify Transaction form scrolling, validation, category picker and custom category entry at font scales 1.3 and 2.0 on iOS and Android. | Pass | P20-W; owner-reported physical-device verification, 2026-11-22. |
| O73 | On a physical device, use Spend, Invest and Income items, including one-time and recurring items where applicable. Edit name, value/amount, start month, frequency and due day; verify both single-month and this-and-following edits. Delete with each scope, restart after each flow, and confirm the changed values and deletions persist. | Pass | P20-U-R1; owner-reported physical-device verification, 2026-11-22. |
| O74 | On a physical device, create a linked one-time savings Budget item, then mark it Paid from Transactions with a different viewed month and after a month-only edit; verify one holding Deposit, one linked transaction, correct Budget actual, one-write persistence and one-step Undo. | Pass | P20-A-R3; owner-reported physical-device verification, 2026-11-22. |
| O75 | Verify Budget category and item sorting on iOS and Android: SortChip in filter panel on Budget screen, persistent sort order across app restart, and category dropdown sorting in TransactionForm and BudgetIncomeForm at font scales 1.0, 1.3, and 2.0. | Pass | P20-X; owner-reported physical-device verification, 2026-11-22. |
| O76 | Verify payment date prompt when marking scheduled/budgeted items Paid in Transactions and Budget (default today, customizable, historical dates preserved), verify linking one asset to multiple one-time investment budgets and paying each updates correct holding and budget actuals, and verify Transaction form Expense category dropdown only displays user-created or applicable scheduled categories while preserving historical removed categories when editing. | Pass | P20-Y; owner-reported physical-device verification, 2026-11-22. |

### Owner follow-up

The owner reports O75 and O76 passed on 2026-11-22. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O61-O74 passed on 2026-11-22. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

## v1.4.0 device checks

Version 1.4.0 · Published 2026-11-25

| Field | Value |
|---|---|
| App version | 1.4.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-11-25 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| O77 | Verify budget item and section rename on a physical device: rename an expense, investment, or income budget item and a section across month and following scopes; confirm that linked transactions update to display the new category name in Transactions list, filter, and detail views, while preserving the transaction amount, date, budget link, and custom note (even when the note matches the old item or section name). | Pass | P20-Y-R5; owner-reported physical-device verification, 2026-11-23. |
| O78 | Verify dynamic Budget category filter on a physical device: open Filter panel in Budget, verify category filter chips alongside SortChip defaulting to "All" and listing available categories (Income, Expenses, Needs, Wants, Debt, Assets, Liabilities, and newly created categories); verify selecting each category filters the visible Budget sections correctly, verify filter indicator on Filter icon when active, and verify category persistence across month navigation. | Pass | P20-Z; owner-reported physical-device verification, 2026-11-23. |
| O79 | Verify Budget filter icon indicator dot behavior and margin on a physical device: confirm that the filter icon in Budget does not show a dot indicator when category filter is "All" (default), matching Assets, Liabilities, and Transactions filter icon appearance; confirm that the dot indicator appears only when a specific category is filtered; confirm that the filter panel margin aligns with the screen layout. | Pass | P20-Z-R1; owner-reported physical-device verification, 2026-11-23. |
| O80 | Verify persistent sorting preferences across screens on a physical device: change sort order on Transactions, Assets, Liabilities, and Budget; verify preferences persist when switching between screens and after app close and reopen; confirm filters remain separate and unchanged. | Pass | P17-C-R1; owner-reported physical-device verification, 2026-11-23. |
| O81 | Verify dynamic asset valuation inputs and calculations on a physical device: create and edit one-time and recurring assets with Manual, Interest-based, Unit-based, and Balance-based valuation methods; verify form inputs adjust dynamically for each method (e.g., auto-calculation of units and total value for unit-based, interest rate and compounding for interest-based, read-only calculated balance for balance-based); verify holding value calculation, value update route, and persistence across app restart. | Pass | P29-U-R1; owner-reported physical-device verification, 2026-11-24. |
| O82 | Verify consistent filter panels and absence of filter icon dot indicator on a physical device: open filter panel across Goals, Assets, Liabilities, Transactions, and Budget; verify Goals offers status (All, In progress, Achieved) and target year filter chips alongside SortChip; verify selecting filters and changing sort orders across all 5 screens keeps sort and filter states independent; verify that the header filter icon never displays a dot indicator initially or after changing sorting or filtering on any screen. | Pass | P20-L-R1; owner-reported physical-device verification, 2026-11-24. |
| O83 | Verify modal presentation and deep-link parameter fallback on a physical device: open `ef-allocation-form`, `holding-valuation-form`, `liability-closure-form`, `liability-closure-note-form`, and `recurring-plan-stop-form` in-app to confirm modal presentation; open a `wealthwise://` deep link with a missing or invalid ID (for example, `wealthwise://holding-valuation-form?id=missing`) and confirm the safe empty/unavailable screen renders without crashing and Close navigates to a valid screen. | Pass | P39-H-R1; owner-reported physical-device verification, 2026-11-25. |
| O84 | Verify Demo Mode and production APK behavior after Expo SDK 57 patch alignment on a physical device: enable/use Demo Mode in-app and verify screens, reminders, SQLite persistence, and backup export/import operate normally on the aligned SDK 57 packages. | Pass | P39-H-R1; owner-reported physical-device verification, 2026-11-25. |
| O85 | Verify Expo SDK 58 / React Native 0.88.1 runtime, bottom tab navigation (`navigateToTab`), forms, SQLite persistence, local notifications, biometrics, and backup export/import on a physical Android device. | Pass | CR-170; owner-reported physical-device verification, 2026-11-25. realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev. Expo SDK 58 / React Native 0.88.1 runtime, bottom tabs, forms, SQLite persistence, local notifications, biometrics, and backup export/import verified. |

### Owner follow-up

The owner reports O77 passed on 2026-11-23. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O78 and O79 passed on 2026-11-23. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O80 passed on 2026-11-23. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O81 and O82 passed on 2026-11-24. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O83 and O84 passed on 2026-11-25. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream.

The owner reports O85 passed on 2026-11-25. Tested and validated by sahilsheikh-dev on physical device realme Narzo 60 Pro 5g running Android 15 Vanilla Ice Cream. Expo SDK 58 / React Native 0.88.1 runtime, bottom tab navigation, forms, SQLite persistence, local notifications, biometrics, and backup export/import verified.

## v1.5.0 device checks

Version 1.5.0 · Published 2026-12-05

| Field | Value |
|---|---|
| App version | 1.5.0 |
| Device model | realme Narzo 60 Pro 5g |
| Android version | 15 Vanilla Ice Cream |
| Tester | sahilsheikh-dev |
| Date | 2026-12-05 |

Use only `Pass`, `Fail`, or `Blocked` after running each check. `Not run` remains the pending marker.

### Results

| ID | Test | Result | Notes |
|---|---|---|---|
| O86 | Verify opt-in Android notification-based transaction detection on a physical device: open Transaction detection, accept the prominent disclosure, grant Android Notification Access (including Allow restricted settings on sideloaded APK), trigger a test payment/bank notification while foregrounded (in-app review) and backgrounded (privacy-safe Review notification), verify OTP/promo/hidden notifications are ignored, and confirm/dismiss a draft without silent transaction creation. | Pass | P35-C; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O87 | Verify payment-reminder permission flow on a physical Android device: tap Turn on reminders in the first-launch Payment reminders sheet (or toggle Enable reminders in Reminders), confirm no `undefined is not a function` error occurs, Android 13+ displays the `POST_NOTIFICATIONS` permission dialog after creating the `reminders` channel, and denying/blocking keeps reminders off and offers Open system settings. | Pass | P24-A-R1; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O88 | Verify "Automatically detect transactions" entry points on Home and Transactions on a physical Android device: confirm both tabs show `Not set up` initially, update to `Notification access needed` or `Notification permission needed` if either permission is missing/revoked, show `Enabled` once both are granted, and open `/transaction-detection` when tapped. | Pass | P35-C-R1; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O89 | Verify Settings screen and conditional auto-detection entry points on a physical Android device: tap the Home gear icon to open Settings, confirm all global menu options work, toggle Automatically detect transactions on/off, confirm Home and Transactions hide their auto-detection entry points while enabled and show remediation/setup states when disabled or revoked. | Pass | P35-C-R2; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O90 | Verify backup import confirmation on a physical Android device: select a plain or encrypted backup in Backup and restore, confirm the popup shows `Import backup` and `Cancel` with a data-replacement warning after validation/decryption, verify Cancel preserves current data and cleans up temp files, and verify Import backup replaces data with Undo intact. | Pass | P25-B-R1; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O91 | Verify month and year jump selectors on Transactions and Budget on a physical Android device: tap the month header on both screens to open the selector, jump across years and months (including empty historical months and Budget's 24-month forward boundary), and confirm previous/next buttons, sorting, and filters continue working independently. | Pass | P20-AA; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O92 | Verify direct draft modal review flow on a physical Android device: trigger a payment notification while WealthWise is foregrounded and confirm `/transaction-form` opens directly over the current screen with prefilled details and source app; test Dismiss (closes without saving and retains draft in Transaction detection), Save (creates transaction once and removes draft), and tapping a background Review notification (routes directly to `/transaction-form` respecting LockGate). | Pass | P35-C-R3; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O93 | Verify searchable Add app picker in Transaction detection on a physical Android device: confirm installed verified payment apps show `Trusted`, unverified/observed apps show `Unverified`, search filters by name/package, and selecting/deselecting updates `allowedPackages` without auto-enabling apps or requesting `QUERY_ALL_PACKAGES`. | Pass | P35-C-R3; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O94 | Verify improved Android transaction detection reliability on a physical device: accept opt-in disclosure and confirm messaging/bank apps are pre-selected, trigger real/test UPI and bank alerts (including BigText/combined debit+credit formats) while WealthWise is backgrounded and foregrounded, tap the native Review notification (`reviewLatest=1`) to confirm `/transaction-form` opens with the newest draft prefilled, and confirm muted/hidden-content notifications still fall back safely to manual entry. | Pass | P35-C-R4; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O95 | Verify iOS hides automatic transaction detection controls and entry points while Android keeps them: on iOS confirm Settings, Home, and Transactions do not display transaction-detection controls or notices and `/transaction-detection` shows only the graceful Android-only manual-entry fallback; on Android confirm all detection controls and entry points remain functional. | Pass | P35-C-R5; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O96 | Verify bottom tab order on a physical device: confirm bottom tabs render in the order **Home, Goals, Budget, Transactions**, tapping each tab opens the corresponding screen with active state highlighted, and navigation state is preserved across tab switches. | Pass | P26-A-R1; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O97 | Verify Settings profile & Transactions pending drafts on a physical device: in Settings confirm `Data & developer actions` title is removed, `Profile` no longer appears in the menu list, user name and monthly income display above Transaction detection with inline editing preserving existing data; on Android Transactions confirm `Pending review drafts` supports `Review & add`, Save/Dismiss, and confirmed `Discard`. | Pass | P35-C-R6; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O98 | Verify Transactions missing-link header icon on a physical device: when at least one unlinked holding/liability entry exists, confirm the Transactions header shows a `link` icon (instead of a three-dot menu) that opens `/link-missing`; when zero missing-link entries exist, confirm the `link` icon is hidden. | Pass | P20-AB; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O99 | Verify Settings Profile top-right edit icon on a physical device: in Settings confirm the Profile card shows no `Edit profile` button and displays an `edit-2` icon in the top-right corner that opens inline editing for name and monthly income. | Pass | P35-C-R7; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O100 | Verify Settings Profile Save/Cancel equal half-width buttons on a physical device: tap the Profile edit icon in Settings and confirm `Cancel` and `Save` each span half of the full card row width without clipping or wrapping. | Pass | P35-C-R8; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O101 | Verify Settings Profile inline name checkmark save on a physical device: in Settings confirm `Monthly take-home income` is removed from the Profile card, tap the top-right `edit-2` icon to edit Name inline, tap the top-right checkmark (`check`) icon to save without separate Save/Cancel buttons, and confirm existing Emergency Fund, Liabilities, and backup-import behavior remain intact. | Pass | P35-C-R9; owner-reported physical-device verification, 2026-11-28 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O102 | Verify Skeleton loaders on a physical Android device: open Reminders and Transaction detection (and trigger Backup export/import) to confirm themed skeleton placeholders appear only during genuine async loading, transition cleanly without masking errors, and respect Android Reduce animations / Remove animations accessibility settings. | Pass | P38-B/C; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O103 | Verify skippable first-login setup and income redesign on a physical device: on fresh install confirm onboarding asks for Name only (no monthly income field) and offers Backup restore (restoring a backup lands directly on Home and skips remaining setup) plus Skip for now; tapping Continue opens Initial setup with skippable Budget & monthly income, Assets, Liabilities, Goals, and Insurance links and Go to Home; save a Goal once without an asset and once with a linked asset, then reload and verify both Goals persist and the linked Goal retains its asset; confirm Liabilities uses Budget income when transaction history is empty and Settings Name-only edit still saves via checkmark. | Pass | P45-B/C; owner-reported post-fix physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O104 | Verify Spending Heat Map (`/spending-heatmap`) on a physical device: open from Transactions header calendar icon, verify bounded month navigation (`Previous`/`Next`), switch between Expense/Income/Investment, toggle `Exclude non-earned inflows` under Income and `Month peak`/`12-mo P95`, tap a day cell to inspect day detail, and confirm `L1`–`L4` badges, legend, and layout across font scales. | Pass | P44-A..D; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O105 | Verify updated Spending Heat Map (`P44-C-R1`) on a physical device: confirm equal-width `All, Income, Investment, Expenses` tabs fill the row, `All` totals match Income + Investment + Expenses without double-counting linked investments, Month total, Active days, peak/P95, Peak day, and legend controls are absent, Day detail shows a readable date subtitle (e.g. `Tuesday, November 10, 2026`), and Month/Year selection plus calendar-icon current-month navigation work. | Pass | P44-C-R1; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O107 | Verify Transactions and Budget return to the current month using the calendar icon: navigate away from the current month, confirm the icon has an accessible "Go to current month" label and no visible Today text, activate it, and verify both screens return to the current month while Month/Year selection and previous/next navigation remain available. | Pass | P20-AA-R1; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O110 | Verify pending Income, Investment, and Expense actions across Transactions, Budget, Home, and payment confirmation use `Received`/`Invested`/`Paid` and matching `Not received`/`Not invested`/`Not paid` labels; clearing a one-time manual-holding investment updates only its intended linked entry and Budget actual without duplicate rows; recurring investment, Undo, and backup compatibility remain intact. | Pass | P20-A-R4 / P20-A-R4-R1; owner-reported post-fix physical-device verification, 2026-12-04 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O111 | Verify Transactions missing-link placement on a physical device: confirm Header Filter, Spending Heat Map, and Add (+) remain available; when missing-link entries exist, confirm a text-labeled `Link missing transactions` action appears below search; when none exist, confirm it is hidden and `/link-missing` routing still works. | Pass | P20-AB-R1/R2; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O112 | Verify revised Spending Heat Map on a physical device: confirm All/Income occupy row one and Investment/Expenses row two with All selected, overlapping Income/Investment/Expenses colors remain distinct, linked holding entries appear only as Investments, visible Today text is absent and the calendar icon returns to the current month, and summary/peak/legend controls are absent. | Pass | P44-C-R2; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O113 | Verify separate Liability loan-taking and EMI start dates on a physical device: create/edit a recurring liability with different dates, confirm the loan-taking date drives interest/loan context while EMI start date drives EMI schedule and closure boundaries, and confirm legacy loans without an EMI start date preserve prior schedule behavior after restart/import. | Pass | P29-W-R3; owner-reported physical-device verification, 2026-12-03 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O114 | Verify paying a monthly Budget item linked to a manual savings holding updates that same planned line exactly once: confirm the holding entry and Budget actual match the planned amount, no duplicate holding row appears, and the result survives app restart and backup import. Also confirm one-time payment behavior remains intact. | Pass | P20-A-R4-R1; owner-reported post-fix physical-device verification, 2026-12-04 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O115 | Verify Android transaction-notification drafts are created only for clear completed debit/credit alerts with a positive amount; pending, failed, declined, reversed, balance-only, ambiguous, OTP, promotional, empty, and amount-less alerts are ignored. In Transactions, confirm persisted drafts appear above due payments and remain current as alerts arrive or drafts are saved/discarded. Tap Save to open the prefilled editable transaction form, edit details, save once, and verify one transaction is created and the draft removed; discard another draft with the accessible delete icon and confirmation. Confirm opt-in, LockGate, local-only privacy, deduplication, and expiry remain intact. | Pass | P35-C-R10; owner-reported physical-device verification, 2026-12-04 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O116 | Verify custom Budget-item intervals in days, weeks, months, and years: create an item with a selected first due month/day, confirm subsequent occurrences, including 28-day cadence, leap-year and month-end clamping, and month/year boundaries; verify monthly totals and per-occurrence pending/actual rows, snapshots, month-only/following edit and delete scopes, and persistence after restart/backup import. Confirm existing monthly, quarterly, half-yearly, yearly, and once-only schedules are unchanged. | Pass | P20-V-R1; owner-reported physical-device verification, 2026-12-04 (realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O117 | Verify opt-in Budget carry-forward for a recurring monthly expense: with a 500 base and 400 actual spending, confirm the next month offers 600; spending all 600 carries zero, and partial spending carries only the positive remainder forward. Confirm disabled/one-time/income/insurance items do not carry, missing months and frozen snapshots behave as specified, corrections/refunds update later availability, and restart/backup import preserve the setting without duplicate Budget or transaction rows. | Pass | P20-AC; owner-reported physical-device verification, 2026-12-05 (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O118 | Verify undated one-time Budget income appears in Transactions as an actionable Planned item in its first due month without an invented due date; use Received to save it once with the current date, and confirm dated one-time and undated recurring income behavior remains unchanged. | Pass | P20-A-R5; owner-reported physical-device verification, 2026-12-05 (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O119 | Verify Income, Investments, and Expenses offer the same recurrence choices and selectable start month; confirm custom intervals schedule income correctly, and **Only once** creates or edits an item only in the selected month without a month-scope prompt or entries in other months. | Pass | P20-V-R2; owner-reported physical-device verification, 2026-12-05 (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, sahilsheikh-dev). |
| O120 | Verify Android notification review captures a positive amount and available merchant/note/date details; notifications that cannot produce a complete valid draft do not appear in Transactions. Confirm eligible drafts appear above due payments, the whole card opens the editable transaction form with no separate Save button, and the discard icon removes an incorrect draft. Confirm auto-detection options collapse and the section spans the available width. | Pass | P35-C-R11; owner-reported physical-device verification, 2026-12-05 (realme Narzo 60 Pro 5g, Android 15 Vanilla Ice Cream, sahilsheikh-dev). |
## Release gate

A release must not be built, drafted, tagged or published while any row in ANY section of the device checklist (the Next release section and every earlier section) has a Result other than Pass. Not run, Fail and Blocked all block. Check the checklist first; if blocked, stop and report the blocking IDs, and do not start the build or the GitHub Release draft. A Pass may only be recorded from an owner-observed or owner-reported device result, never inferred from automated tests or Expo exports. Only an explicit written owner waiver for named IDs lifts the block; record the waiver in the ledger (Owner-run actions log) and in the release note, and leave the row's Result unchanged.

Maintenance rules: new device checks go under Next release device checks (or the decided version's section) with the next free ID, never into a published release's section, never renumbered. When the next version is decided, retitle that section `## vX.Y.Z device checks (next release)` and fill its App version. On publication, retitle it `## vX.Y.Z device checks`, set the published date, move it to the bottom of the version list (ascending order), and create a new empty `## Next release device checks` section at the top. Device-check results the owner reports are recorded under rule R8 (Owner-run actions log) with their evidence. When updating the device checklist, agents must prompt the owner to confirm all metadata fields before making changes: Device model, Android version, Tester (always record the tester username, e.g., sahilsheikh-dev), and verification Date, providing suggestions based on previous releases data (e.g., realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). For any new feature, bug fix, behavior change, or revision that modifies user-facing behavior, data integrity, calculations, navigation, or forms, agents must add the corresponding physical-device verification check(s) to the device checklist under Next release device checks with the next free sequential ID (`O<n>`) in `Not run` status, and record the check ID in `docs/PROGRESS.md`, `status.md`, and `open-items.md`. Once a release is published, move all checks verified for that specific version into its own `## vX.Y.Z device checks` section placed below previous release checks in ascending version order, keeping each specific version's checks strictly under its own release section, while `## Next release device checks` retains only unreleased checks for the next version. Agents must never add, bump, or assign a specific application version number in the device checklist, metadata tables, package manifests, or anywhere in the repository until the owner explicitly decides to prepare a release candidate draft; until a release draft is finalized, keep the version unassigned (TBD / Next release).

## How to run

1. Download the APK using the README Download link and verify its SHA-256
   against the retained build artifact before installing. Do not publish the
   digest. Allow installs from this source in Android settings if prompted.
2. Fill in the device and tester fields above (confirming Device model, Android version, Tester username, and Date before updating, with suggestions from prior releases), run each scenario, and replace `Not run` only with `Pass`, `Fail`, or `Blocked`. Record steps and observed behavior in Notes; do not infer a pass from an automated test.
3. Report failures in a
   [WealthWise GitHub issue](https://github.com/sahilsheikh-dev/WealthWise/issues)
   and link it in Notes. Include app/device versions, reproduction steps,
   expected and actual behavior, and relevant screenshots. Do not attach
   backups or personal financial data.
