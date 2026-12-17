// The apply form's file rules, shared by the page script and its test: a
// pitch deck is required (an application with no files gives the deal team
// nothing to review), and at most five files go up.

export const MAX_APPLY_FILES = 5;

/** The error to show for this file selection, or null when it can be submitted. */
export function applyFilesError(count: number): string | null {
  if (count < 1) return "Please attach your pitch deck.";
  if (count > MAX_APPLY_FILES)
    return `You can upload up to ${MAX_APPLY_FILES} files.`;
  return null;
}
