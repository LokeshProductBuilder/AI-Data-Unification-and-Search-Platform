import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { openEmail } from "@/lib/email-crypto";
import { openFile } from "@/lib/file-store";
import { FILE_SOURCE } from "@/lib/search";
import { requireUserId } from "@/lib/user";
import type { EmailDetailItem } from "@/types";

export const dynamic = "force-dynamic";

/** Full content of a single email, scoped to the signed-in user. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const userId = await requireUserId();

    // Scope by userId so one user can never read another's email by id.
    const email = await prisma.email.findFirst({
      where: { id, userId },
      select: {
        id: true,
        provider: true,
        fromName: true,
        fromEmail: true,
        toEmails: true,
        subject: true,
        bodyText: true,
        snippet: true,
        receivedAt: true,
        isRead: true,
        labels: true,
      },
    });

    if (!email) {
      const file = await prisma.driveFile.findFirst({
        where: { id, userId },
        select: { id: true, name: true, snippet: true, bodyText: true, modifiedAt: true, account: { select: { provider: true } } },
      });
      if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const open = openFile(file);
      const detail: EmailDetailItem = {
        id: open.id,
        provider: file.account.provider,
        fromName: FILE_SOURCE[file.account.provider] ?? "File",
        fromEmail: null,
        toEmails: [],
        subject: open.name,
        bodyText: open.bodyText,
        snippet: open.snippet,
        receivedAt: open.modifiedAt.toISOString(),
        isRead: true,
        labels: [],
      };
      return NextResponse.json({ email: detail });
    }

    const detail: EmailDetailItem = {
      ...openEmail(email),
      receivedAt: email.receivedAt.toISOString(),
    };

    return NextResponse.json({ email: detail });
  } catch (e) {
    console.error("Load email failed:", e);
    return NextResponse.json({ error: "Failed to load email" }, { status: 500 });
  }
}
