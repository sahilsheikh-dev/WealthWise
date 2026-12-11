import { mockAppData } from '../../mock/data';
import { InvalidEnvelope, WrongPassphraseOrTampered, isEncryptedBackup } from '../backupCrypto';
import {
  DEFAULT_CLOUD_BACKUP_RETENTION,
  MAX_CLOUD_BACKUP_RETENTION,
  MIN_CLOUD_BACKUP_RETENTION,
  clampCloudRetentionCount,
  cloudBackupConfigSchema,
  cloudBackupFileName,
  cloudBackupRecordSchema,
  cloudBackupStateSchema,
  connectCloudBackup,
  createInitialCloudBackupState,
  disconnectCloudBackup,
  evaluateCloudBackupDue,
  markCloudBackupFailure,
  markCloudBackupSuccess,
  markCloudTokenRevoked,
  nextScheduledBackupAtMs,
  normalizeCloudBackupConfig,
  prepareEncryptedCloudBackup,
  restoreEncryptedCloudBackup,
  selectCloudBackupsToPrune,
  type CloudBackupRecord,
} from '../cloudBackup';
import { SCHEMA_VERSION } from '../schemas';

const { createHash } = jest.requireActual<{
  createHash: (algorithm: string) => { update: (text: string) => { digest: (encoding: 'hex') => string } };
}>('crypto');
const digest = async (text: string) => createHash('sha256').update(text).digest('hex');

const testKdf = { name: 'scrypt' as const, params: { N: 2 ** 15, r: 8, p: 1, dkLen: 32 } };
const salt = Uint8Array.from({ length: 16 }, (_, index) => index);
const nonce = Uint8Array.from({ length: 12 }, (_, index) => index + 16);
const passphrase = 'cloud-backup-test-passphrase';

const DAY_MS = 86_400_000;

describe('cloudBackup domain model', () => {
  it('normalizes config defaults and clamps retention counts', () => {
    expect(normalizeCloudBackupConfig()).toEqual({
      enabled: false,
      frequency: 'manual',
      wifiOnly: true,
      retentionCount: DEFAULT_CLOUD_BACKUP_RETENTION,
    });
    expect(clampCloudRetentionCount(Number.NaN)).toBe(DEFAULT_CLOUD_BACKUP_RETENTION);
    expect(clampCloudRetentionCount(0)).toBe(MIN_CLOUD_BACKUP_RETENTION);
    expect(clampCloudRetentionCount(99)).toBe(MAX_CLOUD_BACKUP_RETENTION);
    expect(clampCloudRetentionCount(7.9)).toBe(7);

    const parsed = cloudBackupConfigSchema.parse(
      normalizeCloudBackupConfig({ enabled: true, frequency: 'weekly', wifiOnly: false, retentionCount: 10 }),
    );
    expect(parsed).toEqual({
      enabled: true,
      frequency: 'weekly',
      wifiOnly: false,
      retentionCount: 10,
    });
  });

  it('builds deterministic versioned cloud backup filenames and rejects invalid dates', () => {
    expect(cloudBackupFileName('2026-12-11T10:20:30.000Z')).toBe(
      `wealthwise-cloud-backup-2026-12-11-v${SCHEMA_VERSION}.wwbackup.json`,
    );
    expect(() => cloudBackupFileName('not-a-date')).toThrow('Invalid cloud backup export date');
  });

  it('computes next scheduled backup timestamps across frequencies', () => {
    const base = 1_700_000_000_000;
    expect(nextScheduledBackupAtMs(base, 'manual')).toBeNull();
    expect(nextScheduledBackupAtMs(null, 'daily')).toBe(0);
    expect(nextScheduledBackupAtMs(base, 'daily')).toBe(base + DAY_MS);
    expect(nextScheduledBackupAtMs(base, 'weekly')).toBe(base + 7 * DAY_MS);
    expect(nextScheduledBackupAtMs(base, 'monthly')).toBe(base + 30 * DAY_MS);
  });

  it('evaluates scheduling, offline, Wi-Fi, revocation, and in-progress gates', () => {
    const base = 1_700_000_000_000;
    const onlineWifi = { isConnected: true, isWifi: true };
    const onlineCellular = { isConnected: true, isWifi: false };
    const offline = { isConnected: false, isWifi: false };

    const enabledConfig = normalizeCloudBackupConfig({
      enabled: true,
      frequency: 'daily',
      wifiOnly: true,
    });
    const connectedState = connectCloudBackup(createInitialCloudBackupState(), 'user@example.com');

    expect(
      evaluateCloudBackupDue(normalizeCloudBackupConfig({ enabled: false }), connectedState, base, onlineWifi),
    ).toEqual({ due: false, reason: 'disabled', nextDueAtMs: null });

    expect(
      evaluateCloudBackupDue(enabledConfig, createInitialCloudBackupState(), base, onlineWifi),
    ).toEqual({ due: false, reason: 'disconnected', nextDueAtMs: 0 });

    expect(
      evaluateCloudBackupDue(
        enabledConfig,
        markCloudTokenRevoked(connectedState, base),
        base,
        onlineWifi,
      ),
    ).toEqual({ due: false, reason: 'revoked', nextDueAtMs: 0 });

    expect(
      evaluateCloudBackupDue(
        enabledConfig,
        { ...connectedState, status: 'backing_up' },
        base,
        onlineWifi,
      ),
    ).toEqual({ due: false, reason: 'in_progress', nextDueAtMs: 0 });

    expect(
      evaluateCloudBackupDue(
        normalizeCloudBackupConfig({ enabled: true, frequency: 'manual' }),
        connectedState,
        base,
        onlineWifi,
      ),
    ).toEqual({ due: false, reason: 'manual_only', nextDueAtMs: null });

    expect(evaluateCloudBackupDue(enabledConfig, connectedState, base, offline)).toEqual({
      due: false,
      reason: 'offline',
      nextDueAtMs: 0,
    });

    expect(evaluateCloudBackupDue(enabledConfig, connectedState, base, onlineCellular)).toEqual({
      due: false,
      reason: 'wifi_required',
      nextDueAtMs: 0,
    });

    // First backup is immediately due when online on Wi-Fi
    expect(evaluateCloudBackupDue(enabledConfig, connectedState, base, onlineWifi)).toEqual({
      due: true,
      reason: 'due',
      nextDueAtMs: 0,
    });

    // Cellular allowed when wifiOnly is false
    expect(
      evaluateCloudBackupDue(
        { ...enabledConfig, wifiOnly: false },
        connectedState,
        base,
        onlineCellular,
      ),
    ).toEqual({ due: true, reason: 'due', nextDueAtMs: 0 });

    const backedUpState = markCloudBackupSuccess(connectedState, base);
    expect(evaluateCloudBackupDue(enabledConfig, backedUpState, base + DAY_MS - 1, onlineWifi)).toEqual({
      due: false,
      reason: 'not_due_yet',
      nextDueAtMs: base + DAY_MS,
    });
    expect(evaluateCloudBackupDue(enabledConfig, backedUpState, base + DAY_MS, onlineWifi)).toEqual({
      due: true,
      reason: 'due',
      nextDueAtMs: base + DAY_MS,
    });
  });

  it('selects oldest backups beyond retention limit deterministically', () => {
    const records: CloudBackupRecord[] = [
      { id: 'b2', fileName: 'b2.json', createdAtMs: 200, schemaVersion: 27, sizeBytes: 100 },
      { id: 'b4', fileName: 'b4.json', createdAtMs: 300, schemaVersion: 27, sizeBytes: 100 },
      { id: 'b1', fileName: 'b1.json', createdAtMs: 100, schemaVersion: 27, sizeBytes: 100 },
      { id: 'b3', fileName: 'b3.json', createdAtMs: 300, schemaVersion: 27, sizeBytes: 100 },
    ];
    for (const record of records) {
      expect(cloudBackupRecordSchema.safeParse(record).success).toBe(true);
    }

    expect(selectCloudBackupsToPrune(records, 5)).toEqual([]);
    const pruned = selectCloudBackupsToPrune(records, 2);
    // Keep createdAtMs 300 (b3, b4); prune b2 (200) and b1 (100)
    expect(pruned.map((r) => r.id)).toEqual(['b2', 'b1']);

    const pruneThree = selectCloudBackupsToPrune(records, 1);
    // Tie-break at 300: 'b3' sorts before 'b4', so 'b3' is kept and 'b4' is pruned
    expect(pruneThree.map((r) => r.id)).toEqual(['b4', 'b2', 'b1']);
  });

  it('handles connect, success, failure, revocation, and disconnect state transitions', () => {
    const initial = createInitialCloudBackupState();
    expect(cloudBackupStateSchema.safeParse(initial).success).toBe(true);

    const connected = connectCloudBackup(initial, 'owner@example.com');
    expect(connected.connected).toBe(true);
    expect(connected.accountEmail).toBe('owner@example.com');

    const succeeded = markCloudBackupSuccess(connected, 1000);
    expect(succeeded.lastBackupAtMs).toBe(1000);
    expect(succeeded.status).toBe('idle');

    const failed = markCloudBackupFailure(succeeded, 2000, 'Network timeout');
    expect(failed.status).toBe('error');
    expect(failed.lastBackupAtMs).toBe(1000);
    expect(failed.lastError).toBe('Network timeout');

    const revoked = markCloudTokenRevoked(failed, 3000);
    expect(revoked.status).toBe('revoked');
    expect(revoked.lastAttemptAtMs).toBe(3000);

    expect(disconnectCloudBackup()).toEqual(initial);
  });

  it('encrypts before upload and restores validated AppData in memory', async () => {
    const data = mockAppData;
    const exportedAt = '2026-12-11T12:00:00.000Z';
    const prepared = await prepareEncryptedCloudBackup(data, passphrase, {
      exportedAt,
      digest,
      salt,
      nonce,
      kdf: testKdf,
    });

    expect(prepared.fileName).toBe(cloudBackupFileName(exportedAt, SCHEMA_VERSION));
    expect(prepared.schemaVersion).toBe(SCHEMA_VERSION);
    expect(isEncryptedBackup(prepared.payload)).toBe(true);
    expect(prepared.payload).not.toContain(data.settings.name);

    const restored = await restoreEncryptedCloudBackup(prepared.payload, passphrase, { digest });
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.data.settings.name).toBe(data.settings.name);
      expect(restored.data.transactions.length).toBe(data.transactions.length);
    }

    await expect(
      restoreEncryptedCloudBackup(prepared.payload, 'wrong-passphrase-123', { digest }),
    ).rejects.toBeInstanceOf(WrongPassphraseOrTampered);

    await expect(
      restoreEncryptedCloudBackup('{"app":"wealthwise"}', passphrase, { digest }),
    ).rejects.toBeInstanceOf(InvalidEnvelope);
  }, 30_000);
});
