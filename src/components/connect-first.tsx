import Link from "next/link";
import { UploadButton } from "@/components/upload-button";
import type { ComponentProps } from "react";

/** Shown instead of the inbox until a mailbox is connected. */
export function ConnectFirst({
  onUploaded,
}: {
  onUploaded: ComponentProps<typeof UploadButton>["onDone"];
}) {
  return (
    <main className="shell grid gap-10 py-10 sm:py-16 lg:grid-cols-[7fr_5fr] lg:gap-16">
      <div>
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          Connect your first mailbox
        </h1>
        <p className="mt-4 max-w-xl text-lg text-fg-muted">
          Pick where your email lives. You&apos;ll sign in with Google or Microsoft,
          and your emails will start to appear here.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a href="/api/connect/gmail" className="btn btn-primary px-6 py-4 text-lg">
            Connect Gmail
          </a>
          <a href="/api/connect/drive" className="btn btn-primary px-6 py-4 text-lg">
            Connect Google Drive
          </a>
          <a href="/api/connect/calendar" className="btn btn-primary px-6 py-4 text-lg">
            Connect Google Calendar
          </a>
          <a href="/api/connect/outlook" className="btn btn-primary px-6 py-4 text-lg">
            Connect Outlook
          </a>
        </div>
        <p className="mt-4 text-fg-muted">You can add the others later. Drive only reads files you pick.</p>
        <div className="mt-8 border-t border-border pt-8">
          <h2 className="text-xl font-bold tracking-tight">Rather not connect anything?</h2>
          <p className="mb-4 mt-2 max-w-xl text-fg-muted">
            Upload a file and ask about that instead. PDF, Word, text or CSV, up to 4 MB.
          </p>
          <UploadButton
            className="btn border border-border bg-bg-raised px-6 py-3 hover:bg-bg-subtle"
            label="Upload a file"
            onDone={onUploaded}
          />
        </div>
      </div>

      <section className="rounded-2xl bg-bg-raised p-6 sm:p-8">
        <h2 className="text-xl font-bold tracking-tight">What happens to your data</h2>
        <ul className="mt-4 space-y-4 text-fg-muted">
          <li>Unify can read it. It can&apos;t send, change or delete anything.</li>
          <li>
            It saves your latest 500 emails so it can search them. The sender,
            subject and text are encrypted first.
          </li>
          <li>Disconnect whenever you like, and that copy is deleted.</li>
          <li>
            To search and answer, it sends text from your emails, events and files to two
            AI services: OpenAI and
            Anthropic&apos;s Claude.
          </li>
        </ul>
        <Link
          href="/privacy"
          className="mt-5 inline-block rounded font-medium text-accent hover:underline"
        >
          Read the details
        </Link>
      </section>
    </main>
  );
}
