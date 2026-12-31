import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { Brand } from "@/components/brand";
import { isOwner } from "@/lib/owner";
import { loadOwnerStats, type MailboxStat } from "@/lib/owner-stats";
import { cameFrom } from "@/lib/visits";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Activity",
  robots: { index: false, follow: false },
};

function when(iso: string | null): string {
  if (!iso) return "Not yet";
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const PROBLEM_LABEL = { GMAIL: "Gmail", OUTLOOK: "Outlook", DRIVE: "Drive", CALENDAR: "Calendar", UPLOAD: "Upload" };

function mailboxLine(mailbox: MailboxStat | undefined, label: string): string {
  if (!mailbox) return `${label}: not connected`;
  const status =
    mailbox.syncStatus === "COMPLETED"
      ? "ready"
      : mailbox.syncStatus === "FAILED"
        ? "couldn't load"
        : "loading";
  if (mailbox.provider === "DRIVE") {
    return `${label}: ${mailbox.accountEmail}, ${mailbox.fileCount} files, ${status}`;
  }
  const unit = mailbox.provider === "CALENDAR" ? "events" : "emails";
  return `${label}: ${mailbox.accountEmail}, ${mailbox.emailCount} ${unit}, ${status}`;
}

export default async function StatsPage() {
  const { userId } = await auth();
  if (!isOwner(userId)) notFound();

  const stats = await loadOwnerStats();
  const cards = [
    ["Visits today", stats.visitsToday],
    ["Website visits", stats.siteVisits],
    ["Demo visits", stats.demoVisits],
    ["People signed up", stats.people],
    ["Gmail connected", stats.gmail],
    ["Outlook connected", stats.outlook],
    ["Drive connected", stats.drive],
    ["Calendar connected", stats.calendar],
    ["Uploaded a file", stats.uploads],
    ["Questions today", stats.questionsToday],
  ] as const;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="on-blue bg-accent text-white">
        <div className="shell flex h-16 items-center justify-between">
          <Brand />
          <Link href="/dashboard" className="rounded font-medium hover:underline">
            Back to inbox
          </Link>
        </div>
      </header>

      <main className="shell py-8 sm:py-10">
        <h1 className="text-4xl font-bold tracking-tight">Activity</h1>
        <p className="mt-3 max-w-2xl text-fg-muted">
          Only you can see this page. It shows who opened the website, who signed up,
          where they signed in from, and who connected a mailbox. It doesn&apos;t show
          anyone&apos;s emails or the questions they asked. Times are Pacific.
        </p>
        <p className="mt-3 max-w-2xl text-fg-muted">
          Your own logins aren&apos;t included. To leave out your own visits too, open{" "}
          <a
            href="https://lokeshproductbuilder.github.io/AI-Data-Unification-and-Search-Platform/?count=off"
            className="font-medium text-accent underline underline-offset-2"
          >
            this link
          </a>{" "}
          once on each phone or computer you use.
        </p>
        {!stats.signInsAvailable && (
          <p role="status" className="mt-4 rounded-xl bg-bg-overlay px-4 py-3">
            Sign-in places couldn&apos;t be loaded just now. Everything else is up to date.
          </p>
        )}

        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {cards.map(([label, value]) => (
            <li key={label} className="rounded-2xl bg-bg-raised p-4">
              <p className="text-sm text-fg-muted">{label}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>
            </li>
          ))}
        </ul>

        <section className="mt-10">
          <h2 className="text-2xl font-bold tracking-tight">People</h2>
          {stats.peopleList.length === 0 ? (
            <p className="mt-3 text-fg-muted">Nobody has signed up yet.</p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {stats.peopleList.map((person) => {
                const gmail = person.mailboxes.find((m) => m.provider === "GMAIL");
                const outlook = person.mailboxes.find((m) => m.provider === "OUTLOOK");
                const drive = person.mailboxes.find((m) => m.provider === "DRIVE");
                const calendar = person.mailboxes.find((m) => m.provider === "CALENDAR");
                return (
                  <li key={person.email + person.joinedAt} className="rounded-2xl bg-bg-raised p-5">
                    <p className="text-lg font-bold">{person.name}</p>
                    <p className="text-fg-muted">{person.email}</p>
                    <p className="mt-3">
                      Joined {when(person.joinedAt)}. Last active {when(person.lastActiveAt)}.
                    </p>
                    <p className="mt-1">
                      Signed in from {person.place}
                      {person.device ? ` on ${person.device}` : ""}.
                    </p>
                    <p className="mt-1">{mailboxLine(gmail, "Gmail")}</p>
                    <p>{mailboxLine(outlook, "Outlook")}</p>
                    <p>{mailboxLine(drive, "Drive")}</p>
                    <p>{mailboxLine(calendar, "Calendar")}</p>
                    <p>
                      Uploaded files:{" "}
                      {person.mailboxes.find((m) => m.provider === "UPLOAD")?.fileCount ?? 0}
                    </p>
                    {person.mailboxes
                      .filter((m) => m.syncError)
                      .map((m) => (
                        <p key={m.provider} className="mt-1 text-danger">
                          {PROBLEM_LABEL[m.provider]} problem: {m.syncError}
                        </p>
                      ))}
                    <p className="mt-1 text-fg-muted">
                      Questions today: {person.questionsToday}. Questions still in their history:{" "}
                      {person.questionsKept}.
                    </p>
                    {gmail?.lastSyncedAt && (
                      <p className="text-fg-muted">Gmail last checked {when(gmail.lastSyncedAt)}.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold tracking-tight">Website visits</h2>
          <p className="mt-2 text-fg-muted">
            A visit is one open of the website or the demo. It has no name until that
            person signs up. The latest 50 are listed.
          </p>
          {stats.visits.length === 0 ? (
            <p className="mt-3 text-fg-muted">No visits recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border-subtle rounded-2xl bg-bg-raised">
              {stats.visits.map((visit) => (
                <li key={visit.at + visit.page + (visit.from ?? "")} className="px-5 py-3">
                  <p className="font-medium">
                    {visit.page === "demo" ? "Demo" : "Website"} · {visit.place}
                  </p>
                  <p className="text-fg-muted">
                    {when(visit.at)} · {cameFrom(visit.from)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
