import { NextRequest, NextResponse } from "next/server";
import { CALENDAR_SCOPE, calendarExchangeCode } from "@/lib/calendar";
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

  const expected = req.cookies.get("oauth_state_calendar")?.value;
  if (!expected || expected !== state) return dashboard("state_mismatch");

  try {
    const userId = await requireUserId();
    const tokens = await calendarExchangeCode(code);
    // Google lets people continue with the calendar box unticked.
    if (!tokens.scope?.includes(CALENDAR_SCOPE)) return dashboard("calendar_not_allowed");
    await saveConnectedAccount(userId, "CALENDAR", tokens);

    const res = dashboard("calendar_connected");
    res.cookies.delete("oauth_state_calendar");
    return res;
  } catch (e) {
    console.error("Calendar connect failed:", e);
    return dashboard("error");
  }
}
