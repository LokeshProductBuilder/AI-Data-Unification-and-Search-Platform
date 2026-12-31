/** Vercel refuses requests over 4.5 MB, so stop a little before that. */
export const MAX_UPLOAD_BYTES = 4_000_000;
export const UPLOAD_ACCEPT = ".pdf,.docx,.txt,.md,.csv";
