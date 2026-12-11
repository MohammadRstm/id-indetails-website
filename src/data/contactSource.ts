import { postContactMessage } from '../api/website';
import type { ContactMessage } from '../lib/contactForm';
import { landingSearch, landingTags } from '../lib/landing';

/**
 * Single entry point for sending a contact message: the ID-Indetails API
 * emails it to the studio and keeps it, with the campaign tags of the link
 * the visit arrived by (if it had any), so the studio can tell which link
 * brought it. A failure is an `ApiError` (`contactFailure` in
 * `lib/contactForm.ts` says what to tell the visitor).
 */
export const sendContactMessage = (message: ContactMessage, signal?: AbortSignal, search = landingSearch): Promise<void> =>
  postContactMessage({ ...message, ...landingTags(search) }, signal);
