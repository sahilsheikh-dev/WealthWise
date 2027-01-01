> AI agents: read [docs/memory/README.md](docs/memory/README.md) first. Before
> finishing, update `status.md` and `open-items.md` there.

This `AGENTS.md` is the repository's single instruction entry point for every
AI tool. Keep tool-specific instruction files out of the repository; update
these shared instructions instead.

WealthWise reports, audits, generated output, scripts, snapshots, logs, exports
and build artifacts belong only under `/tmp/wealthwise/` in an appropriate
subfolder; never create them directly under `/tmp` or the `/tmp/wealthwise/`
root. Release content must remain in Git and never be placed under `/tmp`.
Do not copy or store the full codebase in `/tmp/wealthwise/` or elsewhere as a
backup. GitHub is the source for recovering committed code. If a full-codebase
backup is genuinely necessary, stop and ask the owner first with a specific
justification.
Routine documentation changes in Git are limited to `docs/memory/*`,
`docs/PROGRESS.md`, and `docs/releases/**`, including release drafts. Change
other documentation only when the owner explicitly requests those files.

WealthWise is an offline-first Expo SDK 58 / React Native 0.88 application. Use npm
(`package-lock.json` is present) and Node.js 26 LTS (`.nvmrc` pins 26.13.0;
`engines` allows `>=26.0.0 <27`); routes are in `app/`, not `src/app/`.

## COMMON RULES

These COMMON RULES apply to every prompt and task, whether or not a prompt
repeats or pastes them. If a task explicitly authorizes a narrower exception,
apply only that exception and preserve all other rules.

- **R1 — Preflight and commits:** before other work, list every dirty file and
  run `git diff --stat` plus the complete diff. Before each commit, show the
  proposed subject and staged diff-stat. Commit exactly the named files, use
  one commit per unrelated area, and use a descriptive Conventional Commit
  subject stating what changed. Subjects require one of `feat`, `fix`, `docs`,
  `test`, `chore`, `refactor`, `perf`, `style`, `build`, `ci`, or `revert`;
  optional scopes are allowed. Use a descriptive subject and never bypass
  the hook, which rejects prohibited placeholder subjects. Preserve owner
  edits; never use checkout, restore, stash, reset, or old-code reapplication
  to undo them. Enable the hook with
  `git config core.hooksPath .githooks`.
- **R2 — Phase and revision IDs:** align work with its existing phase. A fix
  to a completed subtask stays in that phase and uses `<ID>-R<n>`; the
  original row must say `Revised by <ID>-R<n>`. Create a new phase only for
  genuinely new work.
- **R3 — History, pushes and release approval:** agents do not push unless
  the owner explicitly authorizes it, and never force-push or rewrite history.
  Never publish releases or create, move, or delete release tags without
  explicit owner approval. Only `vX.Y.Z` release tags are maintained in the
  repository; non-release, phase, and intermediate tags are prohibited and
  must not be created. Legacy non-release tags were deleted under approved
  task P43-B. Published release tags are immutable. With explicit owner
  authorization, correct post-publication documentation through a docs-only PR
  to `main`, then integrate the correction into `develop` through a PR.
- **R4 — Documentation scope:** routine Git documentation is limited to
  `docs/memory/*`, `docs/PROGRESS.md`, `docs/releases/**`, `CONTRIBUTING.md`,
  `SECURITY.md`, and `.github/**`. Change other documentation only when
  explicitly authorized. Keep every WealthWise temporary file under
  `/tmp/wealthwise/`, organized in `remote-snapshot/`, `reports/`, `logs/`,
  `build-artifacts/`, or `scripts/` (create `scripts/` when helper scripts need
  a home). Do not create WealthWise files directly under `/tmp` or the
  `/tmp/wealthwise/` root. Classify every candidate before cleanup. After its
  task is complete, remove generated app exports, APKs, bundles, coverage
  output, temporary patches, and other files that are no longer useful. Keep an
  artifact only while it is needed for an active task, release workflow, or
  required audit evidence; remove it when that need ends. Keep required reports,
  snapshots, and logs in their designated subfolders; keep release content in
  Git, never `/tmp`.
  Before cleanup, inspect both `/tmp` and `/tmp/wealthwise/` with `ll` when
  available, otherwise `ls -la`; inspect contents when provenance or purpose is
  unclear and check references and active use. Do not delete active files,
  registered Git worktrees or their contents, owner changes, unrelated/system
  files, or evidence repository rules require retaining. Never discard
  uncommitted work; report it for review. Search the repository and relevant
  scripts for old-path references; update only references that should remain
  valid. Do not overwrite files or move them without checking for destination
  collisions; use no-clobber moves and preserve contents and timestamps. Before
  moving, write a source-to-destination manifest with byte sizes and SHA-256
  checksums under `/tmp/wealthwise/reports/`; keep secrets and private
  financial data out of the manifest. Record cleanup actions and measured
  space reclaimed without secrets or private financial data. Keep reports and
  generated output out of Git.
- **R5 — Preserve owner edits:** when the owner edits a file after agent
  changes, ask whether they want those owner edits reverted before changing
  the affected file further. Revert or overwrite owner edits only when the
  owner explicitly requests it; otherwise preserve them and work around them.
- **R6 — Work placement:** before adding a ledger row, branch or task, search
  the dashboard, register, phase history, roadmap, memory and touched
  files/features. Apply the first matching rule: (1) ongoing standalone
  lifecycle work (cleanup, qa-and-release, schema-migration, documentation,
  release/hotfix, branch/tag hygiene, CI and repository-process work) goes in
  standalone lifecycle tracking; P43 is the designated temporary setup-phase
  exception; (2) revise completed work as the next sequential revision of its
  original part and phase; (3) widen open work in place; (4) add related
  feature work as the next part in its phase; (5) create a new phase for a new
  feature area. Every new or moved row has a Placement line. See
  [work-placement.md](docs/memory/work-placement.md).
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
  procedures are maintained in `docs/memory/README.md`, and WealthWise `/tmp`
  artifacts are organized under `/tmp/wealthwise/` (`remote-snapshot/`,
  `reports/`, `logs/`, `build-artifacts/`).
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

Work-placement quick start:
0. Reconcile remote state against the latest owner snapshot or available Git
   refs, and record missing evidence.
1. Search dashboard, register, phase history, roadmap, memory and touched files.
2. Choose the first matching R6 rule 1–5.
3. Add `Placement: rule <1-5>; searched <what>; related <IDs or none>; reason <one sentence>`.
4. Select the phase/lifecycle branch from `docs/memory/work-placement.md`.
5. Add the failing test first; preserve every existing assertion.
6. Run all six gates in order and record actual exit codes.
7. Update dashboard, register, prompt log, branch index and memory.
8. Merge task -> phase -> develop through PRs with `--no-ff`.
9. After a target merge, run CM-2 synchronization.
10. Report branch, HEAD, gates, device checks and remaining owner decisions.

### Branching

- `main` is stable, released code; changes arrive by release or hotfix merge
  and receive a `vX.Y.Z` tag. The initial branching adoption baseline may
  contain legacy unreleased history; this rule applies prospectively.
- `develop` is the integration branch and must pass all six gates.
- Create one `phase/NN-slug` branch per phase from `develop`. A revision to a
  completed phase reopens its existing phase branch from `develop` (R2).
- Create `task/ID-slug` branches from their phase branch, one per subtask or
  revision. Example: `task/P29-AB-R2-income-rows`.
- After approved task/phase work is merged to `develop`, apply the device
  checklist release gate before creating a release branch, draft, tag or build:
  A release must not be built, drafted, tagged or published while any row in ANY section of the device checklist (the Next release section and every earlier section) has a Result other than Pass. Not run, Fail and Blocked all block. Check the checklist first; if blocked, stop and report the blocking IDs, and do not start the build or the GitHub Release draft. A Pass may only be recorded from an owner-observed or owner-reported device result, never inferred from automated tests or Expo exports. Only an explicit written owner waiver for named IDs lifts the block; record the waiver in the ledger (Owner-run actions log) and in the release note, and leave the row's Result unchanged.
  See [device checklist maintenance rules](docs/memory/rules.md#device-checklist-release-gate). When updating the device checklist, agents must prompt the owner to confirm all metadata fields before making changes: Device model, Android version, Tester (always record the tester username, e.g., sahilsheikh-dev), and verification Date, providing suggestions based on previous releases data (e.g., realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev). For any new feature, bug fix, behavior change, or revision that modifies user-facing behavior, data integrity, calculations, navigation, or forms, agents must add the corresponding physical-device verification check(s) to the device checklist under Next release device checks with the next free sequential ID (`O<n>`) in `Not run` status, and record the check ID in `docs/PROGRESS.md`, `status.md`, and `open-items.md`. Once a release is published, move all checks verified for that specific version into its own `## vX.Y.Z device checks` section placed below previous release checks in ascending version order, keeping each specific version's checks strictly under its own release section, while `## Next release device checks` retains only unreleased checks for the next version. Agents must never add, bump, or assign a specific application version number in the device checklist, metadata tables, package manifests, or anywhere in the repository until the owner explicitly decides to prepare a release candidate draft; until a release draft is finalized, keep the version unassigned (TBD / Next release).
  Then create `release/vX.Y.Z` from `develop` and create the GitHub Release draft
  at that exact candidate commit. Creating the draft may create its version tag;
  do not retarget it. Build the APK with EAS using `android-apk`, upload it to
  the draft, and verify the artifact. Only after separate publication approval,
  merge the release branch `--no-ff` into `main`, verify the tag target, and
  back-merge into `develop`. Create `hotfix/vX.Y.Z` from `main`, then merge to
  `main`, tag, and merge to `develop`.
- External contributors fork and use `contrib/ISSUE-slug`, submitting a PR
  into `develop`. Contributor PRs are squash-merged with a Conventional
  Commit title.
- Standalone lifecycle branches (`cleanup`, historical branch name:
  `phase/27-cleanup`; `qa-and-release`, historical branch name:
  `phase/28-qa-and-release`; `schema-migration`, historical branch name:
  `phase/07-schema-migration`; and `documentation`) operate independently of
  numbered product phases and live alongside `develop`. Standalone docs tasks
  branch from `documentation` as `task/docs-<slug>` and merge back `--no-ff`,
  then merge `documentation` into `develop` via PR; code tasks continue
  updating their own ledger rows in the same commit.
- Merge task into phase, then phase into `develop`, with `--no-ff`. Merge
  release/hotfix to `main` with `--no-ff`. Agents never commit directly to
  `main` or `develop`, except the explicitly authorized bootstrap.
- **Branch taxonomy and remote task branch cleanup:** Distinguish four
  branch classes: (1) **local task branches** (`task/*`), (2) **remote task
  branches** (`origin/task/*`), (3) **phase branches** (`phase/*`), and (4)
  **standalone lifecycle & core branches** (`documentation`, `cleanup`,
  `qa-and-release`, `schema-migration`, `history/by-phase`, `main`,
  `develop`, `release/*`). Never interpret "branch cleanup" as deleting
  retained `phase/*` or standalone lifecycle branches. Delete a local or remote
  task branch only after verifying it is merged into its required target, has
  zero unmerged commits, and has no open PR depending on it; never delete a
  branch merely because its issue says `status:done`. After deleting a remote
  task branch, verify its remote ref is gone (`git ls-remote --heads origin`)
  and refresh `/tmp/wealthwise/remote-snapshot/`. Do not push unless asked;
  report merge commands in chat.
- **Issue completion & live closure:** An issue is complete only after its
  acceptance criteria are verified, its task has merged through the required PR
  path to `develop`, and all six ordered local gates have passed (a
  task-to-phase or documentation-task-to-documentation merge alone does not
  qualify). At completion, verify the live issue state: set `status:done`,
  preserve required labels and assignees, post a concise evidence-based
  completion comment (task commit, PRs, merge SHAs, and actual gate exit codes),
  then close the issue. `status:done` on an open issue is an inconsistent state
  and must be corrected when completion is verified. Use fresh, verifiable
  remote evidence, refresh `/tmp/wealthwise/remote-snapshot/` after remote
  changes, and never claim an issue closed or branch deleted until live remote
  confirms it. Record only actual gate exit codes (never infer from a prior
  summary). A device check may be recorded as `Pass` only from an
  owner-observed or owner-reported result for that exact check using
  owner-provided metadata only (never invent device model, OS, tester, date, or
  result; if required metadata is missing, continue independent work and report
  precisely what is needed).
- **Closeout roll-up verification:** At closeout of any task, CR, or phase,
  search every reference to the affected task/phase/lifecycle IDs, CR IDs, PRs,
  issues, and branches across `docs/PROGRESS.md` (dashboard, prompt log,
  register, phase history, branch index), `docs/memory/*`,
  `docs/releases/device-test-checklist.md`, tests, and relevant remote records
  (fresh snapshot or Git refs). Reconcile intermediate (task-to-phase/lifecycle)
  and final (phase/lifecycle-to-`develop`/`main`) merge evidence everywhere it
  applies, and never present an intermediate merge state as final. Use verified
  evidence only.
- **CM-2 — Active:** After any merge that lands on a target branch (task->phase, phase->develop, release->main, main->develop): git fetch --all --prune; git switch <target>; git pull --ff-only. Refuse and report if the worktree is dirty, the fast-forward fails or the target has no upstream. This rule never authorizes pushing; R3 is unchanged.
  After all approved changes have reached `develop` and CM-2 synchronization is
  complete, finish with the primary repository workspace on clean, up-to-date
  `develop`. If `develop` is checked out in another worktree, detach or move
  that worktree only if it is clean and agent-managed; never disturb a dirty or
  owner-controlled worktree. If a safe switch is not possible, stop and report
  the blocker.

Device checklist policy: see [the release gate](docs/releases/device-test-checklist.md#release-gate) and maintenance rules in `docs/memory/rules.md`.

### Gates

Run these six gates in order and record each real exit code:

```bash
npm test -- --coverage
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform android
npx expo export --platform ios
```

Expo exports are allowed when required. EAS builds and local Gradle builds
are not authorized unless explicitly requested, except that an EAS Android
APK build is authorized for an owner-approved release after the approved
code is merged to `develop` and the GitHub Release draft exists. Use the
`android-apk` profile, download the artifact outside the repository, upload
it to the draft and verify it before requesting separate publication approval.
Do not wait for or ask the owner/developer to build or upload the APK, or to
provide an APK or local APK path. Builds outside this release sequence and
local Gradle builds still require explicit authorization.

## Project rules

- If an owner edit causes a test failure, update the test to match the source
  and record the old assertion, new assertion, and reason in `docs/PROGRESS.md`.
- Read `docs/PROGRESS.md` before changing behavior; update its decision and
  verification records with the same task commit.
- Treat `app/(tabs)/index.tsx` as user-owned; do not edit without explicit task
  authorization. Preserve the separately hashed files listed in
  `docs/memory/rules.md`.
- Keep `src/domain/` pure: no React/Expo imports, clock reads or randomness.
  Inject dates and identifiers.
- A multi-entity action must be one pure domain action and one Zustand store
  `set`, producing one persisted write.
- Use Expo Router for navigation. Forms use React Hook Form `Controller` and
  `useWatch`; React Compiler is enabled.
- Do not use `!` or `as` to silence nullability in `app/` or
  `src/components/`. Format amounts with `AmountText` or `formatAmount` and an
  explicit display tier.
- Keep tabs Home, Transactions, Goals and Budget. Preserve the Budget cash-flow
  labels, `SortChip.tsx`, `src/lib/sorting.ts`, frozen inputs in
  `src/components/form/`, and the `formComponentsFrozen` test unless the task
  explicitly requires a change.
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
- Do not weaken assertions. If a design is superseded, document the old
  assertion, its replacement and the reason in `docs/PROGRESS.md`.
- Check the installed Expo major version before using Expo APIs and consult
  matching Expo documentation. Keep native changes in app config/plugins;
  do not hand-edit generated native files.
- Treat the latest **published** GitHub release as current; a draft does not
  become latest until publication. Only the current release's Download block
  may say `Latest version` or use the `/latest/` route and
  `WealthWise-android-latest-vX.Y.Z.apk` filename. Previous release notes
  must say `Version`, use their own versioned APK filename, and contain no
  `latest` wording or route. When publishing a newer version, rename the
  previous current APK asset to `WealthWise-android-vX.Y.Z.apk` and update
  that previous release's Download block and history link.
  Never use the `/latest/` route for an older release. Anyone starting or
  continuing release work creates or reuses
  `docs/releases/drafts/vX.Y.Z.md`. Do not commit the candidate before the
  owner approves the Markdown draft. After approval, complete all release
  details and screenshots, move the finalized note to
  `docs/releases/published/`, and commit it with the approved release work
  before creating a GitHub Release draft; never leave a published file in
  drafts or an unapproved draft in published. Before each release,
  verify the APK digest against the artifact privately; never include the
  digest in human-authored release material. GitHub may expose a
  platform-generated asset digest that cannot be removed by editing the
  release.
  Release sequence: obtain approval of the Markdown draft first, then commit
  the approved code, finalized note (already moved to `published/`), and
  `CHANGELOG.md` update (adding the new version heading with the confirmed
  release date and verified change summary) on the task branch and merge
  task -> phase -> `develop` through PRs. Never assign a version or date in
  `CHANGELOG.md` before the owner authorizes release-candidate preparation. After the
  merge, create the GitHub Release as a draft at the merged code, attach every
  version screenshot and use each absolute asset URL in the draft body.
  Run `eas build --platform android --profile android-apk`, wait for
  successful completion, download and upload the APK to the draft as
  `WealthWise-android-latest-vX.Y.Z.apk`, and privately verify the artifact
  and links. Record the build details, then publish only after separate
  explicit publication approval. Do not ask the owner to build or upload the
  APK; an owner-supplied artifact is used only if the owner explicitly elects
  that alternative.
  The README Download block and latest published release Download block must
  be identical.
  Release closeout must verify that `main` and `develop` both contain the
  current published release's README Download/What's new/screenshots,
  published note, release-history entry, and `CHANGELOG.md` entry. If a
  post-publication correction is needed, obtain owner authorization, make a
  docs-only PR to `main`, then a PR back to `develop`; never retarget the
  published tag. Do not mark closeout complete until both branches agree.
  Every release updates the README Download and What's new sections and its
  releases-page link. During release preparation of an approved candidate,
  update `README.md` (Download block, What's new, and Screenshots gallery),
  `docs/releases/published/vX.Y.Z.md`, and release history to use the newer
  candidate release's screenshots, download details, and links so the candidate
  repository state is fully aligned and ready for publication. Include all
  screenshots explicitly supplied for a release in its Markdown and GitHub
  Release body, named `WealthWise-vX.Y.Z-screenshot-<screen>.png`. Commit them
  under `docs/releases/screenshots/vX.Y.Z/` with the published note; do not
  attach screenshots as GitHub Release assets. Link each release-note
  thumbnail to its absolute `blob/main` URL and load the image from its
  matching absolute `raw.githubusercontent.com/.../main/` URL. The README may
  use equivalent relative paths. If no screenshots are supplied, reuse the
  previous release's complete image set under the new version's filenames.
  The README Screenshots section contains only the latest release's
  screenshot set and has no version title. Display images at 150 pixels wide
  in table rows, with no more than four screenshots per row. Keep capture
  scripts outside the app and repository. Display categories in this order,
  omitting unavailable screens: Home, Assets, Liabilities, Emergency Fund,
  Goals, Insurance, Budget, Transactions. Release notes and GitHub release
  bodies must not contain a Contributors section. When updating an existing
  published note, change only its Download block except for screenshot
  updates and contributor section removal explicitly requested by the owner.
  Verify every rendered screenshot URL and the current latest URL and every
  affected versioned URL with `curl -I -L`; each must return HTTP 200 and the
  expected artifact size. Record EAS build ID, profile, Android `versionCode`,
  date and status in the release-history Builds table; do not include source
  commits or digests. Follow `docs/releases/build-config.md`; production
  Android AABs go to Google Play and APKs to GitHub. iOS distribution is not
  currently offered.
- **GitHub issue tracking:** Every approved ledger subtask and standalone Change
  Request maps 1:1 to a GitHub issue under Model A. Every pull request must carry
  the verified contributor as assignee. Determine the active contributor from
  Git `user.name`/`user.email`, verify it against `gh api user`, and never
  infer or ask silently when Git identity is reliable. Assign the issue before
  implementation begins and assign the PR as soon as it exists. Preserve
  existing assignees when auditing completed closed issues and merged PRs.
  At batch boundaries, post concise progress; record no guessed ownership.
  matching phase/lifecycle, type, and semantic standard labels. When work is approved
  into the ledger—or if any approved work starts or completes without a
  corresponding GitHub issue—create or link its issue immediately with
  phase/lifecycle (`phase:pNN` or `lifecycle:*`), type (`type:*`), status
  (`status:planned`), semantic standard
  label (`enhancement`, `bug`, `documentation`), and milestone (the exact
  published version, an owner-authorized candidate version, or `Planned`).
  `Planned` is exclusively the backlog for
  the next release while its version is undecided or its candidate is not
  finalized; it is not a parking place for completed historical work. Do not
  create or assign an unpublished version milestone until the owner authorizes
  candidate preparation and finalizes the candidate version.

  **Candidate-finalization milestone procedure (issues and PRs):** when the
  owner finalizes the next candidate and its version, export and preserve a
  timestamped, itemized snapshot of the complete live set of issues and PRs
  currently in `Planned`. Treat that captured set as the only eligible set for
  this candidate; work added afterward stays in `Planned` for the next
  candidate. Classify each captured issue and PR as intended for this
  candidate or not, using verified release scope and owner evidence. Create or
  reuse the exact version milestone only after that approval. Update only the
  milestone of captured items intended for the candidate, using
  `gh issue edit <issue> --milestone "$version"` for issues and
  `gh pr edit <PR> --milestone "$version"` for PRs; preserve all other fields.
  Refresh the snapshot and verify each changed item and the batch counts live.
  After publication, verify the captured assignments against the finalized
  release and correct any mismatch using verified evidence. Move completed
  historical work out of `Planned` when its published-release association is
  established; keep only future or genuinely ambiguous work there and record
  unresolved mappings for owner follow-up. Tag ancestry alone is insufficient
  to establish release scope; do not infer scope from dates or merge order.
  Create/reuse a version milestone only when candidate preparation is
  authorized. Update issue and PR bodies
  with verified task commits, PR links, and
  merge evidence as work proceeds. Once merged to `develop` via PR and verified by all six ordered gates,
  update the issue status label to `status:done`, post a retrospective completion
  comment with verified commits, PRs, merge SHAs, and gate evidence, and close
  the issue. Never create speculative issues for unapproved work; never
  include personal financial data, tokens, secrets, or private audit findings in
  issue or PR titles or bodies. Every issue must have a complete, concise title
  (never ending in `...`), a structured body (context/scope or bug/docs fields,
  clear acceptance criteria, dependencies, and privacy-safe verified links),
  matching phase/lifecycle, type, status, and semantic labels, and a Fibonacci
  story-point estimate (`1, 2, 3, 5, 8, 13`) with a brief basis. Explicitly mark
  estimates for completed work as `Retrospective estimate (not recorded actuals)`,
  or mark `Unavailable — insufficient evidence` for owner input when history is
  unrecoverable; never invent facts. Post meaningful activity comments at key
  milestones without duplicating existing summaries. PR #39 (`DO_NOT_MERGE-...`) is verified Closed Unmerged
  (`status:superseded`, `wontfix`); its commit `b779c21` was connected as ancestry-only
  in P28-E-R3 and released in `v1.1.1`.

- **Branch protection and quality gates:** Configure `develop` and `main` protection
  only after verifying admin permission. Require pull requests and successful
  applicable `Gates 1-4` GitHub Actions checks; prevent direct pushes, force pushes,
  and branch deletion. Before commit/PR creation, satisfy all task acceptance criteria
  and run all six local gates in order. No commit, push, merge-ready PR, or merge
  may proceed while required local gates or GitHub checks are failing or blocked.
  Report exact exit codes and network-only blockers rather than marking them passed.

## App-size optimization

Before optimizing, identify which artifact the reported size describes (APK,
AAB, installed app, JavaScript bundle, or Expo export) and record its source
commit, toolchain, build profile, byte count, and measurement method. Capture a
baseline and compare equivalent production outputs from the same source tree
and environment. Inspect export metadata, Hermes bundle bytes, and asset/font
counts; an Expo export is not an APK or installed-size measurement. Prefer
measured, reachable contributors over speculative targets, and preserve
behavior, accessibility, offline operation, privacy, financial validation,
and consequential-action confirmations. Do not remove distinct safeguards to
reduce steps. Record before/after totals and component sizes, file and asset
counts, deltas, and any unmeasured artifact explicitly. Verify relevant tests,
the six gates below, and regressions; do not run EAS or Gradle builds outside
the authorized release workflow.

## Schema and verification

Current persisted schema version: **27**. Preserve migration and backup-import
compatibility.

Run the gates in this order, recording each exit code:

```bash
npm test -- --coverage
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform android
npx expo export --platform ios
```

Layout tests are simulated. Record physical-device checks that remain
unverified in `docs/PROGRESS.md`.
