import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { calendarAuthUrl } from "@/lib/calendar";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.redirect(new URL("/sign-in", process.env.NEXT_PUBLIC_APP_URL));
  }

  const state = crypto.randomBytes(16).toString("hex");
  let consentUrl: string;
  try {
    consentUrl = calendarAuthUrl(state);
  } catch (err) {
    console.error(err);
    return NextResponse.redirect(
      new URL("/dashboard?connect=unavailable", process.env.NEXT_PUBLIC_APP_URL),
    );
  }

  const res = NextResponse.redirect(consentUrl);
  res.cookies.set("oauth_state_calendar", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
