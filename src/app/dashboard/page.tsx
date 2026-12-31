import { after } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { syncCurrentUser } from "@/lib/user";
import { TopBar } from "@/components/top-bar";
import { Dashboard } from "@/components/dashboard";
import { DashboardFooter } from "@/components/dashboard-footer";
import { connectNotice } from "@/lib/connect-status";
import { isOwner } from "@/lib/owner";
import { refreshStaleCalendars } from "@/lib/calendar-store";
import type { AccountSummary } from "@/app/api/accounts/route";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ connect?: string }>;
}) {
  const { connect } = await searchParams;
  const user = await syncCurrentUser();
  if (!user) redirect("/sign-in");

  const accountRows = await prisma.connectedAccount.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      provider: true,
      accountEmail: true,
      syncStatus: true,
      lastSyncedAt: true,
      syncError: true,
      _count: { select: { emails: true, files: true } },
    },
  });

  after(() =>
    refreshStaleCalendars(user.id).catch((e) => {
      console.error("Could not refresh the calendar:", e);
    }),
  );

  const accounts: AccountSummary[] = accountRows.map((a) => ({
    id: a.id,
    provider: a.provider,
    accountEmail: a.accountEmail,
    syncStatus: a.syncStatus,
    lastSyncedAt: a.lastSyncedAt?.toISOString() ?? null,
    syncError: a.syncError,
    emailCount: a._count.emails,
    fileCount: a._count.files,
  }));

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar activity={isOwner(user.clerkId)} />

      <Dashboard
        initialAccounts={accounts}
        initialNotice={connectNotice(connect)}
      />

      <DashboardFooter />
    </div>
  );
}
