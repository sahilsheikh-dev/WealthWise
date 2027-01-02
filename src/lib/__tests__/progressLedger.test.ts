import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function loadLedgerWithArchives(): string {
  let combined = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
  const sectionArchives: Array<[string, string]> = [
    ['## 5. Phase history', 'architecture-and-decisions.md'],
    ['## 6. Prompt and session log', 'phase-history.md'],
    ['## 7. Change-request register', 'prompt-and-session-log.md'],
    ['## 8. Known issues and risks', 'change-request-register.md'],
    ['## 11. Session and release log', 'verification-matrix.md'],
    ['## 12. Phase branch index', 'session-and-release-log.md'],
  ];

  for (const [nextHeading, archiveFile] of sectionArchives) {
    const archivePath = join(process.cwd(), 'docs/memory/archive', archiveFile);
    if (!existsSync(archivePath)) continue;
    const archiveRaw = readFileSync(archivePath, 'utf8');
    const body = archiveRaw.replace(/^>[^\n]*\n+\# [^\n]+\n+/, '');
    combined = combined.replace(`\n${nextHeading}`, `\n${body}\n${nextHeading}`);
  }
  return combined;
}

const ledger = loadLedgerWithArchives();
const entityHistoryMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');

describe('permanent progress ledger', () => {
  it('keeps numbered sections aligned with the contents index', () => {
    const sections = [...ledger.matchAll(/^## (\d+)\. (.+)$/gm)].map(
      ([, number, title]) => ({ number, title }),
    );
    const contents = ledger.split('## Contents')[1]?.split('\n## 1. How to use this file')[0] ?? '';
    const indexedTitles = [...contents.matchAll(/^\d+\. \[([^\]]+)\]\(#\d+-[^)]+\)$/gm)]
      .map(([, title]) => title);

    expect(sections.map(({ title }) => title)).toEqual(indexedTitles);
    expect(sections.map(({ number }) => number)).toEqual(
      Array.from({ length: sections.length }, (_, index) => String(index + 1)),
    );
    expect(sections[sections.length - 1]?.title).toBe('Independent entities');
  });

  it('tracks CR-108 completion with owner-reported physical-device checks', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const dashboardRows = dashboard.split('\n').filter((line) => line.startsWith('| CR-108 |'));
    const registerRows = register.split('\n').filter((line) => line.startsWith('| CR-108 |'));
    const promptRows = promptLog.split('\n').filter((line) => line.startsWith('| CR-108 |'));

    expect(dashboardRows).toHaveLength(1);
    expect(dashboardRows[0]).toContain('| Done (owner-reported device checks Pass) |');
    expect(registerRows).toHaveLength(1);
    expect(registerRows[0]).toContain('| Done (owner-reported device checks Pass) |');
    expect(promptRows).toHaveLength(1);
    expect(promptRows[0]).toContain('All six ordered gates passed');
    expect(promptRows[0]).toContain('O45-O60 are owner-reported Pass (2026-11-11)');
    expect(dashboard).toContain('Revised by P29-Q-R1, P29-Q-R2, and P29-Q-R3');
    expect(dashboard).toContain('| P29-Q-R1 | — | Done |');
    expect(dashboard).toContain('| P41-B-R1 | — | Done |');
  });

  it('records CR-229 branch pruning and preserves the owner release-draft worktree', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const qaAndRelease = ledger.split('### qa-and-release')[1]?.split('### schema-migration')[0] ?? '';
    const archivedLog = readFileSync(
      join(process.cwd(), 'docs/memory/archive/session-and-release-log.md'),
      'utf8',
    );
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    expect(register).toContain('CR-229');
    expect(qaAndRelease).toContain('CR-229');
    expect(archivedLog).toContain('### Section 7 change-request register row');
    expect(archivedLog).toContain('Complete in develop; #817 `c13f626`; gates/CI pass; CM-2; issue closed.');
    expect(archivedLog).toContain('### Section 13 lifecycle row');
    expect(archivedLog).toContain('Pruned 17 local/12 remote refs; owner draft preserved; #817→develop `c13f626`; #814 closed; gates/CI/CM-2 pass.');
    expect(promptLog).not.toContain('| CR-229 |');
    expect(archivedLog).toContain('task/qa-CR-229-prune-merged-task-branches');
    expect(archivedLog).toContain('#issuecomment-7441541691');
    expect(archivedLog).toContain('Placement: rule 1;');
    expect(archivedLog).toContain('Removed 17 local/12 remote refs and two clean worktrees');
    expect(archivedLog).toContain('dirty owner draft');
    expect(archivedLog).toContain('`2026-12-05T22:34:20+05:30`');
    expect(archivedLog).toContain('PR #815 merged to QA at');
    expect(archivedLog).toContain('54f9641caecdefae6ea8b9a654ca64c39d712287');
    expect(archivedLog).toContain('task branch deleted');
    expect(archivedLog).toContain('#issuecomment-7441541691');
    expect(status).toContain('CR-229 (`#814`)');
    expect(status).toContain('task/CR-225-v1.5.0-release-draft');
    expect(status).toContain('c13f6262986a7c53c055161bb4964dfe8c45d935');
    expect(openItems).not.toContain('## CR-229');
    expect(openItems).toContain('physical-device check applies.');
  });

  it('records CR-230 branch pruning and reconciles PR 813 history', () => {
    const entityHistory = readFileSync(
      join(process.cwd(), 'docs/history/entity-history-map.md'),
      'utf8',
    );
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(ledger).toContain('| CR-230 | qa-and-release | — | complete |');
    expect(ledger).toContain('seven refs deleted');
    expect(ledger).toContain('8fe1ae4f25d034d3324e49d6bfc7659a06372e73');
    expect(entityHistory).toContain(
      '| `dedb80a` | CR-225 | develop | Yes (documentation) | docs(release): record final v1.5.0 closeout PR evidence |',
    );
    expect(entityHistory).toContain(
      '| `a169f05` | CR-230 | qa-and-release | Yes (documentation) | docs(qa): reconcile v1.5.0 closeout ref cleanup |',
    );
    expect(entityHistory).toContain(
      '| `08674c5` | CR-230 | qa-and-release | Yes (documentation) | Merge pull request #821 from sahilsheikh-dev/task/qa-CR-230-prune-v1-5-closeout-refs |',
    );
    expect(entityHistory).toContain(
      '| `8fe1ae4` | CR-230 | develop | Yes (documentation) | Merge pull request #822 from sahilsheikh-dev/qa-and-release |',
    );
    expect(status).toContain('CR-230 (`#820`)');
    expect(status).toContain('Done in develop');
    expect(openItems).not.toContain('## CR-230');
  });

  it('records P28-F-R6-R3 task and phase PR integration', () => {
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const revisionRow = independentEntities.split('\n').find((line) => line.startsWith('| P28-F-R6-R3 |'));
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(revisionRow).toBeDefined();
    expect(revisionRow).toContain('task PR #138');
    expect(revisionRow).toContain('phase PR #139 merged to `develop` at `fd7ba55`');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-F-R6-R3 |')))
      .toContain('Done; Revised by P28-F-R6-R3-R1');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-F-R6-R3-R1 |')))
      .toContain('| Done |');
    expect(status).toContain('P28-F-R6-R3');
    expect(status).toContain('is integrated into `develop` at `fd7ba55`');
  });

  it('structures the device checklist by release and blocks incomplete releases', () => {
    const checklist = readFileSync(
      join(process.cwd(), 'docs/releases/device-test-checklist.md'),
      'utf8',
    );
    const h1 = [...checklist.matchAll(/^# .+$/gm)].map(([heading]) => heading);
    const h2 = [...checklist.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading);
    const expectedSections = [
      'Next release device checks',
      'v1.0.0 device checks',
      'v1.1.0 device checks',
      'v1.1.1 device checks',
      'v1.2.0 device checks',
      'v1.3.0 device checks',
      'v1.4.0 device checks',
      'v1.5.0 device checks',
    ];
    const ids = [...checklist.matchAll(/^\| ([A-Z]+[0-9]+) \|/gm)].map(([, id]) => id);
    const expectedIds = ['X1', 'X2', 'X3', 'X4', 'A1', 'A2', 'A3', 'A4', 'B5', 'B6', 'C7', 'C8', 'D9', 'D10', 'D11', 'D12', 'E13', 'E14', 'E15', 'E16', 'E17', 'F18', 'F19', 'F20', 'G21', 'G22', 'G23', 'H24', 'H25', 'H26', 'H27', 'H28', 'I29', 'I30', 'J31', 'J32', 'J33', 'K34', 'K35', 'K36', 'L37', 'M38', 'N39', 'N40', 'N41', 'N42', 'N43', 'N44', 'O45', 'O46', 'O47', 'O48', 'O49', 'O50', 'O51', 'O52', 'O53', 'O54', 'O55', 'O56', 'O57', 'O58', 'O59', 'O60', 'O61', 'O62', 'O63', 'O64', 'O65', 'O66', 'O67', 'O68', 'O69', 'O70', 'O71', 'O72', 'O73', 'O74', 'O75', 'O76', 'O77', 'O78', 'O79', 'O80', 'O81', 'O82', 'O83', 'O84', 'O85', 'O86', 'O87', 'O88', 'O89', 'O90', 'O91', 'O92', 'O93', 'O94', 'O95', 'O96', 'O97', 'O98', 'O99', 'O100', 'O101', 'O102', 'O103', 'O104', 'O105'];
    expectedIds.push('O110');
    expectedIds.push('O107');
    expectedIds.push('O111');
    expectedIds.push('O112');
    expectedIds.push('O113');
    expectedIds.push('O114');
    expectedIds.push('O115');
    expectedIds.push('O116');
    expectedIds.push('O117');
    expectedIds.push('O118');
    expectedIds.push('O119');
    expectedIds.push('O120');
    expectedIds.push('O121');
    expectedIds.push('O122');
    expectedIds.push('O123');
    expectedIds.push('O124');
    expectedIds.push('O125');
    expectedIds.push('O126');
    expectedIds.push('O127');
    expectedIds.push('O128');
    expectedIds.push('O129');
    expectedIds.push('O130');
    expectedIds.push('O131');
    expectedIds.push('O132');
    expectedIds.push('O133');
    expectedIds.push('O134');
    expectedIds.push('O135');
    expectedIds.push('O136');
    expectedIds.push('O137');
    expectedIds.push('O138');
    expectedIds.push('O139');
    expectedIds.push('O140');
    expectedIds.push('O141');
    expectedIds.push('O142');
    expectedIds.push('O143');
    expectedIds.push('O144');
    expectedIds.push('O145');
    expectedIds.push('O146');
    expectedIds.push('O147');
    expectedIds.push('O148');
    expectedIds.push('O149');
    expectedIds.push('O150');
    expectedIds.push('O151');
    expectedIds.push('O152');
    expectedIds.push('O153');
    expectedIds.push('O154');
    expectedIds.push('O155');
    expectedIds.push('O156');
    expectedIds.push('O157');
    expectedIds.push('O158');
    expectedIds.push('O159');
    expectedIds.push('O160');
    expectedIds.push('O161');
    expectedIds.push('O162');
    expectedIds.push('O163');
    expectedIds.push('O164');
    expectedIds.push('O165');
    expectedIds.push('O166');
    expectedIds.push('O167');
    expectedIds.push('O168');
    expectedIds.push('O169');
    expectedIds.push('O170');
    expectedIds.push('O171');
    expectedIds.push('O172');
    expectedIds.push('O173');
    expectedIds.push('O174');
    expectedIds.push('O175');
    expectedIds.push('O176');
    expectedIds.push('O177');
    expectedIds.push('O178');
    expectedIds.push('O179');
    expectedIds.push('O180');
    expectedIds.push('O181');
    expectedIds.push('O182');
    expectedIds.push('O183');
    expectedIds.push('O184');
    expectedIds.push('O185');
    expectedIds.push('O186');
    expectedIds.push('O187');
    expectedIds.push('O188');
    expectedIds.push('O189');
    expectedIds.push('O190');
    expectedIds.push('O191');
    expectedIds.push('O192');
    expectedIds.push('O193');
    expectedIds.push('O194');
    expectedIds.push('O195');
    expectedIds.push('O196');
    expectedIds.push('O197');
    expectedIds.push('O198');
    expectedIds.push('O199');
    expectedIds.push('O200');
    expectedIds.push('O201');
    expectedIds.push('O202');
    expectedIds.push('O203');
    expectedIds.push('O204');
    expectedIds.push('O205');
    expectedIds.push('O206');
    expectedIds.push('O207', 'O208', 'O209', 'O210', 'O211', 'O212', 'O213', 'O214');


    expect(h1).toEqual(['# WealthWise Android Device Test Checklist']);
    expect(h2[0]).toBe('Next release device checks');
    expect(h2.filter((heading) => expectedSections.includes(heading))).toEqual(expectedSections);
    expect(h2).toContain('Release gate');
    expect(checklist).toContain('any row in ANY section of the device checklist');
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...expectedIds].sort());

    const nextReleaseStart = checklist.indexOf('## Next release device checks');
    const firstReleaseStart = checklist.indexOf('## v1.0.0 device checks');
    const nextRelease = checklist.slice(nextReleaseStart, firstReleaseStart);
    expect(nextRelease).toContain('| App version | TBD (unassigned until release draft finalization) |');
    expect(nextRelease).toContain('| Device model | realme Narzo 60 Pro 5g |');
    expect(nextRelease).toContain('| Android version | 15 Vanilla Ice Cream |');
    expect(nextRelease).toContain('| Tester | sahilsheikh-dev |');
    expect(nextRelease).toContain('| Date | 2027-01-02 |');
    expect(nextRelease).toContain('| ID | Test | Result | Notes |');
    expect(nextRelease).toMatch(/^\| O121 \|.*\| Pass \| Owner-reported by user, 2026-12-08\. \|$/m);
    expect(nextRelease).toMatch(/^\| O122 \|.*\| Pass \| Owner-reported by user, 2026-12-08\. \|$/m);
    expect(nextRelease).toMatch(/^\| O123 \|.*\| Pass \| Owner-reported by user, 2026-12-08\. \|$/m);
    expect(nextRelease).toMatch(/^\| O124 \|.*\| Pass \| P29-U-R3 \/ CR-242; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O125 \|.*\| Pass \| P20-J-R1 \/ P20-L-R2, CR-243; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O126 \|.*\| Pass \| P20-T-R1, CR-243; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O127 \|.*\| Pass \| P6-A \/ CR-243; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O128 \|.*\| Pass \| P20-T-R2 \/ CR-244; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O129 \|.*\| Pass \| P20-J-R2 \/ CR-245 \/ #911; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O130 \|.*\| Pass \| P20-T-R3 \/ CR-245 \/ #912; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O131 \|.*\| Pass \| P35-C-R15 \/ CR-245 \/ #913; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O132 \|.*\| Pass \| P20-T-R4 \/ #929; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(nextRelease).toMatch(/^\| O133 \|.*\| Pass \| P29-U-R4 \/ #926; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);

    for (const heading of expectedSections) {
      const start = checklist.indexOf(`## ${heading}`);
      const nextHeading = checklist.indexOf('\n## ', start + 1);
      const section = checklist.slice(start, nextHeading === -1 ? undefined : nextHeading);
      expect(section).toContain('| Field | Value |');
      for (const field of ['App version', 'Device model', 'Android version', 'Tester', 'Date']) {
        expect(section).toContain(`| ${field} |`);
      }
      expect(section).toContain('| ID | Test | Result | Notes |');

      const results = [...section.matchAll(/^\| ([A-Z]+[0-9]+) \| .*? \| (.*?) \|/gm)];
      if (heading === 'Next release device checks') {
        expect(results).toHaveLength(94);

        expect(results[0]?.[1]).toBe('O121');
        expect(results[0]?.[2]).toBe('Pass');
        expect(results[1]?.[1]).toBe('O122');
        expect(results[1]?.[2]).toBe('Pass');
        expect(results[2]?.[1]).toBe('O123');
        expect(results[2]?.[2]).toBe('Pass');
        expect(results[3]?.[1]).toBe('O124');
        expect(results[3]?.[2]).toBe('Pass');
        expect(results[4]?.[1]).toBe('O125');
        expect(results[4]?.[2]).toBe('Pass');
        expect(results[5]?.[1]).toBe('O126');
        expect(results[5]?.[2]).toBe('Pass');
        expect(results[6]?.[1]).toBe('O127');
        expect(results[6]?.[2]).toBe('Pass');
        expect(results[7]?.[1]).toBe('O128');
        expect(results[7]?.[2]).toBe('Pass');
        expect(results[8]?.[1]).toBe('O129');
        expect(results[8]?.[2]).toBe('Pass');
        expect(results[9]?.[1]).toBe('O130');
        expect(results[9]?.[2]).toBe('Pass');
        expect(results[10]?.[1]).toBe('O131');
        expect(results[10]?.[2]).toBe('Pass');
        expect(results[11]?.[1]).toBe('O132');
        expect(results[11]?.[2]).toBe('Pass');
        expect(results[12]?.[1]).toBe('O133');
        expect(results[12]?.[2]).toBe('Pass');
        continue;
      }

      expect(results.length).toBeGreaterThan(0);
      expect(results.every(([, , result]) => result === 'Pass')).toBe(true);
    }
  });

  it('records CR-119 and keeps the release checklist gate identical across policy docs', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const gate = [
      'A release must not be built, drafted, tagged or published while any row in ANY section of the device checklist (the Next release section and every earlier section) has a Result other than Pass.',
      'Not run, Fail and Blocked all block. Check the checklist first; if blocked, stop and report the blocking IDs, and do not start the build or the GitHub Release draft.',
      'A Pass may only be recorded from an owner-observed or owner-reported device result, never inferred from automated tests or Expo exports.',
      "Only an explicit written owner waiver for named IDs lifts the block; record the waiver in the ledger (Owner-run actions log) and in the release note, and leave the row's Result unchanged.",
    ].join(' ');
    const maintenance = [
      "Maintenance rules: new device checks go under Next release device checks (or the decided version's section) with the next free ID, never into a published release's section, never renumbered.",
      'When the next version is decided, retitle that section `## vX.Y.Z device checks (next release)` and fill its App version.',
      'On publication, retitle it `## vX.Y.Z device checks`, set the published date, move it to the bottom of the version list (ascending order), and create a new empty `## Next release device checks` section at the top.',
      'Device-check results the owner reports are recorded under rule R8 (Owner-run actions log) with their evidence.',
    ].join(' ');
    const policyDocs = [
      'AGENTS.md',
      'docs/memory/rules.md',
      'docs/releases/README.md',
      'docs/releases/RELEASE_PROMPT.md',
      'docs/releases/release-config.md',
      'docs/releases/build-config.md',
      'docs/releases/device-test-checklist.md',
    ];

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-119 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-119 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-119 |'))).toHaveLength(1);
    expect(status).toContain('CR-119');
    expect(openItems).toContain('O61–O74');
    for (const policyPath of policyDocs) {
      const document = readFileSync(join(process.cwd(), policyPath), 'utf8');
      expect(document).toContain(gate);
      if (policyPath !== 'AGENTS.md') expect(document).toContain(maintenance);
    }
  });

  it('records owner-reported physical-device validation as Pass', () => {
    const checklist = readFileSync(
      join(process.cwd(), 'docs/releases/device-test-checklist.md'),
      'utf8',
    );
    const reportedRows = ['O54', 'O55', 'O56', 'O57', 'O58', 'O59', 'O60'];

    for (const id of reportedRows) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass | Owner-reported, 2026-11-11.');
    }
  });

  it('records owner-approved plans and resolves accepted follow-ups', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P40-B |')))
      .toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P42-A |')))
      .toContain('| Done; Revised by P42-A-R1 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P42-A-R1 |')))
      .toContain('| Done |');
    expect(register.split('\n').filter((line) => line.startsWith('| CR-109 |'))).toHaveLength(1);
    expect(register.split('\n').find((line) => line.startsWith('| CR-109 |')))
      .toContain('P42-A task PR #142');
    expect(register.split('\n').find((line) => line.startsWith('| CR-109 |')))
      .toContain('phase PR #143');
    expect(register.split('\n').find((line) => line.startsWith('| CR-109 |')))
      .toContain('898812110a07176434533b9f638b71fa6aef80d0');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-109 |'))).toHaveLength(1);
    expect(openItems).toContain('P42-A is integrated into `develop`');
    expect(status).toContain('P42-A-R1 records task PR #142 and phase PR #143');
    expect(openItems).toContain('A true in-app update check is approved for future planning');
    expect(openItems).toContain('Once-only frequency for investment plans or liabilities is approved for future planning');
    expect(openItems).toContain('Public adoption is an approved future project goal');
    expect(openItems).toContain('P31-D privacy statement is approved');
    expect(openItems).toContain('The owner confirms Sahil Aspak Sheikh as the MIT copyright holder');
    expect(openItems).toContain('P40-B is approved and Planned after P40-A');
    expect(openItems).toContain('Configure branch protection after P31-E passes a real PR run');
    expect(openItems).toContain('Retain the existing stale phase tags');
    expect(openItems).toContain('P29-J is resolved for now');
    expect(openItems).toContain('CR-3 is resolved by owner acceptance');
    expect(openItems).toContain('No fresh backup is requested');
    expect(openItems).toContain('Node 26 is accepted; no Node 24 repair is requested');
    expect(openItems).toContain('The owner accepts the previous documentation-only verification scope');
    expect(openItems).toContain("`codex-changes` was deleted at the owner's direction; no work is to be ported");
  });

  it('records CR-110-R1 planned scope and separates lifecycle activities from phases', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').filter((line) => /^\| P43-(?:A|B|E|F|G) \|/.test(line))).toHaveLength(5);
    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-E |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-B |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-A |'))).toContain('| Done |');
    const workPlacement = dashboard.split('\n').find((line) => line.startsWith('| P43-F |')) ?? '';
    expect(workPlacement).toContain('| Done; Revised by P43-F-R1 |');
    expect(workPlacement).toContain('task PR #153');
    expect(workPlacement).toContain('phase PR #154');
    expect(workPlacement).toContain('6e8632f61226fabbfdeca1040f6dee097a808607');
    expect(workPlacement).toContain('faa126ba75ee58ee703b8e43b375aece91c8f4d1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-F-R1 |'))).toContain('| Done |');
    const lifecycleRename = dashboard.split('\n').find((line) => line.startsWith('| P43-A |')) ?? '';
    expect(lifecycleRename).toContain('a2fa24f930da15c49f779577eb749b33f11a7059');
    expect(lifecycleRename).toContain('9d914638e50462cbadef84df3294ed07cbf42732');
    expect(register.split('\n').filter((line) => line.startsWith('| CR-110-R1 |'))).toHaveLength(1);
    expect(register.split('\n').find((line) => line.startsWith('| CR-110 |'))).toContain('Revised by CR-110-R1');
    expect(register.split('\n').find((line) => line.startsWith('| CR-110-R1 |'))).toContain('| Planned |');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-110-R1 |'))).toHaveLength(1);
    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-110 |'))).toContain('Revised by CR-110-R1');
    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-110-R1 |'))).toContain('not started');
    expect(roadmap).toContain('Standalone lifecycle activities (Active; outside numbered development phases)');
    expect(roadmap).toContain('**`cleanup`**');
    expect(roadmap).toContain('**`qa-and-release`**');
    expect(roadmap).toMatch(/Documentation\s+reordering only; Git chronology remains unchanged/);
    expect(roadmap).toContain('list has not yet been supplied or approved');
    const emergencyFund = dashboard.split('\n').find((line) => line.startsWith('| P21-F |')) ?? '';
    expect(emergencyFund).toContain('Done; Revised by P21-F-R1');
    expect(emergencyFund).toContain('effective target = max(stored target, three-month floor)');
    expect(emergencyFund).toContain('three-month minimum floor');
    expect(emergencyFund).toContain('font-scale tests at 1.0/1.3/2.0');
    const transactionForm = dashboard.split('\n').find((line) => line.startsWith('| P20-W |')) ?? '';
    expect(transactionForm).toContain('| Done; Revised by P20-W-R1 and P20-W-R2 |');
    expect(transactionForm).toContain('D1/D2 schema-free scope');
    expect(transactionForm).toContain('Owner decision DEC-P20W-D3-SCHEMA24 assigns schema v24 to P20-W and replans P36-A/B to v25');
    expect(emergencyFund).toContain('font-scale tests at 1.0/1.3/2.0');
    expect(emergencyFund).toContain('owner-supplied Gate 4 exit 1 (20/21; six SDK 57 patch mismatches)');
    expect(emergencyFund).toContain('local Gate 4 attempt exit 1 (`ENOTFOUND registry.npmjs.org`)');
    expect(emergencyFund).toContain('Gates 5–6 exit 0');
    const emergencyFundIntegration = dashboard.split('\n').find((line) => line.startsWith('| P21-F-R1 |')) ?? '';
    expect(emergencyFundIntegration).toContain('| Done |');
    expect(emergencyFundIntegration).toContain('task PR #170');
    expect(emergencyFundIntegration).toContain('c877f6d19e35c0b9fbcba90e9722da7531948c8e');
    expect(emergencyFundIntegration).toContain('phase PR #171');
    expect(emergencyFundIntegration).toContain('2e5e18a7a2be207387a7462b039547f51b0e4631');
    expect(emergencyFundIntegration).toContain('Placement: rule 2;');
    expect(register.split('\n').find((line) => line.startsWith('| CR-117 |'))).toContain('| Done; Revised by P21-F-R1 |');
    expect(register.split('\n').find((line) => line.startsWith('| CR-117 |'))).toContain('Task PR #170');
    expect(register.split('\n').find((line) => line.startsWith('| CR-117 |'))).toContain('phase PR #171');
    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-117 |'))).toContain('Revised by P21-F-R1');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P21-F-R1 |'))).toHaveLength(1);
    expect(branchIndex).toMatch(/\| P21 \| `phase\/21-emergency-fund` \| `phase-21-complete` \| `[0-9a-f]+` \| 12 \|/);
    expect(openItems).toContain('P21-F is integrated into `develop` through PR #170 and PR #171');
    expect(status).toContain('P21-F-R1 records task PR #170 and phase PR #171');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-W |')))
      .toContain('Owner decision DEC-P20W-D3-SCHEMA24 assigns schema v24 to P20-W and replans P36-A/B to v25');
    expect(roadmap).toContain('one issue per ledger part or CR');
    expect(roadmap).toContain('API rate and noise concerns');
    expect(branchIndex).toContain('| P43 | `phase/43-lifecycle-and-transaction-planning` | — | — | 8 |');
    expect(branchIndex).toContain('Independent entity branch index');
    expect(branchIndex).toContain('| `cleanup` | `cleanup` | `phase/27-cleanup` | `phase-27-complete` | Active |');
    expect(branchIndex).toContain('| `qa-and-release` | `qa-and-release` | `phase/28-qa-and-release` | `phase-28-complete` | Active |');
    expect(branchIndex).toContain('| `schema-migration` | `schema-migration` | `phase/07-schema-migration` | `phase-07-complete` | Active |');
    expect(branchIndex).toContain('| `documentation` | `documentation` | — | — | Active |');
    expect(roadmap).not.toMatch(/^\d+\. \*\*P(?:27|28) —/m);
    expect(roadmap).toContain('P27/P28 remain completed historical milestones');
    expect(roadmap).toContain('P21-F (Previously: P43-C) is Done: one Emergency Fund edit action and combined target/allocation form');
    expect(roadmap).toContain('P20-W (Previously: P43-D)');
    expect(roadmap).toContain('P43-E — GitHub issue strategy');
    expect(roadmap).toContain('P43-F — Work placement and CM-2');
    expect(roadmap).toContain('P43-G — Owner-approval planning reconciliation');
    expect(openItems).toContain('## CR-110-R1 planned work');
    expect(openItems).toContain('phase/43-lifecycle-and-transaction-planning');
    expect(status).toContain('**CR-110-R1 (2026-11-12) is Planned only:**');
  });

  it('records the P20-A-R3 linked savings Paid implementation and verification status', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P20-A-R3 |'));

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R2 |')))
      .toContain('Revised by P20-A-R2-R1 and P20-A-R3');
    expect(revision).toContain('| Done; Revised by P20-A-R3-R1 |');
    expect(revision).toContain('Dependencies: none');
    expect(revision).toContain('Reproduced two plan/snapshot link-placement failures');
    expect(revision).toContain('one Deposit entry');
    expect(revision).toContain('no new Budget row');
    expect(revision).toContain('Cash, Savings and Other');
    expect(revision).toContain('Fixed deposit excluded');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P20-A-R3 |'))).toHaveLength(1);
    expect(promptLog.split('\n').find((line) => line.startsWith('| P20-A-R3 |')))
      .toContain('| In progress;');
    expect(roadmap).toContain('P20-A-R3 — Linked one-time savings Paid from Transactions (Done');
  });

  it('records P20-T-R2 close behavior and its pending physical-device check', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(
      join(process.cwd(), 'docs/releases/device-test-checklist.md'),
      'utf8',
    );
    const parent = dashboard.split('\n').find((line) => line.startsWith('| P20-T |'));
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P20-T-R2 |'));

    expect(parent).toContain('Revised by P20-T-R1, P20-T-R2, P20-T-R3, P20-T-R4, P20-T-R5, P20-T-R6, P20-T-R7, P20-T-R8, P20-T-R9, and P20-T-R10');
    expect(revision).toContain('Done');
    expect(revision).toContain('#902');
    expect(revision).toContain('O128 Not run');
    expect(register).toContain('| CR-244 |');
    expect(register).toContain('PR #906 merged to develop at `f447838f`');
    expect(register).toContain('Issue #902 closed/status:done');
    expect(status).toContain('P20-T-R2 / CR-244 (`#902`)');
    expect(status).toContain('Complete in develop');
    expect(openItems).toContain('## P20-T-R2 / #902');
    expect(openItems).toContain('PR #906 merged to `develop`');
    expect(checklist).toMatch(/^\| O126 \|.*\| Pass \|/m);
    expect(checklist).toMatch(/^\| O128 \|.*\| Pass \| P20-T-R2 \/ CR-244;/m);
    expect(checklist).toMatch(/^\| O130 \|.*\| Pass \| P20-T-R3 \/ CR-245 \/ #912;/m);
  });

  it('records the CR-245 UI revisions and keeps O129-O131 Not run', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const history = ledger.split('## 11. Session and release log')[1]?.split('## 12. Phase branch index')[0] ?? '';

    for (const [id, issue, deviceId] of [
      ['P20-J-R2', '#911', 'O129'],
      ['P20-T-R3', '#912', 'O130'],
      ['P35-C-R15', '#913', 'O131'],
    ]) {
      expect(dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
      expect(promptLog.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
      expect(dashboard).toContain(issue);
      const deviceCheck = checklist.split('\n').find((line) => line.startsWith(`| ${deviceId} |`));
      expect(deviceCheck).toContain('| Pass |');
    }

    expect(register.split('\n').filter((line) => line.startsWith('| CR-245 |'))).toHaveLength(1);
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-J-R2 |')))
      .toContain('Task #916 -> P20; phase PR #920 -> develop');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-T-R3 |')))
      .toContain('| Done; Revised by P20-T-R4 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-T-R3 |')))
      .toContain('Task #917 -> P20');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-T-R3 |')))
      .toContain('G1–G6 `0,0,0,0,0,0`');
    expect(register).toContain('#915–#924 reconciled');
    expect(status).toContain('CR-245 / P20-J-R2, P20-T-R3, P35-C-R15');
    expect(openItems).toContain('## CR-245 Settings and due-action revisions (#911 closed; O129–O131 Not run)');
    expect(history).toContain('2026-12-08T22:28:40+05:30');
    expect(history).toContain('#916 merged to P20 at');
    expect(history).toContain('PRs #906–#909 are absent from');
  });

  it('records P20-A-R4 and reconciles historical PRs with current merged state', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const reconciliation = ledger.split('### DOCS-REMOTE-SYNC-2026-12-01')[1]?.split('### Owner-run actions log')[0] ?? '';
    const archive = readFileSync(join(process.cwd(), 'docs/memory/archive/session-and-release-log.md'), 'utf8');
    const latestReconciliation = archive.split('### DOCS-REMOTE-SYNC-2026-12-03')[1]?.split('\n### ')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const decisions = readFileSync(join(process.cwd(), 'docs/memory/decisions.md'), 'utf8');
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P20-A-R4 |'));
    const monthlyRevision = dashboard.split('\n').find((line) => line.startsWith('| P20-A-R4-R1 |'));

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A |')))
      .toContain('Revised by P20-A-R4-R1');
    expect(revision).toContain('related P20-A/#677');
    expect(revision).toContain('Task PR #690 merged to P20');
    expect(revision).toContain('Revised by P20-A-R4-R1');
    expect(revision).toContain('earlier owner-reported O110 Pass was superseded');
    expect(revision).toContain('Placement: rule 2;');
    expect(monthlyRevision).toContain('Reproduced duplicate actual-only row');
    expect(monthlyRevision).toContain('98 focused tests pass');
    expect(monthlyRevision).toContain('All six ordered gates pass');
    expect(monthlyRevision).toContain('3ad408fa21498151b556caea64ad6990c3ce4a13');
    expect(monthlyRevision).toContain('PR #747 merged to `phase/20-budget`');
    expect(monthlyRevision).toContain('99551381499458715717004a00f3bab00ee9287d');
    expect(monthlyRevision).toContain('O110/O114 were Not run pending owner retests, then owner-reported Pass on 2026-12-04');
    expect(monthlyRevision).toContain('Placement: rule 2;');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P20-A-R4 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P20-A-R4-R1 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-210 |'))).toHaveLength(1);
    expect(roadmap).toContain('P20-A-R4 — Correct one-time investment Budget attribution');
    expect(roadmap).toContain('P20-A-R4-R1 — Fix monthly linked manual-holding Budget attribution');
    expect(checklist).toContain('| O110 |');
    expect(checklist.split('\n').find((line) => line.startsWith('| O110 |')))
      .toMatch(/\| Pass \|.*owner-reported post-fix physical-device verification, 2026-12-04/);
    expect(checklist.split('\n').find((line) => line.startsWith('| O114 |')))
      .toMatch(/\| Pass \|.*owner-reported post-fix physical-device verification, 2026-12-04/);
    expect(decisions).toContain('DEC-P20-A-R4');
    expect(changelog).toContain('P20-A-R4');
    expect(status).toContain('P20-A-R4 / #677');
    expect(status).toContain('O110 was kept `Not run` pending revision P20-A-R4-R1 (`#743`) and post-fix owner retest, and is now owner-reported `Pass` (2026-12-04, CR-222, `#765`)');
    expect(status).toContain('P20-A-R4-R1 (`#743`) — Monthly linked manual-holding Budget attribution. Done in develop; issue closed.');
    expect(openItems).toContain('P20-A-R4');
    expect(openItems).toContain('P20-A-R4-R1 monthly linked manual-holding Budget attribution (Done in develop; #743 closed; O110/O114 Pass)');

    for (const [pr, deviceCheck] of [[686, 'O106'], [687, 'O107'], [688, 'O108'], [689, 'O109']] as const) {
      expect(reconciliation).toContain(`PR #${pr}`);
      expect(reconciliation).toContain(deviceCheck);
      expect(historyMap).toContain(`| #${pr} |`);
    }
    expect(latestReconciliation).toContain('promotions #696–#698');
    expect(latestReconciliation).toContain('PRs #718–#720');
    expect(latestReconciliation).toContain('PRs #721–#723');
    expect(historyMap).toContain('| #690 | P20-A-R4 |');
    expect(historyMap).toContain('| #744 | CR-218 |');
    expect(historyMap).toContain('| #745 | CR-218 |');
    expect(historyMap).toContain('| #746 | P20-A-R4-R1 |');
    expect(historyMap).toContain('| #747 | P20-A-R4-R1 |');
    expect(historyMap).toContain('| #748 | P20-A-R4-R1 |');
    expect(latestReconciliation).toContain('merged by PR #747 into `phase/20-budget`');
    expect(latestReconciliation).toContain('99551381499458715717004a00f3bab00ee9287d');
    expect(latestReconciliation).toContain('promotion PR #748 merged to `develop`');
    expect(latestReconciliation).toContain('6aa07496493c2c3a672e826d4ea520a048bb1c7c');
    expect(latestReconciliation).toContain('P20/P29/P44 promotions #696–#698 merged to `develop` at');
    expect(latestReconciliation).toContain('190d47f12fd9445d4a36ecc708853aa92ee2c53f');
  });

  it('records completed P20-U-R1 findings and fix evidence', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p20u = dashboard.split('\n').find((line) => line.startsWith('| P20-U |'));
    const p20uR1 = dashboard.split('\n').find((line) => line.startsWith('| P20-U-R1 |'));
    expect(p20u).toContain('Done; Revised by P20-U-R1');
    expect(p20uR1).toContain('| Done |');
    expect(p20uR1).toContain('superseded CR-115’s earlier');
    expect(p20uR1).toContain('four following-scope Income schedule snapshot defects');
    expect(p20uR1).toContain('O73 physical-device check remains Not run');
    expect(p20uR1).toContain('Real-form edit reproduced amount loss when optional fields were cleared');
    expect(p20uR1).toContain('category-line action also dropped `holdingId` in both scopes');
    expect(p20uR1).toContain('Placement: initial work rule 2; continuations rule 3;');

    // Exact fields in evidence/scope
    expect(p20uR1).toContain('start month, frequency, due day');
    expect(p20uR1).toContain('both scopes');
    expect(p20uR1).toContain('H1–H5 findings are recorded in CONT3');
    expect(ledger).toContain('Overall progress ██████████ 97% (339/350)');

    expect(ledger).toContain('P20         ██████████ 99% (80/81)');

    const o73 = checklist.split('\n').find((line) => line.startsWith('| O73 |'));
    expect(o73).toContain('one-time and recurring');
    expect(o73).toContain('Spend, Invest and Income');
    expect(o73).toContain('restart');

    // Register and prompt log checks
    expect(register).toContain('| CR-115 |');
    expect(register).toContain('| CR-116 |');
    expect(register).toContain('| CR-117 |');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P20-U-R1 |'))).toHaveLength(1);
    expect(roadmap).toContain('P20-U-R1');
    expect(branchIndex).toMatch(/\| P20 \| `phase\/20-budget` \| `phase-20-complete` \| `567549354ac145032eafe518e20c874ed08d9e1d` \| 81 \|/);

    // Entity checks: CR-115 belongs in documentation entity under Section 13
    expect(independentEntities).toContain('| CR-115 |');
  });

  it('records CR-113 owner approvals while P21-F proceeds under that authorization', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(register.split('\n').find((line) => line.startsWith('| CR-113 |'))).toContain('| Done |');
    for (const [id, decision] of [
      ['P21-F', 'Owner explicitly authorized editing'],
      ['P33-B', 'Android widget implementation is approved'],
      ['P34-A', 'scope and platform research approved'],
      ['P35-B', 'Owner has given a Go'],
      ['P43-B', 'Owner approved the non-release tag-cleanup scope'],
      ['P43-E', 'Owner approved the GitHub issue strategy'],
      ['P44-A', 'Transactions stack route'],
      ['P39-A', 'Owner approved keeping P39-A–H in P39'],
      ['P40-A', 'Owner approved keeping P40-A/B in P40'],
    ]) {
      expect(dashboard.split('\n').find((line) => line.startsWith(`| ${id} |`))).toContain(decision);
    }
    expect(openItems).toContain('this update starts no research');
    expect(openItems).toContain('The exact proposed deletion list has not been supplied');
  });

  it('records P44 and CM-2 as separate planned work under CR-111', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(dashboard.split('\n').filter((line) => /^\| P44-[A-D] \|/.test(line))).toHaveLength(4);
    for (const [id, dependency] of [
      ['P44-A', 'none'],
      ['P44-B', 'P44-A'],
      ['P44-C', 'P44-B'],
      ['P44-D', 'P44-C'],
    ]) {
      const row = dashboard.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain(`Dependencies: ${dependency}`);
      if (id === 'P44-A') {
        expect(row).toContain('| Done |');
        expect(row).toContain('CR-205');
      } else if (id === 'P44-B') {
        expect(row).toContain('| Done |');
        expect(row).toContain('CR-206');
      } else if (id === 'P44-C') {
        expect(row).toMatch(/\| Done; Revised by P44-C-R1, P44-C-R2, and P44-C-R3 \|/);
        expect(row).toContain('CR-207');
      } else if (id === 'P44-D') {
        expect(row).toContain('| Done |');
        expect(row).toContain('CR-208');
      } else {
        expect(row).toContain('| Planned |');
        expect(row).toContain('Evidence: not started');
      }
    }
    expect(dashboard).not.toContain('| CM-2 |');
    expect(register.split('\n').filter((line) => line.startsWith('| CR-111 |'))).toHaveLength(1);
    expect(register.split('\n').find((line) => line.startsWith('| CM-2 |')))
      .toContain('| Active |');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-111 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CM-2 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => /^\| P44-[A-D] \|/.test(line))).toHaveLength(4);
    expect(roadmap).toContain('P44-A — Design');
    expect(roadmap).toContain('P44-B — Pure daily totals selector');
    expect(roadmap).toContain('P44-C — Spending heat map screen and route');
    expect(roadmap).toContain('P44-D — Demo data, layout, accessibility and device checklist');
    expect(roadmap).toContain('owner approved a Transactions stack route');
    expect(roadmap).toContain('unbounded\n      month navigation');
    expect(roadmap).toContain('50-year and 126-year stress fixtures');
    expect(roadmap).toContain('all inflows\n      in Income');
    expect(roadmap).toContain('no\n      persisted schema change is Assumed');
    expect(roadmap).toContain('plain seven-column React Native View');
    expect(roadmap).toContain('CM-2 Git sync rule (Active; enforced)');
    expect(roadmap).toContain('git fetch --all --prune');
    expect(register.split('\n').find((line) => line.startsWith('| CM-2 |')))
      .toContain('| Active |');
    expect(branchIndex).toContain('| P44 | `phase/44-spending-heatmap` | — | — | 6 |');
    expect(status).toContain('CR-111');
    expect(openItems).toContain('CR-111');
  });

  it('enforces current placement records, lifecycle names and CM-2 wording', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const rules = ledger.split('## 3. Standing rules')[1]?.split('## 4. Architecture and decisions')[0] ?? '';
    const placementMoves = ledger.split('### Placement moves')[1]?.split('\n### ')[0] ?? '';
    const exactCm2 = 'After any merge that lands on a target branch (task->phase, phase->develop, release->main, main->develop): git fetch --all --prune; git switch <target>; git pull --ff-only. Refuse and report if the worktree is dirty, the fast-forward fails or the target has no upstream. This rule never authorizes pushing; R3 is unchanged.';
    const finalDevelopWorkspaceRule = 'After all approved changes have reached `develop` and CM-2 synchronization is complete, finish with the primary repository workspace on clean, up-to-date `develop`. If `develop` is checked out in another worktree, detach or move that worktree only if it is clean and agent-managed; never disturb a dirty or owner-controlled worktree. If a safe switch is not possible, stop and report the blocker.';
    const scopedDocs = ['AGENTS.md', 'CONTRIBUTING.md', 'docs/PROGRESS.md', 'docs/memory/rules.md', 'docs/memory/status.md', 'docs/memory/open-items.md', 'docs/memory/project.md', 'docs/releases/README.md'];

    expect(rules).toContain('R6 — Work placement');
    expect(register).toContain(exactCm2);
    for (const name of ['AGENTS.md', 'docs/memory/rules.md', 'docs/PROGRESS.md']) {
      const content = readFileSync(join(process.cwd(), name), 'utf8').replace(/\s+/g, ' ');
      expect(content).toContain(finalDevelopWorkspaceRule);
    }
    expect(register).toContain('| CR-217 |');
    expect(register.split('\n').filter((line) => line.startsWith('| CR-112 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-112 |'))).toHaveLength(1);
    expect(ledger).toContain('Placement moves');
    expect(placementMoves).toContain('P43-C');
    expect(placementMoves).toContain('P43-D');
    expect(placementMoves).toContain('P31-E');
    // Placement cutoff: CR-112. Earlier part rows are grandfathered; each
    // new or moved row introduced by this task is checked below.
    for (const id of ['P21-F', 'P20-W', 'P20-W-R1', 'P43-F', 'P43-F-R1']) {
      const rows = dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatch(/Placement: rule [1-5]; searched .+; related .+; reason:?.+/);
    }
    for (const name of scopedDocs) {
      const content = readFileSync(join(process.cwd(), name), 'utf8');
      for (const oldName of ['phase/27-cleanup', 'phase/28-qa-and-release']) {
        for (const paragraph of content.split(/\n\s*\n/).filter((candidate) => candidate.includes(oldName))) {
          expect(paragraph.toLowerCase().replace(/\s+/g, ' '))
            .toContain(`historical branch name: \`${oldName}\``);
        }
      }
    }
    expect(dashboard).not.toContain('| P43-C |');
    expect(dashboard).not.toContain('| P43-D |');
    expect(dashboard).not.toContain('| P31-E |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P21-F |'))).toHaveLength(1);
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-W |'))).toHaveLength(1);
    const standaloneCi = ledger.split('\n').filter((line) => line.includes('Previously: P31-E'));
    expect(standaloneCi).toHaveLength(1);
    expect(standaloneCi[0]).toMatch(/Placement: rule 1; searched .+; related .+; reason:?.+/);
  });

  it('records the CR-112 Doctor retry and complete ordered gate rerun', () => {
    const verification = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';

    expect(verification).toContain('The first `npx expo-doctor` attempt exited 1');
    expect(verification).toContain('A network retry exited 0 with 21/21 checks');
    expect(verification).toContain('npm test -- --coverage --watchman=false');
    expect(verification).toContain('1,324 passed, 1 skipped (1,325 total)');
    expect(verification).toContain('| 4 | `npx expo-doctor` | 0; 21/21 checks passed |');
    expect(verification).toContain('| 6 | `npx expo export --platform ios` | 0 |');
  });

  it('lists every fix and CR in the dashboard or register', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const statusRecords = `${dashboard}\n${register}`;
    for (const id of [
      'FX-BASE', 'FX-U1', 'FX-U2', 'FX-U3', 'FX-U4',
      'FX-B1', 'FX-B2',
      'FX-T1', 'FX-T2', 'FX-T3', 'FX-T4', 'FX-T5',
      'FX-S1', 'FX-S2', 'FX-I1', 'FX-L1', 'FX-L2',
      'FX-E1', 'FX-E2',
      'CH-1', 'CH-2', 'CH-3', 'CH-4',
      'CR-1', 'CR-2', 'CR-3', 'CR-4', 'CR-5', 'CR-6', 'CR-7',
      'CR-8', 'CR-9', 'CR-10', 'CR-11', 'CR-12', 'CR-13', 'CR-14',
      'CR-15', 'CR-16', 'CR-17', 'CR-18', 'CR-19', 'CR-20', 'CR-21',
      'CR-22', 'CR-23', 'CR-24', 'CR-25', 'CR-26', 'CR-27', 'CR-28',
      'CR-29', 'CR-30', 'CR-31', 'CR-32', 'CR-33', 'CR-34', 'CR-35', 'CR-36',
      'CR-37', 'CR-38', 'CR-39', 'CR-40', 'CR-41', 'CR-42', 'CR-43', 'CR-44', 'CR-45', 'CR-46',
      'CR-47', 'CR-48', 'CR-49', 'CR-50', 'CR-51', 'CR-52', 'CR-53', 'CR-54', 'CR-55', 'CR-56', 'CR-57',
      'CR-58', 'CR-59', 'CR-60', 'CR-61', 'CR-62', 'CR-63', 'CR-64', 'CR-65',
      'CR-66', 'CR-67', 'CR-68', 'CR-69', 'CR-70', 'CR-71', 'CR-72', 'CR-73', 'CR-74', 'CR-75',
      'CR-76', 'CR-77', 'CR-78', 'CR-79', 'CR-80', 'CR-81', 'CR-82', 'CR-83', 'CR-84', 'CR-85', 'CR-86', 'CR-87',
      'CR-88', 'CR-89', 'CR-90', 'CR-91', 'CR-92', 'CR-93', 'CR-94', 'CR-95', 'CR-96', 'CR-97', 'CR-98', 'CR-99', 'CR-100', 'CR-101', 'CR-102', 'CR-103', 'CR-106', 'CR-107', 'CR-109', 'CR-110', 'CR-111', 'CR-115', 'CR-116',
    ]) {
      expect(statusRecords).toContain(id);
    }

    for (const id of [
      'FX-BASE', 'FX-U1', 'FX-U2', 'FX-U3', 'FX-U4',
      'FX-B1', 'FX-B2',
      'FX-T1', 'FX-T2', 'FX-T3', 'FX-T4', 'FX-T5',
      'FX-S1', 'FX-S2', 'FX-I1', 'FX-L1', 'FX-L2',
      'FX-E1', 'FX-E2',
    ]) {
      expect(dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
    }
  });

  it('does not retain the prompt archive directory', () => {
    expect(existsSync(join(process.cwd(), 'docs', 'prompts'))).toBe(false);
  });

  it('logs every prompt ID exactly once', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const promptIds = [
      'P35-C-R15',
      'P41-B-R1', 'CR-110-R1', 'CR-111', 'CR-113', 'CR-116', 'P20-S-R2', 'P43-G', 'P43-G-R1', 'CM-2',
      'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P06-FIX-R1',
      'P6-A',
      'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14',
      'P15-A', 'P15-A2', 'P15-B', 'P15-C',
      'P16-A', 'P16-B', 'P16-C', 'P17-A', 'P17-B', 'P17-C',
      'P18-R0', 'P18-R1', 'P18-R2', 'P18-R3', 'P18-R4', 'P18-R5',
      'P18-R6', 'P18-LEDGER', 'P18-R7',
      'P19-A', 'P19-B', 'P20-A', 'P20-A-R1', 'P20-A-R2', 'P20-A-R2-R1', 'P20-A-R3', 'P20-B', 'P20-C', 'P20-D', 'P20-E', 'P20-F',
      'P20-G', 'P20-H', 'P20-I', 'P20-J', 'P20-J-R1', 'P20-J-R2', 'P20-K', 'P20-L', 'P20-L-R2', 'P20-M', 'P20-N', 'P20-N-R1', 'P20-N-R2', 'P20-O', 'P20-P', 'P20-Q', 'P20-R', 'P20-S', 'P20-S-R1', 'P20-S-R1-R1', 'P20-S-R2', 'P20-T', 'P20-T-R1', 'P20-T-R2', 'P20-T-R3', 'P20-U', 'P20-U-R1', 'P20-W', 'P20-W-R1', 'P21-A', 'P21-B', 'P21-C', 'P21-C1', 'P21-D', 'P21-F', 'P22-A', 'P23-A', 'P23-B', 'P24-A', 'P25-A', 'P25-B', 'P25-C', 'P25-D', 'P25-E', 'P26-A', 'P27-A',
      'P23-C', 'P23-D', 'P25-F',
      'P28-A', 'P28-A-R1', 'P28-B', 'P28-C', 'P28-C-R1', 'P28-C-R2', 'P28-C-R3', 'P28-C-R4', 'P28-D', 'P28-E', 'P28-E-R1', 'P28-E-R2', 'P28-E-R3', 'P28-E-R4', 'P28-E-R5', 'P28-E-R5-R1', 'P28-F', 'P28-F-R1', 'P28-F-R2', 'P28-F-R2-R1', 'P28-F-R3', 'P28-F-R3-R1', 'P28-F-R3-R2', 'P28-F-R3-R3', 'P28-F-R3-R3-R1', 'P28-F-R4', 'P28-F-R4-R1', 'P28-F-R4-R1-R1', 'P28-F-R4-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1-R1', 'P28-F-R6-R2', 'P28-F-R6-R3', 'P28-F-R6-R3-R1',
      'P29-A', 'P29-B', 'P29-C', 'P29-D', 'P29-E', 'P29-F', 'P29-F2', 'P29-F3', 'P29-F4', 'P29-G', 'P29-H', 'P29-I', 'P29-J', 'P29-K', 'P29-L', 'P29-M', 'P29-N', 'P29-M2', 'P29-O', 'P29-O-R1', 'P29-O1-R1', 'P29-O1-R2', 'P29-O1-R3', 'P29-O2', 'P29-Q', 'P29-R', 'P29-S', 'P29-T', 'P29-U', 'P29-V', 'P29-W', 'P29-W-R1', 'P29-W-R2', 'P29-X', 'P29-Y', 'P29-Z',
      'P29-AA', 'P29-AB', 'P29-AB-R1', 'P29-AB-R2', 'P29-AB-R2-R1', 'P30-A', 'P30-B', 'P30-C', 'P41-A', 'P44-A', 'P44-B', 'P44-C', 'P44-D',
      'CR-92', 'CR-93', 'CR-94', 'CR-95', 'CR-96', 'CR-106', 'CR-107', 'CR-109', 'CR-110', 'CR-111', 'CR-116', 'CR-245', 'CM-2',
    ];

    const loggedIds = promptLog.split('\n')
      .filter((line) => /^\| P\d/.test(line))
      .map((line) => line.split('|')[1]?.trim());
    expect(loggedIds).toHaveLength(new Set(loggedIds).size);

    for (const id of promptIds) {
      const rows = promptLog.split('\n').filter((line) => line.startsWith(`| ${id} |`));
      expect(rows).toHaveLength(1);
    }
  });

  it('logs every remapped/new part exactly once in the dashboard and prompt log', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const newPartIds = [
      'P41-B-R1', 'P42-A', 'P42-A-R1',
      'P6-A',
      'P16-A', 'P16-B', 'P16-C', 'P17-A', 'P17-B', 'P17-C',
      'P18-R0', 'P18-R1', 'P18-R2', 'P18-R3', 'P18-R4', 'P18-R5',
      'P18-R6', 'P18-LEDGER', 'P18-R7',
      'P19-A', 'P19-B', 'P20-A', 'P20-A-R1', 'P20-A-R2', 'P20-A-R2-R1', 'P20-A-R3', 'P20-B', 'P20-C', 'P20-D', 'P20-E', 'P20-F',
      'P20-G', 'P20-H', 'P20-I', 'P20-J', 'P20-J-R1', 'P20-J-R2', 'P20-K', 'P20-L', 'P20-L-R2', 'P20-M', 'P20-N', 'P20-N-R1', 'P20-N-R2', 'P20-O', 'P20-P', 'P20-Q', 'P20-R', 'P20-S', 'P20-S-R1', 'P20-S-R1-R1', 'P20-T', 'P20-T-R1', 'P20-T-R2', 'P20-T-R3', 'P20-U', 'P20-U-R1', 'P21-A', 'P21-B', 'P21-C', 'P21-C1', 'P21-D', 'P22-A', 'P23-A', 'P23-B', 'P24-A', 'P25-A', 'P25-B', 'P25-C', 'P25-D', 'P25-E', 'P26-A',
      'P23-C', 'P23-D', 'P25-F',
      'P29-A', 'P29-B', 'P29-C', 'P29-D', 'P29-E', 'P29-F', 'P29-F2', 'P29-F3', 'P29-F4', 'P29-G', 'P29-H', 'P29-I', 'P29-J', 'P29-K', 'P29-L', 'P29-M', 'P29-N', 'P29-M2', 'P29-O', 'P29-O-R1', 'P29-O1-R1', 'P29-O1-R2', 'P29-O1-R3', 'P29-O2', 'P29-Q', 'P29-R', 'P29-S', 'P29-T', 'P29-U', 'P29-U-R2', 'P29-V', 'P29-W', 'P29-W-R1', 'P29-W-R2', 'P29-X', 'P29-Y', 'P29-Z',
      'P29-AA', 'P29-AB', 'P29-AB-R1', 'P29-AB-R2', 'P29-AB-R2-R1', 'P30-A', 'P30-B', 'P30-C', 'P41-A', 'P42-A', 'P42-A-R1', 'P43-F', 'P43-F-R1', 'P43-G', 'P43-G-R1', 'P44-A', 'P44-B', 'P44-C', 'P44-D',
      'P35-C-R15',
    ];
    const movedEntityPartIds = [
      'P27-A',
      'P28-A', 'P28-A-R1', 'P28-B', 'P28-C', 'P28-C-R1', 'P28-C-R2', 'P28-C-R3', 'P28-C-R4', 'P28-D', 'P28-E', 'P28-E-R1', 'P28-E-R2', 'P28-E-R3', 'P28-E-R4', 'P28-E-R5', 'P28-E-R5-R1', 'P28-F', 'P28-F-R1', 'P28-F-R2', 'P28-F-R2-R1', 'P28-F-R3', 'P28-F-R3-R1', 'P28-F-R3-R2', 'P28-F-R3-R3', 'P28-F-R3-R3-R1', 'P28-F-R4', 'P28-F-R4-R1', 'P28-F-R4-R1-R1', 'P28-F-R4-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1-R1', 'P28-F-R6-R2', 'P28-F-R6-R3', 'P28-F-R6-R3-R1',
    ];

    for (const id of newPartIds) {
      expect(dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
      expect(promptLog.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
    }
    for (const id of movedEntityPartIds) {
      expect(independentEntities.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
      expect(promptLog.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P41-B |')))
      .toContain('Revised by P41-B-R1');
  });

  it('keeps roadmap statuses, owner gates, and prompt-log scope aligned', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const plannedPartIds = [
      'P33-A', 'P33-B', 'P33-C',
      'P36-A', 'P36-B', 'P36-C', 'P36-D',
      'P37-A', 'P37-B', 'P37-C',
      // P34, P38, P39, P40, P45 complete
    ];

    for (const id of plannedPartIds) {
      const dashboardRows = dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`));
      expect(dashboardRows).toHaveLength(1);
      expect(dashboardRows[0]).toContain('| Planned |');
      expect(roadmap.split('\n').filter((line) => line.includes(`${id} —`))).toHaveLength(1);
      expect(promptLog.split('\n').find((line) => line.startsWith(`| ${id} |`))).toBeUndefined();
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P33-C |')))
      .toContain('iOS distribution');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |')))
      .toContain('P35-B Go');
    for (const phase of [31, 33, 34, 35, 36, 37, 38, 39, 40]) {
      expect(roadmap).toContain(`**P${phase} —`);
    }
  });

  it('uses PN notation outside documented historical commit-subject exclusions', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const progressBlock = dashboard.match(/```text\n([\s\S]*?)\n```/)?.[1] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const dashboardIds = dashboard.split('\n')
      .filter((line) => /^\| P\d+(?:-[A-Za-z0-9-]+)* \|/.test(line))
      .map((line) => line.split('|')[1]?.trim() ?? '');
    const bars = progressBlock.split('\n').slice(1);
    const roadmapLabels = [...roadmap.matchAll(/^\d+\. \*\*(P\d+) —/gm)].map(([, id]) => id);
    const branchLabels = branchIndex.split('\n')
      .filter((line) => /^\| P\d+ \|/.test(line))
      .map((line) => line.split('|')[1]?.trim() ?? '');

    expect(dashboardIds).toContain('P1');
    expect(dashboardIds.every((id) => /^P\d+(?:-[A-Za-z0-9-]+)*$/.test(id))).toBe(true);
    expect(bars.every((line) => /^(?:P\d+|Overall progress)\s/.test(line))).toBe(true);
    expect(roadmapLabels).toContain('P31');
    expect(branchLabels).toEqual([
      ...Array.from({ length: 30 }, (_, index) => `P${index + 1}`),
      'P32', 'P34', 'P35', 'P38', 'P40', 'P41', 'P42', 'P43', 'P44', 'P45',
    ]);

    let inSubjectMap = false;
    const outsideOriginalSubjects = ledger.split('\n').map((line) => {
      if (line.startsWith('### Commit label map')) inSubjectMap = true;
      if (line.startsWith('### Original prompt records')) inSubjectMap = false;
      if (inSubjectMap && line.startsWith('|')) {
        const cells = line.split('|');
        cells[2] = '';
        return cells.join('|');
      }
      return line;
    }).join('\n')
      .replace(/docs: align Phase 29\s+progress counter/g, '')
      .replace(/https?:\/\/\S+/g, '');
    expect(outsideOriginalSubjects).not.toMatch(/\bPhases?\s+\d+\b|\bPhase-\d+\b/);
    expect(ledger).toContain('docs: align Phase 29');
    expect(ledger).toContain('Original subject (`git log --format=%s`)');
  });

  it('documents every identifier prefix used in the dashboard and register', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const glossary = ledger.split('### Glossary')[1]?.split('\n## 2. Status dashboard')[0] ?? '';
    const identifiers = `${dashboard}\n${register}`.match(
      /\b(?:P\d+(?:-[A-Za-z0-9]+)*|CR-\d+|FX-[A-Za-z0-9-]+|CH-\d+|CM-\d+|DEC-[A-Za-z0-9-]+|[NAX]\d+)\b/g,
    ) ?? [];
    const prefixes = new Set<string>();

    for (const id of identifiers) {
      if (id.startsWith('P')) prefixes.add('P');
      if (/-R\d+/.test(id)) prefixes.add('-R<n>');
      for (const prefix of ['CR', 'FX', 'CH', 'CM', 'DEC', 'N', 'X', 'A']) {
        if (id.startsWith(`${prefix}-`) || new RegExp(`^${prefix}\\d`).test(id)) prefixes.add(prefix);
      }
    }

    for (const prefix of prefixes) {
      expect(glossary).toContain(`| \`${prefix}\` |`);
    }
    expect(glossary).toContain('| `P<n>-<part>` |');
  });

  it('maps every legacy ID exactly once in the dashboard Legacy ID column', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const legacyIds = [
      'P15-D', 'P15-E', 'P15-G', 'P15-H', 'P15-I', 'P15-J',
      'P15-fix-0', 'P15-FIX-R1', 'P15-FIX-R2', 'P15-FIX-R3',
      'P15-FIX-R4', 'P15-FIX-R5', 'P15-FIX-R6', 'P15-LEDGER',
      'P15-F', 'P15-K', 'P15-L', 'P15-M',
    ];

    for (const id of legacyIds) {
      const rows = dashboard.split('\n').filter((line) => line.startsWith('|') && line.split('|')[2]?.trim() === id);
      expect(rows).toHaveLength(1);
    }
  });

  it('keeps progress bars, percentages and counts consistent with dashboard statuses', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const progressBlock = dashboard.match(/```text\n([\s\S]*?)\n```/)?.[1] ?? '';
    const rows = dashboard.split('\n').filter((line) =>
      /^\| P\d+(?:-[A-Za-z0-9-]+)* \|/.test(line),
    );
    const rowIds = rows.map((row) => row.split('|')[1]?.trim());
    const counts = new Map<number, { done: number; total: number }>();
    const emptySlots = new Set([27, 28, 32]);

    expect(rowIds).toHaveLength(new Set(rowIds).size);
    for (const row of rows) {
      const cells = row.split('|').map((cell) => cell.trim());
      const id = cells[1];
      const status = cells[3];
      if (!id || !status) continue;
      const phaseMatch = id.match(/^P(\d+)(?:-|$)/);
      if (!phaseMatch) continue;
      const phase = Number(phaseMatch[1]);
      if (emptySlots.has(phase) || status.startsWith('Empty (reserved)')) {
        continue;
      }
      const count = counts.get(phase) ?? { done: 0, total: 0 };
      count.total += 1;
      if (status.startsWith('Done') || status.startsWith('Superseded') || status.startsWith('Cancelled')) count.done += 1;
      counts.set(phase, count);
    }
    expect(rows.some((row) => row.split('|')[3]?.trim().startsWith('Superseded'))).toBe(true);
    expect(rows.some((row) => row.split('|')[3]?.trim().startsWith('Cancelled'))).toBe(true);

    const total = [...counts.values()].reduce((sum, count) => sum + count.total, 0);
    const done = [...counts.values()].reduce((sum, count) => sum + count.done, 0);
    const lastPhase = Math.max(...counts.keys());
    const expected: [string, number, number][] = [
      ['Overall progress', done, total],
      ...Array.from({ length: lastPhase }, (_, index): [string, number, number] | null => {
        const phase = index + 1;
        if (emptySlots.has(phase)) return null;
        const count = counts.get(phase) ?? { done: 0, total: 0 };
        return [`P${phase}`, count.done, count.total];
      }).filter((item): item is [string, number, number] => item !== null),
    ];
    const lines = progressBlock.split('\n');
    expect(lines).toHaveLength(expected.length);

    expected.forEach(([name, completed, partCount], index) => {
      const match = lines[index]?.match(/^(Overall progress|P\d+)\s+([█░]{10})\s+(\d+)%\s+\((\d+)\/(\d+)\)$/);
      expect(match?.[1]).toBe(name);
      const percentage = partCount === 0 ? 0 : Math.round((completed / partCount) * 100);
      const filled = partCount === 0 ? 0 : Math.round((completed / partCount) * 10);
      expect(match?.[2]).toBe(`${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`);
      expect(Number(match?.[3])).toBe(percentage);
      expect(Number(match?.[4])).toBe(completed);
      expect(Number(match?.[5])).toBe(partCount);
    });
    const phase18 = counts.get(18);
    expect(phase18?.total).toBeGreaterThan(0);
    expect(phase18?.done).toBe(phase18?.total);
    for (const phase of [7, 20, 21, 22, 23, 25, 29, 30, 31, 43, 44]) {
      const count = counts.get(phase);
      expect(count?.total).toBeGreaterThan(0);
      if (phase === 7) {
        expect(count?.done).toBe(32);
        expect(count?.total).toBe(32);
      } else if (phase === 6) {
        expect(count?.done).toBe(2);
        expect(count?.total).toBe(2);
      } else if (phase === 20) {
        expect(count?.done).toBe(80);
        expect(count?.total).toBe(81);
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R2 |')))
          .toContain('Revised by P20-A-R2-R1 and P20-A-R3');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R3 |')))
          .toContain('| Done; Revised by P20-A-R3-R1 |');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R2-R1 |')))
          .toContain('| Done |');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S-R1 |')))
          .toContain('Done; Revised by P20-S-R1-R1');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S-R1-R1 |')))
          .toContain('| Done |');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Z |')))
          .toContain('Revised by P20-Z-R1');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Z-R1 |')))
          .toContain('| Done |');
      } else if (phase === 21) {
        expect(count?.done).toBe(12);
        expect(count?.total).toBe(12);
      } else if (phase === 29) {
        expect(count?.done).toBe(64);
        expect(count?.total).toBe(64);
        expect(dashboard.split('\n').find((line) => line.startsWith('| P29-U |')))
          .toContain('Revised by P29-U-R1');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P29-U-R1 |')))
          .toContain('| Done |');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O1-R3 |')))
          .toContain('| Done; Revised by P29-O1-R4 |');
      } else if (phase === 31) {
        expect(count?.done).toBe(4);
        expect(count?.total).toBe(4);
      } else if (phase === 43) {
        expect(count?.done).toBe(8);
        expect(count?.total).toBe(8);
      } else if (phase === 22) {
        expect(count?.done).toBe(2);
        expect(count?.total).toBe(2);
      } else if (phase === 44) {
        expect(count?.done).toBe(7);
        expect(count?.total).toBe(7);
      } else if (phase === 45) {
        expect(count?.done).toBe(5);
        expect(count?.total).toBe(5);
      } else {
        expect(count?.done).toBe(count?.total);
      }
    }
  });

  it('keeps the phase branch index aligned with dashboard subtask counts', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const index = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const counts = new Map<number, number>();
    const emptySlots = new Set([27, 28, 32]);
    for (const line of dashboard.split('\n')) {
      const id = line.split('|')[1]?.trim();
      const phase = id?.match(/^P(\d+)(?:-|$)/);
      if (phase && !emptySlots.has(Number(phase[1]))) {
        counts.set(Number(phase[1]), (counts.get(Number(phase[1])) ?? 0) + 1);
      }
    }

    const rows = index.split('\n').filter((line) => /^\| P\d+ \|/.test(line));
    expect(rows).toHaveLength(40);
    for (const line of rows) {
      const [, phase, branch, tag, commit, count] = line.split('|').map((cell) => cell.trim().replaceAll('`', ''));
      const number = Number(phase?.match(/^P(\d+)$/)?.[1]);
      if (number === 7) {
        expect(branch).toBe('phase/07-cloud-backup');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(18);
        continue;
      }
      if (number === 41) {
        expect(branch).toBe('phase/41-types-frequency-completion');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(5);
        continue;
      }
      if (number === 44) {
        expect(branch).toBe('phase/44-spending-heatmap');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(6);
        continue;
      }
      if (number === 42) {
        expect(branch).toBe('phase/42-owner-decision-reconciliation');
        expect(tag).toBe('—');
        expect(commit).toBe('15c517573ab892f8c26e2e9722669e389f8dd98f');
        expect(Number(count)).toBe(2);
        continue;
      }
      if (number === 34) {
        expect(branch).toBe('phase/34-quick-capture');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(9);
        continue;
      }
      if (number === 35) {
        expect(branch).toBe('phase/35-transaction-auto-detect');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(23);
        continue;
      }
      if (number === 38) {
        expect(branch).toBe('phase/38-skeleton-loaders');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(3);
        continue;
      }
      if (number === 45) {
        expect(branch).toBe('phase/45-first-login-setup');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(5);
        continue;
      }
      if (number === 40) {
        expect(branch).toBe('phase/40-agent-context-hygiene');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(2);
        continue;
      }
      if (number === 43) {
        expect(branch).toBe('phase/43-lifecycle-and-transaction-planning');
        expect(tag).toBe('—');
        expect(commit).toBe('—');
        expect(Number(count)).toBe(8);
        continue;
      }
      if (emptySlots.has(number)) {
        expect(branch).toContain('Empty (reserved)');
        expect(Number(count)).toBe(0);
        if (number === 27) {
          expect(branch).toContain('cleanup (historical branch name: phase/27-cleanup)');
          expect(tag).toBe('phase-27-complete');
          expect(commit).toMatch(/^[0-9a-f]{40}$/);
        } else if (number === 28) {
          expect(branch).toContain('qa-and-release (historical branch name: phase/28-qa-and-release)');
          expect(tag).toBe('phase-28-complete');
          expect(commit).toMatch(/^[0-9a-f]{40}$/);
        } else if (number === 32) {
          expect(tag).toBe('—');
          expect(commit).toBe('—');
        }
        continue;
      }
      const paddedPhase = String(number).padStart(2, '0');
      expect(branch).toMatch(new RegExp(`^phase/${paddedPhase}-[a-z0-9-]+$`));
      expect(tag).toBe(`phase-${paddedPhase}-complete`);
      expect(commit).toMatch(/^[0-9a-f]{40}$/);
      expect(Number(count)).toBe(counts.get(number));
    }
  });

  it('records the unchanged FX/CH IDs, CR-4 through CR-111 and current phase work', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const decisions = ledger.split('## 4. Architecture and decisions')[1]?.split('## 5. Phase history')[0] ?? '';

    expect(`${dashboard}\n${register}`).toContain('CR-3');
    for (const id of [
      'FX-BASE', 'CH-1', 'CH-2', 'CH-3', 'CH-4',
      'CR-4', 'CR-5', 'CR-6', 'CR-7', 'CR-8', 'CR-9', 'CR-10',
      'CR-11', 'CR-12', 'CR-13', 'CR-14', 'CR-15', 'CR-16', 'CR-17',
      'CR-18', 'CR-19', 'CR-20', 'CR-21', 'CR-22', 'CR-23', 'CR-24',
      'CR-25', 'CR-26', 'CR-27', 'CR-28', 'CR-29', 'CR-30', 'CR-31',
      'CR-32', 'CR-33', 'CR-34', 'CR-35', 'CR-36', 'CR-37', 'CR-38', 'CR-39',
      'CR-40', 'CR-41', 'CR-42', 'CR-43', 'CR-44', 'CR-45', 'CR-46',
      'CR-47', 'CR-48', 'CR-49', 'CR-50', 'CR-51', 'CR-52', 'CR-53', 'CR-54', 'CR-55',
      'CR-56', 'CR-57', 'CR-58', 'CR-59', 'CR-60', 'CR-61',
      'CR-62', 'CR-63', 'CR-64', 'CR-65', 'CR-66', 'CR-67', 'CR-68', 'CR-69',
      'CR-70', 'CR-71', 'CR-72', 'CR-73', 'CR-74', 'CR-75', 'CR-76', 'CR-77',
      'CR-78', 'CR-79', 'CR-80', 'CR-81', 'CR-82', 'CR-83', 'CR-84', 'CR-85', 'CR-86', 'CR-87',
      'CR-88', 'CR-89', 'CR-90', 'CR-91', 'CR-92', 'CR-93', 'CR-94', 'CR-95', 'CR-96', 'CR-97', 'CR-106', 'CR-107', 'CR-108', 'CR-109', 'CR-110', 'CR-111', 'CM-2',
    ]) {
      expect(`${dashboard}\n${register}`).toContain(id);
    }
    expect(promptLog).toContain('| P18-LEDGER |');
    expect(promptLog).toContain('| P19-C |');
    expect(promptLog).toContain('| P28-F-R6 |');
    expect(register).toContain('| CR-16 | Templates joins History and Month review; remove Budget header menu. | Superseded by CR-17 |');
    expect(register).toContain('| CR-17 | Put History, Month review and Templates in the Budget header as ordered, accessible right-side icons; no body action row or header menu. | Superseded by CR-24 |');
    expect(register).toContain('| CR-18 | Compact expandable Transactions balance card with four balanced metrics, secondary money/pending caption and review action. | Superseded by CR-22 |');
    expect(register).toContain('| CR-23 | Clear later due slots by paying through them in FIFO order, with atomic records and one-step Undo. | Done |');
    expect(register).toContain("| CR-24 | Replace Budget's three header actions with a single three-dot menu and ordered Budget/global entries. | Superseded by CR-30 |");
    expect(register).toContain('| CR-25 | Format Budget bills/dues and the no-budget card with responsive row layout and actions. | Superseded by CR-32 |');
    expect(register).toContain('| CR-26 | Repair the redundant iOS icon override so Expo Doctor passes. | Done |');
    expect(decisions).toContain('DEC-P20D-CR22');
    expect(decisions).toContain('DEC-P20D-CR23');
    expect(decisions).toContain('DEC-P20D-CR24');
    expect(decisions).toContain('DEC-P20D-CR25');
    expect(decisions).toContain('DEC-BUDGET-SCREEN');
    expect(decisions).toContain('DEC-P20H-retired');
    expect(decisions).toContain('DEC-P21C-CR37-38');
    expect(decisions).toContain('DEC-P21C1-CR39');
    expect(decisions).toContain('DEC-P20K-CR44-46');
    expect(decisions).toContain('DEC-BUDGET-DIRECTION');
    expect(decisions).toContain('DEC-BUDGET-SPEC');
    expect(decisions).toContain('DEC-P20Q-CR62-65');
    expect(decisions).toContain('DEC-P20U');
    expect(decisions).toContain('DEC-P20S');
    expect(decisions).toContain('DEC-P20M-CR52');
    expect(decisions).toContain('DEC-P20M-CR53-55');
    expect(decisions).toContain('DEC-P20O-CR58');
    expect(decisions).toContain('DEC-P20O-CR59');
    expect(decisions).toContain('DEC-P20O-DEMO');
    expect(decisions).toContain('DEC-P20J-LEGACY-SHARES');
    expect(decisions).toContain('DEC-P20L-CR47');
    expect(decisions).toContain('DEC-P20L-CR48');
    expect(decisions).toContain('DEC-FORM-COMPONENTS');
    expect(ledger).toContain('5aeefb96e70df7c388e5eb39454285204adb5707');
  });

  it('marks CR-107 deliverables complete in the dashboard, prompt log, and register', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const registerRows = register.split('\n').filter((line) => line.startsWith('| CR-107 |'));
    const promptRows = promptLog.split('\n').filter((line) => line.startsWith('| CR-107 |'));

    expect(dashboard.split('\n').find((line) => line.startsWith('| P22-A |')))
      .toContain('Revised by P22-A-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P22-A-R1 |'))).toContain('| Done |');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-F |')))
      .toContain('P28-F-R5');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-F-R5 |'))).toContain('| Done |');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-G |'))).toContain('| Done |');
    expect(registerRows).toHaveLength(1);
    expect(registerRows[0]).toContain('| Done |');
    expect(promptRows).toHaveLength(1);
  });

  it('tracks completed P20-M through P20-U while preserving P20-L and P21-D', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const statusFor = (id: string) => register.split('\n')
      .find((line) => line.startsWith(`| ${id} |`))
      ?.split('|')[3]?.trim();

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-E |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-F |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-G |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-H |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-I |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-J |')))
      .toContain('| Done; Revised by P20-J-R1 and P20-J-R2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-J-R1 |')))
      .toContain('| Done; Revised by P20-J-R2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-J-R2 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-K |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-L |')))
      .toContain('| Done; Revised by P20-L-R1 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-L-R1 |')))
      .toContain('| Done; Revised by P20-L-R2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-L-R2 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-M |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-N |')))
      .toContain('Done; Revised by P20-N-R1 and P20-N-R3');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-N-R1 |')))
      .toContain('| Done; Revised by P20-N-R2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-N-R2 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-N-R3 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-O |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-P |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Q |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-R |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S |')))
          .toContain('| Done; Revised by P20-S-R1, P20-S-R1-R1, P20-S-R2, P20-S-R2-R1 and P20-S-R2-R2 |');
        expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S-R2 |')))
          .toContain('| Done; Revised by P20-S-R2-R1 and P20-S-R2-R2 | Searchable shared Dropdown');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S-R1 |')))
      .toContain('Done; Revised by P20-S-R1-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-S-R1-R1 |')))
      .toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-T |')))
      .toContain('| Done; Revised by P20-T-R1, P20-T-R2, P20-T-R3, P20-T-R4, P20-T-R5, P20-T-R6, P20-T-R7, P20-T-R8, P20-T-R9, and P20-T-R10 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-T-R1 |'))).toContain(
      '| Done; Revised by P20-T-R2 and P20-T-R3 |',
    );
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-U |'))).toContain('Done; Revised by P20-U-R1');
    for (const id of ['CR-27', 'CR-28', 'CR-31']) {
      expect(statusFor(id)).toBe('Done');
    }
    expect(statusFor('CR-29')).toBe('Done');
    for (const id of ['CR-47', 'CR-48', 'CR-49', 'CR-50', 'CR-51', 'CR-52', 'CR-53', 'CR-54', 'CR-55']) {
      expect(statusFor(id)).toBe('Done');
    }
    expect(statusFor('CR-56')).toBe('Done');
    expect(statusFor('CR-116')).toBe('Done as P20-S-R2; PR integration recorded by P20-S-R2-R1');
    expect(statusFor('CR-57')).toBe('Done');
    expect(statusFor('CR-58')).toBe('Done');
    expect(statusFor('CR-59')).toBe('Done; visible hints and unbudgeted read-only rule superseded by P20-S');
    expect(statusFor('CR-60')).toBe('Done');
    expect(statusFor('CR-61')).toBe('Done');
    expect(statusFor('CR-62')).toBe('Done');
    expect(statusFor('CR-63')).toBe('Done; collapsible rows superseded by P20-R');
    expect(statusFor('CR-64')).toBe('Done; text-button affordances superseded by P20-R');
    expect(statusFor('CR-65')).toBe('Done');
    for (const id of ['CR-66', 'CR-67', 'CR-68', 'CR-69']) {
      expect(statusFor(id)).toBe('Done');
    }
    for (const id of ['CR-70', 'CR-72', 'CR-73', 'CR-74', 'CR-75']) {
      expect(statusFor(id)).toBe('Done');
    }
    expect(statusFor('CR-71')).toBe('Done; FormScreen freeze superseded by CR-76');
    for (const id of ['CR-76', 'CR-77']) {
      expect(statusFor(id)).toBe('Done');
    }
    for (const id of ['CR-82', 'CR-83', 'CR-84', 'CR-85']) {
      expect(statusFor(id)).toBe('Done');
    }
    for (const id of ['CR-86', 'CR-87']) {
      expect(statusFor(id)).toBe('Done');
    }
    expect(statusFor('CR-30')).toBe('Done');
    expect(statusFor('CR-32')).toBe('Done');
    expect(statusFor('CR-33')).toBe('Done');
    expect(statusFor('CR-34')).toBe('Done');
    expect(statusFor('CR-35')).toBe('Done; corrected by CR-43');
    expect(statusFor('CR-36')).toBe('Superseded by CR-40');
    expect(statusFor('CR-37')).toBe('Done');
    expect(statusFor('CR-38')).toBe('Done');
    expect(statusFor('CR-39')).toBe('Done');
    for (const id of ['CR-40', 'CR-41', 'CR-42', 'CR-43']) {
      expect(statusFor(id)).toBe('Done');
    }
    for (const id of ['CR-44', 'CR-45', 'CR-46']) {
      expect(statusFor(id)).toBe('Done');
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P21-C |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P21-C1 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P21-D |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P21-C1 |'))).toContain('| Done;');
    expect(statusFor('CR-25')).toBe('Superseded by CR-32');
    expect(statusFor('CR-24')).toBe('Superseded by CR-30');
    expect(statusFor('CR-21')).toBe('Superseded by CR-27');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P22-B |'))).toBeUndefined();
    expect(promptLog.split('\n').find((line) => line.startsWith('| P22-B |'))).toBeUndefined();
    expect(ledger).not.toContain('P22-B spreadsheet importer');
    expect(dashboard.split('\n').some((line) => line.includes('| P15-SEED |'))).toBe(false);
    for (const id of [
      'P26-A', 'P29-AA', 'P29-AB', 'P29-AB-R1', 'P29-AB-R2', 'P29-AB-R2-R1',
    ]) {
      expect(dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
    }
    for (const id of [
      'P27-A', 'P28-A', 'P28-A-R1', 'P28-B', 'P28-C', 'P28-C-R1', 'P28-C-R2', 'P28-C-R3', 'P28-C-R4', 'P28-D', 'P28-E', 'P28-E-R1', 'P28-E-R2', 'P28-E-R3', 'P28-E-R4', 'P28-E-R5', 'P28-E-R5-R1',
    ]) {
      expect(independentEntities.split('\n').filter((line) => line.startsWith(`| ${id} |`))).toHaveLength(1);
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P26-A |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P27-A |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-A |'))).toContain('Revised by P28-A-R1');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-C |'))).toContain('Revised by P28-C-R4 and earlier revisions');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-A-R1 |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-C-R1 |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-C-R2 |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-C-R3 |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-C-R4 |'))).toContain('| Done');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E |'))).toContain('Revised by P28-E-R1, P28-E-R2, P28-E-R3, P28-E-R4, P28-E-R5 and P28-E-R5-R1');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E-R1 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P28-E-R1 |'))).toContain('| Done;');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E-R3 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P28-E-R3 |'))).toContain('| Done;');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E-R4 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P28-E-R4 |'))).toContain('| Done;');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E-R5 |'))).toContain('| Done; Revised by P28-E-R5-R1 |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P28-E-R5 |'))).toContain('| Done;');
    expect(independentEntities.split('\n').find((line) => line.startsWith('| P28-E-R5-R1 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P28-E-R5-R1 |'))).toContain('| Done;');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-AB |'))).toContain('Revised by P29-AB-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-AB-R1 |'))).toContain('| Done; Revised by P29-AB-R2 |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P29-AB-R1 |'))).toContain('| Done;');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A |'))).toContain('Revised by P20-A-R1; Revised by P20-A-R2');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R2 |')))
      .toContain('Revised by P20-A-R2-R1 and P20-A-R3');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R3 |')))
      .toContain('| Done; Revised by P20-A-R3-R1 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-A-R2-R1 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P20-A-R2 |'))).toContain('| Done;');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P20-A-R2-R1 |'))).toContain('| current request |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-AB-R1 |')))
      .toContain('| Done; Revised by P29-AB-R2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-AB-R2 |'))).toContain('Revised by P29-AB-R2-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-AB-R2-R1 |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P29-AB-R2 |'))).toContain('Done; Revised by P29-AB-R2-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-N |'))).toContain('Revised by P20-N-R1');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P20-N-R1 |'))).toContain('| current request |');
    expect(ledger).toContain('Revised by P28-A-R1');
    expect(ledger).toContain('Revised by P28-C-R4 and earlier revisions');
    expect(ledger).toContain('Revised by P28-B');
    expect(ledger).toContain('P30 — Release 2 stabilization');
    const release2Roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    expect(release2Roadmap).toContain('P30-A — Failing persistence/restart tests');
    expect(release2Roadmap).toContain('P30-B — Verified fallback authority markers');
    expect(release2Roadmap).toContain('P30-C — Memo-input/cache source guard');
    expect(release2Roadmap).not.toContain('[placeholder]');
    for (const id of [
      'P29-B', 'P29-C', 'P29-D', 'P29-E', 'P29-F', 'P29-F2', 'P29-F3', 'P29-F4', 'P29-G', 'P29-H', 'P29-I', 'P29-J', 'P29-K', 'P29-L', 'P29-N', 'P29-M2', 'P29-R', 'P29-S', 'P29-T', 'P29-V', 'P29-X', 'P29-Y', 'P29-Z', 'P29-AA',
    ]) {
      expect(dashboard.split('\n').find((line) => line.startsWith(`| ${id} |`))).toContain('| Done |');
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-W |')))
      .toContain('Done; Revised by P29-W-R1, P29-W-R2 and P29-W-R3');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-W-R1 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-M |'))).toContain('| Superseded by P29-M2 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O |')))
      .toContain('Superseded by P29-O1 and P29-S; Revised by P29-O-R1');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O-R1 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-Q |')))
      .toContain('Done; Revised by P29-Q-R1, P29-Q-R2, and P29-Q-R3');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-Q-R1 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-R |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O2 |'))).toContain('| Cancelled by owner |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-S |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-T |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-U |'))).toMatch(/\|\s*Done;\s*Revised by P29-U-R1, P29-U-R2, P29-U-R3, P29-U-R4, and P29-U-R5\s*\|/);
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-V |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O1 |')))
      .toContain('Done; Revised by P29-O1-R1, P29-O1-R2, P29-O1-R3, and P29-O1-R4');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O1-R2 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-O1-R3 |'))).toContain('| Done; Revised by P29-O1-R4 |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-W |')))
      .toContain('Done; Revised by P29-W-R1, P29-W-R2 and P29-W-R3');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-W-R1 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-W-R2 |'))).toContain('| Done |');
    expect(ledger).toContain('DEC-P29E-HOLDING-DELETE');
    expect(ledger).toContain('DEC-P29T-HISTORICAL-ENTRY-SNAPSHOT');
    expect(ledger).toContain('DEC-P29U-LEGACY-VALUATION-COMPAT');
    expect(ledger).toContain('DEC-P29V-SQLITE-VERIFIED-FALLBACK');
    expect(ledger).toContain('DEC-P29V-DATE-STRESS-BOUNDS');
    expect(ledger).toContain('DEC-P29V-BACKUP-ROUNDTRIP');
    expect(ledger).toContain('DEC-P29W-FORECLOSURE-INVENTORY');
    expect(ledger).toContain('DEC-P29W-FORECLOSURE-RECORD');
    expect(ledger).toContain('clears every Budget item link to the holding in the same single write');
    expect(ledger).toContain('DEC-P29G-COVER-MANAGEMENT');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-E |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P25-E |'))).toContain('| Done;');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-F |'))).toContain('| Done |');
    expect(promptLog.split('\n').find((line) => line.startsWith('| P25-F |'))).toContain('| Done;');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P23-D |'))).toContain('| Done |');
    expect(statusFor('CR-91')).toBe('Done');
    expect(statusFor('CR-1')).toBe('Done; superseded by P24-A (2026-11-08)');
    expect(statusFor('CR-93')).toBe('Done');
    expect(statusFor('CR-94')).toBe('Done');
    expect(statusFor('CR-95')).toBe('Done');
    expect(statusFor('CR-96')).toBe('Done');
    expect(statusFor('CR-97')).toBe('Done');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-A |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-B |'))).toMatch(/\| Done; Revised by P25-B-R1 and P25-B-R3 \|/);
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-C |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-D |'))).toContain('| Done |');
    expect(ledger).toContain('DEC-TRACKER-CLEANUP');
    expect(ledger).toContain('DEC-P20E-CR27');
    expect(ledger).toContain('DEC-P20E-CR31');
    expect(ledger).toContain('DEC-P20L-CR50');
    expect(ledger).toContain('DEC-P20L-CR49');
    expect(ledger).toContain('DEC-P20L-GATE-TEST');
    expect(ledger).toContain('P20-L / P21-D device checks not verified');
    expect(ledger).toContain('DEC-P21D-CR51');
    expect(ledger).toContain('DEC-P20F-STATUS');
    expect(ledger).toContain('DEC-P20G');
    expect(ledger).toContain('DEC-P20H-retired');
    expect(ledger).toContain('DEC-P20I-CR35-36');
    expect(ledger).toContain('DEC-P20J-CR40-43');
    expect(ledger).toContain('DEC-P20K-CR44-46');
    expect(ledger).toContain('DEC-P20M-CR53-55');
    expect(ledger).toContain('DEC-P20O-CR58');
    expect(ledger).toContain('DEC-P20O-CR59');
    expect(ledger).toContain('DEC-BUDGET-V10');
    expect(ledger).toContain('DEC-P20P-CR60-61');
    expect(ledger).toContain('DEC-P20P-DEMO');
    expect(ledger).toContain('schema v9');
    expect(ledger).toContain('DEC-P21C-CR37-38');
    expect(ledger).toContain('DEC-P21C1-CR39');
  });

  it('records searchable Dropdown PR integration on the revised task row', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const originalRow = dashboard.split('\n').find((line) => line.startsWith('| P20-S-R2 |'));
    const revisionRow = dashboard.split('\n').find((line) => line.startsWith('| P20-S-R2-R1 |'));
    const registerRow = register.split('\n').find((line) => line.startsWith('| P20-S-R2-R1 |'));
    const phaseRow = branchIndex.split('\n').find((line) => line.startsWith('| P20 |'));

    expect(originalRow).toContain('Done; Revised by P20-S-R2-R1');
    expect(revisionRow).toContain('| Done |');
    expect(revisionRow).toContain('Task PR #164');
    expect(revisionRow).toContain('phase PR #165');
    expect(registerRow).toContain('185a5ea125f64ac104344f00ad013d68cdb7a946');
    expect(registerRow).toContain('6b50a1d');
    expect(phaseRow).toContain('| 81 |');
    expect(ledger).toContain('Overall progress ██████████ 97% (339/350)');

    expect(ledger).toContain('P20         ██████████ 99% (80/81)');

    expect(status).toContain('P20-S-R2-R1 records the verified');
  });

  it('records P20-W task/phase integration and the D3 schema ownership decision', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const originalRow = dashboard.split('\n').find((line) => line.startsWith('| P20-W |'));
    const revisionRow = dashboard.split('\n').find((line) => line.startsWith('| P20-W-R1 |'));
    const registerRow = register.split('\n').find((line) => line.startsWith('| P20-W-R1 |'));
    const phaseRow = branchIndex.split('\n').find((line) => line.startsWith('| P20 |'));

    expect(originalRow).toContain('Done; Revised by P20-W-R1 and P20-W-R2');
    expect(originalRow).toContain('D3 is authorized: widen earned-income category to a trimmed nonempty string up to 60 characters');
    expect(originalRow).toContain('Owner decision DEC-P20W-D3-SCHEMA24 assigns schema v24 to P20-W and replans P36-A/B to v25');
    expect(originalRow).toContain('implementation `f2541fd` adds custom earned-income categories');
    expect(originalRow).toContain('PR #182 merged into `phase/20-budget`');
    expect(readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8')).toContain('Every number from');
    expect(readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8')).toContain('#39, which is a closed, unmerged PR');
    expect(originalRow).toContain('owner-supplied Gate 4 exit 1 (20/21 checks, six SDK 57 patch mismatches; owner-approved cleanup exception)');
    expect(revisionRow).toContain('| Done |');
    expect(revisionRow).toContain('task PR #174');
    expect(revisionRow).toContain('419a37b07e6853b3c683d22ec243ea58223514c1');
    expect(revisionRow).toContain('phase PR #175');
    expect(revisionRow).toContain('9e47856f20848e03ac6a4b8e699f47c387d08161');
    expect(registerRow).toContain('CM-2 synchronized local `develop`');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P20-W-R1 |'))).toHaveLength(1);
    expect(phaseRow).toContain('| 81 |');
    expect(ledger).toContain('Overall progress ██████████ 97% (339/350)');

    expect(ledger).toContain('P20         ██████████ 99% (80/81)');

    expect(status).toContain('P20-W-R1 records task PR #174 and phase PR #175');
    expect(openItems).toContain('STOP GATE RESOLVED (DEC-P20W-D3-SCHEMA24');
    expect(openItems).toContain('O69–O72 remain Not run');
  });

  it('records P20-V-R1 interval recurrence, schema ownership, and device check', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const originalRow = dashboard.split('\n').find((line) => line.startsWith('| P20-V |'));
    const revisionRow = dashboard.split('\n').find((line) => line.startsWith('| P20-V-R1 |'));
    const changeRequest = register.split('\n').find((line) => line.startsWith('| CR-220 |'));
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const project = readFileSync(join(process.cwd(), 'docs/memory/project.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const decisions = readFileSync(join(process.cwd(), 'docs/memory/decisions.md'), 'utf8');
    const history = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');

    expect(originalRow).toContain('Done; Revised by P20-V-R1 and P20-V-R2');
    expect(revisionRow).toContain('| Done |');
    expect(revisionRow).toContain('CR-220');
    expect(revisionRow).toContain('#755');
    expect(revisionRow).toContain('Placement: rule 2;');
    expect(revisionRow).toContain('CI run 47140613058/GitGuardian pass');
    expect(revisionRow).toContain('#756–#759 merged');
    expect(revisionRow).toContain('d0350d7');
    expect(ledger).toContain('676d1564105bddf810e55c021a58cc2913f65575');
    expect(ledger).toContain('a565b31c27ccccdab21c534dd15d9c02184e7bba');
    expect(ledger).toContain('#758/#759 merged to P20/develop');
    expect(changeRequest).toContain('O116 owner-reported Pass');
    expect(changeRequest).toContain('P20-V-R1');
    expect(changeRequest).toContain('#756–#759 merged');
    expect(openItems).toContain('task/P20-V-R1-budget-interval-recurrence');
    expect(ledger).toContain('c3513b76c161eee3d5d2cec51d192cde1a8afe8b');
    expect(ledger).toContain('676d1564105bddf810e55c021a58cc2913f65575');
    expect(branchIndex).toContain('| P20 | `phase/20-budget` | `phase-20-complete`');
    expect(branchIndex).toContain('567549354ac145032eafe518e20c874ed08d9e1d');
    expect(branchIndex).toContain('| 81 |');
    expect(checklist).toMatch(/\| O116 \|[^\n]*\| Pass \|[^\n]*P20-V-R1; owner-reported physical-device verification, 2026-12-04/);
    expect(project).toContain('Schema version: v28');
    expect(project).toContain('P36-A/B Notes were replanned to schema v26 at the time');
    expect(project).toContain('P20-AC, and v28 by P20-V-R2');
    expect(status).toContain('P20-V-R1');
    expect(status).toContain('All six ordered local gates exited 0');
    expect(status).toContain('O116 is now owner-reported `Pass` (2026-12-04');
    expect(openItems).toContain('P20-V-R1');
    expect(openItems).toContain('ordered local gates pass with exit 0');
    expect(openItems).toContain('O116 is owner-reported `Pass` (2026-12-04, CR-222, `#765`)');
    expect(history).toContain('`5675493` | P20-V-R1');
    expect(history).toContain('`676d156` | P20-V-R1');
    expect(history).toContain('`a565b31` | P20-V-R1');
    expect(decisions).toContain('DEC-P20-V-R1-INTERVAL-V25');
    expect(readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8')).toContain('P20-V-R1');
  });

  it('preserves every P20-S revision in its parent and adds the next correction row', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const originalRow = dashboard.split('\n').find((line) => line.startsWith('| P20-S |'));
    const correctionRow = dashboard.split('\n').find((line) => line.startsWith('| P20-S-R2-R2 |'));

    expect(originalRow).toContain('P20-S-R2, P20-S-R2-R1 and P20-S-R2-R2');
    expect(correctionRow).toContain('| Done |');
    expect(correctionRow).toContain('retain the P20-S-R2 revision entry');
  });

  it('restructures independent entities, empty slots, and enforces R7 slot-filling rules', () => {
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const placement = readFileSync(join(process.cwd(), 'docs/memory/work-placement.md'), 'utf8');
    const standingRules = ledger.split('## 3. Standing rules')[1]?.split('## 4. Architecture and decisions')[0] ?? '';

    // Independent entities section and subsections
    expect(ledger).toContain('## 13. Independent entities');
    for (const subsection of [
      '### cleanup',
      '### qa-and-release',
      '### schema-migration',
      '### documentation',
      '### Cancelled / unassigned',
    ]) {
      expect(independentEntities).toContain(subsection);
    }

    // Empty slots in dashboard
    for (const phase of [27, 28, 32]) {
      const row = dashboard.split('\n').find((line) => line.startsWith(`| P${phase} |`));
      expect(row).toBeDefined();
      expect(row).toContain('Empty (reserved)');
    }

    // Empty slots in branch index
    for (const phase of [27, 28, 32]) {
      const row = branchIndex.split('\n').find((line) => line.startsWith(`| P${phase} |`));
      expect(row).toBeDefined();
      expect(row).toContain('Empty (reserved)');
    }
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P7 |'))).toContain('phase/07-cloud-backup');
    expect(branchIndex).toContain('schema-migration');
    expect(branchIndex).toContain('historical branch name: `phase/07-schema-migration`');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P27 |'))).toContain('cleanup');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P27 |'))).toContain('historical branch name: `phase/27-cleanup`');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P28 |'))).toContain('qa-and-release');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P28 |'))).toContain('historical branch name: `phase/28-qa-and-release`');

    // Independent entity branch index table
    expect(branchIndex).toContain('### Independent entity branch index');
    for (const entity of ['cleanup', 'qa-and-release', 'schema-migration', 'documentation']) {
      const row = branchIndex.split('\n').find((line) => line.includes(`\`${entity}\``));
      expect(row).toBeDefined();
    }

    // Every moved row keeps original ID, has Previously: P<old> and Placement line, appears exactly once
    const movedIds = [
      'P7',
      'P27-A',
      'P28-A', 'P28-A-R1', 'P28-B', 'P28-C', 'P28-C-R1', 'P28-C-R2', 'P28-C-R3', 'P28-C-R4', 'P28-D',
      'P28-E', 'P28-E-R1', 'P28-E-R2', 'P28-E-R3', 'P28-E-R4', 'P28-E-R5', 'P28-E-R5-R1',
      'P28-F', 'P28-F-R1', 'P28-F-R2', 'P28-F-R2-R1', 'P28-F-R3', 'P28-F-R3-R1', 'P28-F-R3-R2',
      'P28-F-R3-R3', 'P28-F-R3-R3-R1', 'P28-F-R4', 'P28-F-R4-R1', 'P28-F-R4-R1-R1', 'P28-F-R4-R1-R1-R1',
      'P28-F-R4-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1',
      'P28-F-R4-R1-R1-R1-R1-R1-R1-R1', 'P28-F-R5', 'P28-F-R6', 'P28-F-R6-R1', 'P28-F-R6-R2',
      'P28-F-R6-R3', 'P28-F-R6-R3-R1', 'P28-G',
      'P32-A', 'P32-B', 'P32-C',
    ];
    for (const id of movedIds) {
      const matches = independentEntities.split('\n').filter((line) => line.startsWith(`| ${id} |`));
      expect(matches).toHaveLength(1);
      expect(matches[0]).toContain('Previously:');
      expect(matches[0]).toMatch(/Placement: rule [1-5];/);
      expect(dashboard.split('\n').filter((line) => line.startsWith(`| ${id} |`) && !line.includes('Empty (reserved)'))).toHaveLength(0);
    }

    // R7 in AGENTS.md, rules.md, PROGRESS.md, work-placement.md with exact adjacencies
    for (const doc of [agents, rules, standingRules, placement]) {
      const norm = doc.replace(/\s+/g, ' ');
      expect(norm).toMatch(/R7\s*[—–-]\s*Slot[- ]filling/i);
      expect(norm).toContain('P7 for backup & security (P6) or investments (P8)');
      expect(norm).toContain('P27 for accessibility & performance (P26) work');
      expect(norm).toContain('P28 for income recurrence / Budget income (P29) work');
      expect(norm).toContain('P32 for project health/community (P31) or widgets (P33) work');
    }
    expect(dashboard.split('\n').find((line) => line.startsWith('| P7-A |'))).toBeDefined();
    expect(dashboard.split('\n').find((line) => line.startsWith('| P27 |'))).toContain('adjacent accessibility & performance (P26) work per R7');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P28 |'))).toContain('adjacent income recurrence / Budget income (P29) work per R7');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P32 |'))).toContain('adjacent project health/community (P31) or widgets (P33) work per R7');
  });

  it('enforces entity naming in register, verification matrix and prompt log, and maintains revision chain integrity', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const crRegister = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const verificationMatrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    // (a) Prompt log rows must not have P27/P28/P32 in Phase column
    const promptLogRows = promptLog.split('\n').filter((l) => l.startsWith('|') && !l.startsWith('| ID') && !l.startsWith('|---'));
    for (const row of promptLogRows) {
      const phaseCol = row.split('|')[2]?.trim();
      expect(phaseCol).not.toMatch(/^(?:P27|P28|P32)$/);
    }

    // CR register rows must not have P28 in phase column or stray P28 rows
    const crRows = crRegister.split('\n').filter((l) => l.startsWith('|') && !l.startsWith('| ID') && !l.startsWith('|---'));
    for (const row of crRows) {
      const parts = row.split('|').map((s) => s.trim());
      if (parts.length > 3) {
        expect(parts[2]).not.toMatch(/^(?:P27|P28|P32)$/);
      }
    }

    // CR-106 must not be in the Section 2 dashboard
    expect(dashboard.split('\n').filter((l) => l.startsWith('| CR-106 |'))).toHaveLength(0);

    // Section 10 verification matrix must not name legacy P28/P27 phases without entity attribution
    expect(verificationMatrix).not.toContain('| P28-A QA and release |');
    expect(verificationMatrix).not.toContain('| P28-B release metadata |');
    expect(verificationMatrix).not.toContain('| P28-C release organization/build management |');
    expect(verificationMatrix).not.toContain('| P27-A cleanup |');
    expect(verificationMatrix).toContain('cleanup: P27-A (Previously: P27-A)');
    expect(verificationMatrix).toContain('qa-and-release: P28-A (Previously: P28-A)');
    expect(verificationMatrix).toContain('qa-and-release: P28-B (Previously: P28-B)');
    expect(verificationMatrix).toContain('documentation: P28-C (Previously: P28-C)');

    // (b) Revision chains must not straddle independent entities
    const entitySubsections = independentEntities.split(/\n###\s+/).slice(1);
    const entityMap = new Map<string, string>();
    for (const sub of entitySubsections) {
      const entityName = sub.split('\n')[0].trim();
      const rows = sub.split('\n').filter((l) => l.startsWith('|') && !l.startsWith('| ID') && !l.startsWith('|---'));
      for (const row of rows) {
        const id = row.split('|')[1]?.trim();
        if (id) {
          entityMap.set(id, entityName);
        }
      }
    }

    // Every revision in P28-F* belongs in qa-and-release
    const p28fParts = [
      'P28-F', 'P28-F-R1', 'P28-F-R2', 'P28-F-R2-R1', 'P28-F-R3', 'P28-F-R3-R1', 'P28-F-R3-R2',
      'P28-F-R3-R3', 'P28-F-R3-R3-R1', 'P28-F-R4', 'P28-F-R4-R1', 'P28-F-R4-R1-R1', 'P28-F-R4-R1-R1-R1',
      'P28-F-R4-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1', 'P28-F-R4-R1-R1-R1-R1-R1-R1',
      'P28-F-R4-R1-R1-R1-R1-R1-R1-R1', 'P28-F-R5', 'P28-F-R6', 'P28-F-R6-R1', 'P28-F-R6-R2',
      'P28-F-R6-R3', 'P28-F-R6-R3-R1', 'P28-F-R7',
    ];
    for (const part of p28fParts) {
      expect(entityMap.get(part)).toBe('qa-and-release');
    }

    // P28-C* belongs in documentation
    for (const part of ['P28-C', 'P28-C-R1', 'P28-C-R2', 'P28-C-R3', 'P28-C-R4']) {
      expect(entityMap.get(part)).toBe('documentation');
    }

    // P28-E* belongs in documentation
    for (const part of ['P28-E', 'P28-E-R1', 'P28-E-R2', 'P28-E-R3', 'P28-E-R4', 'P28-E-R5', 'P28-E-R5-R1']) {
      expect(entityMap.get(part)).toBe('documentation');
    }

    // (c) Docs-only rows outside P28 moved to documentation entity
    for (const crId of ['CR-106', 'CR-109', 'CR-113', 'CR-114']) {
      expect(entityMap.get(crId)).toBe('documentation');
    }

    // (d) History map deliverable committed and /tmp citations replaced
    const historyMapPath = join(process.cwd(), 'docs/history/entity-history-map.md');
    expect(existsSync(historyMapPath)).toBe(true);
    expect(readFileSync(historyMapPath, 'utf8').length).toBeGreaterThan(100);
    expect(ledger).not.toContain('/tmp/history_map.md');
    expect(status).not.toContain('/tmp/history_map.md');
    expect(openItems).not.toContain('/tmp/history_map.md');
    expect(independentEntities).toContain('docs/history/entity-history-map.md');

  });

  it('records CR-123 planned scope and fills P7 slot under Rule R7', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const placement = readFileSync(join(process.cwd(), 'docs/memory/work-placement.md'), 'utf8');

    expect(dashboard.split('\n').filter((line) => /^\| P7-[A-D] \|/.test(line))).toHaveLength(4);
    const p7aRow = dashboard.split('\n').find((line) => line.startsWith('| P7-A |'));
    expect(p7aRow).toBeDefined();
    expect(p7aRow).toContain('| Done |');
    expect(p7aRow).toContain('DEC-P7-A-DRIVE-ARCHITECTURE');
    expect(p7aRow).toMatch(/Placement:\s+rule [1-5]/);
    const p7bRow = dashboard.split('\n').find((line) => line.startsWith('| P7-B |'));
    expect(p7bRow).toBeDefined();
    expect(p7bRow).toContain('| Done |');
    expect(p7bRow).toContain('cloudBackup.ts');
    expect(p7bRow).toMatch(/Placement:\s+rule [1-5]/);
    const p7cRow = dashboard.split('\n').find((line) => line.startsWith('| P7-C |'));
    expect(p7cRow).toBeDefined();
    expect(p7cRow).toContain('| Done |');
    expect(p7cRow).toContain('BackupCloudCard.tsx');
    expect(p7cRow).toMatch(/Placement:\s+rule [1-5]/);
    const p7dRow = dashboard.split('\n').find((line) => line.startsWith('| P7-D |'));
    expect(p7dRow).toBeDefined();
    expect(p7dRow).toContain('| Done |');
    expect(p7dRow).toContain('cloudBackupRuntime.ts');
    expect(p7dRow).toMatch(/Placement:\s+rule [1-5]/);

    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-123 |'))).toContain('P7');
    expect(register.split('\n').find((line) => line.startsWith('| CR-123 |'))).toBeDefined();
    expect(roadmap).toContain('**P7 — Google Sheets Integration (replaces removed Google Drive Cloud Backup)**');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P7 |'))).toContain('phase/07-cloud-backup');
    expect(status).toContain('P7-plan-cloud-backup');
    expect(openItems).toContain('Phase P7 Google Drive automated backup (removed under P7-E / #953) & Google Sheets replacement (Done)');
    expect(placement).toContain('phase/07-cloud-backup');
  });

  it('records CR-248 / P7-E optional Google Sheets integration as Planned (#953)', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p7eRow = dashboard.split('\n').find((line) => line.startsWith('| P7-E |'));
    expect(p7eRow).toBeDefined();
    expect(p7eRow).toContain('| Done; Revised by P7-E-R1 |');
    expect(p7eRow).toContain('#953');
    expect(p7eRow).toContain('googleSheets.ts');
    expect(p7eRow).toMatch(/Placement:\s+rule 4/);
    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-248 |'))).toContain('P7-E');
    expect(register.split('\n').find((line) => line.startsWith('| CR-248 |'))).toContain('#953');
    expect(roadmap).toContain('P7-E — Optional Google Sheets integration');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P7 |'))).toContain('| 18 |');
    expect(status).toContain('P7-E (`#953`)');
    expect(openItems).toContain('P7-E Optional Google Sheets integration');
  });

  it('records P20-X Budget category and item sorting under Phase 20', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const verification = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p20x = dashboard.split('\n').find((line) => line.startsWith('| P20-X |'));
    expect(p20x).toBeDefined();
    expect(p20x).toMatch(/\| Done(?:; Revised by P20-X-R1)? \|/);
    expect(p20x).toContain('Implement sorting for Budget categories and items');
    expect(p20x).toMatch(/Placement:\s+rule [1-5]/);

    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-125 |'))).toContain('P20-X');
    expect(register.split('\n').find((line) => line.startsWith('| CR-125 |'))).toBeDefined();
    expect(verification).toContain('### 2026-11-22 — P20-X Budget category and item sorting');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P20 |'))).toMatch(/\|\s*81\s*\|/);
    expect(checklist).toContain('| O75 |');
    expect(checklist).toContain('P20-X; owner-reported physical-device verification, 2026-11-22.');
    expect(status).toContain('P20-X');
    expect(openItems).toContain('P20-X Budget category and item sorting');
  });

  it('records P20-Y Budget payment date, multi-asset budget links, and limited expense categories under Phase 20', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const verification = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p20y = dashboard.split('\n').find((line) => line.startsWith('| P20-Y |'));
    expect(p20y).toBeDefined();
    expect(p20y).toMatch(/\| Done(?:; Revised by P20-Y-R1)? \|/);
    expect(p20y).toContain('Implement payment date when marking scheduled/budgeted items Paid');
    expect(p20y).toMatch(/Placement:\s+rule [1-5]/);

    expect(promptLog.split('\n').find((line) => line.startsWith('| CR-126 |'))).toContain('P20-Y');
    expect(register.split('\n').find((line) => line.startsWith('| CR-126 |'))).toBeDefined();
    expect(verification).toContain('### 2026-11-22 — P20-Y Budget payment date, multi-asset budget links, and limited expense categories');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P20 |'))).toMatch(/\|\s*81\s*\|/);
    expect(checklist).toContain('| O76 |');
    expect(checklist).toContain('P20-Y; owner-reported physical-device verification, 2026-11-22.');
    expect(status).toContain('P20-Y');
    expect(openItems).toContain('P20-Y Budget payment date, multi-asset budget links, and limited expense categories');
  });

  it('records owner-reported physical-device validation Pass for O75 and O76 under CR-127', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-127 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-127 |'))).toHaveLength(1);
    expect(checklist).toContain('| O75 |');
    expect(checklist).toContain('| O76 |');
    expect(checklist).toContain('| Pass | P20-X; owner-reported physical-device verification, 2026-11-22. |');
    expect(checklist).toContain('| Pass | P20-Y; owner-reported physical-device verification, 2026-11-22. |');
    expect(checklist).toContain('The owner reports O75 and O76 passed on 2026-11-22.');
    expect(status).toContain('O75 physical-device check validated Pass');
    expect(status).toContain('O76 physical-device check validated Pass');
    expect(openItems).toContain('O75 validated Pass by owner on 2026-11-22');
    expect(openItems).toContain('O76 validated Pass by owner on 2026-11-22');
  });

  it('records owner cancellation of Once-only frequency for investment plans or liabilities under CR-128', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-128 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-128 |'))).toHaveLength(1);
    expect(roadmap).toContain('Once-only frequency for investment plans and liabilities was evaluated and');
    expect(roadmap).toContain('cancelled by owner decision on 2026-11-22 (CR-128)');
    expect(openItems).toContain('Once-only frequency for investment plans or liabilities cancelled (2026-11-22)');
    expect(status).toContain('CR-128 (2026-11-22) — Once-only frequency for plans/liabilities cancelled by owner');
  });

  it('records P20-X-R1 removal of transaction form sorting and dropdown search title under CR-129', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-X |'))).toContain('| Done; Revised by P20-X-R1 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-X-R1 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-129 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-129 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-X-R1 Remove sorting from TransactionForm category dropdowns');
    expect(openItems).toContain('P20-X-R1 (CR-129)');
    expect(status).toContain('P20-X-R1 / CR-129');
  });

  it('records P28-F-R7 preparation of v1.3.0 release candidate under CR-130', () => {
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(independentEntities.split('\n').filter((line) => line.startsWith('| P28-F-R7 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-130 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-130 |'))).toHaveLength(1);
    expect(matrix).toContain('P28-F-R7 Prepare v1.3.0 release candidate');
    expect(openItems).toContain('P28-F-R7 (CR-130');
    expect(status).toContain('P28-F-R7 / CR-130');
  });

  it('records P43-B non-release tag deletion and release-only tag policy enforcement under CR-131', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const standingRules = ledger.split('## 3. Standing rules')[1]?.split('## 4. Architecture and decisions')[0] ?? '';

    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-B |'))).toContain('| Done |');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-131 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-131 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-131');
    expect(openItems).toContain('P43-B');
    expect(status).toContain('P43-B');

    // Tag rules: only vX.Y.Z release tags are maintained
    for (const doc of [agents, rules, standingRules]) {
      const norm = doc.replace(/\s+/g, ' ');
      expect(norm).toMatch(/Only `vX\.Y\.Z` release tags are maintained in the repository/i);
    }
  });

  it('records P20-Y-R1 linked transactions update on budget item rename under CR-132', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Y |'))).toContain('| Done; Revised by P20-Y-R1 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-Y-R1 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-132 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-132 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-Y-R1');
    expect(openItems).toContain('P20-Y-R1');
    expect(status).toContain('P20-Y-R1');
  });

  it('records P20-Y-R2 budget item rename reflection in transaction category item under CR-133', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Y-R1 |'))).toContain('| Done; Revised by P20-Y-R2 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-Y-R2 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-133 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-133 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-Y-R2');
    expect(openItems).toContain('P20-Y-R2');
    expect(status).toContain('P20-Y-R2');
  });

  it('records P20-Y-R3 budget item rename sync category only and preserve note under CR-134', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Y-R2 |'))).toContain('| Done; Revised by P20-Y-R3 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-Y-R3 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-134 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-134 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-Y-R3');
    expect(openItems).toContain('P20-Y-R3');
    expect(status).toContain('P20-Y-R3');
  });

  it('records CR-135 device check O77 and standing rule requiring physical-device checks for all features and fixes', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-135 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-135 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-135 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-135');
    expect(checklist).toContain('| O77 |');
    expect(checklist).toContain('Not run');
    expect(openItems).toContain('O77');
    expect(status).toContain('CR-135');

    const policyDocs = [
      'AGENTS.md',
      'docs/memory/rules.md',
      'docs/releases/README.md',
      'docs/releases/RELEASE_PROMPT.md',
      'docs/releases/release-config.md',
      'docs/releases/build-config.md',
      'docs/releases/device-test-checklist.md',
    ];
    const ruleSnippet = 'For any new feature, bug fix, behavior change, or revision that modifies user-facing behavior, data integrity, calculations, navigation, or forms, agents must add the corresponding physical-device verification check(s)';
    for (const p of policyDocs) {
      const doc = readFileSync(join(process.cwd(), p), 'utf8');
      expect(doc).toContain(ruleSnippet);
    }
  });

  it('records CR-136 device checklist rearrangement and published release checks rule', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-136 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-136 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-136 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-136');
    expect(checklist).toContain('## v1.3.0 device checks');
    expect(openItems).toContain('CR-136');
    expect(status).toContain('CR-136');

    const policyDocs = [
      'AGENTS.md',
      'docs/memory/rules.md',
      'docs/releases/README.md',
      'docs/releases/RELEASE_PROMPT.md',
      'docs/releases/release-config.md',
      'docs/releases/build-config.md',
      'docs/releases/device-test-checklist.md',
    ];
    const ruleSnippet = 'Once a release is published, move all checks verified for that specific version into its own `## vX.Y.Z device checks` section';
    for (const p of policyDocs) {
      const doc = readFileSync(join(process.cwd(), p), 'utf8');
      expect(doc).toContain(ruleSnippet);
    }
  });

  it('records CR-137 version rules and published v1.5.0 checklist state', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-137 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-137 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-137 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-137');
    expect(checklist).toContain('## Next release device checks');
    expect(checklist).toContain('## v1.5.0 device checks');
    expect(checklist).toContain('| App version | 1.5.0 |');
    expect(openItems).toContain('CR-137');
    expect(status).toContain('CR-137');

    const policyDocs = [
      'AGENTS.md',
      'docs/memory/rules.md',
      'docs/releases/README.md',
      'docs/releases/RELEASE_PROMPT.md',
      'docs/releases/release-config.md',
      'docs/releases/build-config.md',
      'docs/releases/device-test-checklist.md',
    ];
    const ruleSnippet = 'Agents must never add, bump, or assign a specific application version number in the device checklist, metadata tables, package manifests, or anywhere in the repository until the owner explicitly decides to prepare a release candidate draft';
    for (const p of policyDocs) {
      const doc = readFileSync(join(process.cwd(), p), 'utf8');
      expect(doc).toContain(ruleSnippet);
    }
  });

  it('records P20-Y-R4 budget item rename preserve transaction note across all types under CR-138', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Y-R3 |'))).toContain('| Done; Revised by P20-Y-R4 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-Y-R4 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-138 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-138 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-Y-R4');
    expect(openItems).toContain('P20-Y-R4');
    expect(status).toContain('P20-Y-R4');
  });

  it('records P20-Y-R5 budget item rename preserve transaction name/note under CR-139', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-Y-R4 |'))).toContain('| Done; Revised by P20-Y-R5 |');
    expect(dashboard.split('\n').filter((line) => line.startsWith('| P20-Y-R5 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-139 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-139 |'))).toHaveLength(1);
    expect(matrix).toContain('P20-Y-R5');
    expect(openItems).toContain('P20-Y-R5');
    expect(status).toContain('P20-Y-R5');
  });

  it('records CR-140 owner-reported physical-device validation Pass for O77', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-140 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-140 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-140 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-140');
    expect(checklist).toMatch(/\|\s*O77\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toContain('The owner reports O77 passed on 2026-11-23.');
    expect(openItems).toContain('O77');
    expect(status).toContain('CR-140');
  });

  it('records CR-141 reconciliation of completed v1.3.0 publication', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const releaseHistory = readFileSync(join(process.cwd(), 'docs/releases/release-history.md'), 'utf8');
    const releaseReadme = readFileSync(join(process.cwd(), 'docs/releases/README.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-141 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-141 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-141 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-141');
    expect(releaseHistory).toContain('| v1.3.0 | Android | `c2ec9414-ae63-44cc-b34a-0f67f6cb51cb` | android-apk | 4 | 2026-11-22 | Published; artifact verified against EAS (107,030,213 bytes) |');
    expect(releaseReadme).toContain('Publication completed; release/v1.3.0 merged');
    expect(openItems).toContain('CR-141');
    expect(openItems).toContain('P28-F-R7 Prepare and publish v1.3.0 release candidate (Done');
    expect(status).toContain('CR-141');
    expect(status).toContain('P28-F-R7 / CR-130 (2026-11-22) — Prepare and publish v1.3.0 release candidate.');
  });

  it('records CR-142 reconciliation of planned and unimplemented roadmap items', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-142 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-142 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-142 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-142');
    expect(openItems).toContain('CR-142');
    expect(openItems).toContain('P21-F (Done):** Emergency Fund target editing was completed');
    expect(openItems).toContain('P43-B (Done):** tag-cleanup scope');
    expect(openItems).toContain('Active Planned and Unimplemented Roadmap Items');
    expect(status).toContain('CR-142');
  });

  it('records CR-143 planned scope for P20-Z and P29-U-R1 under Rule R6', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-143 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-143 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-143 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-143');

    const p20z = dashboard.split('\n').find((line) => line.startsWith('| P20-Z |'));
    expect(p20z).toBeDefined();
    expect(p20z).toMatch(/\| Done(?:; Revised by P20-Z-R1)? \|/);
    expect(p20z).toContain('Dynamic category filter alongside existing Budget sorting option');
    expect(p20z).toMatch(/Placement:\s+rule 4/);

    const p29u = dashboard.split('\n').find((line) => line.startsWith('| P29-U |'));
    expect(p29u).toContain('Revised by P29-U-R1');

    const p29uR1 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R1 |'));
    expect(p29uR1).toBeDefined();
    expect(p29uR1).toMatch(/\| (?:Planned|Done) \|/);
    expect(p29uR1).toContain('Dynamic asset valuation inputs and calculations');
    expect(p29uR1).toMatch(/Placement:\s+rule 2/);

    expect(branchIndex.split('\n').find((line) => line.startsWith('| P20 |'))).toContain('50');
    expect(branchIndex.split('\n').find((line) => line.startsWith('| P29 |'))).toContain('| 64 |');

    expect(roadmap).toContain('P20-Z — Dynamic budget category filter');
    expect(roadmap).toContain('P29-U-R1 — Dynamic asset valuation inputs and calculations');

    expect(openItems).toContain('CR-143');
    expect(openItems).toContain('P20-Z Dynamic budget category filter');
    expect(openItems).toContain('P29-U-R1 Dynamic asset valuation inputs and calculations');
    expect(status).toContain('CR-143');
  });

  it('records P20-Z dynamic budget category filter implementation under CR-144', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-144 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-144 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-144');

    const p20z = dashboard.split('\n').find((line) => line.startsWith('| P20-Z |'));
    expect(p20z).toBeDefined();
    expect(p20z).toMatch(/\| Done(?:; Revised by P20-Z-R1)? \|/);
    expect(p20z).toContain('categoryOptions computing base categories');
    expect(p20z).toContain('O78');
    expect(p20z).toMatch(/Placement:\s+rule 4/);

    expect(roadmap).toContain('P20-Z — Dynamic budget category filter');
    expect(checklist).toMatch(/\|\s*O78\s*\|[^|]+\|\s*(?:Pass|Not run)\s*\|/);
    expect(checklist).toContain('P20-Z;');
    expect(openItems).toContain('P20-Z Dynamic budget category filter');
    expect(openItems).toContain('O78');
    expect(status).toContain('CR-144');
    expect(status).toContain('P20-Z');
  });

  it('records P20-Z-R1 budget filter icon indicator refinement and owner margin preservation under CR-145', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-145 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-145 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-145');

    const p20zR1 = dashboard.split('\n').find((line) => line.startsWith('| P20-Z-R1 |'));
    expect(p20zR1).toBeDefined();
    expect(p20zR1).toContain('| Done |');
    expect(p20zR1).toContain("updated filterActive to selectedCategory !== 'All'");
    expect(p20zR1).toContain('O79');
    expect(p20zR1).toMatch(/Placement:\s+rule 2/);

    expect(roadmap).toContain('Revised by P20-Z-R1');
    expect(checklist).toMatch(/\|\s*O79\s*\|[^|]+\|\s*(?:Pass|Not run)\s*\|/);
    expect(checklist).toContain('P20-Z-R1;');
    expect(openItems).toContain('P20-Z-R1 Budget filter icon indicator dot and margin refinement');
    expect(openItems).toContain('O79');
    expect(status).toContain('CR-145');
    expect(status).toContain('P20-Z-R1');
  });

  it('records P17-C-R1 persistent sorting preferences across screens and sections under CR-146', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-146 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-146 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-146');

    const p17cR1 = dashboard.split('\n').find((line) => line.startsWith('| P17-C-R1 |'));
    expect(p17cR1).toBeDefined();
    expect(p17cR1).toContain('| Done |');
    expect(p17cR1).toContain('Persistent sorting preferences across screens and sections');
    expect(p17cR1).toContain('O80');
    expect(p17cR1).toMatch(/Placement:\s+rule 2/);

    expect(checklist).toMatch(/\|\s*O80\s*\|[^|]+\|\s*(?:Pass|Not run)\s*\|/);
    expect(checklist).toContain('P17-C-R1;');
    expect(openItems).toContain('P17-C-R1 Persistent sorting preferences across screens and sections');
    expect(openItems).toContain('O80');
    expect(status).toContain('CR-146');
    expect(status).toContain('P17-C-R1');
  });

  it('records P29-U-R1 dynamic asset valuation under CR-147 and O80 owner-reported Pass', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-147 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-147 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-147');

    const p29uR1 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R1 |'));
    expect(p29uR1).toBeDefined();
    expect(p29uR1).toContain('| Done |');
    expect(p29uR1).toContain('Dynamic asset valuation inputs and calculations');
    expect(p29uR1).toContain('O81');
    expect(p29uR1).toMatch(/Placement:\s+rule 2/);

    expect(roadmap).toContain('P29-U-R1 — Dynamic asset valuation inputs and calculations');
    expect(checklist).toMatch(/\|\s*O80\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toMatch(/\|\s*O81\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toContain('P29-U-R1; owner-reported physical-device verification, 2026-11-24.');
    expect(openItems).toContain('P29-U-R1 Dynamic asset valuation inputs and calculations');
    expect(openItems).toContain('O81');
    expect(status).toContain('CR-147');
    expect(status).toContain('P29-U-R1');
  });

  it('records P39-C report-first permissions and privacy trace under CR-148', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-148 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-148 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-148');

    const p39c = dashboard.split('\n').find((line) => line.startsWith('| P39-C |'));
    expect(p39c).toBeDefined();
    expect(p39c).toContain('| Done |');
    expect(p39c).toContain('Report-first permissions and privacy trace');
    expect(p39c).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-C — Trace privacy-sensitive permissions');
    expect(roadmap).toContain('Done; CR-148');
    expect(openItems).toContain('P39-C Report-first permissions and privacy trace');
    expect(status).toContain('CR-148');
    expect(status).toContain('P39-C');
  });

  it('records P31 community and project health deliverables under CR-149', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-149 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-149 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-149');

    const p31a = dashboard.split('\n').find((line) => line.startsWith('| P31-A |'));
    const p31b = dashboard.split('\n').find((line) => line.startsWith('| P31-B |'));
    const p31c = dashboard.split('\n').find((line) => line.startsWith('| P31-C |'));
    const p31d = dashboard.split('\n').find((line) => line.startsWith('| P31-D |'));

    expect(p31a).toBeDefined();
    expect(p31a).toContain('| Done |');
    expect(p31b).toBeDefined();
    expect(p31b).toContain('| Done |');
    expect(p31c).toBeDefined();
    expect(p31c).toContain('| Done |');
    expect(p31d).toBeDefined();
    expect(p31d).toContain('| Done |');

    expect(roadmap).toContain('P31 — Project health and community');
    expect(roadmap).toContain('Done; CR-149');

    // Deliverable files existence and content checks
    const cocPath = join(process.cwd(), 'CODE_OF_CONDUCT.md');
    expect(existsSync(cocPath)).toBe(true);
    const coc = readFileSync(cocPath, 'utf8');
    expect(coc).toContain('WealthWise Community Guidelines');

    const bugYml = join(process.cwd(), '.github/ISSUE_TEMPLATE/bug_report.yml');
    const featYml = join(process.cwd(), '.github/ISSUE_TEMPLATE/feature_request.yml');
    const questYml = join(process.cwd(), '.github/ISSUE_TEMPLATE/question.yml');
    const configYml = join(process.cwd(), '.github/ISSUE_TEMPLATE/config.yml');

    expect(existsSync(bugYml)).toBe(true);
    expect(existsSync(featYml)).toBe(true);
    expect(existsSync(questYml)).toBe(true);
    expect(existsSync(configYml)).toBe(true);
    expect(existsSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/bug_report.md'))).toBe(false);
    expect(existsSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/feature_request.md'))).toBe(false);

    const bugContent = readFileSync(bugYml, 'utf8');
    expect(bugContent).toMatch(/financial|sensitive|credentials/i);

    const a11yStatement = join(process.cwd(), 'docs/accessibility/accessibility-statement.md');
    const a11yChecklist = join(process.cwd(), 'docs/accessibility/audit-checklist.md');
    expect(existsSync(a11yStatement)).toBe(true);
    expect(existsSync(a11yChecklist)).toBe(true);

    const privacyPath = join(process.cwd(), 'PRIVACY.md');
    expect(existsSync(privacyPath)).toBe(true);
    const privacy = readFileSync(privacyPath, 'utf8');
    expect(privacy).toContain('offline-first');
    expect(privacy).toContain('unencrypted');
    expect(privacy).toContain('AES-256-GCM');
    expect(privacy).toContain('allowBackup');

    expect(openItems).toContain('P31 Community and project health');
    expect(status).toContain('CR-149');
    expect(status).toContain('P31');
  });

  it('records P43-E GitHub issue inventory and execution plan under CR-150', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-150 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-150 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-150');

    const p43e = dashboard.split('\n').find((line) => line.startsWith('| P43-E |'));
    expect(p43e).toBeDefined();
    expect(p43e).toContain('| Done |');
    expect(p43e).toMatch(/Placement:\s+rule 1/);

    expect(roadmap).toContain('P43-E — GitHub issue strategy');
    expect(roadmap).toContain('Done; CR-150');

    expect(p43e).toContain('260 issues');
    expect(p43e).toContain('7-batch execution plan');
    expect(p43e).toContain('zero issues created/modified');
    expect(entityHistoryMap).toContain('| `d3a7190` | P43-E |');

    expect(openItems).toContain('P43-E GitHub issue inventory and execution planning');
    expect(openItems).toContain('yielding 260 discrete issues (209 subtasks + 51 standalone lifecycle CRs');
    expect(openItems).toContain('no GitHub issues created, edited, commented on, or closed');
    expect(openItems).toContain('Defined 7 sequential batches of 35–40 issues');
    expect(status).toContain('CR-150');
    expect(status).toContain('P43-E');
  });

  it('records P39-A master read-only codebase audit under CR-151', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-151 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-151 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-151');

    const p39a = dashboard.split('\n').find((line) => line.startsWith('| P39-A |'));
    expect(p39a).toBeDefined();
    expect(p39a).toContain('| Done |');
    expect(p39a).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-A — Read-only audit');
    expect(roadmap).toContain('Done; CR-151');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-151 |'));
    expect(sourceRow).toContain('12 findings with file/line evidence and P0–P3 severities');
    expect(sourceRow).toContain('zero P0/P1 blockers');
    expect(entityHistoryMap).toContain('| `e62573b` | P39-A |');

    expect(openItems).toContain('P39-A Master read-only codebase audit');
    expect(openItems).toContain('Recorded 12 findings with file/line evidence across P0–P3 severities');
    expect(openItems).toContain('Confirmed zero P0 (critical) and zero P1 (high) blockers');
    expect(status).toContain('CR-151');
    expect(status).toContain('P39-A');
  });

  it('records P39-H release audit remediation plan under CR-157', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-157 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-157 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-157');

    const p39h = dashboard.split('\n').find((line) => line.startsWith('| P39-H |'));
    expect(p39h).toBeDefined();
    expect(p39h).toContain('| Done; Revised by P39-H-R1 |');
    expect(p39h).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-H — Group findings into the smallest');
    expect(roadmap).toContain('Done; CR-157');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-157 |'));
    expect(sourceRow).toContain('3 prioritized batches');
    expect(entityHistoryMap).toContain('| `a730832` | P39-H |');

    expect(openItems).toContain('P39-H Release audit remediation plan');
    expect(openItems).toContain('Synthesized all findings from P39-A through P39-G into three prioritized independent remediation batches');
    expect(status).toContain('CR-157');
    expect(status).toContain('P39-H');
  });

  it('records P39-G clean-install and first-launch walkthrough under CR-156', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-156 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-156 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-156');

    const p39g = dashboard.split('\n').find((line) => line.startsWith('| P39-G |'));
    expect(p39g).toBeDefined();
    expect(p39g).toContain('| Done |');
    expect(p39g).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-G — Walk through onboarding');
    expect(roadmap).toContain('Done; CR-156');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-156 |'));
    expect(sourceRow).toContain('onboarding');
    expect(entityHistoryMap).toContain('| `9744a6d` | P39-G |');

    expect(openItems).toContain('P39-G Clean-install and first-launch walkthrough');
    expect(openItems).toContain('Completed clean-install walkthrough across onboarding, reminders, app lock, and transaction creation');
    expect(status).toContain('CR-156');
    expect(status).toContain('P39-G');
  });

  it('records P39-F test debt and skipped test audit under CR-155', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-155 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-155 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-155');

    const p39f = dashboard.split('\n').find((line) => line.startsWith('| P39-F |'));
    expect(p39f).toBeDefined();
    expect(p39f).toContain('| Done |');
    expect(p39f).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-F — Inventory TODO/FIXME markers');
    expect(roadmap).toContain('Done; CR-155');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-155 |'));
    expect(sourceRow).toContain('zero TODO markers');
    expect(sourceRow).toContain('zero weakened assertions');
    expect(entityHistoryMap).toContain('| `8cfebf7` | P39-F |');

    expect(openItems).toContain('P39-F Debt, TODO/FIXME markers, and skipped test audit');
    expect(openItems).toContain('Completed audit of debt markers, skipped tests, and benchmark performance');
    expect(openItems).toContain('Verified zero inline `TODO`, `FIXME`, `HACK`, or `XXX` markers exist in the codebase');
    expect(status).toContain('CR-155');
    expect(status).toContain('P39-F');
  });

  it('records P39-E dependency risk and CVE review under CR-154', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-154 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-154 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-154');

    const p39e = dashboard.split('\n').find((line) => line.startsWith('| P39-E |'));
    expect(p39e).toBeDefined();
    expect(p39e).toContain('| Done; Revised by P39-E-R1 |');
    expect(p39e).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-E — Triage current');
    expect(roadmap).toContain('Done; CR-154');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-154 |'));
    expect(sourceRow).toContain('1,124 packages');
    expect(p39e).toContain('11 advisories');
    expect(entityHistoryMap).toContain('| `1bd63f4` | P39-E |');

    expect(openItems).toContain('P39-E Dependency risk triage and CVE review');
    expect(openItems).toContain('Completed dependency risk review across 1,124 dependencies');
    expect(openItems).toContain('0 critical, 3 high, 8 moderate');
    expect(openItems).toContain('DEC-P39-DEPS-01');
    expect(status).toContain('CR-154');
    expect(status).toContain('P39-E');
  });

  it('records P39-D silent failures and recovery-state audit under CR-153', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-153 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-153 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-153');

    const p39d = dashboard.split('\n').find((line) => line.startsWith('| P39-D |'));
    expect(p39d).toBeDefined();
    expect(p39d).toContain('| Done |');
    expect(p39d).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-D — Extend P30');
    expect(roadmap).toContain('Done; CR-153');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-153 |'));
    expect(sourceRow).toContain('SQLite fallback to AsyncStorage');
    expect(sourceRow).toContain('P2');
    expect(entityHistoryMap).toContain('| `dbd4224` | P39-D |');

    expect(openItems).toContain('P39-D Silent failures and recovery-state audit');
    expect(openItems).toContain('Completed report-first audit extending P30 across storage, backup import/export, notification scheduling, and SQLite fallback visibility');
    expect(openItems).toContain('Identified P2 finding that SQLite read/write-verification failure falls back to legacy AsyncStorage silently in `src/data/stateStorage.native.ts`');
    expect(status).toContain('CR-153');
    expect(status).toContain('P39-D');
  });

  it('records P39-B security, network boundary, and debug residue audit under CR-152', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-152 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-152 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-152');

    const p39b = dashboard.split('\n').find((line) => line.startsWith('| P39-B |'));
    expect(p39b).toBeDefined();
    expect(p39b).toContain('| Done |');
    expect(p39b).toMatch(/Placement:\s+rule 5/);

    expect(roadmap).toContain('P39-B — Verify secrets');
    expect(roadmap).toContain('Done; CR-152');

    const sourceRow = register.split('\n').find((line) => line.startsWith('| CR-152 |'));
    expect(sourceRow).toContain('offlineRuntime.test.ts');
    expect(sourceRow).toContain('EventSource and sendBeacon');
    expect(entityHistoryMap).toContain('| `adae582` | P39-B |');

    expect(openItems).toContain('P39-B Security, network boundary, and debug residue audit');
    expect(openItems).toContain('Completed security, network boundary, and debug residue verification');
    expect(openItems).toContain('offlineRuntime.test.ts');
    expect(status).toContain('CR-152');
    expect(status).toContain('P39-B');
  });

  it('records P20-L-R1 consistent filter panels and dot removal under CR-158', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-158 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-158 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-158');

    const p20l = dashboard.split('\n').find((line) => line.startsWith('| P20-L |'));
    expect(p20l).toContain('Revised by P20-L-R1');

    const p20lR1 = dashboard.split('\n').find((line) => line.startsWith('| P20-L-R1 |'));
    expect(p20lR1).toBeDefined();
    expect(p20lR1).toContain('| Done; Revised by P20-L-R2 |');
    expect(p20lR1).toMatch(/Placement:\s+rule 2/);

    expect(checklist).toMatch(/\|\s*O82\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(openItems).toContain('P20-L-R1');
    expect(openItems).toContain('O82');
    expect(status).toContain('CR-158');
    expect(status).toContain('P20-L-R1');
  });

  it('records GitHub issue history backfill and ongoing issue tracking under CR-159', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const workingStyle = readFileSync(join(process.cwd(), 'docs/memory/working-style.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-159 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-159 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-159');

    expect(agents).toContain('GitHub issue tracking:');
    expect(agents).toContain('Model A');
    expect(rules).toContain('GitHub issue tracking');
    expect(rules).toContain('Atomic issue mapping (Model A)');
    expect(workingStyle).toContain('GitHub issue tracking');

    expect(openItems).toContain('CR-159');
    expect(status).toContain('CR-159');
  });

  it('records GitHub issue backfill reconciliation and test-enforced tracking under CR-160', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const workingStyle = readFileSync(join(process.cwd(), 'docs/memory/working-style.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-160 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-160 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-160');

    expect(agents).toContain('semantic standard');
    expect(agents).toContain('label (`enhancement`, `bug`, `documentation`)');
    expect(rules).toContain('Semantic standard labels: `enhancement`');
    expect(rules).toContain('progressLedger.test.ts');
    expect(workingStyle).toContain('semantic standard labels');

    expect(openItems).toContain('CR-160');
    expect(status).toContain('CR-160');
  });

  it('records PR #39 reconciliation, PR label policy, and release attribution under CR-161', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const workingStyle = readFileSync(join(process.cwd(), 'docs/memory/working-style.md'), 'utf8');
    const releaseHistory = readFileSync(join(process.cwd(), 'docs/releases/release-history.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-161 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-161 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-161');

    expect(agents).toContain('PR #39 (`DO_NOT_MERGE-...`) is verified Closed Unmerged');
    expect(agents).toContain('`status:superseded`, `wontfix`');
    expect(rules).toContain('Historical PR #39 is verified Closed Unmerged');
    expect(workingStyle).toContain('PR #39 is verified Closed Unmerged');
    expect(releaseHistory).toContain('PR #39');
    expect(releaseHistory).toContain('P28-E-R3');

    expect(openItems).toContain('CR-161');
    expect(status).toContain('CR-161');
  });

  it('records owner-reported physical-device validation Pass for O81 and O82 under CR-162', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-162 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-162 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-162 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-162');

    expect(checklist).toMatch(/\|\s*O81\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toMatch(/\|\s*O82\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toContain('The owner reports O81 and O82 passed on 2026-11-24.');
    expect(openItems).toContain('O81');
    expect(openItems).toContain('O82');
    expect(status).toContain('CR-162');
  });

  it('records historical PR label reconciliation and open DEC-P39-DEPS-01 status under CR-163', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-163 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-163 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-163 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-163');
    expect(matrix).toContain('277');
    expect(openItems).toContain('CR-163');
    expect(openItems).toContain('DEC-P39-DEPS-01');
    expect(status).toContain('CR-163');
    expect(status).toContain('DEC-P39-DEPS-01');
  });

  it('records resolution of DEC-P39-DEPS-01 by owner approval under CR-164', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const decisionsSection = ledger.split('## 4. Architecture and decisions')[1]?.split('## 5. ')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const decisionsIndex = readFileSync(join(process.cwd(), 'docs/memory/decisions.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-164 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-164 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-164 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-164');
    expect(decisionsSection).toContain('DEC-P39-DEPS-01');
    expect(decisionsSection).toContain('not fixed');
    expect(decisionsIndex).toContain('DEC-P39-DEPS-01');
    expect(openItems).toContain('CR-164');
    expect(openItems).toContain('Resolved owner decision (`DEC-P39-DEPS-01`)');
    expect(status).toContain('CR-164');
    expect(status).toContain('DEC-P39-DEPS-01');
  });

  it('records /tmp/wealthwise artifact organization and exporter relocation under CR-165', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-165 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-165 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-165 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-165');
    expect(matrix).toContain('scripts/export-remote-snapshot.sh');
    expect(openItems).toContain('CR-165');
    expect(status).toContain('CR-165');
  });

  it('records P39-H-R1 audit remediations and SDK 57 patch alignment under CR-166', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p39h = dashboard.split('\n').find((line) => line.startsWith('| P39-H |'));
    expect(p39h).toContain('Revised by P39-H-R1');
    const p39hR1 = dashboard.split('\n').find((line) => line.startsWith('| P39-H-R1 |'));
    expect(p39hR1).toContain('| Done |');
    expect(p39hR1).toMatch(/Placement:\s+rule 2/);

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-166 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-166 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-166');
    expect(checklist).toMatch(/\|\s*O83\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toMatch(/\|\s*O84\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(openItems).toContain('P39-H-R1');
    expect(openItems).toContain('O83');
    expect(openItems).toContain('O84');
    expect(status).toContain('P39-H-R1');
  });

  it('records P43-H GitHub assignment, milestone, branch-protection and gate rules', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P43-H |')))
      .toContain('| Done |');
    expect(agents).toContain('sahilsheikh-dev');
    expect(agents).toContain('implementation begins');
    expect(rules.replace(/\s+/g, ' ')).toContain('exact `Planned` while the next version is undecided');
    expect(rules).toContain('Gates 1-4');
    expect(status).toContain('P43-H');
    expect(openItems).toContain('#706');
  });

  it('records remote-snapshot refresh and GitHub issue creation/closure rules under CR-167', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const readme = readFileSync(join(process.cwd(), 'docs/memory/README.md'), 'utf8');
    const workingStyle = readFileSync(join(process.cwd(), 'docs/memory/working-style.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-167 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-167 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-167 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-167');

    expect(agents.replace(/\s+/g, ' ')).toContain('whenever remote state changes');
    expect(agents.replace(/\s+/g, ' ')).toContain('without a corresponding GitHub issue');
    expect(rules.replace(/\s+/g, ' ')).toContain('whenever remote state changes');
    expect(rules.replace(/\s+/g, ' ')).toContain('without a corresponding GitHub issue');
    expect(readme.replace(/\s+/g, ' ')).toContain('whenever remote state changes');
    expect(workingStyle).toContain('create and link it immediately');
    expect(openItems).toContain('CR-167');
    expect(status).toContain('CR-167');
  });

  it('records owner-reported O83 and O84 Pass under CR-168', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-168 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-168 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-168 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-168');
    expect(checklist).toMatch(/\|\s*O83\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(checklist).toMatch(/\|\s*O84\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(openItems).toContain('CR-168');
    expect(status).toContain('CR-168');
  });

  it('records Expo SDK 58 upgrade and DEC-P39-DEPS-01 resolution under P39-E-R1 / CR-169', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const decisionsSection = ledger.split('## 4. Architecture and decisions')[1]?.split('## 5. ')[0] ?? '';
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p39eR1 = dashboard.split('\n').find((line) => line.startsWith('| P39-E-R1 |'));
    expect(p39eR1).toContain('| Done |');
    expect(p39eR1).toMatch(/Placement:\s+rule 2/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-169 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-169 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-169');
    expect(pkg.dependencies.expo).toMatch(/^[~^]?58\./);
    expect(pkg.dependencies['expo-router']).toMatch(/^~?58\./);
    expect(decisionsSection).toContain('Resolved by Expo SDK 58 upgrade');
    expect(checklist).toMatch(/\|\s*O85\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(openItems).toContain('P39-E-R1');
    expect(openItems).toContain('O85');
    expect(status).toContain('P39-E-R1');
  });

  it('records owner-reported O85 Pass under CR-170', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-170 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-170 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-170 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-170');
    expect(checklist).toMatch(/\|\s*O85\s*\|[^|]+\|\s*Pass\s*\|/);
    expect(openItems).toContain('CR-170');
    expect(status).toContain('CR-170');
  });

  it('completes CHANGELOG.md for all published releases and enforces per-release updates under CR-171', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const independentEntities = ledger.split('## 13. Independent entities')[1] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const releaseReadme = readFileSync(join(process.cwd(), 'docs/releases/README.md'), 'utf8');
    const releaseTemplate = readFileSync(join(process.cwd(), 'docs/releases/TEMPLATE.md'), 'utf8');
    const releasePrompt = readFileSync(join(process.cwd(), 'docs/releases/RELEASE_PROMPT.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-171 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-171 |'))).toHaveLength(1);
    expect(independentEntities.split('\n').filter((line) => line.startsWith('| CR-171 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-171');

    expect(changelog).toContain('## [Unreleased]');
    expect(changelog).toContain('## [1.3.0] - 2026-11-22');
    expect(changelog).toContain('## [1.2.0] - 2026-11-11');
    expect(changelog).toContain('## [1.1.1] - 2026-11-09');
    expect(changelog).toContain('## [1.1.0] - 2026-11-08');
    expect(changelog).toContain('## [1.0.0] - 2026-11-07');
    expect(changelog).not.toContain('TBD');

    expect(agents).toContain('CHANGELOG.md');
    expect(releaseReadme).toContain('CHANGELOG.md');
    expect(releaseTemplate).toContain('CHANGELOG.md');
    expect(releasePrompt).toContain('CHANGELOG.md');
    expect(openItems).toContain('CR-171');
    expect(status).toContain('CR-171');
  });

  it('records P40-A documentation size and read-cost audit under CR-172', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p40a = dashboard.split('\n').find((line) => line.startsWith('| P40-A |'));
    expect(p40a).toContain('| Done |');
    expect(p40a).toContain('Owner approved keeping P40-A/B in P40');
    expect(p40a).toMatch(/Placement:\s+rule 3/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-172 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-172 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-172');
    expect(branchIndex).toContain('| P40 | `phase/40-agent-context-hygiene` |');
    expect(openItems).toContain('P40-A');
    expect(status).toContain('P40-A');
    expect(status).toContain('1,443,604 bytes');
  });

  it('archives completed-phase narrative under docs/memory/archive and preserves full ledger coverage (P40-B / CR-173)', () => {
    const mainLedger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const memoryIndex = readFileSync(join(process.cwd(), 'docs/memory/README.md'), 'utf8');
    const archiveIndexPath = join(process.cwd(), 'docs/memory/archive/README.md');
    expect(existsSync(archiveIndexPath)).toBe(true);
    const archiveIndex = readFileSync(archiveIndexPath, 'utf8');

    const archiveFiles = [
      'architecture-and-decisions.md',
      'phase-history.md',
      'prompt-and-session-log.md',
      'change-request-register.md',
      'verification-matrix.md',
      'session-and-release-log.md',
    ];

    for (const file of archiveFiles) {
      const fullPath = join(process.cwd(), 'docs/memory/archive', file);
      expect(existsSync(fullPath)).toBe(true);
      expect(archiveIndex).toContain(file);
      expect(mainLedger).toContain(`memory/archive/${file}`);
      expect(readFileSync(fullPath, 'utf8')).toContain('../PROGRESS.md');
    }

    expect(mainLedger).toContain('memory/archive/README.md');
    expect(memoryIndex).toContain('archive/README.md');
    const lines = mainLedger.split('\n');
    const currentRevisionLine =
      /(?:P20-J-R2|P20-T-R3|P35-C-R15|CR-245|#911|#912|#913|O129|O130|O131|^\| P29-U-R4 \| #926 \|)/;
    const currentProgressLine = /^(?:Overall progress |P20 +[█░]|\| P20 \||P35 +[█░]|\| P35 \|)/;
    const scopedRows = lines.filter(
      (line) => currentRevisionLine.test(line) || currentProgressLine.test(line),
    );
    const historicalRows = lines.filter(
      (line) => !currentRevisionLine.test(line) && !currentProgressLine.test(line),
    );
    expect(Buffer.byteLength(historicalRows.join('\n'), 'utf8')).toBeLessThan(730_000);
    expect(Buffer.byteLength(scopedRows.join('\n'), 'utf8')).toBeLessThan(10_000);

    const dashboard = mainLedger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const p40b = dashboard.split('\n').find((line) => line.startsWith('| P40-B |'));
    expect(p40b).toContain('| Done |');
    expect(p40b).toMatch(/Placement:\s+rule 3/);
    expect(mainLedger).toMatch(/P40\s+██████████ 100% \(2\/2\)/);
  });

  it('records P34-A quick-capture research and implementation plan under CR-175', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p34a = dashboard.split('\n').find((line) => line.startsWith('| P34-A |'));
    expect(p34a).toContain('| Done |');
    expect(p34a).toContain('scope and platform research approved');
    expect(p34a).toMatch(/Placement:\s+rule 3/);
    expect(p34a).toContain('/tmp/wealthwise/reports/p34-a-quick-capture-research.md');
    expect(p34a).toContain('#437');
    expect(dashboard).toMatch(/P34\s+(?:███░░░░░░░ 33% \(1\/3\)|██████████ 100% \(3\/3\)|██████████ 100% \(4\/4\)|██████████ 100% \(5\/5\)|██████████ 100% \(6\/6\)|██████████ 100% \(7\/7\)|██████████ 100% \(8\/8\)|██████████ 100% \(9\/9\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-175 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-175 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-175');
    expect(branchIndex).toContain('| P34 | `phase/34-quick-capture` |');
    expect(openItems).toContain('P34-A');
    expect(status).toContain('P34-A');
  });

  it('records P35-A transaction auto-detection research and implementation plan under CR-176', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p35a = dashboard.split('\n').find((line) => line.startsWith('| P35-A |'));
    expect(p35a).toContain('| Done |');
    expect(p35a).toMatch(/Placement:\s+rule 3/);
    expect(p35a).toContain('/tmp/wealthwise/reports/p35-a-transaction-detection-research.md');
    expect(p35a).toContain('#440');
    expect(dashboard).toMatch(/P35\s+(?:███░░░░░░░ 33% \(1\/3\)|███████░░░ 67% \(2\/3\)|██████████ 100% \((?:3\/3|4\/4|5\/5|6\/6|7\/7|8\/8|9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-176 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-176 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-176');
    expect(branchIndex).toContain('| P35 | `phase/35-transaction-auto-detect` |');
    expect(openItems).toContain('P35-A');
    expect(status).toContain('P35-A');
  });

  it('records P35-B scope validation and implementation design under CR-177', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p35b = dashboard.split('\n').find((line) => line.startsWith('| P35-B |'));
    expect(p35b).toContain('| Done |');
    expect(p35b).toContain('Owner has given a Go');
    expect(p35b).toMatch(/Placement:\s+rule 3/);
    expect(p35b).toContain('/tmp/wealthwise/reports/p35-b-implementation-design.md');
    expect(p35b).toContain('#441');
    expect(dashboard).toMatch(/P35\s+(?:███████░░░ 67% \(2\/3\)|██████████ 100% \((?:3\/3|4\/4|5\/5|6\/6|7\/7|8\/8|9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-177 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-177 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-177');
    expect(openItems).toContain('P35-B');
    expect(status).toContain('P35-B');
  });

  it('records P35-C Android notification-based transaction detection under CR-178', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const matrix = ledger.split('## 10. Verification matrix')[1]?.split('## 11. Session and release log')[0] ?? '';
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const privacy = readFileSync(join(process.cwd(), 'PRIVACY.md'), 'utf8');

    const p35c = dashboard.split('\n').find((line) => line.startsWith('| P35-C |'));
    expect(p35c).toContain('| Done; Revised by P35-C-R1, P35-C-R2, P35-C-R3, P35-C-R4, P35-C-R5, P35-C-R6, P35-C-R7, P35-C-R8, P35-C-R9, P35-C-R10, P35-C-R11, P35-C-R12, P35-C-R13, P35-C-R14 and P35-C-R15 |');
    expect(p35c).toContain('P35-B Go');
    expect(p35c).toMatch(/Placement:\s+rule 3/);
    expect(p35c).toContain('#442');
    expect(p35c).toContain('O86');
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:3\/3|4\/4|5\/5|6\/6|7\/7|8\/8|9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-178 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-178 |'))).toHaveLength(1);
    expect(matrix).toContain('CR-178');
    expect(openItems).toContain('P35-C');
    expect(openItems).toContain('O86');
    expect(status).toContain('P35-C');
    expect(checklist).toContain('| O86 |');
    expect(checklist).toMatch(/\| O86 \|[^\n]*\| Pass \|/);
    expect(privacy).toContain('BIND_NOTIFICATION_LISTENER_SERVICE');
  });

  it('enforces durable GitHub issue-writing rules, Fibonacci estimates, and issue templates under CR-179', () => {
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const configYml = readFileSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/config.yml'), 'utf8');
    const bugYml = readFileSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf8');
    const featYml = readFileSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/feature_request.yml'), 'utf8');
    const plannedYml = readFileSync(join(process.cwd(), '.github/ISSUE_TEMPLATE/planned_task.yml'), 'utf8');
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';

    expect(agents).toContain('1, 2, 3, 5, 8, 13');
    expect(agents).toContain('Retrospective estimate (not recorded actuals)');
    expect(rules).toContain('1, 2, 3, 5, 8, 13');
    expect(rules).toContain('Unavailable — insufficient evidence');
    expect(configYml).toContain('blank_issues_enabled: false');
    expect(bugYml).toContain('Acceptance Criteria');
    expect(bugYml).toContain('Story-Point Estimate (Fibonacci)');
    expect(featYml).toContain('Acceptance Criteria');
    expect(featYml).toContain('Story-Point Estimate (Fibonacci)');
    expect(plannedYml).toContain('status:planned');
    expect(plannedYml).toContain('Story-Point Estimate (Fibonacci)');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-179 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-179 |'))).toHaveLength(1);
    expect(entities).toContain('| CR-179 |');
  });

  it('records P24-A-R1 payment-reminder permission fix under CR-180', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P24-A |'))).toContain('Revised by P24-A-R1');
    const p24ar1 = dashboard.split('\n').find((line) => line.startsWith('| P24-A-R1 |'));
    expect(p24ar1).toContain('| Done |');
    expect(p24ar1).toMatch(/Placement:\s+rule 2/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-180 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-180 |'))).toHaveLength(1);
    expect(checklist).toContain('| O87 |');
  });

  it('records P35-C-R1 Home & Transactions auto-detection entry points under CR-181', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |'))).toContain('Revised by P35-C-R1');
    const p35cr1 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R1 |'));
    expect(p35cr1).toContain('| Done |');
    expect(p35cr1).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:4\/4|5\/5|6\/6|7\/7|8\/8|9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-181 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-181 |'))).toHaveLength(1);
    expect(checklist).toContain('| O88 |');
  });

  it('records CR-182 Expo SDK 58 package alignment under cleanup', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-182 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-182 |'))).toHaveLength(1);
    expect(entities).toContain('| cleanup: SDK 58 package alignment |');
    expect(entities).toContain('#599');
  });

  it('records P35-C-R2 Settings screen and conditional detection entry points under CR-183', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |'))).toContain('Revised by P35-C-R1, P35-C-R2, P35-C-R3, P35-C-R4, P35-C-R5, P35-C-R6');
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    const p35cr2 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R2 |'));
    expect(p35cr2).toContain('| Done |');
    expect(p35cr2).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-183 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-183 |'))).toHaveLength(1);
    expect(checklist).toContain('| O89 |');
  });

  it('records P25-B-R1 backup import confirmation under CR-184', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P25-B |'))).toContain('Revised by P25-B-R1');
    const p25br1 = dashboard.split('\n').find((line) => line.startsWith('| P25-B-R1 |'));
    expect(p25br1).toContain('| Done |');
    expect(p25br1).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P25\s+██████████ 100% \(8\/8\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-184 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-184 |'))).toHaveLength(1);
    expect(checklist).toContain('| O90 |');
  });

  it('records P20-AA month and year jump selectors under CR-185', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p20aa = dashboard.split('\n').find((line) => line.startsWith('| P20-AA |'));
    const p20aaRevision = dashboard.split('\n').find((line) => line.startsWith('| P20-AA-R1 |'));
    expect(p20aa).toContain('Done; Revised by P20-AA-R1');
    expect(p20aaRevision).toContain('| Done |');
    expect(p20aa).toMatch(/Placement:\s+rule 4/);
    expect(dashboard).toMatch(/P20\s+██████████ 99% \(80\/81\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-185 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-185 |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-211 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-211 |'))).toHaveLength(1);
    expect(promptLog).toContain('d1a705e28b7196f37ef6fadf8519a0b15abacbf0');
    expect(register).toContain('#687');
    expect(register).toContain('PR #687 merged to P20');
    expect(register).toContain('PR #696 merged to `develop`');
    expect(checklist).toContain('| O91 |');
    expect(checklist).toContain('| O107 |');
  });

  it('records P35-C-R3 direct draft modal review and compliant source-app picker under CR-186', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |'))).toContain('Revised by P35-C-R1, P35-C-R2, P35-C-R3, P35-C-R4, P35-C-R5, P35-C-R6');
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    const p35cr3 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R3 |'));
    expect(p35cr3).toContain('| Done |');
    expect(p35cr3).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-186 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-186 |'))).toHaveLength(1);
    expect(checklist).toContain('| O92 |');
    expect(checklist).toContain('| O93 |');
  });

  it('records P35-C-R4 Android detection reliability and parser improvements under CR-187', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |'))).toContain('Revised by P35-C-R1, P35-C-R2, P35-C-R3, P35-C-R4, P35-C-R5, P35-C-R6');
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    const p35cr4 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R4 |'));
    expect(p35cr4).toContain('| Done |');
    expect(p35cr4).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-187 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-187 |'))).toHaveLength(1);
    expect(checklist).toContain('| O94 |');
  });

  it('records P35-C-R5 iOS detection hiding under CR-188', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P35-C |'))).toContain('Revised by P35-C-R1, P35-C-R2, P35-C-R3, P35-C-R4, P35-C-R5, P35-C-R6');
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    const p35cr5 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R5 |'));
    expect(p35cr5).toContain('| Done |');
    expect(p35cr5).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-188 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-188 |'))).toHaveLength(1);
    expect(checklist).toContain('| O95 |');
  });

  it('records P26-A-R1 bottom tab reorder under CR-188', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard.split('\n').find((line) => line.startsWith('| P26-A |'))).toContain('Revised by P26-A-R1');
    const p26ar1 = dashboard.split('\n').find((line) => line.startsWith('| P26-A-R1 |'));
    expect(p26ar1).toContain('| Done |');
    expect(p26ar1).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P26\s+██████████ 100% \(2\/2\)/);
    expect(checklist).toContain('| O96 |');
  });

  it('records owner-reported physical-device Pass for O86-O91, O95, O96 under CR-189', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-189 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-189 |'))).toHaveLength(1);
    for (const id of ['O86', 'O87', 'O88', 'O89', 'O90', 'O91', 'O95', 'O96']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
    for (const id of ['O92', 'O94']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
  });

  it('records P35-C-R6 Settings profile and Transactions pending drafts under CR-190', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p35cr6 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R6 |'));
    expect(p35cr6).toContain('| Done |');
    expect(p35cr6).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:9\/9|10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-190 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-190 |'))).toHaveLength(1);
    expect(checklist).toContain('| O97 |');
  });

  it('records P20-AB Transactions header conditional link icon under CR-190', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p20ab = dashboard.split('\n').find((line) => line.startsWith('| P20-AB |'));
    expect(p20ab).toContain('Done; Revised by P20-AB-R1');
    expect(p20ab).toMatch(/Placement:\s+rule 4/);
    expect(dashboard).toMatch(/P20\s+██████████ 99% \(80\/81\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-190 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-190 |'))).toHaveLength(1);
    expect(checklist).toContain('| O98 |');
  });

  it('records P35-C-R7 Settings Profile top-right edit icon under CR-191', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p35cr7 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R7 |'));
    expect(p35cr7).toContain('| Done |');
    expect(p35cr7).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \((?:10\/10|11\/11)\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-191 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-191 |'))).toHaveLength(1);
    expect(checklist).toContain('| O99 |');
  });

  it('records P35-C-R8 Settings Save/Cancel half-width buttons and UI rules under CR-192', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p35cr8 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R8 |'));
    expect(p35cr8).toContain('| Done |');
    expect(p35cr8).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:██████████ 100% \(11\/11\)|█████████░ 92% \(11\/12\)|█████████░ 92% \(12\/13\)|██████████ 100% \((?:12\/12|13\/13)\)|█████████░ 93% \(13\/14\)|██████████ 100% \(14\/14\)|█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-192 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-192 |'))).toHaveLength(1);
    expect(checklist).toContain('| O100 |');
  });

  it('records planned P35-C-R9 and P45-A..C first-login setup and profile simplification under CR-193', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';

    for (const id of ['P45-A', 'P45-B', 'P45-C']) {
      const row = dashboard.split('\n').find((line) => line.startsWith(`| ${id} |`));
      if (id === 'P45-C') {
        expect(row).toContain('Done; Revised by P45-C-R1');
      } else {
        expect(row).toMatch(/\| (?:Planned|Done) \|/);
      }
      expect(row).toMatch(/Placement:\s+rule [25]/);
    }
    expect(dashboard).toMatch(/P35\s+(?:█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(dashboard).toMatch(/P45\s+██████████ 100% \(5\/5\)/);
    expect(roadmap).toContain('**P45 —');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-193 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-193 |'))).toHaveLength(1);
  });

  it('records owner-reported physical-device Pass for O97-O100 under CR-194', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-194 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-194 |'))).toHaveLength(1);
    for (const id of ['O97', 'O98', 'O99', 'O100']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
    for (const id of ['O92', 'O94']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
  });

  it('records owner-reported physical-device Pass for O93 under CR-195', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-195 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-195 |'))).toHaveLength(1);
    const o93 = checklist.split('\n').find((line) => line.startsWith('| O93 |'));
    expect(o93).toContain('| Pass |');
    for (const id of ['O92', 'O94']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
  });

  it('records P35-C-R9 Settings Profile inline name checkmark save under CR-196', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p35cr9 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R9 |'));
    expect(p35cr9).toContain('| Done |');
    expect(p35cr9).toMatch(/Placement:\s+rule 2/);
    expect(dashboard).toMatch(/P35\s+(?:█████████░ 93% \(14\/15\)|██████████ 100% \(15\/15\)|█████████░ 94% \(15\/16\)|█████████░ 94% \(16\/17\)|█████████░ 94% \(17\/18\)|██████████ 100% \(17\/17\)|██████████ 100% \(18\/18\)|██████████ 100% \(16\/16\)|█████████░ 95% \(18\/19\)|██████████ 100% \(19\/19\)|██████████ 100% \((?:20\/20|21\/21|22\/22|23\/23)\))/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-196 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-196 |'))).toHaveLength(1);
    expect(checklist).toContain('| O101 |');
  });

  it('records P35-C-R10 transaction-draft filtering and review under CR-219', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const p35cr10 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R10 |'));
    const o115 = checklist.split('\n').find((line) => line.startsWith('| O115 |'));

    expect(p35cr10).toContain('| Done |');
    expect(p35cr10).toContain('| #750 |');
    expect(p35cr10).toContain('task PR #751 merged to P35');
    expect(p35cr10).toContain('phase PR #752 merged to `develop` at `ad3215fbd132c80b7c6a48b56aec1eddbdbbc4a4`');
    expect(openItems).toContain('task/P35-C-R10-transaction-draft-review');
    expect(openItems).toContain('P35-C-R10 Android transaction drafts (Complete in develop; CR-219; #750 closed; O115 Pass)');
    expect(p35cr10).toMatch(/Placement:\s+rule 2/);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-219 |'))).toHaveLength(1);
    expect(entityHistoryMap).toContain('| `33e60e3` | P35-C-R10 | P35 | No | Merge pull request #751');
    expect(entityHistoryMap).toContain('| `ad3215f` | P35-C-R10 | P35 | No | Merge pull request #752');
    expect(entityHistoryMap).toContain('| #752 | P35-C-R10 |');
    expect(roadmap).toContain('P35-C-R10 — Done (`#750` closed)');
    expect(branchIndex).toContain('| P35 | `phase/35-transaction-auto-detect` |');
    expect(o115).toContain('| Pass |');
    expect(status).toContain('P35-C-R10 / CR-219 (2026-12-03) — Android transaction draft filtering and review; done in develop');
    expect(status).toContain('phase PR #752 merged to `develop` at `ad3215fbd132c80b7c6a48b56aec1eddbdbbc4a4`');
    expect(openItems).toContain('P35-C-R10 Android transaction drafts');
  });

  it('records P35-C-R11 notification parsing and review under CR-228', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R11 |'));
    const deviceCheck = checklist.split('\n').find((line) => line.startsWith('| O120 |'));

    expect(revision).toContain('| #794 | Done |');
    expect(revision).toContain('whole card');
    expect(revision).toMatch(/Placement:\s+rule 2/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-228 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-228 |'))).toHaveLength(1);
    expect(roadmap).toContain('P35-C-R11 — Done (`#794` closed)');
    expect(branchIndex).toContain('| P35 | `phase/35-transaction-auto-detect` | — | — | 23 |');
    expect(deviceCheck).toContain('| Pass |');
    expect(status).toContain('P35-C-R11 / CR-228');
    expect(status.replace(/\s+/g, ' ')).toContain('phase PR #796 merged to `develop` at `5d3b62a4a01a80ea1b41b4852c20ce9dcbba4604`');
    expect(openItems).not.toContain('CR-225 / #780');
    expect(status.replace(/\s+/g, ' ')).toContain('O118, O119, and O120 are owner-reported `Pass`');
    expect(openItems).toContain('O118–O120 are owner-reported `Pass`');
    expect(historyMap).toContain('| `3c78161` | P35-C-R11 / CR-228 | P35 | No | Merge pull request #795');
    expect(historyMap).toContain('| `5d3b62a` | P35-C-R11 / CR-228 | develop | No | Merge pull request #796');
    expect(ledger).toContain('Overall progress ██████████ 97% (339/350)');


  });

  it('records owner-reported physical-device Pass for O101 under CR-197', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-197 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-197 |'))).toHaveLength(1);
    const o101 = checklist.split('\n').find((line) => line.startsWith('| O101 |'));
    expect(o101).toContain('| Pass |');
    for (const id of ['O92', 'O94']) {
      const row = checklist.split('\n').find((line) => line.startsWith(`| ${id} |`));
      expect(row).toContain('| Pass |');
    }
  });

  it('records P38-A genuine async loading inventory under CR-198', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';

    const p38a = dashboard.split('\n').find((line) => line.startsWith('| P38-A |'));
    expect(p38a).toContain('| Done |');
    expect(p38a).toMatch(/Placement:\s+rule 3/);
    expect(p38a).toContain('#450');
    expect(branchIndex).toContain('| P38 | `phase/38-skeleton-loaders` |');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-198 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-198 |'))).toHaveLength(1);
  });

  it('records P38-B reusable skeleton loaders under CR-199', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p38b = dashboard.split('\n').find((line) => line.startsWith('| P38-B |'));
    expect(p38b).toContain('| Done |');
    expect(p38b).toMatch(/Placement:\s+rule 3/);
    expect(p38b).toContain('#451');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-199 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-199 |'))).toHaveLength(1);
  });

  it('records P38-C skeleton transition tests and O102 under CR-200', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p38c = dashboard.split('\n').find((line) => line.startsWith('| P38-C |'));
    expect(p38c).toContain('| Done |');
    expect(p38c).toMatch(/Placement:\s+rule 3/);
    expect(p38c).toContain('#452');
    expect(dashboard).toMatch(/P38\s+██████████ 100% \(3\/3\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-200 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-200 |'))).toHaveLength(1);
    expect(checklist).toContain('| O102 |');
  });

  it('records P45-A first-login setup & income redesign spec under CR-201', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p45a = dashboard.split('\n').find((line) => line.startsWith('| P45-A |'));
    expect(p45a).toContain('| Done |');
    expect(p45a).toMatch(/Placement:\s+rule 5/);
    expect(p45a).toContain('#639');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-201 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-201 |'))).toHaveLength(1);
  });

  it('records P45-B monthlySalary dependency removal under CR-202', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p45b = dashboard.split('\n').find((line) => line.startsWith('| P45-B |'));
    expect(p45b).toContain('| Done |');
    expect(p45b).toMatch(/Placement:\s+rule 5/);
    expect(p45b).toContain('#640');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-202 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-202 |'))).toHaveLength(1);
  });

  it('records P45-C skippable first-login setup and O103 under CR-203', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p45c = dashboard.split('\n').find((line) => line.startsWith('| P45-C |'));
    expect(p45c).toContain('| Done; Revised by P45-C-R1 |');
    expect(p45c).toMatch(/Placement:\s+rule 5/);
    expect(p45c).toContain('#641');
    expect(dashboard).toMatch(/P45\s+██████████ 100% \(5\/5\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-203 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-203 |'))).toHaveLength(1);
    expect(checklist).toContain('| O103 |');
  });

  it('records P45-C-R1 first-login income and goal-save fixes under CR-210', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p45c = dashboard.split('\n').find((line) => line.startsWith('| P45-C-R1 |'));
    expect(p45c).toContain('| Done; Revised by P45-C-R1-R2 |');
    expect(p45c).toContain('#684');
    expect(dashboard).toContain('Revised by P45-C-R1');
    const promptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-210 |'));
    const registerRow = register.split('\n').find((line) => line.startsWith('| CR-210 |'));
    expect(promptRow).toContain('PR #712 merged to `develop`');
    expect(promptRow).toContain('#686');
    expect(registerRow).toContain('P45-C-R1');
    expect(registerRow).toContain('#684');
  });

  it('records current P20 and P45 revisions, verified integrations, and owner-reported device results', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const archive = readFileSync(join(process.cwd(), 'docs/memory/archive/session-and-release-log.md'), 'utf8');
    const changeRequestArchive = readFileSync(join(process.cwd(), 'docs/memory/archive/change-request-register.md'), 'utf8');
    const promptArchive = readFileSync(join(process.cwd(), 'docs/memory/archive/prompt-and-session-log.md'), 'utf8');
    const reconciliation = archive.split('### DOCS-REMOTE-SYNC-2026-12-03')[1]?.split('\n### ')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const cr214 = register.split('\n').find((line) => line.startsWith('| CR-214 |'));
    const cr217 = register.split('\n').find((line) => line.startsWith('| CR-217 |'));
    const promptCr217 = promptLog.split('\n').find((line) => line.startsWith('| CR-217 |'));
    const cr218 = register.split('\n').find((line) => line.startsWith('| CR-218 |'));

    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-AB-R1 |'))).toContain('Done; Revised by P20-AB-R2');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P20-AB-R2 |'))).toContain('| Done |');
    expect(dashboard.split('\n').find((line) => line.startsWith('| P45-C-R1-R2 |'))).toContain('| Done |');
    expect(dashboard).toMatch(/P45\s+██████████ 100% \(5\/5\)/);
    expect(reconciliation).toContain('P20/P29/P44 promotions #696–#698');
    expect(reconciliation).toContain('PR #709/#710 P43-H close-out');
    expect(reconciliation).toContain('Follow-on P20 PRs #718–#720');
    expect(historyMap).toContain('| #715 | P20-AB-R2 |');
    expect(historyMap).toContain('| #716 | P45-C-R1-R2 |');
    expect(historyMap).toContain('| #717 | CR-214 |');
    expect(historyMap).toContain('| #727 | CR-214 |');
    expect(historyMap).toContain('| #726 | CR-214 |');
    expect(historyMap).toContain('| #728 | CR-214 |');
    expect(historyMap).toContain('| #718 | P20-AB-R2 |');
    for (const pr of [732, 733, 734, 735, 736, 737, 738, 739, 740, 741]) {
      expect(historyMap).toContain(`| #${pr} | CR-217 |`);
    }
    expect(historyMap).toContain('| #744 | CR-218 |');
    expect(historyMap).toContain('| #745 | CR-218 |');
    expect(historyMap).toContain('| #746 | P20-A-R4-R1 |');
    expect(historyMap).toContain('| `b5c82b1` | CR-217 | documentation | No |');
    expect(historyMap).toContain('| `2d04ea9` | CR-217 | documentation | Yes (documentation) |');
    expect(historyMap).toContain('| `9070e72` | CR-217 | develop | Yes (documentation) |');
    expect(historyMap).toContain('| `fd225b5` | CR-217 | documentation | No |');
    expect(historyMap).toContain('| `17dae09` | CR-217 | documentation | Yes (documentation) |');
    expect(historyMap).toContain('| `4de4aff` | CR-217 | documentation | No |');
    expect(historyMap).toContain('| `ae76847` | CR-217 | documentation | Yes (documentation) |');
    expect(historyMap).toContain('| `a85e770` | CR-217 | develop | Yes (documentation) |');
    expect(historyMap).toContain('| `f07acb3` | CR-217 | documentation | Yes (documentation) |');
    expect(historyMap).toContain('| `2ad8627` | CR-217 | develop | Yes (documentation) |');
    expect(reconciliation).toContain('merged to `documentation` through PR #727 at `87e5cf4ce934c9c52f48d5b1d8fe5b955fe6dd60`');
    expect(reconciliation).toContain('PR #726 merged to `develop` at `edf95afb96997833e8acd1baa431b90ce32b8b5e`');
    expect(cr214).toContain('Done in develop');
    expect(cr214).toContain('edf95afb96997833e8acd1baa431b90ce32b8b5e');
    expect(changeRequestArchive).toContain('PR #726 merged to `develop` at `edf95afb96997833e8acd1baa431b90ce32b8b5e`');
    expect(promptArchive).toContain('Focused ledger suite passed (123/123)');
    expect(cr217).toContain('Done in develop');
    expect(promptCr217).toContain('2ad8627b82a6556a228fa0cadc7c3ebc18b943d1');
    expect(cr218).toContain('Issue #742');
    expect(cr218).toContain('Done in develop');
    expect(cr218).toContain('PRs #744/#745 merged');
    expect(cr218).toContain('O110 Not run');
    expect(cr218).toContain('O92/O94/O102/O103/O104/O105/O107/O111/O112/O113');

    for (const id of ['O92', 'O94', 'O102', 'O103', 'O104', 'O105', 'O107', 'O111', 'O112', 'O113']) {
      expect(checklist).toMatch(new RegExp(`\\| ${id} \\|[^\\n]*\\| Pass \\|[^\\n]*owner-reported (?:post-fix )?physical-device verification, 2026-12-03`));
    }
    for (const id of ['O110', 'O114', 'O115', 'O116']) {
      expect(checklist).toMatch(new RegExp(`\\| ${id} \\|[^\\n]*\\| Pass \\|[^\\n]*owner-reported (?:post-fix )?physical-device verification, 2026-12-04 \\(realme Narzo 60 Pro 5g, 15 Vanilla Ice Cream, sahilsheikh-dev\\)`));
    }
    expect(status).toContain('O103 is owner-reported Pass after the post-fix retest (2026-12-03)');
    expect(status).toContain('O111 is owner-reported Pass after the post-fix retest (2026-12-03)');
    expect(status).toContain('O110 was kept `Not run` pending revision P20-A-R4-R1 (`#743`) and post-fix owner retest, and is now owner-reported `Pass` (2026-12-04, CR-222, `#765`)');
    expect(status).toContain('O110/O114 are now owner-reported `Pass` after the post-fix retest (2026-12-04, CR-222, `#765`)');
    expect(openItems).toContain('Final synchronized-tree Gates 1–6 passed in order:');
    expect(openItems).toContain('CR-214 integration and device-result reconciliation (Complete in develop; #717 closed)');
    expect(openItems).toContain('CR-218 device-result and remote-history reconciliation (Complete in develop; #742 closed)');
    expect(openItems).toContain('P20-A-R4-R1 monthly linked manual-holding Budget attribution (Done in develop; #743 closed; O110/O114 Pass)');
  });

  it('records qa-and-release PR CI workflow under CR-204', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const ci = readFileSync(join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-204 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-204 |'))).toHaveLength(1);
    expect(ci).toContain('contents: read');
    expect(ci).toContain('npm test -- --coverage');
    expect(ci).toContain('npx tsc --noEmit');
    expect(ci).toContain('npx expo lint');
    expect(ci).toContain('npx expo-doctor');
  });

  it('records P44-A Spending Heat Map design specification under CR-205', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const decisions = readFileSync(join(process.cwd(), 'docs/memory/decisions.md'), 'utf8');

    const p44a = dashboard.split('\n').find((line) => line.startsWith('| P44-A |'));
    expect(p44a).toContain('| Done |');
    expect(p44a).toContain('DEC-P44-01');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-205 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-205 |'))).toHaveLength(1);
    expect(decisions).toContain('DEC-P44-01');
  });

  it('records P44-B pure Spending Heat Map domain selector under CR-206', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p44b = dashboard.split('\n').find((line) => line.startsWith('| P44-B |'));
    expect(p44b).toContain('| Done |');
    expect(p44b).toContain('CR-206');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-206 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-206 |'))).toHaveLength(1);
  });

  it('records P44-C Spending Heat Map screen and route under CR-207', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    const p44c = dashboard.split('\n').find((line) => line.startsWith('| P44-C |'));
    expect(p44c).toMatch(/\| Done; Revised by P44-C-R1, P44-C-R2, and P44-C-R3 \|/);
    expect(p44c).toContain('CR-207');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-207 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-207 |'))).toHaveLength(1);
  });

  it('records P44-D Spending Heat Map demo data, layout/a11y checks, and O104 under CR-208', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p44d = dashboard.split('\n').find((line) => line.startsWith('| P44-D |'));
    expect(p44d).toContain('| Done |');
    expect(p44d).toContain('CR-208');
    expect(dashboard).toMatch(/P44\s+██████████ 100% \(7\/7\)/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-208 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-208 |'))).toHaveLength(1);
    expect(checklist).toContain('| O104 |');
  });

  it('records P44-C-R1 as superseded by the final P44-C-R2 Heat Map behavior', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    const p44c = dashboard.split('\n').find((line) => line.startsWith('| P44-C |'));
    expect(p44c).toContain('Revised by P44-C-R1');
    const p44cr1 = dashboard.split('\n').find((line) => line.startsWith('| P44-C-R1 |'));
    expect(p44cr1).toContain('| Done; Revised by P44-C-R2 |');
    expect(p44cr1).toContain('CR-209');
    expect(p44cr1).toContain('replaced visible Today text with an accessible calendar icon');
    expect(dashboard).toMatch(/P44\s+██████████ 100% \(7\/7\)/);
    const prompt = promptLog.split('\n').find((line) => line.startsWith('| CR-209 |'));
    const change = register.split('\n').find((line) => line.startsWith('| CR-209 |'));
    expect(prompt).toContain('later revised by P44-C-R2');
    expect(change).toContain('P44-C-R2 / #680 later superseded');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-209 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-209 |'))).toHaveLength(1);
    expect(checklist).toContain('| O105 |');
  });

  it('records CR-231 release closeout evidence and milestone safeguards', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');

    expect(dashboard).toContain('CR-231 (#825): done in `develop`');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-231 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-231 |'))).toHaveLength(1);
    expect(promptLog).toContain('87ed7d3');
    expect(status).toContain('Tag `v1.5.0` remains unchanged');
    expect(openItems).toContain('23 issues and 21 PRs in `Planned`');
    expect(rules.replace(/\s+/g, ' ')).toContain(
      'Tag ancestry alone is insufficient to establish release scope',
    );
    expect(agents).toContain('Do not mark closeout complete until both branches agree.');
    expect(entityHistoryMap).toContain('| `87ed7d3` | CR-231 | develop |');
  });

  it('records P20-V-R1 integration PRs #758 and #759 across the ledger and history map', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P20-V-R1 |'));
    const integration = register.split('\n').find((line) => line.startsWith('| CR-220 | Budget intervals'));

    expect(revision).toContain('#756–#759 merged');
    expect(revision).toContain('d0350d7');
    expect(integration).toContain('#756–#759 merged');
    expect(historyMap).toContain('| `84fc734` | P20-V-R1 / CR-220 |');
    expect(historyMap).toContain('| `d0350d7` | P20-V-R1 / CR-220 |');
  });

  it('records completed app-size optimization and repeatable profiling guidance', () => {
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';
    const cleanupRow = entities.split('\n').find((line) => line.startsWith('| CR-221 |'));
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const cleanupRequest = register.split('\n').find((line) => line.startsWith('| CR-221 |'));
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const cleanupBranch = branchIndex.split('\n').find((line) => line.startsWith('| `cleanup` |'));
    const documentationBranch = branchIndex.split('\n').find((line) => line.startsWith('| `documentation` |'));
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');

    expect(cleanupRow).toBeDefined();
    expect(cleanupRow).toContain('| Done |');
    expect(cleanupRow).toContain('See CR register');
    expect(cleanupRequest).toContain('#760 closed');
    expect(cleanupRequest).toContain('export -30.17%');
    expect(cleanupRequest).toContain('local G1–G6=0');
    expect(cleanupRequest).toContain('#762 develop `1b38a2a`');
    expect(cleanupRequest).toContain('CI 47159362063 Gates 1–4/GitGuardian pass');
    expect(cleanupBranch).toContain('task/cleanup-app-size-runtime-audit');
    expect(cleanupBranch).toContain('#761');
    expect(cleanupBranch).toContain('#762 merged to `develop` at `1b38a2a`');
    expect(documentationBranch).toContain('PR #778 restored the branch at `9719fc5`');
    expect(documentationBranch).toContain('PR #779 promoted O117 evidence to develop');
    expect(historyMap).toContain(
      '| `1b38a2a` | CR-221 | develop | No | chore(cleanup): integrate app-size optimization and audit records |',
    );
    expect(rules.toLowerCase()).toContain('app-size optimization');
    expect(rules).toContain('APK or installed app size');
    expect(openItems).toContain('reported artifact has not');
    expect(openItems).toContain('15,741,806');
    expect(openItems).toContain('10,992,395');
    expect(openItems).toContain('106,032,738');
    expect(status).toContain('PR #762 merged to `develop` at\n  `1b38a2a');
    expect(status).toContain('Montserrat');
    expect(changelog).toContain('Montserrat');
  });

  it('records the owner-reported physical-device Pass for O117', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const phaseRows = dashboard.split('\n');
    const taskRow = phaseRows.find((line) => line.startsWith('| P20-AC |'));
    const decisions = readFileSync(join(process.cwd(), 'docs/memory/decisions.md'), 'utf8');
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');

    expect(taskRow).toContain('| Done |');
    expect(taskRow).toContain('P20-AC');
    expect(ledger).toContain('CR-223');
    expect(ledger).toContain('CR-224');
    expect(ledger).toContain('Issue #768');
    expect(ledger).toContain('Issue #774');
    expect(ledger).toContain('PR #775 merged into `documentation` at `10f47fda9a4baefb761f87700e2d55f2534e5d39`');
    expect(ledger).toContain('PR #779 merged to `develop` at `be8d9a8377c5889c9aa22dc43249a6e10196b76a`');
    expect(ledger).toContain('PR #771 merged to develop at `65d44caad5f3acd22c8b674cc1adf896cc3f8d59`');
    expect(ledger).toContain('Placement: rule 4; searched dashboard, register, phase history, roadmap, memory');
    expect(ledger).toContain('O117');
    expect(ledger).toContain('DEC-P20-AC-CARRY-FORWARD-V26');
    expect(status).toContain('Schema version: v28');
    expect(status).toContain('Issue #768 is closed');
    expect(status).toContain('Issue #774 is closed');
    expect(status).toContain('O117 is owner-reported `Pass`');
    expect(openItems).toContain('O117 is owner-reported `Pass`');
    expect(openItems).toContain('issue #774 is closed');
    expect(historyMap).toContain('| `20a55e1` | CR-224 | develop | Yes (documentation) | Merge pull request #777');
    expect(historyMap).toContain('| `8e09721` | CR-224 | documentation | Yes (documentation) | Merge pull request #776');
    expect(historyMap).toContain('| `10f47fd` | CR-224 | documentation | Yes (documentation) | Merge pull request #775');
    expect(decisions).toContain('DEC-P20-AC-CARRY-FORWARD-V26');
    expect(openItems).not.toContain('O117 remains');
    expect(checklist).toContain('| Date | 2026-12-05 |');
    expect(checklist).toContain('O117 | Verify opt-in Budget carry-forward');
    expect(checklist).toMatch(/\| O117 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(checklist).toContain('sahilsheikh-dev');
    expect(changelog).toContain('P20-AC');
  });

  it('tracks the published v1.5.0 release and owner-reported device results', () => {
    const releaseNote = readFileSync(
      join(process.cwd(), 'docs/releases/published/v1.5.0.md'),
      'utf8',
    );
    const checklist = readFileSync(
      join(process.cwd(), 'docs/releases/device-test-checklist.md'),
      'utf8',
    );
    const releaseHistory = readFileSync(
      join(process.cwd(), 'docs/releases/release-history.md'),
      'utf8',
    );
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const downloadBlock = releaseNote.split('## Download')[1]?.split("## What's new")[0] ?? '';
    const screenshotLinks = [...releaseNote.matchAll(
      /<td><a href="([^"]+)"><img src="([^"]+)"/g,
    )];

    expect(releaseNote).toContain('# WealthWise v1.5.0');
    expect(releaseNote).toContain('**Release date:** 2026-12-05');
    expect(screenshotLinks).toHaveLength(12);
    expect(releaseNote).not.toContain('Contributors');
    expect(downloadBlock).toContain('Latest version: v1.5.0');
    expect(downloadBlock).toContain('/releases/latest/download/WealthWise-android-latest-v1.5.0.apk');
    expect(checklist).toContain('## Next release device checks');
    expect(checklist).toContain('## v1.5.0 device checks');
    expect(checklist).toContain('| App version | 1.5.0 |');
    expect(checklist).toMatch(/\| O118 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(checklist).toMatch(/\| O119 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(checklist).toMatch(/\| O120 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(releaseHistory).toContain('| v1.5.0 | 2026-12-05 | Minor |');
    expect(releaseHistory).toContain('632b80f7-347b-4562-bbde-753c7e224f4b');
    expect(status).toContain('v1.5.0 is published');
    expect(status).toContain('849ab7693d150576c4fed5d7804645d179115700');
    expect(openItems).not.toContain('CR-225 / #780');
    expect(status).toContain('v1.5.0 is published; closeout complete');
    expect(releaseHistory).toContain('Published; artifact verified against EAS (104,127,025 bytes)');
    expect(status).toMatch(/O118–O120 are owner-reported\s+Pass/);
    expect(openItems).toContain('CR-225');
  });

  it('records P20-V-R2 Budget recurrence alignment and O119', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';
    const originalRow = dashboard.split('\n').find((line) => line.startsWith('| P20-V |'));
    const revisionRow = dashboard.split('\n').find((line) => line.startsWith('| P20-V-R2 |'));
    const changeRequest = register.split('\n').find((line) => line.startsWith('| CR-227 |'));
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const project = readFileSync(join(process.cwd(), 'docs/memory/project.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');

    expect(originalRow).toContain('Revised by P20-V-R1 and P20-V-R2');
    expect(revisionRow).toContain('#788');
    expect(revisionRow).toContain('Schema v27');
    expect(revisionRow).toContain('O119 owner-reported Pass under CR-225');
    expect(revisionRow).toContain('Placement: rule 2;');
    expect(changeRequest).toContain('P20-V-R2');
    expect(changeRequest).toContain('#788');
    expect(promptLog).toContain('| CR-227 | P20 | P20-V-R2 |');
    expect(branchIndex).toContain('task/P20-V-R2-budget-form-options');
    expect(checklist).toMatch(/\| O119 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(project).toContain('Schema version: v28');
    expect(project).toContain('P20-AC, and v28 by P20-V-R2');
    expect(status).toContain('P20-V-R2');
    expect(status.replace(/\s+/g, ' ')).toContain('O118, O119, and O120 are owner-reported `Pass`');
    expect(openItems).toContain('O119 owner-reported `Pass`');
    expect(changelog).toContain('P20-V-R2');
    expect(entities).toContain('PR #781 merged to `qa-and-release` at `b928696c74d9ff90eb32c10d3ba9707277c9055f`');
  });

  it('records the undated one-time Budget income revision and owner-reported device result', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const original = dashboard.split('\n').find((line) => line.startsWith('| P20-A |'));
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P20-A-R5 |'));
    const checklist = readFileSync(
      join(process.cwd(), 'docs/releases/device-test-checklist.md'),
      'utf8',
    );
    const changelog = readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');

    expect(original).toContain('Revised by P20-A-R5');
    expect(revision).toContain('| complete |');
    expect(revision).toContain('#782 closed');
    expect(revision).toContain('Placement: rule 2;');
    expect(ledger).toContain('| CR-226 |');
    expect(ledger).toContain('Issue #782');
    expect(ledger).toContain('PR #784');
    expect(ledger).toContain('PR #785');
    expect(ledger).toContain('| P20 | `phase/20-budget` | `phase-20-complete`');
    expect(checklist).toContain('| O118 | Verify undated one-time Budget income');
    expect(checklist).toMatch(/\| O118 \|[^\n]*\| Pass \|[^\n]*2026-12-05/);
    expect(checklist).toContain('| Date | 2027-01-02 |');
    expect(status).toContain('P20-A-R5 / #782');
    expect(status).toContain('complete in develop');
    expect(status).toContain('O118 is owner-reported');
    expect(openItems).not.toContain('CR-225 / #780');
    expect(status.replace(/\s+/g, ' ')).toContain('O118, O119, and O120 are owner-reported `Pass`');
    expect(status.replace(/\s+/g, ' ')).toContain('O118 is owner-reported `Pass`');
    expect(openItems).toContain('P20-A-R5');
    expect(openItems).toContain('Complete in develop');
    expect(openItems).toContain('O118 owner-reported `Pass`');
    expect(changelog).toContain('P20-A-R5');
    expect(historyMap).toContain('Merge pull request #784');
    expect(historyMap).toContain('25837c7');
    expect(historyMap).toContain('Merge pull request #785');
    expect(historyMap).toContain('09b6b85');
  });

  it('records CR-225 closeout and main-to-develop synchronization', () => {
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const releaseRow = register.split('\n').find((line) => line.startsWith('| CR-225 |'));
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');

    expect(releaseRow).toContain('| Complete;');
    expect(releaseRow).toContain('#809 unmerged; #780 closed');
    expect(status).toContain('PR #809 was closed unmerged');
    expect(status).toContain('v1.5.0 is published; closeout complete');
    expect(status.replace(/\s+/g, ' ')).toContain(
      'bridge PR #810 synchronized its history into `develop` at `c87d3fad9b5850da7f596e8a94bb36259320a654`',
    );
    expect(openItems).not.toContain('CR-225 / #780');
    expect(historyMap).toContain('| `fd67d12` | CR-225 | qa-and-release | Yes (documentation) | Merge pull request #807');
    expect(historyMap).toContain('| `3ac36d9` | CR-225 | develop | Yes (documentation) | Merge pull request #808');
    expect(historyMap).toContain('| `f2c5ae8` | CR-225 | develop | No | chore(release): synchronize v1.5.0 main history to develop');
    expect(historyMap).toContain('| `c87d3fa` | CR-225 | develop | No | Merge pull request #810');
    expect(historyMap).toContain('| `a31f537` | CR-225 | qa-and-release | Yes (documentation) | Merge pull request #811');
    expect(historyMap).toContain('| `320a6d7` | CR-225 | develop | Yes (documentation) | Merge pull request #812');
  });

  it('records CR-234 Planned PR milestone audit evidence and unresolved mappings', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const entities = ledger.split('## 13. Independent entities')[1] ?? '';
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const promptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-234 |'));
    const registerRow = register.split('\n').find((line) => line.startsWith('| CR-234 |'));
    const entityRow = entities.split('\n').find((line) => line.startsWith('| CR-234 |'));
    const revisionPromptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-234-R1 |'));
    const revisionRegisterRow = register.split('\n').find((line) => line.startsWith('| CR-234-R1 |'));
    const revisionEntityRow = entities.split('\n').find((line) => line.startsWith('| CR-234-R1 |'));
    const consolidatedPromptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-234-R2 |'));
    const consolidatedRegisterRow = register.split('\n').find((line) => line.startsWith('| CR-234-R2 |'));
    const consolidatedEntityRow = entities.split('\n').find((line) => line.startsWith('| CR-234-R2 |'));
    const issueAuditPromptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-235 |'));
    const issueAuditRegisterRow = register.split('\n').find((line) => line.startsWith('| CR-235 |'));
    const issueAuditEntityRow = entities.split('\n').find((line) => line.startsWith('| CR-235 |'));
    const dateCorrectionPromptRow = promptLog.split('\n').find((line) => line.startsWith('| CR-236 |'));
    const dateCorrectionRegisterRow = register.split('\n').find((line) => line.startsWith('| CR-236 |'));
    const dateCorrectionEntityRow = entities.split('\n').find((line) => line.startsWith('| CR-236 |'));
    const normalizedEntities = entities.replace(/\s+/g, ' ');

    expect(dashboard).toContain('CR-234 (#838)');
    expect(dashboard).toContain('CR-234-R1 (#843)');
    expect(promptRow).toContain('task/docs-cr234-planned-pr-milestone-audit');
    expect(promptRow).toContain('Revised by CR-234-R1');
    expect(registerRow).toContain('60/504 audit PRs moved');
    expect(registerRow).toContain('Revised by CR-234-R1');
    expect(revisionPromptRow).toContain('#47 -> `v1.1.1`');
    expect(revisionPromptRow).toContain('#532 -> `v1.4.0`');
    expect(revisionRegisterRow).toContain('508 PRs');
    expect(revisionRegisterRow).toContain('128 other PRs remain `Planned`');
    expect(revisionRegisterRow).toContain('G1–G6 exit 0');
    expect(revisionEntityRow).toContain('Issue #843');
    expect(revisionEntityRow).toContain('report `/tmp/wealthwise/reports/cr234-r1-itemized-classification-2026-12-06.md`');
    expect(consolidatedPromptRow).toContain('#846');
    expect(consolidatedPromptRow).toContain('109 PRs moved');
    expect(consolidatedRegisterRow).toContain('510-PR live inventory');
    expect(consolidatedRegisterRow).toContain('21 remain `Planned`');
    expect(consolidatedEntityRow).toContain('Issue #846');
    expect(consolidatedEntityRow).toContain('cr234-r2-consolidated-mapping.md');
    expect(issueAuditPromptRow).toContain('#849');
    expect(issueAuditPromptRow).toContain('9 issues moved');
    expect(issueAuditRegisterRow).toContain('334-issue live inventory');
    expect(issueAuditRegisterRow).toContain('22 remain `Planned`');
    expect(issueAuditEntityRow).toContain('Issue #849');
    expect(issueAuditEntityRow).toContain('cr235-consolidated-mapping.md');
    expect(dateCorrectionPromptRow).toContain('#852');
    expect(dateCorrectionPromptRow).toContain('#230');
    expect(dateCorrectionPromptRow).toContain('#231');
    expect(dateCorrectionRegisterRow).toContain('514 PRs');
    expect(dateCorrectionRegisterRow).toContain('336 issues');
    expect(dateCorrectionEntityRow).toContain('Issue #852');
    expect(registerRow).toContain('126 remain `Planned`');
    expect(registerRow).toContain('506 PRs, `Planned` 128, unassigned 0');
    expect(registerRow).toContain('137-item reassessment');
    expect(normalizedEntities).toContain('CR-234 is revised by CR-234-R1');
    expect(normalizedEntities).toContain('#47 -> `v1.1.1` and #532 -> `v1.4.0`');
    expect(normalizedEntities).toContain('508 PRs, `Planned` 128, no milestone 0');
    expect(entities).toContain('| `v1.1.0` | #21–#30 |');
    expect(entities).toContain('| `v1.5.0` | #699, #701 |');
    expect(entities).toContain('These 137 PRs remain `Planned`');
    expect(normalizedEntities).toContain('changed only milestones for #64–#66 -> `v1.1.1`');
    expect(normalizedEntities).toContain('#221–#223 -> `v1.4.0`, and #695 -> `v1.5.0`');
    expect(normalizedEntities).toContain('126 remain `Planned`, 0 have no milestone');
    expect(normalizedEntities).toContain('Final ordered gates G1–G6 exited 0');
    expect(normalizedEntities).toContain('G4 `npx expo-doctor`: 0 (20/20)');
    expect(normalizedEntities).toContain('G5 Android export: 0. G6 iOS export: 0');
    expect(historyMap).toContain(
      '| `3fec9be` | CR-233 / PR #837 | develop | Yes (documentation) | Merge pull request #837 from sahilsheikh-dev/documentation',
    );
    expect(historyMap).toContain(
      '| `f607c11` | CR-234 / PR #839 | documentation | Yes (documentation) | Merge pull request #839 from sahilsheikh-dev/task/docs-cr234-planned-pr-milestone-audit',
    );
    expect(historyMap).toContain(
      '| `f34fb74` | CR-234 / PR #840 | develop | Yes (documentation) | Merge pull request #840 from sahilsheikh-dev/documentation',
    );
    expect(historyMap).toContain(
      '| `47e91da` | CR-234 / PR #841 | documentation | Yes (documentation) | docs(cr-234): record verified audit integration closeout',
    );
    expect(historyMap).toContain(
      '| `2a788b7` | CR-234 / PR #841 | documentation | Yes (documentation) | Merge pull request #841 from sahilsheikh-dev/task/docs-cr234-planned-pr-milestone-audit',
    );
    expect(historyMap).toContain(
      '| `3ac9801` | CR-234 / PR #842 | develop | Yes (documentation) | Merge pull request #842 from sahilsheikh-dev/documentation',
    );
    expect(status).toContain('2026-12-06T12:13:20+05:30');
    expect(status).toContain('2026-12-06T12:54:06+05:30');
    expect(openItems).toContain('2026-12-06T12:13:20+05:30');
    expect(openItems).toContain('2026-12-06T12:54:06+05:30');
    expect(branchIndex).toContain('task/docs-cr234-planned-pr-milestone-audit');
    expect(branchIndex).toContain('task/docs-cr234-r1-planned-pr-milestone-audit');
    expect(entityRow).toContain('60/504 audit PRs moved');
    expect(status).toContain('`Planned` 128');
    expect(openItems).toContain('## CR-234 Planned PR milestone audit');
    expect(openItems).toContain('## CR-234-R1 Planned PR milestone reassessment');
    expect(openItems.replace(/\s+/g, ' ')).toContain('137 first-pass `Planned` PRs were reassessed individually');
    expect(openItems.replace(/\s+/g, ' ')).toContain('`Planned` 128');
  });

  it('records CR-237 milestone finalization and verified temporary-artifact handling', () => {
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const readme = readFileSync(join(process.cwd(), 'docs/memory/README.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const sessionLog = ledger.split('## 11. Session and release log')[1]?.split('## 12. Phase branch index')[0] ?? '';

    expect(agents).toContain('`Planned` is exclusively the backlog for');
    expect(agents).toContain('gh issue edit <issue> --milestone "$version"');
    expect(agents).toContain('gh pr edit <PR> --milestone "$version"');
    expect(agents).toContain('work added afterward stays in `Planned`');
    expect(rules).toContain('snapshot of the complete live `Planned` issue and PR sets');
    expect(readme).toContain('inspect both `/tmp` and `/tmp/wealthwise/`');
    expect(readme).toContain('manifest under `/tmp/wealthwise/reports/`');
    expect(status).toContain('CR-237 (`#855`');
    expect(status).toContain('39 inactive WealthWise files moved (4,787,124 bytes)');
    expect(openItems).toContain('`p45-dependency-stat.txt` remains untouched');
    expect(openItems).toContain('the owner moved it to `v1.1.1`');
    expect(sessionLog).toContain('#847 task `81036a5` -> documentation `fdbab02`');
    expect(sessionLog).toContain('#853 task `247bc7c` -> documentation `4886fee`');
    expect(sessionLog).toContain('tmp-artifact-move-manifest-2026-12-06.tsv');
  });

  it('records owner-reported Pass for P35-C-R12 device verification', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const sessionLog = ledger.split('## 11. Session and release log')[1]?.split('## 12. Phase branch index')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R12 |'));
    const deviceCheck = checklist.split('\n').find((line) => line.startsWith('| O121 |'));

    expect(revision).toContain('| #860 | Done; Revised by P35-C-R13 |');
    expect(revision).toMatch(/Placement:\s+rule 2/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-238 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-238 |'))).toHaveLength(1);
    expect(roadmap).toContain('P35-C-R12 — Done (`#860` closed)');
    expect(branchIndex).toContain('| P35 | `phase/35-transaction-auto-detect` | — | — | 23 |');
    expect(deviceCheck).toContain('| Pass | Owner-reported by user, 2026-12-08. |');
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');


    expect(dashboard).toContain('P35         ██████████ 100% (23/23)');
    expect(status).toContain('CR-238 / P35-C-R12 (`#860`, 2026-12-06)');
    expect(status).toContain('Complete in develop');
    expect(status).toMatch(/PR #861 merged into\s+`phase\/35-transaction-auto-detect`/);
    expect(status).toContain('d3e574aac02c4a16b4efb3f1a8bb9048c56159c9');
    expect(openItems).toContain('O121: owner-reported Pass on 2026-12-08');
    expect(openItems).toContain('Issue #860 is closed with');
    expect(sessionLog).toContain('Phase-promotion validation (2026-12-06), in required order');
    expect(sessionLog).toContain('d3e574aac02c4a16b4efb3f1a8bb9048c56159c9');
    expect(sessionLog).toContain('npx expo export --platform ios');
  });

  it('records CR-239 temporary-artifact cleanup and protected owner work', () => {
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8').replace(/\s+/g, ' ');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(agents).toContain('After its task is complete, remove generated app exports, APKs, bundles, coverage output, temporary patches, and other files that are no longer useful.');
    expect(agents).toContain('If a full-codebase backup is genuinely necessary, stop and ask the owner first with a specific justification.');
    expect(dashboard).toContain('CR-239 (`#865`) is complete in `develop`');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-239 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-239 |'))).toHaveLength(1);
    expect(status).toContain('CR-239 (`#865`, 2026-12-07)');
    expect(openItems).toContain('cr224-gates.patch');
    expect(openItems).toContain('owner/provenance is uncertain');
    expect(openItems).toContain('O121–O123 are owner-reported Pass (2026-12-08)');
  });

  it('records P35-C-R13 Settings layout spacing and O122', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');

    expect(dashboard).toContain('P35-C-R13');
    const r13 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R13 |'));
    expect(r13).toContain('| Done; Revised by P35-C-R14 and P35-C-R15 |');
    expect(r13).toContain('#873');
    expect(dashboard).toContain('#871');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-240 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-240 |'))).toHaveLength(1);
    expect(status).toContain('P35-C-R13');
    expect(openItems).toContain('O122');
  });

  it('records P35-C-R14 inline toggle alignment and O123', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const r14 = dashboard.split('\n').find((line) => line.startsWith('| P35-C-R14 |'));

    expect(dashboard).toContain('P35-C-R14');
    expect(dashboard).toContain('#876');
    expect(r14).toContain('| Done; Revised by P35-C-R15 |');
    expect(r14).toContain('#878');
    expect(status).toContain('83e2b62e568c9e347ed15e1728e82e980836eab3');
    expect(ledger).toContain('a805c7041e5844bfbf9401268e3702bb2ed6d04c');
    expect(openItems).toContain('issue #876 is closed');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-241 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-241 |'))).toHaveLength(1);
    expect(status).toContain('P35-C-R14');
    expect(openItems).toContain('O123: owner-reported Pass on 2026-12-08');
    expect(checklist).toContain('| O123 |');
    expect(checklist).toContain('| O122 |');
    expect(checklist).toContain('| Pass | Owner-reported by user, 2026-12-08. |');
  });

  it('records P29-U-R3 backup validation and pending O124', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const original = dashboard.split('\n').find((line) => line.startsWith('| P29-U |'));
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R3 |'));

    expect(original).toContain('Done; Revised by P29-U-R1, P29-U-R2, P29-U-R3, P29-U-R4, and P29-U-R5');
    expect(revision).toContain('| Done |');
    expect(revision).toContain('`unitCount`');
    expect(revision).toContain('#883');
    expect(revision).toContain('#885');
    expect(revision).toContain('20be35f975a78c51b4d2558f9b72731d964be7ac');
    expect(revision).toContain('#886');
    expect(revision).toContain('bc1ce67f9e8816d70b0adf8c44226bac39f736ec');
    expect(revision).toMatch(/Placement: rule 2; searched .+; related .+; reason: .+/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R3 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-242 |'))).toHaveLength(1);
    expect(status).toContain('P29-U-R3 / CR-242 (`#883`, 2026-12-08)');
    expect(openItems).toContain('## O124 Android backup export device check (Not run)');
    expect(checklist).toContain('| O124 |');
    expect(checklist).toMatch(/^\| O124 \|.*\| Pass \| P29-U-R3 \/ CR-242; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
  });

  it('records P29-U-R4 asset summary and O133 device verification', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const historyMap = readFileSync(join(process.cwd(), 'docs/history/entity-history-map.md'), 'utf8');
    const revision = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R4 |'));
    const p20Revision = dashboard.split('\n').find((line) => line.startsWith('| P20-T-R4 |'));

    expect(dashboard.split('\n').find((line) => line.startsWith('| P29-U |')))
      .toContain('Revised by P29-U-R1, P29-U-R2, P29-U-R3, P29-U-R4, and P29-U-R5');
    expect(revision).toContain('| Done; Revised by P29-U-R5 |');
    expect(revision).toContain('Total XIRR');
    expect(revision).toContain('#926');
    expect(revision).toContain('O133 Not run');
    expect(revision).toMatch(/Placement: rule 2; searched .+; related .+; reason: .+/);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R4 |'))).toHaveLength(1);
    expect(register).toContain('| CR-246 |');
    expect(status).toContain('P29-U-R4 / CR-246 (`#926`)');
    expect(openItems).toContain('## O133 Android asset-summary and portfolio-total check (Not run)');
    expect(openItems).toContain('## P29-U-R4 / CR-246 asset dates and portfolio totals (`#926`; in progress)');
    expect(checklist).toMatch(/^\| O133 \|.*\| Pass \| P29-U-R4 \/ #926; owner-reported Pass on realme Narzo 60 Pro 5g \(Android 15 Vanilla Ice Cream, sahilsheikh-dev, 2026-12-12\)\. \|$/m);
    expect(p20Revision).toContain('| Done; Revised by P20-T-R5 |');
    expect(p20Revision).toContain('#934 -> develop');
    expect(p20Revision).toContain('#929 closed/status:done');
    expect(historyMap).toContain('| `0def166` | P20-T-R4 / PR #934 | develop |');
    expect(historyMap).toContain('| `a46909b` | P20-T-R4 / PR #935 | P20 |');
    expect(historyMap).toContain('| `24d5e7c` | P20-T-R4 / PR #933 | P20 |');
  });

  it('records P35-D user-initiated payment confirmation sharing as Done under CR-262', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const branchIndex = ledger.split('## 12. Phase branch index')[1]?.split('## 13. Independent entities')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p35d = dashboard.split('\n').find((line) => line.startsWith('| P35-D |'));
    expect(p35d).toContain('| #1121 | Done; Revised by P35-D-R1 |');
    expect(p35d).toContain('CR-262');
    expect(p35d).toContain('O177');
    expect(p35d).toMatch(/Placement:\s+rule 3;/);
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');
    expect(dashboard).toContain('P35         ██████████ 100% (23/23)');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| P35-D |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-262 |'))).toHaveLength(1);
    expect(roadmap).toContain('P35-D — Done (`CR-262`, `#1121`, 2026-12-19)');
    expect(branchIndex).toContain('| P35 | `phase/35-transaction-auto-detect` | — | — | 23 |');
    expect(checklist).toMatch(/^\| O177 \|.*\| Pass \|/m);
    expect(status).toContain('P35-D (`#1121`) / CR-262');
    expect(openItems).toContain('## O177 Android user-initiated payment confirmation sharing check (Pass — 2027-01-02)');
    expect(openItems).toContain('## P35-D (`#1121`) — User-initiated UPI/card payment confirmation sharing (Done — 2026-12-19)');
  });

  it('records P34-B and P34-C Quick Capture implementation and O173-O174 under CR-263 and CR-264', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const roadmap = ledger.split('## 9. Upcoming roadmap')[1]?.split('## 10. Verification matrix')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p34b = dashboard.split('\n').find((line) => line.startsWith('| P34-B |'));
    const p34c = dashboard.split('\n').find((line) => line.startsWith('| P34-C |'));
    expect(p34b).toContain('| #438 | Done; Revised by P34-B-R1 |');
    expect(p34b).toContain('O173');
    expect(p34c).toContain('| #439 | Done |');
    expect(p34c).toContain('O174');
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');
    expect(dashboard).toContain('P34         ██████████ 100% (9/9)');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| P34-B |'))).toHaveLength(1);
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P34-C |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-263 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-264 |'))).toHaveLength(1);
    expect(roadmap).toContain('P34-B — Done (`CR-263`, `#438`, 2026-12-19)');
    expect(roadmap).toContain('P34-C — Done (`CR-264`, `#439`, 2026-12-19)');
    expect(checklist).toMatch(/^\| O173 \|.*\| Pass \|/m);
    expect(checklist).toMatch(/^\| O174 \|.*\| Pass \|/m);
    expect(status).toContain('P34-B (`#438`) / CR-263 & P34-C (`#439`) / CR-264');
    expect(openItems).toContain('## O173–O174 Android Quick Capture shortcuts, Quick Settings tile, notification & shake checks (Not run)');
  });

  it('records CR-265 active memory open-issue reconciliation', () => {
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-265 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-265 |'))).toHaveLength(1);
    expect(status).toContain('`10` `status:planned` issues (`#434`–`#436`, `#443`–`#449`) remain open');
    expect(openItems).toContain('`10` `status:planned` issues (`#434`–`#436`, `#443`–`#449`) remain open');
  });

  it('records P29-U-R6 omitted Latest actual value and O175 under CR-266', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p29ur6 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R6 |'));
    expect(p29ur6).toContain('| #1130 | Done; Revised by P29-U-R7 |');
    expect(p29ur6).toContain('O175');
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');

    expect(dashboard).toContain('P29         ██████████ 100% (64/64)');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R6 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-266 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O175 \|.*\| Pass \|/m);
    expect(status).toContain('P29-U-R6 (`#1130`) / CR-266');
    expect(openItems).toContain('## O175 Android omitted Latest actual value check (Pass — 2027-01-02)');
  });

  it('records P29-AC recurring investment change scope and O176 under CR-267', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p29ac = dashboard.split('\n').find((line) => line.startsWith('| P29-AC |'));
    expect(p29ac).toContain('| #1132 | Done |');
    expect(p29ac).toContain('O176');
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');

    expect(dashboard).toContain('P29         ██████████ 100% (64/64)');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-AC |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-267 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O176 \|.*\| Pass \|/m);
    expect(status).toContain('P29-AC (`#1132`) / CR-267');
    expect(openItems).toContain('## O176 Android recurring investment mid-plan change scope check (Pass — 2027-01-02)');
  });

  it('records P29-U-R7 blank Latest actual value defaulting to 0 under CR-268', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');

    const p29ur7 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R7 |'));
    expect(p29ur7).toContain('| #1135 | Done; Revised by P29-U-R8 |');
    expect(dashboard).toContain('Overall progress ██████████ 97% (339/350)');

    expect(dashboard).toContain('P29         ██████████ 100% (64/64)');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R7 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-268 |'))).toHaveLength(1);
    expect(status).toContain('P29-U-R7 (`#1135`) / CR-268');
  });

  it('records P29-O1-R7 asset maturity/completion in Budget and Transactions under CR-292', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p29o1r6 = dashboard.split('\n').find((line) => line.startsWith('| P29-O1-R6 |'));
    expect(p29o1r6).toContain('Done; Revised by P29-O1-R7');
    const p29o1r7 = dashboard.split('\n').find((line) => line.startsWith('| P29-O1-R7 |'));
    expect(p29o1r7).toContain('| P29-O1-R6 | Done |');
    expect(p29o1r7).toContain('#1211');
    expect(p29o1r7).toContain('O201');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-O1-R7 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-292 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O201 \|.*\| Pass \|/m);
    expect(status).toContain('P29-O1-R7 (`#1211`) / CR-292');
    expect(openItems).toContain('## O201 Android FD maturity & SIP completion in Budget and Transactions check (Pass — 2027-01-02)');
  });

  it('records P18-R19 broader blank/zero/null numeric input audit under CR-293', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p18r18 = dashboard.split('\n').find((line) => line.startsWith('| P18-R18 |'));
    expect(p18r18).toContain('Done; Revised by P18-R19');
    const p18r19 = dashboard.split('\n').find((line) => line.startsWith('| P18-R19 |'));
    expect(p18r19).toContain('| P18-R18 | Done; Revised by P18-R20 |');
    expect(p18r19).toContain('#1214');
    expect(p18r19).toContain('O202');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P18-R19 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-293 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O202 \|.*\| Pass \|/m);
    expect(status).toContain('P18-R19 (`#1214`) / CR-293');
    expect(openItems).toContain('## O202 Android blank / zero / null numeric form input behavior check (Pass — 2027-01-02)');
  });

  it('records P21-G-R3 Emergency Fund expense-cover period wording and O203 under CR-294', () => {
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');

    const p21gr2 = dashboard.split('\n').find((line) => line.startsWith('| P21-G-R2 |'));
    expect(p21gr2).toContain('Done; Revised by P21-G-R3');
    const p21gr3 = dashboard.split('\n').find((line) => line.startsWith('| P21-G-R3 |'));
    expect(p21gr3).toContain('| P21-G-R2 | Done |');
    expect(p21gr3).toContain('#1217');
    expect(p21gr3).toContain('O203');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P21-G-R3 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-294 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O203 \|.*\| Pass \|/m);
    expect(status).toContain('P21-G-R3 (`#1217`) / CR-294');
    expect(openItems).toContain('## O203 Android Emergency Fund expense-cover period wording & amount check (Pass — 2027-01-02)');
  });

  it('enforces closeout roll-up verification rule and prevents stale intermediate-only CR summaries (CR-297)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const agents = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf8');
    const rules = readFileSync(join(process.cwd(), 'docs/memory/rules.md'), 'utf8');
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    expect(agents).toContain('Closeout roll-up verification');
    expect(rules).toContain('Closeout roll-up verification');

    const cr295 = register.split('\n').find((line) => line.startsWith('| CR-295 |'));
    expect(cr295).toContain('PR `#1225` merged to `develop` at `3d6fe4cb`');
    expect(cr295).toContain('PR `#1226` merged to `phase/34-quick-capture` at `1279c272`');
    expect(cr295).toContain('PR `#1227` merged to `develop` at `8ab795a5`');

    const crRows = register.split('\n').filter((line) => /^\| CR-\d+ \|/.test(line));
    for (const row of crRows) {
      const idMatch = row.match(/^\| CR-(\d+) \|/);
      const crNumber = idMatch ? Number(idMatch[1]) : 0;
      if (crNumber >= 295 && /\bDone\b/.test(row) && /merged (?:to|into) `phase\//.test(row)) {
        expect(row).toMatch(/\b(?:develop|main)\b/);
      }
    }
  });

  it('records P29-U-R9 valuation method streamlining and O208 (#1233)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p29ur8 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R8 |'));
    expect(p29ur8).toContain('| #1208 | Done; Revised by P29-U-R9 |');
    const p29ur9 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R9 |'));
    expect(p29ur9).toContain('| #1233 | Done; Revised by P29-U-R10 |');
    expect(p29ur9).toContain('O208');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R9 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O208 \|.*\| Pass \|/m);
    expect(status).toContain('Schema version: v28');
    expect(status).toContain('P29-U-R9 (`#1233`)');
    expect(openItems).toContain('## O208 Android investment valuation methods & v28 migration check (Pass — 2027-01-02)');
  });

  it('records P18-R20 empty create-flow dropdown defaults and O209 (#1234)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p18r19 = dashboard.split('\n').find((line) => line.startsWith('| P18-R19 |'));
    expect(p18r19).toContain('| P18-R18 | Done; Revised by P18-R20 |');
    const p18r20 = dashboard.split('\n').find((line) => line.startsWith('| P18-R20 |'));
    expect(p18r20).toContain('| P18-R19 | Done |');
    expect(p18r20).toContain('O209');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P18-R20 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O209 \|.*\| Pass \|/m);
    expect(status).toContain('P18-R20 (`#1234`)');
    expect(openItems).toContain('## O209 Android create-flow empty dropdown defaults & edit-flow preservation check (Pass — 2027-01-02)');
  });

  it('records P30-B-R1 safeStorage pre-migration fix, sanitized recovery export, and O210 (#1243)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p30b = dashboard.split('\n').find((line) => line.startsWith('| P30-B |'));
    expect(p30b).toContain('Done; Revised by P30-B-R1');
    const p30br1 = dashboard.split('\n').find((line) => line.startsWith('| P30-B-R1 |'));
    expect(p30br1).toContain('| #1243 | Done |');
    expect(p30br1).toContain('O210');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P30-B-R1 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O210 \|.*\| Pass \|/m);
    expect(status).toContain('P30-B-R1 (`#1243`)');
    expect(openItems).toContain('## O210 Physical-device v28 pre-migration upgrade & sanitized recovery check (Pass — 2027-01-02)');
  });

  it('records P34-D-R1 shake-to-add Expense default simplification and O211 (#1244)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p34d = dashboard.split('\n').find((line) => line.startsWith('| P34-D |'));
    expect(p34d).toContain('Done; Revised by P34-D-R1');
    const p34dr1 = dashboard.split('\n').find((line) => line.startsWith('| P34-D-R1 |'));
    expect(p34dr1).toContain('| #1244 | Done |');
    expect(p34dr1).toContain('O211');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P34-D-R1 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O211 \|.*\| Pass \|/m);
    expect(status).toContain('P34-D-R1 (`#1244`)');
    expect(openItems).toContain('## O211 Android Shake to add transaction Expense default check (Pass — 2027-01-02)');
  });

  it('records P34-D-R2 shortcut popup update and O212 (#1245)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p34d = dashboard.split('\n').find((line) => line.startsWith('| P34-D |'));
    expect(p34d).toContain('Done; Revised by P34-D-R1 and P34-D-R2');
    const p34dr2 = dashboard.split('\n').find((line) => line.startsWith('| P34-D-R2 |'));
    expect(p34dr2).toContain('| #1245 | Done |');
    expect(p34dr2).toContain('O212');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P34-D-R2 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O212 \|.*\| Pass \|/m);
    expect(status).toContain('P34-D-R2 (`#1245`)');
    expect(openItems).toContain('## O212 Android External & lock-screen shortcuts popup check (Pass — 2027-01-02)');
  });

  it('records P29-U-R10 unified recurring investment Start date and O213 (#1251)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p29ur9 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R9 |'));
    expect(p29ur9).toContain('Done; Revised by P29-U-R10');
    const p29ur10 = dashboard.split('\n').find((line) => line.startsWith('| P29-U-R10 |'));
    expect(p29ur10).toContain('| #1251 | Done |');
    expect(p29ur10).toContain('O213');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P29-U-R10 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O213 \|.*\| Pass \|/m);
    expect(status).toContain('P29-U-R10 (`#1251`)');
    expect(openItems).toContain('## O213 Android unified recurring investment Start date check (Pass — 2027-01-02)');
  });

  it('records P35-D-R2 shared receipt image loading, O204 Fail, and O214 (#1252)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const dashboard = ledger.split('## 2. Status dashboard')[1]?.split('## 3. Standing rules')[0] ?? '';
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';

    const p35dr1 = dashboard.split('\n').find((line) => line.startsWith('| P35-D-R1 |'));
    expect(p35dr1).toContain('Done; Revised by P35-D-R2');
    const p35dr2 = dashboard.split('\n').find((line) => line.startsWith('| P35-D-R2 |'));
    expect(p35dr2).toContain('| #1252 | Done |');
    expect(p35dr2).toContain('O204');
    expect(p35dr2).toContain('O214');
    expect(promptLog.split('\n').filter((line) => line.startsWith('| P35-D-R2 |'))).toHaveLength(1);
    expect(checklist).toMatch(/^\| O204 \|.*\| Pass \|/m);
    expect(checklist).toMatch(/^\| O214 \|.*\| Pass \|/m);
    expect(status).toContain('P35-D-R2 (`#1252`)');
    expect(openItems).toContain('## O204 Android UPI share-sheet visibility & image/text sharing check (Pass — 2027-01-02)');
    expect(openItems).toContain('## O214 Android shared receipt image loading & safe fallback check (Pass — 2027-01-02)');
  });
  it('records CR-298 owner-reported physical-device Pass for O173-O214 (#1257)', () => {
    const ledger = readFileSync(join(process.cwd(), 'docs/PROGRESS.md'), 'utf8');
    const checklist = readFileSync(join(process.cwd(), 'docs/releases/device-test-checklist.md'), 'utf8');
    const status = readFileSync(join(process.cwd(), 'docs/memory/status.md'), 'utf8');
    const openItems = readFileSync(join(process.cwd(), 'docs/memory/open-items.md'), 'utf8');
    const promptLog = ledger.split('## 6. Prompt and session log')[1]?.split('## 7. Change-request register')[0] ?? '';
    const register = ledger.split('## 7. Change-request register')[1]?.split('## 8. Known issues and risks')[0] ?? '';

    expect(promptLog.split('\n').filter((line) => line.startsWith('| CR-298 |'))).toHaveLength(1);
    expect(register.split('\n').filter((line) => line.startsWith('| CR-298 |'))).toHaveLength(1);
    expect(checklist).toContain('| Date | 2027-01-02 |');
    expect(checklist).not.toMatch(/^\| O\d+ \|.*\| (?:Not run|Fail|Blocked) \|/m);
    expect(status).toContain('CR-298 (`#1257`)');
    expect(openItems).toContain('CR-298 (`#1257`, 2027-01-02)');
  });
});
