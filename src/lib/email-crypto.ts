import { decrypt, encrypt } from "@/lib/crypto";

/** The parts of an email that say who it's from, who it's to and what it says. */
interface EmailText {
  fromName: string | null;
  fromEmail: string | null;
  toEmails: string[];
  subject: string | null;
  snippet: string | null;
  bodyText: string | null;
}

// Marks encrypted values, so rows saved before encryption was added still open.
const PREFIX = "enc1:";

const seal = (text: string) => PREFIX + encrypt(text);
const open = (text: string) =>
  text.startsWith(PREFIX) ? decrypt(text.slice(PREFIX.length)) : text;

function mapText<T extends Partial<EmailText>>(email: T, fn: (text: string) => string): T {
  const out = { ...email };
  for (const key of ["fromName", "fromEmail", "subject", "snippet", "bodyText"] as const) {
    const value = out[key];
    if (typeof value === "string") Object.assign(out, { [key]: fn(value) });
  }
  if (out.toEmails) out.toEmails = out.toEmails.map(fn);
  return out;
}

/** Encrypt an email's text before it is written to the database. */
export const sealEmail = <T extends Partial<EmailText>>(email: T): T => mapText(email, seal);

/** Decrypt an email's text after it is read from the database. */
export const openEmail = <T extends Partial<EmailText>>(email: T): T => mapText(email, open);
