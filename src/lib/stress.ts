/** A run of a text, stressed or not. */
export interface TextPart {
  text: string;
  stressed: boolean;
}

const STRESS = /\*\*(.+?)\*\*/g;

/**
 * Splits a text typed in the Website area into its runs: words between two stars on each side (`**38 villas**`) are
 * stressed, as the API's pages for search engines show them. A lone pair of stars stays as typed.
 */
export function stressParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(STRESS)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), stressed: false });
    parts.push({ text: match[1], stressed: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), stressed: false });
  return parts;
}

/** The text without its stress marks, for a one-line summary. */
export const plainText = (text: string) => text.replaceAll('**', '');
