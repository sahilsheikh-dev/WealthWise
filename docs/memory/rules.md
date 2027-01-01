<!-- Purpose: Engineering invariants, protected surfaces and verification commands. | Last updated: 2026-12-07 | Updates: owner and AI agents -->

# Rules

## Invariants

- Persisted schema is v28 (`SCHEMA_VERSION` in `src/domain/schemas.ts`);
  preserve migrations and backup imports from schemas v1–v28.

## App-size optimization

- Identify whether a reported size means APK or installed app size, AAB,
  JavaScript bundle, or Expo export before setting a target.
  Record source commit, platform, toolchain, build profile, exact bytes and
  measurement method; do not equate one artifact type with another.
- Preserve a production baseline and compare it with an equivalent output from
  the same source tree and toolchain. Profile bundle bytes separately from
  asset bytes, file/asset counts, and font counts using Expo export metadata or
  the corresponding native artifact tools.
- Change only measured, reachable contributors. Do not add dependencies,
  modify generated native files, or set speculative size targets without
  evidence. Keep offline behavior, privacy, accessibility, financial
  validation, data integrity, and distinct confirmations for consequential
  actions intact.
- Record before/after bytes and counts, absolute and percentage deltas,
  commands, environment, and artifacts. State explicitly when APK or installed
  size was not measured. Run focused regression checks and all required gates;
  EAS and Gradle builds remain subject to release/owner authorization.

- **COMMON RULES apply to every prompt**, even if not repeated in a prompt.
  R1 requires a dirty-file preflight with `git diff --stat` and the complete
  diff; before each commit show its subject and staged diff-stat, commit only
  named files, and use a descriptive Conventional Commit subject. Allowed
  types are `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`,
  `style`, `build`, `ci`, and `revert`; optional scopes are allowed. The
  hook rejects prohibited placeholder subjects. Never bypass it; enable it with
  `git config core.hooksPath .githooks`.
- **R2 — Phase and revision IDs:** align each task with existing work. A fix
  or change to a completed subtask stays in its original phase and is logged
  as `<ID>-R<n>` (for example, `P29-AB-R1`); the original row must say
  `Revised by <ID>-R<n>`. Create a new phase with subtasks only for genuinely
  new areas.
- **R3 — History and release approval:** never push, amend or rewrite history
  unless the owner explicitly authorizes a push; never force-push. Release
  publication and tag creation, movement or deletion require explicit owner
  approval. Only `vX.Y.Z` release tags are maintained in the repository;
  non-release, phase, and intermediate tags are prohibited and must not be
  created. Legacy non-release tags were deleted under approved task P43-B.
  Published release tags are immutable. With explicit owner authorization,
  correct post-publication documentation through a docs-only PR to `main`,
  then integrate the correction into `develop` through a PR.
- **R4 — Documentation scope:** routine documentation committed to Git is
  limited to `docs/memory/*`, `docs/PROGRESS.md`, `docs/releases/**`,
  `CONTRIBUTING.md`, `SECURITY.md`, and `.github/**`. Other documentation
  files may be changed only when explicitly named. Keep every WealthWise
  temporary file under `/tmp/wealthwise/`, organized in `remote-snapshot/`,
  `reports/`, `logs/`, `build-artifacts/`, or `scripts/` when helper scripts
  need a home. Do not create WealthWise files directly under `/tmp` or the
  `/tmp/wealthwise/` root. Classify every candidate before cleanup. After its
  task is complete, remove generated app exports, APKs, bundles, coverage
  output, temporary patches, and other files that are no longer useful. Keep an
  artifact only while it is needed for an active task, release workflow, or
  required audit evidence; remove it when that need ends. Keep required reports,
  snapshots, and logs in their designated subfolders; release content remains
  in Git, never `/tmp`.
  Before cleanup, inspect both `/tmp` and `/tmp/wealthwise/` with `ll` when
  available, otherwise `ls -la`; inspect contents when provenance or purpose is
  unclear and check references and active use. Do not delete active files,
  registered Git worktrees or their contents, owner changes, unrelated/system
  files, or evidence repository rules require retaining. Never discard
  uncommitted work; report it for review. Search the repository and relevant
  scripts for old-path references; update only references that should remain
  valid. Do not overwrite files or move them without checking for destination
  collisions; use no-clobber moves and preserve file contents and timestamps.
  Before moving, write a source-to-destination manifest with byte sizes and
  SHA-256 checksums under `/tmp/wealthwise/reports/`; keep secrets and private
  financial data out of the manifest. Record cleanup actions and measured
  space reclaimed without secrets or private financial data. Keep reports and
  generated output out of Git.
- **R6 — Work placement:** classify every new ledger row, task and branch by
  searching the dashboard, register, phase history, roadmap, memory and
  touched source/features. Apply the first match: (1) ongoing standalone
  lifecycle work (`cleanup`, `qa-and-release`, `schema-migration`,
  `documentation`), branch/tag hygiene, CI and repository-process work belongs
  in standalone lifecycle tracking outside numbered development phases; P43 is
  the task-designated temporary setup-phase exception; (2) revise completed work
  as the next sequential revision of the original part and phase; (3) amend
  open work in place when widening scope; (4) use the next part in a related
  feature phase; (5) create a new phase for a new feature area. New/moved rows
  require a `Placement: rule <1-5>; searched <what>; related <IDs or none>;
  reason <one sentence>` line. See [work-placement.md](work-placement.md) for
  the complete procedure and lifecycle exception.
- **R7 — Slot-filling and empty phase reservations:** empty phase numbers freed
  by independent entity separation or cancellation (P7, P27, P28, P32) stay
  reserved as empty slots so no existing phase is renumbered and no
  historical branch, tag, commit or ID is rewritten. A new feature may take an
  empty slot only if it is related to the phase immediately before or after it:
  P7 for backup & security (P6) or investments (P8) work; P27 for
  accessibility & performance (P26) work; P28 for income
  recurrence / Budget income (P29) work; P32 for project health/community (P31) or
  widgets (P33) work. For multiple consecutive empty slots, apply the same
  adjacency pattern per slot. Unrelated work never takes an empty slot; it
  opens a new phase at the end under R6 rule 5. Precedence: R6 rules 1–3 first
  (standalone lifecycle, completed-part revisions, and open-part scope), then
  R7 for new-feature placement into an eligible adjacent empty slot before
  opening a new phase.
- **R8 — Owner-run and remote-only actions:** Record actions performed outside
  an agent session (pushes, PR creation/edits/comments/merges, branch deletion,
  network gates, device checks and release steps) and remote facts (PR numbers,
  merge SHAs, PR text/comments, tags and releases) in the ledger from
  verifiable evidence only: owner terminal output, owner-exported remote
  snapshots, or Git refs. Never infer or invent them. Begin each task by
  comparing the latest snapshot—or `git fetch --all --prune` plus first-parent
  merge logs for `develop` and phase branches—with
  `docs/history/entity-history-map.md` and the ledger; record omissions before
  new work. Record exact network-gate exit codes when captured, otherwise
  `not captured`. If a PR description conflicts with Git history, Git wins; add
  a dated correction without rewriting history. Every final report ends with
  an `Owner actions pending` list.

  Record manual owner terminal sessions with
  `script -a /tmp/wealthwise/remote-snapshot/owner-terminal-$(date +%F).log`
  and finish the session with `exit`. `pbpaste` only copies the clipboard; it
  is not session evidence unless the full terminal text was copied first.
  The owner exports the snapshot with `scripts/export-remote-snapshot.sh`; its PR
  records include number, title, state, base (`baseRefName`), head
  (`headRefName`), headRefOid, createdAt,
  updatedAt, mergedAt, closedAt, mergeCommit, mergedBy, url, author, labels
  and body, plus detail files for the latest 60 PRs, releases, tags, issues and
  remote branches. Refresh the snapshot with `scripts/export-remote-snapshot.sh`
  whenever remote state changes (after manual merges, PR/issue updates, or
  tag/release changes) and at task start if the latest snapshot is older than
  current remote changes (unless network access is prohibited). Export and capture
  procedures are maintained in `docs/memory/README.md`.
- **UI action controls & button-row sizing:** For edit, add, or delete
  operations, default to a top-right icon (`IconButton` / header icon); ask the
  owner if a top-right icon is needed and render a labeled `Button` for those
  operations only when the owner explicitly requests a button. When multiple
  buttons share a horizontal row/pattern, text buttons must each use `flex: 1`
  so they split and cover the full available row width equally (e.g. `Save` /
  `Cancel` half each), icon buttons (`IconButton`) keep their intrinsic icon
  size without stretching, and multi-button text rows must size/rearrange the
  number of buttons per row based on text length to prevent awkward wrapping or
  clipping.
- Branching: `main` is stable released code; `develop` is integration and
  must pass all six gates; phase branches use `phase/NN-slug`, task branches
  use `task/ID-slug`, release branches use `release/vX.Y.Z`, hotfix branches
  use `hotfix/vX.Y.Z`, standalone lifecycle branches use `cleanup` (historical
  branch name: `phase/27-cleanup`), `qa-and-release` (historical branch name:
  `phase/28-qa-and-release`), `schema-migration` (historical branch name:
  `phase/07-schema-migration`), and `documentation`, and external contributors
  use `contrib/ISSUE-slug` with PRs into `develop`. Standalone documentation
  tasks branch from `documentation` as `task/docs-<slug>` and merge back
  `--no-ff`, then merge `documentation` into `develop` via PR; code tasks
  continue updating their own ledger rows in the same commit. The branching
  adoption baseline can contain legacy unreleased history; the stable-main
  rule applies prospectively. Merge tasks into phases and phases into `develop`
  with `--no-ff`; release/hotfix to `main` also uses `--no-ff`; contributor PRs
  are squash-merged with a Conventional Commit title. Agents do not push unless
  asked, do not commit directly to `main`/`develop` except an authorized
  bootstrap, delete merged task branches, and keep phase branches.
- **Closeout roll-up verification:** At closeout of any task, CR, or phase,
  search every reference to the affected task/phase/lifecycle IDs, CR IDs, PRs,
  issues, and branches across `docs/PROGRESS.md`, `docs/memory/*`,
  `docs/releases/device-test-checklist.md`, tests, and relevant remote records.
  Reconcile intermediate and final merge evidence everywhere it applies, and
  never present an intermediate merge state as final. Use verified evidence only.
- **CM-2 — Active:** After any merge that lands on a target branch (task->phase, phase->develop, release->main, main->develop): git fetch --all --prune; git switch <target>; git pull --ff-only. Refuse and report if the worktree is dirty, the fast-forward fails or the target has no upstream. This rule never authorizes pushing; R3 is unchanged.
  After all approved changes have reached `develop` and CM-2 synchronization is
  complete, finish with the primary repository workspace on clean, up-to-date
  `develop`. If `develop` is checked out in another worktree, detach or move
  that worktree only if it is clean and agent-managed; never disturb a dirty or
  owner-controlled worktree. If a safe switch is not possible, stop and report
  the blocker.
- The ordered six gates are `npm test -- --coverage`, `npx tsc --noEmit`,
  `npx expo lint`, `npx expo-doctor`, `npx expo export --platform android`,
  and `npx expo export --platform ios`. Expo exports are allowed. `.github/workflows/ci.yml`
  runs Gates 1–4 on pull requests targeting `develop` and `main` using pinned
  action SHAs, `contents: read` permissions, zero secrets, and Node.js from
  `.nvmrc`; if `npx expo-doctor` fails solely due to a transient network/registry
  reachability error (`ETIMEDOUT`/`ENOTFOUND`/`ECONNRESET`/`EAI_AGAIN`/etc.), CI
  emits a warning while keeping Gates 1–3 and non-network `expo-doctor` failures
  strict. EAS Android
  APK builds are authorized after owner Markdown approval, code merge to
  `develop`, and GitHub Release draft creation; use the `android-apk` profile
  and upload/verify the result. Other EAS builds and local Gradle builds need
  explicit authorization.
- Offline-first financial runtime: `fetch` is permitted exclusively inside the
  isolated Google Sheets/OAuth adapter (`src/lib/googleSheetsClient.ts`) for
  explicitly opted-in P7 cloud backup/restore; all other `app/` and `src/`
  modules remain strictly offline (`offlineRuntime.test.ts`). Keep `src/domain/`
  pure: no React/Expo, ambient clock or randomness; inject dates, IDs and
  digests.
- React Compiler is enabled. Forms use React Hook Form `Controller` and
  `useWatch` only.
- Multi-entity operations use one pure domain action, one Zustand `set()` and
  one persisted write.
- Preserve unrequested behavior; remove replaced implementations rather than
  keeping parallel paths. Never weaken tests to get green.
- WealthWise reports, audits and generated output belong under
  `/tmp/wealthwise/` in an appropriate subfolder; release content, including
  checklists, belongs in `docs/releases/` and never in `/tmp`.
- Anyone starting or continuing release work creates or reuses
  `docs/releases/drafts/vX.Y.Z.md`. Do not commit it before owner approval of
  the Markdown draft; then include it in the approved task -> phase ->
  `develop` PR path with subject `docs: draft vX.Y.Z release notes`. After
  approval, finalize the note and move it to `docs/releases/published/` before
  creating the GitHub Release draft. Never leave a published file in drafts
  or an unapproved draft in published.
- After approved changes merge to `develop`, create the GitHub Release draft.
  Then build the APK from the release branch with EAS profile `android-apk`,
  upload it to the draft, and verify the artifact. Do not wait for the owner
  to build or upload it manually. Publication still requires separate
  explicit approval.
- The latest **published** release alone may use `Latest version`,
  `/latest/`, and `WealthWise-android-latest-vX.Y.Z.apk`; a draft does not
  become latest until publication. Older release notes use `Version`, their
  own versioned APK filename, and a direct version URL, with no `latest`
  wording or route. When a newer version is published, rename the previous
  APK to `WealthWise-android-vX.Y.Z.apk` and update only that release's
  Download block and history link.
- Verify each APK digest privately against the artifact before release; never
  include it in human-authored release material. GitHub may expose a
  platform-generated asset digest that cannot be removed by editing the
  release. Keep the README Download block byte-identical to the latest
  published block. Each release updates the README Download and
  What's new sections and the releases-page link. During release preparation
  of an approved candidate, update README.md (Download block, What's new, and
  Screenshots gallery), docs/releases/published/vX.Y.Z.md, and release history
  to use the newer candidate release's screenshots, download details, and links
  so the candidate repository state is fully aligned and ready for publication.
  Verify the latest and every
  affected versioned link with `curl -I -L`; require HTTP 200 and expected
  artifact size. The Builds table records EAS build ID, profile, Android
  `versionCode`, date and status, but no source commit or digest.
- Name each screenshot `WealthWise-vX.Y.Z-screenshot-<screen>.png` and store
  it under `docs/releases/screenshots/vX.Y.Z/`, committed with its published
  release note. Do not attach screenshots as GitHub Release assets. In release
  notes, link thumbnails to absolute `blob/main` URLs and load images from
  matching absolute `raw.githubusercontent.com/.../main/` URLs; the README may
  use equivalent relative paths. Keep the README gallery limited to the
  latest release.
- No null-silencing `!` or `as` in `app/` or `src/components/`.
- Format monetary values through `AmountText`/`formatAmount` with an explicit
  display tier.
- Tabs are Home, Goals, Budget, Transactions.
- Add/Edit/Delete are Feather icon actions. Reuse the established
  `plus`/`edit-2`/`trash-2` naming through shared icon/action components; do not
  substitute text or emoji for these actions.
- Demo fixtures use deterministic synthetic data, stable IDs/dates and valid
  links. Preserve demo constraints and domain integrity tests; never introduce
  private user financial data.
- For each GitHub release, attach its APK with the version in the filename.
  Only the latest published asset is named
  `WealthWise-android-latest-vX.Y.Z.apk`; on supersession, remove `latest`
  and rename it `WealthWise-android-vX.Y.Z.apk`, updating the old note and
  history URL. The latest status belongs to the newest published release;
  creating a draft does not change it.
  Verify
  APK digests privately; never include them in human-authored release
  material. GitHub may expose a platform-generated asset digest that cannot
  be removed by editing the release. Keep the README and latest published
  Download blocks identical; update README Download/What's new and the
  releases-page link for every release. During release preparation of an
  approved candidate, update README (Download block, What's new, Screenshots)
  and release docs to use the newer release assets and screenshots.
  Release closeout must verify that `main` and `develop` both contain the
  current published release's README Download/What's new/screenshots,
  published note, release-history entry, and `CHANGELOG.md` entry. If a
  post-publication correction is needed, obtain owner authorization, make a
  docs-only PR to `main`, then a PR back to `develop`; never retarget the
  published tag. Do not mark closeout complete until both branches agree.
  Verify the current latest URL and
  every affected versioned link with `curl -I -L`, HTTP 200 and expected size.
  Name screenshots `WealthWise-vX.Y.Z-screenshot-<screen>.png`, commit them
  under `docs/releases/screenshots/vX.Y.Z/` with the corresponding release
  note, and reference the repository files in Markdown; only the APK is
  uploaded to the GitHub Release. README screenshots come from the latest
  release.
  Record EAS build ID, profile, Android `versionCode`, date and status in
  Builds, omitting source commits and digests.
  Production Android AABs go to Google Play and APKs to GitHub; iOS
  distribution is not currently offered. Signing credentials are EAS-managed.
  See [`build-config.md`](../releases/build-config.md).

## Device checklist release gate

A release must not be built, drafted, tagged or published while any row in ANY section of the device checklist (the Next release section and every earlier section) has a Result other than Pass. Not run, Fail and Blocked all block. Check the checklist first; if blocked, stop and report the blocking IDs, and do not start the build or the GitHub Release draft. A Pass may only be recorded from an owner-observed or owner-reported device result, never inferred from automated tests or Expo exports. Only an explicit written owner waiver for named IDs lifts the block; record the waiver in the ledger (Owner-run actions log) and in the release note, and leave the row's Result unchanged.

Maintenance rules: new device checks go under Next release device checks (or the decided version's section) with the next free ID, never into a published release's section, never renumbered. When the next version is decided, retitle that section `## vX.Y.Z device checks (next release)` and fill its App version. On publication, retitle it `## vX.Y.Z device checks`, set the published date, move it to the bottom of the version list (ascending order), and create a new empty `## Next release device checks` section at the top. Device-check results the owner reports are recorded under rule R8 (Owner-run actions log) with their evidence. When updating the device checklist, agents must prompt the owner to confirm all metadata fields before making changes: Device model, Android version, Tester (always record the tester username, e.g., sahilsheikh-dev), and verification Date, providing suggestions based on previous releases data (e.g., realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). For any new feature, bug fix, behavior change, or revision that modifies user-facing behavior, data integrity, calculations, navigation, or forms, agents must add the corresponding physical-device verification check(s) to the device checklist under Next release device checks with the next free sequential ID (`O<n>`) in `Not run` status, and record the check ID in `docs/PROGRESS.md`, `status.md`, and `open-items.md`. Once a release is published, move all checks verified for that specific version into its own `## vX.Y.Z device checks` section placed below previous release checks in ascending version order, keeping each specific version's checks strictly under its own release section, while `## Next release device checks` retains only unreleased checks for the next version. Agents must never add, bump, or assign a specific application version number in the device checklist, metadata tables, package manifests, or anywhere in the repository until the owner explicitly decides to prepare a release candidate draft; until a release draft is finalized, keep the version unassigned (TBD / Next release).

## Protected file hashes

Git blob IDs at the P25-C preflight (verify with `git hash-object` before
relying on them after an authorized edit):

All six protected files were verified at CR-108 preflight. Reverified with
`git hash-object` on 2026-11-10 after the authorized Part 2 edit and again
after P41-C and P41-D changes, then on 2026-11-11 at final develop
verification; all six still match the IDs below and the authorized Budget
blob remains unchanged.

| File | Git blob ID | Rule |
|---|---|---|
| `app/(tabs)/index.tsx` | `6ab2e7107e67434dba4898cfe8e348bf3c6b4e70035e5b07ea9e0b9adf78f7cb` | User-owned; updated under explicit `P35-C-R1`, `P35-C-R2`, and `P35-C-R5` authorizations for Home gear and Android-only conditional auto-detection entry point. |
| `app/(tabs)/budget.tsx` | `eca7607015cb3c8b85dfc7e0d4001235166742a2` | Updated only for authorized CR-108 Part 2 overview text removal and CR-125 / P20-X Budget category and item sorting; preserve Opening/Closing balance labels, Cash flow labels, removed controls, no bottom border on Insurance/Transactions balance sections, and Stop/Resume investment labels. |
| `src/components/SortChip.tsx` | `837a675af94dd056532bc63fc4697efc905a5af3` | Leave unchanged. |
| `src/lib/sorting.ts` | `7491663f0987d83d03f3ed72b01de5b376e3572d` | Leave unchanged. |
| `src/components/form/frozen-manifest.json` | `476418c7084f0774f1b6fb86ddfe08c7a265fc40` | Frozen inputs are governed by this manifest. |
| `src/components/__tests__/formComponentsFrozen.test.ts` | `44e6f7e1592dabf9de95d2ed09cbe65af7968d1c` | Leave unchanged; run the test. |

## Commits and ledger

Read and update `docs/PROGRESS.md` with each task commit. Preserve uncommitted
user changes; if dirty at preflight, commit named files with descriptive
Conventional Commit messages derived from their diffs. Commit each task step
separately. Never push, amend, or rewrite history unless the owner explicitly
asks; release publication and tag changes require explicit owner approval.
Every reported/recorded commit hash must
be copied from `git log` and verified with `git cat-file -t`. Record assumptions
as `Assumed: ...`; state superseded assertions and the replacement/reason.

## GitHub issue tracking

- **Atomic issue mapping (Model A):** Every approved ledger subtask and standalone
  Change Request maintains an exact 1:1 GitHub issue mapping.
- **Issue quality, estimates & activity comments:** Every issue must use a
  complete, concise title (never ending in `...`) and a structured body
  covering context/scope (or observed/expected behavior for bugs, purpose/deliverables
  for docs), acceptance criteria, dependencies, and privacy-safe verified links.
  Include a Fibonacci story-point estimate (`1, 2, 3, 5, 8, 13`) with a brief
  basis; label completed-work estimates as `Retrospective estimate (not recorded actuals)`,
  or mark `Unavailable — insufficient evidence` for owner input when historical
  records are unrecoverable. Post concise activity comments at meaningful
  milestones (reusing/updating existing summaries rather than duplicating).
- **PR labeling & alignment:** Every pull request requires phase/lifecycle, type,
  status, and semantic standard labels matching its underlying task.
- **Assignment protocol:** Resolve the contributor from Git identity and verify
  against `gh api user` before implementation. Assign the issue before work starts
  and the PR when it is created. Preserve existing assignees in completed-record
  audits. Audit closed issues and merged PRs in rate-limit-safe batches; never
  infer ownership. Update issue/PR progress, commits, PR links, merge evidence,
  and completion status with verified remote facts.
- **Taxonomy:**
  - Milestones: every published version has a matching milestone; an
    owner-authorized candidate may have its exact version milestone only after
    candidate preparation is approved. Keep work
    in exact `Planned` while the next version is undecided or its candidate is
    not finalized; `Planned` is exclusively the next-release backlog, not a
    historical holding area. Do not create or assign an unpublished version
    before the owner authorizes candidate preparation and finalizes its version.
    At candidate finalization, export and preserve a timestamped, itemized
    snapshot of the complete live `Planned` issue and PR sets. Classify each
    captured item as in-scope or out-of-scope for that candidate using verified
    release-scope and owner evidence; only the captured, in-scope items may be
    assigned that version. Items added after capture remain `Planned` for the
    next candidate. Create/reuse the exact milestone only after approval, then
    change only milestones: use `gh issue edit <issue> --milestone "$version"`
    for issues and `gh pr edit <PR> --milestone "$version"` for PRs. Refresh
    the snapshot and verify each changed item and batch counts live, preserving
    every other field. After publication, verify the captured assignments
    against the finalized release. Move completed historical work out of
    `Planned` when a published-release association is established; retain only
    future or genuinely ambiguous work and record unresolved mappings for
    owner follow-up. Tag ancestry alone is insufficient to establish release
    scope; do not infer scope from dates or merge order.
  - Phase/Lifecycle labels: `phase:p01`–`phase:p44` (excluding reserved slots
    P27, P28, P32) or `lifecycle:documentation`, `lifecycle:cleanup`,
    `lifecycle:qa-and-release`, `lifecycle:schema-migration`.
  - Type labels: `type:feat`, `type:fix`, `type:docs`, `type:chore`,
    `type:test`, `type:audit`.
  - Semantic standard labels: `enhancement` (for new capabilities/features),
    `bug` (for defects/fixes), `documentation` (for documentation/policies),
    `wontfix` (for unmerged/rejected changes like PR #39).
  - Status labels: `status:planned`, `status:done`, `status:superseded`,
    `status:cancelled`.
- **Issue and PR protocol:**
  - Create issue when a subtask or standalone CR enters the ledger (`status:planned`,
    open); if any approved work starts or completes without a corresponding GitHub
    issue, create and link it immediately before finishing.
  - Update issue and PR bodies with task commit links and PR references as implementation proceeds.
  - Transition to `status:done` and close with a concise evidence-based
    completion comment (task commit, PRs, merge SHAs, and actual gate exit
    codes) only after acceptance criteria are verified, the task has merged
    through the required PR path to `develop`, and all six ordered local gates
    have passed (a task-to-phase or documentation-task-to-documentation merge
    alone does not qualify). Preserve required labels and assignees;
    `status:done` on an open issue is an inconsistent state and must be
    corrected when completion is verified.
  - Branch taxonomy & remote task branch deletion: distinguish local task
    branches (`task/*`), remote task branches (`origin/task/*`), phase branches
    (`phase/*`), and standalone lifecycle/core branches (`documentation`,
    `cleanup`, `qa-and-release`, `schema-migration`, `history/by-phase`,
    `main`, `develop`, `release/*`). Never interpret "branch cleanup" as
    deleting retained phase or lifecycle branches. Delete a remote task branch
    only after verifying it is merged into its required target, has zero
    unmerged commits, and has no open PR depending on it; never delete a branch
    merely because its issue says `status:done`. Verify the remote ref is gone
    (`git ls-remote --heads origin`), refresh `/tmp/wealthwise/remote-snapshot/`
    after remote changes, and never claim an issue closed or branch deleted
    until live remote confirms it.
  - Gate & device-check evidence: record only actual gate exit codes (never
    infer from a prior summary). A device check may be recorded as `Pass` only
    from an owner-observed or owner-reported result for that exact check using
    owner-provided metadata only (never invent device model, OS, tester, date,
    or result; if required metadata is missing, continue independent work and
    report precisely what is needed).
  - Issue and PR bodies capture original ledger date, owning phase/lifecycle, deliverable
    description, dependencies, and verifiable commits/PRs. Server timestamps are never backdated.
  - Public safety: Zero user financial amounts, account numbers, secrets,
    credentials, tokens, or private audit findings in issue or PR titles or bodies.
  - No speculative issues: Agents never open GitHub issues for unapproved ideas.
  - Historical PR #39 is verified Closed Unmerged (`status:superseded`, `wontfix`); its
    commit `b779c21` was connected as ancestry in P28-E-R3 and released in `v1.1.1`.
- **Branch protection and merge protocol:** If repository admin permission is
  available, require pull requests and successful applicable `Gates 1-4` checks
  on `develop` and `main`, enforce protection for administrators, and block direct
  pushes, force pushes, and deletions. If GitHub returns 404 or permission limits
  block configuration, record the exact verified blocker and do not claim protection
  is enabled.
- **Quality gate protocol:** Before commit or PR creation, satisfy task acceptance
  criteria and run all six local gates in order. Required GitHub Actions checks must
  pass before merge. Do not commit, push, create a merge-ready PR, or merge while
  gates or required checks are failing or blocked; record exact exit codes and
  network-only blockers accurately.
- **Test enforcement:** Workflow is test-enforced by `progressLedger.test.ts`,
  asserting 1:1 issue coverage and policy invariants.

## Gates

Run sequentially, retaining actual exit codes:

```bash
npm test -- --coverage
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform android
npx expo export --platform ios
```

Coverage floors: `src/domain/` and pure `src/lib/` at least 90% lines and
branches; `src/data/` at least 85%, excluding hooks. Layout tests are simulated:
record unverified physical-device behavior in the ledger and `open-items.md`.
