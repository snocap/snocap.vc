// The apply form's deck rules, shared by the page script and its test. An
// application needs a deck: an uploaded file, or a link to one. Which links
// count (and the message naming them) is decided by the server, from the same
// list intake uses to fetch decks (kernelbot src/core/api/deck-link.ts), so it
// is never maintained here. This only catches what needs no list: no deck at
// all, a link that isn't a web address, and too many files.

export const MAX_APPLY_FILES = 5;

export const NO_DECK_MESSAGE =
  "Please attach your pitch deck or paste a link to it.";
export const BAD_LINK_MESSAGE =
  "Please paste the full link to your deck, starting with https://.";

/** True when `raw` parses as an http(s) URL. */
function isWebLink(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * The error to show for this deck (file count + deck link field), or null
 * when it can go to the server for the final check.
 */
export function applyDeckError(
  fileCount: number,
  deckLink: string,
): string | null {
  if (fileCount > MAX_APPLY_FILES)
    return `You can upload up to ${MAX_APPLY_FILES} files.`;
  const link = deckLink.trim();
  if (fileCount < 1 && !link) return NO_DECK_MESSAGE;
  if (link && !isWebLink(link)) return BAD_LINK_MESSAGE;
  return null;
}
