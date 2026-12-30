import { NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { endProviderAccess } from "@/lib/accounts";

/** Delete the signed-in user: mailboxes, saved emails, questions and login. */
export async function DELETE() {
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  try {
    const accounts = await prisma.connectedAccount.findMany({
      where: { user: { clerkId } },
      select: { provider: true, accessToken: true, refreshToken: true },
    });

    // The data goes before the login, so a failure leaves a login to retry with.
    await prisma.user.deleteMany({ where: { clerkId } });
    await Promise.all(accounts.map(endProviderAccess));
    await (await clerkClient()).users.deleteUser(clerkId);
    // An open tab may have asked for its data in between, which adds the user back.
    await prisma.user.deleteMany({ where: { clerkId } });

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Delete user failed:", e);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
