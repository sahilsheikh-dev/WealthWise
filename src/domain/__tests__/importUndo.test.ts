import { IMPORT_UNDO_WINDOW_MS, isImportUndoActive } from '../importUndo';

describe('import Undo expiry', () => {
  it('keeps the Undo window active immediately before the 24-hour boundary', () => {
    const restoredAt = 1_800_000_000_000;
    expect(isImportUndoActive(restoredAt, restoredAt + IMPORT_UNDO_WINDOW_MS - 1)).toBe(true);
  });

  it('expires at the exact 24-hour boundary', () => {
    const restoredAt = 1_800_000_000_000;
    expect(isImportUndoActive(restoredAt, restoredAt + IMPORT_UNDO_WINDOW_MS)).toBe(false);
  });

  it('expires after the 24-hour boundary', () => {
    const restoredAt = 1_800_000_000_000;
    expect(isImportUndoActive(restoredAt, restoredAt + IMPORT_UNDO_WINDOW_MS + 1)).toBe(false);
  });
});
