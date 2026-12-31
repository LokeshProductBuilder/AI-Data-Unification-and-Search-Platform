import { google } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import { extractText, getDocumentProxy } from "unpdf";
import { serverEnv, redirectUri } from "@/lib/env";
import { safeText } from "@/lib/text";
import type { OAuthTokens } from "@/types";

/** Per-file access. Unify can read only files the person picks. */
export const DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "openid",
  "email",
];

export const MAX_DRIVE_FILES = 30;
export const MAX_DRIVE_PICK = 10;
const MAX_DOWNLOAD_BYTES = 2_000_000;
const MAX_BODY_CHARS = 20_000;

const EXPORT: Record<string, string> = {
  "application/vnd.google-apps.document": "text/plain",
  "application/vnd.google-apps.spreadsheet": "text/csv",
  "application/vnd.google-apps.presentation": "text/plain",
};

const TEXT_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
]);

export function driveOAuthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    serverEnv.googleClientId(),
    serverEnv.googleClientSecret(),
    redirectUri.drive(),
  );
}

export function driveAuthUrl(state: string): string {
  return driveOAuthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: DRIVE_SCOPES,
    state,
    // The file picker needs this token in the browser, so it must never carry
    // the Gmail permission the person may have granted earlier.
    include_granted_scopes: false,
  });
}

export async function driveExchangeCode(code: string): Promise<OAuthTokens> {
  const client = driveOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: "v2", auth: client });
  const profile = await oauth2.userinfo.get();

  return {
    accessToken: tokens.access_token ?? "",
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    scope: tokens.scope ?? DRIVE_SCOPES.join(" "),
    accountEmail: profile.data.email ?? "unknown",
  };
}

export function isDriveFileId(id: string): boolean {
  return /^[A-Za-z0-9_-]{10,128}$/.test(id);
}

export interface PickedFile {
  externalId: string;
  name: string;
  mimeType: string;
  snippet: string | null;
  bodyText: string | null;
  modifiedAt: Date;
}

function driveClient(accessToken: string) {
  const client = driveOAuthClient();
  client.setCredentials({ access_token: accessToken });
  return google.drive({ version: "v3", auth: client });
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const extracted = await extractText(pdf, { mergePages: true });
  return extracted.text;
}

/** Read one picked file. Returns null when the file type has no text Unify can use. */
export async function readPickedFile(
  accessToken: string,
  fileId: string,
): Promise<PickedFile | null> {
  const drive = driveClient(accessToken);
  const meta = await drive.files.get({
    fileId,
    fields: "id,name,mimeType,modifiedTime,size",
    supportsAllDrives: true,
  });
  const mimeType = meta.data.mimeType ?? "";
  const name = meta.data.name?.trim() || "Untitled file";
  const size = Number(meta.data.size ?? 0);
  if (size > MAX_DOWNLOAD_BYTES) return null;

  let body = "";
  const exportType = EXPORT[mimeType];
  if (exportType) {
    const exported = await drive.files.export(
      { fileId, mimeType: exportType },
      { responseType: "text" },
    );
    body = String(exported.data ?? "");
  } else if (TEXT_TYPES.has(mimeType) || mimeType.startsWith("text/")) {
    const downloaded = await drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "text" },
    );
    body = String(downloaded.data ?? "");
  } else if (mimeType === "application/pdf") {
    const downloaded = await drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" },
    );
    body = await pdfText(new Uint8Array(downloaded.data as ArrayBuffer));
  } else {
    return null;
  }

  const bodyText = safeText(body, MAX_BODY_CHARS) || null;
  return {
    externalId: meta.data.id ?? fileId,
    name: safeText(name, 300),
    mimeType,
    snippet: bodyText ? safeText(bodyText, 240) : null,
    bodyText,
    modifiedAt: meta.data.modifiedTime ? new Date(meta.data.modifiedTime) : new Date(),
  };
}
