import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ProviderBadge } from "@/components/provider-badge";

export default async function LandingPage() {
  const { userId } = await auth();
  if (userId) redirect("/dashboard");

  return (
    <div className="on-blue flex min-h-screen flex-col bg-accent text-white">
      <header className="shell flex h-20 items-center justify-between">
        <Brand />
        <Link href="/sign-in" className="rounded px-2 py-2 font-medium hover:underline">
          Sign in
        </Link>
      </header>

      <main className="shell grid flex-1 content-center items-center gap-12 py-12 lg:grid-cols-[6fr_5fr] lg:gap-16">
        <div>
          <h1 className="text-5xl font-bold leading-none tracking-tighter sm:text-7xl">
            Ask your inbox anything.
          </h1>
          <p className="mt-6 max-w-lg text-pretty text-xl text-white/90">
            Connect Gmail, Google Drive, and Google Calendar, or just upload a file. Then ask
            a question the way you&apos;d ask a person. Every answer shows where it came from.
          </p>
          <Link href="/sign-up" className="btn btn-marker mt-9 px-6 py-3.5 text-lg">
            Create your account
          </Link>
          <p className="mt-4 text-white/90">
            Unify can read your email. It can&apos;t send, change or delete it.{" "}
            <Link href="/privacy" className="rounded underline underline-offset-2">
              How it&apos;s protected
            </Link>
          </p>
        </div>

        <figure className="rounded-2xl bg-bg-raised p-6 text-fg sm:p-8">
          <figcaption className="text-fg-muted">For example</figcaption>
          <p className="mt-1 text-2xl font-bold tracking-tight">When is my flight?</p>
          <p className="mt-3 text-lg">It leaves Denver at 8:05 AM on Friday.</p>
          <div className="mt-6 border-t border-border-subtle pt-5">
            <p className="flex items-center justify-between gap-3">
              <span className="font-bold">United Airlines</span>
              <ProviderBadge provider="GMAIL" />
            </p>
            <p className="mt-2 leading-relaxed text-fg-muted">
              Your flight is confirmed.{" "}
              <mark className="marked">Departs DEN 8:05 AM on Friday.</mark> You can
              check in 24 hours before departure.
            </p>
          </div>
        </figure>
      </main>
    </div>
  );
}
