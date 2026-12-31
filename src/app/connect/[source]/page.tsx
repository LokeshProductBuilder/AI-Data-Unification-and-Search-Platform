import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TopBar } from "@/components/top-bar";
import { appUrl } from "@/lib/env";

export const metadata: Metadata = { title: "Before you connect" };
export const dynamic = "force-dynamic";

const SOURCES = {
  gmail: {
    name: "Gmail",
    href: "/api/connect/gmail",
    reads: "It reads your email. It can't send, change or delete any.",
    saves: "It saves an encrypted copy of your latest 500 emails, so it can search them.",
  },
  calendar: {
    name: "Google Calendar",
    href: "/api/connect/calendar",
    reads: "It reads your events. It can't add, change or delete any.",
    saves: "It saves an encrypted copy of up to 500 events from your main calendar.",
  },
} as const;

const strong = "font-bold text-fg";

/** Google's warning is a shock when nobody mentioned it, so this comes first. */
export default async function BeforeGooglePage({
  params,
}: {
  params: Promise<{ source: string }>;
}) {
  const { source } = await params;
  if (!Object.hasOwn(SOURCES, source)) notFound();
  const { name, href, reads, saves } = SOURCES[source as keyof typeof SOURCES];
  const host = new URL(appUrl()).host;

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar />
      <main className="shell grid gap-10 py-10 sm:py-16 lg:grid-cols-[7fr_5fr] lg:gap-16">
        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Next, Google will show you a warning
          </h1>
          <p className="mt-4 max-w-xl text-lg text-fg-muted">
            It says “Google hasn&apos;t verified this app”, and that&apos;s true. Google&apos;s
            review for apps that read email includes a paid security check every year. Unify is
            a personal project, so it hasn&apos;t been through it.
          </p>

          <h2 className="mt-8 text-xl font-bold tracking-tight">If you&apos;re happy to go on</h2>
          <ol className="mt-3 max-w-xl list-decimal space-y-3 pl-6 text-fg-muted marker:font-bold marker:text-fg">
            <li className="pl-1">Choose your Google account.</li>
            <li className="pl-1">
              On the warning, click{" "}
              <span className={strong}>Go to {host} (unsafe)</span>. If you don&apos;t see it, click{" "}
              <span className={strong}>Advanced</span> first.
            </li>
            <li className="pl-1">
              If there&apos;s a box to tick for {name}, tick it. Then click{" "}
              <span className={strong}>Continue</span>.
            </li>
          </ol>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href={href} className="btn btn-primary px-6 py-4 text-lg">
              Continue to Google
            </a>
            <Link href="/dashboard" className="btn px-6 py-4 text-lg text-accent hover:underline">
              Not now
            </Link>
          </div>
        </div>

        <section className="self-start rounded-2xl bg-bg-raised p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-tight">What Unify does with {name}</h2>
          <ul className="mt-4 space-y-4 text-fg-muted">
            <li>{reads}</li>
            <li>{saves}</li>
            <li>To answer you, it sends text to two AI services: OpenAI and Anthropic&apos;s Claude.</li>
            <li>Press Disconnect whenever you like, and that copy is deleted.</li>
            <li>You sign in on Google&apos;s own page, so Unify never sees your password.</li>
          </ul>
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/privacy" className="rounded font-medium text-accent hover:underline">
              Read the details
            </Link>
            <a
              href="https://github.com/LokeshProductBuilder/AI-Data-Unification-and-Search-Platform"
              className="rounded font-medium text-accent hover:underline"
            >
              See the code
            </a>
          </p>
          <p className="mt-6 border-t border-border-subtle pt-5 text-fg-muted">
            <span className={strong}>Not sure?</span> Upload a file or pick one from Google Drive
            instead. Neither needs access to your {source === "gmail" ? "inbox" : "calendar"}.
          </p>
        </section>
      </main>
    </div>
  );
}
