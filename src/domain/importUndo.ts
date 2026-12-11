export const IMPORT_UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isImportUndoActive(restoredAt: number, now: number): boolean {
  return now < restoredAt + IMPORT_UNDO_WINDOW_MS;
}
