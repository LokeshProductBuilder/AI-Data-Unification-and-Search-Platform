import { NextRequest, NextResponse } from "next/server";
import { driveExchangeCode } from "@/lib/drive";
import { saveConnectedAccount } from "@/lib/accounts";
import { requireUserId } from "@/lib/user";
import { oauthErrorStatus, type ConnectStatus } from "@/lib/connect-status";
import { appUrl } from "@/lib/env";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const dashboard = (status: ConnectStatus) =>
    NextResponse.redirect(`${appUrl()}/dashboard?connect=${status}`);

  if (error) return dashboard(oauthErrorStatus(error));
  if (!code) return dashboard("missing_code");

  const expected = req.cookies.get("oauth_state_drive")?.value;
  if (!expected || expected !== state) return dashboard("state_mismatch");

  try {
    const userId = await requireUserId();
    const tokens = await driveExchangeCode(code);
    // Google lets people continue with the Drive box unticked, and then the file
    // picker only shows an error.
    if (!tokens.scope?.includes("drive.file")) return dashboard("drive_not_allowed");
    await saveConnectedAccount(userId, "DRIVE", tokens);

    const res = dashboard("drive_connected");
    res.cookies.delete("oauth_state_drive");
    return res;
  } catch (e) {
    console.error("Drive connect failed:", e);
    return dashboard("error");
  }
}
