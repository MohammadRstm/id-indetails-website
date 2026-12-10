import { stressParts } from '../lib/stress';

/** A text typed in the Website area, with its **stressed** words in bold. Line breaks are kept by the styles. */
export function StressedText({ text }: { text: string }) {
  return stressParts(text).map((part, index) => (part.stressed ? <strong key={index}>{part.text}</strong> : part.text));
}
