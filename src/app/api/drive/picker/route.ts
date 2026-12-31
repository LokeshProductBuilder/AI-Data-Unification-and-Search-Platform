import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/user";
import { getValidAccessToken } from "@/lib/tokens";
import { serverEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Short-lived Drive token and picker settings for the signed-in user. */
export async function GET() {
  try {
    const userId = await requireUserId();
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, provider: "DRIVE" },
      orderBy: { createdAt: "desc" },
    });
    if (!account) {
      return NextResponse.json({ error: "Connect Google Drive first." }, { status: 400 });
    }

    const { accessToken } = await getValidAccessToken(account);
    return NextResponse.json({
      accessToken,
      apiKey: serverEnv.googlePickerApiKey(),
      appId: serverEnv.googleCloudProjectNumber(),
    });
  } catch (e) {
    console.error("Drive picker setup failed:", e);
    return NextResponse.json(
      { error: "Google Drive file picking isn't switched on yet." },
      { status: 503 },
    );
  }
}
