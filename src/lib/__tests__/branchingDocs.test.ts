import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), 'utf8');
}

describe('shared branching and contributor rules', () => {
  it('states that COMMON RULES apply to every prompt', () => {
    expect(read('AGENTS.md')).toMatch(/## COMMON RULES[\s\S]*apply to every prompt/i);
  });

  it('defines task-completion cleanup and full-codebase backup boundaries', () => {
    const agents = read('AGENTS.md').replace(/\s+/g, ' ');
    const rules = read('docs/memory/rules.md').replace(/\s+/g, ' ');
    const memoryIndex = read('docs/memory/README.md').replace(/\s+/g, ' ');

    expect(agents).toContain('Classify every candidate before cleanup.');
    expect(agents).toContain('After its task is complete, remove generated app exports, APKs, bundles, coverage output, temporary patches, and other files that are no longer useful.');
    expect(agents).toContain('Keep an artifact only while it is needed for an active task, release workflow, or required audit evidence; remove it when that need ends.');
    expect(agents).toContain('Do not copy or store the full codebase in `/tmp/wealthwise/` or elsewhere as a backup.');
    expect(agents).toContain('GitHub is the source for recovering committed code.');
    expect(agents).toContain('If a full-codebase backup is genuinely necessary, stop and ask the owner first with a specific justification.');
    expect(agents).toContain('Never discard uncommitted work; report it for review.');
    expect(agents).toContain('registered Git worktrees or their contents');
    expect(agents).toContain('Record cleanup actions and measured space reclaimed');
    expect(rules).toContain('Classify every candidate before cleanup.');
    expect(rules).toContain('required audit evidence');
    expect(memoryIndex).toContain('Classify every candidate before cleanup by purpose, task, active use, and required evidence.');
    expect(memoryIndex).not.toContain('Do not delete files.');
    expect(read('docs/memory/working-style.md')).toContain('measured space reclaimed');
  });

  it('tracks owner-run and remote-only actions from verifiable evidence', () => {
    for (const file of ['AGENTS.md', 'docs/memory/rules.md']) {
      expect(read(file)).toMatch(/R8[\s\S]*verifiable evidence/i);
      expect(read(file)).toContain('Owner actions pending');
    }
    expect(read('AGENTS.md')).toContain('0. Reconcile remote state');
    const memoryIndex = read('docs/memory/README.md');
    expect(memoryIndex).toContain('script -a /tmp/wealthwise/remote-snapshot/owner-terminal-$(date +%F).log');
    expect(memoryIndex).toContain('only copies the clipboard');
    expect(memoryIndex).toContain('scripts/export-remote-snapshot.sh');
    expect(memoryIndex).toContain('every manual merge');
    expect(read('AGENTS.md')).toContain('script -a /tmp/wealthwise/remote-snapshot/owner-terminal-$(date +%F).log');
    expect(read('docs/memory/rules.md')).toContain('script -a /tmp/wealthwise/remote-snapshot/owner-terminal-$(date +%F).log');
    const exporter = read('scripts/export-remote-snapshot.sh');
    expect(exporter).toContain('S=/tmp/wealthwise/remote-snapshot');
    expect(exporter).not.toMatch(/ghp_|github_pat_|Authorization:\s*Bearer/i);
    expect(read('docs/memory/README.md')).toContain('headRefOid');
    expect(read('docs/memory/README.md').replace(/\s+/g, ' '))
      .toContain('detail files for the latest 60 PRs');
    expect(read('docs/memory/README.md')).toContain('refresh the snapshot before the next agent task');
    expect(read('docs/memory/working-style.md')).toContain('Owner-run actions log');
    const progress = read('docs/PROGRESS.md');
    expect(progress).toContain('### Owner-run actions log');
    for (const column of ['Date and time (IST and UTC)', 'Evidence kind', 'Action', 'Branch or PR', 'SHA', 'Result', 'Source file']) {
      expect(progress).toContain(column);
    }
  });

  it.each(['CONTRIBUTING.md', 'docs/memory/rules.md'])(
    'documents every branch prefix in %s',
    (relativePath) => {
      const contents = read(relativePath);
      for (const prefix of ['main', 'develop', 'phase/', 'task/', 'release/', 'hotfix/', 'contrib/']) {
        expect(contents).toContain(prefix);
      }
    },
  );
});
