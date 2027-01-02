import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const publishedDirectory = join(root, 'docs', 'releases', 'published');
const releasesBaseUrl = 'https://github.com/sahilsheikh-dev/WealthWise/releases';
const repositoryBaseUrl = 'https://github.com/sahilsheikh-dev/WealthWise';

function readDownloadVersion(contents: string): string {
  const versionMatch = contents.match(/^(?:Latest version|Version): (v\d+\.\d+\.\d+)$/m);
  if (!versionMatch?.[1]) throw new Error('Download block has no semantic version.');
  return versionMatch[1];
}

function readPublishedVersions(releaseHistory: string): string[] {
  return [...releaseHistory.matchAll(/^\| (v\d+\.\d+\.\d+) \|.*\| Published \|$/gm)]
    .map((match) => match[1] ?? '');
}

function readLatestPublishedVersion(releaseHistory: string): string {
  const latestVersion = readPublishedVersions(releaseHistory)[0];
  if (!latestVersion) throw new Error('Release history has no published version.');
  return latestVersion;
}

function readDownloadBlock(contents: string, filePath: string): string {
  const lines = contents.split(/\r?\n/);
  const start = lines.indexOf('## Download');
  if (start < 0) throw new Error(`Missing Download block in ${filePath}.`);
  const end = lines.findIndex((line, index) => index > start && /^#{1,6} /.test(line));
  return lines.slice(start, end < 0 ? lines.length : end).join('\n').trimEnd();
}

function readScreenshotRowCounts(table: string): number[] {
  return [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((match) =>
    [...(match[1] ?? '').matchAll(/<img\b/g)].length,
  );
}

function readScreenshotCategories(table: string): string[] {
  return [...table.matchAll(/<img\b[^>]*src="[^"]*WealthWise-v\d+\.\d+\.\d+-screenshot-([a-z-]+)\.png"/g)]
    .map((match) => match[1] ?? '');
}

describe('published release download documentation', () => {
  it('keeps the latest published release aligned across release documentation', () => {
    const latestVersion = 'v1.5.0';
    const latestReleaseDate = '2026-12-05';
    const readmePath = join(root, 'README.md');
    const readme = readFileSync(readmePath, 'utf8');
    const readmeBlock = readDownloadBlock(readme, readmePath);
    const releasePath = join(publishedDirectory, `${latestVersion}.md`);
    const release = readFileSync(releasePath, 'utf8');
    const historyPath = join(root, 'docs', 'releases', 'release-history.md');
    const history = readFileSync(historyPath, 'utf8');
    const overview = readFileSync(join(root, 'docs', 'releases', 'README.md'), 'utf8');
    const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');

    expect(readDownloadVersion(readmeBlock)).toBe(latestVersion);
    expect(readDownloadBlock(release, releasePath)).toBe(readmeBlock);
    expect(readPublishedVersions(history)[0]).toBe(latestVersion);
    expect(history).not.toContain(
      '| v1.5.0 | [Release note](./published/v1.5.0.md) | [12 supplied screenshots](./screenshots/v1.5.0/) | Approved candidate; publication and APK pending |',
    );
    expect(overview).toContain(`Latest published version: ${latestVersion}`);
    expect(overview).toContain(`Release date: ${latestReleaseDate}`);
    expect(changelog).toContain(`## [${latestVersion.slice(1)}] - ${latestReleaseDate}`);
    expect(readme).toContain(`### What's new in ${latestVersion}`);
    expect(readme).toContain(`docs/releases/screenshots/${latestVersion}/`);
  });

  it('keeps README and the latest published Download blocks identical', () => {
    const readmePath = join(root, 'README.md');
    const readme = readDownloadBlock(readFileSync(readmePath, 'utf8'), readmePath);
    const version = readDownloadVersion(readme);
    const historyPath = join(root, 'docs', 'releases', 'release-history.md');
    const history = readFileSync(historyPath, 'utf8');
    const latestPublishedVersion = readLatestPublishedVersion(history);

    const publishedPath = join(publishedDirectory, `${version}.md`);
    const published = readDownloadBlock(readFileSync(publishedPath, 'utf8'), publishedPath);
    expect(published).toBe(readme);
    if (/^Latest version:/m.test(readme)) {
      expect(version).toBe(latestPublishedVersion);
      expect(readme).toContain(
        `${releasesBaseUrl}/latest/download/WealthWise-android-latest-${version}.apk`,
      );
    } else {
      expect(version).not.toBe(latestPublishedVersion);
      expect(readme).toContain(`Android APK: Not available until ${version} is published.`);
      expect(readme.toLowerCase()).not.toContain('latest');
      expect(readme).not.toContain('/latest/');
      expect(history).toContain(`| ${version} |`);
    }
  });

  it('uses each older release versioned asset link, never the latest route', () => {
    const releaseHistoryPath = join(root, 'docs', 'releases', 'release-history.md');
    const releaseHistory = readFileSync(releaseHistoryPath, 'utf8');
    const latestVersion = readLatestPublishedVersion(releaseHistory);
    const publishedVersions = readPublishedVersions(releaseHistory);

    for (const version of publishedVersions.filter((entry) => entry !== latestVersion)) {
      const filePath = join(publishedDirectory, `${version}.md`);
      const block = readDownloadBlock(readFileSync(filePath, 'utf8'), filePath);
      expect(block).not.toContain('/latest/');
      expect(block).toContain(
        `${releasesBaseUrl}/download/${version}/WealthWise-android-${version}.apk`,
      );
      expect(block).not.toContain(`WealthWise-android-latest-${version}.apk`);
    }
  });

  it('uses latest wording only for the latest published release', () => {
    const readmePath = join(root, 'README.md');
    const releaseHistoryPath = join(root, 'docs', 'releases', 'release-history.md');
    const releaseHistory = readFileSync(releaseHistoryPath, 'utf8');
    const latestVersion = readLatestPublishedVersion(releaseHistory);
    const publishedVersions = readPublishedVersions(releaseHistory);

    for (const version of publishedVersions) {
      const filePath = join(publishedDirectory, `${version}.md`);
      const release = readFileSync(filePath, 'utf8');
      if (version === latestVersion) {
        expect(release).toContain(`Latest version: ${version}`);
      } else {
        expect(release).toContain(`Version: ${version}`);
        expect(release).not.toMatch(/latest/i);
      }
    }
    const readme = readDownloadBlock(readFileSync(readmePath, 'utf8'), readmePath);
    expect(readDownloadVersion(readme)).toBe(latestVersion);
  });

  it('uses each release asset filename in release history', () => {
    const releaseHistoryPath = join(root, 'docs', 'releases', 'release-history.md');
    const releaseHistory = readFileSync(releaseHistoryPath, 'utf8');
    const latestVersion = readLatestPublishedVersion(releaseHistory);
    const publishedVersions = readPublishedVersions(releaseHistory);

    for (const version of publishedVersions) {
      const assetName = version === latestVersion
        ? `WealthWise-android-latest-${version}.apk`
        : `WealthWise-android-${version}.apk`;
      const assetUrl = version === latestVersion
        ? `${releasesBaseUrl}/latest/download/${assetName}`
        : `${releasesBaseUrl}/download/${version}/${assetName}`;
      expect(releaseHistory).toContain(assetUrl);
    }
  });

  it('keeps every release note on the template metadata format', () => {
    const template = readFileSync(join(root, 'docs', 'releases', 'TEMPLATE.md'), 'utf8');
    const releases = {
      'v1.0.0': {
        type: 'Initial',
        date: '2026-11-07',
        previous: 'Initial release',
      },
      'v1.1.0': {
        type: 'Minor',
        date: '2026-11-08',
        previous: 'v1.0.0',
      },
      'v1.1.1': {
        type: 'Patch',
        date: '2026-11-09',
        previous: 'v1.1.0',
      },
      'v1.2.0': {
        type: 'Minor',
        date: '2026-11-11',
        previous: 'v1.1.1',
      },
      'v1.3.0': {
        type: 'Minor',
        date: '2026-11-22',
        previous: 'v1.2.0',
      },
      'v1.4.0': {
        type: 'Minor',
        date: '2026-11-25',
        previous: 'v1.3.0',
      },
      'v1.5.0': {
        type: 'Minor',
        date: '2026-12-05',
        previous: 'v1.4.0',
      },
    } as const;

    for (const [version, metadata] of Object.entries(releases)) {
      const release = readFileSync(join(publishedDirectory, `${version}.md`), 'utf8');
      const metadataSection = release.split('## Download')[0] ?? '';
      for (const heading of [
        '## Download',
        `## What's new in ${version}`,
        '## Screenshots',
        '## What\'s Included',
        '### New Features',
        '### Improvements',
        '### Fixes',
        '## Breaking Changes and Migration',
        '## Known Limitations',
        '## Upgrade Instructions',
        '**Full Changelog:**',
      ]) {
        expect(release).toContain(heading);
      }

      expect(metadataSection).toContain(`**Release type:** ${metadata.type}`);
      expect(metadataSection).toContain(`**Release date:** ${metadata.date}`);
      expect(metadataSection).toContain(`**Git tag:** \`${version}\``);
      expect(metadataSection).toContain(`**Previous version:** ${metadata.previous}`);
      expect(metadataSection.match(/^\*\*Release type:\*\*/gm)).toHaveLength(1);
      expect(metadataSection.match(/^\*\*Release date:\*\*/gm)).toHaveLength(1);
      expect(metadataSection.match(/^\*\*Git tag:\*\*/gm)).toHaveLength(1);
      expect(metadataSection.match(/^\*\*Previous version:\*\*/gm)).toHaveLength(1);
    }

    expect(template).toContain('**Release type:** [Initial / major / minor / patch]');
    expect(template).toContain('**Previous version:** [version or Initial release]');
    expect(template).toContain('Latest version: vX.Y.Z');
    expect(template).toContain('iOS: Distribution is not offered.');
  });

  it('does not publish commit identifiers or APK digests in the README or release notes', () => {
    const readmePath = join(root, 'README.md');
    const releaseHistoryPath = join(root, 'docs', 'releases', 'release-history.md');
    const publishedFiles = readdirSync(publishedDirectory)
      .filter((file) => /^v\d+\.\d+\.\d+\.md$/.test(file))
      .map((file) => join(publishedDirectory, file));

    for (const filePath of [readmePath, releaseHistoryPath, ...publishedFiles]) {
      const contents = readFileSync(filePath, 'utf8');
      expect(contents).not.toMatch(/\b[0-9a-f]{40}\b|\b[0-9a-f]{64}\b/i);
      if (filePath !== readmePath) {
        expect(contents).not.toMatch(/\b(?:sha-?256|commit)\b/i);
      }
    }
  });

  it('omits Contributors sections from all release notes and the template', () => {
    const releaseFiles = [
      join(publishedDirectory, 'v1.0.0.md'),
      join(publishedDirectory, 'v1.1.0.md'),
      join(publishedDirectory, 'v1.1.1.md'),
      join(publishedDirectory, 'v1.2.0.md'),
      join(publishedDirectory, 'v1.3.0.md'),
      join(publishedDirectory, 'v1.4.0.md'),
      join(publishedDirectory, 'v1.5.0.md'),
      join(root, 'docs', 'releases', 'TEMPLATE.md'),
    ];

    for (const filePath of releaseFiles) {
      expect(readFileSync(filePath, 'utf8')).not.toMatch(/^## Contributors\s*$/m);
    }
  });

  it('documents screenshot safety and the approved EAS APK release workflow', () => {
    const template = readFileSync(join(root, 'docs', 'releases', 'TEMPLATE.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const releaseConfig = readFileSync(join(root, 'docs', 'releases', 'release-config.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const releasePrompt = readFileSync(join(root, 'docs', 'releases', 'RELEASE_PROMPT.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const buildConfig = readFileSync(join(root, 'docs', 'releases', 'build-config.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const releaseOverview = readFileSync(join(root, 'docs', 'releases', 'README.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8').replace(/\s+/g, ' ');
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    const readmePath = join(root, 'README.md');
    const readmeVersion = readDownloadVersion(readDownloadBlock(readme, readmePath));
    const readmeScreenshotTables = [...readme.matchAll(/<table>([\s\S]*?)<\/table>/g)];
    const screenshotSets = {
      'v1.0.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'transactions',
        'backup-and-restore', 'reminders', 'security', 'profile', 'theme',
      ],
      'v1.1.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'profile', 'theme',
      ],
      'v1.1.1': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'profile', 'theme',
      ],
      'v1.2.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'profile', 'theme',
        'about',
      ],
      'v1.3.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions',
      ],
      'v1.4.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'profile', 'theme',
      ],
      'v1.5.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'theme',
      ],
      'v1.6.0': [
        'home', 'assets', 'liabilities', 'emergency-fund', 'goals', 'insurance', 'budget',
        'transactions', 'backup-and-restore', 'reminders', 'security', 'theme',
      ],
    } as const;
    const markdownByVersion = {
      'v1.0.0': 'docs/releases/published/v1.0.0.md',
      'v1.1.0': 'docs/releases/published/v1.1.0.md',
      'v1.1.1': 'docs/releases/published/v1.1.1.md',
      'v1.2.0': 'docs/releases/published/v1.2.0.md',
      'v1.3.0': 'docs/releases/published/v1.3.0.md',
      'v1.4.0': 'docs/releases/published/v1.4.0.md',
      'v1.5.0': 'docs/releases/published/v1.5.0.md',
      'v1.6.0': 'docs/releases/published/v1.6.0.md',
    } as const;

    expect(template).toContain('## Screenshots');
    expect(template).toContain('synthetic demo data only');
    expect(template).toContain('Never include personal phone data or a capture script.');
    expect(template).toContain('Store reviewed, version-specific screenshots in `docs/releases/screenshots/vX.Y.Z/`');
    expect(template).toContain('Order them Home, Assets, Liabilities, Emergency Fund');
    expect(template).toContain('WealthWise-vX.Y.Z-screenshot-<screen>.png');
    expect(template).toContain('do not attach screenshots as GitHub Release assets');
    expect(template).toContain('absolute `blob/main` URL');
    expect(template).toContain('absolute `raw.githubusercontent.com/.../main/` URL');
    expect(releaseConfig).toContain('one-off capture script outside the repository');
    expect(releaseConfig).toContain('owner has explicitly authorized adding release-specific screenshots');
    expect(releaseConfig).toContain('reuse the previous published release\'s complete set');
    expect(releaseConfig).toContain('eas build --platform android --profile android-apk');
    expect(releaseConfig).toContain('Do not wait for the owner to build or upload it manually');
    expect(releaseConfig).toContain('do not ask the owner/developer to supply an APK');
    expect(releaseConfig).toContain('latest **published** release');
    expect(releaseConfig).toContain('WealthWise-vX.Y.Z-screenshot-<screen>.png');
    expect(releaseConfig).toContain('do not attach screenshots as GitHub Release assets');
    expect(releaseConfig).toContain('docs/releases/screenshots/vX.Y.Z/');
    expect(releasePrompt).toContain('existing v1.0.0 and v1.1.0 published notes');
    expect(releasePrompt).toContain('do not attach screenshots as GitHub Release assets');
    expect(releasePrompt).toContain('delete it after capture');
    expect(releasePrompt).toContain('the owner explicitly approves the Markdown release draft');
    expect(releasePrompt).toContain('eas build --platform android --profile android-apk');
    expect(releasePrompt).toContain('Do not wait for the owner to build or upload it manually');
    expect(releasePrompt).toContain('do not ask the owner/developer to supply an APK');
    expect(releasePrompt).toContain('move the note to `docs/releases/published/vX.Y.Z.md`');
    expect(releaseOverview).toContain('eas build --platform android --profile android-apk');
    expect(releaseOverview).toContain('Do not wait for the owner to build');
    expect(releaseOverview).toContain('do not ask the owner/developer to provide an APK');
    expect(releaseOverview).toContain('latest **published** release');
    expect(releaseConfig).toContain('verify on both `main` and `develop`');
    expect(releaseConfig).toContain('docs-only PR to `main`');
    expect(releaseConfig).toContain('never retarget the published tag');
    expect(releaseConfig).toContain('Keep issue and PR work at exact `Planned`');
    expect(releasePrompt).toContain('On both `main` and `develop`');
    expect(releasePrompt).toContain('docs-only PR to `main`');
    expect(releaseConfig).toContain('Include every supplied screenshot');
    expect(buildConfig).toContain('builds the Android APK from the release branch');
    expect(buildConfig).toContain('eas build --platform android --profile android-apk');
    expect(buildConfig).toContain('Do not wait for the owner to build or upload the APK');
    expect(buildConfig).toContain('Do not ask the owner/developer to');
    expect(agents).toContain('EAS builds and local Gradle builds are not authorized unless explicitly requested');
    expect(agents).toContain('EAS Android APK build is authorized for an owner-approved release');
    expect(agents).toContain('provide an APK or local APK path');
    expect(readme).toContain('### Screenshots');
    expect(readme).not.toMatch(/^#### v\d+\.\d+\.\d+/m);
    expect(readmeScreenshotTables).toHaveLength(1);
    const readmeCategories = screenshotSets[readmeVersion as keyof typeof screenshotSets];
    for (const [, table = ''] of readmeScreenshotTables) {
      expect(readScreenshotRowCounts(table)).toEqual(
        Array.from(
          { length: Math.ceil(readmeCategories.length / 4) },
          (_, row) => Math.min(4, readmeCategories.length - row * 4),
        ),
      );
      expect(readScreenshotCategories(table)).toEqual(readmeCategories);
      expect([...table.matchAll(/<img\b[^>]*>/g)].every((match) =>
        (match[0] ?? '').includes('width="150"'),
      )).toBe(true);
      expect([...table.matchAll(/<td><a href="([^"]+)"><img src="([^"]+)"[^>]*><\/a><\/td>/g)])
        .toHaveLength(readmeCategories.length);
      for (const [, href = '', src = ''] of table.matchAll(/<td><a href="([^"]+)"><img src="([^"]+)"[^>]*><\/a><\/td>/g)) {
        expect(href).toContain(`docs/releases/screenshots/${readmeVersion}/`);
        expect(src).toContain(`docs/releases/screenshots/${readmeVersion}/`);
      }
    }

    for (const [version, categories] of Object.entries(screenshotSets)) {
      const releasePath = markdownByVersion[version as keyof typeof markdownByVersion];
      const releaseContents = readFileSync(join(root, releasePath), 'utf8');
      const screenshotDirectory = join(root, 'docs', 'releases', 'screenshots', version);
      const expectedFiles = categories
        .map((category) => `WealthWise-${version}-screenshot-${category}.png`)
        .sort();
      expect(readdirSync(screenshotDirectory).filter((file) => file.endsWith('.png')).sort())
        .toEqual(expectedFiles);
      expect(releaseContents).toContain('## Screenshots');
      const releaseScreenshotTable = releaseContents.match(/<table>([\s\S]*?)<\/table>/)?.[1] ?? '';
      expect(readScreenshotCategories(releaseScreenshotTable)).toEqual(categories);
      expect(readScreenshotRowCounts(releaseScreenshotTable)).toEqual(
        Array.from(
          { length: Math.ceil(categories.length / 4) },
          (_, row) => Math.min(4, categories.length - row * 4),
        ),
      );
      expect([...releaseScreenshotTable.matchAll(/<img\b[^>]*>/g)].every((match) =>
        (match[0] ?? '').includes('width="150"'),
      )).toBe(true);
      const screenshotLinks = [...releaseScreenshotTable.matchAll(
        /<td><a href="([^"]+)"><img src="([^"]+)"[^>]*><\/a><\/td>/g,
      )];
      expect(screenshotLinks).toHaveLength(categories.length);

      for (const category of categories) {
        const imageName = `WealthWise-${version}-screenshot-${category}.png`;
        const screenshotPath = join(screenshotDirectory, imageName);
        const relativePath = `docs/releases/screenshots/${version}/${imageName}`;
        const blobUrl = `${repositoryBaseUrl}/blob/main/${relativePath}`;
        const rawUrl = `https://raw.githubusercontent.com/sahilsheikh-dev/WealthWise/main/${relativePath}`;
        expect(existsSync(screenshotPath)).toBe(true);
        expect(releaseContents).toContain(`href="${blobUrl}"`);
        expect(releaseContents).toContain(`src="${rawUrl}"`);
        if (version === readmeVersion) {
          expect(readme).toContain(`href="${relativePath}"`);
          expect(readme).toContain(`src="${relativePath}"`);
        }
      }
    }
    expect(readme).toContain(`docs/releases/screenshots/${readmeVersion}/`);
    expect(readme).not.toContain('docs/releases/screenshots/v1.1.1/');

    const releaseNote = readFileSync(
      join(publishedDirectory, `${readmeVersion}.md`),
      'utf8',
    );
    const releaseDownloadBlock = readDownloadBlock(
      releaseNote,
      join(publishedDirectory, `${readmeVersion}.md`),
    );
    for (const heading of [
      '## Download',
      `## What's new in ${readmeVersion}`,
      '## Screenshots',
      '## What\'s Included',
      '### New Features',
      '### Improvements',
      '### Fixes',
      '## Breaking Changes and Migration',
      '## Known Limitations',
      '## Upgrade Instructions',
      '**Full Changelog:**',
    ]) {
      expect(releaseNote).toContain(heading);
    }
    if (/^Latest version:/m.test(releaseNote)) {
      expect(releaseNote).toContain(
        `releases/latest/download/WealthWise-android-latest-${readmeVersion}.apk`,
      );
    } else {
      expect(releaseDownloadBlock).toContain(`Android APK: Not available until ${readmeVersion} is published.`);
    }
    expect(releaseNote).not.toContain('Not available. The owner will upload the APK');
    expect(releaseNote).not.toContain('**Status:**');
  });

  it('keeps the approved v1.6.0 candidate note aligned with application package versions', () => {
    const appConfig: { expo: { version: string } } = JSON.parse(
      readFileSync(join(root, 'app.json'), 'utf8'),
    );
    const packageManifest: { version: string } = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf8'),
    );
    const lockfile: { version: string; packages: { '': { version: string } } } = JSON.parse(
      readFileSync(join(root, 'package-lock.json'), 'utf8'),
    );
    const releaseNote = readFileSync(
      join(root, 'docs', 'releases', 'published', 'v1.6.0.md'),
      'utf8',
    );
    const releaseVersion = releaseNote.match(/^# WealthWise v(\d+\.\d+\.\d+)$/m)?.[1];

    expect(releaseVersion).toBe('1.6.0');
    expect(appConfig.expo.version).toBe(releaseVersion);
    expect(packageManifest.version).toBe(releaseVersion);
    expect(lockfile.version).toBe(releaseVersion);
    expect(lockfile.packages[''].version).toBe(releaseVersion);
  });

  it('documents that v1.0.0 and v1.1.0 APKs are preview builds rather than production builds', () => {
    const v100 = readFileSync(join(publishedDirectory, 'v1.0.0.md'), 'utf8');
    const v110 = readFileSync(join(publishedDirectory, 'v1.1.0.md'), 'utf8');
    const releaseHistory = readFileSync(join(root, 'docs', 'releases', 'release-history.md'), 'utf8');

    expect(v100).toContain('preview build APK');
    expect(v110).toContain('preview build APK');
    expect(releaseHistory).toContain('preview build APK');
  });
});
